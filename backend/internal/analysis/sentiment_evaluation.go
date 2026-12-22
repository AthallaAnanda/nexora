package analysis

import (
	"errors"
	"fmt"
	"slices"
	"strings"
)

const SentimentMinHoldout = 60
const SentimentMacroF1Threshold = 0.75

type SentimentGold struct {
	ID        string   `json:"id"`
	Sentiment string   `json:"sentiment"`
	Text      string   `json:"text,omitempty"`
	Tags      []string `json:"tags,omitempty"`
}

type SentimentPrediction struct {
	ID        string `json:"id"`
	Sentiment string `json:"sentiment"`
}

type SentimentClassScore struct {
	Support   int     `json:"support"`
	Precision float64 `json:"precision"`
	Recall    float64 `json:"recall"`
	F1        float64 `json:"f1"`
}

type SentimentError struct {
	ID        string   `json:"id"`
	Expected  string   `json:"expected"`
	Predicted string   `json:"predicted"`
	Tags      []string `json:"tags,omitempty"`
}

type SentimentEvaluation struct {
	Records         int                            `json:"records"`
	MacroF1         float64                        `json:"macro_f1"`
	Threshold       float64                        `json:"threshold"`
	Passed          bool                           `json:"passed"`
	PerClass        map[string]SentimentClassScore `json:"per_class"`
	ConfusionMatrix map[string]map[string]int      `json:"confusion_matrix"`
	Errors          []SentimentError               `json:"errors"`
}

func ValidateSentimentGold(gold []SentimentGold) error {
	if len(gold) < SentimentMinHoldout {
		return fmt.Errorf("held-out dataset needs at least %d manually labeled mentions", SentimentMinHoldout)
	}
	support := make(map[string]int)
	seen := make(map[string]bool)
	for _, item := range gold {
		if strings.TrimSpace(item.ID) == "" || seen[item.ID] || item.Sentiment == "unclassified" ||
			!slices.Contains(sentimentLabels, item.Sentiment) {
			return errors.New("gold requires distinct nonempty IDs and positive, negative or neutral labels")
		}
		seen[item.ID] = true
		support[item.Sentiment]++
	}
	if len(support) != 3 {
		return errors.New("each gold sentiment must be represented")
	}
	return nil
}

func EvaluateSentiment(gold []SentimentGold, predictions []SentimentPrediction) (SentimentEvaluation, error) {
	if err := ValidateSentimentGold(gold); err != nil {
		return SentimentEvaluation{}, err
	}
	predicted := make(map[string]string, len(predictions))
	for _, item := range predictions {
		if strings.TrimSpace(item.ID) == "" || predicted[item.ID] != "" || !slices.Contains(sentimentLabels, item.Sentiment) {
			return SentimentEvaluation{}, errors.New("predictions require distinct nonempty IDs and valid sentiment")
		}
		predicted[item.ID] = item.Sentiment
	}
	if len(predicted) != len(gold) {
		return SentimentEvaluation{}, errors.New("predictions must cover exactly the holdout IDs")
	}
	report := SentimentEvaluation{
		Records: len(gold), Threshold: SentimentMacroF1Threshold,
		PerClass: make(map[string]SentimentClassScore), ConfusionMatrix: make(map[string]map[string]int),
		Errors: []SentimentError{},
	}
	classes := []string{"positive", "negative", "neutral"}
	for _, actual := range classes {
		row := make(map[string]int, len(sentimentLabels))
		for _, label := range sentimentLabels {
			row[label] = 0
		}
		report.ConfusionMatrix[actual] = row
	}
	totals := make(map[string]int)
	support := make(map[string]int)
	for _, item := range gold {
		prediction, present := predicted[item.ID]
		if !present {
			return SentimentEvaluation{}, errors.New("predictions must cover exactly the holdout IDs")
		}
		support[item.Sentiment]++
		totals[prediction]++
		report.ConfusionMatrix[item.Sentiment][prediction]++
		if item.Sentiment != prediction {
			report.Errors = append(report.Errors, SentimentError{ID: item.ID, Expected: item.Sentiment, Predicted: prediction, Tags: item.Tags})
		}
	}
	for _, label := range classes {
		tp := float64(report.ConfusionMatrix[label][label])
		score := SentimentClassScore{
			Support: support[label],
			Recall:  tp / float64(support[label]),
			F1:      2 * tp / float64(support[label]+totals[label]),
		}
		if totals[label] > 0 {
			score.Precision = tp / float64(totals[label])
		}
		report.PerClass[label] = score
		report.MacroF1 += score.F1 / float64(len(classes))
	}
	report.Passed = report.MacroF1 >= report.Threshold
	return report, nil
}

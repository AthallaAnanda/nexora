package main

import (
	"context"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io"
	"os"
	"os/signal"

	"nexora/internal/analysis"
)

type manifest struct {
	Model           string         `json:"model"`
	PromptVersion   string         `json:"prompt_version"`
	TaxonomyVersion string         `json:"taxonomy_version"`
	Configuration   map[string]any `json:"configuration"`
}

type predictionFile struct {
	manifest
	Predictions []analysis.SentimentPrediction `json:"predictions"`
}

func main() {
	goldPath := flag.String("gold", "", "held-out JSON with dataset_version and records")
	predictionPath := flag.String("predictions", "", "JSON predictions with model metadata")
	predict := flag.Bool("predict", false, "send holdout mention text to the configured OpenAI classifier")
	flag.Parse()
	ctx, cancel := signal.NotifyContext(context.Background(), os.Interrupt)
	defer cancel()
	passed, err := evaluate(ctx, *goldPath, *predictionPath, *predict, os.Stdout)
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(2)
	}
	if !passed {
		os.Exit(1)
	}
}

func evaluate(ctx context.Context, goldPath, predictionPath string, predict bool, output io.Writer) (bool, error) {
	if goldPath == "" || predict == (predictionPath != "") {
		return false, errors.New("provide -gold and exactly one of -predictions or -predict")
	}
	var gold struct {
		DatasetVersion string                   `json:"dataset_version"`
		Records        []analysis.SentimentGold `json:"records"`
	}
	if err := readJSON(goldPath, &gold); err != nil {
		return false, fmt.Errorf("read gold: %w", err)
	}
	if gold.DatasetVersion == "" {
		return false, errors.New("gold dataset_version is required")
	}
	if err := analysis.ValidateSentimentGold(gold.Records); err != nil {
		return false, err
	}
	var predictions predictionFile
	if predict {
		classifier := analysis.NewClassifier(os.Getenv("OPENAI_API_KEY"), os.Getenv("OPENAI_CLASSIFICATION_MODEL"))
		if classifier == nil {
			return false, errors.New("configure OPENAI_API_KEY and OPENAI_CLASSIFICATION_MODEL")
		}
		predictions.manifest = manifest{classifier.Model(), analysis.ClassificationPromptVersion,
			analysis.ClassificationTaxonomyVersion, analysis.ClassificationConfiguration()}
		batchNumber := 0
		for offset := 0; offset < len(gold.Records); offset += analysis.ClassificationBatchSize {
			batchNumber++
			batch := gold.Records[offset:min(len(gold.Records), offset+analysis.ClassificationBatchSize)]
			input := make([]analysis.ClassificationInput, 0, len(batch))
			for _, item := range batch {
				input = append(input, analysis.ClassificationInput{Kind: "mention", Text: item.Text})
			}
			labels, err := classifier.Classify(ctx, input)
			if err != nil {
				return false, fmt.Errorf("predict batch %d: %w", batchNumber, err)
			}
			for index, label := range labels {
				predictions.Predictions = append(predictions.Predictions, analysis.SentimentPrediction{ID: batch[index].ID, Sentiment: label.Sentiment})
			}
		}
	} else if err := readJSON(predictionPath, &predictions); err != nil {
		return false, fmt.Errorf("read predictions: %w", err)
	}
	if predictions.Model == "" || predictions.PromptVersion == "" || predictions.TaxonomyVersion == "" || predictions.Configuration == nil {
		return false, errors.New("prediction model, prompt_version, taxonomy_version and configuration are required")
	}
	report, err := analysis.EvaluateSentiment(gold.Records, predictions.Predictions)
	if err != nil {
		return false, err
	}
	encoder := json.NewEncoder(output)
	encoder.SetIndent("", "  ")
	err = encoder.Encode(struct {
		DatasetVersion string `json:"dataset_version"`
		manifest
		analysis.SentimentEvaluation
	}{gold.DatasetVersion, predictions.manifest, report})
	return report.Passed, err
}

func readJSON(path string, target any) error {
	file, err := os.Open(path)
	if err != nil {
		return err
	}
	defer file.Close()
	reader := json.NewDecoder(file)
	reader.DisallowUnknownFields()
	if err := reader.Decode(target); err != nil {
		return err
	}
	if err := reader.Decode(new(any)); !errors.Is(err, io.EOF) {
		return errors.New("expected exactly one JSON object")
	}
	return nil
}

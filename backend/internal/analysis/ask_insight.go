package analysis

import (
	"context"
	"encoding/json"
	"errors"
	"slices"
	"strings"
	"time"
	"unicode"
)

var askSections = []string{"observation", "evidence", "hypothesis", "test", "unsupported"}
var askTopics = []string{"all", "packaging", "size", "demand", "satisfaction", "own", "peer"}

type AskFocus struct {
	Section string `json:"section"`
	Topic   string `json:"topic"`
}

func (f AskFocus) Valid() bool {
	return slices.Contains(askSections, f.Section) && slices.Contains(askTopics, f.Topic)
}

type AskAnswer struct {
	Report         InsightReport `json:"report"`
	Focus          AskFocus      `json:"focus"`
	ProviderStatus string        `json:"provider_status"`
	ProviderModel  string        `json:"provider_model,omitempty"`
	PromptVersion  string        `json:"prompt_version,omitempty"`
}

const askPromptVersion = "insight-focus-v1"

type AskRouter struct {
	*openAIResponses
}

func NewAskRouter(key, model string) *AskRouter {
	provider := newOpenAIResponses(key, model, 7*time.Second)
	if provider == nil {
		return nil
	}
	return &AskRouter{openAIResponses: provider}
}

func (p *AskRouter) Answer(ctx context.Context, report InsightReport, question string, previous *AskFocus) AskAnswer {
	focus := localAskFocus(question, previous)
	answer := AskAnswer{Report: report, ProviderStatus: "not_configured"}
	if p != nil {
		selected, err := p.route(ctx, report.Configuration.Template, question, previous)
		if err == nil {
			focus = selected
			answer.ProviderStatus, answer.ProviderModel, answer.PromptVersion = "available", p.model, askPromptVersion
		} else {
			answer.ProviderStatus = "unavailable"
		}
	}
	if focus.Section != "unsupported" && focus.Topic != "all" {
		relevant := make([]InsightMetric, 0, len(report.Metrics))
		for _, metric := range report.Metrics {
			if askMetricMatches(metric, report, focus.Topic) {
				relevant = append(relevant, metric)
			}
		}
		if len(relevant) == 0 {
			focus.Section = "unsupported"
		} else {
			answer.Report.Metrics = relevant
			if report.Configuration.Template == "product-complaints" {
				answer.Report.Observation = "Metrik berikut memakai label keluhan pada sampel terpilih."
			}
			if report.Configuration.Template == "product-complaints" && focus.Topic == "size" {
				answer.Report.Hypothesis, answer.Report.SuggestedTest, answer.Report.Indicator = "", "", ""
				if relevant[0].Numerator > 0 {
					answer.Report.Hypothesis = "Informasi ukuran pada listing mungkin memengaruhi ekspektasi pelanggan."
					answer.Report.SuggestedTest = "Cocokkan keterangan ukuran pada listing dengan varian yang disebut dalam ulasan."
					answer.Report.Indicator = "Pantau proporsi ulasan negatif tentang ukuran pada cakupan yang sama."
				}
			}
		}
	}
	if focus.Section == "unsupported" {
		answer.Report.Observation = "Pertanyaan belum dapat dijawab dari template dan sampel ini. Pilih konteks yang sesuai atau buka metrik snapshot yang tersedia."
		answer.Report.Hypothesis, answer.Report.SuggestedTest, answer.Report.Indicator = "", "", ""
	}
	answer.Focus = focus
	return answer
}

func localAskFocus(question string, previous *AskFocus) AskFocus {
	words := strings.FieldsFunc(strings.ToLower(question), func(r rune) bool { return !unicode.IsLetter(r) && !unicode.IsNumber(r) })
	has := func(terms ...string) bool {
		return slices.ContainsFunc(terms, func(term string) bool { return slices.Contains(words, term) })
	}
	focus := AskFocus{Section: "observation", Topic: "all"}
	switch {
	case has("bocor", "kemasan", "tutup", "rembes"):
		focus.Topic = "packaging"
	case has("puas", "kepuasan", "positif"):
		focus.Topic = "satisfaction"
	case has("permintaan", "minat", "dicari"):
		focus.Topic = "demand"
	case has("ukuran", "mini", "size"):
		focus.Topic = "size"
	case has("kompetitor", "pembanding", "pesaing"):
		focus.Topic = "peer"
	case has("sendiri", "kami", "kita"):
		focus.Topic = "own"
	case previous != nil && has("itu", "tadi", "tersebut", "lanjut", "lalu"):
		focus.Topic = previous.Topic
	}
	switch {
	case has("bukti", "evidence", "kutipan", "sumber", "sampel"):
		focus.Section = "evidence"
	case has("kenapa", "mengapa", "penyebab", "hipotesis"):
		focus.Section = "hypothesis"
	case has("uji", "tes", "tindakan", "evaluasi", "indikator"):
		focus.Section = "test"
	case focus.Topic == "all" && !has("ringkas", "ringkasan", "berapa", "metrik", "temuan", "keluhan", "bandingkan", "hasil"):
		focus.Section = "unsupported"
	}
	return focus
}

func askMetricMatches(metric InsightMetric, report InsightReport, topic string) bool {
	switch topic {
	case "packaging":
		return strings.HasPrefix(metric.Label, "Keluhan kemasan") || strings.HasPrefix(metric.Label, "Kemasan bocor")
	case "size":
		return strings.Contains(metric.Label, "ukuran")
	case "demand":
		return strings.HasPrefix(metric.Label, "Permintaan eksplisit")
	case "satisfaction":
		return strings.HasPrefix(metric.Label, "Kepuasan aspek")
	case "own":
		return metric.Evidence != nil && metric.Evidence.Product == report.Product.ID
	case "peer":
		return metric.Evidence != nil && report.Competitor != nil && metric.Evidence.Competitor == report.Competitor.ID
	default:
		return true
	}
}

func (p *AskRouter) route(ctx context.Context, template, question string, previous *AskFocus) (AskFocus, error) {
	input, err := json.Marshal(struct {
		Template string    `json:"template"`
		Question string    `json:"question"`
		Previous *AskFocus `json:"previous,omitempty"`
	}{template, question, previous})
	if err != nil {
		return AskFocus{}, err
	}
	payload := map[string]any{
		"model": p.model, "store": false, "max_output_tokens": 256,
		"instructions": "Klasifikasikan fokus pertanyaan analitik terkait template yang diberikan. Pilih section dan topic yang cocok. Gunakan fokus sebelumnya hanya untuk pertanyaan lanjutan. Pilih unsupported bila di luar analitik hasil ini. Jangan menjawab pertanyaan atau membuat klaim.",
		"input":        string(input),
		"text": map[string]any{"format": map[string]any{
			"type": "json_schema", "name": "insight_focus", "strict": true,
			"schema": map[string]any{
				"type": "object", "required": []string{"section", "topic"}, "additionalProperties": false,
				"properties": map[string]any{
					"section": map[string]any{"type": "string", "enum": askSections},
					"topic":   map[string]any{"type": "string", "enum": askTopics},
				},
			},
		}},
	}
	var result AskFocus
	if err := p.response(ctx, payload, &result); err != nil {
		return AskFocus{}, err
	}
	if !result.Valid() {
		return AskFocus{}, errors.New("provider returned an invalid focus")
	}
	return result, nil
}

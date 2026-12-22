package analysis

import (
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestAskRoutesWithoutSendingSnapshotAndKeepsMetricsOnProviderFailure(t *testing.T) {
	total := 9
	report := InsightReport{Run: InsightRun{ID: "private-run"}, Product: InsightProduct{Name: "private-product"},
		Configuration: InsightConfig{Template: "product-complaints", Product: "private-product-id"},
		Metrics: []InsightMetric{
			{Label: "Keluhan kemasan bocor", Numerator: 2, Denominator: &total, Evidence: &InsightEvidence{Kind: "review", Product: "private-product-id"}},
			{Label: "Keluhan ukuran", Numerator: 3, Denominator: &total, Evidence: &InsightEvidence{Kind: "review", Product: "private-product-id"}},
		},
	}
	mode := make(chan string, 3)
	mode <- "available"
	mode <- "invalid"
	mode <- "rate-limited"
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost || r.Header.Get("Authorization") != "Bearer fixture-key" {
			t.Error("provider request was not authenticated")
		}
		raw, err := io.ReadAll(r.Body)
		var payload struct {
			Input string
			Store *bool
			Text  struct{ Format struct{ Strict bool } }
		}
		if err != nil || json.Unmarshal(raw, &payload) != nil || payload.Store == nil || *payload.Store ||
			!payload.Text.Format.Strict || strings.Contains(string(raw), "private-") || strings.Contains(string(raw), "Keluhan ukuran") ||
			!strings.Contains(payload.Input, "kenapa ukuran") {
			t.Errorf("invalid or overbroad provider payload: %s", raw)
		}
		switch <-mode {
		case "available":
			_, _ = io.WriteString(w, `{"status":"completed","output":[{"type":"reasoning"},{"type":"message","role":"assistant","content":[{"type":"output_text","text":"{\"section\":\"evidence\",\"topic\":\"size\"}"}]}]}`)
		case "invalid":
			_, _ = io.WriteString(w, `{"status":"completed","output":[{"type":"message","role":"assistant","content":[{"type":"output_text","text":"{\"section\":\"unknown\",\"topic\":\"size\"}"}]}]}`)
		case "rate-limited":
			w.WriteHeader(http.StatusTooManyRequests)
		}
	}))
	defer server.Close()
	router := NewAskRouter("fixture-key", "fixture-model")
	router.endpoint = server.URL
	question := "kenapa ukuran dikeluhkan?"
	selected := router.Answer(t.Context(), report, question, nil)
	if selected.ProviderStatus != "available" || selected.PromptVersion != askPromptVersion ||
		selected.Focus != (AskFocus{"evidence", "size"}) || len(selected.Report.Metrics) != 1 ||
		selected.Report.Metrics[0].Numerator != 3 || selected.Report.Metrics[0].Evidence.Product != report.Configuration.Product {
		t.Fatalf("provider focus changed metrics or evidence: %+v", selected)
	}
	for range 2 {
		fallback := router.Answer(t.Context(), report, question, nil)
		if fallback.ProviderStatus != "unavailable" || fallback.Focus != (AskFocus{"hypothesis", "size"}) ||
			len(fallback.Report.Metrics) != 1 || fallback.Report.Metrics[0].Numerator != 3 {
			t.Fatalf("provider failure lost verified metrics: %+v", fallback)
		}
	}
	local := NewAskRouter("", "")
	follow := local.Answer(t.Context(), report, "Buka bukti yang tadi.", &selected.Focus)
	if follow.ProviderStatus != "not_configured" || follow.Focus.Topic != "size" || len(follow.Report.Metrics) != 1 {
		t.Fatalf("follow-up lost its focus: %+v", follow)
	}
	unsupported := local.Answer(t.Context(), report, "Bagaimana cuaca di Bandung?", nil)
	if unsupported.Focus.Section != "unsupported" || unsupported.Report.Hypothesis != "" || len(unsupported.Report.Metrics) != 2 {
		t.Fatalf("unsupported question was treated as an insight: %+v", unsupported)
	}
}

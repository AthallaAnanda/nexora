package analysis

import (
	"context"
	_ "embed"
	"encoding/json"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
)

//go:embed insight_context.sql
var InsightContextSQL string

//go:embed insight_complaints.sql
var insightComplaintsSQL string

//go:embed saved_insights.sql
var SavedInsightsSQL string

//go:embed saved_insight.sql
var SavedInsightSQL string

type InsightConfig struct {
	Template   string `json:"template"`
	Product    string `json:"product"`
	Competitor string `json:"competitor_product,omitempty"`
	Kind       string `json:"kind,omitempty"`
	Platform   string `json:"platform,omitempty"`
	Store      string `json:"store,omitempty"`
}

type InsightProduct struct {
	ID          string  `json:"product_id"`
	Name        string  `json:"name"`
	Category    *string `json:"category"`
	Revision    *int64  `json:"revision"`
	DefaultPeer *string `json:"default_peer_id,omitempty"`
}

type InsightStore struct {
	ID       string `json:"store_id"`
	Name     string `json:"name"`
	Platform string `json:"platform"`
}

type InsightRun struct {
	ID                  string  `json:"id"`
	From                string  `json:"from_date"`
	Through             string  `json:"through_date"`
	Scope               string  `json:"scope"`
	Timezone            string  `json:"timezone"`
	DatasetMode         string  `json:"dataset_mode"`
	ModelVersion        string  `json:"model_version"`
	VoiceVersion        *string `json:"voice_version"`
	IntelligenceVersion *string `json:"intelligence_version"`
}

type InsightContext struct {
	Run         InsightRun       `json:"run"`
	Products    []InsightProduct `json:"products"`
	Competitors []InsightProduct `json:"competitors"`
	Stores      []InsightStore   `json:"stores"`
}

type InsightEvidence struct {
	Kind       string `json:"kind"`
	Product    string `json:"product,omitempty"`
	Competitor string `json:"competitor_product,omitempty"`
	Own        bool   `json:"benchmark_own,omitempty"`
	Aspect     string `json:"aspect,omitempty"`
	Store      string `json:"store,omitempty"`
	Platform   string `json:"platform,omitempty"`
}

type InsightMetric struct {
	Label          string           `json:"label"`
	Numerator      int              `json:"numerator"`
	Denominator    *int             `json:"denominator"`
	Evidence       *InsightEvidence `json:"evidence"`
	SampleEvidence *InsightEvidence `json:"sample_evidence"`
}

type InsightReport struct {
	Version       string          `json:"version"`
	Status        string          `json:"status"`
	Run           InsightRun      `json:"run"`
	Configuration InsightConfig   `json:"configuration"`
	Product       InsightProduct  `json:"product"`
	Competitor    *InsightProduct `json:"competitor"`
	Store         *InsightStore   `json:"store"`
	Observation   string          `json:"observation"`
	Hypothesis    string          `json:"hypothesis,omitempty"`
	SuggestedTest string          `json:"suggested_test,omitempty"`
	Indicator     string          `json:"indicator,omitempty"`
	Metrics       []InsightMetric `json:"metrics"`
}

func BuildInsight(ctx context.Context, tx pgx.Tx, workspace, run, productID, peerID, storeID pgtype.UUID,
	scope InsightContext, product InsightProduct, peer *InsightProduct, store *InsightStore, config InsightConfig,
) (InsightReport, error) {
	report := InsightReport{
		Version: "sql-insights-v1", Status: "insufficient_data", Run: scope.Run, Configuration: config,
		Product: product, Competitor: peer, Store: store, Metrics: []InsightMetric{},
	}
	add := func(label string, count int, total *int, evidence InsightEvidence) {
		metric := InsightMetric{Label: label, Numerator: count, Denominator: total}
		if count > 0 {
			metric.Evidence = &evidence
		}
		if total != nil && *total > 0 {
			sample := evidence
			sample.Aspect = ""
			metric.SampleEvidence = &sample
		}
		report.Metrics = append(report.Metrics, metric)
	}
	switch config.Template {
	case "product-complaints":
		if scope.Run.VoiceVersion == nil {
			report.Observation = "Snapshot belum memuat label keluhan. Buat run baru untuk menghitung sampel."
			break
		}
		var counts struct {
			Total int
			Leak  int `json:"packaging_leak"`
			Size  int `json:"size_negative"`
		}
		if err := insightQuery(ctx, tx, &counts, insightComplaintsSQL, workspace, run, productID, config.Kind, config.Platform, storeID); err != nil {
			return report, err
		}
		sample := InsightEvidence{Kind: config.Kind, Product: config.Product, Store: config.Store, Platform: config.Platform, Own: config.Kind == "mention"}
		sample.Aspect = "packaging-leak"
		add("Keluhan kemasan bocor", counts.Leak, &counts.Total, sample)
		if config.Kind == "review" && scope.Run.IntelligenceVersion != nil {
			sample.Aspect = "size-negative"
			add("Keluhan ukuran", counts.Size, &counts.Total, sample)
		}
		report.Observation = "Belum ada kutipan berlabel keluhan kebocoran kemasan dalam sampel ini."
		if config.Kind == "review" && scope.Run.IntelligenceVersion != nil {
			report.Observation = "Belum ada kutipan berlabel keluhan kebocoran kemasan atau ukuran dalam sampel ini."
		}
		if counts.Leak > 0 || counts.Size > 0 {
			report.Status = "ready"
			report.Observation = "Keluhan yang terdeteksi berasal dari frasa eksplisit pada sampel produk ini."
			if counts.Leak > 0 {
				report.Hypothesis = "Kemasan atau cara penanganan mungkin berkontribusi pada laporan kebocoran."
				report.SuggestedTest = "Periksa kondisi tutup dan kemasan dari laporan yang bisa ditelusuri."
				report.Indicator = "Pantau jumlah keluhan kebocoran per sampel, dengan produk, kanal, dan durasi review yang sama."
			} else {
				report.Hypothesis = "Informasi ukuran pada listing mungkin memengaruhi ekspektasi pelanggan."
				report.SuggestedTest = "Cocokkan rincian ukuran pada listing dengan varian yang disebut dalam ulasan."
				report.Indicator = "Pantau proporsi ulasan negatif tentang ukuran pada produk, marketplace, dan durasi review yang sama."
			}
		}
	case "competitor-comparison":
		type metrics struct {
			Mentions int
			Themes   []struct {
				Aspect   string
				Mentions int
			}
		}
		var comparison struct {
			Comparable  bool
			OwnMetrics  *metrics `json:"own_metrics"`
			PeerMetrics *metrics `json:"peer_metrics"`
		}
		if err := insightQuery(ctx, tx, &comparison, BenchmarkSQL, workspace, run, productID, peerID, config.Platform); err != nil {
			return report, err
		}
		for _, side := range []struct {
			Name    string
			Metrics *metrics
			Proof   InsightEvidence
		}{
			{product.Name, comparison.OwnMetrics, InsightEvidence{Kind: "mention", Product: product.ID, Own: true, Platform: config.Platform}},
			{peer.Name, comparison.PeerMetrics, InsightEvidence{Kind: "mention", Competitor: peer.ID, Platform: config.Platform}},
		} {
			if side.Metrics == nil {
				continue
			}
			add("Volume mention · "+side.Name, side.Metrics.Mentions, nil, side.Proof)
			if len(side.Metrics.Themes) > 0 {
				theme := side.Metrics.Themes[0]
				proof := side.Proof
				proof.Aspect = theme.Aspect
				add(insightAspectName(theme.Aspect)+" · "+side.Name, theme.Mentions, &side.Metrics.Mentions, proof)
			}
		}
		report.Observation = "Perbandingan langsung memerlukan kategori dan cakupan sumber teramati yang setara."
		if comparison.Comparable {
			report.Status = "ready"
			report.Observation = "Kedua produk memiliki kategori dan cakupan sumber teramati yang sama pada periode run."
			report.SuggestedTest = "Tinjau tema teratas dan kutipan asli dari kedua produk sebelum menguji pesan diferensiasi."
			report.Indicator = "Pantau pangsa tema per produk dengan cakupan sumber dan durasi sampel yang sama."
		}
	case "variant-opportunities":
		if scope.Run.IntelligenceVersion == nil {
			report.Observation = "Snapshot belum memuat label kebutuhan. Buat run baru untuk menghitung permintaan ukuran."
			break
		}
		var needs struct {
			Mentions struct{ Mini, Total int }
			Reviews  *struct{ Positive, Classified int }
		}
		if err := insightQuery(ctx, tx, &needs, NeedsSQL, workspace, run, config.Product, config.Platform, "", "", "", ""); err != nil {
			return report, err
		}
		add("Permintaan eksplisit ukuran mini", needs.Mentions.Mini, &needs.Mentions.Total,
			InsightEvidence{Kind: "mention", Product: config.Product, Platform: config.Platform, Aspect: "demand-mini"})
		if needs.Reviews != nil {
			add("Kepuasan aspek ukuran", needs.Reviews.Positive, &needs.Reviews.Classified,
				InsightEvidence{Kind: "review", Product: config.Product, Aspect: "size-positive"})
			if needs.Reviews.Classified > 0 {
				report.Metrics[len(report.Metrics)-1].SampleEvidence.Aspect = "size-rated"
			}
		}
		report.Observation = "Sampel permintaan dan ulasan aspek ukuran memiliki pembagi yang terpisah."
		if needs.Mentions.Mini > 0 {
			report.Hypothesis = "Permintaan ukuran mini dapat menjadi dasar untuk memeriksa cakupan varian."
			report.SuggestedTest = "Periksa ukuran dan pasangan SKU di Opportunity Discovery sebelum memutuskan uji minat."
			report.Indicator = "Pantau pangsa permintaan ukuran mini dari percakapan terpantau pada produk, kanal, dan durasi yang sama."
			if needs.Reviews != nil && needs.Reviews.Classified > 0 {
				report.Status = "ready"
			}
		}
	}
	return report, nil
}

func insightQuery(ctx context.Context, tx pgx.Tx, target any, query string, args ...any) error {
	var raw json.RawMessage
	if err := tx.QueryRow(ctx, query, args...).Scan(&raw); err != nil {
		return err
	}
	return json.Unmarshal(raw, target)
}

func insightAspectName(aspect string) string {
	switch aspect {
	case "packaging-leak":
		return "Kemasan bocor"
	case "texture-praise":
		return "Pujian tekstur"
	case "price-motivation":
		return "Motivasi harga"
	case "avoid-purchase":
		return "Keengganan membeli"
	case "variant-request":
		return "Permintaan varian"
	case "return-intent":
		return "Niat retur"
	default:
		return aspect
	}
}

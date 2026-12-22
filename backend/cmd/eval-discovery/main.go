package main

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os"
	"slices"
	"strconv"

	"nexora/internal/discovery"
)

const topK = 20

type retrieval struct {
	LatencyMS *float64 `json:"latency_ms,omitempty"`
	Response  struct {
		WorkspaceID    string            `json:"workspace_id"`
		Filters        discovery.Filters `json:"filters"`
		Page           int               `json:"page"`
		SemanticStatus string            `json:"semantic_status"`
		Result         struct {
			Run     struct{ ID string }  `json:"run"`
			Records []struct{ ID int64 } `json:"records"`
		} `json:"result"`
	} `json:"response"`
}

type query struct {
	ID        string          `json:"id"`
	Judgments map[int64]*bool `json:"judgments"`
	Keyword   retrieval       `json:"keyword"`
	Hybrid    retrieval       `json:"hybrid"`
}

type dataset struct {
	Version string  `json:"dataset_version"`
	Queries []query `json:"queries"`
}

type ranking struct {
	Returned      int      `json:"returned"`
	Relevant      int      `json:"relevant"`
	Unjudged      []int64  `json:"unjudged"`
	Missed        []int64  `json:"missed_judged_relevant"`
	PrecisionAt20 *float64 `json:"precision_at_20"`
	JudgedRecall  *float64 `json:"judged_recall_at_20"`
	LatencyMS     *float64 `json:"latency_ms,omitempty"`
}

type comparison struct {
	ID      string  `json:"id"`
	Run     string  `json:"run_id"`
	Keyword ranking `json:"keyword"`
	Hybrid  ranking `json:"hybrid"`
}

func score(result retrieval, judgments map[int64]*bool) (ranking, error) {
	rows := result.Response.Result.Records
	if rows == nil || result.Response.Page != 1 || len(rows) > topK || (result.LatencyMS != nil && *result.LatencyMS < 0) {
		return ranking{}, errors.New("capture a first-page response with up to 20 records and nonnegative latency")
	}
	out := ranking{Returned: len(rows), Unjudged: []int64{}, Missed: []int64{}, LatencyMS: result.LatencyMS}
	seen := make(map[int64]bool, len(rows))
	for _, row := range rows {
		if row.ID < 1 || seen[row.ID] {
			return ranking{}, errors.New("ranked evidence IDs must be unique and positive")
		}
		seen[row.ID] = true
		judgment := judgments[row.ID]
		if judgment == nil {
			out.Unjudged = append(out.Unjudged, row.ID)
		} else if *judgment {
			out.Relevant++
		}
	}
	totalRelevant := 0
	for id, judgment := range judgments {
		if id < 1 {
			return ranking{}, errors.New("judged evidence IDs must be positive")
		}
		if judgment != nil && *judgment {
			totalRelevant++
			if !seen[id] {
				out.Missed = append(out.Missed, id)
			}
		}
	}
	slices.Sort(out.Missed)
	if len(out.Unjudged) == 0 {
		precision := float64(out.Relevant) / topK
		out.PrecisionAt20 = &precision
	}
	if totalRelevant > 0 {
		recall := float64(out.Relevant) / float64(totalRelevant)
		out.JudgedRecall = &recall
	}
	return out, nil
}

func compare(input dataset) ([]comparison, error) {
	if input.Version == "" || len(input.Queries) == 0 {
		return nil, errors.New("dataset_version and at least one judged query are required")
	}
	seen := make(map[string]bool, len(input.Queries))
	results := make([]comparison, 0, len(input.Queries))
	for i, q := range input.Queries {
		keyword, hybrid := q.Keyword.Response, q.Hybrid.Response
		kf, hf := keyword.Filters, hybrid.Filters
		if q.ID == "" || seen[q.ID] || len(q.Judgments) == 0 || keyword.Result.Run.ID == "" ||
			keyword.WorkspaceID == "" || keyword.WorkspaceID != hybrid.WorkspaceID ||
			keyword.Result.Run.ID != hybrid.Result.Run.ID || hybrid.SemanticStatus != "available" ||
			kf.Matching != "keyword" || hf.Matching != "hybrid" {
			return nil, fmt.Errorf("query %d requires judgments and available keyword and hybrid responses for the same run", i+1)
		}
		kf.Matching, hf.Matching = "", ""
		if kf != hf {
			return nil, fmt.Errorf("query %d uses different filters in its captured responses", i+1)
		}
		seen[q.ID] = true
		baseline, err := score(q.Keyword, q.Judgments)
		if err != nil {
			return nil, fmt.Errorf("query %d keyword: %w", i+1, err)
		}
		semantic, err := score(q.Hybrid, q.Judgments)
		if err != nil {
			return nil, fmt.Errorf("query %d hybrid: %w", i+1, err)
		}
		results = append(results, comparison{q.ID, keyword.Result.Run.ID, baseline, semantic})
	}
	return results, nil
}

func run(input io.Reader, output io.Writer) error {
	var data dataset
	decoder := json.NewDecoder(input)
	if err := decoder.Decode(&data); err != nil {
		return err
	}
	if err := decoder.Decode(new(any)); !errors.Is(err, io.EOF) {
		return errors.New("expected one audit document")
	}
	results, err := compare(data)
	if err != nil {
		return err
	}
	encoder := json.NewEncoder(output)
	encoder.SetIndent("", "  ")
	return encoder.Encode(struct {
		Version string       `json:"dataset_version"`
		TopK    int          `json:"top_k"`
		Queries []comparison `json:"queries"`
	}{data.Version, topK, results})
}

func main() {
	if len(os.Args) != 2 {
		fmt.Fprintln(os.Stderr, "usage: eval-discovery <audit.json>")
		os.Exit(2)
	}
	file, err := os.Open(os.Args[1])
	if err == nil {
		err = run(file, os.Stdout)
		_ = file.Close()
	}
	if err != nil {
		fmt.Fprintf(os.Stderr, "discovery audit %s: %v\n", strconv.Quote(os.Args[1]), err)
		os.Exit(1)
	}
}

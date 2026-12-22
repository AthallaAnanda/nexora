package ingestion

import (
	"bytes"
	"encoding/csv"
	"errors"
	"fmt"
	"io"
	"net/url"
	"slices"
	"strings"
	"time"
	"unicode/utf8"
)

type SocialCSVRow struct {
	Line      int       `json:"line"`
	ID        string    `json:"source_id"`
	Kind      string    `json:"content_type"`
	Published time.Time `json:"published_at"`
	Text      string    `json:"text,omitempty"`
	URL       string    `json:"source_url,omitempty"`
	Parent    string    `json:"parent_id,omitempty"`
}

type SocialCSVReport struct {
	Rows   []SocialCSVRow `json:"rows"`
	Issues []rowIssue     `json:"issues"`
}

func ParseSocialCSV(raw []byte, platform, account string) (SocialCSVReport, error) {
	report := SocialCSVReport{Rows: []SocialCSVRow{}, Issues: []rowIssue{}}
	if !utf8.Valid(raw) || bytes.IndexByte(raw, 0) >= 0 || len(raw) > MaxSalesCSVBytes {
		return report, errors.New("invalid social file")
	}
	reader := csv.NewReader(bytes.NewReader(bytes.TrimPrefix(raw, []byte("\xef\xbb\xbf"))))
	header, err := reader.Read()
	if err != nil || !slices.Equal(header, []string{"account", "source_id", "content_type", "published_at", "text", "source_url", "parent_id"}) {
		return report, errors.New("invalid social CSV header")
	}
	seen := map[string]bool{}
	for count := 0; ; count++ {
		fields, err := reader.Read()
		if errors.Is(err, io.EOF) {
			break
		}
		if count >= maxSalesRows {
			return report, errors.New("too many social CSV rows")
		}
		if err != nil {
			var parse *csv.ParseError
			if !errors.As(err, &parse) {
				return report, err
			}
			report.Issues = append(report.Issues, rowIssue{Line: parse.StartLine, Code: "INVALID_CSV_ROW"})
			continue
		}
		line, _ := reader.FieldPos(0)
		if fields[0] != account {
			return report, fmt.Errorf("line %d uses a different account", line)
		}
		row := SocialCSVRow{Line: line, ID: strings.TrimSpace(fields[1]), Kind: fields[2], Text: fields[4], URL: fields[5], Parent: fields[6]}
		row.Published, err = time.Parse(time.RFC3339, fields[3])
		switch {
		case err != nil || !validSalesIdentifier(row.ID) || (row.Parent != "" && !validSalesIdentifier(row.Parent)) ||
			!slices.Contains([]string{"post", "comment", "reply"}, row.Kind) || (row.Kind != "post" && row.Parent == "") ||
			(row.Text == "" && row.URL == "") || len(row.Text) > 20000 || len(row.URL) > 2048 ||
			(row.URL != "" && !validSocialURL(platform, row.URL)):
			report.Issues = append(report.Issues, rowIssue{Line: line, Code: "INVALID_SOCIAL_ROW"})
		case seen[row.ID]:
			report.Issues = append(report.Issues, rowIssue{Line: line, Code: "DUPLICATE_SOURCE_ROW_ID"})
		default:
			seen[row.ID] = true
			report.Rows = append(report.Rows, row)
		}
	}
	return report, nil
}

func validSocialURL(platform, value string) bool {
	u, err := url.Parse(value)
	if err != nil || u.Scheme != "https" || u.User != nil {
		return false
	}
	switch platform {
	case "x":
		return u.Hostname() == "x.com" || u.Hostname() == "twitter.com"
	case "tiktok":
		return u.Hostname() == "www.tiktok.com" || u.Hostname() == "tiktok.com"
	default:
		return false
	}
}

// SocialReferenceURL accepts only public post permalinks and drops tracking parameters.
func SocialReferenceURL(platform, value string) (string, bool) {
	if len(value) > 2048 || !validSocialURL(platform, value) {
		return "", false
	}
	u, err := url.Parse(value)
	if err != nil {
		return "", false
	}
	parts := strings.Split(strings.Trim(u.Path, "/"), "/")
	if len(parts) != 3 || parts[0] == "" {
		return "", false
	}
	contentPath := "status"
	if platform == "tiktok" {
		contentPath = "video"
		if !strings.HasPrefix(parts[0], "@") {
			return "", false
		}
	}
	if parts[1] != contentPath || parts[2] == "" || strings.Trim(parts[2], "0123456789") != "" {
		return "", false
	}
	host := "x.com"
	if platform == "tiktok" {
		host = "www.tiktok.com"
	}
	safe := url.URL{Scheme: "https", Host: host, Path: "/" + strings.Join(parts, "/")}
	return safe.String(), true
}

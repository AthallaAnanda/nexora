package discovery

import (
	_ "embed"
	"regexp"
	"slices"
	"strings"
	"time"
	"unicode"
)

//go:embed search.sql
var SearchSQL string

const MethodVersion = "discovery-keyword-alias-v1"
const HybridMethodVersion = "discovery-hybrid-v1"

type Filters struct {
	Terms           string `json:"terms"`
	Exclude         string `json:"exclude"`
	From            string `json:"from"`
	Through         string `json:"through"`
	Platform        string `json:"platform"`
	Intent          string `json:"intent"`
	Assignment      string `json:"assignment_status"`
	IncludeInactive bool   `json:"include_inactive"`
	Matching        string `json:"matching"`
}

var spaces = regexp.MustCompile(`\s+`)
var delimiter = regexp.MustCompile(`(?i)\s+kecuali(?:\s+|$)`)
var timePhrase = regexp.MustCompile(`(?i)\b(minggu ini|minggu lalu|hari ini|kemarin|7 hari terakhir|28 hari terakhir)\b`)

var aliases = [][]string{
	{"mini", "ukuran kecil", "travel size", "trial size", "sample size"},
	{"sunscreen", "sun screen", "tabir surya", "sunblock"},
	{"parfum", "perfume", "minyak wangi"},
	{"spill link", "minta link", "link beli", "link dong", "link pembelian", "tautan beli"},
	{"giveaway", "give away", "bagi hadiah", "komen untuk menang", "komen biar menang"},
}

func Interpret(query string, anchor time.Time) Filters {
	filters := Filters{Matching: "alias"}
	parts := delimiter.Split(strings.TrimSpace(query), 2)
	if len(parts) == 2 {
		filters.Exclude = strings.TrimSpace(parts[1])
	}
	terms := parts[0]
	phrase := strings.ToLower(timePhrase.FindString(terms))
	terms = timePhrase.ReplaceAllString(terms, " ")
	filters.Terms = strings.TrimSpace(spaces.ReplaceAllString(terms, " "))
	if phrase == "" {
		return filters
	}
	from, through := anchor, anchor
	monday := anchor.AddDate(0, 0, -((int(anchor.Weekday()) + 6) % 7))
	switch phrase {
	case "minggu ini":
		from = monday
	case "minggu lalu":
		from, through = monday.AddDate(0, 0, -7), monday.AddDate(0, 0, -1)
	case "kemarin":
		from, through = anchor.AddDate(0, 0, -1), anchor.AddDate(0, 0, -1)
	case "7 hari terakhir":
		from = anchor.AddDate(0, 0, -6)
	case "28 hari terakhir":
		from = anchor.AddDate(0, 0, -27)
	}
	filters.From, filters.Through = from.Format(time.DateOnly), through.Format(time.DateOnly)
	return filters
}

func tokens(text string) []string {
	return strings.FieldsFunc(strings.ToLower(text), func(r rune) bool {
		return !unicode.IsLetter(r) && !unicode.IsNumber(r) && r != '#'
	})
}

// Groups require all input concepts. Any phrase in a group can satisfy that concept.
func Groups(text string, expand bool) [][]string {
	groups := make([][]string, 0)
	words := tokens(text)
	for len(words) > 0 {
		length, matched := 1, []string{words[0]}
		if expand {
			for _, group := range aliases {
				for _, phrase := range group {
					phraseWords := strings.Fields(phrase)
					if len(phraseWords) >= length && len(phraseWords) <= len(words) &&
						slices.Equal(phraseWords, words[:len(phraseWords)]) {
						length, matched = len(phraseWords), group
					}
				}
			}
		}
		if !slices.ContainsFunc(groups, func(group []string) bool { return slices.Equal(group, matched) }) {
			groups = append(groups, matched)
		}
		words = words[length:]
	}
	return groups
}

func Exclusions(text string, expand bool) []string {
	phrases := make([]string, 0)
	for phrase := range strings.SplitSeq(text, ",") {
		normalized := strings.Join(tokens(phrase), " ")
		if normalized == "" {
			continue
		}
		phrases = append(phrases, normalized)
		if !expand {
			continue
		}
		for _, group := range aliases {
			if slices.Contains(group, normalized) {
				phrases = append(phrases, group...)
			}
		}
	}
	return phrases
}

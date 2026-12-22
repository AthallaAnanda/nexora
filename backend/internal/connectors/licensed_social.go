package connectors

import (
	"encoding/json"
	"fmt"
	"net/url"
	"slices"
	"strings"
	"time"
)

type licensedMention struct {
	Platform      string           `json:"platform"`
	Hidden        *bool            `json:"hidden"`
	PublishedAt   *time.Time       `json:"published_at,omitempty"`
	Text          string           `json:"text,omitempty"`
	Account       string           `json:"source_account,omitempty"`
	Parent        string           `json:"parent_id,omitempty"`
	Thread        string           `json:"thread_id,omitempty"`
	Creator       string           `json:"creator_id,omitempty"`
	Campaign      string           `json:"campaign_id,omitempty"`
	URL           string           `json:"source_url,omitempty"`
	Metrics       *licensedMetrics `json:"metrics,omitempty"`
	HumanResponse bool             `json:"human_response,omitempty"`
}

type licensedMetrics struct {
	Likes     *int64 `json:"likes,omitempty"`
	Comments  *int64 `json:"comments,omitempty"`
	Shares    *int64 `json:"shares,omitempty"`
	Views     *int64 `json:"views,omitempty"`
	Followers *int64 `json:"followers,omitempty"`
}

func normalizeLicensedMention(record *Record, platform string) error {
	var mention licensedMention
	if err := json.Unmarshal(record.Payload, &mention); err != nil {
		return err
	}
	if mention.Platform != platform || mention.Hidden == nil || !validSourceIdentifier(record.SourceID) {
		return fmt.Errorf("invalid mention identity or visibility")
	}
	if *mention.Hidden {
		mention = licensedMention{Platform: platform, Hidden: mention.Hidden}
	} else {
		if mention.PublishedAt == nil || mention.PublishedAt.Year() < 1 ||
			mention.PublishedAt.After(record.SourceUpdatedAt) || len(mention.Text) > 16000 || strings.ContainsRune(mention.Text, 0) {
			return fmt.Errorf("invalid mention publication time or text")
		}
		for _, id := range []string{mention.Account, mention.Parent, mention.Thread, mention.Creator, mention.Campaign} {
			if id != "" && !validSourceIdentifier(id) {
				return fmt.Errorf("invalid mention account or context ID")
			}
		}
		switch record.Stream {
		case "comments", "replies":
			if mention.Parent == "" || mention.Parent == record.SourceID || mention.Thread == record.SourceID {
				return fmt.Errorf("invalid comment or reply context")
			}
		default:
			if mention.Parent != "" || (mention.Thread != "" && mention.Thread != record.SourceID) {
				return fmt.Errorf("invalid post context")
			}
		}
		if record.Stream != "replies" || mention.Account == "" || strings.TrimSpace(mention.Text) == "" {
			mention.HumanResponse = false
		}
		if mention.URL != "" && !validLicensedMentionURL(mention.URL, platform) {
			return fmt.Errorf("invalid mention URL")
		}
		if m := mention.Metrics; m != nil {
			for _, value := range []*int64{m.Likes, m.Comments, m.Shares, m.Views, m.Followers} {
				if value != nil && (*value < 0 || *value > 999999999999999) {
					return fmt.Errorf("invalid mention metric")
				}
			}
		}
		published := mention.PublishedAt.UTC()
		mention.PublishedAt = &published
	}
	payload, err := json.Marshal(mention)
	if err == nil {
		record.Payload = payload
	}
	return err
}

func validLicensedMentionURL(raw, platform string) bool {
	if len(raw) > 2048 || strings.ContainsAny(raw, "\\ \t\r\n") {
		return false
	}
	link, err := url.Parse(raw)
	if err != nil || link.Scheme != "https" || link.User != nil || link.Port() != "" || link.Path == "" {
		return false
	}
	hosts := map[string][]string{
		"x":         {"x.com", "www.x.com", "twitter.com", "www.twitter.com"},
		"tiktok":    {"tiktok.com", "www.tiktok.com"},
		"instagram": {"instagram.com", "www.instagram.com"},
		"youtube":   {"youtube.com", "www.youtube.com", "m.youtube.com", "youtu.be"},
	}
	return slices.Contains(hosts[platform], strings.ToLower(link.Host))
}

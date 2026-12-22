package connectors

import (
	"context"
	"io"
	"net/url"
	"os"
	"strings"
)

type tokenFileFeed struct {
	config  profileConfig
	address *url.URL
}

func (f *tokenFileFeed) ready() bool {
	return f.credential() != ""
}

func (f *tokenFileFeed) credential() string {
	if f.config.SigningKeyEnv != "" && os.Getenv(f.config.SigningKeyEnv) == "" {
		return ""
	}
	if info, err := os.Stat(f.config.TokenFile); err != nil || !info.Mode().IsRegular() {
		return ""
	}
	file, err := os.Open(f.config.TokenFile)
	if err != nil {
		return ""
	}
	defer file.Close()
	info, err := file.Stat()
	if err != nil || !info.Mode().IsRegular() {
		return ""
	}
	const maxTokenBytes = 8192
	raw, err := io.ReadAll(io.LimitReader(file, maxTokenBytes+1))
	if err != nil || len(raw) > maxTokenBytes {
		return ""
	}
	token := strings.TrimSpace(string(raw))
	if strings.ContainsAny(token, "\x00\r\n\t ") {
		return ""
	}
	return token
}

func (f *tokenFileFeed) Fetch(ctx context.Context, checkpoint, cursor string) (Page, error) {
	token := f.credential()
	if token == "" {
		return Page{}, &feedError{code: "CONFIGURATION_REQUIRED"}
	}
	feed, err := makeFeed(f.config, f.address, token)
	if err != nil {
		return Page{}, &feedError{code: "CONFIGURATION_REQUIRED"}
	}
	return feed.Fetch(ctx, checkpoint, cursor)
}

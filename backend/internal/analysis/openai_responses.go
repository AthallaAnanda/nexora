package analysis

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"time"
)

type openAIResponses struct {
	key, model, endpoint string
	client               http.Client
}

func newOpenAIResponses(key, model string, timeout time.Duration) *openAIResponses {
	if key == "" || model == "" {
		return nil
	}
	return &openAIResponses{
		key: key, model: model, endpoint: "https://api.openai.com/v1/responses",
		client: http.Client{Timeout: timeout, CheckRedirect: func(*http.Request, []*http.Request) error {
			return http.ErrUseLastResponse
		}},
	}
}

func (p *openAIResponses) response(ctx context.Context, payload map[string]any, result any) error {
	body, err := json.Marshal(payload)
	if err != nil {
		return err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, p.endpoint, bytes.NewReader(body))
	if err != nil {
		return err
	}
	req.Header.Set("Authorization", "Bearer "+p.key)
	req.Header.Set("Content-Type", "application/json")
	res, err := p.client.Do(req)
	if err != nil {
		return err
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusOK {
		return errors.New("model provider unavailable")
	}
	var response struct {
		Status string
		Output []struct {
			Type, Role string
			Content    []struct{ Type, Text string }
		}
	}
	if err := json.NewDecoder(io.LimitReader(res.Body, 64<<10)).Decode(&response); err != nil || response.Status != "completed" {
		return errors.New("model provider did not complete")
	}
	seen := false
	for _, item := range response.Output {
		if item.Type != "message" || item.Role != "assistant" {
			continue
		}
		for _, content := range item.Content {
			if content.Type != "output_text" || seen || json.Unmarshal([]byte(content.Text), result) != nil {
				return errors.New("model provider returned invalid structured output")
			}
			seen = true
		}
	}
	if !seen {
		return errors.New("model provider returned no structured output")
	}
	return nil
}

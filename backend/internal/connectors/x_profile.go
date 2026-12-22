package connectors

import (
	"context"
	"encoding/json"
	"net/http"
	"net/url"
)

func (f *providerFeed) fetchXProfile(ctx context.Context, state *providerCursor, page *Page) error {
	var result struct {
		Data *struct {
			ID          string `json:"id"`
			Username    string `json:"username"`
			Name        string `json:"name"`
			Description string `json:"description,omitempty"`
			Protected   *bool  `json:"protected,omitempty"`
			Metrics     *struct {
				Followers *int64 `json:"followers_count,omitempty"`
				Following *int64 `json:"following_count,omitempty"`
				Posts     *int64 `json:"tweet_count,omitempty"`
			} `json:"public_metrics,omitempty"`
		}
	}
	address := f.base.JoinPath(f.config.Account)
	address.RawQuery = url.Values{"user.fields": {"description,protected,public_metrics"}}.Encode()
	if err := providerJSON(ctx, http.MethodGet, address, "Authorization", "Bearer "+f.token, nil, &result); err != nil {
		return err
	}
	if result.Data == nil || result.Data.ID != f.config.Account || result.Data.Protected == nil {
		return &feedError{code: "INVALID_PROVIDER_RESPONSE"}
	}
	if *result.Data.Protected {
		result.Data.Username, result.Data.Name, result.Data.Description, result.Data.Metrics = "", "", "", nil
	}
	payload, err := json.Marshal(result.Data)
	if err != nil {
		return err
	}
	page.Records = append(page.Records, Record{Stream: "profiles", SourceID: result.Data.ID, SourceUpdatedAt: state.End, Payload: payload})
	return nil
}

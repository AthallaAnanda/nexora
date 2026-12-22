package discovery

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/json"
	"errors"
	"io"
	"math"
	"net/http"
	"strings"
	"sync"
	"time"
)

const EmbeddingVersion = "discovery-openai-v1"
const EmbeddingDimensions = 512
const EmbeddingBatchSize = 16
const EmbeddingMaxChars = 2000
const MinimumSimilarity = 0.45

type Embedder struct {
	key, model, endpoint string
	client               http.Client
	mu                   sync.Mutex
	queries              map[[32]byte]cachedQuery
}

type cachedQuery struct {
	vector  []float32
	expires time.Time
}

func NewEmbedder(key, model string) *Embedder {
	key, model = strings.TrimSpace(key), strings.TrimSpace(model)
	if key == "" || model == "" {
		return nil
	}
	return &Embedder{
		key: key, model: model, endpoint: "https://api.openai.com/v1/embeddings",
		client: http.Client{Timeout: 15 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error {
			return http.ErrUseLastResponse
		}},
	}
}

func (e *Embedder) Model() string {
	if e == nil {
		return ""
	}
	return e.model
}

// EmbedQuery avoids sending the same authorized search again on each refresh.
func (e *Embedder) EmbedQuery(ctx context.Context, scope, query string) ([]float32, error) {
	key := sha256.Sum256([]byte(scope + "\x00" + strings.TrimSpace(query)))
	e.mu.Lock()
	cached, ok := e.queries[key]
	e.mu.Unlock()
	if ok && time.Now().Before(cached.expires) {
		return cached.vector, nil
	}
	vectors, err := e.Embed(ctx, []string{query})
	if err != nil {
		return nil, err
	}
	now := time.Now()
	e.mu.Lock()
	defer e.mu.Unlock()
	if e.queries == nil {
		e.queries = make(map[[32]byte]cachedQuery)
	}
	var oldestKey [32]byte
	var oldest time.Time
	for id, entry := range e.queries {
		if !now.Before(entry.expires) {
			delete(e.queries, id)
		} else if oldest.IsZero() || entry.expires.Before(oldest) {
			oldestKey, oldest = id, entry.expires
		}
	}
	if len(e.queries) >= 128 {
		delete(e.queries, oldestKey)
	}
	e.queries[key] = cachedQuery{vectors[0], now.Add(5 * time.Minute)}
	return vectors[0], nil
}

func (e *Embedder) Embed(ctx context.Context, inputs []string) ([][]float32, error) {
	if e == nil || len(inputs) == 0 || len(inputs) > EmbeddingBatchSize {
		return nil, errors.New("embedding provider or input unavailable")
	}
	data, err := json.Marshal(struct {
		Input     []string `json:"input"`
		Model     string   `json:"model"`
		Dimension int      `json:"dimensions"`
		Format    string   `json:"encoding_format"`
	}{inputs, e.model, EmbeddingDimensions, "float"})
	if err != nil {
		return nil, err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, e.endpoint, bytes.NewReader(data))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Authorization", "Bearer "+e.key)
	req.Header.Set("Content-Type", "application/json")
	res, err := e.client.Do(req)
	if err != nil {
		return nil, errors.New("embedding request failed")
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusOK {
		return nil, errors.New("embedding provider unavailable")
	}
	var payload struct {
		Data []struct {
			Index     *int
			Embedding []float32
		}
	}
	if err = json.NewDecoder(io.LimitReader(res.Body, 512<<10)).Decode(&payload); err != nil || len(payload.Data) != len(inputs) {
		return nil, errors.New("invalid embedding response")
	}
	vectors := make([][]float32, len(inputs))
	for _, row := range payload.Data {
		if row.Index == nil || *row.Index < 0 || *row.Index >= len(vectors) || vectors[*row.Index] != nil ||
			len(row.Embedding) != EmbeddingDimensions {
			return nil, errors.New("invalid embedding index or dimensions")
		}
		var magnitude float64
		for _, value := range row.Embedding {
			number := float64(value)
			magnitude += number * number
		}
		if magnitude == 0 || math.IsNaN(magnitude) || math.IsInf(magnitude, 0) {
			return nil, errors.New("invalid embedding magnitude")
		}
		vectors[*row.Index] = row.Embedding
	}
	return vectors, nil
}

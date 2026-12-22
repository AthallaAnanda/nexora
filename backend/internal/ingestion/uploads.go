package ingestion

import (
	"context"
	"errors"
	"io"
	"net/url"
	"time"

	"github.com/minio/minio-go/v7"
	"github.com/minio/minio-go/v7/pkg/credentials"
)

const UploadLifetime = 5 * time.Minute
const MaxSalesCSVBytes = 2 * 1024 * 1024

type UploadSignerConfig struct {
	Endpoint, Region, Bucket, AccessKey, SecretKey string
}

type UploadSigner struct {
	client *minio.Client
	bucket string
}

type UploadForm struct {
	URL       string            `json:"url"`
	Fields    map[string]string `json:"fields"`
	ExpiresAt time.Time         `json:"expires_at"`
}

func NewUploadSigner(config UploadSignerConfig) (*UploadSigner, error) {
	endpoint, err := url.Parse(config.Endpoint)
	if err != nil || endpoint.Host == "" || endpoint.User != nil || endpoint.RawQuery != "" || endpoint.Fragment != "" ||
		(endpoint.Path != "" && endpoint.Path != "/") || (endpoint.Scheme != "http" && endpoint.Scheme != "https") {
		return nil, errors.New("invalid S3 endpoint")
	}
	if config.Region == "" || config.AccessKey == "" || config.SecretKey == "" || config.Bucket == "" {
		return nil, errors.New("S3 region, bucket and credentials are required")
	}
	client, err := minio.New(endpoint.Host, &minio.Options{
		Creds: credentials.NewStaticV4(config.AccessKey, config.SecretKey, ""), Secure: endpoint.Scheme == "https",
		Region: config.Region, BucketLookup: minio.BucketLookupPath,
	})
	if err != nil {
		return nil, err
	}
	return &UploadSigner{client: client, bucket: config.Bucket}, nil
}

func (s *UploadSigner) SalesCSV(ctx context.Context, workspaceID, importID string, size int64) (UploadForm, error) {
	if size < 1 || size > MaxSalesCSVBytes {
		return UploadForm{}, errors.New("sales CSV size is outside the supported range")
	}
	expiry := time.Now().UTC().Add(UploadLifetime)
	policy := minio.NewPostPolicy()
	if err := policy.SetBucket(s.bucket); err != nil {
		return UploadForm{}, err
	}
	if err := policy.SetKey(salesCSVKey(workspaceID, importID)); err != nil {
		return UploadForm{}, err
	}
	if err := policy.SetExpires(expiry); err != nil {
		return UploadForm{}, err
	}
	if err := policy.SetContentType("text/csv"); err != nil {
		return UploadForm{}, err
	}
	if err := policy.SetContentLengthRange(size, size); err != nil {
		return UploadForm{}, err
	}
	destination, fields, err := s.client.PresignedPostPolicy(ctx, policy)
	if err != nil {
		return UploadForm{}, err
	}
	return UploadForm{URL: destination.String(), Fields: fields, ExpiresAt: expiry}, nil
}

func salesCSVKey(workspaceID, importID string) string {
	return "sales-imports/" + workspaceID + "/" + importID + "/source.csv"
}

func (s *UploadSigner) readSalesCSV(ctx context.Context, workspaceID, importID string) ([]byte, error) {
	object, err := s.client.GetObject(ctx, s.bucket, salesCSVKey(workspaceID, importID), minio.GetObjectOptions{})
	if err != nil {
		return nil, err
	}
	defer object.Close()
	return io.ReadAll(io.LimitReader(object, MaxSalesCSVBytes+1))
}

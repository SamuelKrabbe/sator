package image

import (
	"context"
	"fmt"
	"io"
	"time"

	"github.com/SamuelKrabbe/calculadora-spv/back/config"
	"github.com/aws/aws-sdk-go-v2/aws"
	awsconfig "github.com/aws/aws-sdk-go-v2/config"
	"github.com/aws/aws-sdk-go-v2/credentials"
	"github.com/aws/aws-sdk-go-v2/service/s3"
	"github.com/aws/aws-sdk-go-v2/service/s3/types"
)

// StorageProvider abstracts away specific vendor implementations.
type StorageProvider interface {
	Upload(ctx context.Context, key string, body io.Reader, size int64, mimeType string) error
	Delete(ctx context.Context, key string) error
	PresignDownloadURL(ctx context.Context, key string, expires time.Duration) (string, error)
}

// S3CompatibleProvider handles any storage engine using the S3 API standard (R2, AWS, MinIO, etc.)
type S3CompatibleProvider struct {
	client  *s3.Client
	presign *s3.PresignClient
	bucket  string
}

// NewS3CompatibleProvider initializes a generic S3-protocol storage driver
func NewS3CompatibleProvider(ctx context.Context, cfg *config.Config) (*S3CompatibleProvider, error) {
	if cfg.StorageEndpoint == "" || cfg.StorageAccessKey == "" || cfg.StorageSecretKey == "" || cfg.StorageBucket == "" {
		return nil, fmt.Errorf("missing critical object storage configurations")
	}

	region := cfg.StorageRegion
	if region == "" {
		region = "auto" // Default fallback for Cloudflare R2
	}

	credProvider := credentials.NewStaticCredentialsProvider(
		cfg.StorageAccessKey,
		cfg.StorageSecretKey,
		"",
	)

	awsCfg, err := awsconfig.LoadDefaultConfig(ctx,
		awsconfig.WithCredentialsProvider(credProvider),
		awsconfig.WithRegion(region),
	)
	if err != nil {
		return nil, fmt.Errorf("failed to load cloud storage configuration: %w", err)
	}

	s3Client := s3.NewFromConfig(awsCfg, func(o *s3.Options) {
		o.BaseEndpoint = aws.String(cfg.StorageEndpoint)
		// Crucial for alternative S3 providers like minio/R2 to avoid subdomain routing issues
		o.UsePathStyle = false
	})

	return &S3CompatibleProvider{
		client:  s3Client,
		presign: s3.NewPresignClient(s3Client),
		bucket:  cfg.StorageBucket,
	}, nil
}

func (s *S3CompatibleProvider) Upload(ctx context.Context, key string, body io.Reader, size int64, mimeType string) error {
	_, err := s.client.PutObject(ctx, &s3.PutObjectInput{
		Bucket:        aws.String(s.bucket),
		Key:           aws.String(key),
		Body:          body,
		ContentLength: aws.Int64(size),
		ContentType:   aws.String(mimeType),
	})
	if err != nil {
		return fmt.Errorf("object storage upload error for key %s: %w", key, err)
	}
	return nil
}

func (s *S3CompatibleProvider) Delete(ctx context.Context, key string) error {
	_, err := s.client.DeleteObject(ctx, &s3.DeleteObjectInput{
		Bucket: aws.String(s.bucket),
		Key:    aws.String(key),
	})
	if err != nil {
		return fmt.Errorf("object storage deletion error for key %s: %w", key, err)
	}
	return nil
}

// EnsureCORS syncs the bucket's CORS policy with the given allowed origins,
// so browsers can fetch() presigned GET URLs directly (needed to embed logos
// as PDF watermarks — an <img> tag doesn't need CORS, but reading the bytes
// via fetch()+blob() does). Bucket-level config changes require an R2 token
// with "Admin Read & Write" permission, one tier above the "Object Read &
// Write" scope the running server uses — so this is NOT called from the
// server's normal startup path. Run it manually via the `sync-cors` CLI
// command (cmd/api/main.go) with a temporarily elevated token instead.
func (s *S3CompatibleProvider) EnsureCORS(ctx context.Context, allowedOrigins []string) error {
	if len(allowedOrigins) == 0 {
		return nil
	}

	_, err := s.client.PutBucketCors(ctx, &s3.PutBucketCorsInput{
		Bucket: aws.String(s.bucket),
		CORSConfiguration: &types.CORSConfiguration{
			CORSRules: []types.CORSRule{
				{
					AllowedMethods: []string{"GET"},
					AllowedOrigins: allowedOrigins,
					AllowedHeaders: []string{"*"},
					MaxAgeSeconds:  aws.Int32(3600),
				},
			},
		},
	})
	if err != nil {
		return fmt.Errorf("failed to configure object storage CORS policy: %w", err)
	}
	return nil
}

func (s *S3CompatibleProvider) PresignDownloadURL(
	ctx context.Context,
	key string,
	expires time.Duration,
) (string, error) {
	result, err := s.presign.PresignGetObject(
		ctx,
		&s3.GetObjectInput{
			Bucket: aws.String(s.bucket),
			Key:    aws.String(key),
		},
		func(opts *s3.PresignOptions) {
			opts.Expires = expires
		},
	)
	if err != nil {
		return "", fmt.Errorf("failed to generate download URL for %q: %w", key, err)
	}

	return result.URL, nil
}

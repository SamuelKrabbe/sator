package main

import (
	"context"
	"errors"
	"fmt"
	"os"

	"github.com/aws/aws-sdk-go-v2/aws"
	"github.com/aws/aws-sdk-go-v2/credentials"
	"github.com/aws/aws-sdk-go-v2/service/s3"
	"github.com/aws/aws-sdk-go-v2/service/s3/types"
)

type bucket struct {
	client *s3.Client
	name   string
}

func openBucket(cfg bucketConfig) bucket {
	return bucket{
		client: s3.New(s3.Options{
			BaseEndpoint: aws.String(cfg.endpoint),
			Region:       "auto",
			Credentials:  credentials.NewStaticCredentialsProvider(cfg.accessKey, cfg.secretKey, ""),
			UsePathStyle: true,
		}),
		name: cfg.bucket,
	}
}

// Keys lista todos os objetos do bucket.
func (b bucket) Keys(ctx context.Context) ([]string, error) {
	var keys []string
	pages := s3.NewListObjectsV2Paginator(b.client, &s3.ListObjectsV2Input{Bucket: aws.String(b.name)})
	for pages.HasMorePages() {
		page, err := pages.NextPage(ctx)
		if err != nil {
			return nil, err
		}
		for _, item := range page.Contents {
			keys = append(keys, aws.ToString(item.Key))
		}
	}
	return keys, nil
}

// Get abre um objeto; quem chama fecha o body.
func (b bucket) Get(ctx context.Context, key string) (object, error) {
	res, err := b.client.GetObject(ctx, &s3.GetObjectInput{Bucket: aws.String(b.name), Key: aws.String(key)})
	if _, gone := errors.AsType[*types.NoSuchKey](err); gone {
		return object{}, errObjectGone
	}
	if err != nil {
		return object{}, err
	}
	return object{key: key, size: aws.ToInt64(res.ContentLength), body: res.Body}, nil
}

// put envia o arquivo e confere no bucket o tamanho gravado, que devolve.
func (b bucket) put(ctx context.Context, key, path string) (int64, error) {
	file, err := os.Open(path)
	if err != nil {
		return 0, fmt.Errorf("open archive: %w", err)
	}
	defer file.Close()
	info, err := file.Stat()
	if err != nil {
		return 0, fmt.Errorf("stat archive: %w", err)
	}

	if _, err := b.client.PutObject(ctx, &s3.PutObjectInput{
		Bucket:        aws.String(b.name),
		Key:           aws.String(key),
		Body:          file,
		ContentLength: aws.Int64(info.Size()),
	}); err != nil {
		return 0, fmt.Errorf("upload backup: %w", err)
	}
	stored, err := b.client.HeadObject(ctx, &s3.HeadObjectInput{Bucket: aws.String(b.name), Key: aws.String(key)})
	if err != nil {
		return 0, fmt.Errorf("check uploaded backup: %w", err)
	}
	if got := aws.ToInt64(stored.ContentLength); got != info.Size() {
		return 0, fmt.Errorf("uploaded backup has %d bytes, want %d", got, info.Size())
	}
	return info.Size(), nil
}

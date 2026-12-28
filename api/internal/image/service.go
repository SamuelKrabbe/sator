package image

import (
	"context"
	"fmt"
	"io"
	"time"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/helpers"
	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
	"github.com/google/uuid"
)

type ImageService struct {
	q       sqlc.Querier
	storage StorageProvider // storage independente de nuvem
}

func NewImageService(q sqlc.Querier, st StorageProvider) *ImageService {
	return &ImageService{q: q, storage: st}
}

func (s *ImageService) UploadAndSave(
	ctx context.Context,
	rawReader io.Reader,
) (ImageModel, error) {
	processed, err := ProcessLogo(rawReader, 1024) // caixa máxima de 1024x1024
	if err != nil {
		return ImageModel{}, err
	}

	// Hash conhecido reaproveita a linha, mas regrava o arquivo: uma linha cujo objeto sumiu
	// do bucket devolveria um logo quebrado a cada reenvio.
	existing, err := s.q.GetImageByHash(ctx, processed.Hash)
	if err == nil {
		if err := s.storage.Upload(ctx, existing.StorageKey, processed.Buffer, processed.Size, processed.MimeType); err != nil {
			return ImageModel{}, fmt.Errorf("cloud storage upload failed: %w", err)
		}
		return FromDB(existing), nil
	}

	storageKey := fmt.Sprintf("api-uploads/%s.png", uuid.New().String())

	if err := s.storage.Upload(ctx, storageKey, processed.Buffer, processed.Size, processed.MimeType); err != nil {
		return ImageModel{}, fmt.Errorf("cloud storage upload failed: %w", err)
	}

	dbImage, err := s.q.CreateImage(ctx, sqlc.CreateImageParams{
		StorageKey: storageKey,
		MimeType:   processed.MimeType,
		Width:      processed.Width,
		Height:     processed.Height,
		Hash:       processed.Hash,
	})
	if err != nil {
		// Apaga o objeto enviado se a linha não for gravada, ou ele fica órfão.
		_ = s.storage.Delete(ctx, storageKey)

		// Um insert concorrente do mesmo hash vence; usa a linha dele em vez de falhar.
		if helpers.IsUniqueViolation(err) {
			existing, getErr := s.q.GetImageByHash(ctx, processed.Hash)
			if getErr == nil {
				return FromDB(existing), nil
			}
		}
		return ImageModel{}, fmt.Errorf("saving image metadata: %w", err)
	}

	return FromDB(dbImage), nil
}

func (s *ImageService) PresignDownloadURL(
	ctx context.Context,
	viewer Viewer,
	id uuid.UUID,
	expires time.Duration,
) (url string, expiresAt time.Time, err error) {
	if err := s.authorizeView(ctx, viewer, id); err != nil {
		return "", time.Time{}, err
	}

	img, err := s.q.GetImageByID(ctx, id)
	if err != nil {
		return "", time.Time{}, myerrors.ErrImageNotFound
	}

	url, err = s.storage.PresignDownloadURL(ctx, img.StorageKey, expires)
	if err != nil {
		return "", time.Time{}, fmt.Errorf("generating download url: %w", err)
	}

	return url, time.Now().Add(expires), nil
}

// PresignDownloadURLs omite ids não resolvidos em vez de falhar o lote: a grade só
// precisa dos logos que resolvem.
func (s *ImageService) PresignDownloadURLs(
	ctx context.Context,
	viewer Viewer,
	ids []uuid.UUID,
	expires time.Duration,
) map[uuid.UUID]PresignedURL {
	results := make(map[uuid.UUID]PresignedURL, len(ids))
	for _, id := range ids {
		url, expiresAt, err := s.PresignDownloadURL(ctx, viewer, id, expires)
		if err != nil {
			continue
		}
		results[id] = PresignedURL{URL: url, ExpiresAt: expiresAt}
	}
	return results
}

func (s *ImageService) DeleteImage(ctx context.Context, id uuid.UUID) error {
	img, err := s.q.GetImageByID(ctx, id)
	if err != nil {
		return myerrors.ErrImageNotFound
	}

	referenced, err := s.q.CheckImageIsReferenced(ctx, id)
	if err != nil {
		return fmt.Errorf("checking image references: %w", err)
	}
	if referenced {
		return myerrors.ErrImageInUse
	}

	if err := s.q.DeleteImage(ctx, id); err != nil {
		return fmt.Errorf("deleting image from db: %w", err)
	}

	if err := s.storage.Delete(ctx, img.StorageKey); err != nil {
		// A linha sumiu; o arquivo agora está órfão no storage.
		fmt.Printf("WARNING: failed to delete storage key %s: %v\n", img.StorageKey, err)
	}

	return nil
}

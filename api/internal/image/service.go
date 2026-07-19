package image

import (
	"context"
	"fmt"
	"io"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/helpers"
	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
	"github.com/google/uuid"
)

type ImageService struct {
	q       sqlc.Querier
	storage StorageProvider // Cloud-agnostic storage
}

func NewImageService(q sqlc.Querier, st StorageProvider) *ImageService {
	return &ImageService{q: q, storage: st}
}

func (s *ImageService) UploadAndSave(
	ctx context.Context,
	rawReader io.Reader,
) (ImageModel, error) {
	// Transform and hash the image
	processed, err := ProcessLogo(rawReader, 1024) // 1024x1024 max bounding box
	if err != nil {
		return ImageModel{}, err
	}

	// Deduplication check: If hash exists, return existing DB record
	existing, err := s.q.GetImageByHash(ctx, processed.Hash)
	if err == nil {
		// Image already exists! No need to upload to cloud storage again.
		return FromDB(existing), nil
	}

	// Generate a unique storage key (e.g., using UUID + extension)
	storageKey := fmt.Sprintf("api-uploads/%s.png", uuid.New().String())

	// Upload to cloud storage (via agnostic interface)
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
		// Rollback cloud upload if DB insertion fails
		_ = s.storage.Delete(ctx, storageKey)

		// Safeguard: If another thread inserted this hash just now, return that record instead of failing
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

	// Delete from cloud storage
	if err := s.storage.Delete(ctx, img.StorageKey); err != nil {
		// The DB row is gone, but the file was orphaned in cloud storage.
		fmt.Printf("WARNING: failed to delete storage key %s: %v\n", img.StorageKey, err)
	}

	return nil
}

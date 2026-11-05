package image

import (
	"context"
	"errors"
	"io"
	"testing"
	"time"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/auth"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
	"github.com/google/uuid"
)

// Implementa sqlc.Querier com embed nil: só os dois métodos que um presign usa são
// reais; qualquer outro gera panic em vez de devolver zero em silêncio.
type fakeQuerier struct {
	sqlc.Querier
	visible      bool
	visibleCalls []sqlc.IsImageVisibleToBrandParams
}

func (f *fakeQuerier) IsImageVisibleToBrand(_ context.Context, arg sqlc.IsImageVisibleToBrandParams) (bool, error) {
	f.visibleCalls = append(f.visibleCalls, arg)
	return f.visible, nil
}

func (f *fakeQuerier) GetImageByID(_ context.Context, id uuid.UUID) (sqlc.Image, error) {
	return sqlc.Image{ID: id, StorageKey: "api-uploads/" + id.String() + ".png"}, nil
}

type fakeStorage struct{}

func (fakeStorage) Upload(context.Context, string, io.Reader, int64, string) error { return nil }
func (fakeStorage) Delete(context.Context, string) error                           { return nil }
func (fakeStorage) PresignDownloadURL(_ context.Context, key string, _ time.Duration) (string, error) {
	return "https://storage.local/" + key, nil
}

func TestPresignDownloadURL_BrandCannotPresignAnUnrelatedImage(t *testing.T) {
	q := &fakeQuerier{visible: false}
	s := NewImageService(q, fakeStorage{})

	viewer := Viewer{SubjectType: auth.PartnerBrandSubjectType, SubjectID: uuid.New()}
	imageID := uuid.New()

	_, _, err := s.PresignDownloadURL(context.Background(), viewer, imageID, time.Minute)
	if !errors.Is(err, myerrors.ErrImageNotFound) {
		t.Fatalf("expected ErrImageNotFound for an image the brand cannot see, got %v", err)
	}
	if len(q.visibleCalls) != 1 || q.visibleCalls[0].BrandID != viewer.SubjectID || q.visibleCalls[0].ImageID != imageID {
		t.Fatalf("expected one visibility check for brand %s and image %s, got %+v", viewer.SubjectID, imageID, q.visibleCalls)
	}
}

func TestPresignDownloadURL_BrandCanPresignAVisibleImage(t *testing.T) {
	s := NewImageService(&fakeQuerier{visible: true}, fakeStorage{})

	viewer := Viewer{SubjectType: auth.PartnerBrandSubjectType, SubjectID: uuid.New()}

	url, _, err := s.PresignDownloadURL(context.Background(), viewer, uuid.New(), time.Minute)
	if err != nil {
		t.Fatalf("expected a visible image to presign, got %v", err)
	}
	if url == "" {
		t.Fatal("expected a presigned url")
	}
}

// O staff opera o console admin sobre todo parceiro, marca e usuário, então a consulta
// de escopo nem pode rodar para ele.
func TestPresignDownloadURL_StaffIsNotScoped(t *testing.T) {
	q := &fakeQuerier{visible: false}
	s := NewImageService(q, fakeStorage{})

	viewer := Viewer{SubjectType: "user", SubjectID: uuid.New()}

	if _, _, err := s.PresignDownloadURL(context.Background(), viewer, uuid.New(), time.Minute); err != nil {
		t.Fatalf("expected a staff session to presign any image, got %v", err)
	}
	if len(q.visibleCalls) != 0 {
		t.Fatalf("expected no visibility check for a staff session, got %+v", q.visibleCalls)
	}
}

func TestPresignDownloadURLs_OmitsImagesTheBrandCannotSee(t *testing.T) {
	s := NewImageService(&fakeQuerier{visible: false}, fakeStorage{})

	viewer := Viewer{SubjectType: auth.PartnerBrandSubjectType, SubjectID: uuid.New()}

	results := s.PresignDownloadURLs(context.Background(), viewer, []uuid.UUID{uuid.New(), uuid.New()}, time.Minute)
	if len(results) != 0 {
		t.Fatalf("expected no urls for a brand that can see neither image, got %d", len(results))
	}
}

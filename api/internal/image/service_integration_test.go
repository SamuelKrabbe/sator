//go:build integration

package image

import (
	"bytes"
	"testing"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/testutil"
)

func TestUploadAndSave_RestoresAFileMissingBehindAKnownHash(t *testing.T) {
	store := testutil.NewMemoryStorage()
	svc := NewImageService(sqlc.New(testutil.Setup(t)), store)
	logo := testutil.PNGBytes(8, 8)

	first, err := svc.UploadAndSave(t.Context(), bytes.NewReader(logo))
	if err != nil {
		t.Fatal(err)
	}
	if err := store.Delete(t.Context(), first.StorageKey); err != nil {
		t.Fatal(err)
	}

	again, err := svc.UploadAndSave(t.Context(), bytes.NewReader(logo))
	if err != nil {
		t.Fatal(err)
	}
	if again.ID != first.ID {
		t.Errorf("dedup broke: got image %s, want %s", again.ID, first.ID)
	}
	if _, ok := store.Get(again.StorageKey); !ok {
		t.Error("the reused row still points to a missing file")
	}
}

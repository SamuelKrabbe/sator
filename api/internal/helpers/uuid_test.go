package helpers

import (
	"net/http"
	"net/http/httptest"
	"testing"

	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
	"github.com/google/uuid"
)

func newRequestWithPathValue(id string) *http.Request {
	req := httptest.NewRequest(http.MethodGet, "/x", nil)
	req.SetPathValue("id", id)
	return req
}

func TestParseUUID_Valid(t *testing.T) {
	want := uuid.New()
	got, err := ParseUUID(newRequestWithPathValue(want.String()))
	if err != nil {
		t.Fatalf("ParseUUID: %v", err)
	}
	if got != want {
		t.Fatalf("got %v, want %v", got, want)
	}
}

func TestParseUUID_Empty(t *testing.T) {
	if _, err := ParseUUID(newRequestWithPathValue("")); err != myerrors.ErrIDRequired {
		t.Fatalf("expected ErrIDRequired, got %v", err)
	}
}

func TestParseUUID_Malformed(t *testing.T) {
	if _, err := ParseUUID(newRequestWithPathValue("not-a-uuid")); err != myerrors.ErrInvalidID {
		t.Fatalf("expected ErrInvalidID, got %v", err)
	}
}

func TestUUIDToPgUUID(t *testing.T) {
	id := uuid.New()
	pg := UUIDToPgUUID(id)
	if !pg.Valid {
		t.Fatal("expected Valid=true for a non-nil UUID")
	}
	if pg.Bytes != id {
		t.Fatalf("bytes mismatch: got %v, want %v", pg.Bytes, id)
	}

	nilPg := UUIDToPgUUID(uuid.UUID{})
	if nilPg.Valid {
		t.Fatal("expected Valid=false for the nil UUID")
	}
}

func TestUUIDPtrToStringPtr(t *testing.T) {
	if got := UUIDPtrToStringPtr(nil); got != nil {
		t.Fatalf("expected nil for a nil pointer, got %v", got)
	}

	id := uuid.New()
	got := UUIDPtrToStringPtr(&id)
	if got == nil || *got != id.String() {
		t.Fatalf("expected %q, got %v", id.String(), got)
	}
}

package helpers

import (
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
)

func TestWriteErrorCodeIncludesCode(t *testing.T) {
	rec := httptest.NewRecorder()
	WriteErrorCode(rec, http.StatusForbidden, myerrors.ErrPartnerInactive, "partner_inactive")

	var body struct {
		Status int    `json:"status"`
		Error  string `json:"error"`
		Code   string `json:"code"`
	}
	if err := json.NewDecoder(rec.Body).Decode(&body); err != nil {
		t.Fatalf("decode: %v", err)
	}
	if body.Code != "partner_inactive" {
		t.Errorf("code = %q, want %q", body.Code, "partner_inactive")
	}
	if body.Status != http.StatusForbidden {
		t.Errorf("status = %d, want 403", body.Status)
	}
}

func TestWriteErrorOmitsCode(t *testing.T) {
	rec := httptest.NewRecorder()
	WriteError(rec, http.StatusNotFound, errors.New("nope"))

	if strings.Contains(rec.Body.String(), `"code"`) {
		t.Errorf("WriteError must not emit a code field, got %s", rec.Body.String())
	}
}

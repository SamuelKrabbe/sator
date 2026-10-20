package helpers

import (
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

type testPayload struct {
	Name string `json:"name" validate:"required"`
}

type slugPayload struct {
	Slug string `json:"slug" validate:"required,slug"`
}

type sha256Payload struct {
	Hash string `json:"hash" validate:"required,sha256hex"`
}

type urlPayload struct {
	URL string `json:"url" validate:"httpurl"`
}

func newJSONRequest(body string) *http.Request {
	return httptest.NewRequest(http.MethodPost, "/", strings.NewReader(body))
}

func TestParseJSON_Valid(t *testing.T) {
	var p testPayload
	if err := ParseJSON(newJSONRequest(`{"name":"cultivar"}`), &p); err != nil {
		t.Fatalf("ParseJSON: %v", err)
	}
	if p.Name != "cultivar" {
		t.Fatalf("got %q", p.Name)
	}
}

func TestParseJSON_RejectsUnknownFields(t *testing.T) {
	var p testPayload
	err := ParseJSON(newJSONRequest(`{"name":"cultivar","extra":"nope"}`), &p)
	if err == nil {
		t.Fatal("expected an error for an unknown field, got nil")
	}
}

func TestParseJSON_RunsStructValidation(t *testing.T) {
	var p testPayload
	err := ParseJSON(newJSONRequest(`{"name":""}`), &p)
	if err == nil {
		t.Fatal("expected a validation error for empty required field, got nil")
	}
}

func TestParseJSON_MissingBody(t *testing.T) {
	req := httptest.NewRequest(http.MethodPost, "/", nil)
	req.Body = nil
	var p testPayload
	if err := ParseJSON(req, &p); err == nil {
		t.Fatal("expected an error for a nil body, got nil")
	}
}

func TestParseJSON_MalformedJSON(t *testing.T) {
	var p testPayload
	if err := ParseJSON(newJSONRequest(`{not json`), &p); err == nil {
		t.Fatal("expected a decode error for malformed JSON, got nil")
	}
}

func TestParseJSON_RejectsOversizedBody(t *testing.T) {
	body := `{"name":"` + strings.Repeat("A", MaxJSONBodyBytes+1) + `"}`
	var p testPayload
	if err := ParseJSON(newJSONRequest(body), &p); err == nil {
		t.Fatal("expected an error for a body over the size cap, got nil")
	}
}

func TestValidateStruct(t *testing.T) {
	if err := ValidateStruct(&testPayload{Name: "ok"}); err != nil {
		t.Fatalf("expected valid struct to pass, got %v", err)
	}
	if err := ValidateStruct(&testPayload{Name: ""}); err == nil {
		t.Fatal("expected empty required field to fail validation")
	}
}

func TestSlugValidator(t *testing.T) {
	valid := []string{"abc", "abc-def", "a1-b2-c3", "single"}
	for _, s := range valid {
		if err := ValidateStruct(&slugPayload{Slug: s}); err != nil {
			t.Errorf("expected %q to be a valid slug, got %v", s, err)
		}
	}

	invalid := []string{"ABC", "abc def", "-abc", "abc-", "abc--def", "abc_def", ""}
	for _, s := range invalid {
		if err := ValidateStruct(&slugPayload{Slug: s}); err == nil {
			t.Errorf("expected %q to be rejected as a slug", s)
		}
	}
}

func TestSHA256HexValidator(t *testing.T) {
	valid := strings.Repeat("0123456789abcdef", 4)
	if err := ValidateStruct(&sha256Payload{Hash: valid}); err != nil {
		t.Errorf("expected %q to be a valid sha256, got %v", valid, err)
	}

	invalid := []string{
		strings.ToUpper(valid),
		valid[:63],
		valid + "0",
		"0x" + valid[:62],
		strings.Repeat("g", 64),
		"",
	}
	for _, h := range invalid {
		if err := ValidateStruct(&sha256Payload{Hash: h}); err == nil {
			t.Errorf("expected %q to be rejected as a sha256", h)
		}
	}
}

func TestHTTPURLValidator(t *testing.T) {
	valid := []string{"http://example.com", "https://example.com/path?x=1", ""}
	for _, u := range valid {
		if err := ValidateStruct(&urlPayload{URL: u}); err != nil {
			t.Errorf("expected %q to be a valid httpurl, got %v", u, err)
		}
	}

	invalid := []string{"ftp://example.com", "not a url", "javascript:alert(1)"}
	for _, u := range invalid {
		if err := ValidateStruct(&urlPayload{URL: u}); err == nil {
			t.Errorf("expected %q to be rejected as an httpurl", u)
		}
	}
}

func TestWriteJSON(t *testing.T) {
	rec := httptest.NewRecorder()
	if err := WriteJSON(rec, http.StatusCreated, map[string]string{"a": "b"}); err != nil {
		t.Fatalf("WriteJSON: %v", err)
	}
	if rec.Code != http.StatusCreated {
		t.Fatalf("expected 201, got %d", rec.Code)
	}
	if !strings.Contains(rec.Body.String(), `"a":"b"`) {
		t.Fatalf("unexpected body: %s", rec.Body.String())
	}
}

func TestWriteError_ClientErrorEchoesMessage(t *testing.T) {
	rec := httptest.NewRecorder()
	WriteError(rec, http.StatusBadRequest, io.ErrUnexpectedEOF)

	if rec.Code != http.StatusBadRequest {
		t.Fatalf("expected 400, got %d", rec.Code)
	}
	if !strings.Contains(rec.Body.String(), io.ErrUnexpectedEOF.Error()) {
		t.Fatalf("expected client-error body to include original message, got %s", rec.Body.String())
	}
}

func TestWriteError_ServerErrorHidesMessage(t *testing.T) {
	sensitive := "pq: password authentication failed for user \"admin\""
	rec := httptest.NewRecorder()
	WriteError(rec, http.StatusInternalServerError, &testErr{msg: sensitive})

	if rec.Code != http.StatusInternalServerError {
		t.Fatalf("expected 500, got %d", rec.Code)
	}
	if strings.Contains(rec.Body.String(), sensitive) {
		t.Fatalf("internal error detail leaked to client: %s", rec.Body.String())
	}
	if !strings.Contains(rec.Body.String(), "internal server error") {
		t.Fatalf("expected generic message in body, got %s", rec.Body.String())
	}
}

func TestWriteError_ServerErrorKeepsItsCode(t *testing.T) {
	rec := httptest.NewRecorder()
	WriteErrorCode(rec, http.StatusServiceUnavailable, &testErr{msg: "dial tcp 10.0.0.7:8080: refused"}, "reader_unavailable")

	if strings.Contains(rec.Body.String(), "10.0.0.7") {
		t.Fatalf("upstream detail leaked to client: %s", rec.Body.String())
	}
	if !strings.Contains(rec.Body.String(), `"code":"reader_unavailable"`) {
		t.Fatalf("expected the code in the body, got %s", rec.Body.String())
	}
}

type testErr struct{ msg string }

func (e *testErr) Error() string { return e.msg }

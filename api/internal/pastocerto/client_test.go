package pastocerto

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
)

const piataURL = "https://www.pastocerto.com/details/12/brs-piata"

func TestAllowedURL(t *testing.T) {
	if got, ok := AllowedURL(" https://www.pastocerto.com/details/12/brs-piata?utm=x "); !ok || got != piataURL {
		t.Errorf("AllowedURL = %q, %v", got, ok)
	}
	for _, in := range []string{
		"http://www.pastocerto.com/details/12",
		"https://pastocerto.com/details/12",
		"https://www.pastocerto.com.evil.example/details/12",
		"https://www.pastocerto.com/details/",
		"https://www.pastocerto.com/",
		"https://u@www.pastocerto.com/details/12",
		"pastocerto.com/details/12",
	} {
		if _, ok := AllowedURL(in); ok {
			t.Errorf("AllowedURL(%q) allowed", in)
		}
	}
}

func readerStub(t *testing.T, status int, body string) *Client {
	t.Helper()
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/read" || r.Header.Get("Authorization") != "Bearer tok" {
			t.Errorf("reader got %s %s, auth %q", r.Method, r.URL.Path, r.Header.Get("Authorization"))
		}
		var req struct{ URL string }
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil || req.URL != piataURL {
			t.Errorf("reader got url %q, err %v", req.URL, err)
		}
		w.WriteHeader(status)
		if _, err := w.Write([]byte(body)); err != nil {
			t.Error(err)
		}
	}))
	t.Cleanup(srv.Close)
	return NewClient(srv.URL+"/", "tok")
}

func TestClient_ReturnsThePairs(t *testing.T) {
	c := readerStub(t, http.StatusOK, `{"pairs":[{"tab":"AGRONOMIA","label":"Tolerância a seca","value":"Alta"}]}`)
	pairs, err := c.Read(context.Background(), piataURL)
	if err != nil {
		t.Fatal(err)
	}
	if len(pairs) != 1 || pairs[0].Value != "Alta" {
		t.Fatalf("pairs = %+v", pairs)
	}
}

func TestClient_MapsReaderFailures(t *testing.T) {
	cases := []struct {
		status int
		body   string
		want   error
	}{
		{http.StatusGatewayTimeout, `{"code":"page_not_loaded"}`, myerrors.ErrPastoCertoNotLoaded},
		{http.StatusBadRequest, `{"code":"url_not_allowed"}`, myerrors.ErrPastoCertoURLInvalid},
		{http.StatusUnauthorized, `{"code":"unauthorized"}`, myerrors.ErrReaderUnavailable},
		{http.StatusBadGateway, `{"code":"site_unreachable"}`, myerrors.ErrPastoCertoUnreachable},
		{http.StatusBadGateway, `{"code":"read_failed"}`, myerrors.ErrReaderUnavailable},
		{http.StatusBadGateway, `<html>Railway</html>`, myerrors.ErrReaderUnavailable},
	}
	for _, c := range cases {
		_, err := readerStub(t, c.status, c.body).Read(context.Background(), piataURL)
		if !errors.Is(err, c.want) {
			t.Errorf("%d %s: err = %v, want %v", c.status, c.body, err, c.want)
		}
	}
}

func TestClient_WithoutConfigIsUnavailable(t *testing.T) {
	for _, c := range []*Client{NewClient("", "tok"), NewClient("http://reader", "")} {
		if _, err := c.Read(context.Background(), piataURL); !errors.Is(err, myerrors.ErrReaderUnavailable) {
			t.Errorf("err = %v, want ErrReaderUnavailable", err)
		}
	}
}

type fakeReader struct {
	pairs []Pair
	err   error
	calls int
}

func (f *fakeReader) Read(context.Context, string) ([]Pair, error) {
	f.calls++
	return f.pairs, f.err
}

func callRead(t *testing.T, h *Handler, body string) *httptest.ResponseRecorder {
	t.Helper()
	rec := httptest.NewRecorder()
	h.Read(rec, httptest.NewRequest(http.MethodPost, "/pasto-certo/read", strings.NewReader(body)))
	return rec
}

func errorCode(t *testing.T, rec *httptest.ResponseRecorder) string {
	t.Helper()
	var body struct{ Code string }
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatalf("decode %q: %v", rec.Body, err)
	}
	return body.Code
}

func TestHandler_RejectsAForeignLinkWithoutWakingTheReader(t *testing.T) {
	f := &fakeReader{}
	rec := callRead(t, NewHandler(f), `{"url":"https://example.com/details/1"}`)
	if rec.Code != http.StatusBadRequest || errorCode(t, rec) != "pasto_certo_url_invalid" {
		t.Fatalf("got %d %s", rec.Code, rec.Body)
	}
	if f.calls != 0 {
		t.Fatal("reader was called")
	}
}

func TestHandler_AnswersTheMappedPage(t *testing.T) {
	rec := callRead(t, NewHandler(&fakeReader{pairs: fixture(t, "piata")}), `{"url":"`+piataURL+`"}`)
	if rec.Code != http.StatusOK {
		t.Fatalf("got %d %s", rec.Code, rec.Body)
	}
	var body struct{ Data Result }
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	if body.Data.SourceURL != piataURL || body.Data.Values.DroughtTolerance == nil || *body.Data.Values.DroughtTolerance != 5 {
		t.Fatalf("data = %+v", body.Data)
	}
}

func TestHandler_ReportsAReaderFailureByCode(t *testing.T) {
	rec := callRead(t, NewHandler(&fakeReader{err: myerrors.ErrPastoCertoNotLoaded}), `{"url":"`+piataURL+`"}`)
	if rec.Code != http.StatusGatewayTimeout || errorCode(t, rec) != "pasto_certo_not_loaded" {
		t.Fatalf("got %d %s", rec.Code, rec.Body)
	}
	rec = callRead(t, NewHandler(&fakeReader{pairs: []Pair{{Label: "Nome comum", Value: "X"}}}), `{"url":"`+piataURL+`"}`)
	if rec.Code != http.StatusBadGateway || errorCode(t, rec) != "pasto_certo_page_unrecognised" {
		t.Fatalf("got %d %s", rec.Code, rec.Body)
	}
}

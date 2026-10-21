package main

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

type fakeReader struct {
	gotURL string
	pairs  []Pair
	err    error
}

func (f *fakeReader) Read(_ context.Context, pageURL string) ([]Pair, error) {
	f.gotURL = pageURL
	return f.pairs, f.err
}

func post(t *testing.T, h http.Handler, token, body string) *httptest.ResponseRecorder {
	t.Helper()
	req := httptest.NewRequest(http.MethodPost, "/read", strings.NewReader(body))
	if token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
	}
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	return rec
}

func code(t *testing.T, rec *httptest.ResponseRecorder) string {
	t.Helper()
	var body struct{ Code string }
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatalf("decode %q: %v", rec.Body.String(), err)
	}
	return body.Code
}

const piata = `{"url":"https://www.pastocerto.com/details/12/brs-piata"}`

func TestRead_RequiresTheToken(t *testing.T) {
	for _, token := range []string{"", "wrong"} {
		f := &fakeReader{}
		rec := post(t, newServer("secret", f).routes(), token, piata)
		if rec.Code != http.StatusUnauthorized {
			t.Errorf("token %q: status = %d, want 401", token, rec.Code)
		}
		if f.gotURL != "" {
			t.Errorf("token %q: reader ran", token)
		}
	}
}

func TestAllowedURL(t *testing.T) {
	ok := map[string]string{
		"https://www.pastocerto.com/details/12/brs-piata":            "https://www.pastocerto.com/details/12/brs-piata",
		"  https://www.pastocerto.com/details/12/brs-piata?x=1#top ": "https://www.pastocerto.com/details/12/brs-piata",
	}
	for in, want := range ok {
		got, allowed := allowedURL(in)
		if !allowed || got != want {
			t.Errorf("allowedURL(%q) = %q, %v; want %q, true", in, got, allowed, want)
		}
	}
	for _, in := range []string{
		"http://www.pastocerto.com/details/12/brs-piata",
		"https://pastocerto.com/details/12/brs-piata",
		"https://www.pastocerto.com.evil.example/details/12",
		"https://www.pastocerto.com:8443/details/12",
		"https://user@www.pastocerto.com/details/12",
		"https://www.pastocerto.com/",
		"https://www.pastocerto.com/details/",
		"https://pasto-certo.cnpgc.embrapa.br/api/plant/list/0",
		"https://169.254.169.254/details/1",
		"file:///etc/passwd",
		"",
	} {
		if _, allowed := allowedURL(in); allowed {
			t.Errorf("allowedURL(%q) allowed", in)
		}
	}
}

func TestRead_RejectsAForeignURLBeforeOpeningIt(t *testing.T) {
	f := &fakeReader{}
	rec := post(t, newServer("secret", f).routes(), "secret", `{"url":"http://localhost:8080/details/1"}`)
	if rec.Code != http.StatusBadRequest || code(t, rec) != "url_not_allowed" {
		t.Fatalf("got %d %s, want 400 url_not_allowed", rec.Code, rec.Body)
	}
	if f.gotURL != "" {
		t.Fatal("reader ran on a foreign URL")
	}
}

func TestRead_ReturnsThePairs(t *testing.T) {
	f := &fakeReader{pairs: []Pair{{Tab: "AGRONOMIA", Label: "Tolerância a seca", Value: "Alta"}}}
	rec := post(t, newServer("secret", f).routes(), "secret", piata)
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d %s", rec.Code, rec.Body)
	}
	var body struct{ Pairs []Pair }
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	if len(body.Pairs) != 1 || body.Pairs[0] != f.pairs[0] {
		t.Fatalf("pairs = %+v", body.Pairs)
	}
	if f.gotURL != "https://www.pastocerto.com/details/12/brs-piata" {
		t.Fatalf("reader got %q", f.gotURL)
	}
}

func TestRead_ReportsFailures(t *testing.T) {
	cases := []struct {
		err    error
		status int
		code   string
	}{
		{ErrPageNotLoaded, http.StatusGatewayTimeout, "page_not_loaded"},
		{context.DeadlineExceeded, http.StatusGatewayTimeout, "page_not_loaded"},
		{ErrSiteUnreachable, http.StatusBadGateway, "site_unreachable"},
		{errors.New("chrome crashed"), http.StatusBadGateway, "read_failed"},
	}
	for _, c := range cases {
		rec := post(t, newServer("secret", &fakeReader{err: c.err}).routes(), "secret", piata)
		if rec.Code != c.status || code(t, rec) != c.code {
			t.Errorf("%v: got %d %s, want %d %s", c.err, rec.Code, rec.Body, c.status, c.code)
		}
	}
}

func TestRead_RejectsABadBody(t *testing.T) {
	rec := post(t, newServer("secret", &fakeReader{}).routes(), "secret", `{"url":`)
	if rec.Code != http.StatusBadRequest || code(t, rec) != "invalid_body" {
		t.Fatalf("got %d %s", rec.Code, rec.Body)
	}
}

package translation

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

func TestDeepLClient_SendsAuthHeaderAndTargetCode(t *testing.T) {
	var gotAuth, gotMethod, gotTarget, gotText string

	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		gotAuth = r.Header.Get("Authorization")
		gotMethod = r.Method
		if err := r.ParseForm(); err != nil {
			t.Fatalf("parse form: %v", err)
		}
		gotTarget = r.PostForm.Get("target_lang")
		gotText = r.PostForm.Get("text")
		w.WriteHeader(http.StatusOK)
		w.Write([]byte(`{"translations":[{"detected_source_language":"PT","text":"Bunch grass"}]}`))
	}))
	defer srv.Close()

	client := NewDeepLClient("test-key", srv.URL, 5*time.Second)

	text, detected, err := client.Translate(context.Background(), "Touceira", LangEN)
	if err != nil {
		t.Fatalf("Translate: %v", err)
	}
	if gotMethod != http.MethodPost {
		t.Errorf("method = %q, want POST", gotMethod)
	}
	if gotAuth != "DeepL-Auth-Key test-key" {
		t.Errorf("Authorization = %q, want %q", gotAuth, "DeepL-Auth-Key test-key")
	}
	if gotTarget != "EN-US" {
		t.Errorf("target_lang = %q, want EN-US", gotTarget)
	}
	if gotText != "Touceira" {
		t.Errorf("text = %q, want %q", gotText, "Touceira")
	}
	if text != "Bunch grass" {
		t.Errorf("text = %q, want %q", text, "Bunch grass")
	}
	if detected != LangPT {
		t.Errorf("detected = %q, want pt", detected)
	}
}

func TestDeepLClient_MapsDetectedSourceLanguages(t *testing.T) {
	cases := []struct {
		deeplCode string
		want      Lang
	}{
		{"PT", LangPT},
		{"PT-BR", LangPT},
		{"EN-US", LangEN},
		{"EN-GB", LangEN},
		{"EN", LangEN},
		{"ES", LangES},
		{"FR", Lang("fr")},
	}

	for _, tc := range cases {
		srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			w.WriteHeader(http.StatusOK)
			w.Write([]byte(`{"translations":[{"detected_source_language":"` + tc.deeplCode + `","text":"x"}]}`))
		}))

		client := NewDeepLClient("test-key", srv.URL, 5*time.Second)
		_, detected, err := client.Translate(context.Background(), "x", LangEN)
		srv.Close()

		if err != nil {
			t.Fatalf("Translate (%s): %v", tc.deeplCode, err)
		}
		if detected != tc.want {
			t.Errorf("detected(%s) = %q, want %q", tc.deeplCode, detected, tc.want)
		}
	}
}

func TestDeepLClient_ErrorOnNon2xx(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusUnauthorized)
		w.Write([]byte(`{"message":"invalid api key"}`))
	}))
	defer srv.Close()

	client := NewDeepLClient("bad-key", srv.URL, 5*time.Second)

	_, _, err := client.Translate(context.Background(), "Touceira", LangEN)
	if err == nil {
		t.Fatal("expected error for 401 response, got nil")
	}
	if got := err.Error(); !strings.Contains(got, "401") {
		t.Errorf("error %q does not mention the status code", got)
	}
}

func TestDeepLClient_DefaultsBaseURLWhenEmpty(t *testing.T) {
	client := NewDeepLClient("test-key", "", 5*time.Second)
	if client.baseURL == "" {
		t.Fatal("baseURL is empty, want the default DeepL endpoint")
	}
}

package helpers

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

func TestResendSender_SendHTML(t *testing.T) {
	var gotAuth, gotMethod string
	var gotBody struct {
		From    string   `json:"from"`
		To      []string `json:"to"`
		Subject string   `json:"subject"`
		HTML    string   `json:"html"`
	}

	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		gotAuth = r.Header.Get("Authorization")
		gotMethod = r.Method
		json.NewDecoder(r.Body).Decode(&gotBody)
		w.WriteHeader(http.StatusOK)
	}))
	defer srv.Close()

	sender := NewResendSender("test-key", 5*time.Second)
	sender.baseURL = srv.URL

	if err := sender.SendHTML(context.Background(), "from@test.local", "to@test.local", "Subject", "<p>body</p>"); err != nil {
		t.Fatalf("SendHTML returned error: %v", err)
	}

	if gotMethod != http.MethodPost {
		t.Errorf("method = %q, want POST", gotMethod)
	}
	if gotAuth != "Bearer test-key" {
		t.Errorf("Authorization = %q, want %q", gotAuth, "Bearer test-key")
	}
	if gotBody.From != "from@test.local" || len(gotBody.To) != 1 || gotBody.To[0] != "to@test.local" || gotBody.Subject != "Subject" {
		t.Errorf("unexpected body: %+v", gotBody)
	}
}

func TestResendSender_ErrorResponse(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusUnauthorized)
		w.Write([]byte(`{"message":"invalid api key"}`))
	}))
	defer srv.Close()

	sender := NewResendSender("bad-key", 5*time.Second)
	sender.baseURL = srv.URL

	if err := sender.SendHTML(context.Background(), "from@test.local", "to@test.local", "Subject", "<p>body</p>"); err == nil {
		t.Fatal("expected error for 401 response, got nil")
	}
}

func TestResendSender_TimeoutBounded(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		time.Sleep(2 * time.Second)
		w.WriteHeader(http.StatusOK)
	}))
	defer srv.Close()

	sender := NewResendSender("test-key", 100*time.Millisecond)
	sender.baseURL = srv.URL

	start := time.Now()
	err := sender.SendHTML(context.Background(), "from@test.local", "to@test.local", "Subject", "<p>body</p>")
	elapsed := time.Since(start)

	if err == nil {
		t.Fatal("expected timeout error, got nil")
	}
	if elapsed > 1*time.Second {
		t.Fatalf("SendHTML did not respect timeout: took %v for a 100ms budget", elapsed)
	}
}

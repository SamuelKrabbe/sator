package main

import (
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

var (
	midMonth = time.Date(2026, 12, 29, 6, 0, 0, 0, time.UTC)
	firstDay = time.Date(2027, 1, 1, 6, 0, 0, 0, time.UTC)
	ok       = result{key: "sator-2027-01-01T060000Z.tar.age", size: 2 << 20, tables: 23, images: 21}
)

func TestMessage_FailureAlwaysMailsTheCause(t *testing.T) {
	subject, text, send := message(midMonth, result{}, errors.New("pg_dump: connection refused"))
	if !send || !strings.Contains(subject, "FALHOU") || !strings.Contains(text, "connection refused") {
		t.Errorf("send=%v subject=%q text=%q", send, subject, text)
	}
}

func TestMessage_SuccessMailsOnlyOnTheFirstOfTheMonth(t *testing.T) {
	if _, _, send := message(midMonth, ok, nil); send {
		t.Error("mailed on an ordinary day")
	}
	_, text, send := message(firstDay, ok, nil)
	if !send || !strings.Contains(text, ok.key) || !strings.Contains(text, "23") || !strings.Contains(text, "21") {
		t.Errorf("send=%v text=%q", send, text)
	}
}

func TestSend_PostsToResend(t *testing.T) {
	var auth string
	var body struct {
		From, Subject, Text string
		To                  []string
	}
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		auth = r.Header.Get("Authorization")
		raw, _ := io.ReadAll(r.Body)
		if err := json.Unmarshal(raw, &body); err != nil {
			t.Error(err)
		}
	}))
	defer srv.Close()

	m := mailer{cfg: emailConfig{"rk", "a@example.com", "b@example.com"}, client: srv.Client(), url: srv.URL}
	if err := m.send(t.Context(), "assunto", "texto"); err != nil {
		t.Fatal(err)
	}
	if auth != "Bearer rk" || body.From != "a@example.com" || len(body.To) != 1 || body.To[0] != "b@example.com" || body.Subject != "assunto" || body.Text != "texto" {
		t.Errorf("auth=%q body=%+v", auth, body)
	}
}

func TestSend_ReportsARefusal(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		http.Error(w, "domain not verified", http.StatusForbidden)
	}))
	defer srv.Close()

	err := mailer{client: srv.Client(), url: srv.URL}.send(t.Context(), "s", "t")
	if err == nil || !strings.Contains(err.Error(), "domain not verified") {
		t.Errorf("err = %v", err)
	}
}

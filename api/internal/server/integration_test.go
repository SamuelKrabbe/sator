//go:build integration

package server

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"log/slog"
	"mime/multipart"
	"net/http"
	"net/http/cookiejar"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/SamuelKrabbe/calculadora-spv/back/config"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/testutil"
	"github.com/jackc/pgx/v5/pgxpool"
)

const (
	ownerEmail    = "owner@test.local"
	ownerPassword = "owner-super-secret-password-123"
	testOrigin    = "https://test.local"
)

type testEnv struct {
	baseURL string
	api     string // e.g. "/api/vdev"
	client  *http.Client
	pool    *pgxpool.Pool
}

func newTestEnv(t *testing.T) *testEnv {
	t.Helper()
	pool := testutil.Setup(t)

	// Saving cultivar detail text calls DeepL, so the harness points the
	// client at a local stub. Without this the suite would hit the real API
	// with whatever key the environment happens to carry.
	deepl := newFakeDeepL(t)

	cfg := &config.Config{
		AppName:                "Sator Test",
		JWTSecret:              "integration-test-secret-value-at-least-32-bytes",
		JWTExpiration:          15 * time.Minute,
		RefreshTokenExpiration: 7 * 24 * time.Hour,
		AllowedOrigins:         []string{testOrigin},
		AllowedInviteOrigins:   []string{testOrigin},
		IsDev:                  true,
		SuperuserEmail:         ownerEmail,
		SuperuserPassword:      ownerPassword,
		ImagePresignExpiry:     15 * time.Minute,
		DeepLAPIKey:            "integration-test-key",
		DeepLBaseURL:           deepl,
		TranslationTimeout:     5 * time.Second,
	}

	logger := slog.New(slog.NewTextHandler(io.Discard, nil))
	srv := NewServer(cfg, pool, logger)
	srv.storage = testutil.NewMemoryStorage()

	if err := srv.MapHandlers(context.Background()); err != nil {
		t.Fatalf("MapHandlers: %v", err)
	}

	ts := httptest.NewServer(srv.handler)
	t.Cleanup(ts.Close)

	jar, err := cookiejar.New(nil)
	if err != nil {
		t.Fatalf("cookiejar.New: %v", err)
	}

	return &testEnv{
		baseURL: ts.URL,
		api:     ts.URL + "/api/" + trimMajor(srv.apiVersion()),
		client:  &http.Client{Jar: jar},
		pool:    pool,
	}
}

// newFakeDeepL stands in for the DeepL API and returns its base URL. It
// reports every source as Portuguese and prefixes the target code onto the
// text, so an assertion can tell the three locale columns apart.
func newFakeDeepL(t *testing.T) string {
	t.Helper()

	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if err := r.ParseForm(); err != nil {
			t.Errorf("fake deepl: parse form: %v", err)
			w.WriteHeader(http.StatusBadRequest)
			return
		}
		target := r.PostForm.Get("target_lang")
		text := r.PostForm.Get("text")
		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(map[string]any{
			"translations": []map[string]string{
				{"detected_source_language": "PT", "text": target + ":" + text},
			},
		})
	}))
	t.Cleanup(srv.Close)

	return srv.URL
}

// trimMajor turns "vX" already computed by apiVersion into just that
// segment -- apiVersion() already returns "vX", kept as a no-op passthrough
// for readability at call sites.
func trimMajor(v string) string { return v }

// newClient returns a fresh cookie-jar'd client sharing the same server
// (used for a second "session", e.g. a different logged-in user or a brand).
func (e *testEnv) newClient(t *testing.T) *http.Client {
	t.Helper()
	jar, err := cookiejar.New(nil)
	if err != nil {
		t.Fatalf("cookiejar.New: %v", err)
	}
	return &http.Client{Jar: jar}
}

type apiResponse struct {
	Status int             `json:"status"`
	Data   json.RawMessage `json:"data"`
	Error  string          `json:"error"`
	Code   string          `json:"code"`
}

func (e *testEnv) do(t *testing.T, client *http.Client, method, path string, body io.Reader, contentType string) (*http.Response, apiResponse) {
	t.Helper()
	req, err := http.NewRequest(method, e.api+path, body)
	if err != nil {
		t.Fatalf("new request: %v", err)
	}
	if contentType != "" {
		req.Header.Set("Content-Type", contentType)
	}
	req.Header.Set("Origin", testOrigin)

	resp, err := client.Do(req)
	if err != nil {
		t.Fatalf("%s %s: %v", method, path, err)
	}
	defer resp.Body.Close()

	raw, err := io.ReadAll(resp.Body)
	if err != nil {
		t.Fatalf("reading response body: %v", err)
	}

	var parsed apiResponse
	if len(raw) > 0 {
		if err := json.Unmarshal(raw, &parsed); err != nil {
			t.Fatalf("decoding envelope for %s %s: %v\nbody: %s", method, path, err, raw)
		}
	}
	return resp, parsed
}

func (e *testEnv) doJSON(t *testing.T, client *http.Client, method, path string, body any) (*http.Response, apiResponse) {
	t.Helper()
	var reader io.Reader
	if body != nil {
		b, err := json.Marshal(body)
		if err != nil {
			t.Fatalf("marshal request body: %v", err)
		}
		reader = bytes.NewReader(b)
	}
	return e.do(t, client, method, path, reader, "application/json")
}

// multipartBody builds a multipart/form-data body from string fields plus
// one optional file field, mirroring what every logo/avatar upload endpoint
// expects (helpers.ParseMultipartForm on the server side).
func multipartBody(t *testing.T, fields map[string]string, fileField, fileName string, fileContent []byte) (io.Reader, string) {
	t.Helper()
	var buf bytes.Buffer
	w := multipart.NewWriter(&buf)

	for k, v := range fields {
		if err := w.WriteField(k, v); err != nil {
			t.Fatalf("writing field %s: %v", k, err)
		}
	}

	if fileField != "" {
		fw, err := w.CreateFormFile(fileField, fileName)
		if err != nil {
			t.Fatalf("creating form file: %v", err)
		}
		if _, err := fw.Write(fileContent); err != nil {
			t.Fatalf("writing file content: %v", err)
		}
	}

	if err := w.Close(); err != nil {
		t.Fatalf("closing multipart writer: %v", err)
	}
	return &buf, w.FormDataContentType()
}

func (e *testEnv) doMultipart(t *testing.T, client *http.Client, method, path string, fields map[string]string, fileField, fileName string, fileContent []byte) (*http.Response, apiResponse) {
	t.Helper()
	body, contentType := multipartBody(t, fields, fileField, fileName, fileContent)
	return e.do(t, client, method, path, body, contentType)
}

func mustField[T any](t *testing.T, raw json.RawMessage) T {
	t.Helper()
	var v T
	if err := json.Unmarshal(raw, &v); err != nil {
		t.Fatalf("decoding data field into %T: %v (raw: %s)", v, err, raw)
	}
	return v
}

func (e *testEnv) loginOwner(t *testing.T) *http.Client {
	t.Helper()
	client := e.newClient(t)
	resp, body := e.doJSON(t, client, http.MethodPost, "/auth/login", map[string]string{
		"email":    ownerEmail,
		"password": ownerPassword,
	})
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("owner login failed: %d %s", resp.StatusCode, body.Error)
	}
	return client
}

// loginBrand logs in via a brand code, returning a fresh cookie-jar'd
// client for that session (mirrors loginOwner for staff sessions).
func (e *testEnv) loginBrand(t *testing.T, code string) *http.Client {
	t.Helper()
	client := e.newClient(t)
	resp, body := e.doJSON(t, client, http.MethodPost, "/auth/brand/login", map[string]string{"code": code})
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("brand login failed for code %s: %d %s", code, resp.StatusCode, body.Error)
	}
	return client
}

// inviteTokenFor reads a user's raw invite token directly from the DB --
// the API never exposes it (it's only delivered via the invite email,
// which is skipped in tests since RESEND_API_KEY is unset).
func (e *testEnv) inviteTokenFor(t *testing.T, email string) string {
	t.Helper()
	var token string
	err := e.pool.QueryRow(context.Background(),
		"SELECT invite_token FROM users WHERE email = $1", email,
	).Scan(&token)
	if err != nil {
		t.Fatalf("reading invite token for %s: %v", email, err)
	}
	return token
}

// createStaffUser invites a user as owner, accepts the invite with a fresh
// password, and returns a logged-in client plus the user's ID.
func (e *testEnv) createStaffUser(t *testing.T, owner *http.Client, email, password string) (*http.Client, string) {
	t.Helper()
	resp, body := e.doJSON(t, owner, http.MethodPost, "/users", map[string]string{"email": email, "appURL": testOrigin})
	if resp.StatusCode != http.StatusCreated {
		t.Fatalf("inviting user %s failed: %d %s", email, resp.StatusCode, body.Error)
	}
	created := mustField[struct {
		ID string `json:"id"`
	}](t, body.Data)

	token := e.inviteTokenFor(t, email)
	resp, body = e.doJSON(t, e.newClient(t), http.MethodPost, "/auth/accept-invite", map[string]string{
		"token":    token,
		"password": password,
	})
	if resp.StatusCode != http.StatusNoContent {
		t.Fatalf("accepting invite for %s failed: %d %s", email, resp.StatusCode, body.Error)
	}

	client := e.newClient(t)
	resp, body = e.doJSON(t, client, http.MethodPost, "/auth/login", map[string]string{
		"email":    email,
		"password": password,
	})
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("logging in as %s failed: %d %s", email, resp.StatusCode, body.Error)
	}
	return client, created.ID
}

type createdPartner struct {
	ID          string `json:"id"`
	Slug        string `json:"slug"`
	LogoImageID string `json:"logo_image_id"`
}

func (e *testEnv) createPartner(t *testing.T, owner *http.Client, name, slug string) createdPartner {
	t.Helper()
	resp, body := e.doMultipart(t, owner, http.MethodPost, "/partners",
		map[string]string{"name": name, "slug": slug},
		"logo", "logo.png", testutil.PNGBytes(64, 64),
	)
	if resp.StatusCode != http.StatusCreated {
		t.Fatalf("creating partner failed: %d %s", resp.StatusCode, body.Error)
	}
	return mustField[createdPartner](t, body.Data)
}

type createdBrand struct {
	ID   string `json:"id"`
	Code string `json:"code"`
}

func (e *testEnv) createBrand(t *testing.T, owner *http.Client, partnerID, name, code string) createdBrand {
	t.Helper()
	resp, body := e.doMultipart(t, owner, http.MethodPost, "/partners/"+partnerID+"/brands",
		map[string]string{"name": name, "code": code},
		"logo", "logo.png", testutil.PNGBytes(64, 64),
	)
	if resp.StatusCode != http.StatusCreated {
		t.Fatalf("creating brand failed: %d %s", resp.StatusCode, body.Error)
	}
	return mustField[createdBrand](t, body.Data)
}

func TestAuth_OwnerLoginAndMe(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)

	resp, body := e.doJSON(t, owner, http.MethodGet, "/auth/me", nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("expected 200, got %d: %s", resp.StatusCode, body.Error)
	}
	me := mustField[struct {
		Email       string `json:"email"`
		IsSuperuser bool   `json:"is_superuser"`
	}](t, body.Data)
	if me.Email != ownerEmail || !me.IsSuperuser {
		t.Fatalf("unexpected /auth/me payload: %+v", me)
	}
}

func TestAuth_RefreshRotatesToken(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)

	loginURL, _ := http.NewRequest(http.MethodGet, e.api, nil)
	_ = loginURL

	baseURL := e.baseURL
	u, _ := http.NewRequest(http.MethodGet, baseURL, nil)
	oldCookies := owner.Jar.Cookies(u.URL)
	var oldRefresh string
	for _, c := range oldCookies {
		if c.Name == "user_refresh_token" {
			oldRefresh = c.Value
		}
	}
	if oldRefresh == "" {
		t.Fatal("expected a refresh_token cookie after login")
	}

	resp, body := e.doJSON(t, owner, http.MethodPost, "/auth/refresh", nil)
	if resp.StatusCode != http.StatusNoContent {
		t.Fatalf("expected 204 from refresh, got %d: %s", resp.StatusCode, body.Error)
	}

	newCookies := owner.Jar.Cookies(u.URL)
	var newRefresh string
	for _, c := range newCookies {
		if c.Name == "user_refresh_token" {
			newRefresh = c.Value
		}
	}
	if newRefresh == "" || newRefresh == oldRefresh {
		t.Fatalf("expected a freshly rotated refresh_token cookie, got %q (old %q)", newRefresh, oldRefresh)
	}

	replay := e.newClient(t)
	replay.Jar.SetCookies(u.URL, []*http.Cookie{{Name: "user_refresh_token", Value: oldRefresh}})
	resp, _ = e.doJSON(t, replay, http.MethodPost, "/auth/refresh", nil)
	if resp.StatusCode != http.StatusUnauthorized {
		t.Fatalf("expected 401 reusing a rotated refresh token, got %d", resp.StatusCode)
	}
}

func TestAuth_Logout(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)

	resp, body := e.doJSON(t, owner, http.MethodPost, "/auth/logout", nil)
	if resp.StatusCode != http.StatusNoContent {
		t.Fatalf("expected 204, got %d: %s", resp.StatusCode, body.Error)
	}

	resp, _ = e.doJSON(t, owner, http.MethodGet, "/auth/me", nil)
	if resp.StatusCode != http.StatusUnauthorized {
		t.Fatalf("expected 401 after logout, got %d", resp.StatusCode)
	}
}

func TestAuth_BrandLoginAndMe(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)

	p := e.createPartner(t, owner, "Acme Seeds", "acme-seeds")
	brand := e.createBrand(t, owner, p.ID, "Acme Brand", "1357")

	brandClient := e.newClient(t)
	resp, body := e.doJSON(t, brandClient, http.MethodPost, "/auth/brand/login", map[string]string{"code": "1357"})
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("brand login failed: %d %s", resp.StatusCode, body.Error)
	}

	resp, body = e.doJSON(t, brandClient, http.MethodGet, "/auth/brand/me", nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("brand /auth/brand/me failed: %d %s", resp.StatusCode, body.Error)
	}
	me := mustField[struct {
		ID string `json:"id"`
	}](t, body.Data)
	if me.ID != brand.ID {
		t.Fatalf("expected brand identity %s, got %s", brand.ID, me.ID)
	}

	// A brand cookie must not authenticate against the staff-only /auth/me,
	// and vice versa: dev deploys of app/ and admin/ share one API host, so
	// a leftover cookie from the other app must not be accepted as a valid
	// session (this previously let admin/ silently "log in" as a stray
	// brand session left over from app/).
	resp, _ = e.doJSON(t, brandClient, http.MethodGet, "/auth/me", nil)
	if resp.StatusCode != http.StatusForbidden {
		t.Fatalf("expected 403 for brand cookie on staff /auth/me, got %d", resp.StatusCode)
	}
	resp, _ = e.doJSON(t, owner, http.MethodGet, "/auth/brand/me", nil)
	if resp.StatusCode != http.StatusForbidden {
		t.Fatalf("expected 403 for staff cookie on brand /auth/brand/me, got %d", resp.StatusCode)
	}
}

func TestCultivarCRUD(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)

	resp, body := e.doJSON(t, owner, http.MethodPost, "/cultivars", map[string]string{
		"name": "Xaraes",
	})
	if resp.StatusCode != http.StatusCreated {
		t.Fatalf("creating cultivar failed: %d %s", resp.StatusCode, body.Error)
	}
	created := mustField[struct {
		ID   string `json:"id"`
		Name string `json:"name"`
	}](t, body.Data)

	resp, _ = e.doJSON(t, owner, http.MethodPost, "/cultivars", map[string]string{
		"name": "Xaraes",
	})
	if resp.StatusCode != http.StatusConflict {
		t.Fatalf("expected 409 for duplicate cultivar name, got %d", resp.StatusCode)
	}

	resp, body = e.doJSON(t, owner, http.MethodGet, "/cultivars/"+created.ID, nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("get by id failed: %d %s", resp.StatusCode, body.Error)
	}

	resp, body = e.doJSON(t, owner, http.MethodPatch, "/cultivars/"+created.ID, map[string]string{"name": "Xaraes MG5"})
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("update failed: %d %s", resp.StatusCode, body.Error)
	}
	updated := mustField[struct {
		Name string `json:"name"`
	}](t, body.Data)
	if updated.Name != "Xaraes MG5" {
		t.Fatalf("expected updated name, got %q", updated.Name)
	}

	resp, body = e.doJSON(t, owner, http.MethodDelete, "/cultivars/"+created.ID, nil)
	if resp.StatusCode != http.StatusNoContent {
		t.Fatalf("delete failed: %d %s", resp.StatusCode, body.Error)
	}

	resp, _ = e.doJSON(t, owner, http.MethodGet, "/cultivars/"+created.ID, nil)
	if resp.StatusCode != http.StatusNotFound {
		t.Fatalf("expected 404 after delete, got %d", resp.StatusCode)
	}
}

func TestCultivarSpecies(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)

	resp, body := e.doJSON(t, owner, http.MethodGet, "/cultivars/species", nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("listing species failed: %d %s", resp.StatusCode, body.Error)
	}
	species := mustField[[]struct {
		Value string `json:"value"`
		Genus string `json:"genus"`
		Label string `json:"label"`
	}](t, body.Data)
	if len(species) == 0 {
		t.Fatal("expected a non-empty species list")
	}

	resp, body = e.doJSON(t, owner, http.MethodPost, "/cultivars", map[string]string{
		"name":    "Marandu",
		"species": "Urochloa brizantha",
	})
	if resp.StatusCode != http.StatusCreated {
		t.Fatalf("creating cultivar with species failed: %d %s", resp.StatusCode, body.Error)
	}
	created := mustField[struct {
		ID           string  `json:"id"`
		Species      *string `json:"species"`
		SpeciesGenus *string `json:"species_genus"`
		SpeciesLabel *string `json:"species_label"`
	}](t, body.Data)
	if created.Species == nil || *created.Species != "Urochloa brizantha" {
		t.Fatalf("expected stored species, got %v", created.Species)
	}
	// Genus/label are resolved from SpeciesList at map time, never stored --
	// this is the part app/ and admin/ actually render.
	if created.SpeciesGenus == nil || *created.SpeciesGenus != "Brachiaria" {
		t.Fatalf("expected genus Brachiaria, got %v", created.SpeciesGenus)
	}
	if created.SpeciesLabel == nil || *created.SpeciesLabel != "Brachiaria brizantha" {
		t.Fatalf("expected label 'Brachiaria brizantha', got %v", created.SpeciesLabel)
	}

	resp, body = e.doJSON(t, owner, http.MethodPost, "/cultivars", map[string]string{
		"name":    "Sem Especie",
		"species": "Nonsense grass",
	})
	if resp.StatusCode != http.StatusBadRequest {
		t.Fatalf("expected 400 for an unsupported species, got %d %s", resp.StatusCode, body.Error)
	}

	resp, body = e.doJSON(t, owner, http.MethodPost, "/cultivars", map[string]string{
		"name": "Sem Especie Nula",
	})
	if resp.StatusCode != http.StatusCreated {
		t.Fatalf("creating cultivar without species failed: %d %s", resp.StatusCode, body.Error)
	}
	createdNil := mustField[struct {
		Species *string `json:"species"`
	}](t, body.Data)
	if createdNil.Species != nil {
		t.Fatalf("expected nil species when omitted, got %v", *createdNil.Species)
	}
}

type localizedPayload struct {
	PT         string `json:"pt"`
	EN         string `json:"en"`
	ES         string `json:"es"`
	SourceLang string `json:"source_lang"`
}

type detailsPayload struct {
	GrowthForm localizedPayload `json:"growth_form"`
	Usage      localizedPayload `json:"usage"`
}

func TestCultivarDetailsCRUD(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)

	resp, body := e.doJSON(t, owner, http.MethodPost, "/cultivars", map[string]string{
		"name": "Marandu",
	})
	if resp.StatusCode != http.StatusCreated {
		t.Fatalf("creating cultivar failed: %d %s", resp.StatusCode, body.Error)
	}
	cultivar := mustField[struct {
		ID string `json:"id"`
	}](t, body.Data)

	resp, _ = e.doJSON(t, owner, http.MethodPost, "/cultivars/"+cultivar.ID+"/details", map[string]any{
		"ind_soil_fertility": 99,
	})
	if resp.StatusCode != http.StatusBadRequest {
		t.Fatalf("expected 400 for out-of-range indicator, got %d", resp.StatusCode)
	}

	resp, body = e.doJSON(t, owner, http.MethodPost, "/cultivars/"+cultivar.ID+"/details", map[string]any{
		"ind_soil_fertility": 15,
		"growth_form":        "cespitoso",
	})
	if resp.StatusCode != http.StatusCreated {
		t.Fatalf("creating cultivar details failed: %d %s", resp.StatusCode, body.Error)
	}
	created := mustField[detailsPayload](t, body.Data)
	if created.GrowthForm.PT != "cespitoso" {
		t.Fatalf("growth_form.pt = %q, want the staff member's own words", created.GrowthForm.PT)
	}
	if created.GrowthForm.EN != "EN-US:cespitoso" || created.GrowthForm.ES != "ES:cespitoso" {
		t.Fatalf("growth_form en/es = %q/%q, want the translated values", created.GrowthForm.EN, created.GrowthForm.ES)
	}
	if created.GrowthForm.SourceLang != "pt" {
		t.Fatalf("growth_form.source_lang = %q, want pt", created.GrowthForm.SourceLang)
	}

	resp, body = e.doJSON(t, owner, http.MethodGet, "/cultivars/"+cultivar.ID+"/details", nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("get details failed: %d %s", resp.StatusCode, body.Error)
	}

	// The joined read path carries all four columns per field, not just pt.
	resp, body = e.doJSON(t, owner, http.MethodGet, "/cultivars/"+cultivar.ID+"/detailed", nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("get cultivar with details failed: %d %s", resp.StatusCode, body.Error)
	}
	joined := mustField[struct {
		Details detailsPayload `json:"details"`
	}](t, body.Data)
	if joined.Details.GrowthForm.EN != "EN-US:cespitoso" || joined.Details.GrowthForm.ES != "ES:cespitoso" {
		t.Fatalf("joined growth_form en/es = %q/%q, want the translated values — the join must select every locale, not just pt",
			joined.Details.GrowthForm.EN, joined.Details.GrowthForm.ES)
	}

	// An omitted field means "leave unchanged": UpdateCultivarDetails is
	// COALESCE($n, col) on every column, so the mapper must pass SQL NULL.
	resp, body = e.doJSON(t, owner, http.MethodPatch, "/cultivars/"+cultivar.ID+"/details", map[string]any{
		"ind_soil_fertility": 20,
	})
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("update details failed: %d %s", resp.StatusCode, body.Error)
	}
	untouched := mustField[detailsPayload](t, body.Data)
	if untouched.GrowthForm.PT != "cespitoso" || untouched.GrowthForm.EN != "EN-US:cespitoso" {
		t.Fatalf("growth_form = %+v after a patch that omitted it, want it unchanged", untouched.GrowthForm)
	}

	// An explicit empty string means "clear", and must not call DeepL.
	resp, body = e.doJSON(t, owner, http.MethodPatch, "/cultivars/"+cultivar.ID+"/details", map[string]any{
		"growth_form": "",
	})
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("clearing growth_form failed: %d %s", resp.StatusCode, body.Error)
	}
	cleared := mustField[detailsPayload](t, body.Data)
	if cleared.GrowthForm.PT != "" || cleared.GrowthForm.EN != "" || cleared.GrowthForm.ES != "" {
		t.Fatalf("growth_form = %+v after clearing, want every locale empty", cleared.GrowthForm)
	}

	resp, _ = e.doJSON(t, owner, http.MethodDelete, "/cultivars/"+cultivar.ID+"/details", nil)
	if resp.StatusCode != http.StatusNoContent {
		t.Fatalf("delete details failed: %d", resp.StatusCode)
	}
}

func TestPartnerCRUD(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)

	p := e.createPartner(t, owner, "Green Fields", "green-fields")
	if p.LogoImageID == "" {
		t.Fatal("expected a logo_image_id after create")
	}

	resp, body := e.doJSON(t, owner, http.MethodGet, "/partners/"+p.ID, nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("get partner failed: %d %s", resp.StatusCode, body.Error)
	}

	resp, body = e.doMultipart(t, owner, http.MethodPatch, "/partners/"+p.ID,
		map[string]string{"name": "Green Fields Ltda"}, "", "", nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("update partner failed: %d %s", resp.StatusCode, body.Error)
	}

	resp, _ = e.doJSON(t, owner, http.MethodGet, "/partners", nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("list partners failed: %d", resp.StatusCode)
	}

	resp, body = e.doJSON(t, owner, http.MethodDelete, "/partners/"+p.ID, nil)
	if resp.StatusCode != http.StatusNoContent {
		t.Fatalf("delete partner failed: %d %s", resp.StatusCode, body.Error)
	}
}

func TestPartnerBrandCRUD(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)

	p := e.createPartner(t, owner, "Blue River", "blue-river")
	brand := e.createBrand(t, owner, p.ID, "Blue River Brand", "2468")

	resp, _ := e.doMultipart(t, owner, http.MethodPost, "/partners/"+p.ID+"/brands",
		map[string]string{"name": "Dup", "code": "2468"}, "logo", "logo.png", testutil.PNGBytes(32, 32))
	if resp.StatusCode != http.StatusConflict {
		t.Fatalf("expected 409 for duplicate brand code, got %d", resp.StatusCode)
	}

	resp, body := e.doJSON(t, owner, http.MethodGet, "/partnerbrands/"+brand.ID, nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("get brand failed: %d %s", resp.StatusCode, body.Error)
	}

	resp, body = e.doJSON(t, owner, http.MethodGet, "/partnerbrands/code/suggest", nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("suggest code failed: %d %s", resp.StatusCode, body.Error)
	}

	resp, body = e.doMultipart(t, owner, http.MethodPatch, "/partnerbrands/"+brand.ID,
		map[string]string{"name": "Blue River Renamed"}, "", "", nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("update brand failed: %d %s", resp.StatusCode, body.Error)
	}

	resp, _ = e.doJSON(t, owner, http.MethodGet, "/partners/"+p.ID+"/brands", nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("list brands failed: %d", resp.StatusCode)
	}

	resp, body = e.doJSON(t, owner, http.MethodDelete, "/partnerbrands/"+brand.ID, nil)
	if resp.StatusCode != http.StatusNoContent {
		t.Fatalf("delete brand failed: %d %s", resp.StatusCode, body.Error)
	}
}

func TestUsers_InviteUpdateDelete(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)

	staff, staffID := e.createStaffUser(t, owner, "staff1@test.local", "staff-password-123")

	resp, body := e.doMultipart(t, staff, http.MethodPatch, "/users/"+staffID, map[string]string{"name": "Staff One"}, "", "", nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("self-update failed: %d %s", resp.StatusCode, body.Error)
	}

	resp, body = e.doJSON(t, staff, http.MethodDelete, "/users/"+staffID, nil)
	if resp.StatusCode != http.StatusNoContent {
		t.Fatalf("self-delete failed: %d %s", resp.StatusCode, body.Error)
	}
}

func TestUsers_NonOwnerCannotInvite(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)

	staff, _ := e.createStaffUser(t, owner, "staff2@test.local", "staff-password-123")

	resp, _ := e.doJSON(t, staff, http.MethodPost, "/users", map[string]string{"email": "someone-else@test.local", "appURL": testOrigin})
	if resp.StatusCode != http.StatusForbidden {
		t.Fatalf("expected 403 for non-owner invite, got %d", resp.StatusCode)
	}
}

func TestUsers_CannotDeleteOwner(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)

	resp, body := e.doJSON(t, owner, http.MethodGet, "/auth/me", nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("me failed: %d", resp.StatusCode)
	}
	me := mustField[struct {
		ID string `json:"id"`
	}](t, body.Data)

	resp, _ = e.doJSON(t, owner, http.MethodDelete, "/users/"+me.ID, nil)
	if resp.StatusCode != http.StatusBadRequest {
		t.Fatalf("expected 400 deleting the owner account, got %d", resp.StatusCode)
	}
}

func TestUsers_PromoteAndDemote(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)

	staff, staffID := e.createStaffUser(t, owner, "future-superuser@test.local", "future-superuser-pw-123")

	resp, body := e.doJSON(t, owner, http.MethodPatch, "/users/"+staffID+"/promote", nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("promote failed: %d %s", resp.StatusCode, body.Error)
	}
	promoted := mustField[struct {
		IsSuperuser bool `json:"is_superuser"`
	}](t, body.Data)
	if !promoted.IsSuperuser {
		t.Fatal("expected promoted user to be a superuser")
	}

	// The newly promoted superuser can step back down on their own.
	resp, body = e.doJSON(t, staff, http.MethodPatch, "/users/"+staffID+"/demote", nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("self-demote failed: %d %s", resp.StatusCode, body.Error)
	}
	demoted := mustField[struct {
		IsSuperuser bool `json:"is_superuser"`
	}](t, body.Data)
	if demoted.IsSuperuser {
		t.Fatal("expected demoted user to no longer be a superuser")
	}
}

func TestUsers_CannotPromotePendingUser(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)

	resp, body := e.doJSON(t, owner, http.MethodPost, "/users", map[string]string{"email": "pending-promote@test.local", "appURL": testOrigin})
	if resp.StatusCode != http.StatusCreated {
		t.Fatalf("inviting user failed: %d %s", resp.StatusCode, body.Error)
	}
	created := mustField[struct {
		ID string `json:"id"`
	}](t, body.Data)

	// The invite was never accepted, so the user has no usable account yet
	// (InviteToken is still set) — promoting it would let a real superuser
	// self-demote or self-delete while the sole "superuser" is a login
	// nobody can actually use.
	resp, _ = e.doJSON(t, owner, http.MethodPatch, "/users/"+created.ID+"/promote", nil)
	if resp.StatusCode != http.StatusNotFound {
		t.Fatalf("expected 404 promoting a pending user, got %d", resp.StatusCode)
	}
}

func TestSecurity_PeerCannotDemoteOrDeleteSuperuser(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)

	_, staffID := e.createStaffUser(t, owner, "peer-target@test.local", "peer-target-pw-123")

	resp, body := e.doJSON(t, owner, http.MethodPatch, "/users/"+staffID+"/promote", nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("promote failed: %d %s", resp.StatusCode, body.Error)
	}

	// owner and staffID are now both superusers — a peer superuser can't
	// demote or delete another superuser, only that superuser can step
	// themselves down.
	resp, _ = e.doJSON(t, owner, http.MethodPatch, "/users/"+staffID+"/demote", nil)
	if resp.StatusCode != http.StatusForbidden {
		t.Fatalf("expected 403 for a peer demoting another superuser, got %d", resp.StatusCode)
	}

	resp, _ = e.doJSON(t, owner, http.MethodDelete, "/users/"+staffID, nil)
	if resp.StatusCode != http.StatusForbidden {
		t.Fatalf("expected 403 for a peer deleting another superuser, got %d", resp.StatusCode)
	}
}

func TestImages_PresignSingleAndBatch(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)

	p := e.createPartner(t, owner, "Presign Co", "presign-co")

	resp, body := e.doJSON(t, owner, http.MethodGet, "/images/"+p.LogoImageID+"/url", nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("presign single failed: %d %s", resp.StatusCode, body.Error)
	}

	resp, body = e.doJSON(t, owner, http.MethodPost, "/images/batch-urls", map[string]any{
		"ids": []string{p.LogoImageID},
	})
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("presign batch failed: %d %s", resp.StatusCode, body.Error)
	}
}

func TestSecurity_BrandTokenRejectedOnStaffRoutes(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)

	p := e.createPartner(t, owner, "Sec Co", "sec-co")
	e.createBrand(t, owner, p.ID, "Sec Brand", "1111")

	brandClient := e.newClient(t)
	resp, _ := e.doJSON(t, brandClient, http.MethodPost, "/auth/brand/login", map[string]string{"code": "1111"})
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("brand login failed: %d", resp.StatusCode)
	}

	resp, _ = e.doJSON(t, brandClient, http.MethodPost, "/cultivars", map[string]string{
		"name": "Should Not Exist",
	})
	if resp.StatusCode != http.StatusForbidden {
		t.Fatalf("expected 403 for brand session on a staff-only route, got %d", resp.StatusCode)
	}

	resp, _ = e.doJSON(t, brandClient, http.MethodGet, "/users", nil)
	if resp.StatusCode != http.StatusForbidden {
		t.Fatalf("expected 403 for brand session on GET /users, got %d", resp.StatusCode)
	}
}

// Regression test for a real bug: the admin app and the customer app both
// talk to the same API host in local dev, on the same browser cookie jar
// (browsers don't scope cookies by port). Before staff/brand sessions used
// distinct cookie names, logging into the brand app in one tab silently
// overwrote the shared auth_token/refresh_token cookie the staff app
// (admin) was relying on in another tab, turning every subsequent admin
// write into a 403.
func TestSecurity_StaffAndBrandSessionsDoNotCollideInSameCookieJar(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)

	p := e.createPartner(t, owner, "Collide Co", "collide-co")
	e.createBrand(t, owner, p.ID, "Collide Brand", "2222")

	// Same cookie jar as the staff session — simulates one browser used for
	// both the admin app and the customer app.
	resp, _ := e.doJSON(t, owner, http.MethodPost, "/auth/brand/login", map[string]string{"code": "2222"})
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("brand login failed: %d", resp.StatusCode)
	}

	resp, body := e.doJSON(t, owner, http.MethodPost, "/cultivars", map[string]string{
		"name": "Should Exist",
	})
	if resp.StatusCode != http.StatusCreated {
		t.Fatalf("expected staff session to still create cultivars after a brand login in the same jar, got %d: %s", resp.StatusCode, body.Error)
	}

	resp, body = e.doJSON(t, owner, http.MethodGet, "/auth/me", nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("expected 200, got %d: %s", resp.StatusCode, body.Error)
	}
	me := mustField[struct {
		Email string `json:"email"`
	}](t, body.Data)
	if me.Email != ownerEmail {
		t.Fatalf("expected /auth/me to still report the staff identity, got %+v", me)
	}

	// The brand session, sharing the same jar, must resolve to the brand
	// cookie rather than the staff one it sits alongside — this is the
	// direction that regressed: brandOnly resolved auth from whichever
	// cookie a single shared RequireAuth instance checked first, so a
	// leftover staff cookie made every brand-scoped call 403 even though
	// the brand session itself was perfectly valid.
	resp, body = e.doJSON(t, owner, http.MethodGet, "/auth/brand/me", nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 for brand session on GET /auth/brand/me despite a staff cookie in the same jar, got %d: %s", resp.StatusCode, body.Error)
	}

	resp, body = e.doJSON(t, owner, http.MethodPost, "/auth/brand/logout", nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 for brand session on POST /auth/brand/logout despite a staff cookie in the same jar, got %d: %s", resp.StatusCode, body.Error)
	}
}

func TestSecurity_NonSuperuserCannotPromote(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)

	staffA, _ := e.createStaffUser(t, owner, "staffa@test.local", "staffa-password-123")
	_, staffBID := e.createStaffUser(t, owner, "staffb@test.local", "staffb-password-123")

	resp, _ := e.doJSON(t, staffA, http.MethodPatch, "/users/"+staffBID+"/promote", nil)
	if resp.StatusCode != http.StatusForbidden {
		t.Fatalf("expected 403 for a non-superuser attempting to promote another user, got %d", resp.StatusCode)
	}
}

func TestSecurity_UserCannotUpdateAnotherUser(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)

	userA, _ := e.createStaffUser(t, owner, "usera@test.local", "usera-password-123")
	_, userBID := e.createStaffUser(t, owner, "userb@test.local", "userb-password-123")

	resp, _ := e.doMultipart(t, userA, http.MethodPatch, "/users/"+userBID, map[string]string{"name": "Hijacked"}, "", "", nil)
	if resp.StatusCode != http.StatusForbidden {
		t.Fatalf("expected 403 for user A updating user B, got %d", resp.StatusCode)
	}
}

// A superuser has no admin-override carve-out on profile edits: the design
// spec's "Edit a user's profile: self only, no exceptions" applies even to
// the actor who invited everyone and can promote/demote/delete others. This
// is the one row where accidentally restoring the old owner-can-edit-anyone
// behavior would otherwise pass CI silently.
func TestSecurity_SuperuserCannotUpdateAnotherUser(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)

	_, userID := e.createStaffUser(t, owner, "victim@test.local", "victim-password-123")

	resp, _ := e.doMultipart(t, owner, http.MethodPatch, "/users/"+userID, map[string]string{"name": "Hijacked"}, "", "", nil)
	if resp.StatusCode != http.StatusForbidden {
		t.Fatalf("expected 403 for a superuser updating another user's profile, got %d", resp.StatusCode)
	}
}

func TestUsers_PromoteAlreadySuperuserConflicts(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)

	_, staffID := e.createStaffUser(t, owner, "already-super@test.local", "already-super-pw-123")

	resp, body := e.doJSON(t, owner, http.MethodPatch, "/users/"+staffID+"/promote", nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("promote failed: %d %s", resp.StatusCode, body.Error)
	}

	resp, _ = e.doJSON(t, owner, http.MethodPatch, "/users/"+staffID+"/promote", nil)
	if resp.StatusCode != http.StatusConflict {
		t.Fatalf("expected 409 promoting an already-superuser target, got %d", resp.StatusCode)
	}
}

func TestUsers_PromoteNonexistentUserNotFound(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)

	resp, _ := e.doJSON(t, owner, http.MethodPatch, "/users/00000000-0000-0000-0000-000000000000/promote", nil)
	if resp.StatusCode != http.StatusNotFound {
		t.Fatalf("expected 404 promoting a nonexistent user, got %d", resp.StatusCode)
	}
}

func TestUsers_LastSuperuserCannotSelfDemote(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)

	resp, body := e.doJSON(t, owner, http.MethodGet, "/auth/me", nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("me failed: %d", resp.StatusCode)
	}
	me := mustField[struct {
		ID string `json:"id"`
	}](t, body.Data)

	resp, _ = e.doJSON(t, owner, http.MethodPatch, "/users/"+me.ID+"/demote", nil)
	if resp.StatusCode != http.StatusBadRequest {
		t.Fatalf("expected 400 self-demoting as the last remaining superuser, got %d", resp.StatusCode)
	}
}

func TestSecurity_BatchPresignRejectsOversizedList(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)

	ids := make([]string, 0, 201)
	for i := 0; i < 201; i++ {
		ids = append(ids, fmt.Sprintf("00000000-0000-0000-0000-%012d", i))
	}

	resp, _ := e.doJSON(t, owner, http.MethodPost, "/images/batch-urls", map[string]any{"ids": ids})
	if resp.StatusCode != http.StatusBadRequest {
		t.Fatalf("expected 400 for an oversized batch presign request, got %d", resp.StatusCode)
	}
}

type createdStandard struct {
	ID             string `json:"id"`
	PartnerBrandID string `json:"partner_brand_id"`
	Name           string `json:"name"`
	SharedWith     []struct {
		BrandID   string `json:"brand_id"`
		BrandName string `json:"brand_name"`
	} `json:"shared_with"`
}

func (e *testEnv) createStandard(t *testing.T, owner *http.Client, brandID string, body map[string]any) createdStandard {
	t.Helper()
	resp, respBody := e.doJSON(t, owner, http.MethodPost, "/partner-brands/"+brandID+"/standards", body)
	if resp.StatusCode != http.StatusCreated {
		t.Fatalf("creating standard %+v for brand %s failed: %d %s", body, brandID, resp.StatusCode, respBody.Error)
	}
	return mustField[createdStandard](t, respBody.Data)
}

func (e *testEnv) listStandardsForBrand(t *testing.T, owner *http.Client, brandID string) []createdStandard {
	t.Helper()
	resp, body := e.doJSON(t, owner, http.MethodGet, "/partner-brands/"+brandID+"/standards", nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("listing standards for brand %s failed: %d %s", brandID, resp.StatusCode, body.Error)
	}
	return mustField[[]createdStandard](t, body.Data)
}

// findStandard locates a standard by id in a brand's standards list, failing
// the test loudly rather than returning a zero value the caller might not
// notice is meaningless.
func findStandard(t *testing.T, list []createdStandard, id string) createdStandard {
	t.Helper()
	for _, s := range list {
		if s.ID == id {
			return s
		}
	}
	t.Fatalf("standard %s not found in list %+v", id, list)
	return createdStandard{}
}

func (e *testEnv) createCultivar(t *testing.T, owner *http.Client, name string) string {
	t.Helper()
	resp, body := e.doJSON(t, owner, http.MethodPost, "/cultivars", map[string]string{"name": name})
	if resp.StatusCode != http.StatusCreated {
		t.Fatalf("creating cultivar %q failed: %d %s", name, resp.StatusCode, body.Error)
	}
	created := mustField[struct {
		ID string `json:"id"`
	}](t, body.Data)
	return created.ID
}

func (e *testEnv) setPms(t *testing.T, owner *http.Client, standardID, cultivarID string, pms float64) {
	t.Helper()
	resp, body := e.doJSON(t, owner, http.MethodPut, "/standards/"+standardID+"/pms/"+cultivarID, map[string]float64{"pms": pms})
	if resp.StatusCode != http.StatusNoContent {
		t.Fatalf("setting pms for standard %s cultivar %s failed: %d %s", standardID, cultivarID, resp.StatusCode, body.Error)
	}
}

type pmsValueEntry struct {
	CultivarID string   `json:"cultivar_id"`
	Pms        *float64 `json:"pms"`
}

func (e *testEnv) getPms(t *testing.T, owner *http.Client, standardID, cultivarID string) *float64 {
	t.Helper()
	resp, body := e.doJSON(t, owner, http.MethodGet, "/standards/"+standardID+"/pms", nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("listing pms for standard %s failed: %d %s", standardID, resp.StatusCode, body.Error)
	}
	values := mustField[[]pmsValueEntry](t, body.Data)
	for _, v := range values {
		if v.CultivarID == cultivarID {
			return v.Pms
		}
	}
	t.Fatalf("cultivar %s not present in pms values for standard %s (got %+v)", cultivarID, standardID, values)
	return nil
}

func requirePms(t *testing.T, got *float64, want float64) {
	t.Helper()
	if got == nil {
		t.Fatalf("expected pms %v, got nil", want)
	}
	if *got != want {
		t.Fatalf("expected pms %v, got %v", want, *got)
	}
}

type sessionStandard struct {
	ID   string             `json:"id"`
	Name string             `json:"name"`
	Pms  map[string]float64 `json:"pms"`
}

// TestStandard_ShareLinksCopyDiverges covers scenario 1: a share-sourced
// standard tracks its source's pms_set live, while a copy-sourced one is
// forked onto its own pms_set at creation time and stops following later
// edits to the source.
func TestStandard_ShareLinksCopyDiverges(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)

	p := e.createPartner(t, owner, "Share Copy Co", "share-copy-co")
	brand1 := e.createBrand(t, owner, p.ID, "Brand One", "5001")
	brand2 := e.createBrand(t, owner, p.ID, "Brand Two", "5002")
	brand3 := e.createBrand(t, owner, p.ID, "Brand Three", "5003")

	cultivarID := e.createCultivar(t, owner, "Xaraes Share")

	a := e.createStandard(t, owner, brand1.ID, map[string]any{"name": "Standard A"})
	e.setPms(t, owner, a.ID, cultivarID, 2.5)

	b := e.createStandard(t, owner, brand2.ID, map[string]any{
		"name": "Standard B", "source": "share", "from_standard_id": a.ID,
	})
	requirePms(t, e.getPms(t, owner, b.ID, cultivarID), 2.5)

	e.setPms(t, owner, a.ID, cultivarID, 3.0)
	requirePms(t, e.getPms(t, owner, b.ID, cultivarID), 3.0)

	c := e.createStandard(t, owner, brand3.ID, map[string]any{
		"name": "Standard C", "source": "copy", "from_standard_id": a.ID,
	})
	e.setPms(t, owner, a.ID, cultivarID, 4.0)

	requirePms(t, e.getPms(t, owner, a.ID, cultivarID), 4.0)
	requirePms(t, e.getPms(t, owner, c.ID, cultivarID), 3.0)
}

// TestStandard_RenameIsPrivate covers scenario 2: renaming a shared standard
// only changes its own name, never the sharing sibling's, and the sharing
// relationship itself survives the rename on both sides.
func TestStandard_RenameIsPrivate(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)

	p := e.createPartner(t, owner, "Rename Co", "rename-co")
	brand1 := e.createBrand(t, owner, p.ID, "Rename Brand One", "5101")
	brand2 := e.createBrand(t, owner, p.ID, "Rename Brand Two", "5102")

	a := e.createStandard(t, owner, brand1.ID, map[string]any{"name": "Original A"})
	b := e.createStandard(t, owner, brand2.ID, map[string]any{
		"name": "Original B", "source": "share", "from_standard_id": a.ID,
	})

	resp, body := e.doJSON(t, owner, http.MethodPatch, "/standards/"+a.ID, map[string]any{"name": "Renamed A"})
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("renaming A failed: %d %s", resp.StatusCode, body.Error)
	}
	renamedA := mustField[createdStandard](t, body.Data)
	if renamedA.Name != "Renamed A" {
		t.Fatalf("expected A's name to change, got %q", renamedA.Name)
	}

	bAfter := findStandard(t, e.listStandardsForBrand(t, owner, brand2.ID), b.ID)
	if bAfter.Name != "Original B" {
		t.Fatalf("expected B's name to stay private after A's rename, got %q", bAfter.Name)
	}

	if len(renamedA.SharedWith) != 1 || renamedA.SharedWith[0].BrandID != brand2.ID {
		t.Fatalf("expected A to still report B in shared_with, got %+v", renamedA.SharedWith)
	}
	if len(bAfter.SharedWith) != 1 || bAfter.SharedWith[0].BrandID != brand1.ID {
		t.Fatalf("expected B to still report A in shared_with, got %+v", bAfter.SharedWith)
	}
}

// TestStandard_DetachForks covers scenario 3: detaching a shared standard
// forks it onto a brand-new pms_set (copying current values), clears
// shared_with on both former siblings, and subsequent edits to the other
// side no longer reach the detached standard.
func TestStandard_DetachForks(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)

	p := e.createPartner(t, owner, "Detach Co", "detach-co")
	brand1 := e.createBrand(t, owner, p.ID, "Detach Brand One", "5201")
	brand2 := e.createBrand(t, owner, p.ID, "Detach Brand Two", "5202")

	cultivarID := e.createCultivar(t, owner, "Xaraes Detach")

	a := e.createStandard(t, owner, brand1.ID, map[string]any{"name": "A"})
	e.setPms(t, owner, a.ID, cultivarID, 1.5)
	b := e.createStandard(t, owner, brand2.ID, map[string]any{
		"name": "B", "source": "share", "from_standard_id": a.ID,
	})

	resp, body := e.doJSON(t, owner, http.MethodPatch, "/standards/"+b.ID, map[string]any{
		"name": "Tratada", "detach": true,
	})
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("detaching B failed: %d %s", resp.StatusCode, body.Error)
	}
	detached := mustField[createdStandard](t, body.Data)
	if detached.Name != "Tratada" {
		t.Fatalf("expected B's name to change to Tratada, got %q", detached.Name)
	}
	if len(detached.SharedWith) != 0 {
		t.Fatalf("expected B's shared_with to be empty after detach, got %+v", detached.SharedWith)
	}

	aAfter := findStandard(t, e.listStandardsForBrand(t, owner, brand1.ID), a.ID)
	if len(aAfter.SharedWith) != 0 {
		t.Fatalf("expected A's shared_with to be empty after B detached, got %+v", aAfter.SharedWith)
	}

	e.setPms(t, owner, a.ID, cultivarID, 9.9)
	requirePms(t, e.getPms(t, owner, b.ID, cultivarID), 1.5)
}

// TestStandard_DetachOnUnsharedIsNoop covers scenario 4: detaching a
// standard that was never shared must not fork it onto a new (empty)
// pms_set -- its recorded values must still be there afterward.
func TestStandard_DetachOnUnsharedIsNoop(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)

	p := e.createPartner(t, owner, "Lone Co", "lone-co")
	brand := e.createBrand(t, owner, p.ID, "Lone Brand", "5301")

	cultivarID := e.createCultivar(t, owner, "Xaraes Lone")

	lone := e.createStandard(t, owner, brand.ID, map[string]any{"name": "Lone Standard"})
	e.setPms(t, owner, lone.ID, cultivarID, 4.2)

	resp, body := e.doJSON(t, owner, http.MethodPatch, "/standards/"+lone.ID, map[string]any{"detach": true})
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("no-op detach failed: %d %s", resp.StatusCode, body.Error)
	}
	updated := mustField[createdStandard](t, body.Data)
	if updated.Name != "Lone Standard" {
		t.Fatalf("expected name unchanged by a detach-only request, got %q", updated.Name)
	}

	requirePms(t, e.getPms(t, owner, lone.ID, cultivarID), 4.2)
}

// TestStandard_DuplicateNameConflictsPerBrandOnly covers scenario 5: the
// UNIQUE(partner_brand_id, name) constraint is scoped per brand, not global.
func TestStandard_DuplicateNameConflictsPerBrandOnly(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)

	p := e.createPartner(t, owner, "Dup Name Co", "dup-name-co")
	brand1 := e.createBrand(t, owner, p.ID, "Dup Brand One", "5401")
	brand2 := e.createBrand(t, owner, p.ID, "Dup Brand Two", "5402")

	e.createStandard(t, owner, brand1.ID, map[string]any{"name": "Shared Name"})

	resp, body := e.doJSON(t, owner, http.MethodPost, "/partner-brands/"+brand1.ID+"/standards", map[string]any{"name": "Shared Name"})
	if resp.StatusCode != http.StatusConflict {
		t.Fatalf("expected 409 for a duplicate standard name within the same brand, got %d: %s", resp.StatusCode, body.Error)
	}

	resp, body = e.doJSON(t, owner, http.MethodPost, "/partner-brands/"+brand2.ID+"/standards", map[string]any{"name": "Shared Name"})
	if resp.StatusCode != http.StatusCreated {
		t.Fatalf("expected 201 for the same name under a different brand, got %d: %s", resp.StatusCode, body.Error)
	}
}

// TestStandard_DeleteKeepsSharedSetAlive covers scenario 6: deleting one
// side of a shared pair must not touch the shared pms_set the surviving
// side still needs -- the service only drops the set when the deleted
// standard was the last one pointing at it.
func TestStandard_DeleteKeepsSharedSetAlive(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)

	p := e.createPartner(t, owner, "Delete Set Co", "delete-set-co")
	brand1 := e.createBrand(t, owner, p.ID, "Delete Brand One", "5501")
	brand2 := e.createBrand(t, owner, p.ID, "Delete Brand Two", "5502")

	cultivarID := e.createCultivar(t, owner, "Xaraes Delete Set")

	a := e.createStandard(t, owner, brand1.ID, map[string]any{"name": "A"})
	e.setPms(t, owner, a.ID, cultivarID, 6.6)
	b := e.createStandard(t, owner, brand2.ID, map[string]any{
		"name": "B", "source": "share", "from_standard_id": a.ID,
	})

	resp, body := e.doJSON(t, owner, http.MethodDelete, "/standards/"+a.ID, nil)
	if resp.StatusCode != http.StatusNoContent {
		t.Fatalf("deleting A failed: %d %s", resp.StatusCode, body.Error)
	}

	requirePms(t, e.getPms(t, owner, b.ID, cultivarID), 6.6)
}

// TestStandard_DeletePartnerBrandLeavesOthersWorking covers scenario 7:
// deleting a partner brand cascades (ON DELETE CASCADE on
// brand_standards.partner_brand_id) straight through the DB, bypassing the
// standard service's own orphan-pms_set cleanup -- another brand still
// pointing at the same shared pms_set must keep working afterward.
func TestStandard_DeletePartnerBrandLeavesOthersWorking(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)

	p := e.createPartner(t, owner, "Delete Brand Co", "delete-brand-co")
	brand1 := e.createBrand(t, owner, p.ID, "Delete Brand One", "5601")
	brand2 := e.createBrand(t, owner, p.ID, "Delete Brand Two", "5602")

	cultivarID := e.createCultivar(t, owner, "Xaraes Delete Brand")

	a := e.createStandard(t, owner, brand1.ID, map[string]any{"name": "A"})
	e.setPms(t, owner, a.ID, cultivarID, 7.7)
	b := e.createStandard(t, owner, brand2.ID, map[string]any{
		"name": "B", "source": "share", "from_standard_id": a.ID,
	})

	resp, body := e.doJSON(t, owner, http.MethodDelete, "/partnerbrands/"+brand1.ID, nil)
	if resp.StatusCode != http.StatusNoContent {
		t.Fatalf("deleting partner brand one failed: %d %s", resp.StatusCode, body.Error)
	}

	requirePms(t, e.getPms(t, owner, b.ID, cultivarID), 7.7)
}

// TestStandard_ListForSessionIsBrandScoped covers scenario 8: the
// brand-session GET /standards endpoint resolves its brand from the
// authenticated session, never a URL parameter, and must return only that
// brand's own standards.
func TestStandard_ListForSessionIsBrandScoped(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)

	p := e.createPartner(t, owner, "Scope Co", "scope-co")
	brand1 := e.createBrand(t, owner, p.ID, "Scope Brand One", "5701")
	brand2 := e.createBrand(t, owner, p.ID, "Scope Brand Two", "5702")

	e.createStandard(t, owner, brand1.ID, map[string]any{"name": "Brand One Standard"})
	e.createStandard(t, owner, brand2.ID, map[string]any{"name": "Brand Two Standard"})

	brandClient := e.loginBrand(t, brand1.Code)

	resp, body := e.doJSON(t, brandClient, http.MethodGet, "/standards", nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("GET /standards failed: %d %s", resp.StatusCode, body.Error)
	}
	list := mustField[[]sessionStandard](t, body.Data)
	if len(list) != 1 || list[0].Name != "Brand One Standard" {
		t.Fatalf("expected a brand-scoped session to see only its own standard, got %+v", list)
	}
}

// setBrandBrsFlags is a small wrapper over the multipart brand-update
// endpoint for the two BRS-only fields, mirroring how the handler expects
// them (form-encoded "true"/"false", not JSON booleans).
func (e *testEnv) setBrandBrsFlags(t *testing.T, owner *http.Client, brandID string, fields map[string]string) {
	t.Helper()
	resp, body := e.doMultipart(t, owner, http.MethodPatch, "/partnerbrands/"+brandID, fields, "", "", nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("updating brand %s BRS flags %+v failed: %d %s", brandID, fields, resp.StatusCode, body.Error)
	}
}

func TestBrs_LicensedBrandResolvesToItself(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)

	p := e.createPartner(t, owner, "Nova Safra Co", "nova-safra-co")
	brand := e.createBrand(t, owner, p.ID, "Nova Safra", "3001")
	e.setBrandBrsFlags(t, owner, brand.ID, map[string]string{"can_sell_brs": "true"})

	brandClient := e.loginBrand(t, brand.Code)

	resp, body := e.doJSON(t, brandClient, http.MethodGet, "/brs-brand", nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("GET /brs-brand failed: %d %s", resp.StatusCode, body.Error)
	}
	got := mustField[struct {
		ID string `json:"id"`
	}](t, body.Data)
	if got.ID != brand.ID {
		t.Fatalf("expected the licensed session brand %s to resolve to itself, got %s", brand.ID, got.ID)
	}
}

func TestBrs_UnlicensedBrandResolvesToDefault(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)

	p := e.createPartner(t, owner, "Ponto Alto Co", "ponto-alto-co")
	defaultBrand := e.createBrand(t, owner, p.ID, "Ponto Alto", "3002")
	plainBrand := e.createBrand(t, owner, p.ID, "Marca X", "3003")

	e.setBrandBrsFlags(t, owner, defaultBrand.ID, map[string]string{
		"can_sell_brs":         "true",
		"is_default_brs_brand": "true",
	})

	brandClient := e.loginBrand(t, plainBrand.Code)

	resp, body := e.doJSON(t, brandClient, http.MethodGet, "/brs-brand", nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("GET /brs-brand failed: %d %s", resp.StatusCode, body.Error)
	}
	got := mustField[struct {
		ID string `json:"id"`
	}](t, body.Data)
	if got.ID != defaultBrand.ID {
		t.Fatalf("expected the unlicensed session brand to fall back to the default %s, got %s", defaultBrand.ID, got.ID)
	}
}

func TestBrs_NoDefaultConfiguredUnlicensedBrandReturns404(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)

	p := e.createPartner(t, owner, "No Default Co", "no-default-co")
	brand := e.createBrand(t, owner, p.ID, "Plain Brand", "3004")

	brandClient := e.loginBrand(t, brand.Code)

	resp, body := e.doJSON(t, brandClient, http.MethodGet, "/brs-brand", nil)
	if resp.StatusCode != http.StatusNotFound {
		t.Fatalf("expected 404 with no default BRS brand configured, got %d: %s", resp.StatusCode, body.Error)
	}
}

func TestBrs_SettingDefaultMovesIt(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)

	p := e.createPartner(t, owner, "Two Brands Co", "two-brands-co")
	brandA := e.createBrand(t, owner, p.ID, "Brand A", "3005")
	brandB := e.createBrand(t, owner, p.ID, "Brand B", "3006")

	e.setBrandBrsFlags(t, owner, brandA.ID, map[string]string{"can_sell_brs": "true"})
	e.setBrandBrsFlags(t, owner, brandB.ID, map[string]string{"can_sell_brs": "true"})

	e.setBrandBrsFlags(t, owner, brandA.ID, map[string]string{"is_default_brs_brand": "true"})
	e.setBrandBrsFlags(t, owner, brandB.ID, map[string]string{"is_default_brs_brand": "true"})

	var defaultCount int
	if err := e.pool.QueryRow(context.Background(),
		"SELECT count(*) FROM partner_brands WHERE is_default_brs_brand",
	).Scan(&defaultCount); err != nil {
		t.Fatalf("counting default BRS brands: %v", err)
	}
	if defaultCount != 1 {
		t.Fatalf("expected exactly one default BRS brand, got %d", defaultCount)
	}

	var aIsDefault bool
	if err := e.pool.QueryRow(context.Background(),
		"SELECT is_default_brs_brand FROM partner_brands WHERE id = $1", brandA.ID,
	).Scan(&aIsDefault); err != nil {
		t.Fatalf("reading brand A's default flag: %v", err)
	}
	if aIsDefault {
		t.Fatal("expected brand A to no longer be the default after brand B took it")
	}
}

func TestBrs_CheckConstraintRejectsUnlicensedDefault(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)

	p := e.createPartner(t, owner, "Unlicensed Co", "unlicensed-co")
	brand := e.createBrand(t, owner, p.ID, "Unlicensed Brand", "3007")

	// brand still has can_sell_brs=false (default) -- the check constraint
	// must reject handing it the default title, and the handler must
	// surface that as a 4xx, not a generic 500.
	resp, body := e.doMultipart(t, owner, http.MethodPatch, "/partnerbrands/"+brand.ID,
		map[string]string{"is_default_brs_brand": "true"}, "", "", nil)
	if resp.StatusCode < 400 || resp.StatusCode >= 500 {
		t.Fatalf("expected a 4xx setting is_default_brs_brand on a brand without can_sell_brs, got %d: %s", resp.StatusCode, body.Error)
	}
}

func TestBrs_CultivarIsBrsRoundTrips(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)

	resp, body := e.doJSON(t, owner, http.MethodPost, "/cultivars", map[string]any{
		"name": "BRS Piata", "is_brs": true,
	})
	if resp.StatusCode != http.StatusCreated {
		t.Fatalf("creating BRS cultivar failed: %d %s", resp.StatusCode, body.Error)
	}
	created := mustField[struct {
		ID    string `json:"id"`
		IsBrs bool   `json:"is_brs"`
	}](t, body.Data)
	if !created.IsBrs {
		t.Fatal("expected is_brs=true on create to round-trip in the response")
	}

	resp, body = e.doJSON(t, owner, http.MethodPatch, "/cultivars/"+created.ID, map[string]any{"is_brs": false})
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("updating cultivar is_brs failed: %d %s", resp.StatusCode, body.Error)
	}
	updated := mustField[struct {
		IsBrs bool `json:"is_brs"`
	}](t, body.Data)
	if updated.IsBrs {
		t.Fatal("expected is_brs=false to round-trip after update")
	}

	resp, body = e.doJSON(t, owner, http.MethodGet, "/cultivars/"+created.ID, nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("get cultivar failed: %d %s", resp.StatusCode, body.Error)
	}
	fetched := mustField[struct {
		IsBrs bool `json:"is_brs"`
	}](t, body.Data)
	if fetched.IsBrs {
		t.Fatal("expected persisted is_brs=false on fetch after update")
	}
}

// setPartnerActive flips a partner's is_active flag via the admin-only
// PATCH endpoint, mirroring how deactivation actually happens in the app.
func (e *testEnv) setPartnerActive(t *testing.T, owner *http.Client, partnerID string, active bool) {
	t.Helper()
	resp, body := e.doMultipart(t, owner, http.MethodPatch, "/partners/"+partnerID,
		map[string]string{"is_active": fmt.Sprintf("%t", active)}, "", "", nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("setting partner %s is_active=%t failed: %d %s", partnerID, active, resp.StatusCode, body.Error)
	}
}

// TestSecurity_DeactivatedPartnerBrandRejectedOnRequest covers layer 1: a
// live brand session must stop working immediately once its partner is
// deactivated, not just at its next login.
func TestSecurity_DeactivatedPartnerBrandRejectedOnRequest(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)

	p := e.createPartner(t, owner, "Deactivate Request Co", "deactivate-request-co")
	brand := e.createBrand(t, owner, p.ID, "Deactivate Request Brand", "6001")

	brandClient := e.loginBrand(t, brand.Code)

	resp, body := e.doJSON(t, brandClient, http.MethodGet, "/standards", nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 for an active brand's own standards, got %d: %s", resp.StatusCode, body.Error)
	}

	e.setPartnerActive(t, owner, p.ID, false)

	resp, body = e.doJSON(t, brandClient, http.MethodGet, "/standards", nil)
	if resp.StatusCode != http.StatusForbidden {
		t.Fatalf("expected 403 for a brand session under a deactivated partner, got %d: %s", resp.StatusCode, body.Error)
	}

	// Sign-out must stay reachable, or the deactivated brand's refresh token
	// is never revoked and the browser can't even clear its own session.
	resp, body = e.doJSON(t, brandClient, http.MethodPost, "/auth/brand/logout", nil)
	if resp.StatusCode != http.StatusNoContent {
		t.Fatalf("expected 204 for a deactivated brand's own sign-out, got %d: %s", resp.StatusCode, body.Error)
	}
}

// TestSecurity_DeactivatedPartnerBrandRejectedOnRefresh covers layer 2: the
// refresh endpoint must consult the partner too, not just mint a fresh
// access token off a still-valid refresh token. The replay below shows the
// session is unusable after rejection, which rotation alone (the presented
// token is deleted the moment RefreshAccessToken runs) would already
// guarantee for this one token -- it does not by itself prove the rejection
// path revoked every other still-live refresh token for the brand. That
// broader revoke is exercised by TestSecurity_DeactivatedPartnerBrandRevokesAllSessions.
func TestSecurity_DeactivatedPartnerBrandRejectedOnRefresh(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)

	p := e.createPartner(t, owner, "Deactivate Refresh Co", "deactivate-refresh-co")
	brand := e.createBrand(t, owner, p.ID, "Deactivate Refresh Brand", "6002")

	brandClient := e.loginBrand(t, brand.Code)

	e.setPartnerActive(t, owner, p.ID, false)

	resp, body := e.doJSON(t, brandClient, http.MethodPost, "/auth/brand/refresh", nil)
	if resp.StatusCode != http.StatusForbidden {
		t.Fatalf("expected 403 refreshing a deactivated brand's session, got %d: %s", resp.StatusCode, body.Error)
	}
	if body.Code != "partner_inactive" {
		t.Fatalf("expected code %q, got %q (error: %s)", "partner_inactive", body.Code, body.Error)
	}

	// Reactivating the partner must not let the same (rotated-away) refresh
	// token resurrect the session; a fresh login (new refresh token) is
	// required instead.
	e.setPartnerActive(t, owner, p.ID, true)
	resp, _ = e.doJSON(t, brandClient, http.MethodPost, "/auth/brand/refresh", nil)
	if resp.StatusCode != http.StatusUnauthorized {
		t.Fatalf("expected 401 reusing a refresh token revoked by deactivation, got %d", resp.StatusCode)
	}
}

// TestSecurity_DeactivatedPartnerBrandRevokesAllSessions proves the batch
// revoke: a rejected refresh on ONE device must kill every other still-live
// refresh token for the same brand, not just the one presented. Rotation
// alone (RefreshAccessToken deletes the presented token before minting its
// replacement) cannot explain this -- deviceB's token is never presented to
// the endpoint that rejects deviceA, so its death can only come from
// RevokeAllRefreshTokensBySubject.
func TestSecurity_DeactivatedPartnerBrandRevokesAllSessions(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)

	p := e.createPartner(t, owner, "Deactivate All Sessions Co", "deactivate-all-sessions-co")
	brand := e.createBrand(t, owner, p.ID, "Deactivate All Sessions Brand", "6003")

	deviceA := e.loginBrand(t, brand.Code)
	deviceB := e.loginBrand(t, brand.Code)

	e.setPartnerActive(t, owner, p.ID, false)

	resp, body := e.doJSON(t, deviceA, http.MethodPost, "/auth/brand/refresh", nil)
	if resp.StatusCode != http.StatusForbidden {
		t.Fatalf("expected 403 refreshing deviceA under a deactivated partner, got %d: %s", resp.StatusCode, body.Error)
	}

	e.setPartnerActive(t, owner, p.ID, true)

	// deviceB's refresh token was never presented to the endpoint that just
	// rejected deviceA -- if it's still dead here, only the subject-wide
	// revoke can be responsible.
	resp, _ = e.doJSON(t, deviceB, http.MethodPost, "/auth/brand/refresh", nil)
	if resp.StatusCode != http.StatusUnauthorized {
		t.Fatalf("expected 401 for deviceB's untouched refresh token after deviceA's rejection revoked the whole subject, got %d", resp.StatusCode)
	}
}

// TestSecurity_StaffRefreshUnaffectedByPartnerActiveCheck guards against the
// refresh check accidentally applying to staff sessions, which have no
// partner to look up in the first place.
func TestSecurity_StaffRefreshUnaffectedByPartnerActiveCheck(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)

	resp, body := e.doJSON(t, owner, http.MethodPost, "/auth/refresh", nil)
	if resp.StatusCode != http.StatusNoContent {
		t.Fatalf("expected 204 for a staff session refresh, got %d: %s", resp.StatusCode, body.Error)
	}
}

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

// --- test server plumbing ---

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

// --- fixtures ---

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

// --- Auth ---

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

	// Reusing the old (now rotated-away) refresh token must fail.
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

// --- Cultivars ---

func TestCultivarCRUD(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)

	resp, body := e.doJSON(t, owner, http.MethodPost, "/cultivars", map[string]string{
		"name": "Xaraes", "pms_golden": "2.5", "pms_podium": "2.6",
	})
	if resp.StatusCode != http.StatusCreated {
		t.Fatalf("creating cultivar failed: %d %s", resp.StatusCode, body.Error)
	}
	created := mustField[struct {
		ID   string `json:"id"`
		Name string `json:"name"`
	}](t, body.Data)

	// Duplicate name -> 409
	resp, _ = e.doJSON(t, owner, http.MethodPost, "/cultivars", map[string]string{
		"name": "Xaraes", "pms_golden": "1", "pms_podium": "1",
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

func TestCultivarDetailsCRUD(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)

	resp, body := e.doJSON(t, owner, http.MethodPost, "/cultivars", map[string]string{
		"name": "Marandu", "pms_golden": "2.2", "pms_podium": "2.3",
	})
	if resp.StatusCode != http.StatusCreated {
		t.Fatalf("creating cultivar failed: %d %s", resp.StatusCode, body.Error)
	}
	cultivar := mustField[struct {
		ID string `json:"id"`
	}](t, body.Data)

	// Out-of-range indicator -> 400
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

	resp, body = e.doJSON(t, owner, http.MethodGet, "/cultivars/"+cultivar.ID+"/details", nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("get details failed: %d %s", resp.StatusCode, body.Error)
	}

	resp, body = e.doJSON(t, owner, http.MethodPatch, "/cultivars/"+cultivar.ID+"/details", map[string]any{
		"ind_soil_fertility": 20,
	})
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("update details failed: %d %s", resp.StatusCode, body.Error)
	}

	resp, _ = e.doJSON(t, owner, http.MethodDelete, "/cultivars/"+cultivar.ID+"/details", nil)
	if resp.StatusCode != http.StatusNoContent {
		t.Fatalf("delete details failed: %d", resp.StatusCode)
	}
}

// --- Partners & Partner Brands ---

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

	// Duplicate code -> 409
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

// --- Users ---

func TestUsers_InviteUpdateDelete(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)

	staff, staffID := e.createStaffUser(t, owner, "staff1@test.local", "staff-password-123")

	// Self-update is allowed.
	resp, body := e.doMultipart(t, staff, http.MethodPatch, "/users/"+staffID, map[string]string{"name": "Staff One"}, "", "", nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("self-update failed: %d %s", resp.StatusCode, body.Error)
	}

	// Self-delete is allowed.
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

// --- Users: promote/demote ---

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

// --- Images ---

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

// --- Security regressions ---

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
		"name": "Should Not Exist", "pms_golden": "1", "pms_podium": "1",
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

	// The staff session must still work for a staff-only write — the brand
	// login must not have clobbered it.
	resp, body := e.doJSON(t, owner, http.MethodPost, "/cultivars", map[string]string{
		"name": "Should Exist", "pms_golden": "1", "pms_podium": "1",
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

// --- BRS watermark brand resolution ---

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
		"name": "BRS Piata", "pms_golden": "2.1", "pms_podium": "2.2", "is_brs": true,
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

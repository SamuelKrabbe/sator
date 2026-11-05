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
	// A origem do app do cliente quando um teste precisa separar os dois apps; em prod são
	// um site só, então o navegador manda os cookies dos dois apps para a API.
	testAppOrigin = "https://app.test.local"
)

type testEnv struct {
	baseURL string
	api     string // ex.: "/api/vdev"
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
		AllowedOrigins:         []string{testOrigin, testAppOrigin},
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

// Passagem sem efeito: apiVersion já devolve "vX". Mantida para clareza nas chamadas.
func trimMajor(v string) string { return v }

// newClient devolve um cliente novo com cookie jar no mesmo servidor
// (para uma segunda "sessão", ex.: outro usuário logado ou uma marca).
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
	return e.doFrom(t, client, testOrigin, method, path, body, contentType)
}

func (e *testEnv) doFrom(t *testing.T, client *http.Client, origin, method, path string, body io.Reader, contentType string) (*http.Response, apiResponse) {
	t.Helper()
	req, err := http.NewRequest(method, e.api+path, body)
	if err != nil {
		t.Fatalf("new request: %v", err)
	}
	if contentType != "" {
		req.Header.Set("Content-Type", contentType)
	}
	req.Header.Set("Origin", origin)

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

// Espelha o que todo endpoint de logo/avatar espera no servidor.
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

// loginBrand faz login por código de marca e devolve um cliente novo com cookie jar
// para essa sessão (espelha loginOwner para staff).
func (e *testEnv) loginBrand(t *testing.T, code string) *http.Client {
	t.Helper()
	client := e.newClient(t)
	resp, body := e.doJSON(t, client, http.MethodPost, "/auth/brand/login", map[string]string{"code": code})
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("brand login failed for code %s: %d %s", code, resp.StatusCode, body.Error)
	}
	return client
}

// Lido do banco porque a API nunca o expõe: só vai no e-mail de convite,
// que os testes pulam.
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

// createStaffUser convida um usuário como owner, aceita o convite com senha nova
// e devolve um cliente logado e o ID do usuário.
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
	ID          string `json:"id"` // o produto
	LogoImageID string `json:"logo_image_id"`
	// O código do dono, subject da sessão; preenchido por createBrand, nunca decodificado.
	CodeID string `json:"-"`
	Code   string `json:"-"`
}

func (e *testEnv) createBrand(t *testing.T, owner *http.Client, partnerID, name, code string) createdBrand {
	t.Helper()
	resp, body := e.doMultipart(t, owner, http.MethodPost, "/partners/"+partnerID+"/brands",
		map[string]string{"name": name},
		"logo", "logo.png", testutil.PNGBytes(64, 64),
	)
	if resp.StatusCode != http.StatusCreated {
		t.Fatalf("creating brand failed: %d %s", resp.StatusCode, body.Error)
	}
	b := mustField[createdBrand](t, body.Data)
	c := e.createCode(t, owner, partnerID, b.ID, code)
	b.CodeID, b.Code = c.ID, c.Code
	return b
}

type createdCode struct {
	ID        string `json:"id"`
	PartnerID string `json:"partner_id"`
	BrandID   string `json:"brand_id"`
	Code      string `json:"code"`
}

func (e *testEnv) createCode(t *testing.T, owner *http.Client, partnerID, brandID, code string) createdCode {
	t.Helper()
	resp, body := e.doJSON(t, owner, http.MethodPost, "/partner-brands", map[string]string{
		"partner_id": partnerID, "brand_id": brandID, "code": code,
	})
	if resp.StatusCode != http.StatusCreated {
		t.Fatalf("creating code failed: %d %s", resp.StatusCode, body.Error)
	}
	return mustField[createdCode](t, body.Data)
}

func (e *testEnv) patchCode(t *testing.T, owner *http.Client, codeID string, fields map[string]any) {
	t.Helper()
	resp, body := e.doJSON(t, owner, http.MethodPatch, "/partner-brands/"+codeID, fields)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("updating code %s with %+v failed: %d %s", codeID, fields, resp.StatusCode, body.Error)
	}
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
		ID         string `json:"id"`
		CanSellBrs bool   `json:"can_sell_brs"`
	}](t, body.Data)
	if me.ID != brand.CodeID {
		t.Fatalf("expected code identity %s, got %s", brand.CodeID, me.ID)
	}
	// app/ decide por isto se busca os padrões BRS.
	if me.CanSellBrs {
		t.Fatal("a brand created without the BRS licence reported can_sell_brs true")
	}

	// Deploys de dev compartilham um host de API, então o cookie que sobrou do outro app não pode logar
	// aqui. 401, não 403: RequireAuth lê só o nome do próprio cookie, então ele não é credencial.
	resp, _ = e.doJSON(t, brandClient, http.MethodGet, "/auth/me", nil)
	if resp.StatusCode != http.StatusUnauthorized {
		t.Fatalf("expected 401 for brand cookie on staff /auth/me, got %d", resp.StatusCode)
	}
	resp, _ = e.doJSON(t, owner, http.MethodGet, "/auth/brand/me", nil)
	if resp.StatusCode != http.StatusUnauthorized {
		t.Fatalf("expected 401 for staff cookie on brand /auth/brand/me, got %d", resp.StatusCode)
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
	// Gênero/rótulo vêm de SpeciesList na hora do map, nunca gravados;
	// é a parte que app/ e admin/ de fato renderizam.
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

type detailsPayload struct {
	Uses                 []string `json:"uses"`
	FertilityRequirement *int     `json:"fertility_requirement"`
	SeedingRateKgSpvHa   *struct {
		Lower string `json:"lower"`
		Upper string `json:"upper"`
	} `json:"seeding_rate_kg_spv_ha"`
	Sources []struct {
		Type      string  `json:"type"`
		Title     *string `json:"title"`
		URL       *string `json:"url"`
		CheckedOn *string `json:"checked_on"`
	} `json:"sources"`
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
	path := "/cultivars/" + cultivar.ID + "/details"

	resp, body = e.doJSON(t, owner, http.MethodPost, path, map[string]any{"fertility_requirement": 6})
	if resp.StatusCode != http.StatusBadRequest || body.Code != "scale_out_of_range" {
		t.Fatalf("scale 6: got %d %q, want 400 scale_out_of_range", resp.StatusCode, body.Code)
	}
	resp, body = e.doJSON(t, owner, http.MethodPost, path, map[string]any{"uses": []string{"corte"}})
	if resp.StatusCode != http.StatusBadRequest || body.Code != "invalid_option" {
		t.Fatalf("unknown use: got %d %q, want 400 invalid_option", resp.StatusCode, body.Code)
	}
	// Um build do admin anterior ao remodel ainda manda os nomes antigos; deve falhar
	// alto em vez de salvar um registro com todo campo novo vazio.
	resp, _ = e.doJSON(t, owner, http.MethodPost, path, map[string]any{"ind_soil_fertility": 15})
	if resp.StatusCode != http.StatusBadRequest {
		t.Fatalf("old field name: got %d, want 400", resp.StatusCode)
	}

	resp, body = e.doJSON(t, owner, http.MethodPost, path, map[string]any{
		"uses":                   []string{"pastejo", "feno"},
		"fertility_requirement":  4,
		"seeding_rate_kg_spv_ha": map[string]string{"lower": "3", "upper": "4.5"},
		"sources": []map[string]any{
			{"type": "embrapa", "title": "Pasto Certo", "url": "https://www.pastocerto.com/details/1/marandu", "checked_on": "2026-10-19"},
			{"type": "other", "title": "IZ/APTA"},
		},
	})
	if resp.StatusCode != http.StatusCreated {
		t.Fatalf("creating cultivar details failed: %d %s", resp.StatusCode, body.Error)
	}
	created := mustField[detailsPayload](t, body.Data)
	if len(created.Uses) != 2 || created.FertilityRequirement == nil || *created.FertilityRequirement != 4 ||
		created.SeedingRateKgSpvHa == nil || created.SeedingRateKgSpvHa.Upper != "4.5" ||
		len(created.Sources) != 2 || created.Sources[0].CheckedOn == nil || *created.Sources[0].CheckedOn != "2026-10-19" ||
		created.Sources[1].Type != "other" || created.Sources[1].URL != nil {
		t.Fatalf("created = %+v, want every sent field back", created)
	}

	// O caminho de leitura com joins é de onde o app sincroniza, então deve selecionar as colunas novas.
	resp, body = e.doJSON(t, owner, http.MethodGet, "/cultivars/"+cultivar.ID+"/detailed", nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("get cultivar with details failed: %d %s", resp.StatusCode, body.Error)
	}
	joined := mustField[struct {
		Details detailsPayload `json:"details"`
	}](t, body.Data)
	if len(joined.Details.Sources) != 2 || joined.Details.Sources[0].URL == nil ||
		*joined.Details.Sources[0].URL != "https://www.pastocerto.com/details/1/marandu" || len(joined.Details.Uses) != 2 {
		t.Fatalf("joined details = %+v, want the saved source and uses", joined.Details)
	}

	resp, body = e.doJSON(t, owner, http.MethodPatch, path, map[string]any{"fertility_requirement": 5})
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("update details failed: %d %s", resp.StatusCode, body.Error)
	}
	replaced := mustField[detailsPayload](t, body.Data)
	if replaced.Uses == nil || len(replaced.Uses) != 0 || replaced.Sources == nil || len(replaced.Sources) != 0 || *replaced.FertilityRequirement != 5 {
		t.Fatalf("replaced = %+v, want the omitted fields cleared and uses an empty list", replaced)
	}

	resp, _ = e.doJSON(t, owner, http.MethodDelete, path, nil)
	if resp.StatusCode != http.StatusNoContent {
		t.Fatalf("delete details failed: %d", resp.StatusCode)
	}
	resp, _ = e.doJSON(t, owner, http.MethodGet, path, nil)
	if resp.StatusCode != http.StatusNotFound {
		t.Fatalf("get after delete: got %d, want 404", resp.StatusCode)
	}
}

// Nenhum reader configurado aqui, que é também como fica um ambiente novo.
func TestPastoCertoRead_IsStaffOnlyAndNamesAMissingReader(t *testing.T) {
	e := newTestEnv(t)
	link := map[string]string{"url": "https://www.pastocerto.com/details/12/brs-piata"}

	resp, _ := e.doJSON(t, e.newClient(t), http.MethodPost, "/pasto-certo/read", link)
	if resp.StatusCode != http.StatusUnauthorized {
		t.Fatalf("signed out: got %d, want 401", resp.StatusCode)
	}

	owner := e.loginOwner(t)
	resp, body := e.doJSON(t, owner, http.MethodPost, "/pasto-certo/read", map[string]string{"url": "https://example.com/details/1"})
	if resp.StatusCode != http.StatusBadRequest || body.Code != "pasto_certo_url_invalid" {
		t.Fatalf("foreign link: got %d %q, want 400 pasto_certo_url_invalid", resp.StatusCode, body.Code)
	}
	resp, body = e.doJSON(t, owner, http.MethodPost, "/pasto-certo/read", link)
	if resp.StatusCode != http.StatusServiceUnavailable || body.Code != "reader_unavailable" {
		t.Fatalf("no reader: got %d %q, want 503 reader_unavailable", resp.StatusCode, body.Code)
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

	resp, body := e.doJSON(t, owner, http.MethodPost, "/partner-brands", map[string]string{
		"partner_id": p.ID, "brand_id": brand.ID, "code": "2468",
	})
	if resp.StatusCode != http.StatusConflict {
		t.Fatalf("expected 409 for duplicate brand code, got %d", resp.StatusCode)
	}
	if body.Code != "brand_code_unavailable" {
		t.Fatalf("expected code brand_code_unavailable, got %q", body.Code)
	}

	resp, body = e.doJSON(t, owner, http.MethodGet, "/brands/"+brand.ID, nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("get brand failed: %d %s", resp.StatusCode, body.Error)
	}

	resp, body = e.doJSON(t, owner, http.MethodGet, "/partner-brands/code/suggest", nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("suggest code failed: %d %s", resp.StatusCode, body.Error)
	}

	resp, body = e.doMultipart(t, owner, http.MethodPatch, "/brands/"+brand.ID,
		map[string]string{"name": "Blue River Renamed"}, "", "", nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("update brand failed: %d %s", resp.StatusCode, body.Error)
	}

	resp, _ = e.doJSON(t, owner, http.MethodGet, "/partners/"+p.ID+"/brands", nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("list brands failed: %d", resp.StatusCode)
	}

	resp, body = e.doJSON(t, owner, http.MethodDelete, "/brands/"+brand.ID, nil)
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
	// Sem chave estrangeira desde a migration 00013, então nada mais os remove.
	var left int
	if err := e.pool.QueryRow(context.Background(),
		"SELECT COUNT(*) FROM refresh_tokens WHERE subject_id = $1", staffID,
	).Scan(&left); err != nil {
		t.Fatalf("counting refresh tokens: %v", err)
	}
	if left != 0 {
		t.Fatalf("%d refresh token(s) outlived their deleted user", left)
	}
}

// Nada mais remove um token cujo aparelho nunca voltou.
func TestAuth_MintingPrunesTheSubjectsExpiredRefreshTokens(t *testing.T) {
	e := newTestEnv(t)
	ctx := context.Background()
	var ownerID string
	if err := e.pool.QueryRow(ctx, "SELECT id FROM users WHERE email = $1", ownerEmail).Scan(&ownerID); err != nil {
		t.Fatalf("reading owner id: %v", err)
	}
	if _, err := e.pool.Exec(ctx,
		"INSERT INTO refresh_tokens (subject_id, subject_type, token_hash, expires_at) VALUES ($1, 'user', 'stale-hash', now() - interval '1 day')",
		ownerID,
	); err != nil {
		t.Fatalf("seeding an expired token: %v", err)
	}

	e.loginOwner(t)

	var expired, live int
	if err := e.pool.QueryRow(ctx,
		"SELECT COUNT(*) FILTER (WHERE expires_at <= now()), COUNT(*) FILTER (WHERE expires_at > now()) FROM refresh_tokens WHERE subject_id = $1",
		ownerID,
	).Scan(&expired, &live); err != nil {
		t.Fatalf("counting tokens: %v", err)
	}
	if expired != 0 || live != 1 {
		t.Fatalf("expired %d, live %d; want 0 and 1", expired, live)
	}
}

func TestUsers_LoginIgnoresEmailCase(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)

	e.createStaffUser(t, owner, "Mixed.Case@test.local", "staff-password-123")

	for _, typed := range []string{"mixed.case@test.local", "MIXED.CASE@TEST.LOCAL"} {
		resp, body := e.doJSON(t, e.newClient(t), http.MethodPost, "/auth/login", map[string]string{
			"email":    typed,
			"password": "staff-password-123",
		})
		if resp.StatusCode != http.StatusOK {
			t.Fatalf("login as %q: %d %s", typed, resp.StatusCode, body.Error)
		}
	}
}

func TestUsers_InviteAndEmailChangeRefuseCaseOnlyDuplicates(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)

	e.createStaffUser(t, owner, "taken@test.local", "staff-password-123")

	resp, body := e.doJSON(t, owner, http.MethodPost, "/users", map[string]string{"email": "TAKEN@test.local", "appURL": testOrigin})
	if resp.StatusCode != http.StatusConflict || body.Code != "email_unavailable" {
		t.Fatalf("invite differing by case: got %d %q, want 409 email_unavailable", resp.StatusCode, body.Code)
	}

	staff, staffID := e.createStaffUser(t, owner, "other@test.local", "staff-password-123")
	resp, body = e.doMultipart(t, staff, http.MethodPatch, "/users/"+staffID, map[string]string{
		"email":            "Taken@test.local",
		"current_password": "staff-password-123",
	}, "", "", nil)
	if resp.StatusCode != http.StatusConflict || body.Code != "email_unavailable" {
		t.Fatalf("email change differing by case: got %d %q, want 409 email_unavailable", resp.StatusCode, body.Code)
	}

	resp, body = e.doMultipart(t, staff, http.MethodPatch, "/users/"+staffID, map[string]string{
		"email":            "Other@test.local",
		"current_password": "staff-password-123",
	}, "", "", nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("recasing one's own address: %d %s", resp.StatusCode, body.Error)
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

	// O superuser recém-promovido pode descer sozinho.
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

	// Um convite não aceito não é conta utilizável: promovê-lo deixaria um superuser real
	// descer enquanto o único restante não consegue logar.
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

	// Um superuser par não rebaixa nem apaga outro; só desce a si mesmo.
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

// Uploads deduplicam por hash, então todo asset num teste de escopo precisa de dimensões
// próprias, ou duas entidades acabam dividindo uma linha de imagem.
func (e *testEnv) setPartnerLogo(t *testing.T, owner *http.Client, partnerID string, dim int) string {
	t.Helper()
	resp, body := e.doMultipart(t, owner, http.MethodPatch, "/partners/"+partnerID,
		nil, "logo", "logo.png", testutil.PNGBytes(dim, dim),
	)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("setting logo for partner %s failed: %d %s", partnerID, resp.StatusCode, body.Error)
	}
	return mustField[createdPartner](t, body.Data).LogoImageID
}

func (e *testEnv) setBrandLogo(t *testing.T, owner *http.Client, brandID string, dim int) string {
	t.Helper()
	resp, body := e.doMultipart(t, owner, http.MethodPatch, "/brands/"+brandID,
		nil, "logo", "logo.png", testutil.PNGBytes(dim, dim),
	)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("setting logo for brand %s failed: %d %s", brandID, resp.StatusCode, body.Error)
	}
	return mustField[createdBrand](t, body.Data).LogoImageID
}

// Um usuário só atualiza a si mesmo, então isto recebe a sessão do próprio usuário.
func (e *testEnv) setUserAvatar(t *testing.T, self *http.Client, userID string, dim int) string {
	t.Helper()
	resp, body := e.doMultipart(t, self, http.MethodPatch, "/users/"+userID,
		nil, "avatar", "avatar.png", testutil.PNGBytes(dim, dim),
	)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("setting avatar for user %s failed: %d %s", userID, resp.StatusCode, body.Error)
	}
	updated := mustField[struct {
		AvatarImageID string `json:"avatar_image_id"`
	}](t, body.Data)
	if updated.AvatarImageID == "" {
		t.Fatal("expected the updated user to carry an avatar image id")
	}
	return updated.AvatarImageID
}

// F-3: um presign assinava qualquer imagem cujo id o chamador soubesse, entre sessões.
func TestSecurity_BrandPresignIsScopedToWhatItMaySee(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)

	sessionPartner := e.createPartner(t, owner, "Scoped Co", "scoped-co")
	sessionBrand := e.createBrand(t, owner, sessionPartner.ID, "Scoped Brand", "4001")
	sessionPartnerLogo := e.setPartnerLogo(t, owner, sessionPartner.ID, 101)
	sessionBrandLogo := e.setBrandLogo(t, owner, sessionBrand.ID, 102)

	// A marca BRS licenciada fica sob outro parceiro, e seus logos são o que a marca
	// d'água do app resolve para toda marca não licenciada.
	brsPartner := e.createPartner(t, owner, "Licensor Co", "licensor-co")
	brsBrand := e.createBrand(t, owner, brsPartner.ID, "Licensor Brand", "4002")
	e.setBrandBrsFlags(t, owner, brsBrand.ID, map[string]string{
		"can_sell_brs":         "true",
		"is_default_brs_brand": "true",
	})
	strangerBrand := e.createBrand(t, owner, brsPartner.ID, "Stranger Brand", "4003")
	brsPartnerLogo := e.setPartnerLogo(t, owner, brsPartner.ID, 103)
	brsBrandLogo := e.setBrandLogo(t, owner, brsBrand.ID, 104)
	strangerBrandLogo := e.setBrandLogo(t, owner, strangerBrand.ID, 105)

	staffClient, staffUserID := e.createStaffUser(t, owner, "avatar-owner@test.local", "avatar-owner-password-123")
	staffAvatarID := e.setUserAvatar(t, staffClient, staffUserID, 106)

	brandClient := e.loginBrand(t, sessionBrand.Code)

	allowed := map[string]string{
		"its own brand logo":   sessionBrandLogo,
		"its own partner logo": sessionPartnerLogo,
		"the BRS brand logo":   brsBrandLogo,
		"the BRS partner logo": brsPartnerLogo,
	}
	for what, id := range allowed {
		resp, body := e.doJSON(t, brandClient, http.MethodGet, "/images/"+id+"/url", nil)
		if resp.StatusCode != http.StatusOK {
			t.Fatalf("expected a brand session to presign %s, got %d %s", what, resp.StatusCode, body.Error)
		}
	}

	denied := map[string]string{
		"a staff avatar":          staffAvatarID,
		"an unrelated brand logo": strangerBrandLogo,
	}
	for what, id := range denied {
		resp, _ := e.doJSON(t, brandClient, http.MethodGet, "/images/"+id+"/url", nil)
		if resp.StatusCode != http.StatusNotFound {
			t.Fatalf("expected 404 for a brand session presigning %s, got %d", what, resp.StatusCode)
		}
	}

	// O lote descarta o que não pode assinar em vez de reprovar a requisição inteira.
	resp, body := e.doJSON(t, brandClient, http.MethodPost, "/images/batch-urls", map[string]any{
		"ids": []string{sessionBrandLogo, staffAvatarID},
	})
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("batch presign failed: %d %s", resp.StatusCode, body.Error)
	}
	urls := mustField[map[string]struct {
		URL string `json:"url"`
	}](t, body.Data)
	if _, ok := urls[staffAvatarID]; ok {
		t.Fatal("expected the staff avatar to be omitted from a brand session's batch presign")
	}
	if _, ok := urls[sessionBrandLogo]; !ok {
		t.Fatal("expected the brand's own logo to survive the batch presign")
	}
}

// O staff usa o admin/ sobre todo parceiro, marca e usuário, então as grades precisam
// continuar resolvendo assets que o usuário atuante não possui.
func TestSecurity_StaffPresignIsNotScoped(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)

	p := e.createPartner(t, owner, "Grid Co", "grid-co")
	brand := e.createBrand(t, owner, p.ID, "Grid Brand", "4101")

	staff, _ := e.createStaffUser(t, owner, "grid-staff@test.local", "grid-staff-password-123")
	otherClient, otherUserID := e.createStaffUser(t, owner, "grid-other@test.local", "grid-other-password-123")
	otherAvatarID := e.setUserAvatar(t, otherClient, otherUserID, 107)

	for _, id := range []string{p.LogoImageID, brand.LogoImageID, otherAvatarID} {
		resp, body := e.doJSON(t, staff, http.MethodGet, "/images/"+id+"/url", nil)
		if resp.StatusCode != http.StatusOK {
			t.Fatalf("expected a staff session to presign %s, got %d %s", id, resp.StatusCode, body.Error)
		}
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

	// 401: uma rota de staff lê só o cookie de staff, então o da marca nunca é lido.
	// O 403 de RequireSubjectType guarda as rotas que aceitam os dois cookies.
	resp, _ = e.doJSON(t, brandClient, http.MethodPost, "/cultivars", map[string]string{
		"name": "Should Not Exist",
	})
	if resp.StatusCode != http.StatusUnauthorized {
		t.Fatalf("expected 401 for brand session on a staff-only route, got %d", resp.StatusCode)
	}

	resp, _ = e.doJSON(t, brandClient, http.MethodGet, "/users", nil)
	if resp.StatusCode != http.StatusUnauthorized {
		t.Fatalf("expected 401 for brand session on GET /users, got %d", resp.StatusCode)
	}
}

// Navegadores não separam cookies por porta, então antes de staff e marca usarem
// nomes distintos, logar num app dava 403 em toda escrita do outro.
func TestSecurity_StaffAndBrandSessionsDoNotCollideInSameCookieJar(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)

	p := e.createPartner(t, owner, "Collide Co", "collide-co")
	e.createBrand(t, owner, p.ID, "Collide Brand", "2222")

	// Mesmo cookie jar da sessão de staff: simula um navegador usado para
	// o app admin e o app do cliente.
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

	// A direção que regrediu: um RequireAuth compartilhado resolvia o cookie que checasse
	// primeiro, então um cookie de staff que sobrou dava 403 numa sessão de marca válida.
	resp, body = e.doJSON(t, owner, http.MethodGet, "/auth/brand/me", nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 for brand session on GET /auth/brand/me despite a staff cookie in the same jar, got %d: %s", resp.StatusCode, body.Error)
	}

	resp, body = e.doJSON(t, owner, http.MethodPost, "/auth/brand/logout", nil)
	if resp.StatusCode != http.StatusNoContent {
		t.Fatalf("expected 204 for brand session on POST /auth/brand/logout despite a staff cookie in the same jar, got %d: %s", resp.StatusCode, body.Error)
	}
}

// Um navegador, admin logado numa origem e app do cliente na outra: cada app
// deve agir como sua própria sessão nas rotas que aceitam os dois cookies.
func TestSecurity_EachAppActsAsTheSessionIssuedToItsOrigin(t *testing.T) {
	e := newTestEnv(t)
	jar := e.loginOwner(t)
	p := e.createPartner(t, jar, "Both Co", "both-co")
	e.createBrand(t, jar, p.ID, "Both Brand", "3333")

	login, _ := json.Marshal(map[string]string{"code": "3333"})
	if resp, body := e.doFrom(t, jar, testAppOrigin, http.MethodPost, "/auth/brand/login", bytes.NewReader(login), "application/json"); resp.StatusCode != http.StatusOK {
		t.Fatalf("brand login failed: %d %s", resp.StatusCode, body.Error)
	}

	if resp, body := e.doFrom(t, jar, testAppOrigin, http.MethodGet, "/partners", nil, ""); resp.StatusCode != http.StatusForbidden {
		t.Fatalf("app listing partners with a staff cookie beside it: got %d %s, want 403", resp.StatusCode, body.Error)
	}
	if resp, body := e.doFrom(t, jar, testOrigin, http.MethodGet, "/partners", nil, ""); resp.StatusCode != http.StatusOK {
		t.Fatalf("admin listing partners with a brand cookie beside it: got %d %s, want 200", resp.StatusCode, body.Error)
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

// Editar perfil é só para si, mesmo para o superuser que convidou todos. Voltar a deixar
// o owner editar qualquer um passaria no CI em silêncio sem este teste.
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
	ID         string `json:"id"`
	BrandID    string `json:"brand_id"`
	Name       string `json:"name"`
	SharedWith []struct {
		BrandID   string `json:"brand_id"`
		BrandName string `json:"brand_name"`
	} `json:"shared_with"`
}

func (e *testEnv) createStandard(t *testing.T, owner *http.Client, brandID string, body map[string]any) createdStandard {
	t.Helper()
	resp, respBody := e.doJSON(t, owner, http.MethodPost, "/brands/"+brandID+"/standards", body)
	if resp.StatusCode != http.StatusCreated {
		t.Fatalf("creating standard %+v for brand %s failed: %d %s", body, brandID, resp.StatusCode, respBody.Error)
	}
	return mustField[createdStandard](t, respBody.Data)
}

func (e *testEnv) listStandardsForBrand(t *testing.T, owner *http.Client, brandID string) []createdStandard {
	t.Helper()
	resp, body := e.doJSON(t, owner, http.MethodGet, "/brands/"+brandID+"/standards", nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("listing standards for brand %s failed: %d %s", brandID, resp.StatusCode, body.Error)
	}
	return mustField[[]createdStandard](t, body.Data)
}

// Reprova o teste alto em vez de devolver um valor zero que parece real.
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

// Cenário 1: um padrão compartilhado acompanha o pms_set da origem ao vivo; um copiado se separa
// na criação e para de seguir edições posteriores.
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

// Cenário 2: renomear muda só o próprio nome, e o compartilhamento sobrevive.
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

// Cenário 3: desvincular separa num pms_set novo com os valores atuais e limpa
// shared_with nos dois ex-irmãos.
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

// Cenário 4: desvincular um padrão nunca compartilhado não pode separá-lo num set vazio.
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

// TestStandard_DuplicateNameConflictsPerBrandOnly cobre o cenário 5: a restrição
// UNIQUE(brand_id, name) vale por marca, não globalmente.
func TestStandard_DuplicateNameConflictsPerBrandOnly(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)

	p := e.createPartner(t, owner, "Dup Name Co", "dup-name-co")
	brand1 := e.createBrand(t, owner, p.ID, "Dup Brand One", "5401")
	brand2 := e.createBrand(t, owner, p.ID, "Dup Brand Two", "5402")

	e.createStandard(t, owner, brand1.ID, map[string]any{"name": "Shared Name"})

	resp, body := e.doJSON(t, owner, http.MethodPost, "/brands/"+brand1.ID+"/standards", map[string]any{"name": "Shared Name"})
	if resp.StatusCode != http.StatusConflict {
		t.Fatalf("expected 409 for a duplicate standard name within the same brand, got %d: %s", resp.StatusCode, body.Error)
	}

	resp, body = e.doJSON(t, owner, http.MethodPost, "/brands/"+brand2.ID+"/standards", map[string]any{"name": "Shared Name"})
	if resp.StatusCode != http.StatusCreated {
		t.Fatalf("expected 201 for the same name under a different brand, got %d: %s", resp.StatusCode, body.Error)
	}
}

// Cenário 6: o pms_set compartilhado só cai com o último padrão que aponta
// para ele, então o lado que sobra mantém os valores.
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

// Cenário 7: apagar uma marca cascateia no banco, sem passar pela limpeza de órfãos
// do serviço; outra marca no mesmo set compartilhado deve continuar funcionando.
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

	resp, body := e.doJSON(t, owner, http.MethodDelete, "/brands/"+brand1.ID, nil)
	if resp.StatusCode != http.StatusNoContent {
		t.Fatalf("deleting partner brand one failed: %d %s", resp.StatusCode, body.Error)
	}

	requirePms(t, e.getPms(t, owner, b.ID, cultivarID), 7.7)
}

// Cenário 8: GET /standards resolve a marca pela sessão, nunca pela URL.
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

// Embrulha o update multipart das duas flags BRS, em form-encoding como o handler
// espera em vez de booleanos JSON.
func (e *testEnv) setBrandBrsFlags(t *testing.T, owner *http.Client, brandID string, fields map[string]string) {
	t.Helper()
	resp, body := e.doMultipart(t, owner, http.MethodPatch, "/brands/"+brandID, fields, "", "", nil)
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
		"SELECT count(*) FROM brands WHERE is_default_brs_brand",
	).Scan(&defaultCount); err != nil {
		t.Fatalf("counting default BRS brands: %v", err)
	}
	if defaultCount != 1 {
		t.Fatalf("expected exactly one default BRS brand, got %d", defaultCount)
	}

	var aIsDefault bool
	if err := e.pool.QueryRow(context.Background(),
		"SELECT is_default_brs_brand FROM brands WHERE id = $1", brandA.ID,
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

	// A check constraint deve rejeitar o título padrão aqui, e o handler deve
	// expor isso como 4xx, não 500.
	resp, body := e.doMultipart(t, owner, http.MethodPatch, "/brands/"+brand.ID,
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

// setPartnerActive alterna o is_active do parceiro pelo endpoint PATCH só de admin,
// como a desativação acontece de fato no app.
func (e *testEnv) setPartnerActive(t *testing.T, owner *http.Client, partnerID string, active bool) {
	t.Helper()
	resp, body := e.doMultipart(t, owner, http.MethodPatch, "/partners/"+partnerID,
		map[string]string{"is_active": fmt.Sprintf("%t", active)}, "", "", nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("setting partner %s is_active=%t failed: %d %s", partnerID, active, resp.StatusCode, body.Error)
	}
}

// Camada 1: uma sessão de marca viva para de funcionar no momento em que o parceiro é
// desativado, não no próximo login.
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

	// O sign-out precisa continuar acessível, senão o refresh token da marca desativada
	// nunca é revogado e o navegador nem limpa a própria sessão.
	resp, body = e.doJSON(t, brandClient, http.MethodPost, "/auth/brand/logout", nil)
	if resp.StatusCode != http.StatusNoContent {
		t.Fatalf("expected 204 for a deactivated brand's own sign-out, got %d: %s", resp.StatusCode, body.Error)
	}
}

// Camada 2: o refresh consulta o parceiro em vez de emitir a partir de um refresh token
// válido. A revogação do subject inteiro é provada à parte, abaixo.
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

	// Reativar não pode ressuscitar um token já rotacionado; é preciso um login novo.
	e.setPartnerActive(t, owner, p.ID, true)
	resp, _ = e.doJSON(t, brandClient, http.MethodPost, "/auth/brand/refresh", nil)
	if resp.StatusCode != http.StatusUnauthorized {
		t.Fatalf("expected 401 reusing a refresh token revoked by deactivation, got %d", resp.StatusCode)
	}
}

// Um refresh rejeitado deve matar todo outro token vivo da marca. A rotação
// não explica a morte do deviceB: ele nunca foi apresentado aqui.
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

	// deviceB nunca foi apresentado aqui, então só a revogação do subject inteiro
	// pode tê-lo matado.
	resp, _ = e.doJSON(t, deviceB, http.MethodPost, "/auth/brand/refresh", nil)
	if resp.StatusCode != http.StatusUnauthorized {
		t.Fatalf("expected 401 for deviceB's untouched refresh token after deviceA's rejection revoked the whole subject, got %d", resp.StatusCode)
	}
}

// O frame SSE só chega a streams vivos, então uma sessão offline durante a rotação
// termina pela falha do access token, não esperando JWT_EXPIRATION.
func TestSecurity_RotatingBrandCodeKillsIssuedAccessTokens(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)

	p := e.createPartner(t, owner, "Rotate Code Co", "rotate-code-co")
	brand := e.createBrand(t, owner, p.ID, "Rotate Code Brand", "6004")

	brandClient := e.loginBrand(t, brand.Code)
	resp, body := e.doJSON(t, brandClient, http.MethodGet, "/standards", nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 before the rotation, got %d: %s", resp.StatusCode, body.Error)
	}

	// iat tem precisão de segundo e o carimbo é truncado igual, então um token emitido
	// no mesmo segundo da revogação fica, por design. Afasta o login dele.
	time.Sleep(time.Second)
	e.patchCode(t, owner, brand.CodeID, map[string]any{"code": "6005"})

	resp, body = e.doJSON(t, brandClient, http.MethodGet, "/standards", nil)
	if resp.StatusCode != http.StatusForbidden {
		t.Fatalf("expected 403 for an access token issued before the rotation, got %d: %s", resp.StatusCode, body.Error)
	}
	if body.Code != "sessions_revoked" {
		t.Fatalf("expected code %q, got %q (error: %s)", "sessions_revoked", body.Code, body.Error)
	}

	// O carimbo deve filtrar pela hora de emissão, não trancar a marca fora do próprio código novo.
	fresh := e.loginBrand(t, "6005")
	resp, body = e.doJSON(t, fresh, http.MethodGet, "/standards", nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 for a session opened after the rotation, got %d: %s", resp.StatusCode, body.Error)
	}
}

// Uma correção de typo não incomoda ninguém: desmarcar a caixa deixa o carimbo como está.
func TestSecurity_RotatingBrandCodeWithoutRevokeKeepsSessions(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)

	p := e.createPartner(t, owner, "Typo Fix Co", "typo-fix-co")
	brand := e.createBrand(t, owner, p.ID, "Typo Fix Brand", "6006")

	brandClient := e.loginBrand(t, brand.Code)

	time.Sleep(time.Second)
	e.patchCode(t, owner, brand.CodeID, map[string]any{"code": "6007", "revoke_sessions": false})

	resp, body := e.doJSON(t, brandClient, http.MethodGet, "/standards", nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 after a code fix that opted out of revoking, got %d: %s", resp.StatusCode, body.Error)
	}
}

// Sessões de staff não têm parceiro a consultar, então a checagem não se aplica a elas.
func TestSecurity_StaffRefreshUnaffectedByPartnerActiveCheck(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)

	resp, body := e.doJSON(t, owner, http.MethodPost, "/auth/refresh", nil)
	if resp.StatusCode != http.StatusNoContent {
		t.Fatalf("expected 204 for a staff session refresh, got %d: %s", resp.StatusCode, body.Error)
	}
}

// Uma loja revendendo a marca de outro parceiro: a sessão do código é a loja, a
// marca é do dono, e os padrões são do dono.
func TestReseller_LoginSeesOwnerStandardsAndSellerPartner(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)

	basso := e.createPartner(t, owner, "Basso", "basso")
	vetmais := e.createPartner(t, owner, "Vetmais", "vetmais")
	pa := e.createBrand(t, owner, basso.ID, "Ponto Alto", "1111")
	e.createStandard(t, owner, pa.ID, map[string]any{"name": "Incrustada"})
	code := e.createCode(t, owner, vetmais.ID, pa.ID, "4321")

	store := e.newClient(t)
	resp, body := e.doJSON(t, store, http.MethodPost, "/auth/brand/login", map[string]string{"code": "4321"})
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("reseller login failed: %d %s", resp.StatusCode, body.Error)
	}
	me := mustField[struct {
		ID        string `json:"id"`
		PartnerID string `json:"partner_id"`
		BrandID   string `json:"brand_id"`
		Name      string `json:"name"`
	}](t, body.Data)
	if me.ID != code.ID || me.PartnerID != vetmais.ID || me.BrandID != pa.ID || me.Name != "Ponto Alto" {
		t.Fatalf("session: got %+v", me)
	}

	resp, body = e.doJSON(t, store, http.MethodGet, "/standards", nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("session standards: %d %s", resp.StatusCode, body.Error)
	}
	standards := mustField[[]struct {
		Name string `json:"name"`
	}](t, body.Data)
	if len(standards) != 1 || standards[0].Name != "Incrustada" {
		t.Fatalf("reseller standards: got %+v, want the owner's one", standards)
	}
}

// Um app anterior à separação lê exatamente estes campos; eles precisam continuar
// significando o mesmo.
func TestReseller_SessionShapeIsBackwardCompatible(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)
	p := e.createPartner(t, owner, "Acme", "acme")
	b := e.createBrand(t, owner, p.ID, "Acme Brand", "2468")

	client := e.newClient(t)
	_, body := e.doJSON(t, client, http.MethodPost, "/auth/brand/login", map[string]string{"code": "2468"})
	raw := mustField[map[string]any](t, body.Data)
	for _, k := range []string{"id", "partner_id", "logo_image_id", "logo_plate", "name", "code", "can_sell_brs", "created_at", "brand_id"} {
		if _, ok := raw[k]; !ok {
			t.Errorf("session response lacks %q", k)
		}
	}
	if raw["code"] != "2468" || raw["logo_image_id"] != b.LogoImageID {
		t.Fatalf("session response: %+v", raw)
	}
}

// Review Focus 1: um código de marca não licenciada resolve o BRS para a marca padrão.
func TestReseller_UnlicensedCodeFallsBackToDefaultBrs(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)
	basso := e.createPartner(t, owner, "Basso", "basso")
	alvorada := e.createPartner(t, owner, "Alvorada", "alvorada")
	pa := e.createBrand(t, owner, basso.ID, "Ponto Alto", "1111")
	e.createBrand(t, owner, alvorada.ID, "Albor", "3333")

	client := e.newClient(t)
	e.doJSON(t, client, http.MethodPost, "/auth/brand/login", map[string]string{"code": "3333"})
	resp, _ := e.doJSON(t, client, http.MethodGet, "/brs-brand", nil)
	if resp.StatusCode != http.StatusNotFound {
		t.Fatalf("no default holder yet: expected 404, got %d", resp.StatusCode)
	}

	e.setBrandBrsFlags(t, owner, pa.ID, map[string]string{"can_sell_brs": "true", "is_default_brs_brand": "true"})
	resp, body := e.doJSON(t, client, http.MethodGet, "/brs-brand", nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("brs-brand: %d %s", resp.StatusCode, body.Error)
	}
	got := mustField[struct {
		ID string `json:"id"`
	}](t, body.Data)
	if got.ID != pa.ID {
		t.Fatalf("resolved BRS brand: %+v, want Ponto Alto", got)
	}
}

// Uma loja assina o próprio logo e o da marca, nunca o do dono: o dono só é visível
// como parceiro do detentor do BRS padrão, o que a Basso não é aqui.
func TestReseller_PresignSeesSellerAndBrandNotOwner(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)
	basso := e.createPartner(t, owner, "Basso", "basso")
	vetmais := e.createPartner(t, owner, "Vetmais", "vetmais")
	pa := e.createBrand(t, owner, basso.ID, "Ponto Alto", "1111")
	e.createCode(t, owner, vetmais.ID, pa.ID, "4321")
	bassoLogo := e.setPartnerLogo(t, owner, basso.ID, 201)
	vetmaisLogo := e.setPartnerLogo(t, owner, vetmais.ID, 202)
	paLogo := e.setBrandLogo(t, owner, pa.ID, 203)
	store := e.loginBrand(t, "4321")

	for what, id := range map[string]string{"its seller's logo": vetmaisLogo, "its brand's logo": paLogo} {
		if resp, body := e.doJSON(t, store, http.MethodGet, "/images/"+id+"/url", nil); resp.StatusCode != http.StatusOK {
			t.Fatalf("a reseller presigning %s: %d %s", what, resp.StatusCode, body.Error)
		}
	}
	if resp, _ := e.doJSON(t, store, http.MethodGet, "/images/"+bassoLogo+"/url", nil); resp.StatusCode != http.StatusNotFound {
		t.Fatalf("a reseller presigned the owner's logo: %d", resp.StatusCode)
	}
}

func TestCodes_SamePartnerAndBrandTwiceConflicts(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)
	basso := e.createPartner(t, owner, "Basso", "basso")
	vetmais := e.createPartner(t, owner, "Vetmais", "vetmais")
	pa := e.createBrand(t, owner, basso.ID, "Ponto Alto", "1111")
	e.createCode(t, owner, vetmais.ID, pa.ID, "4321")

	resp, body := e.doJSON(t, owner, http.MethodPost, "/partner-brands", map[string]string{
		"partner_id": vetmais.ID, "brand_id": pa.ID, "code": "8765",
	})
	if resp.StatusCode != http.StatusConflict || body.Code != "partner_brand_exists" {
		t.Fatalf("expected 409 partner_brand_exists, got %d %q", resp.StatusCode, body.Code)
	}
}

func TestCodes_DeletedCodeLosesAccessAtOnce(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)
	p := e.createPartner(t, owner, "Acme", "acme")
	b := e.createBrand(t, owner, p.ID, "Acme Brand", "2468")
	client := e.loginBrand(t, "2468")

	resp, body := e.doJSON(t, owner, http.MethodDelete, "/partner-brands/"+b.CodeID, nil)
	if resp.StatusCode != http.StatusNoContent {
		t.Fatalf("deleting the code: %d %s", resp.StatusCode, body.Error)
	}
	resp, _ = e.doJSON(t, client, http.MethodGet, "/standards", nil)
	if resp.StatusCode != http.StatusForbidden {
		t.Fatalf("a deleted code's session still reads standards: %d", resp.StatusCode)
	}
}

// Review Focus 2: apagar a Basso enquanto a Vetmais vende Ponto Alto não apaga nada.
func TestDeletePartner_RefusedWhileItsBrandIsResold(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)
	basso := e.createPartner(t, owner, "Basso", "basso")
	vetmais := e.createPartner(t, owner, "Vetmais", "vetmais")
	pa := e.createBrand(t, owner, basso.ID, "Ponto Alto", "1111")
	e.createStandard(t, owner, pa.ID, map[string]any{"name": "Incrustada"})
	resale := e.createCode(t, owner, vetmais.ID, pa.ID, "4321")

	resp, body := e.doJSON(t, owner, http.MethodDelete, "/partners/"+basso.ID, nil)
	if resp.StatusCode != http.StatusConflict || body.Code != "brand_resold" {
		t.Fatalf("expected 409 brand_resold, got %d %q", resp.StatusCode, body.Code)
	}
	for _, path := range []string{"/partners/" + basso.ID, "/brands/" + pa.ID, "/partner-brands/" + resale.ID, "/partner-brands/" + pa.CodeID} {
		if resp, _ := e.doJSON(t, owner, http.MethodGet, path, nil); resp.StatusCode != http.StatusOK {
			t.Errorf("%s did not survive the refused delete: %d", path, resp.StatusCode)
		}
	}
	if got := e.listStandardsForBrand(t, owner, pa.ID); len(got) != 1 {
		t.Errorf("standards after refused delete: got %d, want 1", len(got))
	}
}

func TestDeleteBrand_RefusedWhileResold_AllowedOnceOnlyTheOwnerSells(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)
	basso := e.createPartner(t, owner, "Basso", "basso")
	vetmais := e.createPartner(t, owner, "Vetmais", "vetmais")
	pa := e.createBrand(t, owner, basso.ID, "Ponto Alto", "1111")
	resale := e.createCode(t, owner, vetmais.ID, pa.ID, "4321")

	resp, body := e.doJSON(t, owner, http.MethodDelete, "/brands/"+pa.ID, nil)
	if resp.StatusCode != http.StatusConflict || body.Code != "brand_resold" {
		t.Fatalf("expected 409 brand_resold, got %d %q", resp.StatusCode, body.Code)
	}
	if resp, _ := e.doJSON(t, owner, http.MethodGet, "/partner-brands/"+pa.CodeID, nil); resp.StatusCode != http.StatusOK {
		t.Fatalf("the owner's code was deleted by a refused brand delete: %d", resp.StatusCode)
	}

	e.doJSON(t, owner, http.MethodDelete, "/partner-brands/"+resale.ID, nil)
	resp, body = e.doJSON(t, owner, http.MethodDelete, "/brands/"+pa.ID, nil)
	if resp.StatusCode != http.StatusNoContent {
		t.Fatalf("deleting a brand only its owner sells: %d %s", resp.StatusCode, body.Error)
	}
	if resp, _ := e.doJSON(t, owner, http.MethodGet, "/partner-brands/"+pa.CodeID, nil); resp.StatusCode != http.StatusNotFound {
		t.Fatalf("the owner's code outlived its brand: %d", resp.StatusCode)
	}
}

// Review Focus 4: a lista é o que vazava o nome de toda loja para todo aparelho.
func TestSecurity_BrandSessionCannotListPartners(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)
	p := e.createPartner(t, owner, "Acme", "acme")
	e.createBrand(t, owner, p.ID, "Acme Brand", "2468")
	client := e.loginBrand(t, "2468")

	// 403, não 401: um app instalado rotaciona o refresh token a cada 401.
	resp, _ := e.doJSON(t, client, http.MethodGet, "/partners", nil)
	if resp.StatusCode != http.StatusForbidden {
		t.Fatalf("brand session listing partners: got %d, want 403", resp.StatusCode)
	}
	anon := e.newClient(t)
	if resp, _ := e.doJSON(t, anon, http.MethodGet, "/partners", nil); resp.StatusCode != http.StatusUnauthorized {
		t.Fatalf("anonymous listing partners: got %d, want 401", resp.StatusCode)
	}
}

func TestSecurity_BrandSessionReadsOnlyItsOwnSeller(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)
	basso := e.createPartner(t, owner, "Basso", "basso")
	vetmais := e.createPartner(t, owner, "Vetmais", "vetmais")
	other := e.createPartner(t, owner, "Casa da Roça", "casa-da-roca")
	pa := e.createBrand(t, owner, basso.ID, "Ponto Alto", "1111")
	e.createCode(t, owner, vetmais.ID, pa.ID, "4321")
	client := e.loginBrand(t, "4321")

	if resp, _ := e.doJSON(t, client, http.MethodGet, "/partners/"+vetmais.ID, nil); resp.StatusCode != http.StatusOK {
		t.Fatalf("own seller: got %d, want 200", resp.StatusCode)
	}
	for _, id := range []string{basso.ID, other.ID} {
		if resp, _ := e.doJSON(t, client, http.MethodGet, "/partners/"+id, nil); resp.StatusCode != http.StatusNotFound {
			t.Errorf("partner %s visible to a store: got %d, want 404", id, resp.StatusCode)
		}
	}
	if resp, _ := e.doJSON(t, owner, http.MethodGet, "/partners/"+other.ID, nil); resp.StatusCode != http.StatusOK {
		t.Fatalf("staff lost access: %d", resp.StatusCode)
	}
}

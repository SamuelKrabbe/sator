//go:build integration

package server

import (
	"context"
	"encoding/json"
	"net/http"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
)

// Cada código em todo store de relatório: dias brutos, um mês consolidado e uma negociação. Um
// único insert de uso para todos, ou o primeiro reivindicaria o mês antigo antes dos outros.
func (e *testEnv) seedFullHistory(t *testing.T, today time.Time, worlds ...sellerWorld) []string {
	t.Helper()
	old := monthStart(today, 8)
	var rows []usageSeed
	for _, w := range worlds {
		rows = append(rows,
			w.use(uuid.NewString(), old.AddDate(0, 0, 1), "Sorriso", "MT"),
			w.use(uuid.NewString(), daysAgo(today, 1), "Sorriso", "MT"),
		)
	}
	e.seedUsage(t, rows...)
	ids := make([]string, len(worlds))
	for i, w := range worlds {
		ids[i] = e.seedNegotiation(t, seedNeg{
			partner: w.partner, brand: w.brand, state: "MT", client: "Fulano",
			deliveredAt: daysAgo(today, 1).Add(15 * time.Hour),
		})
	}
	return ids
}

func TestTestCodes_CreateAndPatchCarryTheFlag(t *testing.T) {
	e := newTestEnv(t)
	w := e.newSellerWorld(t, "Alfa", "alfa", "8001")
	reseller := e.createPartner(t, w.owner, "Revenda", "revenda")

	resp, body := e.doJSON(t, w.owner, http.MethodPost, "/partner-brands", map[string]any{
		"partner_id": reseller.ID, "brand_id": w.brand.ID, "code": "8101", "is_test": true,
	})
	if resp.StatusCode != http.StatusCreated {
		t.Fatalf("creating a test code: %d %s", resp.StatusCode, body.Error)
	}
	created := mustField[struct {
		ID     string `json:"id"`
		IsTest bool   `json:"is_test"`
	}](t, body.Data)
	if !created.IsTest {
		t.Fatal("the created code must come back marked as a test")
	}

	e.patchCode(t, w.owner, created.ID, map[string]any{"code": "8102"})
	resp, body = e.doJSON(t, w.owner, http.MethodGet, "/partner-brands/"+created.ID, nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("reading the code: %d %s", resp.StatusCode, body.Error)
	}
	if !mustField[struct {
		IsTest bool `json:"is_test"`
	}](t, body.Data).IsTest {
		t.Fatal("a patch that leaves is_test out must keep it")
	}

	e.patchCode(t, w.owner, created.ID, map[string]any{"is_test": false})
	if e.countRows(t, `SELECT count(*) FROM partner_brands WHERE id = $1 AND NOT is_test`, created.ID) != 1 {
		t.Fatal("is_test=false must unmark the code")
	}
}

// Marcar esconde o passado do código de todo relatório, desmarcar o traz de volta, e a
// negociação em si continua acessível na página de detalhe.
func TestTestCodes_ReportsLeaveThemOut(t *testing.T) {
	e := newTestEnv(t)
	a := e.newSellerWorld(t, "Alfa", "alfa", "8001")
	b := e.newSellerWorld(t, "Beta", "beta", "8002")
	idle := e.newSellerWorld(t, "Gama", "gama", "8003")
	today := e.brtToday(t)
	negID := e.seedFullHistory(t, today, a, b)[0]
	owner := a.owner

	recent := rng(daysAgo(today, 2), daysAgo(today, 1))
	whole := rng(monthStart(today, 8), daysAgo(today, 1))
	assertCounts := func(when string, codes int64, quotes int64, idleListed bool) {
		t.Helper()
		s := e.usageSummary(t, owner, recent)
		wantInt(t, when+": raw active codes", s.Totals.ActiveCodes, codes)
		wantInt(t, when+": pdfs sent", s.Totals.PDFsSent, quotes)
		for _, dim := range []string{"code", "city", "state"} {
			rows := e.usageBreakdown(t, owner, whole+"&dimension="+dim).Rows
			var total int64
			for _, r := range rows {
				total += r.ActiveCodes
			}
			wantInt(t, when+": codes across the "+dim+" breakdown", total, codes)
		}
		wantInt(t, when+": rollup-era codes", e.usageSummary(t, owner, whole).Totals.ActiveCodes, codes)
		wantInt(t, when+": state-filtered codes", e.usageSummary(t, owner, whole+"&state=MT").Totals.ActiveCodes, codes)

		wantInt(t, when+": negotiations", e.summary(t, owner, recent).Totals.Count, quotes)
		wantInt(t, when+": negotiation list", e.quoteList(t, owner, recent).TotalRows, quotes)
		var byCode int64
		for _, r := range e.breakdown(t, owner, recent+"&dimension=code").Rows {
			byCode += r.Count
		}
		wantInt(t, when+": negotiation breakdown", byCode, quotes)
		raw := e.getRaw(t, owner, reportBase+"/export?"+recent)
		lines := strings.Split(strings.TrimRight(raw.body, "\r\n"), "\r\n")
		wantInt(t, when+": export rows", int64(len(lines)-1), quotes)

		listed := false
		// Até hoje: um código criado hoje ainda não está inativo num intervalo que terminou ontem.
		for _, r := range e.usageInactive(t, owner, rng(daysAgo(today, 2), today)).Rows {
			listed = listed || r.Code == "8003"
		}
		if listed != idleListed {
			t.Fatalf("%s: idle code in the inactive list = %v, want %v", when, listed, idleListed)
		}
	}

	assertCounts("before", 2, 2, true)

	e.patchCode(t, owner, a.brand.CodeID, map[string]any{"is_test": true})
	e.patchCode(t, owner, idle.brand.CodeID, map[string]any{"is_test": true})
	assertCounts("marked", 1, 1, false)
	if resp, body := e.doJSON(t, owner, http.MethodGet, reportBase+"/"+negID, nil); resp.StatusCode != http.StatusOK {
		t.Fatalf("a test code's negotiation must still open by id: %d %s", resp.StatusCode, body.Error)
	}

	e.patchCode(t, owner, a.brand.CodeID, map[string]any{"is_test": false})
	e.patchCode(t, owner, idle.brand.CodeID, map[string]any{"is_test": false})
	assertCounts("unmarked", 2, 2, true)
}

// As linhas de um código apagado ficam desvinculadas, fora do alcance da flag, então um código
// de teste leva o histórico junto, apagado sozinho ou com o parceiro.
func TestTestCodes_DeletingOneDeletesItsHistory(t *testing.T) {
	e := newTestEnv(t)
	a := e.newSellerWorld(t, "Alfa", "alfa", "8001")
	b := e.newSellerWorld(t, "Beta", "beta", "8002")
	kept := e.newSellerWorld(t, "Gama", "gama", "8003")
	today := e.brtToday(t)
	e.seedFullHistory(t, today, a, b, kept)
	owner := a.owner
	e.patchCode(t, owner, a.brand.CodeID, map[string]any{"is_test": true})
	e.patchCode(t, owner, b.brand.CodeID, map[string]any{"is_test": true})

	if resp, body := e.doJSON(t, owner, http.MethodDelete, "/partner-brands/"+a.brand.CodeID, nil); resp.StatusCode != http.StatusNoContent {
		t.Fatalf("deleting the test code: %d %s", resp.StatusCode, body.Error)
	}
	if resp, body := e.doJSON(t, owner, http.MethodDelete, "/partners/"+b.partner.ID, nil); resp.StatusCode != http.StatusNoContent {
		t.Fatalf("deleting the test code's partner: %d %s", resp.StatusCode, body.Error)
	}
	if _, err := e.pool.Exec(context.Background(), `DELETE FROM partner_brands WHERE id = $1`, kept.brand.CodeID); err != nil {
		t.Fatalf("deleting the real code: %v", err)
	}

	for _, table := range []string{"negotiations", "usage_days", "usage_monthly_codes", "usage_monthly_places"} {
		for code, want := range map[string]int{"8001": 0, "8002": 0, "8003": 1} {
			got := e.countRows(t, `SELECT count(*) FROM `+table+` WHERE code = $1`, code)
			if (got > 0) != (want > 0) {
				t.Fatalf("%s holds %d row(s) for %s after its deletion", table, got, code)
			}
		}
	}
	if n := e.countRows(t, `SELECT count(*) FROM negotiation_items i WHERE NOT EXISTS (SELECT 1 FROM negotiations n WHERE n.id = i.negotiation_id)`); n != 0 {
		t.Fatalf("%d orphaned negotiation item(s)", n)
	}
}

func (e *testEnv) createTestCode(t *testing.T, w sellerWorld, code string) string {
	t.Helper()
	reseller := e.createPartner(t, w.owner, "Revenda "+code, "revenda-"+code)
	resp, body := e.doJSON(t, w.owner, http.MethodPost, "/partner-brands", map[string]any{
		"partner_id": reseller.ID, "brand_id": w.brand.ID, "code": code, "is_test": true,
	})
	if resp.StatusCode != http.StatusCreated {
		t.Fatalf("creating a test code: %d %s", resp.StatusCode, body.Error)
	}
	return mustField[struct {
		ID string `json:"id"`
	}](t, body.Data).ID
}

func (e *testEnv) brandLoginStatus(t *testing.T, code string) (int, string) {
	t.Helper()
	resp, body := e.doJSON(t, e.newClient(t), http.MethodPost, "/auth/brand/login", map[string]string{"code": code})
	return resp.StatusCode, body.Error
}

func (e *testEnv) unlockCode(t *testing.T, owner *http.Client, id string) (*http.Response, apiResponse) {
	t.Helper()
	return e.doJSON(t, owner, http.MethodPost, "/partner-brands/"+id+"/unlock-login", nil)
}

func (e *testEnv) loginAnalyticsBuckets(t *testing.T, owner *http.Client, id string) int {
	t.Helper()
	resp, body := e.doJSON(t, owner, http.MethodGet, "/partner-brands/"+id+"/login-analytics", nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("reading login analytics: %d %s", resp.StatusCode, body.Error)
	}
	return len(mustField[[]json.RawMessage](t, body.Data))
}

// Um código de teste é uma credencial que nenhum relatório vê, então só entra uma vez por
// desbloqueio, e a recusa é idêntica à de um código inexistente.
func TestTestCodes_LoginNeedsAnUnlock(t *testing.T) {
	e := newTestEnv(t)
	w := e.newSellerWorld(t, "Alfa", "alfa", "8001")
	id := e.createTestCode(t, w, "8101")

	_, wrongMsg := e.brandLoginStatus(t, "8199")
	status, msg := e.brandLoginStatus(t, "8101")
	if status != http.StatusBadRequest || msg != wrongMsg {
		t.Fatalf("a locked test code must answer like a wrong code: %d %q, want 400 %q", status, msg, wrongMsg)
	}

	resp, body := e.unlockCode(t, w.owner, w.brand.CodeID)
	if resp.StatusCode != http.StatusConflict || body.Code != "not_test_code" {
		t.Fatalf("unlocking a real code: %d %q, want 409 not_test_code", resp.StatusCode, body.Code)
	}
	if resp, _ := e.unlockCode(t, w.owner, uuid.NewString()); resp.StatusCode != http.StatusNotFound {
		t.Fatalf("unlocking a missing code: %d, want 404", resp.StatusCode)
	}
	if resp, _ := e.unlockCode(t, w.seller, id); resp.StatusCode != http.StatusForbidden && resp.StatusCode != http.StatusUnauthorized {
		t.Fatalf("a brand session unlocking a code: %d, want 401 or 403", resp.StatusCode)
	}

	resp, body = e.unlockCode(t, w.owner, id)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("unlocking the test code: %d %s", resp.StatusCode, body.Error)
	}
	until := mustField[struct {
		UnlockedUntil time.Time `json:"unlocked_until"`
	}](t, body.Data).UnlockedUntil
	if left := time.Until(until); left < 9*time.Minute || left > 11*time.Minute {
		t.Fatalf("the unlock must last ten minutes, has %s", left)
	}

	e.loginBrand(t, "8101")
	if status, _ := e.brandLoginStatus(t, "8101"); status != http.StatusBadRequest {
		t.Fatalf("a second login on one unlock: %d, want 400", status)
	}
	if n := e.countRows(t, `SELECT count(*) FROM login_analytics_events WHERE subject_id = $1`, id); n != 0 {
		t.Fatalf("a test code's login must not be recorded, found %d rows", n)
	}

	e.unlockCode(t, w.owner, id)
	if _, err := e.pool.Exec(context.Background(),
		`UPDATE partner_brands SET login_unlocked_until = NOW() - interval '1 second' WHERE id = $1`, id); err != nil {
		t.Fatalf("expiring the unlock: %v", err)
	}
	if status, _ := e.brandLoginStatus(t, "8101"); status != http.StatusBadRequest {
		t.Fatalf("an expired unlock: %d, want 400", status)
	}
}

// Marcar encerra as sessões que o código já tem, pois nenhuma foi desbloqueada, e esconde o
// histórico de login; desmarcar traz o histórico de volta e descarta um desbloqueio aberto.
func TestTestCodes_MarkingEndsSessionsAndHidesLogins(t *testing.T) {
	e := newTestEnv(t)
	w := e.newSellerWorld(t, "Alfa", "alfa", "8001")
	id := w.brand.CodeID
	if e.loginAnalyticsBuckets(t, w.owner, id) == 0 {
		t.Fatal("the seller's login must show before marking")
	}

	resp, body := e.doJSON(t, w.owner, http.MethodPatch, "/partner-brands/"+id, map[string]any{"is_test": true})
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("marking: %d %s", resp.StatusCode, body.Error)
	}
	if mustField[struct {
		ActiveSessions int `json:"active_sessions"`
	}](t, body.Data).ActiveSessions != 0 {
		t.Fatal("marking must answer with no active sessions")
	}
	if n := e.countRows(t, `SELECT count(*) FROM refresh_tokens WHERE subject_id = $1`, id); n != 0 {
		t.Fatalf("marking must revoke the refresh tokens, %d left", n)
	}
	if e.countRows(t, `SELECT count(*) FROM partner_brands WHERE id = $1 AND sessions_revoked_at IS NOT NULL`, id) != 1 {
		t.Fatal("marking must stamp the revocation for access tokens already out")
	}
	if n := e.loginAnalyticsBuckets(t, w.owner, id); n != 0 {
		t.Fatalf("a test code's login history must be hidden, got %d buckets", n)
	}

	e.patchCode(t, w.owner, id, map[string]any{"code": "8002"})
	if e.countRows(t, `SELECT count(*) FROM partner_brands WHERE id = $1 AND is_test`, id) != 1 {
		t.Fatal("a later patch must keep the mark")
	}

	if resp, body := e.unlockCode(t, w.owner, id); resp.StatusCode != http.StatusOK {
		t.Fatalf("unlocking: %d %s", resp.StatusCode, body.Error)
	}
	e.patchCode(t, w.owner, id, map[string]any{"is_test": false})
	if e.countRows(t, `SELECT count(*) FROM partner_brands WHERE id = $1 AND login_unlocked_until IS NULL`, id) != 1 {
		t.Fatal("unmarking must drop the open unlock")
	}
	if e.loginAnalyticsBuckets(t, w.owner, id) == 0 {
		t.Fatal("unmarking must bring the login history back")
	}
	e.loginBrand(t, "8002")
}

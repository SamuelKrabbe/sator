//go:build integration

package server

import (
	"context"
	"net/http"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
)

// Each code in every report store: raw days, a rolled-up month, and a negotiation. One usage
// insert for all of them, or the first would claim the old month before the rest arrive.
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

// Marking hides the code's past from every report, unmarking brings it back, and the
// negotiation itself stays reachable for its detail page.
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
		// Through today: a code created today is not yet inactive over a range that ended yesterday.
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

// A deleted code's rows stay behind unlinked, out of the flag's reach, so a test code
// takes its history with it, whether deleted alone or with its partner.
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

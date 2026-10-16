//go:build integration

package server

import (
	"net/http"
	"testing"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/testutil"
	"github.com/google/uuid"
)

type footerEntryView struct {
	ID          string  `json:"id"`
	Position    int     `json:"position"`
	PartnerID   *string `json:"partner_id"`
	Name        string  `json:"name"`
	LogoImageID string  `json:"logo_image_id"`
	LogoPlate   string  `json:"logo_plate"`
	WebsiteURL  *string `json:"website_url"`
}

func (e *testEnv) listFooterEntries(t *testing.T, client *http.Client) []footerEntryView {
	t.Helper()
	resp, body := e.doJSON(t, client, http.MethodGet, "/footer-entries", nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("listing footer entries failed: %d %s", resp.StatusCode, body.Error)
	}
	return mustField[[]footerEntryView](t, body.Data)
}

func (e *testEnv) addPartnerFooterEntry(t *testing.T, owner *http.Client, partnerID string) footerEntryView {
	t.Helper()
	resp, body := e.doMultipart(t, owner, http.MethodPost, "/footer-entries", map[string]string{"partner_id": partnerID}, "", "", nil)
	if resp.StatusCode != http.StatusCreated {
		t.Fatalf("adding partner %s failed: %d %s", partnerID, resp.StatusCode, body.Error)
	}
	return mustField[footerEntryView](t, body.Data)
}

// dim varies the artwork: uploads deduplicate by hash, and a shared image row would
// make the cleanup assertions meaningless.
func (e *testEnv) addOwnFooterEntry(t *testing.T, owner *http.Client, name string, dim int) footerEntryView {
	t.Helper()
	resp, body := e.doMultipart(t, owner, http.MethodPost, "/footer-entries",
		map[string]string{"name": name, "website_url": "https://example.com.br", "logo_plate": "dark"},
		"logo", "logo.png", testutil.PNGBytes(dim, dim),
	)
	if resp.StatusCode != http.StatusCreated {
		t.Fatalf("adding own entry %s failed: %d %s", name, resp.StatusCode, body.Error)
	}
	return mustField[footerEntryView](t, body.Data)
}

func footerEntryIDs(list []footerEntryView) []string {
	ids := make([]string, len(list))
	for i, c := range list {
		ids[i] = c.ID
	}
	return ids
}

func TestFooterEntries_EmptyListIsAnEmptyArray(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)

	if got := e.listFooterEntries(t, owner); got == nil || len(got) != 0 {
		t.Fatalf("expected an empty non-nil list, got %#v", got)
	}
}

func TestFooterEntries_PartnerFooterEntryReadsLiveFromPartner(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)
	p := e.createPartner(t, owner, "Basso", "basso")

	entry := e.addPartnerFooterEntry(t, owner, p.ID)
	if entry.PartnerID == nil || *entry.PartnerID != p.ID || entry.Name != "Basso" || entry.LogoImageID != p.LogoImageID {
		t.Fatalf("a partner entry must resolve from its partner, got %+v", entry)
	}

	resp, body := e.doMultipart(t, owner, http.MethodPatch, "/partners/"+p.ID, map[string]string{"name": "Basso Sementes"}, "", "", nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("renaming partner failed: %d %s", resp.StatusCode, body.Error)
	}
	if got := e.listFooterEntries(t, owner); len(got) != 1 || got[0].Name != "Basso Sementes" {
		t.Fatalf("the footer entry must follow the partner's rename, got %+v", got)
	}
}

func TestFooterEntries_CapIsFour(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)

	for i := 0; i < 4; i++ {
		e.addOwnFooterEntry(t, owner, "Own", 60+i)
	}
	resp, body := e.doMultipart(t, owner, http.MethodPost, "/footer-entries",
		map[string]string{"name": "Fifth"}, "logo", "logo.png", testutil.PNGBytes(70, 70))
	if resp.StatusCode != http.StatusConflict || body.Code != "footer_full" {
		t.Fatalf("expected 409 footer_full, got %d %q", resp.StatusCode, body.Code)
	}
	if got := e.listFooterEntries(t, owner); len(got) != 4 {
		t.Fatalf("a refused add must leave 4 footer entries, got %d", len(got))
	}

	var orphans int
	if err := e.pool.QueryRow(t.Context(),
		"SELECT COUNT(*) FROM images i WHERE NOT EXISTS (SELECT 1 FROM footer_entries c WHERE c.logo_image_id = i.id)").Scan(&orphans); err != nil {
		t.Fatalf("counting images: %v", err)
	}
	if orphans != 0 {
		t.Fatalf("a refused add left %d orphan image(s) behind", orphans)
	}
}

func TestFooterEntries_RefusalCodes(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)
	p := e.createPartner(t, owner, "Basso", "basso")
	partnerFooterEntry := e.addPartnerFooterEntry(t, owner, p.ID)

	resp, body := e.doMultipart(t, owner, http.MethodPost, "/footer-entries", map[string]string{"partner_id": p.ID}, "", "", nil)
	if resp.StatusCode != http.StatusConflict || body.Code != "partner_already_in_footer" {
		t.Fatalf("adding to the footer twice: got %d %q", resp.StatusCode, body.Code)
	}

	resp, body = e.doMultipart(t, owner, http.MethodPatch, "/footer-entries/"+partnerFooterEntry.ID, map[string]string{"name": "X"}, "", "", nil)
	if resp.StatusCode != http.StatusConflict || body.Code != "footer_entry_is_partner" {
		t.Fatalf("editing a partner entry: got %d %q", resp.StatusCode, body.Code)
	}

	resp, body = e.doMultipart(t, owner, http.MethodPost, "/footer-entries",
		map[string]string{"partner_id": "00000000-0000-4000-8000-000000000000"}, "", "", nil)
	if resp.StatusCode != http.StatusNotFound {
		t.Fatalf("an unknown partner: got %d %s", resp.StatusCode, body.Error)
	}

	resp, body = e.doJSON(t, owner, http.MethodDelete, "/footer-entries/00000000-0000-4000-8000-000000000000", nil)
	if resp.StatusCode != http.StatusNotFound || body.Code != "footer_entry_not_found" {
		t.Fatalf("deleting an unknown entry: got %d %q", resp.StatusCode, body.Code)
	}
}

func TestFooterEntries_ReorderAndDeleteKeepPositionsCompact(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)

	a := e.addOwnFooterEntry(t, owner, "A", 61)
	b := e.addOwnFooterEntry(t, owner, "B", 62)
	c := e.addOwnFooterEntry(t, owner, "C", 63)

	resp, body := e.doJSON(t, owner, http.MethodPut, "/footer-entries/order", map[string]any{"ids": []string{c.ID, a.ID, b.ID}})
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("reordering failed: %d %s", resp.StatusCode, body.Error)
	}
	got := e.listFooterEntries(t, owner)
	want := []string{c.ID, a.ID, b.ID}
	for i, id := range footerEntryIDs(got) {
		if id != want[i] || got[i].Position != i {
			t.Fatalf("after reorder got %+v", got)
		}
	}

	for _, bad := range [][]string{{a.ID, b.ID}, {a.ID, a.ID, b.ID}, {a.ID, b.ID, c.ID, c.ID}, {}} {
		resp, body = e.doJSON(t, owner, http.MethodPut, "/footer-entries/order", map[string]any{"ids": bad})
		if resp.StatusCode != http.StatusBadRequest || body.Code != "footer_order_mismatch" {
			t.Fatalf("ids %v: got %d %q", bad, resp.StatusCode, body.Code)
		}
	}

	// Deleting the middle one (a) closes the gap.
	resp, body = e.doJSON(t, owner, http.MethodDelete, "/footer-entries/"+a.ID, nil)
	if resp.StatusCode != http.StatusNoContent {
		t.Fatalf("deleting failed: %d %s", resp.StatusCode, body.Error)
	}
	got = e.listFooterEntries(t, owner)
	if len(got) != 2 || got[0].ID != c.ID || got[0].Position != 0 || got[1].ID != b.ID || got[1].Position != 1 {
		t.Fatalf("positions must renumber to 0..n-1, got %+v", got)
	}

	next := e.addOwnFooterEntry(t, owner, "D", 64)
	if next.Position != 2 {
		t.Fatalf("the next footer entry must land at position 2, got %d", next.Position)
	}
}

func TestFooterEntries_OwnLogoIsCleanedUpOnReplaceAndDelete(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)

	c := e.addOwnFooterEntry(t, owner, "MHM", 61)

	resp, body := e.doMultipart(t, owner, http.MethodPatch, "/footer-entries/"+c.ID,
		map[string]string{"name": "MHM Sementes", "website_url": ""}, "logo", "logo.png", testutil.PNGBytes(62, 62))
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("editing failed: %d %s", resp.StatusCode, body.Error)
	}
	edited := mustField[footerEntryView](t, body.Data)
	if edited.Name != "MHM Sementes" || edited.WebsiteURL != nil || edited.LogoImageID == c.LogoImageID || edited.LogoPlate != "dark" {
		t.Fatalf("unexpected edit result: %+v", edited)
	}
	if imageExists(t, e, c.LogoImageID) {
		t.Fatal("the replaced logo must be deleted")
	}

	resp, body = e.doJSON(t, owner, http.MethodDelete, "/footer-entries/"+c.ID, nil)
	if resp.StatusCode != http.StatusNoContent {
		t.Fatalf("deleting failed: %d %s", resp.StatusCode, body.Error)
	}
	if imageExists(t, e, edited.LogoImageID) {
		t.Fatal("a deleted own entry's logo must be deleted")
	}
}

func imageExists(t *testing.T, e *testEnv, id string) bool {
	t.Helper()
	var n int
	if err := e.pool.QueryRow(t.Context(), "SELECT COUNT(*) FROM images WHERE id = $1", id).Scan(&n); err != nil {
		t.Fatalf("counting image %s: %v", id, err)
	}
	return n > 0
}

func TestFooterEntries_PartnerInFooterCannotBeDeleted(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)
	p := e.createPartner(t, owner, "Basso", "basso")
	entry := e.addPartnerFooterEntry(t, owner, p.ID)

	resp, body := e.doJSON(t, owner, http.MethodDelete, "/partners/"+p.ID, nil)
	if resp.StatusCode != http.StatusConflict || body.Code != "partner_in_footer" {
		t.Fatalf("deleting a partner in the footer: got %d %q", resp.StatusCode, body.Code)
	}

	resp, body = e.doJSON(t, owner, http.MethodDelete, "/footer-entries/"+entry.ID, nil)
	if resp.StatusCode != http.StatusNoContent {
		t.Fatalf("removing the footer entry failed: %d %s", resp.StatusCode, body.Error)
	}
	resp, body = e.doJSON(t, owner, http.MethodDelete, "/partners/"+p.ID, nil)
	if resp.StatusCode != http.StatusNoContent {
		t.Fatalf("deleting the partner after removing it from the footer failed: %d %s", resp.StatusCode, body.Error)
	}
}

func TestFooterEntries_BrandSessionReadsButCannotWrite(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)

	seller := e.createPartner(t, owner, "Seller", "seller")
	brand := e.createBrand(t, owner, seller.ID, "Seller Brand", "5001")
	inFooter := e.createPartner(t, owner, "Basso", "basso")
	partnerFooterEntry := e.addPartnerFooterEntry(t, owner, inFooter.ID)
	ownFooterEntry := e.addOwnFooterEntry(t, owner, "MHM", 66)

	brandClient := e.loginBrand(t, brand.Code)

	if got := e.listFooterEntries(t, brandClient); len(got) != 2 {
		t.Fatalf("a brand session must read the footer entries, got %+v", got)
	}

	// Neither partner is the session's, and neither logo belongs to its brand.
	for what, id := range map[string]string{"a footer partner's logo": partnerFooterEntry.LogoImageID, "an own entry's logo": ownFooterEntry.LogoImageID} {
		resp, body := e.doJSON(t, brandClient, http.MethodGet, "/images/"+id+"/url", nil)
		if resp.StatusCode != http.StatusOK {
			t.Fatalf("a brand session must presign %s, got %d %s", what, resp.StatusCode, body.Error)
		}
	}

	resp, _ := e.doMultipart(t, brandClient, http.MethodPost, "/footer-entries", map[string]string{"partner_id": inFooter.ID}, "", "", nil)
	if resp.StatusCode < 400 {
		t.Fatalf("a brand session must not write footer entries, got %d", resp.StatusCode)
	}
	resp, _ = e.doJSON(t, brandClient, http.MethodDelete, "/footer-entries/"+ownFooterEntry.ID, nil)
	if resp.StatusCode < 400 {
		t.Fatalf("a brand session must not delete footer entries, got %d", resp.StatusCode)
	}
}

func TestFooterEntries_OwnLogoCountsAsReferenced(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)
	c := e.addOwnFooterEntry(t, owner, "MHM", 67)

	id, err := uuid.Parse(c.LogoImageID)
	if err != nil {
		t.Fatalf("parsing image id: %v", err)
	}
	referenced, err := sqlc.New(e.pool).CheckImageIsReferenced(t.Context(), id)
	if err != nil {
		t.Fatalf("CheckImageIsReferenced: %v", err)
	}
	if !referenced {
		t.Fatal("an own entry's logo must count as referenced, or image cleanup would delete it")
	}
}

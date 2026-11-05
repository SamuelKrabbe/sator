//go:build integration

package server

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
)

type seedItem struct {
	cultivar string
	areaHa   *float64
	kg       float64
	value    float64
}

type seedNeg struct {
	partner     createdPartner
	brand       createdBrand
	code        string
	kind        string
	format      string
	delivery    string
	currency    string
	client      string
	farm        string
	city        string
	state       string
	deliveredAt time.Time
	items       []seedItem
	// Vazio faz da linha sua própria cotação; compartilhe uma para semear vários envios de uma cotação.
	quoteKey string
}

func ptr(v float64) *float64 { return &v }

// As linhas entram por SQL, não por POST: os testes de relatório precisam de delivered_at e das
// colunas de geo que a API carimbaria a partir da requisição.
func (e *testEnv) seedNegotiation(t *testing.T, n seedNeg) string {
	t.Helper()
	ctx := context.Background()
	id := uuid.NewString()
	if n.kind == "" {
		n.kind = "calculation"
	}
	if n.format == "" {
		n.format = "pdf"
	}
	if n.delivery == "" {
		n.delivery = "shared"
	}
	if n.currency == "" {
		n.currency = "BRL"
	}
	if n.code == "" {
		n.code = n.brand.Code
	}
	if len(n.items) == 0 {
		n.items = []seedItem{{cultivar: "Piatã", areaHa: ptr(10), kg: 100, value: 1000}}
	}
	if n.quoteKey == "" {
		n.quoteKey = id
	}
	_, err := e.pool.Exec(ctx, `
		INSERT INTO negotiations (id, partner_brand_id, partner_id, brand_id, code, partner_name, brand_name, kind, delivery, format,
			currency, client_name, farm_name, seller_city, seller_state, delivered_at, quote_key)
		VALUES ($1, $17::uuid, $2::uuid, $3::uuid, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)`,
		id, nullIfEmpty(n.partner.ID), nullIfEmpty(n.brand.ID), n.code, "partner-"+n.partner.Slug, "brand-"+n.brand.Code,
		n.kind, n.delivery, n.format, n.currency, n.client, n.farm, n.city, n.state, n.deliveredAt, n.quoteKey,
		nullIfEmpty(n.brand.CodeID),
	)
	if err != nil {
		t.Fatalf("seeding negotiation: %v", err)
	}
	for i, it := range n.items {
		_, err := e.pool.Exec(ctx, `
			INSERT INTO negotiation_items (negotiation_id, position, cultivar_name, standard_ref, standard_name,
				plantation_method, quantity_mode, area_ha, volume_kg, value, calculation)
			VALUES ($1, $2, $3, 'other', 'Padrão', 'throw', 'area', $4, $5, $6, '{"form":{},"result":{}}')`,
			id, i, it.cultivar, it.areaHa, it.kg, it.value,
		)
		if err != nil {
			t.Fatalf("seeding negotiation item: %v", err)
		}
	}
	return id
}

func nullIfEmpty(s string) *string {
	if s == "" {
		return nil
	}
	return &s
}

func at(s string) time.Time {
	ts, err := time.Parse(time.RFC3339, s)
	if err != nil {
		panic(err)
	}
	return ts
}

func (e *testEnv) countRows(t *testing.T, query string, args ...any) int {
	t.Helper()
	var n int
	if err := e.pool.QueryRow(context.Background(), query, args...).Scan(&n); err != nil {
		t.Fatalf("counting rows (%s): %v", query, err)
	}
	return n
}

func negotiationBody(id string, mutate func(map[string]any)) map[string]any {
	body := map[string]any{
		"id":           id,
		"kind":         "calculation",
		"delivery":     "shared",
		"format":       "pdf",
		"currency":     "BRL",
		"client_name":  "Fulano de Tal",
		"farm_name":    "Fazenda Boa Vista",
		"delivered_at": time.Now().Add(-time.Minute).UTC().Format(time.RFC3339),
		"items": []map[string]any{{
			"position": 0, "cultivar_name": "Piatã Podium", "standard_ref": "other", "standard_name": "Padrão",
			"plantation_method": "throw", "quantity_mode": "area",
			"area_ha": 12.5, "volume_kg": 3750, "value": 9000,
			"calculation": map[string]any{"form": map[string]any{"a": 1}, "result": map[string]any{"b": 2}},
		}},
	}
	if mutate != nil {
		mutate(body)
	}
	return body
}

// sellerWorld é um parceiro com uma marca e um código logado, o ponto de partida comum.
type sellerWorld struct {
	owner   *http.Client
	partner createdPartner
	brand   createdBrand
	seller  *http.Client
}

func (e *testEnv) newSellerWorld(t *testing.T, name, slug, code string) sellerWorld {
	t.Helper()
	owner := e.loginOwner(t)
	p := e.createPartner(t, owner, name, slug)
	b := e.createBrand(t, owner, p.ID, name+" Brand", code)
	return sellerWorld{owner: owner, partner: p, brand: b, seller: e.loginBrand(t, b.Code)}
}

func TestNegotiations_BrandSessionRecordsASnapshottedNegotiation(t *testing.T) {
	e := newTestEnv(t)
	w := e.newSellerWorld(t, "Basso", "basso", "7001")

	id := uuid.NewString()
	resp, body := e.doJSON(t, w.seller, http.MethodPost, "/negotiations", negotiationBody(id, nil))
	if resp.StatusCode != http.StatusCreated {
		t.Fatalf("expected 201, got %d: %s", resp.StatusCode, body.Error)
	}

	var code, partnerName, brandName, client, farm, currency, format string
	var partnerID, brandID, partnerBrandID *string
	err := e.pool.QueryRow(context.Background(), `
		SELECT code, partner_name, brand_name, client_name, farm_name, currency, format,
			partner_id::text, brand_id::text, partner_brand_id::text
		FROM negotiations WHERE id = $1`, id,
	).Scan(&code, &partnerName, &brandName, &client, &farm, &currency, &format, &partnerID, &brandID, &partnerBrandID)
	if err != nil {
		t.Fatalf("reading the stored negotiation: %v", err)
	}
	if code != "7001" || partnerName != "Basso" || brandName != "Basso Brand" {
		t.Fatalf("seller snapshot wrong: %q %q %q", code, partnerName, brandName)
	}
	if partnerID == nil || *partnerID != w.partner.ID || brandID == nil || *brandID != w.brand.ID ||
		partnerBrandID == nil || *partnerBrandID != w.brand.CodeID {
		t.Fatalf("seller ids wrong: %v %v %v", partnerID, brandID, partnerBrandID)
	}
	if client != "Fulano de Tal" || farm != "Fazenda Boa Vista" || currency != "BRL" || format != "pdf" {
		t.Fatalf("payload fields wrong: %q %q %q %q", client, farm, currency, format)
	}

	var kg, value float64
	var area *float64
	err = e.pool.QueryRow(context.Background(),
		`SELECT volume_kg::float8, value::float8, area_ha::float8 FROM negotiation_items WHERE negotiation_id = $1 AND position = 0`, id,
	).Scan(&kg, &value, &area)
	if err != nil || kg != 3750 || value != 9000 || area == nil || *area != 12.5 {
		t.Fatalf("item wrong: kg=%v value=%v area=%v err=%v", kg, value, area, err)
	}
	if n := e.countRows(t, `SELECT count(*) FROM events WHERE entity = 'negotiations' AND type = 'negotiation_created'`); n != 1 {
		t.Fatalf("expected one negotiation_created event, got %d", n)
	}
}

func TestNegotiations_ResellerCodeSnapshotsTheSellerNotTheBrandOwner(t *testing.T) {
	e := newTestEnv(t)
	w := e.newSellerWorld(t, "Owner Co", "owner-co", "7002")
	store := e.createPartner(t, w.owner, "Agro Store", "agro-store")
	storeCode := e.createCode(t, w.owner, store.ID, w.brand.ID, "7003")
	storeClient := e.loginBrand(t, storeCode.Code)

	id := uuid.NewString()
	if resp, body := e.doJSON(t, storeClient, http.MethodPost, "/negotiations", negotiationBody(id, nil)); resp.StatusCode != http.StatusCreated {
		t.Fatalf("expected 201, got %d: %s", resp.StatusCode, body.Error)
	}

	var partnerName, partnerID string
	if err := e.pool.QueryRow(context.Background(), `SELECT partner_name, partner_id::text FROM negotiations WHERE id = $1`, id).Scan(&partnerName, &partnerID); err != nil {
		t.Fatalf("reading negotiation: %v", err)
	}
	if partnerName != "Agro Store" || partnerID != store.ID {
		t.Fatalf("the seller is the code's own partner, got %q (%s)", partnerName, partnerID)
	}
}

func TestNegotiations_ComparisonStoresBothItemsAndNoAreaIsZeroed(t *testing.T) {
	e := newTestEnv(t)
	w := e.newSellerWorld(t, "Cmp Co", "cmp-co", "7004")

	id := uuid.NewString()
	body := negotiationBody(id, func(b map[string]any) {
		b["kind"] = "comparison"
		b["currency"] = "USD"
		first := b["items"].([]map[string]any)[0]
		second := map[string]any{
			"position": 1, "cultivar_name": "BRS Zuri", "standard_ref": "other", "standard_name": "Padrão",
			"plantation_method": "inline", "quantity_mode": "area",
			"area_ha": nil, "volume_kg": 500, "value": 800,
			"calculation": map[string]any{"x": 1},
		}
		b["items"] = []map[string]any{second, first}
	})
	if resp, out := e.doJSON(t, w.seller, http.MethodPost, "/negotiations", body); resp.StatusCode != http.StatusCreated {
		t.Fatalf("expected 201, got %d: %s", resp.StatusCode, out.Error)
	}

	rows, err := e.pool.Query(context.Background(),
		`SELECT position, cultivar_name, area_ha IS NULL, volume_kg::float8, value::float8 FROM negotiation_items WHERE negotiation_id = $1 ORDER BY position`, id)
	if err != nil {
		t.Fatalf("reading items: %v", err)
	}
	defer rows.Close()
	type got struct {
		pos      int
		cultivar string
		noArea   bool
		kg, val  float64
	}
	var items []got
	for rows.Next() {
		var g got
		if err := rows.Scan(&g.pos, &g.cultivar, &g.noArea, &g.kg, &g.val); err != nil {
			t.Fatalf("scanning: %v", err)
		}
		items = append(items, g)
	}
	if len(items) != 2 || items[0].cultivar != "Piatã Podium" || items[0].noArea {
		t.Fatalf("position 0 must be the entry sent at position 0, got %+v", items)
	}
	if items[1].cultivar != "BRS Zuri" || !items[1].noArea || items[1].kg != 0 || items[1].val != 0 {
		t.Fatalf("a no-area item must be stored with 0 kg and 0 value, got %+v", items[1])
	}
}

// Review Focus 2: a resposta se perde e o aparelho repete o mesmo id.
func TestNegotiations_RetryWithTheSameIDIsIdempotent(t *testing.T) {
	e := newTestEnv(t)
	w := e.newSellerWorld(t, "Retry Co", "retry-co", "7005")

	id := uuid.NewString()
	if resp, body := e.doJSON(t, w.seller, http.MethodPost, "/negotiations", negotiationBody(id, nil)); resp.StatusCode != http.StatusCreated {
		t.Fatalf("first post: expected 201, got %d: %s", resp.StatusCode, body.Error)
	}
	resp, body := e.doJSON(t, w.seller, http.MethodPost, "/negotiations", negotiationBody(id, nil))
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("retry: expected 200, got %d: %s", resp.StatusCode, body.Error)
	}

	if n := e.countRows(t, `SELECT count(*) FROM negotiations WHERE id = $1`, id); n != 1 {
		t.Fatalf("expected one row after the retry, got %d", n)
	}
	if n := e.countRows(t, `SELECT count(*) FROM negotiation_items WHERE negotiation_id = $1`, id); n != 1 {
		t.Fatalf("expected one item after the retry, got %d", n)
	}
	if n := e.countRows(t, `SELECT count(*) FROM events WHERE entity = 'negotiations'`); n != 1 {
		t.Fatalf("a retry must not announce a second event, got %d", n)
	}
}

// Um 200 diz "stored", então não pode responder a um post cujo id outro código já tem.
func TestNegotiations_SameIDFromAnotherCodeGets409(t *testing.T) {
	e := newTestEnv(t)
	w := e.newSellerWorld(t, "Clash Co", "clash-co", "7009")
	other := e.createBrand(t, w.owner, w.partner.ID, "Clash Co Other", "7010")
	otherSeller := e.loginBrand(t, other.Code)

	id := uuid.NewString()
	if resp, body := e.doJSON(t, w.seller, http.MethodPost, "/negotiations", negotiationBody(id, nil)); resp.StatusCode != http.StatusCreated {
		t.Fatalf("first post: expected 201, got %d: %s", resp.StatusCode, body.Error)
	}
	resp, body := e.doJSON(t, otherSeller, http.MethodPost, "/negotiations", negotiationBody(id, nil))
	if resp.StatusCode != http.StatusConflict || body.Code != "negotiation_id_conflict" {
		t.Fatalf("expected 409 negotiation_id_conflict, got %d %q: %s", resp.StatusCode, body.Code, body.Error)
	}
	if n := e.countRows(t, `SELECT count(*) FROM negotiations WHERE id = $1 AND code = '7009'`, id); n != 1 {
		t.Fatalf("the first code's row must stay as it was, got %d", n)
	}
}

func TestNegotiations_SummaryIsStoredWithItsFormat(t *testing.T) {
	e := newTestEnv(t)
	w := e.newSellerWorld(t, "Resumo Co", "resumo-co", "7007")

	id := uuid.NewString()
	resp, body := e.doJSON(t, w.seller, http.MethodPost, "/negotiations", negotiationBody(id, func(b map[string]any) {
		b["format"], b["delivery"] = "summary", "copied"
	}))
	if resp.StatusCode != http.StatusCreated {
		t.Fatalf("expected 201, got %d: %s", resp.StatusCode, body.Error)
	}
	var format, delivery string
	if err := e.pool.QueryRow(context.Background(),
		`SELECT format, delivery FROM negotiations WHERE id = $1`, id).Scan(&format, &delivery); err != nil {
		t.Fatalf("reading the stored negotiation: %v", err)
	}
	if format != "summary" || delivery != "copied" {
		t.Fatalf("expected summary/copied, got %q/%q", format, delivery)
	}
}

func TestNegotiations_DatabaseRefusesADeliveryThatDoesNotFitTheFormat(t *testing.T) {
	e := newTestEnv(t)
	w := e.newSellerWorld(t, "Check Co", "check-co", "7008")
	for _, tc := range [][2]string{{"pdf", "copied"}, {"summary", "downloaded"}} {
		_, err := e.pool.Exec(context.Background(), `
			INSERT INTO negotiations (id, code, partner_name, brand_name, kind, delivery, format, currency, delivered_at, quote_key)
			VALUES ($1, $2, 'p', 'b', 'calculation', $3, $4, 'BRL', NOW(), $1::text)`,
			uuid.NewString(), w.brand.Code, tc[1], tc[0])
		if err == nil {
			t.Fatalf("%s delivered %s must violate the check constraint", tc[0], tc[1])
		}
	}
}

func TestNegotiationReports_SummariesCountLikePDFs(t *testing.T) {
	e := newTestEnv(t)
	w := e.newSellerWorld(t, "Both Co", "both-co", "7102")
	e.seedNegotiation(t, seedNeg{partner: w.partner, brand: w.brand, deliveredAt: at("2026-10-10T15:00:00Z")})
	e.seedNegotiation(t, seedNeg{partner: w.partner, brand: w.brand, format: "summary", delivery: "copied",
		deliveredAt: at("2026-10-11T15:00:00Z")})

	s := e.summary(t, w.owner, octRange)
	if s.Totals.Count != 2 || s.Totals.VolumeKg != 200 || s.Totals.ValueBRL != 2000 {
		t.Fatalf("a summary is a delivered quote and must be totalled, got %+v", s.Totals)
	}
}

func TestNegotiations_InvalidBodiesGet400WithACode(t *testing.T) {
	e := newTestEnv(t)
	w := e.newSellerWorld(t, "Bad Co", "bad-co", "7006")

	for name, mutate := range map[string]func(map[string]any){
		"unknown kind":   func(b map[string]any) { b["kind"] = "sale" },
		"unknown extra":  func(b map[string]any) { b["surprise"] = true },
		"negative kilos": func(b map[string]any) { b["items"].([]map[string]any)[0]["volume_kg"] = -5 },
		"no id":          func(b map[string]any) { b["id"] = uuid.Nil.String() },
		"no format":      func(b map[string]any) { delete(b, "format") },
		"unknown format": func(b map[string]any) { b["format"] = "image" },
		"pdf copied":     func(b map[string]any) { b["delivery"] = "copied" },
		"summary downloaded": func(b map[string]any) {
			b["format"], b["delivery"] = "summary", "downloaded"
		},
	} {
		t.Run(name, func(t *testing.T) {
			resp, body := e.doJSON(t, w.seller, http.MethodPost, "/negotiations", negotiationBody(uuid.NewString(), mutate))
			if resp.StatusCode != http.StatusBadRequest || body.Code != "invalid_negotiation" {
				t.Fatalf("expected 400 invalid_negotiation, got %d %q: %s", resp.StatusCode, body.Code, body.Error)
			}
		})
	}
	if n := e.countRows(t, `SELECT count(*) FROM negotiations`); n != 0 {
		t.Fatalf("no invalid body may leave a row, got %d", n)
	}
}

func TestNegotiations_OnlyABrandSessionMayRecord(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)

	resp, _ := e.doJSON(t, owner, http.MethodPost, "/negotiations", negotiationBody(uuid.NewString(), nil))
	if resp.StatusCode != http.StatusUnauthorized && resp.StatusCode != http.StatusForbidden {
		t.Fatalf("a staff session must be refused, got %d", resp.StatusCode)
	}
	resp, _ = e.doJSON(t, e.newClient(t), http.MethodPost, "/negotiations", negotiationBody(uuid.NewString(), nil))
	if resp.StatusCode != http.StatusUnauthorized {
		t.Fatalf("an anonymous caller must get 401, got %d", resp.StatusCode)
	}
	if n := e.countRows(t, `SELECT count(*) FROM negotiations`); n != 0 {
		t.Fatalf("a refused request must not insert, got %d rows", n)
	}
}

func TestNegotiations_NoIPColumnExists(t *testing.T) {
	e := newTestEnv(t)
	n := e.countRows(t, `
		SELECT count(*) FROM information_schema.columns
		WHERE table_name IN ('negotiations', 'negotiation_items')
		  AND (column_name ILIKE '%ip%' AND column_name NOT ILIKE '%ship%' AND column_name NOT ILIKE '%description%')`)
	if n != 0 {
		t.Fatalf("no IP may be stored with a negotiation, found %d candidate columns", n)
	}
}

func TestNegotiations_InsertPrunesRowsOlderThanFiveYears(t *testing.T) {
	e := newTestEnv(t)
	w := e.newSellerWorld(t, "Prune Co", "prune-co", "7007")

	old := e.seedNegotiation(t, seedNeg{partner: w.partner, brand: w.brand, deliveredAt: at("2020-01-10T12:00:00Z")})
	if _, err := e.pool.Exec(context.Background(), `UPDATE negotiations SET received_at = NOW() - INTERVAL '5 years 1 day' WHERE id = $1`, old); err != nil {
		t.Fatalf("aging the row: %v", err)
	}
	recent := e.seedNegotiation(t, seedNeg{partner: w.partner, brand: w.brand, deliveredAt: at("2026-10-10T12:00:00Z")})

	if n := e.countRows(t, `SELECT count(*) FROM negotiations WHERE id = $1`, old); n != 0 {
		t.Fatal("a row received more than five years ago must be purged by the next insert")
	}
	if n := e.countRows(t, `SELECT count(*) FROM negotiation_items WHERE negotiation_id = $1`, old); n != 0 {
		t.Fatal("the purged row's items must go with it")
	}
	if n := e.countRows(t, `SELECT count(*) FROM negotiations WHERE id = $1`, recent); n != 1 {
		t.Fatal("a recent row must survive the purge")
	}
}

type reportTotals struct {
	Count    int64   `json:"count"`
	VolumeKg float64 `json:"volume_kg"`
	ValueBRL float64 `json:"value_brl"`
	ValueUSD float64 `json:"value_usd"`
	NoArea   int64   `json:"no_area"`
	Clients  *int64  `json:"clients"`
}

type reportBucket struct {
	Date  string `json:"date"`
	Count int64  `json:"count"`
}

type summaryView struct {
	Totals        reportTotals   `json:"totals"`
	CompareTotals reportTotals   `json:"compare_totals"`
	Series        []reportBucket `json:"series"`
	CompareSeries []reportBucket `json:"compare_series"`
	Granularity   string         `json:"granularity"`
}

type breakdownRowView struct {
	Key      string  `json:"key"`
	Label    string  `json:"label"`
	State    string  `json:"state"`
	Count    int64   `json:"count"`
	VolumeKg float64 `json:"volume_kg"`
	ValueBRL float64 `json:"value_brl"`
	NoArea   int64   `json:"no_area"`
	LastAt   string  `json:"last_at"`
	Compare  struct {
		Count    int64   `json:"count"`
		VolumeKg float64 `json:"volume_kg"`
	} `json:"compare"`
}

type breakdownView struct {
	Rows      []breakdownRowView `json:"rows"`
	TotalRows int64              `json:"total_rows"`
}

const reportBase = "/reports/negotiations"

func (e *testEnv) summary(t *testing.T, c *http.Client, qs string) summaryView {
	t.Helper()
	resp, body := e.doJSON(t, c, http.MethodGet, reportBase+"/summary?"+qs, nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("summary %s: %d %s", qs, resp.StatusCode, body.Error)
	}
	return mustField[summaryView](t, body.Data)
}

func (e *testEnv) breakdown(t *testing.T, c *http.Client, qs string) breakdownView {
	t.Helper()
	resp, body := e.doJSON(t, c, http.MethodGet, reportBase+"/breakdown?"+qs, nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("breakdown %s: %d %s", qs, resp.StatusCode, body.Error)
	}
	return mustField[breakdownView](t, body.Data)
}

const octRange = "from=2026-10-01&to=2026-10-31"

// Uma comparação conta só pela primeira entrada: o item 1 é gravado, nunca somado.
func TestNegotiationReports_ComparisonCountsOnlyItsFirstItem(t *testing.T) {
	e := newTestEnv(t)
	w := e.newSellerWorld(t, "First Item Co", "first-item-co", "7101")
	e.seedNegotiation(t, seedNeg{
		partner: w.partner, brand: w.brand, kind: "comparison", deliveredAt: at("2026-10-10T15:00:00Z"),
		items: []seedItem{
			{cultivar: "Entry A", areaHa: ptr(10), kg: 100, value: 1000},
			{cultivar: "Entry B", areaHa: ptr(90), kg: 900, value: 9000},
		},
	})

	s := e.summary(t, w.owner, octRange)
	if s.Totals.Count != 1 || s.Totals.VolumeKg != 100 || s.Totals.ValueBRL != 1000 {
		t.Fatalf("only entry A may be totalled, got %+v", s.Totals)
	}

	b := e.breakdown(t, w.owner, octRange+"&dimension=cultivar")
	if len(b.Rows) != 1 || b.Rows[0].Label != "Entry A" {
		t.Fatalf("the cultivar breakdown must list entry A only, got %+v", b.Rows)
	}
}

func TestNegotiationReports_NoAreaCountsWithZeroKilos(t *testing.T) {
	e := newTestEnv(t)
	w := e.newSellerWorld(t, "No Area Co", "no-area-co", "7102")
	e.seedNegotiation(t, seedNeg{partner: w.partner, brand: w.brand, deliveredAt: at("2026-10-10T15:00:00Z"),
		items: []seedItem{{cultivar: "Piatã", areaHa: nil, kg: 0, value: 0}}})
	e.seedNegotiation(t, seedNeg{partner: w.partner, brand: w.brand, deliveredAt: at("2026-10-11T15:00:00Z")})

	s := e.summary(t, w.owner, octRange)
	if s.Totals.Count != 2 || s.Totals.NoArea != 1 || s.Totals.VolumeKg != 100 {
		t.Fatalf("expected 2 negotiations, 1 without area and 100 kg, got %+v", s.Totals)
	}
}

func TestNegotiationReports_CurrenciesStaySeparate(t *testing.T) {
	e := newTestEnv(t)
	w := e.newSellerWorld(t, "Money Co", "money-co", "7103")
	e.seedNegotiation(t, seedNeg{partner: w.partner, brand: w.brand, currency: "BRL", deliveredAt: at("2026-10-10T15:00:00Z"),
		items: []seedItem{{cultivar: "A", areaHa: ptr(1), kg: 10, value: 500}}})
	e.seedNegotiation(t, seedNeg{partner: w.partner, brand: w.brand, currency: "USD", deliveredAt: at("2026-10-11T15:00:00Z"),
		items: []seedItem{{cultivar: "A", areaHa: ptr(1), kg: 10, value: 70}}})

	s := e.summary(t, w.owner, octRange)
	if s.Totals.ValueBRL != 500 || s.Totals.ValueUSD != 70 || s.Totals.VolumeKg != 20 {
		t.Fatalf("BRL and USD must never be summed together, got %+v", s.Totals)
	}
	b := e.breakdown(t, w.owner, octRange+"&dimension=brand")
	if len(b.Rows) != 1 || b.Rows[0].ValueBRL != 500 {
		t.Fatalf("breakdown must carry the BRL column separately, got %+v", b.Rows)
	}
}

// Review Focus 3: 23:30 em Brasília no dia 30 é 02:30 UTC do dia 1º.
func TestNegotiationReports_LateEveningBelongsToItsBrasiliaMonth(t *testing.T) {
	e := newTestEnv(t)
	w := e.newSellerWorld(t, "Boundary Co", "boundary-co", "7104")
	e.seedNegotiation(t, seedNeg{partner: w.partner, brand: w.brand, deliveredAt: at("2026-09-30T23:30:00-03:00")})
	e.seedNegotiation(t, seedNeg{partner: w.partner, brand: w.brand, deliveredAt: at("2026-10-01T00:30:00-03:00")})

	sept := e.summary(t, w.owner, "from=2026-09-01&to=2026-09-30")
	if sept.Totals.Count != 1 {
		t.Fatalf("the 23:30 row belongs to September, got %d", sept.Totals.Count)
	}
	if sept.Granularity != "day" || len(sept.Series) != 30 || sept.Series[29].Date != "2026-09-30" || sept.Series[29].Count != 1 {
		t.Fatalf("it must land on the 30th, got %s %+v", sept.Granularity, sept.Series[len(sept.Series)-1])
	}
	oct := e.summary(t, w.owner, "from=2026-10-01&to=2026-10-31")
	if oct.Totals.Count != 1 {
		t.Fatalf("the 00:30 row belongs to October, got %d", oct.Totals.Count)
	}

	long := e.summary(t, w.owner, "from=2026-08-01&to=2026-10-31")
	if long.Granularity != "month" || len(long.Series) != 3 {
		t.Fatalf("expected three monthly buckets, got %s %+v", long.Granularity, long.Series)
	}
	if long.Series[1].Date != "2026-09-01" || long.Series[1].Count != 1 || long.Series[2].Date != "2026-10-01" || long.Series[2].Count != 1 {
		t.Fatalf("each row must fall in its own Brasilia month, got %+v", long.Series)
	}
}

func TestNegotiationReports_FiltersNarrowTheTotals(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)
	p1 := e.createPartner(t, owner, "Filter One", "filter-one")
	b1 := e.createBrand(t, owner, p1.ID, "Brand One", "7105")
	p2 := e.createPartner(t, owner, "Filter Two", "filter-two")
	b2 := e.createBrand(t, owner, p2.ID, "Brand Two", "7106")

	e.seedNegotiation(t, seedNeg{partner: p1, brand: b1, state: "Sao Paulo", deliveredAt: at("2026-10-10T15:00:00Z")})
	e.seedNegotiation(t, seedNeg{partner: p2, brand: b2, state: "Parana", deliveredAt: at("2026-10-11T15:00:00Z")})
	e.seedNegotiation(t, seedNeg{partner: p2, brand: b2, state: "Parana", deliveredAt: at("2026-10-12T15:00:00Z")})

	for name, tc := range map[string]struct {
		qs   string
		want int64
	}{
		"unfiltered": {octRange, 3},
		"brand":      {octRange + "&brand_id=" + b2.ID, 2},
		"partner":    {octRange + "&partner_id=" + p1.ID, 1},
		"state":      {octRange + "&state=Parana", 2},
		"combined":   {octRange + "&partner_id=" + p2.ID + "&state=Sao%20Paulo", 0},
	} {
		t.Run(name, func(t *testing.T) {
			if got := e.summary(t, owner, tc.qs).Totals.Count; got != tc.want {
				t.Fatalf("expected %d, got %d", tc.want, got)
			}
		})
	}
}

func TestNegotiationReports_BreakdownCarriesCompareAndLastActivity(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)
	p := e.createPartner(t, owner, "Trend Co", "trend-co")
	grow := e.createBrand(t, owner, p.ID, "Growing", "7107")
	fresh := e.createBrand(t, owner, p.ID, "Fresh", "7108")

	e.seedNegotiation(t, seedNeg{partner: p, brand: grow, deliveredAt: at("2026-09-05T15:00:00Z")})
	e.seedNegotiation(t, seedNeg{partner: p, brand: grow, deliveredAt: at("2026-10-05T15:00:00Z")})
	e.seedNegotiation(t, seedNeg{partner: p, brand: grow, deliveredAt: at("2026-10-09T15:00:00Z")})
	e.seedNegotiation(t, seedNeg{partner: p, brand: fresh, deliveredAt: at("2026-10-07T15:00:00Z")})

	b := e.breakdown(t, owner, octRange+"&compare_from=2026-09-01&compare_to=2026-09-30&dimension=brand")
	if len(b.Rows) != 2 || b.TotalRows != 2 {
		t.Fatalf("expected two brand rows, got %+v", b)
	}
	top, other := b.Rows[0], b.Rows[1]
	if top.Label != "brand-7107" || top.Count != 2 || top.Compare.Count != 1 {
		t.Fatalf("the growing brand must show 2 against 1, got %+v", top)
	}
	if other.Compare.Count != 0 {
		t.Fatalf("a brand with nothing before must compare against zero, got %+v", other)
	}
	if !strings.HasPrefix(top.LastAt, "2026-10-09") {
		t.Fatalf("last_at must be the latest delivery in range, got %q", top.LastAt)
	}
}

func TestNegotiationReports_BreakdownSortsAndPages(t *testing.T) {
	e := newTestEnv(t)
	w := e.newSellerWorld(t, "Page Co", "page-co", "7109")
	for i := 0; i < 30; i++ {
		e.seedNegotiation(t, seedNeg{partner: w.partner, brand: w.brand, state: "Estado " + string(rune('A'+i%26)) + string(rune('a'+i/26)),
			deliveredAt: at("2026-10-10T15:00:00Z"),
			items:       []seedItem{{cultivar: "X", areaHa: ptr(1), kg: float64(i + 1), value: 1}}})
	}

	first := e.breakdown(t, w.owner, octRange+"&dimension=state&sort=volume_kg")
	if len(first.Rows) != 25 || first.TotalRows != 30 || first.Rows[0].VolumeKg != 30 {
		t.Fatalf("expected 25 rows of 30 with the biggest first, got %d rows, total %d, top %v", len(first.Rows), first.TotalRows, first.Rows[0].VolumeKg)
	}
	second := e.breakdown(t, w.owner, octRange+"&dimension=state&sort=volume_kg&page=2")
	if len(second.Rows) != 5 || second.Rows[0].VolumeKg != 5 {
		t.Fatalf("page two must hold the last five, got %d rows starting at %v", len(second.Rows), second.Rows[0].VolumeKg)
	}
}

func TestNegotiationReports_InvalidQueriesGet400(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)
	for _, path := range []string{
		"/summary?from=2026-10-31&to=2026-10-01",
		"/summary?from=nope&to=2026-10-01",
		"/breakdown?" + octRange,
		"/breakdown?" + octRange + "&dimension=colour",
	} {
		resp, body := e.doJSON(t, owner, http.MethodGet, reportBase+path, nil)
		if resp.StatusCode != http.StatusBadRequest || body.Code != "invalid_report_query" {
			t.Fatalf("%s: expected 400 invalid_report_query, got %d %q", path, resp.StatusCode, body.Code)
		}
	}
}

// Review Focus 4.
func TestNegotiationReports_ClientDataIsSuperuserOnly(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)
	p := e.createPartner(t, owner, "Gate Co", "gate-co")
	b := e.createBrand(t, owner, p.ID, "Gate Brand", "7110")
	id := e.seedNegotiation(t, seedNeg{partner: p, brand: b, client: "Maria Souza", farm: "Sítio Novo", deliveredAt: at("2026-10-10T15:00:00Z")})

	staff, _ := e.createStaffUser(t, owner, "plain-staff@test.local", "plain-staff-password-123")

	for name, tc := range map[string]struct{ method, path string }{
		"list":             {http.MethodGet, reportBase + "?" + octRange},
		"detail":           {http.MethodGet, reportBase + "/" + id},
		"export":           {http.MethodGet, reportBase + "/export?" + octRange},
		"anonymize one":    {http.MethodPost, reportBase + "/" + id + "/anonymize"},
		"anonymize client": {http.MethodPost, reportBase + "/anonymize?client=Maria%20Souza"},
		"client dimension": {http.MethodGet, reportBase + "/breakdown?" + octRange + "&dimension=client"},
		"client filter":    {http.MethodGet, reportBase + "/breakdown?" + octRange + "&dimension=brand&client=Maria%20Souza"},
		"summary filter":   {http.MethodGet, reportBase + "/summary?" + octRange + "&client=Maria%20Souza"},
	} {
		t.Run(name, func(t *testing.T) {
			resp, body := e.doJSON(t, staff, tc.method, tc.path, nil)
			if resp.StatusCode != http.StatusForbidden {
				t.Fatalf("a non-superuser must get 403, got %d: %s", resp.StatusCode, body.Error)
			}
		})
	}

	if n := e.countRows(t, `SELECT count(*) FROM negotiations WHERE client_name = 'Maria Souza' AND anonymized_at IS NULL`); n != 1 {
		t.Fatal("a refused anonymise must change nothing")
	}

	// As visões agregadas ficam abertas a todo staff, sem a contagem de clientes.
	if s := e.summary(t, staff, octRange); s.Totals.Count != 1 || s.Totals.Clients != nil || s.CompareTotals.Clients != nil {
		t.Fatalf("a non-superuser sees totals but a null clients scorecard, got %+v", s.Totals)
	}
	if bd := e.breakdown(t, staff, octRange+"&dimension=brand"); len(bd.Rows) != 1 {
		t.Fatalf("non-client breakdowns stay open to staff, got %+v", bd.Rows)
	}

	if s := e.summary(t, owner, octRange); s.Totals.Clients == nil || *s.Totals.Clients != 1 {
		t.Fatalf("a superuser sees the distinct client count, got %+v", s.Totals)
	}
	if bd := e.breakdown(t, owner, octRange+"&dimension=client"); len(bd.Rows) != 1 || bd.Rows[0].Label != "Maria Souza" {
		t.Fatalf("a superuser sees the client dimension, got %+v", bd.Rows)
	}
}

func TestNegotiationReports_BrandSessionIsForbiddenNotUnauthorized(t *testing.T) {
	e := newTestEnv(t)
	w := e.newSellerWorld(t, "Brand Gate Co", "brand-gate-co", "7111")

	// 401 faria um app instalado rotacionar o refresh token a cada chamada.
	for _, path := range []string{"/summary?" + octRange, "/breakdown?" + octRange + "&dimension=brand", "?" + octRange, "/export?" + octRange} {
		resp, _ := e.doJSON(t, w.seller, http.MethodGet, reportBase+path, nil)
		if resp.StatusCode != http.StatusForbidden {
			t.Fatalf("%s: a brand session must get 403, got %d", path, resp.StatusCode)
		}
	}
}

func TestNegotiationReports_DemotedSuperuserLosesAccessOnTheNextRequest(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)
	staff, staffID := e.createStaffUser(t, owner, "temp-super@test.local", "temp-super-password-123")
	if resp, body := e.doJSON(t, owner, http.MethodPatch, "/users/"+staffID+"/promote", nil); resp.StatusCode != http.StatusOK {
		t.Fatalf("promote failed: %d %s", resp.StatusCode, body.Error)
	}
	// A sessão do staff abriu como usuário comum, então seu JWT nunca disse superuser:
	// loga de novo para levar a claim que o rebaixamento deve então superar.
	staff = e.newClient(t)
	if resp, body := e.doJSON(t, staff, http.MethodPost, "/auth/login", map[string]string{
		"email": "temp-super@test.local", "password": "temp-super-password-123",
	}); resp.StatusCode != http.StatusOK {
		t.Fatalf("re-login failed: %d %s", resp.StatusCode, body.Error)
	}

	resp, body := e.doJSON(t, staff, http.MethodGet, reportBase+"?"+octRange, nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("a superuser reads the list, got %d: %s", resp.StatusCode, body.Error)
	}

	if resp, body := e.doJSON(t, staff, http.MethodPatch, "/users/"+staffID+"/demote", nil); resp.StatusCode != http.StatusOK {
		t.Fatalf("self-demote failed: %d %s", resp.StatusCode, body.Error)
	}

	resp, body = e.doJSON(t, staff, http.MethodGet, reportBase+"?"+octRange, nil)
	if resp.StatusCode != http.StatusForbidden {
		t.Fatalf("the same token must be refused after demotion, got %d: %s", resp.StatusCode, body.Error)
	}
	if s := e.summary(t, staff, octRange); s.Totals.Clients != nil {
		t.Fatal("the clients scorecard must turn null at once after demotion")
	}
}

func TestNegotiationReports_ListDetailAndExport(t *testing.T) {
	e := newTestEnv(t)
	w := e.newSellerWorld(t, "List Co", "list-co", "7112")
	older := e.seedNegotiation(t, seedNeg{partner: w.partner, brand: w.brand, client: "Antigo", city: "Londrina", state: "Parana",
		deliveredAt: at("2026-10-02T15:00:00Z")})
	newer := e.seedNegotiation(t, seedNeg{partner: w.partner, brand: w.brand, client: "=HYPERLINK(\"http://x\")", farm: "Faz; Boa", kind: "comparison",
		format: "summary", delivery: "copied",
		deliveredAt: at("2026-10-09T15:00:00Z"),
		items: []seedItem{
			{cultivar: "Alpha", areaHa: ptr(2), kg: 20, value: 200},
			{cultivar: "Beta", areaHa: nil, kg: 0, value: 0},
		}})

	resp, body := e.doJSON(t, w.owner, http.MethodGet, reportBase+"?"+octRange, nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("list: %d %s", resp.StatusCode, body.Error)
	}
	list := mustField[struct {
		Rows []struct {
			ID            string   `json:"id"`
			Format        string   `json:"format"`
			CultivarNames []string `json:"cultivar_names"`
			VolumeKg      float64  `json:"volume_kg"`
		} `json:"rows"`
		TotalRows int64 `json:"total_rows"`
	}](t, body.Data)
	if list.TotalRows != 2 || len(list.Rows) != 2 || list.Rows[0].ID != newer || list.Rows[1].ID != older {
		t.Fatalf("the list must be newest first, got %+v", list)
	}
	if list.Rows[0].Format != "summary" || list.Rows[1].Format != "pdf" {
		t.Fatalf("the list must carry each row's format, got %+v", list.Rows)
	}
	if len(list.Rows[0].CultivarNames) != 2 || list.Rows[0].VolumeKg != 20 {
		t.Fatalf("a comparison row lists both cultivars but carries item 0's volume, got %+v", list.Rows[0])
	}

	resp, body = e.doJSON(t, w.owner, http.MethodGet, reportBase+"/"+newer, nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("detail: %d %s", resp.StatusCode, body.Error)
	}
	detail := mustField[struct {
		Items []struct {
			Position    int             `json:"position"`
			AreaHa      *float64        `json:"area_ha"`
			Calculation json.RawMessage `json:"calculation"`
		} `json:"items"`
		FarmName string `json:"farm_name"`
		Format   string `json:"format"`
	}](t, body.Data)
	if detail.Format != "summary" {
		t.Fatalf("the detail must carry the format, got %q", detail.Format)
	}
	if len(detail.Items) != 2 || detail.Items[0].AreaHa == nil || detail.Items[1].AreaHa != nil || len(detail.Items[0].Calculation) == 0 {
		t.Fatalf("detail must carry both items with their calculation and a null area for no area, got %+v", detail)
	}
	if resp, _ := e.doJSON(t, w.owner, http.MethodGet, reportBase+"/"+uuid.NewString(), nil); resp.StatusCode != http.StatusNotFound {
		t.Fatalf("an unknown id must be 404, got %d", resp.StatusCode)
	}

	raw := e.getRaw(t, w.owner, reportBase+"/export?"+octRange)
	if raw.status != http.StatusOK || raw.contentType != "text/csv; charset=utf-8" ||
		!strings.Contains(raw.disposition, `filename="negociacoes-2026-10-01-2026-10-31.csv"`) {
		t.Fatalf("export headers wrong: %d %q %q", raw.status, raw.contentType, raw.disposition)
	}
	if !strings.HasPrefix(raw.body, "\xEF\xBB\xBFData;Tipo;Entrega;Formato;Envios;Último envio;Cliente;") {
		t.Fatalf("the export must open with a BOM and the header, got %q", raw.body[:20])
	}
	lines := strings.Split(strings.TrimRight(raw.body, "\r\n"), "\r\n")
	if len(lines) != 1+3 {
		t.Fatalf("one row per item: expected a header and 3 rows, got %d lines:\n%s", len(lines), raw.body)
	}
	if !strings.Contains(raw.body, ";Comparação;Copiado;Resumo;1;2026-10-09 12:00;") || !strings.Contains(raw.body, ";Cálculo;Compartilhado;PDF;1;") {
		t.Fatalf("the coded values must be translated for the spreadsheet in:\n%s", raw.body)
	}
	if !strings.Contains(raw.body, `"'=HYPERLINK(""http://x"")"`) || !strings.Contains(raw.body, `"Faz; Boa"`) {
		t.Fatalf("formula defence or quoting missing in:\n%s", raw.body)
	}
}

type rawResponse struct {
	status      int
	contentType string
	disposition string
	body        string
}

func (e *testEnv) getRaw(t *testing.T, c *http.Client, path string) rawResponse {
	t.Helper()
	req, err := http.NewRequest(http.MethodGet, e.api+path, nil)
	if err != nil {
		t.Fatalf("new request: %v", err)
	}
	req.Header.Set("Origin", testOrigin)
	resp, err := c.Do(req)
	if err != nil {
		t.Fatalf("GET %s: %v", path, err)
	}
	defer resp.Body.Close()
	b, err := io.ReadAll(resp.Body)
	if err != nil {
		t.Fatalf("reading body: %v", err)
	}
	return rawResponse{resp.StatusCode, resp.Header.Get("Content-Type"), resp.Header.Get("Content-Disposition"), string(b)}
}

func TestNegotiationReports_AnonymizeClearsNamesAndKeepsVolume(t *testing.T) {
	e := newTestEnv(t)
	w := e.newSellerWorld(t, "Anon Co", "anon-co", "7113")
	one := e.seedNegotiation(t, seedNeg{partner: w.partner, brand: w.brand, client: "Maria Souza", farm: "Sítio Novo", deliveredAt: at("2026-10-10T15:00:00Z")})
	e.seedNegotiation(t, seedNeg{partner: w.partner, brand: w.brand, client: "  maria souza ", farm: "Outra", deliveredAt: at("2026-03-10T15:00:00Z")})
	other := e.seedNegotiation(t, seedNeg{partner: w.partner, brand: w.brand, client: "João", farm: "Faz", deliveredAt: at("2026-10-11T15:00:00Z")})

	resp, body := e.doJSON(t, w.owner, http.MethodPost, reportBase+"/"+one+"/anonymize", nil)
	if resp.StatusCode != http.StatusNoContent {
		t.Fatalf("anonymise one: %d %s", resp.StatusCode, body.Error)
	}
	var client, farm string
	var stamped bool
	if err := e.pool.QueryRow(context.Background(), `SELECT client_name, farm_name, anonymized_at IS NOT NULL FROM negotiations WHERE id = $1`, one).Scan(&client, &farm, &stamped); err != nil {
		t.Fatalf("reading: %v", err)
	}
	if client != "" || farm != "" || !stamped {
		t.Fatalf("names must be cleared and the record stamped, got %q %q %v", client, farm, stamped)
	}
	if s := e.summary(t, w.owner, octRange); s.Totals.Count != 2 || s.Totals.VolumeKg != 200 {
		t.Fatalf("anonymising must keep the volume, got %+v", s.Totals)
	}
	if n := e.countRows(t, `SELECT count(*) FROM events WHERE type = 'negotiation_anonymized'`); n != 1 {
		t.Fatalf("expected one anonymise event, got %d", n)
	}
	if resp, _ := e.doJSON(t, w.owner, http.MethodPost, reportBase+"/"+uuid.NewString()+"/anonymize", nil); resp.StatusCode != http.StatusNotFound {
		t.Fatalf("an unknown id must be 404, got %d", resp.StatusCode)
	}

	// O registro "maria souza" restante casa sem diferenciar maiúsculas e aparado, em qualquer mês.
	resp, body = e.doJSON(t, w.owner, http.MethodPost, reportBase+"/anonymize?client=MARIA%20SOUZA", nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("anonymise client: %d %s", resp.StatusCode, body.Error)
	}
	if got := mustField[struct {
		Count int64 `json:"count"`
	}](t, body.Data); got.Count != 1 {
		t.Fatalf("expected one remaining record anonymised, got %d", got.Count)
	}
	if n := e.countRows(t, `SELECT count(*) FROM negotiations WHERE lower(btrim(client_name)) = 'maria souza'`); n != 0 {
		t.Fatalf("no record of that client may keep the name, got %d", n)
	}
	if n := e.countRows(t, `SELECT count(*) FROM negotiations WHERE id = $1 AND client_name = 'João'`, other); n != 1 {
		t.Fatal("another client's record must be untouched")
	}

	resp, body = e.doJSON(t, w.owner, http.MethodPost, reportBase+"/anonymize?client=", nil)
	if resp.StatusCode != http.StatusBadRequest {
		t.Fatalf("a blank client must be refused, got %d: %s", resp.StatusCode, body.Error)
	}
}

// Cotações: todo envio do mesmo conteúdo é uma negociação.

type quoteListView struct {
	Rows []struct {
		ID              string `json:"id"`
		ClientName      string `json:"client_name"`
		Format          string `json:"format"`
		Delivery        string `json:"delivery"`
		Sends           int64  `json:"sends"`
		DeliveredAt     string `json:"delivered_at"`
		LastDeliveredAt string `json:"last_delivered_at"`
	} `json:"rows"`
	TotalRows int64 `json:"total_rows"`
}

func (e *testEnv) quoteList(t *testing.T, c *http.Client, qs string) quoteListView {
	t.Helper()
	resp, body := e.doJSON(t, c, http.MethodGet, reportBase+"?"+qs, nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("list %s: %d %s", qs, resp.StatusCode, body.Error)
	}
	return mustField[quoteListView](t, body.Data)
}

func (e *testEnv) postNegotiation(t *testing.T, c *http.Client, body map[string]any) {
	t.Helper()
	if resp, out := e.doJSON(t, c, http.MethodPost, "/negotiations", body); resp.StatusCode != http.StatusCreated {
		t.Fatalf("posting negotiation: %d %s", resp.StatusCode, out.Error)
	}
}

func todayRange() string {
	d := time.Now().In(time.FixedZone("BRT", -3*60*60))
	return "from=" + d.AddDate(0, 0, -1).Format("2006-01-02") + "&to=" + d.AddDate(0, 0, 1).Format("2006-01-02")
}

// Por POST, para a chave de cotação ser a que a API calcula.
func TestNegotiationReports_ASummaryThenItsPDFIsOneNegotiation(t *testing.T) {
	e := newTestEnv(t)
	w := e.newSellerWorld(t, "Quote Co", "quote-co", "7120")

	summary := uuid.NewString()
	e.postNegotiation(t, w.seller, negotiationBody(summary, func(b map[string]any) {
		b["format"], b["delivery"] = "summary", "copied"
		b["client_name"], b["farm_name"] = "", ""
		b["delivered_at"] = time.Now().Add(-2 * time.Minute).UTC().Format(time.RFC3339)
	}))
	pdf := uuid.NewString()
	e.postNegotiation(t, w.seller, negotiationBody(pdf, func(b map[string]any) {
		b["client_name"], b["farm_name"] = "Ana Lima", "Fazenda Sol"
		// O mesmo form em outra ordem de chaves: ainda a mesma cotação.
		b["items"].([]map[string]any)[0]["calculation"] = json.RawMessage(`{"result":{"b":2},"form":{"a":1}}`)
	}))

	r := todayRange()
	s := e.summary(t, w.owner, r)
	if s.Totals.Count != 1 || s.Totals.VolumeKg != 3750 || s.Totals.Clients == nil || *s.Totals.Clients != 1 {
		t.Fatalf("a summary and its PDF are one negotiation with the PDF's client, got %+v", s.Totals)
	}
	if bd := e.breakdown(t, w.owner, r+"&dimension=client"); len(bd.Rows) != 1 || bd.Rows[0].Label != "Ana Lima" || bd.Rows[0].Count != 1 {
		t.Fatalf("the quote is filed under the client its PDF named, got %+v", bd.Rows)
	}

	list := e.quoteList(t, w.owner, r)
	if list.TotalRows != 1 || len(list.Rows) != 1 {
		t.Fatalf("the list must show one row for the quote, got %+v", list)
	}
	row := list.Rows[0]
	if row.ID != summary || row.Sends != 2 || row.Format != "pdf" || row.Delivery != "shared" || row.ClientName != "Ana Lima" {
		t.Fatalf("the row is the first send, with 2 sends, the PDF's format, delivery and client, got %+v", row)
	}
	if row.LastDeliveredAt <= row.DeliveredAt {
		t.Fatalf("last_delivered_at must be the later send, got %q after %q", row.LastDeliveredAt, row.DeliveredAt)
	}

	type deliveryView struct {
		ID          string `json:"id"`
		Format      string `json:"format"`
		Delivery    string `json:"delivery"`
		DeliveredAt string `json:"delivered_at"`
	}
	for _, id := range []string{summary, pdf} {
		resp, body := e.doJSON(t, w.owner, http.MethodGet, reportBase+"/"+id, nil)
		if resp.StatusCode != http.StatusOK {
			t.Fatalf("detail %s: %d %s", id, resp.StatusCode, body.Error)
		}
		d := mustField[struct {
			ID         string         `json:"id"`
			ClientName string         `json:"client_name"`
			Format     string         `json:"format"`
			Sends      int64          `json:"sends"`
			Items      []any          `json:"items"`
			Deliveries []deliveryView `json:"deliveries"`
		}](t, body.Data)
		if d.ID != summary || d.Sends != 2 || d.Format != "pdf" || d.ClientName != "Ana Lima" || len(d.Items) != 1 {
			t.Fatalf("detail by %s must resolve to the quote, got %+v", id, d)
		}
		if len(d.Deliveries) != 2 || d.Deliveries[0].ID != summary || d.Deliveries[0].Format != "summary" ||
			d.Deliveries[0].Delivery != "copied" || d.Deliveries[1].ID != pdf || d.Deliveries[1].Format != "pdf" {
			t.Fatalf("deliveries must list both sends oldest first, got %+v", d.Deliveries)
		}
	}

	raw := e.getRaw(t, w.owner, reportBase+"/export?"+r)
	if lines := strings.Split(strings.TrimRight(raw.body, "\r\n"), "\r\n"); len(lines) != 2 ||
		!strings.Contains(lines[1], ";PDF;2;") {
		t.Fatalf("the export carries the quote once with its 2 sends, got:\n%s", raw.body)
	}
}

func TestNegotiationReports_AResendWithAnotherAreaIsANewNegotiation(t *testing.T) {
	e := newTestEnv(t)
	w := e.newSellerWorld(t, "Requote Co", "requote-co", "7121")
	e.postNegotiation(t, w.seller, negotiationBody(uuid.NewString(), nil))
	e.postNegotiation(t, w.seller, negotiationBody(uuid.NewString(), func(b map[string]any) {
		b["items"].([]map[string]any)[0]["area_ha"] = 20
	}))

	if s := e.summary(t, w.owner, todayRange()); s.Totals.Count != 2 {
		t.Fatalf("a changed area is another quote, got %+v", s.Totals)
	}
}

func TestNegotiationReports_AQuoteCountsInThePeriodOfItsFirstSend(t *testing.T) {
	e := newTestEnv(t)
	w := e.newSellerWorld(t, "Period Co", "period-co", "7122")
	key := uuid.NewString()
	e.seedNegotiation(t, seedNeg{partner: w.partner, brand: w.brand, format: "summary", delivery: "copied",
		deliveredAt: at("2026-09-28T15:00:00Z"), quoteKey: key})
	e.seedNegotiation(t, seedNeg{partner: w.partner, brand: w.brand, client: "Bruno",
		deliveredAt: at("2026-10-03T15:00:00Z"), quoteKey: key})

	if s := e.summary(t, w.owner, octRange); s.Totals.Count != 0 {
		t.Fatalf("a resend inside the period must not count a quote first sent before it, got %+v", s.Totals)
	}
	if l := e.quoteList(t, w.owner, octRange); l.TotalRows != 0 {
		t.Fatalf("nor list it, got %+v", l)
	}
	sept := e.summary(t, w.owner, "from=2026-09-01&to=2026-09-30")
	if sept.Totals.Count != 1 || sept.Totals.Clients == nil || *sept.Totals.Clients != 1 {
		t.Fatalf("it counts once in September, with the client its later send named, got %+v", sept.Totals)
	}
}

func TestNegotiationReports_AnonymizingOneSendClearsTheWholeQuote(t *testing.T) {
	e := newTestEnv(t)
	w := e.newSellerWorld(t, "Anon Quote Co", "anon-quote-co", "7123")
	key := uuid.NewString()
	first := e.seedNegotiation(t, seedNeg{partner: w.partner, brand: w.brand, client: "Carla", farm: "Sítio A",
		deliveredAt: at("2026-10-05T15:00:00Z"), quoteKey: key})
	e.seedNegotiation(t, seedNeg{partner: w.partner, brand: w.brand, client: "Carla", farm: "Sítio A",
		deliveredAt: at("2026-10-06T15:00:00Z"), quoteKey: key})

	if resp, body := e.doJSON(t, w.owner, http.MethodPost, reportBase+"/"+first+"/anonymize", nil); resp.StatusCode != http.StatusNoContent {
		t.Fatalf("anonymise: %d %s", resp.StatusCode, body.Error)
	}
	l := e.quoteList(t, w.owner, octRange)
	if len(l.Rows) != 1 || l.Rows[0].ClientName != "" {
		t.Fatalf("no send may resurface the name, got %+v", l.Rows)
	}
	if n := e.countRows(t, `SELECT count(*) FROM negotiations WHERE quote_key = $1 AND (client_name <> '' OR farm_name <> '' OR anonymized_at IS NULL)`, key); n != 0 {
		t.Fatalf("every send of the quote must be cleared and stamped, %d left", n)
	}
}

// O texto de um código pode ser reusado após renomear ou apagar; o id é o que separa dois vendedores.
func TestNegotiationReports_BreakdownByCodeKeepsASellerApartWhenTheTextIsReused(t *testing.T) {
	e := newTestEnv(t)
	a := e.newSellerWorld(t, "Alfa", "alfa", "8001")
	b := e.newSellerWorld(t, "Beta", "beta", "8002")

	e.seedNegotiation(t, seedNeg{partner: a.partner, brand: a.brand, deliveredAt: at("2026-10-10T15:00:00Z")})
	e.patchCode(t, a.owner, a.brand.CodeID, map[string]any{"code": "8009"})
	e.patchCode(t, b.owner, b.brand.CodeID, map[string]any{"code": "8001"})
	e.seedNegotiation(t, seedNeg{partner: b.partner, brand: b.brand, code: "8001", deliveredAt: at("2026-10-11T15:00:00Z")})

	got := e.breakdown(t, a.owner, octRange+"&dimension=code")
	if len(got.Rows) != 2 || got.TotalRows != 2 {
		t.Fatalf("two sellers must stay two rows, got %+v", got.Rows)
	}
	for _, r := range got.Rows {
		if r.Count != 1 {
			t.Fatalf("each seller has one quote, got %+v", got.Rows)
		}
	}
}

// O diálogo de confirmação conta cotações, então o número mostrado depois também deve contar.
func TestNegotiationReports_AnonymizeClientCountsQuotesNotSends(t *testing.T) {
	e := newTestEnv(t)
	w := e.newSellerWorld(t, "Anon Quote Co", "anon-quote-co", "7114")
	for _, send := range []struct{ format, delivery string }{{"summary", "copied"}, {"pdf", "shared"}, {"summary", "shared"}} {
		e.seedNegotiation(t, seedNeg{partner: w.partner, brand: w.brand, client: "Maria Souza", quoteKey: "one-quote",
			format: send.format, delivery: send.delivery, deliveredAt: at("2026-10-10T15:00:00Z")})
	}
	e.seedNegotiation(t, seedNeg{partner: w.partner, brand: w.brand, client: "maria souza", deliveredAt: at("2026-10-12T15:00:00Z")})

	resp, body := e.doJSON(t, w.owner, http.MethodPost, reportBase+"/anonymize?client=Maria%20Souza", nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("anonymise client: %d %s", resp.StatusCode, body.Error)
	}
	if got := mustField[struct {
		Count int64 `json:"count"`
	}](t, body.Data); got.Count != 2 {
		t.Fatalf("a quote sent three times plus one more quote is 2, got %d", got.Count)
	}
	if n := e.countRows(t, `SELECT count(*) FROM negotiations WHERE anonymized_at IS NOT NULL`); n != 4 {
		t.Fatalf("every send must still be anonymised, got %d", n)
	}
}

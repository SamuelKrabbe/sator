//go:build integration

package server

import (
	"context"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"strings"
	"testing"
	"time"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/usage"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

const dayFmt = "2006-01-02"

type usageSeed struct {
	pbID, brandID, partnerID string
	device                   string
	day                      time.Time
	city, state              string
	deviceType               string
}

// Os ids do próprio código, como o ping os gravaria.
func (w sellerWorld) use(device string, day time.Time, city, state string) usageSeed {
	return usageSeed{
		pbID: w.brand.CodeID, brandID: w.brand.ID, partnerID: w.partner.ID,
		device: device, day: day, city: city, state: state, deviceType: "mobile",
	}
}

func (s usageSeed) forCode(pbID string) usageSeed {
	s.pbID = pbID
	return s
}

func usageInsert(rows []usageSeed) (string, []any) {
	var sb strings.Builder
	sb.WriteString(`INSERT INTO usage_days (partner_brand_id, code, brand_id, partner_id, device_id, day,
		geo_city, geo_state, device_type) VALUES `)
	args := make([]any, 0, len(rows)*8)
	for i, r := range rows {
		if i > 0 {
			sb.WriteString(", ")
		}
		n := i * 8
		fmt.Fprintf(&sb, "($%d::uuid, (SELECT code FROM partner_brands WHERE id = $%d::uuid), $%d::uuid, $%d::uuid, $%d::uuid, $%d::date, $%d, $%d, $%d)",
			n+1, n+1, n+2, n+3, n+4, n+5, n+6, n+7, n+8)
		args = append(args, r.pbID, r.brandID, r.partnerID, r.device, r.day.Format(dayFmt), r.city, r.state, r.deviceType)
	}
	return sb.String(), args
}

// Uma única instrução, para o trigger rodar uma vez sobre o lote todo, como num backfill.
func (e *testEnv) seedUsage(t *testing.T, rows ...usageSeed) {
	t.Helper()
	q, args := usageInsert(rows)
	if _, err := e.pool.Exec(context.Background(), q, args...); err != nil {
		t.Fatalf("seeding usage: %v", err)
	}
}

// Para os testes de concorrência: as linhas precisam existir sem que nada as tenha consolidado.
func (e *testEnv) seedUsageSilently(t *testing.T, rows ...usageSeed) {
	t.Helper()
	ctx := context.Background()
	tx, err := e.pool.Begin(ctx)
	if err != nil {
		t.Fatalf("begin: %v", err)
	}
	defer tx.Rollback(ctx)
	if _, err := tx.Exec(ctx, `ALTER TABLE usage_days DISABLE TRIGGER trigger_rollup_and_prune_usage_days`); err != nil {
		t.Fatalf("disabling trigger: %v", err)
	}
	q, args := usageInsert(rows)
	if _, err := tx.Exec(ctx, q, args...); err != nil {
		t.Fatalf("seeding usage: %v", err)
	}
	if _, err := tx.Exec(ctx, `ALTER TABLE usage_days ENABLE TRIGGER trigger_rollup_and_prune_usage_days`); err != nil {
		t.Fatalf("enabling trigger: %v", err)
	}
	if err := tx.Commit(ctx); err != nil {
		t.Fatalf("commit: %v", err)
	}
}

func (e *testEnv) brtToday(t *testing.T) time.Time {
	t.Helper()
	var d time.Time
	if err := e.pool.QueryRow(context.Background(), `SELECT (NOW() AT TIME ZONE 'America/Sao_Paulo')::date`).Scan(&d); err != nil {
		t.Fatalf("reading today: %v", err)
	}
	return d
}

func daysAgo(today time.Time, n int) time.Time { return today.AddDate(0, 0, -n) }

func monthStart(today time.Time, monthsBack int) time.Time {
	return time.Date(today.Year(), today.Month()-time.Month(monthsBack), 1, 0, 0, 0, 0, time.UTC)
}

func monthEnd(today time.Time, monthsBack int) time.Time {
	return monthStart(today, monthsBack-1).AddDate(0, 0, -1)
}

func ds(d time.Time) string { return d.Format(dayFmt) }

type codeMonthRow struct {
	days int
	last string
}

func (e *testEnv) codeMonths(t *testing.T, month time.Time) map[string]codeMonthRow {
	t.Helper()
	rows, err := e.pool.Query(context.Background(),
		`SELECT code, days_active, last_day::text FROM usage_monthly_codes WHERE month = $1::date`, ds(month))
	if err != nil {
		t.Fatalf("reading rollup: %v", err)
	}
	defer rows.Close()
	out := map[string]codeMonthRow{}
	for rows.Next() {
		var code string
		var r codeMonthRow
		if err := rows.Scan(&code, &r.days, &r.last); err != nil {
			t.Fatalf("scan: %v", err)
		}
		out[code] = r
	}
	return out
}

func TestUsageRollup_FoldsAMonthThenPrunesItsRawRows(t *testing.T) {
	e := newTestEnv(t)
	a := e.newSellerWorld(t, "Alfa", "alfa", "8001")
	b := e.newSellerWorld(t, "Beta", "beta", "8002")
	today := e.brtToday(t)
	old := monthStart(today, 8)
	d := func(n int) time.Time { return old.AddDate(0, 0, n) }

	e.seedUsage(t,
		a.use(uuid.NewString(), d(1), "Sorriso", "MT"),
		a.use(uuid.NewString(), d(1), "Sorriso", "MT"),
		a.use(uuid.NewString(), d(1), "Lucas", "MT"),
		a.use(uuid.NewString(), d(4), "Sorriso", "MT"),
		b.use(uuid.NewString(), d(2), "Rio Verde", "GO"),
		a.use(uuid.NewString(), today, "Sorriso", "MT"),
	)

	months := e.codeMonths(t, old)
	if got := months["8001"]; got.days != 2 || got.last != ds(d(4)) {
		t.Fatalf("code 8001 should have 2 days, last %s; got %+v", ds(d(4)), got)
	}
	if got := months["8002"]; got.days != 1 {
		t.Fatalf("code 8002 should have 1 day; got %+v", got)
	}

	var sorriso, lucas, stateDays int
	err := e.pool.QueryRow(context.Background(), `
		SELECT
		  (SELECT days_active FROM usage_monthly_places WHERE code = '8001' AND month = $1::date AND geo_city = 'Sorriso'),
		  (SELECT days_active FROM usage_monthly_places WHERE code = '8001' AND month = $1::date AND geo_city = 'Lucas'),
		  (SELECT MAX(state_days_active) FROM usage_monthly_places WHERE code = '8001' AND month = $1::date AND geo_state = 'MT')`,
		ds(old)).Scan(&sorriso, &lucas, &stateDays)
	if err != nil {
		t.Fatalf("reading places: %v", err)
	}
	if sorriso != 2 || lucas != 1 || stateDays != 2 {
		t.Fatalf("per-city days 2 and 1 with 2 distinct days in the state; got %d, %d, %d", sorriso, lucas, stateDays)
	}

	if n := e.countRows(t, `SELECT count(*) FROM usage_days WHERE day < $1::date`, ds(today.AddDate(0, -6, 0))); n != 0 {
		t.Fatalf("raw rows past six months must be gone, %d left", n)
	}
	if n := e.countRows(t, `SELECT count(*) FROM usage_days`); n != 1 {
		t.Fatalf("only today's row should remain, got %d", n)
	}
	if n := e.countRows(t, `SELECT count(*) FROM usage_monthly_codes WHERE month = $1::date`, ds(monthStart(today, 0))); n != 0 {
		t.Fatalf("the running month must not be rolled up, got %d rows", n)
	}
}

func TestUsageRollup_RunningTheTriggerAgainDoesNotCountAMonthTwice(t *testing.T) {
	e := newTestEnv(t)
	a := e.newSellerWorld(t, "Alfa", "alfa", "8001")
	today := e.brtToday(t)
	// Recente o bastante para continuar bruto, então uma segunda consolidação acharia as linhas de novo.
	month := monthStart(today, 2)

	e.seedUsage(t, a.use(uuid.NewString(), month.AddDate(0, 0, 3), "Sorriso", "MT"), a.use(uuid.NewString(), today, "Sorriso", "MT"))
	e.seedUsage(t, a.use(uuid.NewString(), today, "Lucas", "MT"))
	e.seedUsage(t, a.use(uuid.NewString(), today, "Lucas", "MT"))

	if got := e.codeMonths(t, month)["8001"]; got.days != 1 {
		t.Fatalf("a month already folded must stay at 1 day, got %+v", got)
	}
	if n := e.countRows(t, `SELECT count(*) FROM usage_monthly_places WHERE month = $1::date`, ds(month)); n != 1 {
		t.Fatalf("expected one place row, got %d", n)
	}
}

func TestUsageRollup_PurgeKeepsTheCutoffDayAndDropsTheDayBefore(t *testing.T) {
	e := newTestEnv(t)
	a := e.newSellerWorld(t, "Alfa", "alfa", "8001")
	today := e.brtToday(t)
	cutoff := today.AddDate(0, -6, 0)

	e.seedUsage(t,
		a.use(uuid.NewString(), cutoff, "Sorriso", "MT"),
		a.use(uuid.NewString(), cutoff.AddDate(0, 0, -1), "Sorriso", "MT"),
		a.use(uuid.NewString(), today, "Sorriso", "MT"),
	)

	if n := e.countRows(t, `SELECT count(*) FROM usage_days WHERE day = $1::date`, ds(cutoff)); n != 1 {
		t.Fatalf("the cutoff day itself must stay, got %d", n)
	}
	if n := e.countRows(t, `SELECT count(*) FROM usage_days WHERE day = $1::date`, ds(cutoff.AddDate(0, 0, -1))); n != 0 {
		t.Fatalf("the day before the cutoff must go, got %d", n)
	}
}

// Duas transações disparando o trigger sobre o mesmo mês não consolidado: a segunda precisa
// esperar a primeira e então pular, ou o mês é contado duas vezes.
func TestUsageRollup_ConcurrentTransactionsFoldAMonthOnce(t *testing.T) {
	e := newTestEnv(t)
	a := e.newSellerWorld(t, "Alfa", "alfa", "8001")
	today := e.brtToday(t)
	old := monthStart(today, 8)
	e.seedUsageSilently(t,
		a.use(uuid.NewString(), old.AddDate(0, 0, 1), "Sorriso", "MT"),
		a.use(uuid.NewString(), old.AddDate(0, 0, 2), "Sorriso", "MT"),
	)

	ctx := context.Background()
	fire := func(tx pgx.Tx) error {
		q, args := usageInsert([]usageSeed{a.use(uuid.NewString(), today, "Sorriso", "MT")})
		_, err := tx.Exec(ctx, q, args...)
		return err
	}

	tx1, err := e.pool.Begin(ctx)
	if err != nil {
		t.Fatalf("begin 1: %v", err)
	}
	defer tx1.Rollback(ctx)
	if err := fire(tx1); err != nil {
		t.Fatalf("tx1 insert: %v", err)
	}

	tx2, err := e.pool.Begin(ctx)
	if err != nil {
		t.Fatalf("begin 2: %v", err)
	}
	defer tx2.Rollback(ctx)
	done := make(chan error, 1)
	go func() { done <- fire(tx2) }()

	select {
	case err := <-done:
		t.Fatalf("tx2 must wait for tx1's claim on the month, it returned %v", err)
	case <-time.After(500 * time.Millisecond):
	}

	if err := tx1.Commit(ctx); err != nil {
		t.Fatalf("tx1 commit: %v", err)
	}
	select {
	case err := <-done:
		if err != nil {
			t.Fatalf("tx2 insert: %v", err)
		}
	case <-time.After(5 * time.Second):
		t.Fatal("tx2 never resumed after tx1 committed")
	}
	if err := tx2.Commit(ctx); err != nil {
		t.Fatalf("tx2 commit: %v", err)
	}

	if got := e.codeMonths(t, old)["8001"]; got.days != 2 {
		t.Fatalf("the month must be counted once (2 days), got %+v", got)
	}
	if n := e.countRows(t, `SELECT count(*) FROM usage_rollup_months`); n != 1 {
		t.Fatalf("expected one claim, got %d", n)
	}
	if n := e.countRows(t, `SELECT count(*) FROM usage_days WHERE day < $1::date`, ds(today.AddDate(0, -6, 0))); n != 0 {
		t.Fatalf("old raw rows must be pruned, %d left", n)
	}
}

// Quem reivindicou primeiro aborta: a reivindicação e a consolidação somem junto, então a
// transação em espera assume em vez de pular, e o purge precisa achar as linhas ainda lá.
func TestUsageRollup_ASecondTransactionTakesOverWhenTheFirstAborts(t *testing.T) {
	e := newTestEnv(t)
	a := e.newSellerWorld(t, "Alfa", "alfa", "8001")
	today := e.brtToday(t)
	old := monthStart(today, 8)
	e.seedUsageSilently(t,
		a.use(uuid.NewString(), old.AddDate(0, 0, 1), "Sorriso", "MT"),
		a.use(uuid.NewString(), old.AddDate(0, 0, 2), "Sorriso", "MT"),
	)

	ctx := context.Background()
	fire := func(tx pgx.Tx) error {
		q, args := usageInsert([]usageSeed{a.use(uuid.NewString(), today, "Sorriso", "MT")})
		_, err := tx.Exec(ctx, q, args...)
		return err
	}
	tx1, err := e.pool.Begin(ctx)
	if err != nil {
		t.Fatalf("begin 1: %v", err)
	}
	defer tx1.Rollback(ctx)
	if err := fire(tx1); err != nil {
		t.Fatalf("tx1 insert: %v", err)
	}
	tx2, err := e.pool.Begin(ctx)
	if err != nil {
		t.Fatalf("begin 2: %v", err)
	}
	defer tx2.Rollback(ctx)
	done := make(chan error, 1)
	go func() { done <- fire(tx2) }()

	select {
	case err := <-done:
		t.Fatalf("tx2 must wait, it returned %v", err)
	case <-time.After(500 * time.Millisecond):
	}
	if err := tx1.Rollback(ctx); err != nil {
		t.Fatalf("tx1 rollback: %v", err)
	}
	select {
	case err := <-done:
		if err != nil {
			t.Fatalf("tx2 insert: %v", err)
		}
	case <-time.After(5 * time.Second):
		t.Fatal("tx2 never resumed after tx1 aborted")
	}
	if err := tx2.Commit(ctx); err != nil {
		t.Fatalf("tx2 commit: %v", err)
	}

	if got := e.codeMonths(t, old)["8001"]; got.days != 2 {
		t.Fatalf("tx2 must have folded the month (2 days), got %+v", got)
	}
	if n := e.countRows(t, `SELECT count(*) FROM usage_rollup_months`); n != 1 {
		t.Fatalf("expected one claim, got %d", n)
	}
}

// Apagar um código não pode levar o uso junto: meses abertos ainda consolidam sob o código,
// e a janela bruta ainda o reporta.
func TestUsageRollup_ADeletedCodeKeepsItsUsage(t *testing.T) {
	e := newTestEnv(t)
	a := e.newSellerWorld(t, "Alfa", "alfa", "8001")
	b := e.newSellerWorld(t, "Beta", "beta", "8002")
	today := e.brtToday(t)
	old := monthStart(today, 8)
	yesterday := daysAgo(today, 1)
	e.seedUsageSilently(t,
		a.use(uuid.NewString(), old.AddDate(0, 0, 1), "Sorriso", "MT"),
		a.use(uuid.NewString(), old.AddDate(0, 0, 2), "Lucas", "MT"),
		a.use(uuid.NewString(), yesterday, "Sorriso", "MT"),
	)
	if _, err := e.pool.Exec(context.Background(), `DELETE FROM partner_brands WHERE id = $1`, a.brand.CodeID); err != nil {
		t.Fatalf("deleting the code: %v", err)
	}
	e.seedUsage(t, b.use(uuid.NewString(), today, "Rio Verde", "GO"))

	if got := e.codeMonths(t, old)["8001"]; got.days != 2 {
		t.Fatalf("the deleted code's open month must fold with 2 days, got %+v", got)
	}
	var places, stateDays int
	if err := e.pool.QueryRow(context.Background(), `
		SELECT count(*), MAX(state_days_active) FROM usage_monthly_places WHERE code = '8001' AND month = $1::date`,
		ds(old)).Scan(&places, &stateDays); err != nil {
		t.Fatalf("reading places: %v", err)
	}
	if places != 2 || stateDays != 2 {
		t.Fatalf("expected two city rows with 2 days in the state, got %d rows and %d days", places, stateDays)
	}

	r := rng(yesterday, yesterday)
	s := e.usageSummary(t, b.owner, r)
	wantInt(t, "deleted code's active codes", s.Totals.ActiveCodes, 1)
	wantInt(t, "deleted code's days", s.Totals.DaysOfUse, 1)
	byCode := e.usageBreakdown(t, b.owner, r+"&dimension=code")
	if len(byCode.Rows) != 1 || !strings.HasPrefix(byCode.Rows[0].Label, "8001") {
		t.Fatalf("the deleted code must still be listed under its code, got %+v", byCode.Rows)
	}
}

// Um código renomeado e depois apagado precisa continuar um código, não uma chave por nome.
func TestUsageRollup_ARenamedThenDeletedCodeStaysOneCode(t *testing.T) {
	e := newTestEnv(t)
	a := e.newSellerWorld(t, "Alfa", "alfa", "8001")
	b := e.newSellerWorld(t, "Beta", "beta", "8002")
	today := e.brtToday(t)
	old := monthStart(today, 8)
	ctx := context.Background()

	e.seedUsage(t, a.use(uuid.NewString(), old.AddDate(0, 0, 1), "Sorriso", "MT"), a.use(uuid.NewString(), daysAgo(today, 2), "Sorriso", "MT"))
	if _, err := e.pool.Exec(ctx, `UPDATE partner_brands SET code = '8009' WHERE id = $1`, a.brand.CodeID); err != nil {
		t.Fatalf("renaming the code: %v", err)
	}
	e.seedUsage(t, a.use(uuid.NewString(), daysAgo(today, 1), "Sorriso", "MT"))
	if _, err := e.pool.Exec(ctx, `DELETE FROM partner_brands WHERE id = $1`, a.brand.CodeID); err != nil {
		t.Fatalf("deleting the code: %v", err)
	}
	e.seedUsage(t, b.use(uuid.NewString(), today, "Rio Verde", "GO"))

	for _, table := range []string{"usage_days", "usage_monthly_codes", "usage_monthly_places"} {
		if n := e.countRows(t, `SELECT count(*) FROM `+table+` WHERE code <> '8009' AND code <> '8002'`); n != 0 {
			t.Fatalf("%s still holds %d row(s) under the old code", table, n)
		}
	}
	s := e.usageSummary(t, b.owner, rng(monthStart(today, 8), daysAgo(today, 1)))
	wantInt(t, "one code across the rename", s.Totals.ActiveCodes, 1)
}

// Um ping gravado pouco antes da meia-noite de Brasília pode commitar depois da virada do mês,
// então o mês dele só é reivindicado um dia depois.
func TestUsageRollup_AMonthIsClaimableOnlyFromTheSecondOfTheNext(t *testing.T) {
	e := newTestEnv(t)
	for at, want := range map[string]string{
		"2026-10-31 23:59:59-03": "2026-10-01",
		"2026-11-01 00:30:00-03": "2026-10-01",
		"2026-11-01 23:59:59-03": "2026-10-01",
		"2026-11-02 00:00:00-03": "2026-11-01",
		"2026-11-02 02:30:00Z":   "2026-10-01",
	} {
		var got time.Time
		if err := e.pool.QueryRow(context.Background(), `SELECT usage_claim_horizon($1::timestamptz)`, at).Scan(&got); err != nil {
			t.Fatalf("horizon at %s: %v", at, err)
		}
		if ds(got) != want {
			t.Fatalf("at %s the horizon must be %s, got %s", at, want, ds(got))
		}
	}
}

func TestUsage_NoIPAndNoDeviceInTheRollups(t *testing.T) {
	e := newTestEnv(t)
	if n := e.countRows(t, `
		SELECT count(*) FROM information_schema.columns
		WHERE table_name = 'usage_days' AND column_name ILIKE '%ip%'
		  AND column_name NOT ILIKE '%ship%' AND column_name NOT ILIKE '%description%'`); n != 0 {
		t.Fatalf("usage_days must hold no IP, found %d candidate columns", n)
	}
	if n := e.countRows(t, `
		SELECT count(*) FROM information_schema.columns
		WHERE table_name IN ('usage_monthly_codes', 'usage_monthly_places') AND column_name ILIKE '%device%'`); n != 0 {
		t.Fatalf("the rollups must identify no device, found %d columns", n)
	}
}

func (e *testEnv) pingUsage(t *testing.T, c *http.Client, body any) (*http.Response, apiResponse) {
	t.Helper()
	return e.doJSON(t, c, http.MethodPost, "/usage/ping", body)
}

func TestUsagePing_OneRowPerDevicePerDay(t *testing.T) {
	e := newTestEnv(t)
	w := e.newSellerWorld(t, "Alfa", "alfa", "8001")
	d1, d2 := uuid.NewString(), uuid.NewString()

	for _, dev := range []string{d1, d1, d2} {
		resp, body := e.pingUsage(t, w.seller, map[string]string{"device_id": dev})
		if resp.StatusCode != http.StatusNoContent {
			t.Fatalf("ping: expected 204, got %d %s", resp.StatusCode, body.Error)
		}
	}
	if n := e.countRows(t, `SELECT count(*) FROM usage_days`); n != 2 {
		t.Fatalf("two devices in a day must be two rows, got %d", n)
	}
	var day time.Time
	var brandID, partnerID string
	if err := e.pool.QueryRow(context.Background(),
		`SELECT day, brand_id::text, partner_id::text FROM usage_days LIMIT 1`).Scan(&day, &brandID, &partnerID); err != nil {
		t.Fatalf("reading row: %v", err)
	}
	if !day.Equal(e.brtToday(t)) {
		t.Fatalf("the day must be the Brasilia date %s, got %s", ds(e.brtToday(t)), ds(day))
	}
	if brandID != w.brand.ID || partnerID != w.partner.ID {
		t.Fatalf("the row must carry the code's own brand and partner")
	}
}

func TestUsagePing_RejectsABadDeviceID(t *testing.T) {
	e := newTestEnv(t)
	w := e.newSellerWorld(t, "Alfa", "alfa", "8001")

	for name, body := range map[string]any{
		"missing":  map[string]string{},
		"not uuid": map[string]string{"device_id": "abc"},
		"nil uuid": map[string]string{"device_id": uuid.Nil.String()},
	} {
		resp, got := e.pingUsage(t, w.seller, body)
		if resp.StatusCode != http.StatusBadRequest || got.Code != "invalid_usage_ping" {
			t.Fatalf("%s: expected 400 invalid_usage_ping, got %d %q", name, resp.StatusCode, got.Code)
		}
	}
	if n := e.countRows(t, `SELECT count(*) FROM usage_days`); n != 0 {
		t.Fatalf("a refused ping must not insert, got %d", n)
	}
}

func TestUsagePing_OnlyABrandSessionMayPing(t *testing.T) {
	e := newTestEnv(t)
	body := map[string]string{"device_id": uuid.NewString()}

	resp, _ := e.pingUsage(t, e.loginOwner(t), body)
	if resp.StatusCode != http.StatusUnauthorized && resp.StatusCode != http.StatusForbidden {
		t.Fatalf("a staff session must be refused, got %d", resp.StatusCode)
	}
	resp, _ = e.pingUsage(t, e.newClient(t), body)
	if resp.StatusCode != http.StatusUnauthorized {
		t.Fatalf("an anonymous caller must get 401, got %d", resp.StatusCode)
	}
}

type fakeGeo struct {
	city, state, country string
	err                  error
}

func (f fakeGeo) Lookup(string) (string, string, string, error) {
	return f.city, f.state, f.country, f.err
}

func TestUsagePing_StoresGeoAndSurvivesALookupFailure(t *testing.T) {
	e := newTestEnv(t)
	w := e.newSellerWorld(t, "Alfa", "alfa", "8001")
	ctx := context.Background()
	logger := slog.New(slog.NewTextHandler(io.Discard, nil))
	pb := uuid.MustParse(w.brand.CodeID)
	const ua = "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36"

	ok := usage.NewService(sqlc.New(e.pool), fakeGeo{city: "Sorriso", state: "MT", country: "BR"}, logger)
	if err := ok.Ping(ctx, pb, uuid.New(), "203.0.113.9", ua); err != nil {
		t.Fatalf("ping: %v", err)
	}
	broken := usage.NewService(sqlc.New(e.pool), fakeGeo{err: fmt.Errorf("no database")}, logger)
	if err := broken.Ping(ctx, pb, uuid.New(), "203.0.113.9", ua); err != nil {
		t.Fatalf("a failed lookup must not fail the ping: %v", err)
	}

	var city, state, os, kind string
	err := e.pool.QueryRow(ctx, `SELECT geo_city, geo_state, os, device_type FROM usage_days WHERE geo_city <> ''`).Scan(&city, &state, &os, &kind)
	if err != nil {
		t.Fatalf("reading the located row: %v", err)
	}
	if city != "Sorriso" || state != "MT" || os != "Android" || kind != "mobile" {
		t.Fatalf("unexpected row: %s %s %s %s", city, state, os, kind)
	}
	if n := e.countRows(t, `SELECT count(*) FROM usage_days WHERE geo_city = '' AND geo_state = '' AND geo_country = ''`); n != 1 {
		t.Fatalf("the failed lookup must store an empty location, got %d rows", n)
	}
}

func TestUsagePing_ACodeThatIsGoneIs404(t *testing.T) {
	e := newTestEnv(t)
	logger := slog.New(slog.NewTextHandler(io.Discard, nil))
	svc := usage.NewService(sqlc.New(e.pool), fakeGeo{}, logger)
	if err := svc.Ping(context.Background(), uuid.New(), uuid.New(), "", ""); err == nil {
		t.Fatal("a ping for an unknown code must fail, not insert nothing silently")
	}
	if n := e.countRows(t, `SELECT count(*) FROM usage_days`); n != 0 {
		t.Fatalf("expected no rows, got %d", n)
	}
}

type usageTotalsView struct {
	ActiveCodes   int64  `json:"active_codes"`
	ActiveDevices *int64 `json:"active_devices"`
	DaysOfUse     int64  `json:"days_of_use"`
	PDFsSent      int64  `json:"pdfs_sent"`
	SummariesSent int64  `json:"summaries_sent"`
}

type usageBucketView struct {
	Date          string `json:"date"`
	ActiveCodes   int64  `json:"active_codes"`
	ActiveDevices *int64 `json:"active_devices"`
	DaysOfUse     int64  `json:"days_of_use"`
}

type usageSummaryView struct {
	Totals        usageTotalsView   `json:"totals"`
	CompareTotals usageTotalsView   `json:"compare_totals"`
	Series        []usageBucketView `json:"series"`
	CompareSeries []usageBucketView `json:"compare_series"`
	Granularity   string            `json:"granularity"`
	Rollup        bool              `json:"rollup"`
	CompareRollup bool              `json:"compare_rollup"`
}

type usageRowView struct {
	Key         string `json:"key"`
	Label       string `json:"label"`
	State       string `json:"state"`
	ActiveCodes int64  `json:"active_codes"`
	Devices     *int64 `json:"devices"`
	DaysOfUse   int64  `json:"days_of_use"`
	Compare     *struct {
		ActiveCodes int64  `json:"active_codes"`
		Devices     *int64 `json:"devices"`
		DaysOfUse   int64  `json:"days_of_use"`
	} `json:"compare"`
}

type usageBreakdownView struct {
	Rows      []usageRowView `json:"rows"`
	TotalRows int64          `json:"total_rows"`
}

type inactiveView struct {
	Rows []struct {
		ID       string  `json:"id"`
		Code     string  `json:"code"`
		LastSeen *string `json:"last_seen"`
	} `json:"rows"`
}

const usageBase = "/reports/usage"

func (e *testEnv) usageSummary(t *testing.T, c *http.Client, qs string) usageSummaryView {
	t.Helper()
	resp, body := e.doJSON(t, c, http.MethodGet, usageBase+"/summary?"+qs, nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("summary %s: %d %s", qs, resp.StatusCode, body.Error)
	}
	return mustField[usageSummaryView](t, body.Data)
}

func (e *testEnv) usageBreakdown(t *testing.T, c *http.Client, qs string) usageBreakdownView {
	t.Helper()
	resp, body := e.doJSON(t, c, http.MethodGet, usageBase+"/breakdown?"+qs, nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("breakdown %s: %d %s", qs, resp.StatusCode, body.Error)
	}
	return mustField[usageBreakdownView](t, body.Data)
}

func (e *testEnv) usageInactive(t *testing.T, c *http.Client, qs string) inactiveView {
	t.Helper()
	resp, body := e.doJSON(t, c, http.MethodGet, usageBase+"/inactive?"+qs, nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("inactive %s: %d %s", qs, resp.StatusCode, body.Error)
	}
	return mustField[inactiveView](t, body.Data)
}

func rng(from, to time.Time) string { return "from=" + ds(from) + "&to=" + ds(to) }

func wantInt(t *testing.T, what string, got int64, want int64) {
	t.Helper()
	if got != want {
		t.Fatalf("%s: want %d, got %d", what, want, got)
	}
}

func wantDevices(t *testing.T, what string, got *int64, want int64) {
	t.Helper()
	if got == nil {
		t.Fatalf("%s: want %d, got null", what, want)
	}
	wantInt(t, what, *got, want)
}

// Dois vendedores em dois estados e dois dias, com PDFs enviados por um deles.
func (e *testEnv) rawUsageWorld(t *testing.T) (a, b sellerWorld, today time.Time) {
	t.Helper()
	a = e.newSellerWorld(t, "Alfa", "alfa", "8001")
	b = e.newSellerWorld(t, "Beta", "beta", "8002")
	today = e.brtToday(t)
	d1, d2 := daysAgo(today, 1), daysAgo(today, 2)
	dev1, dev2, dev3 := uuid.NewString(), uuid.NewString(), uuid.NewString()

	e.seedUsage(t,
		a.use(dev1, d1, "Sorriso", "MT"),
		a.use(dev2, d1, "Sorriso", "MT"),
		a.use(dev1, d2, "Lucas", "MT"),
		b.use(dev3, d1, "Rio Verde", "GO"),
	)
	at := func(d time.Time) time.Time { return d.Add(15 * time.Hour) }
	e.seedNegotiation(t, seedNeg{partner: a.partner, brand: a.brand, state: "MT", deliveredAt: at(d1)})
	e.seedNegotiation(t, seedNeg{partner: a.partner, brand: a.brand, state: "MT", deliveredAt: at(d2)})
	e.seedNegotiation(t, seedNeg{partner: b.partner, brand: b.brand, state: "GO", deliveredAt: at(d1)})
	e.seedNegotiation(t, seedNeg{partner: a.partner, brand: a.brand, state: "MT", deliveredAt: at(daysAgo(today, 20))})
	return a, b, today
}

func TestUsageReports_SummaryCountsCodesDevicesDaysAndPDFs(t *testing.T) {
	e := newTestEnv(t)
	a, b, today := e.rawUsageWorld(t)
	owner := a.owner
	r := rng(daysAgo(today, 2), daysAgo(today, 1))

	s := e.usageSummary(t, owner, r)
	wantInt(t, "active codes", s.Totals.ActiveCodes, 2)
	wantDevices(t, "active devices", s.Totals.ActiveDevices, 3)
	wantInt(t, "days of use", s.Totals.DaysOfUse, 3)
	wantInt(t, "pdfs sent", s.Totals.PDFsSent, 3)
	if s.Rollup || s.Granularity != "day" || len(s.Series) != 2 {
		t.Fatalf("a recent range is raw, daily, two buckets; got rollup=%v %s %d", s.Rollup, s.Granularity, len(s.Series))
	}
	wantInt(t, "older bucket codes", s.Series[0].ActiveCodes, 1)
	wantDevices(t, "older bucket devices", s.Series[0].ActiveDevices, 1)
	wantInt(t, "newer bucket codes", s.Series[1].ActiveCodes, 2)
	wantDevices(t, "newer bucket devices", s.Series[1].ActiveDevices, 3)

	byBrand := e.usageSummary(t, owner, r+"&brand_id="+b.brand.ID)
	wantInt(t, "brand-filtered codes", byBrand.Totals.ActiveCodes, 1)
	wantInt(t, "brand-filtered pdfs", byBrand.Totals.PDFsSent, 1)

	byState := e.usageSummary(t, owner, r+"&state=MT")
	wantInt(t, "state-filtered codes", byState.Totals.ActiveCodes, 1)
	wantInt(t, "state-filtered days", byState.Totals.DaysOfUse, 2)
	wantInt(t, "state-filtered pdfs", byState.Totals.PDFsSent, 2)
}

func TestUsageReports_SummaryTotalsSplitPDFsFromSummaries(t *testing.T) {
	e := newTestEnv(t)
	a, b, today := e.rawUsageWorld(t)
	d1 := daysAgo(today, 1)
	at := d1.Add(15 * time.Hour)
	e.seedNegotiation(t, seedNeg{partner: a.partner, brand: a.brand, state: "MT", format: "summary", delivery: "copied", deliveredAt: at})
	e.seedNegotiation(t, seedNeg{partner: b.partner, brand: b.brand, state: "GO", format: "summary", delivery: "shared", deliveredAt: at})
	e.seedNegotiation(t, seedNeg{partner: b.partner, brand: b.brand, state: "GO", format: "summary", delivery: "shared", deliveredAt: at})
	r := rng(daysAgo(today, 2), d1)

	s := e.usageSummary(t, a.owner, r)
	wantInt(t, "pdfs sent", s.Totals.PDFsSent, 3)
	wantInt(t, "summaries sent", s.Totals.SummariesSent, 3)

	byBrand := e.usageSummary(t, a.owner, r+"&brand_id="+b.brand.ID)
	wantInt(t, "brand-filtered pdfs", byBrand.Totals.PDFsSent, 1)
	wantInt(t, "brand-filtered summaries", byBrand.Totals.SummariesSent, 2)
}

// Uso conta atos de envio, então dois envios de uma cotação contam dois, embora o
// relatório de negociações os conte uma vez.
func TestUsageReports_EverySendOfAQuoteCounts(t *testing.T) {
	e := newTestEnv(t)
	w := e.newSellerWorld(t, "Sends Co", "sends-co", "8003")
	at := daysAgo(e.brtToday(t), 1).Add(15 * time.Hour)
	key := uuid.NewString()
	e.seedNegotiation(t, seedNeg{partner: w.partner, brand: w.brand, format: "summary", delivery: "copied", deliveredAt: at, quoteKey: key})
	e.seedNegotiation(t, seedNeg{partner: w.partner, brand: w.brand, deliveredAt: at.Add(time.Hour), quoteKey: key})
	e.seedNegotiation(t, seedNeg{partner: w.partner, brand: w.brand, deliveredAt: at.Add(2 * time.Hour), quoteKey: key})
	r := rng(at, at)

	s := e.usageSummary(t, w.owner, r)
	wantInt(t, "pdfs sent", s.Totals.PDFsSent, 2)
	wantInt(t, "summaries sent", s.Totals.SummariesSent, 1)
	wantInt(t, "negotiations", e.summary(t, w.owner, r).Totals.Count, 1)
}

func TestUsageReports_SummaryCompareAndEmptyDaysAreZeroFilled(t *testing.T) {
	e := newTestEnv(t)
	a, _, today := e.rawUsageWorld(t)
	cmp := "&compare_from=" + ds(daysAgo(today, 4)) + "&compare_to=" + ds(daysAgo(today, 3))

	s := e.usageSummary(t, a.owner, rng(daysAgo(today, 2), daysAgo(today, 1))+cmp)
	wantInt(t, "compare codes", s.CompareTotals.ActiveCodes, 0)
	if len(s.CompareSeries) != 2 {
		t.Fatalf("a comparison with no use is still two zero buckets, got %d", len(s.CompareSeries))
	}
	wantDevices(t, "empty bucket devices", s.CompareSeries[0].ActiveDevices, 0)
}

func TestUsageReports_BreakdownByCodeStateCityAndDeviceType(t *testing.T) {
	e := newTestEnv(t)
	a, b, today := e.rawUsageWorld(t)
	r := rng(daysAgo(today, 2), daysAgo(today, 1))

	byCode := e.usageBreakdown(t, a.owner, r+"&dimension=code")
	if byCode.TotalRows != 2 || len(byCode.Rows) != 2 {
		t.Fatalf("two codes expected, got %+v", byCode)
	}
	if byCode.Rows[0].Key != a.brand.CodeID || byCode.Rows[0].DaysOfUse != 2 {
		t.Fatalf("code 8001 (2 days) must lead the default sort, got %+v", byCode.Rows[0])
	}
	wantDevices(t, "code devices", byCode.Rows[0].Devices, 2)
	if !strings.HasPrefix(byCode.Rows[0].Label, "8001") {
		t.Fatalf("a code label starts with the code, got %q", byCode.Rows[0].Label)
	}

	byState := e.usageBreakdown(t, a.owner, r+"&dimension=state")
	if len(byState.Rows) != 2 || byState.Rows[0].Key != "MT" || byState.Rows[0].DaysOfUse != 2 {
		t.Fatalf("MT must lead with 2 days, got %+v", byState.Rows)
	}

	byCity := e.usageBreakdown(t, a.owner, r+"&dimension=city")
	if len(byCity.Rows) != 3 {
		t.Fatalf("three cities expected, got %+v", byCity.Rows)
	}
	for _, row := range byCity.Rows {
		if row.Label == "Sorriso" && (row.State != "MT" || row.DaysOfUse != 1) {
			t.Fatalf("Sorriso is one day in MT, got %+v", row)
		}
	}

	byType := e.usageBreakdown(t, a.owner, r+"&dimension=device_type")
	if len(byType.Rows) != 1 || byType.Rows[0].Key != "mobile" {
		t.Fatalf("one device type expected, got %+v", byType.Rows)
	}
	wantDevices(t, "mobile devices", byType.Rows[0].Devices, 3)

	byBrand := e.usageBreakdown(t, a.owner, r+"&dimension=brand&sort=active_codes")
	if len(byBrand.Rows) != 2 {
		t.Fatalf("two brands expected, got %+v", byBrand.Rows)
	}
	_ = b
}

func TestUsageReports_BreakdownCarriesTheComparison(t *testing.T) {
	e := newTestEnv(t)
	a, _, today := e.rawUsageWorld(t)

	got := e.usageBreakdown(t, a.owner,
		rng(daysAgo(today, 1), daysAgo(today, 1))+"&compare_from="+ds(daysAgo(today, 2))+"&compare_to="+ds(daysAgo(today, 2))+"&dimension=code")
	var row *usageRowView
	for i := range got.Rows {
		if got.Rows[i].Key == a.brand.CodeID {
			row = &got.Rows[i]
		}
	}
	if row == nil || row.Compare == nil {
		t.Fatalf("code 8001 must carry a comparison, got %+v", got.Rows)
	}
	wantInt(t, "compare days", row.Compare.DaysOfUse, 1)
	wantDevices(t, "compare devices", row.Compare.Devices, 1)
}

// Além de seis meses só as consolidações respondem, e elas não guardam aparelho.
func TestUsageReports_RollupEraHasNoDevicesAndMonthlyBuckets(t *testing.T) {
	e := newTestEnv(t)
	a := e.newSellerWorld(t, "Alfa", "alfa", "8001")
	b := e.newSellerWorld(t, "Beta", "beta", "8002")
	today := e.brtToday(t)
	old := monthStart(today, 8)
	d := func(n int) time.Time { return old.AddDate(0, 0, n) }

	e.seedUsage(t,
		a.use(uuid.NewString(), d(1), "Sorriso", "MT"),
		a.use(uuid.NewString(), d(1), "Lucas", "MT"),
		a.use(uuid.NewString(), d(4), "Sorriso", "MT"),
		b.use(uuid.NewString(), d(2), "Rio Verde", "GO"),
		a.use(uuid.NewString(), daysAgo(today, 1), "Sorriso", "MT"),
	)
	oldRange := rng(old, monthEnd(today, 8))

	s := e.usageSummary(t, a.owner, oldRange)
	if !s.Rollup || s.Granularity != "month" {
		t.Fatalf("an old range answers from the rollups by month; got rollup=%v %s", s.Rollup, s.Granularity)
	}
	if s.Totals.ActiveDevices != nil {
		t.Fatalf("devices must be null in the rollup era, got %d", *s.Totals.ActiveDevices)
	}
	wantInt(t, "codes", s.Totals.ActiveCodes, 2)
	wantInt(t, "days of use", s.Totals.DaysOfUse, 3)
	if len(s.Series) != 1 || s.Series[0].Date != ds(old) || s.Series[0].ActiveDevices != nil {
		t.Fatalf("one monthly bucket without devices expected, got %+v", s.Series)
	}

	spanning := e.usageSummary(t, a.owner, rng(old, daysAgo(today, 1)))
	if !spanning.Rollup || spanning.Totals.ActiveDevices != nil {
		t.Fatalf("a range that reaches the rollups hides devices; got %+v", spanning.Totals)
	}
	wantInt(t, "spanning days", spanning.Totals.DaysOfUse, 4)

	recent := e.usageSummary(t, a.owner, rng(daysAgo(today, 3), daysAgo(today, 1)))
	if recent.Rollup {
		t.Fatalf("a recent range is not a rollup")
	}
	wantDevices(t, "recent devices", recent.Totals.ActiveDevices, 1)

	cmp := e.usageSummary(t, a.owner, rng(daysAgo(today, 3), daysAgo(today, 1))+"&compare_from="+ds(old)+"&compare_to="+ds(monthEnd(today, 8)))
	if !cmp.CompareRollup || cmp.CompareTotals.ActiveDevices != nil {
		t.Fatalf("an old comparison is flagged and has no devices; got %+v", cmp.CompareTotals)
	}
	wantInt(t, "compare days", cmp.CompareTotals.DaysOfUse, 3)

	byState := e.usageBreakdown(t, a.owner, oldRange+"&dimension=state")
	if len(byState.Rows) != 2 || byState.Rows[0].Key != "MT" || byState.Rows[0].DaysOfUse != 2 {
		t.Fatalf("MT must be 2 days (not the sum of its cities), got %+v", byState.Rows)
	}
	if byState.Rows[0].Devices != nil {
		t.Fatalf("rollup rows have no devices")
	}
	byCity := e.usageBreakdown(t, a.owner, oldRange+"&dimension=city")
	if len(byCity.Rows) != 3 {
		t.Fatalf("three cities expected, got %+v", byCity.Rows)
	}
	byCode := e.usageBreakdown(t, a.owner, oldRange+"&dimension=code")
	if len(byCode.Rows) != 2 || byCode.Rows[0].DaysOfUse != 2 {
		t.Fatalf("code 8001 leads with 2 days, got %+v", byCode.Rows)
	}
	stateFiltered := e.usageSummary(t, a.owner, oldRange+"&state=GO")
	wantInt(t, "GO codes", stateFiltered.Totals.ActiveCodes, 1)
	wantInt(t, "GO days", stateFiltered.Totals.DaysOfUse, 1)

	for _, dim := range []string{"device_type", "os"} {
		resp, body := e.doJSON(t, a.owner, http.MethodGet, usageBase+"/breakdown?"+oldRange+"&dimension="+dim, nil)
		if resp.StatusCode != http.StatusBadRequest || body.Code != "invalid_report_query" {
			t.Fatalf("%s past six months: expected 400 invalid_report_query, got %d %q", dim, resp.StatusCode, body.Code)
		}
	}
}

func TestUsageReports_InactiveListsActiveSellersWithNoUseInTheRange(t *testing.T) {
	e := newTestEnv(t)
	a := e.newSellerWorld(t, "Alfa", "alfa", "8001")
	b := e.newSellerWorld(t, "Beta", "beta", "8002")
	c := e.newSellerWorld(t, "Gama", "gama", "8003")
	g := e.newSellerWorld(t, "Delta", "delta", "8004")
	today := e.brtToday(t)
	old := monthStart(today, 8)

	// 8001 usou o app esta semana; 8002 só há muito tempo; 8003 nunca; o parceiro de 8004 está inativo.
	e.seedUsage(t,
		a.use(uuid.NewString(), daysAgo(today, 1), "Sorriso", "MT"),
		b.use(uuid.NewString(), old.AddDate(0, 0, 3), "Rio Verde", "GO"),
	)
	e.setPartnerActive(t, g.owner, g.partner.ID, false)
	_ = c

	week := e.usageInactive(t, a.owner, rng(daysAgo(today, 7), today))
	got := map[string]*string{}
	for _, r := range week.Rows {
		got[r.Code] = r.LastSeen
	}
	if len(got) != 2 {
		t.Fatalf("8002 and 8003 are inactive; got %v", got)
	}
	if got["8002"] == nil || got["8003"] != nil {
		t.Fatalf("8002 was seen long ago, 8003 never; got %v", got)
	}

	whole := e.usageInactive(t, a.owner, rng(old, today))
	if len(whole.Rows) != 1 || whole.Rows[0].Code != "8003" {
		t.Fatalf("over the whole span only 8003 never opened the app; got %+v", whole.Rows)
	}
}

func TestUsageReports_InactiveIgnoresCodesCreatedAfterTheRange(t *testing.T) {
	e := newTestEnv(t)
	e.newSellerWorld(t, "Alfa", "alfa", "8001")
	today := e.brtToday(t)

	got := e.usageInactive(t, e.loginOwner(t), rng(daysAgo(today, 30), daysAgo(today, 20)))
	if len(got.Rows) != 0 {
		t.Fatalf("a code created after the range had no chance to be used; got %+v", got.Rows)
	}
}

func TestUsageReports_GuardsAndValidation(t *testing.T) {
	e := newTestEnv(t)
	w := e.newSellerWorld(t, "Alfa", "alfa", "8001")
	today := e.brtToday(t)
	r := rng(daysAgo(today, 7), today)

	for _, path := range []string{"/summary", "/breakdown?dimension=code&", "/inactive"} {
		sep := "?"
		if strings.Contains(path, "?") {
			sep = ""
		}
		url := usageBase + path + sep + r

		resp, _ := e.doJSON(t, w.seller, http.MethodGet, url, nil)
		if resp.StatusCode != http.StatusForbidden {
			t.Fatalf("%s: a brand session must get 403, got %d", path, resp.StatusCode)
		}
		resp, _ = e.doJSON(t, e.newClient(t), http.MethodGet, url, nil)
		if resp.StatusCode != http.StatusUnauthorized {
			t.Fatalf("%s: an anonymous caller must get 401, got %d", path, resp.StatusCode)
		}
		resp, body := e.doJSON(t, w.owner, http.MethodGet, url, nil)
		if resp.StatusCode != http.StatusOK {
			t.Fatalf("%s: staff must get 200, got %d %s", path, resp.StatusCode, body.Error)
		}
	}

	for _, path := range []string{
		"/summary", "/summary?from=2026-10-10&to=2026-10-01",
		"/breakdown?" + r + "&dimension=client", "/breakdown?" + r,
	} {
		resp, body := e.doJSON(t, w.owner, http.MethodGet, usageBase+path, nil)
		if resp.StatusCode != http.StatusBadRequest || body.Code != "invalid_report_query" {
			t.Fatalf("%s: expected 400 invalid_report_query, got %d %q", path, resp.StatusCode, body.Code)
		}
	}
}

// Um código movido para outra marca no meio do mês deixa linhas de cidade em duas marcas; os
// dias do estado são um número por código, não um por marca.
func TestUsageReports_ARollupStateIsNotCountedTwiceWhenACodeChangesBrand(t *testing.T) {
	e := newTestEnv(t)
	a := e.newSellerWorld(t, "Alfa", "alfa", "8001")
	other := e.createBrand(t, a.owner, e.createPartner(t, a.owner, "Gama", "gama").ID, "Gama Brand", "8003")
	today := e.brtToday(t)
	old := monthStart(today, 8)
	d := func(n int) time.Time { return old.AddDate(0, 0, n) }

	e.seedUsageSilently(t, a.use(uuid.NewString(), d(1), "Sorriso", "MT"))
	e.patchCode(t, a.owner, a.brand.CodeID, map[string]any{"brand_id": other.ID})
	moved := a.use(uuid.NewString(), d(2), "Lucas", "MT")
	moved.brandID = other.ID
	e.seedUsageSilently(t, moved)
	e.seedUsage(t, a.use(uuid.NewString(), today, "Sorriso", "MT"))

	oldRange := rng(old, monthEnd(today, 8))
	wantInt(t, "unfiltered days", e.usageSummary(t, a.owner, oldRange).Totals.DaysOfUse, 2)
	wantInt(t, "state-filtered days", e.usageSummary(t, a.owner, oldRange+"&state=MT").Totals.DaysOfUse, 2)
	byState := e.usageBreakdown(t, a.owner, oldRange+"&dimension=state")
	if len(byState.Rows) != 1 || byState.Rows[0].DaysOfUse != 2 {
		t.Fatalf("MT must be 2 days, got %+v", byState.Rows)
	}
}

// Um ping que leu o código pouco antes de um rename não pode commitar o texto antigo depois
// que o trigger do rename já reescreveu as outras linhas.
func TestUsagePing_ARenameInFlightIsNotOutrunByThePing(t *testing.T) {
	e := newTestEnv(t)
	a := e.newSellerWorld(t, "Alfa", "alfa", "8001")
	ctx := context.Background()

	rename, err := e.pool.Begin(ctx)
	if err != nil {
		t.Fatalf("begin: %v", err)
	}
	defer rename.Rollback(ctx)
	if _, err := rename.Exec(ctx, `UPDATE partner_brands SET code = '8009' WHERE id = $1`, a.brand.CodeID); err != nil {
		t.Fatalf("renaming: %v", err)
	}

	pinged := make(chan error, 1)
	go func() {
		_, err := sqlc.New(e.pool).UpsertUsageDay(ctx, sqlc.UpsertUsageDayParams{
			PartnerBrandID: uuid.MustParse(a.brand.CodeID), DeviceID: uuid.New(),
			GeoCity: "Sorriso", GeoState: "MT", GeoCountry: "BR", DeviceType: "mobile",
		})
		pinged <- err
	}()

	deadline := time.Now().Add(10 * time.Second)
	for e.countRows(t, `SELECT count(*) FROM pg_stat_activity WHERE wait_event_type = 'Lock' AND query LIKE '%usage_days%'`) == 0 {
		select {
		case err := <-pinged:
			t.Fatalf("the ping finished while the rename held the code row: %v", err)
		default:
		}
		if time.Now().After(deadline) {
			t.Fatal("the ping never waited on the rename")
		}
		time.Sleep(10 * time.Millisecond)
	}
	if err := rename.Commit(ctx); err != nil {
		t.Fatalf("commit: %v", err)
	}
	if err := <-pinged; err != nil {
		t.Fatalf("ping: %v", err)
	}
	if n := e.countRows(t, `SELECT count(*) FROM usage_days WHERE code <> '8009'`); n != 0 {
		t.Fatalf("%d usage row(s) kept the code's old text", n)
	}
}

# Login Analytics Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give admin staff a live per-brand active-session count and a historical, privacy-labeled login-telemetry log (geo/browser/OS/device) for the customer `app`'s brand-code logins, folded into the existing Brands page.

**Architecture:** Reuse the existing `refresh_tokens` table for the live count (it's already this codebase's session record). Add one new append-only table (`login_analytics_events`) written once per successful brand login, populated from data the login handler already has (client IP, User-Agent) plus one new client-supplied field (browser timezone). Geo lookup is a local MaxMind GeoLite2 file read in-process, refreshed weekly by an in-process ticker — no third-party per-request call, no new Railway service.

**Tech Stack:** Go (`oschwald/geoip2-golang` for MaxMind `.mmdb` reads, `mileusna/useragent` for User-Agent parsing), sqlc, goose migrations, React+TS+Chakra (admin), no new frontend dependencies.

## Global Constraints

- Customer-app (`partner_brands/auth`) logins only — no staff/admin login analytics (see spec Non-goals).
- No GPS/precise location — IP-based city/state/country is the ceiling, and must be labeled approximate in the UI.
- No SSE push for the live active-session count — refetched on demand only.
- No dedup/upsert of login events by device — one row per login, append-only.
- No retention/cleanup job for `login_analytics_events` in this plan.
- Analytics capture (geo lookup + DB insert) must never fail or block a login — errors are logged, not surfaced to the client.
- Full spec: `docs/superpowers/specs/2026-08-01-login-analytics-design.md`.

---

### Task 1: Migration — `login_analytics_events` table

**Files:**
- Create: `api/internal/db/migrations/00040_add_login_analytics_events.sql` (check `ls api/internal/db/migrations/ | tail -1` first and bump the number if `00040` is already taken)

**Interfaces:**
- Produces: table `login_analytics_events(id, subject_id, subject_type, ip, geo_city, geo_state, geo_country, browser, os, device_type, client_timezone, created_at)`, indexed on `(subject_id, subject_type)`.

- [ ] **Step 1: Check the next free migration number**

Run: `ls api/internal/db/migrations/ | tail -3`
Expected: see the highest existing number (e.g. `00039_...sql`); use the next integer for this migration's filename.

- [ ] **Step 2: Write the migration**

```sql
-- +goose Up
-- +goose StatementBegin
CREATE TABLE login_analytics_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    subject_id UUID NOT NULL,
    subject_type VARCHAR(50) NOT NULL,
    ip TEXT,
    geo_city TEXT,
    geo_state TEXT,
    geo_country TEXT,
    browser TEXT,
    os TEXT,
    device_type TEXT,
    client_timezone TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_login_analytics_events_subject ON login_analytics_events(subject_id, subject_type);
-- +goose StatementEnd

-- +goose Down
-- +goose StatementBegin
DROP INDEX IF EXISTS idx_login_analytics_events_subject;
DROP TABLE IF EXISTS login_analytics_events;
-- +goose StatementEnd
```

- [ ] **Step 3: Run the migration**

Run (from `api/`): `./run.sh migrate`
Expected: migration applies with no errors; `\d login_analytics_events` in psql shows the new table.

- [ ] **Step 4: Commit**

```bash
cd api
git add internal/db/migrations/00040_add_login_analytics_events.sql
git commit -m "feat(api): add login_analytics_events table"
```

---

### Task 2: sqlc queries — insert login event, active-session count, aggregate breakdown

**Files:**
- Create: `api/internal/db/queries/login_analytics_events.sql`
- Modify: `api/internal/db/queries/refresh_tokens.sql`

**Interfaces:**
- Produces (after `sqlc generate`): `sqlc.Querier` gains `InsertLoginAnalyticsEvent`, `CountActivePartnerBrandSessions`, `GetLoginAnalyticsBreakdown`.

- [ ] **Step 1: Add the insert + breakdown queries**

Create `api/internal/db/queries/login_analytics_events.sql`:

```sql
-- name: InsertLoginAnalyticsEvent :exec
INSERT INTO login_analytics_events (
    subject_id, subject_type, ip, geo_city, geo_state, geo_country,
    browser, os, device_type, client_timezone
) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10);

-- name: GetLoginAnalyticsBreakdown :many
SELECT
    browser, os, device_type, geo_country, geo_state, geo_city,
    COUNT(*) AS event_count
FROM login_analytics_events
WHERE subject_id = $1 AND subject_type = $2
GROUP BY browser, os, device_type, geo_country, geo_state, geo_city
ORDER BY event_count DESC;
```

- [ ] **Step 2: Add the active-session count query**

Add to the end of `api/internal/db/queries/refresh_tokens.sql`:

```sql
-- name: CountActivePartnerBrandSessions :one
SELECT COUNT(*) FROM refresh_tokens
WHERE subject_id = $1 AND subject_type = 'partner_brand' AND expires_at > now();
```

- [ ] **Step 3: Regenerate sqlc code**

Run (from `api/`): `sqlc generate`
Expected: `internal/db/sqlc/login_analytics_events.sql.go` created; `internal/db/sqlc/refresh_tokens.sql.go` gains `CountActivePartnerBrandSessions`; `internal/db/sqlc/querier.go` (the `Querier` interface) gains all three new methods. Never hand-edit any of these generated files.

- [ ] **Step 4: Build to confirm generated code compiles**

Run (from `api/`): `go build ./...`
Expected: no errors.

- [ ] **Step 5: Commit**

```bash
git add internal/db/queries/login_analytics_events.sql internal/db/queries/refresh_tokens.sql internal/db/sqlc/
git commit -m "feat(api): add sqlc queries for login analytics"
```

---

### Task 3: `internal/geoip` — MaxMind GeoLite2 lookup + weekly refresh

**Files:**
- Create: `api/internal/geoip/geoip.go`
- Create: `api/internal/geoip/geoip_test.go`
- Modify: `api/config/config.go` (add `MaxMindAccountID`, `MaxMindLicenseKey`, `GeoIPDBPath` fields)
- Modify: `api/example.env` (add `MAXMIND_ACCOUNT_ID=`, `MAXMIND_LICENSE_KEY=`, `GEOIP_DB_PATH=./geoip/GeoLite2-City.mmdb`)

**Interfaces:**
- Produces:
  - `geoip.NewUpdater(cfg *config.Config, logger *slog.Logger) *geoip.Updater` — downloads the `.mmdb` on construction if missing, then refreshes weekly via an internal ticker.
  - `(*Updater) Lookup(ip string) (city, state, country string, err error)` — thin wrapper over the current `.mmdb` reader; returns `"", "", "", nil` for private/reserved/unparseable IPs (not an error — this is the expected shape for local dev and internal traffic).
  - `(*Updater) Close() error` — closes the underlying reader (called at server shutdown, mirrors how other long-lived resources in this codebase close).

- [ ] **Step 1: Add the go dependency**

Run (from `api/`): `go get github.com/oschwald/geoip2-golang/v2`
Expected: `go.mod`/`go.sum` updated.

- [ ] **Step 2: Add config fields**

Modify `api/config/config.go` — add to the `Config` struct (near the other feature-flag-shaped fields, e.g. next to `AllowUserRegistration`):

```go
	// MaxMindAccountID/MaxMindLicenseKey authenticate the GeoLite2 database
	// download; both empty (the default) means geo lookup degrades to
	// "unavailable" rather than failing startup — e.g. local dev without
	// MaxMind credentials configured.
	MaxMindAccountID  string
	MaxMindLicenseKey string
	GeoIPDBPath       string
```

Add to the `LoadConfig()` function's returned `&Config{...}` literal:

```go
		MaxMindAccountID:  os.Getenv("MAXMIND_ACCOUNT_ID"),
		MaxMindLicenseKey: os.Getenv("MAXMIND_LICENSE_KEY"),
		GeoIPDBPath:       os.Getenv("GEOIP_DB_PATH"),
```

- [ ] **Step 3: Add the new env vars to example.env**

Append to `api/example.env`:

```
MAXMIND_ACCOUNT_ID=
MAXMIND_LICENSE_KEY=
GEOIP_DB_PATH=./geoip/GeoLite2-City.mmdb
```

- [ ] **Step 4: Write the failing test**

Create `api/internal/geoip/geoip_test.go`. First, locate a test `.mmdb` fixture shipped with the geoip2-golang module (MaxMind publishes small test databases for exactly this purpose):

Run: `find "$(go env GOMODCACHE)/github.com/oschwald" -iname "*.mmdb" 2>/dev/null`
Expected: at least one `.mmdb` test fixture path printed (typically under a `geoip2-golang*/test-data/` or similar directory inside that module's cache). Copy whichever City database it finds to `api/internal/geoip/testdata/test-city.mmdb` (`cp <found-path> api/internal/geoip/testdata/test-city.mmdb`; create the `testdata` dir first if needed). If no `.mmdb` ships with the module, instead vendor MaxMind's public test fixture from `https://github.com/maxmind/MaxMind-DB/raw/main/test-data/GeoIP2-City-Test.mmdb` (check this URL's content type resolves to a binary file before trusting it — don't blindly pipe an HTML error page into a binary file).

```go
package geoip

import "testing"

func TestLookup_KnownTestFixtureIP(t *testing.T) {
	u, err := newUpdaterFromFile("testdata/test-city.mmdb")
	if err != nil {
		t.Fatalf("newUpdaterFromFile: %v", err)
	}
	defer u.Close()

	// 81.2.69.142 is one of MaxMind's own documented test-fixture IPs,
	// consistently mapped to London in their published test databases.
	city, _, country, err := u.Lookup("81.2.69.142")
	if err != nil {
		t.Fatalf("Lookup: %v", err)
	}
	if country == "" {
		t.Errorf("expected a non-empty country for a known test IP, got city=%q country=%q", city, country)
	}
}

func TestLookup_PrivateIPReturnsEmptyNotError(t *testing.T) {
	u, err := newUpdaterFromFile("testdata/test-city.mmdb")
	if err != nil {
		t.Fatalf("newUpdaterFromFile: %v", err)
	}
	defer u.Close()

	city, state, country, err := u.Lookup("127.0.0.1")
	if err != nil {
		t.Fatalf("expected no error for a private IP, got: %v", err)
	}
	if city != "" || state != "" || country != "" {
		t.Errorf("expected empty geo fields for a private IP, got city=%q state=%q country=%q", city, state, country)
	}
}
```

- [ ] **Step 5: Run the test to verify it fails**

Run: `cd api && go test ./internal/geoip/... -v`
Expected: FAIL — `newUpdaterFromFile` undefined (package doesn't exist yet).

- [ ] **Step 6: Implement `internal/geoip/geoip.go`**

```go
package geoip

import (
	"context"
	"log/slog"
	"net"
	"net/http"
	"os"
	"sync"
	"time"

	"github.com/SamuelKrabbe/calculadora-spv/back/config"
	geoip2 "github.com/oschwald/geoip2-golang/v2"
)

const refreshInterval = 7 * 24 * time.Hour

// Updater holds the current GeoLite2-City reader and keeps it refreshed.
type Updater struct {
	cfg    *config.Config
	logger *slog.Logger

	mu     sync.RWMutex
	reader *geoip2.Reader

	stop chan struct{}
}

// NewUpdater downloads the database if it's missing at cfg.GeoIPDBPath, then
// starts a weekly background refresh. If MaxMind credentials aren't set,
// lookups degrade to "unavailable" rather than failing server startup —
// this is the expected shape for local dev.
func NewUpdater(cfg *config.Config, logger *slog.Logger) *Updater {
	u := &Updater{cfg: cfg, logger: logger, stop: make(chan struct{})}

	if _, err := os.Stat(cfg.GeoIPDBPath); err != nil {
		if cfg.MaxMindAccountID == "" || cfg.MaxMindLicenseKey == "" {
			logger.Warn("geoip: no database file and no MaxMind credentials configured, geo lookup disabled")
		} else if err := u.download(context.Background()); err != nil {
			logger.Error("geoip: initial database download failed, geo lookup disabled until next refresh", "error", err)
		}
	}

	if r, err := geoip2.Open(cfg.GeoIPDBPath); err == nil {
		u.reader = r
	}

	go u.refreshLoop()
	return u
}

// newUpdaterFromFile is a test-only constructor that skips the
// download/config machinery and just opens a given .mmdb file directly.
func newUpdaterFromFile(path string) (*Updater, error) {
	r, err := geoip2.Open(path)
	if err != nil {
		return nil, err
	}
	return &Updater{reader: r, stop: make(chan struct{})}, nil
}

func (u *Updater) refreshLoop() {
	ticker := time.NewTicker(refreshInterval)
	defer ticker.Stop()
	for {
		select {
		case <-ticker.C:
			if err := u.download(context.Background()); err != nil {
				u.logger.Error("geoip: weekly database refresh failed, keeping previous database", "error", err)
				continue
			}
			r, err := geoip2.Open(u.cfg.GeoIPDBPath)
			if err != nil {
				u.logger.Error("geoip: failed to open refreshed database, keeping previous reader", "error", err)
				continue
			}
			u.mu.Lock()
			old := u.reader
			u.reader = r
			u.mu.Unlock()
			if old != nil {
				old.Close()
			}
		case <-u.stop:
			return
		}
	}
}

// download fetches the latest GeoLite2-City.tar.gz from MaxMind using the
// account ID/license key, extracts the .mmdb, and atomically replaces the
// file at cfg.GeoIPDBPath. MaxMind's download endpoint requires HTTP Basic
// Auth with account ID as the username, license key as the password.
func (u *Updater) download(ctx context.Context) error {
	const downloadURL = "https://download.maxmind.com/geoip/databases/GeoLite2-City/download?suffix=tar.gz"
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, downloadURL, nil)
	if err != nil {
		return err
	}
	req.SetBasicAuth(u.cfg.MaxMindAccountID, u.cfg.MaxMindLicenseKey)

	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()

	return extractMmdbToPath(resp.Body, u.cfg.GeoIPDBPath)
}

// Lookup returns city/state/country for ip, or all-empty strings (not an
// error) when the database is unavailable or the IP is private/reserved/
// unparseable — dev environments and internal traffic hit this constantly
// and it shouldn't spam error logs.
func (u *Updater) Lookup(ip string) (city, state, country string, err error) {
	parsed := net.ParseIP(ip)
	if parsed == nil || parsed.IsPrivate() || parsed.IsLoopback() {
		return "", "", "", nil
	}

	u.mu.RLock()
	reader := u.reader
	u.mu.RUnlock()
	if reader == nil {
		return "", "", "", nil
	}

	record, err := reader.City(parsed)
	if err != nil {
		return "", "", "", nil
	}

	c := record.City.Names["en"]
	var st string
	if len(record.Subdivisions) > 0 {
		st = record.Subdivisions[0].Names["en"]
	}
	co := record.Country.Names["en"]
	return c, st, co, nil
}

func (u *Updater) Close() error {
	close(u.stop)
	u.mu.RLock()
	defer u.mu.RUnlock()
	if u.reader != nil {
		return u.reader.Close()
	}
	return nil
}
```

Create a small helper file `api/internal/geoip/extract.go` for the tar.gz extraction (kept separate since it's mechanical, not the interesting logic):

```go
package geoip

import (
	"archive/tar"
	"compress/gzip"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"strings"
)

// extractMmdbToPath reads a MaxMind .tar.gz stream, finds the single .mmdb
// file inside it (MaxMind ships it nested in a dated directory), and writes
// it atomically to destPath (write to a temp file, then rename — so a
// concurrent Lookup never sees a partially-written database).
func extractMmdbToPath(r io.Reader, destPath string) error {
	gz, err := gzip.NewReader(r)
	if err != nil {
		return err
	}
	defer gz.Close()

	tr := tar.NewReader(gz)
	for {
		hdr, err := tr.Next()
		if err == io.EOF {
			return fmt.Errorf("no .mmdb file found in archive")
		}
		if err != nil {
			return err
		}
		if !strings.HasSuffix(hdr.Name, ".mmdb") {
			continue
		}

		if err := os.MkdirAll(filepath.Dir(destPath), 0o755); err != nil {
			return err
		}
		tmp := destPath + ".tmp"
		f, err := os.Create(tmp)
		if err != nil {
			return err
		}
		if _, err := io.Copy(f, tr); err != nil {
			f.Close()
			os.Remove(tmp)
			return err
		}
		f.Close()
		return os.Rename(tmp, destPath)
	}
}
```

- [ ] **Step 7: Run the test to verify it passes**

Run: `cd api && go test ./internal/geoip/... -v`
Expected: PASS. If `TestLookup_KnownTestFixtureIP` fails because the test fixture doesn't cover that exact IP, adjust the test to use whatever IP-to-country mapping the fixture you found actually documents (check for a companion `.json`/`README` next to the `.mmdb` in the module cache) — the point of the test is "a known IP resolves to a non-empty country," not that specific IP literal.

- [ ] **Step 8: Commit**

```bash
git add internal/geoip/ config/config.go example.env go.mod go.sum
git commit -m "feat(api): add internal/geoip MaxMind GeoLite2 lookup"
```

---

### Task 4: `internal/loginanalytics` — User-Agent parsing + event recorder

**Files:**
- Create: `api/internal/loginanalytics/useragent.go`
- Create: `api/internal/loginanalytics/useragent_test.go`
- Create: `api/internal/loginanalytics/recorder.go`
- Create: `api/internal/loginanalytics/recorder_test.go`

**Interfaces:**
- Consumes: `sqlc.Querier.InsertLoginAnalyticsEvent` (Task 2), `(*geoip.Updater).Lookup(ip string) (city, state, country string, err error)` (Task 3).
- Produces:
  - `loginanalytics.ParseUserAgent(ua string) (browser, os, deviceType string)`
  - `loginanalytics.NewRecorder(q sqlc.Querier, geo *geoip.Updater, logger *slog.Logger) *Recorder`
  - `(*Recorder) RecordLogin(ctx context.Context, subjectID uuid.UUID, subjectType, ip, userAgent, clientTimezone string)` — fire-and-forget from the caller's perspective (no error return; logs internally).

- [ ] **Step 1: Add the go dependency**

Run (from `api/`): `go get github.com/mileusna/useragent`

- [ ] **Step 2: Write the failing UA-parsing test**

Create `api/internal/loginanalytics/useragent_test.go`:

```go
package loginanalytics

import "testing"

func TestParseUserAgent_DesktopChrome(t *testing.T) {
	ua := "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
	browser, os, deviceType := ParseUserAgent(ua)
	if browser != "Chrome" {
		t.Errorf("expected browser Chrome, got %q", browser)
	}
	if os != "Windows" {
		t.Errorf("expected os Windows, got %q", os)
	}
	if deviceType != "desktop" {
		t.Errorf("expected device_type desktop, got %q", deviceType)
	}
}

func TestParseUserAgent_MobileAndroidChrome(t *testing.T) {
	ua := "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36"
	browser, os, deviceType := ParseUserAgent(ua)
	if browser != "Chrome" {
		t.Errorf("expected browser Chrome, got %q", browser)
	}
	if os != "Android" {
		t.Errorf("expected os Android, got %q", os)
	}
	if deviceType != "mobile" {
		t.Errorf("expected device_type mobile, got %q", deviceType)
	}
}

func TestParseUserAgent_EmptyStringDoesNotPanic(t *testing.T) {
	browser, os, deviceType := ParseUserAgent("")
	if browser != "" || os != "" {
		t.Errorf("expected empty browser/os for empty UA, got browser=%q os=%q", browser, os)
	}
	if deviceType != "unknown" {
		t.Errorf("expected device_type unknown for empty UA, got %q", deviceType)
	}
}
```

- [ ] **Step 3: Run to verify it fails**

Run: `cd api && go test ./internal/loginanalytics/... -v`
Expected: FAIL — `ParseUserAgent` undefined.

- [ ] **Step 4: Implement `useragent.go`**

```go
package loginanalytics

import "github.com/mileusna/useragent"

// ParseUserAgent extracts a browser name, OS name, and coarse device
// category from a raw User-Agent header. Best-effort: an unparseable or
// empty string yields empty browser/os and device_type "unknown" rather
// than an error — this is telemetry, not a security check.
func ParseUserAgent(ua string) (browser, os, deviceType string) {
	if ua == "" {
		return "", "", "unknown"
	}

	parsed := useragent.Parse(ua)

	switch {
	case parsed.Bot:
		deviceType = "bot"
	case parsed.Mobile:
		deviceType = "mobile"
	case parsed.Tablet:
		deviceType = "tablet"
	case parsed.Desktop:
		deviceType = "desktop"
	default:
		deviceType = "unknown"
	}

	return parsed.Name, parsed.OS, deviceType
}
```

- [ ] **Step 5: Run to verify it passes**

Run: `cd api && go test ./internal/loginanalytics/... -v`
Expected: PASS. If `mileusna/useragent`'s exact field names differ from `.Name`/`.OS`/`.Mobile`/`.Tablet`/`.Desktop`/`.Bot` (check with `go doc github.com/mileusna/useragent UserAgent` if the test fails on a compile error rather than an assertion), adjust the field references to match the installed version's actual struct — the test's expected *values* (`"Chrome"`, `"Windows"`, `"desktop"`/`"mobile"`) stay the same either way.

- [ ] **Step 6: Write the failing recorder test**

Create `api/internal/loginanalytics/recorder_test.go`:

```go
package loginanalytics

import (
	"context"
	"log/slog"
	"testing"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	"github.com/google/uuid"
	"io"
)

type fakeInsertQuerier struct {
	sqlc.Querier
	inserted []sqlc.InsertLoginAnalyticsEventParams
}

func (f *fakeInsertQuerier) InsertLoginAnalyticsEvent(_ context.Context, params sqlc.InsertLoginAnalyticsEventParams) error {
	f.inserted = append(f.inserted, params)
	return nil
}

type fakeGeoLookup struct {
	city, state, country string
	err                   error
}

func (f fakeGeoLookup) Lookup(string) (string, string, string, error) {
	return f.city, f.state, f.country, f.err
}

func silentLogger() *slog.Logger {
	return slog.New(slog.NewTextHandler(io.Discard, nil))
}

func TestRecordLogin_InsertsParsedEvent(t *testing.T) {
	q := &fakeInsertQuerier{}
	r := NewRecorder(q, fakeGeoLookup{city: "São Paulo", state: "SP", country: "Brazil"}, silentLogger())

	subjectID := uuid.New()
	r.RecordLogin(context.Background(), subjectID, "partner_brand", "8.8.8.8",
		"Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120.0.0.0 Safari/537.36",
		"America/Sao_Paulo")

	if len(q.inserted) != 1 {
		t.Fatalf("expected 1 insert, got %d", len(q.inserted))
	}
	got := q.inserted[0]
	if got.SubjectID != subjectID || got.SubjectType != "partner_brand" {
		t.Errorf("unexpected subject fields: %+v", got)
	}
	if got.GeoCity.String != "São Paulo" || got.GeoCountry.String != "Brazil" {
		t.Errorf("unexpected geo fields: %+v", got)
	}
	if got.ClientTimezone.String != "America/Sao_Paulo" {
		t.Errorf("expected client_timezone to be stored, got %+v", got.ClientTimezone)
	}
}

func TestRecordLogin_GeoLookupErrorDoesNotPanicOrBlockInsert(t *testing.T) {
	q := &fakeInsertQuerier{}
	r := NewRecorder(q, fakeGeoLookup{err: context.DeadlineExceeded}, silentLogger())

	r.RecordLogin(context.Background(), uuid.New(), "partner_brand", "8.8.8.8", "some-ua", "")

	if len(q.inserted) != 1 {
		t.Fatalf("expected the insert to still happen with empty geo fields, got %d inserts", len(q.inserted))
	}
}
```

Note: `sqlc.InsertLoginAnalyticsEventParams`'s exact generated field types (e.g. whether nullable `TEXT` columns come out as `pgtype.Text` or `sql.NullString`) depend on this project's sqlc config — check `internal/db/sqlc/login_analytics_events.sql.go` (generated in Task 2) before writing this test's assertions, and adjust `.String`/whatever the actual nullable-string accessor is.

- [ ] **Step 7: Run to verify it fails**

Run: `cd api && go test ./internal/loginanalytics/... -v`
Expected: FAIL — `NewRecorder`/`GeoLookuper` undefined.

- [ ] **Step 8: Implement `recorder.go`**

```go
package loginanalytics

import (
	"context"
	"log/slog"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	"github.com/google/uuid"
)

// GeoLookuper is the subset of *geoip.Updater the recorder needs — kept as
// an interface so tests can fake it without touching a real .mmdb file.
type GeoLookuper interface {
	Lookup(ip string) (city, state, country string, err error)
}

type Recorder struct {
	q      sqlc.Querier
	geo    GeoLookuper
	logger *slog.Logger
}

func NewRecorder(q sqlc.Querier, geo GeoLookuper, logger *slog.Logger) *Recorder {
	return &Recorder{q: q, geo: geo, logger: logger}
}

// RecordLogin captures one login_analytics_events row. Best-effort by
// design: called after a login has already succeeded, so a failure here
// must never propagate back as a login failure — it's logged and dropped.
func (r *Recorder) RecordLogin(ctx context.Context, subjectID uuid.UUID, subjectType, ip, userAgent, clientTimezone string) {
	city, state, country, err := r.geo.Lookup(ip)
	if err != nil {
		r.logger.Error("loginanalytics: geo lookup failed, recording event without geo fields", "error", err)
	}

	browser, os, deviceType := ParseUserAgent(userAgent)

	err = r.q.InsertLoginAnalyticsEvent(ctx, sqlc.InsertLoginAnalyticsEventParams{
		SubjectID:      subjectID,
		SubjectType:    subjectType,
		Ip:             toText(ip),
		GeoCity:        toText(city),
		GeoState:       toText(state),
		GeoCountry:     toText(country),
		Browser:        toText(browser),
		Os:             toText(os),
		DeviceType:     toText(deviceType),
		ClientTimezone: toText(clientTimezone),
	})
	if err != nil {
		r.logger.Error("loginanalytics: failed to insert login event", "error", err)
	}
}
```

`toText` converts a plain `string` to whatever nullable-text type the generated `InsertLoginAnalyticsEventParams` actually uses (confirm the exact type in Task 2's generated code — likely `pgtype.Text{String: s, Valid: s != ""}` given this project's pgx-based stack). Add it as a small unexported helper in the same file, e.g.:

```go
func toText(s string) pgtype.Text {
	return pgtype.Text{String: s, Valid: s != ""}
}
```

(adjust the import and type to match whatever Task 2's generated code actually produced).

- [ ] **Step 9: Run to verify it passes**

Run: `cd api && go test ./internal/loginanalytics/... -v`
Expected: PASS.

- [ ] **Step 10: Commit**

```bash
git add internal/loginanalytics/ go.mod go.sum
git commit -m "feat(api): add internal/loginanalytics UA parsing and event recorder"
```

---

### Task 5: Wire capture into `partner_brands/auth` login flow

**Files:**
- Modify: `api/internal/partner_brands/auth/dto.go`
- Modify: `api/internal/partner_brands/auth/service.go`
- Modify: `api/internal/partner_brands/auth/handler.go`
- Modify: `api/internal/partner_brands/auth/service_test.go`
- Modify: `api/internal/server/routes.go`

**Interfaces:**
- Consumes: `loginanalytics.NewRecorder`, `(*Recorder).RecordLogin` (Task 4); `geoip.NewUpdater` (Task 3).
- Produces: `PartnerAuthService.Login` gains two new parameters (`userAgent`, `clientTimezone string`); `LoginRequest` gains `ClientTimezone`.

- [ ] **Step 1: Add `ClientTimezone` to the request DTO**

Modify `api/internal/partner_brands/auth/dto.go`:

```go
type LoginRequest struct {
	Code           string `json:"code"`
	ClientTimezone string `json:"client_timezone,omitempty"`
}
```

- [ ] **Step 2: Extend `PartnerAuthService`**

Modify `api/internal/partner_brands/auth/service.go` — add a recorder field and extend `Login`'s signature. The field/parameter is typed as a small local interface rather than the concrete `*loginanalytics.Recorder`, so tests can substitute a lightweight spy without constructing a real one (which needs a geo lookuper and a logger):

```go
// analyticsRecorder is the subset of *loginanalytics.Recorder this package
// needs. *loginanalytics.Recorder satisfies it, so routes.go can pass one
// in directly — this interface exists purely so tests can substitute a spy.
type analyticsRecorder interface {
	RecordLogin(ctx context.Context, subjectID uuid.UUID, subjectType, ip, userAgent, clientTimezone string)
}

type PartnerAuthService struct {
	a        *genericauth.AuthService
	q        sqlc.Querier
	cfg      *config.Config
	rl       *genericauth.RateLimiter
	global   *genericauth.RateLimiter
	recorder analyticsRecorder
}

func NewPartnerAuthService(
	a *genericauth.AuthService,
	q sqlc.Querier,
	cfg *config.Config,
	recorder analyticsRecorder,
) *PartnerAuthService {
	return &PartnerAuthService{
		a:        a,
		q:        q,
		cfg:      cfg,
		recorder: recorder,
		rl:       genericauth.NewRateLimiter(5, 15*time.Minute),
		global:   genericauth.NewRateLimiter(50, 15*time.Minute),
	}
}
```

(Only the constructor signature and struct field change — the rate limiter setup lines are unchanged, shown here just for context.) Add `"github.com/google/uuid"` to the imports if not already present (needed for `analyticsRecorder`'s signature) — no `loginanalytics` import is needed here, since the interface only references stdlib/`uuid` types.

Extend `Login`'s signature and call the recorder right before returning success (after `GenerateRefreshToken` succeeds, so a partially-failed login never gets an analytics row):

```go
func (s *PartnerAuthService) Login(
	ctx context.Context,
	code, clientIP, userAgent, clientTimezone string,
) (AuthBrandModel, string, string, error) {
	// ... existing body unchanged up through GenerateRefreshToken ...

	refreshToken, err := s.a.GenerateRefreshToken(ctx, brand.ID.String(), SubjectType)
	if err != nil {
		return AuthBrandModel{}, "", "", err
	}

	if s.recorder != nil {
		s.recorder.RecordLogin(ctx, brand.ID, SubjectType, clientIP, userAgent, clientTimezone)
	}

	return FromGetPartnerBrandByCodeRowToAuthBrandModel(brand), accessToken, refreshToken, nil
}
```

The `s.recorder != nil` guard keeps existing tests (which construct `PartnerAuthService` without a recorder) working without every call site needing one — see Step 5.

- [ ] **Step 3: Pass User-Agent and timezone through the handler**

Modify `api/internal/partner_brands/auth/handler.go`'s `Login` method — change the call site:

```go
	brand, accessToken, refreshToken, err := h.s.Login(r.Context(), req.Code, clientIP, r.UserAgent(), req.ClientTimezone)
```

(`r.UserAgent()` is a standard `net/http` method, already available with no new import.)

- [ ] **Step 4: Update the composition root**

Modify `api/internal/server/routes.go`. Near line 33-40 where `partnerAuthService` is constructed, wire the new dependencies:

```go
	geoUpdater := geoip.NewUpdater(s.cfg, s.logger)
	loginRecorder := loginanalytics.NewRecorder(s.queries, geoUpdater, s.logger)

	partnerGenericAuth := partnerauth.NewAuthService(s.queries, s.cfg)
	partnerAuthService := partnerauth.NewPartnerAuthService(partnerGenericAuth, s.queries, s.cfg, loginRecorder)
```

Add `"github.com/SamuelKrabbe/calculadora-spv/back/internal/geoip"` and `"github.com/SamuelKrabbe/calculadora-spv/back/internal/loginanalytics"` to the imports.

- [ ] **Step 5: Fix existing service tests' constructor calls**

Modify `api/internal/partner_brands/auth/service_test.go` — every `NewPartnerAuthService(testGenericAuth(), q, &config.Config{})` call needs a 4th argument. Pass `nil` (the `s.recorder != nil` guard in Step 2 makes this safe) and update every `s.Login(context.Background(), "...", "...")` call to the new 5-argument signature, e.g.:

```go
	s := NewPartnerAuthService(testGenericAuth(), q, &config.Config{}, nil)
	// ...
	_, _, _, err := s.Login(context.Background(), "12", "1.2.3.4", "test-agent", "")
```

Apply this same two-part change (constructor + `Login` call) to every existing test function in this file.

- [ ] **Step 6: Write a new test asserting the recorder is actually called on success**

Using the `analyticsRecorder` interface from Step 2, add a test-only spy and two tests to `api/internal/partner_brands/auth/service_test.go`:

```go
type recordedCall struct {
	subjectID   uuid.UUID
	subjectType string
	ip, ua, tz  string
}

type spyRecorder struct {
	calls []recordedCall
}

func (s *spyRecorder) RecordLogin(_ context.Context, subjectID uuid.UUID, subjectType, ip, ua, tz string) {
	s.calls = append(s.calls, recordedCall{subjectID, subjectType, ip, ua, tz})
}

func TestLogin_RecordsAnalyticsEventOnSuccess(t *testing.T) {
	brandID := uuid.New()
	q := &fakeBrandQuerier{byCode: map[string]sqlc.GetPartnerBrandByCodeRow{
		"1234": {ID: brandID, PartnerIsActive: true},
	}}
	spy := &spyRecorder{}
	s := NewPartnerAuthService(testGenericAuth(), q, &config.Config{}, spy)

	_, _, _, err := s.Login(context.Background(), "1234", "1.2.3.6", "test-agent/1.0", "America/Sao_Paulo")
	if err != nil {
		t.Fatalf("expected successful login, got %v", err)
	}
	if len(spy.calls) != 1 {
		t.Fatalf("expected exactly 1 RecordLogin call, got %d", len(spy.calls))
	}
	got := spy.calls[0]
	if got.subjectID != brandID || got.subjectType != SubjectType || got.ip != "1.2.3.6" || got.ua != "test-agent/1.0" || got.tz != "America/Sao_Paulo" {
		t.Errorf("unexpected recorded call: %+v", got)
	}
}

func TestLogin_DoesNotRecordOnFailedLogin(t *testing.T) {
	q := &fakeBrandQuerier{byCode: map[string]sqlc.GetPartnerBrandByCodeRow{}}
	spy := &spyRecorder{}
	s := NewPartnerAuthService(testGenericAuth(), q, &config.Config{}, spy)

	_, _, _, err := s.Login(context.Background(), "9999", "1.2.3.7", "test-agent/1.0", "")
	if err == nil {
		t.Fatal("expected an error for an unknown code")
	}
	if len(spy.calls) != 0 {
		t.Errorf("expected no RecordLogin call on a failed login, got %d", len(spy.calls))
	}
}
```

Check `fakeBrandQuerier`'s existing `GetPartnerBrandByCodeRow` fields (in the same test file) before filling in `PartnerIsActive: true` above — match whatever field names the generated row type actually has.

- [ ] **Step 7: Run all affected tests**

Run: `cd api && go test ./internal/partner_brands/... ./internal/loginanalytics/... ./internal/geoip/... -v`
Expected: PASS across all three packages.

- [ ] **Step 8: Full build + vet**

Run: `cd api && go build ./... && go vet ./... && go test -race ./...`
Expected: no errors.

- [ ] **Step 9: Commit**

```bash
git add internal/partner_brands/ internal/server/routes.go
git commit -m "feat(api): capture login analytics on brand login"
```

---

### Task 6: Active-session count on the brand-list response

**Files:**
- Modify: `api/internal/db/queries/partner_brands.sql`
- Modify: `api/internal/partner_brands/model.go`
- Modify: `api/internal/partner_brands/mapper.go`
- Modify: `api/internal/partner_brands/dto.go`

**Interfaces:**
- Produces: `PartnerBrandResponse` gains `ActiveSessions int \`json:"active_sessions"\``; `PartnerBrandModel` gains `ActiveSessions int`.

- [ ] **Step 1: Add the LEFT JOIN aggregate to both list queries**

Modify `api/internal/db/queries/partner_brands.sql` — `ListPartnerBrands`:

```sql
-- name: ListPartnerBrands :many
SELECT
    pb.id, pb.partner_id, pb.name, pb.logo_image_id, pb.code, pb.created_at, pb.updated_at, pb.can_sell_brs, pb.is_default_brs_brand,
    i.storage_key AS logo_storage_key,
    i.mime_type   AS logo_mime_type,
    i.width       AS logo_width,
    i.height      AS logo_height,
    i.hash        AS logo_hash,
    COALESCE(rt.active_sessions, 0)::int AS active_sessions
FROM partner_brands pb
LEFT JOIN images i ON pb.logo_image_id = i.id
LEFT JOIN (
    SELECT subject_id, COUNT(*) AS active_sessions
    FROM refresh_tokens
    WHERE subject_type = 'partner_brand' AND expires_at > now()
    GROUP BY subject_id
) rt ON rt.subject_id = pb.id
ORDER BY pb.name ASC;
```

And `ListPartnerBrandsByPartnerID` — same `LEFT JOIN` subquery and `active_sessions` column added:

```sql
-- name: ListPartnerBrandsByPartnerID :many
SELECT 
    pb.*,
    i.storage_key AS logo_storage_key,
    i.mime_type   AS logo_mime_type,
    i.width       AS logo_width,
    i.height      AS logo_height,
    i.hash        AS logo_hash,
    COALESCE(rt.active_sessions, 0)::int AS active_sessions
FROM partner_brands pb
LEFT JOIN images i ON pb.logo_image_id = i.id
LEFT JOIN (
    SELECT subject_id, COUNT(*) AS active_sessions
    FROM refresh_tokens
    WHERE subject_type = 'partner_brand' AND expires_at > now()
    GROUP BY subject_id
) rt ON rt.subject_id = pb.id
WHERE pb.partner_id = $1
ORDER BY pb.created_at DESC;
```

- [ ] **Step 2: Regenerate sqlc code**

Run (from `api/`): `sqlc generate`
Expected: `ListPartnerBrandsRow` and `ListPartnerBrandsByPartnerIDRow` (in `internal/db/sqlc/partner_brands.sql.go`) each gain an `ActiveSessions int32` field (exact generated type may be `int32` or `int` depending on this project's sqlc config — check the generated file and match it in Step 3).

- [ ] **Step 3: Thread the field through model/mapper/dto**

Modify `api/internal/partner_brands/model.go` — add to `PartnerBrandModel`:

```go
	ActiveSessions int `json:"active_sessions"`
```

Modify `api/internal/partner_brands/mapper.go` — add `ActiveSessions: int(row.ActiveSessions),` to both `FromListRows` and `FromListAllRows`'s struct literals (adjust the cast if Step 2's generated type is already plain `int`).

Modify `api/internal/partner_brands/dto.go` — add to `PartnerBrandResponse`:

```go
	ActiveSessions int `json:"active_sessions"`
```

And in `mapper.go`'s `ToResponse`, add `ActiveSessions: m.ActiveSessions,` to the returned literal.

- [ ] **Step 4: Update existing tests' expectations**

Run: `cd api && go test ./internal/partner_brands/... -v`
Expected: existing tests that assert on exact `PartnerBrandResponse`/`PartnerBrandModel` field sets (if any use struct equality rather than field-by-field checks) may need `ActiveSessions: 0` added to their expected literals — check the failures and add the field where needed.

- [ ] **Step 5: Full build + vet**

Run: `cd api && go build ./... && go vet ./... && go test -race ./...`
Expected: no errors.

- [ ] **Step 6: Commit**

```bash
git add internal/db/queries/partner_brands.sql internal/db/sqlc/ internal/partner_brands/
git commit -m "feat(api): add active_sessions count to brand-list response"
```

---

### Task 7: New endpoint — per-brand login analytics breakdown

**Files:**
- Modify: `api/internal/partner_brands/service.go`
- Modify: `api/internal/partner_brands/handler.go`
- Modify: `api/internal/partner_brands/dto.go`
- Modify: `api/internal/partner_brands/mapper.go`
- Create: `api/internal/partner_brands/service_test.go` additions (or a new `login_analytics_test.go` if `service_test.go` doesn't exist yet — check first)
- Modify: `api/internal/server/routes.go`

**Interfaces:**
- Consumes: `sqlc.Querier.GetLoginAnalyticsBreakdown` (Task 2).
- Produces: `GET /partnerbrands/{id}/login-analytics` → `[]LoginAnalyticsBreakdownResponse`.

- [ ] **Step 1: Add the response DTO**

Add to `api/internal/partner_brands/dto.go`:

```go
type LoginAnalyticsBreakdownResponse struct {
	Browser    string `json:"browser"`
	Os         string `json:"os"`
	DeviceType string `json:"device_type"`
	GeoCountry string `json:"geo_country"`
	GeoState   string `json:"geo_state"`
	GeoCity    string `json:"geo_city"`
	EventCount int    `json:"event_count"`
}
```

- [ ] **Step 2: Add the service method**

Add to `api/internal/partner_brands/service.go`:

```go
func (s *PartnerBrandService) GetLoginAnalyticsBreakdown(ctx context.Context, brandID uuid.UUID) ([]LoginAnalyticsBreakdownModel, error) {
	rows, err := s.q.GetLoginAnalyticsBreakdown(ctx, sqlc.GetLoginAnalyticsBreakdownParams{
		SubjectID:   brandID,
		SubjectType: "partner_brand",
	})
	if err != nil {
		return nil, err
	}
	return FromLoginAnalyticsBreakdownRows(rows), nil
}
```

Check this package's existing service methods (e.g. `GetPartnerBrandByID`) for the exact receiver/field names (`s.q` vs `s.querier`, etc.) and match them — don't guess if the existing convention differs.

Add the corresponding model to `api/internal/partner_brands/model.go`:

```go
type LoginAnalyticsBreakdownModel struct {
	Browser    string
	Os         string
	DeviceType string
	GeoCountry string
	GeoState   string
	GeoCity    string
	EventCount int
}
```

And the mapper to `api/internal/partner_brands/mapper.go`:

```go
func FromLoginAnalyticsBreakdownRows(rows []sqlc.GetLoginAnalyticsBreakdownRow) []LoginAnalyticsBreakdownModel {
	models := make([]LoginAnalyticsBreakdownModel, len(rows))
	for i, row := range rows {
		models[i] = LoginAnalyticsBreakdownModel{
			Browser:    fromText(row.Browser),
			Os:         fromText(row.Os),
			DeviceType: fromText(row.DeviceType),
			GeoCountry: fromText(row.GeoCountry),
			GeoState:   fromText(row.GeoState),
			GeoCity:    fromText(row.GeoCity),
			EventCount: int(row.EventCount),
		}
	}
	return models
}

func ToLoginAnalyticsBreakdownResponses(models []LoginAnalyticsBreakdownModel) []LoginAnalyticsBreakdownResponse {
	responses := make([]LoginAnalyticsBreakdownResponse, len(models))
	for i, m := range models {
		responses[i] = LoginAnalyticsBreakdownResponse{
			Browser:    m.Browser,
			Os:         m.Os,
			DeviceType: m.DeviceType,
			GeoCountry: m.GeoCountry,
			GeoState:   m.GeoState,
			GeoCity:    m.GeoCity,
			EventCount: m.EventCount,
		}
	}
	return responses
}
```

`fromText` converts whatever nullable-text type Task 2's generated `GetLoginAnalyticsBreakdownRow` uses back to a plain `string`. This is a separate, package-local helper from Task 4's `toText` (`internal/loginanalytics` and `internal/partner_brands` are different packages — an unexported function in one isn't visible from the other). Check whether `internal/partner_brands` already has an equivalent for its existing nullable joined columns (e.g. around the logo join fields in `mapper.go`) and reuse that name/convention if one exists; otherwise add to `api/internal/partner_brands/mapper.go`:

```go
func fromText(t pgtype.Text) string {
	return t.String
}
```

(adjust the parameter type to match whatever Task 2's generated code actually produced, same as Task 4's `toText`).

- [ ] **Step 3: Add the handler**

Add to `api/internal/partner_brands/handler.go`:

```go
func (h *PartnerBrandHandler) GetLoginAnalyticsBreakdown(w http.ResponseWriter, r *http.Request) {
	brandID, err := helpers.ParseUUID(r)
	if err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}
	breakdown, err := h.s.GetLoginAnalyticsBreakdown(r.Context(), brandID)
	if err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}
	helpers.WriteJSON(w, http.StatusOK, ToLoginAnalyticsBreakdownResponses(breakdown))
}
```

- [ ] **Step 4: Register the route**

Add to `api/internal/server/routes.go`, alongside the other `/partnerbrands/*` routes (near line 182):

```go
	handle("GET    "+api+"/partnerbrands/{id}/login-analytics", staffOnly(partnerBrandsHandler.GetLoginAnalyticsBreakdown))
```

- [ ] **Step 5: Write a service test**

Add to `api/internal/partner_brands/service_test.go` (check if this file exists first — if not, create it following the mocking pattern from `internal/partner_brands/auth/service_test.go`, i.e. a `fake...Querier` embedding `sqlc.Querier` and overriding only what's under test):

```go
func fixtureText(s string) pgtype.Text {
	return pgtype.Text{String: s, Valid: s != ""}
}

func TestGetLoginAnalyticsBreakdown_ReturnsMappedRows(t *testing.T) {
	brandID := uuid.New()
	q := &fakeAnalyticsQuerier{
		rows: []sqlc.GetLoginAnalyticsBreakdownRow{
			{Browser: fixtureText("Chrome"), Os: fixtureText("Android"), DeviceType: fixtureText("mobile"), GeoCountry: fixtureText("Brazil"), GeoState: fixtureText("SP"), GeoCity: fixtureText("São Paulo"), EventCount: 3},
		},
	}
	s := NewPartnerBrandService(nil, q, nil, nil) // real signature is (db helpers.PGXTransactor, q sqlc.Querier, e *sse.EventService, img *image.ImageService) — nil is fine for the 3 this test doesn't exercise

	got, err := s.GetLoginAnalyticsBreakdown(context.Background(), brandID)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(got) != 1 || got[0].Browser != "Chrome" || got[0].EventCount != 3 {
		t.Errorf("unexpected result: %+v", got)
	}
}
```

Define `fakeAnalyticsQuerier` (embedding `sqlc.Querier`, overriding `GetLoginAnalyticsBreakdown`). `fixtureText` here is a test-local helper, separate from the production `fromText` added in Step 2 — adjust its type to match whatever Task 2's generated code actually produced (same caveat as everywhere else nullable-text types are touched in this plan).

- [ ] **Step 6: Run the test suite**

Run: `cd api && go test ./internal/partner_brands/... -v`
Expected: PASS.

- [ ] **Step 7: Full build + vet + race**

Run: `cd api && go build ./... && go vet ./... && go test -race ./...`
Expected: no errors.

- [ ] **Step 8: Commit**

```bash
git add internal/partner_brands/ internal/server/routes.go
git commit -m "feat(api): add per-brand login analytics breakdown endpoint"
```

---

### Task 8: Admin frontend — types, API client, active-session badge

**Files:**
- Modify: `admin/src/features/partners/types/partnerBrands.ts` (or wherever `PartnerBrand` is defined — check the actual filename first)
- Modify: `admin/src/features/partners/api/partnerBrands.ts`
- Modify: `admin/src/features/partners/components/BrandsGrid.tsx`

**Interfaces:**
- Consumes: `GET /partnerbrands` / `GET /partners/{id}/brands` responses now include `active_sessions` (Task 6); `GET /partnerbrands/{id}/login-analytics` (Task 7).
- Produces: `PartnerBrand.active_sessions: number`; `getBrandLoginAnalytics(brandId: string): Promise<LoginAnalyticsBreakdown[]>`.

- [ ] **Step 1: Locate the exact `PartnerBrand` type file**

Run: `grep -rn "interface PartnerBrand\b" admin/src/features/partners/`
Expected: one match — the file to modify in the next step.

- [ ] **Step 2: Add the field to the type**

Add `active_sessions: number;` to the `PartnerBrand` interface found in Step 1.

- [ ] **Step 3: Add the new type + API function**

Add to `admin/src/features/partners/types/` (same file as `PartnerBrand`, or a new one if the codebase splits brand-related types into multiple files — check the existing convention first):

```typescript
export interface LoginAnalyticsBreakdown {
    browser: string;
    os: string;
    device_type: string;
    geo_country: string;
    geo_state: string;
    geo_city: string;
    event_count: number;
}
```

Add to `admin/src/features/partners/api/partnerBrands.ts` (check this file's existing functions, e.g. `getAllPartnerBrands`, for the exact `fetch`/error-handling wrapper convention used and match it):

```typescript
export async function getBrandLoginAnalytics(brandId: string): Promise<LoginAnalyticsBreakdown[]> {
    const res = await apiFetch(`/partnerbrands/${brandId}/login-analytics`);
    return res.json();
}
```

(`apiFetch` or whatever this file's actual shared fetch helper is called — check the existing functions in this file rather than assuming the name.)

- [ ] **Step 4: Add the badge to `BrandsGrid.tsx`**

Modify `admin/src/features/partners/components/BrandsGrid.tsx` — add near the brand code text (inside the card's info `Box`, right after the existing code `<Text>`):

```tsx
<HStack gap={1} mt={0.5}>
    <Box
        boxSize="6px"
        borderRadius="full"
        bg={brand.active_sessions > 0 ? "green.500" : "gray.400"}
    />
    <Text fontSize="2xs" color="muted">
        {brand.active_sessions}
    </Text>
</HStack>
```

- [ ] **Step 5: Write/extend the test**

Modify `admin/src/features/partners/components/BrandsGrid.test.tsx` (check this file exists first — if the existing test fixture builder function for a brand, e.g. `partnerBrand(overrides)`, doesn't include `active_sessions`, add it with a default of `0`). Add a test:

```typescript
it('shows the active-session count for each brand', async () => {
    // ... reuse this file's existing render/login setup, with serverBrands
    // including a brand with active_sessions: 3 via the fixture builder ...
    expect(await screen.findByText('3')).toBeInTheDocument();
});
```

Check the actual test file's existing setup helpers (`loginAs`, mock server data shape, etc.) before writing this — it should follow the same pattern as `BrandsGrid.test.tsx`'s other tests rather than introducing a new one.

- [ ] **Step 6: Run tests**

Run: `cd admin && npm test -- --run`
Expected: all pass, including the new test.

- [ ] **Step 7: Typecheck**

Run: `cd admin && npx tsc -b --noEmit`
Expected: no errors.

- [ ] **Step 8: Commit**

```bash
git add src/features/partners/
git commit -m "feat(admin): show active-session count on brand cards"
```

---

### Task 9: Admin frontend — `BrandAnalyticsDialog`

**Files:**
- Create: `admin/src/features/partners/components/BrandAnalyticsDialog.tsx`
- Create: `admin/src/features/partners/components/BrandAnalyticsDialog.test.tsx`
- Modify: `admin/src/features/partners/components/BrandsGrid.tsx`
- Modify: `admin/src/features/partners/components/index.ts` (or wherever `BrandsGrid`/`PartnerBrandFormDialog` are barrel-exported — check the actual barrel file)

**Interfaces:**
- Consumes: `getBrandLoginAnalytics` (Task 8).
- Produces: `<BrandAnalyticsDialog brand={PartnerBrand | null} onClose={() => void} />`.

- [ ] **Step 1: Write the failing test**

Create `admin/src/features/partners/components/BrandAnalyticsDialog.test.tsx`, following `admin/src/features/standards/components/PmsGrid.test.tsx`'s mocking pattern exactly (mock the API module, render with `Provider`+`LanguageProvider`, assert on rendered text):

```typescript
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import type { PartnerBrand } from '@/features/partners';
import { Provider } from '@/components/ui/provider';
import { LanguageProvider } from '@/i18n';
import { BrandAnalyticsDialog } from './BrandAnalyticsDialog';

const { getBrandLoginAnalyticsMock } = vi.hoisted(() => ({
    getBrandLoginAnalyticsMock: vi.fn(),
}));

vi.mock('@/features/partners/api', async (importOriginal) => ({
    ...(await importOriginal<object>()),
    getBrandLoginAnalytics: getBrandLoginAnalyticsMock,
}));

function brand(overrides: Partial<PartnerBrand> = {}): PartnerBrand {
    return {
        id: 'brand-1',
        partner_id: 'partner-1',
        name: 'Nova Safra',
        logo_image_id: '',
        code: '1234',
        can_sell_brs: false,
        is_default_brs_brand: false,
        active_sessions: 2,
        created_at: '2026-01-01T00:00:00Z',
        updated_at: '2026-01-01T00:00:00Z',
        ...overrides,
    };
}

beforeEach(() => {
    vi.clearAllMocks();
});

describe('BrandAnalyticsDialog', () => {
    it('renders the browser/os/device breakdown for the given brand', async () => {
        getBrandLoginAnalyticsMock.mockResolvedValue([
            { browser: 'Chrome', os: 'Android', device_type: 'mobile', geo_country: 'Brazil', geo_state: 'SP', geo_city: 'São Paulo', event_count: 5 },
        ]);

        render(
            <Provider>
                <LanguageProvider>
                    <BrandAnalyticsDialog brand={brand()} onClose={() => {}} />
                </LanguageProvider>
            </Provider>,
        );

        expect(await screen.findByText('Chrome')).toBeInTheDocument();
        expect(screen.getByText('Android')).toBeInTheDocument();
        expect(screen.getByText('5')).toBeInTheDocument();
        // City is labeled approximate per the spec's accuracy caveat.
        expect(screen.getByText(/approximate/i)).toBeInTheDocument();
    });

    it('renders nothing (dialog closed) when brand is null', () => {
        render(
            <Provider>
                <LanguageProvider>
                    <BrandAnalyticsDialog brand={null} onClose={() => {}} />
                </LanguageProvider>
            </Provider>,
        );
        expect(screen.queryByText('Chrome')).not.toBeInTheDocument();
    });
});
```

Check this admin app's i18n dictionary (`src/i18n/translations/*.ts`) for whether an "approximate" or similar existing key already fits this UI copy before hardcoding new English text — add a new dict key (`brandAnalytics.cityApproximate` or similar, in all languages this app supports) if none fits, following the `i18n` note in the project's `CLAUDE.md`.

- [ ] **Step 2: Run to verify it fails**

Run: `cd admin && npx vitest run src/features/partners/components/BrandAnalyticsDialog.test.tsx`
Expected: FAIL — module doesn't exist.

- [ ] **Step 3: Implement `BrandAnalyticsDialog.tsx`**

Structurally mirror `admin/src/features/standards/components/PmsGrid.tsx` (standalone `Dialog.Root`, `open = !!brand`, load-on-open effect, loading/error states):

```tsx
import { useCallback, useEffect, useState } from "react";
import { Box, Dialog, Flex, Portal, Spinner, Table, Text, Button } from "@chakra-ui/react";
import { ErrorState } from "@/components/common";
import { type PartnerBrand, getBrandLoginAnalytics, type LoginAnalyticsBreakdown } from "@/features/partners";
import { useLanguage } from "@/i18n";

interface Props {
    brand: PartnerBrand | null;
    onClose: () => void;
}

export function BrandAnalyticsDialog({ brand, onClose }: Props) {
    const { t } = useLanguage();
    const open = !!brand;
    const brandId = brand?.id ?? null;

    const [rows, setRows] = useState<LoginAnalyticsBreakdown[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const load = useCallback(async (id: string) => {
        setIsLoading(true);
        try {
            const fresh = await getBrandLoginAnalytics(id);
            setRows(fresh);
            setError(null);
        } catch {
            setError(t('brandAnalytics.loadError'));
        } finally {
            setIsLoading(false);
        }
    }, [t]);

    useEffect(() => {
        if (!brandId) return;
        void load(brandId);
    }, [brandId, load]);

    return (
        <Dialog.Root open={open} onOpenChange={({ open }) => !open && onClose()}>
            <Dialog.Positioner overflowY="auto" alignItems="flex-start" py={4}>
                <Dialog.Backdrop />
                <Dialog.Content borderRadius="2xl" p={2} my="auto" maxH="calc(100dvh - 2rem)" overflowY="auto" maxW="640px">
                    <Dialog.Header>
                        <Dialog.Title>{brand?.name}</Dialog.Title>
                    </Dialog.Header>
                    <Dialog.Body>
                        <Text fontSize="xs" color="muted" mb={3}>
                            {t('brandAnalytics.cityApproximate')}
                        </Text>

                        {isLoading ? (
                            <Flex align="center" justify="center" w="full" minH="120px">
                                <Spinner size="lg" />
                            </Flex>
                        ) : error ? (
                            <ErrorState message={error} onRetry={() => brandId && load(brandId)} />
                        ) : (
                            <Box borderRadius="xl" border="1px solid" borderColor="border" overflow="auto">
                                <Table.Root minW="480px">
                                    <Table.Header>
                                        <Table.Row bg={{ _light: "pasture.50", _dark: "pasture.900" }}>
                                            <Table.ColumnHeader>{t('brandAnalytics.browser')}</Table.ColumnHeader>
                                            <Table.ColumnHeader>{t('brandAnalytics.os')}</Table.ColumnHeader>
                                            <Table.ColumnHeader>{t('brandAnalytics.device')}</Table.ColumnHeader>
                                            <Table.ColumnHeader>{t('brandAnalytics.location')}</Table.ColumnHeader>
                                            <Table.ColumnHeader>{t('brandAnalytics.count')}</Table.ColumnHeader>
                                        </Table.Row>
                                    </Table.Header>
                                    <Table.Body>
                                        {rows.map((row, i) => (
                                            <Table.Row key={i}>
                                                <Table.Cell>{row.browser || "—"}</Table.Cell>
                                                <Table.Cell>{row.os || "—"}</Table.Cell>
                                                <Table.Cell>{row.device_type || "—"}</Table.Cell>
                                                <Table.Cell>
                                                    {[row.geo_city, row.geo_state, row.geo_country].filter(Boolean).join(", ") || "—"}
                                                </Table.Cell>
                                                <Table.Cell>{row.event_count}</Table.Cell>
                                            </Table.Row>
                                        ))}
                                    </Table.Body>
                                </Table.Root>
                            </Box>
                        )}
                    </Dialog.Body>
                    <Dialog.Footer>
                        <Button variant="ghost" color="muted" onClick={onClose}>
                            {t('common.close')}
                        </Button>
                    </Dialog.Footer>
                    <Dialog.CloseTrigger />
                </Dialog.Content>
            </Dialog.Positioner>
        </Dialog.Root>
    );
}
```

Add the new i18n keys (`brandAnalytics.*`) to every language file this app supports (check `src/i18n/translations/` for the full list — likely `pt.ts`, `en.ts`, matching the project's Portuguese-first convention noted in `CLAUDE.md`).

- [ ] **Step 4: Run to verify it passes**

Run: `cd admin && npx vitest run src/features/partners/components/BrandAnalyticsDialog.test.tsx`
Expected: PASS.

- [ ] **Step 5: Wire it into `BrandsGrid.tsx`**

Add state (`const [analyticsBrand, setAnalyticsBrand] = useState<PartnerBrand | null>(null);`), an icon button in each card's action `HStack` (alongside Standards/Edit/Delete — pick an icon distinct from the existing ones, e.g. `LuBarChart2` from `react-icons/lu`) calling `setAnalyticsBrand(brand)`, and render `<BrandAnalyticsDialog brand={analyticsBrand} onClose={() => setAnalyticsBrand(null)} />` alongside the existing `<PartnerBrandFormDialog>` at the bottom of the component.

Export `BrandAnalyticsDialog` from the barrel file located in Step-1-of-this-task's search (or `admin/src/features/partners/components/index.ts` if that's where `BrandsGrid` etc. are exported from).

- [ ] **Step 6: Run the full admin test suite**

Run: `cd admin && npm test -- --run`
Expected: all pass.

- [ ] **Step 7: Typecheck + lint**

Run: `cd admin && npx tsc -b --noEmit && npm run lint`
Expected: no new errors (pre-existing lint errors in `color-mode.tsx`/`toaster.tsx` are unrelated — don't fix those here).

- [ ] **Step 8: Browser-verify**

Follow the `run-sator` skill's fixture-mount pattern (temporarily swap `admin/src/main.tsx` to mount `<BrandsGrid>` or `<BrandAnalyticsDialog>` directly with fixture data, screenshot via the `playwright-firefox` skill, then restore `main.tsx` exactly) to confirm the badge and dialog render correctly, since this is new UI. Restore `main.tsx` and diff it against git before finishing.

- [ ] **Step 9: Commit**

```bash
git add src/features/partners/
git commit -m "feat(admin): add brand login-analytics breakdown dialog"
```

---

### Task 10: App frontend — send client timezone on login

**Files:**
- Modify: `app/src/features/auth/api/auth.ts` (or wherever the `login(code)` API call is defined — check the actual filename first)
- Modify: `app/src/features/auth/api/auth.test.ts`

**Interfaces:**
- Produces: the login request body includes `client_timezone` derived from `Intl.DateTimeFormat().resolvedOptions().timeZone`.

- [ ] **Step 1: Locate the login API function**

Run: `grep -rn "export async function login" app/src/features/auth/`
Expected: one match — the file to modify.

- [ ] **Step 2: Write the failing test**

In the corresponding test file, add:

```typescript
it('sends the browser timezone in the login request body', async () => {
    fetchMock.mockResolvedValueOnce({ ok: true, json: async () => ({}) } as Response);

    await login({ code: 'ABCD' });

    const [, options] = fetchMock.mock.calls[0];
    const body = JSON.parse(options.body as string);
    expect(body.client_timezone).toBe(Intl.DateTimeFormat().resolvedOptions().timeZone);
});
```

Check this test file's existing `fetch` mocking convention (global `fetch` spy vs. a wrapped client) before writing this — match whatever pattern its other tests already use rather than introducing a new one.

- [ ] **Step 3: Run to verify it fails**

Run: `cd app && npx vitest run src/features/auth/api/auth.test.ts`
Expected: FAIL — `client_timezone` missing from the sent body.

- [ ] **Step 4: Add the field to the request body**

Modify the `login` function to include `client_timezone: Intl.DateTimeFormat().resolvedOptions().timeZone` in the JSON body it sends, alongside the existing `code` field.

- [ ] **Step 5: Run to verify it passes**

Run: `cd app && npx vitest run src/features/auth/api/auth.test.ts`
Expected: PASS.

- [ ] **Step 6: Full app test suite + typecheck**

Run: `cd app && npm test -- --run && npx tsc -b --noEmit`
Expected: all pass, no type errors.

- [ ] **Step 7: Commit**

```bash
git add src/features/auth/
git commit -m "feat(app): send browser timezone on brand login"
```

---

### Task 11: Legal documents — split per-app + LGPD disclosure + version bump

**Files:**
- Modify: `admin/src/features/legal/assets/PRIVACY_POLICY.{pt,en,es}.md`
- Modify: `admin/src/features/legal/assets/TERMS_OF_USE.{pt,en,es}.md`
- Modify: `admin/src/features/legal/documents.ts`
- Modify: `app/src/features/legal/assets/PRIVACY_POLICY.{pt,en,es}.md`
- Modify: `app/src/features/legal/assets/TERMS_OF_USE.{pt,en,es}.md`
- Modify: `app/src/features/legal/documents.ts`

**This task is a content-drafting task, not a code task** — flagged in the spec as a draft for legal review, not a certified legal document. The instructions below give an exact required-content checklist per document (so nothing is vague or left to guess), rather than pre-written final prose, since hand-writing full multi-paragraph legal copy in three languages inside this plan would be both enormous and worse-quality than drafting it directly against each document's actual current content.

- [ ] **Step 1: Read both apps' current documents side by side**

Run: `diff admin/src/features/legal/assets/PRIVACY_POLICY.pt.md app/src/features/legal/assets/PRIVACY_POLICY.pt.md`
Expected: no output (they're currently identical) — confirms the starting point before splitting. Repeat for `.en.md`, `.es.md`, and both `TERMS_OF_USE.*.md` files.

- [ ] **Step 2: Rewrite admin's Privacy Policy (all 3 languages)**

For each of `admin/src/features/legal/assets/PRIVACY_POLICY.{pt,en,es}.md`, rewrite to:
- Remove every reference to "Sator" (the customer app) — this document describes **Sator Admin only**.
- Keep all sections describing staff data (name, email, password, avatar, role) and admin-managed data (brands, partners, cultivars, logos, other users) — these are admin-only already in the current shared doc's §3.1.
- Remove the §3.1 "Sator" subsection entirely (brand-code auth, farm name, cultivar/report data, offline PDF generation — none of that applies to admin).
- Remove the feedback section's brand/access-code mention — admin feedback is always tied to a staff name+email.
- Keep §4 (automatically collected data: IP, approximate geo, language, OS, browser, timestamps, technical diagnostics, auth/session records, cookies) — this applies to admin's own staff logins too, unchanged.
- Remove references to Vercel Analytics if admin doesn't actually use it (check `admin/index.html`/`admin/src/main.tsx` for a `@vercel/analytics` import — the current shared doc's §6 vendor list may have been written for `app` and merely copied over) — only list vendors admin's own code actually integrates with.
- Update the "Última atualização"/"Last updated" date at the top to the ship date.
- Update §16 (Acceptance) to reference "Sator Admin" only.

- [ ] **Step 3: Rewrite app's Privacy Policy (all 3 languages)**

For each of `app/src/features/legal/assets/PRIVACY_POLICY.{pt,en,es}.md`, rewrite to:
- Remove every reference to "Sator Admin" — this document describes **Sator (the customer app) only**.
- Keep the §3.1 "Sator" subsection (brand-code auth, farm name, cultivar data, offline PDF generation) as the *only* "data provided by the user" section (remove the admin-staff subsection: name/email/password/avatar/role/managed entities — none of that applies to `app`'s brand-code auth).
- Keep the feedback section's brand/access-code identification wording (drop the admin name+email variant).
- Keep §4 (automatically collected data), and **add** to that list: device type (mobile/tablet/desktop), and the browser's reported timezone — both new to this feature.
- **Add** an explicit new subsection (or extend §4) stating: this data is now also retained historically (not only used transiently for security/session purposes) to analyze aggregate usage patterns (e.g. what fraction of logins are mobile) and improve the product — reference §5's existing "análise estatística de utilização" (statistical usage analysis) purpose, which already covers this use case, but make the *retention* explicit since the current wording could be read as only covering point-in-time technical/security use.
- Confirm §6's vendor list (Railway, Vercel, Cloudflare R2, email provider) still matches what `app`'s own code actually integrates with (same check as Step 2, for the app side).
- Update the "Última atualização"/"Last updated" date at the top to the ship date.
- Update §16 (Acceptance) to reference "Sator" (the app) only.

- [ ] **Step 4: Rewrite both apps' Terms of Use, same split**

Apply the same per-app split logic (remove cross-references to the other app, keep only what's relevant to that app's own users) to `TERMS_OF_USE.{pt,en,es}.md` in both `admin/src/features/legal/assets/` and `app/src/features/legal/assets/`. Read each current file first to identify its actual cross-references before editing (don't assume the Privacy Policy's specific cross-reference list maps 1:1 onto the Terms document's structure).

- [ ] **Step 5: Bump `LEGAL_VERSION` in both apps**

Modify `admin/src/features/legal/documents.ts` and `app/src/features/legal/documents.ts` — change:

```typescript
export const LEGAL_VERSION = "2026-07-23";
```

to the ship date of this change (e.g. `"2026-08-01"` or whatever the actual merge date turns out to be — use the real date, not a placeholder). This is what forces every existing user to re-accept given the material content change, per that file's own comment.

- [ ] **Step 6: Verify rendering**

Run (from `admin/` and separately from `app/`): `npm run dev`, navigate to the legal page (`/legal/privacy` and `/legal/terms` routes, or however `LegalPage.tsx` is routed — check `App.tsx`) in a browser via the `playwright-firefox` skill, and visually confirm both documents render without broken markdown (headers, lists, links all intact) in at least the `pt` locale for each app.

- [ ] **Step 7: Run both apps' full test suites**

Run: `cd admin && npm test -- --run` and `cd app && npm test -- --run`
Expected: all pass — in particular, any existing test asserting `LEGAL_VERSION` or exercising `AcceptTerms`/`useLegalAcceptance` (check `useLegalAcceptance`-adjacent test files in both apps) should still pass, since a version bump forcing re-acceptance is the intended, tested behavior of that hook.

- [ ] **Step 8: Commit**

```bash
git add admin/src/features/legal/ app/src/features/legal/
git commit -m "docs(legal): split privacy policy and terms of use per app, add login-analytics disclosure"
```

---

## Self-Review Notes

- **Spec coverage:** every spec section has a task — Backend (Tasks 1-7), Admin UI (Tasks 8-9), app timezone field (Task 10), Legal (Task 11). The spec's Non-goals (no SSE push, no dedup, no retention job, no per-device management, no staff analytics) are respected by construction — no task builds any of them.
- **Type consistency:** `Login`'s signature (`code, clientIP, userAgent, clientTimezone string`) is introduced in Task 5 and used consistently in that same task's handler/test changes. `analyticsRecorder` (Task 5) vs. `GeoLookuper` (Task 4) are two distinct small interfaces at two different package boundaries — intentional, not a naming inconsistency (one abstracts the recorder from `partnerauth`'s point of view, the other abstracts geo lookup from `loginanalytics`'s point of view).
- **Known follow-ups intentionally left to the implementer** (flagged inline at point of use, not silently assumed): the exact generated sqlc nullable-text type (`pgtype.Text` assumed, confirm against Task 2's generated output), the exact `mileusna/useragent` struct field names (assumed `.Name`/`.OS`/`.Mobile`/`.Tablet`/`.Desktop`/`.Bot`, confirm against `go doc`), and the exact test `.mmdb` fixture location (a locate-and-use command is given rather than a hardcoded path, since the exact module cache layout can't be verified without running it).

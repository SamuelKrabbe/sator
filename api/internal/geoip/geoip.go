package geoip

import (
	"context"
	"log/slog"
	"net/http"
	"net/netip"
	"os"
	"sync"
	"time"

	"github.com/SamuelKrabbe/calculadora-spv/back/config"
	geoip2 "github.com/oschwald/geoip2-golang/v2"
)

const refreshInterval = 7 * 24 * time.Hour

// cgnat is RFC 6598 carrier-grade NAT space. It is neither private nor
// routable to a user: mobile traffic behind it resolves to the carrier's
// regional hub, which is a confident wrong answer rather than a useful one.
var cgnat = netip.MustParsePrefix("100.64.0.0/10")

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

	// Whether geo resolves at all is decided once, here, and every later
	// failure is a silent empty string — so say plainly which state we ended
	// up in rather than leaving an operator to guess from blank columns.
	if r, err := geoip2.Open(cfg.GeoIPDBPath); err != nil {
		logger.Warn("geoip: database unavailable, geo lookup disabled", "path", cfg.GeoIPDBPath, "error", err)
	} else {
		u.reader = r
		logger.Info("geoip: database loaded", "path", cfg.GeoIPDBPath, "build_epoch", r.Metadata().BuildEpoch)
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
			if u.cfg.MaxMindAccountID == "" || u.cfg.MaxMindLicenseKey == "" {
				continue
			}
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

	if resp.StatusCode != http.StatusOK {
		return &downloadError{status: resp.Status}
	}

	return extractMmdbToPath(resp.Body, u.cfg.GeoIPDBPath)
}

type downloadError struct{ status string }

func (e *downloadError) Error() string {
	return "geoip: MaxMind download returned " + e.status
}

// Lookup returns city/state/country for ip, or all-empty strings (not an
// error) when the database is unavailable or the IP is private/reserved/
// unparseable — dev environments and internal traffic hit this constantly
// and it shouldn't spam error logs.
func (u *Updater) Lookup(ip string) (city, state, country string, err error) {
	addr, parseErr := netip.ParseAddr(ip)
	if parseErr != nil {
		return "", "", "", nil
	}
	addr = addr.Unmap()
	if addr.IsPrivate() || addr.IsLoopback() || addr.IsLinkLocalUnicast() ||
		addr.IsUnspecified() || cgnat.Contains(addr) {
		return "", "", "", nil
	}

	u.mu.RLock()
	reader := u.reader
	u.mu.RUnlock()
	if reader == nil {
		return "", "", "", nil
	}

	record, err := reader.City(addr)
	if err != nil || record == nil {
		return "", "", "", nil
	}

	// Subdivisions run largest to smallest, so the first entry is the state
	// (SP for São Paulo), not the municipality.
	if len(record.Subdivisions) > 0 {
		state = name(record.Subdivisions[0].Names)
	}
	return name(record.City.Names), state, name(record.Country.Names), nil
}

// name prefers the English label because it's the one MaxMind populates for
// every entity; pt-BR exists only for a subset.
func name(n geoip2.Names) string {
	if n.English != "" {
		return n.English
	}
	return n.BrazilianPortuguese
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

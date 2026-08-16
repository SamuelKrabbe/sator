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

// RFC 6598 carrier-grade NAT: resolves to the carrier's regional hub, which is a
// confident wrong answer rather than a useful one.
var cgnat = netip.MustParsePrefix("100.64.0.0/10")

// Updater holds the current GeoLite2-City reader and keeps it refreshed.
type Updater struct {
	cfg    *config.Config
	logger *slog.Logger

	mu     sync.RWMutex
	reader *geoip2.Reader

	stop chan struct{}
}

// Missing MaxMind credentials degrade lookups to "unavailable" rather than failing
// startup, which is the normal shape for local dev.
func NewUpdater(cfg *config.Config, logger *slog.Logger) *Updater {
	u := &Updater{cfg: cfg, logger: logger, stop: make(chan struct{})}

	if _, err := os.Stat(cfg.GeoIPDBPath); err != nil {
		if cfg.MaxMindAccountID == "" || cfg.MaxMindLicenseKey == "" {
			logger.Warn("geoip: no database file and no MaxMind credentials configured, geo lookup disabled")
		} else if err := u.download(context.Background()); err != nil {
			logger.Error("geoip: initial database download failed, geo lookup disabled until next refresh", "error", err)
		}
	}

	// Say plainly which state we ended in: every later failure is a silent empty string.
	if r, err := geoip2.Open(cfg.GeoIPDBPath); err != nil {
		logger.Warn("geoip: database unavailable, geo lookup disabled", "path", cfg.GeoIPDBPath, "error", err)
	} else {
		u.reader = r
		logger.Info("geoip: database loaded", "path", cfg.GeoIPDBPath, "build_epoch", r.Metadata().BuildEpoch)
	}

	go u.refreshLoop()
	return u
}

// Test-only: opens a given .mmdb directly, skipping download and config.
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

// MaxMind wants HTTP Basic auth, account ID as user and license key as password.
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

// Unavailable database or a private/reserved IP returns empty strings, not an error:
// dev and internal traffic hit this constantly and must not spam the error log.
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

	// Subdivisions run largest first, so entry zero is the state, not the municipality.
	if len(record.Subdivisions) > 0 {
		state = name(record.Subdivisions[0].Names)
	}
	return name(record.City.Names), state, name(record.Country.Names), nil
}

// English is the only label MaxMind fills for every entity; pt-BR covers a subset.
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

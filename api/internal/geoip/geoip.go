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

// CGNAT da RFC 6598: resolve para o hub regional da operadora, uma resposta errada
// com confiança, não útil.
var cgnat = netip.MustParsePrefix("100.64.0.0/10")

// Updater guarda o leitor GeoLite2-City atual e o mantém atualizado.
type Updater struct {
	cfg    *config.Config
	logger *slog.Logger

	mu     sync.RWMutex
	reader *geoip2.Reader

	stop chan struct{}
}

// NewUpdater sem credenciais da MaxMind deixa as buscas "unavailable" em vez de
// derrubar a inicialização, o caso normal no dev local.
func NewUpdater(cfg *config.Config, logger *slog.Logger) *Updater {
	u := &Updater{cfg: cfg, logger: logger, stop: make(chan struct{})}

	if _, err := os.Stat(cfg.GeoIPDBPath); err != nil {
		if cfg.MaxMindAccountID == "" || cfg.MaxMindLicenseKey == "" {
			logger.Warn("geoip: no database file and no MaxMind credentials configured, geo lookup disabled")
		} else if err := u.download(context.Background()); err != nil {
			logger.Error("geoip: initial database download failed, geo lookup disabled until next refresh", "error", err)
		}
	}

	// Diz claramente em que estado terminamos: toda falha seguinte é uma string vazia silenciosa.
	if r, err := geoip2.Open(cfg.GeoIPDBPath); err != nil {
		logger.Warn("geoip: database unavailable, geo lookup disabled", "path", cfg.GeoIPDBPath, "error", err)
	} else {
		u.reader = r
		logger.Info("geoip: database loaded", "path", cfg.GeoIPDBPath, "build_epoch", r.Metadata().BuildEpoch)
	}

	go u.refreshLoop()
	return u
}

// Só para teste: abre um .mmdb direto, sem download nem config.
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

// A MaxMind exige HTTP Basic auth: account ID como usuário e license key como senha.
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

// Lookup devolve strings vazias, não erro, sem banco ou com IP privado/reservado: dev e
// tráfego interno caem nisso o tempo todo e não podem lotar o log de erros.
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

	// As subdivisões vêm da maior para a menor, então a entrada zero é o estado, não o município.
	if len(record.Subdivisions) > 0 {
		state = name(record.Subdivisions[0].Names)
	}
	return name(record.City.Names), state, name(record.Country.Names), nil
}

// Inglês é o único rótulo que a MaxMind preenche para toda entidade; pt-BR cobre parte.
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

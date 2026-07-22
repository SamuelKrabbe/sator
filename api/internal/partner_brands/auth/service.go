package partnerauth

import (
	"context"
	"sync"
	"time"

	"github.com/SamuelKrabbe/calculadora-spv/back/config"
	genericauth "github.com/SamuelKrabbe/calculadora-spv/back/internal/auth"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
)

const SubjectType = "partner_brand"

// Distinct from the staff-user cookie names — see userauth.AuthCookieName.
const (
	AuthCookieName    = "brand_auth_token"
	RefreshCookieName = "brand_refresh_token"
)

// Lightweight In-Memory IP Rate Limiter
type loginAttempt struct {
	count     int
	expiresAt time.Time
}

type rateLimiter struct {
	mut      sync.Mutex
	attempts map[string]loginAttempt
	maxTries int
	window   time.Duration
}

func newRateLimiter(maxTries int, window time.Duration) *rateLimiter {
	return &rateLimiter{
		attempts: make(map[string]loginAttempt),
		maxTries: maxTries,
		window:   window,
	}
}

func (rl *rateLimiter) allow(ip string) error {
	rl.mut.Lock()
	defer rl.mut.Unlock()

	now := time.Now()
	attempt, exists := rl.attempts[ip]

	if !exists || now.After(attempt.expiresAt) {
		rl.attempts[ip] = loginAttempt{count: 1, expiresAt: now.Add(rl.window)}
		return nil
	}

	if attempt.count >= rl.maxTries {
		return myerrors.ErrRateLimitExceeded
	}

	attempt.count++
	rl.attempts[ip] = attempt
	return nil
}

func (rl *rateLimiter) reset(ip string) {
	rl.mut.Lock()
	defer rl.mut.Unlock()
	delete(rl.attempts, ip)
}

type PartnerAuthService struct {
	a      *genericauth.AuthService
	q      sqlc.Querier
	cfg    *config.Config
	rl     *rateLimiter
	global *rateLimiter
}

func NewPartnerAuthService(
	a *genericauth.AuthService,
	q sqlc.Querier,
	cfg *config.Config,
) *PartnerAuthService {
	return &PartnerAuthService{
		a:   a,
		q:   q,
		cfg: cfg,
		rl:  newRateLimiter(5, 15*time.Minute), // 5 attempts per 15 minutes, per IP
		// Backstop for a spoofed/rotating client IP (see handler.go): caps
		// total login attempts across ALL brand codes regardless of the
		// claimed source IP, since the 10,000-value 4-digit code space is
		// brute-forceable in seconds without one.
		global: newRateLimiter(50, 15*time.Minute),
	}
}

const globalRateLimitKey = "global"

func (s *PartnerAuthService) Login(
	ctx context.Context,
	code, clientIP string,
) (AuthBrandModel, string, string, error) {
	if err := s.rl.allow(clientIP); err != nil {
		return AuthBrandModel{}, "", "", err
	}
	if err := s.global.allow(globalRateLimitKey); err != nil {
		return AuthBrandModel{}, "", "", err
	}

	if len(code) != 4 {
		return AuthBrandModel{}, "", "", myerrors.ErrBrandCodeLength
	}

	brand, err := s.q.GetPartnerBrandByCode(ctx, code)
	if err != nil {
		return AuthBrandModel{}, "", "", myerrors.ErrInvalidBrandCode
	}

	s.rl.reset(clientIP)

	if !brand.PartnerIsActive {
		return AuthBrandModel{}, "", "", myerrors.ErrPartnerInactive
	}

	subj := genericauth.Subject{
		ID:      brand.ID.String(),
		Type:    SubjectType,
		IsOwner: false,
	}

	accessToken, err := s.a.GenerateAccessToken(subj)
	if err != nil {
		return AuthBrandModel{}, "", "", err
	}

	refreshToken, err := s.a.GenerateRefreshToken(ctx, brand.ID.String(), SubjectType)
	if err != nil {
		return AuthBrandModel{}, "", "", err
	}

	return FromGetPartnerBrandByCodeRowToAuthBrandModel(brand), accessToken, refreshToken, nil
}

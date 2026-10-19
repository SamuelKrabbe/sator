package partnerauth

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/SamuelKrabbe/calculadora-spv/back/config"
	genericauth "github.com/SamuelKrabbe/calculadora-spv/back/internal/auth"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

const SubjectType = genericauth.PartnerBrandSubjectType

// Distinct from the staff-user cookie names — see userauth.AuthCookieName.
const (
	AuthCookieName    = "brand_auth_token"
	RefreshCookieName = "brand_refresh_token"
)

// The subset of loginanalytics.Recorder used here; exists so tests can spy.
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
		rl:       genericauth.NewRateLimiter(5, 15*time.Minute), // 5 attempts per 15 minutes, per IP or IPv6 /64
		// Global cap behind the per-IP one: the 4-digit code space is 10,000 wide and
		// falls in minutes to an attacker rotating addresses.
		global: genericauth.NewRateLimiter(globalFailureBudget, 15*time.Minute),
	}
}

const (
	globalRateLimitKey = "global"
	// Far above honest mistyping, which never reaches a fifth of it in a window.
	globalFailureBudget = 100
)

func (s *PartnerAuthService) Login(
	ctx context.Context,
	code, clientIP, userAgent, clientTimezone, origin string,
) (AuthBrandModel, string, string, error) {
	ipKey := genericauth.RateLimitKey(clientIP)
	if err := s.rl.Allow(ipKey); err != nil {
		return AuthBrandModel{}, "", "", err
	}
	if s.global.Exhausted(globalRateLimitKey) {
		return AuthBrandModel{}, "", "", myerrors.ErrRateLimitExceeded
	}

	if len(code) != 4 {
		return AuthBrandModel{}, "", "", myerrors.ErrBrandCodeLength
	}

	brand, err := s.q.GetBrandSessionByCode(ctx, code)
	if err != nil {
		// Every wrong code charges: an attacker rotating addresses stops short of each
		// per-IP limit, so charging only exhausted IPs never reached the backstop.
		_ = s.global.Allow(globalRateLimitKey)
		return AuthBrandModel{}, "", "", myerrors.ErrInvalidBrandCode
	}

	// Locked, a test code answers as a wrong one, before anything else reveals it exists.
	if brand.IsTest {
		if _, err := s.q.ConsumeTestCodeUnlock(ctx, brand.ID); err != nil {
			if !errors.Is(err, pgx.ErrNoRows) {
				return AuthBrandModel{}, "", "", fmt.Errorf("consuming test code unlock: %w", err)
			}
			_ = s.global.Allow(globalRateLimitKey)
			return AuthBrandModel{}, "", "", myerrors.ErrInvalidBrandCode
		}
	}

	s.rl.Reset(ipKey)

	if !brand.PartnerIsActive {
		return AuthBrandModel{}, "", "", myerrors.ErrPartnerInactive
	}

	subj := genericauth.Subject{
		ID:          brand.ID.String(),
		Type:        SubjectType,
		IsSuperuser: false,
	}

	accessToken, err := s.a.GenerateAccessToken(subj, origin)
	if err != nil {
		return AuthBrandModel{}, "", "", err
	}

	refreshToken, err := s.a.GenerateRefreshToken(ctx, brand.ID.String(), SubjectType)
	if err != nil {
		return AuthBrandModel{}, "", "", err
	}

	// Recorded only once both tokens exist, so a partially-failed login
	// never leaves an analytics row claiming a session that never started.
	// A test code's logins are staff's own devices: nothing worth keeping about them.
	if s.recorder != nil && !brand.IsTest {
		s.recorder.RecordLogin(ctx, brand.ID, SubjectType, clientIP, userAgent, clientTimezone)
	}

	return FromBrandSessionByCodeRow(brand), accessToken, refreshToken, nil
}

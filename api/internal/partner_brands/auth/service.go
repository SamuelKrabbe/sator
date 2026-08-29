package partnerauth

import (
	"context"
	"time"

	"github.com/SamuelKrabbe/calculadora-spv/back/config"
	genericauth "github.com/SamuelKrabbe/calculadora-spv/back/internal/auth"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
	"github.com/google/uuid"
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
		rl:       genericauth.NewRateLimiter(5, 15*time.Minute), // 5 attempts per 15 minutes, per IP
		// Global cap behind the per-IP one: the 4-digit code space is 10,000 wide and
		// falls in seconds to an attacker rotating their claimed IP.
		global: genericauth.NewRateLimiter(50, 15*time.Minute),
	}
}

const globalRateLimitKey = "global"

func (s *PartnerAuthService) Login(
	ctx context.Context,
	code, clientIP, userAgent, clientTimezone string,
) (AuthBrandModel, string, string, error) {
	justExhausted, err := s.rl.AllowReportingExhaustion(clientIP)
	if err != nil {
		// Only a burnt-out IP charges the backstop, and only once: ordinary mistyping
		// must never move the bucket that closes brand login for everyone.
		if justExhausted {
			_ = s.global.Allow(globalRateLimitKey)
		}
		return AuthBrandModel{}, "", "", err
	}
	// The backstop defends a 10,000-wide code space against an attacker rotating IPs;
	// it takes 50 exhausted IPs inside the window to reach it.
	if s.global.Exhausted(globalRateLimitKey) {
		return AuthBrandModel{}, "", "", myerrors.ErrRateLimitExceeded
	}

	if len(code) != 4 {
		return AuthBrandModel{}, "", "", myerrors.ErrBrandCodeLength
	}

	brand, err := s.q.GetPartnerBrandByCode(ctx, code)
	if err != nil {
		return AuthBrandModel{}, "", "", myerrors.ErrInvalidBrandCode
	}

	s.rl.Reset(clientIP)

	if !brand.PartnerIsActive {
		return AuthBrandModel{}, "", "", myerrors.ErrPartnerInactive
	}

	subj := genericauth.Subject{
		ID:          brand.ID.String(),
		Type:        SubjectType,
		IsSuperuser: false,
	}

	accessToken, err := s.a.GenerateAccessToken(subj)
	if err != nil {
		return AuthBrandModel{}, "", "", err
	}

	refreshToken, err := s.a.GenerateRefreshToken(ctx, brand.ID.String(), SubjectType)
	if err != nil {
		return AuthBrandModel{}, "", "", err
	}

	// Recorded only once both tokens exist, so a partially-failed login
	// never leaves an analytics row claiming a session that never started.
	if s.recorder != nil {
		s.recorder.RecordLogin(ctx, brand.ID, SubjectType, clientIP, userAgent, clientTimezone)
	}

	return FromGetPartnerBrandByCodeRowToAuthBrandModel(brand), accessToken, refreshToken, nil
}

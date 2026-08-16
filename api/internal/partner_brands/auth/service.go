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
		rl:       genericauth.NewRateLimiter(5, 15*time.Minute), // 5 attempts per 15 minutes, per IP
		// Backstop for a spoofed/rotating client IP (see handler.go): caps
		// total login attempts across ALL brand codes regardless of the
		// claimed source IP, since the 10,000-value 4-digit code space is
		// brute-forceable in seconds without one.
		global: genericauth.NewRateLimiter(50, 15*time.Minute),
	}
}

const globalRateLimitKey = "global"

func (s *PartnerAuthService) Login(
	ctx context.Context,
	code, clientIP, userAgent, clientTimezone string,
) (AuthBrandModel, string, string, error) {
	if err := s.rl.Allow(clientIP); err != nil {
		return AuthBrandModel{}, "", "", err
	}
	if err := s.global.Allow(globalRateLimitKey); err != nil {
		return AuthBrandModel{}, "", "", err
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

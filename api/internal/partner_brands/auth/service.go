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

// Nomes distintos dos cookies de usuário staff; veja userauth.AuthCookieName.
const (
	AuthCookieName    = "brand_auth_token"
	RefreshCookieName = "brand_refresh_token"
)

// A fatia de loginanalytics.Recorder usada aqui; existe para os testes espionarem.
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
		rl:       genericauth.NewRateLimiter(5, 15*time.Minute), // 5 tentativas a cada 15 minutos, por IP ou /64 IPv6
		// Teto global atrás do por IP: o espaço de códigos de 4 dígitos tem 10.000 e
		// cai em minutos para um atacante que rotaciona endereços.
		global: genericauth.NewRateLimiter(globalFailureBudget, 15*time.Minute),
	}
}

const (
	globalRateLimitKey = "global"
	// Muito acima de erro de digitação honesto, que nunca chega a um quinto disso numa janela.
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
		// Todo código errado é cobrado: quem rotaciona endereços para antes de cada limite
		// por IP, então cobrar só IPs esgotados nunca chegava ao backstop.
		_ = s.global.Allow(globalRateLimitKey)
		return AuthBrandModel{}, "", "", myerrors.ErrInvalidBrandCode
	}

	// Bloqueado, um código de teste responde como um errado, antes que algo revele que existe.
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

	// Registrado só quando os dois tokens existem, para um login que falhou no meio nunca deixar
	// linha de analytics de sessão que não começou. Logins de código de teste são aparelhos do staff.
	if s.recorder != nil && !brand.IsTest {
		s.recorder.RecordLogin(ctx, brand.ID, SubjectType, clientIP, userAgent, clientTimezone)
	}

	return FromBrandSessionByCodeRow(brand), accessToken, refreshToken, nil
}

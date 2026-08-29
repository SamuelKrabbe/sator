package auth

import (
	"context"
	"net/http"
	"time"

	"github.com/SamuelKrabbe/calculadora-spv/back/config"
)

type Subject struct {
	ID          string
	Type        string
	IsSuperuser bool
}

type RefreshTokenRecord struct {
	SubjectID   string
	SubjectType string
	ExpiresAt   time.Time
}

type TokenStore interface {
	CreateRefreshToken(ctx context.Context, subjectID, subjectType, tokenHash string, expiresAt time.Time) error
	GetRefreshTokenByHash(ctx context.Context, tokenHash string) (RefreshTokenRecord, error)
	DeleteRefreshTokenByHash(ctx context.Context, tokenHash string) error
	DeleteRefreshTokensBySubject(ctx context.Context, subjectID, subjectType string) error
}

type SubjectResolver interface {
	ResolveSubject(ctx context.Context, subjectID, subjectType string) (Subject, error)
}

type AuthService struct {
	store    TokenStore
	resolver SubjectResolver
	cfg      *config.Config
}

func NewAuthService(store TokenStore, resolver SubjectResolver, cfg *config.Config) *AuthService {
	return &AuthService{store: store, resolver: resolver, cfg: cfg}
}

func (s *AuthService) IsSecure() bool { return !s.cfg.IsDev }

func (s *AuthService) NewCookie(name, value string, expires time.Time, maxAge int) *http.Cookie {
	sameSite := http.SameSiteNoneMode
	secure := s.IsSecure()
	partitioned := false

	if !secure {
		sameSite = http.SameSiteLaxMode
	} else {
		partitioned = true
	}

	return &http.Cookie{
		Name:        name,
		Value:       value,
		HttpOnly:    true,
		Secure:      secure,
		SameSite:    sameSite,
		Path:        "/",
		Expires:     expires,
		MaxAge:      maxAge,
		Partitioned: partitioned,
	}
}

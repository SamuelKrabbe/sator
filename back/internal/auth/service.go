package auth

import (
	"context"
	"errors"
	"time"

	"github.com/SamuelKrabbe/calculadora-spv/back/config"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	"github.com/golang-jwt/jwt/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"golang.org/x/crypto/bcrypt"
)

type Claims struct {
	UserID string `json:"user_id"`
	Name   string `json:"name"`
	Email  string `json:"email"`
	Role   string `json:"role"`
	jwt.RegisteredClaims
}

type AuthService struct {
	q   sqlc.Querier
	cfg *config.Config
}

func NewAuthService(q sqlc.Querier, cfg *config.Config) *AuthService {
	return &AuthService{q: q, cfg: cfg}
}

func (s *AuthService) Register(ctx context.Context, name, email, password, role string) (sqlc.CreateUserRow, error) {
	if email == "" || password == "" {
		return sqlc.CreateUserRow{}, errors.New("email and password are required")
	}

	if _, err := s.q.GetUserByEmailForAuth(ctx, email); err == nil {
		return sqlc.CreateUserRow{}, errors.New("email already in use")
	}

	hash, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
	if err != nil {
		return sqlc.CreateUserRow{}, errors.New("failed to hash password")
	}

	if role == "" {
		role = "admin"
	}

	return s.q.CreateUser(ctx, sqlc.CreateUserParams{
		Name:         StringToText(name),
		Email:        email,
		PasswordHash: string(hash),
		Role:         role,
	})
}

func (s *AuthService) Login(ctx context.Context, email, password string) (string, error) {
	user, err := s.q.GetUserByEmailForAuth(ctx, email)
	if err != nil {
		return "", errors.New("invalid credentials")
	}

	if err := bcrypt.CompareHashAndPassword([]byte(user.PasswordHash), []byte(password)); err != nil {
		return "", errors.New("invalid credentials")
	}

	return s.GenerateToken(user)
}

func (s *AuthService) GenerateToken(user sqlc.GetUserByEmailForAuthRow) (string, error) {
	claims := Claims{
		UserID: user.ID.String(),
		Name:   TextToString(user.Name),
		Email:  user.Email,
		Role:   user.Role,
		RegisteredClaims: jwt.RegisteredClaims{
			ExpiresAt: jwt.NewNumericDate(time.Now().Add(s.cfg.JWTExpiration)),
			IssuedAt:  jwt.NewNumericDate(time.Now()),
		},
	}
	token := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
	return token.SignedString([]byte(s.cfg.JWTSecret))
}

func (s *AuthService) ValidateToken(tokenStr string) (*Claims, error) {
	token, err := jwt.ParseWithClaims(tokenStr, &Claims{}, func(t *jwt.Token) (interface{}, error) {
		if _, ok := t.Method.(*jwt.SigningMethodHMAC); !ok {
			return nil, errors.New("unexpected signing method")
		}
		return []byte(s.cfg.JWTSecret), nil
	})
	if err != nil || !token.Valid {
		return nil, errors.New("invalid or expired token")
	}
	claims, ok := token.Claims.(*Claims)
	if !ok {
		return nil, errors.New("invalid token claims")
	}
	return claims, nil
}

func (s *AuthService) IsSecure() bool                 { return !s.cfg.IsDev }
func (s *AuthService) TokenExpiration() time.Duration { return s.cfg.JWTExpiration }

func StringToText(s string) pgtype.Text {
	return pgtype.Text{
		String: s,
		Valid:  true,
	}
}

func TextToString(t pgtype.Text) string {
	if t.Valid {
		return t.String
	}
	return ""
}

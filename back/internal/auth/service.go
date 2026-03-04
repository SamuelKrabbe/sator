package auth

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"time"

	"github.com/SamuelKrabbe/calculadora-spv/back/config"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/helpers"
	"github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"
	"golang.org/x/crypto/bcrypt"
)

type Claims struct {
	UserID  string `json:"user_id"`
	IsOwner bool   `json:"is_owner"`
	jwt.RegisteredClaims
}

type AuthService struct {
	q   sqlc.Querier
	cfg *config.Config
}

func NewAuthService(q sqlc.Querier, cfg *config.Config) *AuthService {
	return &AuthService{q: q, cfg: cfg}
}

func (s *AuthService) Register(ctx context.Context, email, password string) (AuthUserModel, error) {
	if email == "" || password == "" {
		return AuthUserModel{}, errors.New("email and password are required")
	}
	if _, err := s.q.GetUserByEmailForAuth(ctx, email); err == nil {
		return AuthUserModel{}, errors.New("email already in use")
	}

	hash, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
	if err != nil {
		return AuthUserModel{}, errors.New("failed to hash password")
	}

	dbUser, err := s.q.CreateUser(ctx, sqlc.CreateUserParams{
		Email:        email,
		PasswordHash: string(hash),
	})
	if err != nil {
		if helpers.IsUniqueViolation(err) {
			return AuthUserModel{}, errors.New("email already in use")
		}
		return AuthUserModel{}, fmt.Errorf("creating user: %w", err)
	}

	ownerID, _ := s.q.GetOwnerID(ctx)
	return FromDBToAuthUserModel(dbUser, (dbUser.ID == ownerID)), nil
}

func (s *AuthService) Login(ctx context.Context, email, password string) (string, error) {
	user, err := s.q.GetUserByEmailForAuth(ctx, email)
	if err != nil {
		return "", errors.New("invalid credentials")
	}

	if err := bcrypt.CompareHashAndPassword([]byte(user.PasswordHash), []byte(password)); err != nil {
		return "", errors.New("invalid credentials")
	}

	ownerID, _ := s.q.GetOwnerID(ctx)
	authUser := AuthUserModel{
		ID:      user.ID,
		IsOwner: user.ID == ownerID,
	}

	return s.GenerateToken(authUser)
}

func (s *AuthService) GenerateRefreshToken(ctx context.Context, userID uuid.UUID) (string, error) {
	raw := make([]byte, 32)
	if _, err := rand.Read(raw); err != nil {
		return "", err
	}
	token := hex.EncodeToString(raw)

	hash := sha256.Sum256([]byte(token))
	hashStr := hex.EncodeToString(hash[:])

	err := s.q.CreateRefreshToken(ctx, sqlc.CreateRefreshTokenParams{
		UserID:    userID,
		TokenHash: hashStr,
		ExpiresAt: time.Now().Add(s.cfg.RefreshTokenExpiration),
	})
	return token, err
}

func (s *AuthService) RefreshAccessToken(ctx context.Context, rawToken string) (string, string, error) {
	hash := sha256.Sum256([]byte(rawToken))
	hashStr := hex.EncodeToString(hash[:])

	rt, err := s.q.GetRefreshToken(ctx, hashStr)
	if err != nil {
		return "", "", errors.New("invalid or expired refresh token")
	}

	// Rotation of refresh token
	if err := s.q.DeleteRefreshToken(ctx, hashStr); err != nil {
		return "", "", err
	}

	user, err := s.q.GetUserByID(ctx, rt.UserID)
	if err != nil {
		return "", "", err
	}

	ownerID, _ := s.q.GetOwnerID(ctx)
	authUser := AuthUserModel{
		ID:      user.ID,
		IsOwner: user.ID == ownerID,
	}

	newAccessToken, err := s.GenerateToken(authUser)
	if err != nil {
		return "", "", err
	}

	newRefreshToken, err := s.GenerateRefreshToken(ctx, user.ID)
	if err != nil {
		return "", "", err
	}

	return newAccessToken, newRefreshToken, nil
}

func (s *AuthService) RevokeRefreshToken(ctx context.Context, rawToken string) error {
	hash := sha256.Sum256([]byte(rawToken))
	hashStr := hex.EncodeToString(hash[:])
	return s.q.DeleteRefreshToken(ctx, hashStr)
}

func (s *AuthService) GenerateToken(authUser AuthUserModel) (string, error) {
	claims := Claims{
		UserID:  authUser.ID.String(),
		IsOwner: authUser.IsOwner,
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

func (s *AuthService) AcceptInvite(ctx context.Context, token, password string) error {
	if token == "" || password == "" {
		return errors.New("token and password are required")
	}

	inviteToken := uuid.UUID{}
	if err := inviteToken.Scan(token); err != nil {
		return errors.New("invalid token format")
	}

	user, err := s.q.GetUserByInviteToken(ctx, &inviteToken)
	if err != nil {
		return errors.New("invalid or expired invite token")
	}

	hash, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
	if err != nil {
		return errors.New("failed to hash password")
	}

	if _, err := s.q.AcceptInvite(ctx, sqlc.AcceptInviteParams{
		ID:           user.ID,
		PasswordHash: string(hash),
	}); err != nil {
		return fmt.Errorf("accepting invite: %w", err)
	}

	return nil
}

func (s *AuthService) IsSecure() bool                        { return !s.cfg.IsDev }
func (s *AuthService) TokenExpiration() time.Duration        { return s.cfg.JWTExpiration }
func (s *AuthService) RefreshTokenExpiration() time.Duration { return s.cfg.RefreshTokenExpiration }

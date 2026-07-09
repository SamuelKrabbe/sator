package userauth

import (
	"context"
	"errors"
	"fmt"

	"github.com/SamuelKrabbe/calculadora-spv/back/config"
	genericauth "github.com/SamuelKrabbe/calculadora-spv/back/internal/auth"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/helpers"
	"github.com/google/uuid"
	"golang.org/x/crypto/bcrypt"
)

const SubjectType = "user"

type UserAuthService struct {
	a   *genericauth.AuthService
	q   sqlc.Querier
	cfg *config.Config
}

func NewUserAuthService(a *genericauth.AuthService, q sqlc.Querier, cfg *config.Config) *UserAuthService {
	return &UserAuthService{a: a, q: q, cfg: cfg}
}

func (s *UserAuthService) Register(ctx context.Context, email, password string) (AuthUserModel, error) {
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

func (s *UserAuthService) Login(
	ctx context.Context,
	email,
	password string,
) (string, string, error) {
	user, err := s.q.GetUserByEmailForAuth(ctx, email)
	if err != nil {
		return "", "", errors.New("invalid credentials")
	}
	if err := bcrypt.CompareHashAndPassword([]byte(user.PasswordHash), []byte(password)); err != nil {
		return "", "", errors.New("invalid credentials")
	}

	ownerID, _ := s.q.GetOwnerID(ctx)
	subj := genericauth.Subject{
		ID:      user.ID.String(),
		Type:    SubjectType,
		IsOwner: user.ID == ownerID,
	}

	accessToken, err := s.a.GenerateToken(subj)
	if err != nil {
		return "", "", err
	}
	refreshToken, err := s.a.GenerateRefreshToken(ctx, user.ID.String(), SubjectType)
	if err != nil {
		return "", "", err
	}

	return accessToken, refreshToken, nil
}

func (s *UserAuthService) GetAuthUser(
	ctx context.Context,
	id uuid.UUID,
) (AuthUserModel, error) {
	dbUser, err := s.q.GetUserByID(ctx, id)
	if err != nil {
		return AuthUserModel{}, errors.New("user not found")
	}

	ownerID, _ := s.q.GetOwnerID(ctx)
	return FromDBToAuthUserModel(dbUser, dbUser.ID == ownerID), nil
}

func (s *UserAuthService) AcceptInvite(ctx context.Context, token, password string) error {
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

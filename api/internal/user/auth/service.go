package userauth

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/SamuelKrabbe/calculadora-spv/back/config"
	genericauth "github.com/SamuelKrabbe/calculadora-spv/back/internal/auth"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/helpers"
	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/user"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"golang.org/x/crypto/bcrypt"
)

const SubjectType = genericauth.StaffSubjectType

// Diferentes dos nomes de cookie da marca: em dev os dois apps falam com um só host
// da API, e nomes iguais se sobrescreveriam.
const (
	AuthCookieName    = "user_auth_token"
	RefreshCookieName = "user_refresh_token"
)

type UserAuthService struct {
	a       *genericauth.AuthService
	q       sqlc.Querier
	cfg     *config.Config
	rl      *genericauth.RateLimiter
	rlReset *genericauth.RateLimiter
	emailer *user.EmailService
}

func NewUserAuthService(a *genericauth.AuthService, q sqlc.Querier, cfg *config.Config, emailer *user.EmailService) *UserAuthService {
	return &UserAuthService{
		a:       a,
		q:       q,
		cfg:     cfg,
		rl:      genericauth.NewRateLimiter(5, 15*time.Minute), // 5 tentativas a cada 15 minutos, por IP
		rlReset: genericauth.NewRateLimiter(5, 15*time.Minute), // cota separada: superfície de abuso distinta do login
		emailer: emailer,
	}
}

func (s *UserAuthService) resolveAppURL(appURL string) (string, error) {
	for _, allowed := range s.cfg.AllowedInviteOrigins {
		if allowed == appURL {
			return appURL, nil
		}
	}
	return "", myerrors.ErrInviteOriginNotAllowed
}

// Register não tem rota HTTP: InitializeSystem o chama uma vez no boot para o superuser.
// Cadastro público está fora do escopo.
func (s *UserAuthService) Register(ctx context.Context, email, password string) (AuthUserModel, error) {
	if email == "" {
		return AuthUserModel{}, myerrors.ErrEmailRequired
	}
	if password == "" {
		return AuthUserModel{}, myerrors.ErrPasswordRequired
	}
	if _, err := s.q.GetUserByEmailForAuth(ctx, email); err == nil {
		return AuthUserModel{}, myerrors.ErrEmailUnavailable
	}

	hash, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
	if err != nil {
		return AuthUserModel{}, myerrors.ErrPasswordHash
	}

	dbUser, err := s.q.CreateUser(ctx, sqlc.CreateUserParams{
		Email:        email,
		PasswordHash: string(hash),
	})
	if err != nil {
		if helpers.IsUniqueViolation(err) {
			return AuthUserModel{}, myerrors.ErrEmailUnavailable
		}
		return AuthUserModel{}, fmt.Errorf("creating user: %w", err)
	}

	return FromDBUserToAuthUserModel(dbUser), nil
}

func (s *UserAuthService) Login(
	ctx context.Context,
	email,
	password,
	clientIP,
	origin string,
) (AuthUserModel, string, string, error) {
	ipKey := genericauth.RateLimitKey(clientIP)
	if err := s.rl.Allow(ipKey); err != nil {
		return AuthUserModel{}, "", "", err
	}

	user, err := s.q.GetUserByEmail(ctx, email)
	if err != nil {
		return AuthUserModel{}, "", "", myerrors.ErrInvalidCredentials
	}
	if err := bcrypt.CompareHashAndPassword([]byte(user.PasswordHash), []byte(password)); err != nil {
		return AuthUserModel{}, "", "", myerrors.ErrInvalidCredentials
	}

	s.rl.Reset(ipKey)

	subj := genericauth.Subject{
		ID:          user.ID.String(),
		Type:        SubjectType,
		IsSuperuser: user.IsSuperuser,
	}

	accessToken, err := s.a.GenerateAccessToken(subj, origin)
	if err != nil {
		return AuthUserModel{}, "", "", err
	}
	refreshToken, err := s.a.GenerateRefreshToken(ctx, user.ID.String(), SubjectType)
	if err != nil {
		return AuthUserModel{}, "", "", err
	}

	return FromGetUserByEmailRowToAuthUserModel(user), accessToken, refreshToken, nil
}

func (s *UserAuthService) GetAuthUser(
	ctx context.Context,
	id uuid.UUID,
) (AuthUserModel, error) {
	dbUser, err := s.q.GetUserByID(ctx, id)
	if err != nil {
		return AuthUserModel{}, myerrors.ErrUserNotFound
	}

	return FromGetUserByIDRowToAuthUserModel(dbUser), nil
}

const minPasswordLength = 8

func (s *UserAuthService) AcceptUserInvite(ctx context.Context, token, password string) error {
	if token == "" || password == "" {
		return myerrors.ErrMissingFields
	}
	if len(password) < minPasswordLength {
		return myerrors.ErrPasswordTooShort
	}

	inviteToken := uuid.UUID{}
	if err := inviteToken.Scan(token); err != nil {
		return myerrors.ErrInvalidTokenFmt
	}

	user, err := s.q.GetUserByInviteToken(ctx, &inviteToken)
	if err != nil {
		return myerrors.ErrInvalidInviteToken
	}

	hash, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
	if err != nil {
		return myerrors.ErrPasswordHash
	}

	if _, err := s.q.AcceptUserInvite(ctx, sqlc.AcceptUserInviteParams{
		ID:           user.ID,
		PasswordHash: string(hash),
	}); err != nil {
		return fmt.Errorf("accepting invite: %w", err)
	}

	return nil
}

func (s *UserAuthService) RequestPasswordReset(
	ctx context.Context,
	email, appURL, lang, clientIP string,
) error {
	if err := s.rlReset.Allow(genericauth.RateLimitKey(clientIP)); err != nil {
		return myerrors.ErrPasswordResetRateLimitExceeded
	}

	resolvedAppURL, err := s.resolveAppURL(appURL)
	if err != nil {
		return err
	}

	dbUser, err := s.q.GetUserByEmail(ctx, email)
	if err != nil {
		// Email desconhecido devolve nil, não erro: o handler responde 202 de qualquer forma,
		// então um segundo caminho de erro revelaria se o endereço tem conta.
		if !errors.Is(err, pgx.ErrNoRows) {
			fmt.Printf("warn: failed to look up user by email %s: %v\n", email, err)
		}
		return nil
	}

	// Em background para o tempo de resposta não distinguir email conhecido de desconhecido; o ctx
	// morre com o 202. Usa o endereço gravado: a busca ignora caixa, uma caixa postal pode não ignorar.
	go s.sendPasswordResetAsync(dbUser.ID, dbUser.Email, resolvedAppURL, lang)

	return nil
}

func (s *UserAuthService) sendPasswordResetAsync(userID uuid.UUID, email, resolvedAppURL, lang string) {
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	resetToken := uuid.New()
	expiry := time.Now().Add(time.Hour)

	if err := s.q.SetUserResetToken(ctx, sqlc.SetUserResetTokenParams{
		ID:                  userID,
		ResetToken:          &resetToken,
		ResetTokenExpiresAt: &expiry,
	}); err != nil {
		fmt.Printf("warn: failed to set reset token for %s: %v\n", email, err)
		return
	}

	if emailErr := s.emailer.SendPasswordReset(email, resetToken.String(), 1, resolvedAppURL, lang); emailErr != nil {
		fmt.Printf("warn: failed to send password reset email to %s: %v\n", email, emailErr)
	}
}

func (s *UserAuthService) ResetPassword(ctx context.Context, token, password string) error {
	if token == "" || password == "" {
		return myerrors.ErrMissingFields
	}
	if len(password) < minPasswordLength {
		return myerrors.ErrPasswordTooShort
	}

	resetToken := uuid.UUID{}
	if err := resetToken.Scan(token); err != nil {
		return myerrors.ErrInvalidTokenFmt
	}

	dbUser, err := s.q.GetUserByResetToken(ctx, &resetToken)
	if err != nil {
		return myerrors.ErrInvalidResetToken
	}

	hash, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
	if err != nil {
		return myerrors.ErrPasswordHash
	}

	// Revoga primeiro: o reset gasta o token, então uma falha depois não teria retry, e senha
	// nova com sessões antigas vivas mantém um invasor dentro.
	if err := s.a.RevokeAllRefreshTokensBySubject(ctx, dbUser.ID.String(), SubjectType); err != nil {
		return fmt.Errorf("revoking sessions before password reset: %w", err)
	}

	if _, err := s.q.ResetUserPassword(ctx, sqlc.ResetUserPasswordParams{
		ID:           dbUser.ID,
		PasswordHash: string(hash),
	}); err != nil {
		return fmt.Errorf("resetting password: %w", err)
	}

	return nil
}

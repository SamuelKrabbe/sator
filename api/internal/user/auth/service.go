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

const SubjectType = "user"

// Distinct from the partner-brand cookie names so a staff (admin app) session
// and a brand (customer app) session in the same browser never overwrite
// each other's cookie, even though both apps talk to the same API host in dev.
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
		rl:      genericauth.NewRateLimiter(5, 15*time.Minute), // 5 attempts per 15 minutes, per IP
		rlReset: genericauth.NewRateLimiter(5, 15*time.Minute), // separate budget: distinct abuse surface from login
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

// Register creates a user directly from an email/password pair with no
// invite token. There is no HTTP route for it — the only caller is
// system.SystemService.InitializeSystem, which uses it once at boot to
// create the system owner from OWNER_EMAIL/OWNER_PASSWORD. Public
// self-registration is out of scope for this app.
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

	ownerID, _ := s.q.GetSystemOwnerID(ctx)
	return FromDBUserToAuthUserModel(dbUser, (dbUser.ID == ownerID)), nil
}

func (s *UserAuthService) Login(
	ctx context.Context,
	email,
	password,
	clientIP string,
) (AuthUserModel, string, string, error) {
	if err := s.rl.Allow(clientIP); err != nil {
		return AuthUserModel{}, "", "", err
	}

	user, err := s.q.GetUserByEmail(ctx, email)
	if err != nil {
		return AuthUserModel{}, "", "", myerrors.ErrInvalidCredentials
	}
	if err := bcrypt.CompareHashAndPassword([]byte(user.PasswordHash), []byte(password)); err != nil {
		return AuthUserModel{}, "", "", myerrors.ErrInvalidCredentials
	}

	s.rl.Reset(clientIP)

	ownerID, _ := s.q.GetSystemOwnerID(ctx)
	isOwner := user.ID == ownerID
	subj := genericauth.Subject{
		ID:      user.ID.String(),
		Type:    SubjectType,
		IsOwner: isOwner,
	}

	accessToken, err := s.a.GenerateAccessToken(subj)
	if err != nil {
		return AuthUserModel{}, "", "", err
	}
	refreshToken, err := s.a.GenerateRefreshToken(ctx, user.ID.String(), SubjectType)
	if err != nil {
		return AuthUserModel{}, "", "", err
	}

	return FromGetUserByEmailRowToAuthUserModel(user, isOwner), accessToken, refreshToken, nil
}

func (s *UserAuthService) GetAuthUser(
	ctx context.Context,
	id uuid.UUID,
) (AuthUserModel, error) {
	dbUser, err := s.q.GetUserByID(ctx, id)
	if err != nil {
		return AuthUserModel{}, myerrors.ErrUserNotFound
	}

	ownerID, _ := s.q.GetSystemOwnerID(ctx)
	isOwner := dbUser.ID == ownerID
	return FromGetUserByIDRowToAuthUserModel(dbUser, isOwner, s.ownershipAckPending(ctx, isOwner)), nil
}

// ownershipAckPending is only meaningful for the current owner: true until
// they've hit /auth/me once with is_owner=true and the frontend acknowledges it.
func (s *UserAuthService) ownershipAckPending(ctx context.Context, isOwner bool) bool {
	if !isOwner {
		return false
	}
	notifiedAt, err := s.q.GetOwnerNotifiedAt(ctx)
	if err != nil {
		return false
	}
	return notifiedAt == nil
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
	if err := s.rlReset.Allow(clientIP); err != nil {
		return myerrors.ErrPasswordResetRateLimitExceeded
	}

	resolvedAppURL, err := s.resolveAppURL(appURL)
	if err != nil {
		return err
	}

	dbUser, err := s.q.GetUserByEmail(ctx, email)
	if err != nil {
		// Unknown email: return nil, not an error — the handler always
		// responds 202 either way, so a differing error path here would
		// leak whether the address has an account. Only log for genuine
		// failures (e.g. a DB outage), not the expected "not found" case.
		if !errors.Is(err, pgx.ErrNoRows) {
			fmt.Printf("warn: failed to look up user by email %s: %v\n", email, err)
		}
		return nil
	}

	// Token generation, the DB write, and the outbound email are all done
	// in the background: doing them synchronously would make a known email
	// measurably slower to respond to than an unknown one (a DB write plus
	// a Resend HTTP round-trip vs. an almost-immediate return above),
	// defeating the identical-response enumeration defense via a timing
	// side-channel. ctx is the request's context and is cancelled the
	// instant the handler returns 202, so the goroutine gets its own
	// background context instead.
	go s.sendPasswordResetAsync(dbUser.ID, email, resolvedAppURL, lang)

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

	if _, err := s.q.ResetUserPassword(ctx, sqlc.ResetUserPasswordParams{
		ID:           dbUser.ID,
		PasswordHash: string(hash),
	}); err != nil {
		return fmt.Errorf("resetting password: %w", err)
	}

	if err := s.a.RevokeAllRefreshTokensBySubject(ctx, dbUser.ID.String(), SubjectType); err != nil {
		fmt.Printf("warn: failed to revoke sessions after password reset for user %s: %v\n", dbUser.ID, err)
	}

	return nil
}

package user

import (
	"context"
	"crypto/rand"
	"encoding/json"
	"errors"
	"fmt"
	"math"
	"time"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/sse"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgtype"
	"golang.org/x/crypto/bcrypt"
)

type UserService struct {
	q sqlc.Querier
	e *sse.EventService
	m *EmailService
}

func NewUserService(q sqlc.Querier, e *sse.EventService, m *EmailService) *UserService {
	return &UserService{q: q, e: e, m: m}
}

func (s *UserService) CreateUser(ctx context.Context, actorID pgtype.UUID, email, role string) (sqlc.CreateUserRow, error) {
	if email == "" {
		return sqlc.CreateUserRow{}, errors.New("email is required")
	}
	if _, err := s.q.GetUserByEmail(ctx, email); err == nil {
		return sqlc.CreateUserRow{}, errors.New("email already in use")
	}

	tempPassword := make([]byte, 32)
	if _, err := rand.Read(tempPassword); err != nil {
		return sqlc.CreateUserRow{}, errors.New("failed to generate temp password")
	}
	hash, err := bcrypt.GenerateFromPassword(tempPassword, bcrypt.DefaultCost)
	if err != nil {
		return sqlc.CreateUserRow{}, errors.New("failed to hash password")
	}

	inviteToken := pgtype.UUID{}
	if err := inviteToken.Scan(uuid.New().String()); err != nil {
		return sqlc.CreateUserRow{}, errors.New("failed to generate invite token")
	}
	inviteExpiry := pgtype.Timestamptz{}
	if err := inviteExpiry.Scan(time.Now().Add(48 * time.Hour)); err != nil {
		return sqlc.CreateUserRow{}, errors.New("failed to set invite expiry")
	}

	user, err := s.q.CreateUser(ctx, sqlc.CreateUserParams{
		Email:                email,
		PasswordHash:         string(hash),
		Role:                 role,
		InviteToken:          inviteToken,
		InviteTokenExpiresAt: inviteExpiry,
	})
	if err != nil {
		if isUniqueViolation(err) {
			return sqlc.CreateUserRow{}, errors.New("email already in use")
		}
		return sqlc.CreateUserRow{}, fmt.Errorf("creating user: %w", err)
	}

	// Send invite email — non-fatal: log but don't fail the request
	tokenStr := uuid.UUID(inviteToken.Bytes).String()
	inviteExpiryInHours := int64(math.Round(time.Until(inviteExpiry.Time).Hours()))
	if emailErr := s.m.SendInvite(email, tokenStr, inviteExpiryInHours); emailErr != nil {
		fmt.Printf("warn: failed to send invite email to %s: %v\n", email, emailErr)
	}

	payload, err := json.Marshal(map[string]string{"email": email})
	if err != nil {
		return user, fmt.Errorf("marshaling event payload: %w", err)
	}

	event, err := s.q.CreateEvent(ctx, sqlc.CreateEventParams{
		Type:      "user_created",
		Entity:    "user",
		EntityID:  user.ID,
		Payload:   payload,
		CreatedBy: actorID,
	})
	if err != nil {
		return user, fmt.Errorf("creating event: %w", err)
	}

	s.e.Broadcast(event)
	return user, nil
}

func (s *UserService) UpdateUser(ctx context.Context, userID pgtype.UUID, name, email, password string) (sqlc.UpdateUserRow, error) {
	if email == "" {
		return sqlc.UpdateUserRow{}, errors.New("email is required")
	}

	existing, err := s.q.GetUserByEmail(ctx, email)
	if err == nil && existing.ID != userID {
		return sqlc.UpdateUserRow{}, errors.New("email already in use")
	}

	var hashStr string
	if password != "" {
		hash, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
		if err != nil {
			return sqlc.UpdateUserRow{}, errors.New("failed to hash password")
		}
		hashStr = string(hash)
	}

	return s.q.UpdateUser(ctx, sqlc.UpdateUserParams{
		ID:           userID,
		Name:         name,
		Email:        email,
		PasswordHash: hashStr,
	})
}

func (s *UserService) UpdateUserRole(ctx context.Context, actorID, userID pgtype.UUID, role string) (sqlc.UpdateUserRoleRow, error) {
	if role != "admin" && role != "user" {
		return sqlc.UpdateUserRoleRow{}, errors.New("invalid role")
	}

	user, err := s.q.UpdateUserRole(ctx, sqlc.UpdateUserRoleParams{
		ID:   userID,
		Role: role,
	})
	if err != nil {
		return sqlc.UpdateUserRoleRow{}, fmt.Errorf("updating user role: %w", err)
	}

	payload, err := json.Marshal(map[string]string{"role": role})
	if err != nil {
		return user, fmt.Errorf("marshaling event payload: %w", err)
	}

	event, err := s.q.CreateEvent(ctx, sqlc.CreateEventParams{
		Type:      "user_role_updated",
		Entity:    "user",
		EntityID:  userID,
		Payload:   payload,
		CreatedBy: actorID,
	})
	if err != nil {
		return user, fmt.Errorf("creating event: %w", err)
	}

	s.e.Broadcast(event)
	return user, nil
}

func (s *UserService) ListUsers(ctx context.Context) ([]sqlc.GetAllUsersRow, error) {
	users, err := s.q.GetAllUsers(ctx)
	if err != nil {
		return nil, fmt.Errorf("listing users: %w", err)
	}
	if users == nil {
		users = []sqlc.GetAllUsersRow{}
	}
	return users, nil
}

func (s *UserService) GetUserByID(ctx context.Context, userID pgtype.UUID) (sqlc.GetUserByIDRow, error) {
	user, err := s.q.GetUserByID(ctx, userID)
	if err != nil {
		return sqlc.GetUserByIDRow{}, fmt.Errorf("getting user by id: %w", err)
	}
	return user, nil
}

func (s *UserService) GetUserByEmail(ctx context.Context, email string) (sqlc.GetUserByEmailRow, error) {
	user, err := s.q.GetUserByEmail(ctx, email)
	if err != nil {
		return sqlc.GetUserByEmailRow{}, fmt.Errorf("getting user by email: %w", err)
	}
	return user, nil
}

func (s *UserService) GetUsersByRole(ctx context.Context, role string) ([]sqlc.GetUsersByRoleRow, error) {
	users, err := s.q.GetUsersByRole(ctx, role)
	if err != nil {
		return []sqlc.GetUsersByRoleRow{}, fmt.Errorf("getting users by role: %w", err)
	}
	return users, nil
}

func (s *UserService) DeleteUser(ctx context.Context, actorID, userID pgtype.UUID) error {
	user, err := s.q.GetUserByID(ctx, userID)
	if err != nil {
		return fmt.Errorf("getting user: %w", err)
	}

	if err := s.q.DeleteUser(ctx, userID); err != nil {
		return fmt.Errorf("deleting user: %w", err)
	}

	payload, err := json.Marshal(map[string]string{"email": user.Email})
	if err != nil {
		return fmt.Errorf("marshaling event payload: %w", err)
	}

	event, err := s.q.CreateEvent(ctx, sqlc.CreateEventParams{
		Type:      "user_deleted",
		Entity:    "user",
		EntityID:  userID,
		Payload:   payload,
		CreatedBy: actorID,
	})
	if err != nil {
		return fmt.Errorf("creating event: %w", err)
	}

	s.e.Broadcast(event)
	return nil
}

func (s *UserService) AcceptInvite(ctx context.Context, token, password string) error {
	if token == "" || password == "" {
		return errors.New("token and password are required")
	}

	inviteToken := pgtype.UUID{}
	if err := inviteToken.Scan(token); err != nil {
		return errors.New("invalid token format")
	}

	user, err := s.q.GetUserByInviteToken(ctx, inviteToken)
	if err != nil {
		return errors.New("invalid or expired invite token")
	}

	hash, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
	if err != nil {
		return errors.New("failed to hash password")
	}

	if err := s.q.AcceptInvite(ctx, sqlc.AcceptInviteParams{
		ID:           user.ID,
		PasswordHash: string(hash),
	}); err != nil {
		return fmt.Errorf("accepting invite: %w", err)
	}

	return nil
}

func isUniqueViolation(err error) bool {
	var pgErr *pgconn.PgError
	return errors.As(err, &pgErr) && pgErr.Code == "23505"
}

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

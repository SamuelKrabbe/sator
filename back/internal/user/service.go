package user

import (
	"context"
	"crypto/rand"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"math"
	"time"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/helpers"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/sse"
	"github.com/google/uuid"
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

func (s *UserService) CreateInvitedUser(
	ctx context.Context,
	actorID uuid.UUID,
	email string,
) (UserModel, error) {

	if err := s.isOwner(ctx, actorID); err != nil {
		return UserModel{}, err
	}

	if email == "" {
		return UserModel{}, errors.New("email is required")
	}

	hash, err := s.generateTempPasswordHash()
	if err != nil {
		return UserModel{}, errors.New(err.Error())
	}

	inviteToken := uuid.New()
	inviteExpiry := time.Now().Add(48 * time.Hour)

	existingUser, err := s.q.GetUserByEmailIncludeDeleted(ctx, email)

	if err == nil {
		// user exists

		if existingUser.DeletedAt != nil {
			dbUser, err := s.q.RestoreInvitedUser(ctx, sqlc.RestoreInvitedUserParams{
				Email:                email,
				PasswordHash:         string(hash),
				InviteToken:          &inviteToken,
				InviteTokenExpiresAt: &inviteExpiry,
			})
			if err != nil {
				return UserModel{}, fmt.Errorf("restoring user: %w", err)
			}

			return s.finishInviteFlow(ctx, actorID, dbUser, email, inviteToken, inviteExpiry)
		}

		// already active
		return UserModel{}, errors.New("email already in use")
	}

	if !errors.Is(err, sql.ErrNoRows) {
		return UserModel{}, fmt.Errorf("checking existing user: %w", err)
	}

	dbUser, err := s.q.CreateUser(ctx, sqlc.CreateUserParams{
		Email:                email,
		PasswordHash:         string(hash),
		InviteToken:          &inviteToken,
		InviteTokenExpiresAt: &inviteExpiry,
	})
	if err != nil {
		return UserModel{}, fmt.Errorf("creating user: %w", err)
	}

	return s.finishInviteFlow(ctx, actorID, dbUser, email, inviteToken, inviteExpiry)
}

func (s *UserService) UpdateUser(ctx context.Context, id uuid.UUID, req UpdateUserRequest) (UserModel, error) {
	existing, err := s.q.GetUserByID(ctx, id)
	if err != nil {
		return UserModel{}, fmt.Errorf("getting user: %w", err)
	}

	email := existing.Email
	if req.Email != nil {
		if *req.Email == "" {
			return UserModel{}, errors.New("email is required")
		}
		email = *req.Email
	}

	hashStr := existing.PasswordHash
	if req.Password != nil && *req.Password != "" {
		hash, err := bcrypt.GenerateFromPassword([]byte(*req.Password), bcrypt.DefaultCost)
		if err != nil {
			return UserModel{}, errors.New("failed to hash password")
		}
		hashStr = string(hash)
	}

	dbUser, err := s.q.UpdateUser(ctx, sqlc.UpdateUserParams{
		ID:           id,
		Name:         req.Name,
		Email:        email,
		PasswordHash: hashStr,
		AvatarUrl:    req.AvatarUrl,
	})
	if err != nil {
		if helpers.IsUniqueViolation(err) {
			return UserModel{}, errors.New("email already in use")
		}
		return UserModel{}, fmt.Errorf("updating user: %w", err)
	}

	return FromDBToUserModel(dbUser), nil
}

func (s *UserService) ListUsers(ctx context.Context) ([]UserModel, error) {
	dbUsers, err := s.q.GetAllUsers(ctx)
	if err != nil {
		return nil, fmt.Errorf("listing users: %w", err)
	}

	users := make([]UserModel, 0, len(dbUsers))
	for _, u := range dbUsers {
		users = append(users, FromDBToUserModel(u))
	}
	return users, nil
}

func (s *UserService) ListUsersIncludeDeleted(ctx context.Context) ([]UserModel, error) {
	dbUsers, err := s.q.GetAllUsersIncludeDeleted(ctx)
	if err != nil {
		return nil, fmt.Errorf("listing users: %w", err)
	}

	users := make([]UserModel, 0, len(dbUsers))
	for _, u := range dbUsers {
		users = append(users, FromDBToUserModel(u))
	}
	return users, nil
}

func (s *UserService) GetUserByID(ctx context.Context, id uuid.UUID) (UserModel, error) {
	dbUser, err := s.q.GetUserByID(ctx, id)
	if err != nil {
		return UserModel{}, fmt.Errorf("getting user by id: %w", err)
	}
	return FromDBToUserModel(dbUser), nil
}

func (s *UserService) GetUserByEmail(ctx context.Context, email string) (UserModel, error) {
	dbUser, err := s.q.GetUserByEmail(ctx, email)
	if err != nil {
		return UserModel{}, fmt.Errorf("getting user by email: %w", err)
	}
	return FromDBToUserModel(dbUser), nil
}

func (s *UserService) GetUserByEmailIncludeDeleted(ctx context.Context, email string) (UserModel, error) {
	dbUser, err := s.q.GetUserByEmailIncludeDeleted(ctx, email)
	if err != nil {
		return UserModel{}, fmt.Errorf("getting user by email: %w", err)
	}
	return FromDBToUserModel(dbUser), nil
}

func (s *UserService) DeleteUser(ctx context.Context, actorID uuid.UUID, userID uuid.UUID) error {
	isSelf := actorID == userID

	if !isSelf {
		if err := s.isOwner(ctx, actorID); err != nil {
			return err
		}
	}

	// Prevent deletion of the owner
	if err := s.isOwner(ctx, userID); err == nil {
		return fmt.Errorf("cannot delete the owner")
	}

	deletedName := fmt.Sprintf("Usuário deletado (%s)", time.Now().Format("02/01/2006"))
	deletedEmail := fmt.Sprintf("usuario_deletado+%s@email.com", userID.String())
	hash, err := s.generateTempPasswordHash()
	if err != nil {
		return fmt.Errorf("generating temporary password hash: %w", err)
	}

	if err := s.q.SoftDeleteUser(ctx, sqlc.SoftDeleteUserParams{
		ID:           userID,
		Name:         &deletedName,
		Email:        deletedEmail,
		PasswordHash: string(hash),
	}); err != nil {
		return fmt.Errorf("soft deleting user: %w", err)
	}

	payload, err := json.Marshal(map[string]string{"name": deletedName})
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

func (s *UserService) isOwner(ctx context.Context, actorID uuid.UUID) error {
	ownerID, err := s.q.GetOwnerID(ctx)
	if err != nil {
		return errors.New("failed to get owner id")
	}
	if actorID != ownerID {
		return errors.New("forbidden")
	}
	return nil
}

func (s *UserService) finishInviteFlow(
	ctx context.Context,
	actorID uuid.UUID,
	dbUser sqlc.User,
	email string,
	inviteToken uuid.UUID,
	inviteExpiry time.Time,
) (UserModel, error) {

	createdUser := FromDBToUserModel(dbUser)

	tokenStr := inviteToken.String()
	inviteExpiryInHours := int64(math.Round(time.Until(inviteExpiry).Hours()))

	if emailErr := s.m.SendInvite(email, tokenStr, inviteExpiryInHours); emailErr != nil {
		fmt.Printf("warn: failed to send invite email to %s: %v\n", email, emailErr)
	}

	payload, err := json.Marshal(map[string]string{"email": email})
	if err != nil {
		return createdUser, fmt.Errorf("marshaling event payload: %w", err)
	}

	event, err := s.q.CreateEvent(ctx, sqlc.CreateEventParams{
		Type:      "user_created",
		Entity:    "user",
		EntityID:  createdUser.ID,
		Payload:   payload,
		CreatedBy: actorID,
	})
	if err != nil {
		return createdUser, fmt.Errorf("creating event: %w", err)
	}

	s.e.Broadcast(event)
	return createdUser, nil
}

func (s *UserService) generateTempPasswordHash() ([]byte, error) {
	tempPassword := make([]byte, 32)
	if _, err := rand.Read(tempPassword); err != nil {
		return make([]byte, 0), errors.New("failed to generate temp password")
	}

	hash, err := bcrypt.GenerateFromPassword(tempPassword, bcrypt.DefaultCost)
	if err != nil {
		return make([]byte, 0), errors.New("failed to hash password")
	}
	return hash, nil
}

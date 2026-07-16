package user

import (
	"context"
	"crypto/rand"
	"errors"
	"fmt"
	"math"
	"time"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/helpers"
	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/sse"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"golang.org/x/crypto/bcrypt"
)

type UserService struct {
	db helpers.PGXTransactor
	q  sqlc.Querier
	e  *sse.EventService
	m  *EmailService
}

func NewUserService(
	db helpers.PGXTransactor,
	q sqlc.Querier,
	e *sse.EventService,
	m *EmailService,
) *UserService {
	return &UserService{db: db, q: q, e: e, m: m}
}

func (s *UserService) CreateInvitedUser(
	ctx context.Context,
	actorID uuid.UUID,
	email string,
) (UserModel, error) {

	// START TRANSACTION
	tx, err := s.db.Begin(ctx)
	if err != nil {
		return UserModel{}, fmt.Errorf("starting transaction: %w", err)
	}
	defer tx.Rollback(ctx)

	qtx := sqlc.New(tx)

	if err := s.isOwner(qtx, ctx, actorID); err != nil {
		return UserModel{}, err
	}

	if email == "" {
		return UserModel{}, myerrors.ErrEmailRequired
	}

	hash, err := s.generateTempPasswordHash()
	if err != nil {
		return UserModel{}, fmt.Errorf("generating temp password: %w", err)
	}

	inviteToken := uuid.New()
	inviteExpiry := time.Now().Add(48 * time.Hour)

	_, err = qtx.GetUserByEmail(ctx, email)
	if err == nil {
		// user exists
		return UserModel{}, myerrors.ErrEmailUnavailable
	}

	if !errors.Is(err, pgx.ErrNoRows) {
		return UserModel{}, fmt.Errorf("checking existing user: %w", err)
	}

	dbUser, err := qtx.CreateUser(ctx, sqlc.CreateUserParams{
		Email:                email,
		PasswordHash:         string(hash),
		InviteToken:          &inviteToken,
		InviteTokenExpiresAt: &inviteExpiry,
	})
	if err != nil {
		if helpers.IsUniqueViolation(err) {
			return UserModel{}, myerrors.ErrEmailUnavailable
		}
		return UserModel{}, fmt.Errorf("creating user: %w", err)
	}

	return s.finishInviteFlow(tx, qtx, ctx, actorID, dbUser, email, inviteToken, inviteExpiry)
}

func (s *UserService) UpdateUser(
	ctx context.Context,
	id uuid.UUID,
	req UserUpdateRequest,
) (UserModel, error) {

	// START TRANSACTION
	tx, err := s.db.Begin(ctx)
	if err != nil {
		return UserModel{}, fmt.Errorf("starting transaction: %w", err)
	}
	defer tx.Rollback(ctx)

	qtx := sqlc.New(tx)

	existing, err := qtx.GetUserByID(ctx, id)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return UserModel{}, myerrors.ErrUserNotFound
		}
		return UserModel{}, fmt.Errorf("getting user: %w", err)
	}

	email := existing.Email
	if req.Email != nil {
		if *req.Email == "" {
			return UserModel{}, myerrors.ErrEmailRequired
		}
		email = *req.Email
	}

	hashStr := existing.PasswordHash
	if req.Password != nil && *req.Password != "" {
		hash, err := bcrypt.GenerateFromPassword([]byte(*req.Password), bcrypt.DefaultCost)
		if err != nil {
			return UserModel{}, fmt.Errorf("failed to hash password: %w", err)
		}
		hashStr = string(hash)
	}

	dbUser, err := qtx.UpdateUser(ctx, sqlc.UpdateUserParams{
		ID:           id,
		Name:         req.Name,
		Email:        email,
		PasswordHash: hashStr,
		AvatarUrl:    req.AvatarUrl,
	})
	if err != nil {
		if helpers.IsUniqueViolation(err) {
			return UserModel{}, myerrors.ErrEmailUnavailable
		}
		return UserModel{}, fmt.Errorf("updating user: %w", err)
	}

	// COMMIT TRANSACTION
	if err := tx.Commit(ctx); err != nil {
		return UserModel{}, fmt.Errorf("committing transaction: %w", err)
	}

	return FromDB(dbUser), nil
}

func (s *UserService) DeleteUser(
	ctx context.Context,
	actorID, userID uuid.UUID,
) error {
	isSelf := actorID == userID

	// START TRANSACTION
	tx, err := s.db.Begin(ctx)
	if err != nil {
		return fmt.Errorf("starting transaction: %w", err)
	}
	defer tx.Rollback(ctx)

	qtx := sqlc.New(tx)

	// Check if user exists before attempting deletion or authorization
	_, err = qtx.GetUserByID(ctx, userID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return myerrors.ErrUserNotFound
		}
		return fmt.Errorf("getting user by id for deletion: %w", err)
	}

	if !isSelf {
		if err := s.isOwner(qtx, ctx, actorID); err != nil {
			return err
		}
	}

	// Prevent deletion of the owner
	if err := s.isOwner(qtx, ctx, userID); err == nil {
		return myerrors.ErrCannotDeleteOwner
	}

	if err := qtx.DeleteUser(ctx, userID); err != nil {
		return fmt.Errorf("deleting user: %w", err)
	}

	event, err := qtx.CreateEvent(ctx, sqlc.CreateEventParams{
		Type:      "user_deleted",
		Entity:    "users",
		CreatedBy: actorID,
	})
	if err != nil {
		return fmt.Errorf("creating event: %w", err)
	}

	// COMMIT TRANSACTION
	if err := tx.Commit(ctx); err != nil {
		return fmt.Errorf("committing transaction: %w", err)
	}

	s.e.Broadcast(event)

	return nil
}

func (s *UserService) ListUsers(ctx context.Context) ([]UserModel, error) {
	dbUsers, err := s.q.GetAllUsers(ctx)
	if err != nil {
		return nil, fmt.Errorf("listing users: %w", err)
	}

	users := make([]UserModel, 0, len(dbUsers))
	for _, u := range dbUsers {
		users = append(users, FromDB(u))
	}
	return users, nil
}

func (s *UserService) GetUserByID(
	ctx context.Context,
	id uuid.UUID,
) (UserModel, error) {
	dbUser, err := s.q.GetUserByID(ctx, id)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return UserModel{}, myerrors.ErrUserNotFound
		}
		return UserModel{}, fmt.Errorf("getting user by id: %w", err)
	}
	return FromDB(dbUser), nil
}

func (s *UserService) GetUserByEmail(
	ctx context.Context,
	email string,
) (UserModel, error) {
	dbUser, err := s.q.GetUserByEmail(ctx, email)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return UserModel{}, myerrors.ErrUserNotFound
		}
		return UserModel{}, fmt.Errorf("getting user by email: %w", err)
	}
	return FromDB(dbUser), nil
}

func (s *UserService) isOwner(
	qtx *sqlc.Queries,
	ctx context.Context,
	actorID uuid.UUID,
) error {
	ownerID, err := qtx.GetOwnerID(ctx)
	if err != nil {
		return fmt.Errorf("getting owner id: %w", err)
	}
	if actorID != ownerID {
		return myerrors.ErrForbidden
	}
	return nil
}

func (s *UserService) finishInviteFlow(
	tx pgx.Tx,
	qtx *sqlc.Queries,
	ctx context.Context,
	actorID uuid.UUID,
	dbUser sqlc.User,
	email string,
	inviteToken uuid.UUID,
	inviteExpiry time.Time,
) (UserModel, error) {

	createdUser := FromDB(dbUser)

	tokenStr := inviteToken.String()
	inviteExpiryInHours := int64(math.Round(time.Until(inviteExpiry).Hours()))

	event, err := qtx.CreateEvent(ctx, sqlc.CreateEventParams{
		Type:      "user_created",
		Entity:    "users",
		CreatedBy: actorID,
	})
	if err != nil {
		return createdUser, fmt.Errorf("creating event: %w", err)
	}

	// COMMIT TRANSACTION
	if err := tx.Commit(ctx); err != nil {
		return UserModel{}, fmt.Errorf("committing transaction: %w", err)
	}

	if emailErr := s.m.SendInvite(email, tokenStr, inviteExpiryInHours); emailErr != nil {
		fmt.Printf("warn: failed to send invite email to %s: %v\n", email, emailErr)
	}

	s.e.Broadcast(event)

	return createdUser, nil
}

func (s *UserService) generateTempPasswordHash() ([]byte, error) {
	tempPassword := make([]byte, 32)
	if _, err := rand.Read(tempPassword); err != nil {
		return make([]byte, 0), fmt.Errorf("generating temp password: %w", err)
	}

	hash, err := bcrypt.GenerateFromPassword(tempPassword, bcrypt.DefaultCost)
	if err != nil {
		return make([]byte, 0), fmt.Errorf("hashing password: %w", err)
	}
	return hash, nil
}

package user

import (
	"context"
	"crypto/rand"
	"errors"
	"fmt"
	"io"
	"math"
	"time"

	"github.com/SamuelKrabbe/calculadora-spv/back/config"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/helpers"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/image"
	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/sse"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"golang.org/x/crypto/bcrypt"
)

type UserService struct {
	db  helpers.PGXTransactor
	q   sqlc.Querier
	e   *sse.EventService
	m   *EmailService
	img *image.ImageService
	cfg *config.Config
}

func NewUserService(
	db helpers.PGXTransactor,
	q sqlc.Querier,
	e *sse.EventService,
	m *EmailService,
	img *image.ImageService,
	cfg *config.Config,
) *UserService {
	return &UserService{db: db, q: q, e: e, m: m, img: img, cfg: cfg}
}

// resolveInviteAppURL validates the caller-supplied appURL against the
// configured allowlist (exact scheme+host match, same convention as
// AllowedOrigins for CORS/CSRF). Rejected rather than silently ignored, so a
// misconfigured allowlist surfaces immediately instead of quietly mailing
// the wrong domain.
func (s *UserService) resolveInviteAppURL(appURL string) (string, error) {
	for _, allowed := range s.cfg.AllowedInviteOrigins {
		if allowed == appURL {
			return appURL, nil
		}
	}
	return "", myerrors.ErrInviteOriginNotAllowed
}

func (s *UserService) CreateInvitedUser(
	ctx context.Context,
	actorID uuid.UUID,
	email string,
	appURL string,
	lang string,
) (UserModel, bool, error) {
	resolvedAppURL, err := s.resolveInviteAppURL(appURL)
	if err != nil {
		return UserModel{}, false, err
	}

	// START TRANSACTION
	tx, err := s.db.Begin(ctx)
	if err != nil {
		return UserModel{}, false, fmt.Errorf("starting transaction: %w", err)
	}
	defer tx.Rollback(ctx)

	qtx := sqlc.New(tx)

	if err := s.requireSuperuser(qtx, ctx, actorID); err != nil {
		return UserModel{}, false, err
	}

	if email == "" {
		return UserModel{}, false, myerrors.ErrEmailRequired
	}

	hash, err := s.generateTempPasswordHash()
	if err != nil {
		return UserModel{}, false, fmt.Errorf("generating temp password: %w", err)
	}

	inviteToken := uuid.New()
	inviteExpiry := time.Now().Add(48 * time.Hour)

	_, err = qtx.GetUserByEmail(ctx, email)
	if err == nil {
		return UserModel{}, false, myerrors.ErrEmailUnavailable
	}

	if !errors.Is(err, pgx.ErrNoRows) {
		return UserModel{}, false, fmt.Errorf("checking existing user: %w", err)
	}

	dbUser, err := qtx.CreateUser(ctx, sqlc.CreateUserParams{
		Email:                email,
		PasswordHash:         string(hash),
		InviteToken:          &inviteToken,
		InviteTokenExpiresAt: &inviteExpiry,
	})
	if err != nil {
		if helpers.IsUniqueViolation(err) {
			return UserModel{}, false, myerrors.ErrEmailUnavailable
		}
		return UserModel{}, false, fmt.Errorf("creating user: %w", err)
	}

	return s.finishInviteFlow(tx, qtx, ctx, actorID, dbUser, email, inviteToken, inviteExpiry, resolvedAppURL, lang)
}

func (s *UserService) UpdateUser(
	ctx context.Context,
	actorID, id uuid.UUID,
	req UserUpdateRequest,
	avatarFile io.Reader,
) (UserModel, error) {
	var newImgModel *image.ImageModel

	if avatarFile != nil {
		img, err := s.img.UploadAndSave(ctx, avatarFile)
		if err != nil {
			return UserModel{}, fmt.Errorf("processing user avatar: %w", err)
		}
		newImgModel = &img
	}

	// START TRANSACTION
	tx, err := s.db.Begin(ctx)
	if err != nil {
		if newImgModel != nil {
			_ = s.img.DeleteImage(ctx, newImgModel.ID) // Cleanup on system failure
		}
		return UserModel{}, fmt.Errorf("starting transaction: %w", err)
	}
	defer tx.Rollback(ctx)

	qtx := sqlc.New(tx)

	existing, err := qtx.GetUserByID(ctx, id)
	if err != nil {
		if newImgModel != nil {
			_ = s.img.DeleteImage(ctx, newImgModel.ID)
		}
		if errors.Is(err, pgx.ErrNoRows) {
			return UserModel{}, myerrors.ErrUserNotFound
		}
		return UserModel{}, fmt.Errorf("getting user: %w", err)
	}

	// Authorization: strictly self-service, no exceptions. Password/email
	// recovery for someone else goes through the forgot-password flow, not
	// an admin override.
	if actorID != id {
		if newImgModel != nil {
			_ = s.img.DeleteImage(ctx, newImgModel.ID)
		}
		return UserModel{}, myerrors.ErrForbidden
	}

	email := existing.Email
	if req.Email != nil {
		if *req.Email == "" {
			if newImgModel != nil {
				_ = s.img.DeleteImage(ctx, newImgModel.ID)
			}
			return UserModel{}, myerrors.ErrEmailRequired
		}
		email = *req.Email
	}

	hashStr := existing.PasswordHash
	if req.Password != nil && *req.Password != "" {
		hash, err := bcrypt.GenerateFromPassword([]byte(*req.Password), bcrypt.DefaultCost)
		if err != nil {
			if newImgModel != nil {
				_ = s.img.DeleteImage(ctx, newImgModel.ID)
			}
			return UserModel{}, fmt.Errorf("failed to hash password: %w", err)
		}
		hashStr = string(hash)
	}

	avatarImageID := existing.AvatarImageID
	oldAvatarID := existing.AvatarImageID
	removeAvatar := req.RemoveAvatar && newImgModel == nil
	if newImgModel != nil {
		avatarImageID = &newImgModel.ID
	}

	dbUser, err := qtx.UpdateUser(ctx, sqlc.UpdateUserParams{
		ID:            id,
		Name:          req.Name,
		Email:         email,
		PasswordHash:  hashStr,
		AvatarImageID: avatarImageID,
		RemoveAvatar:  removeAvatar,
	})
	if err != nil {
		if newImgModel != nil {
			_ = s.img.DeleteImage(ctx, newImgModel.ID)
		}
		if helpers.IsUniqueViolation(err) {
			return UserModel{}, myerrors.ErrEmailUnavailable
		}
		return UserModel{}, fmt.Errorf("updating user: %w", err)
	}

	// COMMIT TRANSACTION
	if err := tx.Commit(ctx); err != nil {
		if newImgModel != nil {
			_ = s.img.DeleteImage(ctx, newImgModel.ID)
		}
		return UserModel{}, fmt.Errorf("committing transaction: %w", err)
	}

	// Trigger automated cleanup of obsolete avatar file if replaced or removed
	if oldAvatarID != nil && (removeAvatar || (avatarFile != nil && (newImgModel == nil || *oldAvatarID != newImgModel.ID))) {
		_ = s.img.DeleteImage(ctx, *oldAvatarID)
	}

	user := FromCreateOrUpdateRow(dbUser)
	if newImgModel != nil {
		user.AvatarImage = &image.ImageSummaryModel{
			StorageKey: newImgModel.StorageKey,
			MimeType:   newImgModel.MimeType,
			Width:      &newImgModel.Width,
			Height:     &newImgModel.Height,
			Hash:       &newImgModel.Hash,
		}
	} else if !removeAvatar {
		user.AvatarImage = image.SummaryFromJoinFields(
			existing.AvatarStorageKey, existing.AvatarMimeType, existing.AvatarWidth, existing.AvatarHeight, existing.AvatarHash,
		)
	}

	return user, nil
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

	// Capture user record to check if an avatar exists before attempting deletion
	user, err := qtx.GetUserByID(ctx, userID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return myerrors.ErrUserNotFound
		}
		return fmt.Errorf("getting user by id for deletion: %w", err)
	}

	if !isSelf {
		if err := s.requireSuperuser(qtx, ctx, actorID); err != nil {
			return err
		}
		if user.IsSuperuser {
			return myerrors.ErrCannotRemoveSuperuser
		}
	} else if user.IsSuperuser {
		superuserIDs, err := qtx.ListSuperuserIDsForUpdate(ctx)
		if err != nil {
			return fmt.Errorf("locking superuser rows: %w", err)
		}
		if len(superuserIDs) <= 1 {
			return myerrors.ErrLastSuperuser
		}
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

	// Automatic Cleanup: Remove user avatar from storage if they had one.
	// Deduplication engine checks automatically if another entity shares this image.
	if user.AvatarImageID != nil {
		_ = s.img.DeleteImage(ctx, *user.AvatarImageID)
	}

	return nil
}

// PromoteUser grants superuser status to a plain user. Any superuser may
// call this on anyone who isn't already a superuser.
func (s *UserService) PromoteUser(ctx context.Context, actorID, targetID uuid.UUID) (UserModel, error) {
	tx, err := s.db.Begin(ctx)
	if err != nil {
		return UserModel{}, fmt.Errorf("starting transaction: %w", err)
	}
	defer tx.Rollback(ctx)

	qtx := sqlc.New(tx)

	if err := s.requireSuperuser(qtx, ctx, actorID); err != nil {
		return UserModel{}, err
	}

	target, err := qtx.GetUserByID(ctx, targetID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return UserModel{}, myerrors.ErrUserNotFound
		}
		return UserModel{}, fmt.Errorf("getting target user: %w", err)
	}
	if target.IsSuperuser {
		return UserModel{}, myerrors.ErrAlreadySuperuser
	}
	if target.InviteToken != nil {
		return UserModel{}, myerrors.ErrUserNotFound
	}

	dbUser, err := qtx.SetUserSuperuser(ctx, sqlc.SetUserSuperuserParams{ID: targetID, IsSuperuser: true})
	if err != nil {
		return UserModel{}, fmt.Errorf("promoting user: %w", err)
	}

	event, err := qtx.CreateEvent(ctx, sqlc.CreateEventParams{
		Type:      "user_promoted",
		Entity:    "users",
		CreatedBy: actorID,
	})
	if err != nil {
		return UserModel{}, fmt.Errorf("creating event: %w", err)
	}

	if err := tx.Commit(ctx); err != nil {
		return UserModel{}, fmt.Errorf("committing transaction: %w", err)
	}

	s.e.Broadcast(event)
	return FromCreateOrUpdateRow(dbUser), nil
}

// DemoteUser strips superuser status. Self only — a superuser can step
// themselves down, but can't touch another superuser's status. Blocked if
// the actor is the only remaining superuser.
func (s *UserService) DemoteUser(ctx context.Context, actorID, targetID uuid.UUID) (UserModel, error) {
	if actorID != targetID {
		return UserModel{}, myerrors.ErrForbidden
	}

	tx, err := s.db.Begin(ctx)
	if err != nil {
		return UserModel{}, fmt.Errorf("starting transaction: %w", err)
	}
	defer tx.Rollback(ctx)

	qtx := sqlc.New(tx)

	target, err := qtx.GetUserByID(ctx, targetID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return UserModel{}, myerrors.ErrUserNotFound
		}
		return UserModel{}, fmt.Errorf("getting target user: %w", err)
	}
	if !target.IsSuperuser {
		return UserModel{}, myerrors.ErrForbidden
	}

	superuserIDs, err := qtx.ListSuperuserIDsForUpdate(ctx)
	if err != nil {
		return UserModel{}, fmt.Errorf("locking superuser rows: %w", err)
	}
	if len(superuserIDs) <= 1 {
		return UserModel{}, myerrors.ErrLastSuperuser
	}

	dbUser, err := qtx.SetUserSuperuser(ctx, sqlc.SetUserSuperuserParams{ID: targetID, IsSuperuser: false})
	if err != nil {
		return UserModel{}, fmt.Errorf("demoting user: %w", err)
	}

	event, err := qtx.CreateEvent(ctx, sqlc.CreateEventParams{
		Type:      "user_demoted",
		Entity:    "users",
		CreatedBy: actorID,
	})
	if err != nil {
		return UserModel{}, fmt.Errorf("creating event: %w", err)
	}

	if err := tx.Commit(ctx); err != nil {
		return UserModel{}, fmt.Errorf("committing transaction: %w", err)
	}

	s.e.Broadcast(event)
	return FromCreateOrUpdateRow(dbUser), nil
}

func (s *UserService) ListUsers(ctx context.Context) ([]UserModel, error) {
	dbUsers, err := s.q.ListUsers(ctx)
	if err != nil {
		return nil, fmt.Errorf("listing users: %w", err)
	}
	return FromListRows(dbUsers), nil
}

func (s *UserService) GetUserByID(ctx context.Context, id uuid.UUID) (UserModel, error) {
	dbUser, err := s.q.GetUserByID(ctx, id)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return UserModel{}, myerrors.ErrUserNotFound
		}
		return UserModel{}, fmt.Errorf("getting user by id: %w", err)
	}
	return FromGetByIDRow(dbUser), nil
}

func (s *UserService) GetUserByEmail(ctx context.Context, email string) (UserModel, error) {
	dbUser, err := s.q.GetUserByEmail(ctx, email)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return UserModel{}, myerrors.ErrUserNotFound
		}
		return UserModel{}, fmt.Errorf("getting user by email: %w", err)
	}
	return FromGetByEmailRow(dbUser), nil
}

func (s *UserService) requireSuperuser(qtx *sqlc.Queries, ctx context.Context, actorID uuid.UUID) error {
	actor, err := qtx.GetUserByID(ctx, actorID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return myerrors.ErrForbidden
		}
		return fmt.Errorf("checking superuser status: %w", err)
	}
	if !actor.IsSuperuser {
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
	appURL string,
	lang string,
) (UserModel, bool, error) {
	createdUser := FromCreateOrUpdateRow(dbUser)
	tokenStr := inviteToken.String()
	inviteExpiryInHours := int64(math.Round(time.Until(inviteExpiry).Hours()))

	event, err := qtx.CreateEvent(ctx, sqlc.CreateEventParams{
		Type:      "user_created",
		Entity:    "users",
		CreatedBy: actorID,
	})
	if err != nil {
		return createdUser, false, fmt.Errorf("creating event: %w", err)
	}

	if err := tx.Commit(ctx); err != nil {
		return UserModel{}, false, fmt.Errorf("committing transaction: %w", err)
	}

	// The user row is already committed at this point, so a failed send
	// can't roll back the invite — surface it to the caller instead of
	// only logging, so the admin UI can tell the operator to resend it.
	emailSent := true
	if emailErr := s.m.SendInvite(email, tokenStr, inviteExpiryInHours, appURL, lang); emailErr != nil {
		fmt.Printf("warn: failed to send invite email to %s: %v\n", email, emailErr)
		emailSent = false
	}

	s.e.Broadcast(event)
	return createdUser, emailSent, nil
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

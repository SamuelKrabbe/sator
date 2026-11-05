package user

import (
	"context"
	"crypto/rand"
	"errors"
	"fmt"
	"io"
	"math"
	"strings"
	"time"

	"github.com/SamuelKrabbe/calculadora-spv/back/config"
	genericauth "github.com/SamuelKrabbe/calculadora-spv/back/internal/auth"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/helpers"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/image"
	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/sse"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"golang.org/x/crypto/bcrypt"
)

const inviteTTL = 48 * time.Hour

type UserService struct {
	db  helpers.PGXTransactor
	q   sqlc.Querier
	e   *sse.EventService
	m   *EmailService
	img *image.ImageService
	cfg *config.Config
	// Falhas na checagem da senha atual por ator: a checagem é um oráculo de adivinhação para uma sessão roubada.
	pwRL *genericauth.RateLimiter
}

func NewUserService(
	db helpers.PGXTransactor,
	q sqlc.Querier,
	e *sse.EventService,
	m *EmailService,
	img *image.ImageService,
	cfg *config.Config,
) *UserService {
	return &UserService{
		db: db, q: q, e: e, m: m, img: img, cfg: cfg,
		pwRL: genericauth.NewRateLimiter(currentPasswordTries, currentPasswordWindow),
	}
}

// Rejeitado em vez de ignorado, para uma allowlist mal configurada aparecer em vez de
// mandar email para o domínio errado em silêncio.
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
	inviteExpiry := time.Now().Add(inviteTTL)

	// A busca ignora caixa, então isto também recusa uma duplicata que só difere na caixa.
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

	return s.finishInviteFlow(tx, qtx, ctx, actorID, "user_created", dbUser, email, inviteToken, inviteExpiry, resolvedAppURL, lang)
}

// ResendInvite troca o token antigo pelo novo na mesma instrução, então o link anterior
// para de funcionar assim que isto commita.
func (s *UserService) ResendInvite(
	ctx context.Context,
	actorID, targetID uuid.UUID,
	appURL string,
	lang string,
) (UserModel, bool, error) {
	resolvedAppURL, err := s.resolveInviteAppURL(appURL)
	if err != nil {
		return UserModel{}, false, err
	}

	tx, err := s.db.Begin(ctx)
	if err != nil {
		return UserModel{}, false, fmt.Errorf("starting transaction: %w", err)
	}
	defer tx.Rollback(ctx)

	qtx := sqlc.New(tx)

	if err := s.requireSuperuser(qtx, ctx, actorID); err != nil {
		return UserModel{}, false, err
	}

	target, err := qtx.GetUserByID(ctx, targetID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return UserModel{}, false, myerrors.ErrUserNotFound
		}
		return UserModel{}, false, fmt.Errorf("getting user: %w", err)
	}
	if target.InviteToken == nil {
		return UserModel{}, false, myerrors.ErrUserNotPending
	}

	inviteToken := uuid.New()
	inviteExpiry := time.Now().Add(inviteTTL)

	dbUser, err := qtx.ReissueUserInvite(ctx, sqlc.ReissueUserInviteParams{
		ID:                   targetID,
		InviteToken:          &inviteToken,
		InviteTokenExpiresAt: &inviteExpiry,
	})
	if err != nil {
		// Aceito entre a leitura acima e esta escrita.
		if errors.Is(err, pgx.ErrNoRows) {
			return UserModel{}, false, myerrors.ErrUserNotPending
		}
		return UserModel{}, false, fmt.Errorf("reissuing invite: %w", err)
	}

	return s.finishInviteFlow(tx, qtx, ctx, actorID, "user_invite_resent", dbUser, dbUser.Email, inviteToken, inviteExpiry, resolvedAppURL, lang)
}

func (s *UserService) UpdateUser(
	ctx context.Context,
	actorID, id uuid.UUID,
	req UserUpdateRequest,
	avatarFile io.Reader,
) (UserModel, error) {
	// Gate de autoatendimento primeiro: um chute errado não pode custar um decode, um encode PNG e um put no bucket.
	if err := s.authorizeSelfUpdate(ctx, actorID, id, req); err != nil {
		return UserModel{}, err
	}

	var newImgModel *image.ImageModel

	if avatarFile != nil {
		img, err := s.img.UploadAndSave(ctx, avatarFile)
		if err != nil {
			return UserModel{}, fmt.Errorf("processing user avatar: %w", err)
		}
		newImgModel = &img
	}

	tx, err := s.db.Begin(ctx)
	if err != nil {
		if newImgModel != nil {
			_ = s.img.DeleteImage(ctx, newImgModel.ID) // desfaz o upload numa falha do sistema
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

	email := existing.Email
	if req.Email != nil {
		email = *req.Email
	}

	if emailChanged(existing.Email, email) {
		taken, err := qtx.EmailTakenByOtherUser(ctx, sqlc.EmailTakenByOtherUserParams{Email: email, ID: id})
		if err != nil {
			if newImgModel != nil {
				_ = s.img.DeleteImage(ctx, newImgModel.ID)
			}
			return UserModel{}, fmt.Errorf("checking email availability: %w", err)
		}
		if taken {
			if newImgModel != nil {
				_ = s.img.DeleteImage(ctx, newImgModel.ID)
			}
			return UserModel{}, myerrors.ErrEmailUnavailable
		}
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

	event, err := qtx.CreateEvent(ctx, userUpdatedEvent(actorID))
	if err != nil {
		if newImgModel != nil {
			_ = s.img.DeleteImage(ctx, newImgModel.ID)
		}
		return UserModel{}, fmt.Errorf("creating event: %w", err)
	}

	if err := tx.Commit(ctx); err != nil {
		if newImgModel != nil {
			_ = s.img.DeleteImage(ctx, newImgModel.ID)
		}
		return UserModel{}, fmt.Errorf("committing transaction: %w", err)
	}

	s.e.Broadcast(event)

	// Apaga o arquivo do avatar antigo quando é substituído ou removido.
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

// Outras telas do staff listam usuários por nome, email e avatar, então uma edição de perfil precisa chegar a elas.
func userUpdatedEvent(actorID uuid.UUID) sqlc.CreateEventParams {
	return sqlc.CreateEventParams{Type: "user_updated", Entity: "users", CreatedBy: actorID}
}

// Linhas convidadas antes da normalização de endereços podem ter espaços ou nome de exibição,
// então o valor gravado é normalizado antes de comparar; um inválido só é aparado.
func comparableEmail(raw string) string {
	if addr, err := normalizeEmail(raw); err == nil {
		return addr
	}
	return strings.TrimSpace(raw)
}

// Diferencia caixa de propósito: a query de unicidade já ignora caixa, isto só a pula
// quando o endereço gravado não mudou.
func emailChanged(current, next string) bool {
	return comparableEmail(current) != comparableEmail(next)
}

// Tanto senha nova quanto email novo (o esqueci-a-senha manda para ele) entregam a conta.
func needsCurrentPassword(currentEmail string, req UserUpdateRequest) bool {
	emailChanged := req.Email != nil && emailChanged(currentEmail, *req.Email)
	passwordChanged := req.Password != nil && *req.Password != ""
	return emailChanged || passwordChanged
}

// Estritamente autoatendimento: recuperar a conta de outra pessoa passa pelo esqueci-a-senha.
func (s *UserService) authorizeSelfUpdate(ctx context.Context, actorID, id uuid.UUID, req UserUpdateRequest) error {
	if actorID != id {
		return myerrors.ErrForbidden
	}
	existing, err := s.q.GetUserByID(ctx, id)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return myerrors.ErrUserNotFound
		}
		return fmt.Errorf("getting user: %w", err)
	}
	if req.Email != nil && *req.Email == "" {
		return myerrors.ErrEmailRequired
	}
	if needsCurrentPassword(existing.Email, req) {
		return verifyWithBudget(s.pwRL, actorID.String(), existing.PasswordHash, req.CurrentPassword)
	}
	return nil
}

// Uma sessão roubada não pode bastar para tomar a conta.
func verifyCurrentPassword(hash string, current *string) error {
	if current == nil || *current == "" {
		return myerrors.ErrInvalidCurrentPassword
	}
	if err := bcrypt.CompareHashAndPassword([]byte(hash), []byte(*current)); err != nil {
		return myerrors.ErrInvalidCurrentPassword
	}
	return nil
}

const (
	currentPasswordTries  = 5
	currentPasswordWindow = 15 * time.Minute
)

// Só um chute errado de verdade é cobrado: campo vazio nunca chega ao bcrypt, então não
// diz nada ao atacante.
func verifyWithBudget(rl *genericauth.RateLimiter, key, hash string, current *string) error {
	if rl.Exhausted(key) {
		return myerrors.ErrCurrentPasswordRateLimited
	}
	err := verifyCurrentPassword(hash, current)
	if err == nil {
		rl.Reset(key)
		return nil
	}
	if current != nil && *current != "" && rl.Allow(key) != nil {
		return myerrors.ErrCurrentPasswordRateLimited
	}
	return err
}

func (s *UserService) DeleteUser(
	ctx context.Context,
	actorID, userID uuid.UUID,
) error {
	isSelf := actorID == userID

	tx, err := s.db.Begin(ctx)
	if err != nil {
		return fmt.Errorf("starting transaction: %w", err)
	}
	defer tx.Rollback(ctx)

	qtx := sqlc.New(tx)

	// Lê a linha antes de apagar, para saber se há avatar a limpar.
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

	// Sem foreign key desde a migration 00013, então o delete não cascateia para eles.
	if err := qtx.DeleteRefreshTokensBySubject(ctx, sqlc.DeleteRefreshTokensBySubjectParams{
		SubjectID:   userID,
		SubjectType: genericauth.StaffSubjectType,
	}); err != nil {
		return fmt.Errorf("deleting refresh tokens: %w", err)
	}

	event, err := qtx.CreateEvent(ctx, sqlc.CreateEventParams{
		Type:      "user_deleted",
		Entity:    "users",
		CreatedBy: actorID,
	})
	if err != nil {
		return fmt.Errorf("creating event: %w", err)
	}

	if err := tx.Commit(ctx); err != nil {
		return fmt.Errorf("committing transaction: %w", err)
	}

	s.e.Broadcast(event)

	// O engine de dedup checa outros donos antes de remover o arquivo de fato.
	if user.AvatarImageID != nil {
		_ = s.img.DeleteImage(ctx, *user.AvatarImageID)
	}

	return nil
}

// PromoteUser deixa qualquer superuser promover quem ainda não é superuser.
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

// DemoteUser só rebaixa a si mesmo, e é bloqueado para o último superuser restante.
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
	eventType string,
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
		Type:      eventType,
		Entity:    "users",
		CreatedBy: actorID,
	})
	if err != nil {
		return createdUser, false, fmt.Errorf("creating event: %w", err)
	}

	if err := tx.Commit(ctx); err != nil {
		return UserModel{}, false, fmt.Errorf("committing transaction: %w", err)
	}

	// A linha já foi commitada, então uma falha no envio não a desfaz: expõe a falha para
	// a UI do admin oferecer reenvio.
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

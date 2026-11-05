package partnerbrands

import (
	"context"
	"errors"
	"fmt"
	"math/rand/v2"
	"time"

	genericauth "github.com/SamuelKrabbe/calculadora-spv/back/internal/auth"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/helpers"
	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

type PartnerBrandService struct {
	db helpers.PGXTransactor
	q  sqlc.Querier
	e  SessionSignaller
}

func NewPartnerBrandService(db helpers.PGXTransactor, q sqlc.Querier, e SessionSignaller) *PartnerBrandService {
	return &PartnerBrandService{db: db, q: q, e: e}
}

// A restrição que falhou diz qual campo o admin errou.
func classifyWriteError(err error) error {
	switch helpers.ConstraintName(err) {
	case "partner_brands_code_key":
		return myerrors.ErrBrandCodeUnavailable
	case "partner_brands_partner_brand_unique":
		return myerrors.ErrPartnerBrandExists
	case "partner_brands_partner_id_fkey":
		return myerrors.ErrPartnerNotFound
	case "partner_brands_brand_id_fkey":
		return myerrors.ErrBrandNotFound
	case "partner_brands_code_check":
		return myerrors.ErrInvalidBrandCode
	}
	return fmt.Errorf("writing partner brand: %w", err)
}

func (s *PartnerBrandService) CreatePartnerBrand(ctx context.Context, actorID uuid.UUID, req PartnerBrandCreateRequest) (PartnerBrandModel, error) {
	tx, err := s.db.Begin(ctx)
	if err != nil {
		return PartnerBrandModel{}, fmt.Errorf("starting transaction: %w", err)
	}
	defer tx.Rollback(ctx)
	qtx := sqlc.New(tx)

	row, err := qtx.CreatePartnerBrand(ctx, sqlc.CreatePartnerBrandParams{
		PartnerID: req.PartnerID, BrandID: req.BrandID, Code: req.Code, IsTest: req.IsTest,
	})
	if err != nil {
		return PartnerBrandModel{}, classifyWriteError(err)
	}
	event, err := qtx.CreateEvent(ctx, sqlc.CreateEventParams{
		Type: "partner_brand_created", Entity: "partner_brands", CreatedBy: actorID,
	})
	if err != nil {
		return PartnerBrandModel{}, fmt.Errorf("creating event: %w", err)
	}
	if err := tx.Commit(ctx); err != nil {
		return PartnerBrandModel{}, fmt.Errorf("committing transaction: %w", err)
	}
	s.e.Broadcast(event)
	return FromRow(row), nil
}

func (s *PartnerBrandService) UpdatePartnerBrand(ctx context.Context, actorID, id uuid.UUID, req PartnerBrandUpdateRequest) (PartnerBrandModel, error) {
	existing, err := s.q.GetPartnerBrandByID(ctx, id)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return PartnerBrandModel{}, myerrors.ErrPartnerBrandNotFound
		}
		return PartnerBrandModel{}, fmt.Errorf("getting code: %w", err)
	}
	code := existing.Code
	if req.Code != nil {
		code = *req.Code
	}
	brandID := existing.BrandID
	if req.BrandID != nil {
		brandID = *req.BrandID
	}
	isTest := existing.IsTest
	if req.IsTest != nil {
		isTest = *req.IsTest
	}

	tx, err := s.db.Begin(ctx)
	if err != nil {
		return PartnerBrandModel{}, fmt.Errorf("starting transaction: %w", err)
	}
	defer tx.Rollback(ctx)
	qtx := sqlc.New(tx)

	// O código é a única credencial, então rotacioná-lo mata os refresh tokens e o carimbo mata os
	// access tokens já emitidos, via RequireActivePartner. Virar código de teste também: nenhum veio de unlock.
	revoked := shouldRevokeOnCodeChange(existing.Code, req) || (isTest && !existing.IsTest)
	if revoked {
		if err := qtx.DeleteRefreshTokensBySubject(ctx, sqlc.DeleteRefreshTokensBySubjectParams{
			SubjectID: id, SubjectType: genericauth.PartnerBrandSubjectType,
		}); err != nil {
			return PartnerBrandModel{}, fmt.Errorf("revoking sessions: %w", err)
		}
		if err := qtx.RevokeBrandSessions(ctx, id); err != nil {
			return PartnerBrandModel{}, fmt.Errorf("stamping session revocation: %w", err)
		}
	}

	row, err := qtx.UpdatePartnerBrand(ctx, sqlc.UpdatePartnerBrandParams{
		ID: id, BrandID: brandID, Code: code, IsTest: isTest,
	})
	if err != nil {
		return PartnerBrandModel{}, classifyWriteError(err)
	}
	event, err := qtx.CreateEvent(ctx, sqlc.CreateEventParams{
		Type: "partner_brand_updated", Entity: "partner_brands", CreatedBy: actorID,
	})
	if err != nil {
		return PartnerBrandModel{}, fmt.Errorf("creating event: %w", err)
	}
	moved := brandID != existing.BrandID
	var movedEvent sqlc.Event
	if moved {
		// O app recarrega os padrões por esta entidade, não por session_refresh.
		movedEvent, err = qtx.CreateEvent(ctx, sqlc.CreateEventParams{
			Type: "partner_brand_moved", Entity: "brand_standards", CreatedBy: actorID,
		})
		if err != nil {
			return PartnerBrandModel{}, fmt.Errorf("creating event: %w", err)
		}
	}
	if err := tx.Commit(ctx); err != nil {
		return PartnerBrandModel{}, fmt.Errorf("committing transaction: %w", err)
	}

	s.e.Broadcast(event)
	if moved {
		s.e.Broadcast(movedEvent)
	}
	if revoked {
		s.e.RevokeSessions(genericauth.PartnerBrandSubjectType, id.String(), genericauth.CodeSessionsRevoked)
	}
	// O app aberto de um código movido rebusca marca e padrões; um revogado já está
	// saindo e ignora isto.
	s.e.RefreshSessions(genericauth.PartnerBrandSubjectType, id.String())

	m := FromRow(row)
	m.ActiveSessions = int(existing.ActiveSessions)
	if revoked {
		m.ActiveSessions = 0
	}
	return m, nil
}

func (s *PartnerBrandService) DeletePartnerBrand(ctx context.Context, actorID, id uuid.UUID) error {
	if _, err := s.q.GetPartnerBrandByID(ctx, id); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return myerrors.ErrPartnerBrandNotFound
		}
		return fmt.Errorf("getting code: %w", err)
	}

	tx, err := s.db.Begin(ctx)
	if err != nil {
		return fmt.Errorf("starting transaction: %w", err)
	}
	defer tx.Rollback(ctx)
	qtx := sqlc.New(tx)

	if err := qtx.DeleteRefreshTokensBySubject(ctx, sqlc.DeleteRefreshTokensBySubjectParams{
		SubjectID: id, SubjectType: genericauth.PartnerBrandSubjectType,
	}); err != nil {
		return fmt.Errorf("revoking sessions: %w", err)
	}
	if err := qtx.DeletePartnerBrand(ctx, id); err != nil {
		return fmt.Errorf("deleting code: %w", err)
	}
	event, err := qtx.CreateEvent(ctx, sqlc.CreateEventParams{
		Type: "partner_brand_deleted", Entity: "partner_brands", CreatedBy: actorID,
	})
	if err != nil {
		return fmt.Errorf("creating event: %w", err)
	}
	if err := tx.Commit(ctx); err != nil {
		return fmt.Errorf("committing transaction: %w", err)
	}
	s.e.Broadcast(event)
	// O guard já reprova a próxima requisição; isto faz um app aberto sair agora.
	s.e.RevokeSessions(genericauth.PartnerBrandSubjectType, id.String(), genericauth.CodePartnerInactive)
	return nil
}

// UnlockTestCodeLogin libera um código de teste para um login; o evento registra quem liberou.
func (s *PartnerBrandService) UnlockTestCodeLogin(ctx context.Context, actorID, id uuid.UUID) (time.Time, error) {
	existing, err := s.q.GetPartnerBrandByID(ctx, id)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return time.Time{}, myerrors.ErrPartnerBrandNotFound
		}
		return time.Time{}, fmt.Errorf("getting code: %w", err)
	}
	if !existing.IsTest {
		return time.Time{}, myerrors.ErrNotTestCode
	}

	tx, err := s.db.Begin(ctx)
	if err != nil {
		return time.Time{}, fmt.Errorf("starting transaction: %w", err)
	}
	defer tx.Rollback(ctx)
	qtx := sqlc.New(tx)

	until, err := qtx.UnlockTestCodeLogin(ctx, id)
	if err != nil {
		// Apagado ou desmarcado desde a leitura acima.
		if errors.Is(err, pgx.ErrNoRows) {
			return time.Time{}, myerrors.ErrNotTestCode
		}
		return time.Time{}, fmt.Errorf("unlocking code: %w", err)
	}
	if until == nil {
		return time.Time{}, errors.New("unlocking code: no expiry returned")
	}
	event, err := qtx.CreateEvent(ctx, sqlc.CreateEventParams{
		Type: "partner_brand_unlocked", Entity: "partner_brands", CreatedBy: actorID,
	})
	if err != nil {
		return time.Time{}, fmt.Errorf("creating event: %w", err)
	}
	if err := tx.Commit(ctx); err != nil {
		return time.Time{}, fmt.Errorf("committing transaction: %w", err)
	}
	s.e.Broadcast(event)
	return *until, nil
}

func (s *PartnerBrandService) ListPartnerBrands(ctx context.Context) ([]PartnerBrandModel, error) {
	rows, err := s.q.ListPartnerBrands(ctx)
	if err != nil {
		return nil, fmt.Errorf("listing codes: %w", err)
	}
	return FromListRows(rows), nil
}

func (s *PartnerBrandService) GetPartnerBrandByID(ctx context.Context, id uuid.UUID) (PartnerBrandModel, error) {
	row, err := s.q.GetPartnerBrandByID(ctx, id)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return PartnerBrandModel{}, myerrors.ErrPartnerBrandNotFound
		}
		return PartnerBrandModel{}, fmt.Errorf("getting code: %w", err)
	}
	return FromGetByIDRow(row), nil
}

// Uma requisição que omite o código, ou o reenvia igual, não pode custar
// à marca suas sessões ativas.
func codeChanged(existing string, requested *string) bool {
	return requested != nil && *requested != existing
}

// Editar um código é correção de typo que não deve incomodar ninguém, ou rotação após vazamento que
// deve encerrar toda sessão. Só o admin sabe qual; uma requisição sem indicação revoga.
func shouldRevokeOnCodeChange(existing string, req PartnerBrandUpdateRequest) bool {
	if !codeChanged(existing, req.Code) {
		return false
	}
	return req.RevokeSessions == nil || *req.RevokeSessions
}

func (s *PartnerBrandService) GetLoginAnalyticsBreakdown(ctx context.Context, brandID uuid.UUID) ([]LoginAnalyticsBreakdownModel, error) {
	rows, err := s.q.GetLoginAnalyticsBreakdown(ctx, sqlc.GetLoginAnalyticsBreakdownParams{
		SubjectID:   brandID,
		SubjectType: genericauth.PartnerBrandSubjectType,
	})
	if err != nil {
		return nil, fmt.Errorf("getting login analytics breakdown: %w", err)
	}
	return FromLoginAnalyticsBreakdownRows(rows), nil
}

const (
	brandCodeSpace = 10000
	maxAttempts    = 20
)

func (s *PartnerBrandService) SuggestPartnerBrandCode(ctx context.Context) (string, error) {
	for range maxAttempts {
		code := fmt.Sprintf("%04d", rand.IntN(brandCodeSpace))
		exists, err := s.q.CheckPartnerBrandCodeExists(ctx, code)
		if err != nil {
			return "", fmt.Errorf("checking partner brand code: %w", err)
		}
		if !exists {
			return code, nil
		}
	}
	return "", myerrors.ErrNoBrandCodeSuggestion
}

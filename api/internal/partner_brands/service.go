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

// The failed constraint says which field the admin got wrong.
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

	// The code is the only credential, so rotating it kills the refresh tokens; the
	// stamp kills the access tokens already out, via RequireActivePartner. A code turned
	// into a test code loses them too: none of them came through an unlock.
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
		// The app reloads standards on this entity, not on session_refresh.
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
	// A moved code's open app refetches its brand and standards; a revoked one is
	// already leaving and ignores this.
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
	// The guard already fails the next request; this makes an open app leave now.
	s.e.RevokeSessions(genericauth.PartnerBrandSubjectType, id.String(), genericauth.CodePartnerInactive)
	return nil
}

// Opens a test code for one login; the event is the record of who opened it.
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
		// Deleted or unmarked since the read above.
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

// A request that omits the code, or resends it unchanged, must not cost the
// brand its live sessions.
func codeChanged(existing string, requested *string) bool {
	return requested != nil && *requested != existing
}

// A code edit is a typo fix that should disturb nobody or a rotation after a leak that
// must end every session. Only the admin knows which; a request that is silent revokes.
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

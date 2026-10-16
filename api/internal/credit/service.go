package credit

import (
	"context"
	"errors"
	"fmt"
	"io"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/helpers"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/image"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
)

const eventEntity = "credits"

type CreditService struct {
	db  helpers.PGXTransactor
	q   sqlc.Querier
	e   SessionSignaller
	img *image.ImageService
}

func NewCreditService(
	db helpers.PGXTransactor,
	q sqlc.Querier,
	e SessionSignaller,
	img *image.ImageService,
) *CreditService {
	return &CreditService{db: db, q: q, e: e, img: img}
}

func (s *CreditService) ListCredits(ctx context.Context) ([]CreditModel, error) {
	rows, err := s.q.ListCredits(ctx)
	if err != nil {
		return nil, fmt.Errorf("listing credits: %w", err)
	}
	return FromListRows(rows), nil
}

func (s *CreditService) CreateCredit(
	ctx context.Context,
	actorID uuid.UUID,
	req CreditCreateRequest,
	logoFile io.Reader,
) (CreditModel, error) {
	plan, err := planCreate(req, logoFile != nil)
	if err != nil {
		return CreditModel{}, err
	}

	var logoID *uuid.UUID
	if plan.partnerID == nil {
		img, err := s.img.UploadAndSave(ctx, logoFile)
		if err != nil {
			return CreditModel{}, fmt.Errorf("processing credit logo: %w", err)
		}
		logoID = &img.ID
	}

	tx, err := s.db.Begin(ctx)
	if err != nil {
		s.discardImage(ctx, logoID)
		return CreditModel{}, fmt.Errorf("starting transaction: %w", err)
	}
	committed := false
	defer func() {
		if committed {
			return
		}
		// Rolled back before the delete: the tx's own insert would hold the image row.
		_ = tx.Rollback(ctx)
		s.discardImage(ctx, logoID)
	}()

	qtx := sqlc.New(tx)
	if err := qtx.LockCredits(ctx); err != nil {
		return CreditModel{}, fmt.Errorf("locking credits: %w", err)
	}

	count, err := qtx.CountCredits(ctx)
	if err != nil {
		return CreditModel{}, fmt.Errorf("counting credits: %w", err)
	}
	if count >= MaxCredits {
		return CreditModel{}, myerrors.ErrCreditsFull
	}
	last, err := qtx.MaxCreditPosition(ctx)
	if err != nil {
		return CreditModel{}, fmt.Errorf("reading last credit position: %w", err)
	}

	params := sqlc.InsertCreditParams{Position: last + 1, PartnerID: plan.partnerID}
	if plan.partnerID == nil {
		params.Name = &plan.name
		params.LogoImageID = logoID
		params.LogoPlate = &plan.logoPlate
		params.WebsiteUrl = plan.websiteURL
	}
	inserted, err := qtx.InsertCredit(ctx, params)
	if err != nil {
		if mapped := classifyInsertError(err); mapped != nil {
			return CreditModel{}, mapped
		}
		return CreditModel{}, fmt.Errorf("creating credit: %w", err)
	}

	row, err := qtx.GetResolvedCreditByID(ctx, inserted.ID)
	if err != nil {
		return CreditModel{}, fmt.Errorf("reading created credit: %w", err)
	}
	event, err := qtx.CreateEvent(ctx, sqlc.CreateEventParams{
		Type: "credit_created", Entity: eventEntity, CreatedBy: actorID,
	})
	if err != nil {
		return CreditModel{}, fmt.Errorf("creating event: %w", err)
	}

	if err := tx.Commit(ctx); err != nil {
		return CreditModel{}, fmt.Errorf("committing transaction: %w", err)
	}
	committed = true

	s.e.Broadcast(event)
	return FromResolvedRow(row), nil
}

func (s *CreditService) UpdateCredit(
	ctx context.Context,
	actorID, creditID uuid.UUID,
	req CreditUpdateRequest,
	logoFile io.Reader,
) (CreditModel, error) {
	existing, err := s.q.GetCreditByID(ctx, creditID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return CreditModel{}, myerrors.ErrCreditNotFound
		}
		return CreditModel{}, fmt.Errorf("getting credit for update: %w", err)
	}
	// Ahead of the upload, or a refused edit leaves an orphan image in the bucket.
	if existing.PartnerID != nil {
		return CreditModel{}, myerrors.ErrCreditIsPartner
	}
	req, err = planUpdate(req)
	if err != nil {
		return CreditModel{}, err
	}

	var newLogoID *uuid.UUID
	if logoFile != nil {
		img, err := s.img.UploadAndSave(ctx, logoFile)
		if err != nil {
			return CreditModel{}, fmt.Errorf("processing new credit logo: %w", err)
		}
		newLogoID = &img.ID
	}

	tx, err := s.db.Begin(ctx)
	if err != nil {
		s.discardImage(ctx, newLogoID)
		return CreditModel{}, fmt.Errorf("starting transaction: %w", err)
	}
	committed := false
	defer func() {
		if committed {
			return
		}
		_ = tx.Rollback(ctx)
		s.discardImage(ctx, newLogoID)
	}()

	qtx := sqlc.New(tx)
	if err := qtx.LockCredits(ctx); err != nil {
		return CreditModel{}, fmt.Errorf("locking credits: %w", err)
	}

	// Re-read under the lock: a delete may have landed since the check above.
	current, err := qtx.GetCreditByID(ctx, creditID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return CreditModel{}, myerrors.ErrCreditNotFound
		}
		return CreditModel{}, fmt.Errorf("re-reading credit for update: %w", err)
	}

	if _, err := qtx.UpdateOwnCredit(ctx, sqlc.UpdateOwnCreditParams{
		ID:          creditID,
		Name:        req.Name,
		LogoImageID: newLogoID,
		LogoPlate:   req.LogoPlate,
		WebsiteUrl:  req.WebsiteURL,
	}); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return CreditModel{}, myerrors.ErrCreditNotFound
		}
		return CreditModel{}, fmt.Errorf("updating credit: %w", err)
	}

	row, err := qtx.GetResolvedCreditByID(ctx, creditID)
	if err != nil {
		return CreditModel{}, fmt.Errorf("reading updated credit: %w", err)
	}
	event, err := qtx.CreateEvent(ctx, sqlc.CreateEventParams{
		Type: "credit_updated", Entity: eventEntity, CreatedBy: actorID,
	})
	if err != nil {
		return CreditModel{}, fmt.Errorf("creating event: %w", err)
	}

	if err := tx.Commit(ctx); err != nil {
		return CreditModel{}, fmt.Errorf("committing transaction: %w", err)
	}
	committed = true

	s.e.Broadcast(event)

	// Another entity sharing the old artwork makes DeleteImage refuse, which is the point.
	if newLogoID != nil && current.LogoImageID != nil && *current.LogoImageID != *newLogoID {
		_ = s.img.DeleteImage(ctx, *current.LogoImageID)
	}
	return FromResolvedRow(row), nil
}

func (s *CreditService) DeleteCredit(
	ctx context.Context,
	actorID, creditID uuid.UUID,
) error {
	tx, err := s.db.Begin(ctx)
	if err != nil {
		return fmt.Errorf("starting transaction: %w", err)
	}
	defer tx.Rollback(ctx)

	qtx := sqlc.New(tx)
	if err := qtx.LockCredits(ctx); err != nil {
		return fmt.Errorf("locking credits: %w", err)
	}

	existing, err := qtx.GetCreditByID(ctx, creditID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return myerrors.ErrCreditNotFound
		}
		return fmt.Errorf("getting credit for deletion: %w", err)
	}

	if err := qtx.DeleteCredit(ctx, creditID); err != nil {
		return fmt.Errorf("deleting credit: %w", err)
	}
	// Positions stay 0..n-1, which is what the next insert and the admin's arrows rely on.
	if err := qtx.RenumberCredits(ctx); err != nil {
		return fmt.Errorf("renumbering credits: %w", err)
	}
	event, err := qtx.CreateEvent(ctx, sqlc.CreateEventParams{
		Type: "credit_deleted", Entity: eventEntity, CreatedBy: actorID,
	})
	if err != nil {
		return fmt.Errorf("creating event: %w", err)
	}

	if err := tx.Commit(ctx); err != nil {
		return fmt.Errorf("committing transaction: %w", err)
	}

	s.e.Broadcast(event)

	// Only an own credit owns its logo; a partner's logo belongs to the partner.
	if existing.LogoImageID != nil {
		_ = s.img.DeleteImage(ctx, *existing.LogoImageID)
	}
	return nil
}

func (s *CreditService) ReorderCredits(
	ctx context.Context,
	actorID uuid.UUID,
	ids []uuid.UUID,
) ([]CreditModel, error) {
	tx, err := s.db.Begin(ctx)
	if err != nil {
		return nil, fmt.Errorf("starting transaction: %w", err)
	}
	defer tx.Rollback(ctx)

	qtx := sqlc.New(tx)
	if err := qtx.LockCredits(ctx); err != nil {
		return nil, fmt.Errorf("locking credits: %w", err)
	}

	current, err := qtx.ListCreditIDs(ctx)
	if err != nil {
		return nil, fmt.Errorf("listing credit ids: %w", err)
	}
	if err := checkOrder(current, ids); err != nil {
		return nil, err
	}

	for i, id := range ids {
		if err := qtx.SetCreditPosition(ctx, sqlc.SetCreditPositionParams{ID: id, Position: int32(i)}); err != nil {
			return nil, fmt.Errorf("setting credit position: %w", err)
		}
	}

	rows, err := qtx.ListCredits(ctx)
	if err != nil {
		return nil, fmt.Errorf("reading reordered credits: %w", err)
	}
	event, err := qtx.CreateEvent(ctx, sqlc.CreateEventParams{
		Type: "credit_reordered", Entity: eventEntity, CreatedBy: actorID,
	})
	if err != nil {
		return nil, fmt.Errorf("creating event: %w", err)
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, fmt.Errorf("committing transaction: %w", err)
	}

	s.e.Broadcast(event)
	return FromListRows(rows), nil
}

// Best effort: DeleteImage refuses while anything else still references the image.
func (s *CreditService) discardImage(ctx context.Context, id *uuid.UUID) {
	if id != nil {
		_ = s.img.DeleteImage(ctx, *id)
	}
}

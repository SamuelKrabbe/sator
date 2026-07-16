package partner

import (
	"context"
	"errors"
	"fmt"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/helpers"
	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/sse"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

type PartnerService struct {
	db helpers.PGXTransactor
	q  sqlc.Querier
	e  *sse.EventService
}

func NewPartnerService(
	db helpers.PGXTransactor,
	q sqlc.Querier,
	e *sse.EventService,
) *PartnerService {
	return &PartnerService{db: db, q: q, e: e}
}

func (s *PartnerService) CreatePartner(
	ctx context.Context,
	actorID uuid.UUID,
	req PartnerCreateRequest,
) (PartnerModel, error) {

	if req.Name == "" || req.Slug == "" {
		return PartnerModel{}, myerrors.ErrPartnerNameAndSlugRequired
	}

	// START TRANSACTION
	tx, err := s.db.Begin(ctx)
	if err != nil {
		return PartnerModel{}, fmt.Errorf("starting transaction: %w", err)
	}
	defer tx.Rollback(ctx)

	qtx := sqlc.New(tx)

	dbPartner, err := qtx.CreatePartner(ctx, sqlc.CreatePartnerParams{
		Name:        req.Name,
		Slug:        req.Slug,
		LogoUrl:     req.LogoURL,
		WebsiteUrl:  req.WebsiteURL,
		Description: req.Description,
		IsActive:    true,
		Metadata:    req.Metadata,
	})
	if err != nil {
		if helpers.IsUniqueViolation(err) {
			return PartnerModel{}, myerrors.ErrSlugUnavailable
		}
		return PartnerModel{}, fmt.Errorf("creating partner: %w", err)
	}

	partner := FromDB(dbPartner)

	event, err := qtx.CreateEvent(ctx, sqlc.CreateEventParams{
		Type:      "partner_created",
		Entity:    "partners",
		CreatedBy: actorID,
	})
	if err != nil {
		return partner, fmt.Errorf("creating event: %w", err)
	}

	// COMMIT TRANSACTION
	if err := tx.Commit(ctx); err != nil {
		return PartnerModel{}, fmt.Errorf("committing transaction: %w", err)
	}

	s.e.Broadcast(event)

	return partner, nil
}

func (s *PartnerService) UpdatePartner(
	ctx context.Context,
	actorID, partnerID uuid.UUID,
	req PartnerUpdateRequest,
) (PartnerModel, error) {

	// START TRANSACTION
	tx, err := s.db.Begin(ctx)
	if err != nil {
		return PartnerModel{}, fmt.Errorf("starting transaction: %w", err)
	}
	defer tx.Rollback(ctx)

	qtx := sqlc.New(tx)

	existing, err := qtx.GetPartnerByID(ctx, partnerID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return PartnerModel{}, myerrors.ErrPartnerNotFound
		}
		return PartnerModel{}, fmt.Errorf("getting partner by id for update: %w", err)
	}

	name := existing.Name
	if req.Name != nil {
		if *req.Name == "" {
			return PartnerModel{}, myerrors.ErrPartnerNameRequired
		}
		name = *req.Name
	}

	slug := existing.Slug
	if req.Slug != nil {
		if *req.Slug == "" {
			return PartnerModel{}, myerrors.ErrPartnerSlugRequired
		}
		slug = *req.Slug
	}

	logoURL := existing.LogoUrl
	if req.LogoURL != nil {
		if *req.LogoURL == "" {
			return PartnerModel{}, myerrors.ErrPartnerLogoRequired
		}
		logoURL = *req.LogoURL
	}

	isActive := existing.IsActive
	if req.IsActive != nil {
		isActive = *req.IsActive
	}

	dbPartner, err := qtx.UpdatePartner(ctx, sqlc.UpdatePartnerParams{
		ID:          partnerID,
		Name:        name,
		Slug:        slug,
		LogoUrl:     logoURL,
		WebsiteUrl:  req.WebsiteURL,
		Description: req.Description,
		IsActive:    isActive,
		Metadata:    req.Metadata,
	})
	if err != nil {
		if helpers.IsUniqueViolation(err) {
			return PartnerModel{}, myerrors.ErrSlugUnavailable
		}
		return PartnerModel{}, fmt.Errorf("updating partner: %w", err)
	}

	partner := FromDB(dbPartner)

	event, err := qtx.CreateEvent(ctx, sqlc.CreateEventParams{
		Type:      "partner_updated",
		Entity:    "partners",
		CreatedBy: actorID,
	})
	if err != nil {
		return partner, fmt.Errorf("creating event: %w", err)
	}

	// COMMIT TRANSACTION
	if err := tx.Commit(ctx); err != nil {
		return PartnerModel{}, fmt.Errorf("committing transaction: %w", err)
	}

	s.e.Broadcast(event)

	return partner, nil
}

func (s *PartnerService) DeletePartner(
	ctx context.Context,
	actorID, partnerID uuid.UUID,
) error {

	// START TRANSACTION
	tx, err := s.db.Begin(ctx)
	if err != nil {
		return fmt.Errorf("starting transaction: %w", err)
	}
	defer tx.Rollback(ctx)

	qtx := sqlc.New(tx)

	partner, err := qtx.GetPartnerByID(ctx, partnerID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return myerrors.ErrPartnerNotFound
		}
		return fmt.Errorf("getting partner by id for deletion: %w", err)
	}

	if err := qtx.DeletePartner(ctx, partner.ID); err != nil {
		return fmt.Errorf("deleting partner: %w", err)
	}

	event, err := qtx.CreateEvent(ctx, sqlc.CreateEventParams{
		Type:      "partner_deleted",
		Entity:    "partners",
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

func (s *PartnerService) ListPartners(
	ctx context.Context,
	req PartnerListRequest,
) ([]PartnerModel, error) {
	dbPartners, err := s.q.ListPartners(ctx, req.IsActive)
	if err != nil {
		return nil, fmt.Errorf("listing partners: %w", err)
	}

	return FromListRows(dbPartners), nil
}

func (s *PartnerService) GetPartnerByID(
	ctx context.Context,
	partnerID uuid.UUID,
) (PartnerModel, error) {
	dbPartner, err := s.q.GetPartnerByID(ctx, partnerID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return PartnerModel{}, myerrors.ErrPartnerNotFound
		}
		return PartnerModel{}, fmt.Errorf("getting partner by id: %w", err)
	}
	return FromIDRow(dbPartner), nil
}

func (s *PartnerService) GetPartnerBySlug(
	ctx context.Context,
	slug string,
) (PartnerModel, error) {
	dbPartner, err := s.q.GetPartnerBySlug(ctx, slug)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return PartnerModel{}, myerrors.ErrPartnerNotFound
		}
		return PartnerModel{}, fmt.Errorf("getting partner by slug: %w", err)
	}
	return FromSlugRow(dbPartner), nil
}

func (s *PartnerService) CountPartners(
	ctx context.Context,
	isActive bool,
) (int64, error) {
	count, err := s.q.CountPartners(ctx, &isActive)
	if err != nil {
		return 0, fmt.Errorf("counting partners: %w", err)
	}
	return count, nil
}

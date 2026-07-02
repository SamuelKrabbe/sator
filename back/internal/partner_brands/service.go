package partnerbrands

import (
	"context"
	"errors"
	"fmt"
	"math/rand/v2"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/helpers"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/sse"
	"github.com/google/uuid"
)

type PartnerBrandService struct {
	db helpers.PGXTransactor
	q  sqlc.Querier
	e  *sse.EventService
}

func NewPartnerBrandService(
	db helpers.PGXTransactor,
	q sqlc.Querier,
	e *sse.EventService,
) *PartnerBrandService {
	return &PartnerBrandService{db: db, q: q, e: e}
}

func (s *PartnerBrandService) CreatePartnerBrand(
	ctx context.Context,
	actorID, partnerID uuid.UUID,
	req CreatePartnerBrandRequest,
) (PartnerBrandModel, error) {

	// START TRANSACTION
	tx, err := s.db.Begin(ctx)
	if err != nil {
		return PartnerBrandModel{}, fmt.Errorf("starting transaction: %w", err)
	}
	defer tx.Rollback(ctx)

	qtx := sqlc.New(tx)

	dbBrand, err := qtx.CreatePartnerBrand(ctx, sqlc.CreatePartnerBrandParams{
		PartnerID: partnerID,
		Name:      req.Name,
		LogoUrl:   req.LogoURL,
		Code:      req.Code,
	})
	if err != nil {
		if helpers.IsUniqueViolation(err) {
			return PartnerBrandModel{}, errors.New("brand code already in use")
		}
		return PartnerBrandModel{}, fmt.Errorf("creating partner brand: %w", err)
	}

	event, err := qtx.CreateEvent(ctx, sqlc.CreateEventParams{
		Type:      "partner_brand_created",
		Entity:    "partner_brands",
		CreatedBy: actorID,
	})
	if err != nil {
		return PartnerBrandModel{}, fmt.Errorf("creating event: %w", err)
	}

	// COMMIT TRANSACTION
	if err := tx.Commit(ctx); err != nil {
		return PartnerBrandModel{}, fmt.Errorf("committing transaction: %w", err)
	}

	s.e.Broadcast(event)
	return FromDBToPartnerBrandModel(dbBrand), nil
}

func (s *PartnerBrandService) UpdatePartnerBrand(
	ctx context.Context,
	actorID, brandID uuid.UUID,
	req UpdatePartnerBrandRequest,
) (PartnerBrandModel, error) {

	// START TRANSACTION
	tx, err := s.db.Begin(ctx)
	if err != nil {
		return PartnerBrandModel{}, fmt.Errorf("starting transaction: %w", err)
	}
	defer tx.Rollback(ctx)

	qtx := sqlc.New(tx)

	existingBrand, err := qtx.GetPartnerBrandByID(ctx, brandID)
	if err != nil {
		return PartnerBrandModel{}, fmt.Errorf("getting current brand: %w", err)
	}

	name := existingBrand.Name
	if req.Name != nil {
		name = *req.Name
	}

	logoURL := existingBrand.LogoUrl
	if req.LogoURL != nil {
		logoURL = *req.LogoURL
	}

	code := existingBrand.Code
	if req.Code != nil {
		code = *req.Code
	}

	dbBrand, err := qtx.UpdatePartnerBrand(ctx, sqlc.UpdatePartnerBrandParams{
		ID:      brandID,
		Name:    name,
		LogoUrl: logoURL,
		Code:    code,
	})
	if err != nil {
		if helpers.IsUniqueViolation(err) {
			return PartnerBrandModel{}, errors.New("brand code already in use")
		}
		return PartnerBrandModel{}, fmt.Errorf("updating partner brand: %w", err)
	}

	event, err := qtx.CreateEvent(ctx, sqlc.CreateEventParams{
		Type:      "partner_brand_updated",
		Entity:    "partner_brands",
		CreatedBy: actorID,
	})
	if err != nil {
		return PartnerBrandModel{}, fmt.Errorf("creating event: %w", err)
	}

	// COMMIT TRANSACTION
	if err := tx.Commit(ctx); err != nil {
		return PartnerBrandModel{}, fmt.Errorf("committing transaction: %w", err)
	}

	s.e.Broadcast(event)
	return FromDBToPartnerBrandModel(dbBrand), nil
}

func (s *PartnerBrandService) DeletePartnerBrand(
	ctx context.Context,
	actorID, brandID uuid.UUID,
) error {

	// START TRANSACTION
	tx, err := s.db.Begin(ctx)
	if err != nil {
		return fmt.Errorf("starting transaction: %w", err)
	}
	defer tx.Rollback(ctx)

	qtx := sqlc.New(tx)

	brand, err := qtx.GetPartnerBrandByID(ctx, brandID)
	if err != nil {
		return fmt.Errorf("getting partner brand: %w", err)
	}

	if err := qtx.DeletePartnerBrand(ctx, brand.ID); err != nil {
		return fmt.Errorf("deleting partner brand: %w", err)
	}

	event, err := qtx.CreateEvent(ctx, sqlc.CreateEventParams{
		Type:      "partner_brand_deleted",
		Entity:    "partner_brands",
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

func (s *PartnerBrandService) ListPartnerBrandsByPartnerID(
	ctx context.Context,
	partnerID uuid.UUID,
) ([]PartnerBrandModel, error) {
	dbBrands, err := s.q.ListPartnerBrandsByPartnerID(ctx, partnerID)
	if err != nil {
		return nil, fmt.Errorf("listing partner brands: %w", err)
	}
	return FromDBToPartnerBrandModelList(dbBrands), nil
}

func (s *PartnerBrandService) GetPartnerBrandByID(
	ctx context.Context,
	brandID uuid.UUID,
) (PartnerBrandModel, error) {
	dbBrand, err := s.q.GetPartnerBrandByID(ctx, brandID)
	if err != nil {
		return PartnerBrandModel{}, fmt.Errorf("getting partner brand: %w", err)
	}
	return FromDBToPartnerBrandModel(dbBrand), nil
}

func (s *PartnerBrandService) GetPartnerBrandByCode(
	ctx context.Context,
	brandCode string,
) (PartnerBrandModel, error) {
	dbBrand, err := s.q.GetPartnerBrandByCode(ctx, brandCode)
	if err != nil {
		return PartnerBrandModel{}, fmt.Errorf("getting partner brand: %w", err)
	}
	return FromDBToPartnerBrandModel(dbBrand), nil
}

func (s *PartnerBrandService) CountPartnerBrandsByPartnerID(
	ctx context.Context,
	partnerID uuid.UUID,
) (int64, error) {
	count, err := s.q.CountPartnerBrandsByPartnerID(ctx, partnerID)
	if err != nil {
		return 0, fmt.Errorf("counting partner brands: %w", err)
	}
	return count, nil
}

const (
	brandCodeSpace = 10000 // Suggests codes from 0000 to 9999
	maxAttempts    = 20
)

func (s *PartnerBrandService) SuggestPartnerBrandCode(ctx context.Context) (string, error) {
	for range maxAttempts {
		code := fmt.Sprintf("%04d", rand.IntN(brandCodeSpace))

		exists, err := s.q.PartnerBrandCodeExists(ctx, code)
		if err != nil {
			return "", fmt.Errorf("checking partner brand code: %w", err)
		}

		if !exists {
			return code, nil
		}
	}

	return "", errors.New("could not suggest an available partner brand code")
}

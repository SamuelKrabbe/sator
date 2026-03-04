package partner

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/helpers"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/sse"
	"github.com/google/uuid"
)

type PartnerService struct {
	q sqlc.Querier
	e *sse.EventService
}

func NewPartnerService(q sqlc.Querier, e *sse.EventService) *PartnerService {
	return &PartnerService{q: q, e: e}
}

func (s *PartnerService) CreatePartner(ctx context.Context, actorID uuid.UUID, req CreatePartnerRequest) (PartnerModel, error) {
	slugTaken, err := s.q.SlugExists(ctx, sqlc.SlugExistsParams{
		Slug: req.Slug,
		ID:   nil,
	})
	if err != nil {
		return PartnerModel{}, fmt.Errorf("checking slug: %w", err)
	}
	if slugTaken {
		return PartnerModel{}, errors.New("slug already in use")
	}

	dbPartner, err := s.q.CreatePartner(ctx, sqlc.CreatePartnerParams{
		Name:        req.Name,
		Slug:        req.Slug,
		LogoUrl:     req.LogoURL,
		WebsiteUrl:  req.WebsiteURL,
		Description: req.Description,
		IsActive:    req.IsActive,
		Metadata:    req.Metadata,
	})
	if err != nil {
		if helpers.IsUniqueViolation(err) {
			return PartnerModel{}, errors.New("slug already in use")
		}
		return PartnerModel{}, fmt.Errorf("creating partner: %w", err)
	}

	partner := FromDBToPartnerModel(dbPartner)

	payload, err := json.Marshal(map[string]string{"name": partner.Name})
	if err != nil {
		return partner, fmt.Errorf("marshaling event payload: %w", err)
	}

	event, err := s.q.CreateEvent(ctx, sqlc.CreateEventParams{
		Type:      "partner_created",
		Entity:    "partner",
		EntityID:  partner.ID,
		Payload:   payload,
		CreatedBy: actorID,
	})
	if err != nil {
		return partner, fmt.Errorf("creating event: %w", err)
	}

	s.e.Broadcast(event)
	return partner, nil
}

func (s *PartnerService) UpdatePartner(ctx context.Context, actorID uuid.UUID, id uuid.UUID, req UpdatePartnerRequest) (PartnerModel, error) {
	if _, err := s.q.GetPartnerByID(ctx, id); err != nil {
		return PartnerModel{}, errors.New("partner not found")
	}

	if req.Slug != nil {
		slugTaken, err := s.q.SlugExists(ctx, sqlc.SlugExistsParams{
			Slug: *req.Slug,
			ID:   &id,
		})
		if err != nil {
			return PartnerModel{}, fmt.Errorf("checking slug: %w", err)
		}
		if slugTaken {
			return PartnerModel{}, errors.New("slug already in use")
		}
	}

	dbPartner, err := s.q.UpdatePartner(ctx, sqlc.UpdatePartnerParams{
		ID:          id,
		Name:        *req.Name,
		Slug:        *req.Slug,
		LogoUrl:     *req.LogoURL,
		WebsiteUrl:  req.WebsiteURL,
		Description: req.Description,
		IsActive:    *req.IsActive,
		Metadata:    req.Metadata,
	})
	if err != nil {
		if helpers.IsUniqueViolation(err) {
			return PartnerModel{}, errors.New("slug already in use")
		}
		return PartnerModel{}, fmt.Errorf("updating partner: %w", err)
	}

	partner := FromDBToPartnerModel(dbPartner)

	payload, err := json.Marshal(map[string]string{"name": partner.Name})
	if err != nil {
		return partner, fmt.Errorf("marshaling event payload: %w", err)
	}

	event, err := s.q.CreateEvent(ctx, sqlc.CreateEventParams{
		Type:      "partner_updated",
		Entity:    "partner",
		EntityID:  partner.ID,
		Payload:   payload,
		CreatedBy: actorID,
	})
	if err != nil {
		return partner, fmt.Errorf("creating event: %w", err)
	}

	s.e.Broadcast(event)
	return partner, nil
}

func (s *PartnerService) ListPartners(ctx context.Context, req ListPartnersRequest) ([]PartnerModel, error) {
	offset := (req.Page - 1) * req.PageSize

	dbPartners, err := s.q.ListPartners(ctx, sqlc.ListPartnersParams{
		IsActive:  req.IsActive,
		Search:    req.Search,
		LimitVal:  int32(req.PageSize),
		OffsetVal: int32(offset),
	})
	if err != nil {
		return nil, fmt.Errorf("listing partners: %w", err)
	}

	return FromDBToPartnerModelList(dbPartners), nil
}

func (s *PartnerService) GetPartnerByID(ctx context.Context, id uuid.UUID) (PartnerModel, error) {
	dbPartner, err := s.q.GetPartnerByID(ctx, id)
	if err != nil {
		return PartnerModel{}, fmt.Errorf("getting partner by id: %w", err)
	}
	return FromDBToPartnerModel(dbPartner), nil
}

func (s *PartnerService) GetPartnerBySlug(ctx context.Context, slug string) (PartnerModel, error) {
	dbPartner, err := s.q.GetPartnerBySlug(ctx, slug)
	if err != nil {
		return PartnerModel{}, fmt.Errorf("getting partner by slug: %w", err)
	}
	return FromDBToPartnerModel(dbPartner), nil
}

func (s *PartnerService) DeletePartner(ctx context.Context, actorID uuid.UUID, partnerID uuid.UUID) error {
	existing, err := s.q.GetPartnerByID(ctx, partnerID)
	if err != nil {
		return errors.New("partner not found")
	}

	fakeName := fmt.Sprintf("Parceiro deletado (%s)", existing.ID)

	if err := s.q.SoftDeletePartner(ctx, sqlc.SoftDeletePartnerParams{
		ID:       partnerID.String(),
		FakeName: fakeName,
	}); err != nil {
		return fmt.Errorf("deleting partner: %w", err)
	}

	payload, err := json.Marshal(map[string]string{"name": fakeName})
	if err != nil {
		return fmt.Errorf("marshaling event payload: %w", err)
	}

	event, err := s.q.CreateEvent(ctx, sqlc.CreateEventParams{
		Type:      "partner_deleted",
		Entity:    "partner",
		EntityID:  partnerID,
		Payload:   payload,
		CreatedBy: actorID,
	})
	if err != nil {
		return fmt.Errorf("creating event: %w", err)
	}

	s.e.Broadcast(event)
	return nil
}

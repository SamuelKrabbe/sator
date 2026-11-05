package negotiation

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"time"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/helpers"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/loginanalytics"
	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

type Service struct {
	db     helpers.PGXTransactor
	q      sqlc.Querier
	e      SessionSignaller
	geo    loginanalytics.GeoLookuper
	logger *slog.Logger
	now    func() time.Time
}

func NewService(
	db helpers.PGXTransactor,
	q sqlc.Querier,
	e SessionSignaller,
	geo loginanalytics.GeoLookuper,
	logger *slog.Logger,
) *Service {
	return &Service{db: db, q: q, e: e, geo: geo, logger: logger, now: time.Now}
}

// Create devolve created false quando o id já existia: um retry após resposta perdida, que
// não deve mudar nem anunciar nada.
func (s *Service) Create(
	ctx context.Context,
	partnerBrandID uuid.UUID,
	ip string,
	req CreateNegotiationRequest,
) (created bool, err error) {
	req, err = validateCreate(req, s.now())
	if err != nil {
		return false, err
	}

	// Antes do Begin: uma consulta lenta não pode segurar uma transação aberta.
	city, state, country, gerr := s.geo.Lookup(ip)
	if gerr != nil {
		s.logger.Error("negotiation: geo lookup failed, storing empty location", "error", gerr)
		city, state, country = "", "", ""
	}

	tx, err := s.db.Begin(ctx)
	if err != nil {
		return false, fmt.Errorf("starting transaction: %w", err)
	}
	defer tx.Rollback(ctx)
	qtx := sqlc.New(tx)

	seller, err := qtx.GetPartnerBrandSnapshot(ctx, partnerBrandID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return false, myerrors.ErrPartnerBrandNotFound
		}
		return false, fmt.Errorf("reading seller snapshot: %w", err)
	}

	quote, err := quoteKey(seller.ID, req)
	if err != nil {
		return false, fmt.Errorf("keying quote: %w", err)
	}

	_, err = qtx.InsertNegotiation(ctx, sqlc.InsertNegotiationParams{
		ID:             req.ID,
		PartnerBrandID: &seller.ID,
		PartnerID:      &seller.PartnerID,
		BrandID:        &seller.BrandID,
		Code:           seller.Code,
		PartnerName:    seller.PartnerName,
		BrandName:      seller.BrandName,
		Kind:           req.Kind,
		Delivery:       req.Delivery,
		Format:         req.Format,
		Currency:       req.Currency,
		ClientName:     req.ClientName,
		FarmName:       req.FarmName,
		SellerCity:     city,
		SellerState:    state,
		SellerCountry:  country,
		DeliveredAt:    req.DeliveredAt,
		QuoteKey:       quote,
	})
	if errors.Is(err, pgx.ErrNoRows) {
		owner, oerr := qtx.GetNegotiationOwner(ctx, req.ID)
		if oerr != nil {
			return false, fmt.Errorf("reading negotiation owner: %w", oerr)
		}
		// Replay do próprio registro do chamador; o id de outro não pode receber resposta "stored".
		if owner == nil || *owner != seller.ID {
			return false, myerrors.ErrNegotiationIDTaken
		}
		return false, nil
	}
	if err != nil {
		return false, fmt.Errorf("inserting negotiation: %w", err)
	}

	for _, it := range req.Items {
		if err := qtx.InsertNegotiationItem(ctx, sqlc.InsertNegotiationItemParams{
			NegotiationID:    req.ID,
			Position:         it.Position,
			CultivarName:     it.CultivarName,
			StandardRef:      it.StandardRef,
			StandardName:     it.StandardName,
			PlantationMethod: it.PlantationMethod,
			QuantityMode:     it.QuantityMode,
			AreaHa:           it.AreaHa,
			VolumeKg:         it.VolumeKg,
			Value:            it.Value,
			Calculation:      it.Calculation,
		}); err != nil {
			return false, fmt.Errorf("inserting negotiation item %d: %w", it.Position, err)
		}
	}

	event, err := qtx.CreateEvent(ctx, sqlc.CreateEventParams{
		Type: "negotiation_created", Entity: eventEntity, CreatedBy: partnerBrandID,
	})
	if err != nil {
		return false, fmt.Errorf("creating event: %w", err)
	}
	if err := tx.Commit(ctx); err != nil {
		return false, fmt.Errorf("committing transaction: %w", err)
	}

	s.e.Broadcast(event)
	return true, nil
}

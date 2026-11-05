package footer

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

const eventEntity = "footer_entries"

type FooterEntryService struct {
	db  helpers.PGXTransactor
	q   sqlc.Querier
	e   SessionSignaller
	img *image.ImageService
}

func NewFooterEntryService(
	db helpers.PGXTransactor,
	q sqlc.Querier,
	e SessionSignaller,
	img *image.ImageService,
) *FooterEntryService {
	return &FooterEntryService{db: db, q: q, e: e, img: img}
}

func (s *FooterEntryService) ListFooterEntries(ctx context.Context) ([]FooterEntryModel, error) {
	rows, err := s.q.ListFooterEntries(ctx)
	if err != nil {
		return nil, fmt.Errorf("listing footer entries: %w", err)
	}
	return FromListRows(rows), nil
}

func (s *FooterEntryService) CreateFooterEntry(
	ctx context.Context,
	actorID uuid.UUID,
	req FooterEntryCreateRequest,
	logoFile io.Reader,
) (FooterEntryModel, error) {
	plan, err := planCreate(req, logoFile != nil)
	if err != nil {
		return FooterEntryModel{}, err
	}

	var logoID *uuid.UUID
	if plan.partnerID == nil {
		img, err := s.img.UploadAndSave(ctx, logoFile)
		if err != nil {
			return FooterEntryModel{}, fmt.Errorf("processing footer entry logo: %w", err)
		}
		logoID = &img.ID
	}

	tx, err := s.db.Begin(ctx)
	if err != nil {
		s.discardImage(ctx, logoID)
		return FooterEntryModel{}, fmt.Errorf("starting transaction: %w", err)
	}
	committed := false
	defer func() {
		if committed {
			return
		}
		// Rollback antes do delete: o próprio insert da tx seguraria a linha da imagem.
		_ = tx.Rollback(ctx)
		s.discardImage(ctx, logoID)
	}()

	qtx := sqlc.New(tx)
	if err := qtx.LockFooterEntries(ctx); err != nil {
		return FooterEntryModel{}, fmt.Errorf("locking footer entries: %w", err)
	}

	count, err := qtx.CountFooterEntries(ctx)
	if err != nil {
		return FooterEntryModel{}, fmt.Errorf("counting footer entries: %w", err)
	}
	if count >= MaxFooterEntries {
		return FooterEntryModel{}, myerrors.ErrFooterFull
	}
	last, err := qtx.MaxFooterEntryPosition(ctx)
	if err != nil {
		return FooterEntryModel{}, fmt.Errorf("reading last footer entry position: %w", err)
	}

	params := sqlc.InsertFooterEntryParams{Position: last + 1, PartnerID: plan.partnerID}
	if plan.partnerID == nil {
		params.Name = &plan.name
		params.LogoImageID = logoID
		params.LogoPlate = &plan.logoPlate
		params.WebsiteUrl = plan.websiteURL
	}
	inserted, err := qtx.InsertFooterEntry(ctx, params)
	if err != nil {
		if mapped := classifyInsertError(err); mapped != nil {
			return FooterEntryModel{}, mapped
		}
		return FooterEntryModel{}, fmt.Errorf("creating footer entry: %w", err)
	}

	row, err := qtx.GetResolvedFooterEntryByID(ctx, inserted.ID)
	if err != nil {
		return FooterEntryModel{}, fmt.Errorf("reading created footer entry: %w", err)
	}
	event, err := qtx.CreateEvent(ctx, sqlc.CreateEventParams{
		Type: "footer_entry_created", Entity: eventEntity, CreatedBy: actorID,
	})
	if err != nil {
		return FooterEntryModel{}, fmt.Errorf("creating event: %w", err)
	}

	if err := tx.Commit(ctx); err != nil {
		return FooterEntryModel{}, fmt.Errorf("committing transaction: %w", err)
	}
	committed = true

	s.e.Broadcast(event)
	return FromResolvedRow(row), nil
}

func (s *FooterEntryService) UpdateFooterEntry(
	ctx context.Context,
	actorID, footerEntryID uuid.UUID,
	req FooterEntryUpdateRequest,
	logoFile io.Reader,
) (FooterEntryModel, error) {
	existing, err := s.q.GetFooterEntryByID(ctx, footerEntryID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return FooterEntryModel{}, myerrors.ErrFooterEntryNotFound
		}
		return FooterEntryModel{}, fmt.Errorf("getting footer entry for update: %w", err)
	}
	// Antes do upload, ou uma edição recusada deixa imagem órfã no bucket.
	if existing.PartnerID != nil {
		return FooterEntryModel{}, myerrors.ErrFooterEntryIsPartner
	}
	req, err = planUpdate(req)
	if err != nil {
		return FooterEntryModel{}, err
	}

	var newLogoID *uuid.UUID
	if logoFile != nil {
		img, err := s.img.UploadAndSave(ctx, logoFile)
		if err != nil {
			return FooterEntryModel{}, fmt.Errorf("processing new footer entry logo: %w", err)
		}
		newLogoID = &img.ID
	}

	tx, err := s.db.Begin(ctx)
	if err != nil {
		s.discardImage(ctx, newLogoID)
		return FooterEntryModel{}, fmt.Errorf("starting transaction: %w", err)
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
	if err := qtx.LockFooterEntries(ctx); err != nil {
		return FooterEntryModel{}, fmt.Errorf("locking footer entries: %w", err)
	}

	// Relê sob a trava: um delete pode ter chegado desde a checagem acima.
	current, err := qtx.GetFooterEntryByID(ctx, footerEntryID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return FooterEntryModel{}, myerrors.ErrFooterEntryNotFound
		}
		return FooterEntryModel{}, fmt.Errorf("re-reading footer entry for update: %w", err)
	}

	if _, err := qtx.UpdateOwnFooterEntry(ctx, sqlc.UpdateOwnFooterEntryParams{
		ID:          footerEntryID,
		Name:        req.Name,
		LogoImageID: newLogoID,
		LogoPlate:   req.LogoPlate,
		WebsiteUrl:  req.WebsiteURL,
	}); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return FooterEntryModel{}, myerrors.ErrFooterEntryNotFound
		}
		return FooterEntryModel{}, fmt.Errorf("updating footer entry: %w", err)
	}

	row, err := qtx.GetResolvedFooterEntryByID(ctx, footerEntryID)
	if err != nil {
		return FooterEntryModel{}, fmt.Errorf("reading updated footer entry: %w", err)
	}
	event, err := qtx.CreateEvent(ctx, sqlc.CreateEventParams{
		Type: "footer_entry_updated", Entity: eventEntity, CreatedBy: actorID,
	})
	if err != nil {
		return FooterEntryModel{}, fmt.Errorf("creating event: %w", err)
	}

	if err := tx.Commit(ctx); err != nil {
		return FooterEntryModel{}, fmt.Errorf("committing transaction: %w", err)
	}
	committed = true

	s.e.Broadcast(event)

	// Se outra entidade usa a arte antiga, DeleteImage recusa, e é essa a intenção.
	if newLogoID != nil && current.LogoImageID != nil && *current.LogoImageID != *newLogoID {
		_ = s.img.DeleteImage(ctx, *current.LogoImageID)
	}
	return FromResolvedRow(row), nil
}

func (s *FooterEntryService) DeleteFooterEntry(
	ctx context.Context,
	actorID, footerEntryID uuid.UUID,
) error {
	tx, err := s.db.Begin(ctx)
	if err != nil {
		return fmt.Errorf("starting transaction: %w", err)
	}
	defer tx.Rollback(ctx)

	qtx := sqlc.New(tx)
	if err := qtx.LockFooterEntries(ctx); err != nil {
		return fmt.Errorf("locking footer entries: %w", err)
	}

	existing, err := qtx.GetFooterEntryByID(ctx, footerEntryID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return myerrors.ErrFooterEntryNotFound
		}
		return fmt.Errorf("getting footer entry for deletion: %w", err)
	}

	if err := qtx.DeleteFooterEntry(ctx, footerEntryID); err != nil {
		return fmt.Errorf("deleting footer entry: %w", err)
	}
	// As posições ficam 0..n-1, o que o próximo insert e as setas do admin exigem.
	if err := qtx.RenumberFooterEntries(ctx); err != nil {
		return fmt.Errorf("renumbering footer entries: %w", err)
	}
	event, err := qtx.CreateEvent(ctx, sqlc.CreateEventParams{
		Type: "footer_entry_deleted", Entity: eventEntity, CreatedBy: actorID,
	})
	if err != nil {
		return fmt.Errorf("creating event: %w", err)
	}

	if err := tx.Commit(ctx); err != nil {
		return fmt.Errorf("committing transaction: %w", err)
	}

	s.e.Broadcast(event)

	// Só uma entrada própria é dona do logo; o logo de um parceiro é do parceiro.
	if existing.LogoImageID != nil {
		_ = s.img.DeleteImage(ctx, *existing.LogoImageID)
	}
	return nil
}

func (s *FooterEntryService) ReorderFooterEntries(
	ctx context.Context,
	actorID uuid.UUID,
	ids []uuid.UUID,
) ([]FooterEntryModel, error) {
	tx, err := s.db.Begin(ctx)
	if err != nil {
		return nil, fmt.Errorf("starting transaction: %w", err)
	}
	defer tx.Rollback(ctx)

	qtx := sqlc.New(tx)
	if err := qtx.LockFooterEntries(ctx); err != nil {
		return nil, fmt.Errorf("locking footer entries: %w", err)
	}

	current, err := qtx.ListFooterEntryIDs(ctx)
	if err != nil {
		return nil, fmt.Errorf("listing footer entry ids: %w", err)
	}
	if err := checkOrder(current, ids); err != nil {
		return nil, err
	}

	for i, id := range ids {
		if err := qtx.SetFooterEntryPosition(ctx, sqlc.SetFooterEntryPositionParams{ID: id, Position: int32(i)}); err != nil {
			return nil, fmt.Errorf("setting footer entry position: %w", err)
		}
	}

	rows, err := qtx.ListFooterEntries(ctx)
	if err != nil {
		return nil, fmt.Errorf("reading reordered footer entries: %w", err)
	}
	event, err := qtx.CreateEvent(ctx, sqlc.CreateEventParams{
		Type: "footer_entry_reordered", Entity: eventEntity, CreatedBy: actorID,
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

// Melhor esforço: DeleteImage recusa enquanto algo ainda referencia a imagem.
func (s *FooterEntryService) discardImage(ctx context.Context, id *uuid.UUID) {
	if id != nil {
		_ = s.img.DeleteImage(ctx, *id)
	}
}

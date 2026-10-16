package partner

import (
	"context"
	"errors"
	"fmt"
	"io"
	"strings"

	genericauth "github.com/SamuelKrabbe/calculadora-spv/back/internal/auth"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/footer"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/helpers"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/image"
	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

type PartnerService struct {
	db  helpers.PGXTransactor
	q   sqlc.Querier
	e   SessionSignaller
	img *image.ImageService
}

func NewPartnerService(
	db helpers.PGXTransactor,
	q sqlc.Querier,
	e SessionSignaller,
	img *image.ImageService,
) *PartnerService {
	return &PartnerService{db: db, q: q, e: e, img: img}
}

func (s *PartnerService) CreatePartner(
	ctx context.Context,
	actorID uuid.UUID,
	req PartnerCreateRequest,
	logoFile io.Reader,
) (PartnerModel, error) {
	req.Name = strings.TrimSpace(req.Name)
	if req.Name == "" || req.Slug == "" {
		return PartnerModel{}, myerrors.ErrPartnerNameAndSlugRequired
	}
	if logoFile == nil {
		return PartnerModel{}, myerrors.ErrPartnerLogoRequired
	}

	// Ahead of the upload: a rejected plate must not leave an orphan image in R2.
	logoPlate, err := image.ResolveLogoPlate(image.LogoPlateLight, req.LogoPlate)
	if err != nil {
		return PartnerModel{}, err
	}

	imgModel, err := s.img.UploadAndSave(ctx, logoFile)
	if err != nil {
		return PartnerModel{}, fmt.Errorf("processing partner logo: %w", err)
	}

	tx, err := s.db.Begin(ctx)
	if err != nil {
		return PartnerModel{}, fmt.Errorf("starting transaction: %w", err)
	}
	defer tx.Rollback(ctx)

	qtx := sqlc.New(tx)

	dbPartner, err := qtx.CreatePartner(ctx, sqlc.CreatePartnerParams{
		Name:        req.Name,
		Slug:        req.Slug,
		LogoImageID: imgModel.ID,
		WebsiteUrl:  req.WebsiteURL,
		Description: req.Description,
		IsActive:    true,
		LogoPlate:   logoPlate,
		Metadata:    req.Metadata,
	})
	if err != nil {
		// If partner creation fails, attempt to delete the image just created.
		// If another entity already uses this deduplicated image, DeleteImage safely aborts!
		_ = s.img.DeleteImage(ctx, imgModel.ID)

		if helpers.IsUniqueViolation(err) {
			return PartnerModel{}, myerrors.ErrSlugUnavailable
		}
		return PartnerModel{}, fmt.Errorf("creating partner: %w", err)
	}

	partner := FromDB(dbPartner)
	partner.LogoImage = &image.ImageSummaryModel{
		StorageKey: imgModel.StorageKey,
		MimeType:   imgModel.MimeType,
		Width:      &imgModel.Width,
		Height:     &imgModel.Height,
		Hash:       &imgModel.Hash,
	}

	event, err := qtx.CreateEvent(ctx, sqlc.CreateEventParams{
		Type:      "partner_created",
		Entity:    "partners",
		CreatedBy: actorID,
	})
	if err != nil {
		return PartnerModel{}, fmt.Errorf("creating event: %w", err)
	}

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
	logoFile io.Reader,
) (PartnerModel, error) {
	existing, err := s.q.GetPartnerByID(ctx, partnerID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return PartnerModel{}, myerrors.ErrPartnerNotFound
		}
		return PartnerModel{}, fmt.Errorf("getting partner by id for update: %w", err)
	}

	// Ahead of the upload: a rejected plate must not leave an orphan image in R2.
	logoPlate, err := image.ResolveLogoPlate(existing.LogoPlate, req.LogoPlate)
	if err != nil {
		return PartnerModel{}, err
	}

	logoImageID := existing.LogoImageID
	oldLogoID := existing.LogoImageID
	var newImgModel *image.ImageModel

	if logoFile != nil {
		img, err := s.img.UploadAndSave(ctx, logoFile)
		if err != nil {
			return PartnerModel{}, fmt.Errorf("processing new partner logo: %w", err)
		}
		logoImageID = img.ID
		newImgModel = &img
	}

	tx, err := s.db.Begin(ctx)
	if err != nil {
		if newImgModel != nil {
			_ = s.img.DeleteImage(ctx, newImgModel.ID)
		}
		return PartnerModel{}, fmt.Errorf("starting transaction: %w", err)
	}
	committed := false
	defer func() {
		if committed {
			return
		}
		// Rolled back first: the tx's own update holds a lock on the image row, so deleting
		// it while the tx is open waits on itself.
		_ = tx.Rollback(ctx)
		if newImgModel != nil {
			_ = s.img.DeleteImage(ctx, newImgModel.ID)
		}
	}()

	qtx := sqlc.New(tx)

	name, err := resolveName(existing.Name, req.Name)
	if err != nil {
		return PartnerModel{}, err
	}

	slug := existing.Slug
	if req.Slug != nil {
		if *req.Slug == "" {
			return PartnerModel{}, myerrors.ErrPartnerSlugRequired
		}
		slug = *req.Slug
	}

	isActive := existing.IsActive
	if req.IsActive != nil {
		isActive = *req.IsActive
	}

	dbPartner, err := qtx.UpdatePartner(ctx, sqlc.UpdatePartnerParams{
		ID:          partnerID,
		Name:        name,
		Slug:        slug,
		LogoImageID: logoImageID,
		WebsiteUrl:  req.WebsiteURL,
		Description: req.Description,
		IsActive:    isActive,
		LogoPlate:   logoPlate,
		Metadata:    req.Metadata,
	})
	if err != nil {
		if helpers.IsUniqueViolation(err) {
			return PartnerModel{}, myerrors.ErrSlugUnavailable
		}
		return PartnerModel{}, fmt.Errorf("updating partner: %w", err)
	}

	ownsDefaultBrs, err := qtx.PartnerOwnsDefaultBrsBrand(ctx, partnerID)
	if err != nil {
		return PartnerModel{}, fmt.Errorf("checking default BRS ownership: %w", err)
	}

	var deactivatedCodeIDs []uuid.UUID
	if existing.IsActive && !isActive {
		deactivatedCodeIDs, err = qtx.ListPartnerBrandIDsByPartnerID(ctx, partnerID)
		if err != nil {
			return PartnerModel{}, fmt.Errorf("listing the partner's codes: %w", err)
		}
	}

	// A footer entry reads this partner's name, logo and site live, so the footer must refetch.
	inFooter, err := qtx.IsPartnerInFooter(ctx, &partnerID)
	if err != nil {
		return PartnerModel{}, fmt.Errorf("checking whether the partner is in the footer: %w", err)
	}

	partner := FromDB(dbPartner)
	if newImgModel != nil {
		partner.LogoImage = &image.ImageSummaryModel{
			StorageKey: newImgModel.StorageKey,
			MimeType:   newImgModel.MimeType,
			Width:      &newImgModel.Width,
			Height:     &newImgModel.Height,
			Hash:       &newImgModel.Hash,
		}
	}

	event, err := qtx.CreateEvent(ctx, sqlc.CreateEventParams{
		Type:      "partner_updated",
		Entity:    "partners",
		CreatedBy: actorID,
	})
	if err != nil {
		return PartnerModel{}, fmt.Errorf("creating event: %w", err)
	}
	var footerEntryEvent *sqlc.Event
	if inFooter {
		ev, err := qtx.CreateEvent(ctx, sqlc.CreateEventParams{
			Type:      "footer_entry_updated",
			Entity:    "footer_entries",
			CreatedBy: actorID,
		})
		if err != nil {
			return PartnerModel{}, fmt.Errorf("creating footer entry event: %w", err)
		}
		footerEntryEvent = &ev
	}

	if err := tx.Commit(ctx); err != nil {
		return PartnerModel{}, fmt.Errorf("committing transaction: %w", err)
	}
	committed = true

	s.e.Broadcast(event)
	if footerEntryEvent != nil {
		s.e.Broadcast(*footerEntryEvent)
	}
	if brsFallbackNeedsRefresh(ownsDefaultBrs, existing.LogoImageID, logoImageID) {
		s.e.RefreshAllSessions(genericauth.PartnerBrandSubjectType)
	}
	// The guard already refuses their next request; this makes an open app leave now.
	for _, id := range deactivatedCodeIDs {
		s.e.RevokeSessions(genericauth.PartnerBrandSubjectType, id.String(), genericauth.CodePartnerInactive)
	}

	// Automatic Cleanup: If logo changed, attempt to delete the old logo!
	// If another partner, brand, or user still uses oldLogoID, DeleteImage safely ignores it.
	if logoFile != nil && oldLogoID != logoImageID {
		_ = s.img.DeleteImage(ctx, oldLogoID)
	}

	return partner, nil
}

func (s *PartnerService) DeletePartner(
	ctx context.Context,
	actorID, partnerID uuid.UUID,
) error {
	partner, err := s.q.GetPartnerByID(ctx, partnerID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return myerrors.ErrPartnerNotFound
		}
		return fmt.Errorf("getting partner by id for deletion: %w", err)
	}

	tx, err := s.db.Begin(ctx)
	if err != nil {
		return fmt.Errorf("starting transaction: %w", err)
	}
	defer tx.Rollback(ctx)

	qtx := sqlc.New(tx)

	// The FK would refuse the delete too; asking first names the reason.
	inFooter, err := qtx.IsPartnerInFooter(ctx, &partner.ID)
	if err != nil {
		return fmt.Errorf("checking whether the partner is in the footer: %w", err)
	}
	if inFooter {
		return myerrors.ErrPartnerInFooter
	}

	// Its codes cascade with it, so their sessions have to go in the same
	// transaction; another partner's code on one of its brands refuses the delete.
	codeIDs, err := qtx.ListPartnerBrandIDsByPartnerID(ctx, partner.ID)
	if err != nil {
		return fmt.Errorf("listing the partner's codes: %w", err)
	}
	for _, id := range codeIDs {
		if err := qtx.DeleteRefreshTokensBySubject(ctx, sqlc.DeleteRefreshTokensBySubjectParams{
			SubjectID: id, SubjectType: genericauth.PartnerBrandSubjectType,
		}); err != nil {
			return fmt.Errorf("revoking the partner's sessions: %w", err)
		}
	}
	ownsDefaultBrs, err := qtx.PartnerOwnsDefaultBrsBrand(ctx, partner.ID)
	if err != nil {
		return fmt.Errorf("checking default BRS ownership: %w", err)
	}
	// The brands cascade with the partner, so their logos must be read before the delete.
	brands, err := qtx.ListBrandsByPartnerID(ctx, partner.ID)
	if err != nil {
		return fmt.Errorf("listing the partner's brands: %w", err)
	}
	brandLogoIDs := make([]uuid.UUID, 0, len(brands))
	for _, b := range brands {
		brandLogoIDs = append(brandLogoIDs, b.LogoImageID)
	}
	if err := qtx.DeletePartner(ctx, partner.ID); err != nil {
		if mapped := classifyDeleteError(err); mapped != nil {
			return mapped
		}
		return fmt.Errorf("deleting partner: %w", err)
	}

	var events []sqlc.Event
	for _, ev := range []sqlc.CreateEventParams{
		{Type: "partner_deleted", Entity: "partners", CreatedBy: actorID},
		{Type: "brand_deleted", Entity: "brands", CreatedBy: actorID},
		{Type: "partner_brand_deleted", Entity: "partner_brands", CreatedBy: actorID},
	} {
		event, err := qtx.CreateEvent(ctx, ev)
		if err != nil {
			return fmt.Errorf("creating event: %w", err)
		}
		events = append(events, event)
	}

	if err := tx.Commit(ctx); err != nil {
		return fmt.Errorf("committing transaction: %w", err)
	}

	for _, event := range events {
		s.e.Broadcast(event)
	}
	for _, id := range codeIDs {
		s.e.RevokeSessions(genericauth.PartnerBrandSubjectType, id.String(), genericauth.CodePartnerInactive)
	}
	// The default BRS brand goes with its owner, and every fallback session holds it.
	if ownsDefaultBrs {
		s.e.RefreshAllSessions(genericauth.PartnerBrandSubjectType)
	}

	// Automatic Cleanup: attempt to delete the partner's and its brands' logos from R2 and Postgres.
	// CheckImageIsReferenced will abort if another partner, brand or user still shares an image.
	for _, id := range distinctImageIDs(partner.LogoImageID, brandLogoIDs) {
		_ = s.img.DeleteImage(ctx, id)
	}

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

// A brand session may read only the partner its code sells as.
func (s *PartnerService) IsVisibleToBrandSession(ctx context.Context, partnerBrandID, partnerID uuid.UUID) (bool, error) {
	sellerID, err := s.q.GetPartnerBrandSellerID(ctx, partnerBrandID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return false, nil
		}
		return false, fmt.Errorf("getting session seller: %w", err)
	}
	return sellerID == partnerID, nil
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

// Nil when the error is not a foreign-key violation. The footer entries FK also restricts the delete,
// so the constraint name is what tells a partner in the footer from another partner's code.
func classifyDeleteError(err error) error {
	if !helpers.IsForeignKeyViolation(err) {
		return nil
	}
	if footer.IsPartnerInFooterViolation(err) {
		return myerrors.ErrPartnerInFooter
	}
	return myerrors.ErrBrandResold
}

// Brands deduplicate their artwork, so one image id may repeat; a second delete would only fail.
func distinctImageIDs(first uuid.UUID, rest []uuid.UUID) []uuid.UUID {
	seen := map[uuid.UUID]struct{}{first: {}}
	ids := []uuid.UUID{first}
	for _, id := range rest {
		if _, ok := seen[id]; ok {
			continue
		}
		seen[id] = struct{}{}
		ids = append(ids, id)
	}
	return ids
}

// A name of only spaces is as empty as "", and padding would make "Acme" and "Acme " two partners.
func resolveName(current string, req *string) (string, error) {
	if req == nil {
		return current, nil
	}
	name := strings.TrimSpace(*req)
	if name == "" {
		return "", myerrors.ErrPartnerNameRequired
	}
	return name, nil
}

// Of a partner's fields the BRS payload carries only its logo, and only through the
// default brand that every brand unable to sell BRS falls back to.
func brsFallbackNeedsRefresh(ownsDefaultBrs bool, logoBefore, logoAfter uuid.UUID) bool {
	return ownsDefaultBrs && logoBefore != logoAfter
}

package partnerbrands

import (
	"context"
	"errors"
	"fmt"
	"io"
	"math/rand/v2"

	genericauth "github.com/SamuelKrabbe/calculadora-spv/back/internal/auth"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/helpers"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/image"
	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/sse"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

type PartnerBrandService struct {
	db  helpers.PGXTransactor
	q   sqlc.Querier
	e   *sse.EventService
	img *image.ImageService
}

func NewPartnerBrandService(
	db helpers.PGXTransactor,
	q sqlc.Querier,
	e *sse.EventService,
	img *image.ImageService,
) *PartnerBrandService {
	return &PartnerBrandService{db: db, q: q, e: e, img: img}
}

func (s *PartnerBrandService) CreatePartnerBrand(
	ctx context.Context,
	actorID, partnerID uuid.UUID,
	req PartnerBrandCreateRequest,
	logoFile io.Reader,
) (PartnerBrandModel, error) {
	if req.Name == "" {
		return PartnerBrandModel{}, myerrors.ErrBrandNameRequired
	}
	if logoFile == nil {
		return PartnerBrandModel{}, errors.New("brand logo image is required")
	}
	if req.IsDefaultBrsBrand && !req.CanSellBrs {
		return PartnerBrandModel{}, myerrors.ErrDefaultBrsBrandMustSellBrs
	}

	imgModel, err := s.img.UploadAndSave(ctx, logoFile)
	if err != nil {
		return PartnerBrandModel{}, fmt.Errorf("processing brand logo: %w", err)
	}

	tx, err := s.db.Begin(ctx)
	if err != nil {
		_ = s.img.DeleteImage(ctx, imgModel.ID) // Cleanup on system failure
		return PartnerBrandModel{}, fmt.Errorf("starting transaction: %w", err)
	}
	defer tx.Rollback(ctx)

	qtx := sqlc.New(tx)

	// The partial unique index allows at most one default BRS brand, so
	// granting it to a brand being created still has to strip whoever holds
	// it first, inside the same transaction as the insert.
	if req.IsDefaultBrsBrand {
		if err := qtx.ClearDefaultBrsBrand(ctx); err != nil {
			_ = s.img.DeleteImage(ctx, imgModel.ID)
			return PartnerBrandModel{}, fmt.Errorf("clearing previous default BRS brand: %w", err)
		}
	}

	dbBrand, err := qtx.CreatePartnerBrand(ctx, sqlc.CreatePartnerBrandParams{
		PartnerID:         partnerID,
		Name:              req.Name,
		LogoImageID:       imgModel.ID,
		Code:              req.Code,
		CanSellBrs:        req.CanSellBrs,
		IsDefaultBrsBrand: req.IsDefaultBrsBrand,
	})
	if err != nil {
		_ = s.img.DeleteImage(ctx, imgModel.ID) // Undo storage save on constraint failures

		if helpers.IsUniqueViolation(err) {
			return PartnerBrandModel{}, myerrors.ErrBrandCodeUnavailable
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

	if err := tx.Commit(ctx); err != nil {
		return PartnerBrandModel{}, fmt.Errorf("committing transaction: %w", err)
	}

	s.e.Broadcast(event)

	brand := FromCreateOrUpdateRow(dbBrand)
	brand.LogoImage = &image.ImageSummaryModel{
		StorageKey: imgModel.StorageKey,
		MimeType:   imgModel.MimeType,
		Width:      &imgModel.Width,
		Height:     &imgModel.Height,
		Hash:       &imgModel.Hash,
	}

	return brand, nil
}

// codeChanged reports whether an update request actually replaces the brand's
// login code. A request that omits the field, or resends the code unchanged,
// must not cost the brand its live sessions.
func codeChanged(existing string, requested *string) bool {
	return requested != nil && *requested != existing
}

func (s *PartnerBrandService) UpdatePartnerBrand(
	ctx context.Context,
	actorID, brandID uuid.UUID,
	req PartnerBrandUpdateRequest,
	logoFile io.Reader,
) (PartnerBrandModel, error) {
	existingBrand, err := s.q.GetPartnerBrandByID(ctx, brandID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return PartnerBrandModel{}, errors.New("partner brand not found")
		}
		return PartnerBrandModel{}, fmt.Errorf("getting current brand: %w", err)
	}

	logoImageID := existingBrand.LogoImageID
	oldLogoID := existingBrand.LogoImageID
	var newImgModel *image.ImageModel

	if logoFile != nil {
		img, err := s.img.UploadAndSave(ctx, logoFile)
		if err != nil {
			return PartnerBrandModel{}, fmt.Errorf("processing new brand logo: %w", err)
		}
		logoImageID = img.ID
		newImgModel = &img
	}

	tx, err := s.db.Begin(ctx)
	if err != nil {
		if newImgModel != nil {
			_ = s.img.DeleteImage(ctx, newImgModel.ID)
		}
		return PartnerBrandModel{}, fmt.Errorf("starting transaction: %w", err)
	}
	defer tx.Rollback(ctx)

	qtx := sqlc.New(tx)

	name := existingBrand.Name
	if req.Name != nil {
		if *req.Name == "" {
			if newImgModel != nil {
				_ = s.img.DeleteImage(ctx, newImgModel.ID)
			}
			return PartnerBrandModel{}, myerrors.ErrBrandNameRequired
		}
		name = *req.Name
	}

	code := existingBrand.Code
	if req.Code != nil {
		code = *req.Code
	}

	// UpdatePartnerBrandParams' CanSellBrs/IsDefaultBrsBrand are plain bools,
	// not pointers, so COALESCE can't tell "unset" from "explicitly false" —
	// every partial update must carry the existing value forward unless the
	// request actually touches the field, or an unrelated name/code/logo
	// edit would silently strip the brand's BRS license and default status.
	canSellBrs := existingBrand.CanSellBrs
	if req.CanSellBrs != nil {
		canSellBrs = *req.CanSellBrs
	}

	isDefaultBrsBrand := existingBrand.IsDefaultBrsBrand
	if req.IsDefaultBrsBrand != nil {
		isDefaultBrsBrand = *req.IsDefaultBrsBrand
	}

	// The partial unique index allows at most one default BRS brand, so
	// handing the title to this brand requires stripping it from whoever
	// holds it first, inside the same transaction as the update that grants
	// it — otherwise the index rejects the write and an admin has to unset
	// the old holder by hand before retrying.
	if req.IsDefaultBrsBrand != nil && *req.IsDefaultBrsBrand {
		if err := qtx.ClearDefaultBrsBrand(ctx); err != nil {
			if newImgModel != nil {
				_ = s.img.DeleteImage(ctx, newImgModel.ID)
			}
			return PartnerBrandModel{}, fmt.Errorf("clearing previous default BRS brand: %w", err)
		}
	}

	dbBrand, err := qtx.UpdatePartnerBrand(ctx, sqlc.UpdatePartnerBrandParams{
		ID:                brandID,
		Name:              name,
		LogoImageID:       logoImageID,
		Code:              code,
		CanSellBrs:        canSellBrs,
		IsDefaultBrsBrand: isDefaultBrsBrand,
	})
	if err != nil {
		if newImgModel != nil {
			_ = s.img.DeleteImage(ctx, newImgModel.ID)
		}
		if helpers.IsUniqueViolation(err) {
			return PartnerBrandModel{}, myerrors.ErrBrandCodeUnavailable
		}
		if helpers.IsCheckViolation(err) {
			return PartnerBrandModel{}, myerrors.ErrDefaultBrsBrandMustSellBrs
		}
		return PartnerBrandModel{}, fmt.Errorf("updating partner brand: %w", err)
	}

	// The code is the brand's only credential, so changing it has to end the
	// sessions it opened — otherwise everyone who ever logged in with the old
	// code stays signed in indefinitely, which is the opposite of what an
	// admin rotating a leaked code is asking for. Access tokens already issued
	// are self-contained and live out their (short) expiry; the refresh tokens
	// that would renew them are gone, so the session dies with them.
	if codeChanged(existingBrand.Code, req.Code) {
		if err := qtx.DeleteRefreshTokensBySubject(ctx, sqlc.DeleteRefreshTokensBySubjectParams{
			SubjectID:   brandID,
			SubjectType: genericauth.PartnerBrandSubjectType,
		}); err != nil {
			if newImgModel != nil {
				_ = s.img.DeleteImage(ctx, newImgModel.ID)
			}
			return PartnerBrandModel{}, fmt.Errorf("revoking sessions after code change: %w", err)
		}
	}

	event, err := qtx.CreateEvent(ctx, sqlc.CreateEventParams{
		Type:      "partner_brand_updated",
		Entity:    "partner_brands",
		CreatedBy: actorID,
	})
	if err != nil {
		return PartnerBrandModel{}, fmt.Errorf("creating event: %w", err)
	}

	if err := tx.Commit(ctx); err != nil {
		return PartnerBrandModel{}, fmt.Errorf("committing transaction: %w", err)
	}

	s.e.Broadcast(event)

	if logoFile != nil && oldLogoID != logoImageID {
		_ = s.img.DeleteImage(ctx, oldLogoID)
	}

	brand := FromCreateOrUpdateRow(dbBrand)
	if newImgModel != nil {
		brand.LogoImage = &image.ImageSummaryModel{
			StorageKey: newImgModel.StorageKey,
			MimeType:   newImgModel.MimeType,
			Width:      &newImgModel.Width,
			Height:     &newImgModel.Height,
			Hash:       &newImgModel.Hash,
		}
	}

	return brand, nil
}

func (s *PartnerBrandService) DeletePartnerBrand(
	ctx context.Context,
	actorID, brandID uuid.UUID,
) error {
	brand, err := s.q.GetPartnerBrandByID(ctx, brandID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return errors.New("partner brand not found")
		}
		return fmt.Errorf("getting partner brand: %w", err)
	}

	tx, err := s.db.Begin(ctx)
	if err != nil {
		return fmt.Errorf("starting transaction: %w", err)
	}
	defer tx.Rollback(ctx)

	qtx := sqlc.New(tx)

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

	if err := tx.Commit(ctx); err != nil {
		return fmt.Errorf("committing transaction: %w", err)
	}

	s.e.Broadcast(event)

	// Delete file resource safely. Deduplication engine checks automatically if shared.
	_ = s.img.DeleteImage(ctx, brand.LogoImageID)

	return nil
}

func (s *PartnerBrandService) ListPartnerBrandsByPartnerID(ctx context.Context, partnerID uuid.UUID) ([]PartnerBrandModel, error) {
	dbBrands, err := s.q.ListPartnerBrandsByPartnerID(ctx, partnerID)
	if err != nil {
		return nil, fmt.Errorf("listing partner brands: %w", err)
	}
	return FromListRows(dbBrands), nil
}

// ListAllPartnerBrands returns every brand across every partner, for the
// admin Brands page's global grid (staff-only — see
// PartnerBrandHandler.ListAllPartnerBrands).
func (s *PartnerBrandService) ListAllPartnerBrands(ctx context.Context) ([]PartnerBrandModel, error) {
	dbBrands, err := s.q.ListPartnerBrands(ctx)
	if err != nil {
		return nil, fmt.Errorf("listing all partner brands: %w", err)
	}
	return FromListAllRows(dbBrands), nil
}

func (s *PartnerBrandService) GetPartnerBrandByID(ctx context.Context, brandID uuid.UUID) (PartnerBrandModel, error) {
	dbBrand, err := s.q.GetPartnerBrandByID(ctx, brandID)
	if err != nil {
		return PartnerBrandModel{}, fmt.Errorf("getting partner brand: %w", err)
	}
	return FromGetByIDRow(dbBrand), nil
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

func (s *PartnerBrandService) GetPartnerBrandByCode(ctx context.Context, brandCode string) (PartnerBrandModel, error) {
	dbBrand, err := s.q.GetPartnerBrandByCode(ctx, brandCode)
	if err != nil {
		return PartnerBrandModel{}, fmt.Errorf("getting partner brand: %w", err)
	}
	return FromGetByCodeRow(dbBrand), nil
}

const (
	brandCodeSpace = 10000
	maxAttempts    = 20
)

// brsCandidate is the pure-data shape resolveBrsBrand reasons over, decoupled
// from the sqlc row types so the resolution rule can be unit-tested without a
// database.
type brsCandidate struct {
	ID                 uuid.UUID
	Name               string
	CanSellBrs         bool
	PartnerLogoImageID uuid.UUID
	BrandLogoImageID   uuid.UUID
}

// resolveBrsBrand decides whose logos watermark a BRS (EMBRAPA-restricted)
// cultivar report. The session's own brand wins when it is licensed to sell
// BRS; otherwise the single designated default carries the report. Returning
// an error rather than the session brand is deliberate — an unlicensed
// watermark on a BRS report is the exact failure this feature exists to
// prevent.
func resolveBrsBrand(session brsCandidate, fallback *brsCandidate) (brsCandidate, error) {
	if session.CanSellBrs {
		return session, nil
	}
	if fallback == nil {
		return brsCandidate{}, myerrors.ErrNoBrsBrandConfigured
	}
	return *fallback, nil
}

// ResolveBrsBrandForSession loads the requesting brand and the configured
// default BRS brand, then delegates to resolveBrsBrand to pick whose logos
// watermark a BRS cultivar report.
func (s *PartnerBrandService) ResolveBrsBrandForSession(
	ctx context.Context,
	brandID uuid.UUID,
) (BrsBrandModel, error) {
	sessionRow, err := s.q.GetBrsBrandByID(ctx, brandID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return BrsBrandModel{}, myerrors.ErrBrandNotFound
		}
		return BrsBrandModel{}, fmt.Errorf("getting session brand: %w", err)
	}

	session := brsCandidate{
		ID:                 sessionRow.ID,
		Name:               sessionRow.Name,
		CanSellBrs:         sessionRow.CanSellBrs,
		PartnerLogoImageID: sessionRow.PartnerLogoImageID,
		BrandLogoImageID:   sessionRow.LogoImageID,
	}

	var fallback *brsCandidate
	defaultRow, err := s.q.GetDefaultBrsBrand(ctx)
	if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		return BrsBrandModel{}, fmt.Errorf("getting default BRS brand: %w", err)
	}
	if err == nil {
		fallback = &brsCandidate{
			ID:                 defaultRow.ID,
			Name:               defaultRow.Name,
			CanSellBrs:         true,
			PartnerLogoImageID: defaultRow.PartnerLogoImageID,
			BrandLogoImageID:   defaultRow.LogoImageID,
		}
	}

	resolved, err := resolveBrsBrand(session, fallback)
	if err != nil {
		return BrsBrandModel{}, err
	}

	return BrsBrandModel{
		ID:                 resolved.ID,
		Name:               resolved.Name,
		PartnerLogoImageID: resolved.PartnerLogoImageID,
		BrandLogoImageID:   resolved.BrandLogoImageID,
	}, nil
}

// ResolveBrsBrandIDForSession is ResolveBrsBrandForSession narrowed to just
// the brand id, so consumers that only need "whose data applies to a BRS
// report" (e.g. the standards handler) can depend on a one-method interface
// instead of importing this package's models.
func (s *PartnerBrandService) ResolveBrsBrandIDForSession(ctx context.Context, brandID uuid.UUID) (uuid.UUID, error) {
	brand, err := s.ResolveBrsBrandForSession(ctx, brandID)
	if err != nil {
		return uuid.Nil, err
	}
	return brand.ID, nil
}

// GetDefaultBrsBrandInfo returns the identity of whichever brand currently
// holds is_default_brs_brand, for the staff-only admin UI to show which
// brand a toggle would strip the title from. Returns ErrNoBrsBrandConfigured
// when no brand currently holds it.
func (s *PartnerBrandService) GetDefaultBrsBrandInfo(ctx context.Context) (DefaultBrsBrandInfoModel, error) {
	row, err := s.q.GetDefaultBrsBrand(ctx)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return DefaultBrsBrandInfoModel{}, myerrors.ErrNoBrsBrandConfigured
		}
		return DefaultBrsBrandInfoModel{}, fmt.Errorf("getting default BRS brand: %w", err)
	}
	return DefaultBrsBrandInfoModel{ID: row.ID, Name: row.Name}, nil
}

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

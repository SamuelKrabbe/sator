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

	// Only one brand may hold the default, so granting it strips the holder first,
	// inside the insert's transaction.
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

// A request that omits the code, or resends it unchanged, must not cost the
// brand its live sessions.
func codeChanged(existing string, requested *string) bool {
	return requested != nil && *requested != existing
}

// A code edit is either a typo fix, which should disturb nobody, or a rotation
// after a leak, which must end every session. Only the admin knows which, so the
// request says — and says "revoke" when it stays silent.
func shouldRevokeOnCodeChange(existing string, req PartnerBrandUpdateRequest) bool {
	if !codeChanged(existing, req.Code) {
		return false
	}
	return req.RevokeSessions == nil || *req.RevokeSessions
}

// Only claiming the flag moves it: ClearDefaultBrsBrand runs on that branch alone,
// so that is the only edit that changes which brand every other one falls back to.
func defaultBrsHolderMoved(req PartnerBrandUpdateRequest) bool {
	return req.IsDefaultBrsBrand != nil && *req.IsDefaultBrsBrand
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

	// These params are plain bools, so COALESCE cannot tell unset from false: carry
	// the existing value or an unrelated name edit strips the brand's BRS license.
	canSellBrs := existingBrand.CanSellBrs
	if req.CanSellBrs != nil {
		canSellBrs = *req.CanSellBrs
	}

	isDefaultBrsBrand := existingBrand.IsDefaultBrsBrand
	if req.IsDefaultBrsBrand != nil {
		isDefaultBrsBrand = *req.IsDefaultBrsBrand
	}

	// Strip the current holder in the same transaction, or the index rejects the
	// write and an admin has to unset the old holder by hand.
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

	// The code is the brand's only credential, so rotating it kills the refresh
	// tokens; issued access tokens live out their short expiry.
	revokedSessions := shouldRevokeOnCodeChange(existingBrand.Code, req)
	if revokedSessions {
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
	// After the commit: a signalled client refetches, and must not race a
	// transaction that could still roll back.
	if revokedSessions {
		s.e.RevokeSessions(genericauth.PartnerBrandSubjectType, brandID.String())
	}

	// A revoked session ignores this — it is already navigating to sign-in.
	s.e.RefreshSessions(genericauth.PartnerBrandSubjectType, brandID.String())
	if defaultBrsHolderMoved(req) {
		s.e.RefreshAllSessions(genericauth.PartnerBrandSubjectType)
	}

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

	// The dedup engine checks for other owners before the file is really removed.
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

// Every brand across every partner, for the admin Brands grid. Staff-only.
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

// Decoupled from the sqlc rows so the resolution rule is unit-testable.
type brsCandidate struct {
	ID                 uuid.UUID
	Name               string
	CanSellBrs         bool
	PartnerLogoImageID uuid.UUID
	BrandLogoImageID   uuid.UUID
}

// Whose logos watermark a BRS report: the session's brand when licensed, else the
// default. It errors rather than fall back — an unlicensed watermark is the bug.
func resolveBrsBrand(session brsCandidate, fallback *brsCandidate) (brsCandidate, error) {
	if session.CanSellBrs {
		return session, nil
	}
	if fallback == nil {
		return brsCandidate{}, myerrors.ErrNoBrsBrandConfigured
	}
	return *fallback, nil
}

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

// Narrowed to the id so callers can depend on a one-method interface.
func (s *PartnerBrandService) ResolveBrsBrandIDForSession(ctx context.Context, brandID uuid.UUID) (uuid.UUID, error) {
	brand, err := s.ResolveBrsBrandForSession(ctx, brandID)
	if err != nil {
		return uuid.Nil, err
	}
	return brand.ID, nil
}

// Names the brand a toggle would strip the default from; ErrNoBrsBrandConfigured
// when nobody holds it.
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

// Ends every session of one brand without touching its code. The two are separate
// intents: a code edit is often a typo fix, while this is always deliberate.
func (s *PartnerBrandService) RevokeBrandSessions(
	ctx context.Context,
	actorID, brandID uuid.UUID,
) error {
	if _, err := s.q.GetPartnerBrandByID(ctx, brandID); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return myerrors.ErrBrandNotFound
		}
		return fmt.Errorf("loading partner brand: %w", err)
	}

	tx, err := s.db.Begin(ctx)
	if err != nil {
		return fmt.Errorf("beginning transaction: %w", err)
	}
	defer tx.Rollback(ctx)

	qtx := sqlc.New(tx)

	if err := qtx.DeleteRefreshTokensBySubject(ctx, sqlc.DeleteRefreshTokensBySubjectParams{
		SubjectID:   brandID,
		SubjectType: genericauth.PartnerBrandSubjectType,
	}); err != nil {
		return fmt.Errorf("revoking brand sessions: %w", err)
	}

	event, err := qtx.CreateEvent(ctx, sqlc.CreateEventParams{
		Type:      "partner_brand_sessions_revoked",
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
	s.e.RevokeSessions(genericauth.PartnerBrandSubjectType, brandID.String())
	return nil
}

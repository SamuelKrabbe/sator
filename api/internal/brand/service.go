package brand

import (
	"context"
	"errors"
	"fmt"
	"io"
	"strings"

	genericauth "github.com/SamuelKrabbe/calculadora-spv/back/internal/auth"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/helpers"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/image"
	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

type BrandService struct {
	db  helpers.PGXTransactor
	q   sqlc.Querier
	e   SessionSignaller
	img *image.ImageService
}

func NewBrandService(db helpers.PGXTransactor, q sqlc.Querier, e SessionSignaller, img *image.ImageService) *BrandService {
	return &BrandService{db: db, q: q, e: e, img: img}
}

func summaryOf(m image.ImageModel) *image.ImageSummaryModel {
	return &image.ImageSummaryModel{
		StorageKey: m.StorageKey,
		MimeType:   m.MimeType,
		Width:      &m.Width,
		Height:     &m.Height,
		Hash:       &m.Hash,
	}
}

func (s *BrandService) CreateBrand(
	ctx context.Context,
	actorID, partnerID uuid.UUID,
	req BrandCreateRequest,
	logoFile io.Reader,
) (BrandModel, error) {
	req.Name = strings.TrimSpace(req.Name)
	if req.Name == "" {
		return BrandModel{}, myerrors.ErrBrandNameRequired
	}
	if logoFile == nil {
		return BrandModel{}, errors.New("brand logo image is required")
	}
	if req.IsDefaultBrsBrand && !req.CanSellBrs {
		return BrandModel{}, myerrors.ErrDefaultBrsBrandMustSellBrs
	}

	// Ahead of the upload: a rejected plate must not leave an orphan image in R2.
	logoPlate, err := image.ResolveLogoPlate(image.LogoPlateLight, req.LogoPlate)
	if err != nil {
		return BrandModel{}, err
	}

	imgModel, err := s.img.UploadAndSave(ctx, logoFile)
	if err != nil {
		return BrandModel{}, fmt.Errorf("processing brand logo: %w", err)
	}

	tx, err := s.db.Begin(ctx)
	if err != nil {
		_ = s.img.DeleteImage(ctx, imgModel.ID) // Cleanup on system failure
		return BrandModel{}, fmt.Errorf("starting transaction: %w", err)
	}
	defer tx.Rollback(ctx)

	qtx := sqlc.New(tx)

	// Only one brand may hold the default, so granting it strips the holder first,
	// inside the insert's transaction.
	if req.IsDefaultBrsBrand {
		if err := qtx.ClearDefaultBrsBrand(ctx); err != nil {
			_ = tx.Rollback(ctx) // no storage call while the transaction is open
			_ = s.img.DeleteImage(ctx, imgModel.ID)
			return BrandModel{}, fmt.Errorf("clearing previous default BRS brand: %w", err)
		}
	}

	dbBrand, err := qtx.CreateBrand(ctx, sqlc.CreateBrandParams{
		PartnerID:         partnerID,
		Name:              req.Name,
		LogoImageID:       imgModel.ID,
		CanSellBrs:        req.CanSellBrs,
		IsDefaultBrsBrand: req.IsDefaultBrsBrand,
		LogoPlate:         logoPlate,
	})
	if err != nil {
		_ = tx.Rollback(ctx)                    // no storage call while the transaction is open
		_ = s.img.DeleteImage(ctx, imgModel.ID) // Undo storage save on constraint failures
		if helpers.IsForeignKeyViolation(err) {
			return BrandModel{}, myerrors.ErrPartnerNotFound
		}
		return BrandModel{}, fmt.Errorf("creating brand: %w", err)
	}

	event, err := qtx.CreateEvent(ctx, sqlc.CreateEventParams{
		Type:      "brand_created",
		Entity:    "brands",
		CreatedBy: actorID,
	})
	if err != nil {
		return BrandModel{}, fmt.Errorf("creating event: %w", err)
	}

	if err := tx.Commit(ctx); err != nil {
		return BrandModel{}, fmt.Errorf("committing transaction: %w", err)
	}

	s.e.Broadcast(event)
	if req.IsDefaultBrsBrand {
		s.e.RefreshAllSessions(genericauth.PartnerBrandSubjectType)
	}

	brand := FromRow(dbBrand)
	brand.LogoImage = summaryOf(imgModel)
	return brand, nil
}

// Only claiming the flag moves it: ClearDefaultBrsBrand runs on that branch alone,
// so that is the only edit that changes which brand every other one falls back to.
func defaultBrsHolderMoved(req BrandUpdateRequest) bool {
	return req.IsDefaultBrsBrand != nil && *req.IsDefaultBrsBrand
}

// Every brand that cannot sell BRS reads the holder's name, logos and standards, so
// any edit to the holder, and any claim of the flag, leaves their sessions stale.
func defaultBrsFallbackChanged(wasDefault bool, req BrandUpdateRequest) bool {
	return wasDefault || defaultBrsHolderMoved(req)
}

func (s *BrandService) UpdateBrand(
	ctx context.Context,
	actorID, brandID uuid.UUID,
	req BrandUpdateRequest,
	logoFile io.Reader,
) (BrandModel, error) {
	existing, err := s.q.GetBrandByID(ctx, brandID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return BrandModel{}, myerrors.ErrBrandNotFound
		}
		return BrandModel{}, fmt.Errorf("getting current brand: %w", err)
	}

	// Ahead of the upload: a rejected plate must not leave an orphan image in R2.
	logoPlate, err := image.ResolveLogoPlate(existing.LogoPlate, req.LogoPlate)
	if err != nil {
		return BrandModel{}, err
	}

	logoImageID := existing.LogoImageID
	oldLogoID := existing.LogoImageID
	var newImgModel *image.ImageModel

	if logoFile != nil {
		img, err := s.img.UploadAndSave(ctx, logoFile)
		if err != nil {
			return BrandModel{}, fmt.Errorf("processing new brand logo: %w", err)
		}
		logoImageID = img.ID
		newImgModel = &img
	}
	dropNewLogo := func() {
		if newImgModel != nil {
			_ = s.img.DeleteImage(ctx, newImgModel.ID)
		}
	}

	tx, err := s.db.Begin(ctx)
	if err != nil {
		dropNewLogo()
		return BrandModel{}, fmt.Errorf("starting transaction: %w", err)
	}
	defer tx.Rollback(ctx)

	qtx := sqlc.New(tx)
	abort := func() {
		_ = tx.Rollback(ctx) // no storage call while the transaction is open
		dropNewLogo()
	}

	name, err := resolveName(existing.Name, req.Name)
	if err != nil {
		abort()
		return BrandModel{}, err
	}

	partnerID := existing.PartnerID
	if req.PartnerID != nil {
		partnerID = *req.PartnerID
	}

	// These params are plain bools, so COALESCE cannot tell unset from false: carry
	// the existing value or an unrelated name edit strips the brand's BRS license.
	canSellBrs := existing.CanSellBrs
	if req.CanSellBrs != nil {
		canSellBrs = *req.CanSellBrs
	}

	isDefaultBrsBrand := existing.IsDefaultBrsBrand
	if req.IsDefaultBrsBrand != nil {
		isDefaultBrsBrand = *req.IsDefaultBrsBrand
	}

	// Strip the current holder in the same transaction, or the index rejects the
	// write and an admin has to unset the old holder by hand.
	if defaultBrsHolderMoved(req) {
		if err := qtx.ClearDefaultBrsBrand(ctx); err != nil {
			abort()
			return BrandModel{}, fmt.Errorf("clearing previous default BRS brand: %w", err)
		}
	}

	dbBrand, err := qtx.UpdateBrand(ctx, sqlc.UpdateBrandParams{
		ID:                brandID,
		PartnerID:         partnerID,
		Name:              name,
		LogoImageID:       logoImageID,
		CanSellBrs:        canSellBrs,
		IsDefaultBrsBrand: isDefaultBrsBrand,
		LogoPlate:         logoPlate,
	})
	if err != nil {
		abort()
		if helpers.IsCheckViolation(err) {
			return BrandModel{}, myerrors.ErrDefaultBrsBrandMustSellBrs
		}
		if helpers.IsForeignKeyViolation(err) {
			return BrandModel{}, myerrors.ErrPartnerNotFound
		}
		return BrandModel{}, fmt.Errorf("updating brand: %w", err)
	}

	codeIDs, err := qtx.ListPartnerBrandIDsByBrandID(ctx, brandID)
	if err != nil {
		abort()
		return BrandModel{}, fmt.Errorf("listing codes selling the brand: %w", err)
	}

	event, err := qtx.CreateEvent(ctx, sqlc.CreateEventParams{
		Type:      "brand_updated",
		Entity:    "brands",
		CreatedBy: actorID,
	})
	if err != nil {
		return BrandModel{}, fmt.Errorf("creating event: %w", err)
	}

	if err := tx.Commit(ctx); err != nil {
		return BrandModel{}, fmt.Errorf("committing transaction: %w", err)
	}

	s.e.Broadcast(event)
	// After the commit: a signalled client refetches, and must not race a
	// transaction that could still roll back.
	// Every code selling this brand reads its name, logo and licence through it.
	for _, id := range codeIDs {
		s.e.RefreshSessions(genericauth.PartnerBrandSubjectType, id.String())
	}
	if defaultBrsFallbackChanged(existing.IsDefaultBrsBrand, req) {
		s.e.RefreshAllSessions(genericauth.PartnerBrandSubjectType)
	}

	if logoFile != nil && oldLogoID != logoImageID {
		_ = s.img.DeleteImage(ctx, oldLogoID)
	}

	brand := FromRow(dbBrand)
	brand.CodesCount = int(existing.CodesCount)
	if newImgModel != nil {
		brand.LogoImage = summaryOf(*newImgModel)
	}
	return brand, nil
}

func (s *BrandService) DeleteBrand(ctx context.Context, actorID, brandID uuid.UUID) error {
	brand, err := s.q.GetBrandByID(ctx, brandID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return myerrors.ErrBrandNotFound
		}
		return fmt.Errorf("getting brand: %w", err)
	}

	tx, err := s.db.Begin(ctx)
	if err != nil {
		return fmt.Errorf("starting transaction: %w", err)
	}
	defer tx.Rollback(ctx)

	qtx := sqlc.New(tx)

	// The owner's own codes go with the brand; a code of another partner makes the
	// brand delete fail, which rolls these back.
	ownerCodeIDs, err := qtx.DeleteOwnerCodesForBrand(ctx, brandID)
	if err != nil {
		return fmt.Errorf("deleting the owner's codes: %w", err)
	}
	for _, id := range ownerCodeIDs {
		if err := qtx.DeleteRefreshTokensBySubject(ctx, sqlc.DeleteRefreshTokensBySubjectParams{
			SubjectID: id, SubjectType: genericauth.PartnerBrandSubjectType,
		}); err != nil {
			return fmt.Errorf("revoking the owner's sessions: %w", err)
		}
	}
	if err := qtx.DeleteBrand(ctx, brandID); err != nil {
		if helpers.IsForeignKeyViolation(err) {
			return myerrors.ErrBrandResold
		}
		return fmt.Errorf("deleting brand: %w", err)
	}

	event, err := qtx.CreateEvent(ctx, sqlc.CreateEventParams{
		Type:      "brand_deleted",
		Entity:    "brands",
		CreatedBy: actorID,
	})
	if err != nil {
		return fmt.Errorf("creating event: %w", err)
	}
	var codesEvent *sqlc.Event
	if len(ownerCodeIDs) > 0 {
		e, err := qtx.CreateEvent(ctx, sqlc.CreateEventParams{
			Type:      "partner_brand_deleted",
			Entity:    "partner_brands",
			CreatedBy: actorID,
		})
		if err != nil {
			return fmt.Errorf("creating codes event: %w", err)
		}
		codesEvent = &e
	}

	if err := tx.Commit(ctx); err != nil {
		return fmt.Errorf("committing transaction: %w", err)
	}

	s.e.Broadcast(event)
	if codesEvent != nil {
		s.e.Broadcast(*codesEvent)
	}
	for _, id := range ownerCodeIDs {
		s.e.RevokeSessions(genericauth.PartnerBrandSubjectType, id.String())
	}
	if brand.IsDefaultBrsBrand {
		s.e.RefreshAllSessions(genericauth.PartnerBrandSubjectType)
	}

	// The dedup engine checks for other owners before the file is really removed.
	_ = s.img.DeleteImage(ctx, brand.LogoImageID)

	return nil
}

func (s *BrandService) ListBrandsByPartnerID(ctx context.Context, partnerID uuid.UUID) ([]BrandModel, error) {
	rows, err := s.q.ListBrandsByPartnerID(ctx, partnerID)
	if err != nil {
		return nil, fmt.Errorf("listing brands: %w", err)
	}
	return FromListByPartnerRows(rows), nil
}

// Every brand across every partner, for the admin Marcas grid. Staff-only.
func (s *BrandService) ListBrands(ctx context.Context) ([]BrandModel, error) {
	rows, err := s.q.ListBrands(ctx)
	if err != nil {
		return nil, fmt.Errorf("listing all brands: %w", err)
	}
	return FromListRows(rows), nil
}

func (s *BrandService) GetBrandByID(ctx context.Context, brandID uuid.UUID) (BrandModel, error) {
	row, err := s.q.GetBrandByID(ctx, brandID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return BrandModel{}, myerrors.ErrBrandNotFound
		}
		return BrandModel{}, fmt.Errorf("getting brand: %w", err)
	}
	return FromGetByIDRow(row), nil
}

// Decoupled from the sqlc rows so the resolution rule is unit-testable.
type brsCandidate struct {
	ID                 uuid.UUID
	Name               string
	CanSellBrs         bool
	PartnerLogoImageID uuid.UUID
	BrandLogoImageID   uuid.UUID
	BrandLogoPlate     string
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

func (s *BrandService) ResolveBrsBrandForSession(
	ctx context.Context,
	partnerBrandID uuid.UUID,
) (BrsBrandModel, error) {
	sessionRow, err := s.q.GetBrsBrandForPartnerBrand(ctx, partnerBrandID)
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
		BrandLogoPlate:     sessionRow.LogoPlate,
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
			BrandLogoPlate:     defaultRow.LogoPlate,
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
		BrandLogoPlate:     resolved.BrandLogoPlate,
	}, nil
}

// Narrowed to the id so callers can depend on a one-method interface.
func (s *BrandService) ResolveBrsBrandIDForSession(ctx context.Context, partnerBrandID uuid.UUID) (uuid.UUID, error) {
	brand, err := s.ResolveBrsBrandForSession(ctx, partnerBrandID)
	if err != nil {
		return uuid.Nil, err
	}
	return brand.ID, nil
}

// The product a session sells, for the standards it reads.
func (s *BrandService) ResolveSessionBrandID(ctx context.Context, partnerBrandID uuid.UUID) (uuid.UUID, error) {
	id, err := s.q.GetSessionBrandID(ctx, partnerBrandID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return uuid.Nil, myerrors.ErrBrandNotFound
		}
		return uuid.Nil, fmt.Errorf("getting session brand: %w", err)
	}
	return id, nil
}

// Names the brand a toggle would strip the default from; ErrNoBrsBrandConfigured
// when nobody holds it.
func (s *BrandService) GetDefaultBrsBrandInfo(ctx context.Context) (DefaultBrsBrandInfoModel, error) {
	row, err := s.q.GetDefaultBrsBrand(ctx)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return DefaultBrsBrandInfoModel{}, myerrors.ErrNoBrsBrandConfigured
		}
		return DefaultBrsBrandInfoModel{}, fmt.Errorf("getting default BRS brand: %w", err)
	}
	return DefaultBrsBrandInfoModel{ID: row.ID, Name: row.Name}, nil
}

// A name of only spaces is as empty as "", and padding would make one brand look like two.
func resolveName(current string, req *string) (string, error) {
	if req == nil {
		return current, nil
	}
	name := strings.TrimSpace(*req)
	if name == "" {
		return "", myerrors.ErrBrandNameRequired
	}
	return name, nil
}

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

	// Antes do upload: uma placa rejeitada não pode deixar imagem órfã no R2.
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
		// Se a criação do parceiro falhar, tenta apagar a imagem recém-criada; se outra
		// entidade usa esta imagem deduplicada, DeleteImage aborta sem dano.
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

	// Antes do upload: uma placa rejeitada não pode deixar imagem órfã no R2.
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
		// Rollback primeiro: o update da própria tx trava a linha da imagem, então apagá-la
		// com a tx aberta espera por si mesma.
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

	// Uma entrada de rodapé lê nome, logo e site deste parceiro ao vivo, então o rodapé precisa rebuscar.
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
	// O guard já recusa a próxima requisição deles; isto faz um app aberto sair agora.
	for _, id := range deactivatedCodeIDs {
		s.e.RevokeSessions(genericauth.PartnerBrandSubjectType, id.String(), genericauth.CodePartnerInactive)
	}

	// Se o logo mudou, tenta apagar o antigo; se outro parceiro, marca ou usuário
	// ainda usa oldLogoID, DeleteImage ignora.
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

	// A FK também recusaria o delete; perguntar antes dá nome ao motivo.
	inFooter, err := qtx.IsPartnerInFooter(ctx, &partner.ID)
	if err != nil {
		return fmt.Errorf("checking whether the partner is in the footer: %w", err)
	}
	if inFooter {
		return myerrors.ErrPartnerInFooter
	}

	// Os códigos vão em cascata com ele, então suas sessões caem na mesma transação;
	// o código de outro parceiro numa de suas marcas recusa o delete.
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
	// As marcas vão em cascata com o parceiro, então seus logos precisam ser lidos antes do delete.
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
	// A marca BRS padrão vai com o dono, e toda sessão de fallback a usa.
	if ownsDefaultBrs {
		s.e.RefreshAllSessions(genericauth.PartnerBrandSubjectType)
	}

	// Tenta apagar do R2 e do Postgres os logos do parceiro e das marcas; CheckImageIsReferenced
	// aborta se outro parceiro, marca ou usuário ainda compartilha a imagem.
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

// IsVisibleToBrandSession diz se o parceiro é o que o código da sessão vende;
// uma sessão de marca só pode ler esse.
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

// Nil quando o erro não é violação de FK. A FK de footer entries também restringe o delete,
// então o nome da constraint separa um parceiro no rodapé do código de outro parceiro.
func classifyDeleteError(err error) error {
	if !helpers.IsForeignKeyViolation(err) {
		return nil
	}
	if footer.IsPartnerInFooterViolation(err) {
		return myerrors.ErrPartnerInFooter
	}
	return myerrors.ErrBrandResold
}

// Marcas deduplicam a arte, então um id de imagem pode se repetir; um segundo delete só falharia.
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

// Um nome só de espaços é tão vazio quanto "", e o padding faria de "Acme" e "Acme " dois parceiros.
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

// Dos campos do parceiro, o payload BRS só leva o logo, e só pela marca padrão
// para a qual cai toda marca que não pode vender BRS.
func brsFallbackNeedsRefresh(ownsDefaultBrs bool, logoBefore, logoAfter uuid.UUID) bool {
	return ownsDefaultBrs && logoBefore != logoAfter
}

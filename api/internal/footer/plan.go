package footer

import (
	"strings"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/helpers"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/image"
	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
	"github.com/google/uuid"
)

// MaxFooterEntries vem do rodapé de 360px; o serviço impõe o teto sob a trava das entradas.
const MaxFooterEntries = 4

// Nomeadas na migração; a constraint violada é como uma escrita separa estes casos.
const (
	PartnerFKConstraint     = "footer_entries_partner_id_fkey"
	partnerUniqueConstraint = "footer_entries_partner_id_key"
)

type createPlan struct {
	partnerID  *uuid.UUID
	name       string
	logoPlate  string
	websiteURL *string
}

// Tudo o que pode ser recusado sem tocar storage nem banco, para um request recusado
// nunca deixar imagem órfã no bucket.
func planCreate(req FooterEntryCreateRequest, hasLogo bool) (createPlan, error) {
	name := strings.TrimSpace(req.Name)

	if req.PartnerID != nil {
		if name != "" || req.LogoPlate != nil || req.WebsiteURL != nil || hasLogo {
			return createPlan{}, myerrors.ErrFooterEntryShapeInvalid
		}
		return createPlan{partnerID: req.PartnerID}, nil
	}

	if name == "" {
		return createPlan{}, myerrors.ErrFooterEntryNameRequired
	}
	if !hasLogo {
		return createPlan{}, myerrors.ErrFooterEntryLogoRequired
	}
	plate, err := image.ResolveLogoPlate(image.LogoPlateLight, req.LogoPlate)
	if err != nil {
		return createPlan{}, err
	}
	return createPlan{name: name, logoPlate: plate, websiteURL: req.WebsiteURL}, nil
}

// Devolve o request com o nome aparado. Nome só de espaços vale "", e espaços fariam
// "MHM" e "MHM " parecerem duas entradas.
func planUpdate(req FooterEntryUpdateRequest) (FooterEntryUpdateRequest, error) {
	if req.Name != nil {
		name := strings.TrimSpace(*req.Name)
		if name == "" {
			return FooterEntryUpdateRequest{}, myerrors.ErrFooterEntryNameRequired
		}
		req.Name = &name
	}
	if req.LogoPlate != nil && !image.IsValidLogoPlate(*req.LogoPlate) {
		return FooterEntryUpdateRequest{}, myerrors.ErrInvalidLogoPlate
	}
	return req, nil
}

// Uma reordenação nomeia cada entrada exatamente uma vez: um id faltando deixaria uma
// posição vaga, e um repetido colidiria na posição única.
func checkOrder(current, requested []uuid.UUID) error {
	if len(current) != len(requested) {
		return myerrors.ErrFooterOrderMismatch
	}
	want := idsOf(current)
	for id, n := range idsOf(requested) {
		if n != 1 || want[id] != 1 {
			return myerrors.ErrFooterOrderMismatch
		}
	}
	return nil
}

// Nil quando o erro não é de uma das constraints das entradas de rodapé.
func classifyInsertError(err error) error {
	switch {
	case helpers.IsUniqueViolation(err) && helpers.ConstraintName(err) == partnerUniqueConstraint:
		return myerrors.ErrPartnerAlreadyInFooter
	case helpers.IsForeignKeyViolation(err) && helpers.ConstraintName(err) == PartnerFKConstraint:
		return myerrors.ErrPartnerNotFound
	}
	return nil
}

// IsPartnerInFooterViolation diz se o delete de parceiro foi recusado pela FK das
// entradas de rodapé, e não pelo código de um revendedor.
func IsPartnerInFooterViolation(err error) bool {
	return helpers.IsForeignKeyViolation(err) && helpers.ConstraintName(err) == PartnerFKConstraint
}

func idsOf(ids []uuid.UUID) map[uuid.UUID]int {
	counts := make(map[uuid.UUID]int, len(ids))
	for _, id := range ids {
		counts[id]++
	}
	return counts
}

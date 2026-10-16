package credit

import (
	"strings"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/helpers"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/image"
	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
	"github.com/google/uuid"
)

// The footer is 360px wide; the cap is enforced by the service under the credits lock.
const MaxCredits = 4

// Named in the migration; a violation's constraint is how one write tells these apart.
const (
	PartnerFKConstraint     = "credits_partner_id_fkey"
	partnerUniqueConstraint = "credits_partner_id_key"
)

type createPlan struct {
	partnerID  *uuid.UUID
	name       string
	logoPlate  string
	websiteURL *string
}

// Everything that can be refused without touching storage or the database, so a
// rejected request never leaves an orphan image in the bucket.
func planCreate(req CreditCreateRequest, hasLogo bool) (createPlan, error) {
	name := strings.TrimSpace(req.Name)

	if req.PartnerID != nil {
		if name != "" || req.LogoPlate != nil || req.WebsiteURL != nil || hasLogo {
			return createPlan{}, myerrors.ErrCreditShapeInvalid
		}
		return createPlan{partnerID: req.PartnerID}, nil
	}

	if name == "" {
		return createPlan{}, myerrors.ErrCreditNameRequired
	}
	if !hasLogo {
		return createPlan{}, myerrors.ErrCreditLogoRequired
	}
	plate, err := image.ResolveLogoPlate(image.LogoPlateLight, req.LogoPlate)
	if err != nil {
		return createPlan{}, err
	}
	return createPlan{name: name, logoPlate: plate, websiteURL: req.WebsiteURL}, nil
}

// Returns the request with its name trimmed. A name of only spaces is as empty as "",
// and padding would make "MHM" and "MHM " two credits to the eye.
func planUpdate(req CreditUpdateRequest) (CreditUpdateRequest, error) {
	if req.Name != nil {
		name := strings.TrimSpace(*req.Name)
		if name == "" {
			return CreditUpdateRequest{}, myerrors.ErrCreditNameRequired
		}
		req.Name = &name
	}
	if req.LogoPlate != nil && !image.IsValidLogoPlate(*req.LogoPlate) {
		return CreditUpdateRequest{}, myerrors.ErrInvalidLogoPlate
	}
	return req, nil
}

// A reorder must name every credit exactly once: a missing id would leave a position
// unassigned, and a repeated one would collide on the unique position.
func checkOrder(current, requested []uuid.UUID) error {
	if len(current) != len(requested) {
		return myerrors.ErrCreditsOrderMismatch
	}
	want := idsOf(current)
	for id, n := range idsOf(requested) {
		if n != 1 || want[id] != 1 {
			return myerrors.ErrCreditsOrderMismatch
		}
	}
	return nil
}

// Nil when the error is not one of the credits constraints.
func classifyInsertError(err error) error {
	switch {
	case helpers.IsUniqueViolation(err) && helpers.ConstraintName(err) == partnerUniqueConstraint:
		return myerrors.ErrPartnerAlreadyCredited
	case helpers.IsForeignKeyViolation(err) && helpers.ConstraintName(err) == PartnerFKConstraint:
		return myerrors.ErrPartnerNotFound
	}
	return nil
}

// Whether a partner delete was refused by the credits FK rather than by a reseller's code.
func IsPartnerCreditedViolation(err error) bool {
	return helpers.IsForeignKeyViolation(err) && helpers.ConstraintName(err) == PartnerFKConstraint
}

func idsOf(ids []uuid.UUID) map[uuid.UUID]int {
	counts := make(map[uuid.UUID]int, len(ids))
	for _, id := range ids {
		counts[id]++
	}
	return counts
}

package image

import (
	"context"
	"fmt"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/auth"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
	"github.com/google/uuid"
)

// The session a presign is being resolved for. Explicit rather than read from the
// context inside the service, so the authorization rule is testable on its own.
type Viewer struct {
	SubjectType string
	SubjectID   uuid.UUID
}

func ViewerFromContext(ctx context.Context) (Viewer, error) {
	claims, err := auth.GetClaimsFromContext(ctx)
	if err != nil {
		return Viewer{}, myerrors.ErrUnauthenticated
	}
	id, err := uuid.Parse(claims.SubjectID)
	if err != nil {
		return Viewer{}, myerrors.ErrInvalidTokenClaims
	}
	return Viewer{SubjectType: claims.SubjectType, SubjectID: id}, nil
}

// Not-found rather than forbidden: a distinct 403 would confirm that an id exists.
func (s *ImageService) authorizeView(ctx context.Context, viewer Viewer, id uuid.UUID) error {
	// Staff run admin/ across every partner, brand and user; only brands are scoped.
	if viewer.SubjectType != auth.PartnerBrandSubjectType {
		return nil
	}

	visible, err := s.q.IsImageVisibleToBrand(ctx, sqlc.IsImageVisibleToBrandParams{
		BrandID: viewer.SubjectID,
		ImageID: id,
	})
	if err != nil {
		return fmt.Errorf("checking image visibility: %w", err)
	}
	if !visible {
		return myerrors.ErrImageNotFound
	}
	return nil
}

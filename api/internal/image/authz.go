package image

import (
	"context"
	"fmt"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/auth"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
	"github.com/google/uuid"
)

// Viewer é a sessão para a qual um presign é resolvido. Explícita, não lida do contexto
// dentro do serviço, para a regra de autorização ter teste próprio.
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

// Not-found, não forbidden: um 403 distinto confirmaria que o id existe.
func (s *ImageService) authorizeView(ctx context.Context, viewer Viewer, id uuid.UUID) error {
	// O staff opera o admin/ sobre todo parceiro, marca e usuário; só marcas têm escopo.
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

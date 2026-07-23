package feedback

import (
	"context"
	"errors"
	"fmt"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
	partnerauth "github.com/SamuelKrabbe/calculadora-spv/back/internal/partner_brands/auth"
	userauth "github.com/SamuelKrabbe/calculadora-spv/back/internal/user/auth"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

type FeedbackService struct {
	q sqlc.Querier
	m *EmailService
}

func NewFeedbackService(q sqlc.Querier, m *EmailService) *FeedbackService {
	return &FeedbackService{q: q, m: m}
}

func (s *FeedbackService) Submit(
	ctx context.Context,
	subjectID uuid.UUID,
	subjectType string,
	category Category,
	message string,
) error {
	reporter, err := s.resolveReporter(ctx, subjectID, subjectType)
	if err != nil {
		return err
	}

	if err := s.m.SendFeedback(category, message, reporter); err != nil {
		return fmt.Errorf("%w: %v", myerrors.ErrFeedbackDeliveryFailed, err)
	}

	return nil
}

// resolveReporter turns the JWT subject into a human-readable line for the
// support email. Subject type determines which table to look in: partner
// brands sign in with a code/PIN, not an email, so there's no address to
// show for them — the brand name+code is what support can act on instead.
func (s *FeedbackService) resolveReporter(ctx context.Context, subjectID uuid.UUID, subjectType string) (string, error) {
	switch subjectType {
	case userauth.SubjectType:
		u, err := s.q.GetUserByID(ctx, subjectID)
		if err != nil {
			if errors.Is(err, pgx.ErrNoRows) {
				return "", myerrors.ErrUserNotFound
			}
			return "", fmt.Errorf("getting user by id: %w", err)
		}
		return u.Email, nil
	case partnerauth.SubjectType:
		b, err := s.q.GetPartnerBrandByID(ctx, subjectID)
		if err != nil {
			if errors.Is(err, pgx.ErrNoRows) {
				return "", myerrors.ErrBrandNotFound
			}
			return "", fmt.Errorf("getting partner brand by id: %w", err)
		}
		return fmt.Sprintf("%s (code %s)", b.Name, b.Code), nil
	default:
		return subjectID.String(), nil
	}
}

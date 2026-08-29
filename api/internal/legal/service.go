package legal

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

type LegalService struct {
	q sqlc.Querier
}

func NewLegalService(q sqlc.Querier) *LegalService {
	return &LegalService{q: q}
}

// No event and no broadcast: nothing on either frontend reacts to somebody
// else accepting the documents.
func (s *LegalService) Accept(ctx context.Context, subjectID uuid.UUID, subjectType, version string) error {
	err := s.q.RecordLegalAcceptance(ctx, sqlc.RecordLegalAcceptanceParams{
		SubjectID:       subjectID,
		SubjectType:     subjectType,
		DocumentVersion: version,
	})
	if err != nil {
		return fmt.Errorf("recording legal acceptance: %w", err)
	}
	return nil
}

func (s *LegalService) Get(ctx context.Context, subjectID uuid.UUID, subjectType, version string) (time.Time, error) {
	row, err := s.q.GetLegalAcceptance(ctx, sqlc.GetLegalAcceptanceParams{
		SubjectID:       subjectID,
		SubjectType:     subjectType,
		DocumentVersion: version,
	})
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return time.Time{}, myerrors.ErrLegalAcceptanceNotFound
		}
		return time.Time{}, fmt.Errorf("getting legal acceptance: %w", err)
	}
	return row.AcceptedAt, nil
}

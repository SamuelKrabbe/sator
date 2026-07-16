package userauth

import (
	"context"
	"time"

	genericauth "github.com/SamuelKrabbe/calculadora-spv/back/internal/auth"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
	"github.com/google/uuid"
)

type Store struct {
	q sqlc.Querier
}

func NewStore(q sqlc.Querier) *Store { return &Store{q: q} }

func (s *Store) CreateRefreshToken(
	ctx context.Context,
	subjectID, subjectType, tokenHash string,
	expiresAt time.Time,
) error {
	uid, err := uuid.Parse(subjectID)
	if err != nil {
		return err
	}
	return s.q.CreateRefreshToken(ctx, sqlc.CreateRefreshTokenParams{
		SubjectID:   uid,
		SubjectType: subjectType,
		TokenHash:   tokenHash,
		ExpiresAt:   expiresAt,
	})
}

func (s *Store) GetRefreshToken(
	ctx context.Context,
	tokenHash string,
) (genericauth.RefreshTokenRecord, error) {
	rt, err := s.q.GetRefreshToken(ctx, tokenHash)
	if err != nil {
		return genericauth.RefreshTokenRecord{}, err
	}
	return genericauth.RefreshTokenRecord{
		SubjectID:   rt.SubjectID.String(),
		SubjectType: rt.SubjectType,
		ExpiresAt:   rt.ExpiresAt,
	}, nil
}

func (s *Store) DeleteRefreshToken(ctx context.Context, tokenHash string) error {
	return s.q.DeleteRefreshToken(ctx, tokenHash)
}

func (s *Store) ResolveSubject(
	ctx context.Context,
	subjectID, subjectType string,
) (genericauth.Subject, error) {
	if subjectType != SubjectType {
		return genericauth.Subject{}, myerrors.ErrSubjectTypeMismatch
	}

	uid, err := uuid.Parse(subjectID)
	if err != nil {
		return genericauth.Subject{}, err
	}
	user, err := s.q.GetUserByID(ctx, uid)
	if err != nil {
		return genericauth.Subject{}, err
	}
	ownerID, _ := s.q.GetOwnerID(ctx)
	return genericauth.Subject{
		ID:      user.ID.String(),
		Type:    SubjectType,
		IsOwner: user.ID == ownerID,
	}, nil
}

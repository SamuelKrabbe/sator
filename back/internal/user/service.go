package user

import (
	"context"
	"encoding/json"
	"fmt"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/sse"
	"github.com/jackc/pgx/v5/pgtype"
)

type UserService struct {
	q sqlc.Querier
	e *sse.EventService
}

func NewUserService(q sqlc.Querier, e *sse.EventService) *UserService {
	return &UserService{q: q, e: e}
}

func (s *UserService) ListUsers(ctx context.Context) ([]sqlc.User, error) {
	users, err := s.q.GetAllUsers(ctx)
	if err != nil {
		return nil, fmt.Errorf("listing users: %w", err)
	}
	if users == nil {
		users = []sqlc.User{}
	}
	return users, nil
}

func (s *UserService) GetUserByEmail(ctx context.Context, email string) (sqlc.User, error) {
	user, err := s.q.GetUserByEmail(ctx, email)
	if err != nil {
		return sqlc.User{}, fmt.Errorf("getting user by email: %w", err)
	}
	return user, nil
}

func (s *UserService) GetUsersByRole(ctx context.Context, role string) ([]sqlc.User, error) {
	users, err := s.q.GetUsersByRole(ctx, role)
	if err != nil {
		return []sqlc.User{}, fmt.Errorf("getting users by role: %w", err)
	}
	return users, nil
}

func (s *UserService) DeleteUser(ctx context.Context, actorID, userID pgtype.UUID) error {
	user, err := s.q.GetUserByID(ctx, userID)
	if err != nil {
		return fmt.Errorf("getting user: %w", err)
	}

	if err := s.q.DeleteUser(ctx, userID); err != nil {
		return fmt.Errorf("deleting user: %w", err)
	}

	payload, err := json.Marshal(map[string]string{"email": user.Email})
	if err != nil {
		return fmt.Errorf("marshaling event payload: %w", err)
	}

	event, err := s.q.CreateEvent(ctx, sqlc.CreateEventParams{
		Type:      "user_deleted",
		Entity:    "user",
		EntityID:  userID,
		Payload:   payload,
		CreatedBy: actorID,
	})
	if err != nil {
		return fmt.Errorf("creating event: %w", err)
	}

	s.e.Broadcast(event)
	return nil
}

// func (s *UserService) UpdateCultivar(ctx context.Context, params sqlc.UpdateUserPasswordParams) (sqlc.User, error) {
// 	if params.Name == "" {
// 		return sqlc.Cultivar{}, errors.New("name is required")
// 	}
//
// 	cultivar, err := s.q.UpdateCultivar(ctx, params)
// 	if err != nil {
// 		if isUniqueViolation(err) {
// 			return sqlc.Cultivar{}, errors.New("name already in use by another cultivar")
// 		}
// 		return sqlc.Cultivar{}, fmt.Errorf("updating cultivar: %w", err)
// 	}
//
// 	payload, err := json.Marshal(map[string]string{"name": params.Name})
// 	if err != nil {
// 		return cultivar, fmt.Errorf("marshaling event payload: %w", err)
// 	}
//
// 	event, err := s.q.CreateEvent(ctx, sqlc.CreateEventParams{
// 		Type:      "cultivar_updated",
// 		Entity:    "cultivar",
// 		EntityID:  params.ID,
// 		Payload:   payload,
// 		CreatedBy: params.UpdatedBy,
// 	})
// 	if err != nil {
// 		return cultivar, fmt.Errorf("creating event: %w", err)
// 	}
//
// 	s.e.Broadcast(event)
// 	return cultivar, nil
// }

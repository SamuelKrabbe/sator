package user

import (
	// "time"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
)

func ToUserResponseParams(u sqlc.User) UserResponse {
	return UserResponse{
		Name:  u.Name.String,
		Email: u.Email,
		Role:  u.Role,
		// CreatedAt: u.CreatedAt.Time.Format(time.RFC3339),
		// UpdatedAt: u.UpdatedAt.Time.Format(time.RFC3339),
	}
}

package user

type UserResponse struct {
	Name  string `json:"name"`
	Email string `json:"email"`
	Role  string `json:"role"`
	// CreatedAt string `json:"created_at"`
	// UpdatedAt string `json:"updated_at"`
}

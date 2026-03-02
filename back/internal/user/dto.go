package user

type UserResponse struct {
	ID        string  `json:"id"`
	Name      *string `json:"name,omitempty"`
	Email     string  `json:"email"`
	AvatarUrl *string `json:"avatar_url,omitempty"`
	CreatedAt string  `json:"created_at"`
	Pending   bool    `json:"pending"`
}

type CreateUserRequest struct {
	Email string `json:"email"`
}

type UpdateUserRequest struct {
	Name      *string `json:"name"`
	Email     *string `json:"email"`
	Password  *string `json:"password"`
	AvatarUrl *string `json:"avatar_url"`
}

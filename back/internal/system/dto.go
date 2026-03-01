package system

type InitializeSystemRequest struct {
	Email    string `json:"email"`
	Password string `json:"password"`
}

package system

type InitializeSystemRequest struct {
	Email    string `json:"email"`
	Password string `json:"password"`
}

type TransferOwnershipRequest struct {
	FromID string `json:"from_id"`
	ToID   string `json:"to_id"`
}

type TransferOwnershipResponse struct {
	Message string `json:"message"`
}

package system

type InitializeSystemRequest struct {
	Email    string `json:"email"`
	Password string `json:"password"`
}

// FromID is intentionally not part of this DTO: the current owner is
// derived from the authenticated caller's session, not a client-supplied
// field, so a non-owner can't spoof someone else's ID to seize ownership.
type TransferOwnershipRequest struct {
	ToID string `json:"to_id"`
}

type TransferOwnershipResponse struct {
	Message string `json:"message"`
}

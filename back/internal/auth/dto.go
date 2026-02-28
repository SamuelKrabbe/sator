package auth

type AcceptInviteRequest struct {
	Token    string `json:"token"`
	Password string `json:"password"`
}

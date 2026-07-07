package partnerauth

import (
	"github.com/SamuelKrabbe/calculadora-spv/back/config"
	genericauth "github.com/SamuelKrabbe/calculadora-spv/back/internal/auth"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
)

func NewAuthService(q sqlc.Querier, cfg *config.Config) *genericauth.AuthService {
	store := NewStore(q)
	return genericauth.NewAuthService(store, store, cfg)
}

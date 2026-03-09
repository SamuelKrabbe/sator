package server

import (
	"context"
	"fmt"
	"net/http"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/auth"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/cultivar"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/cultivar_details"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/helpers"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/partner"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/sse"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/system"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/user"
)

func (s *Server) MapHandlers(ctx context.Context) error {
	// --- Services ---
	authService := auth.NewAuthService(s.queries, s.cfg)
	systemService := system.NewSystemService(s.queries, authService, s.cfg)
	systemHandler := system.NewSystemHandler(systemService)
	eventService := sse.NewEventService(s.queries, s.sseCtx)
	emailService := user.NewEmailService(s.cfg)
	userService := user.NewUserService(s.queries, eventService, emailService)
	cultivarService := cultivar.NewCultivarService(s.queries, eventService)
	cultivarDetailsService := cultivardetails.NewCultivarDetailsService(s.queries, eventService)
	partnerService := partner.NewPartnerService(s.queries, eventService)

	// --- Initialize System (Set Owner) ---
	err := systemService.InitializeSystem(ctx)
	if err != nil {
		return fmt.Errorf("system initialization failed: %w", err)
	} else {
		s.logger.Info("system initialized successfully")
	}

	// --- Handlers ---
	eventHandler := sse.NewEventHandler(eventService)
	authHandler := auth.NewAuthHandler(authService)
	userHandler := user.NewUserHandler(userService)
	cultivarHandler := cultivar.NewCultivarHandler(cultivarService)
	cultivarDetailsHandler := cultivardetails.NewCultivarDetailsHandler(cultivarDetailsService)
	partnerHandler := partner.NewPartnerHandler(partnerService)

	// --- Middleware ---
	requireAuth := auth.RequireAuth(authService)
	cors := auth.CorsMiddleware(s.cfg.AllowedOrigins)

	protected := func(h http.HandlerFunc) http.Handler { return requireAuth(h) }

	handle := func(pattern string, h http.Handler) {
		s.router.Handle(pattern, h)
	}

	// --- Public routes ---
	s.router.HandleFunc("GET  /api/v1/health", func(w http.ResponseWriter, r *http.Request) {
		helpers.WriteJSON(w, http.StatusOK, map[string]string{"status": "healthy"})
	})

	s.router.HandleFunc("POST /api/v1/auth/login", authHandler.Login)
	s.router.HandleFunc("POST /api/v1/auth/accept-invite", authHandler.AcceptInvite)
	s.router.HandleFunc("GET  /api/v1/auth/me", authHandler.Me)
	s.router.HandleFunc("POST /api/v1/auth/refresh", authHandler.Refresh)

	s.router.HandleFunc("GET  /api/v1/public-events", eventHandler.ServePublicEvents)

	s.router.HandleFunc("GET /api/v1/cultivars", cultivarHandler.ListCultivars)
	s.router.HandleFunc("GET /api/v1/cultivars/{id}", cultivarHandler.GetCultivarByID)
	s.router.HandleFunc("GET /api/v1/cultivars/count", cultivarHandler.CountCultivars)

	s.router.HandleFunc("GET /api/v1/cultivars/{id}/details", cultivarDetailsHandler.GetCultivarDetailsByCultivarID)

	s.router.HandleFunc("GET /api/v1/partners", partnerHandler.ListPartners)
	s.router.HandleFunc("GET /api/v1/partners/{id}", partnerHandler.GetPartnerByID)
	s.router.HandleFunc("GET /api/v1/partners/count", partnerHandler.CountPartners)

	// --- Protected routes ---
	handle("POST /api/v1/auth/logout", protected(authHandler.Logout))

	handle("GET  /api/v1/events", protected(eventHandler.ServeEvents))

	handle("POST   /api/v1/cultivars", protected(cultivarHandler.CreateCultivar))
	handle("PATCH  /api/v1/cultivars/{id}", protected(cultivarHandler.UpdateCultivar))
	handle("DELETE /api/v1/cultivars/{id}", protected(cultivarHandler.DeleteCultivar))

	handle("POST   /api/v1/cultivars/{id}/details", protected(cultivarDetailsHandler.CreateCultivarDetails))
	handle("PATCH  /api/v1/cultivars/{id}/details", protected(cultivarDetailsHandler.UpdateCultivarDetails))
	handle("DELETE /api/v1/cultivars/{id}/details", protected(cultivarDetailsHandler.DeleteCultivarDetails))

	handle("POST   /api/v1/partners", protected(partnerHandler.CreatePartner))
	handle("PATCH  /api/v1/partners/{id}", protected(partnerHandler.UpdatePartner))
	handle("DELETE /api/v1/partners/{id}", protected(partnerHandler.DeletePartner))

	handle("GET    /api/v1/users", protected(userHandler.ListUsers))
	handle("GET    /api/v1/users/include-deleted", protected(userHandler.ListUsersIncludeDeleted))
	handle("PATCH  /api/v1/users/{id}", protected(userHandler.UpdateUser))
	handle("POST   /api/v1/users", protected(userHandler.CreateUser))
	handle("DELETE /api/v1/users/{id}", protected(userHandler.DeleteUser))

	handle("PATCH  /api/v1/system/transfer-ownership", protected(systemHandler.TransferOwnership))

	s.handler = cors(s.router)
	return nil
}

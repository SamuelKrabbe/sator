package server

import (
	"net/http"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/auth"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/cultivar"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/cultivar_details"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/sse"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/user"
	"github.com/SamuelKrabbe/calculadora-spv/back/utils"
)

func (s *Server) MapHandlers() error {
	// --- Services ---
	eventService := sse.NewEventService(s.queries)
	authService := auth.NewAuthService(s.queries, s.cfg)
	emailService := user.NewEmailService(s.cfg)
	userService := user.NewUserService(s.queries, eventService, emailService)
	cultivarService := cultivar.NewCultivarService(s.queries, eventService)
	cultivarDetailsService := cultivardetails.NewCultivarDetailsService(s.queries, eventService)

	// --- Handlers ---
	eventHandler := sse.NewEventHandler(eventService)
	authHandler := auth.NewAuthHandler(authService)
	userHandler := user.NewUserHandler(userService)
	cultivarHandler := cultivar.NewCultivarHandler(cultivarService)
	cultivarDetailsHandler := cultivardetails.NewCultivarDetailsHandler(cultivarDetailsService)

	// --- Middleware ---
	requireAuth := auth.RequireAuth(authService)
	requireAdmin := auth.RequireRole("admin")
	cors := auth.CorsMiddleware(s.cfg.AllowedOrigins)

	protected := func(h http.HandlerFunc) http.Handler { return requireAuth(h) }
	adminOnly := func(h http.HandlerFunc) http.Handler { return requireAuth(requireAdmin(h)) }

	handle := func(pattern string, h http.Handler) {
		s.router.Handle(pattern, h)
	}

	// --- Public routes ---
	s.router.HandleFunc("GET  /api/v1/health", func(w http.ResponseWriter, r *http.Request) {
		utils.WriteJSON(w, http.StatusOK, map[string]string{"status": "healthy"})
	})

	s.router.HandleFunc("POST /api/v1/auth/login", authHandler.Login)
	s.router.HandleFunc("POST /api/v1/auth/accept-invite", authHandler.AcceptInvite)
	s.router.HandleFunc("GET  /api/v1/auth/me", authHandler.Me)
	s.router.HandleFunc("POST /api/v1/auth/refresh", authHandler.Refresh)

	s.router.HandleFunc("GET  /api/v1/events", eventHandler.ServeEvents)

	s.router.HandleFunc("GET /api/v1/cultivars", cultivarHandler.ListCultivars)
	s.router.HandleFunc("GET /api/v1/cultivars/count", cultivarHandler.CountCultivars)
	s.router.HandleFunc("GET /api/v1/cultivars/{id}/details", cultivarDetailsHandler.GetCultivarDetailsByCultivarID)

	if s.cfg.AllowUserRegistration {
		s.router.HandleFunc("POST /api/v1/auth/register", authHandler.Register)
	}

	// --- Protected routes ---
	handle("POST /api/v1/auth/logout", protected(authHandler.Logout))

	handle("GET    /api/v1/cultivars/{id}", protected(cultivarHandler.GetCultivarByID))
	handle("POST   /api/v1/cultivars", protected(cultivarHandler.CreateCultivar))
	handle("PATCH  /api/v1/cultivars/{id}", protected(cultivarHandler.UpdateCultivar))
	handle("DELETE /api/v1/cultivars/{id}", protected(cultivarHandler.DeleteCultivar))

	handle("POST   /api/v1/cultivars/{id}/details", protected(cultivarDetailsHandler.CreateCultivarDetails))
	handle("PATCH  /api/v1/cultivars/{id}/details", protected(cultivarDetailsHandler.UpdateCultivarDetails))
	handle("DELETE /api/v1/cultivars/{id}/details", protected(cultivarDetailsHandler.DeleteCultivarDetails))

	handle("GET    /api/v1/users", protected(userHandler.ListUsers))
	handle("PATCH  /api/v1/users/{id}", protected(userHandler.UpdateUser))

	// --- Admin-only routes ---
	handle("POST   /api/v1/users", adminOnly(userHandler.CreateUser))
	handle("PATCH  /api/v1/users/{id}/role", adminOnly(userHandler.UpdateUserRole))
	handle("DELETE /api/v1/users/{id}", adminOnly(userHandler.DeleteUser))

	s.handler = cors(s.router)
	return nil
}

package server

import (
	"net/http"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/auth"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/cultivar"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/cultivar_details"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/sse"
	"github.com/SamuelKrabbe/calculadora-spv/back/utils"
)

func (s *Server) MapHandlers() error {
	eventService := sse.NewEventService(s.queries)
	eventHandler := sse.NewEventHandler(eventService)
	authService := auth.NewAuthService(s.queries, s.cfg)
	authHandler := auth.NewAuthHandler(authService)
	cultivarService := cultivar.NewCultivarService(s.queries, eventService)
	cultivarHandler := cultivar.NewCultivarHandler(cultivarService)
	cultivarDetailsService := cultivardetails.NewCultivarDetailsService(s.queries, eventService)
	cultivarDetailsHandler := cultivardetails.NewCultivarDetailsHandler(cultivarDetailsService)

	requireAuth := auth.RequireAuth(authService)
	requireAdmin := auth.RequireRole("admin")
	cors := auth.CorsMiddleware(s.cfg.AllowedOrigins)

	adminOnly := func(h http.HandlerFunc) http.Handler {
		return requireAuth(requireAdmin(h))
	}

	// Health
	s.router.HandleFunc("GET /api/v1/health", func(w http.ResponseWriter, r *http.Request) {
		utils.WriteJSON(w, http.StatusOK, map[string]string{"status": "healthy"})
	})

	// Public routes
	s.router.HandleFunc("GET /api/v1/public/events", eventHandler.ServePublicEvents) // users, no auth, no replay

	s.router.HandleFunc("POST /api/v1/auth/register", authHandler.Register)
	s.router.HandleFunc("POST /api/v1/auth/login", authHandler.Login)
	s.router.HandleFunc("POST /api/v1/auth/logout", authHandler.Logout)
	s.router.HandleFunc("GET /api/v1/auth/me", authHandler.Me)

	// Protected routes (admin only)
	s.router.Handle("GET /api/v1/events", adminOnly(eventHandler.ServeEvents)) // admin, with replay

	s.router.Handle("GET /api/v1/cultivars", adminOnly(cultivarHandler.ListCultivars))
	s.router.Handle("GET /api/v1/cultivars/{id}", adminOnly(cultivarHandler.GetCultivarByID))
	s.router.Handle("POST /api/v1/cultivars", adminOnly(cultivarHandler.CreateCultivar))
	s.router.Handle("PATCH /api/v1/cultivars/{id}", adminOnly(cultivarHandler.UpdateCultivar))
	s.router.Handle("DELETE /api/v1/cultivars/{id}", adminOnly(cultivarHandler.DeleteCultivar))
	s.router.Handle("GET /api/v1/cultivars/count", adminOnly(cultivarHandler.CountCultivars))

	s.router.Handle("GET /api/v1/cultivars/{id}/details", adminOnly(cultivarDetailsHandler.GetCultivarDetailsByCultivarID))
	s.router.Handle("POST /api/v1/cultivars/{id}/details", adminOnly(cultivarDetailsHandler.CreateCultivarDetails))
	s.router.Handle("PATCH /api/v1/cultivars/{id}/details", adminOnly(cultivarDetailsHandler.UpdateCultivarDetails))
	s.router.Handle("DELETE /api/v1/cultivars/{id}/details", adminOnly(cultivarDetailsHandler.DeleteCultivarDetails))

	s.handler = cors(s.router)

	return nil
}

package server

import (
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/handlers"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/middleware"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/services"
	"github.com/SamuelKrabbe/calculadora-spv/back/utils"
	"net/http"
)

func (s *Server) MapHandlers() error {
	authService := services.NewAuthService(s.queries, s.cfg)
	authHandler := handlers.NewAuthHandler(authService)
	cultivarService := services.NewCultivarService(s.queries)
	cultivarHandler := handlers.NewCultivarHandler(cultivarService)

	requireAuth := middleware.RequireAuth(authService)
	requireAdmin := middleware.RequireRole("admin")
	cors := middleware.CorsMiddleware(s.cfg.AllowedOrigins)

	adminOnly := func(h http.HandlerFunc) http.Handler {
		return requireAuth(requireAdmin(h))
	}

	// Health
	s.router.HandleFunc("GET /api/v1/health", func(w http.ResponseWriter, r *http.Request) {
		utils.WriteJSON(w, http.StatusOK, map[string]string{"status": "healthy"})
	})

	// Public auth routes
	s.router.HandleFunc("POST /api/v1/auth/register", authHandler.Register)
	s.router.HandleFunc("POST /api/v1/auth/login", authHandler.Login)
	s.router.HandleFunc("POST /api/v1/auth/logout", authHandler.Logout)
	s.router.HandleFunc("GET /api/v1/auth/me", authHandler.Me)

	// Cultivar routes (admin only)
	s.router.Handle("GET /api/v1/cultivars", adminOnly(cultivarHandler.ListCultivars))
	s.router.Handle("GET /api/v1/cultivars/{id}", adminOnly(cultivarHandler.GetCultivarByID))
	s.router.Handle("POST /api/v1/cultivars", adminOnly(cultivarHandler.CreateCultivar))
	s.router.Handle("PUT /api/v1/cultivars/{id}", adminOnly(cultivarHandler.UpdateCultivar))
	s.router.Handle("DELETE /api/v1/cultivars/{id}", adminOnly(cultivarHandler.DeleteCultivar))

	s.handler = cors(s.router)

	return nil
}

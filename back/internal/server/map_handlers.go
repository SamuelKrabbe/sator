package server

import (
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/auth"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/cultivar"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/cultivar_details"
	"github.com/SamuelKrabbe/calculadora-spv/back/utils"
	"net/http"
)

func (s *Server) MapHandlers() error {
	authService := auth.NewAuthService(s.queries, s.cfg)
	authHandler := auth.NewAuthHandler(authService)
	cultivarService := cultivar.NewCultivarService(s.queries)
	cultivarHandler := cultivar.NewCultivarHandler(cultivarService)
	cultivarDetailsService := cultivardetails.NewCultivarDetailsService(s.queries)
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

	// Public auth routes
	s.router.HandleFunc("POST /api/v1/auth/register", authHandler.Register)
	s.router.HandleFunc("POST /api/v1/auth/login", authHandler.Login)
	s.router.HandleFunc("POST /api/v1/auth/logout", authHandler.Logout)
	s.router.HandleFunc("GET /api/v1/auth/me", authHandler.Me)

	// Cultivar routes (admin only)
	s.router.Handle("GET /api/v1/cultivars", adminOnly(cultivarHandler.ListCultivars))
	s.router.Handle("GET /api/v1/cultivars/{id}", adminOnly(cultivarHandler.GetCultivarByID))
	s.router.Handle("POST /api/v1/cultivars", adminOnly(cultivarHandler.CreateCultivar))
	s.router.Handle("PATCH /api/v1/cultivars/{id}", adminOnly(cultivarHandler.UpdateCultivar))
	s.router.Handle("DELETE /api/v1/cultivars/{id}", adminOnly(cultivarHandler.DeleteCultivar))
	s.router.Handle("GET /api/v1/cultivars/count", adminOnly(cultivarHandler.CountCultivars))

	// Cultivar Detail routes (admin only)
	s.router.Handle("GET /api/v1/cultivars/{id}/details", adminOnly(cultivarDetailsHandler.GetCultivarDetailsByCultivarID))
	s.router.Handle("POST /api/v1/cultivars/{id}/details", adminOnly(cultivarDetailsHandler.CreateCultivarDetails))
	s.router.Handle("PATCH /api/v1/cultivars/{id}/details", adminOnly(cultivarDetailsHandler.UpdateCultivarDetails))
	s.router.Handle("DELETE /api/v1/cultivars/{id}/details", adminOnly(cultivarDetailsHandler.DeleteCultivarDetails))

	s.handler = cors(s.router)

	return nil
}

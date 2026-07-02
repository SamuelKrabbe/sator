package server

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"strings"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/auth"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/cultivar"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/cultivar_details"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/partner"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/partner_brands"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/sse"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/system"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/user"
)

func (s *Server) MapHandlers(ctx context.Context) error {
	api := "/api/" + s.apiVersion()

	// --- Services ---
	authService := auth.NewAuthService(s.queries, s.cfg)
	systemService := system.NewSystemService(s.queries, authService, s.cfg)
	systemHandler := system.NewSystemHandler(systemService)
	eventService := sse.NewEventService(s.queries, s.sseCtx)
	emailService := user.NewEmailService(s.cfg)
	userService := user.NewUserService(s.pool, s.queries, eventService, emailService)
	cultivarService := cultivar.NewCultivarService(s.pool, s.queries, eventService)
	cultivarDetailsService := cultivardetails.NewCultivarDetailsService(s.pool, s.queries, eventService)
	partnerService := partner.NewPartnerService(s.pool, s.queries, eventService)
	partnerBrandsService := partnerbrands.NewPartnerBrandService(s.pool, s.queries, eventService)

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
	partnerBrandsHandler := partnerbrands.NewPartnerBrandHandler(partnerBrandsService)

	// --- Middleware ---
	requireAuth := auth.RequireAuth(authService)
	cors := auth.CorsMiddleware(s.cfg.AllowedOrigins)

	protected := func(h http.HandlerFunc) http.Handler { return requireAuth(h) }

	handle := func(pattern string, h http.Handler) {
		s.router.Handle(pattern, h)
	}

	// --- Public routes ---
	s.router.HandleFunc("GET /health", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusOK)
		json.NewEncoder(w).Encode(map[string]string{
			"status":  "healthy",
			"version": strings.TrimSpace(appVersion),
		})
	})

	s.router.HandleFunc("POST "+api+"/auth/login", authHandler.Login)
	s.router.HandleFunc("POST "+api+"/auth/accept-invite", authHandler.AcceptInvite)
	s.router.HandleFunc("GET  "+api+"/auth/me", authHandler.Me)
	s.router.HandleFunc("POST "+api+"/auth/refresh", authHandler.Refresh)

	s.router.HandleFunc("GET  "+api+"/events", eventHandler.ServeEvents)

	s.router.HandleFunc("GET "+api+"/cultivars", cultivarHandler.ListCultivars)
	s.router.HandleFunc("GET "+api+"/cultivars/{id}", cultivarHandler.GetCultivarByID)
	s.router.HandleFunc("GET "+api+"/cultivars/count", cultivarHandler.CountCultivars)

	s.router.HandleFunc("GET "+api+"/cultivars/{id}/details", cultivarDetailsHandler.GetCultivarDetailsByCultivarID)

	s.router.HandleFunc("GET "+api+"/partnerbrands/code/{code}", partnerBrandsHandler.GetPartnerBrandByCode)

	// --- Protected routes ---
	handle("POST "+api+"/auth/logout", protected(authHandler.Logout))

	handle("POST   "+api+"/cultivars", protected(cultivarHandler.CreateCultivar))
	handle("PATCH  "+api+"/cultivars/{id}", protected(cultivarHandler.UpdateCultivar))
	handle("DELETE "+api+"/cultivars/{id}", protected(cultivarHandler.DeleteCultivar))

	handle("POST   "+api+"/cultivars/{id}/details", protected(cultivarDetailsHandler.CreateCultivarDetails))
	handle("PATCH  "+api+"/cultivars/{id}/details", protected(cultivarDetailsHandler.UpdateCultivarDetails))
	handle("DELETE "+api+"/cultivars/{id}/details", protected(cultivarDetailsHandler.DeleteCultivarDetails))

	handle("GET    "+api+"/partners", protected(partnerHandler.ListPartners))
	handle("GET    "+api+"/partners/{id}", protected(partnerHandler.GetPartnerByID))
	handle("GET    "+api+"/partners/count", protected(partnerHandler.CountPartners))
	handle("POST   "+api+"/partners", protected(partnerHandler.CreatePartner))
	handle("PATCH  "+api+"/partners/{id}", protected(partnerHandler.UpdatePartner))
	handle("DELETE "+api+"/partners/{id}", protected(partnerHandler.DeletePartner))

	handle("GET    "+api+"/partners/{id}/brands", protected(partnerBrandsHandler.ListPartnerBrandsByPartnerID))
	handle("GET    "+api+"/partners/{id}/brands/count", protected(partnerBrandsHandler.CountPartnerBrandsByPartnerID))
	handle("POST   "+api+"/partners/{id}/brands", protected(partnerBrandsHandler.CreatePartnerBrand))

	handle("GET    "+api+"/partnerbrands/code/suggest", protected(partnerBrandsHandler.SuggestPartnerBrandCode))
	handle("GET    "+api+"/partnerbrands/{id}", protected(partnerBrandsHandler.GetPartnerBrandByID))
	handle("PATCH  "+api+"/partnerbrands/{id}", protected(partnerBrandsHandler.UpdatePartnerBrand))
	handle("DELETE "+api+"/partnerbrands/{id}", protected(partnerBrandsHandler.DeletePartnerBrand))

	handle("GET    "+api+"/users", protected(userHandler.ListUsers))
	handle("PATCH  "+api+"/users/{id}", protected(userHandler.UpdateUser))
	handle("POST   "+api+"/users", protected(userHandler.CreateUser))
	handle("DELETE "+api+"/users/{id}", protected(userHandler.DeleteUser))

	handle("PATCH  "+api+"/system/transfer-ownership", protected(systemHandler.TransferOwnership))

	s.handler = cors(s.router)
	return nil
}

package server

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"strings"
	"time"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/auth"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/cultivar"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/cultivar_details"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/helpers"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/partner"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/partner_brands"
	partnerauth "github.com/SamuelKrabbe/calculadora-spv/back/internal/partner_brands/auth"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/sse"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/system"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/user"
	userauth "github.com/SamuelKrabbe/calculadora-spv/back/internal/user/auth"
	"github.com/google/uuid"
)

func (s *Server) MapHandlers(ctx context.Context) error {
	api := "/api/" + s.apiVersion()

	// Core Generic Token Services
	// Distinct core auth instances so token stores track their respective schemas correctly
	userGenericAuth := userauth.NewAuthService(s.queries, s.cfg)
	partnerGenericAuth := partnerauth.NewAuthService(s.queries, s.cfg)

	// High-Level Domain Services
	userAuthService := userauth.NewUserAuthService(userGenericAuth, s.queries, s.cfg)
	partnerAuthService := partnerauth.NewPartnerAuthService(partnerGenericAuth, s.queries, s.cfg)
	systemService := system.NewSystemService(s.queries, userAuthService, s.cfg)
	eventService := sse.NewEventService(s.queries, s.sseCtx)
	emailService := user.NewEmailService(s.cfg)
	userService := user.NewUserService(s.pool, s.queries, eventService, emailService)
	cultivarService := cultivar.NewCultivarService(s.pool, s.queries, eventService)
	cultivarDetailsService := cultivardetails.NewCultivarDetailsService(s.pool, s.queries, eventService)
	partnerService := partner.NewPartnerService(s.pool, s.queries, eventService)
	partnerBrandsService := partnerbrands.NewPartnerBrandService(s.pool, s.queries, eventService)

	// Initialize System (Set Owner)
	err := systemService.InitializeSystem(ctx)
	if err != nil {
		return fmt.Errorf("system initialization failed: %w", err)
	} else {
		s.logger.Info("system initialized successfully")
	}

	// Domain Handlers
	eventHandler := sse.NewEventHandler(eventService)
	userAuthHandler := userauth.NewUserAuthHandler(userAuthService)
	partnerAuthHandler := partnerauth.NewPartnerAuthHandler(partnerAuthService)
	userHandler := user.NewUserHandler(userService)
	cultivarHandler := cultivar.NewCultivarHandler(cultivarService)
	cultivarDetailsHandler := cultivardetails.NewCultivarDetailsHandler(cultivarDetailsService)
	partnerHandler := partner.NewPartnerHandler(partnerService)
	partnerBrandsHandler := partnerbrands.NewPartnerBrandHandler(partnerBrandsService)
	systemHandler := system.NewSystemHandler(systemService)

	// Middleware
	requireAuth := auth.RequireAuth(userGenericAuth)
	cors := auth.CorsMiddleware(s.cfg.AllowedOrigins)

	protected := func(h http.HandlerFunc) http.Handler { return requireAuth(h) }
	handle := func(pattern string, h http.Handler) { s.router.Handle(pattern, h) }

	// === PUBLIC ROUTES ===

	s.router.HandleFunc("GET /health", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusOK)
		json.NewEncoder(w).Encode(map[string]string{
			"name":    s.cfg.AppName,
			"version": strings.TrimSpace(appVersion),
		})
	})

	// Public Domain Auth
	s.router.HandleFunc("POST "+api+"/auth/login", userAuthHandler.Login)
	s.router.HandleFunc("POST "+api+"/auth/brand/login", partnerAuthHandler.Login)
	s.router.HandleFunc("POST "+api+"/auth/accept-invite", userAuthHandler.AcceptInvite)

	// Shared Public Session Refresh
	s.router.HandleFunc("POST "+api+"/auth/refresh", func(w http.ResponseWriter, r *http.Request) {
		cookie, err := r.Cookie("refresh_token")
		if err != nil {
			helpers.WriteError(w, http.StatusUnauthorized, errors.New("authentication required"))
			return
		}

		hash := sha256.Sum256([]byte(cookie.Value))
		hashStr := hex.EncodeToString(hash[:])

		rt, err := s.queries.GetRefreshToken(r.Context(), hashStr)
		if err != nil {
			helpers.WriteError(w, http.StatusUnauthorized, errors.New("invalid session"))
			return
		}

		var accessToken, refreshToken string
		var genericAuth *auth.AuthService

		if rt.SubjectType == "partner_brand" {
			genericAuth = partnerGenericAuth
			accessToken, refreshToken, err = partnerGenericAuth.RefreshAccessToken(
				r.Context(),
				cookie.Value,
			)
		} else {
			genericAuth = userGenericAuth
			accessToken, refreshToken, err = userGenericAuth.RefreshAccessToken(
				r.Context(),
				cookie.Value,
			)
		}

		if err != nil {
			helpers.WriteError(w, http.StatusUnauthorized, errors.New("invalid or expired session"))
			return
		}

		accessExpires := time.Now().Add(genericAuth.TokenExpiration())
		refreshExpires := time.Now().Add(genericAuth.RefreshTokenExpiration())

		http.SetCookie(w, genericAuth.NewCookie(
			"auth_token",
			accessToken,
			accessExpires,
			int(genericAuth.TokenExpiration().Seconds()),
		))
		http.SetCookie(w, genericAuth.NewCookie(
			"refresh_token",
			refreshToken,
			refreshExpires,
			int(genericAuth.RefreshTokenExpiration().Seconds()),
		))

		w.WriteHeader(http.StatusNoContent)
	})

	// Public Resources
	s.router.HandleFunc("GET  "+api+"/events", eventHandler.ServeEvents)
	s.router.HandleFunc("GET  "+api+"/cultivars", cultivarHandler.ListCultivars)
	s.router.HandleFunc("GET  "+api+"/cultivars/{id}", cultivarHandler.GetCultivarByID)
	s.router.HandleFunc("GET  "+api+"/cultivars/count", cultivarHandler.CountCultivars)
	s.router.HandleFunc("GET  "+api+"/cultivars/{id}/details", cultivarDetailsHandler.GetCultivarDetailsByCultivarID)

	// === PROTECTED ROUTES ===

	// Shared Protected Auth Logout
	handle("POST "+api+"/auth/logout", protected(func(w http.ResponseWriter, r *http.Request) {
		if cookie, err := r.Cookie("refresh_token"); err == nil {
			hash := sha256.Sum256([]byte(cookie.Value))
			hashStr := hex.EncodeToString(hash[:])
			_ = s.queries.DeleteRefreshToken(r.Context(), hashStr)
		}

		http.SetCookie(w, userGenericAuth.NewCookie(
			"auth_token",
			"",
			time.Now().Add(-24*time.Hour), -1),
		)
		http.SetCookie(w, userGenericAuth.NewCookie(
			"refresh_token",
			"",
			time.Now().Add(-24*time.Hour), -1),
		)
		w.WriteHeader(http.StatusNoContent)
	}))

	// Shared Protected Auth Context Details
	handle("GET "+api+"/auth/me", protected(func(w http.ResponseWriter, r *http.Request) {
		claims, err := auth.GetClaimsFromContext(r.Context())
		if err != nil {
			helpers.WriteError(w, http.StatusUnauthorized, errors.New("unauthorized"))
			return
		}

		uid, err := uuid.Parse(claims.SubjectID)
		if err != nil {
			helpers.WriteError(w, http.StatusUnauthorized, errors.New("invalid subject context"))
			return
		}

		if claims.SubjectType == "partner_brand" {
			brand, err := s.queries.GetPartnerBrandByID(r.Context(), uid)
			if err != nil {
				helpers.WriteError(w, http.StatusNotFound, errors.New("partner brand profile not found"))
				return
			}
			helpers.WriteJSON(w, http.StatusOK, map[string]any{
				"id":       brand.ID.String(),
				"type":     "partner_brand",
				"name":     brand.Name,
				"logo_url": brand.LogoUrl,
				"code":     brand.Code,
				"is_owner": false,
			})
			return
		}

		dbUser, err := s.queries.GetUserByID(r.Context(), uid)
		if err != nil {
			helpers.WriteError(w, http.StatusNotFound, errors.New("user profile not found"))
			return
		}
		ownerID, _ := s.queries.GetOwnerID(r.Context())

		helpers.WriteJSON(w, http.StatusOK, map[string]any{
			"id":         dbUser.ID.String(),
			"type":       "user",
			"name":       dbUser.Name,
			"email":      dbUser.Email,
			"avatar_url": dbUser.AvatarUrl,
			"is_owner":   dbUser.ID == ownerID,
			"created_at": dbUser.CreatedAt,
		})
	}))

	// Cultivars Write operations
	handle("POST   "+api+"/cultivars", protected(cultivarHandler.CreateCultivar))
	handle("PATCH  "+api+"/cultivars/{id}", protected(cultivarHandler.UpdateCultivar))
	handle("DELETE "+api+"/cultivars/{id}", protected(cultivarHandler.DeleteCultivar))

	// Cultivar Details Management
	handle("POST   "+api+"/cultivars/{id}/details", protected(cultivarDetailsHandler.CreateCultivarDetails))
	handle("PATCH  "+api+"/cultivars/{id}/details", protected(cultivarDetailsHandler.UpdateCultivarDetails))
	handle("DELETE "+api+"/cultivars/{id}/details", protected(cultivarDetailsHandler.DeleteCultivarDetails))

	// Partners Operations
	handle("GET    "+api+"/partners", protected(partnerHandler.ListPartners))
	handle("GET    "+api+"/partners/{id}", protected(partnerHandler.GetPartnerByID))
	handle("GET    "+api+"/partners/count", protected(partnerHandler.CountPartners))
	handle("POST   "+api+"/partners", protected(partnerHandler.CreatePartner))
	handle("PATCH  "+api+"/partners/{id}", protected(partnerHandler.UpdatePartner))
	handle("DELETE "+api+"/partners/{id}", protected(partnerHandler.DeletePartner))

	// Partner Brands Operations
	handle("GET    "+api+"/partners/{id}/brands", protected(partnerBrandsHandler.ListPartnerBrandsByPartnerID))
	handle("GET    "+api+"/partners/{id}/brands/count", protected(partnerBrandsHandler.CountPartnerBrandsByPartnerID))
	handle("POST   "+api+"/partners/{id}/brands", protected(partnerBrandsHandler.CreatePartnerBrand))
	handle("GET    "+api+"/partnerbrands/code/suggest", protected(partnerBrandsHandler.SuggestPartnerBrandCode))
	handle("GET    "+api+"/partnerbrands/{id}", protected(partnerBrandsHandler.GetPartnerBrandByID))
	handle("PATCH  "+api+"/partnerbrands/{id}", protected(partnerBrandsHandler.UpdatePartnerBrand))
	handle("DELETE "+api+"/partnerbrands/{id}", protected(partnerBrandsHandler.DeletePartnerBrand))

	// User Management Operations
	handle("GET    "+api+"/users", protected(userHandler.ListUsers))
	handle("POST   "+api+"/users", protected(userHandler.CreateUser))
	handle("PATCH  "+api+"/users/{id}", protected(userHandler.UpdateUser))
	handle("DELETE "+api+"/users/{id}", protected(userHandler.DeleteUser))

	// System Root Configurations
	handle("PATCH  "+api+"/system/transfer-ownership", protected(systemHandler.TransferOwnership))

	s.handler = cors(s.router)
	return nil
}

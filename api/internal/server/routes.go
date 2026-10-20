package server

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"strings"
	"time"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/auth"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/brand"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/cultivar"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/feedback"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/footer"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/geoip"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/helpers"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/image"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/legal"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/loginanalytics"
	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/negotiation"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/partner"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/partner_brands"
	partnerauth "github.com/SamuelKrabbe/calculadora-spv/back/internal/partner_brands/auth"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/pastocerto"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/sse"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/standard"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/system"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/usage"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/user"
	userauth "github.com/SamuelKrabbe/calculadora-spv/back/internal/user/auth"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

func (s *Server) MapHandlers(ctx context.Context) error {
	api := "/api/" + s.apiVersion()

	userGenericAuth := userauth.NewAuthService(s.queries, s.cfg)
	partnerGenericAuth := partnerauth.NewAuthService(s.queries, s.cfg)

	eventService := sse.NewEventService(s.queries, s.sseCtx)
	emailService := user.NewEmailService(s.cfg)
	feedbackEmailService := feedback.NewEmailService(s.cfg)
	userAuthService := userauth.NewUserAuthService(userGenericAuth, s.queries, s.cfg, emailService)
	s.geo = geoip.NewUpdater(s.cfg, s.logger)
	loginRecorder := loginanalytics.NewRecorder(s.queries, s.geo, s.logger)
	partnerAuthService := partnerauth.NewPartnerAuthService(partnerGenericAuth, s.queries, s.cfg, loginRecorder)
	systemService := system.NewSystemService(s.queries, userAuthService, s.cfg)

	imageStorage := s.storage
	if imageStorage == nil {
		provider, err := image.NewS3CompatibleProvider(ctx, s.cfg)
		if err != nil {
			return fmt.Errorf("initializing cloud object storage provider: %w", err)
		}
		imageStorage = provider
	}
	imageService := image.NewImageService(s.queries, imageStorage)

	userService := user.NewUserService(s.pool, s.queries, eventService, emailService, imageService, s.cfg)
	partnerService := partner.NewPartnerService(s.pool, s.queries, eventService, imageService)
	footerEntryService := footer.NewFooterEntryService(s.pool, s.queries, eventService, imageService)
	brandService := brand.NewBrandService(s.pool, s.queries, eventService, imageService)
	partnerBrandsService := partnerbrands.NewPartnerBrandService(s.pool, s.queries, eventService)
	cultivarService := cultivar.NewCultivarService(s.pool, s.queries, eventService)
	standardService := standard.NewStandardService(s.pool, s.queries, eventService)
	feedbackService := feedback.NewFeedbackService(s.queries, feedbackEmailService)
	legalService := legal.NewLegalService(s.queries)
	negotiationService := negotiation.NewService(s.pool, s.queries, eventService, s.geo, s.logger)
	usageService := usage.NewService(s.queries, s.geo, s.logger)

	if err := systemService.InitializeSystem(ctx); err != nil {
		return fmt.Errorf("system initialization failed: %w", err)
	}
	s.logger.Info("system initialized successfully")

	eventHandler := sse.NewEventHandler(eventService)
	userAuthHandler := userauth.NewUserAuthHandler(userAuthService, s.cfg.TrustProxyHeaders)
	partnerAuthHandler := partnerauth.NewPartnerAuthHandler(partnerAuthService, s.cfg.TrustProxyHeaders)
	userHandler := user.NewUserHandler(userService)
	partnerHandler := partner.NewPartnerHandler(partnerService)
	brandHandler := brand.NewBrandHandler(brandService)
	footerEntryHandler := footer.NewFooterEntryHandler(footerEntryService)
	partnerBrandsHandler := partnerbrands.NewPartnerBrandHandler(partnerBrandsService)
	cultivarHandler := cultivar.NewCultivarHandler(cultivarService)
	pastoCertoHandler := pastocerto.NewHandler(pastocerto.NewClient(s.cfg.ReaderURL, s.cfg.ReaderToken))
	standardHandler := standard.NewStandardHandler(standardService, brandService)
	imageHandler := image.NewImageHandler(imageService, s.cfg.ImagePresignExpiry)
	feedbackHandler := feedback.NewFeedbackHandler(feedbackService)
	legalHandler := legal.NewLegalHandler(legalService)
	negotiationHandler := negotiation.NewHandler(negotiationService, s.cfg.TrustProxyHeaders)
	usageHandler := usage.NewHandler(usageService, s.cfg.TrustProxyHeaders)

	// Both cookies: the access token's audience picks the one the calling app was issued.
	requireAuth := auth.RequireAuth(userGenericAuth, userauth.AuthCookieName, partnerauth.AuthCookieName)
	// One cookie each, so a route meant for one session never parses the other's.
	requireStaffAuth := auth.RequireAuth(userGenericAuth, userauth.AuthCookieName)
	requireBrandAuth := auth.RequireAuth(partnerGenericAuth, partnerauth.AuthCookieName)
	requireStaff := auth.RequireSubjectType(userauth.SubjectType)
	requireBrand := auth.RequireSubjectType(partnerauth.SubjectType)
	csrfProtect := auth.CSRFProtect(s.cfg.AllowedOrigins)
	cors := auth.CorsMiddleware(s.cfg.AllowedOrigins)

	requireActivePartner := auth.RequireActivePartner(s.queries)

	// Both auth systems sign with one JWT secret, so subject_type is what keeps a
	// brand session off admin routes — README, "Two auth systems, one secret".
	protected := func(h http.HandlerFunc) http.Handler {
		return csrfProtect(requireAuth(requireActivePartner(h)))
	}
	staffOnly := func(h http.HandlerFunc) http.Handler { return csrfProtect(requireStaffAuth(requireStaff(h))) }
	// A brand session must get 403 here, not 401: an installed app rotates its refresh token on every 401.
	staffOrForbidBrand := func(h http.HandlerFunc) http.Handler { return csrfProtect(requireAuth(requireStaff(h))) }
	brandOnly := func(h http.HandlerFunc) http.Handler {
		return csrfProtect(requireBrandAuth(requireBrand(requireActivePartner(h))))
	}
	// Sign-out stays reachable for a deactivated brand, or its refresh token lives on.
	brandOnlyNoActiveCheck := func(h http.HandlerFunc) http.Handler {
		return csrfProtect(requireBrandAuth(requireBrand(h)))
	}
	handle := func(pattern string, h http.Handler) { s.router.Handle(pattern, h) }

	s.router.HandleFunc("GET /health", s.handleHealthCheck)

	s.router.HandleFunc("POST "+api+"/auth/login", userAuthHandler.Login)
	s.router.HandleFunc("POST "+api+"/auth/brand/login", partnerAuthHandler.Login)
	s.router.HandleFunc("POST "+api+"/auth/accept-invite", userAuthHandler.AcceptUserInvite)
	s.router.HandleFunc("POST "+api+"/auth/forgot-password", userAuthHandler.ForgotPassword)
	s.router.HandleFunc("POST "+api+"/auth/reset-password", userAuthHandler.ResetPassword)

	// One endpoint per auth system; each reads only its own refresh cookie.
	s.router.HandleFunc("POST "+api+"/auth/refresh", s.handleSessionRefresh(userGenericAuth, userauth.RefreshCookieName, userauth.AuthCookieName, nil))
	s.router.HandleFunc("POST "+api+"/auth/brand/refresh", s.handleSessionRefresh(partnerGenericAuth, partnerauth.RefreshCookieName, partnerauth.AuthCookieName, func(ctx context.Context, subjectID string) error {
		brandID, err := uuid.Parse(subjectID)
		if err != nil {
			return myerrors.ErrInvalidTokenClaims
		}
		active, err := s.queries.GetSellerActiveByPartnerBrandID(ctx, brandID)
		return sellerActiveCheck(active, err)
	}))

	handle("POST "+api+"/auth/logout", staffOnly(s.handleSessionLogout(userGenericAuth, userauth.RefreshCookieName, userauth.AuthCookieName)))
	handle("POST "+api+"/auth/brand/logout", brandOnlyNoActiveCheck(s.handleSessionLogout(partnerGenericAuth, partnerauth.RefreshCookieName, partnerauth.AuthCookieName)))
	handle("GET  "+api+"/auth/me", staffOnly(s.handleSessionMe))
	handle("GET  "+api+"/auth/brand/me", brandOnly(s.handleSessionMe))

	handle("GET  "+api+"/events", protected(eventHandler.ServeEvents))

	// No SSE broadcast: only the submitter cares.
	handle("POST "+api+"/feedback", protected(feedbackHandler.CreateFeedback))

	// Both subject types accept the same documents, so this is `protected`.
	handle("POST   "+api+"/legal/acceptance", protected(legalHandler.RecordAcceptance))
	handle("GET    "+api+"/legal/acceptance/{version}", protected(legalHandler.GetAcceptance))

	// The session decides the seller. The reports are staff-only, and a brand session gets
	// 403 (staffOrForbidBrand), never 401; client data is further gated to superusers in the service.
	handle("POST   "+api+"/negotiations", brandOnly(negotiationHandler.Create))
	handle("GET    "+api+"/reports/negotiations/summary", staffOrForbidBrand(negotiationHandler.Summary))
	handle("GET    "+api+"/reports/negotiations/breakdown", staffOrForbidBrand(negotiationHandler.Breakdown))
	handle("GET    "+api+"/reports/negotiations/export", staffOrForbidBrand(negotiationHandler.Export))
	handle("GET    "+api+"/reports/negotiations", staffOrForbidBrand(negotiationHandler.List))
	handle("POST   "+api+"/reports/negotiations/anonymize", staffOrForbidBrand(negotiationHandler.AnonymizeClient))
	handle("GET    "+api+"/reports/negotiations/{id}", staffOrForbidBrand(negotiationHandler.Detail))
	handle("POST   "+api+"/reports/negotiations/{id}/anonymize", staffOrForbidBrand(negotiationHandler.Anonymize))

	// A ping is not an entity change: no event, no broadcast. Usage reports are open to all staff.
	handle("POST   "+api+"/usage/ping", brandOnly(usageHandler.Ping))
	handle("GET    "+api+"/reports/usage/summary", staffOrForbidBrand(usageHandler.Summary))
	handle("GET    "+api+"/reports/usage/breakdown", staffOrForbidBrand(usageHandler.Breakdown))
	handle("GET    "+api+"/reports/usage/inactive", staffOrForbidBrand(usageHandler.Inactive))

	handle("GET    "+api+"/cultivars", protected(cultivarHandler.ListCultivars))
	handle("GET    "+api+"/cultivars/species", protected(cultivarHandler.ListSpecies))
	handle("GET    "+api+"/cultivars/detailed", protected(cultivarHandler.ListCultivarsWithDetails))
	handle("GET    "+api+"/cultivars/{id}", protected(cultivarHandler.GetCultivarByID))
	handle("GET    "+api+"/cultivars/{id}/detailed", protected(cultivarHandler.GetCultivarWithDetailsByID))
	handle("POST   "+api+"/cultivars", staffOnly(cultivarHandler.CreateCultivar))
	handle("PATCH  "+api+"/cultivars/{id}", staffOnly(cultivarHandler.UpdateCultivar))
	handle("DELETE "+api+"/cultivars/{id}", staffOnly(cultivarHandler.DeleteCultivar))

	handle("GET    "+api+"/cultivars/{id}/details", protected(cultivarHandler.GetCultivarDetailsByCultivarID))
	handle("POST   "+api+"/cultivars/{id}/details", staffOnly(cultivarHandler.CreateCultivarDetails))
	handle("PATCH  "+api+"/cultivars/{id}/details", staffOnly(cultivarHandler.UpdateCultivarDetails))
	handle("DELETE "+api+"/cultivars/{id}/details", staffOnly(cultivarHandler.DeleteCultivarDetails))
	handle("POST   "+api+"/pasto-certo/read", staffOnly(pastoCertoHandler.Read))

	handle("GET    "+api+"/partners", staffOrForbidBrand(partnerHandler.ListPartners))
	handle("GET    "+api+"/partners/{id}", protected(partnerHandler.GetPartnerByID))
	handle("POST   "+api+"/partners", staffOnly(partnerHandler.CreatePartner))
	handle("PATCH  "+api+"/partners/{id}", staffOnly(partnerHandler.UpdatePartner))
	handle("DELETE "+api+"/partners/{id}", staffOnly(partnerHandler.DeletePartner))

	// Both session types read the list (the footer shows it to every user); only staff write.
	// The literal /footer-entries/order outranks {id} in ServeMux.
	handle("GET    "+api+"/footer-entries", protected(footerEntryHandler.ListFooterEntries))
	handle("POST   "+api+"/footer-entries", staffOnly(footerEntryHandler.CreateFooterEntry))
	handle("PUT    "+api+"/footer-entries/order", staffOnly(footerEntryHandler.ReorderFooterEntries))
	handle("PATCH  "+api+"/footer-entries/{id}", staffOnly(footerEntryHandler.UpdateFooterEntry))
	handle("DELETE "+api+"/footer-entries/{id}", staffOnly(footerEntryHandler.DeleteFooterEntry))

	// Staff-only: a brand session must never list or edit products, or anyone's codes.
	handle("GET    "+api+"/brands", staffOnly(brandHandler.ListBrands))
	handle("GET    "+api+"/brands/default-brs-brand", staffOnly(brandHandler.GetDefaultBrsBrandInfo))
	// A literal segment outranks {id} in ServeMux, so these never reach GetBrandByID.
	handle("GET    "+api+"/brands/standards", staffOnly(standardHandler.ListAll))
	handle("GET    "+api+"/brands/{id}", staffOnly(brandHandler.GetBrandByID))
	handle("PATCH  "+api+"/brands/{id}", staffOnly(brandHandler.UpdateBrand))
	handle("DELETE "+api+"/brands/{id}", staffOnly(brandHandler.DeleteBrand))
	handle("GET    "+api+"/brands/{id}/standards", staffOnly(standardHandler.ListForBrand))
	handle("POST   "+api+"/brands/{id}/standards", staffOnly(standardHandler.Create))
	handle("GET    "+api+"/partners/{id}/brands", staffOnly(brandHandler.ListBrandsByPartnerID))
	handle("POST   "+api+"/partners/{id}/brands", staffOnly(brandHandler.CreateBrand))

	handle("GET    "+api+"/partner-brands", staffOnly(partnerBrandsHandler.ListPartnerBrands))
	handle("POST   "+api+"/partner-brands", staffOnly(partnerBrandsHandler.CreatePartnerBrand))
	handle("GET    "+api+"/partner-brands/code/suggest", staffOnly(partnerBrandsHandler.SuggestPartnerBrandCode))
	handle("GET    "+api+"/partner-brands/{id}", staffOnly(partnerBrandsHandler.GetPartnerBrandByID))
	handle("PATCH  "+api+"/partner-brands/{id}", staffOnly(partnerBrandsHandler.UpdatePartnerBrand))
	handle("DELETE "+api+"/partner-brands/{id}", staffOnly(partnerBrandsHandler.DeletePartnerBrand))
	handle("GET    "+api+"/partner-brands/{id}/login-analytics", staffOnly(partnerBrandsHandler.GetLoginAnalyticsBreakdown))
	handle("POST   "+api+"/partner-brands/{id}/unlock-login", staffOnly(partnerBrandsHandler.UnlockTestCodeLogin))

	// The session decides the brand, so a code only ever resolves its own watermark.
	handle("GET    "+api+"/brs-brand", brandOnly(brandHandler.GetBrsBrand))

	handle("PATCH  "+api+"/standards/{id}", staffOnly(standardHandler.Update))
	handle("DELETE "+api+"/standards/{id}", staffOnly(standardHandler.Delete))
	handle("GET    "+api+"/standards/{id}/pms", staffOnly(standardHandler.ListPms))
	handle("PUT    "+api+"/standards/{id}/pms/{cultivarId}", staffOnly(standardHandler.SetPms))
	handle("DELETE "+api+"/standards/{id}/pms/{cultivarId}", staffOnly(standardHandler.ClearPms))

	// Brand comes from the session, so a brand only ever sees its own standards.
	handle("GET    "+api+"/standards", brandOnly(standardHandler.ListForSession))
	handle("GET    "+api+"/standards/brs", brandOnly(standardHandler.ListBrsForSession))

	// Staff-only: ListUsers doubles as an email lookup on staff accounts.
	handle("GET    "+api+"/users", staffOnly(userHandler.ListUsers))
	handle("POST   "+api+"/users", staffOnly(userHandler.CreateUser))
	handle("POST   "+api+"/users/{id}/invite", staffOnly(userHandler.ResendInvite))
	handle("PATCH  "+api+"/users/{id}", staffOnly(userHandler.UpdateUser))
	handle("DELETE "+api+"/users/{id}", staffOnly(userHandler.DeleteUser))
	handle("PATCH  "+api+"/users/{id}/promote", staffOnly(userHandler.PromoteUser))
	handle("PATCH  "+api+"/users/{id}/demote", staffOnly(userHandler.DemoteUser))

	handle("GET    "+api+"/images/{id}/url", protected(imageHandler.PresignDownloadURL))
	handle("POST   "+api+"/images/batch-urls", protected(imageHandler.BatchPresignDownloadURLs))

	s.handler = cors(s.router)
	return nil
}

func (s *Server) handleHealthCheck(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusOK)
	_ = json.NewEncoder(w).Encode(map[string]string{
		"name":    s.cfg.AppName,
		"version": strings.TrimSpace(appVersion),
	})
}

// Only a missing code or a deactivated seller ends a session; any other error is a failed lookup.
func sellerActiveCheck(active bool, err error) error {
	if errors.Is(err, pgx.ErrNoRows) {
		return myerrors.ErrPartnerInactive
	}
	if err != nil {
		return fmt.Errorf("reading seller state: %w", err)
	}
	if !active {
		return myerrors.ErrPartnerInactive
	}
	return nil
}

func (s *Server) handleSessionRefresh(
	genericAuth *auth.AuthService,
	refreshCookieName, authCookieName string,
	checkSubject func(ctx context.Context, subjectID string) error,
) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		cookie, err := r.Cookie(refreshCookieName)
		if err != nil {
			helpers.WriteError(w, http.StatusUnauthorized, errors.New("authentication required"))
			return
		}

		accessToken, refreshToken, err := genericAuth.RefreshAccessToken(r.Context(), cookie.Value, r.Header.Get("Origin"))
		if errors.Is(err, myerrors.ErrInvalidRefreshToken) {
			helpers.WriteError(w, http.StatusUnauthorized, errors.New("invalid or expired session"))
			return
		}
		if err != nil {
			helpers.WriteError(w, http.StatusInternalServerError, err)
			return
		}

		if checkSubject != nil {
			claims, cerr := genericAuth.ValidateAccessToken(accessToken)
			if cerr != nil {
				helpers.WriteError(w, http.StatusUnauthorized, myerrors.ErrInvalidToken)
				return
			}
			if err := checkSubject(r.Context(), claims.SubjectID); err != nil {
				// A failed check is not a verdict: a revoke here would sign out every device on a blip.
				// The old token is already gone, so the new one goes back for the retry.
				if !errors.Is(err, myerrors.ErrPartnerInactive) {
					http.SetCookie(w, genericAuth.NewCookie(
						refreshCookieName,
						refreshToken,
						time.Now().Add(genericAuth.RefreshTokenExpiration()),
						int(genericAuth.RefreshTokenExpiration().Seconds()),
					))
					helpers.WriteError(w, http.StatusInternalServerError, err)
					return
				}
				// Revoke all, not cookie.Value: rotation already replaced its row,
				// and deactivation must end access on every device.
				_ = genericAuth.RevokeAllRefreshTokensBySubject(r.Context(), claims.SubjectID, claims.SubjectType)
				helpers.WriteErrorCode(w, http.StatusForbidden, myerrors.ErrPartnerInactive, auth.CodePartnerInactive)
				return
			}
		}

		accessExpires := time.Now().Add(genericAuth.AccessTokenExpiration())
		refreshExpires := time.Now().Add(genericAuth.RefreshTokenExpiration())

		http.SetCookie(
			w,
			genericAuth.NewCookie(
				authCookieName,
				accessToken,
				accessExpires,
				int(genericAuth.AccessTokenExpiration().Seconds()),
			),
		)
		http.SetCookie(
			w,
			genericAuth.NewCookie(
				refreshCookieName,
				refreshToken,
				refreshExpires,
				int(genericAuth.RefreshTokenExpiration().Seconds()),
			),
		)

		w.WriteHeader(http.StatusNoContent)
	}
}

func (s *Server) handleSessionLogout(genericAuth *auth.AuthService, refreshCookieName, authCookieName string) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if cookie, err := r.Cookie(refreshCookieName); err == nil {
			_ = genericAuth.RevokeRefreshToken(r.Context(), cookie.Value)
		}

		http.SetCookie(
			w,
			genericAuth.NewCookie(authCookieName, "", time.Now().Add(-24*time.Hour), -1),
		)
		http.SetCookie(
			w,
			genericAuth.NewCookie(refreshCookieName, "", time.Now().Add(-24*time.Hour), -1),
		)
		w.WriteHeader(http.StatusNoContent)
	}
}

func (s *Server) handleSessionMe(w http.ResponseWriter, r *http.Request) {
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
		dbBrand, err := s.queries.GetBrandSessionByID(r.Context(), uid)
		if err != nil {
			helpers.WriteError(w, http.StatusNotFound, errors.New("partner brand profile not found"))
			return
		}
		helpers.WriteJSON(
			w,
			http.StatusOK,
			partnerauth.ToAuthBrandResponse(
				partnerauth.FromBrandSessionByIDRow(dbBrand),
			),
		)
		return
	}

	dbUser, err := s.queries.GetUserByID(r.Context(), uid)
	if err != nil {
		helpers.WriteError(w, http.StatusNotFound, errors.New("user profile not found"))
		return
	}

	helpers.WriteJSON(
		w,
		http.StatusOK,
		userauth.ToAuthUserResponse(
			userauth.FromGetUserByIDRowToAuthUserModel(dbUser),
		),
	)
}

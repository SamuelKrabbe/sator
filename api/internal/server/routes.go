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
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/cultivar"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/feedback"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/geoip"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/helpers"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/image"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/loginanalytics"
	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/partner"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/partner_brands"
	partnerauth "github.com/SamuelKrabbe/calculadora-spv/back/internal/partner_brands/auth"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/sse"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/standard"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/system"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/translation"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/user"
	userauth "github.com/SamuelKrabbe/calculadora-spv/back/internal/user/auth"
	"github.com/google/uuid"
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
	partnerBrandsService := partnerbrands.NewPartnerBrandService(s.pool, s.queries, eventService, imageService)
	translator := translation.NewDeepLClient(s.cfg.DeepLAPIKey, s.cfg.DeepLBaseURL, s.cfg.TranslationTimeout)
	cultivarService := cultivar.NewCultivarService(s.pool, s.queries, eventService, translator)
	standardService := standard.NewStandardService(s.pool, s.queries, eventService)
	feedbackService := feedback.NewFeedbackService(s.queries, feedbackEmailService)

	if err := systemService.InitializeSystem(ctx); err != nil {
		return fmt.Errorf("system initialization failed: %w", err)
	}
	s.logger.Info("system initialized successfully")

	eventHandler := sse.NewEventHandler(eventService)
	userAuthHandler := userauth.NewUserAuthHandler(userAuthService, s.cfg.TrustProxyHeaders)
	partnerAuthHandler := partnerauth.NewPartnerAuthHandler(partnerAuthService, s.cfg.TrustProxyHeaders)
	userHandler := user.NewUserHandler(userService)
	partnerHandler := partner.NewPartnerHandler(partnerService)
	partnerBrandsHandler := partnerbrands.NewPartnerBrandHandler(partnerBrandsService)
	cultivarHandler := cultivar.NewCultivarHandler(cultivarService)
	standardHandler := standard.NewStandardHandler(standardService, partnerBrandsService)
	imageHandler := image.NewImageHandler(imageService, s.cfg.ImagePresignExpiry)
	feedbackHandler := feedback.NewFeedbackHandler(feedbackService)

	requireAuth := auth.RequireAuth(userGenericAuth, userauth.AuthCookieName, partnerauth.AuthCookieName)
	// staffOnly/brandOnly must resolve claims from their own cookie only. Cookies
	// are scoped to the API host, not the frontend origin, so a browser holding
	// both a staff (admin/) and brand (app/) session against the same API would
	// otherwise always resolve to whichever cookie requireAuth checks first,
	// tripping RequireSubjectType below with a 403 for the other, still-valid
	// session.
	requireStaffAuth := auth.RequireAuth(userGenericAuth, userauth.AuthCookieName)
	requireBrandAuth := auth.RequireAuth(partnerGenericAuth, partnerauth.AuthCookieName)
	requireStaff := auth.RequireSubjectType(userauth.SubjectType)
	requireBrand := auth.RequireSubjectType(partnerauth.SubjectType)
	csrfProtect := auth.CSRFProtect(s.cfg.AllowedOrigins)
	cors := auth.CorsMiddleware(s.cfg.AllowedOrigins)

	// CSRF check runs before auth: cheap Origin check first.
	//
	// `protected` allows any authenticated subject (staff or partner-brand
	// session) — used only for the handful of routes the customer app's
	// brand session actually needs (SSE, read-only cultivar/partner/image
	// lookups). `staffOnly`/`brandOnly` additionally require the token's
	// subject_type to match: both auth systems sign with the same JWT
	// secret, so without this a brand session (obtainable with a guessed
	// 4-digit code) could otherwise call any admin-only route. Session ops
	// (/auth/me, /auth/logout, /auth/brand/logout) are also subject-scoped
	// rather than `protected`: dev deploys of app/ and admin/ share one API
	// host, so a leftover brand cookie in the browser must not let the
	// admin app authenticate as, or silently no-op-logout, a brand session
	// (and vice versa) — see handleSessionLogout, which only clears the
	// cookie pair matching its own subject type.
	requireActivePartner := auth.RequireActivePartner(s.queries)

	protected := func(h http.HandlerFunc) http.Handler {
		return csrfProtect(requireAuth(requireActivePartner(h)))
	}
	staffOnly := func(h http.HandlerFunc) http.Handler { return csrfProtect(requireStaffAuth(requireStaff(h))) }
	brandOnly := func(h http.HandlerFunc) http.Handler {
		return csrfProtect(requireBrandAuth(requireBrand(requireActivePartner(h))))
	}
	// Sign-out must stay reachable for a deactivated brand, or its refresh token
	// is never revoked and the user can't clear their own session.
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

	// Session Refresh (one endpoint per auth system — each reads only its
	// own refresh cookie, so it can't be confused by the other system's
	// cookie sitting in the same browser)
	s.router.HandleFunc("POST "+api+"/auth/refresh", s.handleSessionRefresh(userGenericAuth, userauth.RefreshCookieName, userauth.AuthCookieName, nil))
	s.router.HandleFunc("POST "+api+"/auth/brand/refresh", s.handleSessionRefresh(partnerGenericAuth, partnerauth.RefreshCookieName, partnerauth.AuthCookieName, func(ctx context.Context, subjectID string) error {
		brandID, err := uuid.Parse(subjectID)
		if err != nil {
			return myerrors.ErrInvalidTokenClaims
		}
		active, err := s.queries.GetPartnerActiveByBrandID(ctx, brandID)
		if err != nil || !active {
			return myerrors.ErrPartnerInactive
		}
		return nil
	}))

	handle("POST "+api+"/auth/logout", staffOnly(s.handleSessionLogout(userGenericAuth, userauth.RefreshCookieName, userauth.AuthCookieName)))
	handle("POST "+api+"/auth/brand/logout", brandOnlyNoActiveCheck(s.handleSessionLogout(partnerGenericAuth, partnerauth.RefreshCookieName, partnerauth.AuthCookieName)))
	handle("GET  "+api+"/auth/me", staffOnly(s.handleSessionMe))
	handle("GET  "+api+"/auth/brand/me", brandOnly(s.handleSessionMe))

	handle("GET  "+api+"/events", protected(eventHandler.ServeEvents))

	// Feedback (any authenticated subject, incl. brand sessions in the
	// customer app; no SSE broadcast — only the submitter cares)
	handle("POST "+api+"/feedback", protected(feedbackHandler.CreateFeedback))

	// Cultivars (read: any authenticated subject, incl. brand sessions in
	// the customer app; writes: staff only)
	handle("GET    "+api+"/cultivars", protected(cultivarHandler.ListCultivars))
	handle("GET    "+api+"/cultivars/species", protected(cultivarHandler.ListSpecies))
	handle("GET    "+api+"/cultivars/detailed", protected(cultivarHandler.ListCultivarsWithDetails))
	handle("GET    "+api+"/cultivars/{id}", protected(cultivarHandler.GetCultivarByID))
	handle("GET    "+api+"/cultivars/{id}/detailed", protected(cultivarHandler.GetCultivarWithDetailsByID))
	handle("POST   "+api+"/cultivars", staffOnly(cultivarHandler.CreateCultivar))
	handle("PATCH  "+api+"/cultivars/{id}", staffOnly(cultivarHandler.UpdateCultivar))
	handle("DELETE "+api+"/cultivars/{id}", staffOnly(cultivarHandler.DeleteCultivar))

	// Cultivar Details (Managed by unified cultivarHandler)
	handle("GET    "+api+"/cultivars/{id}/details", protected(cultivarHandler.GetCultivarDetailsByCultivarID))
	handle("POST   "+api+"/cultivars/{id}/details", staffOnly(cultivarHandler.CreateCultivarDetails))
	handle("PATCH  "+api+"/cultivars/{id}/details", staffOnly(cultivarHandler.UpdateCultivarDetails))
	handle("DELETE "+api+"/cultivars/{id}/details", staffOnly(cultivarHandler.DeleteCultivarDetails))

	// Partners (read: any authenticated subject; writes: staff only)
	handle("GET    "+api+"/partners", protected(partnerHandler.ListPartners))
	handle("GET    "+api+"/partners/{id}", protected(partnerHandler.GetPartnerByID))
	handle("POST   "+api+"/partners", staffOnly(partnerHandler.CreatePartner))
	handle("PATCH  "+api+"/partners/{id}", staffOnly(partnerHandler.UpdatePartner))
	handle("DELETE "+api+"/partners/{id}", staffOnly(partnerHandler.DeletePartner))

	// Partner Brands Operations (admin-only management; a brand session
	// must never be able to list/edit sibling brands or codes)
	handle("GET    "+api+"/partnerbrands", staffOnly(partnerBrandsHandler.ListAllPartnerBrands))
	handle("GET    "+api+"/partners/{id}/brands", staffOnly(partnerBrandsHandler.ListPartnerBrandsByPartnerID))
	handle("POST   "+api+"/partners/{id}/brands", staffOnly(partnerBrandsHandler.CreatePartnerBrand))
	handle("GET    "+api+"/partnerbrands/code/suggest", staffOnly(partnerBrandsHandler.SuggestPartnerBrandCode))
	handle("GET    "+api+"/partnerbrands/default-brs-brand", staffOnly(partnerBrandsHandler.GetDefaultBrsBrandInfo))
	handle("GET    "+api+"/partnerbrands/{id}", staffOnly(partnerBrandsHandler.GetPartnerBrandByID))
	handle("PATCH  "+api+"/partnerbrands/{id}", staffOnly(partnerBrandsHandler.UpdatePartnerBrand))
	handle("DELETE "+api+"/partnerbrands/{id}", staffOnly(partnerBrandsHandler.DeletePartnerBrand))
	handle("GET    "+api+"/partnerbrands/{id}/login-analytics", staffOnly(partnerBrandsHandler.GetLoginAnalyticsBreakdown))

	// BRS watermark resolution (brand-scoped: the brand comes from the
	// session, not a path parameter, so a brand can only ever resolve its
	// own report's watermark)
	handle("GET    "+api+"/brs-brand", brandOnly(partnerBrandsHandler.GetBrsBrand))

	// Standards (staff-managed, per partner brand)
	handle("GET    "+api+"/partner-brands/{id}/standards", staffOnly(standardHandler.ListForBrand))
	handle("POST   "+api+"/partner-brands/{id}/standards", staffOnly(standardHandler.Create))
	// Cross-brand listing for the admin create-dialog's copy/share source
	// picker. Two path segments vs. three for the {id} route above, so
	// net/http's ServeMux (which prefers the more specific literal segment
	// and never confuses patterns of different lengths) can't conflate this
	// with a brand id literally named "standards".
	handle("GET    "+api+"/partner-brands/standards", staffOnly(standardHandler.ListAll))
	handle("PATCH  "+api+"/standards/{id}", staffOnly(standardHandler.Update))
	handle("DELETE "+api+"/standards/{id}", staffOnly(standardHandler.Delete))
	handle("GET    "+api+"/standards/{id}/pms", staffOnly(standardHandler.ListPms))
	handle("PUT    "+api+"/standards/{id}/pms/{cultivarId}", staffOnly(standardHandler.SetPms))
	handle("DELETE "+api+"/standards/{id}/pms/{cultivarId}", staffOnly(standardHandler.ClearPms))

	// Standards for the logged-in brand session (customer app): the brand
	// comes from the session, not a path parameter, so a brand can only
	// ever see its own standards.
	handle("GET    "+api+"/standards", brandOnly(standardHandler.ListForSession))
	handle("GET    "+api+"/standards/brs", brandOnly(standardHandler.ListBrsForSession))

	// User Management Operations (admin-only; ListUsers doubles as an email
	// lookup and would otherwise let a brand session enumerate staff emails)
	handle("GET    "+api+"/users", staffOnly(userHandler.ListUsers))
	handle("POST   "+api+"/users", staffOnly(userHandler.CreateUser))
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

		accessToken, refreshToken, err := genericAuth.RefreshAccessToken(r.Context(), cookie.Value)
		if err != nil {
			helpers.WriteError(w, http.StatusUnauthorized, errors.New("invalid or expired session"))
			return
		}

		if checkSubject != nil {
			claims, cerr := genericAuth.ValidateAccessToken(accessToken)
			if cerr != nil {
				helpers.WriteError(w, http.StatusUnauthorized, myerrors.ErrInvalidToken)
				return
			}
			if err := checkSubject(r.Context(), claims.SubjectID); err != nil {
				// cookie.Value's row is already gone by this point (RefreshAccessToken
				// deletes-then-mints), so a single-token revoke would be a no-op against
				// it — it's newRefreshToken, minted just above, that's still live. Revoke
				// every token for this subject, not just that one: deactivating a partner
				// must end its access on every device, not just whichever one happened to
				// hit this endpoint first.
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
		dbBrand, err := s.queries.GetPartnerBrandByID(r.Context(), uid)
		if err != nil {
			helpers.WriteError(w, http.StatusNotFound, errors.New("partner brand profile not found"))
			return
		}
		helpers.WriteJSON(
			w,
			http.StatusOK,
			partnerauth.ToAuthBrandResponse(
				partnerauth.FromGetPartnerBrandByIDRowToAuthBrandModel(dbBrand),
			),
		)
		return
	}

	dbUser, err := s.queries.GetUserByID(r.Context(), uid)
	if err != nil {
		helpers.WriteError(w, http.StatusNotFound, errors.New("user profile not found"))
		return
	}

	// is_superuser comes straight off the row: it's a plain column now, not
	// a singleton looked up separately, so there's no staleness risk to
	// reason about here the way the old owner_id join had.
	helpers.WriteJSON(
		w,
		http.StatusOK,
		userauth.ToAuthUserResponse(
			userauth.FromGetUserByIDRowToAuthUserModel(dbUser),
		),
	)
}

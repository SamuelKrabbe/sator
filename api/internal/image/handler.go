package image

import (
	"net/http"
	"time"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/helpers"
	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
)

type ImageHandler struct {
	s             *ImageService
	presignExpiry time.Duration
}

func NewImageHandler(s *ImageService, presignExpiry time.Duration) *ImageHandler {
	return &ImageHandler{s: s, presignExpiry: presignExpiry}
}

func (h *ImageHandler) PresignDownloadURL(w http.ResponseWriter, r *http.Request) {
	id, err := helpers.ParseUUID(r)
	if err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}

	viewer, err := ViewerFromContext(r.Context())
	if err != nil {
		helpers.WriteError(w, http.StatusUnauthorized, err)
		return
	}

	url, expiresAt, err := h.s.PresignDownloadURL(r.Context(), viewer, id, h.presignExpiry)
	if err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}

	helpers.WriteJSON(w, http.StatusOK, ImageURLResponse{
		URL:       url,
		ExpiresAt: expiresAt.Format(time.RFC3339),
	})
}

func (h *ImageHandler) BatchPresignDownloadURLs(w http.ResponseWriter, r *http.Request) {
	var req BatchImageURLRequest
	if err := helpers.ParseJSON(r, &req); err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}

	viewer, err := ViewerFromContext(r.Context())
	if err != nil {
		helpers.WriteError(w, http.StatusUnauthorized, err)
		return
	}

	results := h.s.PresignDownloadURLs(r.Context(), viewer, req.IDs, h.presignExpiry)

	resp := make(map[string]ImageURLResponse, len(results))
	for id, result := range results {
		resp[id.String()] = ImageURLResponse{
			URL:       result.URL,
			ExpiresAt: result.ExpiresAt.Format(time.RFC3339),
		}
	}

	helpers.WriteJSON(w, http.StatusOK, resp)
}

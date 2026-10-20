package pastocerto

import (
	"context"
	"log"
	"net/http"
	"time"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/helpers"
	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
)

type pageReader interface {
	Read(ctx context.Context, pageURL string) ([]Pair, error)
}

type Handler struct {
	reader pageReader
}

func NewHandler(reader pageReader) *Handler {
	return &Handler{reader: reader}
}

type readRequest struct {
	URL string `json:"url"`
}

// Read answers what one page says; it saves nothing, and staff confirm in the form.
func (h *Handler) Read(w http.ResponseWriter, r *http.Request) {
	var req readRequest
	if err := helpers.ParseJSON(r, &req); err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}
	pageURL, ok := AllowedURL(req.URL)
	if !ok {
		helpers.WriteError(w, http.StatusBadRequest, myerrors.ErrPastoCertoURLInvalid)
		return
	}

	// The server's write timeout suits every other route; this one waits on a browser.
	if err := http.NewResponseController(w).SetWriteDeadline(time.Now().Add(readerTimeout + 5*time.Second)); err != nil {
		log.Printf("pasto certo read: extending the write deadline: %v", err)
	}

	pairs, err := h.reader.Read(r.Context(), pageURL)
	if err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}
	result, err := Map(pageURL, pairs)
	if err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}
	helpers.WriteJSON(w, http.StatusOK, result)
}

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

// Read responde o que uma página diz; não salva nada, e o staff confirma no formulário.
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

	// O write timeout do servidor serve para as outras rotas; esta espera um navegador.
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

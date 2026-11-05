package standard

import (
	"context"
	"net/http"

	genericauth "github.com/SamuelKrabbe/calculadora-spv/back/internal/auth"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/helpers"
	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
	"github.com/google/uuid"
)

// SessionBrandResolver é declarado aqui para este pacote não importar brand.
type SessionBrandResolver interface {
	ResolveSessionBrandID(ctx context.Context, partnerBrandID uuid.UUID) (uuid.UUID, error)
	ResolveBrsBrandIDForSession(ctx context.Context, partnerBrandID uuid.UUID) (uuid.UUID, error)
}

type StandardHandler struct {
	service *StandardService
	brands  SessionBrandResolver
}

func NewStandardHandler(service *StandardService, brands SessionBrandResolver) *StandardHandler {
	return &StandardHandler{service: service, brands: brands}
}

// Um corpo sem "source" decodifica para "", que validateCreateSource não trata — sem
// correção, todo create simples é rejeitado.
func defaultSourceMode(raw string) SourceMode {
	if raw == "" {
		return SourceEmpty
	}
	return SourceMode(raw)
}

// helpers.ParseUUID só lê "id"; as rotas de pms também levam "cultivarId".
func cultivarIDFromPath(r *http.Request) (uuid.UUID, error) {
	idStr := r.PathValue("cultivarId")
	if idStr == "" {
		return uuid.UUID{}, myerrors.ErrIDRequired
	}
	parsed, err := uuid.Parse(idStr)
	if err != nil {
		return uuid.UUID{}, myerrors.ErrInvalidID
	}
	return parsed, nil
}

func (h *StandardHandler) ListForBrand(w http.ResponseWriter, r *http.Request) {
	brandID, err := helpers.ParseUUID(r)
	if err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}

	standards, err := h.service.ListStandardsForBrand(r.Context(), brandID)
	if err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}

	response := make([]StandardResponse, len(standards))
	for i, st := range standards {
		response[i] = ToStandardResponse(st)
	}
	helpers.WriteJSON(w, http.StatusOK, response)
}

func (h *StandardHandler) Create(w http.ResponseWriter, r *http.Request) {
	actorID, err := genericauth.GetSubjectIDFromContext(r.Context())
	if err != nil {
		helpers.WriteError(w, http.StatusUnauthorized, err)
		return
	}

	brandID, err := helpers.ParseUUID(r)
	if err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}

	var req CreateStandardRequest
	if err := helpers.ParseJSON(r, &req); err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}

	created, err := h.service.CreateStandard(
		r.Context(),
		brandID,
		req.Name,
		defaultSourceMode(req.Source),
		req.FromStandardID,
		actorID,
	)
	if err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}

	// source=share aponta para um conjunto já compartilhado, então SharedWith não é vazio aqui.
	shared, err := h.service.ListSharingBrandsForStandard(r.Context(), created.PmsSetID, created.ID)
	if err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}

	helpers.WriteJSON(w, http.StatusCreated, ToStandardResponse(StandardWithSharingModel{StandardModel: created, SharedWith: shared}))
}

func (h *StandardHandler) Update(w http.ResponseWriter, r *http.Request) {
	actorID, err := genericauth.GetSubjectIDFromContext(r.Context())
	if err != nil {
		helpers.WriteError(w, http.StatusUnauthorized, err)
		return
	}

	standardID, err := helpers.ParseUUID(r)
	if err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}

	var req UpdateStandardRequest
	if err := helpers.ParseJSON(r, &req); err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}

	detach := req.Detach != nil && *req.Detach

	updated, err := h.service.UpdateStandard(r.Context(), standardID, req.Name, detach, actorID)
	if err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}

	// Um rename ou um detach sem efeito mantém o compartilhamento, então SharedWith não é vazio.
	shared, err := h.service.ListSharingBrandsForStandard(r.Context(), updated.PmsSetID, updated.ID)
	if err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}

	helpers.WriteJSON(w, http.StatusOK, ToStandardResponse(StandardWithSharingModel{StandardModel: updated, SharedWith: shared}))
}

func (h *StandardHandler) Delete(w http.ResponseWriter, r *http.Request) {
	actorID, err := genericauth.GetSubjectIDFromContext(r.Context())
	if err != nil {
		helpers.WriteError(w, http.StatusUnauthorized, err)
		return
	}

	standardID, err := helpers.ParseUUID(r)
	if err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}

	if err := h.service.DeleteStandard(r.Context(), standardID, actorID); err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (h *StandardHandler) ListPms(w http.ResponseWriter, r *http.Request) {
	standardID, err := helpers.ParseUUID(r)
	if err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}

	values, err := h.service.ListPmsValues(r.Context(), standardID)
	if err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}

	helpers.WriteJSON(w, http.StatusOK, ToPmsValueResponses(values))
}

func (h *StandardHandler) SetPms(w http.ResponseWriter, r *http.Request) {
	actorID, err := genericauth.GetSubjectIDFromContext(r.Context())
	if err != nil {
		helpers.WriteError(w, http.StatusUnauthorized, err)
		return
	}

	standardID, err := helpers.ParseUUID(r)
	if err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}

	cultivarID, err := cultivarIDFromPath(r)
	if err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}

	var req SetPmsRequest
	if err := helpers.ParseJSON(r, &req); err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}

	if err := h.service.SetPmsValue(r.Context(), standardID, cultivarID, req.Pms, actorID); err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (h *StandardHandler) ClearPms(w http.ResponseWriter, r *http.Request) {
	actorID, err := genericauth.GetSubjectIDFromContext(r.Context())
	if err != nil {
		helpers.WriteError(w, http.StatusUnauthorized, err)
		return
	}

	standardID, err := helpers.ParseUUID(r)
	if err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}

	cultivarID, err := cultivarIDFromPath(r)
	if err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}

	if err := h.service.ClearPmsValue(r.Context(), standardID, cultivarID, actorID); err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// ListAll alimenta o seletor de origem entre marcas do diálogo de criação do admin. Só staff.
func (h *StandardHandler) ListAll(w http.ResponseWriter, r *http.Request) {
	standards, err := h.service.ListAllStandards(r.Context())
	if err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}

	helpers.WriteJSON(w, http.StatusOK, ToStandardWithBrandResponses(standards))
}

func (h *StandardHandler) ListForSession(w http.ResponseWriter, r *http.Request) {
	// A marca vem da sessão, nunca da URL, ou um id adivinhado lê os padrões de outra
	// marca.
	partnerBrandID, err := genericauth.GetSubjectIDFromContext(r.Context())
	if err != nil {
		helpers.WriteError(w, http.StatusUnauthorized, err)
		return
	}
	brandID, err := h.brands.ResolveSessionBrandID(r.Context(), partnerBrandID)
	if err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}

	standards, err := h.service.ListStandardsWithPmsForBrand(r.Context(), brandID)
	if err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}

	helpers.WriteJSON(w, http.StatusOK, ToStandardWithPmsResponses(standards))
}

// ListBrsForSession usa a mesma resolução da marca d'água do relatório, para padrões e logo
// nunca discordarem sobre qual marca carrega a cultivar.
func (h *StandardHandler) ListBrsForSession(w http.ResponseWriter, r *http.Request) {
	brandID, err := genericauth.GetSubjectIDFromContext(r.Context())
	if err != nil {
		helpers.WriteError(w, http.StatusUnauthorized, err)
		return
	}

	resolvedID, err := h.brands.ResolveBrsBrandIDForSession(r.Context(), brandID)
	if err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}

	standards, err := h.service.ListStandardsWithPmsForBrand(r.Context(), resolvedID)
	if err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}

	helpers.WriteJSON(w, http.StatusOK, ToStandardWithPmsResponses(standards))
}

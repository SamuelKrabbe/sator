package sse

import (
	"cmp"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"slices"
	"strconv"
	"sync"
	"time"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	partnerauth "github.com/SamuelKrabbe/calculadora-spv/back/internal/partner_brands/auth"
	"github.com/google/uuid"
)

// O que uma sessão de marca pode observar. Eventos só levam ids, então são apenas sinais
// para rebuscar dados que a sessão já pode ler.
var brandVisibleEntities = map[string]bool{
	"cultivars":        true,
	"cultivar_details": true,
	"partners":         true,
	"brand_standards":  true,
	"footer_entries":   true,
}

// O subject id é o que faz um revoke atingir exatamente uma marca, e não toda sessão de
// marca do servidor.
type client struct {
	events chan sqlc.Event
	// Leva o motivo, que app/ mostra na tela de login.
	revoked chan string
	// Capacidade 1 pelo mesmo motivo de revoked: um sinal na fila já diz tudo o que um
	// segundo diria.
	refresh     chan struct{}
	subjectType string
	subjectID   string
}

type EventService struct {
	clients          map[*client]struct{}
	clientsSemaphore sync.Mutex
	q                sqlc.Querier
	shutdownCtx      context.Context
}

func NewEventService(q sqlc.Querier, shutdownCtx context.Context) *EventService {
	return &EventService{
		clients:     make(map[*client]struct{}),
		q:           q,
		shutdownCtx: shutdownCtx,
	}
}

func (s *EventService) RegisterClient(
	w http.ResponseWriter,
	r *http.Request,
	lastEventID string,
	subjectType string,
	subjectID string,
) {
	w.Header().Set("Content-Type", "text/event-stream; charset=utf-8")
	w.Header().Set("Cache-Control", "no-cache")
	w.Header().Set("Connection", "keep-alive")

	flusher, ok := w.(http.Flusher)
	if !ok {
		http.Error(w, "streaming unsupported", http.StatusInternalServerError)
		return
	}

	c := &client{
		events: make(chan sqlc.Event, 50),
		// Capacidade 1: um segundo revoke para uma sessão já mandada embora não acrescenta
		// nada e não pode bloquear quem chama.
		revoked:     make(chan string, 1),
		refresh:     make(chan struct{}, 1),
		subjectType: subjectType,
		subjectID:   subjectID,
	}

	s.clientsSemaphore.Lock()
	s.clients[c] = struct{}{}
	s.clientsSemaphore.Unlock()

	// Nunca fechado: Broadcast envia para um snapshot, então um envio pode chegar depois do
	// fim do stream, e enviar num canal fechado derruba o servidor inteiro com panic.
	defer func() {
		s.clientsSemaphore.Lock()
		delete(s.clients, c)
		s.clientsSemaphore.Unlock()
	}()

	ctx := r.Context()
	var lastSentID int64

	if lastEventID != "" {
		if id, err := strconv.ParseInt(lastEventID, 10, 64); err == nil {
			lastSentID = id
			lastSentID = s.replayMissedEvents(w, flusher, ctx, lastSentID, subjectType)
		}
	}

	heartbeat := time.NewTicker(30 * time.Second)
	defer heartbeat.Stop()

	for {
		select {
		case <-s.shutdownCtx.Done():
			return
		case <-ctx.Done():
			return
		case <-heartbeat.C:
			fmt.Fprintf(w, ": heartbeat\n\n")
			flusher.Flush()
		case reason := <-c.revoked:
			// Sem número e nunca persistido: é um frame de controle da sessão ao vivo, não uma
			// mudança que dê para recuperar depois.
			writeRevokeFrame(w, reason)
			flusher.Flush()
			return
		case <-c.refresh:
			// Sem número como o frame de revoke, mas o stream continua aberto: só manda a sessão
			// rebuscar a própria marca e os padrões dela.
			fmt.Fprintf(w, "event: session_refresh\ndata: {}\n\n")
			flusher.Flush()
		case e := <-c.events:
			// Pula o que a consulta de catch-up acima já enviou.
			if lastSentID > 0 && e.ID <= lastSentID {
				continue
			}

			if !isVisibleTo(subjectType, e.Entity) {
				continue
			}

			if err := writeEvent(w, e, subjectType); err != nil {
				continue
			}
			flusher.Flush()

			if e.ID > lastSentID {
				lastSentID = e.ID
			}
		}
	}
}

// Staff vê tudo; uma sessão de marca se obtém adivinhando um código de 4 dígitos, então
// nunca observa atividade de usuários ou de gestão de marcas.
func isVisibleTo(subjectType, entity string) bool {
	if subjectType == partnerauth.SubjectType {
		return brandVisibleEntities[entity]
	}
	return true
}

func (s *EventService) Broadcast(e sqlc.Event) {
	deliver(s.snapshotClients(), e)
}

func deliver(clients []*client, e sqlc.Event) {
	for _, c := range clients {
		if !isVisibleTo(c.subjectType, e.Entity) {
			continue
		}
		select {
		case c.events <- e:
		default:
			// Descarta em vez de bloquear: um cliente travado não pode travar o servidor.
		}
	}
}

func writeRevokeFrame(w io.Writer, reason string) {
	data, _ := json.Marshal(struct {
		Reason string `json:"reason"`
	}{reason})
	fmt.Fprintf(w, "event: session_revoked\ndata: %s\n\n", data)
}

// RevokeSessions encerra os streams ao vivo de um subject com o código que a próxima requisição
// receberia; uma sessão offline não ouve nada e é barrada quando essa requisição falha.
func (s *EventService) RevokeSessions(subjectType, subjectID, reason string) {
	for _, c := range s.snapshotClients() {
		if c.subjectType != subjectType || c.subjectID != subjectID {
			continue
		}
		select {
		case c.revoked <- reason:
		default:
		}
	}
}

// RefreshSessions manda os streams ao vivo de um subject rebuscarem os dados da sessão. Usado
// quando a linha da marca muda — licença, nome, logo novo.
func (s *EventService) RefreshSessions(subjectType, subjectID string) {
	for _, c := range s.snapshotClients() {
		if c.subjectType != subjectType || c.subjectID != subjectID {
			continue
		}
		select {
		case c.refresh <- struct{}{}:
		default:
		}
	}
}

// RefreshAllSessions existe porque a marca BRS padrão é o fallback de toda marca que não vende
// BRS: movê-la invalida dados de todas, não só da marca editada.
func (s *EventService) RefreshAllSessions(subjectType string) {
	for _, c := range s.snapshotClients() {
		if c.subjectType != subjectType {
			continue
		}
		select {
		case c.refresh <- struct{}{}:
		default:
		}
	}
}

func (s *EventService) snapshotClients() []*client {
	s.clientsSemaphore.Lock()
	defer s.clientsSemaphore.Unlock()

	clients := make([]*client, 0, len(s.clients))
	for c := range s.clients {
		clients = append(clients, c)
	}
	return clients
}

func (s *EventService) replayMissedEvents(
	w http.ResponseWriter,
	flusher http.Flusher,
	ctx context.Context,
	sinceID int64,
	subjectType string,
) int64 {
	// Eventos não têm payload, então o mais novo por entidade diz tudo o que um backlog diria.
	events, err := s.q.ListLatestEventPerEntitySinceID(ctx, sinceID)
	if err != nil {
		return sinceID
	}
	slices.SortFunc(events, func(a, b sqlc.Event) int { return cmp.Compare(a.ID, b.ID) })

	highestID := sinceID
	for _, e := range events {
		if ctx.Err() != nil {
			return highestID
		}
		if e.ID > highestID {
			highestID = e.ID
		}
		if !isVisibleTo(subjectType, e.Entity) {
			continue
		}
		if err := writeEvent(w, e, subjectType); err == nil {
			flusher.Flush()
		}
	}
	return highestID
}

func writeEvent(w io.Writer, e sqlc.Event, subjectType string) error {
	// Uma sessão de marca está a um código adivinhado, e quem do staff mudou algo não faz
	// parte do sinal de rebusca.
	if subjectType == partnerauth.SubjectType {
		e.CreatedBy = uuid.Nil
	}
	data, err := json.Marshal(e)
	if err != nil {
		return err
	}
	_, err = fmt.Fprintf(w, "id: %d\ndata: %s\n\n", e.ID, data)
	return err
}

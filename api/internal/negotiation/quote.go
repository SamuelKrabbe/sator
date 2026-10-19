package negotiation

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"sort"

	"github.com/google/uuid"
)

type quoteItem struct {
	Position int16    `json:"position"`
	AreaHa   *float64 `json:"area_ha"`
	Form     any      `json:"form"`
}

type quoteContent struct {
	PartnerBrandID uuid.UUID   `json:"partner_brand_id"`
	Kind           string      `json:"kind"`
	Currency       string      `json:"currency"`
	Items          []quoteItem `json:"items"`
}

// Sends of one quote share this key: a summary, its PDF and a resend from history differ only in
// client, format and time, none of which is hashed. Decoding into any and re-encoding sorts map
// keys, so the key ignores the app's field order.
func quoteKey(partnerBrandID uuid.UUID, req CreateNegotiationRequest) (string, error) {
	items := make([]quoteItem, len(req.Items))
	for i, it := range req.Items {
		var calc any
		if err := json.Unmarshal(it.Calculation, &calc); err != nil {
			return "", fmt.Errorf("decoding calculation %d: %w", it.Position, err)
		}
		form := calc
		if m, ok := calc.(map[string]any); ok {
			if f, ok := m["form"]; ok {
				form = f
			}
		}
		items[i] = quoteItem{Position: it.Position, AreaHa: it.AreaHa, Form: form}
	}
	sort.Slice(items, func(a, b int) bool { return items[a].Position < items[b].Position })

	raw, err := json.Marshal(quoteContent{
		PartnerBrandID: partnerBrandID, Kind: req.Kind, Currency: req.Currency, Items: items,
	})
	if err != nil {
		return "", fmt.Errorf("encoding quote: %w", err)
	}
	sum := sha256.Sum256(raw)
	return hex.EncodeToString(sum[:]), nil
}

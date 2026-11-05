package helpers

import (
	"net/http"
	"net/url"
)

// MaxMultipartBodyBytes limita uploads para um logo grande demais não esgotar a memória do servidor.
const MaxMultipartBodyBytes = 10 << 20 // 10MB

// ParseMultipartForm limita e analisa o corpo; todo endpoint de logo/avatar segue o mesmo padrão.
func ParseMultipartForm(w http.ResponseWriter, r *http.Request) error {
	r.Body = http.MaxBytesReader(w, r.Body, MaxMultipartBodyBytes)
	return r.ParseMultipartForm(MaxMultipartBodyBytes)
}

// ClearableFormValue: enviado vazio limpa a coluna; ausente a deixa como está. Quem
// chama decide o que a string vazia significa.
func ClearableFormValue(form url.Values, key string) *string {
	if _, ok := form[key]; !ok {
		return nil
	}
	val := form.Get(key)
	return &val
}

package translation

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/url"
	"strings"
	"time"
)

// Key tier decides the host: ":fx" keys only reach api-free, paid keys only api.
// Crossed, DeepL returns 403 — this default only covers a missing env var.
const defaultBaseURL = "https://api-free.deepl.com"

type DeepLClient struct {
	apiKey     string
	httpClient *http.Client
	baseURL    string
}

func NewDeepLClient(apiKey, baseURL string, timeout time.Duration) *DeepLClient {
	if baseURL == "" {
		baseURL = defaultBaseURL
	}
	return &DeepLClient{
		apiKey:     apiKey,
		httpClient: &http.Client{Timeout: timeout},
		baseURL:    baseURL,
	}
}

// A bare PT target is European Portuguese; this project is pt-BR throughout.
// Detection still returns generic codes, hence the separate deepLSource.
func deepLTarget(l Lang) string {
	switch l {
	case LangEN:
		return "EN-US"
	case LangES:
		return "ES"
	default:
		return "PT-BR"
	}
}

// Codes with no column here pass through; Localize parks them under PT.
func deepLSource(code string) Lang {
	switch {
	case strings.HasPrefix(code, "PT"):
		return LangPT
	case strings.HasPrefix(code, "EN"):
		return LangEN
	case strings.HasPrefix(code, "ES"):
		return LangES
	default:
		return Lang(strings.ToLower(code))
	}
}

type deepLResponse struct {
	Translations []struct {
		DetectedSourceLanguage string `json:"detected_source_language"`
		Text                   string `json:"text"`
	} `json:"translations"`
}

func (c *DeepLClient) Translate(ctx context.Context, text string, target Lang) (string, Lang, error) {
	form := url.Values{
		"text":        {text},
		"target_lang": {deepLTarget(target)},
	}

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, c.baseURL+"/v2/translate", bytes.NewReader([]byte(form.Encode())))
	if err != nil {
		return "", "", fmt.Errorf("build deepl request: %w", err)
	}
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	req.Header.Set("Authorization", "DeepL-Auth-Key "+c.apiKey)

	resp, err := c.httpClient.Do(req)
	if err != nil {
		return "", "", fmt.Errorf("deepl request: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode >= 300 {
		var errBody bytes.Buffer
		errBody.ReadFrom(resp.Body)
		return "", "", fmt.Errorf("deepl translate failed (%d): %s", resp.StatusCode, errBody.String())
	}

	var parsed deepLResponse
	if err := json.NewDecoder(resp.Body).Decode(&parsed); err != nil {
		return "", "", fmt.Errorf("decode deepl response: %w", err)
	}
	if len(parsed.Translations) == 0 {
		return "", "", fmt.Errorf("deepl response had no translations")
	}

	t := parsed.Translations[0]
	return t.Text, deepLSource(t.DetectedSourceLanguage), nil
}

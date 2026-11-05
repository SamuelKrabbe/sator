package main

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"time"

	"github.com/chromedp/cdproto/cdp"
	"github.com/chromedp/cdproto/fetch"
	"github.com/chromedp/cdproto/network"
	"github.com/chromedp/chromedp"
)

const (
	// Perfil frio mostra página vazia até o site terminar a sincronia do IndexedDB,
	// e só um reload mostra a cultivar depois dela.
	reloadEvery = 8 * time.Second
	pollEvery   = 250 * time.Millisecond
	tabSettle   = 3 * time.Second
)

type chromeReader struct{}

type rawPair struct {
	Label string `json:"label"`
	Value string `json:"value"`
}

// Um window item por aba, na ordem das abas; cada um renderiza no primeiro clique e fica.
const pairsScript = `(i => Array.from(document.querySelectorAll('.v-window-item')[i]?.querySelectorAll('[id^="varitem_"]') ?? []).map(c => ({
	label: (c.querySelector('.text-subtitle-1')?.textContent ?? '').trim(),
	value: (c.querySelector('.subheading')?.textContent ?? '').trim(),
})).filter(p => p.label !== ''))`

// Clique por script, não por ponteiro: o diálogo de pesquisa do site cobre as abas.
const clickTabScript = `(i => { const t = document.querySelectorAll('.v-tab')[i]; if (t) t.click(); return t ? t.innerText.trim() : ''; })`

func (chromeReader) Read(ctx context.Context, pageURL string) ([]Pair, error) {
	// Um proxy por leitura, para que o que a página deixou aberto morra com o navegador.
	proxy := newEgressProxy()
	proxyAddr, err := proxy.start(ctx)
	if err != nil {
		return nil, fmt.Errorf("egress proxy: %w", err)
	}
	defer proxy.close()
	opts := append(chromedp.DefaultExecAllocatorOptions[:],
		chromedp.Flag("lang", "pt-BR"),
		chromedp.Flag("blink-settings", "imagesEnabled=false"),
		// O sandbox exige user namespaces que os contêineres do Railway não têm; este
		// navegador só abre a página da allowlist.
		chromedp.NoSandbox,
	)
	for name, value := range egressFlags(proxyAddr) {
		opts = append(opts, chromedp.Flag(name, value))
	}
	allocCtx, cancelAlloc := chromedp.NewExecAllocator(ctx, opts...)
	defer cancelAlloc()
	tabCtx, cancelTab := chromedp.NewContext(allocCtx)
	defer cancelTab()

	if err := guardRequests(tabCtx); err != nil {
		return nil, fmt.Errorf("guard requests: %w", err)
	}
	if _, err := chromedp.Run(tabCtx, chromedp.Navigate(pageURL)); err != nil {
		return nil, navigateError(err)
	}
	tabs, err := waitForTabs(tabCtx)
	if err != nil {
		return nil, err
	}

	var pairs []Pair
	for i := range tabs {
		name, err := chromedp.Run(tabCtx, chromedp.Evaluate[string](fmt.Sprintf("%s(%d)", clickTabScript, i)))
		if err != nil {
			return nil, fmt.Errorf("open tab %d: %w", i, err)
		}
		got, err := waitForPairs(tabCtx, i)
		if err != nil {
			return nil, fmt.Errorf("read tab %q: %w", name, err)
		}
		for _, p := range got {
			pairs = append(pairs, Pair{Tab: name, Label: p.Label, Value: p.Value})
		}
	}
	return pairs, nil
}

func navigateError(err error) error {
	var loadErr *chromedp.LoadError
	if errors.As(err, &loadErr) && loadErr.ErrorText != "net::ERR_BLOCKED_BY_CLIENT" {
		return fmt.Errorf("%w: navigate: %v", ErrSiteUnreachable, err)
	}
	return fmt.Errorf("navigate: %w", err)
}

// guardRequests pausa as requisições da página, redirects inclusive, e derruba as que
// blockedRequest recusa. Handshakes de WebSocket ele nunca vê; o egressProxy vê.
func guardRequests(ctx context.Context) error {
	paused := chromedp.Events(ctx, fetch.RequestPaused)
	enable := func(ctx context.Context, t *chromedp.Target) (chromedp.Void, error) {
		_, err := cdp.Call(ctx, t, fetch.Enable, fetch.EnableParams{})
		return chromedp.Void{}, err
	}
	if _, err := chromedp.Run(ctx, enable); err != nil {
		return err
	}
	target := chromedp.FromContext(ctx).Target
	go func() {
		for ev, err := range paused {
			if err != nil {
				return
			}
			var callErr error
			if blockedRequest(ev.Request.URL) {
				slog.Warn("blocked request", "url", ev.Request.URL)
				_, callErr = cdp.Call(ctx, target, fetch.FailRequest, fetch.FailRequestParams{
					RequestID: ev.RequestID, ErrorReason: network.ErrorReasonBlockedByClient,
				})
			} else {
				_, callErr = cdp.Call(ctx, target, fetch.ContinueRequest, fetch.ContinueRequestParams{RequestID: ev.RequestID})
			}
			if callErr != nil && ctx.Err() == nil {
				slog.Warn("request interception", "url", ev.Request.URL, "err", callErr)
			}
		}
	}()
	return nil
}

func waitForTabs(ctx context.Context) (int, error) {
	lastLoad := time.Now()
	for {
		n, err := chromedp.Run(ctx, chromedp.Evaluate[int](`document.querySelectorAll('.v-tab').length`))
		if err != nil {
			return 0, fmt.Errorf("%w: %v", ErrPageNotLoaded, err)
		}
		if n > 0 {
			return n, nil
		}
		if time.Since(lastLoad) > reloadEvery {
			if _, err := chromedp.Run(ctx, chromedp.Reload()); err != nil {
				return 0, fmt.Errorf("%w: reload: %v", ErrPageNotLoaded, err)
			}
			lastLoad = time.Now()
		}
		select {
		case <-ctx.Done():
			return 0, fmt.Errorf("%w: %v", ErrPageNotLoaded, ctx.Err())
		case <-time.After(pollEvery):
		}
	}
}

// waitForPairs dá tempo para a aba recém-aberta renderizar; aba sem variáveis para
// esta cultivar volta vazia de verdade.
func waitForPairs(ctx context.Context, tab int) ([]rawPair, error) {
	deadline := time.Now().Add(tabSettle)
	for {
		got, err := chromedp.Run(ctx, chromedp.Evaluate[[]rawPair](fmt.Sprintf("%s(%d)", pairsScript, tab)))
		if err != nil {
			return nil, err
		}
		if len(got) > 0 || time.Now().After(deadline) {
			return got, nil
		}
		select {
		case <-ctx.Done():
			return nil, ctx.Err()
		case <-time.After(pollEvery):
		}
	}
}

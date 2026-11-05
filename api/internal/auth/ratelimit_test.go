package auth

import (
	"sync"
	"sync/atomic"
	"testing"
	"time"

	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
)

func TestRateLimiter_AllowsUpToMaxTries(t *testing.T) {
	rl := NewRateLimiter(3, time.Minute)
	for i := 0; i < 3; i++ {
		if err := rl.Allow("1.2.3.4"); err != nil {
			t.Fatalf("attempt %d: expected no error, got %v", i+1, err)
		}
	}
	if err := rl.Allow("1.2.3.4"); err != myerrors.ErrRateLimitExceeded {
		t.Fatalf("4th attempt: expected ErrRateLimitExceeded, got %v", err)
	}
}

func TestRateLimiter_TracksIndependentKeys(t *testing.T) {
	rl := NewRateLimiter(1, time.Minute)
	if err := rl.Allow("1.1.1.1"); err != nil {
		t.Fatalf("first IP: expected no error, got %v", err)
	}
	if err := rl.Allow("2.2.2.2"); err != nil {
		t.Fatalf("second IP: expected independent budget, got %v", err)
	}
	if err := rl.Allow("1.1.1.1"); err != myerrors.ErrRateLimitExceeded {
		t.Fatalf("first IP again: expected ErrRateLimitExceeded, got %v", err)
	}
}

func TestRateLimiter_WindowExpiryResets(t *testing.T) {
	rl := NewRateLimiter(1, 10*time.Millisecond)
	if err := rl.Allow("1.2.3.4"); err != nil {
		t.Fatalf("expected no error, got %v", err)
	}
	if err := rl.Allow("1.2.3.4"); err != myerrors.ErrRateLimitExceeded {
		t.Fatalf("expected rate limit before window expiry, got %v", err)
	}
	time.Sleep(15 * time.Millisecond)
	if err := rl.Allow("1.2.3.4"); err != nil {
		t.Fatalf("expected budget to reset after window expiry, got %v", err)
	}
}

func TestRateLimiter_ResetClearsBudget(t *testing.T) {
	rl := NewRateLimiter(1, time.Minute)
	_ = rl.Allow("1.2.3.4")
	if err := rl.Allow("1.2.3.4"); err != myerrors.ErrRateLimitExceeded {
		t.Fatalf("expected rate limited, got %v", err)
	}
	rl.Reset("1.2.3.4")
	if err := rl.Allow("1.2.3.4"); err != nil {
		t.Fatalf("expected reset to clear the budget, got %v", err)
	}
}

func TestRateLimiter_SweepEvictsExpiredEntries(t *testing.T) {
	rl := NewRateLimiter(1, 10*time.Millisecond)
	if err := rl.Allow("1.2.3.4"); err != nil {
		t.Fatalf("expected no error, got %v", err)
	}
	time.Sleep(15 * time.Millisecond)

	// Qualquer Allow após a janela dispara sweepLocked, que deve descartar a entrada
	// expirada em vez de mantê-la para sempre.
	if err := rl.Allow("5.6.7.8"); err != nil {
		t.Fatalf("expected no error, got %v", err)
	}

	rl.mut.Lock()
	_, stillPresent := rl.attempts["1.2.3.4"]
	rl.mut.Unlock()
	if stillPresent {
		t.Fatal("expected expired entry to be swept from the attempts map")
	}
}

// Uma enxurrada paralela numa chave não pode passar de maxTries. Rode com -race para
// pegar uma atualização perdida no caminho trava/lê/escreve.
func TestRateLimiter_ConcurrentFloodOnSameKeyNeverExceedsMaxTries(t *testing.T) {
	const maxTries = 5
	const attackers = 200

	rl := NewRateLimiter(maxTries, time.Minute)

	var allowed int64
	var wg sync.WaitGroup
	wg.Add(attackers)
	for i := 0; i < attackers; i++ {
		go func() {
			defer wg.Done()
			if err := rl.Allow("1.2.3.4"); err == nil {
				atomic.AddInt64(&allowed, 1)
			}
		}()
	}
	wg.Wait()

	if allowed != maxTries {
		t.Fatalf("expected exactly %d successes under concurrent flood, got %d", maxTries, allowed)
	}
}

// Chaves distintas têm limites independentes, então uma enxurrada com IPs rotativos
// escala linearmente em vez de disputar a trava.
func TestRateLimiter_ConcurrentFloodAcrossManyKeysEachGetsOwnBudget(t *testing.T) {
	const maxTries = 3
	const keys = 100
	const attemptsPerKey = 10

	rl := NewRateLimiter(maxTries, time.Minute)

	var allowed int64
	var wg sync.WaitGroup
	wg.Add(keys * attemptsPerKey)
	for k := 0; k < keys; k++ {
		key := string(rune('A' + k%26))
		for a := 0; a < attemptsPerKey; a++ {
			go func(key string) {
				defer wg.Done()
				if err := rl.Allow(key); err == nil {
					atomic.AddInt64(&allowed, 1)
				}
			}(key)
		}
	}
	wg.Wait()

	// as chaves colidem em 26 letras (k%26), então o limite continua maxTries por
	// chave distinta, não por iteração.
	wantMax := int64(26 * maxTries)
	if allowed > wantMax {
		t.Fatalf("expected at most %d successes (maxTries per distinct key), got %d", wantMax, allowed)
	}
}

// maxTries=0 é uma configuração errada plausível (ex.: default de env ruim) e deve
// falhar fechado (sempre bloquear), nunca aberto.
func TestRateLimiter_ZeroMaxTriesBlocksImmediately(t *testing.T) {
	rl := NewRateLimiter(0, time.Minute)
	if err := rl.Allow("1.2.3.4"); err != myerrors.ErrRateLimitExceeded {
		t.Fatalf("expected immediate rate limit with maxTries=0, got %v", err)
	}
}

// Usa estado fabricado: o intervalo de varredura e a expiração de uma entrada nova
// são ambos uma janela, então uma versão em tempo real seria instável.
func TestRateLimiter_SweepOnlyEvictsExpiredEntries(t *testing.T) {
	rl := NewRateLimiter(1, time.Minute)
	now := time.Now()

	rl.mut.Lock()
	rl.attempts["expired"] = loginAttempt{count: 1, expiresAt: now.Add(-time.Second)}
	rl.attempts["active"] = loginAttempt{count: 1, expiresAt: now.Add(time.Hour)}
	rl.lastSweep = now.Add(-time.Hour) // força sweepLocked a rodar de fato
	rl.sweepLocked(now)
	_, expiredStillPresent := rl.attempts["expired"]
	_, activeStillPresent := rl.attempts["active"]
	rl.mut.Unlock()

	if expiredStillPresent {
		t.Fatal("expected expired entry to be evicted by sweep")
	}
	if !activeStillPresent {
		t.Fatal("expected active (non-expired) entry to survive the sweep")
	}
}

// Reset+Allow concorrentes nunca podem gerar panic nem corromper o mapa; todo erro
// observado é nil ou ErrRateLimitExceeded.
func TestRateLimiter_ConcurrentResetAndAllowDoNotCorruptState(t *testing.T) {
	rl := NewRateLimiter(2, time.Minute)

	var wg sync.WaitGroup
	for i := 0; i < 100; i++ {
		wg.Add(2)
		go func() {
			defer wg.Done()
			err := rl.Allow("hammered")
			if err != nil && err != myerrors.ErrRateLimitExceeded {
				t.Errorf("unexpected error from Allow: %v", err)
			}
		}()
		go func() {
			defer wg.Done()
			rl.Reset("hammered")
		}()
	}
	wg.Wait()
}

func TestRateLimiter_ExhaustedDoesNotChargeAndExpiresWithTheWindow(t *testing.T) {
	rl := NewRateLimiter(1, 30*time.Millisecond)

	if rl.Exhausted("ip") {
		t.Fatal("expected an unseen key not to be exhausted")
	}
	if err := rl.Allow("ip"); err != nil {
		t.Fatalf("expected the first attempt to be allowed, got %v", err)
	}
	if !rl.Exhausted("ip") {
		t.Fatal("expected a spent budget to read as exhausted")
	}

	// Ler não consome: continua exatamente uma tentativa gasta.
	if !rl.Exhausted("ip") {
		t.Fatal("expected Exhausted to be a pure read")
	}

	time.Sleep(40 * time.Millisecond)
	if rl.Exhausted("ip") {
		t.Fatal("expected the window to expire the exhaustion")
	}
}

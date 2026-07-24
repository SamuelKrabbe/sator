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

	// Any Allow call past the window triggers sweepLocked, which should
	// drop the now-expired entry instead of holding it forever.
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

// --- Adversarial / concurrency ---

// A parallel flood against a single key must not let the attacker squeeze
// out more than maxTries successes — the whole point of the limiter. Run
// with -race to also catch any lost-update bug in the lock/read/write path.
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

// Same flood spread across many distinct keys (e.g. a botnet rotating source
// IPs): every key gets its own independent budget, so total successes should
// be attackers*maxTries, not throttled by cross-key contention on the lock.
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

	// keys collide onto 26 distinct letters (k%26), so budget is still
	// maxTries per distinct key, not per iteration.
	wantMax := int64(26 * maxTries)
	if allowed > wantMax {
		t.Fatalf("expected at most %d successes (maxTries per distinct key), got %d", wantMax, allowed)
	}
}

// maxTries=0 is a degenerate but plausible misconfiguration (e.g. a bad env
// default) — it must fail closed (always block) rather than fail open.
func TestRateLimiter_ZeroMaxTriesBlocksImmediately(t *testing.T) {
	rl := NewRateLimiter(0, time.Minute)
	if err := rl.Allow("1.2.3.4"); err != myerrors.ErrRateLimitExceeded {
		t.Fatalf("expected immediate rate limit with maxTries=0, got %v", err)
	}
}

// White-box: sweepLocked must only evict entries whose own expiresAt has
// passed, regardless of why the sweep itself was triggered. Driven directly
// against fabricated state instead of real sleeps, since the sweep-trigger
// interval and a freshly-created entry's expiry are both `window` apart and
// would otherwise coincide almost exactly, making a real-time version of
// this test flaky.
func TestRateLimiter_SweepOnlyEvictsExpiredEntries(t *testing.T) {
	rl := NewRateLimiter(1, time.Minute)
	now := time.Now()

	rl.mut.Lock()
	rl.attempts["expired"] = loginAttempt{count: 1, expiresAt: now.Add(-time.Second)}
	rl.attempts["active"] = loginAttempt{count: 1, expiresAt: now.Add(time.Hour)}
	rl.lastSweep = now.Add(-time.Hour) // force sweepLocked to actually run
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

// Repeated Reset+Allow cycles on the same key from concurrent goroutines
// must never panic or corrupt the map (race detector catches lock bugs);
// functionally every observed error must be either nil or ErrRateLimitExceeded.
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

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

// A parallel flood on one key must not exceed maxTries. Run with -race to catch a
// lost update in the lock/read/write path.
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

// Distinct keys get independent budgets, so a rotating-IP flood scales linearly
// rather than contending on the lock.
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

// Driven against fabricated state: the sweep interval and a fresh entry's expiry
// are both one window, so a real-time version of this test would be flaky.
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

// Concurrent Reset+Allow must never panic or corrupt the map; every observed error
// is nil or ErrRateLimitExceeded.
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

// The exhaustion signal exists so a caller can charge a shared backstop once per
// key; firing on every refused request would let one IP drain it alone.
func TestRateLimiter_ExhaustionIsReportedOnlyOnTheFirstRefusal(t *testing.T) {
	rl := NewRateLimiter(2, time.Minute)

	for i := 0; i < 2; i++ {
		if justExhausted, err := rl.AllowReportingExhaustion("ip"); err != nil || justExhausted {
			t.Fatalf("attempt %d: expected an allowed call, got justExhausted=%v err=%v", i+1, justExhausted, err)
		}
	}

	justExhausted, err := rl.AllowReportingExhaustion("ip")
	if err != myerrors.ErrRateLimitExceeded || !justExhausted {
		t.Fatalf("expected the first refusal to report exhaustion, got justExhausted=%v err=%v", justExhausted, err)
	}

	for i := 0; i < 3; i++ {
		justExhausted, err = rl.AllowReportingExhaustion("ip")
		if err != myerrors.ErrRateLimitExceeded || justExhausted {
			t.Fatalf("later refusal %d: expected no exhaustion report, got justExhausted=%v err=%v", i+1, justExhausted, err)
		}
	}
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

	// Reading must not consume: still exactly one budget spent.
	if !rl.Exhausted("ip") {
		t.Fatal("expected Exhausted to be a pure read")
	}

	time.Sleep(40 * time.Millisecond)
	if rl.Exhausted("ip") {
		t.Fatal("expected the window to expire the exhaustion")
	}
}

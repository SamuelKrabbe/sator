package auth

import (
	"sync"
	"time"

	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
)

type loginAttempt struct {
	count     int
	expiresAt time.Time
	// Set on the first refusal, so a caller charging a backstop charges once per
	// exhausted key rather than once per refused request.
	reported bool
}

// In-memory per-key login limiter, shared by the staff and brand auth systems.
type RateLimiter struct {
	mut       sync.Mutex
	attempts  map[string]loginAttempt
	maxTries  int
	window    time.Duration
	lastSweep time.Time
}

func NewRateLimiter(maxTries int, window time.Duration) *RateLimiter {
	return &RateLimiter{
		attempts:  make(map[string]loginAttempt),
		maxTries:  maxTries,
		window:    window,
		lastSweep: time.Now(),
	}
}

func (rl *RateLimiter) Allow(key string) error {
	_, err := rl.AllowReportingExhaustion(key)
	return err
}

// Like Allow, but also reports whether this call is the one that first refused the
// key — the signal for charging a shared backstop once per exhausted key.
func (rl *RateLimiter) AllowReportingExhaustion(key string) (justExhausted bool, err error) {
	rl.mut.Lock()
	defer rl.mut.Unlock()

	now := time.Now()
	rl.sweepLocked(now)

	attempt, exists := rl.attempts[key]
	if !exists || now.After(attempt.expiresAt) {
		attempt = loginAttempt{count: 0, expiresAt: now.Add(rl.window)}
	}

	if attempt.count >= rl.maxTries {
		justExhausted = !attempt.reported
		attempt.reported = true
		rl.attempts[key] = attempt
		return justExhausted, myerrors.ErrRateLimitExceeded
	}

	attempt.count++
	rl.attempts[key] = attempt
	return false, nil
}

// Reports a spent budget without charging one, for gating on a bucket something
// else fills.
func (rl *RateLimiter) Exhausted(key string) bool {
	rl.mut.Lock()
	defer rl.mut.Unlock()

	attempt, exists := rl.attempts[key]
	if !exists || time.Now().After(attempt.expiresAt) {
		return false
	}
	return attempt.count >= rl.maxTries
}

func (rl *RateLimiter) Reset(key string) {
	rl.mut.Lock()
	defer rl.mut.Unlock()
	delete(rl.attempts, key)
}

// Sweeps at most once per window: without it every distinct key ever seen left a
// permanent entry for the life of the process.
func (rl *RateLimiter) sweepLocked(now time.Time) {
	if now.Sub(rl.lastSweep) < rl.window {
		return
	}
	rl.lastSweep = now
	for key, a := range rl.attempts {
		if now.After(a.expiresAt) {
			delete(rl.attempts, key)
		}
	}
}

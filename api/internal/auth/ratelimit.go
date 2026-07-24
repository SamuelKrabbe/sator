package auth

import (
	"sync"
	"time"

	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
)

type loginAttempt struct {
	count     int
	expiresAt time.Time
}

// RateLimiter is a lightweight in-memory, per-key login attempt limiter
// shared by the staff and partner-brand auth systems.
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
	rl.mut.Lock()
	defer rl.mut.Unlock()

	now := time.Now()
	rl.sweepLocked(now)

	attempt, exists := rl.attempts[key]
	if !exists || now.After(attempt.expiresAt) {
		attempt = loginAttempt{count: 0, expiresAt: now.Add(rl.window)}
	}

	if attempt.count >= rl.maxTries {
		rl.attempts[key] = attempt
		return myerrors.ErrRateLimitExceeded
	}

	attempt.count++
	rl.attempts[key] = attempt
	return nil
}

func (rl *RateLimiter) Reset(key string) {
	rl.mut.Lock()
	defer rl.mut.Unlock()
	delete(rl.attempts, key)
}

// sweepLocked drops expired entries at most once per window, amortizing the
// cost of a full map scan across many Allow calls instead of letting the
// map grow unbounded for the life of the process (every distinct key ever
// seen — e.g. client IP — used to leave a permanent entry).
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

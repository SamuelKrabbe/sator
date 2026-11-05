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

// RateLimiter limita logins por chave, em memória; os sistemas de auth de staff e de marca o compartilham.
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
		return myerrors.ErrRateLimitExceeded
	}

	attempt.count++
	rl.attempts[key] = attempt
	return nil
}

// Exhausted informa se o limite acabou sem consumir tentativa, para barrar com base
// num balde que outra coisa enche.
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

// Varre no máximo uma vez por janela: sem isso, cada chave já vista ficava para
// sempre na memória do processo.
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

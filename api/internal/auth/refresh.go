package auth

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"time"

	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
)

func (s *AuthService) GenerateRefreshToken(
	ctx context.Context,
	subjectID, subjectType string,
) (string, error) {
	raw := make([]byte, 32)
	if _, err := rand.Read(raw); err != nil {
		return "", err
	}
	token := hex.EncodeToString(raw)

	hash := sha256.Sum256([]byte(token))
	hashStr := hex.EncodeToString(hash[:])

	err := s.store.CreateRefreshToken(
		ctx,
		subjectID,
		subjectType,
		hashStr,
		time.Now().Add(s.cfg.RefreshTokenExpiration),
	)
	return token, err
}

func (s *AuthService) RefreshAccessToken(
	ctx context.Context,
	rawToken string,
) (string, string, error) {
	hash := sha256.Sum256([]byte(rawToken))
	hashStr := hex.EncodeToString(hash[:])

	rt, err := s.store.GetRefreshTokenByHash(ctx, hashStr)
	if err != nil {
		return "", "", myerrors.ErrInvalidRefreshToken
	}

	// Delete the old token before issuing its replacement: if a refresh
	// token is ever reused concurrently (stolen token racing the legitimate
	// client, or a double-submitted request), the second caller must miss
	// on GetRefreshTokenByHash instead of both succeeding off the same row.
	if err := s.store.DeleteRefreshTokenByHash(ctx, hashStr); err != nil {
		return "", "", err
	}

	subj, err := s.resolver.ResolveSubject(ctx, rt.SubjectID, rt.SubjectType)
	if err != nil {
		return "", "", err
	}

	newAccessToken, err := s.GenerateAccessToken(subj)
	if err != nil {
		return "", "", err
	}

	newRefreshToken, err := s.GenerateRefreshToken(ctx, subj.ID, subj.Type)
	if err != nil {
		return "", "", err
	}

	return newAccessToken, newRefreshToken, nil
}

// RevokeRefreshToken logs a user out of a single session/device
func (s *AuthService) RevokeRefreshToken(ctx context.Context, rawToken string) error {
	hash := sha256.Sum256([]byte(rawToken))
	hashStr := hex.EncodeToString(hash[:])
	return s.store.DeleteRefreshTokenByHash(ctx, hashStr)
}

// RevokeAllRefreshTokensBySubject logs a user out of ALL sessions/devices
func (s *AuthService) RevokeAllRefreshTokensBySubject(ctx context.Context, subjectID, subjectType string) error {
	return s.store.DeleteRefreshTokensBySubject(ctx, subjectID, subjectType)
}

func (s *AuthService) RefreshTokenExpiration() time.Duration {
	return s.cfg.RefreshTokenExpiration
}

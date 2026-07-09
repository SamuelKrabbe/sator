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

	rt, err := s.store.GetRefreshToken(ctx, hashStr)
	if err != nil {
		return "", "", myerrors.ErrInvalidRefreshToken
	}

	// Rotation of refresh token
	if err := s.store.DeleteRefreshToken(ctx, hashStr); err != nil {
		return "", "", err
	}

	subj, err := s.resolver.ResolveSubject(ctx, rt.SubjectID, rt.SubjectType)
	if err != nil {
		return "", "", err
	}

	newAccessToken, err := s.GenerateToken(subj)
	if err != nil {
		return "", "", err
	}

	newRefreshToken, err := s.GenerateRefreshToken(ctx, subj.ID, subj.Type)
	if err != nil {
		return "", "", err
	}

	return newAccessToken, newRefreshToken, nil
}

func (s *AuthService) RevokeRefreshToken(ctx context.Context, rawToken string) error {
	hash := sha256.Sum256([]byte(rawToken))
	hashStr := hex.EncodeToString(hash[:])
	return s.store.DeleteRefreshToken(ctx, hashStr)
}

func (s *AuthService) RefreshTokenExpiration() time.Duration {
	return s.cfg.RefreshTokenExpiration
}

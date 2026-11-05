package auth

import (
	"time"

	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
	"github.com/golang-jwt/jwt/v5"
)

// GenerateAccessToken usa como audiência a Origin que pediu a sessão: admin. e www. são um
// site só, o navegador manda os cookies dos dois apps, e é isso que os separa.
func (s *AuthService) GenerateAccessToken(subj Subject, audience string) (string, error) {
	claims := Claims{
		SubjectID:   subj.ID,
		SubjectType: subj.Type,
		IsSuperuser: subj.IsSuperuser,
		RegisteredClaims: jwt.RegisteredClaims{
			ExpiresAt: jwt.NewNumericDate(time.Now().Add(s.cfg.JWTExpiration)),
			IssuedAt:  jwt.NewNumericDate(time.Now()),
		},
	}
	if audience != "" {
		claims.Audience = jwt.ClaimStrings{audience}
	}
	token := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
	return token.SignedString([]byte(s.cfg.JWTSecret))
}

func (s *AuthService) ValidateAccessToken(tokenStr string) (*Claims, error) {
	token, err := jwt.ParseWithClaims(tokenStr, &Claims{}, func(t *jwt.Token) (any, error) {
		if _, ok := t.Method.(*jwt.SigningMethodHMAC); !ok {
			return nil, myerrors.ErrUnexpectedSignMethod
		}
		return []byte(s.cfg.JWTSecret), nil
	})
	if err != nil || !token.Valid {
		return nil, myerrors.ErrInvalidToken
	}
	claims, ok := token.Claims.(*Claims)
	if !ok {
		return nil, myerrors.ErrInvalidTokenClaims
	}
	return claims, nil
}

func (s *AuthService) AccessTokenExpiration() time.Duration { return s.cfg.JWTExpiration }

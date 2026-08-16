package config

import (
	"fmt"
	"log"
	"net/url"
	"os"
	"strconv"
	"strings"
	"time"

	"github.com/joho/godotenv"
)

type Config struct {
	AppName string

	PostgresHost     string
	PostgresPort     int
	PostgresUser     string
	PostgresPassword string
	PostgresDB       string
	PostgresSSL      bool
	PostgresDriver   string

	GooseDBString     string
	GooseDriver       string
	GooseMigrationDir string

	ServerPort         int
	ServerReadTimeout  time.Duration
	ServerWriteTimeout time.Duration
	ServerCtxTimeout   time.Duration
	ServerSSL          bool
	ServerDebug        bool

	JWTSecret              string
	JWTExpiration          time.Duration
	RefreshTokenExpiration time.Duration

	AllowedOrigins []string

	IsDev                 bool
	LogLevel              string
	AllowUserRegistration bool

	// TrustProxyHeaders enables reading the client IP from X-Forwarded-For
	// (e.g. the brand-login rate limiter). Only safe when the app sits
	// behind a proxy that overwrites/strips that header from client input
	// (Cloudflare, a well-configured LB) — otherwise any caller can spoof
	// it to reset their own rate-limit budget.
	TrustProxyHeaders bool

	// Email is sent via the Resend HTTPS API rather than raw SMTP — some
	// hosts (e.g. Railway's free/hobby tiers) block outbound SMTP entirely,
	// while HTTPS is never blocked.
	ResendAPIKey string
	EmailTimeout time.Duration
	EmailFrom    string
	SupportEmail string

	// DeepL translates staff-entered cultivar text into the app's other
	// locales at save time. The host is configurable because the key decides
	// it: free-tier keys end in ":fx" and are only valid against
	// api-free.deepl.com, paid keys only against api.deepl.com. Sending
	// either to the wrong host returns 403.
	DeepLAPIKey        string
	DeepLBaseURL       string
	TranslationTimeout time.Duration

	// AllowedInviteOrigins is the set of frontend origins (scheme+host, e.g.
	// "https://admin.example.com.br") a caller may supply as their own
	// appURL when creating a user invite. Required on every request, exact-
	// match only, same convention as AllowedOrigins (CORS/CSRF).
	AllowedInviteOrigins []string

	SuperuserEmail    string
	SuperuserPassword string

	StorageEndpoint  string
	StorageAccessKey string
	StorageSecretKey string
	StorageBucket    string
	StorageRegion    string

	ImagePresignExpiry time.Duration

	// MaxMindAccountID/MaxMindLicenseKey authenticate the GeoLite2 database
	// download that backs login-analytics geo lookup. Both empty (the
	// default) means geo lookup degrades to "unavailable" rather than
	// failing startup — e.g. local dev without MaxMind credentials.
	MaxMindAccountID  string
	MaxMindLicenseKey string
	GeoIPDBPath       string
}

func LoadConfig() *Config {
	if err := godotenv.Load(); err != nil {
		log.Println("Warning: .env file not found, using system environment variables")
	}

	parseString := func(key, fallback string) string {
		if v := os.Getenv(key); v != "" {
			return v
		}
		return fallback
	}

	parseBool := func(key string, fallback bool) bool {
		v := os.Getenv(key)
		if v == "" {
			return fallback
		}
		return v == "true" || v == "1"
	}

	parseInt := func(key string, fallback int) int {
		v := os.Getenv(key)
		if v == "" {
			return fallback
		}
		i, err := strconv.Atoi(v)
		if err != nil {
			log.Printf("Warning: Invalid integer for %s (%q), using fallback %d", key, v, fallback)
			return fallback
		}
		return i
	}

	parseDuration := func(key string, fallback time.Duration) time.Duration {
		v := os.Getenv(key)
		if v == "" {
			return fallback
		}

		if daysStr, found := strings.CutSuffix(v, "d"); found {
			days, err := strconv.Atoi(daysStr)
			if err != nil {
				log.Printf("Warning: Invalid day duration for %s (%q), using fallback %v", key, v, fallback)
				return fallback
			}
			return time.Duration(days) * 24 * time.Hour
		}

		t, err := time.ParseDuration(v)
		if err != nil {
			log.Printf("Warning: Invalid duration for %s (%q), using fallback %v", key, v, fallback)
			return fallback
		}
		return t
	}

	parseStringSlice := func(key string) []string {
		v := os.Getenv(key)
		if v == "" {
			return []string{}
		}
		parts := strings.Split(v, ",")
		for i := range parts {
			parts[i] = strings.TrimSpace(parts[i])
		}
		return parts
	}

	cfg := &Config{
		AppName: parseString("APP_NAME", "Sator"),

		PostgresHost:     parseString("POSTGRES_HOST", "localhost"),
		PostgresPort:     parseInt("POSTGRES_PORT", 5432),
		PostgresUser:     parseString("POSTGRES_USER", "postgres"),
		PostgresPassword: os.Getenv("POSTGRES_PASSWORD"),
		PostgresDB:       parseString("POSTGRES_DB", "app_db"),
		PostgresSSL:      parseBool("POSTGRES_SSL", false),
		PostgresDriver:   parseString("POSTGRES_DRIVER", "pgx"),

		GooseDBString:     os.Getenv("GOOSE_DBSTRING"),
		GooseDriver:       parseString("GOOSE_DRIVER", "postgres"),
		GooseMigrationDir: parseString("GOOSE_MIGRATION_DIR", "./internal/db/migrations"),

		ServerPort:         parseInt("SERVER_PORT", 8080),
		ServerReadTimeout:  parseDuration("SERVER_READ_TIMEOUT", 5*time.Second),
		ServerWriteTimeout: parseDuration("SERVER_WRITE_TIMEOUT", 10*time.Second),
		ServerCtxTimeout:   parseDuration("SERVER_CTX_TIMEOUT", 5*time.Second),
		ServerSSL:          parseBool("SERVER_SSL", false),
		ServerDebug:        parseBool("SERVER_DEBUG", false),

		JWTSecret:              os.Getenv("JWT_SECRET"),
		JWTExpiration:          parseDuration("JWT_EXPIRATION", 15*time.Minute),
		RefreshTokenExpiration: parseDuration("REFRESH_TOKEN_EXPIRATION", 7*24*time.Hour),

		AllowedOrigins: parseStringSlice("ALLOWED_ORIGINS"),

		IsDev:                 parseBool("IS_DEV", true),
		LogLevel:              parseString("LOG_LEVEL", "info"),
		AllowUserRegistration: parseBool("ALLOW_USER_REGISTRATION", false),
		TrustProxyHeaders:     parseBool("TRUST_PROXY_HEADERS", false),

		ResendAPIKey: os.Getenv("RESEND_API_KEY"),
		EmailTimeout: parseDuration("EMAIL_TIMEOUT", 10*time.Second),
		EmailFrom:    os.Getenv("EMAIL_FROM"),
		SupportEmail: os.Getenv("SUPPORT_EMAIL"),

		DeepLAPIKey:        os.Getenv("DEEPL_API_KEY"),
		DeepLBaseURL:       parseString("DEEPL_BASE_URL", "https://api-free.deepl.com"),
		TranslationTimeout: parseDuration("TRANSLATION_TIMEOUT", 10*time.Second),

		AllowedInviteOrigins: parseStringSlice("INVITE_ALLOWED_ORIGINS"),

		SuperuserEmail:    os.Getenv("SUPERUSER_EMAIL"),
		SuperuserPassword: os.Getenv("SUPERUSER_PASSWORD"),

		StorageEndpoint:  os.Getenv("STORAGE_ENDPOINT"),
		StorageAccessKey: os.Getenv("STORAGE_ACCESS_KEY"),
		StorageSecretKey: os.Getenv("STORAGE_SECRET_KEY"),
		StorageBucket:    os.Getenv("STORAGE_BUCKET"),
		StorageRegion:    parseString("STORAGE_REGION", "auto"),

		ImagePresignExpiry: parseDuration("IMAGE_PRESIGN_EXPIRY", 15*time.Minute),

		MaxMindAccountID:  os.Getenv("MAXMIND_ACCOUNT_ID"),
		MaxMindLicenseKey: os.Getenv("MAXMIND_LICENSE_KEY"),
		GeoIPDBPath:       parseString("GEOIP_DB_PATH", "./geoip/GeoLite2-City.mmdb"),
	}

	// An empty or short secret makes every access/refresh token trivially
	// forgeable via HMAC (see internal/auth/jwt.go), so this fails startup
	// rather than silently running an unauthenticated API.
	if len(cfg.JWTSecret) < minJWTSecretBytes {
		log.Fatalf(
			"JWT_SECRET is missing or too short (%d bytes); must be at least %d bytes",
			len(cfg.JWTSecret), minJWTSecretBytes,
		)
	}

	return cfg
}

const minJWTSecretBytes = 32

func (cfg Config) GetDsn() string {
	u := &url.URL{
		Scheme: "postgres",
		User:   url.UserPassword(cfg.PostgresUser, cfg.PostgresPassword),
		Host:   fmt.Sprintf("%s:%d", cfg.PostgresHost, cfg.PostgresPort),
		Path:   cfg.PostgresDB,
	}

	q := u.Query()
	if cfg.PostgresSSL {
		q.Set("sslmode", "require")
	} else {
		q.Set("sslmode", "disable")
	}
	u.RawQuery = q.Encode()

	return u.String()
}

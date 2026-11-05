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

	// Seguro só atrás de um proxy que sobrescreve X-Real-IP; sem ele, qualquer cliente
	// forja o cabeçalho e zera o próprio limite de tentativas.
	TrustProxyHeaders bool

	// Resend por HTTPS, não SMTP: alguns hosts bloqueiam SMTP de saída.
	ResendAPIKey string
	EmailTimeout time.Duration
	EmailFrom    string
	SupportEmail string

	// Origens que um cliente pode enviar como appURL do convite. Esquema+host exatos,
	// como em AllowedOrigins.
	AllowedInviteOrigins []string

	SuperuserEmail    string
	SuperuserPassword string

	StorageEndpoint  string
	StorageAccessKey string
	StorageSecretKey string
	StorageBucket    string
	StorageRegion    string

	ImagePresignExpiry time.Duration

	// Serviço leitor do Pasto Certo; qualquer um vazio faz a rota responder 503 em vez de
	// derrubar a inicialização, e um ambiente sem o leitor continua rodando.
	ReaderURL   string
	ReaderToken string

	// Os dois vazios deixam a geolocalização indisponível em vez de derrubar a inicialização.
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

		ReaderURL:    os.Getenv("READER_URL"),
		ReaderToken:  os.Getenv("READER_TOKEN"),
		ResendAPIKey: os.Getenv("RESEND_API_KEY"),
		EmailTimeout: parseDuration("EMAIL_TIMEOUT", 10*time.Second),
		EmailFrom:    os.Getenv("EMAIL_FROM"),
		SupportEmail: os.Getenv("SUPPORT_EMAIL"),

		AllowedInviteOrigins: parseStringSlice("INVITE_ALLOWED_ORIGINS"),

		SuperuserEmail:    os.Getenv("SUPERUSER_EMAIL"),
		SuperuserPassword: os.Getenv("SUPERUSER_PASSWORD"),

		StorageEndpoint:  os.Getenv("STORAGE_ENDPOINT"),
		StorageAccessKey: os.Getenv("STORAGE_ACCESS_KEY"),
		StorageSecretKey: os.Getenv("STORAGE_SECRET_KEY"),
		StorageBucket:    os.Getenv("STORAGE_BUCKET"),
		StorageRegion:    parseString("STORAGE_REGION", "auto"),

		// Longo para a URL guardada no cliente sobreviver entre visitas: com 15min, cada
		// carregamento pagava um presign antes de a imagem começar.
		ImagePresignExpiry: parseDuration("IMAGE_PRESIGN_EXPIRY", 24*time.Hour),

		MaxMindAccountID:  os.Getenv("MAXMIND_ACCOUNT_ID"),
		MaxMindLicenseKey: os.Getenv("MAXMIND_LICENSE_KEY"),
		GeoIPDBPath:       parseString("GEOIP_DB_PATH", "./geoip/GeoLite2-City.mmdb"),
	}

	// Segredo curto torna todo token forjável: melhor falhar na inicialização que rodar
	// uma API na prática sem autenticação.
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

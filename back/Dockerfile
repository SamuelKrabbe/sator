FROM golang:1.25.0-alpine AS builder

WORKDIR /app

COPY go.mod go.sum ./
RUN go mod download

COPY . .

RUN CGO_ENABLED=0 GOOS=linux go build -ldflags="-s -w" -o main ./cmd/api/main.go

FROM alpine:3.20

RUN apk --no-cache add ca-certificates tzdata

# Create non-root user
RUN adduser -D appuser

WORKDIR /app

COPY --from=builder /app/main .
COPY --from=builder /app/internal/db/migrations ./internal/db/migrations

USER appuser

EXPOSE 8080
EXPOSE 8081

ENTRYPOINT ["./main"]
CMD ["serve"]

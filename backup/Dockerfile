FROM golang:1.27-alpine AS builder

WORKDIR /app

COPY go.mod go.sum ./
RUN go mod download

COPY . .

RUN CGO_ENABLED=0 GOOS=linux go build -ldflags="-s -w" -o backup .

FROM alpine:3.24

# O pg_dump recusa um servidor de major mais nova que a dele: suba junto com o Postgres.
RUN apk --no-cache add ca-certificates postgresql17-client \
    && adduser -D appuser

COPY --from=builder /app/backup /usr/local/bin/backup

USER appuser

CMD ["backup"]

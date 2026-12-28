# Sator

O Sator calcula **SPV (Sementes Puras Viáveis)** para compradores de sementes forrageiras:
uma resposta rápida, precisa e padronizada sobre o que um lote entrega por metro quadrado
e quanto custa um hectare.

Há uma aplicação para o cliente e uma administrativa, sobre um backend comum.

**Estado:** em produção desde 2026-08-28. O trabalho entra em `main`; `development` é o
que o ambiente de dev publica e recebe fast-forward de `main`.

## Estrutura

```text
admin/            # console da equipe (React + Vite)
api/              # API REST e regras de negócio (Go)
app/              # aplicação do cliente (React + Vite)
backup/           # backup diário e cifrado do banco e dos logos (Go)
docs/             # HANDOFF.md, STATUS.md, documentos legais
reader/           # lê páginas do Pasto Certo em Chromium headless para a api/ (Go)
run               # sobe Postgres, api/, app/ e admin/ juntos
bump-version.sh   # copia a versão da raiz para cada componente
VERSION           # versão atual
```

Cada componente é independente. Não há pacote compartilhado entre `app/` e `admin/`: as
convenções são paralelas, não comuns, de propósito.

## Componentes

- **`api/`**: Go, Postgres, JWT, SSE. Fonte da verdade de toda regra de negócio; os
  frontends espelham regras pela interface, nunca são donos de uma.
- **`app/`**: o que o cliente usa. Calculadora de SPV, catálogo de cultivares, comparação
  de dois cálculos e relatórios PDF. Instalável, offline, celular primeiro.
- **`admin/`**: o que a equipe usa. Cultivares e detalhes agronômicos, parceiros e
  marcas, padrões de PMS por marca, usuários, papéis e logos.
- **`reader/`**: serviço interno que a API chama para ler uma página do Pasto Certo da
  Embrapa, que só um navegador renderiza. Não tem regra de negócio.
- **`backup/`**: job noturno que salva banco e logos, cifrados, num bucket separado.

## Rodando

```sh
./run           # Postgres + api/ + app/ + admin/
./run down      # para tudo; senão a porta 8080 fica ocupada
```

Cada componente também roda sozinho: `api/run.sh`, e `npm run dev` em `app/` e `admin/`.
Veja o README de cada pasta.

A versão vem do arquivo `VERSION` da raiz:

```sh
./bump-version.sh patch    # ou minor | major, e as formas negativas
```

A major da API muda o prefixo de rota (`/api/v{major}`): quebra a compatibilidade e força
redeploy dos frontends.

## Stack

React 19, TypeScript, Vite e Chakra UI 3 nos frontends; Go, PostgreSQL, sqlc, Goose e JWT
no backend. Deploy no Railway (API, banco, `reader/` e `backup/`) e na Vercel (os dois frontends),
com Cloudflare R2 para imagens, Resend para e-mail e MaxMind para geolocalização.

## Documentação

Documentação em português do Brasil, conforme `docs/COMMENTS.md`.

- **`docs/HANDOFF.md`: o sistema inteiro.** Regras de negócio, os dois sistemas de auth,
  eventos, deploy e runbook, para quem chega sem contexto. Comece aqui.
- `api/README.md`, `app/README.md`, `admin/README.md`, `reader/README.md`,
  `backup/README.md`: comandos, configuração e armadilhas de cada componente.
- `docs/STATUS.md`: estado das branches, dívida aberta e planos estacionados.
- `docs/COMMENTS.md`: a regra de comentários e documentação do código todo.
- `docs/relatorio-tecnico-sator.md`: relatório técnico para os interessados.
- `CLAUDE.md`: convenções e regras permanentes do repositório.

Specs e planos já entregues não ficam no repositório; o histórico está no git.

## Segurança

Para reportar uma vulnerabilidade, escreva para
**[suporte.calculadoraspv@gmail.com](mailto:suporte.calculadoraspv@gmail.com)**. Não
divulgue antes da análise. Detalhes em `docs/SECURITY.md`.

## Licença

Proprietária; veja [`LICENSE`](LICENSE). Todos os direitos sobre código-fonte,
documentação, identidade visual e schema do banco são reservados ao titular; nenhuma
licença é concedida sem acordo escrito à parte. Reprodução, modificação e distribuição
sem autorização prévia são proibidas.

Componentes de terceiros seguem as próprias licenças, listadas com seus avisos de
copyright em [`docs/THIRD_PARTY_LICENSES.md`](docs/THIRD_PARTY_LICENSES.md). Esse arquivo
é gerado: rode `node scripts/gen-third-party-licenses.mjs` após qualquer mudança de
dependência.

© 2026 Samuel Krabbe. Todos os direitos reservados.

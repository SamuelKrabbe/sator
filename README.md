# Sator

Sator é uma plataforma desenvolvida para auxiliar o cálculo de **Sementes Puras Viáveis (SPV)**, oferecendo uma forma rápida, precisa e padronizada de realizar cálculos relacionados à utilização de sementes forrageiras.

O projeto é composto por uma aplicação principal utilizada pelos clientes e uma aplicação administrativa destinada ao gerenciamento dos dados utilizados pela plataforma.

> **Status:** Em desenvolvimento

---

## Estrutura do projeto

```text
.
├── admin/          # Aplicação administrativa (React + Vite)
├── api/            # API e regras de negócio (Go)
├── app/            # Aplicação principal (React + Vite)
├── docs/           # HANDOFF.md, documentação legal, especificações e planos
├── run             # Sobe Postgres, api/, app/ e admin/ juntos
├── bump-version.sh # Propaga a versão da raiz para cada componente
└── VERSION         # Versão atual do projeto
```

Cada componente é independente: não há pacote compartilhado entre `app/` e
`admin/`, apenas convenções paralelas.

---

## Componentes

### Sator

Aplicação utilizada pelos clientes para:

* Calcular Sementes Puras Viáveis (SPV);
* Consultar cultivares disponíveis;
* Gerar relatórios em PDF;
* Utilizar informações oficiais cadastradas pela administração.

---

### Sator Admin

Aplicação destinada à administração da plataforma.

Permite o gerenciamento de:

* Cultivares;
* Marcas;
* Parceiros;
* Usuários administrativos;
* Permissões de acesso;
* Logotipos de marcas e parceiros.

---

## Tecnologias

### Frontend

* React
* TypeScript
* Vite
* Chakra UI

### Backend

* Go
* PostgreSQL
* sqlc
* Goose
* JWT

### Infraestrutura

* Railway (API e Postgres)
* Vercel (`app/` e `admin/`)
* Armazenamento de objetos compatível com S3 (Cloudflare R2) para logotipos
* Resend (envio de e-mail)

---

## Desenvolvimento

```sh
./run up        # Postgres + api/ + app/ + admin/
./run down      # encerra tudo (a porta 8080 fica ocupada se isso for pulado)
```

Cada componente também roda isolado: `api/run.sh`, e `npm run dev` em `app/` e
`admin/`. Consulte o README de cada pasta.

A versão é propagada a partir do arquivo `VERSION` da raiz:

```sh
./bump-version.sh patch    # ou minor | major, e as formas negativas
```

Um `major` da API muda o prefixo de rota (`/api/v{major}`) e exige novo deploy
dos frontends.

## Documentação

* **`docs/HANDOFF.md` — documentação do sistema inteiro.** Regras de negócio,
  os dois sistemas de autenticação, o modelo de eventos, deploy e runbook
  operacional, escrito para quem chega sem contexto. Comece por aqui.
* `api/README.md`, `app/README.md`, `admin/README.md` — comandos, configuração e
  as armadilhas de cada componente
* `docs/` — documentação legal (Política de Privacidade, Termos de Uso, Licença)
* `docs/STATUS.md` — estado do branch, dívidas abertas e planos parados
* `docs/superpowers/{specs,plans}/` — especificações e planos de implementação
* `CLAUDE.md` — convenções, regras fixas e armadilhas conhecidas do repositório

---

## Segurança

Caso seja identificada alguma vulnerabilidade de segurança, entre em contato por meio do e-mail:

**[suporte.calculadoraspv@gmail.com](mailto:suporte.calculadoraspv@gmail.com)**

Solicitamos que vulnerabilidades não sejam divulgadas publicamente antes de serem analisadas.

---

## Licença

Este software é proprietário.

Todos os direitos sobre o código-fonte, documentação, identidade visual e demais componentes pertencem ao respectivo titular dos direitos.

É proibida a reprodução, modificação ou distribuição deste software sem autorização prévia.

---

© 2026. Todos os direitos reservados.

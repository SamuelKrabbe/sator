# Sator

Sator calculates **SPV — Sementes Puras Viáveis** (pure viable seeds) for forage
seed buyers in Brazilian agriculture: a fast, accurate and standardised answer to
what a seed lot actually delivers per square metre and what a hectare costs.

There is a customer application and an administrative one, over a shared backend.

> **Status:** first production deploy 2026-08-28. Active development continues on
> `development`, which merges into `main`.

## Layout

```text
admin/            # staff console (React + Vite)
api/              # REST API and business rules (Go)
app/              # customer application (React + Vite)
docs/             # HANDOFF.md, STATUS.md, legal documents, specs and plans
reader/           # reads Pasto Certo pages in headless Chromium for api/ (Go)
run               # brings up Postgres, api/, app/ and admin/ together
bump-version.sh   # propagates the root version to every component
VERSION           # current version
```

Each component is independent. There is no shared package between `app/` and
`admin/` — the conventions are parallel, not common, and that is deliberate.

## The components

**`api/`** — Go, Postgres, JWT, SSE. The source of truth for every business rule;
the two frontends mirror rules for the sake of the interface but never own one.

**`app/`** — what customers use: the SPV calculator, the cultivar catalogue, a
side-by-side comparison of two calculations, and PDF reports. Installable,
offline-capable, phone-first.

**`admin/`** — what staff use: cultivars and their agronomic details, partners and
their brands, per-brand PMS standards, users, roles, and brand logo management.

**`reader/`** — a small internal service the API calls to read an Embrapa Pasto
Certo page, which only a browser can render. No business rules live there.

## Running it

```sh
./run           # Postgres + api/ + app/ + admin/
./run down      # stop everything; port 8080 stays squatted otherwise
```

Each component also runs alone — `api/run.sh`, and `npm run dev` in `app/` and
`admin/`. See the README in each folder.

Versions come from the root `VERSION` file:

```sh
./bump-version.sh patch    # or minor | major, and the negative forms
```

An API major changes the route prefix (`/api/v{major}`), so it is breaking and
forces a frontend redeploy.

## Stack

React 19, TypeScript, Vite and Chakra UI 3 on the frontends; Go, PostgreSQL,
sqlc, Goose and JWT on the backend. Deployed to Railway (API and database) and
Vercel (both frontends), with Cloudflare R2 for images, Resend for email and
MaxMind for geolocation. A small Go service with headless Chromium (`reader/`)
reads Embrapa's Pasto Certo pages for the admin's cultivar form.

## Documentation

Engineering documentation is in English; product and legal text is Portuguese.

* **`docs/HANDOFF.md` — the whole system.** Business rules, the two auth systems,
  the event model, deployment and the operational runbook, written for someone
  arriving with no context. Start here.
* `api/README.md`, `app/README.md`, `admin/README.md` — commands, configuration
  and the traps specific to each component.
* `docs/STATUS.md` — branch state, open debt and parked plans.
* `docs/COMMENTS.md` — the comment rule the whole codebase follows.
* `docs/relatorio-tecnico-sator.md` — stakeholder-facing technical report, in
  Portuguese.
* `docs/superpowers/{specs,plans}/` — historical design specs and implementation
  plans.
* `CLAUDE.md` — repository conventions and standing rules.

## Security

To report a vulnerability, email
**[suporte.calculadoraspv@gmail.com](mailto:suporte.calculadoraspv@gmail.com)**.
Please do not disclose publicly before it has been reviewed. Details in
`docs/SECURITY.md`.

## Licence

Proprietary — see [`LICENSE`](LICENSE). All rights in the source code,
documentation, visual identity and database schema are reserved to the copyright
holder; no licence is granted except by separate written agreement. Reproduction,
modification and distribution without prior authorisation are prohibited.

Third-party components remain under their own licences, listed with their
copyright notices in [`docs/THIRD_PARTY_LICENSES.md`](docs/THIRD_PARTY_LICENSES.md).
That file is generated — run `node scripts/gen-third-party-licenses.mjs` after
any dependency change.

© 2026 Samuel Krabbe. All rights reserved.

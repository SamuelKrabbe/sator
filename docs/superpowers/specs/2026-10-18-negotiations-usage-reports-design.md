# Negotiations, usage reports and PDF share message — design

Status: draft with owner answers, 2026-10-18. Ships after 5.18.0 (history) and 5.19.0 (comparison history).

## Why

The owner's father runs the sales side. Today he cannot see which sellers use the app, from where, or what they offer to whom. He asked for four things, in his words: a usage report with graphs, "acumulado mês e ano", saving the data of every client a PDF was sent to or downloaded for, and a report of those sends ("nome do cliente, fazenda, cultivar e todos os dados do cálculo"). His stated purpose is "monitorar positivação de vendas, junto ao vendedor e ao cliente": seeing commercial activity per seller and per client. He calls each send a **negociação** (negotiation). He identifies a seller as partner + brand + city + state, and wants volume in kg and in R$.

He also asked for two small app changes: a clearer share-summary button, and a message that goes with every shared PDF.

Success: he opens the console, picks "this month" or "this year", and sees at a glance how many negotiations happened, how much kg and R$ they total, who generated them and where — then drills into one and sees exactly what was sent to the client.

## Goals

1. Share-summary button: a labelled half-width button beside the PDF button, on the result card and on the comparison page.
2. A message with every shared PDF (calculation and comparison).
3. Every delivered PDF (shared or downloaded) is recorded on the server as a negotiation.
4. Admin **Negociações** report: totals, a chart over time, a breakdown by seller dimensions, a list, and a detail page.
5. Admin **Uso** report: who is using the app, from where, with a chart.

## Non-goals

- Whether a sale closed. The owner said: "just inform the negotiations that happened". No status, no pipeline, no follow-up.
- Editing or deleting negotiations from the console (except anonymising one, see Privacy).
- Maps, cohort analysis, funnels, custom report builders, scheduled e-mailed reports.
- A sellers' view of their own negotiations in `app/` (the device history already covers it).
- Tracking individual in-app actions (each calculation, each screen). Usage is "was active that day".
- Payments, multi-tenancy, public sign-up (out of scope project-wide).

## Anti-goals

- A dashboard that becomes "a mess" (the owner's word). Follow the Google Analytics / Search Console pattern exactly: one date range, a few scorecards, one chart, one breakdown table. No wall of widgets.
- Double-counting volume.
- Losing a negotiation because the seller was offline when the PDF went out.
- Breaking the app for a seller when the API is down: recording is best-effort and invisible to the seller.

## Constraints

- Project rules in `CLAUDE.md` apply: Go API is the source of truth; writes follow tx → write → `CreateEvent` → commit → `Broadcast`; domain errors in `internal/my_errors`; no test reaches the network; i18n in pt/en/es; theme tokens only; `react-icons/md` only; `app/` is mobile-first; admin pages use `usePageHeader` and `PageActions`.
- New API routes are additive: minor version bump, no route-prefix change.
- City/state come from the request IP through the existing `internal/geoip` updater (`Lookup(ip) (city, state, country, err)`), the same one `loginanalytics.Recorder` uses. Empty geo is normal (carrier NAT, proxies) and shows as "Desconhecido".
- Day and month boundaries use `America/Sao_Paulo`.
- Client names and farms now leave the device. The privacy policy (all nine copies: `docs/`, `app/`, `admin/` × pt/en/es) and `LEGAL_VERSION` in both apps must change in the same batch, and `history.clientDataNotice` (which says names stay on the device) must be rewritten.

## Part 1 — Share-summary button (app)

Result card (`SPVResult.tsx`): the last row becomes two equal-width buttons. Start: tonal button, `MdShare` icon + label **"Enviar resumo"**. End: the existing filled PDF button. Primary action stays at the end, per M3. The "Adicionar à comparação" button stays above, full width. Comparison page (`ComparisonPage.tsx`): the icon-only share button becomes the same labelled tonal button, paired half-and-half with the PDF button.

Labels must fit at 360px in Portuguese; verify in Chromium at 360px. If "Enviar resumo" does not fit beside the PDF label at that width, shorten the PDF label, not the summary one.

## Part 2 — Message with shared PDFs (app)

The share payload carries a message built from the client name, cultivar and method, followed by the same summary text "Enviar resumo" produces (`buildResultShareText` / `buildComparisonShareText`).

Calculation PDF, pt:

    {cliente}, segue a análise técnica da recomendação de plantio da cultivar {cultivar} {método}:

    {resumo}

`{método}` is "a lanço" or "em linha". (The father wrote "à lanço"; the correct form has no crase, so the copy uses "a lanço".) With no client name the message opens "Segue a análise técnica…". Comparison PDF, pt: "{cliente}, segue a comparação técnica das cultivares {A} e {B} {método}:" followed by the comparison summary; when the two entries use different methods, the method is omitted. en/es get equivalent copy. The existing `pdf.shareText` and `comparison.pdfShareText` keys are replaced.

WhatsApp is the main channel, and in the father's screenshot a shared PDF arrived with no caption: WhatsApp on Android appears to drop the share text when a document is attached. So the message is also written to the clipboard in the same gesture, before `navigator.share` (which consumes the activation), and once the share sheet returns a snackbar says "Mensagem copiada. Cole na conversa se ela não aparecer." Downloads (desktop, or no share support) copy it too. The builder confirms on a real Android device which behaviour WhatsApp has; if it does keep the caption, keep the clipboard copy but drop the snackbar.

## Part 3 — Recording negotiations

### When

A negotiation is recorded each time the existing `onPdfDelivered` path fires: a PDF was shared or downloaded, from the result card, the comparison page, or a history reshare. Generating a PDF and cancelling the share sheet records nothing. A reshare from history records a new negotiation (it is a new send).

### What

One negotiation per delivery:

- `id`: UUID generated on the device, so a retried upload is idempotent (`ON CONFLICT DO NOTHING`).
- Seller, snapshotted at receipt so a code later moved to another brand keeps its history: `partner_brand_id`, `partner_id`, `brand_id`, the four-digit `code`.
- Seller location from the request IP: `seller_city`, `seller_state`, `seller_country`. The IP itself is not stored.
- `kind`: `calculation` | `comparison`. `delivery`: `shared` | `downloaded`.
- `client_name`, `farm_name`: as typed, trimmed, may be empty.
- `delivered_at` (device clock, clamped to not be in the future or older than the queue allows) and `received_at` (server).
- One or two **items** (a comparison has two), each: position, cultivar name snapshot (the form carries no cultivar id, so the Cultivar breakdown groups by name), standard id and name snapshot, plantation method, quantity mode, `area_ha` (nullable), `volume_kg`, `value` (in the negotiation's currency), and a JSON snapshot of the full form inputs and results — "todos os dados do cálculo".

Currency follows the app as it is today and does not change: `NumericFields.tsx` and `formatCurrency` show R$ in pt and US$ in en/es. Each negotiation stores its `currency` (`BRL` | `USD`), taken from the seller's language at send time, and its value in that currency. Nothing is ever converted (owner's decision): the Valor scorecard shows the R$ total and, only when the range has any, a US$ total beneath it; breakdown tables, list and CSV carry one value column per currency.

A comparison counts by its **first entry only** (owner's decision): entry A — the calculation added to the comparison first — is the negotiation's volume, value, cultivar and "sem área" status in every total, chart and breakdown. Entry B is stored in full and shown on the detail page, but reports ignore it.

Volume: `volume_kg = area_ha × weightPerHectare`, `value = area_ha × investmentPerHectare`. With no area, both are 0 and the negotiation counts as **sem área** (the father: "if there is no area then use volume 0 and tell how many are with no volume"). The device computes these as it already does for the result card; the server validates them (non-negative, finite, sane upper bounds) and stores them.

### How it reaches the server

Offline-first, like feedback: the device writes the negotiation to a local queue in an IndexedDB database of its own (so no existing database's version bumps, which would break a rollback) and a sync provider uploads pending records whenever the session is online — at startup, on reconnect, and right after the delivery. Uploaded records leave the queue. The queue survives sign-out, keyed by brand, and uploads at that brand's next session; records older than 30 days are dropped (and `delivered_at` is clamped to that window). Failures are silent to the seller and retried; only a 4xx validation error drops a record (logged).

Location comes from the IP at upload time, which for a queued record may not be where the PDF was sent. Accepted for now; the detail page shows when `received_at` is more than an hour after `delivered_at`.

### API

- `POST /api/v{n}/negotiations`: brand session only (`RequireSubjectType` partner brand). Body: the negotiation with its items. 201 on insert, 200 on an existing id. Follows the write pattern and broadcasts a new `negotiations` entity so an open report refreshes.
- Report reads are staff-only (`staffOnly`), answering a brand session 403 like `GET /partners`.

## Part 4 — Admin reports

A new sidebar section **Relatórios** with two pages, **Negociações** and **Uso**, at `/reports/negotiations` and `/reports/usage`. The default landing page stays `/partners`.

Both pages share one layout, the Google Analytics report pattern, top to bottom:

1. **Date range** in `PageActions`: Este mês (default), Mês passado, Este ano, Últimos 12 meses, Personalizado. The comparison period is automatic: month-to-date against the same days of last month; year-to-date against the same span last year; a full period against the one before it.
2. **Filter chips**: Marca, Parceiro, UF. Clicking a breakdown row adds that value as a chip.
3. **Scorecards**, each with its delta against the comparison period (arrow + %). Clicking a scorecard selects the chart's metric, as in Search Console.
4. **One chart**: columns per day for a range up to ~62 days, per month above that, with the comparison period as a faint line. Tooltip on hover/tap.
5. **Breakdown table**: a dimension selector and one row per value, sorted by the selected metric, with an inline proportional bar in the metric column. Paged at 25 rows.

**Decision support (2026-10-19).** The reports exist so the owner's father can make commercial decisions, so the layout above takes three things from sources that serve decisions better than Analytics does, without adding a widget:

- **Change per row** (Stephen Few: a number means little without a comparison). Each breakdown row shows the selected metric's change against the comparison period, as an arrow and a %, or "novo" when the row had nothing before. This shows which seller, region or cultivar is growing or falling, not only which is largest.
- **Compare with last year** (Shopify, Stripe). A "Comparar com" control beside the date range offers **Período anterior** (default) and **Mesmo período do ano passado**. Seed sales are seasonal, so October against September is often noise, while October against last October is the real signal. Until a year of data exists, the year-ago series is empty and the deltas show "—".
- **Last activity** (HubSpot, Salesforce). Every Negociações breakdown row shows its **Última negociação**, the latest `delivered_at` in the range. On the Cliente dimension this is the follow-up list (which client was last offered something, and when); on Código it complements Uso's "Sem uso no período".

The same change column applies to Uso's breakdown, since both pages share `BreakdownTable`.

### Negociações

- **Not sales.** A negotiation is a PDF that was sent or downloaded, not a sale that went through (owner's explicit requirement). The page says so in always-visible supporting text under the title: "Negociações são relatórios em PDF enviados ou baixados pelos vendedores. Não representam vendas concluídas." Labels never say venda/vendido: the metrics are "Volume negociado" and "Valor negociado", the CSV file is named `negociacoes-…`, and the detail page reads "PDF enviado em…".
- Scorecards: Negociações, Volume negociado (kg), Valor negociado (R$, plus US$ when present), Clientes (distinct non-empty client names), Sem área (count).
- Breakdown dimensions: Marca, Parceiro, Código, Cidade/UF (city with state), UF, Cultivar, Cliente. Columns: negotiations, kg, value per currency, sem área.
- Below the breakdown, the **list** of negotiations in the range and filters, newest first: date, client, farm, cultivar(s), seller (partner · brand · code), city/UF, kg, value with its currency. Paged. An **Exportar CSV** action downloads the filtered list (one row per item).
- Row opens `/reports/negotiations/:id`: seller, location, client, farm, dates, delivery kind, and every input and result of each item, laid out like the PDF's tables.

### Uso

Usage needs a new signal. Today only sign-ins are recorded (`login_analytics_events`, written only in `partner_brands/auth`), and a seller's refresh token keeps them signed in for weeks, so sign-ins badly undercount use.

- **Signal**: the app sends `POST /api/v{n}/usage/ping` (brand session) at startup and on resume, at most once per local day per device (last ping date in `localStorage`). Body: a random device id kept in `localStorage` (not tied to a person; regenerated if storage is cleared) and the client timezone. The server upserts one row per (code, device, Brazil day) with geo from the IP, browser, OS and device type parsed by the existing `loginanalytics.ParseUserAgent`. A failed ping is dropped; tomorrow's will come.
- Scorecards: Códigos ativos, Aparelhos ativos, Dias de uso (sum of active code-days), PDFs enviados (negotiation count, linking to that report).
- Chart: active codes per day (per month for long ranges).
- Breakdown dimensions: Cidade/UF, UF, Marca, Parceiro, Código, Tipo de aparelho, Sistema. Columns: active codes, devices, days of use, last seen.
- **Sem uso no período**: a second table listing active, enabled codes with no usage in the range (partner · brand · code, last seen ever). It answers "who isn't using it", which is what the owner's father actually manages.

### Charts

No chart library exists in either app. The builder decides between a small in-house SVG chart (one column chart plus the inline table bar) and a lazy-loaded library in `admin/` only; the preference is no new dependency if the in-house version stays small and accessible (keyboard-reachable tooltips, a text alternative). Colours from theme roles; the comparison line uses a muted role.

### Novidades (app, 2026-10-19)

The owner asked that sellers be told what changed, in the app's language. Not a dialog: M3 keeps dialogs for decisions, and updates stay silent at launch because sellers open the app in front of clients. Instead, as Google's own apps do, a "Novidades" pane in the account sheet lists each release's changes per language, a small dot on the avatar marks unseen entries, and a "Novo" mark sits on the two easy-to-miss features (the history button and "Meta de plantas") until first use. Plan Task B9.

## Privacy and Brazilian law

Everything here must comply with the LGPD and the Marco Civil da Internet (owner's standing rule), above all for client data. Client names, farms and calculations are now stored on the server, linked to the seller's code.

- **Minimisation.** No IP is stored in negotiations or usage rows, only the derived city/state/country. The usage device id is random and identifies no person.
- **Access.** Totals, charts and the seller/location/cultivar breakdowns are visible to all staff. Anything carrying a client name or farm — the Clientes scorecard, the Cliente dimension, the list, the detail page and the CSV — is **superuser-only** (`is_superuser`), enforced in the API and hidden in the sidebar and page.
- **Retention.** Negotiations are kept 5 years from `received_at`, then purged. Raw usage rows count as access records and follow the existing rule: exactly 6 months, purged the way migration `00024` purges login analytics. Before purge they are folded into **monthly rollups** (days active per code, and per code and city/state), with no device id and no device count, kept indefinitely with the code's brand and partner snapshotted; the Uso report reads them for any month starting before the 6-month cutoff, so "Este ano" and year-on-year still work. Device counts and the device/OS breakdowns exist only inside the 6-month window.
- **Data-subject requests.** A superuser can filter the report by client name and anonymise one negotiation or every negotiation of that client (client name and farm cleared, the records and their volume kept), with a confirmation. This is the one exception to "no editing in the console", needed to honour an LGPD art. 18 request.
- **Policy.** All nine copies state what is collected (client name, farm, cultivar, calculation data, seller location derived from IP at send time, daily usage per device), the purpose (commercial follow-up of the brand's sales activity), the lawful basis, who sees it (Sator superusers for client data), retention (5 years; 6 months for usage, then an anonymous monthly summary), and how a client asks for removal. `LEGAL_VERSION` bumps in both apps so users re-accept. The PDF dialog's client-name field gets a one-line notice that the name is shared with the brand, replacing `history.clientDataNotice`'s device-only claim.
- **Sellers inform clients.** The terms of use oblige sellers to tell clients that their name and farm go to the brand and to Sator with the report: the client never sees the app's policy.
- **Lawful basis:** legitimate interest (art. 7 IX) for client data, recorded in a legitimate-interest assessment per art. 10 §3, with the 5-year period. No external legal review: the owner has no lawyer (2026-10-19), so the text has to stand on its own.

## Delivery

Three batches, each one work commit plus one bump commit:

1. Parts 1 and 2 (app only), 5.19.0, right after 5.18.0. Comparison history follows as 5.20.0.
2. Part 3 and the Negociações report (migration, API, app queue, admin page, policy), 5.21.0. The policy text covers the usage ping too, so sellers re-accept once.
3. Usage ping and the Uso report, 5.22.0.

## Calls made by the designer (not the owner)

- **History survives deletion.** Negotiations reference partner, brand and code with `ON DELETE SET NULL` and also snapshot their names (partner, brand, cultivar, standard), so a deleted seller still reports under its old name.
- **"Sem uso no período"** lists every code whose seller passes `GetSellerActiveByPartnerBrandID` and that existed before the range ended. No new enable/disable flag.
- **Reshare trigger.** `GeneratePDFDialog` skips `onPdfDelivered` on a history reshare on purpose (so history is not frozen again). Recording a negotiation therefore needs its own call that fires on every delivery, reshares included, separate from the history callback.
- **Batch order** as in Delivery.

## Left to the builder

Table and column names, query shapes and indexes; the exact upper bounds for validation; the CSV column order; how the sync provider is structured (reuse the feedback sync pattern); chart implementation per the preference above; responsive behaviour of the report tables below `md` (horizontal scroll is acceptable for the console).

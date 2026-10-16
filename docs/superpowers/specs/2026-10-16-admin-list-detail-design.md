# admin/: lists and detail pages instead of cards

## Why

Partners and brands render as cards: a ~100px logo hero over a sparse body and a
row of shortcuts ("Ver marcas", "Ver códigos", "Ver padrões"). Seven partners fill
a screen, name/status/counts cannot be scanned or compared across cards, and the
shortcuts exist only because a card cannot hold its relationships. The page title
sits in the 52px header and repeats the highlighted sidebar item.

Google's management consoles (Admin console, Cloud Console, Play Console) use one
shape for records: a **list**, and a **detail page** you open to manage one. Cards
are for browsing media. This adopts that shape.

## Header

- At `lg` and up the sidebar names the page, so the header `<h1>` is `srOnly`:
  still the page's first heading for a screen reader, no longer painted. The
  header holds the brand and app-wide items only.
- **Create, search and filter move out of the header** into a toolbar directly
  above the list they act on (search start, create end), as Cloud Console does.
  On a detail page's tab the toolbar sits inside the tab panel, so "Novo código"
  is above the codes and prefilled with the record; it is outlined there, since
  the record's own Editar is the page's primary action. Reverses the
  `PageActions`-into-header rule in `CLAUDE.md`; update it when this lands.
- Below `lg` there is no sidebar; the title stays visible (M3 top app bar).
- A detail page's breadcrumb is its visible heading (below).

## Lists — `/partners`, `/brands`

One row per record, M3 list item / table row, whole row clickable to the detail
page; overflow menu (⋮) keeps edit, activate/deactivate and delete.

- Partners: logo (40px square on its own `logo_plate`), name, site, `n marcas`,
  `n códigos`, status chip.
- Brands: logo, name, owner partner, `n códigos`, BRS / BRS padrão chips.
- Below `md` a row is a two-line list item: logo, name, "2 marcas · 2 códigos".
- Search, filter and create stay in `PageActions`. Pagination unchanged.
- The card shortcuts go: relationships are browsed inside the detail page.

`/codes`, `/standards`, `/users` and the `/cultivars` table keep their current shape; they stay
the cross-partner views.

## Detail pages — `/partners/:id`, `/brands/:id`

- Heading row: breadcrumb (`Parceiros › Basso Pancotte`), then the logo large on
  its plate, name, status, and the record's actions (edit, activate, delete).
- Tabs, reflected in the URL (`?tab=`) so back/refresh land on the same one:
  - Partner: **Visão geral** (site, description, logo plate) · **Marcas** ·
    **Códigos**.
  - Brand: **Visão geral** (owner, BRS flags, logo plate) · **Padrões** · **Códigos**.
- Marcas / Códigos / Padrões tabs embed the existing grids with the filter fixed
  to this record, not a second implementation. A fixed filter hides that grid's
  own filter control.
- Unknown id → not-found state with a link back to the list.
- Deleting from the detail page returns to the list.

## Cultivar details — `/cultivars/:id`

The user finds the current details drawer (`CultivarDetailsDrawer`) messy. It
moves to the same detail-page shape so all records read alike:

- Heading row: breadcrumb (`Cultivares › <name>`), name, BRS chip, species
  trade name (`species_genus`, read from the field, never parsed from the
  binomial) beside the binomial. Name and BRS are edited from the header
  (Renomear + ⋮, which also holds delete → back to the list); no
  Identificação card.
- Cards of label/value rows instead of one long form, two columns from `lg`:
  **Ciclo e porte** (cycle, height, sowing depth, min rainfall), **Produção e
  qualidade** (forage production, protein), **Indicadores** (0–20), **Uso e
  forma de crescimento** (per-locale fields, a bare string is a pre-i18n
  Portuguese record; show which language it was written in). Units sit on the
  value ("100–150 cm"); missing renders "—". Labels sentence case, muted.
- Indicator bars are **one colour** (primary). The old red/yellow/green judged
  each score good or bad, which misleads: a high soil-fertility score means the
  grass needs richer soil.
- No Padrões card: PMS stays on the Padrões page.
- Read view by default; **Editar** turns one card into its form with Salvar /
  Cancelar inside the card — no sticky footer. One card open at a time; opening
  another with unsaved changes asks first. A range error shows under its field,
  not only in a toast. Edits still start from the fresh details read.
- Below `lg`: one column, labels above values, top bar with back arrow + name
  instead of the breadcrumb.
- Mockup (approved 2026-10-16, v2):
  https://claude.ai/code/artifact/4e2d2725-6565-4fc1-a0a3-f94a85b50953

## Order of work

1. Header `srOnly` title (one line, `Header.tsx`).
2. Credits admin page (`/credits`, its own spec) — built list-shaped from the start.
3. Partners list + detail, then brands list + detail.
4. Cultivar detail page replacing the drawer.
5. Remove `CardActions`' `secondary` and any now-unused card code; keep
   `CardActions` only if `CodesGrid` still uses it.

## Verify

Measure in Chromium at 360, 768, 1024 and 1440 (header row, actions collapse,
tab bar, list rows); jsdom is not evidence for layout. Tests for row navigation,
tab-in-URL, fixed-filter embedding, not-found, delete-returns-to-list.

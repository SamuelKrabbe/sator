# Cultivar details remodel

Status: approved by the owner on 2026-10-19. This is its own batch, built after 5.29.0 lands.

## Why

The current details record does not hold up against its sources.

The six `ind_*` indicators are 0–20 numbers with no published origin. The field list and wording match a seller catalog (Germipasto) that publishes words, not numbers.

`ind_soil_fertility` means *requirement* in every source, yet the app paints a high value green. A demanding grass therefore reads as a good one.

`CultivarDetails.tsx` hard-codes "Fonte: EMBRAPA" and the Embrapa and Unipasto logos on every cultivar, including private cultivars Embrapa never published. The same footer is in the PNG export.

Sellers need technical facts they can cite to a farmer. The goal is "will it work on this farm, how do I plant it, what do I tell the farmer".

## Decisions

- **Source.** Pasto Certo (www.pastocerto.com, Embrapa Gado de Corte, v4.0) is the primary source and wins every conflict, including conflicts with other Embrapa publications and with Unipasto. Unipasto publishes no structured values of its own. Seller catalogs never supply a value.
- **Permission.** The owner sees no need to ask Embrapa: the data is public, and MHM is associated with Unipasto. Staff re-enter the facts with a citation. Nobody copies Embrapa prose or photos into Sator, and nothing calls Pasto Certo's signed API.
- **Legacy values.** The old rows are archived, not shown, and never converted mechanically into the new scale. A converted value would sit under an Embrapa citation without coming from Embrapa.
- **Lean, by use.** The record holds only the few facts that sell for what Sator's customers do: cattle pasture, soil cover (straw for no-till), and integration (ILP/ILPF), plus hay and silage, which Pasto Certo flags per cultivar. Everything else stays on Pasto Certo, one link away from the sheet. No free text, so the details no longer need DeepL.
- **Temperate species are out of the first pass.** Temperate winter species wait until a client sells them.
- **Milheto later.** Millet (milheto) will come later, from another source. The model must not shut it out: `growth_cycle` already has `anual`, and `source` takes a new value when that source arrives.
- **Attribution.** Text only, no logos, because a logo implies endorsement.
- **Calculator link.** The Embrapa planting target is shown as a suggestion the seller taps to apply. The calculator is never pre-filled silently.
- **Sources table.** There is no admin tab or table for sources. Promote sources to a table only if they grow past about five, or one needs its own logo or legal text.

## Scale

`O5` is a `smallint` from 1 to 5 holding Pasto Certo's own scale: Baixa · Média/baixa · Média · Média/alta · Alta. The labels are i18n keys, so no DeepL is needed.

The app draws every O5 row in one neutral colour, as five segments. Requirement and tolerance read in opposite directions, so red/green would mislead on one of them.

## Fields

Every field is optional. A cached app record without a field shows "—".

| Group | Field | Type | Pasto Certo attribute |
|---|---|---|---|
| At a glance | uses | multi-enum: pastejo, cobertura_solo, integracao, feno, silagem | staff pick from the sheet (Fenação and Ensilagem are published flags) |
| | growth_cycle | enum perene / anual | Ciclo (kept) |
| | propagation | enum seed / seedlings | Propagação; seedlings hide the calculator |
| Where it fits | fertility_requirement | O5 | Exigência em fertilidade |
| | drought_tolerance | O5 | Seca |
| | waterlogging_tolerance | O5 | Encharcamento |
| | cold_tolerance | O5 | Frio; it matters in the South and the Southern Cone |
| | spittlebug_resistance | O5 | Cigarrinhas |
| Cattle | dm_yield_t_ha_year | range | Produtividade MS (renamed from forage_production_ton_ms_ha_year) |
| | crude_protein_pct | range, dry season low to wet season high | PB |
| | stocking_rate_ua_ha | range, dry to wet | Taxa de lotação |
| | daily_gain_g | range, dry to wet | Ganho médio diário |
| Soil cover | ground_cover_speed | O5 | Velocidade de cobertura do solo |
| | desiccation_ease | O5 | Facilidade de dessecação |
| Integration | shade_tolerance | O5 | Sombreamento |
| | intercropping_ease | O5 | Facilidade de consórcio com culturas anuais |
| Planting | seeding_rate_kg_spv_ha | range | Semeadura; shown beside the calculator result |
| | target_plants_m2 | range | Plantas desejáveis/m² aos 40 dias; tap-to-apply suggestion |
| | sowing_depth_cm | range | Profundidade (kept) |
| Source | source | enum embrapa / unipasto / other | — |
| | source_title, source_url, source_checked_on | text, text, date | `source_url` is the "ficha completa" link |

The archive keeps every old row whole. growth_cycle and sowing_depth_cm keep their values; every other old column is dropped and re-entered from Pasto Certo where the table has a home for it. growth_form, usage, height, rainfall and all six `ind_*` have no home (palatability has no Embrapa field at all), so the details no longer need DeepL.

A useful sheet needs seven: uses, propagation, fertility_requirement, drought_tolerance, spittlebug_resistance, seeding_rate_kg_spv_ha and source_url. About five minutes per cultivar.

`other` covers cultivars Pasto Certo does not publish. That means private lines (Matsuda MG-4/MG12/MG13/MG19, Barenbrug Sabiá/Cayana, Mulato II, Aruana, Miyagui) and species absent from it (Cenchrus, Setaria, Chloris, Macroptilium, Pueraria, Calopogonium, Neonotonia; Paspalum atratum unverified).

## Display

The app sheet is short enough to need no collapsing. Top to bottom:

1. Use chips and the cycle.
2. "Onde vai bem": the five O5 rows.
3. One block per use the cultivar has. Gado shows yield, protein, stocking rate and gain. Cobertura de solo shows cover speed and desiccation. Integração shows shade and intercropping. A use not ticked shows no block.
4. Plantio: seeding rate, target and depth, with the apply suggestion beside Calcular.
5. "Ver ficha completa no Pasto Certo (Embrapa)", linking `source_url`, and the source line "Fonte: Embrapa – Pasto Certo, consultado em MM/AAAA".

The PNG export carries the source line in place of the logos. The comparison gets a Cultivares section with the at-a-glance rows side by side when the two cultivars differ. The PDF gets the at-a-glance block and the source line.

The admin form follows the same groups. It goes through `FormDialog` (5.29.0).

## Data entry

The owner wants entry fast, one cultivar at a time, from a desktop, without Embrapa's involvement for now and without bulk downloads.

**Fill from Pasto Certo.** The cultivar form in admin gets a "Preencher pelo Pasto Certo" action, shown from `lg` only, never on a phone. Staff paste the cultivar's page link (`https://www.pastocerto.com/details/{id}/{name}`; per-cultivar links verified 2026-10-19). The API reads that one page on demand and maps it to our fields. The form fills in, and staff see which fields came from the page. Nothing is saved until they press Salvar. The link becomes `source_url`, `source` becomes Embrapa and `source_checked_on` becomes today. The page is never cached or re-read on its own; there is no bulk import and no copy of Pasto Certo's catalogue.

**Fetch.** Only a browser can read the page (verified 2026-10-19: the HTML is an empty shell and the data comes from an API whose requests the page signs in its own code), so a small separate Railway service, Go with `chromedp` on the `chromedp/headless-shell` image, opens the link, reads the six tabs and returns label and value pairs; the Go API maps and validates them. It sleeps while idle (the owner approved the cost on 2026-10-19); the Go container never carries Chromium. The call happens outside any database transaction. A page missing a required label (Cultivar, fertility) fails the whole read as `pasto_certo_page_unrecognised`, the label named only in the server log; any other absent label comes back in `missing`, so a partial form is never filled silently.

**The form**, for everything the page lacks and for edits:
- An O5 value is one tap on a five-step segmented control, not a typed number.
- Uses are chips.
- A range is two short fields on one row.
- Groups for uses the cultivar lacks collapse.
- `source_checked_on` defaults to today, and `source` defaults to Embrapa.

**First fill.** Claude lists each cultivar's Pasto Certo link from the cultivar export, so staff paste and confirm one at a time. Cultivars Pasto Certo lacks are listed for the owner rather than guessed.

## Migration

1. Copy every `cultivar_details` row as jsonb into `cultivar_details_archive`, in the same migration that adds the new columns.
2. Drop the old columns.
3. Staff re-enter the values from Pasto Certo.

Versioning is open until build time. Dropping response fields breaks old clients by the letter of the versioning rule, which would mean an API major bump (`/api/v6`). An installed PWA keeps calling `/api/v5` until its next launch. The alternative is two steps: an additive minor first, with the app tolerating missing fields as it already does for cached records, then a later release that drops the old columns. Measure what an old installed build does against the new shape, then pick.

## Phases

1. **Schema and API.** Migration and archive, sqlc, DTO, validation (O5 range, enum values, range order), `my_errors`, tests (M).
2. **Admin.** Grouped form with one-tap scales, and the desktop-only fill from a Pasto Certo link (M).
3. **Data.** Claude maps each cultivar to its Pasto Certo link; staff fill one by one (S).
4. **App sheet.** The calculator suggestion and kg SPV/ha check line, hiding the calculator for seedling cultivars, and the PNG footer (M).
5. **Comparison section** (S–M).
6. **PDF** (S).

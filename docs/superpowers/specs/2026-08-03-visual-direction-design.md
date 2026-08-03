# Visual Direction — Design

**Date:** 2026-08-03
**Status:** approved
**Applies to:** `app/` and `admin/`
**Consumed by:** P5 of the navigation + design-system program. This document is
P5's brief. P3 and P4 must also honour the rulings here, because they build the
shell and the account sheet before P5 runs.

This document assumes no conversation context. It states what Sator's two
frontends should look and feel like, why, and what P5 has to deliver to get
there.

---

## 1. Why this document exists

The seven-phase navigation + design-system program
(`2026-08-02-navigation-and-design-system-design.md`) never assigned the
visual-direction decision to any phase. P5 was specced as "component set and
screen sweep" — token substitution. Run as written it produces *consistent*,
which is not *considered*: it would make the current look uniform rather than
better.

P2 built the token foundation and deliberately left most of it unconsumed,
pending this decision. P2 also inherited Chakra's `spacing`, `radii` and
`fontSizes` scales verbatim, which is the single largest reason the result
would still read as templated.

The bar, in Samuel's words on 2026-08-03:

> "I want for people to look at my app and say 'Ohhh, it's like it was made by
> google or apple, for it's so good and professional and polished, and fluid
> etc'"

That means the **craft level**, not their visual language. "Keep the SATOR
visual identity" — which appears in `design-system-refactor.md` and in the
program spec — has been explicitly ruled to mean **keep the brand: the name,
and the pasture green where it earns its place. It does not mean keep the
current look.** Things are expected to change.

---

## 2. The direction: quiet instrument

Green stops being the skin and becomes the signal. Hierarchy comes from type,
weight and space. Depth comes from surface and hairline, not shadow. The
result should read calm, deliberate and legible in sunlight — an instrument,
not a brochure.

Two rejected alternatives, recorded so they are not re-proposed:

- **Expressive tonal (M3 Expressive).** Green tonal containers throughout,
  large radii, springy motion, colour carrying hierarchy. Closest to today's
  look and best served by P2's existing colour roles. Rejected because the
  more green surfaces exist, the less green highlighting can signal "this is
  the better product" in P6 — and because it is the direction most likely to
  still read as Material.
- **Data instrument.** Borders over shadows, high density, near-flat
  surfaces. Strong fit for `admin/` and for the comparison table, wrong for
  `app/` used one-handed outdoors, where density is the opposite of large
  touch targets.

### 2.1 One language, two densities

`app/` and `admin/` share the type scale, colour roles, radii, motion and
component set. They diverge **only** in density, touch-target floor, and
layout. Two separate looks would mean two design systems, and would make the
CI-guarded byte-identical token files meaningless.

- `app/` — customer-facing, mobile-first, used almost entirely on smartphones,
  often outdoors, touch, one-handed. Large targets, readability, minimal
  cognitive load.
- `admin/` — desktop-first, office users, 1440/1920/ultrawide. Information
  density and productivity. Tablet welcome, mobile secondary.

---

## 3. Foundations

### 3.1 Typeface

Adopt **Inter Variable**, self-hosted, Latin subset, `woff2`. It replaces the
`system-ui, -apple-system, …` stack currently set in `src/theme/index.ts` and
duplicated in each `index.html`.

Offline is already handled **in `app/`**: `app/vite.config.ts:42` has `woff2` in
the Workbox `globPatterns`, so a self-hosted font in the build output is
precached with no config change. `admin/` deliberately precaches no app shell
at all — its `globPatterns` covers only the HTML, manifest and icons — so it
falls back to `system-ui` on a cold offline load. That is correct for a
desktop-first internal tool and is not to be "fixed" by adding `woff2` there;
the font would still have no JS or CSS to render against. The `fonts.googleapis.com` runtime-caching rule at `:66` becomes
dead once the font is local — remove it rather than leave a rule for a host the
app no longer contacts.

The face must be the **variable** build, not a set of static weights: §3.2 uses
550, 620 and 650, which only exist on a continuous weight axis. Those three
values also need custom `fontWeights` tokens, since Chakra ships only the
round hundreds.

Rationale: `system-ui` is the main reason a web app reads as unstyled, and it
renders three materially different ways across the Android / iOS / desktop
split these apps actually ship to — the same screen cannot be designed once.
A single variable face with a real weight axis fixes both. The craft comes
from hierarchy and spacing, not from a novelty face; Inter is chosen for
legibility at small sizes and in glare, not for distinctiveness.

**All numeric output uses `font-variant-numeric: tabular-nums`.** For a
calculator this is the highest-value, lowest-cost detail in the document: it
stops digits shifting horizontally as values recalculate, and it lets columns
of results align without manual width juggling.

Both `index.html` files must drop their inline `font-family` so the theme is
the single source.

### 3.2 Type scale — replaces M3's 15 styles

P2 shipped M3's full 15-style scale as Chakra `textStyle`s. It has no
consumers. It is **replaced, not subset**: those values are tuned for Roboto,
and their 400-weight display and headline styles read thin and generic in any
other face.

Seven roles, defined in `tokens.ts` (both copies, byte-identical):

| Role | Size | Line height | Weight | Tracking | Used for |
|---|---|---|---|---|---|
| `pageTitle` | 1.875rem / 30px | 2.25rem | 700 | −0.02em | One per screen, in `PageHeader` |
| `sectionTitle` | 1.3125rem / 21px | 1.75rem | 650 | −0.01em | Section headings within a screen |
| `cardTitle` | 1.0625rem / 17px | 1.5rem | 600 | −0.005em | Card and dialog headings |
| `body` | 0.9375rem / 15px | 1.375rem | 400 | 0 | Default reading text |
| `bodySm` | 0.8125rem / 13px | 1.125rem | 400 | 0.005em | Secondary and helper text |
| `label` | 0.75rem / 12px | 1rem | 550 | 0.02em | Field labels, table headers, chips |
| `metric` | 1.375rem / 22px | 1.75rem | 620 | −0.01em, tabular | Calculated results |

`metric` is the one role doing product work. The number *is* the product, and
`metric` is the only style permitted to be large inside a result surface.

The 650, 550 and 620 weights are only available because the face is variable.
That is deliberate: they sit between the semibold/medium defaults every
framework ships, which is part of why the result will not read as templated.

**Ruling:** a screen uses at most four of the seven roles. More than four is a
hierarchy failure, not a richness win.

### 3.3 Spacing

**Keep Chakra's numeric spacing scale.** It is already a 4px grid; replacing it
means rewriting every `p={4}` in both apps for no visual gain.

**Restrict usage to a named subset:** `1 · 2 · 3 · 4 · 6 · 8 · 12`
(4, 8, 12, 16, 24, 32, 48px). Any other numeric spacing value in a component is
a review failure. The semantic layout tokens P2 added (`gutter` 1rem, `stack`
1.5rem, `section` 2rem) remain and are preferred for layout-level rhythm.

### 3.4 Radii — own scale, three values

This is where framework inheritance shows most. Today's code mixes radii with
no rule at all — measured across both apps: `full` ×38, `lg` ×35, `2xl` ×32,
`md` ×28, `xl` ×21, `sm` ×1, a raw `2px` ×1, plus 8 uses of the `rounded`
shorthand.

Sator declares three, and components use only these:

- `control` — **8px** — inputs, buttons, chips, small controls
- `surface` — **14px** — cards, sheets, dialogs, panels
- `full` — avatars, pills, badges

14px is deliberately not a framework default. It is cheap distinctiveness that
costs nothing to maintain.

**These are new token names, not overrides of Chakra's `xs`/`md`.** That is
deliberate and it matters: `md` alone has 32 existing call sites, and
redefining Chakra's `md` from 6px to 14px would silently reshape all of them
the moment the token landed, with no diff at the call site to review. New names
force P5 to migrate the 126 non-`full` call sites one at a time, deliberately.

Chakra's own radius keys stay resolvable so nothing breaks mid-migration, but
using one in a component after P5 is a review failure — same rule as spacing.

### 3.5 Density

Same components, two sizes, selected once per app at the recipe level rather
than per call site.

| | `app/` | `admin/` |
|---|---|---|
| Control height | 48px | 36px |
| List / table row | 56px | 40px |
| Screen gutter | 16px | 24px |
| Touch target floor | 44px (`sizes.touch`) | 32px |
| Icon default | `icon.md` (1.5rem) | `icon.sm` (1.25rem) |

### 3.6 Elevation

**Tonal surface plus a 1px hairline is the primary depth cue.** Shadow is
reserved for things that genuinely float above the page: dialog, drawer,
popover, toast, and any floating action control.

- Cards get **no shadow**. They get `surfaceContainer.low` (or `.DEFAULT` when
  nested one level) and a `border` hairline.
- Dark mode uses tonal only. Shadows barely register on dark surfaces, and
  pretending otherwise produces muddy edges.
- **`shadows.card` is retired.** Under this direction it has no consumer.
  Removing it means editing both `semantic.ts` copies and re-running the
  byte-identical check.
- The remaining role-named shadows (`popover`, `dialog`, `drawer`) get their
  consumers here: P5 retargets the numeric `boxShadow: "md"` at
  `app/src/theme/recipes.ts:36,70,122,145` and `admin/src/theme/recipes.ts:36,70,122`.

**Carried from P2 and binding:** no dark surface lighter than `gray.600`. Dark
`outline` (`gray.400`) measures 3.02:1 on `surfaceContainer.highest`, the
tightest margin in the ladder; a lighter surface breaks it.

### 3.7 Colour

**No second brand colour.** M3's `tertiary` role stays skipped, as P2 recorded.
The palette is pasture green, neutrals, and the functional `warning` / `danger`
/ `info` roles.

Green appears in exactly three places:

1. The primary action of a screen region.
2. Selected / active navigation state.
3. The winning value in a comparison (P6).

Everything else that is green today becomes neutral surface and neutral text.

`success` and `primary` resolve to the same ramp steps in `semantic.ts` and
stay that way — the brand colour *is* green, and splitting them would invent a
distinction users cannot see. The consequence is that **P6 must not express
"this one is better" with colour alone**: it uses weight, plus a green rule or
dot, plus a text label. WCAG requires this independently; here it also keeps
green meaning one thing.

### 3.8 Contrast floor above AA

`app/` is used outdoors in direct sunlight. Light-mode body text targets
**7:1**, not AA's 4.5:1.

Concretely this resolves the live hazard P2 recorded: light `muted` is
`gray.500`, which measures 3.81:1 on `surfaceContainer.high` and 3.27:1 on
`.highest`. It is inert only because nothing renders on the tonal levels yet —
the first muted text placed on one ships an AA failure, and this direction
puts content on tonal surfaces everywhere.

**Ruling:** light `muted` moves `gray.500` → `gray.600`.

The exact ratios for `gray.600` against `white`, `surfaceContainer.high` and
`.highest` have **not** been measured yet. Measuring them, and recording the
table the way P2's plan did, is a P5 acceptance criterion — not an assumption
this document is making.

### 3.9 Motion

Five things animate. Nothing else.

1. **Screen transitions** in `app/` — shared-axis, `springs.standard.spatial.default`.
2. **Sheet and dialog enter/exit** — `springs.expressive.spatial.default`.
3. **Navigation indicator** — `springs.expressive.spatial.fast`.
4. **The result appearing** — rise 8px + fade, `springs.expressive.spatial.default`, once.
5. **Press feedback** — `scale(0.98)`, 100ms, `durations.quick`.

Rules:

- **No hover-driven animation in `app/` at all.** Hover does not exist on the
  device this app is used on, and hover-only affordances are a defect there.
- **No count-up / odometer number animation.** It is a gimmick, it fights the
  purpose of tabular figures, and it delays the answer.
- Everything runs under `MotionConfig reducedMotion="user"`, wired at each app
  root by P3 together with installing `motion`.
- Colour and opacity transitions stay CSS, using `durations` and `easings`
  from `tokens.ts`. Anything spatial uses the springs.

### 3.10 Focus

Not covered by the original brief's checklist beyond "visible focus", but it is
one of the details that separates considered from generic, and it is the
keyboard user's entire experience of `admin/`.

- `:focus-visible` only — never `:focus`. A mouse click must not leave a ring.
- One treatment everywhere: a 2px `primary` ring at 2px offset, on top of
  whatever the control's own border is. Not a colour swap, not a shadow.
- The ring is the one place green appears outside §3.7's three, because it is
  state, not decoration.
- It must clear 3:1 against **both** the control and the surface behind it.
  Measured in P5 alongside §3.8's table.
- Never removed for aesthetics, including on custom-styled inputs and on the
  avatar trigger P4 builds.

---

## 4. Restraint — the six rules

Samuel identified restraint as the hardest part, unprompted. These rules
generalise four concrete removals agreed on the calculator flow.

1. **Green is a signal, not a surface.**
2. **One container per depth level.** A card earns its border only when it has
   a visible peer. On mobile the screen edge is the boundary.
3. **No hover-only affordance in `app/`.**
4. **One primary action per region.** Everything else is secondary and sits
   below the primary, quieter. **Ruled 2026-08-03 after testing the calculator
   slice on a phone:** a secondary action is *always rendered* and `disabled`
   when it has nothing to act on — never conditionally mounted. A button that
   appears once a form goes dirty shifts everything below it, which reads worse
   than a permanently visible quiet one. Do not move secondary actions into a
   header row invented for the purpose: a heading that exists only to give a
   button somewhere to sit is not restraint. Screens get a heading when the
   heading earns its place, and the calculator's form does not need one — the
   nav already says where you are.
5. **Read-only data is text, not a disabled field.**
6. **Separators or backgrounds, never both.**

### 4.1 The agreed removals, by file

These are the worked examples. P5 applies the rules everywhere, but these are
the ones already reviewed and signed off:

| File | Lines | What goes |
|---|---|---|
| `app/.../SPVResult.tsx` | 53–63 | Green header band — becomes a plain `cardTitle` on neutral surface |
| `app/.../SPVResult.tsx` | 84 | Green-tinted "Calcular para área" panel nested inside `Card.Body` inside `Card.Root` |
| `app/.../SPVResult.tsx` | 171 | Every value rendered in `pasture.600`/`700` — values become `text` |
| `app/.../SPVResult.tsx` | 162–163 | `transition` + hover background on every static result row |
| `app/.../SPVResult.tsx` | 118 | Bordered `Box` wrapper around the button group |
| `app/.../SPVResult.tsx` | 119–127 | "Comparar" outline button stacked above "Gerar PDF" |
| `app/.../SPVCalculator.tsx` | 116 | `Card` wrapping the form when the form is the only thing on screen |
| `app/.../SPVCalculator.tsx` | 152–161 | Known-PMS value as a `readOnly` `Input` styled as a disabled field — it is a displayed number, not an input |
| `app/.../SPVCalculator.tsx` | 203–211 | "Limpar formulário" ghost button permanently under the primary CTA |

---

## 5. The five things that decide "professional"

Sections 3 and 4 remove wrongness. They do not, on their own, produce the
reaction Samuel is aiming for. These five do, and each is a **named P5
deliverable with an acceptance criterion**, because P5 as originally specced
would ship "consistent but flat" and call it done.

### 5.1 One icon family

Current state, measured across `app/src` and `admin/src`:

```
26  react-icons/lu    (Lucide)
19  react-icons/md    (Material)
 4  react-icons/fi    (Feather)
 4  react-icons/fa6   (Font Awesome 6)
 3  react-icons/fa    (Font Awesome 5)
 1  react-icons/hi    (Heroicons)
```

Six families. Lucide's 2px open stroke sits beside Material's solid fill beside
Font Awesome's heavier grid, sometimes within one view. This is the single
largest unconscious "amateur" tell in the codebase — nobody names it out loud,
they just feel it.

**Ruling:** Lucide (`react-icons/lu`) only. It is already the majority, its
2px-stroke 24px grid matches the quiet direction, and it has the widest glyph
coverage of the six for the concepts these apps use. 31 imports migrate.

Icons render at one of the `sizes.icon` tokens — never a raw `px` — at the
per-app default in §3.5, with `icon.sm` for glyphs set inline with text.

**Acceptance:** a CI step fails on any `react-icons/` import that is not
`react-icons/lu`. It lives alongside the existing token-drift guard in
`design-tokens-ci.yml`.

### 5.2 Skeletons, not spinners

Current state: 20 files import `Spinner`; `Skeleton` is used essentially
nowhere for real content loading.

A spinner says "I don't know what's coming." A skeleton in the final layout
says "I know exactly, and it's nearly here." Perceived speed is what people
mean when they say an app feels *fluid*, and this costs no backend work.

**Ruling:**

- Any fetch that resolves into a **known layout** renders a `Skeleton` matching
  that layout's geometry — same row heights, same column widths, same count as
  the typical result. Covers: cultivar lists, admin grids
  (`CultivarsTable`, `PartnersGrid`, `BrandsGrid`, `PmsGrid`), cultivar
  details, comparison entries.
- `Spinner` survives in exactly two places: the in-place busy state of a
  control the user just activated (button loading), and full-app boot before
  any layout is known.
- Skeletons never pulse faster than 1.5s, and are suppressed under
  `prefers-reduced-motion`.

**Acceptance:** every list or grid screen in both apps shows a
layout-matching skeleton on cold load, verified in a browser, not only in tests.

### 5.3 The answer moment

The calculator's entire point is the number, and today its arrival is
plumbing: `SPVCalculator.tsx:90–94` runs `setTimeout(350)` and then
`scrollIntoView`. This is the one screen a first-time viewer judges.

**Ruling — `app/`, mobile:**

- The result surface enters with rise-8px + fade on
  `springs.expressive.spatial.default`, and the scroll begins **with** the
  animation rather than after a fixed 350ms timeout.
- Exactly one value is the headline, in `metric`. The others are `body` with
  `label` keys. Which value is the headline depends on plantation method and is
  a P5 decision to be recorded when it is made; the constraint is that there is
  exactly one.
- The form does not disappear — it recedes in emphasis (neutral surface, no
  border) so the result is unambiguously the point.

**Ruling — `app/`, desktop and `admin/`:** the sticky result column fades in
on `springs.standard.effects.default`. No layout shift, no scroll.

**Acceptance:** the `setTimeout` is gone, and pressing Calcular on a phone-sized
viewport produces one continuous motion, verified in a browser.

### 5.4 Empty, error and loading states

Neither app has a complete set. A first-time viewer hits an empty comparison
screen or a failed fetch and sees nothing, or a raw error string. Professional
is won and lost there, not on the happy path.

`EmptyState`, `ErrorState` and `LoadingState` are already in P5's component
list. This document fixes their anatomy:

- One Lucide icon, 32px, `muted`.
- Title in `cardTitle`.
- One line of body in `bodySm`, `muted`, explaining what to do next — not what
  went wrong.
- **At most one action**, and only when there is a real action.
- No illustration, no card border, no shadow. Centred in the region it
  replaces, not in the viewport.

Screens that must have all three: comparison (empty), cultivar list (empty and
no-search-results — distinct copy), every admin grid (empty and error), and
the offline state in `app/`.

### 5.5 Microcopy

Apple-level polish is substantially writing, and no phase owns it. Example:
`calculator.fillAllFieldsToast` is a generic "fill all the fields" where a
real message names the field that is missing.

**Rules:**

- Errors name the specific problem and the next action.
- Sentence case, not Title Case.
- No exclamation marks.
- No "Oops", no apology, no blame.
- Portuguese-first — the Portuguese string is written first and the others
  follow from it, never the reverse.
- Every new key lands in all three of
  `src/i18n/translations/{pt,en,es}.ts` in whichever app changes.

**Acceptance:** every user-facing string touched by P5 is reviewed against
these rules, and no new key ships in fewer than three locales.

### 5.6 Launch surface

Literally the first thing anyone sees, and it is currently default.

Measured defects in `app/`:

- `manifest.webmanifest` declares both icons as `"purpose": "maskable"` with no
  `"any"` variant. A maskable-only icon gets cropped wherever the platform
  wants an `any` icon. Both purposes must be declared.
- `theme_color` and `background_color` are hardcoded `#ffffff`. In dark mode
  the address bar and the splash flash white.
- `index.html:11` has a single unscoped `<meta name="theme-color">`. It needs
  two, media-scoped to `prefers-color-scheme`.
- `index.html:198` renders an inline first-paint splash using the 192px PNG.
  It exists, which is good; it must respect the colour scheme rather than
  assuming light.

`admin/`'s manifest has not been inspected in the same detail — P5 audits it to
the same checklist, and specifically checks it does not lock
`orientation: "portrait"`, which is wrong for a desktop-first app.

---

## 6. Component naming — settled

`design-system-refactor.md` proposes `SatorButton`, `SatorCard`, `SatorInput`.
The program spec proposes `EmptyState`, `FormField`, `PageHeader`. Two
conventions for one deliverable; the program spec deferred settling it to
"before P5 is planned."

**Ruling: unprefixed, role-named.** `PageHeader`, `PageContainer`, `AppShell`,
`EmptyState`, `ErrorState`, `LoadingState`, `FormField`, `SearchBar`, `Sheet`,
`DataTable`, `MetricRow`.

`SatorButton` / `SatorCard` / `SatorInput` are **dropped from the brief.**
Prefixing every component in a repository where everything is Sator is noise,
and wrapping Chakra primitives in a `Sator*` shell duplicates the recipe layer
P2 already built.

**Recipes style; components compose.** If the only thing a wrapper would do is
apply tokens, it belongs in `recipes.ts`, not in a new file.

---

## 7. Carried forward from P2

These were recorded in the program spec's P2 outcome as "must be written into
the P5 brief." They are resolved or assigned here:

| P2 item | Resolution |
|---|---|
| Light `muted` fails on tonal surfaces | §3.8 — moves to `gray.600`, ratios measured in P5 |
| Dark `outline` at 3.02:1 is the tightest margin | §3.6 — no dark surface lighter than `gray.600` |
| Role-named shadows have no consumers | §3.6 — `popover`/`dialog`/`drawer` retarget the numeric `boxShadow: "md"`; `card` is retired |
| 15 M3 `textStyle`s have no consumers | §3.2 — replaced by seven Sator roles |
| Tonal `surfaceContainer` levels have no consumers | §3.6 — they become the primary depth cue |
| `Sator*` vs unprefixed naming unresolved | §6 — unprefixed |
| `springs.ts` has no consumer | P3 owns wiring it; §3.9 assigns each spring a job |
| `app` on Chakra 3.31.0, `admin` on 3.33.0 | Still deferred. Not this document's scope, but P5 touches enough surface that aligning them first is the cheaper order |
| `design-tokens-ci.yml` does not guard `theme.test.ts` | Fold into the same workflow edit that adds the icon-family guard in §5.1 |

---

## 8. Correction to the program spec

The program spec's P6 section states that `ComparisonCard` omits `pricePerKg`
"along with `plantationLineSpacing`." **This is stale.** Both are present:
`app/src/features/calculator/components/ComparisonCard.tsx:48-51` renders
`pdf.pricePerKg`, and `:52-57` renders `pdf.lineSpacing` for the inline
plantation method. P6 planning should not chase this.

Everything else in P6's risk list stands, including the unresolved question of
where the five derived formulas live, and the requirement that comparison
entries carry a `resolvedBrandId` stamp.

---

## 9. Test case: the comparison screen (P6)

`comparison-system-refactor.md` is the one screen with a written product-level
redesign already specified, which makes it the useful check on this direction.

Under "quiet instrument" it resolves as: two neutral columns, no tinted
containers, metric rows in tabular figures, `label` keys against `metric`
values. The winner in each row is marked by **weight, a green rule, and a
text label** — never by colour alone (§3.7). The generated technical report
renders as plain `body` text in a section with a `sectionTitle`, not as a card
inside a card.

The direction holds on the hardest screen, which is the reason to trust it on
the easy ones.

---

## 9a. Enter-to-submit — stopped reproducing, cause never confirmed

**Status: no longer reproducing as of 2026-08-03, after commit `e73fc76`.**
Kept on the record rather than deleted, because the cause was never confirmed
and a bug that disappeared without a diagnosis can return.

Two candidate explanations, neither verified:

1. **`e73fc76` changed the form's DOM.** It removed a `<Button>` (the Clear
   form action) from a header row *above* every field and re-placed it *after*
   the submit button. If Firefox was resolving the form's default button to
   something unexpected, that edit would plausibly have changed the outcome.
2. **Stale Vite HMR state** across several structural edits, cleared by a full
   reload.

If it returns, the diagnostic detail and the ordered plan below still stand.

**Symptom, as observed by Samuel in Firefox at a 360px viewport:** pressing
Enter in the last form field moves focus to the "Calcular resultados" button
but does not activate it. The calculation does not run.

**Why that symptom is diagnostic:** focus only moves because
`focusNextField` ran (`app/src/utils/dom.ts`). That function is called from
`NumericField`'s `handleKeyDown` **only** when `onEnter === 'advance'`. So at
runtime the field resolves to `'advance'`, not the `'submit'` that
`NumericFields.tsx:44` should give the last field.

**Why it has not been caught:** `SPVCalculator.test.tsx` has a regression test
(`calculates when Enter is pressed in the last field`, commit `093f99c`) that
types into the price field, presses Enter, and passes. jsdom performs native
implicit submission correctly. **The test therefore protects jsdom's behaviour,
not the browser's** — it is a false green and should not be trusted as evidence
this works.

**Where to start next session, cheapest first:**

1. Confirm which field is actually last in the DOM at the time of the failure.
   `isCustom` swaps the PMS field between an input and static text, and
   `isInline` conditionally inserts the line-spacing field — the visual last
   field is not necessarily `pricePerKg`.
2. Log `onEnter` inside `NumericField.handleKeyDown` and read it in a real
   browser. If it is `'advance'` on the price field, the bug is in the prop
   chain. If it is `'submit'`, the early return is working and the bug is that
   Firefox is not performing implicit submission — in which case check whether
   the `motion.div` in `PressableFull` or Chakra's `Select.HiddenSelect`
   changes which control Firefox treats as the form's default button.
3. Whatever the cause, the fix needs a test that would fail in a real browser.
   A jsdom test cannot cover this class of bug.

**Do not** paper over it with a manual Enter-keydown handler that calls
`handleCalculate` directly. That duplicates native submission and leaves the
real defect in place.

## 10. What is explicitly not decided here

- Which single value is the headline `metric` on the result surface (§5.3).
  Depends on plantation method; recorded when P5 makes it.
- The measured contrast table for `gray.600` (§3.8) and for the focus ring
  (§3.10).
- Chakra version alignment between the two apps (§7).
- Anything about P6's formula placement or `resolvedBrandId` (§8).

---

## 11. Locked, do not relitigate

Carried from the program spec, restated so this document stands alone:

- `app/`'s `/profile` route is deleted and folds into an avatar-triggered
  account sheet (P4).
- Design tokens are duplicated byte-identical across both apps behind a CI
  `diff` guard. No shared package, ever.
- `app/` adopts M3 adaptive navigation (bar → rail → drawer), deleting
  `DesktopNav.tsx` (P3).
- Portuguese-first for user-facing strings; every new key goes into all three
  of `src/i18n/translations/{pt,en,es}.ts` in whichever app changes.

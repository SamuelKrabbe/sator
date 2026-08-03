# P2 kickoff prompt (paste into a fresh session)

---

Plan phase P2 of the Sator navigation + design-system program. Do not write
implementation code this session — the deliverable is a written plan.

Read `docs/superpowers/specs/2026-08-02-navigation-and-design-system-design.md`
first; it is the program entry point and assumes no prior conversation. Its
P2 section is what you are planning. Read the whole file, including the two
sections appended at the end on 2026-08-02 — they carry P1's outcome and the
items P1 explicitly deferred into P2 and later.

Use `superpowers:brainstorming` before planning, then `superpowers:writing-plans`
to produce the plan. Execution will happen in a later session via
`superpowers:subagent-driven-development`, so write the plan for a subagent that
has never seen this conversation: literal code for every step, exact values, and
a "Context for the implementer" block wherever a step is a composition rather
than a selection.

## State

Branch `development`, clean, everything through `5e54357`. Nothing is pushed to
`origin/main` — never merge to `main`, and do not offer it.

P0 (BRS restricted-sell) is complete and verified end to end against a real
backend. P1 (thirteen layout and accessibility defects) is complete: commits
`4dd8984`..`157893a`, whole-branch reviewed, both apps green.

## What P2 is

The token foundation. The locked decision, which is not open for
relitigation: design tokens are duplicated **byte-identical** across `app/` and
`admin/` behind a CI `diff` guard. There is no shared package and there will not
be one. The same file exists twice on purpose.

Two more locked decisions bind later phases, so do not design P2 in a way that
contradicts them: `app/`'s `/profile` route is deleted and folds into an
avatar-triggered account sheet (P4), and `app/` adopts M3 adaptive navigation
(bar to rail to drawer), deleting `DesktopNav.tsx` (P3).

## Carried into P2 from P1

P1 deliberately created plain exported constants instead of theme tokens,
because promoting them is P2's job. Both apps now have a `src/constants/layout.ts`:
`app/` exports `MOBILE_NAV_HEIGHT`, `MOBILE_NAV_TOTAL_HEIGHT`, `HEADER_HEIGHT`
and `HEADER_TOTAL_HEIGHT_MD`; `admin/` exports the first two. Decide explicitly
whether these become tokens in P2 or stay constants, and say why in the plan.

P1 also set a 44px touch-target floor on three controls, standardised
`zIndex="sticky"` over raw numbers, and settled on `color="primary"` /
`color="muted"` for nav active state. Whatever token names P2 introduces should
absorb these rather than compete with them.

## Constraints that bind the plan

- `app/` and `admin/` are independent. No shared package, no cross-app imports.
- Portuguese-first for user-facing strings; every new key goes into all three of
  `src/i18n/translations/{pt,en,es}.ts` in whichever app is changed.
- Feature modules are imported through their barrel `index.ts` only.
- Verification per app: `cd <app|admin> && npm test && npx tsc -b --noEmit && npm run lint && npm run build`.
- `admin` lint carries 5 pre-existing errors in the Chakra CLI-generated
  `src/components/ui/{color-mode,toaster}.tsx`. Do not plan to fix them; do
  require that the count not grow.
- If P2 is breaking, `VERSION` gets bumped via `./bump-version.sh` as soon as the
  breaking change lands. It almost certainly is not breaking — say so explicitly
  in the plan either way.

## Two warnings from P1, worth designing against

P1's plan shipped two real bugs in its own literal code, both caught only in
review: a safe-area inset that was double-counted (baked into a height *and*
added as padding under `box-sizing: content-box`), and a 44px touch target
attempted with `margin`, which sits outside the border box and does not enlarge
a hit area. When your plan hands an implementer literal CSS, verify the
arithmetic yourself rather than trusting the prose around it.

P1 also shipped a test that could not fail — a stubbed `matchMedia` made the
correct and the buggy branch render identically. For any test the plan
prescribes, state what a wrong implementation would do differently, so the
implementer can tell the test is real.

## Model assignment

Include a model-assignment table in the plan, as P1's has, with the reasoning
per task. Tasks carrying complete literal code can go to a cheap model; anything
requiring design judgment or a new test file in an app with thin coverage should
not.

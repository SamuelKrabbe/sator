# Design-direction kickoff prompt (paste into a fresh session)

---

Run a design-direction session for Sator's two frontends. **Do not write
implementation code this session, and do not write a plan.** The deliverable is
a written design direction that becomes P5's brief.

Use `superpowers:brainstorming`. This is a taste-and-product conversation, not
a technical one — the technical foundation is already built and is not the
constraint.

## The bar

Samuel's own words, 2026-08-03:

> "I want for people to look at my app and say 'Ohhh, it's like it was made by
> google or apple, for it's so good and professional and polished, and fluid
> etc'"

He means the **craft level**, not their visual language. He has explicitly
ruled that "keep the SATOR visual identity", which appears in the program spec
and in `design-system-refactor.md`, means **keep the brand — the green, the
name — not keep the current look.** Things are expected to change. Do not read
that line conservatively; a prior session did and was corrected.

He also flagged the part he expects to be hardest, unprompted: **restraint** —
what comes *off* the screen. Treat that as a first-class topic, not a closing
remark.

## Read first

- `design-system-refactor.md` (repo root) — the deeper brief this answers to.
  Written by Samuel. It is more specific than the program spec's summary, and
  where the two disagree, this one has already been ruled to win once.
- `docs/superpowers/specs/2026-08-02-navigation-and-design-system-design.md` —
  the seven-phase program. Read the **P2 design decisions** section and the
  **P2 outcome** section at the end; they carry what was built and what is
  deliberately still unused.
- `comparison-system-refactor.md` (repo root) — P6's brief. Not this session's
  scope, but it is the one screen with a written product-level redesign
  already specified, so it is a useful concrete test case for any direction
  you propose.

## Why this session exists

The seven-phase program never assigned the visual-direction decision to
anyone. P5 is specced as "component set and screen sweep" — token
substitution. Run as written it produces *consistent*, which is not
*considered*: it would make the current look uniform rather than better. This
session produces the missing input.

## State — what P2 built and left deliberately unused

P2 completed 2026-08-03 (commits `44bad61`..`4098dfa` on `development`,
nothing pushed). Each of `app/` and `admin/` now has
`src/theme/{tokens,semantic,springs,recipes,index}.ts`; `src/theme.ts` is
deleted. `tokens.ts`, `semantic.ts` and `springs.ts` are byte-identical across
the two apps and CI-guarded.

**Available today, with zero consumers, waiting for a direction to use them:**

- The full M3 15-style type scale as Chakra `textStyle`s
  (`display/headline/title/body/label` × `large/medium/small`). Nothing calls
  any of them.
- Tonal elevation: `surfaceContainer.{lowest,low,DEFAULT,high,highest}`.
  Nothing renders on them.
- Role-named shadows `card`/`popover`/`dialog`/`drawer`, while the recipes
  still use numeric `boxShadow: "md"`.
- M3 Expressive + Standard spring physics as typed, tested data
  (`springs.ts`). No animation library installed yet — P3 installs `motion`
  and wires `MotionConfig`.
- Full M3 colour roles: `on*` pairs, `*Container` tonal pairs, `outline` /
  `outlineVariant`, all measured against WCAG 2.2 AA.

**The single biggest thing standing between the current result and the bar:**
P2 inherited Chakra's `spacing`, `radii` and `fontSizes` scales **verbatim**,
reasoning that M3's 4dp grid already matches Chakra's. Defensible for a
foundation, but inheriting framework defaults is exactly what makes an app read
as templated. This is open, and `tokens.ts` is now the single place to
override it. Treat "should Sator have its own scale" as a real question, not a
settled one.

## The two apps are not the same product

They share no code. Conventions run in parallel only.

- `app/` — customer-facing, **mobile-first**, used almost entirely on
  smartphones, often outdoors, touch, one-handed. Large targets, readability,
  minimal cognitive load. Android and iOS both, respecting each platform's
  back/swipe model.
- `admin/` — **desktop-first**, office users, 1440/1920/ultrawide. Information
  density and productivity. Tablet welcome, mobile secondary.

A direction that ignores this split will produce one app that feels wrong.
Decide explicitly whether the two converge on one look or share a language
while diverging on density and layout.

## Locked, do not relitigate

- `app/`'s `/profile` route is deleted and folds into an avatar-triggered
  account sheet (P4).
- Design tokens are duplicated byte-identical across both apps behind a CI
  `diff` guard. No shared package, ever.
- `app/` adopts M3 adaptive navigation (bar → rail → drawer), deleting
  `DesktopNav.tsx` (P3).
- Portuguese-first for user-facing strings; every new key goes into all three
  of `src/i18n/translations/{pt,en,es}.ts` in whichever app changes.

## Questions this session has to answer

Not a checklist to march through — the shape of the conversation is yours. But
P5 cannot be planned until these have answers:

1. **Restraint.** What comes off each screen? Name specific things currently
   shown that should not be.
2. **Type.** Does Sator use the M3 scale as shipped, a subset of it, or its own?
   What is the hierarchy on a typical screen — how many levels, and where does
   emphasis come from (size, weight, colour, space)?
3. **Scale.** Own spacing/radius scale, or Chakra's? If own, what rhythm?
4. **Density.** Concretely different between `app` and `admin`, or the same
   components at different sizes?
5. **Elevation.** Tonal surfaces, shadows, or borders as the primary way depth
   reads — and does that answer differ between light and dark?
6. **Motion.** What actually animates, and what does motion communicate? The
   springs exist; using all of them is not the goal.
7. **Colour beyond the green.** There is no second brand colour today, which
   is why M3's `tertiary` role was skipped. Should there be one?
8. **Naming.** `design-system-refactor.md` says `SatorButton`, `SatorCard`;
   the program spec says `EmptyState`, `FormField`, `PageHeader`. Two
   conventions for the same deliverable. Settle it — this one is explicitly
   deferred to before P5 is planned.

## Known reference point

The toast recipe in both apps' `src/theme/recipes.ts` was already reworked to a
frosted-glass Apple-notification treatment (`whiteAlpha`/`blackAlpha` +
`backdropFilter: blur(20px) saturate(180%)`, `borderRadius: "2xl"`, layered
soft shadow). Samuel liked it and called it the seed for this whole idea. It is
a direction *sample*, not the scope, and not necessarily the answer — probe
whether it generalises before assuming it does.

## Output

A design-direction spec at
`docs/superpowers/specs/YYYY-MM-DD-visual-direction-design.md`, written to be
read by someone with no memory of the conversation. It should be specific
enough that P5's plan can be written directly from it: named values where a
value was decided, named rulings where a choice was made, and named open
questions where one genuinely remains.

Then stop. P5's plan is a separate session.

## Housekeeping

Branch `development`, clean. Never push. Never merge to `main`, and do not
offer it. P2's carried-forward P5 items are listed in the program spec's P2
outcome section — fold them into whatever this session produces rather than
letting them get lost.

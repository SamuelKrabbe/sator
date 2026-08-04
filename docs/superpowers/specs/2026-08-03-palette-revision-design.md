# Palette revision — measured rebuild of the green and neutral ramps

**Status:** approved and implemented 2026-08-03.
**Prompted by:** Samuel — "pasture green was my pick because agribusiness, but
I'm not a specialist."

This is a **refinement, not a rebrand.** The hue stays green. If the intent is
a different brand colour entirely, that is a larger decision than this document
makes, and it should be taken deliberately rather than as a side effect.

---

## 1. What's actually wrong

Three defects, all measured rather than judged. Converting the shipped ramp to
OKLCH:

| step | hex | OKL | chroma | hue | ΔL from previous |
|---|---|---|---|---|---|
| 50 | `#E8F6EC` | 96.0 | 0.020 | 154.9 | — |
| 100 | `#C6E8D0` | 90.0 | 0.048 | 154.6 | 6.0 |
| 200 | `#A3DABB` | 84.2 | 0.071 | 159.7 | 5.8 |
| 300 | `#80CC9F` | 78.3 | 0.100 | 157.1 | 5.9 |
| 400 | `#5EBD83` | 72.5 | 0.125 | 154.9 | 5.8 |
| 500 | `#3CAF68` | 67.2 | 0.147 | 152.6 | 5.3 |
| 600 | `#2F934F` | 58.9 | 0.138 | 150.3 | 8.3 |
| 700 | `#236C38` | 47.3 | 0.109 | 149.6 | 11.6 |
| 800 | `#174421` | 34.5 | 0.078 | 148.2 | 12.7 |
| 900 | `#0C1D0C` | 21.0 | 0.040 | 144.0 | 13.5 |

**Defect 1 — the steps are not steps.** Lightness moves 5.3 between `400` and
`500` but 13.5 between `800` and `900`. The light half of the ramp is crowded
to the point that `300`/`400`/`500` are hard to tell apart, while the dark half
jumps. A ramp exists so a designer can reach for "one step darker" and get a
predictable result; this one doesn't deliver that.

**Defect 2 — the hue drifts, and not smoothly.** 154.9 → 159.7 → 152.6 → 144.0.
It wanders 5° up, then 15° down, ending 11° from where it started. Tints and
shades of one colour should share a hue; these read as three related colours.
`900` at hue 144 is a different green from `200` at 159.

**Defect 3 — the useful step is in the wrong place.** Chroma peaks at `500`,
which measures 3.34:1 on white and is unusable as text. `600` measures 3.88:1
and fails AA — `semantic.ts` already carries a comment working around exactly
this. `700`, the step that has to carry text, is at 6.41:1, below the 7:1
outdoor floor the visual-direction spec sets in §3.8.

## 2. The finding neither of us expected

The green is not the weak link. **The neutrals are.**

`tokens.ts` declares `pasture`, `warning` and `danger` and inherits everything
else from Chakra's `defaultConfig`. Chakra 3's default `gray` is Zinc:

| step | hex | OKL | chroma | hue |
|---|---|---|---|---|
| 400 | `#a1a1aa` | 71.2 | 0.013 | 286.1 |
| 600 | `#52525b` | 44.2 | 0.015 | 285.8 |
| 900 | `#18181b` | 21.0 | 0.006 | 285.9 |

Hue 286 is blue-violet. Every surface, every hairline, every muted label and
the entire dark mode carry a faint cool cast, sitting under a green accent
136° away. Nothing is *wrong* per WCAG — it is why the product reads as a
competent generic dashboard rather than as one designed thing. It also works
against the brief: `app/` is read outdoors, and a cool grey looks colder and
flatter in daylight than a neutral that shares the accent's hue.

Almost nobody hue-matches their greys. That is the one real risk in this
proposal, and it is where its distinctiveness comes from.

## 3. Proposal

**Hold hue at 150 for both ramps.** Rebuild the green with even perceptual
lightness steps and a chroma curve that peaks where the colour is decorative,
not where it has to carry text. Re-hue the neutral from 286 to 150 at
**Zinc's exact lightness values**, changing only hue and chroma.

Holding the neutral's lightness is deliberate: every contrast relationship the
codebase has already measured and reasoned about is preserved to within 0.05,
so this cannot silently break an accessibility decision made in P2.

### Green

| step | now | proposed | on white |
|---|---|---|---|
| 50 | `#E8F6EC` | `#EAF8EC` | 1.10 |
| 100 | `#C6E8D0` | `#CAECCF` | 1.28 |
| 200 | `#A3DABB` | `#A6DCB0` | 1.56 |
| 300 | `#80CC9F` | `#82C991` | 1.96 |
| 400 | `#5EBD83` | `#61BA77` | 2.52 |
| 500 | `#3CAF68` | `#3BA059` | 3.30 |
| 600 | `#2F934F` | `#238343` | 4.77 |
| 700 | `#236C38` | `#146430` | **7.25** |
| 800 | `#174421` | `#104822` | 10.65 |
| 900 | `#0C1D0C` | `#0C2D15` | 14.98 |

Lightness now steps evenly (5.5–9.0 throughout instead of 5.3–13.5), hue is
constant at 150, and `700` clears the 7:1 outdoor floor for the first time.
`900` stops being near-black: at OKL 26.5 with chroma 0.058 it is legibly a
dark green rather than a green-tinted black.

### Neutral

| step | now (Zinc) | proposed |
|---|---|---|
| 50 | `#fafafa` | `#F9FAF9` |
| 100 | `#f4f4f5` | `#F2F5F3` |
| 200 | `#e4e4e7` | `#E2E6E2` |
| 300 | `#d4d4d8` | `#D1D6D2` |
| 400 | `#a1a1aa` | `#9DA49E` |
| 500 | `#71717a` | `#6D756E` |
| 600 | `#52525b` | `#4E554F` |
| 700 | `#3f3f46` | `#3B423C` |
| 800 | `#27272a` | `#232924` |
| 900 | `#18181b` | `#151A16` |

## 4. Measured pairings

Every pairing `semantic.ts` actually resolves, both palettes, so the change can
be judged rather than trusted:

| pairing | now | proposed | floor |
|---|---|---|---|
| `primary` on `bg`, light | 6.41 ✗ | **7.25** | 7.0 |
| `primary` on `bg`, dark | 7.66 | 7.39 | 7.0 |
| `text` on `bg`, light | 14.89 | 14.85 | 7.0 |
| `text` on `bg`, dark | 16.12 | 16.06 | 7.0 |
| `muted` on `bg`, light | 7.73 | 7.67 | 4.5 |
| `muted` on `surfaceContainer.high`, light | 6.09 | 6.09 | 4.5 |
| `muted` on `surfaceContainer.highest`, light | 5.23 | 5.21 | 4.5 |
| `muted` on `bg`, dark | 6.91 | 6.92 | 4.5 |
| `muted` on `surfaceContainer.highest`, dark | 3.02 ✗ | 3.01 ✗ | 4.5 |
| `outline` on `surfaceContainer.highest`, dark | 3.02 | 3.01 | 3.0 |
| `onSecondaryContainer` on `secondaryContainer`, light | 13.25 | 11.71 | 4.5 |
| `onSecondaryContainer` on `secondaryContainer`, dark | 8.41 | 8.32 | 4.5 |
| `onPrimary` on `primary`, light | 6.41 | 7.25 | 4.5 |

**This table discharges the open P5 acceptance criterion** in §3.8 of
`2026-08-03-visual-direction-design.md`, which recorded that the `gray.600`
ratios "have not been measured yet."

### A separate defect this measurement exposes

**Dark `muted` on `surfaceContainer.highest` fails AA today: 3.02:1.** The
visual-direction spec checked that pair only as `outline`, where the floor is
3:1 and it passes by 0.02. As *text* the floor is 4.5:1 and it does not pass.
The palette change neither causes nor fixes it.

The fix is one token: dark `muted` moves `gray.400` → `gray.300`, which
measures **5.21:1** on `surfaceContainer.highest` and 11.97:1 on `bg`. This is
independent of the palette decision and should land either way.

## 5. Cost to adopt

Small, and smaller than it looks.

- `app/src/theme/tokens.ts` gains a `gray` block and its `pasture` values
  change. `cp` to `admin/`. The CI `diff` guard covers it.
- `app/src/theme/theme.test.ts` pins `pasture.700` as the AA-passing step with
  a hardcoded rationale in a comment — that comment and the surrounding
  assertions need updating, since the reason changes from "6.41, .600 fails" to
  "7.25, clears the outdoor floor."
- **No component churn.** The 34 hardcoded `pasture.*` references across
  `app/src` are token *names*, not hex values, so they all follow
  automatically.
- Overriding `colors.gray` alongside `defaultConfig` needs verifying — Chakra 3
  merges token blocks, but this repo has never overridden an inherited scale,
  so it is an assumption until a test asserts a resolved `gray.600`.
- `app/index.html` and the web manifest `theme_color` need checking for a
  hardcoded brand hex.

## 5a. What landed

Implemented as specified, plus two things the browser check turned up:

- `pasture.900` is now legibly green rather than green-black, which made the
  full-bleed brand gradient behind `SignIn` and `AcceptTerms` read as a green
  wash. Both moved to a tonal `surfaceContainer` → `bg` gradient. §3.7 allows
  green in exactly three places and a page-background wash is not one of them;
  M3 puts auth surfaces on tonal elevation, not brand colour. `ProfilePage`
  has the same gradient and was left alone — P4 deletes it.
- `CultivarDetails.tsx` hardcoded Zinc hexes for its share-image canvas, which
  cannot read tokens. Repointed at the new neutrals. Its `muted` value was
  already stale — it used `gray.500` where `semantic.ts` says `gray.600`.

Verified: 127 tests, `tsc`, eslint and `npm run build` all pass in `app/`;
`admin/`'s 101 tests and 27 theme tests pass. Both modes checked in Firefox.

**`admin/` eslint is red, and was before this change** — 5 errors in
`src/components/ui/color-mode.tsx` and `toaster.tsx`, neither touched here.

## 6. What this does not decide

- Whether green is the right hue at all. It stays green here because the brand
  is deployed at `calculadoraspv.com.br` and the domain reads as agricultural.
  A different hue is a rebrand and needs its own conversation.
- Anything about `warning` and `danger`, which are untouched and still carry
  their own unrelated hue drift.
- Whether P3 should land before or after this. The palette change is
  token-only and does not conflict with P3; either order works.

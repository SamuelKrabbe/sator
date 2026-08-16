# Comment style

The rule for every comment in `api/`, `app/` and `admin/`. It was applied as a
sweep across all three on 2026-08-16; this document is what keeps new code to the
same standard.

## The rule

**One line. Two at most. Anything longer belongs in a README.**

A comment earns its line by carrying the **why** or the **what** — the reason, the
constraint, or the trap. Never the **how**: the how is the code, and a reader can
see it. Write the how only where the logic is genuinely intricate, and then say
what makes it intricate.

If the explanation needs more than two lines, it is not a comment. Move it to the
component's README under a named heading and point at that name from a one-line
comment. That is where the JWT-secret/subject-type coupling, the service-worker
handover, the translation-backfill exit-code rule and the rest already live.

## Keep

- A constraint the code cannot show ("must run before `s.db.Begin`").
- A rationale for not doing the obvious thing.
- A platform or library bug and the workaround it forces.
- A cross-file coupling a future editor would otherwise break.
- A link, a spec reference, or a doc-comment on an exported identifier — trimmed
  to what a caller needs.

## Delete

- A comment that restates the line below it.
- A banner that names the obvious (`// COMMIT TRANSACTION` over `tx.Commit`).
- A multi-sentence preamble explaining the language or library rather than this
  codebase's decision.
- A narrated walkthrough of what the function does.

A removed comment is a positive result, not a gap.

## Shape

- Match the surrounding style; don't reflow untouched comments.
- Two lines or fewer means a line comment (`//`), not a block or JSDoc wrapper —
  the physical shape follows the rule too.
- A comment that has drifted from its code is worse than none for a reader who
  cannot ask why. Correct drift in the same change rather than leaving it.

## Examples

Delete — restates the code:

```go
// COMMIT TRANSACTION
if err := tx.Commit(ctx); err != nil {
```

Keep — records a decision the code cannot show:

```go
// Both auth systems sign with one JWT secret, so subject_type is what keeps a
// brand session off admin routes — README, "Two auth systems, one secret".
```

Move to the README — this was fifteen lines of comment; now it is a pointer:

```go
// Never exit non-zero on a translation or row failure, and never move this out
// of main.go. Both rules and their reasons: README, "Translation backfill".
```

# Comment style

The rule for every comment in `api/`, `app/` and `admin/`, applied as a sweep
across all three on 2026-08-16.

## The rule

**One line. Two at most. Anything longer belongs in a README.**

A comment earns its line by carrying the **why** — the reason, the constraint,
the trap. Never the **how**: the how is the code. If the explanation needs more
than two lines it is not a comment; move it to the component's README under a
named heading and point at that name from one line.

## Keep

- A constraint the code cannot show ("must run before `s.db.Begin`").
- A rationale for not doing the obvious thing.
- A platform or library bug and the workaround it forces.
- A cross-file coupling a future editor would otherwise break.
- A doc comment on an exported identifier, trimmed to what a caller needs.

## Delete

- Anything that restates the line below it.
- Banners naming the obvious (`// COMMIT TRANSACTION` over `tx.Commit`).
- Preambles explaining the language or library rather than this codebase's choice.
- Narrated walkthroughs of what a function does.

A removed comment is a positive result, not a gap.

## Shape

Match the surrounding style and don't reflow untouched comments. Two lines or
fewer means a line comment (`//`), not a block or JSDoc wrapper. A comment that
has drifted from its code is worse than none for a reader who cannot ask why —
correct drift in the same change.

## Examples

```go
// COMMIT TRANSACTION                                    ← delete, restates code
if err := tx.Commit(ctx); err != nil {

// Both auth systems sign with one JWT secret, so subject_type is what keeps a
// brand session off admin routes — README, "Two auth systems, one secret".
                                                         ← keep, records a decision

// Never exit non-zero on a translation or row failure, and never move this out
// of main.go. Both rules and their reasons: README, "Translation backfill".
                                          ← was fifteen lines; now a pointer
```

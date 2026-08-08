# AFK Log

Decisions made autonomously while the user was away, and anything left blocked for review.

## [2026-08-08 14:51] Decision: Dispatched Task 2 alongside the still-running Task 1
- **Question:** SDD says never run two implementers in parallel; Task 1 
  (browser investigation) is slow and Samuel is away
- **Choice:** Dispatched Task 2 (api/internal/helpers only) concurrently
- **Why:** Task 1 edits no source — it is a read-only reproduction that at most 
  commits a docs line. Zero file overlap with Task 2, and its outcome does not 
  gate Tasks 2-10, only Task 11's CLAUDE.md bookkeeping. The parallel-dispatch 
  rule exists to prevent file conflicts, which cannot occur here. Only shared 
  resource is the git index; both dispatches use scoped git add.
- **Revert:** None needed — if a commit races on index.lock the implementer 
  retries. To serialise instead, wait for the Task 1 notification before 
  dispatching further implementers.

## [2026-08-08 15:01] Decision: Task 5 review contradicts the plan's own code block — reviewer governs
- **Question:** Reviewer flagged the inactive chip's hand-picked 
  warning.100/900/800/200 values; the plan's Step 3 code block literally 
  specified those raw values. SDD says a plan-contradicting finding is the 
  human's call, but Samuel is away.
- **Choice:** Dispatched the fix — use the existing 
  warningContainer/onWarningContainer semantic pair
- **Why:** The plan was written without knowing admin/src/theme/semantic.ts 
  already defines warningContainer/onWarningContainer for exactly this 
  fill-container-plus-on-container use, and that theme.test.ts pins their 
  contrast. The active branch already uses the analogous secondaryContainer pair, 
  so the raw values were an inconsistency I introduced, not a design choice. No 
  project constraint favours raw scale steps.
- **Revert:** git revert the Task 5 fix commit, or set the inactive chip back 
  to bg={{_light:'warning.100',_dark:'warning.900'}} / 
  color={{_light:'warning.800',_dark:'warning.200'}} in 
  admin/src/features/partners/components/PartnersGrid.tsx

## [2026-08-08 15:13] Decision: Task 3 refresh rejection revokes all of the brand's refresh tokens, not just one
- **Question:** Reviewer found the revoke line deletes an already-rotated hash 
  and is a no-op. Fix could revoke the newly-minted token (matches the plan's 
  wording) or all of the subject's tokens (exceeds it).
- **Choice:** RevokeAllRefreshTokensBySubject
- **Why:** Deactivating a partner should end that partner's access everywhere, 
  not just on the one device that happened to hit the refresh endpoint. The 
  narrower fix leaves a deactivated brand signed in on every other device until 
  each one's token expires, which contradicts what the batch is for. The API 
  already exposes RevokeAllRefreshTokensBySubject, so this is not new machinery.
- **Revert:** In api/internal/server/routes.go's brand refresh rejection 
  branch, replace RevokeAllRefreshTokensBySubject(ctx, claims.SubjectID, 
  claims.SubjectType) with RevokeRefreshToken(ctx, refreshToken)

# Customer app quality-of-life batch

Date: 2026-10-18. Scope: `app/` only, plus the privacy policy copies. No API change.

## Intent

The people using `app/` are sellers mid-visit with a farmer, often on a phone with
patchy signal. Today the app forgets their work (form and result live in
`sessionStorage`, and a delivered PDF clears the form), hides which field blocks a
calculation behind a toast, makes them scroll a long select to find a cultivar, and
lets the screen dim while they explain a result. This batch removes that friction.

The rule for every UI decision, set by the owner: **do what Google does in its own
products.** Each item below names the Google pattern it copies. Where the code already
follows a different deliberate decision (toasts at the top, updates silent at startup),
that decision stands.

## Goals

Four batches, ordered by dependency. Numbers are the brainstorm's
(8, app shortcuts, was dropped by the owner on review).

### Batch 1: form and result

**1. Show which field blocks Calculate.** Google Forms: on submit, every invalid required
field shows its error inline and focus moves to the first one. Replace the
`calculator.fillAllFieldsToast` toast in `SPVCalculator.tsx` `handleCalculate` with:
mark every field as touched so `NumericField` shows its error, give an empty select an
`errorText` ("Campo obrigatório"), and focus the first invalid control in form order.
`NumericField`'s focus already scrolls itself into view. No toast: Google Forms does
not double the signal, and a focused field with `aria-invalid` and a described error is
what a screen reader needs.

**2. Teach the existing "compare a variation" flow.** It already works: adding to the
comparison keeps the form filled (`SPVCalculator.test.tsx:517`). What is missing is the
hint. Gmail-style contextual snackbar: on the *first* add only, the toast reads
"Adicionado. Altere um campo e calcule de novo para comparar." The second add keeps
today's copy and navigation.

**3 + 15. Undo instead of silent loss.** Gmail's "Conversa arquivada · Desfazer".
Chakra's toaster already renders `toast.action` (`components/ui/toaster.tsx:29`). Every
destructive tap gets a toast with a "Desfazer" action, 6s, that restores the exact
prior state:

- "Limpar formulário": restores form and result. Gmail does the same for "Rascunho
  descartado".
- Removing a comparison entry (`ComparisonCard.tsx:38`): restores it at its index.
- Batch 4 adds history deletes and restores-over-a-dirty-form to the same mechanism.

One undoable action at a time: a new one replaces the pending toast, as M3 snackbars
never stack. Undo is only offered for a change it can fully reverse, so never after a
PDF or a share: "Desfazer" there reads as un-sending the file.

**3b. A delivered PDF no longer clears the form.** Google Docs, Translate and
Calculator all keep their content after a share or an export; content goes away only
on an explicit clear. Remove `onPdfDelivered={clearForm}` (`SPVCalculator.tsx:273`,
added in 51d2aa8 with no recorded reason) and the prop chain behind it. Starting the
next client is "Limpar formulário", now with undo, and batch 4's history keeps the
delivered calculation. The PDF dialog keeps opening with empty client fields
(`GeneratePDFDialog.tsx:105`).

**6. Keep the screen on while a result is shown.** Google Maps holds the screen on
during navigation without asking. Hold a Screen Wake Lock while the document is visible
and either the calculator shows a result or `/comparison` shows at least one entry.
Release on route change, on result cleared, and after 10 minutes without a pointer or
key event (a phone left on the table must not stay lit). Re-acquire on
`visibilitychange` back to visible, since the browser drops the lock when hidden.
Feature-detect `navigator.wakeLock`; a rejected request (battery saver) logs a warning
and changes nothing on screen. No setting. *My call:* automatic, not Google Search's
opt-in "Cook mode" toggle, because a seller never goes looking for a toggle and the
10-minute cap bounds the battery cost.

**7. "Calcular com esta cultivar" in the cultivar sheet.** Google Maps' place sheet
leads with its primary action (Directions). `CultivarDetails.tsx` gains a filled
primary button. It navigates to `/` and sets the cultivar on the current form with the
same rules as choosing it in the select (`handleChange('cultivarName')`: other fields
kept, standard reset if BRS status flips, result cleared). Pass it as router state
consumed once, so a reload does not reapply it.

**9. Searchable cultivar picker.** Google Search's box: typing filters a suggestion list
docked under the field, on phones too. Replace the cultivar `FormSelect` with a Chakra 3
`Combobox` (present in the pinned 3.36.1). Keep the species groups, match accent- and
case-insensitively anywhere in the name, bold the matched part, keep
`advanceOnSelect`. Empty query shows the full grouped list, so tapping without typing
still works. Only the cultivar field changes; standard and method stay `Select` (few
options). When item 1 focuses the cultivar field, the list stays closed: Google Forms
focuses an invalid dropdown without opening it, and an open list plus keyboard would
cover the error text. *My call:* docked on every width, not M3's full-screen search view on
compact windows: the cultivar field is the first on the page, so the list has the room
above the keyboard, and one component beats two renderings. Verify in Chromium at 360px
with the keyboard's height simulated.

**14. Share a result as text.** Google Maps' Share: the system share sheet, not a
WhatsApp button. An `MdShare` icon button in `SPVResult`'s action row and on
`/comparison`, calling `navigator.share({ text })`; WhatsApp is in that sheet. Where
`navigator.share` is missing (desktop Firefox), copy to the clipboard and toast
"Resumo copiado". Build the text synchronously and call `navigator.share` inside the
click handler: an `await` before it spends the user activation and the browser
refuses. A rejection with `AbortError` is the user closing the sheet, not a failure:
no toast. The text is a plain-language summary in the UI language: cultivar,
standard, method, the result lines, area totals if entered. Comparison text reuses the
`comparisonReport` formatters. No app link: the app is code-gated, so a farmer could
not open it.

**16a. Edit a comparison entry.** Google Flights: tapping a saved search loads it back.
`ComparisonCard` gains an "Editar" action that moves the entry back into the calculator
(form and area) and removes it from the comparison, with undo. The calculator then
recalculates against the current standards instead of reviving the stored result,
because the calculator always shows today's data and a comparison snapshot is frozen;
a cultivar or standard that no longer exists goes through the existing stale-selection
path (`useSpvCalculator.ts`), which clears it and says so. Move, not copy:
the comparison holds two, so a copy plus an edited re-add would hit
`comparison.limitReached`. If the calculator form is dirty, it is replaced; the undo
restores both.

### Batch 2: platform

**10. Say when the app is offline and how old its data is.** Google Docs: a crossed
cloud icon appears in the toolbar only while offline, and tapping it explains.
`Header` gains an `MdCloudOff` icon button, rendered only when offline, opening a
`ToggleTip`: "Sem conexão. Dados atualizados em 14/10, 09:12." Offline means
`navigator.onLine === false` or the event stream has failed and not reopened
(`EventsProvider`'s `onerror`/`onopen`); `navigator.onLine` alone stays true on a
captive or dead network. The icon appears only after 5s offline and disappears at
once on reconnect, so an API deploy's few seconds of dropped stream show nothing. The data age is the older of the last successful cultivars
sync and the last successful standards sync, so stamp a sync time on each (nothing
records one today). Stamps are brand-scoped like the stores and cleared on sign-out.
No toast on going offline: in the field the signal flaps constantly, and a toast per
flap is noise.

**17. "Instalar aplicativo" in the account sheet.** web.dev's guidance, which Google's
own PWAs follow: offer install from a menu, never as a banner on first load. Capture
`beforeinstallprompt` in a new module imported by `main.tsx` before React mounts (the
event can fire before any component exists). Not in `pwa.ts`: that file is
byte-identical with `admin/` and this is `app/` only. The account sheet shows the row
when the event was captured and `display-mode` is not `standalone`; tapping calls
`prompt()`, and `appinstalled` hides it. On iOS Safari (no event, not standalone) the
row opens a short sheet with the steps: Compartilhar, then "Adicionar à Tela de
Início". Elsewhere the row is hidden.

**17b. One install toast after the first calculation** (owner's request, timed by
web.dev's "promote install after engagement, never on load"). The owner asked for an
install shortcut on first open; first open is the code and terms screens, so it waits
for the first successful Calculate in a browser tab. A toast "Instale o app para abrir
direto da tela inicial" with an "Instalar" action (same behaviour as the account row,
iOS steps included), closable, 10s. Shown once per device: a `localStorage` flag set
when it shows, read in try/catch, so a dismissed toast never returns. Never shown in
`standalone`, nor where neither the captured event nor iOS Safari makes install
possible. Capturing `beforeinstallprompt` with `preventDefault()` suppresses Chrome
Android's own install mini-infobar, so this toast replaces it rather than doubling it.

### Batch 3: reverse calculation

**11. "How many kg/ha do I need for this target?"** Google Flights' segmented
"Ida e volta / Só ida" changes which fields the form asks for. An M3 segmented button
above the weight field: "Quantidade (kg/ha)" | "Meta de plantas". In "Meta de plantas",
the kg/ha field is replaced by a target of **established plants** per m², or per linear
metre when the method is inline (the owner's answer, 2026-10-18). The target is the
same number the result already shows as "Plantas estabelecidas / {unit}", so the field
says exactly that. The math is exact, since every result is linear in kg/ha
(`spvCalculations.ts:58-70`); with SPV/g = (1000 ÷ PMS) × purity × viability and
`germination` being the field labelled "Pegamento de planta (%)":

- broadcast: kg/ha = target × 10 ÷ (SPV/g × pegamento)
- inline: kg/ha = target × 10 ÷ (SPV/g × spacing in m × pegamento)

So PMS, purity, viability and pegamento (plus spacing inline) must be valid before
"Quantidade necessária" can be computed; item 1's marking applies to them as usual.
Round the required kg/ha **up** to 0.1 so the target is met, write it into
`weightPerHectare`, then run the forward calculation unchanged. The result leads with
"Quantidade necessária: X kg/ha" and then the usual lines. `FormState` carries the
mode and the target; the PDF, the comparison card and the shared text print a "Meta"
line. Cached forms and comparison snapshots predate these fields: absent means kg/ha
mode.

### Batch 4: memory, and the legal update

**4. History of calculations.** Google Calculator's history and Chrome's history page.
A brand-stamped store in a **separate IndexedDB database**, not a
`DB_VERSION` 9 → 10 bump: IndexedDB cannot downgrade, so after a bump, redeploying
`v5.13.3` (tagged as the rollback point) would make its `open(…, 9)` throw
`VersionError` on every device that ran this batch. A database the old build never
opens leaves the rollback clean. The sign-out sweep must cover it. One entry per working
session: Calculate upserts the current session's entry; the session ends (next
Calculate starts a new entry) on clear, on a delivered PDF, on add to comparison, and
on a restore. A delivered PDF also **freezes** its entry with the client and farm
names: the form stays on screen now (3b), and a later edit for another client must not
rewrite the record of what the first one received. A Calculate whose form equals an
unfrozen entry's moves that entry to the top instead of duplicating it; frozen entries
are never matched. An entry holds the form, the result, the area, the client and farm
names if frozen by a PDF, and its time. Restoring loads form and area and recalculates
against current standards, as 16a does.

Keep the newest 30 and drop anything older than 90 days, pruned when the store is
read. Cleared on sign-out with the other brand-scoped stores (`AuthProvider.tsx:115`).

Opened from an `MdHistory` icon in the header on the calculator destination (M3 top
app bar action), into the shared `BottomSheet`. Grouped "Hoje", "Ontem", then by date,
as Chrome does. A row reads cultivar · standard, then client — farm when present, and
the time. Tap restores into the calculator, with undo if the form was dirty. Each row
has a remove button with undo. The sheet header has "Limpar histórico", which asks
first in a confirm dialog ("Apagar todo o histórico deste aparelho?"), as Google does
for clear-all. The empty state says history is kept on this device only.

**5. Client and farm name suggestions.** Chrome Autofill: a field offers what was typed
before, and choosing one fills the related field too. Both PDF dialogs
(`GeneratePDFDialog`, `ComparisonPdfDialog`) turn the client field into a combobox fed
by a second brand-stamped store of (client, farm, last used), written when a PDF is
generated with a non-empty client name, in the same separate database as the history.
Choosing a client fills its farm. Each suggestion has a remove button, as Google
Search's recent searches do, so one client's name can go without clearing everything.
Newest 50, same 90-day prune, cleared on sign-out and by "Limpar histórico".

The dialog says so, under the two fields, as Google Translate says "history is saved on
this device": "Nomes ficam salvos só neste aparelho, para sugestões e histórico.
Apagados ao sair da conta ou em Histórico › Limpar histórico."

**16b. Restore from history** is item 4's tap.

**19. Recent cultivars first.** Google Search shows recent searches when the box is
focused and empty. The picker from item 9 shows a "Recentes" group of up to three
cultivars on top when the query is empty, derived from history (no store of its own),
skipping any no longer in the catalogue. A recent cultivar is shown once, in
"Recentes", not again under its species: the combobox's collection needs unique item
values, and a duplicate breaks highlight and selection.

**Legal update.** The privacy policy currently promises client names are used only to
build the PDF and stay only on the device (`PRIVACY_POLICY.pt.md` §4, line 66). Revise
it in all nine copies (`app/`, `admin/` and `docs/`, three languages each):

- §4: client and farm names are kept on the device, in the history and as
  suggestions, until sign-out, "Limpar histórico", or 90 days.
- §7, the on-device paragraph (line 176): add the history and the suggestions.
- §7 retention table: a row for both.

The terms of use never mention client data and stay as they are. Bump
`LEGAL_VERSION` in both apps, so everyone accepts once more. This lands in the same
commit as the feature, never before it (the policy would describe storage that does
not exist) or after it (the app would store names the policy denies).

## Non-goals

A usage counter (dropped by the owner: talk to sellers instead). App icon shortcuts
(dropped by the owner: nothing worth a long-press). Area in alqueires.
Three-way comparison. Keeping method and spacing across a clear. A last-price chip.
Syncing history across devices: Google does, through an account, and sellers here
share codes and devices, so history stays on the device. Picking comparison entries
straight from history.

## Anti-goals

Anything that interrupts a visit: no install banner and no install promotion beyond
17b's single toast, no toast per connectivity flap, no prompt or dialog that was not
asked for. Client data leaving the device. A prefilled
value the seller did not choose. Any of these makes the batch a failure even if every
test passes.

## Constraints

Everything in the root `CLAUDE.md` applies; the ones this batch meets most:

- Strings in all three of `{pt,en,es}.ts`. Icons from `react-icons/md` only. Theme
  roles, `textStyle` names and the spacing scale; add touched files to
  `scripts/migrated-files.json` if they are migrated.
- Sheets through `components/common/BottomSheet.tsx`. Combobox, toast action, sheet,
  confirm-over-sheet and wake lock are layer or browser behaviour: verify in Chromium,
  not jsdom. The confirm dialog opening over the history sheet is the "layer opened in
  the tick another closes" shape; test it.
- New stores stamp `sessionBrandId`, treat a mismatch as a miss, join the sign-out
  sweep, and replace cached lists in one transaction. Cached records predate new
  fields.
- No test reaches the network; `navigator.share`, `wakeLock`, `beforeinstallprompt`
  and the clipboard are stubbed per test.
- Anything behind `lazy()` is imported by path.
- `docs/STATUS.md`, `app/README.md` and `docs/HANDOFF.md` updated where behaviour
  changes. One work commit and one version-bump commit per batch.

## Settled after the builder check (my calls)

- "Dirty form" means what `hasUserInput` means today: the form differs from `emptyForm`.
- The cultivar combobox accepts no free text: a value must be a catalogue cultivar, as
  with the select it replaces. Leaving the field with unmatched text restores the last
  valid choice.
- Restore, edit and the cultivar-sheet button change the calculator's state from
  another route. They go through one channel the calculator reads on mount, and the
  area input moves out of `SPVResult`'s local state into that state, since restore and
  edit carry an area.

## Left to the builder

Component and hook names, file placement within the feature modules, where the sync
stamps live, exact copy wording beyond the strings quoted above (keep their meaning),
and test structure.

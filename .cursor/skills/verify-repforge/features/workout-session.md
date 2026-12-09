# Active Plan and Workout Session logbook

Active Plan and Workout Session logbook lets a user start or resume a Workout Day, inspect exercise notes and NLM references, log actual weight/reps/RPE per set, mark sets complete, convert units mid-session, write session notes, and finish or discard the Workout Session.

## Sub-features

- `session-start` starts a Workout Day from `ActivePlanView` and opens the `WorkoutSessionView` logbook.
- `session-details-expand` toggles exercise execution notes and NLM reference links via `aria-expanded`.
- `session-log-sets` edits weight, reps, and RPE inputs and toggles set completion checkboxes while updating `X/Y sets completed`.
- `session-resume-persist` auto-saves edits to IndexedDB (`workoutSessions`) so returning via `← Days` or reloading shows the `Resume Session` banner and preserves all logged values.
- `session-unit-convert` converts logged weights in-place when toggling `lb` ↔ `kg` mid-session and updates the weight column header and input labels.
- `session-finish` marks the session `completed` in IndexedDB, returns to `ActivePlanView`, and shows the `Workout Session saved` toast with an `Export` button.
- `session-discard` requires two-step confirmation (`Discard Session` → `Cancel` or `Confirm Discard`) and deletes the session from IndexedDB on confirm.

## How to get to it (user POV)

- On the `Workout` tab with an active Training Plan, tap `Start` (or `Resume`) on any Workout Day card.
- When an in-progress session exists, tap `Resume` in the amber `Resume Session` banner at the top of the `Workout` tab.

## Driving it with repforge-verify.sh

Preconditions:

- RepForge is launched and `doctor` passes.
- An active Training Plan is imported (for example `sample-plan.csv` activated as `Spring Hypertrophy`, which has `Day 1: Upper Push` with `Incline Dumbbell Press` and `Cable Lateral Raise`, and `Day 2: Lower Hinge` with `Romanian Deadlift`).

- **Start Day 1.** On the `Workout` tab, tap the first `Start` button (`Day 1: Upper Push`). Run `./.cursor/skills/verify-repforge/scripts/repforge-verify.sh click <run-id> button "Start" --nth 0`. The header shows `← Days` and `Day 1: Upper Push`, and the summary shows `0/4 sets completed`.
- **Expand exercise details.** Tap the `Incline Dumbbell Press` header button to expand notes and NLM links. Run `./.cursor/skills/verify-repforge/scripts/repforge-verify.sh browser <run-id> run-code "async page => { await page.getByRole('button', { name: /Incline Dumbbell Press/ }).click(); }"`. Its `aria-expanded` becomes `true`, revealing `"Control eccentric, pause at chest"` and link `PMID:38123456`.
- **Log a set and mark complete.** Update weight, reps, RPE, and check set 1 complete. Run:
  - `./.cursor/skills/verify-repforge/scripts/repforge-verify.sh fill <run-id> textbox "Incline Dumbbell Press set 1 weight in lb" "55"`
  - `./.cursor/skills/verify-repforge/scripts/repforge-verify.sh fill <run-id> textbox "Incline Dumbbell Press set 1 reps" "10"`
  - `./.cursor/skills/verify-repforge/scripts/repforge-verify.sh fill <run-id> textbox "Incline Dumbbell Press set 1 RPE" "8.5"`
  - `./.cursor/skills/verify-repforge/scripts/repforge-verify.sh click <run-id> checkbox "Mark Incline Dumbbell Press set 1 complete"`
  The summary updates to `1/4 sets completed` and the checkbox accessible name changes to `Mark Incline Dumbbell Press set 1 incomplete`.
- **Convert units mid-session.** Tap `kg` in the header. Run `./.cursor/skills/verify-repforge/scripts/repforge-verify.sh click <run-id> button "kg"`. The weight column header changes to `Weight (kg)`, input `aria-label` updates to `Incline Dumbbell Press set 1 weight in kg`, and `55` lb converts to `25` kg. Capture mid-session proof: `./.cursor/skills/verify-repforge/scripts/repforge-verify.sh snapshot <run-id> .scratch/verify-evidence/<run-id>/session-mid.aria.yml` and `./.cursor/skills/verify-repforge/scripts/repforge-verify.sh screenshot <run-id> .scratch/verify-evidence/<run-id>/session-mid.png --full-page`.
- **Add session notes and verify resume persistence.** Fill `Session Notes`, navigate back to `Days`, reload, and resume. Run:
  - `./.cursor/skills/verify-repforge/scripts/repforge-verify.sh fill <run-id> textbox "Session Notes" "Strong press today"`
  - `./.cursor/skills/verify-repforge/scripts/repforge-verify.sh click <run-id> button "Days"`
  - `./.cursor/skills/verify-repforge/scripts/repforge-verify.sh reload <run-id>`
  The `Resume Session` banner appears showing `Day 1: Upper Push` and `1/4 sets completed`. Tap `Resume` (`--nth 0`) to re-enter the session and confirm `25` kg, `10` reps, `8.5` RPE, checked set 1, and `Strong press today` are all intact.
- **Finish session.** Tap `Finish Session`. Run `./.cursor/skills/verify-repforge/scripts/repforge-verify.sh click <run-id> button "Finish Session"`. The view returns to `ActivePlanView`, the `Resume Session` banner disappears, toast `Workout Session saved` with an `Export` button appears, and `repforge-verify.sh db <run-id> .scratch/verify-evidence/<run-id>/session-finished.db.json` shows `workoutSessions[0].status === "completed"` with `completedAt` set.
- **Discard a session.** Start `Day 2: Lower Hinge` (`click <run-id> button "Start" --nth 1`), tap `Discard Session`, tap `Cancel` to confirm cancellation keeps the session open, then tap `Discard Session` followed by `Confirm Discard`. The view returns to `ActivePlanView`, toast `Workout Session discarded` appears, and `db` confirms the Day 2 session was removed.

## Gotchas

- Multiple Workout Day cards render a button named `Start` (or `Resume`). Always pass `--nth <index>` when clicking `Start` or `Resume` so strict ARIA matching does not fail on ambiguity.
- When `lb` is switched to `kg`, set weight input accessible names change from `... weight in lb` to `... weight in kg`.
- Completing a set flips the checkbox's accessible name from `Mark <Exercise> set <N> complete` to `Mark <Exercise> set <N> incomplete`.
- `repforge-verify.sh fill` automatically blurs the input to flush the 150ms debounced IndexedDB write; if you type via raw `playwright-cli`, blur or wait >200ms before reloading.

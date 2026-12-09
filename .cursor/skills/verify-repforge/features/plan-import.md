# CSV Plan Import

CSV Plan Import lets a user paste raw CSV text or upload a `.csv` file, preview parsed Workout Days and Exercise Prescriptions (including warnings and NLM reference links), name the Training Plan, and activate it while archiving any previously active plan.

## Sub-features

- `import-upload-csv` loads a `.csv` file into the `Raw CSV` editor and shows a `Loaded <filename>` toast.
- `import-paste-csv` accepts pasted CSV text in the `Raw CSV` textbox.
- `import-preview` parses CSV into grouped Workout Days, exercise counts, target weights, notes, and NLM links (`PMID:` / `PMC:`).
- `import-warnings` renders a `Warnings (N)` alert for malformed rows and disables `Confirm & Activate Plan` when zero valid exercises exist.
- `import-activate` persists the named Training Plan as `active` in IndexedDB, switches to the `Workout` tab, and shows `Activated "<name>"`.
- `import-archive-previous` displays an archive notice when activating a second plan and marks the prior plan `archived` in IndexedDB.

## How to get to it (user POV)

- Tap `Plan Import` in the bottom `Primary navigation` bar.
- Tap `Import Training Plan` in the empty-state card on the `Workout` tab (only when no Training Plan is active).

## Driving it with repforge-verify.sh

Preconditions:

- RepForge is launched via `./.cursor/skills/verify-repforge/scripts/repforge-verify.sh launch --run-id <run-id>` with an empty IndexedDB.
- `./.cursor/skills/verify-repforge/scripts/repforge-verify.sh doctor <run-id>` passes all checks.
- Fixture file `.cursor/skills/verify-repforge/fixtures/sample-plan.csv` exists.

- **Open Plan Import.** Tap `Plan Import` in bottom navigation. Run `./.cursor/skills/verify-repforge/scripts/repforge-verify.sh click <run-id> button "Plan Import"`. Heading `Import CSV Training Plan` and textbox `Raw CSV` appear.
- **Upload sample CSV.** Load the fixture CSV via the file input. Run `./.cursor/skills/verify-repforge/scripts/repforge-verify.sh upload <run-id> .cursor/skills/verify-repforge/fixtures/sample-plan.csv`. The `Raw CSV` textbox populates with the CSV rows and toast `Loaded sample-plan.csv` appears.
- **Parse and inspect preview.** Tap `Parse & Preview`. Run `./.cursor/skills/verify-repforge/scripts/repforge-verify.sh click <run-id> button "Parse & Preview"`. Heading `Preview & Confirm` appears showing `2 Days · 3 Exercises`, `Day 1: Upper Push`, `Day 2: Lower Hinge`, and links `PMID:38123456` and `PMC9876543`. Capture intermediate proof: `./.cursor/skills/verify-repforge/scripts/repforge-verify.sh snapshot <run-id> .scratch/verify-evidence/<run-id>/import-preview.aria.yml` and `./.cursor/skills/verify-repforge/scripts/repforge-verify.sh screenshot <run-id> .scratch/verify-evidence/<run-id>/import-preview.png --full-page`.
- **Name and activate plan.** Set the plan name and confirm activation. Run `./.cursor/skills/verify-repforge/scripts/repforge-verify.sh fill <run-id> textbox "Plan Name" "Spring Hypertrophy"` and `./.cursor/skills/verify-repforge/scripts/repforge-verify.sh click <run-id> button "Confirm & Activate Plan"`. The app switches to the `Workout` tab with header `Spring Hypertrophy`, displays `Active Training Plan` with both Workout Days, and shows toast `Activated "Spring Hypertrophy"`.
- **Verify persistence across reload.** Reload and verify both rendered UI and IndexedDB. Run `./.cursor/skills/verify-repforge/scripts/repforge-verify.sh reload <run-id>`, `./.cursor/skills/verify-repforge/scripts/repforge-verify.sh snapshot <run-id> .scratch/verify-evidence/<run-id>/import-active.aria.yml`, `./.cursor/skills/verify-repforge/scripts/repforge-verify.sh screenshot <run-id> .scratch/verify-evidence/<run-id>/import-active.png --full-page`, and `./.cursor/skills/verify-repforge/scripts/repforge-verify.sh db <run-id> .scratch/verify-evidence/<run-id>/import-active.db.json`. `Spring Hypertrophy` remains active in the UI and `trainingPlans` contains one record with `status: "active"` and 2 days.
- **Verify warning state (invalid CSV).** Return to `Plan Import`, enter invalid CSV, and preview. Run `./.cursor/skills/verify-repforge/scripts/repforge-verify.sh click <run-id> button "Plan Import"`, `./.cursor/skills/verify-repforge/scripts/repforge-verify.sh fill <run-id> textbox "Raw CSV" "day_number,day_name,exercise,sets,reps\n1,Bad Day,,0,10"`, and `./.cursor/skills/verify-repforge/scripts/repforge-verify.sh click <run-id> button "Parse & Preview"`. An `alert` with `Warnings` and `No valid Exercise Prescriptions found` appears, and `Confirm & Activate Plan` is disabled. Tap `Back to Edit` to return to the editor with the raw text preserved.

## Gotchas

- `Paste from Clipboard` relies on `navigator.clipboard.readText()`, which is blocked in headless browsers without explicit clipboard permission; use `upload` or `fill <run-id> textbox "Raw CSV" ...` for deterministic automation.
- In `repforge-verify.sh fill`, pass real newlines (for example `$'line1\nline2'`) rather than literal `\n` when entering multi-line CSV into `Raw CSV`.
- Activating a second plan archives the previous one in IndexedDB (`status: "archived"`); check `db` output to confirm both the new `active` plan and the previous `archived` plan exist.

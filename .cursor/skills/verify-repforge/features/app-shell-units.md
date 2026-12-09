# App shell and weight unit toggle

The RepForge mobile app shell provides three primary tabs (`Workout`, `Plan Import`, `Export`), an empty-state call to action when no Training Plan is active, and a persistent `lb`/`kg` weight unit toggle in the sticky header.

## Sub-features

- `shell-empty-state` displays `No active Training Plan yet` and an `Import Training Plan` button on initial launch.
- `shell-tab-nav` switches between `Workout`, `Plan Import`, and `Export` while updating the header title and `aria-current="page"`.
- `unit-toggle-switch` switches the global weight unit between `lb` and `kg`, updates `aria-pressed`, and shows a confirmation toast.
- `unit-toggle-persist` persists the chosen weight unit in IndexedDB (`appSettings`) across a full page reload.

## How to get to it (user POV)

- Open RepForge at the root URL (`/`), which lands on the `Workout` tab.
- Tap `Workout`, `Plan Import`, or `Export` in the bottom `Primary navigation` bar.
- Tap `Import Training Plan` in the empty-state card on the `Workout` tab.
- Tap `lb` or `kg` inside the `Weight unit` control in the top header.

## Driving it with repforge-verify.sh

Preconditions:

- RepForge is launched via `./.cursor/skills/verify-repforge/scripts/repforge-verify.sh launch --run-id <run-id>` with an empty IndexedDB.
- `./.cursor/skills/verify-repforge/scripts/repforge-verify.sh doctor <run-id>` passes all checks.

- **Inspect initial empty state.** Capture the initial screen before any interaction. Run `./.cursor/skills/verify-repforge/scripts/repforge-verify.sh snapshot <run-id> .scratch/verify-evidence/<run-id>/shell-empty.aria.yml` and `./.cursor/skills/verify-repforge/scripts/repforge-verify.sh screenshot <run-id> .scratch/verify-evidence/<run-id>/shell-empty.png`. The heading `Workout`, `No active Training Plan yet`, button `Import Training Plan`, and `Weight unit` group with `lb` pressed (`aria-pressed="true"`) are visible.
- **Switch to kg.** Tap `kg` in the header. Run `./.cursor/skills/verify-repforge/scripts/repforge-verify.sh click <run-id> button "kg"`. Button `kg` becomes pressed, `lb` is unpressed, and status toast `Weight unit set to kg` appears.
- **Verify tab navigation.** Tap `Export`, then `Plan Import`, then `Workout`. Run `./.cursor/skills/verify-repforge/scripts/repforge-verify.sh click <run-id> button "Export"`, `./.cursor/skills/verify-repforge/scripts/repforge-verify.sh click <run-id> button "Plan Import"`, and `./.cursor/skills/verify-repforge/scripts/repforge-verify.sh click <run-id> button "Workout"`. Each tap updates the `<h1>` header (`Export`, `Plan Import`, `Workout`) and moves `aria-current="page"` to the active tab.
- **Verify empty-state CTA.** From `Workout`, tap `Import Training Plan`. Run `./.cursor/skills/verify-repforge/scripts/repforge-verify.sh click <run-id> button "Import Training Plan"`. The view switches to `Plan Import` with heading `Import CSV Training Plan`.
- **Confirm unit persistence across reload.** Reload the page and inspect both the UI and IndexedDB. Run `./.cursor/skills/verify-repforge/scripts/repforge-verify.sh reload <run-id>`, `./.cursor/skills/verify-repforge/scripts/repforge-verify.sh snapshot <run-id> .scratch/verify-evidence/<run-id>/shell-after-reload.aria.yml`, `./.cursor/skills/verify-repforge/scripts/repforge-verify.sh screenshot <run-id> .scratch/verify-evidence/<run-id>/shell-after-reload.png`, and `./.cursor/skills/verify-repforge/scripts/repforge-verify.sh db <run-id> .scratch/verify-evidence/<run-id>/shell-after-reload.db.json`. After reload, `kg` remains pressed and `appSettings[0].weightUnit` is `"kg"`.

## Gotchas

- The `Weight unit set to kg` toast auto-dismisses after 2.2 seconds. Capture an ARIA snapshot immediately after clicking if you need the toast in the artifact.
- Tapping the already-active unit button (`lb` when already `lb`) is a no-op and does not show a toast.
- Reloading resets the active tab to `Workout` (tab selection is in-memory React state, not persisted to IndexedDB).

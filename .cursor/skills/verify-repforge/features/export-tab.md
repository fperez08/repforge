# Export tab

The Export tab surfaces the `History Export` and `Device Backup` sections and reflects the currently selected global weight unit (`lb` or `kg`) in its History Export copy.

## Sub-features

- `export-nav-entry` opens the Export tab from the bottom `Primary navigation` bar.
- `export-toast-entry` opens the Export tab from the `Export` action button on the `Workout Session saved` toast.
- `export-unit-reflection` updates the `History Export` description to match the active weight unit (`lb` or `kg`).

## How to get to it (user POV)

- Tap `Export` in the bottom `Primary navigation` bar.
- Immediately after finishing a Workout Session, tap the `Export` button inside the `Workout Session saved` toast (visible for 4.5 seconds).

## Driving it with repforge-verify.sh

Preconditions:

- RepForge is launched via `./.cursor/skills/verify-repforge/scripts/repforge-verify.sh launch --run-id <run-id>`.
- `./.cursor/skills/verify-repforge/scripts/repforge-verify.sh doctor <run-id>` passes all checks.

- **Open via bottom navigation.** Tap `Export` in the bottom navigation bar. Run `./.cursor/skills/verify-repforge/scripts/repforge-verify.sh click <run-id> button "Export"`. The header reads `Export`, `aria-current="page"` is set on `Export`, and both `History Export` (mentioning `in lb`) and `Device Backup` cards are visible.
- **Verify unit reflection.** Switch the header weight unit to `kg`. Run `./.cursor/skills/verify-repforge/scripts/repforge-verify.sh click <run-id> button "kg"`. The `History Export` card text updates to mention `in kg`.
- **Capture proof.** Run `./.cursor/skills/verify-repforge/scripts/repforge-verify.sh snapshot <run-id> .scratch/verify-evidence/<run-id>/export-tab.aria.yml` and `./.cursor/skills/verify-repforge/scripts/repforge-verify.sh screenshot <run-id> .scratch/verify-evidence/<run-id>/export-tab.png`. Both artifacts show the `Export` header, active `kg` unit, `History Export`, and `Device Backup`.
- **Open via post-session toast (optional second entry point).** After finishing a Workout Session (see [workout-session.md](./workout-session.md)), click the toast action button within 4.5 seconds using `./.cursor/skills/verify-repforge/scripts/repforge-verify.sh browser <run-id> run-code "async page => { await page.getByRole('status').getByRole('button', { name: 'Export', exact: true }).click(); }"`. The app switches to the `Export` tab and dismisses the toast.

## Gotchas

- While the `Workout Session saved` toast is visible, two buttons named `Export` exist on screen (one in the toast, one in `Primary navigation`). Scope to `role="status"` when proving the toast entry point.
- The `Workout Session saved` toast auto-dismisses after 4.5 seconds; click it immediately after `Finish Session`.

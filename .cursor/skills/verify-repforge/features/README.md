# RepForge UI verification map

This directory is the maintained source for verifying the user-facing UI behavior of RepForge. Read this index before driving the app, then follow the matching feature file as the recipe.

## Baseline preconditions

- Launch an isolated RepForge instance via `./.cursor/skills/verify-repforge/scripts/repforge-verify.sh launch --run-id <run-id>`.
- Run `./.cursor/skills/verify-repforge/scripts/repforge-verify.sh doctor <run-id>` and require all checks (`server pid`, `port`, `HTTP 200`, `git revision`, `browser session`) to pass.
- Start from a fresh empty IndexedDB (`repforge-db`) at the default `390×844` mobile viewport unless a feature's `Preconditions:` specifies an active Training Plan or in-progress Workout Session.
- Never drive a dev server or browser session that was not launched by this verification run.

## Driving conventions

- Prefer ARIA roles and exact accessible names via `repforge-verify.sh click` and `repforge-verify.sh fill` over CSS selectors, DOM order, or pixel coordinates.
- Treat quoted accessible names in recipes as literal; RepForge's `UnitToggle`, `WorkoutSessionView` set inputs, and `Primary navigation` buttons rely on exact labels.
- Use `repforge-verify.sh upload` for `.csv` file uploads (it targets the `sr-only` `Upload CSV file` input directly).
- Keep all proof artifacts under `.scratch/verify-evidence/<run-id>/` so `cleanup` preserves them and `git status` stays clean.
- Always run `repforge-verify.sh cleanup <run-id>` after finishing or after any failed run.

## Proof and skip reporting

- Capture both the action/intermediate state and the resulting state, not only a final screen.
- UI proof includes an ARIA snapshot (`snapshot`), a PNG screenshot (`screenshot`), and zero browser console errors (`console`).
- Persistence proof includes a read-only IndexedDB dump (`db`) and a `reload` confirming the state survives page refresh.
- Record the feature ID and entry point used with every artifact.
- Report an unreachable path with the exact attempted command and the unmet precondition.
- Do not report a skipped entry point as verified through a different path.

## Feature entry contract

Each feature file starts with an H1 title and one paragraph describing the user-visible behavior. It then uses exactly four H2 sections in this order:

1. `Sub-features` lists short IDs with one line for each behavior.
2. `How to get to it (user POV)` lists every user entry point.
3. `Driving it with repforge-verify.sh` starts with `Preconditions:` and uses labeled bullets pairing each user action with an exact command and observable result.
4. `Gotchas` lists traps that can waste or invalidate a verification run.

Keep implementation details out of the map. Name only user paths, stable handles, required state, commands, and observable proof.

## Features

- [App shell and weight unit toggle](./app-shell-units.md) covers empty state, 3-tab mobile navigation, `lb`/`kg` switching, toast feedback, and persistence across reload.
- [CSV Plan Import](./plan-import.md) covers raw CSV paste, `.csv` file upload, preview/warnings, plan naming, activation, archiving previous plans, and IndexedDB persistence.
- [Active Plan and Workout Session logbook](./workout-session.md) covers starting/resuming a Workout Day, expanding exercise details, logging weight/reps/RPE, completing sets, mid-session unit conversion, session notes, finishing, and discarding.
- [Export tab](./export-tab.md) covers reaching the Export tab from bottom navigation or the post-session toast and verifying the History Export and Device Backup cards reflect the active unit.

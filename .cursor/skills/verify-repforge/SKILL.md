---
name: verify-repforge
description: Launch, drive, and capture UI verification evidence for the RepForge mobile-first PWA web UI using an isolated Vite server and headless Playwright browser session. Use when verifying UI changes, proving user journeys, checking IndexedDB persistence, or investigating visual/interactive regressions in RepForge.
---

# Verify RepForge UI

RepForge is a single-user, offline-first React + Vite + Dexie (IndexedDB) PWA with a mobile-first web UI (`max-w-lg`, 390×844 target viewport). All application state lives client-side in IndexedDB (`repforge-db`: `appSettings`, `trainingPlans`, `workoutSessions`); there is no backend server.

Use the bundled helper script `.cursor/skills/verify-repforge/scripts/repforge-verify.sh` to launch an isolated instance, verify health, drive the real UI by ARIA role/name, inspect IndexedDB side effects, capture proof artifacts, and tear down cleanly.

## Launch

Start an isolated Vite dev server on a free `127.0.0.1` port and open a fresh, empty-storage headless Chromium session sized to `390×844`:

```bash
./.cursor/skills/verify-repforge/scripts/repforge-verify.sh launch --run-id <run-id>
```

- `--run-id` is optional (auto-generated if omitted); passing an explicit ID (for example `plan-import-01`) makes subsequent commands easy to copy.
- `--port` is optional (picks an unused local port by default).
- **Ready condition:** `launch` does not return until `http://127.0.0.1:<port>/` returns HTTP 200 with `<title>RepForge</title>` AND the React app renders `<nav aria-label="Primary navigation">` in the browser.
- **Isolation:** Each run uses its own port, its own scratch directory (`/tmp/repforge-verify-<run-id>`), and its own named `playwright-cli` session (`rf-<hash>`, kept short for macOS's 104-byte Unix socket limit) with an empty IndexedDB (`repforge-db`). Multiple runs can execute side by side without sharing ports or browser state.
- **Dev server vs. preview:** `launch` runs `./node_modules/.bin/vite --host 127.0.0.1 --port <port> --strictPort` rather than `vite preview` so it always reflects the live working tree without a production Workbox service worker caching stale bundles across runs.
- **Teardown:** Always run `cleanup <run-id>` when done or after any failed attempt.

## Doctor

Run this read-only check before driving a feature or whenever anything looks off:

```bash
./.cursor/skills/verify-repforge/scripts/repforge-verify.sh doctor <run-id>
```

`doctor` verifies:
1. The Vite server PID recorded at launch is still alive.
2. The recorded port is actively listened on by that exact PID.
3. `GET http://127.0.0.1:<port>/` returns HTTP 200 with `<title>RepForge</title>`.
4. Current `git rev-parse --short HEAD` matches the revision recorded at launch.
5. The `playwright-cli` session responds with `document.title === "RepForge"` and a mounted `Primary navigation` landmark.

Never drive an instance that `doctor` reports as unhealthy or that was not launched by your verification run.

## Drive

Read [features/README.md](./features/README.md) first, then follow the matching feature recipe under `features/`.

All interactive commands target stable ARIA roles and exact accessible names from the RepForge UI rather than CSS selectors or screen coordinates:

```bash
# Click a button, checkbox, or link by ARIA role and exact accessible name
./.cursor/skills/verify-repforge/scripts/repforge-verify.sh click <run-id> button "Plan Import"
./.cursor/skills/verify-repforge/scripts/repforge-verify.sh click <run-id> button "Start" --nth 0
./.cursor/skills/verify-repforge/scripts/repforge-verify.sh click <run-id> checkbox "Mark Incline Dumbbell Press set 1 complete"

# Fill a textbox and blur (triggers debounced/on-blur IndexedDB saves)
./.cursor/skills/verify-repforge/scripts/repforge-verify.sh fill <run-id> textbox "Plan Name" "Spring Hypertrophy"
./.cursor/skills/verify-repforge/scripts/repforge-verify.sh fill <run-id> textbox "Incline Dumbbell Press set 1 weight in lb" "55"

# Upload a .csv file into the Plan Import file input
./.cursor/skills/verify-repforge/scripts/repforge-verify.sh upload <run-id> .cursor/skills/verify-repforge/fixtures/sample-plan.csv

# Reload the page and wait for Primary navigation to remount
./.cursor/skills/verify-repforge/scripts/repforge-verify.sh reload <run-id>

# Escape hatch: run any raw playwright-cli subcommand in this run's session
./.cursor/skills/verify-repforge/scripts/repforge-verify.sh browser <run-id> console
```

## Evidence

Store all proof artifacts under `.scratch/verify-evidence/<run-id>/` (gitignored via `.scratch/` and never deleted by `cleanup`).

Capture commands:

```bash
# ARIA accessibility tree snapshot
./.cursor/skills/verify-repforge/scripts/repforge-verify.sh snapshot <run-id> .scratch/verify-evidence/<run-id>/<step>.aria.yml

# Mobile viewport (or --full-page) PNG screenshot
./.cursor/skills/verify-repforge/scripts/repforge-verify.sh screenshot <run-id> .scratch/verify-evidence/<run-id>/<step>.png --full-page

# Read-only IndexedDB dump (appSettings, trainingPlans, workoutSessions)
./.cursor/skills/verify-repforge/scripts/repforge-verify.sh db <run-id> .scratch/verify-evidence/<run-id>/<step>.db.json

# Browser console check (confirm zero runtime errors)
./.cursor/skills/verify-repforge/scripts/repforge-verify.sh console <run-id>
```

**Proof standards:**
- Exercise the real user path through rendered controls; never mutate Dexie/IndexedDB directly or inject React state to bypass a journey.
- Capture both the action state (or pre-action state) and the resulting state, not only a final screen.
- Verify persisted side effects with `db` AND a `reload` followed by a second user-facing view whenever a feature writes to IndexedDB.
- Check `console` and confirm zero uncaught errors.
- Report any unreachable path with the exact attempted command and unmet precondition; never claim a skipped entry point was verified through another path.

## Cleanup

Tear down the Vite server and browser session for your run:

```bash
./.cursor/skills/verify-repforge/scripts/repforge-verify.sh cleanup <run-id>
```

- Kills **only** the `SERVER_PID` recorded in `/tmp/repforge-verify-<run-id>/state.env` (never kills by process name such as `vite` or `node`).
- Closes **only** this run's `playwright-cli` session (`rf-<hash>`).
- Deletes `/tmp/repforge-verify-<run-id>` scratch files (Vite log, PID file, transient `.playwright-cli` snapshots).
- **Never** deletes `.scratch/verify-evidence/<run-id>/`; confirm your proof artifacts are still present after cleanup.

## Helpers

- [scripts/repforge-verify.sh](./scripts/repforge-verify.sh): Executable Bash wrapper around `./node_modules/.bin/vite` and `playwright-cli` (resolved from `PATH` or alongside the active `node` binary). Run `./.cursor/skills/verify-repforge/scripts/repforge-verify.sh --help` for the full command list.
- [fixtures/sample-plan.csv](./fixtures/sample-plan.csv): Deterministic 2-day, 3-exercise Training Plan CSV (`Upper Push` + `Lower Hinge`) with target weights (`lb`), rest intervals, target RPE, execution notes, and NLM references (`PMID:38123456`, `PMC9876543`) for repeatable Plan Import and Workout Session verification.

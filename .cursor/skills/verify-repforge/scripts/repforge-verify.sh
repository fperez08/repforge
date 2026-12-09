#!/usr/bin/env bash
set -euo pipefail

# Keep Unix domain socket paths well under macOS's 104-byte sockaddr_un limit.
export TMPDIR="/tmp"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../../../.." && pwd)"

resolve_playwright_cli() {
  if command -v playwright-cli >/dev/null 2>&1; then
    command -v playwright-cli
    return 0
  fi
  local node_bin
  node_bin="$(node -e 'console.log(process.execPath)' 2>/dev/null || true)"
  if [[ -n "$node_bin" ]]; then
    local sibling
    sibling="$(dirname "$node_bin")/playwright-cli"
    if [[ -x "$sibling" ]]; then
      echo "$sibling"
      return 0
    fi
  fi
  echo "ERROR: playwright-cli not found on PATH or beside node. Install @playwright/cli." >&2
  return 1
}

state_file_for() {
  local run_id="$1"
  echo "/tmp/repforge-verify-${run_id}/state.env"
}

load_state() {
  local run_id="$1"
  local sf
  sf="$(state_file_for "$run_id")"
  if [[ ! -f "$sf" ]]; then
    echo "ERROR: No verification run found for run-id '${run_id}' (missing ${sf})." >&2
    return 1
  fi
  # shellcheck disable=SC1090
  source "$sf"
}

resolve_abs_path() {
  node -e 'const p = require("path"); console.log(p.resolve(process.argv[1]));' "$1"
}

pick_free_port() {
  node -e '
    const net = require("net");
    const srv = net.createServer();
    srv.listen(0, "127.0.0.1", () => {
      console.log(srv.address().port);
      srv.close();
    });
  '
}

cmd_launch() {
  local run_id=""
  local port=""
  while [[ $# -gt 0 ]]; do
    case "$1" in
      --run-id) run_id="$2"; shift 2 ;;
      --port) port="$2"; shift 2 ;;
      *) echo "ERROR: Unknown launch option: $1" >&2; return 1 ;;
    esac
  done

  if [[ -z "$run_id" ]]; then
    run_id="verify-$(date +%Y%m%d-%H%M%S)-$$"
  fi
  if [[ -z "$port" ]]; then
    port="$(pick_free_port)"
  fi

  local pw_cli
  pw_cli="$(resolve_playwright_cli)"

  local vite_bin="${REPO_ROOT}/node_modules/.bin/vite"
  if [[ ! -x "$vite_bin" ]]; then
    echo "ERROR: ${vite_bin} not found. Run pnpm install first." >&2
    return 1
  fi

  local scratch_dir="/tmp/repforge-verify-${run_id}"
  local evidence_dir="${REPO_ROOT}/.scratch/verify-evidence/${run_id}"
  local session_hash
  session_hash="$(node -e 'const c=require("crypto"); console.log(c.createHash("sha256").update(process.argv[1]).digest("hex").slice(0, 8));' "$run_id")"
  local session_name="rf-${session_hash}"
  local url="http://127.0.0.1:${port}/"
  local git_rev
  git_rev="$(git -C "$REPO_ROOT" rev-parse --short HEAD 2>/dev/null || echo "unknown")"

  if [[ -d "$scratch_dir" ]]; then
    echo "ERROR: Scratch dir ${scratch_dir} already exists. Pick a new --run-id or run cleanup first." >&2
    return 1
  fi

  mkdir -p "$scratch_dir" "$evidence_dir"

  # Start Vite dev server detached in its own session (setsid via Node) bound strictly to 127.0.0.1:<port>
  local server_pid
  server_pid="$(node -e '
    const fs = require("fs");
    const { spawn } = require("child_process");
    const [viteBin, port, repoRoot, logFile] = process.argv.slice(1);
    const out = fs.openSync(logFile, "a");
    const child = spawn(viteBin, ["--host", "127.0.0.1", "--port", port, "--strictPort"], {
      cwd: repoRoot,
      detached: true,
      stdio: ["ignore", out, out],
    });
    child.unref();
    console.log(child.pid);
  ' "$vite_bin" "$port" "$REPO_ROOT" "${scratch_dir}/vite.log")"
  echo "$server_pid" >"${scratch_dir}/server.pid"

  cat >"${scratch_dir}/state.env" <<EOF
RUN_ID='${run_id}'
PORT='${port}'
URL='${url}'
SERVER_PID='${server_pid}'
SESSION_NAME='${session_name}'
SCRATCH_DIR='${scratch_dir}'
EVIDENCE_DIR='${evidence_dir}'
GIT_REV='${git_rev}'
EOF

  # Wait for Vite to serve RepForge HTML
  local ready=0
  for _ in $(seq 1 60); do
    if ! kill -0 "$server_pid" 2>/dev/null; then
      echo "ERROR: Vite server exited early. Log:" >&2
      cat "${scratch_dir}/vite.log" >&2 || true
      cmd_cleanup "$run_id" >/dev/null 2>&1 || true
      return 1
    fi
    if curl -sf "$url" 2>/dev/null | grep -q '<title>RepForge</title>'; then
      ready=1
      break
    fi
    sleep 0.25
  done

  if [[ "$ready" -ne 1 ]]; then
    echo "ERROR: Timed out waiting for RepForge at ${url}. Log:" >&2
    cat "${scratch_dir}/vite.log" >&2 || true
    cmd_cleanup "$run_id" >/dev/null 2>&1 || true
    return 1
  fi

  # Open isolated headless browser session at mobile viewport (390x844)
  if ! (
    cd "$scratch_dir"
    "$pw_cli" -s="$session_name" open "$url" >/dev/null
    "$pw_cli" -s="$session_name" resize 390 844 >/dev/null
    "$pw_cli" -s="$session_name" run-code "async page => { await page.getByRole('navigation', { name: 'Primary navigation' }).waitFor({ state: 'visible', timeout: 10000 }); }" >/dev/null
  ); then
    echo "ERROR: Failed to open or render RepForge in browser." >&2
    cmd_cleanup "$run_id" >/dev/null 2>&1 || true
    return 1
  fi

  echo "RUN_ID=${run_id}"
  echo "URL=${url}"
  echo "SERVER_PID=${server_pid}"
  echo "SESSION_NAME=${session_name}"
  echo "EVIDENCE_DIR=${evidence_dir}"
  echo "GIT_REV=${git_rev}"
}

cmd_doctor() {
  local run_id="${1:?Usage: repforge-verify.sh doctor <run-id>}"
  load_state "$run_id"
  local pw_cli
  pw_cli="$(resolve_playwright_cli)"

  local ok=1

  if kill -0 "$SERVER_PID" 2>/dev/null; then
    echo "[ok] server pid ${SERVER_PID} is running"
  else
    echo "[fail] server pid ${SERVER_PID} is not running" >&2
    ok=0
  fi

  if lsof -nP -iTCP:"$PORT" -sTCP:LISTEN -t 2>/dev/null | grep -qx "$SERVER_PID"; then
    echo "[ok] port ${PORT} is owned by pid ${SERVER_PID}"
  else
    echo "[fail] port ${PORT} is not owned by pid ${SERVER_PID}" >&2
    ok=0
  fi

  if curl -sf "$URL" 2>/dev/null | grep -q '<title>RepForge</title>'; then
    echo "[ok] HTTP 200 at ${URL} serving RepForge"
  else
    echo "[fail] HTTP check failed at ${URL}" >&2
    ok=0
  fi

  local head_rev
  head_rev="$(git -C "$REPO_ROOT" rev-parse --short HEAD 2>/dev/null || echo "unknown")"
  if [[ "$head_rev" == "$GIT_REV" ]]; then
    echo "[ok] git revision matches (${GIT_REV})"
  else
    echo "[warn] git revision drifted: launched=${GIT_REV}, current=${head_rev}" >&2
  fi

  local probe
  if probe="$(cd "$SCRATCH_DIR" && "$pw_cli" -s="$SESSION_NAME" eval "() => JSON.stringify({ title: document.title, url: location.href, hasNav: Boolean(document.querySelector('nav[aria-label=\"Primary navigation\"]')) })" --raw 2>/dev/null)"; then
    echo "[ok] browser session ${SESSION_NAME} active: ${probe}"
  else
    echo "[fail] browser session ${SESSION_NAME} is not reachable" >&2
    ok=0
  fi

  echo "[info] evidence dir: ${EVIDENCE_DIR}"
  [[ "$ok" -eq 1 ]]
}

cmd_click() {
  local run_id="${1:?Usage: repforge-verify.sh click <run-id> <role> <name> [--nth N]}"
  local role="${2:?Missing role}"
  local name="${3:?Missing accessible name}"
  shift 3
  local nth=""
  while [[ $# -gt 0 ]]; do
    case "$1" in
      --nth) nth="$2"; shift 2 ;;
      *) echo "ERROR: Unknown click option: $1" >&2; return 1 ;;
    esac
  done

  load_state "$run_id"
  local pw_cli
  pw_cli="$(resolve_playwright_cli)"

  local code
  code="$(node -e '
    const [role, name, nth] = process.argv.slice(1);
    const base = `page.getByRole(${JSON.stringify(role)}, { name: ${JSON.stringify(name)}, exact: true })`;
    const target = nth === "" ? base : `${base}.nth(${Number(nth)})`;
    console.log(`async page => { await ${target}.click(); }`);
  ' "$role" "$name" "$nth")"

  (cd "$SCRATCH_DIR" && "$pw_cli" -s="$SESSION_NAME" run-code "$code")
}

cmd_fill() {
  local run_id="${1:?Usage: repforge-verify.sh fill <run-id> <role> <name> <value>}"
  local role="${2:?Missing role}"
  local name="${3:?Missing accessible name}"
  local value="${4?Missing value}"

  load_state "$run_id"
  local pw_cli
  pw_cli="$(resolve_playwright_cli)"

  local code
  code="$(node -e '
    const [role, name, value] = process.argv.slice(1);
    console.log(`async page => { const el = page.getByRole(${JSON.stringify(role)}, { name: ${JSON.stringify(name)}, exact: true }); await el.fill(${JSON.stringify(value)}); await el.blur(); }`);
  ' "$role" "$name" "$value")"

  (cd "$SCRATCH_DIR" && "$pw_cli" -s="$SESSION_NAME" run-code "$code")
}

cmd_upload() {
  local run_id="${1:?Usage: repforge-verify.sh upload <run-id> <file-path>}"
  local file_path="${2:?Missing file path}"
  local abs_file
  abs_file="$(resolve_abs_path "$file_path")"
  if [[ ! -f "$abs_file" ]]; then
    echo "ERROR: File not found: ${abs_file}" >&2
    return 1
  fi

  load_state "$run_id"
  local pw_cli
  pw_cli="$(resolve_playwright_cli)"

  local code
  code="$(node -e '
    const [filePath] = process.argv.slice(1);
    console.log(`async page => { await page.getByLabel("Upload CSV file").setInputFiles(${JSON.stringify(filePath)}); }`);
  ' "$abs_file")"

  (cd "$SCRATCH_DIR" && "$pw_cli" -s="$SESSION_NAME" run-code "$code")
}

cmd_reload() {
  local run_id="${1:?Usage: repforge-verify.sh reload <run-id>}"
  load_state "$run_id"
  local pw_cli
  pw_cli="$(resolve_playwright_cli)"

  (
    cd "$SCRATCH_DIR"
    "$pw_cli" -s="$SESSION_NAME" reload >/dev/null
    "$pw_cli" -s="$SESSION_NAME" run-code "async page => { await page.getByRole('navigation', { name: 'Primary navigation' }).waitFor({ state: 'visible', timeout: 10000 }); }" >/dev/null
  )
  echo "Reloaded ${URL}"
}

cmd_snapshot() {
  local run_id="${1:?Usage: repforge-verify.sh snapshot <run-id> [out-path]}"
  local out_path="${2:-}"
  load_state "$run_id"
  local pw_cli
  pw_cli="$(resolve_playwright_cli)"

  local out
  out="$(cd "$SCRATCH_DIR" && "$pw_cli" -s="$SESSION_NAME" snapshot)"
  local rel_snap
  rel_snap="$(echo "$out" | sed -n 's/.*(\(\.playwright-cli\/[^)]*\.yml\)).*/\1/p' | tail -n 1)"

  if [[ -n "$out_path" ]]; then
    local abs_out
    abs_out="$(resolve_abs_path "$out_path")"
    mkdir -p "$(dirname "$abs_out")"
    if [[ -n "$rel_snap" && -f "${SCRATCH_DIR}/${rel_snap}" ]]; then
      cp "${SCRATCH_DIR}/${rel_snap}" "$abs_out"
    else
      printf '%s\n' "$out" >"$abs_out"
    fi
    echo "Saved ARIA snapshot to ${abs_out}"
  else
    if [[ -n "$rel_snap" && -f "${SCRATCH_DIR}/${rel_snap}" ]]; then
      cat "${SCRATCH_DIR}/${rel_snap}"
    else
      printf '%s\n' "$out"
    fi
  fi
}

cmd_screenshot() {
  local run_id="${1:?Usage: repforge-verify.sh screenshot <run-id> <out-path> [--full-page]}"
  local out_path="${2:?Missing output path}"
  shift 2
  local extra_args=()
  while [[ $# -gt 0 ]]; do
    case "$1" in
      --full-page) extra_args+=("--full-page"); shift ;;
      *) echo "ERROR: Unknown screenshot option: $1" >&2; return 1 ;;
    esac
  done

  load_state "$run_id"
  local pw_cli
  pw_cli="$(resolve_playwright_cli)"

  local abs_out
  abs_out="$(resolve_abs_path "$out_path")"
  mkdir -p "$(dirname "$abs_out")"
  local rel_shot="shot-$$.png"

  (cd "$SCRATCH_DIR" && "$pw_cli" -s="$SESSION_NAME" screenshot --filename "$rel_shot" "${extra_args[@]+"${extra_args[@]}"}" >/dev/null)
  mv "${SCRATCH_DIR}/${rel_shot}" "$abs_out"
  echo "Saved screenshot to ${abs_out}"
}

cmd_db() {
  local run_id="${1:?Usage: repforge-verify.sh db <run-id> [out-path]}"
  local out_path="${2:-}"
  load_state "$run_id"
  local pw_cli
  pw_cli="$(resolve_playwright_cli)"

  local eval_fn='async () => {
    const openReq = indexedDB.open("repforge-db");
    const db = await new Promise((resolve, reject) => {
      openReq.onsuccess = () => resolve(openReq.result);
      openReq.onerror = () => reject(openReq.error);
    });
    const readStore = (name) => new Promise((resolve, reject) => {
      if (!db.objectStoreNames.contains(name)) return resolve([]);
      const tx = db.transaction(name, "readonly");
      const req = tx.objectStore(name).getAll();
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    const dump = {
      appSettings: await readStore("appSettings"),
      trainingPlans: await readStore("trainingPlans"),
      workoutSessions: await readStore("workoutSessions"),
    };
    db.close();
    return dump;
  }'

  local json
  json="$(cd "$SCRATCH_DIR" && "$pw_cli" -s="$SESSION_NAME" eval "$eval_fn" --raw)"

  if [[ -n "$out_path" ]]; then
    local abs_out
    abs_out="$(resolve_abs_path "$out_path")"
    mkdir -p "$(dirname "$abs_out")"
    printf '%s\n' "$json" >"$abs_out"
    echo "Saved IndexedDB dump to ${abs_out}"
  else
    printf '%s\n' "$json"
  fi
}

cmd_console() {
  local run_id="${1:?Usage: repforge-verify.sh console <run-id>}"
  load_state "$run_id"
  local pw_cli
  pw_cli="$(resolve_playwright_cli)"
  (cd "$SCRATCH_DIR" && "$pw_cli" -s="$SESSION_NAME" console)
}

cmd_browser() {
  local run_id="${1:?Usage: repforge-verify.sh browser <run-id> <playwright-cli-args...>}"
  shift
  load_state "$run_id"
  local pw_cli
  pw_cli="$(resolve_playwright_cli)"
  (cd "$SCRATCH_DIR" && "$pw_cli" -s="$SESSION_NAME" "$@")
}

cmd_cleanup() {
  local run_id="${1:?Usage: repforge-verify.sh cleanup <run-id>}"
  local sf
  sf="$(state_file_for "$run_id")"
  if [[ ! -f "$sf" ]]; then
    echo "No active run state at ${sf}; nothing to clean up."
    return 0
  fi

  # shellcheck disable=SC1090
  source "$sf"

  local pw_cli=""
  pw_cli="$(resolve_playwright_cli 2>/dev/null || true)"
  if [[ -n "$pw_cli" && -n "${SESSION_NAME:-}" ]]; then
    (cd "$SCRATCH_DIR" && "$pw_cli" -s="$SESSION_NAME" close >/dev/null 2>&1 || true)
  fi

  if [[ -n "${SERVER_PID:-}" ]] && kill -0 "$SERVER_PID" 2>/dev/null; then
    kill "$SERVER_PID" 2>/dev/null || true
    for _ in $(seq 1 20); do
      kill -0 "$SERVER_PID" 2>/dev/null || break
      sleep 0.1
    done
    if kill -0 "$SERVER_PID" 2>/dev/null; then
      kill -9 "$SERVER_PID" 2>/dev/null || true
    fi
  fi

  rm -rf "$SCRATCH_DIR"
  echo "Cleaned up run ${run_id} (stopped pid ${SERVER_PID:-unknown}, closed session ${SESSION_NAME:-unknown})."
  echo "Evidence preserved at: ${EVIDENCE_DIR:-unknown}"
}

usage() {
  cat <<'EOF'
Usage: repforge-verify.sh <command> [args...]

Commands:
  launch [--run-id ID] [--port PORT]             Start isolated Vite + mobile browser session
  doctor <run-id>                                Read-only health check for server + browser
  click <run-id> <role> <name> [--nth N]         Click element by ARIA role and exact name
  fill <run-id> <role> <name> <value>            Fill textbox by ARIA role and exact name, then blur
  upload <run-id> <file-path>                    Upload a CSV file via the Plan Import file input
  reload <run-id>                                Reload the page and wait for app shell
  snapshot <run-id> [out-path]                   Capture ARIA snapshot (stdout or file)
  screenshot <run-id> <out-path> [--full-page]   Capture PNG screenshot
  db <run-id> [out-path]                         Dump IndexedDB repforge-db as JSON
  console <run-id>                               List browser console messages
  browser <run-id> <playwright-cli-args...>      Run any raw playwright-cli command in this session
  cleanup <run-id>                               Close session, stop server PID, keep evidence
EOF
}

main() {
  local cmd="${1:-}"
  if [[ -z "$cmd" || "$cmd" == "-h" || "$cmd" == "--help" ]]; then
    usage
    exit 0
  fi
  shift
  case "$cmd" in
    launch) cmd_launch "$@" ;;
    doctor) cmd_doctor "$@" ;;
    click) cmd_click "$@" ;;
    fill) cmd_fill "$@" ;;
    upload) cmd_upload "$@" ;;
    reload) cmd_reload "$@" ;;
    snapshot) cmd_snapshot "$@" ;;
    screenshot) cmd_screenshot "$@" ;;
    db) cmd_db "$@" ;;
    console) cmd_console "$@" ;;
    browser) cmd_browser "$@" ;;
    cleanup) cmd_cleanup "$@" ;;
    *) echo "ERROR: Unknown command: $cmd" >&2; usage >&2; exit 1 ;;
  esac
}

main "$@"

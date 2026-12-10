#!/usr/bin/env bash
set -euo pipefail

PROJECT_ROOT="$(cd "$(dirname "$0")" && pwd)"

show_help() {
  cat <<'HELP'
PaperWriter Studio Launcher (Web & Native macOS App)

Usage:
  ./run.sh                         Launch native macOS app (auto-builds PaperWriter.app on macOS;
                                   falls back to Web mode on Linux/other OS)
  ./run.sh --web [PORT] [ARGS...]  Start Web server (default: http://127.0.0.1:8788)
  ./run.sh --build-app             Rebuild PaperWriter.app (linked to this repo)
  ./run.sh --standalone            Build standalone PaperWriter.app (portable to /Applications)
  ./run.sh -h, --help              Show this help message

Extra Web server arguments:
  --host HOST                      Bind host (default: 127.0.0.1)
  --project-dir DIR                Open/link a specific local LaTeX paper directory
  --library-dir DIR                Override managed library directory
HELP
}

start_web() {
  local port="8788"
  if [[ $# -gt 0 && "$1" =~ ^[0-9]+$ ]]; then
    port="$1"
    shift
  fi

  local host="127.0.0.1"
  local extra_args=()
  while [[ $# -gt 0 ]]; do
    if [[ "$1" == "--host" && $# -ge 2 ]]; then
      host="$2"
      shift 2
    else
      extra_args+=("$1")
      shift
    fi
  done

  echo "Starting PaperWriter Studio Web UI at http://${host}:${port} ..."
  export PYTHONPATH="${PROJECT_ROOT}/backend${PYTHONPATH:+:${PYTHONPATH}}"

  local py_cmd="python3"
  if [[ -x "${PROJECT_ROOT}/.venv/bin/python" ]]; then
    py_cmd="${PROJECT_ROOT}/.venv/bin/python"
  fi

  if [[ ${#extra_args[@]} -gt 0 ]]; then
    exec "${py_cmd}" -m paper_writer.server --host "${host}" --port "${port}" "${extra_args[@]}"
  else
    exec "${py_cmd}" -m paper_writer.server --host "${host}" --port "${port}"
  fi
}

case "${1:-}" in
  -h|--help)
    show_help
    exit 0
    ;;
  --web)
    shift
    start_web "$@"
    ;;
  --build-app)
    bash "${PROJECT_ROOT}/desktop_shell/build_app.sh"
    exit 0
    ;;
  --standalone)
    shift
    bash "${PROJECT_ROOT}/desktop_shell/build_app.sh" --standalone "$@"
    exit 0
    ;;
esac

if [[ "$(uname -s)" != "Darwin" ]]; then
  echo "Non-macOS environment detected; starting Web mode..."
  start_web "$@"
fi

if [[ ! -d "${PROJECT_ROOT}/PaperWriter.app" ]]; then
  bash "${PROJECT_ROOT}/desktop_shell/build_app.sh"
fi

open "${PROJECT_ROOT}/PaperWriter.app"

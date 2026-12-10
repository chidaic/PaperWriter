#!/usr/bin/env bash
set -euo pipefail

PROJECT_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
STANDALONE=0
APP_BUNDLE="${PROJECT_ROOT}/PaperWriter.app"

while [[ $# -gt 0 ]]; do
  case "$1" in
    --standalone)
      STANDALONE=1
      shift
      ;;
    --output|-o)
      APP_BUNDLE="$2"
      shift 2
      ;;
    -h|--help)
      cat <<'HELP'
Usage: bash desktop_shell/build_app.sh [OPTIONS]

Options:
  --standalone       Bundle backend/, frontend/, and examples/ inside PaperWriter.app/Contents/Resources/
                     so the .app can be moved into /Applications and used independently of the source repo.
  -o, --output PATH  Output .app bundle path (default: <repo>/PaperWriter.app)
  -h, --help         Show this help message.
HELP
      exit 0
      ;;
    *)
      echo "Unknown option: $1" >&2
      exit 1
      ;;
  esac
done

CONTENTS="${APP_BUNDLE}/Contents"
MACOS_DIR="${CONTENTS}/MacOS"
RES_DIR="${CONTENTS}/Resources"

echo "[1/4] Preparing bundle directory: ${APP_BUNDLE}"
rm -rf "${APP_BUNDLE}"
mkdir -p "${MACOS_DIR}" "${RES_DIR}"

echo "[2/4] Compiling native Swift macOS shell..."
if [[ -d "/Library/Developer/CommandLineTools/SDKs/MacOSX.sdk" ]]; then
  SDK_PATH="/Library/Developer/CommandLineTools/SDKs/MacOSX.sdk"
else
  SDK_PATH="$(xcrun --show-sdk-path)"
fi
swiftc -O \
  -sdk "${SDK_PATH}" \
  -framework Cocoa \
  -framework WebKit \
  "${PROJECT_ROOT}/desktop_shell/PaperWriterApp.swift" \
  -o "${MACOS_DIR}/PaperWriter"

echo "[3/4] Generating AppIcon.icns & Info.plist..."
ICON_PY=""
for cand in "${PROJECT_ROOT}/.venv/bin/python" "$(command -v python3 || true)"; do
  if [[ -n "${cand}" && -x "${cand}" ]] && "${cand}" -c "import PIL, numpy" >/dev/null 2>&1; then
    ICON_PY="${cand}"
    break
  fi
done

if [[ -n "${ICON_PY}" ]]; then
  "${ICON_PY}" "${PROJECT_ROOT}/desktop_shell/make_icon.py" "${RES_DIR}/AppIcon.icns"
else
  echo "      (Pillow/NumPy not found; generating AppIcon.icns with macOS sips + iconutil)"
  TMP_ICON_DIR="$(mktemp -d)"
  ICONSET="${TMP_ICON_DIR}/AppIcon.iconset"
  mkdir -p "${ICONSET}"
  SRC_ART="${PROJECT_ROOT}/desktop_shell/app_icon_source.jpg"
  for spec in \
    "icon_16x16.png:16" "icon_16x16@2x.png:32" \
    "icon_32x32.png:32" "icon_32x32@2x.png:64" \
    "icon_128x128.png:128" "icon_128x128@2x.png:256" \
    "icon_256x256.png:256" "icon_256x256@2x.png:512" \
    "icon_512x512.png:512" "icon_512x512@2x.png:1024"; do
    name="${spec%%:*}"
    px="${spec##*:}"
    sips -s format png -z "${px}" "${px}" "${SRC_ART}" --out "${ICONSET}/${name}" >/dev/null
  done
  iconutil -c icns "${ICONSET}" -o "${RES_DIR}/AppIcon.icns"
  rm -rf "${TMP_ICON_DIR}"
fi

PLIST_ROOT_ENTRY=""
if [[ "${STANDALONE}" -eq 1 ]]; then
  echo "      Bundling standalone runtime (backend/, frontend/, examples/) into Contents/Resources/..."
  mkdir -p "${RES_DIR}/backend" "${RES_DIR}/frontend"
  rsync -a --exclude '__pycache__' --exclude '*.pyc' "${PROJECT_ROOT}/backend/" "${RES_DIR}/backend/"
  rsync -a --exclude '.DS_Store' "${PROJECT_ROOT}/frontend/" "${RES_DIR}/frontend/"
  if [[ -d "${PROJECT_ROOT}/examples" ]]; then
    mkdir -p "${RES_DIR}/examples"
    rsync -a --exclude '.DS_Store' --exclude 'build' "${PROJECT_ROOT}/examples/" "${RES_DIR}/examples/"
  fi
else
  PLIST_ROOT_ENTRY="  <key>PaperWriterProjectRoot</key>
  <string>${PROJECT_ROOT}</string>"
fi

cat > "${CONTENTS}/Info.plist" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleDevelopmentRegion</key>
  <string>zh_CN</string>
  <key>CFBundleDisplayName</key>
  <string>PaperWriter Studio</string>
  <key>CFBundleExecutable</key>
  <string>PaperWriter</string>
  <key>CFBundleIconFile</key>
  <string>AppIcon</string>
  <key>CFBundleIdentifier</key>
  <string>io.github.chidaic.paperwriter</string>
  <key>CFBundleInfoDictionaryVersion</key>
  <string>6.0</string>
  <key>CFBundleName</key>
  <string>PaperWriter Studio</string>
  <key>CFBundlePackageType</key>
  <string>APPL</string>
  <key>CFBundleShortVersionString</key>
  <string>0.1.0</string>
  <key>CFBundleVersion</key>
  <string>1</string>
  <key>LSMinimumSystemVersion</key>
  <string>13.0</string>
  <key>NSHighResolutionCapable</key>
  <true/>
${PLIST_ROOT_ENTRY}
</dict>
</plist>
EOF

echo "[4/4] Ad-hoc signing ${APP_BUNDLE}..."
codesign --force --deep --sign - "${APP_BUNDLE}"

if [[ "${STANDALONE}" -eq 1 ]]; then
  echo "✓ Built standalone macOS app: ${APP_BUNDLE}"
  echo "  You can move it directly to /Applications (data stored in ~/Library/Application Support/PaperWriter)."
else
  echo "✓ Built native macOS app: ${APP_BUNDLE}"
fi

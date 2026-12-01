#!/bin/bash
# Folio installer for macOS.
#   curl -fsSL https://raw.githubusercontent.com/maxgibbardd/folio/main/install.sh | bash
# Downloads the latest Folio release, installs it to Applications and opens it.
# Files downloaded with curl aren't quarantined, so macOS doesn't block the first launch.
set -euo pipefail

REPO="maxgibbardd/folio"

if [ "$(uname -s)" != "Darwin" ]; then
  echo "This installer is for macOS. Windows builds are at https://github.com/$REPO/releases/latest"
  exit 1
fi

# hw.optional.arm64 is 1 on Apple silicon, even when Terminal runs under Rosetta.
if [ "$(sysctl -n hw.optional.arm64 2>/dev/null || echo 0)" = "1" ]; then
  ASSET="Folio-Mac-Apple-Silicon.zip"
else
  ASSET="Folio-Mac-Intel.zip"
fi
URL="https://github.com/$REPO/releases/latest/download/$ASSET"

DEST="/Applications"
if [ ! -w "$DEST" ]; then
  DEST="$HOME/Applications"
  mkdir -p "$DEST"
fi

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

echo "Downloading Folio..."
curl -fL --progress-bar "$URL" -o "$TMP/folio.zip"

echo "Installing to $DEST..."
ditto -x -k "$TMP/folio.zip" "$TMP/unzipped"
if [ ! -d "$TMP/unzipped/Folio.app" ]; then
  echo "The download didn't contain Folio.app. Please try again."
  exit 1
fi
if [ -d "$DEST/Folio.app" ]; then
  osascript -e 'quit app "Folio"' >/dev/null 2>&1 || true
  rm -rf "$DEST/Folio.app"
fi
ditto "$TMP/unzipped/Folio.app" "$DEST/Folio.app"
xattr -cr "$DEST/Folio.app"
codesign --force --deep --sign - "$DEST/Folio.app" >/dev/null 2>&1 || true

echo "Done. Opening Folio."
open "$DEST/Folio.app"

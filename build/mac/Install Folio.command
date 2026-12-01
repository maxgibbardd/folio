#!/bin/bash
# Installs Folio into /Applications and lets macOS open it.
# Folio isn't signed with a paid Apple developer certificate, so macOS blocks it by default.
cd "$(dirname "$0")" || exit 1
if [ ! -d "Folio.app" ]; then
  echo "Folio.app wasn't found next to this installer. Unzip the whole download first."
  exit 1
fi
echo "Installing Folio into /Applications..."
if [ -d "/Applications/Folio.app" ]; then
  osascript -e 'quit app "Folio"' >/dev/null 2>&1
  rm -rf "/Applications/Folio.app"
fi
ditto "Folio.app" "/Applications/Folio.app" || { echo "Copy failed. Try dragging Folio.app into Applications instead."; exit 1; }
xattr -cr "/Applications/Folio.app"
codesign --force --deep --sign - "/Applications/Folio.app" >/dev/null 2>&1
open "/Applications/Folio.app"
echo "Done. Folio is in your Applications folder. You can close this window."

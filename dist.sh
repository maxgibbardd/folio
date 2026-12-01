#!/bin/bash
# Zips the packaged apps in out/ into release/ archives.
set -e
cd "$(dirname "$0")"
mkdir -p release
rm -f release/*.zip release/*.tar.gz
for arch in arm64 x64; do
  d="out/Folio-darwin-$arch"
  [ -d "$d" ] || continue
  cp "build/mac/Install Folio.command" "$d/"
  label=$([ "$arch" = arm64 ] && echo "Apple-Silicon" || echo "Intel")
  (cd "$d" && zip -qry "../../release/Folio-Mac-$label.zip" "Folio.app" "Install Folio.command")
done
if [ -d out/Folio-win32-x64 ]; then
  rm -rf out/win-stage && mkdir -p out/win-stage && cp -r out/Folio-win32-x64 out/win-stage/Folio
  (cd out/win-stage && zip -qr ../../release/Folio-Windows.zip Folio)
fi
if [ -d out/Folio-linux-x64 ]; then
  tar -C out -czf release/Folio-Linux-x64.tar.gz --transform 's/^Folio-linux-x64/Folio/' Folio-linux-x64
fi
ls -la release

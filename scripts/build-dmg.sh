#!/bin/bash
# Build q Studio.app and a distributable q Studio.dmg.
#
#   ./scripts/build-dmg.sh
#
# Requires Xcode command line tools (swiftc, hdiutil, iconutil). The web app is
# built with Vite and embedded under Contents/Resources/web.
set -euo pipefail

cd "$(dirname "$0")/.."
ROOT="$PWD"
APP_NAME="q Studio"
BUNDLE_ID="com.thinpo.qstudio"
# A tag like v1.2.3 sets the version; otherwise the package.json version is used.
if [ -z "${VERSION:-}" ] && [ -n "${GITHUB_REF_NAME:-}" ] && [[ "$GITHUB_REF_NAME" == v* ]]; then
  VERSION="${GITHUB_REF_NAME#v}"
fi
if [ -z "${VERSION:-}" ]; then
  VERSION="$(node -p "require('./package.json').version")"
fi
BUILD_DIR="$ROOT/build"
APP="$BUILD_DIR/$APP_NAME.app"
DMG="$BUILD_DIR/q-studio-$VERSION.dmg"
STAGE="$BUILD_DIR/dmg"

echo "==> Building web app"
npm run build >/dev/null

echo "==> Compiling native shell"
rm -rf "$APP"
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"
cp "$ROOT/desktop/Info.plist" "$APP/Contents/Info.plist"
/usr/libexec/PlistBuddy -c "Set :CFBundleShortVersionString $VERSION" "$APP/Contents/Info.plist" >/dev/null
/usr/libexec/PlistBuddy -c "Set :CFBundleIdentifier $BUNDLE_ID" "$APP/Contents/Info.plist" >/dev/null

swiftc \
  -O \
  -target arm64-apple-macos13.0 \
  -framework AppKit \
  -framework WebKit \
  -framework Network \
  -o "$APP/Contents/MacOS/QStudio" \
  "$ROOT/desktop/Sources/LocalServer.swift" \
  "$ROOT/desktop/Sources/main.swift"

echo "==> Embedding web assets"
cp -R "$ROOT/dist/." "$APP/Contents/Resources/web/"

echo "==> Building icon"
ICONSET="$BUILD_DIR/AppIcon.iconset"
rm -rf "$ICONSET"
mkdir -p "$ICONSET"
SRC_ICON="$ROOT/desktop/icon.png"
if [ -f "$SRC_ICON" ]; then
  for size in 16 32 128 256 512; do
    sips -z $size $size "$SRC_ICON" --out "$ICONSET/icon_${size}x${size}.png" >/dev/null
    double=$((size * 2))
    sips -z $double $double "$SRC_ICON" --out "$ICONSET/icon_${size}x${size}@2x.png" >/dev/null
  done
  iconutil -c icns "$ICONSET" -o "$APP/Contents/Resources/AppIcon.icns"
fi

echo "==> Signing (ad-hoc)"
codesign --force --deep --sign - "$APP" 2>/dev/null || echo "    (ad-hoc signing skipped)"

echo "==> Staging DMG"
rm -rf "$STAGE" "$DMG"
mkdir -p "$STAGE"
cp -R "$APP" "$STAGE/"
ln -s /Applications "$STAGE/Applications"
cat > "$STAGE/Read Me.txt" <<'TXT'
q Studio - an Xcode-style IDE for kdb+/q, built for pv.

Install
  Drag q Studio into Applications.

Run against a live pv process
  Start the bridge inside pv:
    PV_BRIDGE_PORT=7700 pv -q bridge/bridge.q
  Then click "Connect pv" in the toolbar.

Without a connection the IDE runs its built-in q subset on sample data.

The bridge script lives in the source repo under bridge/bridge.q.
TXT

echo "==> Creating DMG"
hdiutil create \
  -volname "$APP_NAME" \
  -srcfolder "$STAGE" \
  -ov \
  -format UDZO \
  -fs HFS+ \
  "$DMG" >/dev/null

echo
echo "App: $APP"
echo "DMG: $DMG"
du -h "$DMG" | awk '{print "Size:", $1}'

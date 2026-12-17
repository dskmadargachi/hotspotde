#!/usr/bin/env bash
# Prepare build inputs that are NOT committed to git:
#   1. libnode.so (arm64-v8a) + Node headers, from the pinned
#      nodejs-mobile-react-native npm package (Node 18.20.4).
#   2. nodejs-project with production node_modules, zipped into
#      android/app/src/main/assets/nodejs-project.zip
# Run from anywhere; requires node/npm, tar, zip (or python3).
set -euo pipefail

APP_DIR="$(cd "$(dirname "$0")/.." && pwd)"
ANDROID_DIR="$APP_DIR/android"
NODE_PROJECT="$APP_DIR/nodejs-project"
NODEJS_MOBILE_VERSION="18.20.4"   # exact pin: version == upstream Node version
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

echo "==> Fetching nodejs-mobile-react-native@$NODEJS_MOBILE_VERSION"
cd "$WORK"
npm pack "nodejs-mobile-react-native@$NODEJS_MOBILE_VERSION" --silent >/dev/null
tar xzf "nodejs-mobile-react-native-$NODEJS_MOBILE_VERSION.tgz"
PKG="$WORK/package"

echo "==> Locating libnode.so (arm64-v8a) and Node headers in package"
LIBNODE="$(find "$PKG" -path '*arm64-v8a*' -name 'libnode.so' | head -1)"
NODE_H="$(find "$PKG" -path '*include/node/node.h' | head -1)"
if [ -z "$LIBNODE" ] || [ -z "$NODE_H" ]; then
  echo "ERROR: libnode.so or node.h not found in package. Contents:" >&2
  find "$PKG" -name 'libnode.so' -o -name 'node.h' >&2 || true
  exit 1
fi
mkdir -p "$ANDROID_DIR/app/src/main/jniLibs/arm64-v8a"
cp "$LIBNODE" "$ANDROID_DIR/app/src/main/jniLibs/arm64-v8a/libnode.so"
# libc++_shared.so ships with the NDK STL (c++_shared) via CMake; if the
# package also bundles one, prefer it next to libnode.so.
LIBCXX="$(find "$PKG" -path '*arm64-v8a*' -name 'libc++_shared.so' | head -1 || true)"
[ -n "$LIBCXX" ] && cp "$LIBCXX" "$ANDROID_DIR/app/src/main/jniLibs/arm64-v8a/" || true

INCLUDE_DIR="$(dirname "$(dirname "$NODE_H")")"   # .../include
mkdir -p "$ANDROID_DIR/app/src/main/cpp/libnode"
rm -rf "$ANDROID_DIR/app/src/main/cpp/libnode/include"
cp -r "$INCLUDE_DIR" "$ANDROID_DIR/app/src/main/cpp/libnode/include"
echo "    libnode: $LIBNODE"
echo "    headers: $INCLUDE_DIR"

echo "==> Installing Node project production deps (Baileys pinned)"
cd "$NODE_PROJECT"
# --ignore-scripts + engine-strict=false come from .npmrc: Baileys 6.7.x
# declares node>=20 but must install for nodejs-mobile's Node 18.
npm install --omit=dev --no-audit --no-fund

echo "==> Zipping Node project into app assets"
mkdir -p "$ANDROID_DIR/app/src/main/assets"
rm -f "$ANDROID_DIR/app/src/main/assets/nodejs-project.zip"
cd "$NODE_PROJECT"
if command -v zip >/dev/null 2>&1; then
  zip -qr "$ANDROID_DIR/app/src/main/assets/nodejs-project.zip" \
    main.js whatsapp.js package.json node_modules
else
  python3 - "$ANDROID_DIR/app/src/main/assets/nodejs-project.zip" <<'PY'
import os, sys, zipfile
out = sys.argv[1]
with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
    for name in ["main.js", "whatsapp.js", "package.json"]:
        z.write(name)
    for root, _dirs, files in os.walk("node_modules"):
        for f in files:
            z.write(os.path.join(root, f))
PY
fi
ls -lh "$ANDROID_DIR/app/src/main/assets/nodejs-project.zip" \
       "$ANDROID_DIR/app/src/main/jniLibs/arm64-v8a/libnode.so"
echo "==> Done. Now: cd android && ./gradlew assembleDebug"

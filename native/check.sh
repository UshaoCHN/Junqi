#!/usr/bin/env bash
# Compare both native distributions with the exact web build being released.
set -euo pipefail
cd "$(dirname "$0")"/..
apk=target/android/Junqi-Android.apk
if [ ! -f "$apk" ]; then apk=target/android/Junqi-unsigned.apk; fi
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
test -s target/windows/Junqi-Setup-x64.exe
unzip -q target/windows/Junqi-Portable-x64.zip -d "$tmp"
unzip -q "$apk" -d "$tmp/android"
test -s "$tmp/android/classes.dex"
test -s "$tmp/Junqi/Junqi.exe"
test -s "$tmp/Junqi/WebView2Loader.dll"
test -s dist/index.html
test -n "$(find dist/assets -name 'worker-*.js' -print -quit)"
test -n "$(find dist/assets -name '*.css' -print -quit)"
diff -qr dist "$tmp/android/assets"
diff -qr dist "$tmp/Junqi/web"
echo 'APK and Windows portable web assets match dist.'

#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"/../..
test -f dist/index.html
src=native/android
sdk=${ANDROID_HOME:-${ANDROID_SDK_ROOT:?Set ANDROID_HOME}}
bt="$sdk/build-tools/35.0.0"
platform="$sdk/platforms/android-35/android.jar"
out="$PWD/target/android"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp"/{classes,dex}
"$bt/aapt2" compile --dir "$src/res" -o "$tmp/resources.zip"
"$bt/aapt2" link --manifest "$src/AndroidManifest.xml" -I "$platform" \
    -A dist -o "$tmp/web.apk" "$tmp/resources.zip"
if [ -n "${ECJ_JAR:-}" ]; then
    java -jar "$ECJ_JAR" -8 -encoding UTF-8 -proc:none -bootclasspath "$platform" \
        -d "$tmp/classes" "$src/MainActivity.java"
else
    javac -source 8 -target 8 -encoding UTF-8 -bootclasspath "$platform" \
        -d "$tmp/classes" "$src/MainActivity.java"
fi
"$bt/d8" --release --min-api 29 --lib "$platform" --output "$tmp/dex" \
    "$tmp"/classes/io/github/ushaochn/junqi/*.class
zip -qj "$tmp/web.apk" "$tmp/dex/classes.dex"
mkdir -p "$out"
rm -f "$out"/Junqi*.apk*
"$bt/zipalign" -f 4 "$tmp/web.apk" "$out/Junqi-unsigned.apk"
"$bt/aapt" dump badging "$out/Junqi-unsigned.apk" | grep -E 'package:|sdkVersion:|targetSdk|launchable-activity'
if [ -n "${JUNQI_SIGN_DIR:-}" ]; then
    "$bt/apksigner" sign --ks "$JUNQI_SIGN_DIR/android.p12" \
        --ks-pass "file:$JUNQI_SIGN_DIR/android.pass" --ks-key-alias junqi \
        --out "$out/Junqi-Android.apk" "$out/Junqi-unsigned.apk"
    "$bt/apksigner" verify --verbose --print-certs "$out/Junqi-Android.apk"
fi

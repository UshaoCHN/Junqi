#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"/../..
test -f dist/index.html
src=native/windows
out=target/windows
app="$out/Junqi"
cache="${XDG_CACHE_HOME:-$HOME/.cache}/junqi-build"
mkdir -p "$cache" "$out"
rm -rf "$app"
mkdir "$app"
cp -R dist "$app/web"
nuget() {
    local name=$1 version=$2 digest=$3 dest=$4
    local archive="$cache/$name.$version.zip"
    if ! test -f "$archive"; then
        curl -fsSL --retry 3 "https://api.nuget.org/v3-flatcontainer/$name/$version/$name.$version.nupkg" -o "$archive"
    fi
    echo "$digest  $archive" | sha256sum --check -
    unzip -oq "$archive" -d "$out/$dest"
}
nuget microsoft.web.webview2 1.0.3405.78 d035807b2aaba871e8c014759626f566e96934e6ce6f0587056ee81d5228c373 webview
nuget microsoft.netframework.referenceassemblies.net462 1.0.3 ee692a845743500910855d4c330ca6e9ef87c16e16f740e4474d187185d66e21 framework
cp "$out/webview/build/native/x64/WebView2Loader.dll" "$app/"
cp "$out/webview/lib/net462/Microsoft.Web.WebView2."{Core,WinForms}.dll "$app/"
cp "$out/webview/LICENSE.txt" "$app/WebView2-LICENSE.txt"
rsvg-convert -h 296 public/badge.svg -o "$out/badge.png"
convert -background transparent "$out/badge.png" -gravity center -extent 300x300 +repage \
    -define icon:auto-resize=256,128,64,48,32,24,16 "$out/Junqi.ico"
sdk=$(dotnet --list-sdks | tail -1 | awk -F '[][]' '{split($1,v," ");print $2 "/" v[1]}')
ref="$out/framework/build/.NETFramework/v4.6.2"
dotnet "$sdk/Roslyn/bincore/csc.dll" -noconfig -nostdlib+ -target:winexe -platform:x64 \
    -nologo -deterministic+ -optimize+ -out:"$app/Junqi.exe" \
    -win32icon:"$out/Junqi.ico" -win32manifest:"$src/Junqi.manifest" \
    -r:"$ref/mscorlib.dll" -r:"$ref/System.dll" -r:"$ref/System.Core.dll" \
    -r:"$ref/System.Drawing.dll" -r:"$ref/System.Windows.Forms.dll" \
    -r:"$app/Microsoft.Web.WebView2.Core.dll" -r:"$app/Microsoft.Web.WebView2.WinForms.dll" "$src/Junqi.cs"
rm -f "$out/Junqi-Portable-x64.zip"
(cd "$out" && zip -qr Junqi-Portable-x64.zip Junqi)
makensis -V2 -NOCD "$src/setup.nsi"
file "$app/Junqi.exe" "$out/Junqi-Setup-x64.exe"

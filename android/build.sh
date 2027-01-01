#!/bin/bash
# Builds Hearth-Office.apk. Needs a JDK and the Android SDK (build-tools 35, platform 35).
# usage: ANDROID_SDK=/path/to/sdk KEYSTORE=my.jks KEYPASS=secret ./build.sh <folder with the web app>
set -e; cd "$(dirname "$0")"; W=$(realpath "${1:-..}"); B=$ANDROID_SDK/build-tools/35.0.0; J=$ANDROID_SDK/platforms/android-35/android.jar
rm -rf out; mkdir -p out/assets/www out/c
cp -r "$W"/*.html "$W"/*.js "$W"/pdfium.wasm "$W"/icon-192.png "$W"/manifest.webmanifest "$W"/version.json "$W"/fonts "$W"/vendor out/assets/www/; rm -f out/assets/www/sw.js
$B/aapt2 compile --dir res -o out/res.zip
$B/aapt2 link -I $J --manifest AndroidManifest.xml -A out/assets -0 wasm -o out/a.apk out/res.zip
javac -nowarn --release 11 -cp $J -d out/c src/app/mypdfeditor/*.java
$B/d8 --release --min-api 26 --lib $J --output out $(find out/c -name '*.class')
(cd out && zip -q a.apk classes.dex); $B/zipalign -f 4 out/a.apk out/b.apk
$B/apksigner sign --ks "$KEYSTORE" --ks-pass "pass:$KEYPASS" --out Hearth-Office.apk out/b.apk; rm -rf out; ls -la Hearth-Office.apk

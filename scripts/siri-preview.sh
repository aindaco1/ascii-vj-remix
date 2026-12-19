#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
platform="${PLATFORM:-$PWD/shared/dust-wave-platform}"
stage="$(node "$platform/scripts/build-mac-intent-object.mjs" RemixOutputs 13.0 \
    src-tauri/siri/OutputsIntent.swift src-tauri/siri/Host.h VideoOutputSettingsIntent SaveRemixLookIntent FadeRemixLookIntent)"
echo "Siri development stage $stage"
export CARGO_TARGET_DIR="${SIRI_PREVIEW_CACHE:-$stage/cargo}"
export MACOSX_DEPLOYMENT_TARGET=13.0
export TAURI_CONFIG='{"productName":"RemixPilot","identifier":"com.asciline.remix.dev.siripilot","bundle":{"createUpdaterArtifacts":false},"plugins":{"updater":{"endpoints":[]}}}'
cargo rustc --locked --manifest-path src-tauri/Cargo.toml --bin ascii-vj-remix \
    --features tauri/custom-protocol,siri-preview -- \
    -C "link-arg=$stage/Intents.o" -L "native=$(cat "$stage/swift-library-path.txt")" \
    -L native=/usr/lib/swift -C link-arg=-Wl,-rpath,/usr/lib/swift
./node_modules/.bin/tauri bundle --debug --bundles app --no-sign --config "$TAURI_CONFIG"
app="$CARGO_TARGET_DIR/debug/bundle/macos/RemixPilot.app"
ditto --norsrc --noextattr "$stage/Metadata.appintents" "$app/Contents/Resources/Metadata.appintents"
node "$platform/scripts/check-siri-preview.mjs" --new "$app" 13.0 VideoOutputSettingsIntent SaveRemixLookIntent FadeRemixLookIntent
echo "$app"

#!/usr/bin/env bash
# The release workflow's Tauri CLI on Linux (tauri-action's `tauriScript`): `pnpm tauri <args>`, then, after a
# build, fix-appimage.sh on the AppImage before tauri-action uploads it. Rewriting the AppImage invalidates the
# updater signature `tauri build` made, so it's signed again (`<AppImage>.sig`) when the signing key is set.
set -euo pipefail
pnpm tauri "$@"
if [ "${1:-}" = build ]; then
  for appimage in src-tauri/target/release/bundle/appimage/*.AppImage; do
    [ -e "$appimage" ] || continue
    "$(dirname "$0")/fix-appimage.sh" "$appimage"
    if [ -n "${TAURI_SIGNING_PRIVATE_KEY:-}" ]; then
      pnpm tauri signer sign "$appimage" > /dev/null
      echo "tauri-linux: re-signed $appimage"
    fi
  done
fi

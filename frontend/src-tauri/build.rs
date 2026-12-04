fn main() {
  // tauri.conf.json bundles resources/backend and resources/frontend, which backend/packaging/build.py
  // fills before a packaged build (`beforeBuildCommand`). Dev builds and `cargo check` don't run it, and
  // Tauri refuses a resource path that doesn't exist, so make sure the folders do.
  for dir in ["resources/backend", "resources/frontend"] {
    std::fs::create_dir_all(dir).expect("create resource folder");
  }
  // The packaged app loads its page from the bundled server (http://127.0.0.1), which Tauri counts as a
  // remote origin, and it blocks remote pages from the app's own commands unless a capability grants
  // them. Declaring them here generates `allow-<command>` permissions; capabilities/default.json grants
  // them. Every app command must be listed: once a manifest exists, unlisted ones are blocked everywhere.
  tauri_build::try_build(
    tauri_build::Attributes::new()
      .app_manifest(tauri_build::AppManifest::new().commands(&[
        "media_now_playing",
        "media_control",
        "update_check",
        "update_install",
      ])),
  )
  .expect("failed to run tauri-build")
}

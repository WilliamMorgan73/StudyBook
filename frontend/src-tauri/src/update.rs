//! In-app updates (#117) from the GitHub releases' `latest.json` (`plugins.updater` in tauri.conf.json).
//!
//! Checking and installing run here rather than through the updater plugin's JS API so the bundled server
//! can be stopped first: on Windows the installer has to replace `studybook-backend.exe`, which Windows
//! won't do while it's running, and the plugin ends the app with `std::process::exit` (no `RunEvent::Exit`,
//! so `Backend::stop` would never run). The page (`lib/updates.ts`) saves unsaved notes before installing.

use std::sync::Mutex;

use serde::Serialize;
use tauri::{AppHandle, Manager, State};
use tauri_plugin_updater::{Update, UpdaterExt};

use crate::backend::Backend;

const RELEASES_URL: &str = "https://github.com/WilliamMorgan73/StudyBook/releases/tag";

/// The update the last check found, kept for `update_install`.
#[derive(Default)]
pub struct PendingUpdate(Mutex<Option<Update>>);

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateInfo {
  version: String,
  current_version: String,
  /// The release's page on GitHub ("What's new").
  notes_url: String,
}

/// Asks GitHub for a newer release. `None` when this is the newest.
#[tauri::command]
pub async fn update_check(app: AppHandle, pending: State<'_, PendingUpdate>) -> Result<Option<UpdateInfo>, String> {
  let update = app
    .updater()
    .map_err(|e| e.to_string())?
    .check()
    .await
    .map_err(|e| format!("Couldn't check for updates: {e}"))?;
  let info = update.as_ref().map(|update| UpdateInfo {
    version: update.version.clone(),
    current_version: update.current_version.clone(),
    notes_url: format!("{RELEASES_URL}/v{}", update.version),
  });
  *pending.0.lock().unwrap() = update;
  Ok(info)
}

/// Downloads the update `update_check` found, stops the server, installs it and restarts into it. Only a
/// failed download comes back as an error; past that the app always restarts (on Windows the installer
/// closes the app and reopens it itself).
#[tauri::command]
pub async fn update_install(app: AppHandle, pending: State<'_, PendingUpdate>) -> Result<(), String> {
  let update = pending
    .0
    .lock()
    .unwrap()
    .take()
    .ok_or("There's no update to install. Check for updates first.")?;
  let bytes = update
    .download(|_, _| {}, || {})
    .await
    .map_err(|e| format!("Couldn't download the update: {e}"))?;
  app.state::<Backend>().stop();
  if let Err(err) = update.install(bytes) {
    // The server is already stopped, so the page can't carry on: restart into the version still installed,
    // which checks again and offers the update again.
    log::error!("Couldn't install the update: {err}");
  }
  app.restart()
}

//! The Now playing widget (#94): whatever the operating system says is playing (Spotify, a browser
//! tab, …), read from MPRIS over D-Bus on Linux and the system media transport controls on Windows.
//! Other platforms report nothing.
//!
//! A background thread, started by the first `media_now_playing` call, polls about once a second and
//! emits `media-changed` with the new `NowPlaying` (or null) when the track, its state or its position
//! changes other than by playing on. The page runs its own clock between events.

use std::sync::{Mutex, Once};
use std::time::{Duration, Instant};

use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager};

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct NowPlaying {
  pub title: String,
  pub artist: String,
  pub album: String,
  /// An https URL or a `data:` URL; the webview can't load the players' `file://` art.
  pub art_url: Option<String>,
  pub playing: bool,
  pub position_ms: Option<u64>,
  pub length_ms: Option<u64>,
  /// The app playing it, e.g. "Spotify".
  pub player: String,
}

impl NowPlaying {
  fn same_track(&self, other: &NowPlaying) -> bool {
    self.title == other.title && self.artist == other.artist && self.album == other.album && self.player == other.player
  }
}

/// Art bigger than this is left out rather than sent to the page.
const MAX_ART_BYTES: usize = 2 * 1024 * 1024;
const POLL: Duration = Duration::from_millis(1000);
/// A position this far from where playing on would have put it counts as a seek.
const SEEK_SLACK_MS: i64 = 2500;

pub struct Media {
  last: Mutex<Option<NowPlaying>>,
  started: Once,
}

impl Default for Media {
  fn default() -> Self {
    Media { last: Mutex::new(None), started: Once::new() }
  }
}

fn data_url(mime: &str, bytes: &[u8]) -> Option<String> {
  use base64::Engine;
  if bytes.is_empty() || bytes.len() > MAX_ART_BYTES {
    return None;
  }
  Some(format!("data:{mime};base64,{}", base64::engine::general_purpose::STANDARD.encode(bytes)))
}

/// Whether `next` differs from `prev` by more than playing on for `elapsed`.
fn changed(prev: &Option<NowPlaying>, next: &Option<NowPlaying>, elapsed: Duration) -> bool {
  match (prev, next) {
    (None, None) => false,
    (Some(a), Some(b)) => {
      if !a.same_track(b) || a.playing != b.playing || a.length_ms != b.length_ms || a.art_url != b.art_url {
        return true;
      }
      match (a.position_ms, b.position_ms) {
        (Some(from), Some(to)) => {
          let expected = from as i64 + if a.playing { elapsed.as_millis() as i64 } else { 0 };
          (to as i64 - expected).abs() > SEEK_SLACK_MS
        }
        (from, to) => from.is_some() != to.is_some(),
      }
    }
    _ => true,
  }
}

fn start_polling(app: &AppHandle) {
  let app = app.clone();
  std::thread::spawn(move || {
    let mut source = platform::Source::new();
    let mut emitted_at = Instant::now();
    loop {
      let next = source.now_playing();
      let state = app.state::<Media>();
      let mut last = state.last.lock().unwrap();
      if changed(&last, &next, emitted_at.elapsed()) {
        let _ = app.emit("media-changed", &next);
        emitted_at = Instant::now();
        *last = next;
      } else if next.is_none() {
        *last = None;
      }
      drop(last);
      std::thread::sleep(POLL);
    }
  });
}

/// What's playing now, or null; also starts the `media-changed` events.
#[tauri::command]
pub fn media_now_playing(app: AppHandle, media: tauri::State<'_, Media>) -> Option<NowPlaying> {
  media.started.call_once(|| {
    // The first answer comes straight away; the thread takes over from there.
    *media.last.lock().unwrap() = platform::Source::new().now_playing();
    start_polling(&app);
  });
  media.last.lock().unwrap().clone()
}

/// Play/pause, next or previous on the player `media_now_playing` reports.
#[tauri::command]
pub fn media_control(action: String) -> Result<(), String> {
  let action = match action.as_str() {
    "playPause" => platform::Action::PlayPause,
    "next" => platform::Action::Next,
    "previous" => platform::Action::Previous,
    other => return Err(format!("unknown media action {other}")),
  };
  platform::Source::new().control(action)
}

#[cfg(target_os = "linux")]
mod platform {
  use std::collections::HashMap;

  use zbus::blocking::{fdo::DBusProxy, proxy::Builder, Connection, Proxy};
  use zbus::proxy::CacheProperties;
  use zbus::zvariant::OwnedValue;

  use super::{data_url, NowPlaying};

  pub enum Action {
    PlayPause,
    Next,
    Previous,
  }

  const PREFIX: &str = "org.mpris.MediaPlayer2.";
  const PATH: &str = "/org/mpris/MediaPlayer2";

  pub struct Source {
    conn: Option<Connection>,
    /// The player shown last, preferred while nothing is playing so the widget doesn't jump around.
    current: Option<String>,
    /// The art of the track shown last, so it's read once per track.
    art: Option<(String, Option<String>)>,
  }

  impl Source {
    pub fn new() -> Self {
      Source { conn: Connection::session().ok(), current: None, art: None }
    }

    fn proxy<'a>(conn: &'a Connection, name: &'a str, interface: &'a str) -> Option<Proxy<'a>> {
      Builder::new(conn)
        .destination(name)
        .ok()?
        .path(PATH)
        .ok()?
        .interface(interface)
        .ok()?
        .cache_properties(CacheProperties::No)
        .build()
        .ok()
    }

    /// The player to show: one that's playing (the last one shown first), else the last one shown,
    /// else any paused one.
    fn pick(&mut self) -> Option<String> {
      let conn = self.conn.as_ref()?;
      let names: Vec<String> = DBusProxy::new(conn)
        .ok()?
        .list_names()
        .ok()?
        .into_iter()
        .map(|name| name.to_string())
        .filter(|name| name.starts_with(PREFIX))
        .collect();
      let status = |name: &str| -> Option<String> {
        Self::proxy(conn, name, "org.mpris.MediaPlayer2.Player")?.get_property::<String>("PlaybackStatus").ok()
      };
      let mut ordered = names.clone();
      // The last one shown first, so it wins ties.
      if let Some(current) = &self.current {
        ordered.sort_by_key(|name| name != current);
      }
      let statuses: Vec<(String, Option<String>)> = ordered.into_iter().map(|name| {
        let s = status(&name);
        (name, s)
      }).collect();
      let chosen = statuses
        .iter()
        .find(|(_, s)| s.as_deref() == Some("Playing"))
        .or_else(|| statuses.iter().find(|(name, _)| Some(name) == self.current.as_ref()))
        .or_else(|| statuses.iter().find(|(_, s)| s.as_deref() == Some("Paused")))
        .map(|(name, _)| name.clone());
      self.current = chosen.clone();
      chosen
    }

    pub fn now_playing(&mut self) -> Option<NowPlaying> {
      let name = self.pick()?;
      let conn = self.conn.as_ref()?;
      let player = Self::proxy(conn, &name, "org.mpris.MediaPlayer2.Player")?;
      let status: String = player.get_property("PlaybackStatus").ok()?;
      if status == "Stopped" {
        return None;
      }
      let metadata: HashMap<String, OwnedValue> = player.get_property("Metadata").ok()?;
      let text = |key: &str| metadata.get(key).and_then(|v| String::try_from(v.try_clone().ok()?).ok());
      let title = text("xesam:title").unwrap_or_default();
      if title.is_empty() {
        return None;
      }
      let artist = metadata
        .get("xesam:artist")
        .and_then(|v| Vec::<String>::try_from(v.try_clone().ok()?).ok())
        .map(|artists| artists.join(", "))
        .unwrap_or_default();
      let length_ms = metadata.get("mpris:length").and_then(|v| {
        let v = v.try_clone().ok()?;
        i64::try_from(v.try_clone().ok()?).ok().or_else(|| u64::try_from(v).ok().map(|n| n as i64))
      });
      let position_ms = player.get_property::<i64>("Position").ok();
      let identity = Self::proxy(conn, &name, "org.mpris.MediaPlayer2")
        .and_then(|root| root.get_property::<String>("Identity").ok())
        .unwrap_or_else(|| name.trim_start_matches(PREFIX).split('.').next().unwrap_or_default().to_string());

      let art_key = text("mpris:artUrl").unwrap_or_default();
      let art_url = match &self.art {
        Some((key, url)) if *key == art_key => url.clone(),
        _ => {
          let url = art(&art_key);
          self.art = Some((art_key, url.clone()));
          url
        }
      };

      Some(NowPlaying {
        title,
        artist,
        album: text("xesam:album").unwrap_or_default(),
        art_url,
        playing: status == "Playing",
        position_ms: position_ms.filter(|us| *us >= 0).map(|us| us as u64 / 1000),
        length_ms: length_ms.filter(|us| *us > 0).map(|us| us as u64 / 1000),
        player: identity,
      })
    }

    pub fn control(&mut self, action: Action) -> Result<(), String> {
      let name = self.pick().ok_or("Nothing is playing")?;
      let conn = self.conn.as_ref().ok_or("No session bus")?;
      let player = Self::proxy(conn, &name, "org.mpris.MediaPlayer2.Player").ok_or("Player went away")?;
      let method = match action {
        Action::PlayPause => "PlayPause",
        Action::Next => "Next",
        Action::Previous => "Previous",
      };
      player.call_method(method, &()).map(|_| ()).map_err(|e| e.to_string())
    }
  }

  /// MPRIS art as something the webview can show: https as is, a local file as a `data:` URL.
  fn art(url: &str) -> Option<String> {
    if url.starts_with("https://") {
      return Some(url.to_string());
    }
    let path = url.strip_prefix("file://")?;
    let path = percent_decode(path);
    let bytes = std::fs::read(&path).ok()?;
    let mime = if bytes.starts_with(&[0x89, b'P', b'N', b'G']) { "image/png" } else { "image/jpeg" };
    data_url(mime, &bytes)
  }

  fn percent_decode(s: &str) -> String {
    let bytes = s.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
      if bytes[i] == b'%' && i + 2 < bytes.len() {
        if let Ok(byte) = u8::from_str_radix(&s[i + 1..i + 3], 16) {
          out.push(byte);
          i += 3;
          continue;
        }
      }
      out.push(bytes[i]);
      i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
  }
}

#[cfg(windows)]
mod platform {
  use windows::Media::Control::{
    GlobalSystemMediaTransportControlsSession as Session,
    GlobalSystemMediaTransportControlsSessionManager as Manager,
    GlobalSystemMediaTransportControlsSessionPlaybackStatus as Status,
  };
  use windows::Storage::Streams::DataReader;

  use super::{data_url, NowPlaying};

  pub enum Action {
    PlayPause,
    Next,
    Previous,
  }

  pub struct Source {
    manager: Option<Manager>,
    /// The art of the track shown last, so it's read once per track.
    art: Option<(String, Option<String>)>,
  }

  impl Source {
    pub fn new() -> Self {
      let manager = Manager::RequestAsync().and_then(|op| op.get()).ok();
      Source { manager, art: None }
    }

    fn session(&self) -> Option<Session> {
      self.manager.as_ref()?.GetCurrentSession().ok()
    }

    pub fn now_playing(&mut self) -> Option<NowPlaying> {
      let session = self.session()?;
      let props = session.TryGetMediaPropertiesAsync().ok()?.get().ok()?;
      let title = props.Title().ok()?.to_string();
      if title.is_empty() {
        return None;
      }
      let artist = props.Artist().map(|s| s.to_string()).unwrap_or_default();
      let album = props.AlbumTitle().map(|s| s.to_string()).unwrap_or_default();
      let status = session.GetPlaybackInfo().ok()?.PlaybackStatus().ok()?;
      if status == Status::Stopped || status == Status::Closed {
        return None;
      }
      let timeline = session.GetTimelineProperties().ok();
      // TimeSpan counts 100 ns ticks.
      let ms = |ticks: i64| (ticks > 0).then(|| ticks as u64 / 10_000);
      let length_ms = timeline.as_ref().and_then(|t| t.EndTime().ok()).and_then(|d| ms(d.Duration));
      let position_ms = timeline.as_ref().and_then(|t| t.Position().ok()).map(|d| d.Duration.max(0) as u64 / 10_000);
      let player = session.SourceAppUserModelId().map(|s| app_name(&s.to_string())).unwrap_or_default();

      let key = format!("{title}\u{0}{artist}\u{0}{album}");
      let art_url = match &self.art {
        Some((k, url)) if *k == key => url.clone(),
        _ => {
          let url = thumbnail(&props);
          self.art = Some((key, url.clone()));
          url
        }
      };

      Some(NowPlaying {
        title,
        artist,
        album,
        art_url,
        playing: status == Status::Playing,
        position_ms: position_ms.filter(|_| length_ms.is_some()),
        length_ms,
        player,
      })
    }

    pub fn control(&mut self, action: Action) -> Result<(), String> {
      let session = self.session().ok_or("Nothing is playing")?;
      let op = match action {
        Action::PlayPause => session.TryTogglePlayPauseAsync(),
        Action::Next => session.TrySkipNextAsync(),
        Action::Previous => session.TrySkipPreviousAsync(),
      };
      op.and_then(|op| op.get()).map(|_| ()).map_err(|e| e.to_string())
    }
  }

  fn thumbnail(props: &windows::Media::Control::GlobalSystemMediaTransportControlsSessionMediaProperties) -> Option<String> {
    let stream = props.Thumbnail().ok()?.OpenReadAsync().ok()?.get().ok()?;
    let size = stream.Size().ok()? as usize;
    if size == 0 || size > super::MAX_ART_BYTES {
      return None;
    }
    let mime = stream.ContentType().map(|s| s.to_string()).unwrap_or_default();
    let reader = DataReader::CreateDataReader(&stream).ok()?;
    reader.LoadAsync(size as u32).ok()?.get().ok()?;
    let mut bytes = vec![0u8; size];
    reader.ReadBytes(&mut bytes).ok()?;
    data_url(if mime.starts_with("image/") { &mime } else { "image/png" }, &bytes)
  }

  /// "Spotify.exe" or "SpotifyAB.SpotifyMusic_zpdnekdrzrea0!Spotify" → "Spotify".
  fn app_name(id: &str) -> String {
    let last = id.rsplit('!').next().unwrap_or(id);
    last.trim_end_matches(".exe").trim_end_matches(".EXE").to_string()
  }
}

#[cfg(not(any(target_os = "linux", windows)))]
mod platform {
  use super::NowPlaying;

  pub enum Action {
    PlayPause,
    Next,
    Previous,
  }

  pub struct Source;

  impl Source {
    pub fn new() -> Self {
      Source
    }

    pub fn now_playing(&mut self) -> Option<NowPlaying> {
      None
    }

    pub fn control(&mut self, _action: Action) -> Result<(), String> {
      Err("Not supported on this platform".into())
    }
  }
}

#[cfg(test)]
mod tests {
  use super::*;

  fn track(position_ms: u64, playing: bool) -> Option<NowPlaying> {
    Some(NowPlaying {
      title: "Song".into(),
      artist: "Band".into(),
      album: "Album".into(),
      art_url: None,
      playing,
      position_ms: Some(position_ms),
      length_ms: Some(200_000),
      player: "Spotify".into(),
    })
  }

  #[test]
  fn playing_on_is_not_a_change() {
    assert!(!changed(&track(10_000, true), &track(11_000, true), Duration::from_secs(1)));
  }

  #[test]
  fn a_seek_pause_or_new_track_is() {
    assert!(changed(&track(10_000, true), &track(60_000, true), Duration::from_secs(1)));
    assert!(changed(&track(10_000, true), &track(11_000, false), Duration::from_secs(1)));
    let mut other = track(0, true);
    other.as_mut().unwrap().title = "Next song".into();
    assert!(changed(&track(10_000, true), &other, Duration::from_secs(1)));
    assert!(changed(&track(10_000, true), &None, Duration::from_secs(1)));
  }

  /// Against whatever MPRIS player is running: `cargo test --lib media -- --ignored --nocapture`.
  #[cfg(target_os = "linux")]
  #[test]
  #[ignore]
  fn reads_and_controls_the_running_player() {
    let mut source = platform::Source::new();
    let before = source.now_playing().expect("a player is running");
    println!("{before:?}");
    source.control(platform::Action::PlayPause).unwrap();
    source.control(platform::Action::Next).unwrap();
    let after = source.now_playing().expect("still running");
    println!("{after:?}");
    assert_ne!(before.playing, after.playing);
    assert_ne!(before.title, after.title);
  }

  #[test]
  fn paused_position_stays_put() {
    assert!(!changed(&track(10_000, false), &track(10_000, false), Duration::from_secs(5)));
  }
}

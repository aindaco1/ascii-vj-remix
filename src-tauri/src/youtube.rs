//! Bundled desktop helpers. The webview supplies identities only.
//! A single worker owns inventory, download, validation and cache eviction.
use crate::desktop_bridge::MediaRegistry;
use crate::media_engine::ffmpeg::{probe_video, sidecar_command, FfmpegBinaries};
use serde::Deserialize;
use serde_json::{json, Value};
use std::{
    fs,
    io::Read,
    path::{Path, PathBuf},
    process::{Command, Stdio},
    sync::{
        atomic::{AtomicU64, Ordering},
        Mutex,
    },
    thread,
    time::{Duration, Instant},
};
use tauri::{AppHandle, Manager};

const MAX_CLIP: u64 = 512 * 1024 * 1024;
const MAX_CACHE: u64 = 1024 * 1024 * 1024;
const MAX_FILES: usize = 8;
const INVALID: &str = "Invalid YouTube link";
const CANCELLED: &str = "Cancelled";
const STORAGE: &str = "Unable to use the YouTube cache";
const UNAVAILABLE: &str = "Bundled YouTube helpers are unavailable";
type Result<T> = std::result::Result<T, &'static str>;

#[derive(Deserialize)]
#[serde(tag = "action", rename_all = "camelCase", deny_unknown_fields)]
pub(crate) enum Request {
    Available,
    Cancel,
    Inventory { kind: String, id: String },
    Prepare { id: String, keep: Option<String> },
    Clear { keep: Option<String> },
    Audio { id: String, chunk: u32 },
}

#[derive(Default)]
pub(crate) struct Jobs {
    generation: AtomicU64,
    worker: Mutex<()>,
    audio: Mutex<()>,
}
impl Jobs {
    pub(crate) fn cancel(&self) -> u64 {
        self.generation.fetch_add(1, Ordering::SeqCst) + 1
    }
}

fn valid_id(id: &str) -> bool {
    id.len() == 11 && token(id)
}
fn token(id: &str) -> bool {
    id.bytes()
        .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'-' | b'_'))
}
fn canonical(kind: &str, id: &str) -> Result<String> {
    let path = match kind {
        "video" if valid_id(id) => format!("watch?v={id}"),
        "playlist" if (10..=128).contains(&id.len()) && token(id) => format!("playlist?list={id}"),
        "channel" if id.starts_with("UC") && id.len() == 24 && token(id) => {
            format!("channel/{id}/videos")
        }
        "handle"
            if (1..=30).contains(&id.chars().count())
                && id
                    .chars()
                    .all(|c| c.is_alphanumeric() || matches!(c, '-' | '_' | '.'))
                && id.chars().any(char::is_alphanumeric) =>
        {
            format!("@{id}/videos")
        }
        _ => return Err(INVALID),
    };
    Ok(format!("https://www.youtube.com/{path}"))
}

struct Tools {
    yt: PathBuf,
    deno: PathBuf,
    media: FfmpegBinaries,
}
impl Tools {
    fn release() -> bool {
        option_env!("ASCILINE_YOUTUBE_RELEASE") == Some("1")
    }

    fn bundled(app: &AppHandle) -> Option<Self> {
        let expected = if Self::release() {
            "com.asciline.remix"
        } else {
            "com.asciline.remix.dev"
        };
        if app.config().identifier != expected {
            return None;
        }
        Self::from_resources(&app.path().resource_dir().ok()?.join("resources"))
    }

    // A helper must never resolve through PATH, local developer overrides or
    // another installation. Check the same layout inside every installer.
    fn from_resources(root: &Path) -> Option<Self> {
        use std::env::consts::{ARCH, EXE_SUFFIX, OS};
        // Tauri puts resources in <prefix>/lib/<product>/resources.
        // Keep standalone Linux programs outside linuxdeploy's library scan.
        #[cfg(target_os = "linux")]
        let dir = root.ancestors().nth(3)?.join(if Self::release() {
            "libexec/ascii-vj-remix/youtube"
        } else {
            "libexec/ascii-vj-remix-dev/youtube"
        });
        #[cfg(not(target_os = "linux"))]
        let dir = root.join("youtube");
        let bin = root.join(format!("ffmpeg/{OS}-{ARCH}/bin"));
        #[cfg(windows)]
        let yt = {
            if !dir.join("yt-dlp.pyz").is_file() || !dir.join("lib/python314.zip").is_file() {
                return None;
            }
            dir.join("bin/python.exe")
        };
        #[cfg(not(windows))]
        let yt = dir.join("yt-dlp");
        let deno = dir.join(format!("deno{EXE_SUFFIX}"));
        let media = FfmpegBinaries::with_paths(
            bin.join(format!("ffmpeg{EXE_SUFFIX}")),
            bin.join(format!("ffprobe{EXE_SUFFIX}")),
        );
        if ![&yt, &deno, &media.ffmpeg, &media.ffprobe]
            .iter()
            .all(|p| p.is_file())
            || !dir.join("versions.json").is_file()
            || (cfg!(target_os = "macos") && !dir.join("_internal/Python").is_file())
        {
            return None;
        }
        Some(Self { yt, deno, media })
    }
    fn command(&self) -> Command {
        let mut cmd = sidecar_command(&self.yt);
        cmd.env_clear().env("PATH", "");
        // Only the bundled standard library and archive are importable.
        // Ignore user site packages and never write bytecode in Program Files.
        #[cfg(windows)]
        cmd.args(["-ISB", "-X", "utf8"])
            .arg(self.deno.with_file_name("yt-dlp.pyz"));
        #[cfg(windows)]
        for name in ["SystemRoot", "TEMP", "TMP"] {
            if let Some(value) = std::env::var_os(name) {
                cmd.env(name, value);
            }
        }
        cmd.env("PYTHONUTF8", "1")
            .env("DENO_NO_UPDATE_CHECK", "1")
            .args([
                "--ignore-config",
                "--no-plugin-dirs",
                "--no-update",
                "--no-cache-dir",
                "--no-remote-components",
                "--no-js-runtimes",
                "--js-runtimes",
            ])
            .arg(format!("deno:{}", self.deno.display()))
            .args([
                "--no-progress",
                "--no-warnings",
                "--socket-timeout",
                "15",
                "--retries",
                "2",
            ]);
        cmd
    }
}

// A cancelled helper must not leave Deno, FFmpeg or partial downloads running.
fn run(cmd: &mut Command, seconds: u64, cancelled: &impl Fn() -> bool) -> Result<Vec<u8>> {
    #[cfg(unix)]
    {
        use std::os::unix::process::CommandExt;
        cmd.process_group(0);
    }
    let mut child = cmd
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .spawn()
        .map_err(|_| UNAVAILABLE)?;
    let mut stdout = child.stdout.take().unwrap();
    let reader = thread::spawn(move || {
        let mut output = Vec::new();
        stdout
            .by_ref()
            .take(1024 * 1024 + 1)
            .read_to_end(&mut output)
            .map(|_| output)
    });
    let start = Instant::now();
    let result = loop {
        if cancelled() {
            break Err(CANCELLED);
        }
        if start.elapsed() > Duration::from_secs(seconds) {
            break Err("YouTube request timed out");
        }
        match child.try_wait() {
            Ok(Some(status)) => break Ok(status),
            Ok(None) => thread::sleep(Duration::from_millis(80)),
            _ => break Err("Could not load this YouTube item. Check access and connectivity."),
        }
    };
    if result.is_err() {
        #[cfg(unix)]
        // SAFETY: only signal the private process group created above.
        unsafe {
            libc::kill(-(child.id() as i32), libc::SIGKILL);
        }
        #[cfg(windows)]
        if let Some(system) = std::env::var_os("SystemRoot") {
            // Kill the PyInstaller worker and its descendants too.
            let _ = sidecar_command(&PathBuf::from(system).join("System32/taskkill.exe"))
                .args(["/F", "/T", "/PID", &child.id().to_string()])
                .output();
        }
        let _ = child.kill();
        let _ = child.wait();
    }
    let output = reader
        .join()
        .map_err(|_| UNAVAILABLE)?
        .map_err(|_| UNAVAILABLE)?;
    if !result?.success() {
        return Err("Could not load this YouTube item. Check access and connectivity.");
    }
    if output.len() > 1024 * 1024 {
        return Err("YouTube response too large");
    }
    Ok(output)
}

fn entries(data: &[u8]) -> Result<Value> {
    let mut items = Vec::new();
    for line in data.split(|b| *b == b'\n').take(100) {
        let Ok(row) = serde_json::from_slice::<Value>(line) else {
            continue;
        };
        let Some(id) = row["id"].as_str().filter(|id| valid_id(id)) else {
            continue;
        };
        if matches!(
            row["live_status"].as_str(),
            Some("is_live" | "is_upcoming" | "post_live")
        ) || matches!(
            row["availability"].as_str(),
            Some("private" | "premium_only" | "subscriber_only" | "needs_auth")
        ) {
            continue;
        }
        let title: String = row["title"]
            .as_str()
            .unwrap_or(id)
            .chars()
            .filter(|c| !c.is_control())
            .take(140)
            .collect();
        items.push(json!({"id":id, "title":title}));
    }
    if items.is_empty() {
        return Err("No playable videos found");
    }
    Ok(Value::Array(items))
}

fn inventory(tools: &Tools, kind: &str, id: &str, cancelled: &impl Fn() -> bool) -> Result<Value> {
    let url = canonical(kind, id)?;
    let mut cmd = inventory_command(tools);
    cmd.args(["--", &url]);
    entries(&run(&mut cmd, 75, cancelled)?)
}

fn inventory_command(tools: &Tools) -> Command {
    let mut cmd = tools.command();
    cmd.args([
        "--flat-playlist",
        "--lazy-playlist",
        "--ignore-errors",
        "--playlist-end",
        "100",
        "--skip-download",
        "--print",
        "%(.{id,title,live_status,availability})j",
    ]);
    cmd
}

#[derive(Debug)]
struct Clip {
    path: PathBuf,
    size: u64,
    time: std::time::SystemTime,
}
fn clips(root: &Path) -> Result<Vec<Clip>> {
    let mut files = Vec::new();
    for entry in fs::read_dir(root).map_err(|_| STORAGE)? {
        let entry = entry.map_err(|_| STORAGE)?;
        let path = entry.path();
        let Some(name) = path.file_name().and_then(|x| x.to_str()) else {
            continue;
        };
        if !entry.file_type().map_err(|_| STORAGE)?.is_file()
            || !name.ends_with(".mp4")
            || !name.get(..11).is_some_and(valid_id)
            || !name[11..].starts_with(".load-")
        {
            continue;
        }
        let meta = entry.metadata().map_err(|_| STORAGE)?;
        files.push(Clip {
            path,
            size: meta.len(),
            time: meta.modified().map_err(|_| STORAGE)?,
        });
    }
    files.sort_by_key(|c| std::cmp::Reverse(c.time));
    Ok(files)
}
fn evict(files: &[Clip], keep: Option<&Path>, new: Option<&Path>) -> Vec<PathBuf> {
    let mut total = 0;
    let mut count = 0;
    let protected = |f: &Clip| Some(f.path.as_path()) == keep || Some(f.path.as_path()) == new;
    for f in files.iter().filter(|f| protected(f)) {
        total += f.size;
        count += 1;
    }
    let mut remove = Vec::new();
    for f in files.iter().filter(|f| !protected(f)) {
        if new.is_none() || count >= MAX_FILES || total + f.size > MAX_CACHE {
            remove.push(f.path.clone());
        } else {
            count += 1;
            total += f.size;
        }
    }
    remove
}

fn valid_clip(tools: &Tools, path: &Path) -> bool {
    fs::symlink_metadata(path).is_ok_and(|m| m.is_file() && (1..=MAX_CLIP).contains(&m.len()))
        && probe_video(&tools.media, path).is_ok_and(|probe| {
            probe.width > 0 && probe.height > 0 && probe.duration_seconds.is_some_and(|t| t > 0.0)
        })
}

fn download_command(tools: &Tools, work: &Path) -> Command {
    let mut cmd = tools.command();
    cmd.current_dir(work).env("HOME",work).env("TMPDIR",work)
        .args(["--no-playlist","--max-filesize","512M","--match-filters","!is_live & !is_upcoming",
            "--format","bv[ext=mp4][vcodec^=avc1][height<=720]+ba[ext=m4a]/b[ext=mp4][height<=720]/bv[ext=mp4][height<=720]+ba[ext=m4a]",
            "--merge-output-format","mp4","--ffmpeg-location"])
        .arg(&tools.media.ffmpeg).args(["--output","clip.%(ext)s"]);
    cmd
}

fn fetch(tools: &Tools, root: &Path, id: &str, cancelled: &impl Fn() -> bool) -> Result<PathBuf> {
    let url = canonical("video", id)?;
    let work = tempfile::Builder::new()
        .prefix("load-")
        .tempdir_in(root)
        .map_err(|_| STORAGE)?;
    let tmp = work.path().join("clip.mp4");
    let mut cmd = download_command(tools, work.path());
    cmd.args(["--", &url]);
    run(&mut cmd, 900, cancelled)?;
    if cancelled() {
        return Err(CANCELLED);
    }
    if !valid_clip(tools, &tmp) {
        return Err("No supported recording up to 720p and 512 MiB was available");
    }
    let name = work.path().file_name().unwrap().to_string_lossy();
    let final_path = root.join(format!("{id}.{name}.mp4"));
    fs::rename(tmp, &final_path).map_err(|_| STORAGE)?;
    Ok(final_path)
}

fn cache_root(app: &AppHandle) -> Result<PathBuf> {
    let root = app
        .path()
        .app_cache_dir()
        .map_err(|_| STORAGE)?
        .join("youtube");
    fs::create_dir_all(&root).map_err(|_| STORAGE)?;
    if fs::symlink_metadata(&root)
        .map_err(|_| STORAGE)?
        .file_type()
        .is_symlink()
    {
        return Err(STORAGE);
    }
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        fs::set_permissions(&root, fs::Permissions::from_mode(0o700)).map_err(|_| STORAGE)?;
    }
    root.canonicalize().map_err(|_| STORAGE)
}

fn cache(
    app: &AppHandle,
    tools: &Tools,
    id: Option<&str>,
    keep: Option<&str>,
    cancelled: &impl Fn() -> bool,
) -> Result<Value> {
    let registry = app.state::<MediaRegistry>();
    let root = cache_root(app)?;
    let registered = registry.list().map_err(|_| STORAGE)?;
    let protected = registered
        .iter()
        .find(|f| Some(f.id.as_str()) == keep)
        .map(|f| f.path.as_path());
    let next = if let Some(id) = id {
        if !valid_id(id) {
            return Err(INVALID);
        }
        let cached = clips(&root)?.into_iter().find(|f| {
            f.path
                .file_name()
                .unwrap()
                .to_string_lossy()
                .starts_with(id)
                && valid_clip(tools, &f.path)
        });
        Some(match cached {
            Some(clip) => {
                fs::File::options()
                    .write(true)
                    .open(&clip.path)
                    .and_then(|f| f.set_modified(std::time::SystemTime::now()))
                    .map_err(|_| STORAGE)?;
                clip.path
            }
            None => fetch(tools, &root, id, cancelled)?,
        })
    } else {
        None
    };
    if cancelled() {
        return Err(CANCELLED);
    }
    for path in evict(&clips(&root)?, protected, next.as_deref()) {
        for file in registered.iter().filter(|f| f.path == path) {
            registry.forget(app, &file.id).map_err(|_| STORAGE)?;
        }
        fs::remove_file(path).map_err(|_| STORAGE)?;
    }
    let Some(next) = next else {
        return Ok(Value::Null);
    };
    let file = match registered.into_iter().find(|f| f.path == next) {
        Some(file) => file,
        None => registry.register(app, next).map_err(|_| STORAGE)?,
    };
    Ok(json!(file))
}

// Webviews without an MP4 decoder use the existing raw video reader.
// Four seconds of 48 kHz stereo s16 fit within the same 1 MiB reader limit.
// The separate lock lets playback continue while the next item is loading.
fn audio_chunk(tools: &Tools, file: &Path, chunk: u32) -> Result<Vec<u8>> {
    let start = chunk.checked_mul(4).ok_or(INVALID)?;
    let mut cmd = sidecar_command(&tools.media.ffmpeg);
    cmd.args(["-nostdin", "-v", "error", "-ss", &start.to_string(), "-i"])
        .arg(file)
        .args([
            "-t", "4", "-map", "0:a:0", "-ac", "2", "-ar", "48000", "-f", "s16le", "pipe:1",
        ]);
    run(&mut cmd, 10, &|| false)
}

fn cached_audio(app: &AppHandle, tools: &Tools, id: &str, chunk: u32) -> Result<Value> {
    use base64::{engine::general_purpose::STANDARD, Engine};
    let jobs = app.state::<Jobs>();
    let _lock = jobs.audio.lock().map_err(|_| UNAVAILABLE)?;
    let root = cache_root(app)?;
    let path = app
        .state::<MediaRegistry>()
        .path_for(id)
        .map_err(|_| INVALID)?;
    if !clips(&root)?.iter().any(|clip| clip.path == path) {
        return Err(INVALID);
    }
    Ok(Value::String(
        STANDARD.encode(audio_chunk(tools, &path, chunk)?),
    ))
}

pub(crate) fn bundled(app: &AppHandle) -> bool {
    Tools::bundled(app).is_some()
}

#[tauri::command]
pub(crate) async fn youtube_media(app: AppHandle, request: Request) -> Result<Value> {
    let tools = Tools::bundled(&app);
    if matches!(request, Request::Available) {
        return Ok(json!(tools.is_some()));
    }
    let tools = tools.ok_or(UNAVAILABLE)?;
    if let Request::Audio { id, chunk } = request {
        return tauri::async_runtime::spawn_blocking(move || {
            cached_audio(&app, &tools, &id, chunk)
        })
        .await
        .map_err(|_| UNAVAILABLE)?;
    }
    let ticket = app.state::<Jobs>().cancel();
    if matches!(request, Request::Cancel) {
        return Ok(Value::Null);
    }
    tauri::async_runtime::spawn_blocking(move || {
        let jobs = app.state::<Jobs>();
        let _lock = jobs.worker.lock().map_err(|_| UNAVAILABLE)?;
        let cancelled = || jobs.generation.load(Ordering::SeqCst) != ticket;
        if cancelled() {
            return Err(CANCELLED);
        }
        match request {
            Request::Inventory { kind, id } => inventory(&tools, &kind, &id, &cancelled),
            Request::Prepare { id, keep } => {
                cache(&app, &tools, Some(&id), keep.as_deref(), &cancelled)
            }
            Request::Clear { keep } => cache(&app, &tools, None, keep.as_deref(), &cancelled),
            _ => Err(INVALID),
        }
    })
    .await
    .map_err(|_| UNAVAILABLE)?
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_known_youtube_identities_reach_helpers() {
        for (kind, id, path) in [
            ("video", "aZ1_2-3XYZ4", "watch?v=aZ1_2-3XYZ4"),
            ("playlist", "PL123456789", "playlist?list=PL123456789"),
            ("handle", "example.test", "@example.test/videos"),
            (
                "channel",
                "UC1234567890123456789012",
                "channel/UC1234567890123456789012/videos",
            ),
        ] {
            assert_eq!(
                canonical(kind, id).unwrap(),
                format!("https://www.youtube.com/{path}")
            );
        }
        for (kind, id) in [
            ("video", "abcdefghij/"),
            ("video", "abcde?fghij"),
            ("handle", "../evil"),
            ("handle", "a:b"),
            ("playlist", "PL12345678&x=1"),
            ("channel", "https://youtube.com"),
            ("url", "aZ1_2-3XYZ4"),
        ] {
            assert!(canonical(kind, id).is_err());
        }
        assert!(serde_json::from_value::<Request>(
            json!({"action":"prepare","id":"aZ1_2-3XYZ4","path":"file"})
        )
        .is_err());
    }

    #[test]
    fn inventory_is_bounded_and_excludes_live_and_private_items() {
        let line = r#"{"id":"aZ1_2-3XYZ4","title":"First\nTitle","webpage_url":"private","other":"ignored"}"#;
        let input = format!(
            r#"{line}
{{"id":"aaaaaaaaaaa","live_status":"is_live"}}
{{"id":"bbbbbbbbbbb","availability":"private"}}
{{"id":"ccccccccccc","live_status":"is_upcoming"}}
{{"id":"bad"}}
{{"id":"ddddddddddd","title":"Last"}}"#
        );
        assert_eq!(
            entries(input.as_bytes()).unwrap(),
            json!([{"id":"aZ1_2-3XYZ4","title":"FirstTitle"},{"id":"ddddddddddd","title":"Last"}])
        );
        assert_eq!(
            entries((line.to_string() + "\n").repeat(130).as_bytes())
                .unwrap()
                .as_array()
                .unwrap()
                .len(),
            100
        );
        assert!(entries(b"not json").is_err());
    }

    #[test]
    fn cache_protects_current_and_next_respects_both_limits_and_ignores_other_files() {
        let dir = tempfile::tempdir().unwrap();
        for name in [
            "ignore.txt",
            "other_name.mp4",
            "AAAAAAAAAAA.untouched.mp4",
            "AAAAAAAAAAA.load-123456.mp4",
        ] {
            fs::write(dir.path().join(name), b"x").unwrap();
        }
        #[cfg(unix)]
        std::os::unix::fs::symlink(
            dir.path().join("ignore.txt"),
            dir.path().join("CCCCCCCCCCC.load-123456.mp4"),
        )
        .unwrap();
        assert_eq!(clips(dir.path()).unwrap().len(), 1);
        let mut files: Vec<Clip> = (0..10)
            .map(|i| Clip {
                path: i.to_string().into(),
                size: 1,
                time: std::time::UNIX_EPOCH,
            })
            .collect();
        let current = Path::new("9");
        let next = Path::new("8");
        assert_eq!(
            evict(&files, Some(current), Some(next)),
            [PathBuf::from("6"), PathBuf::from("7")]
        );
        files[9].size = MAX_CLIP;
        files[8].size = MAX_CLIP;
        assert_eq!(evict(&files, Some(current), Some(next)).len(), 8);
        assert_eq!(evict(&files, Some(current), None).len(), 9);
        assert_eq!(evict(&files, None, None).len(), 10);
    }

    #[cfg(unix)]
    #[test]
    fn superseding_a_job_stops_the_child_and_its_reader() {
        let start = Instant::now();
        let result = run(Command::new("/bin/sleep").arg("12"), 5, &|| {
            start.elapsed() >= Duration::from_millis(80)
        });
        assert_eq!(result, Err(CANCELLED));
        assert!(start.elapsed() < Duration::from_secs(4));
    }
}

#[cfg(test)]
mod package_test;

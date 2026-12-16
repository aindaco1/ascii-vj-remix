use crate::bundled_media::{is_safe_bundled_media_path, resolve_bundled_media_path};
use crate::desktop_bridge::{media_binaries_for_app, MediaRegistry};
use crate::crash_reporter::{capture_internal_report, CrashReportInput};
use crate::media_engine::ffmpeg::{
    probe_video, spawn_platform_camera_rgb_reader, spawn_rgb_reader_with_options,
    CameraReaderOptions, DecodeConfig, DecodedRgbFrame, FfmpegBinaries, FfmpegRgbFrameReader,
    RgbReaderOptions, VideoProbe,
};
#[cfg(target_os = "macos")]
use crate::system_audio::{InputAudioCaptureState, SystemAudioCaptureState, SystemAudioFeatures};
use base64::{engine::general_purpose, Engine as _};
use image::codecs::jpeg::JpegEncoder;
#[cfg(target_os = "macos")]
use objc2::rc::autoreleasepool;
use serde::{Deserialize, Serialize};
#[cfg(target_os = "macos")]
use std::ffi::c_void;
use std::fs;
#[cfg(target_os = "macos")]
use std::io::Write;
use std::num::NonZeroU32;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{mpsc, Arc, Mutex, OnceLock};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};
use tauri::{
    AppHandle, Emitter, Manager, PhysicalPosition, PhysicalSize, Position, Size, State, Window,
    WindowBuilder, WindowEvent,
};

pub(crate) mod gpu;
mod native_camera;
mod palette;
mod spatial;

const NATIVE_OUTPUT_LABEL: &str = "native-output";
const NATIVE_OUTPUT_CLOSED_EVENT: &str = "asciline-native-output-closed";
const DEFAULT_OUTPUT_WIDTH: u32 = 1280;
const DEFAULT_OUTPUT_HEIGHT: u32 = 720;
const MAX_SAMPLE_DIMENSION: u32 = 1280;
const MAX_MIRROR_DIMENSION: u32 = 1280;
const MAX_MIRROR_PIXELS: u32 = 1_500_000;
const MAX_MIRROR_DATA_URL_BYTES: usize = 8 * 1024 * 1024;
const MAX_NATIVE_CELLS: f64 = 500_000.0;
const MAX_READER_FRAMES: usize = 1_000_000_000;
const MAX_NATIVE_SOURCE_FPS: f64 = 60.0;
const DEFAULT_NATIVE_SOURCE_FPS: f64 = 24.0;
const MIRROR_SOURCE_KEY: &str = "mirror";
const NATIVE_CAMERA_SOURCE_KEY: &str = "native-camera";
const NATIVE_CAMERA_PREVIEW_MAGIC: &[u8; 4] = b"AVP1";
const NATIVE_CAMERA_PREVIEW_HEADER_BYTES: usize = 32;
const NATIVE_CAMERA_PREVIEW_MAX_WIDTH: u32 = 640;
const NATIVE_CAMERA_PREVIEW_MAX_HEIGHT: u32 = 360;
const NATIVE_CAMERA_PREVIEW_JPEG_QUALITY: u8 = 72;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct NativeOutputCapabilities {
    pub native_camera: bool,
    pub native_camera_exclusive: bool,
    pub native_camera_exclusive_fallback: bool,
    pub native_camera_preview_bridge: bool,
    pub native_camera_mirror_fallback: bool,
    pub mirror: bool,
}

#[tauri::command]
pub fn get_native_output_capabilities(warm_gpu: Option<bool>) -> NativeOutputCapabilities {
    #[cfg(not(test))]
    if warm_gpu == Some(true) { gpu::prewarm(); }
    #[cfg(test)]
    let _ = warm_gpu;
    NativeOutputCapabilities {
        native_camera: cfg!(any(
            target_os = "macos",
            target_os = "windows",
            target_os = "linux"
        )),
        native_camera_exclusive: cfg!(any(target_os = "windows", target_os = "linux")),
        native_camera_exclusive_fallback: false,
        native_camera_preview_bridge: cfg!(target_os = "windows"),
        native_camera_mirror_fallback: cfg!(any(target_os = "windows", target_os = "linux")),
        mirror: true,
    }
}

fn capture_native_output_failure(app: &AppHandle, component: &str, error: &str) {
    let _ = capture_internal_report(
        app,
        CrashReportInput {
            kind: Some("native-output-error".to_string()),
            surface: Some("native-output".to_string()),
            message: Some(error.to_string()),
            stack: None,
            context: Some(serde_json::json!({ "component": component })),
        },
    );
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NativeOutputWindowRequest {
    pub payload: NativeOutputPayload,
    pub display_preference: Option<String>,
    pub visible: Option<bool>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NativeOutputPayload {
    pub output_mode: Option<String>,
    pub label: Option<String>,
    pub native_source_id: Option<String>,
    pub params: NativeOutputParams,
    pub media_state: Option<NativeOutputMediaState>,
    pub transition: Option<NativeOutputTransition>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NativeOutputMediaState {
    pub current_time: Option<f64>,
    pub paused: Option<bool>,
    pub ended: Option<bool>,
    pub playback_rate: Option<f64>,
    pub captured_at_unix_ms: Option<f64>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NativeOutputTransition {
    pub kind: Option<String>,
    pub start_at_unix_ms: Option<f64>,
    pub duration_ms: Option<f64>,
    pub from_params: NativeOutputParams,
}

#[derive(Debug, Clone, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NativeOutputParams {
    #[serde(flatten)]
    pub spatial: spatial::Input,
    pub source_mode: Option<String>,
    pub media_url: Option<String>,
    pub media_type: Option<String>,
    pub source_name: Option<String>,
    #[serde(rename = "loop")]
    pub loop_: Option<bool>,
    pub cols: Option<f64>,
    pub rows: Option<f64>,
    pub auto_rows: Option<bool>,
    pub fps: Option<f64>,
    pub saturation_boost: Option<f64>,
    pub contrast_boost: Option<f64>,
    pub brightness: Option<f64>,
    pub bright_output: Option<bool>,
    pub gamma: Option<f64>,
    pub bg_blend: Option<f64>,
    pub quantize_bits: Option<f64>,
    pub palette_id: Option<String>,
    pub palette_mapping: Option<String>,
    pub palette_colors: Option<Vec<[u8; 3]>>,
    pub palette_cycle_ranges: Option<Vec<palette::CycleRange>>,
    pub palette_cycle_mode: Option<String>,
    pub palette_cycle_amount: Option<f64>,
    pub palette_cycle_transport: Option<palette::Transport>,
    pub palette_cycle_clock_ms: Option<f64>,
    pub dither_mode: Option<String>,
    pub dither_strength: Option<f64>,
    pub dither_scale: Option<f64>,
    pub dither_bias: Option<f64>,
    pub dither_invert: Option<bool>,
    pub jitter_amount: Option<f64>,
    pub jitter_speed: Option<f64>,
    pub sample_x: Option<f64>,
    pub sample_y: Option<f64>,
    pub smoothing: Option<bool>,
    pub cell_width: Option<f64>,
    pub cell_height: Option<f64>,
    pub aspect_correction: Option<f64>,
    pub mirror_x: Option<bool>,
    pub pixel: Option<bool>,
    pub solid_mode: Option<bool>,
    pub glyph_mode: Option<bool>,
    pub charset: Option<String>,
    pub charset_ramp: Option<String>,
    pub custom_glyph_ramp: Option<String>,
    pub glyph_depth: Option<f64>,
    pub glyph_offset: Option<f64>,
    pub glyph_reverse: Option<bool>,
    pub glyph_color_mode: Option<String>,
    pub glyph_color: Option<String>,
    pub background_color: Option<String>,
    pub atlas_style: Option<String>,
    pub font_family: Option<String>,
    pub min_glyph_intensity: Option<f64>,
    pub camera_device_label: Option<String>,
    pub camera_selected_device_labels: Option<Vec<String>>,
    pub camera_resolution: Option<String>,
    pub camera_capture_width: Option<f64>,
    pub camera_capture_height: Option<f64>,
    pub camera_fps: Option<f64>,
    pub camera_mirror: Option<bool>,
    pub native_wtf_active: Option<bool>,
    pub wtf_visibility_guard: Option<bool>,
    pub audio_reactive_active: Option<bool>,
    pub audio_reactive_source: Option<String>,
    pub audio_reactive_preset: Option<String>,
    pub audio_reactive_sensitivity: Option<f64>,
    pub audio_reactive_beat_amount: Option<f64>,
    pub audio_reactive_bass_amount: Option<f64>,
    pub audio_reactive_mid_amount: Option<f64>,
    pub audio_reactive_treble_amount: Option<f64>,
    pub audio_reactive_flux_amount: Option<f64>,
    pub audio_reactive_presence_amount: Option<f64>,
    pub audio_reactive_density_dampening: Option<f64>,
    pub audio_reactive_noise_floor: Option<f64>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct NativeOutputWindowResult {
    pub opened: bool,
    pub backend: String,
    pub reason: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NativeOutputFrame {
    pub seq: u64,
    pub data_url: String,
    pub width: Option<u32>,
    pub height: Option<u32>,
    pub smoothing: Option<bool>,
    pub label: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NativeOutputPixels {
    pub seq: u64,
    pub width: u32,
    pub height: u32,
    pub rgba: Vec<u8>,
    pub smoothing: Option<bool>,
    pub label: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct NativeOutputFrameResult {
    pub accepted: bool,
    pub reason: Option<String>,
}

#[derive(Debug, Default, Clone)]
pub struct NativeOutputState {
    inner: Arc<Mutex<NativeOutputInner>>,
    next_generation: Arc<AtomicU64>,
}

#[derive(Debug, Default)]
struct NativeOutputInner {
    handle: Option<NativeOutputHandle>,
}

#[derive(Debug)]
struct NativeOutputHandle {
    generation: u64,
    source_key: String,
    stop: Arc<AtomicBool>,
    worker: Option<std::thread::JoinHandle<()>>,
    params: Arc<Mutex<NativeRenderParams>>,
    transition: Arc<Mutex<Option<NativeRenderTransition>>>,
    param_version: Arc<AtomicU64>,
    mirror_slot: Option<Arc<NativeMirrorFrameSlot>>,
    camera_preview_slot: Option<Arc<NativeCameraPreviewFrameSlot>>,
    #[cfg(target_os = "macos")]
    _display_link: Option<NativeMacDisplayLinkPresenter>,
    window: Window,
}

#[derive(Debug, Clone)]
struct NativeOutputSource {
    path: PathBuf,
    source_key: String,
    media_type: String,
    start_seconds: Option<f64>,
    captured_at_unix_ms: Option<f64>,
    playback_rate: f64,
}

#[derive(Debug, Clone)]
struct NativeCameraSource {
    source_key: String,
    device_label: Option<String>,
    capture_width: Option<u32>,
    capture_height: Option<u32>,
    output_width: u32,
    output_height: u32,
    capture_fps: f64,
}

#[derive(Debug)]
enum CameraFrameReader {
    Native(native_camera::NativeCameraFrameReader),
    Ffmpeg(FfmpegRgbFrameReader),
}

#[derive(Debug)]
enum CameraFrameRead {
    Frame(DecodedRgbFrame),
    Pending,
    Ended,
}

impl CameraFrameReader {
    fn read_frame(&mut self) -> Result<CameraFrameRead, String> {
        match self {
            Self::Native(reader) => reader.read_latest_frame().map(|frame| {
                frame
                    .map(CameraFrameRead::Frame)
                    .unwrap_or(CameraFrameRead::Pending)
            }),
            Self::Ffmpeg(reader) => reader
                .read_next_frame()
                .map(|frame| {
                    frame
                        .map(CameraFrameRead::Frame)
                        .unwrap_or(CameraFrameRead::Ended)
                })
                .map_err(|error| error.to_string()),
        }
    }
}

#[derive(Debug, Default)]
struct NativeMirrorFrameSlot {
    frame: Mutex<Option<NativeMirrorFrame>>,
    version: AtomicU64,
}

#[derive(Debug, Default)]
struct NativeCameraPreviewFrameSlot {
    frame: Mutex<Option<Arc<DecodedRgbFrame>>>,
    version: AtomicU64,
}

impl NativeCameraPreviewFrameSlot {
    #[cfg_attr(target_os = "macos", allow(dead_code))]
    fn set(&self, frame: Arc<DecodedRgbFrame>) -> Result<(), String> {
        *self
            .frame
            .lock()
            .map_err(|_| "native camera preview frame lock poisoned".to_string())? = Some(frame);
        self.version.fetch_add(1, Ordering::Release);
        Ok(())
    }

    fn latest_after(&self, after_version: u64) -> Option<(u64, Arc<DecodedRgbFrame>)> {
        let version = self.version.load(Ordering::Acquire);
        if version <= after_version {
            return None;
        }
        let frame = self.frame.lock().ok()?.clone()?;
        Some((version, frame))
    }
}

// Windows opens one camera once. Capture continues independently of GPU
// presentation and JPEG consumers; neither can hold up the other or queue
// stale frames. The COM reader never leaves its owning thread.
#[cfg(target_os = "windows")]
struct WindowsCameraCapture {
    slot: Arc<NativeCameraPreviewFrameSlot>,
    stop: Arc<AtomicBool>,
    worker: Option<std::thread::JoinHandle<()>>,
}

#[cfg(target_os = "windows")]
impl WindowsCameraCapture {
    async fn start(binaries: FfmpegBinaries, source: NativeCameraSource, stop: Arc<AtomicBool>) -> Result<Self, String> {
        let started_at = Instant::now();
        let slot = Arc::new(NativeCameraPreviewFrameSlot::default());
        let capture_slot = slot.clone();
        let capture_stop = stop.clone();
        let (ready_tx, ready_rx) = mpsc::sync_channel(1);
        let worker = std::thread::spawn(move || {
            let result = (|| {
                let mut reader = open_camera_frame_reader(&binaries, &source, native_camera_source_fps(&source))?;
                let mut ready = false;
                while !capture_stop.load(Ordering::Relaxed) {
                    match reader.read_frame()? {
                        CameraFrameRead::Frame(frame) => {
                            capture_slot.set(Arc::new(frame))?;
                            if !ready { let _ = ready_tx.send(Ok(())); ready = true; }
                        }
                        CameraFrameRead::Pending => std::thread::sleep(Duration::from_millis(2)),
                        CameraFrameRead::Ended => return Err("Windows camera capture ended".to_string()),
                    }
                }
                Ok::<(), String>(())
            })();
            if let Err(error) = result {
                let _ = ready_tx.try_send(Err(error.clone()));
                eprintln!("[NativeOutputCameraCapture] {error}");
                capture_stop.store(true, Ordering::Relaxed);
            }
        });
        let capture = Self { slot, stop, worker: Some(worker) };
        tauri::async_runtime::spawn_blocking(move || {
            ready_rx.recv_timeout(Duration::from_secs(8))
                .map_err(|_| "Windows camera did not produce a first frame within 8 seconds".to_string())??;
            eprintln!("[NativeOutputStartup] phase=camera-first-frame elapsedMs={}", started_at.elapsed().as_millis());
            Ok(capture)
        }).await.map_err(|error| error.to_string())?
    }
}

#[cfg(target_os = "windows")]
impl Drop for WindowsCameraCapture {
    fn drop(&mut self) {
        self.stop.store(true, Ordering::Relaxed);
        if let Some(worker) = self.worker.take() { let _ = worker.join(); }
    }
}

#[cfg(target_os = "macos")]
#[derive(Debug, Default)]
struct NativeRenderFrameSlot {
    frame: Mutex<Option<Arc<DecodedRgbFrame>>>,
    version: AtomicU64,
}

#[cfg(target_os = "macos")]
impl NativeRenderFrameSlot {
    fn set(&self, frame: DecodedRgbFrame) -> Result<(), String> {
        *self
            .frame
            .lock()
            .map_err(|_| "native render frame lock poisoned".to_string())? = Some(Arc::new(frame));
        self.version.fetch_add(1, Ordering::Release);
        Ok(())
    }

    fn latest(&self) -> Option<(u64, Arc<DecodedRgbFrame>)> {
        let version = self.version.load(Ordering::Acquire);
        let frame = self.frame.lock().ok()?.clone()?;
        Some((version, frame))
    }
}

#[derive(Debug, Clone)]
struct NativeMirrorFrame {
    width: u32,
    height: u32,
    data: Vec<u8>,
    smoothing: bool,
}

#[derive(Debug, Clone)]
#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
struct NativeRenderParams {
    spatial: spatial::Params,
    loop_media: bool,
    pause_media: bool,
    cols: u32,
    rows: u32,
    auto_rows: bool,
    fps: f64,
    saturation_boost: f64,
    contrast_boost: f64,
    brightness: f64,
    bright_output: bool,
    gamma: f64,
    bg_blend: f64,
    quantize_bits: u32,
    palette_id: String,
    palette_mapping: String,
    palette_colors: Vec<[u8; 3]>,
    palette_luminance_order: Vec<usize>,
    palette_cycle_ranges: Vec<palette::CycleRange>,
    palette_cycle_mode: String,
    palette_cycle_amount: f64,
    palette_cycle_transport: palette::Transport,
    dither_mode: String,
    dither_strength: f64,
    dither_scale: u32,
    dither_bias: f64,
    dither_invert: bool,
    jitter_amount: f64,
    jitter_speed: f64,
    sample_x: f64,
    sample_y: f64,
    cell_width: u32,
    cell_height: u32,
    aspect_correction: f64,
    mirror_x: bool,
    pixel: bool,
    solid_mode: bool,
    glyph_mode: bool,
    charset: String,
    charset_ramp: String,
    glyph_depth: u32,
    glyph_offset: u32,
    glyph_reverse: bool,
    glyph_color_mode: String,
    glyph_color: [u8; 3],
    background_color: [u8; 3],
    #[allow(dead_code)]
    atlas_style: String,
    #[allow(dead_code)]
    font_family: String,
    #[allow(dead_code)]
    min_glyph_intensity: u8,
    native_wtf_active: bool,
    wtf_visibility_guard: bool,
    audio_reactive_active: bool,
    audio_reactive_source: String,
    audio_reactive_preset: String,
    audio_reactive_sensitivity: f64,
    audio_reactive_beat_amount: f64,
    audio_reactive_bass_amount: f64,
    audio_reactive_mid_amount: f64,
    audio_reactive_treble_amount: f64,
    audio_reactive_flux_amount: f64,
    audio_reactive_presence_amount: f64,
    audio_reactive_density_dampening: f64,
    audio_reactive_noise_floor: f64,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum NativeTransitionKind {
    Tween,
    Crossfade,
}

#[derive(Debug, Clone)]
struct NativeRenderTransition {
    kind: NativeTransitionKind,
    from: NativeRenderParams,
    to: NativeRenderParams,
    start_at: Instant,
    duration: Duration,
}

#[derive(Debug, Clone)]
struct NativeRenderSample {
    params: NativeRenderParams,
    crossfade: Option<(NativeRenderParams, f64)>,
    transition_active: bool,
}

impl NativeRenderTransition {
    fn sample(&self, now: Instant) -> NativeRenderSample {
        let raw = if now <= self.start_at {
            0.0
        } else {
            now.duration_since(self.start_at).as_secs_f64()
                / self.duration.as_secs_f64().max(0.001)
        }
        .clamp(0.0, 1.0);

        match self.kind {
            NativeTransitionKind::Tween => NativeRenderSample {
                params: transition_frame_params(&self.from, &self.to, raw),
                crossfade: None,
                transition_active: true,
            },
            NativeTransitionKind::Crossfade => NativeRenderSample {
                params: self.to.clone(),
                crossfade: Some((self.from.clone(), 1.0 - crossfade_out(raw))),
                transition_active: true,
            },
        }
    }

    fn finished(&self, now: Instant) -> bool {
        now >= self.start_at + self.duration
    }
}

fn transition_ease_in_out(value: f64) -> f64 {
    let value = value.clamp(0.0, 1.0);
    if value < 0.5 {
        2.0 * value * value
    } else {
        1.0 - (-2.0 * value + 2.0).powi(2) / 2.0
    }
}

fn crossfade_out(value: f64) -> f64 {
    (1.0 - value.clamp(0.0, 1.0)).powf(1.45)
}

fn transition_frame_params(
    from: &NativeRenderParams,
    to: &NativeRenderParams,
    progress: f64,
) -> NativeRenderParams {
    let eased = transition_ease_in_out(progress);
    let mut frame = if progress < 0.5 {
        from.clone()
    } else {
        to.clone()
    };
    macro_rules! tween {
        ($field:ident) => {
            frame.$field = from.$field + (to.$field - from.$field) * eased;
        };
    }
    tween!(saturation_boost);
    tween!(contrast_boost);
    tween!(brightness);
    tween!(gamma);
    tween!(bg_blend);
    tween!(palette_cycle_amount);
    frame.spatial.tween(&from.spatial, &to.spatial, eased);
    tween!(dither_strength);
    tween!(dither_bias);
    tween!(jitter_amount);
    tween!(jitter_speed);
    tween!(sample_x);
    tween!(sample_y);
    frame
}

fn unix_time_ms() -> f64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs_f64()
        * 1000.0
}

fn instant_for_unix_ms(value: f64) -> Instant {
    let now = Instant::now();
    let delta_ms = value - unix_time_ms();
    if delta_ms >= 0.0 {
        now + Duration::from_secs_f64((delta_ms / 1000.0).min(10.0))
    } else {
        now.checked_sub(Duration::from_secs_f64((-delta_ms / 1000.0).min(10.0)))
            .unwrap_or(now)
    }
}

fn render_transition_from_payload(
    payload: &NativeOutputPayload,
    target: &NativeRenderParams,
) -> Option<NativeRenderTransition> {
    let transition = payload.transition.as_ref()?;
    let duration_ms = transition.duration_ms?.clamp(1.0, 8_000.0);
    let start_at_unix_ms = transition.start_at_unix_ms?;
    if !start_at_unix_ms.is_finite() || !duration_ms.is_finite() {
        return None;
    }
    let kind = match transition.kind.as_deref() {
        Some("crossfade") => NativeTransitionKind::Crossfade,
        _ => NativeTransitionKind::Tween,
    };
    let from_payload = NativeOutputPayload {
        output_mode: payload.output_mode.clone(),
        label: payload.label.clone(),
        native_source_id: payload.native_source_id.clone(),
        params: transition.from_params.clone(),
        media_state: payload.media_state.clone(),
        transition: None,
    };
    Some(NativeRenderTransition {
        kind,
        from: NativeRenderParams::from_payload(&from_payload),
        to: target.clone(),
        start_at: instant_for_unix_ms(start_at_unix_ms),
        duration: Duration::from_secs_f64(duration_ms / 1000.0),
    })
}

fn render_sample(
    params: &Arc<Mutex<NativeRenderParams>>,
    transition: &Arc<Mutex<Option<NativeRenderTransition>>>,
) -> NativeRenderSample {
    let target = params_snapshot(params);
    let now = Instant::now();
    let Ok(mut active) = transition.lock() else {
        return NativeRenderSample {
            params: target,
            crossfade: None,
            transition_active: false,
        };
    };
    let Some(current) = active.as_ref() else {
        return NativeRenderSample {
            params: target,
            crossfade: None,
            transition_active: false,
        };
    };
    let sample = current.sample(now);
    if current.finished(now) {
        *active = None;
        return NativeRenderSample {
            params: target,
            crossfade: None,
            transition_active: false,
        };
    }
    sample
}

const NATIVE_GLYPH_TILE_WIDTH: u32 = 16;
const NATIVE_GLYPH_TILE_HEIGHT: u32 = 16;
const NATIVE_GLYPH_ATLAS_PAGE_SIZE: u32 = 1024;
#[cfg(any(not(target_os = "macos"), test))]
const NATIVE_GLYPH_ATLAS_PAGE_COLUMNS: u32 = 64;
const NATIVE_GLYPH_ATLAS_PAGE_GLYPHS: u32 = 4_096;
const NATIVE_GLYPH_ATLAS_PAGE_COUNT: u32 = 16;
const NATIVE_GLYPH_RAMP_TEXTURE_WIDTH: u32 = 96;
const NATIVE_GLYPH_RAMP_TEXTURE_WIDTH_USIZE: usize = NATIVE_GLYPH_RAMP_TEXTURE_WIDTH as usize;
const NATIVE_GLYPH_RAMP_BUFFER_BYTES: usize =
    NATIVE_GLYPH_RAMP_TEXTURE_WIDTH_USIZE * std::mem::size_of::<u32>();
const NATIVE_ASCII_POINT_CLICK_CHARS: &str =
    " .'`^\":;Il!i><~+_-?][}{1)(|/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$";
const NATIVE_ASCII_ASCILINE_CHARS: &str = " .:-=+*#%@";
const NATIVE_ASCII_CLASSIC_CAMERA_CHARS: &str = " .,:;i1tfLCG08@";
const NATIVE_ASCII_BLOCK_CHARS: &str = " ░▒▓█";
const NATIVE_GLYPH_ATLAS_CHARS: &str =
    " .,'`^\":;Il!i><~+_-?][}{1)(|\\/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$░▒▓█";

fn native_glyph_chars() -> &'static [char] {
    static GLYPH_CHARS: OnceLock<Vec<char>> = OnceLock::new();
    GLYPH_CHARS
        .get_or_init(|| NATIVE_GLYPH_ATLAS_CHARS.chars().collect())
        .as_slice()
}

fn native_render_uses_glyphs(params: &NativeRenderParams) -> bool {
    params.glyph_mode && !params.solid_mode && !params.pixel
}

fn native_charset_chars(params: &NativeRenderParams) -> &str {
    if !params.charset_ramp.is_empty() {
        return &params.charset_ramp;
    }
    match params.charset.as_str() {
        "asciline" => NATIVE_ASCII_ASCILINE_CHARS,
        "classic-camera" => NATIVE_ASCII_CLASSIC_CAMERA_CHARS,
        "blocks" => NATIVE_ASCII_BLOCK_CHARS,
        _ => NATIVE_ASCII_POINT_CLICK_CHARS,
    }
}

#[allow(dead_code)]
fn native_glyph_index_for_char(value: char) -> u8 {
    let normalized = if value.is_ascii_lowercase() {
        value.to_ascii_uppercase()
    } else {
        value
    };
    for (index, candidate) in native_glyph_chars().iter().copied().enumerate() {
        if candidate == value || candidate == normalized {
            return index.min(u8::MAX as usize) as u8;
        }
    }
    0
}

fn sanitize_native_charset_ramp(value: Option<&str>) -> String {
    let Some(value) = value else {
        return String::new();
    };
    value
        .chars()
        .filter(|value| native_glyph_supported(*value as u32))
        .take(NATIVE_GLYPH_RAMP_TEXTURE_WIDTH_USIZE)
        .collect()
}

fn native_glyph_supported(code_point: u32) -> bool {
    matches!(
        code_point,
        0x0020..=0x007e
            | 0x00a0..=0x00ff
            | 0x0100..=0x024f
            | 0x0370..=0x03ff
            | 0x0400..=0x052f
            | 0x2190..=0x21ff
            | 0x2200..=0x22ff
            | 0x2300..=0x23ff
            | 0x2500..=0x257f
            | 0x2580..=0x259f
            | 0x25a0..=0x25ff
            | 0x2800..=0x28ff
            | 0x2e80..=0x2fdf
            | 0x3000..=0x303f
            | 0x3040..=0x309f
            | 0x30a0..=0x30ff
            | 0x4e00..=0x9fff
            | 0xac00..=0xd7af
    )
}

fn native_glyph_char(index: u8) -> char {
    native_glyph_chars()
        .get(index as usize)
        .copied()
        .unwrap_or(' ')
}

fn native_glyph_pattern(value: char) -> [u8; 7] {
    match value {
        '█' => [0b11111; 7],
        '▓' => [
            0b11111, 0b10101, 0b11111, 0b10101, 0b11111, 0b10101, 0b11111,
        ],
        '▒' => [
            0b10101, 0b01010, 0b10101, 0b01010, 0b10101, 0b01010, 0b10101,
        ],
        '░' => [
            0b10001, 0b00000, 0b00100, 0b00000, 0b10001, 0b00000, 0b00100,
        ],
        _ => match value.to_ascii_uppercase() {
            'A' => [
                0b01110, 0b10001, 0b10001, 0b11111, 0b10001, 0b10001, 0b10001,
            ],
            'B' => [
                0b11110, 0b10001, 0b10001, 0b11110, 0b10001, 0b10001, 0b11110,
            ],
            'C' => [
                0b01110, 0b10001, 0b10000, 0b10000, 0b10000, 0b10001, 0b01110,
            ],
            'D' => [
                0b11110, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b11110,
            ],
            'E' => [
                0b11111, 0b10000, 0b10000, 0b11110, 0b10000, 0b10000, 0b11111,
            ],
            'F' => [
                0b11111, 0b10000, 0b10000, 0b11110, 0b10000, 0b10000, 0b10000,
            ],
            'G' => [
                0b01110, 0b10001, 0b10000, 0b10111, 0b10001, 0b10001, 0b01110,
            ],
            'H' => [
                0b10001, 0b10001, 0b10001, 0b11111, 0b10001, 0b10001, 0b10001,
            ],
            'I' => [
                0b11111, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100, 0b11111,
            ],
            'J' => [
                0b00111, 0b00010, 0b00010, 0b00010, 0b10010, 0b10010, 0b01100,
            ],
            'K' => [
                0b10001, 0b10010, 0b10100, 0b11000, 0b10100, 0b10010, 0b10001,
            ],
            'L' => [
                0b10000, 0b10000, 0b10000, 0b10000, 0b10000, 0b10000, 0b11111,
            ],
            'M' => [
                0b10001, 0b11011, 0b10101, 0b10101, 0b10001, 0b10001, 0b10001,
            ],
            'N' => [
                0b10001, 0b11001, 0b10101, 0b10011, 0b10001, 0b10001, 0b10001,
            ],
            'O' | '0' => [
                0b01110, 0b10001, 0b10011, 0b10101, 0b11001, 0b10001, 0b01110,
            ],
            'P' => [
                0b11110, 0b10001, 0b10001, 0b11110, 0b10000, 0b10000, 0b10000,
            ],
            'Q' => [
                0b01110, 0b10001, 0b10001, 0b10001, 0b10101, 0b10010, 0b01101,
            ],
            'R' => [
                0b11110, 0b10001, 0b10001, 0b11110, 0b10100, 0b10010, 0b10001,
            ],
            'S' => [
                0b01111, 0b10000, 0b10000, 0b01110, 0b00001, 0b00001, 0b11110,
            ],
            'T' => [
                0b11111, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100,
            ],
            'U' => [
                0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b01110,
            ],
            'V' => [
                0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b01010, 0b00100,
            ],
            'W' => [
                0b10001, 0b10001, 0b10001, 0b10101, 0b10101, 0b10101, 0b01010,
            ],
            'X' => [
                0b10001, 0b10001, 0b01010, 0b00100, 0b01010, 0b10001, 0b10001,
            ],
            'Y' => [
                0b10001, 0b10001, 0b01010, 0b00100, 0b00100, 0b00100, 0b00100,
            ],
            'Z' => [
                0b11111, 0b00001, 0b00010, 0b00100, 0b01000, 0b10000, 0b11111,
            ],
            '1' => [
                0b00100, 0b01100, 0b00100, 0b00100, 0b00100, 0b00100, 0b01110,
            ],
            '2' => [
                0b01110, 0b10001, 0b00001, 0b00010, 0b00100, 0b01000, 0b11111,
            ],
            '3' => [
                0b11110, 0b00001, 0b00001, 0b01110, 0b00001, 0b00001, 0b11110,
            ],
            '4' => [
                0b00010, 0b00110, 0b01010, 0b10010, 0b11111, 0b00010, 0b00010,
            ],
            '5' => [
                0b11111, 0b10000, 0b10000, 0b11110, 0b00001, 0b00001, 0b11110,
            ],
            '6' => [
                0b00110, 0b01000, 0b10000, 0b11110, 0b10001, 0b10001, 0b01110,
            ],
            '7' => [
                0b11111, 0b00001, 0b00010, 0b00100, 0b01000, 0b01000, 0b01000,
            ],
            '8' => [
                0b01110, 0b10001, 0b10001, 0b01110, 0b10001, 0b10001, 0b01110,
            ],
            '9' => [
                0b01110, 0b10001, 0b10001, 0b01111, 0b00001, 0b00010, 0b01100,
            ],
            '@' => [
                0b01110, 0b10001, 0b10111, 0b10101, 0b10111, 0b10000, 0b01110,
            ],
            '$' => [
                0b00100, 0b01111, 0b10100, 0b01110, 0b00101, 0b11110, 0b00100,
            ],
            '%' => [
                0b11001, 0b11010, 0b00010, 0b00100, 0b01000, 0b01011, 0b10011,
            ],
            '&' => [
                0b01100, 0b10010, 0b10100, 0b01000, 0b10101, 0b10010, 0b01101,
            ],
            '#' => [
                0b01010, 0b01010, 0b11111, 0b01010, 0b11111, 0b01010, 0b01010,
            ],
            '*' => [
                0b00100, 0b10101, 0b01110, 0b11111, 0b01110, 0b10101, 0b00100,
            ],
            '+' => [
                0b00000, 0b00100, 0b00100, 0b11111, 0b00100, 0b00100, 0b00000,
            ],
            '-' | '_' => [
                0b00000, 0b00000, 0b00000, 0b11111, 0b00000, 0b00000, 0b11111,
            ],
            '=' => [
                0b00000, 0b11111, 0b00000, 0b00000, 0b11111, 0b00000, 0b00000,
            ],
            '?' => [
                0b01110, 0b10001, 0b00001, 0b00010, 0b00100, 0b00000, 0b00100,
            ],
            '!' => [
                0b00100, 0b00100, 0b00100, 0b00100, 0b00100, 0b00000, 0b00100,
            ],
            ':' => [
                0b00000, 0b00100, 0b00100, 0b00000, 0b00100, 0b00100, 0b00000,
            ],
            ';' => [
                0b00000, 0b00100, 0b00100, 0b00000, 0b00100, 0b00100, 0b01000,
            ],
            '.' => [
                0b00000, 0b00000, 0b00000, 0b00000, 0b00000, 0b00100, 0b00100,
            ],
            ',' => [
                0b00000, 0b00000, 0b00000, 0b00000, 0b00100, 0b00100, 0b01000,
            ],
            '\'' | '`' => [
                0b00100, 0b00100, 0b01000, 0b00000, 0b00000, 0b00000, 0b00000,
            ],
            '"' => [
                0b01010, 0b01010, 0b01010, 0b00000, 0b00000, 0b00000, 0b00000,
            ],
            '^' => [
                0b00100, 0b01010, 0b10001, 0b00000, 0b00000, 0b00000, 0b00000,
            ],
            '~' => [
                0b00000, 0b00000, 0b01000, 0b10101, 0b00010, 0b00000, 0b00000,
            ],
            '>' => [
                0b10000, 0b01000, 0b00100, 0b00010, 0b00100, 0b01000, 0b10000,
            ],
            '<' => [
                0b00001, 0b00010, 0b00100, 0b01000, 0b00100, 0b00010, 0b00001,
            ],
            '[' | ']' | '(' | ')' | '{' | '}' | '|' | '/' => [
                0b01110, 0b01000, 0b01000, 0b01000, 0b01000, 0b01000, 0b01110,
            ],
            '\\' => [
                0b10000, 0b01000, 0b01000, 0b00100, 0b00010, 0b00010, 0b00001,
            ],
            ' ' => [0; 7],
            _ => [
                0b00000, 0b01110, 0b10001, 0b00110, 0b10001, 0b01110, 0b00000,
            ],
        },
    }
}

#[allow(dead_code)]
fn legacy_native_glyph_alpha(index: u8, tile_x: u32, tile_y: u32) -> bool {
    let value = native_glyph_char(index);
    if matches!(value, '█' | '▓' | '▒' | '░') {
        let pattern = native_glyph_pattern(value);
        let row = pattern[(tile_y.min(6)) as usize];
        let bit = 4_u32.saturating_sub(tile_x.min(4));
        return (row & (1_u8 << bit)) != 0;
    }
    if tile_y == 0 || tile_y >= NATIVE_GLYPH_TILE_HEIGHT - 1 || tile_x >= 5 {
        return false;
    }
    let pattern = native_glyph_pattern(value);
    let row = pattern[(tile_y - 1) as usize];
    let bit = 4_u32.saturating_sub(tile_x);
    (row & (1_u8 << bit)) != 0
}

#[cfg(any(not(target_os = "macos"), test))]
fn native_glyph_ramp_indices(params: &NativeRenderParams) -> Vec<u32> {
    native_glyph_ramp_ids(params)
}

fn native_glyph_ramp_ids(params: &NativeRenderParams) -> Vec<u32> {
    let values = native_charset_chars(params)
        .chars()
        .map(|value| value as u32)
        .take(NATIVE_GLYPH_RAMP_TEXTURE_WIDTH_USIZE)
        .collect::<Vec<_>>();
    if values.is_empty() {
        return vec![' ' as u32];
    }
    let depth = (params.glyph_depth as usize).clamp(1, values.len());
    let offset = (params.glyph_offset as usize).min(values.len().saturating_sub(depth));
    let mut active = values[offset..offset + depth].to_vec();
    if params.glyph_reverse {
        active.reverse();
    }
    if params.spatial.special_glyphs() { active.truncate(88); active.extend(spatial::GLYPHS.chars().map(|c| c as u32)); }
    active
}

#[cfg(any(not(target_os = "macos"), test))]
fn native_glyph_index_for_luma(luma: f64, ramp: &[u32]) -> u32 {
    if ramp.is_empty() {
        return 0;
    }
    let index = (luma.clamp(0.0, 255.0) / 256.0 * ramp.len() as f64).floor() as usize;
    ramp[index.min(ramp.len() - 1)]
}

#[allow(dead_code)]
fn native_glyph_atlas_size() -> (u32, u32) {
    (
        NATIVE_GLYPH_TILE_WIDTH * native_glyph_chars().len() as u32,
        NATIVE_GLYPH_TILE_HEIGHT,
    )
}

#[allow(dead_code)]
fn native_glyph_atlas_bytes() -> Vec<u8> {
    let (width, height) = native_glyph_atlas_size();
    let mut out = vec![0; width as usize * height as usize];
    for glyph_index in 0..native_glyph_chars().len() {
        let glyph_index = glyph_index as u8;
        for y in 0..NATIVE_GLYPH_TILE_HEIGHT {
            for x in 0..NATIVE_GLYPH_TILE_WIDTH {
                let dst = y as usize * width as usize
                    + glyph_index as usize * NATIVE_GLYPH_TILE_WIDTH as usize
                    + x as usize;
                out[dst] = if legacy_native_glyph_alpha(glyph_index, x, y) {
                    255
                } else {
                    0
                };
            }
        }
    }
    out
}

fn native_glyph_atlas_page_png(page: u32) -> &'static [u8] {
    match page {
        0 => include_bytes!("../../renderers/gpu/assets/glyphs/neutral/page-0.png"),
        1 => include_bytes!("../../renderers/gpu/assets/glyphs/neutral/page-1.png"),
        2 => include_bytes!("../../renderers/gpu/assets/glyphs/neutral/page-2.png"),
        3 => include_bytes!("../../renderers/gpu/assets/glyphs/neutral/page-3.png"),
        4 => include_bytes!("../../renderers/gpu/assets/glyphs/neutral/page-4.png"),
        5 => include_bytes!("../../renderers/gpu/assets/glyphs/neutral/page-5.png"),
        6 => include_bytes!("../../renderers/gpu/assets/glyphs/neutral/page-6.png"),
        7 => include_bytes!("../../renderers/gpu/assets/glyphs/neutral/page-7.png"),
        8 => include_bytes!("../../renderers/gpu/assets/glyphs/neutral/page-8.png"),
        9 => include_bytes!("../../renderers/gpu/assets/glyphs/neutral/page-9.png"),
        10 => include_bytes!("../../renderers/gpu/assets/glyphs/neutral/page-10.png"),
        11 => include_bytes!("../../renderers/gpu/assets/glyphs/neutral/page-11.png"),
        12 => include_bytes!("../../renderers/gpu/assets/glyphs/neutral/page-12.png"),
        13 => include_bytes!("../../renderers/gpu/assets/glyphs/neutral/page-13.png"),
        14 => include_bytes!("../../renderers/gpu/assets/glyphs/neutral/page-14.png"),
        15 => include_bytes!("../../renderers/gpu/assets/glyphs/neutral/page-15.png"),
        _ => &[],
    }
}

fn decode_native_glyph_atlas_page(page: u32) -> Vec<u8> {
    let image = image::load_from_memory(native_glyph_atlas_page_png(page))
        .unwrap_or_else(|error| panic!("neutral glyph atlas page {page} failed to decode: {error}"))
        .to_luma8();
    assert_eq!(image.width(), NATIVE_GLYPH_ATLAS_PAGE_SIZE);
    assert_eq!(image.height(), NATIVE_GLYPH_ATLAS_PAGE_SIZE);
    image.into_raw()
}

fn native_glyph_atlas_page_bytes(page: u32) -> &'static [u8] {
    static PAGES: [OnceLock<Vec<u8>>; NATIVE_GLYPH_ATLAS_PAGE_COUNT as usize] =
        [const { OnceLock::new() }; NATIVE_GLYPH_ATLAS_PAGE_COUNT as usize];
    let Some(slot) = PAGES.get(page as usize) else {
        return &[];
    };
    slot.get_or_init(|| decode_native_glyph_atlas_page(page))
}

#[cfg(any(not(target_os = "macos"), test))]
fn native_glyph_alpha(glyph_id: u32, tile_x: u32, tile_y: u32) -> bool {
    if !native_glyph_supported(glyph_id) || tile_x >= 16 || tile_y >= 16 {
        return false;
    }
    let page = glyph_id / NATIVE_GLYPH_ATLAS_PAGE_GLYPHS;
    let slot = glyph_id % NATIVE_GLYPH_ATLAS_PAGE_GLYPHS;
    let x = (slot % NATIVE_GLYPH_ATLAS_PAGE_COLUMNS) * NATIVE_GLYPH_TILE_WIDTH + tile_x;
    let y = (slot / NATIVE_GLYPH_ATLAS_PAGE_COLUMNS) * NATIVE_GLYPH_TILE_HEIGHT + tile_y;
    native_glyph_atlas_page_bytes(page)[(y * NATIVE_GLYPH_ATLAS_PAGE_SIZE + x) as usize] > 127
}

#[tauri::command]
pub async fn open_native_output_window(
    app: AppHandle,
    registry: State<'_, MediaRegistry>,
    state: State<'_, NativeOutputState>,
    request: NativeOutputWindowRequest,
) -> Result<NativeOutputWindowResult, String> {
    if request.payload.output_mode.as_deref() == Some(NATIVE_CAMERA_SOURCE_KEY) {
        let Some(source) = resolve_native_camera_source(&request.payload) else {
            return Ok(unavailable(
                "native camera output requires one local camera source",
            ));
        };
        let params = NativeRenderParams::from_payload(&request.payload);
        return start_or_update_native_camera_output(&app, &state, source, params, &request).await;
    }

    if request.payload.output_mode.as_deref() == Some(MIRROR_SOURCE_KEY) {
        let params = NativeRenderParams::from_payload(&request.payload);
        return start_or_update_native_mirror_output(&app, &state, params, &request).await;
    }

    let Some(source) = resolve_output_source(&app, &registry, &request.payload)? else {
        return Ok(unavailable("native output requires a static file source"));
    };
    let params = NativeRenderParams::from_payload(&request.payload);
    start_or_update_native_static_output(&app, &state, source, params, &request).await
}

#[tauri::command]
pub async fn update_native_output_window(
    app: AppHandle,
    registry: State<'_, MediaRegistry>,
    state: State<'_, NativeOutputState>,
    payload: NativeOutputPayload,
) -> Result<NativeOutputWindowResult, String> {
    if payload.output_mode.as_deref() == Some(NATIVE_CAMERA_SOURCE_KEY) {
        let Some(source) = resolve_native_camera_source(&payload) else {
            state.stop_and_destroy();
            return Ok(unavailable(
                "native camera output source is no longer supported",
            ));
        };
        let params = NativeRenderParams::from_payload(&payload);
        let request = NativeOutputWindowRequest {
            payload,
            display_preference: None,
            visible: Some(false),
        };
        return start_or_update_native_camera_output(&app, &state, source, params, &request).await;
    }

    if payload.output_mode.as_deref() == Some(MIRROR_SOURCE_KEY) {
        let params = NativeRenderParams::from_payload(&payload);
        let request = NativeOutputWindowRequest {
            payload,
            display_preference: None,
            visible: Some(false),
        };
        return start_or_update_native_mirror_output(&app, &state, params, &request).await;
    }

    let Some(source) = resolve_output_source(&app, &registry, &payload)? else {
        state.stop_and_destroy();
        return Ok(unavailable("native output source is no longer supported"));
    };
    let params = NativeRenderParams::from_payload(&payload);
    let request = NativeOutputWindowRequest {
        payload,
        display_preference: None,
        visible: Some(false),
    };
    start_or_update_native_static_output(&app, &state, source, params, &request).await
}

#[tauri::command]
pub async fn update_native_output_frame(
    state: State<'_, NativeOutputState>,
    frame: NativeOutputFrame,
) -> Result<NativeOutputFrameResult, String> {
    state.update_mirror_frame(frame)
}

#[tauri::command]
pub async fn update_native_output_pixels(
    state: State<'_, NativeOutputState>,
    frame: NativeOutputPixels,
) -> Result<NativeOutputFrameResult, String> {
    state.update_mirror_pixels(frame)
}

#[tauri::command]
pub async fn read_native_output_preview_frame(
    state: State<'_, NativeOutputState>,
    after_version: u64,
) -> Result<tauri::ipc::Response, String> {
    let latest = {
        let inner = state
            .inner
            .lock()
            .map_err(|_| "native output state lock poisoned".to_string())?;
        inner
            .handle
            .as_ref()
            .and_then(|handle| handle.camera_preview_slot.as_ref())
            .and_then(|slot| slot.latest_after(after_version))
    };
    let Some((version, frame)) = latest else {
        return Ok(tauri::ipc::Response::new(Vec::<u8>::new()));
    };

    let packet = tauri::async_runtime::spawn_blocking(move || {
        encode_native_camera_preview_packet(version, frame.as_ref())
    })
    .await
    .map_err(|error| format!("native camera preview encode task failed: {error}"))??;
    Ok(tauri::ipc::Response::new(packet))
}

fn encode_native_camera_preview_packet(
    version: u64,
    frame: &DecodedRgbFrame,
) -> Result<Vec<u8>, String> {
    let started = Instant::now();
    let (width, height, rgb) = downsample_native_camera_preview(frame)?;
    let mut jpeg = Vec::new();
    JpegEncoder::new_with_quality(&mut jpeg, NATIVE_CAMERA_PREVIEW_JPEG_QUALITY)
        .encode(&rgb, width, height, image::ExtendedColorType::Rgb8)
        .map_err(|error| format!("native camera preview JPEG encode failed: {error}"))?;
    let encode_micros = started.elapsed().as_micros().min(u128::from(u32::MAX)) as u32;

    let mut packet = Vec::with_capacity(NATIVE_CAMERA_PREVIEW_HEADER_BYTES + jpeg.len());
    packet.extend_from_slice(NATIVE_CAMERA_PREVIEW_MAGIC);
    packet.extend_from_slice(&version.to_le_bytes());
    packet.extend_from_slice(&width.to_le_bytes());
    packet.extend_from_slice(&height.to_le_bytes());
    packet.extend_from_slice(&frame.width.to_le_bytes());
    packet.extend_from_slice(&frame.height.to_le_bytes());
    packet.extend_from_slice(&encode_micros.to_le_bytes());
    packet.extend_from_slice(&jpeg);
    Ok(packet)
}

fn downsample_native_camera_preview(
    frame: &DecodedRgbFrame,
) -> Result<(u32, u32, Vec<u8>), String> {
    let source_len = frame
        .width
        .checked_mul(frame.height)
        .and_then(|pixels| pixels.checked_mul(3))
        .map(|len| len as usize)
        .ok_or_else(|| "native camera preview frame is too large".to_string())?;
    if frame.width == 0 || frame.height == 0 || frame.data.len() < source_len {
        return Err("native camera preview frame is empty or short".to_string());
    }

    let scale = (NATIVE_CAMERA_PREVIEW_MAX_WIDTH as f64 / frame.width as f64)
        .min(NATIVE_CAMERA_PREVIEW_MAX_HEIGHT as f64 / frame.height as f64)
        .min(1.0);
    let width = ((frame.width as f64 * scale).round() as u32).max(1);
    let height = ((frame.height as f64 * scale).round() as u32).max(1);
    if width == frame.width && height == frame.height {
        return Ok((width, height, frame.data[..source_len].to_vec()));
    }

    let mut rgb = vec![0u8; width as usize * height as usize * 3];
    for y in 0..height as usize {
        let source_y = y * frame.height as usize / height as usize;
        for x in 0..width as usize {
            let source_x = x * frame.width as usize / width as usize;
            let source_index = (source_y * frame.width as usize + source_x) * 3;
            let target_index = (y * width as usize + x) * 3;
            rgb[target_index..target_index + 3]
                .copy_from_slice(&frame.data[source_index..source_index + 3]);
        }
    }
    Ok((width, height, rgb))
}

pub async fn open_native_output_smoke(
    app: AppHandle,
    state: &NativeOutputState,
    media_url: &str,
) -> Result<NativeOutputWindowResult, String> {
    let payload = native_output_smoke_payload(media_url, 0);
    let source = native_output_smoke_source(&app, media_url)?;
    let params = NativeRenderParams::from_payload(&payload);
    let request = NativeOutputWindowRequest {
        payload,
        display_preference: None,
        visible: Some(true),
    };
    start_or_update_native_static_output(&app, state, source, params, &request).await
}

pub async fn update_native_output_smoke_params(
    app: AppHandle,
    state: &NativeOutputState,
    media_url: &str,
    step: u64,
) -> Result<NativeOutputWindowResult, String> {
    let payload = native_output_smoke_payload(media_url, step);
    let source = native_output_smoke_source(&app, media_url)?;
    let params = NativeRenderParams::from_payload(&payload);
    let request = NativeOutputWindowRequest {
        payload,
        display_preference: None,
        visible: Some(false),
    };
    start_or_update_native_static_output(&app, state, source, params, &request).await
}

fn native_output_smoke_source(
    app: &AppHandle,
    media_url: &str,
) -> Result<NativeOutputSource, String> {
    if !is_safe_bundled_media_path(media_url) {
        return Err("native output smoke requires bundled media".to_string());
    }
    let path = resolve_bundled_media_path(app, media_url)
        .ok_or_else(|| format!("bundled media is unavailable: {media_url}"))?;
    Ok(NativeOutputSource {
        path,
        source_key: format!("smoke:{media_url}"),
        media_type: "video".to_string(),
        start_seconds: None,
        captured_at_unix_ms: None,
        playback_rate: 1.0,
    })
}

fn native_output_smoke_payload(media_url: &str, step: u64) -> NativeOutputPayload {
    let phase = step as f64 * 0.11;
    NativeOutputPayload {
        output_mode: Some("static".to_string()),
        label: Some("Native Output Smoke".to_string()),
        native_source_id: None,
        params: NativeOutputParams {
            source_mode: Some("static".to_string()),
            media_url: Some(media_url.to_string()),
            media_type: Some("video".to_string()),
            source_name: Some("Native Output Smoke".to_string()),
            loop_: Some(true),
            cols: Some(420.0 + phase.sin() * 120.0),
            rows: Some(0.0),
            auto_rows: Some(true),
            fps: Some(8.0),
            saturation_boost: Some(1.0 + phase.sin().abs() * 2.2),
            contrast_boost: Some(1.0 + (phase * 0.7).cos().abs() * 2.0),
            brightness: Some(0.86 + (phase * 0.37).sin().abs() * 0.42),
            gamma: Some(0.72 + (phase * 0.41).cos().abs() * 1.2),
            bg_blend: Some(0.04 + (phase * 0.31).sin().abs() * 0.46),
            quantize_bits: Some(((step / 24) % 5) as f64),
            palette_id: Some("midnight-scan".to_string()),
            palette_mapping: Some("nearest".to_string()),
            palette_colors: Some(vec![
                [0, 0, 1],
                [3, 1, 9],
                [10, 3, 27],
                [20, 9, 46],
                [0, 20, 62],
                [2, 34, 85],
                [35, 47, 101],
                [11, 109, 154],
                [46, 116, 175],
                [113, 130, 144],
                [142, 171, 199],
            ]),
            palette_cycle_mode: Some("blend".to_string()),
            palette_cycle_amount: Some(0.65),
            palette_cycle_ranges: Some(vec![palette::CycleRange { start: 7, end: 10, rate: 1.4, direction: 1, offset: 0.0 }]),
            palette_cycle_transport: Some(palette::Transport { anchor_ms: palette::now_ms(), position: phase, from_rate: 1.0, to_rate: 1.0, duration_ms: 0.0 }),
            dither_mode: Some("bayer4".to_string()),
            dither_strength: Some(0.55),
            dither_scale: Some(1.0),
            dither_bias: Some(0.0),
            dither_invert: Some(false),
            jitter_amount: Some((phase * 0.9).sin().abs()),
            jitter_speed: Some(0.8 + (phase * 0.3).cos().abs() * 3.2),
            sample_x: Some(0.2 + (phase * 0.17).sin().abs() * 0.6),
            sample_y: Some(0.2 + (phase * 0.19).cos().abs() * 0.6),
            smoothing: Some(true),
            cell_width: Some(2.0),
            cell_height: Some(3.0),
            aspect_correction: Some(1.0),
            mirror_x: Some(false),
            pixel: Some(false),
            solid_mode: Some(false),
            glyph_mode: Some(true),
            charset: Some("custom".to_string()),
            charset_ramp: Some(" Aあ中한".to_string()),
            glyph_depth: Some(5.0),
            glyph_offset: Some(0.0),
            glyph_reverse: Some(false),
            glyph_color_mode: Some("fixed".to_string()),
            glyph_color: Some("#e6f3ff".to_string()),
            background_color: Some("#030405".to_string()),
            atlas_style: Some("neutral".to_string()),
            font_family: Some("Courier New".to_string()),
            min_glyph_intensity: Some(180.0),
            camera_device_label: None,
            camera_selected_device_labels: None,
            camera_resolution: None,
            camera_capture_width: None,
            camera_capture_height: None,
            camera_fps: None,
            camera_mirror: None,
            native_wtf_active: Some(true),
            audio_reactive_active: Some(false),
            audio_reactive_source: None,
            audio_reactive_preset: None,
            audio_reactive_sensitivity: None,
            audio_reactive_beat_amount: None,
            audio_reactive_bass_amount: None,
            audio_reactive_mid_amount: None,
            audio_reactive_treble_amount: None,
            audio_reactive_flux_amount: None,
            audio_reactive_presence_amount: None,
            audio_reactive_density_dampening: None,
            audio_reactive_noise_floor: None,
            ..Default::default()
        },
        media_state: Some(NativeOutputMediaState {
            current_time: Some(0.0),
            paused: Some(false),
            ended: Some(false),
            playback_rate: Some(1.0),
            captured_at_unix_ms: Some(unix_time_ms()),
        }),
        transition: None,
    }
}

fn unavailable(reason: impl Into<String>) -> NativeOutputWindowResult {
    NativeOutputWindowResult {
        opened: false,
        backend: "fallback".to_string(),
        reason: Some(reason.into()),
    }
}

fn native_static_backend() -> &'static str {
    #[cfg(target_os = "macos")]
    {
        "native-wgpu-displaylink"
    }
    #[cfg(not(target_os = "macos"))]
    {
        "native-softbuffer"
    }
}

fn native_camera_backend() -> &'static str {
    #[cfg(target_os = "macos")]
    {
        "native-wgpu-displaylink-camera"
    }
    #[cfg(any(target_os = "windows", target_os = "linux"))]
    {
        "native-wgpu-camera"
    }
    #[cfg(not(any(target_os = "macos", target_os = "windows", target_os = "linux")))]
    {
        "native-softbuffer-camera"
    }
}

async fn start_or_update_native_static_output(
    app: &AppHandle,
    state: &NativeOutputState,
    source: NativeOutputSource,
    params: NativeRenderParams,
    request: &NativeOutputWindowRequest,
) -> Result<NativeOutputWindowResult, String> {
    clear_stopped_native_output(state)?;
    let requested_transition = render_transition_from_payload(&request.payload, &params);
    let previous_handle = {
        let mut inner = state
            .inner
            .lock()
            .map_err(|_| "native output state lock poisoned".to_string())?;
        if let Some(handle) = inner.handle.as_mut() {
            if handle.source_key == source.source_key {
                *handle
                    .params
                    .lock()
                    .map_err(|_| "native output params lock poisoned".to_string())? =
                    params.clone();
                *handle
                    .transition
                    .lock()
                    .map_err(|_| "native output transition lock poisoned".to_string())? =
                    requested_transition;
                handle.param_version.fetch_add(1, Ordering::Release);
                show_native_output_window_if_requested(app, handle, request);
                invalidate_native_output_view(&handle.window);
                return Ok(NativeOutputWindowResult {
                    opened: true,
                    backend: native_static_backend().to_string(),
                    reason: None,
                });
            }
        }
        inner.handle.take()
    };
    if let Some(mut handle) = previous_handle {
        stop_native_output_worker(&mut handle);
    }

    let window = ensure_native_window(app, request)?;
    let generation = state.next_generation.fetch_add(1, Ordering::Relaxed) + 1;
    let stop = Arc::new(AtomicBool::new(false));
    let params_arc = Arc::new(Mutex::new(params));
    let transition = Arc::new(Mutex::new(requested_transition));
    let param_version = Arc::new(AtomicU64::new(1));

    install_close_watcher(app, state, &window, generation, stop.clone());

    #[cfg(target_os = "macos")]
    let display_link = {
        let frame_slot = Arc::new(NativeRenderFrameSlot::default());
        let display_link = NativeMacDisplayLinkPresenter::start(
            app.clone(),
            window.clone(),
            frame_slot.clone(),
            params_arc.clone(),
            transition.clone(),
            param_version.clone(),
            stop.clone(),
        )?;
        spawn_render_producer_thread(
            app.clone(),
            source.clone(),
            params_arc.clone(),
            stop.clone(),
            frame_slot,
        );
        Some(display_link)
    };

    #[cfg(not(target_os = "macos"))]
    let worker = Some(spawn_render_thread(
        app.clone(),
        window.clone(),
        source.clone(),
        params_arc.clone(),
        transition.clone(),
        stop.clone(),
    ));

    #[cfg(target_os = "macos")]
    let worker = None;

    let mut inner = state
        .inner
        .lock()
        .map_err(|_| "native output state lock poisoned".to_string())?;
    inner.handle = Some(NativeOutputHandle {
        generation,
        source_key: source.source_key,
        stop,
        worker,
        params: params_arc,
        transition,
        param_version,
        mirror_slot: None,
        camera_preview_slot: None,
        #[cfg(target_os = "macos")]
        _display_link: display_link,
        window,
    });

    Ok(NativeOutputWindowResult {
        opened: true,
        backend: native_static_backend().to_string(),
        reason: None,
    })
}

async fn start_or_update_native_camera_output(
    app: &AppHandle,
    state: &NativeOutputState,
    source: NativeCameraSource,
    params: NativeRenderParams,
    request: &NativeOutputWindowRequest,
) -> Result<NativeOutputWindowResult, String> {
    clear_stopped_native_output(state)?;
    let requested_transition = render_transition_from_payload(&request.payload, &params);
    let previous_handle = {
        let mut inner = state
            .inner
            .lock()
            .map_err(|_| "native output state lock poisoned".to_string())?;
        if let Some(handle) = inner.handle.as_mut() {
            if handle.source_key == source.source_key {
                *handle
                    .params
                    .lock()
                    .map_err(|_| "native output params lock poisoned".to_string())? =
                    params.clone();
                *handle
                    .transition
                    .lock()
                    .map_err(|_| "native output transition lock poisoned".to_string())? =
                    requested_transition;
                handle.param_version.fetch_add(1, Ordering::Release);
                show_native_output_window_if_requested(app, handle, request);
                invalidate_native_output_view(&handle.window);
                return Ok(NativeOutputWindowResult {
                    opened: true,
                    backend: native_camera_backend().to_string(),
                    reason: None,
                });
            }
        }
        inner.handle.take()
    };
    if let Some(mut handle) = previous_handle {
        stop_native_output_worker(&mut handle);
    }

    let stop = Arc::new(AtomicBool::new(false));
    #[cfg(target_os = "windows")]
    let capture = match WindowsCameraCapture::start(media_binaries_for_app(app), source.clone(), stop.clone()).await {
        Ok(capture) => capture,
        Err(error) => return Ok(unavailable(error)),
    };

    #[cfg(not(any(target_os = "macos", target_os = "windows")))]
    let initial_frame = {
        let binaries = media_binaries_for_app(app);
        let output_fps = native_camera_source_fps(&source);
        match probe_camera_initial_frame(&binaries, &source, output_fps) {
            Ok(frame) => frame,
            Err(error) => {
                eprintln!(
                    "[NativeOutputCamera] native open failed; mirror fallback required: {error}"
                );
                return Ok(unavailable(format!(
                    "native camera output is unavailable: {error}"
                )));
            }
        }
    };

    let window = ensure_native_window(app, request)?;
    let generation = state.next_generation.fetch_add(1, Ordering::Relaxed) + 1;
    let params_arc = Arc::new(Mutex::new(params));
    let transition = Arc::new(Mutex::new(requested_transition));
    let param_version = Arc::new(AtomicU64::new(1));

    install_close_watcher(app, state, &window, generation, stop.clone());

    #[cfg(target_os = "macos")]
    let display_link = {
        let frame_slot = Arc::new(NativeRenderFrameSlot::default());
        let display_link = NativeMacDisplayLinkPresenter::start(
            app.clone(),
            window.clone(),
            frame_slot.clone(),
            params_arc.clone(),
            transition.clone(),
            param_version.clone(),
            stop.clone(),
        )?;
        spawn_camera_frame_producer_thread(
            app.clone(),
            source.clone(),
            params_arc.clone(),
            stop.clone(),
            frame_slot,
        );
        Some(display_link)
    };

    #[cfg(not(any(target_os = "macos", target_os = "windows")))]
    let camera_preview_slot = {
        let slot = Arc::new(NativeCameraPreviewFrameSlot::default());
        let initial_frame = Arc::new(initial_frame);
        slot.set(initial_frame.clone())?;
        Some((slot, initial_frame))
    };

    #[cfg(target_os = "windows")]
    let camera_preview_slot = Some((capture.slot.clone(), capture.slot.frame.lock()
        .map_err(|_| "camera preview lock poisoned")?.clone().ok_or("camera preview missing first frame")?));

    #[cfg(not(target_os = "macos"))]
    let worker = camera_preview_slot.as_ref().map(|(slot, initial_frame)| {
        spawn_camera_render_thread(
            app.clone(),
            window.clone(),
            source.clone(),
            initial_frame.clone(),
            params_arc.clone(),
            transition.clone(),
            stop.clone(),
            slot.clone(),
            #[cfg(target_os = "windows")]
            capture,
        )
    });

    #[cfg(target_os = "macos")]
    let worker = None;

    let mut inner = state
        .inner
        .lock()
        .map_err(|_| "native output state lock poisoned".to_string())?;
    inner.handle = Some(NativeOutputHandle {
        generation,
        source_key: source.source_key,
        stop,
        worker,
        params: params_arc,
        transition,
        param_version,
        mirror_slot: None,
        camera_preview_slot: {
            #[cfg(not(target_os = "macos"))]
            {
                camera_preview_slot.map(|(slot, _)| slot)
            }
            #[cfg(target_os = "macos")]
            {
                None
            }
        },
        #[cfg(target_os = "macos")]
        _display_link: display_link,
        window,
    });

    Ok(NativeOutputWindowResult {
        opened: true,
        backend: native_camera_backend().to_string(),
        reason: None,
    })
}

async fn start_or_update_native_mirror_output(
    app: &AppHandle,
    state: &NativeOutputState,
    params: NativeRenderParams,
    request: &NativeOutputWindowRequest,
) -> Result<NativeOutputWindowResult, String> {
    clear_stopped_native_output(state)?;
    let requested_transition = render_transition_from_payload(&request.payload, &params);
    let previous_handle = {
        let mut inner = state
            .inner
            .lock()
            .map_err(|_| "native output state lock poisoned".to_string())?;
        if let Some(handle) = inner.handle.as_mut() {
            if handle.source_key == MIRROR_SOURCE_KEY {
                *handle
                    .params
                    .lock()
                    .map_err(|_| "native output params lock poisoned".to_string())? =
                    params.clone();
                *handle
                    .transition
                    .lock()
                    .map_err(|_| "native output transition lock poisoned".to_string())? =
                    requested_transition;
                handle.param_version.fetch_add(1, Ordering::Release);
                show_native_output_window_if_requested(app, handle, request);
                invalidate_native_output_view(&handle.window);
                return Ok(NativeOutputWindowResult {
                    opened: true,
                    backend: "native-softbuffer-mirror".to_string(),
                    reason: None,
                });
            }
        }
        inner.handle.take()
    };
    if let Some(mut handle) = previous_handle {
        stop_native_output_worker(&mut handle);
    }

    let window = ensure_native_window(app, request)?;
    let generation = state.next_generation.fetch_add(1, Ordering::Relaxed) + 1;
    let stop = Arc::new(AtomicBool::new(false));
    let params_arc = Arc::new(Mutex::new(params));
    let transition = Arc::new(Mutex::new(requested_transition));
    let param_version = Arc::new(AtomicU64::new(1));
    let mirror_slot = Arc::new(NativeMirrorFrameSlot::default());

    install_close_watcher(app, state, &window, generation, stop.clone());
    let worker = Some(spawn_mirror_render_thread(
        app.clone(),
        window.clone(),
        mirror_slot.clone(),
        stop.clone(),
    ));

    let mut inner = state
        .inner
        .lock()
        .map_err(|_| "native output state lock poisoned".to_string())?;
    inner.handle = Some(NativeOutputHandle {
        generation,
        source_key: MIRROR_SOURCE_KEY.to_string(),
        stop,
        worker,
        params: params_arc,
        transition,
        param_version,
        mirror_slot: Some(mirror_slot),
        camera_preview_slot: None,
        #[cfg(target_os = "macos")]
        _display_link: None,
        window,
    });

    Ok(NativeOutputWindowResult {
        opened: true,
        backend: "native-softbuffer-mirror".to_string(),
        reason: None,
    })
}

impl NativeOutputState {
    pub(crate) fn stop_and_destroy(&self) {
        let handle = self
            .inner
            .lock()
            .ok()
            .and_then(|mut inner| inner.handle.take());
        if let Some(mut handle) = handle {
            stop_native_output_worker(&mut handle);
            let _ = handle.window.destroy();
        }
    }

    fn update_mirror_frame(
        &self,
        frame: NativeOutputFrame,
    ) -> Result<NativeOutputFrameResult, String> {
        let decoded = decode_mirror_frame(frame)?;
        self.set_mirror_frame(decoded)
    }

    fn update_mirror_pixels(
        &self,
        frame: NativeOutputPixels,
    ) -> Result<NativeOutputFrameResult, String> {
        let decoded = decode_mirror_pixels(frame)?;
        self.set_mirror_frame(decoded)
    }

    fn set_mirror_frame(
        &self,
        decoded: NativeMirrorFrame,
    ) -> Result<NativeOutputFrameResult, String> {
        let slot = self
            .inner
            .lock()
            .map_err(|_| "native output state lock poisoned".to_string())?
            .handle
            .as_ref()
            .filter(|handle| handle.source_key == MIRROR_SOURCE_KEY)
            .filter(|handle| !handle.stop.load(Ordering::Relaxed))
            .and_then(|handle| handle.mirror_slot.clone());

        let Some(slot) = slot else {
            return Ok(NativeOutputFrameResult {
                accepted: false,
                reason: Some("native mirror output is not active".to_string()),
            });
        };

        *slot
            .frame
            .lock()
            .map_err(|_| "native mirror frame lock poisoned".to_string())? = Some(decoded);
        slot.version.fetch_add(1, Ordering::Release);
        Ok(NativeOutputFrameResult {
            accepted: true,
            reason: None,
        })
    }
}

fn stop_native_output_worker(handle: &mut NativeOutputHandle) {
    #[cfg(target_os = "macos")]
    {
        handle._display_link.take();
    }
    stop_native_output_thread(&handle.stop, &mut handle.worker);
}

fn stop_native_output_thread(
    stop: &Arc<AtomicBool>,
    worker: &mut Option<std::thread::JoinHandle<()>>,
) {
    stop.store(true, Ordering::Relaxed);
    if let Some(worker) = worker.take() {
        let _ = worker.join();
    }
}

fn show_native_output_window_if_requested(
    app: &AppHandle,
    handle: &NativeOutputHandle,
    request: &NativeOutputWindowRequest,
) {
    if !matches!(request.visible, Some(true)) {
        return;
    }
    #[cfg(target_os = "macos")]
    {
        configure_native_output_window_level(app, &handle.window);
    }
    if handle.window.show().is_ok() {
        #[cfg(target_os = "macos")]
        bring_native_output_window_forward(app, &handle.window);
        #[cfg(not(target_os = "macos"))]
        {
            let _ = app;
            let _ = handle.window.set_focus();
        }
    }
}

fn clear_stopped_native_output(state: &NativeOutputState) -> Result<(), String> {
    let handle = {
        let mut inner = state
            .inner
            .lock()
            .map_err(|_| "native output state lock poisoned".to_string())?;
        let stopped = inner
            .handle
            .as_ref()
            .map(|handle| handle.stop.load(Ordering::Relaxed))
            .unwrap_or(false);
        if stopped {
            inner.handle.take()
        } else {
            None
        }
    };
    if let Some(mut handle) = handle {
        stop_native_output_worker(&mut handle);
        let _ = handle.window.destroy();
    }
    Ok(())
}

#[cfg(target_os = "macos")]
fn invalidate_native_output_view(window: &Window) {
    let window = window.clone();
    let _ = window.clone().run_on_main_thread(move || {
        let Ok(view) = window.ns_view() else {
            return;
        };
        if view.is_null() {
            return;
        }
        unsafe {
            use objc2::msg_send;
            use objc2::runtime::{AnyObject, Bool};

            let view = view.cast::<AnyObject>();
            let _: () = msg_send![view, setNeedsDisplay: Bool::YES];
            let layer: *mut AnyObject = msg_send![view, layer];
            if !layer.is_null() {
                let _: () = msg_send![layer, setNeedsDisplay];
            }
        }
    });
}

#[cfg(not(target_os = "macos"))]
fn invalidate_native_output_view(_window: &Window) {}

#[cfg(target_os = "macos")]
type CVDisplayLinkRef = *mut c_void;

#[cfg(target_os = "macos")]
type CVReturn = i32;

#[cfg(target_os = "macos")]
type CVOptionFlags = u64;

#[cfg(target_os = "macos")]
type CVDisplayLinkOutputCallback = Option<
    unsafe extern "C" fn(
        CVDisplayLinkRef,
        *const c_void,
        *const c_void,
        CVOptionFlags,
        *mut CVOptionFlags,
        *mut c_void,
    ) -> CVReturn,
>;

#[cfg(target_os = "macos")]
unsafe extern "C" {
    fn CVDisplayLinkCreateWithActiveCGDisplays(display_link: *mut CVDisplayLinkRef) -> CVReturn;
    fn CVDisplayLinkSetOutputCallback(
        display_link: CVDisplayLinkRef,
        callback: CVDisplayLinkOutputCallback,
        user_info: *mut c_void,
    ) -> CVReturn;
    fn CVDisplayLinkStart(display_link: CVDisplayLinkRef) -> CVReturn;
    fn CVDisplayLinkStop(display_link: CVDisplayLinkRef) -> CVReturn;
    fn CVDisplayLinkRelease(display_link: CVDisplayLinkRef);
}

#[cfg(target_os = "macos")]
struct NativeMacDisplayLinkContext {
    app: AppHandle,
    window: Window,
    frame_slot: Arc<NativeRenderFrameSlot>,
    params: Arc<Mutex<NativeRenderParams>>,
    transition: Arc<Mutex<Option<NativeRenderTransition>>>,
    param_version: Arc<AtomicU64>,
    stop: Arc<AtomicBool>,
    pending_tick: AtomicBool,
    frame_index: AtomicU64,
    last_render_at: Mutex<Option<Instant>>,
    gpu_presenter: Mutex<Option<gpu::NativeGpuPresenter>>,
    ticks: AtomicU64,
    pending_skips: AtomicU64,
    no_frame_skips: AtomicU64,
    fps_skips: AtomicU64,
    render_attempts: AtomicU64,
    frames_presented: AtomicU64,
    modulated_frames: AtomicU64,
    transitioned_frames: AtomicU64,
    no_surface_frames: AtomicU64,
    gpu_failures: AtomicU64,
    source_frame_uploads: AtomicU64,
    source_frame_upload_skips: AtomicU64,
    main_dispatch_count: AtomicU64,
    main_dispatch_total_ns: AtomicU64,
    last_main_dispatch_ns: AtomicU64,
    render_total_ns: AtomicU64,
    render_max_ns: AtomicU64,
    last_render_ns: AtomicU64,
    gpu_timing: Mutex<NativeGpuTimingStats>,
    last_param_version_seen: AtomicU64,
    last_frame_version_seen: AtomicU64,
    last_present_fps_x1000: AtomicU64,
    last_surface_status: Mutex<&'static str>,
    started_at: Instant,
    last_log_at: Mutex<Instant>,
}

#[cfg(target_os = "macos")]
impl NativeMacDisplayLinkContext {
    fn new(
        app: AppHandle,
        window: Window,
        frame_slot: Arc<NativeRenderFrameSlot>,
        params: Arc<Mutex<NativeRenderParams>>,
        transition: Arc<Mutex<Option<NativeRenderTransition>>>,
        param_version: Arc<AtomicU64>,
        stop: Arc<AtomicBool>,
    ) -> Self {
        let now = Instant::now();
        Self {
            app,
            window,
            frame_slot,
            params,
            transition,
            param_version,
            stop,
            pending_tick: AtomicBool::new(false),
            frame_index: AtomicU64::new(0),
            last_render_at: Mutex::new(None),
            gpu_presenter: Mutex::new(None),
            ticks: AtomicU64::new(0),
            pending_skips: AtomicU64::new(0),
            no_frame_skips: AtomicU64::new(0),
            fps_skips: AtomicU64::new(0),
            render_attempts: AtomicU64::new(0),
            frames_presented: AtomicU64::new(0),
            modulated_frames: AtomicU64::new(0),
            transitioned_frames: AtomicU64::new(0),
            no_surface_frames: AtomicU64::new(0),
            gpu_failures: AtomicU64::new(0),
            source_frame_uploads: AtomicU64::new(0),
            source_frame_upload_skips: AtomicU64::new(0),
            main_dispatch_count: AtomicU64::new(0),
            main_dispatch_total_ns: AtomicU64::new(0),
            last_main_dispatch_ns: AtomicU64::new(0),
            render_total_ns: AtomicU64::new(0),
            render_max_ns: AtomicU64::new(0),
            last_render_ns: AtomicU64::new(0),
            gpu_timing: Mutex::new(NativeGpuTimingStats::default()),
            last_param_version_seen: AtomicU64::new(0),
            last_frame_version_seen: AtomicU64::new(0),
            last_present_fps_x1000: AtomicU64::new(0),
            last_surface_status: Mutex::new("init"),
            started_at: now,
            last_log_at: Mutex::new(now),
        }
    }

    fn request_tick(self: Arc<Self>) {
        self.ticks.fetch_add(1, Ordering::Relaxed);
        if self.stop.load(Ordering::Relaxed) {
            return;
        }
        let current_sample = render_sample(&self.params, &self.transition);
        let present_fps = native_output_present_fps(&current_sample.params);
        self.last_present_fps_x1000
            .store((present_fps * 1000.0).round() as u64, Ordering::Relaxed);
        if !self.should_render_now(present_fps) {
            self.fps_skips.fetch_add(1, Ordering::Relaxed);
            self.maybe_log_diagnostics();
            return;
        }
        if self.pending_tick.swap(true, Ordering::AcqRel) {
            self.pending_skips.fetch_add(1, Ordering::Relaxed);
            self.maybe_log_diagnostics();
            return;
        }

        if self
            .gpu_presenter
            .lock()
            .map(|presenter| presenter.is_some())
            .unwrap_or(false)
        {
            self.main_dispatch_count.fetch_add(1, Ordering::Relaxed);
            self.last_main_dispatch_ns.store(0, Ordering::Relaxed);
            let render_started_at = Instant::now();
            self.render_tick(current_sample);
            let render_ns = duration_ns_u64(render_started_at.elapsed());
            self.render_total_ns.fetch_add(render_ns, Ordering::Relaxed);
            self.render_max_ns.fetch_max(render_ns, Ordering::Relaxed);
            self.last_render_ns.store(render_ns, Ordering::Relaxed);
            self.pending_tick.store(false, Ordering::Release);
            return;
        }

        let window = self.window.clone();
        let context = self.clone();
        let scheduled_at = Instant::now();
        if let Err(error) = window.run_on_main_thread(move || {
            let dispatch_ns = duration_ns_u64(scheduled_at.elapsed());
            context.main_dispatch_count.fetch_add(1, Ordering::Relaxed);
            context
                .main_dispatch_total_ns
                .fetch_add(dispatch_ns, Ordering::Relaxed);
            context
                .last_main_dispatch_ns
                .store(dispatch_ns, Ordering::Relaxed);
            let render_started_at = Instant::now();
            context.render_tick(current_sample);
            let render_ns = duration_ns_u64(render_started_at.elapsed());
            context
                .render_total_ns
                .fetch_add(render_ns, Ordering::Relaxed);
            context
                .render_max_ns
                .fetch_max(render_ns, Ordering::Relaxed);
            context.last_render_ns.store(render_ns, Ordering::Relaxed);
            context.pending_tick.store(false, Ordering::Release);
        }) {
            self.pending_tick.store(false, Ordering::Release);
            append_native_output_diagnostic(&format!(
                "[NativeOutputDisplayLinkError] main-thread render dispatch failed: {error}"
            ));
            self.maybe_log_diagnostics();
        }
    }

    fn render_tick(&self, current_sample: NativeRenderSample) {
        if self.stop.load(Ordering::Relaxed) {
            return;
        }
        if current_sample.transition_active {
            self.transitioned_frames.fetch_add(1, Ordering::Relaxed);
        }
        let (current_params, current_modulated) = self.modulated_params(current_sample.params);
        let (crossfade, crossfade_modulated) = current_sample
            .crossfade
            .map(|(from, mix)| {
                let (from, changed) = self.modulated_params(from);
                (Some((from, mix)), changed)
            })
            .unwrap_or((None, false));
        if current_modulated || crossfade_modulated {
            self.modulated_frames.fetch_add(1, Ordering::Relaxed);
        }

        let Some((frame_version, frame)) = self.frame_slot.latest() else {
            self.no_frame_skips.fetch_add(1, Ordering::Relaxed);
            self.maybe_log_diagnostics();
            return;
        };
        self.last_frame_version_seen
            .store(frame_version, Ordering::Relaxed);
        self.last_param_version_seen.store(
            self.param_version.load(Ordering::Acquire),
            Ordering::Relaxed,
        );

        let mut presenter = match self.gpu_presenter.lock() {
            Ok(presenter) => presenter,
            Err(_) => {
                append_native_output_diagnostic(
                    "[NativeOutputDisplayLinkError] GPU presenter lock poisoned",
                );
                return;
            }
        };
        if presenter.is_none() {
            match gpu::NativeGpuPresenter::new_with_metal_view_on_current_thread(&self.window) {
                Ok(next_presenter) => *presenter = Some(next_presenter),
                Err(error) => {
                    append_native_output_diagnostic(&format!(
                        "[NativeOutputDisplayLinkError] GPU presenter unavailable: {error}"
                    ));
                    let failures = self.gpu_failures.fetch_add(1, Ordering::Relaxed) + 1;
                    if failures >= 8 && native_output_window_handle_unavailable(&error) {
                        self.stop.store(true, Ordering::Relaxed);
                        append_native_output_diagnostic(
                            "[NativeOutputDisplayLinkError] stopping stale native output after repeated unavailable window handles",
                        );
                    }
                    self.maybe_log_diagnostics();
                    return;
                }
            }
        }

        let frame_index = self.frame_index.fetch_add(1, Ordering::Relaxed) as usize;
        self.render_attempts.fetch_add(1, Ordering::Relaxed);
        let result = presenter
            .as_mut()
            .expect("display-link GPU presenter initialized")
            .render_frame_with_source_version(
                &self.window,
                &frame,
                &current_params,
                frame_index,
                Some(frame_version),
                crossfade.as_ref().map(|(from, mix)| (from, *mix)),
            );
        match result {
            Ok(outcome) => {
                self.record_gpu_timing(outcome.timing);
                if outcome.source_uploaded {
                    self.source_frame_uploads.fetch_add(1, Ordering::Relaxed);
                } else {
                    self.source_frame_upload_skips
                        .fetch_add(1, Ordering::Relaxed);
                }
                if let Ok(mut status) = self.last_surface_status.lock() {
                    *status = outcome.surface_status;
                }
                if outcome.presented {
                    self.frames_presented.fetch_add(1, Ordering::Relaxed);
                } else {
                    self.no_surface_frames.fetch_add(1, Ordering::Relaxed);
                }
            }
            Err(error) => {
                append_native_output_diagnostic(&format!(
                    "[NativeOutputDisplayLinkError] GPU frame failed, recreating surface: {error}"
                ));
                self.gpu_failures.fetch_add(1, Ordering::Relaxed);
                *presenter = None;
            }
        }
        self.maybe_log_diagnostics();
    }

    fn modulated_params(&self, params: NativeRenderParams) -> (NativeRenderParams, bool) {
        let audio_features = if params.audio_reactive_active {
            match params.audio_reactive_source.as_str() {
                "display" => self
                    .app
                    .state::<SystemAudioCaptureState>()
                    .features_snapshot()
                    .ok(),
                "input" => self
                    .app
                    .state::<InputAudioCaptureState>()
                    .features_snapshot()
                    .ok(),
                _ => None,
            }
        } else {
            None
        };
        let elapsed = self.started_at.elapsed().as_secs_f64();
        native_modulated_params(params, elapsed, audio_features.as_ref())
    }

    fn should_render_now(&self, fps: f64) -> bool {
        let interval = Duration::from_secs_f64(1.0 / fps.max(1.0));
        let tolerance = Duration::from_micros(1_000);
        let now = Instant::now();
        let Ok(mut last_render_at) = self.last_render_at.lock() else {
            return true;
        };
        if let Some(last) = *last_render_at {
            let next_render_at = last + interval;
            if now + tolerance < next_render_at {
                return false;
            }
            *last_render_at = Some(
                if now > next_render_at && now.duration_since(next_render_at) > interval {
                    now
                } else {
                    next_render_at
                },
            );
            return true;
        }
        *last_render_at = Some(now);
        true
    }

    fn maybe_log_diagnostics(&self) {
        let now = Instant::now();
        let Ok(mut last_log_at) = self.last_log_at.lock() else {
            return;
        };
        if now.duration_since(*last_log_at) < Duration::from_secs(2) {
            return;
        }
        *last_log_at = now;

        let surface_status = self
            .last_surface_status
            .lock()
            .map(|status| *status)
            .unwrap_or("unknown");
        let dispatch_count = self.main_dispatch_count.load(Ordering::Relaxed).max(1);
        let avg_dispatch_ms =
            ns_to_ms(self.main_dispatch_total_ns.load(Ordering::Relaxed) / dispatch_count);
        let avg_render_ms = ns_to_ms(self.render_total_ns.load(Ordering::Relaxed) / dispatch_count);
        let gpu_timing = self
            .gpu_timing
            .lock()
            .map(|timing| timing.summary())
            .unwrap_or_default();
        let elapsed_ms = now.duration_since(self.started_at).as_secs_f64() * 1000.0;
        let line = format!(
            "[NativeOutputDisplayLinkStats] elapsedMs={:.3} ticks={} pendingSkips={} noFrame={} fpsSkips={} attempts={} presented={} modulated={} transitioned={} noSurface={} gpuFailures={} surface={} paramVersion={} frameVersion={} sourceUploads={} sourceUploadSkips={} presentFps={:.3} dispatchMs={:.3}/{:.3} renderMs={:.3}/{:.3}/{:.3} gpuLastMs=prep:{:.3},acq:{:.3},enc:{:.3},submit:{:.3},present:{:.3},total:{:.3} gpuAvgMs=prep:{:.3},acq:{:.3},enc:{:.3},submit:{:.3},present:{:.3},total:{:.3} gpuMaxMs=prep:{:.3},acq:{:.3},enc:{:.3},submit:{:.3},present:{:.3},total:{:.3}",
            elapsed_ms,
            self.ticks.load(Ordering::Relaxed),
            self.pending_skips.load(Ordering::Relaxed),
            self.no_frame_skips.load(Ordering::Relaxed),
            self.fps_skips.load(Ordering::Relaxed),
            self.render_attempts.load(Ordering::Relaxed),
            self.frames_presented.load(Ordering::Relaxed),
            self.modulated_frames.load(Ordering::Relaxed),
            self.transitioned_frames.load(Ordering::Relaxed),
            self.no_surface_frames.load(Ordering::Relaxed),
            self.gpu_failures.load(Ordering::Relaxed),
            surface_status,
            self.last_param_version_seen.load(Ordering::Relaxed),
            self.last_frame_version_seen.load(Ordering::Relaxed),
            self.source_frame_uploads.load(Ordering::Relaxed),
            self.source_frame_upload_skips.load(Ordering::Relaxed),
            self.last_present_fps_x1000.load(Ordering::Relaxed) as f64 / 1000.0,
            ns_to_ms(self.last_main_dispatch_ns.load(Ordering::Relaxed)),
            avg_dispatch_ms,
            ns_to_ms(self.last_render_ns.load(Ordering::Relaxed)),
            avg_render_ms,
            ns_to_ms(self.render_max_ns.load(Ordering::Relaxed)),
            ns_to_ms(gpu_timing.last.prep_ns),
            ns_to_ms(gpu_timing.last.acquire_ns),
            ns_to_ms(gpu_timing.last.encode_ns),
            ns_to_ms(gpu_timing.last.submit_ns),
            ns_to_ms(gpu_timing.last.present_ns),
            ns_to_ms(gpu_timing.last.total_ns),
            ns_to_ms(gpu_timing.avg.prep_ns),
            ns_to_ms(gpu_timing.avg.acquire_ns),
            ns_to_ms(gpu_timing.avg.encode_ns),
            ns_to_ms(gpu_timing.avg.submit_ns),
            ns_to_ms(gpu_timing.avg.present_ns),
            ns_to_ms(gpu_timing.avg.total_ns),
            ns_to_ms(gpu_timing.max.prep_ns),
            ns_to_ms(gpu_timing.max.acquire_ns),
            ns_to_ms(gpu_timing.max.encode_ns),
            ns_to_ms(gpu_timing.max.submit_ns),
            ns_to_ms(gpu_timing.max.present_ns),
            ns_to_ms(gpu_timing.max.total_ns),
        );
        append_native_output_diagnostic(&line);
    }

    fn record_gpu_timing(&self, timing: gpu::NativeGpuFrameTiming) {
        if let Ok(mut stats) = self.gpu_timing.lock() {
            stats.record(timing);
        }
    }
}

#[cfg(target_os = "macos")]
fn native_output_present_fps(params: &NativeRenderParams) -> f64 {
    params.fps.max(60.0).min(120.0)
}

fn native_video_source_fps(probe: &VideoProbe, params: &NativeRenderParams) -> f64 {
    probe
        .fps
        .filter(|fps| fps.is_finite() && *fps > 0.0)
        .unwrap_or(params.fps.max(DEFAULT_NATIVE_SOURCE_FPS))
        .clamp(1.0, MAX_NATIVE_SOURCE_FPS)
}

#[cfg(target_os = "macos")]
fn native_modulated_params(
    params: NativeRenderParams,
    elapsed: f64,
    audio_features: Option<&SystemAudioFeatures>,
) -> (NativeRenderParams, bool) {
    let base = params.clone();
    let mut out = params;
    let mut changed = false;

    if out.native_wtf_active {
        apply_native_wtf_modulation(&mut out, elapsed);
        changed = true;
    }

    if out.audio_reactive_active {
        if let Some(features) =
            audio_features.filter(|features| features.available && features.active)
        {
            let audio_base = out.clone();
            apply_native_audio_modulation(&mut out, &audio_base, features, elapsed);
            changed = true;
        }
    }

    if changed {
        clamp_native_visual_safety(&mut out, &base);
    }
    if out.wtf_visibility_guard {
        protect_wtf_visibility(&mut out);
        changed = true;
    }
    (out, changed)
}

#[cfg(target_os = "macos")]
fn apply_native_wtf_modulation(params: &mut NativeRenderParams, elapsed: f64) {
    let base = params.clone();
    let (previous_index, next_index, progress) = native_wtf_transition(elapsed);
    let previous = if previous_index == 0 {
        base.clone()
    } else {
        native_wtf_target(&base, previous_index)
    };
    let next = native_wtf_target(&base, next_index);
    interpolate_native_wtf_params(params, &previous, &next, ease_in_out(progress));

    let slow = smooth_noise(elapsed, 3.2, 1.0);
    let medium = smooth_noise(elapsed, 1.7, 2.0);
    let fast = smooth_noise(elapsed, 0.72, 3.0);
    let pulse = 0.5 + 0.5 * (elapsed * std::f64::consts::TAU * 0.9).sin();
    let snap = smooth_noise(elapsed, 2.35, 4.0);

    params.cols = ((params.cols as f64) * lerp(0.92, 1.08, slow))
        .round()
        .clamp(160.0, 920.0) as u32;
    params.cell_width = ((params.cell_width as f64) * lerp(0.9, 1.14, medium))
        .round()
        .clamp(1.0, 8.0) as u32;
    params.cell_height = ((params.cell_height as f64) * lerp(0.9, 1.16, 1.0 - medium))
        .round()
        .clamp(1.0, 10.0) as u32;
    params.saturation_boost = params.saturation_boost * lerp(0.9, 1.18, fast) + pulse * 0.08;
    params.contrast_boost = params.contrast_boost * lerp(0.88, 1.16, snap) + fast * 0.08;
    params.brightness = params.brightness * lerp(0.94, 1.06, smooth_noise(elapsed, 2.1, 5.0));
    params.gamma = params.gamma * lerp(0.94, 1.08, smooth_noise(elapsed, 2.6, 6.0));
    params.bg_blend += lerp(-0.05, 0.08, medium);
    params.jitter_amount += lerp(0.02, 0.18, fast) * (0.45 + pulse * 0.55);
    params.jitter_speed += lerp(0.08, 0.85, smooth_noise(elapsed, 1.15, 8.0));
    params.sample_x += signed_smooth_noise(elapsed, 1.85, 9.0) * lerp(0.01, 0.05, fast);
    params.sample_y += signed_smooth_noise(elapsed, 2.05, 10.0) * lerp(0.01, 0.05, medium);
}

#[cfg(target_os = "macos")]
fn native_wtf_transition(elapsed: f64) -> (u64, u64, f64) {
    let mut cursor = 0.0;
    let mut index = 0_u64;
    let mut elapsed = elapsed.max(0.0);
    for _ in 0..256 {
        let duration = native_wtf_duration(index);
        if elapsed <= cursor + duration {
            let progress = ((elapsed - cursor) / duration).clamp(0.0, 1.0);
            return (index, index + 1, progress);
        }
        cursor += duration;
        index += 1;
    }
    if cursor > 0.0 {
        elapsed %= cursor;
    }
    native_wtf_transition(elapsed)
}

#[cfg(target_os = "macos")]
fn native_wtf_duration(index: u64) -> f64 {
    lerp(1.0, 5.0, hash01(index as f64 * 1.37 + 17.0))
}

#[cfg(target_os = "macos")]
fn native_wtf_target(base: &NativeRenderParams, index: u64) -> NativeRenderParams {
    let mut target = base.clone();
    target.cols = native_wtf_random_int(index, 1.0, 220, 920);
    target.cell_width = native_wtf_random_int(index, 2.0, 1, 6);
    target.cell_height = native_wtf_random_int(index, 3.0, 2, 9);
    target.saturation_boost = native_wtf_random(index, 4.0, 0.24, 3.0);
    target.contrast_boost = native_wtf_random(index, 5.0, 0.52, 2.85);
    target.brightness = native_wtf_random(index, 6.0, 0.58, 1.62);
    target.gamma = native_wtf_random(index, 7.0, 0.58, 2.55);
    target.bg_blend = native_wtf_random(index, 8.0, 0.0, 0.72);
    target.quantize_bits = native_wtf_random_int(index, 9.0, 0, 5);
    target.jitter_amount = native_wtf_random(index, 10.0, 0.0, 1.0);
    target.jitter_speed = native_wtf_random(index, 11.0, 0.0, 4.0);
    target.sample_x = native_wtf_random(index, 12.0, 0.08, 0.92);
    target.sample_y = native_wtf_random(index, 13.0, 0.08, 0.92);
    target.pixel = false;
    target.solid_mode = false;
    clamp_native_visual_safety(&mut target, base);
    target
}

#[cfg(target_os = "macos")]
fn native_wtf_random(index: u64, salt: f64, min: f64, max: f64) -> f64 {
    lerp(min, max, hash01(index as f64 * 19.19 + salt * 101.7))
}

#[cfg(target_os = "macos")]
fn native_wtf_random_int(index: u64, salt: f64, min: u32, max: u32) -> u32 {
    native_wtf_random(index, salt, min as f64, max as f64)
        .round()
        .clamp(min as f64, max as f64) as u32
}

#[cfg(target_os = "macos")]
fn interpolate_native_wtf_params(
    out: &mut NativeRenderParams,
    from: &NativeRenderParams,
    to: &NativeRenderParams,
    t: f64,
) {
    out.cols = lerp(from.cols as f64, to.cols as f64, t).round().max(1.0) as u32;
    out.cell_width = lerp(from.cell_width as f64, to.cell_width as f64, t)
        .round()
        .max(1.0) as u32;
    out.cell_height = lerp(from.cell_height as f64, to.cell_height as f64, t)
        .round()
        .max(1.0) as u32;
    out.saturation_boost = lerp(from.saturation_boost, to.saturation_boost, t);
    out.contrast_boost = lerp(from.contrast_boost, to.contrast_boost, t);
    out.brightness = lerp(from.brightness, to.brightness, t);
    out.gamma = lerp(from.gamma, to.gamma, t);
    out.bg_blend = lerp(from.bg_blend, to.bg_blend, t);
    out.quantize_bits = lerp(from.quantize_bits as f64, to.quantize_bits as f64, t).round() as u32;
    out.jitter_amount = lerp(from.jitter_amount, to.jitter_amount, t);
    out.jitter_speed = lerp(from.jitter_speed, to.jitter_speed, t);
    out.sample_x = lerp(from.sample_x, to.sample_x, t);
    out.sample_y = lerp(from.sample_y, to.sample_y, t);
}

#[cfg(target_os = "macos")]
fn apply_native_audio_modulation(
    params: &mut NativeRenderParams,
    base: &NativeRenderParams,
    features: &SystemAudioFeatures,
    elapsed: f64,
) {
    let routes = native_audio_routes(&params.audio_reactive_preset);
    let sensitivity = params.audio_reactive_sensitivity;
    for &(key, feature, scale) in routes.routes {
        let raw = native_audio_feature_value(params, features, feature);
        let amount = raw * sensitivity * native_audio_feature_amount(params, feature);
        add_native_audio_param(params, base, key, amount * scale);
    }

    if base.spatial.option("visualMode") > 0.0 {
        for (key, feature, scale) in spatial::AUDIO_ROUTES.iter() {
            let amount = native_audio_feature_value(params, features, feature) * sensitivity * native_audio_feature_amount(params, feature);
            params.spatial.add(&base.spatial, key, amount * scale);
        }
    }
    let accent_pulse = native_audio_feature_value(params, features, "presence") * sensitivity * native_audio_feature_amount(params, "presence");
    params.spatial.modulate_accent(&base.spatial, accent_pulse);
    let sway_amount = sensitivity * routes.sway;
    if sway_amount > 0.0 {
        let motion = native_audio_feature_value(params, features, "flux")
            .max(native_audio_feature_value(params, features, "beatPulse"))
            .max(native_audio_feature_value(params, features, "treble") * 0.65)
            .max(native_audio_feature_value(params, features, "presence") * 0.55);
        let phase = if features.phase.is_finite() {
            f64::from(features.phase)
        } else {
            elapsed * 0.012
        };
        params.sample_x = base.sample_x + phase.sin() * motion * sway_amount;
        params.sample_y = base.sample_y + (phase * 0.73).cos() * motion * sway_amount;
    }
}

#[cfg(target_os = "macos")]
struct NativeAudioRoutes {
    routes: &'static [(&'static str, &'static str, f64)],
    sway: f64,
}

#[cfg(target_os = "macos")]
fn native_audio_routes(preset: &str) -> NativeAudioRoutes {
    match preset {
        "bass-tremor" => NativeAudioRoutes {
            routes: &[
                ("bgBlend", "bass", 0.32),
                ("brightness", "bass", 0.18),
                ("contrastBoost", "bass", 0.34),
                ("jitterAmount", "bass", 0.38),
                ("jitterSpeed", "beatPulse", 0.55),
                ("gamma", "bass", -0.18),
            ],
            sway: 0.035,
        },
        "snare-shatter" => NativeAudioRoutes {
            routes: &[
                ("jitterAmount", "flux", 0.58),
                ("jitterSpeed", "flux", 1.3),
                ("contrastBoost", "beatPulse", 0.26),
                ("brightness", "treble", 0.12),
                ("saturationBoost", "treble", 0.25),
            ],
            sway: 0.09,
        },
        "spectral-bloom" => NativeAudioRoutes {
            routes: &[
                ("saturationBoost", "treble", 0.72),
                ("brightness", "mid", 0.18),
                ("contrastBoost", "rms", 0.24),
                ("bgBlend", "rms", -0.12),
                ("gamma", "treble", -0.16),
            ],
            sway: 0.045,
        },
        "chromatic-surge" => NativeAudioRoutes {
            routes: &[
                ("saturationBoost", "beatPulse", 0.95),
                ("contrastBoost", "bass", 0.3),
                ("brightness", "beatPulse", 0.18),
                ("gamma", "mid", -0.22),
                ("jitterAmount", "treble", 0.22),
                ("jitterSpeed", "beatPulse", 1.1),
            ],
            sway: 0.07,
        },
        "dense-mix-control" => NativeAudioRoutes {
            routes: &[
                ("contrastBoost", "rms", 0.18),
                ("brightness", "bass", 0.12),
                ("saturationBoost", "presence", 0.22),
                ("jitterAmount", "flux", 0.16),
                ("jitterSpeed", "beatPulse", 0.34),
                ("bgBlend", "density", -0.08),
                ("gamma", "density", 0.1),
            ],
            sway: 0.028,
        },
        _ => NativeAudioRoutes {
            routes: &[
                ("brightness", "beatPulse", 0.28),
                ("contrastBoost", "beatPulse", 0.5),
                ("bgBlend", "bass", 0.2),
                ("jitterAmount", "flux", 0.36),
                ("jitterSpeed", "treble", 1.0),
                ("saturationBoost", "mid", 0.44),
                ("gamma", "beatPulse", -0.15),
            ],
            sway: 0.07,
        },
    }
}

#[cfg(target_os = "macos")]
fn native_audio_feature(features: &SystemAudioFeatures, feature: &str) -> f64 {
    let value = match feature {
        "rms" => features.rms,
        "bass" => features.bass,
        "lowMid" => features.low_mid,
        "mid" => features.mid,
        "highMid" => features.high_mid,
        "treble" => features.treble,
        "presence" => features.presence,
        "brightness" => features.brightness,
        "flux" => features.flux,
        "density" => features.density,
        "beatPulse" => features.beat_pulse,
        _ => 0.0,
    };
    f64::from(value).clamp(0.0, 1.0)
}

#[cfg(target_os = "macos")]
fn native_audio_feature_value(
    params: &NativeRenderParams,
    features: &SystemAudioFeatures,
    feature: &str,
) -> f64 {
    let floor = params.audio_reactive_noise_floor.clamp(0.0, 0.18);
    let gate = if floor > 0.0 {
        ((native_audio_feature(features, "rms") - floor) / (floor * 4.0).max(0.001))
            .clamp(0.0, 1.0)
    } else {
        1.0
    };
    let mut value = native_audio_feature(features, feature) * gate;
    let density = native_audio_feature(features, "density") * gate;
    let dampening = params.audio_reactive_density_dampening.clamp(0.0, 1.0);
    if dampening > 0.0 && density > 0.0 {
        value *= match feature {
            "beatPulse" | "flux" => (1.0 - density * dampening * 0.82).clamp(0.16, 1.0),
            "treble" | "presence" | "brightness" => {
                (1.0 - density * dampening * 0.48).clamp(0.32, 1.0)
            }
            "rms" | "mid" | "highMid" | "density" => {
                (1.0 - density * dampening * 0.24).clamp(0.52, 1.0)
            }
            "bass" => (1.0 - density * dampening * 0.12).clamp(0.68, 1.0),
            _ => 1.0,
        };
    }
    value.clamp(0.0, 1.0)
}

#[cfg(target_os = "macos")]
fn native_audio_feature_amount(params: &NativeRenderParams, feature: &str) -> f64 {
    match feature {
        "beatPulse" => params.audio_reactive_beat_amount,
        "bass" => params.audio_reactive_bass_amount,
        "flux" => params.audio_reactive_flux_amount,
        "presence" | "brightness" => params.audio_reactive_presence_amount,
        "lowMid" | "mid" | "highMid" | "rms" | "density" => params.audio_reactive_mid_amount,
        "treble" => params.audio_reactive_treble_amount,
        _ => 1.0,
    }
}

#[cfg(target_os = "macos")]
fn add_native_audio_param(
    params: &mut NativeRenderParams,
    base: &NativeRenderParams,
    key: &str,
    delta: f64,
) {
    match key {
        "saturationBoost" => params.saturation_boost = base.saturation_boost + delta,
        "contrastBoost" => params.contrast_boost = base.contrast_boost + delta,
        "brightness" => params.brightness = base.brightness + delta,
        "gamma" => params.gamma = base.gamma + delta,
        "bgBlend" => params.bg_blend = base.bg_blend + delta,
        "jitterAmount" => params.jitter_amount = base.jitter_amount + delta,
        "jitterSpeed" => params.jitter_speed = base.jitter_speed + delta,
        _ => {}
    }
}

#[cfg(target_os = "macos")]
fn clamp_native_visual_safety(params: &mut NativeRenderParams, base: &NativeRenderParams) {
    params.saturation_boost =
        clamp_with_base(params.saturation_boost, base.saturation_boost, 0.0, 3.0);
    params.contrast_boost = clamp_with_base(params.contrast_boost, base.contrast_boost, 0.45, 2.85);
    params.brightness = clamp_with_base(params.brightness, base.brightness, 0.55, 1.85);
    params.gamma = clamp_with_base(params.gamma, base.gamma, 0.55, 2.65);
    params.bg_blend = clamp_with_base(params.bg_blend, base.bg_blend, 0.0, 0.72);
    params.jitter_amount = clamp_with_base(params.jitter_amount, base.jitter_amount, 0.0, 1.0);
    params.jitter_speed = clamp_with_base(params.jitter_speed, base.jitter_speed, 0.0, 4.0);
    params.sample_x = clamp_with_base(params.sample_x, base.sample_x, 0.04, 0.96);
    params.sample_y = clamp_with_base(params.sample_y, base.sample_y, 0.04, 0.96);

    let brightness_floor = base.brightness.clamp(0.72, 1.0);
    if params.bg_blend > 0.62 && params.brightness < brightness_floor {
        params.brightness = brightness_floor;
    }
    if params.gamma < 0.7 && params.brightness < brightness_floor.max(0.82) {
        params.brightness = brightness_floor.max(0.82);
    }
}

#[cfg(target_os = "macos")]
fn clamp_with_base(value: f64, base: f64, min: f64, max: f64) -> f64 {
    value.clamp(min.min(base), max.max(base))
}

#[cfg(target_os = "macos")]
fn smooth_noise(elapsed: f64, period: f64, seed: f64) -> f64 {
    let x = elapsed / period.max(0.001);
    let i = x.floor();
    let t = x - i;
    let eased = t * t * (3.0 - 2.0 * t);
    lerp(
        hash01(i + seed * 101.7),
        hash01(i + 1.0 + seed * 101.7),
        eased,
    )
}

#[cfg(target_os = "macos")]
fn signed_smooth_noise(elapsed: f64, period: f64, seed: f64) -> f64 {
    smooth_noise(elapsed, period, seed) * 2.0 - 1.0
}

#[cfg(target_os = "macos")]
fn ease_in_out(t: f64) -> f64 {
    let t = t.clamp(0.0, 1.0);
    if t < 0.5 {
        2.0 * t * t
    } else {
        1.0 - (-2.0 * t + 2.0).powi(2) / 2.0
    }
}

#[cfg(target_os = "macos")]
fn hash01(value: f64) -> f64 {
    let raw = (value * 12.9898 + 78.233).sin() * 43_758.545_312_3;
    raw - raw.floor()
}

#[cfg(target_os = "macos")]
fn lerp(a: f64, b: f64, t: f64) -> f64 {
    a + (b - a) * t.clamp(0.0, 1.0)
}

fn native_camera_source_fps(source: &NativeCameraSource) -> f64 {
    source
        .capture_fps
        .max(DEFAULT_NATIVE_SOURCE_FPS)
        .clamp(1.0, MAX_NATIVE_SOURCE_FPS)
}

#[cfg(target_os = "macos")]
#[derive(Debug, Clone, Default)]
struct NativeGpuTimingStats {
    count: u64,
    total: gpu::NativeGpuFrameTiming,
    max: gpu::NativeGpuFrameTiming,
    last: gpu::NativeGpuFrameTiming,
}

#[cfg(target_os = "macos")]
#[derive(Debug, Clone, Default)]
struct NativeGpuTimingSummary {
    avg: gpu::NativeGpuFrameTiming,
    max: gpu::NativeGpuFrameTiming,
    last: gpu::NativeGpuFrameTiming,
}

#[cfg(target_os = "macos")]
impl NativeGpuTimingStats {
    fn record(&mut self, timing: gpu::NativeGpuFrameTiming) {
        self.count = self.count.saturating_add(1);
        self.total.prep_ns = self.total.prep_ns.saturating_add(timing.prep_ns);
        self.total.acquire_ns = self.total.acquire_ns.saturating_add(timing.acquire_ns);
        self.total.encode_ns = self.total.encode_ns.saturating_add(timing.encode_ns);
        self.total.submit_ns = self.total.submit_ns.saturating_add(timing.submit_ns);
        self.total.present_ns = self.total.present_ns.saturating_add(timing.present_ns);
        self.total.total_ns = self.total.total_ns.saturating_add(timing.total_ns);
        self.max.prep_ns = self.max.prep_ns.max(timing.prep_ns);
        self.max.acquire_ns = self.max.acquire_ns.max(timing.acquire_ns);
        self.max.encode_ns = self.max.encode_ns.max(timing.encode_ns);
        self.max.submit_ns = self.max.submit_ns.max(timing.submit_ns);
        self.max.present_ns = self.max.present_ns.max(timing.present_ns);
        self.max.total_ns = self.max.total_ns.max(timing.total_ns);
        self.last = timing;
    }

    fn summary(&self) -> NativeGpuTimingSummary {
        let count = self.count.max(1);
        NativeGpuTimingSummary {
            avg: gpu::NativeGpuFrameTiming {
                prep_ns: self.total.prep_ns / count,
                acquire_ns: self.total.acquire_ns / count,
                encode_ns: self.total.encode_ns / count,
                submit_ns: self.total.submit_ns / count,
                present_ns: self.total.present_ns / count,
                total_ns: self.total.total_ns / count,
            },
            max: self.max,
            last: self.last,
        }
    }
}

#[cfg(target_os = "macos")]
fn duration_ns_u64(duration: Duration) -> u64 {
    duration.as_nanos().min(u128::from(u64::MAX)) as u64
}

#[cfg(target_os = "macos")]
fn ns_to_ms(ns: u64) -> f64 {
    ns as f64 / 1_000_000.0
}

fn native_output_window_handle_unavailable(error: &str) -> bool {
    error.contains("native Metal host window unavailable")
        || error.contains("underlying handle is not available")
        || error.contains("host window is null")
}

fn should_capture_native_output_failure(stop_requested: bool, error: &str) -> bool {
    !stop_requested && !native_output_window_handle_unavailable(error)
}

#[cfg(target_os = "macos")]
struct NativeMacDisplayLinkPresenter {
    display_link: CVDisplayLinkRef,
    context_raw: *const NativeMacDisplayLinkContext,
    _context: Arc<NativeMacDisplayLinkContext>,
}

#[cfg(target_os = "macos")]
impl std::fmt::Debug for NativeMacDisplayLinkPresenter {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        formatter
            .debug_struct("NativeMacDisplayLinkPresenter")
            .field("display_link", &self.display_link)
            .finish_non_exhaustive()
    }
}

#[cfg(target_os = "macos")]
unsafe impl Send for NativeMacDisplayLinkPresenter {}

#[cfg(target_os = "macos")]
impl NativeMacDisplayLinkPresenter {
    fn start(
        app: AppHandle,
        window: Window,
        frame_slot: Arc<NativeRenderFrameSlot>,
        params: Arc<Mutex<NativeRenderParams>>,
        transition: Arc<Mutex<Option<NativeRenderTransition>>>,
        param_version: Arc<AtomicU64>,
        stop: Arc<AtomicBool>,
    ) -> Result<Self, String> {
        let context = Arc::new(NativeMacDisplayLinkContext::new(
            app,
            window,
            frame_slot,
            params,
            transition,
            param_version,
            stop,
        ));
        let context_raw = Arc::into_raw(context.clone());
        let mut display_link = std::ptr::null_mut();
        let create_status = unsafe { CVDisplayLinkCreateWithActiveCGDisplays(&mut display_link) };
        if create_status != 0 || display_link.is_null() {
            unsafe {
                drop(Arc::from_raw(context_raw));
            }
            return Err(format!(
                "native macOS display link unavailable: CVDisplayLinkCreateWithActiveCGDisplays returned {create_status}"
            ));
        }

        let callback_status = unsafe {
            CVDisplayLinkSetOutputCallback(
                display_link,
                Some(native_display_link_callback),
                context_raw as *mut c_void,
            )
        };
        if callback_status != 0 {
            unsafe {
                CVDisplayLinkRelease(display_link);
                drop(Arc::from_raw(context_raw));
            }
            return Err(format!(
                "native macOS display link callback failed: CVDisplayLinkSetOutputCallback returned {callback_status}"
            ));
        }

        let start_status = unsafe { CVDisplayLinkStart(display_link) };
        if start_status != 0 {
            unsafe {
                CVDisplayLinkRelease(display_link);
                drop(Arc::from_raw(context_raw));
            }
            return Err(format!(
                "native macOS display link start failed: CVDisplayLinkStart returned {start_status}"
            ));
        }

        Ok(Self {
            display_link,
            context_raw,
            _context: context,
        })
    }
}

#[cfg(target_os = "macos")]
impl Drop for NativeMacDisplayLinkPresenter {
    fn drop(&mut self) {
        self._context.stop.store(true, Ordering::Relaxed);
        unsafe {
            if !self.display_link.is_null() {
                let _ = CVDisplayLinkStop(self.display_link);
                CVDisplayLinkRelease(self.display_link);
            }
            drop(Arc::from_raw(self.context_raw));
        }
    }
}

#[cfg(target_os = "macos")]
unsafe extern "C" fn native_display_link_callback(
    _display_link: CVDisplayLinkRef,
    _in_now: *const c_void,
    _in_output_time: *const c_void,
    _flags_in: CVOptionFlags,
    _flags_out: *mut CVOptionFlags,
    context: *mut c_void,
) -> CVReturn {
    if context.is_null() {
        return 0;
    }

    let context = unsafe { Arc::from_raw(context as *const NativeMacDisplayLinkContext) };
    let tick_context = context.clone();
    std::mem::forget(context);
    // CVDisplayLink owns a long-lived worker thread rather than entering through
    // the AppKit run loop. Give every Metal-backed tick the same autorelease
    // boundary AppKit would normally provide so Objective-C temporaries cannot
    // accumulate for the lifetime of the display-link thread.
    autoreleasepool(|_| tick_context.request_tick());
    0
}

#[cfg(target_os = "macos")]
fn append_native_output_diagnostic(line: &str) {
    eprintln!("{line}");
    let path = std::env::temp_dir().join("asciline-native-output.log");
    if let Ok(mut file) = fs::OpenOptions::new().create(true).append(true).open(path) {
        let _ = writeln!(file, "{line}");
    }
}

fn install_close_watcher(
    app: &AppHandle,
    state: &NativeOutputState,
    window: &Window,
    generation: u64,
    stop: Arc<AtomicBool>,
) {
    let app = app.clone();
    let state_inner = state.inner.clone();
    window.on_window_event(move |event| match event {
        WindowEvent::CloseRequested { .. } => {
            stop.store(true, Ordering::Relaxed);
        }
        WindowEvent::Destroyed => {
            stop.store(true, Ordering::Relaxed);
            #[cfg(any(target_os = "windows", target_os = "linux"))]
            {
                // Do not tell the WebView to reacquire an exclusive camera until
                // the platform worker has dropped Media Foundation/FFmpeg state.
                let handle = state_inner.lock().ok().and_then(|mut inner| {
                    let active = inner
                        .handle
                        .as_ref()
                        .map(|handle| handle.generation == generation)
                        .unwrap_or(false);
                    active.then(|| inner.handle.take()).flatten()
                });
                if let Some(mut handle) = handle {
                    let app = app.clone();
                    std::thread::spawn(move || {
                        stop_native_output_worker(&mut handle);
                        let _ = app.emit_to("main", NATIVE_OUTPUT_CLOSED_EVENT, ());
                    });
                }
            }
            #[cfg(not(any(target_os = "windows", target_os = "linux")))]
            {
                let active_generation = state_inner
                    .lock()
                    .map(|inner| {
                        inner
                            .handle
                            .as_ref()
                            .map(|handle| handle.generation == generation)
                            .unwrap_or(false)
                    })
                    .unwrap_or(false);
                if active_generation {
                    let _ = app.emit_to("main", NATIVE_OUTPUT_CLOSED_EVENT, ());
                }
            }
        }
        _ => {}
    });
}

pub(crate) fn ensure_native_window(
    app: &AppHandle,
    request: &NativeOutputWindowRequest,
) -> Result<Window, String> {
    if let Some(window) = app.get_window(NATIVE_OUTPUT_LABEL) {
        #[cfg(target_os = "windows")]
        if request.visible == Some(false) {
            // A source/parameter update is not a request to move or resize a
            // user's existing output window.
            return Ok(window);
        }
        place_native_window(&window, app, request.display_preference.as_deref())?;
        if request.visible.unwrap_or(true) {
            #[cfg(target_os = "macos")]
            {
                configure_native_output_window_level(app, &window);
            }
            window.show().map_err(|error| error.to_string())?;
            #[cfg(target_os = "macos")]
            bring_native_output_window_forward(app, &window);
        }
        return Ok(window);
    }

    let placement = native_window_placement(app, request.display_preference.as_deref());
    let mut builder = WindowBuilder::new(app, NATIVE_OUTPUT_LABEL)
        .title("ASCII VJ Remix Output")
        .inner_size(
            placement
                .as_ref()
                .map(|placement| placement.logical_width)
                .unwrap_or(DEFAULT_OUTPUT_WIDTH as f64),
            placement
                .as_ref()
                .map(|placement| placement.logical_height)
                .unwrap_or(DEFAULT_OUTPUT_HEIGHT as f64),
        )
        .min_inner_size(320.0, 240.0)
        .decorations(true)
        .resizable(true)
        .visible(request.visible.unwrap_or(true));

    #[cfg(target_os = "macos")]
    {
        builder = builder.focused(false);
    }

    if let Some(placement) = placement.as_ref() {
        builder = builder.position(placement.logical_x, placement.logical_y);
    } else {
        builder = builder.center();
    }

    let window = builder.build().map_err(|error| error.to_string())?;
    if request.visible.unwrap_or(true) {
        #[cfg(target_os = "macos")]
        {
            configure_native_output_window_level(app, &window);
        }
        window.show().map_err(|error| error.to_string())?;
        #[cfg(target_os = "macos")]
        bring_native_output_window_forward(app, &window);
    }
    Ok(window)
}

#[cfg(target_os = "macos")]
fn configure_native_output_window_level(app: &AppHandle, window: &Window) {
    let _ = app;
    let _ = window.set_focusable(true);
    let _ = window.set_always_on_top(false);
}

#[cfg(target_os = "macos")]
fn bring_native_output_window_forward(app: &AppHandle, window: &Window) {
    let _ = window.set_focus();
    if let Some(main_window) = app.get_window("main") {
        let _ = main_window.set_focus();
    }
}

fn place_native_window(
    window: &Window,
    app: &AppHandle,
    preference: Option<&str>,
) -> Result<(), String> {
    let Some(placement) = native_window_placement(app, preference) else {
        return Ok(());
    };
    window
        .set_position(Position::Physical(PhysicalPosition::new(
            placement.physical_x,
            placement.physical_y,
        )))
        .map_err(|error| error.to_string())?;
    window
        .set_size(Size::Physical(PhysicalSize::new(
            placement.physical_width,
            placement.physical_height,
        )))
        .map_err(|error| error.to_string())?;
    Ok(())
}

#[derive(Debug, Clone)]
struct NativeWindowPlacement {
    physical_x: i32,
    physical_y: i32,
    physical_width: u32,
    physical_height: u32,
    logical_x: f64,
    logical_y: f64,
    logical_width: f64,
    logical_height: f64,
}

fn native_window_placement(
    app: &AppHandle,
    preference: Option<&str>,
) -> Option<NativeWindowPlacement> {
    let monitors = app.available_monitors().ok()?;
    if monitors.is_empty() {
        return None;
    }
    let index = display_preference_index(preference)
        .filter(|index| *index < monitors.len())
        .unwrap_or_else(|| if monitors.len() > 1 { 1 } else { 0 });
    let monitor = &monitors[index];
    let work_area = monitor.work_area();
    let scale_factor = monitor.scale_factor().max(0.01);
    Some(NativeWindowPlacement {
        physical_x: work_area.position.x,
        physical_y: work_area.position.y,
        physical_width: work_area.size.width.max(1),
        physical_height: work_area.size.height.max(1),
        logical_x: work_area.position.x as f64 / scale_factor,
        logical_y: work_area.position.y as f64 / scale_factor,
        logical_width: work_area.size.width as f64 / scale_factor,
        logical_height: work_area.size.height as f64 / scale_factor,
    })
}

fn display_preference_index(preference: Option<&str>) -> Option<usize> {
    let preference = preference?;
    let rest = preference.strip_prefix("display:")?;
    let index = rest.split(':').next()?.parse::<usize>().ok()?;
    Some(index)
}

fn resolve_output_source(
    app: &AppHandle,
    registry: &MediaRegistry,
    payload: &NativeOutputPayload,
) -> Result<Option<NativeOutputSource>, String> {
    if payload.output_mode.as_deref() != Some("static") {
        return Ok(None);
    }
    if payload.params.source_mode.as_deref() != Some("static") {
        return Ok(None);
    }
    if payload.params.media_type.as_deref() == Some("camera") {
        return Ok(None);
    }

    let media_url = payload
        .params
        .media_url
        .as_deref()
        .unwrap_or_default()
        .trim();
    if media_url.is_empty() || media_url.starts_with("blob:") || media_url.starts_with("camera:") {
        return Ok(None);
    }

    let (path, source_key) = if let Some(source_id) = payload.native_source_id.as_deref() {
        let path = registry.path_for(source_id)?;
        (path, format!("registered:{source_id}"))
    } else if is_safe_bundled_media_path(media_url) {
        let path = resolve_bundled_media_path(app, media_url)
            .ok_or_else(|| format!("bundled media is unavailable: {media_url}"))?;
        (path, format!("bundled:{media_url}"))
    } else {
        return Ok(None);
    };

    let media_type = payload
        .params
        .media_type
        .clone()
        .unwrap_or_else(|| media_type_for_path(&path).to_string());
    let start_seconds = payload.media_state.as_ref().and_then(|state| {
        if state.ended.unwrap_or(false) {
            return None;
        }
        state
            .current_time
            .filter(|value| value.is_finite() && *value > 0.0)
    });
    let captured_at_unix_ms = payload
        .media_state
        .as_ref()
        .filter(|state| !state.paused.unwrap_or(false))
        .and_then(|state| state.captured_at_unix_ms)
        .filter(|value| value.is_finite() && *value > 0.0);
    let playback_rate = payload
        .media_state
        .as_ref()
        .and_then(|state| state.playback_rate)
        .filter(|value| value.is_finite())
        .unwrap_or(1.0)
        .clamp(0.25, 4.0);

    Ok(Some(NativeOutputSource {
        path,
        source_key,
        media_type,
        start_seconds,
        captured_at_unix_ms,
        playback_rate,
    }))
}

fn resolve_native_camera_source(payload: &NativeOutputPayload) -> Option<NativeCameraSource> {
    if payload.output_mode.as_deref() != Some(NATIVE_CAMERA_SOURCE_KEY) {
        return None;
    }
    if payload.params.source_mode.as_deref() != Some("static") {
        return None;
    }
    if payload.params.media_type.as_deref() != Some("camera") {
        return None;
    }

    let labels = payload
        .params
        .camera_selected_device_labels
        .clone()
        .unwrap_or_default()
        .into_iter()
        .map(|label| label.trim().to_string())
        .filter(|label| !label.is_empty())
        .collect::<Vec<_>>();
    if labels.len() > 1 {
        return None;
    }

    let device_label = labels
        .first()
        .cloned()
        .or_else(|| payload.params.camera_device_label.clone())
        .map(|label| label.trim().to_string())
        .filter(|label| !label.is_empty() && label != "Selected camera" && label != "Camera 1");

    let capture_fps = f64_param(payload.params.camera_fps, 30.0).clamp(1.0, 60.0);
    let requested = parse_camera_resolution(payload.params.camera_resolution.as_deref());
    let capture_width = requested
        .map(|(width, _)| width)
        .or_else(|| u32_param_option(payload.params.camera_capture_width));
    let capture_height = requested
        .map(|(_, height)| height)
        .or_else(|| u32_param_option(payload.params.camera_capture_height));
    let (output_width, output_height) = camera_output_dimensions(capture_width, capture_height);
    let source_key = format!(
        "native-camera:{}:{}x{}:{:.3}",
        device_label.as_deref().unwrap_or("0"),
        output_width,
        output_height,
        capture_fps
    );

    Some(NativeCameraSource {
        source_key,
        device_label,
        capture_width,
        capture_height,
        output_width,
        output_height,
        capture_fps,
    })
}

fn parse_camera_resolution(value: Option<&str>) -> Option<(u32, u32)> {
    let value = value?;
    let (width, height) = value.split_once('x')?;
    let width = width.parse::<u32>().ok()?.max(1);
    let height = height.parse::<u32>().ok()?.max(1);
    Some((width, height))
}

fn camera_output_dimensions(width: Option<u32>, height: Option<u32>) -> (u32, u32) {
    let width = width.unwrap_or(1280).max(1);
    let height = height.unwrap_or(720).max(1);
    let max_dimension = width.max(height);
    if max_dimension <= MAX_SAMPLE_DIMENSION {
        return (width, height);
    }
    let scale = MAX_SAMPLE_DIMENSION as f64 / max_dimension as f64;
    (
        ((width as f64 * scale).round() as u32).max(1),
        ((height as f64 * scale).round() as u32).max(1),
    )
}

fn media_type_for_path(path: &Path) -> &'static str {
    match path
        .extension()
        .and_then(|extension| extension.to_str())
        .unwrap_or_default()
        .to_lowercase()
        .as_str()
    {
        "jpg" | "jpeg" | "png" | "gif" | "svg" => "image",
        _ => "video",
    }
}

impl NativeRenderParams {
    fn from_payload(payload: &NativeOutputPayload) -> Self {
        let params = &payload.params;
        let is_camera = payload.output_mode.as_deref() == Some(NATIVE_CAMERA_SOURCE_KEY)
            || params.media_type.as_deref() == Some("camera");
        let palette_colors: Vec<_> = params.palette_colors.clone().unwrap_or_default()
            .into_iter().take(palette::CONTRACT.max_colors).collect();
        let mut palette_luminance_order: Vec<_> = (0..palette_colors.len()).collect();
        palette_luminance_order.sort_by(|a, b| native_palette_luma(palette_colors[*a])
            .total_cmp(&native_palette_luma(palette_colors[*b])).then_with(|| a.cmp(b)));
        let mut out = Self {
            spatial: spatial::Params::from_input(&params.spatial),
            loop_media: params.loop_.unwrap_or(true),
            pause_media: payload.media_state.as_ref().is_some_and(|state| state.paused == Some(true)),
            cols: u32_param(params.cols, 480).clamp(1, 4096),
            rows: u32_param(params.rows, 0).min(4096),
            auto_rows: params.auto_rows.unwrap_or(true),
            fps: f64_param(params.fps, 24.0).clamp(1.0, 120.0),
            saturation_boost: f64_param(params.saturation_boost, 1.4).clamp(0.0, 8.0),
            contrast_boost: f64_param(params.contrast_boost, 1.0).clamp(0.0, 8.0),
            brightness: f64_param(params.brightness, 1.0).clamp(0.0, 8.0),
            bright_output: params.bright_output.unwrap_or(false),
            gamma: f64_param(params.gamma, 1.0).clamp(0.01, 8.0),
            bg_blend: f64_param(params.bg_blend, 0.0).clamp(0.0, 1.0),
            quantize_bits: u32_param(params.quantize_bits, 0).min(8),
            palette_id: params
                .palette_id
                .as_deref()
                .filter(|value| value.len() <= 64)
                .unwrap_or("none")
                .to_string(),
            palette_mapping: match params.palette_mapping.as_deref() {
                Some("luminance") => "luminance",
                _ => "nearest",
            }
            .to_string(),
            palette_colors,
            palette_luminance_order,
            palette_cycle_ranges: palette::validated_ranges(
                params.palette_cycle_ranges.as_deref().unwrap_or_default(),
                params.palette_colors.as_ref().map_or(0, |colors| colors.len()).min(palette::CONTRACT.max_colors)),
            palette_cycle_mode: match params.palette_cycle_mode.as_deref() {
                Some("classic") => "classic", Some("blend") => "blend", _ => "off"
            }.to_string(),
            palette_cycle_amount: f64_param(params.palette_cycle_amount, 1.0).clamp(0.0, 1.0),
            palette_cycle_transport: palette::Transport::synchronized(params.palette_cycle_transport.as_ref(), params.palette_cycle_clock_ms, palette::now_ms()),
            dither_mode: match params.dither_mode.as_deref() {
                Some("bayer2") => "bayer2",
                Some("bayer4") => "bayer4",
                Some("bayer8") => "bayer8",
                _ => "none",
            }
            .to_string(),
            dither_strength: f64_param(params.dither_strength, 0.45).clamp(0.0, 1.0),
            dither_scale: u32_param(params.dither_scale, 1).clamp(1, 8),
            dither_bias: f64_param(params.dither_bias, 0.0).clamp(-1.0, 1.0),
            dither_invert: params.dither_invert.unwrap_or(false),
            jitter_amount: f64_param(params.jitter_amount, 0.0).clamp(0.0, 8.0),
            jitter_speed: f64_param(params.jitter_speed, 1.0).clamp(0.0, 16.0),
            sample_x: f64_param(params.sample_x, 0.5).clamp(0.0, 1.0),
            sample_y: f64_param(params.sample_y, 0.5).clamp(0.0, 1.0),
            cell_width: u32_param(params.cell_width, 2).clamp(1, 128),
            cell_height: u32_param(params.cell_height, 3).clamp(1, 128),
            aspect_correction: f64_param(params.aspect_correction, 1.0).clamp(0.1, 8.0),
            mirror_x: params
                .mirror_x
                .or(if is_camera {
                    params.camera_mirror
                } else {
                    None
                })
                .unwrap_or(false),
            pixel: params.pixel.unwrap_or(false),
            solid_mode: params.solid_mode.unwrap_or(false),
            glyph_mode: params.glyph_mode.unwrap_or(true),
            charset: match params.charset.as_deref() {
                Some("asciline") => "asciline",
                Some("classic-camera") => "classic-camera",
                Some("blocks") => "blocks",
                _ => "point-click",
            }
            .to_string(),
            charset_ramp: sanitize_native_charset_ramp(params.charset_ramp.as_deref()),
            glyph_depth: u32_param(params.glyph_depth, 96).clamp(1, 96),
            glyph_offset: u32_param(params.glyph_offset, 0).min(95),
            glyph_reverse: params.glyph_reverse.unwrap_or(false),
            glyph_color_mode: match params.glyph_color_mode.as_deref() {
                Some("fixed") => "fixed",
                Some("palette") => "palette",
                _ => "source",
            }
            .to_string(),
            glyph_color: parse_hex_rgb(params.glyph_color.as_deref(), [255, 255, 255]),
            background_color: parse_hex_rgb(params.background_color.as_deref(), [3, 4, 5]),
            atlas_style: match params.atlas_style.as_deref() {
                Some("neutral") | None => "neutral",
                _ => "neutral",
            }
            .to_string(),
            font_family: params
                .font_family
                .clone()
                .unwrap_or_else(|| "Courier New".to_string()),
            min_glyph_intensity: f64_param(params.min_glyph_intensity, 180.0)
                .clamp(0.0, 255.0)
                .round() as u8,
            native_wtf_active: params.native_wtf_active.unwrap_or(false),
            wtf_visibility_guard: params.wtf_visibility_guard.unwrap_or(false),
            audio_reactive_active: params.audio_reactive_active.unwrap_or(false),
            audio_reactive_source: params.audio_reactive_source.clone().unwrap_or_default(),
            audio_reactive_preset: params
                .audio_reactive_preset
                .clone()
                .unwrap_or_else(|| "pulse-reactor".to_string()),
            audio_reactive_sensitivity: f64_param(params.audio_reactive_sensitivity, 9.0)
                .clamp(0.0, 12.0),
            audio_reactive_beat_amount: f64_param(params.audio_reactive_beat_amount, 2.05)
                .clamp(0.0, 3.0),
            audio_reactive_bass_amount: f64_param(params.audio_reactive_bass_amount, 1.48)
                .clamp(0.0, 3.0),
            audio_reactive_mid_amount: f64_param(params.audio_reactive_mid_amount, 1.34)
                .clamp(0.0, 3.0),
            audio_reactive_treble_amount: f64_param(params.audio_reactive_treble_amount, 1.38)
                .clamp(0.0, 3.0),
            audio_reactive_flux_amount: f64_param(params.audio_reactive_flux_amount, 1.52)
                .clamp(0.0, 3.0),
            audio_reactive_presence_amount: f64_param(params.audio_reactive_presence_amount, 1.28)
                .clamp(0.0, 3.0),
            audio_reactive_density_dampening: f64_param(
                params.audio_reactive_density_dampening,
                0.14,
            )
            .clamp(0.0, 1.0),
            audio_reactive_noise_floor: f64_param(params.audio_reactive_noise_floor, 0.005)
                .clamp(0.0, 0.18),
        };
        if out.wtf_visibility_guard { protect_wtf_visibility(&mut out); }
        out
    }
}

fn protect_wtf_visibility(params: &mut NativeRenderParams) {
    static LIMITS: OnceLock<std::collections::HashMap<String, [f64; 2]>> = OnceLock::new();
    let limits = LIMITS.get_or_init(|| serde_json::from_str(include_str!(
        "../../renderers/shared/wtf-visual-limits.json"
    )).expect("valid shared WTF visibility limits"));
    let bound = |key: &str, value: f64| { let [min, max] = limits[key]; value.clamp(min, max) };
    params.contrast_boost = bound("contrastBoost", params.contrast_boost);
    params.brightness = bound("brightness", params.brightness);
    params.gamma = bound("gamma", params.gamma);
    params.bg_blend = bound("bgBlend", params.bg_blend);
    params.quantize_bits = bound("quantizeBits", params.quantize_bits as f64) as u32;
}

fn f64_param(value: Option<f64>, fallback: f64) -> f64 {
    value.filter(|value| value.is_finite()).unwrap_or(fallback)
}

fn u32_param(value: Option<f64>, fallback: u32) -> u32 {
    f64_param(value, fallback as f64).round().max(0.0) as u32
}

fn parse_hex_rgb(value: Option<&str>, fallback: [u8; 3]) -> [u8; 3] {
    let Some(hex) = value.and_then(|value| value.strip_prefix('#')) else {
        return fallback;
    };
    if hex.len() != 6 || !hex.bytes().all(|byte| byte.is_ascii_hexdigit()) {
        return fallback;
    }
    let parse = |start| u8::from_str_radix(&hex[start..start + 2], 16).ok();
    match (parse(0), parse(2), parse(4)) {
        (Some(r), Some(g), Some(b)) => [r, g, b],
        _ => fallback,
    }
}

fn u32_param_option(value: Option<f64>) -> Option<u32> {
    value
        .filter(|value| value.is_finite() && *value > 0.0)
        .map(|value| value.round() as u32)
}

#[cfg(target_os = "macos")]
fn spawn_render_producer_thread(
    app: AppHandle,
    source: NativeOutputSource,
    params: Arc<Mutex<NativeRenderParams>>,
    stop: Arc<AtomicBool>,
    frame_slot: Arc<NativeRenderFrameSlot>,
) {
    std::thread::spawn(move || {
        let report_app = app.clone();
        if let Err(error) = run_render_producer_loop(app, source, params, stop.clone(), frame_slot)
        {
            eprintln!("[NativeOutputProducer] {error}");
            if !stop.load(Ordering::Relaxed) {
                capture_native_output_failure(&report_app, "media-producer", &error);
            }
            stop.store(true, Ordering::Relaxed);
        }
    });
}

#[cfg(target_os = "macos")]
fn run_render_producer_loop(
    app: AppHandle,
    source: NativeOutputSource,
    params: Arc<Mutex<NativeRenderParams>>,
    stop: Arc<AtomicBool>,
    frame_slot: Arc<NativeRenderFrameSlot>,
) -> Result<(), String> {
    let binaries = media_binaries_for_app(&app);
    let static_image = if source.media_type == "image" {
        Some(decode_static_image_frame(&source.path)?)
    } else {
        None
    };
    let (sample_width, sample_height) = if let Some(frame) = static_image.as_ref() {
        (frame.width, frame.height)
    } else {
        let probe = probe_video(&binaries, &source.path).map_err(|error| error.to_string())?;
        sample_dimensions(&probe)
    };
    let source_fps = if source.media_type == "image" {
        DEFAULT_NATIVE_SOURCE_FPS
    } else {
        let probe = probe_video(&binaries, &source.path).map_err(|error| error.to_string())?;
        native_video_source_fps(&probe, &params_snapshot(&params))
    };
    let mut reader = if source.media_type == "image" {
        None
    } else {
        Some(open_native_reader(
            &binaries,
            &source,
            sample_width,
            sample_height,
            source_fps,
        )?)
    };

    if let Some(frame) = static_image {
        frame_slot.set(frame)?;
        while !stop.load(Ordering::Relaxed) {
            std::thread::sleep(Duration::from_millis(100));
        }
        return Ok(());
    }

    let mut next_frame_at = Instant::now();
    while !stop.load(Ordering::Relaxed) {
        let current_params = params_snapshot(&params);
        let interval = Duration::from_secs_f64(1.0 / source_fps.max(1.0));
        let now = Instant::now();
        if now < next_frame_at {
            std::thread::sleep((next_frame_at - now).min(Duration::from_millis(4)));
            continue;
        }
        next_frame_at = now + interval;

        // Opening Pop Out while paused still needs the first frame at the seek point.
        if current_params.pause_media && frame_slot.version.load(Ordering::Acquire) > 0 {
            continue;
        }
        let Some(active_reader) = reader.as_mut() else {
            std::thread::sleep(Duration::from_millis(30));
            continue;
        };
        match active_reader
            .read_next_frame()
            .map_err(|error| error.to_string())?
        {
            Some(frame) => frame_slot.set(frame)?,
            None if current_params.loop_media => {
                let mut next_reader = open_native_reader(
                    &binaries,
                    &NativeOutputSource {
                        start_seconds: None,
                        captured_at_unix_ms: None,
                        ..source.clone()
                    },
                    sample_width,
                    sample_height,
                    source_fps,
                )?;
                if let Some(frame) = next_reader
                    .read_next_frame()
                    .map_err(|error| error.to_string())?
                {
                    frame_slot.set(frame)?;
                }
                *active_reader = next_reader;
            }
            None => {}
        }
    }

    Ok(())
}

#[cfg(not(target_os = "macos"))]
fn spawn_render_thread(
    app: AppHandle,
    window: Window,
    source: NativeOutputSource,
    params: Arc<Mutex<NativeRenderParams>>,
    transition: Arc<Mutex<Option<NativeRenderTransition>>>,
    stop: Arc<AtomicBool>,
) -> std::thread::JoinHandle<()> {
    std::thread::spawn(move || {
        let report_app = app.clone();
        if let Err(error) = run_render_loop(app, window, source, params, transition, stop.clone()) {
            eprintln!("[NativeOutput] {error}");
            if should_capture_native_output_failure(stop.load(Ordering::Relaxed), &error) {
                capture_native_output_failure(&report_app, "media-presenter", &error);
            }
            stop.store(true, Ordering::Relaxed);
        }
    })
}

#[cfg(not(target_os = "macos"))]
struct NativeSoftbufferPresenter {
    _context: softbuffer::Context<Window>,
    surface: softbuffer::Surface<Window, Window>,
    last_size: (u32, u32),
    transition_buffer: Vec<u32>,
}

#[cfg(not(target_os = "macos"))]
impl NativeSoftbufferPresenter {
    fn new(window: &Window) -> Result<Self, String> {
        let (context, surface) = create_softbuffer_surface(window)?;
        Ok(Self {
            _context: context,
            surface,
            last_size: (0, 0),
            transition_buffer: Vec::new(),
        })
    }

    fn render_frame(
        &mut self,
        window: &Window,
        frame: &DecodedRgbFrame,
        params: &NativeRenderParams,
        frame_index: usize,
        crossfade: Option<(&NativeRenderParams, f64)>,
    ) -> Result<(), String> {
        if params.spatial.enabled() {
            return Err("Spatial output needs an accelerated native presenter. Select Canvas to use the preview mirror fallback.".into());
        }
        let size = window
            .inner_size()
            .unwrap_or_else(|_| PhysicalSize::new(DEFAULT_OUTPUT_WIDTH, DEFAULT_OUTPUT_HEIGHT));
        let width = size.width.max(1);
        let height = size.height.max(1);
        if self.last_size != (width, height) {
            self.surface
                .resize(nonzero(width), nonzero(height))
                .map_err(|error| error.to_string())?;
            self.last_size = (width, height);
        }

        let mut buffer = self
            .surface
            .buffer_mut()
            .map_err(|error| error.to_string())?;
        render_native_frame_to_buffer(frame, params, &mut buffer, width, height, frame_index);
        if let Some((from, mix)) = crossfade {
            self.transition_buffer
                .resize(width as usize * height as usize, rgb_u32(3, 4, 5));
            render_native_frame_to_buffer(
                frame,
                from,
                &mut self.transition_buffer,
                width,
                height,
                frame_index,
            );
            blend_native_buffers(&self.transition_buffer, &mut buffer, mix);
        }
        buffer.present().map_err(|error| error.to_string())
    }
}

#[cfg(not(target_os = "macos"))]
fn run_render_loop(
    app: AppHandle,
    window: Window,
    source: NativeOutputSource,
    params: Arc<Mutex<NativeRenderParams>>,
    transition: Arc<Mutex<Option<NativeRenderTransition>>>,
    stop: Arc<AtomicBool>,
) -> Result<(), String> {
    let binaries = media_binaries_for_app(&app);
    let static_image = if source.media_type == "image" {
        Some(decode_static_image_frame(&source.path)?)
    } else {
        None
    };
    let probe = if static_image.is_none() {
        Some(probe_video(&binaries, &source.path).map_err(|error| error.to_string())?)
    } else { None };
    let (sample_width, sample_height) = if let Some(frame) = static_image.as_ref() {
        (frame.width, frame.height)
    } else { sample_dimensions(probe.as_ref().expect("video probe")) };
    let source_fps = probe.as_ref().map_or(DEFAULT_NATIVE_SOURCE_FPS, |probe|
        native_video_source_fps(probe, &params_snapshot(&params)));
    let mut reader = if source.media_type == "image" {
        None
    } else {
        Some(open_native_reader(
            &binaries,
            &source,
            sample_width,
            sample_height,
            source_fps,
        )?)
    };

    let mut gpu_presenter = match gpu::NativeGpuPresenter::new(&window) {
        Ok(presenter) => Some(presenter),
        Err(error) => {
            eprintln!("[NativeOutputGpu] unavailable, using softbuffer: {error}");
            None
        }
    };
    let mut softbuffer_presenter = None;
    let mut last_frame = static_image;
    let mut frame_index = 0usize;
    let mut next_frame_at = Instant::now();

    while !stop.load(Ordering::Relaxed) {
        let current_sample = render_sample(&params, &transition);
        let current_params = current_sample.params;
        let interval = Duration::from_secs_f64(1.0 / source_fps.max(1.0));
        let now = Instant::now();
        if now < next_frame_at {
            std::thread::sleep((next_frame_at - now).min(Duration::from_millis(8)));
            continue;
        }
        next_frame_at = now + interval;

        if let Some(reader) = reader.as_mut().filter(|_| !current_params.pause_media || last_frame.is_none()) {
            match reader
                .read_next_frame()
                .map_err(|error| error.to_string())?
            {
                Some(frame) => last_frame = Some(frame),
                None if current_params.loop_media => {
                    let mut next_reader = open_native_reader(
                        &binaries,
                        &NativeOutputSource {
                            start_seconds: None,
                            captured_at_unix_ms: None,
                            ..source.clone()
                        },
                        sample_width,
                        sample_height,
                        source_fps,
                    )?;
                    last_frame = next_reader
                        .read_next_frame()
                        .map_err(|error| error.to_string())?;
                    *reader = next_reader;
                }
                None => {}
            }
        }

        let Some(frame) = last_frame.as_ref() else {
            std::thread::sleep(Duration::from_millis(30));
            continue;
        };

        if let Some(presenter) = gpu_presenter.as_mut() {
            match presenter.render_frame(
                &window,
                frame,
                &current_params,
                frame_index,
                current_sample.crossfade.as_ref().map(|(from, mix)| (from, *mix)),
            ) {
                Ok(()) => {
                    invalidate_native_output_view(&window);
                    frame_index = frame_index.wrapping_add(1);
                    continue;
                }
                Err(error) => {
                    eprintln!(
                        "[NativeOutputGpu] frame failed, falling back to softbuffer: {error}"
                    );
                    gpu_presenter = None;
                }
            }
        }

        if softbuffer_presenter.is_none() {
            softbuffer_presenter = Some(NativeSoftbufferPresenter::new(&window)?);
        }
        softbuffer_presenter
            .as_mut()
            .expect("softbuffer presenter initialized")
            .render_frame(
                &window,
                frame,
                &current_params,
                frame_index,
                current_sample.crossfade.as_ref().map(|(from, mix)| (from, *mix)),
            )?;
        invalidate_native_output_view(&window);
        frame_index = frame_index.wrapping_add(1);
    }

    Ok(())
}

fn decode_static_image_frame(path: &Path) -> Result<DecodedRgbFrame, String> {
    if path
        .extension()
        .and_then(|extension| extension.to_str())
        .map(|extension| extension.eq_ignore_ascii_case("svg"))
        .unwrap_or(false)
    {
        return decode_svg_frame(path);
    }

    let mut rgb = image::open(path)
        .map_err(|error| format!("native output image decode failed: {error}"))?
        .to_rgba8();
    let (mut width, mut height) = rgb.dimensions();
    if width == 0 || height == 0 {
        return Err("native output image has empty dimensions".to_string());
    }

    let (target_width, target_height) = static_image_output_dimensions(width, height);
    if (target_width, target_height) != (width, height) {
        rgb = image::imageops::resize(
            &rgb,
            target_width,
            target_height,
            image::imageops::FilterType::Triangle,
        );
        width = target_width;
        height = target_height;
    }

    Ok(DecodedRgbFrame::from_rgba(0, width, height, &rgb.into_raw()))
}

fn decode_svg_frame(path: &Path) -> Result<DecodedRgbFrame, String> {
    let bytes =
        fs::read(path).map_err(|error| format!("native output SVG read failed: {error}"))?;
    let mut options = resvg::usvg::Options {
        resources_dir: path
            .canonicalize()
            .ok()
            .and_then(|path| path.parent().map(Path::to_path_buf)),
        ..resvg::usvg::Options::default()
    };
    options.fontdb_mut().load_system_fonts();

    let tree = resvg::usvg::Tree::from_data(&bytes, &options)
        .map_err(|error| format!("native output SVG parse failed: {error}"))?;
    let source_size = tree.size().to_int_size();
    let source_width = source_size.width();
    let source_height = source_size.height();
    if source_width == 0 || source_height == 0 {
        return Err("native output SVG has empty dimensions".to_string());
    }

    let (width, height) = static_image_output_dimensions(source_width, source_height);
    let mut pixmap = resvg::tiny_skia::Pixmap::new(width, height)
        .ok_or_else(|| "native output SVG pixmap allocation failed".to_string())?;
    let transform = resvg::tiny_skia::Transform::from_scale(
        width as f32 / source_width as f32,
        height as f32 / source_height as f32,
    );
    resvg::render(&tree, transform, &mut pixmap.as_mut());

    let mut rgba = pixmap.data().to_vec();
    crate::video_io::frame::unpremultiply(&mut rgba);
    Ok(DecodedRgbFrame::from_rgba(0, width, height, &rgba))
}

fn static_image_output_dimensions(width: u32, height: u32) -> (u32, u32) {
    let max_dimension = width.max(height);
    if max_dimension <= MAX_SAMPLE_DIMENSION {
        return (width, height);
    }
    let scale = MAX_SAMPLE_DIMENSION as f64 / max_dimension as f64;
    (
        ((width as f64 * scale).round() as u32).max(1),
        ((height as f64 * scale).round() as u32).max(1),
    )
}

#[cfg(target_os = "macos")]
fn spawn_camera_frame_producer_thread(
    app: AppHandle,
    source: NativeCameraSource,
    params: Arc<Mutex<NativeRenderParams>>,
    stop: Arc<AtomicBool>,
    frame_slot: Arc<NativeRenderFrameSlot>,
) {
    std::thread::spawn(move || {
        let report_app = app.clone();
        if let Err(error) =
            run_camera_frame_producer_loop(app, source, params, stop.clone(), frame_slot)
        {
            eprintln!("[NativeOutputCameraProducer] {error}");
            if !stop.load(Ordering::Relaxed) {
                capture_native_output_failure(&report_app, "camera-producer", &error);
            }
            stop.store(true, Ordering::Relaxed);
        }
    });
}

#[cfg(target_os = "macos")]
fn run_camera_frame_producer_loop(
    app: AppHandle,
    source: NativeCameraSource,
    _params: Arc<Mutex<NativeRenderParams>>,
    stop: Arc<AtomicBool>,
    frame_slot: Arc<NativeRenderFrameSlot>,
) -> Result<(), String> {
    let binaries = media_binaries_for_app(&app);
    let source_fps = native_camera_source_fps(&source);
    let mut reader = open_camera_frame_reader(&binaries, &source, source_fps)?;
    let mut next_frame_at = Instant::now();

    while !stop.load(Ordering::Relaxed) {
        let interval = Duration::from_secs_f64(1.0 / source_fps.max(1.0));
        let now = Instant::now();
        if now < next_frame_at {
            std::thread::sleep((next_frame_at - now).min(Duration::from_millis(4)));
            continue;
        }
        next_frame_at = now + interval;

        match reader.read_frame()? {
            CameraFrameRead::Frame(frame) => frame_slot.set(frame)?,
            CameraFrameRead::Pending => {}
            CameraFrameRead::Ended => {
                reader = open_camera_frame_reader(&binaries, &source, source_fps)?;
            }
        };
    }

    Ok(())
}

#[cfg(not(target_os = "macos"))]
fn spawn_camera_render_thread(
    app: AppHandle,
    window: Window,
    source: NativeCameraSource,
    initial_frame: Arc<DecodedRgbFrame>,
    params: Arc<Mutex<NativeRenderParams>>,
    transition: Arc<Mutex<Option<NativeRenderTransition>>>,
    stop: Arc<AtomicBool>,
    preview_slot: Arc<NativeCameraPreviewFrameSlot>,
    #[cfg(target_os = "windows")] capture: WindowsCameraCapture,
) -> std::thread::JoinHandle<()> {
    std::thread::spawn(move || {
        let report_app = app.clone();
        if let Err(error) = run_camera_render_loop(
            app,
            window,
            source,
            initial_frame,
            params,
            transition,
            stop.clone(),
            preview_slot,
            #[cfg(target_os = "windows")]
            capture,
        ) {
            eprintln!("[NativeOutputCamera] {error}");
            if should_capture_native_output_failure(stop.load(Ordering::Relaxed), &error) {
                capture_native_output_failure(&report_app, "camera-presenter", &error);
            }
            stop.store(true, Ordering::Relaxed);
        }
    })
}

#[cfg(not(target_os = "macos"))]
fn run_camera_render_loop(
    app: AppHandle,
    window: Window,
    source: NativeCameraSource,
    initial_frame: Arc<DecodedRgbFrame>,
    params: Arc<Mutex<NativeRenderParams>>,
    transition: Arc<Mutex<Option<NativeRenderTransition>>>,
    stop: Arc<AtomicBool>,
    preview_slot: Arc<NativeCameraPreviewFrameSlot>,
    #[cfg(target_os = "windows")] _capture: WindowsCameraCapture,
) -> Result<(), String> {
    #[cfg(not(target_os = "windows"))]
    let binaries = media_binaries_for_app(&app);
    #[cfg(target_os = "windows")]
    let _ = app;
    let source_fps = native_camera_source_fps(&source);
    // Platform camera handles must be created, used, and dropped on this
    // worker. In particular, Windows Media Foundation interfaces are tied to
    // the COM apartment that initialized them and are intentionally not Send.
    #[cfg(not(target_os = "windows"))]
    let mut reader = open_camera_frame_reader(&binaries, &source, source_fps)?;
    let mut gpu_presenter = match gpu::NativeGpuPresenter::new(&window) {
        Ok(presenter) => Some(presenter),
        Err(error) => {
            eprintln!("[NativeOutputCameraGpu] unavailable, using softbuffer: {error}");
            None
        }
    };
    let mut softbuffer_presenter = None;
    let mut last_frame = Some(initial_frame);
    let mut frame_index = 0usize;
    let mut next_frame_at = Instant::now();

    while !stop.load(Ordering::Relaxed) {
        let current_sample = render_sample(&params, &transition);
        let current_params = current_sample.params;
        let interval = Duration::from_secs_f64(1.0 / source_fps.max(1.0));
        let now = Instant::now();
        if now < next_frame_at {
            std::thread::sleep((next_frame_at - now).min(Duration::from_millis(8)));
            continue;
        }
        next_frame_at = now + interval;

        #[cfg(target_os = "windows")]
        if let Some((_, frame)) = preview_slot.latest_after(0) { last_frame = Some(frame); }
        #[cfg(not(target_os = "windows"))]
        match reader.read_frame()? {
            CameraFrameRead::Frame(frame) => {
                let frame = Arc::new(frame);
                preview_slot.set(frame.clone())?;
                last_frame = Some(frame);
            }
            CameraFrameRead::Pending => {}
            CameraFrameRead::Ended => {
                reader = open_camera_frame_reader(&binaries, &source, source_fps)?;
            }
        };
        let Some(frame) = last_frame.as_ref() else {
            std::thread::sleep(Duration::from_millis(16));
            continue;
        };

        if let Some(presenter) = gpu_presenter.as_mut() {
            match presenter.render_frame(
                &window,
                frame.as_ref(),
                &current_params,
                frame_index,
                current_sample.crossfade.as_ref().map(|(from, mix)| (from, *mix)),
            ) {
                Ok(()) => {
                    invalidate_native_output_view(&window);
                    frame_index = frame_index.wrapping_add(1);
                    continue;
                }
                Err(error) => {
                    eprintln!(
                        "[NativeOutputCameraGpu] frame failed, falling back to softbuffer: {error}"
                    );
                    gpu_presenter = None;
                }
            }
        }

        if softbuffer_presenter.is_none() {
            softbuffer_presenter = Some(NativeSoftbufferPresenter::new(&window)?);
        }
        softbuffer_presenter
            .as_mut()
            .expect("softbuffer presenter initialized")
            .render_frame(
                &window,
                frame.as_ref(),
                &current_params,
                frame_index,
                current_sample.crossfade.as_ref().map(|(from, mix)| (from, *mix)),
            )?;
        invalidate_native_output_view(&window);
        frame_index = frame_index.wrapping_add(1);
    }

    Ok(())
}

fn spawn_mirror_render_thread(
    app: AppHandle,
    window: Window,
    slot: Arc<NativeMirrorFrameSlot>,
    stop: Arc<AtomicBool>,
) -> std::thread::JoinHandle<()> {
    std::thread::spawn(move || {
        if let Err(error) = run_mirror_render_loop(window, slot, stop.clone()) {
            eprintln!("[NativeOutputMirror] {error}");
            if should_capture_native_output_failure(stop.load(Ordering::Relaxed), &error) {
                capture_native_output_failure(&app, "mirror-presenter", &error);
            }
            stop.store(true, Ordering::Relaxed);
        }
    })
}

fn run_mirror_render_loop(
    window: Window,
    slot: Arc<NativeMirrorFrameSlot>,
    stop: Arc<AtomicBool>,
) -> Result<(), String> {
    let (context, mut surface) = create_softbuffer_surface(&window)?;
    let _context = context;
    let mut last_size = (0u32, 0u32);
    let mut last_version = 0u64;
    let mut last_frame: Option<NativeMirrorFrame> = None;

    while !stop.load(Ordering::Relaxed) {
        let size = window
            .inner_size()
            .unwrap_or_else(|_| PhysicalSize::new(DEFAULT_OUTPUT_WIDTH, DEFAULT_OUTPUT_HEIGHT));
        let width = size.width.max(1);
        let height = size.height.max(1);
        let size_changed = last_size != (width, height);
        let version = slot.version.load(Ordering::Acquire);

        if version == last_version && !size_changed {
            std::thread::sleep(Duration::from_millis(8));
            continue;
        }

        if version != last_version {
            last_frame = slot
                .frame
                .lock()
                .map_err(|_| "native mirror frame lock poisoned".to_string())?
                .clone();
            last_version = version;
        }

        if size_changed {
            surface
                .resize(nonzero(width), nonzero(height))
                .map_err(|error| error.to_string())?;
            last_size = (width, height);
        }

        let mut buffer = surface.buffer_mut().map_err(|error| error.to_string())?;
        if let Some(frame) = last_frame.as_ref() {
            render_native_mirror_frame_to_buffer(frame, &mut buffer, width, height);
        } else {
            buffer.fill(rgb_u32(3, 4, 5));
        }
        buffer.present().map_err(|error| error.to_string())?;
        invalidate_native_output_view(&window);
    }

    Ok(())
}

fn decode_mirror_frame(frame: NativeOutputFrame) -> Result<NativeMirrorFrame, String> {
    if frame.data_url.len() > MAX_MIRROR_DATA_URL_BYTES {
        return Err("native mirror frame is too large".to_string());
    }

    let (header, encoded) = frame
        .data_url
        .split_once(',')
        .ok_or_else(|| "native mirror frame must be a data URL".to_string())?;
    if !header.starts_with("data:image/") || !header.contains(";base64") {
        return Err("native mirror frame must be a base64 image data URL".to_string());
    }

    let bytes = general_purpose::STANDARD
        .decode(encoded.trim())
        .map_err(|error| format!("native mirror frame base64 decode failed: {error}"))?;
    let mut rgb = image::load_from_memory(&bytes)
        .map_err(|error| format!("native mirror frame image decode failed: {error}"))?
        .to_rgb8();
    let (mut width, mut height) = rgb.dimensions();
    if width == 0 || height == 0 {
        return Err("native mirror frame has empty dimensions".to_string());
    }

    let max_dimension_scale = MAX_MIRROR_DIMENSION as f64 / width.max(height) as f64;
    let max_pixel_scale =
        (MAX_MIRROR_PIXELS as f64 / (u64::from(width) * u64::from(height)) as f64).sqrt();
    let scale = max_dimension_scale.min(max_pixel_scale).min(1.0);
    if scale < 1.0 {
        width = ((width as f64 * scale).round() as u32).max(1);
        height = ((height as f64 * scale).round() as u32).max(1);
        rgb = image::imageops::resize(&rgb, width, height, image::imageops::FilterType::Triangle);
    }

    Ok(NativeMirrorFrame {
        width,
        height,
        data: rgb.into_raw(),
        smoothing: frame.smoothing.unwrap_or(true),
    })
}

fn decode_mirror_pixels(frame: NativeOutputPixels) -> Result<NativeMirrorFrame, String> {
    validate_mirror_dimensions(frame.width, frame.height)?;
    let expected_bytes = (frame.width as usize)
        .saturating_mul(frame.height as usize)
        .saturating_mul(4);
    if frame.rgba.len() < expected_bytes {
        return Err(format!(
            "native mirror pixel frame is short: expected {expected_bytes} bytes, got {}",
            frame.rgba.len()
        ));
    }

    let mut data = Vec::with_capacity((frame.width as usize) * (frame.height as usize) * 3);
    for px in frame.rgba[..expected_bytes].chunks_exact(4) {
        let alpha = px[3] as f64 / 255.0;
        if alpha >= 0.999 {
            data.extend_from_slice(&px[..3]);
        } else {
            data.push((px[0] as f64 * alpha + 3.0 * (1.0 - alpha)).round() as u8);
            data.push((px[1] as f64 * alpha + 4.0 * (1.0 - alpha)).round() as u8);
            data.push((px[2] as f64 * alpha + 5.0 * (1.0 - alpha)).round() as u8);
        }
    }

    Ok(NativeMirrorFrame {
        width: frame.width,
        height: frame.height,
        data,
        smoothing: frame.smoothing.unwrap_or(true),
    })
}

fn validate_mirror_dimensions(width: u32, height: u32) -> Result<(), String> {
    if width == 0 || height == 0 {
        return Err("native mirror frame has empty dimensions".to_string());
    }
    if width.max(height) > MAX_MIRROR_DIMENSION {
        return Err(format!(
            "native mirror frame exceeds max dimension {MAX_MIRROR_DIMENSION}: {width}x{height}"
        ));
    }
    if width.saturating_mul(height) > MAX_MIRROR_PIXELS {
        return Err(format!(
            "native mirror frame exceeds max pixel count {MAX_MIRROR_PIXELS}: {width}x{height}"
        ));
    }
    Ok(())
}

// Fit the logical canvas inside the display, matching the preview's object-fit.
fn fit_output(w: u32, h: u32, width: u32, height: u32) -> (f64, f64, f64) {
    let scale = (width as f64 / w.max(1) as f64).min(height as f64 / h.max(1) as f64);
    let x = (width as f64 - w as f64 * scale) * 0.5;
    let y = (height as f64 - h as f64 * scale) * 0.5;
    (scale, x, y)
}

fn render_native_mirror_frame_to_buffer(
    frame: &NativeMirrorFrame,
    buffer: &mut [u32],
    width: u32,
    height: u32,
) {
    let width_usize = width as usize;
    let height_usize = height as usize;
    if buffer.len() < width_usize.saturating_mul(height_usize) {
        return;
    }
    buffer.fill(rgb_u32(3, 4, 5));

    let (scale, offset_x, offset_y) = fit_output(frame.width, frame.height, width, height);
    let x_pad = offset_x.round() as usize;
    let y_pad = offset_y.round() as usize;
    for y in y_pad..height_usize - y_pad {
        let src_y = ((y as f64 + 0.5 - offset_y) / scale - 0.5).clamp(0.0, (frame.height - 1) as f64);
        let dst_row = y * width_usize;
        for x in x_pad..width_usize - x_pad {
            let src_x = ((x as f64 + 0.5 - offset_x) / scale - 0.5).clamp(0.0, (frame.width - 1) as f64);
            buffer[dst_row + x] = if frame.smoothing {
                sample_rgb_linear(frame, src_x, src_y)
            } else {
                sample_rgb_nearest(frame, src_x, src_y)
            };
        }
    }
}

fn sample_rgb_nearest(frame: &NativeMirrorFrame, x: f64, y: f64) -> u32 {
    let sx = x.round().clamp(0.0, (frame.width - 1) as f64) as u32;
    let sy = y.round().clamp(0.0, (frame.height - 1) as f64) as u32;
    let index = ((sy as usize * frame.width as usize + sx as usize) * 3)
        .min(frame.data.len().saturating_sub(3));
    rgb_u32(
        frame.data[index],
        frame.data[index + 1],
        frame.data[index + 2],
    )
}

fn sample_rgb_linear(frame: &NativeMirrorFrame, x: f64, y: f64) -> u32 {
    let x0 = x.floor().clamp(0.0, (frame.width - 1) as f64) as u32;
    let y0 = y.floor().clamp(0.0, (frame.height - 1) as f64) as u32;
    let x1 = (x0 + 1).min(frame.width - 1);
    let y1 = (y0 + 1).min(frame.height - 1);
    let tx = x - x0 as f64;
    let ty = y - y0 as f64;
    let c00 = rgb_at(frame, x0, y0);
    let c10 = rgb_at(frame, x1, y0);
    let c01 = rgb_at(frame, x0, y1);
    let c11 = rgb_at(frame, x1, y1);
    let r = bilerp(c00.0, c10.0, c01.0, c11.0, tx, ty);
    let g = bilerp(c00.1, c10.1, c01.1, c11.1, tx, ty);
    let b = bilerp(c00.2, c10.2, c01.2, c11.2, tx, ty);
    rgb_u32(r, g, b)
}

fn rgb_at(frame: &NativeMirrorFrame, x: u32, y: u32) -> (u8, u8, u8) {
    let index = ((y as usize * frame.width as usize + x as usize) * 3)
        .min(frame.data.len().saturating_sub(3));
    (
        frame.data[index],
        frame.data[index + 1],
        frame.data[index + 2],
    )
}

fn bilerp(c00: u8, c10: u8, c01: u8, c11: u8, tx: f64, ty: f64) -> u8 {
    let c00 = c00 as f64;
    let c10 = c10 as f64;
    let c01 = c01 as f64;
    let c11 = c11 as f64;
    let top = c00 + (c10 - c00) * tx;
    let bottom = c01 + (c11 - c01) * tx;
    (top + (bottom - top) * ty).round().clamp(0.0, 255.0) as u8
}

fn create_softbuffer_surface(
    window: &Window,
) -> Result<
    (
        softbuffer::Context<Window>,
        softbuffer::Surface<Window, Window>,
    ),
    String,
> {
    let (tx, rx) = mpsc::sync_channel(1);
    let window_for_main = window.clone();
    window
        .run_on_main_thread(move || {
            let result = (|| {
                let context = softbuffer::Context::new(window_for_main.clone())
                    .map_err(|error| error.to_string())?;
                let surface = softbuffer::Surface::new(&context, window_for_main)
                    .map_err(|error| error.to_string())?;
                Ok((context, surface))
            })();
            let _ = tx.send(result);
        })
        .map_err(|error| error.to_string())?;
    rx.recv_timeout(Duration::from_secs(3))
        .map_err(|error| format!("native output surface init timed out: {error}"))?
}

fn open_native_reader(
    binaries: &FfmpegBinaries,
    source: &NativeOutputSource,
    width: u32,
    height: u32,
    fps: f64,
) -> Result<FfmpegRgbFrameReader, String> {
    let decode =
        DecodeConfig::new(width, height, MAX_READER_FRAMES).map_err(|error| error.to_string())?;
    let start_seconds = compensated_source_start_seconds(source, unix_time_ms());
    let options = RgbReaderOptions {
        start_seconds,
        output_fps: Some(fps),
    };
    spawn_rgb_reader_with_options(binaries, &source.path, &decode, &options)
        .map_err(|error| error.to_string())
}

fn compensated_source_start_seconds(source: &NativeOutputSource, now_unix_ms: f64) -> Option<f64> {
    source.start_seconds.map(|start| {
        let elapsed = source
            .captured_at_unix_ms
            .map(|captured| ((now_unix_ms - captured) / 1000.0).max(0.0))
            .unwrap_or(0.0);
        (start + elapsed * source.playback_rate).max(0.0)
    })
}

fn open_camera_frame_reader(
    binaries: &FfmpegBinaries,
    source: &NativeCameraSource,
    output_fps: f64,
) -> Result<CameraFrameReader, String> {
    let native_error = match native_camera::NativeCameraFrameReader::start(source) {
        Ok(reader) => {
            eprintln!("[NativeOutputCamera] using native platform camera capture");
            return Ok(CameraFrameReader::Native(reader));
        }
        Err(error) => {
            eprintln!("[NativeOutputCamera] native capture unavailable, using FFmpeg: {error}");
            error
        }
    };

    let decode = DecodeConfig::new(source.output_width, source.output_height, MAX_READER_FRAMES)
        .map_err(|error| error.to_string())?;
    let options = CameraReaderOptions {
        device_label: source.device_label.clone(),
        capture_width: source.capture_width,
        capture_height: source.capture_height,
        capture_fps: Some(source.capture_fps),
        output_fps: None,
    };
    spawn_platform_camera_rgb_reader(binaries, &decode, &options)
        .map(CameraFrameReader::Ffmpeg)
        .map_err(|error| {
            format!(
                "Native camera: {native_error}; FFmpeg fallback at {output_fps:.3} fps: {error}"
            )
        })
}

#[cfg(not(any(target_os = "macos", target_os = "windows")))]
fn probe_camera_initial_frame(
    binaries: &FfmpegBinaries,
    source: &NativeCameraSource,
    output_fps: f64,
) -> Result<DecodedRgbFrame, String> {
    probe_camera_initial_frame_on_current_thread(binaries, source, output_fps)
}

#[cfg(not(any(target_os = "macos", target_os = "windows")))]
fn probe_camera_initial_frame_on_current_thread(
    binaries: &FfmpegBinaries,
    source: &NativeCameraSource,
    output_fps: f64,
) -> Result<DecodedRgbFrame, String> {
    let mut reader = open_camera_frame_reader(binaries, source, output_fps)?;
    let deadline = Instant::now() + Duration::from_secs(3);
    loop {
        match reader.read_frame()? {
            CameraFrameRead::Frame(frame) => return Ok(frame),
            CameraFrameRead::Pending if Instant::now() < deadline => {
                std::thread::sleep(Duration::from_millis(8));
            }
            CameraFrameRead::Pending => {
                return Err("camera opened but did not produce a frame within 3 seconds".to_string())
            }
            CameraFrameRead::Ended => {
                return Err("camera capture ended before producing a frame".to_string())
            }
        }
    }
}

fn params_snapshot(params: &Arc<Mutex<NativeRenderParams>>) -> NativeRenderParams {
    params
        .lock()
        .map(|params| params.clone())
        .unwrap_or_else(|_| {
            NativeRenderParams::from_payload(&NativeOutputPayload {
                output_mode: Some("static".to_string()),
                label: None,
                native_source_id: None,
                params: NativeOutputParams {
                    source_mode: Some("static".to_string()),
                    media_url: None,
                    media_type: None,
                    source_name: None,
                    loop_: Some(true),
                    cols: Some(480.0),
                    rows: Some(0.0),
                    auto_rows: Some(true),
                    fps: Some(24.0),
                    saturation_boost: Some(1.4),
                    contrast_boost: Some(1.2),
                    brightness: Some(1.0),
                    gamma: Some(1.0),
                    bg_blend: Some(0.3),
                    quantize_bits: Some(0.0),
                    jitter_amount: Some(0.6),
                    jitter_speed: Some(1.0),
                    sample_x: Some(0.5),
                    sample_y: Some(0.5),
                    smoothing: Some(true),
                    cell_width: Some(2.0),
                    cell_height: Some(3.0),
                    aspect_correction: Some(1.0),
                    mirror_x: Some(false),
                    pixel: Some(false),
                    solid_mode: Some(false),
                    glyph_mode: Some(true),
                    charset: Some("point-click".to_string()),
                    charset_ramp: None,
                    font_family: Some("Courier New".to_string()),
                    min_glyph_intensity: Some(180.0),
                    camera_device_label: None,
                    camera_selected_device_labels: None,
                    camera_resolution: None,
                    camera_capture_width: None,
                    camera_capture_height: None,
                    camera_fps: None,
                    camera_mirror: None,
                    native_wtf_active: Some(false),
                wtf_visibility_guard: None,
                    audio_reactive_active: Some(false),
                    audio_reactive_source: None,
                    audio_reactive_preset: None,
                    audio_reactive_sensitivity: None,
                    audio_reactive_beat_amount: None,
                    audio_reactive_bass_amount: None,
                    audio_reactive_mid_amount: None,
                    audio_reactive_treble_amount: None,
                    audio_reactive_flux_amount: None,
                    audio_reactive_presence_amount: None,
                    audio_reactive_density_dampening: None,
                    audio_reactive_noise_floor: None,
                    ..Default::default()
                },
                media_state: None,
                transition: None,
            })
        })
}

fn nonzero(value: u32) -> NonZeroU32 {
    NonZeroU32::new(value.max(1)).unwrap()
}

fn sample_dimensions(probe: &VideoProbe) -> (u32, u32) {
    let width = probe.width.max(1);
    let height = probe.height.max(1);
    let max_dimension = width.max(height);
    if max_dimension <= MAX_SAMPLE_DIMENSION {
        return (width, height);
    }
    let scale = MAX_SAMPLE_DIMENSION as f64 / max_dimension as f64;
    (
        ((width as f64 * scale).round() as u32).max(1),
        ((height as f64 * scale).round() as u32).max(1),
    )
}

#[cfg(any(not(target_os = "macos"), test))]
fn render_native_frame_to_buffer(
    frame: &DecodedRgbFrame,
    params: &NativeRenderParams,
    buffer: &mut [u32],
    width: u32,
    height: u32,
    frame_index: usize,
) {
    let width_usize = width as usize;
    let height_usize = height as usize;
    if buffer.len() < width_usize.saturating_mul(height_usize) {
        return;
    }
    let background = rgb_u32(
        params.background_color[0],
        params.background_color[1],
        params.background_color[2],
    );
    buffer.fill(background);

    let (cols, rows) = native_grid_dimensions(params, frame.width, frame.height);
    let cell_width = params.cell_width.max(1);
    let cell_height = params.cell_height.max(1);
    let render_width = cols.saturating_mul(cell_width).max(1);
    let render_height = rows.saturating_mul(cell_height).max(1);
    let (scale, offset_x, offset_y) = fit_output(render_width, render_height, width, height);

    let cell_colors = native_cell_colors(frame, params, cols, rows, frame_index);
    if cell_colors.is_empty() {
        return;
    }

    let x_spans = native_axis_spans(cols, cell_width, scale, offset_x, width_usize);
    let y_spans = native_axis_spans(rows, cell_height, scale, offset_y, height_usize);
    if x_spans.is_empty() || y_spans.is_empty() {
        return;
    }

    let cols_usize = cols as usize;
    let glyph_mode = native_render_uses_glyphs(params);
    let glyph_ramp = if glyph_mode {
        native_glyph_ramp_indices(params)
    } else {
        Vec::new()
    };

    for span_y in y_spans {
        let src_row = span_y.index * cols_usize;
        let span_height = span_y.end.saturating_sub(span_y.start).max(1);
        for y in span_y.start..span_y.end {
            let tile_y = (((y - span_y.start) as u32 * NATIVE_GLYPH_TILE_HEIGHT)
                / span_height as u32)
                .min(NATIVE_GLYPH_TILE_HEIGHT - 1);
            let dst_row = y * width_usize;
            let dst = &mut buffer[dst_row..dst_row + width_usize];
            for span_x in &x_spans {
                let packed = cell_colors[src_row + span_x.index];
                let color = packed & 0x00ff_ffff;
                let glyph_luma = if params.palette_cycle_mode != "off" && !params.palette_cycle_ranges.is_empty() {
                    f64::from(packed >> 24)
                } else { rgb_u32_luma(color) };
                if !glyph_mode {
                    dst[span_x.start..span_x.end].fill(color);
                    continue;
                }

                let glyph_index = native_glyph_index_for_luma(glyph_luma, &glyph_ramp);
                let span_width = span_x.end.saturating_sub(span_x.start).max(1);
                for x in span_x.start..span_x.end {
                    let tile_x = (((x - span_x.start) as u32 * NATIVE_GLYPH_TILE_WIDTH)
                        / span_width as u32)
                        .min(NATIVE_GLYPH_TILE_WIDTH - 1);
                    if native_glyph_alpha(glyph_index, tile_x, tile_y) {
                        dst[x] = if params.glyph_color_mode == "fixed" {
                            rgb_u32(params.glyph_color[0], params.glyph_color[1], params.glyph_color[2])
                        } else {
                            color
                        };
                    } else {
                        dst[x] = background;
                    }
                }
            }
        }
    }
}

#[cfg(any(not(target_os = "macos"), test))]
fn blend_native_buffers(from: &[u32], to: &mut [u32], mix: f64) {
    let mix = mix.clamp(0.0, 1.0);
    let inverse = 1.0 - mix;
    for (old, next) in from.iter().copied().zip(to.iter_mut()) {
        let old_r = ((old >> 16) & 255) as f64;
        let old_g = ((old >> 8) & 255) as f64;
        let old_b = (old & 255) as f64;
        let next_r = ((*next >> 16) & 255) as f64;
        let next_g = ((*next >> 8) & 255) as f64;
        let next_b = (*next & 255) as f64;
        *next = rgb_u32(
            (old_r * inverse + next_r * mix).round() as u8,
            (old_g * inverse + next_g * mix).round() as u8,
            (old_b * inverse + next_b * mix).round() as u8,
        );
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
#[cfg(any(not(target_os = "macos"), test))]
struct NativeAxisSpan {
    index: usize,
    start: usize,
    end: usize,
}

#[cfg(any(not(target_os = "macos"), test))]
fn native_axis_spans(
    cells: u32,
    cell_size: u32,
    scale: f64,
    offset: f64,
    limit: usize,
) -> Vec<NativeAxisSpan> {
    if cells == 0 || cell_size == 0 || !scale.is_finite() || scale <= 0.0 || limit == 0 {
        return Vec::new();
    }

    let limit_f = limit as f64;
    let mut spans = Vec::with_capacity(cells as usize);
    for index in 0..cells {
        let start_f = offset + (index.saturating_mul(cell_size)) as f64 * scale;
        let end_f = offset + ((index + 1).saturating_mul(cell_size)) as f64 * scale;
        let start = start_f.floor().clamp(0.0, limit_f) as usize;
        let end = end_f.ceil().clamp(0.0, limit_f) as usize;
        if end > start {
            spans.push(NativeAxisSpan {
                index: index as usize,
                start,
                end,
            });
        }
    }
    spans
}

fn native_grid_dimensions(
    params: &NativeRenderParams,
    source_width: u32,
    source_height: u32,
) -> (u32, u32) {
    let mut cols = params.cols.max(1);
    let mut rows = if !params.auto_rows && params.rows > 0 {
        params.rows
    } else {
        let ratio = source_width as f64 / source_height.max(1) as f64;
        let mut rows = cols as f64 / ratio * params.aspect_correction;
        if !params.pixel && !params.solid_mode {
            rows *= params.cell_width as f64 / params.cell_height as f64;
        }
        rows.round().max(1.0) as u32
    };

    let cells = cols as f64 * rows as f64;
    if cells > MAX_NATIVE_CELLS {
        let scale = (MAX_NATIVE_CELLS / cells).sqrt();
        cols = ((cols as f64 * scale).round() as u32).max(1);
        rows = ((rows as f64 * scale).round() as u32).max(1);
    }

    (cols, rows)
}

#[cfg(any(not(target_os = "macos"), test))]
fn native_cell_colors(
    frame: &DecodedRgbFrame,
    params: &NativeRenderParams,
    cols: u32,
    rows: u32,
    frame_index: usize,
) -> Vec<u32> {
    let width = frame.width.max(1);
    let height = frame.height.max(1);
    let source_cell_width = width as f64 / cols as f64;
    let source_cell_height = height as f64 / rows as f64;
    let time = frame_index as f64 / params.fps.max(1.0);
    let mut display = vec![0.0; palette::CONTRACT.max_colors * 4];
    palette::fill_display(&mut display, &params.palette_colors, &params.palette_cycle_ranges, &params.palette_cycle_mode, params.palette_cycle_amount, params.palette_cycle_transport.time_at(palette::now_ms()));
    let cycling = params.palette_cycle_mode != "off" && !params.palette_cycle_ranges.is_empty();
    let mut out = Vec::with_capacity(cols as usize * rows as usize);

    for row in 0..rows {
        for col in 0..cols {
            let seed_x = col as f64 + time * params.jitter_speed * 7.13;
            let seed_y = row as f64 + time * params.jitter_speed * 11.71;
            let jitter_x =
                (shader_hash(seed_x, seed_y) - 0.5) * source_cell_width * params.jitter_amount;
            let jitter_y = (shader_hash(seed_x + 37.0, seed_y + 91.0) - 0.5)
                * source_cell_height
                * params.jitter_amount;
            let mut sample_x = ((col as f64 + params.sample_x) * width as f64 / cols as f64
                + jitter_x)
                .trunc()
                .clamp(0.0, (width - 1) as f64) as u32;
            if params.mirror_x {
                sample_x = width - 1 - sample_x;
            }
            let sample_y = ((row as f64 + params.sample_y) * height as f64 / rows as f64 + jitter_y)
                .trunc()
                .clamp(0.0, (height - 1) as f64) as u32;
            let index = ((sample_y as usize * width as usize + sample_x as usize) * 3)
                .min(frame.data.len().saturating_sub(3));
            let (r, g, b, luma) = process_gpu_cell_sample_at(
                frame.data[index],
                frame.data[index + 1],
                frame.data[index + 2],
                params,
                col,
                row,
                if cycling { Some(&display) } else { None },
            );
            out.push(rgb_u32(r, g, b) | if cycling { (luma.round() as u32) << 24 } else { 0 });
        }
    }

    out
}

#[cfg(any(not(target_os = "macos"), test))]
fn process_gpu_cell_color(r: u8, g: u8, b: u8, params: &NativeRenderParams) -> (u8, u8, u8) {
    process_gpu_cell_color_at(r, g, b, params, 0, 0)
}

#[cfg(any(not(target_os = "macos"), test))]
fn process_gpu_cell_color_at(
    r: u8,
    g: u8,
    b: u8,
    params: &NativeRenderParams,
    x: u32,
    y: u32,
) -> (u8, u8, u8) {
    let (r, g, b, _) = process_gpu_cell_sample_at(r, g, b, params, x, y, None);
    (r, g, b)
}

#[cfg(any(not(target_os = "macos"), test))]
fn brighten_rgb(color: [f64; 3]) -> [f64; 3] {
    let [r, g, b] = color;
    let luma = r * 0.2126 + g * 0.7152 + b * 0.0722;
    if luma <= 0.0 { return color; }
    let lifted = luma.powf(0.22);
    let gain = lifted / luma;
    let peak = r.max(g).max(b) * gain;
    let chroma = if peak > 1.0 { (1.0 - lifted) / (peak - lifted) } else { 1.0 };
    color.map(|v| lifted + (v * gain - lifted) * chroma)
}

#[cfg(any(not(target_os = "macos"), test))]
fn process_gpu_cell_sample_at(r: u8, g: u8, b: u8, params: &NativeRenderParams, x: u32, y: u32, display: Option<&[f32]>) -> (u8, u8, u8, f64) {
    let mut rr = r as f64 / 255.0;
    let mut gg = g as f64 / 255.0;
    let mut bb = b as f64 / 255.0;
    let avg = (rr + gg + bb) / 3.0;
    rr = clamp01(avg + (rr - avg) * params.saturation_boost);
    gg = clamp01(avg + (gg - avg) * params.saturation_boost);
    bb = clamp01(avg + (bb - avg) * params.saturation_boost);
    if params.bright_output && params.palette_colors.is_empty() {
        [rr, gg, bb] = brighten_rgb([rr, gg, bb]);
    }
    rr = clamp01((rr - 0.5) * params.contrast_boost + 0.5);
    gg = clamp01((gg - 0.5) * params.contrast_boost + 0.5);
    bb = clamp01((bb - 0.5) * params.contrast_boost + 0.5);
    let gamma = params.gamma.max(0.01);
    rr = clamp01((rr * params.brightness).powf(1.0 / gamma));
    gg = clamp01((gg * params.brightness).powf(1.0 / gamma));
    bb = clamp01((bb * params.brightness).powf(1.0 / gamma));

    if params.quantize_bits > 0 {
        let quantum = 2.0_f64.powi(params.quantize_bits as i32);
        rr = (rr * 255.0 / quantum).floor() * quantum / 255.0;
        gg = (gg * 255.0 / quantum).floor() * quantum / 255.0;
        bb = (bb * 255.0 / quantum).floor() * quantum / 255.0;
    }

    let bg_blend = params.bg_blend.clamp(0.0, 1.0);
    rr = rr * (1.0 - bg_blend) + (3.0 / 255.0) * bg_blend;
    gg = gg * (1.0 - bg_blend) + (4.0 / 255.0) * bg_blend;
    bb = bb * (1.0 - bg_blend) + (5.0 / 255.0) * bg_blend;

    let (dither_size, dither_values) = native_dither_matrix(&params.dither_mode);
    if dither_size > 0 {
        let scale = params.dither_scale.max(1);
        let mx = (x / scale) % dither_size;
        let my = (y / scale) % dither_size;
        let index = (my * dither_size + mx) as usize;
        let mut threshold = (f64::from(dither_values[index]) + 0.5)
            / f64::from(dither_size * dither_size)
            - 0.5;
        if params.dither_invert {
            threshold = -threshold;
        }
        let delta = threshold * params.dither_strength * (64.0 / 255.0)
            + params.dither_bias * (32.0 / 255.0);
        rr = clamp01(rr + delta);
        gg = clamp01(gg + delta);
        bb = clamp01(bb + delta);
    }

    if !params.palette_colors.is_empty() {
        let color = [
            (clamp01(rr) * 255.0).round() as u8,
            (clamp01(gg) * 255.0).round() as u8,
            (clamp01(bb) * 255.0).round() as u8,
        ];
        let index = native_palette_index(color, params);
        let mapped = params.palette_colors[index.min(params.palette_colors.len() - 1)];
        let (mut rgb, mut luma) = if let Some(display) = display {
            let slot = index * 4;
            ([f64::from(display[slot]), f64::from(display[slot+1]), f64::from(display[slot+2])], f64::from(display[slot+3]))
        } else {
            (mapped.map(|v| f64::from(v)/255.0), native_palette_luma(mapped)/255.0)
        };
        if params.bright_output { rgb = brighten_rgb(rgb); luma = luma.powf(0.22); }
        return ((clamp01(rgb[0])*255.0).round() as u8, (clamp01(rgb[1])*255.0).round() as u8,
            (clamp01(rgb[2])*255.0).round() as u8, luma*255.0);
    }

    (
        (clamp01(rr) * 255.0).round() as u8,
        (clamp01(gg) * 255.0).round() as u8,
        (clamp01(bb) * 255.0).round() as u8,
        (rr * 0.2126 + gg * 0.7152 + bb * 0.0722) * 255.0,
    )
}

fn native_palette_index(color: [u8; 3], params: &NativeRenderParams) -> usize {
    if params.palette_mapping == "luminance" {
        let order = &params.palette_luminance_order;
        let position = ((native_palette_luma(color) / 256.0) * order.len() as f64).floor() as usize;
        return order[position.min(order.len() - 1)];
    }
    let mut best_index = 0;
    let mut best_distance = u64::MAX;
    for (index, candidate) in params.palette_colors.iter().copied().enumerate() {
        let dr = i64::from(color[0]) - i64::from(candidate[0]);
        let dg = i64::from(color[1]) - i64::from(candidate[1]);
        let db = i64::from(color[2]) - i64::from(candidate[2]);
        let distance = (dr * dr + dg * dg + db * db) as u64;
        if distance < best_distance {
            best_distance = distance;
            best_index = index;
        }
    }
    best_index
}

fn native_palette_luma(color: [u8; 3]) -> f64 {
    f64::from(color[0]) * 0.2126
        + f64::from(color[1]) * 0.7152
        + f64::from(color[2]) * 0.0722
}

fn native_dither_matrix(mode: &str) -> (u32, &'static [u8]) {
    const BAYER_2: [u8; 4] = [0, 2, 3, 1];
    const BAYER_4: [u8; 16] = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
    const BAYER_8: [u8; 64] = [
        0, 32, 8, 40, 2, 34, 10, 42, 48, 16, 56, 24, 50, 18, 58, 26, 12, 44, 4, 36, 14,
        46, 6, 38, 60, 28, 52, 20, 62, 30, 54, 22, 3, 35, 11, 43, 1, 33, 9, 41, 51, 19,
        59, 27, 49, 17, 57, 25, 15, 47, 7, 39, 13, 45, 5, 37, 63, 31, 55, 23, 61, 29,
        53, 21,
    ];
    match mode {
        "bayer2" => (2, &BAYER_2),
        "bayer4" => (4, &BAYER_4),
        "bayer8" => (8, &BAYER_8),
        _ => (0, &[]),
    }
}

fn rgb_u32(r: u8, g: u8, b: u8) -> u32 {
    (u32::from(r) << 16) | (u32::from(g) << 8) | u32::from(b)
}

#[cfg(any(not(target_os = "macos"), test))]
fn rgb_u32_luma(color: u32) -> f64 {
    let r = ((color >> 16) & 0xff) as f64;
    let g = ((color >> 8) & 0xff) as f64;
    let b = (color & 0xff) as f64;
    0.2126 * r + 0.7152 * g + 0.0722 * b
}

#[cfg(any(not(target_os = "macos"), test))]
fn clamp01(value: f64) -> f64 {
    value.clamp(0.0, 1.0)
}

#[cfg(any(not(target_os = "macos"), test))]
fn shader_hash(x: f64, y: f64) -> f64 {
    let mut p3x = fract(x * 0.1031);
    let mut p3y = fract(y * 0.1031);
    let mut p3z = fract(x * 0.1031);
    let dot = p3x * (p3y + 33.33) + p3y * (p3z + 33.33) + p3z * (p3x + 33.33);
    p3x += dot;
    p3y += dot;
    p3z += dot;
    fract((p3x + p3y) * p3z)
}

#[cfg(any(not(target_os = "macos"), test))]
fn fract(value: f64) -> f64 {
    value - value.floor()
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde::Deserialize;

    #[test]
    fn native_output_capabilities_match_platform_ownership() {
        let capabilities = get_native_output_capabilities(None);
        assert_eq!(
            capabilities.native_camera,
            cfg!(any(
                target_os = "macos",
                target_os = "windows",
                target_os = "linux"
            ))
        );
        assert_eq!(
            capabilities.native_camera_exclusive,
            cfg!(any(target_os = "windows", target_os = "linux"))
        );
        assert!(!capabilities.native_camera_exclusive_fallback);
        assert_eq!(
            capabilities.native_camera_preview_bridge,
            cfg!(target_os = "windows")
        );
        assert_eq!(
            capabilities.native_camera_mirror_fallback,
            cfg!(any(target_os = "windows", target_os = "linux"))
        );
        assert!(capabilities.mirror);
    }

    #[test]
    fn stale_native_window_handles_are_teardown_not_crashes() {
        for error in [
            "the underlying handle is not available",
            "native Metal host window unavailable",
            "host window is null",
        ] {
            assert!(native_output_window_handle_unavailable(error));
            assert!(!should_capture_native_output_failure(false, error));
        }
        assert!(!should_capture_native_output_failure(
            true,
            "native media decoder failed"
        ));
        assert!(should_capture_native_output_failure(
            false,
            "native media decoder failed"
        ));
    }

    #[test]
    fn native_output_worker_handoff_waits_for_the_previous_worker() {
        let stop = Arc::new(AtomicBool::new(false));
        let completed = Arc::new(AtomicBool::new(false));
        let worker_stop = Arc::clone(&stop);
        let worker_completed = Arc::clone(&completed);
        let mut worker = Some(std::thread::spawn(move || {
            while !worker_stop.load(Ordering::Relaxed) {
                std::thread::yield_now();
            }
            worker_completed.store(true, Ordering::Relaxed);
        }));

        stop_native_output_thread(&stop, &mut worker);

        assert!(worker.is_none());
        assert!(completed.load(Ordering::Relaxed));
    }

    fn base_payload() -> NativeOutputPayload {
        NativeOutputPayload {
            output_mode: Some("static".to_string()),
            label: Some("Test".to_string()),
            native_source_id: None,
            params: NativeOutputParams {
                source_mode: Some("static".to_string()),
                media_url: Some("media/test.mp4".to_string()),
                media_type: Some("video".to_string()),
                source_name: Some("Test".to_string()),
                loop_: Some(true),
                cols: Some(2.0),
                rows: Some(0.0),
                auto_rows: Some(true),
                fps: Some(24.0),
                saturation_boost: Some(1.0),
                contrast_boost: Some(1.0),
                brightness: Some(1.0),
                bright_output: Some(false),
                gamma: Some(1.0),
                bg_blend: Some(0.0),
                quantize_bits: Some(0.0),
                jitter_amount: Some(0.0),
                jitter_speed: Some(1.0),
                sample_x: Some(0.5),
                sample_y: Some(0.5),
                smoothing: Some(true),
                cell_width: Some(2.0),
                cell_height: Some(2.0),
                aspect_correction: Some(1.0),
                mirror_x: Some(false),
                pixel: Some(false),
                solid_mode: Some(false),
                glyph_mode: Some(true),
                charset: Some("point-click".to_string()),
                charset_ramp: None,
                font_family: Some("Courier New".to_string()),
                min_glyph_intensity: Some(180.0),
                camera_device_label: None,
                camera_selected_device_labels: None,
                camera_resolution: None,
                camera_capture_width: None,
                camera_capture_height: None,
                camera_fps: None,
                camera_mirror: None,
                native_wtf_active: Some(false),
                wtf_visibility_guard: None,
                audio_reactive_active: Some(false),
                audio_reactive_source: None,
                audio_reactive_preset: None,
                audio_reactive_sensitivity: None,
                audio_reactive_beat_amount: None,
                audio_reactive_bass_amount: None,
                audio_reactive_mid_amount: None,
                audio_reactive_treble_amount: None,
                audio_reactive_flux_amount: None,
                audio_reactive_presence_amount: None,
                audio_reactive_density_dampening: None,
                audio_reactive_noise_floor: None,
                ..Default::default()
            },
            media_state: None,
            transition: None,
        }
    }

    fn params() -> NativeRenderParams {
        NativeRenderParams::from_payload(&base_payload())
    }

    #[test]
    fn wtf_visibility_is_opt_in_and_uses_shared_limits() {
        let mut payload = base_payload();
        payload.params.contrast_boost = Some(3.0);
        payload.params.gamma = Some(0.3);
        payload.params.brightness = Some(0.3);
        payload.params.bg_blend = Some(0.8);
        payload.params.quantize_bits = Some(6.0);
        let manual = NativeRenderParams::from_payload(&payload);
        assert_eq!(manual.contrast_boost, 3.0);
        payload.params.wtf_visibility_guard = Some(true);
        let guarded = NativeRenderParams::from_payload(&payload);
        assert_eq!(guarded.contrast_boost, 1.1);
        assert_eq!(guarded.gamma, 1.35);
        assert_eq!(guarded.brightness, 1.0);
        assert_eq!(guarded.bg_blend, 0.25);
        assert_eq!(guarded.quantize_bits, 3);
        assert_eq!(guarded.bright_output, manual.bright_output);
        #[cfg(target_os = "macos")]
        {
            let mut audio = guarded;
            audio.contrast_boost = 2.85;
            audio.gamma = 0.55;
            let (live, _) = native_modulated_params(audio, 0.0, None);
            assert_eq!(live.contrast_boost, 1.1);
            assert_eq!(live.gamma, 1.35);
        }
    }

    #[test]
    fn native_tween_uses_the_client_easing_and_discrete_midpoint() {
        let mut from = params();
        from.brightness = 0.0;
        from.glyph_mode = false;
        let mut to = from.clone();
        to.brightness = 2.0;
        to.glyph_mode = true;
        let start = Instant::now();
        let transition = NativeRenderTransition {
            kind: NativeTransitionKind::Tween,
            from,
            to,
            start_at: start,
            duration: Duration::from_secs(1),
        };

        let first = transition.sample(start + Duration::from_millis(250));
        assert!((first.params.brightness - 0.25).abs() < 0.000_001);
        assert!(!first.params.glyph_mode);
        assert!(first.transition_active);
        assert!(first.crossfade.is_none());

        let second = transition.sample(start + Duration::from_millis(750));
        assert!((second.params.brightness - 1.75).abs() < 0.000_001);
        assert!(second.params.glyph_mode);
    }

    #[test]
    fn native_crossfade_uses_the_client_outgoing_opacity_curve() {
        let from = params();
        let mut to = from.clone();
        to.glyph_mode = !from.glyph_mode;
        let start = Instant::now();
        let transition = NativeRenderTransition {
            kind: NativeTransitionKind::Crossfade,
            from: from.clone(),
            to: to.clone(),
            start_at: start,
            duration: Duration::from_secs(1),
        };

        let sample = transition.sample(start + Duration::from_millis(500));
        let (sampled_from, mix) = sample.crossfade.expect("crossfade sample");
        assert_eq!(sampled_from.glyph_mode, from.glyph_mode);
        assert_eq!(sample.params.glyph_mode, to.glyph_mode);
        assert!((mix - (1.0 - 0.5_f64.powf(1.45))).abs() < 0.000_001);
    }

    #[test]
    fn native_media_pause_follows_the_transport_on_each_update() {
        let mut payload = base_payload();
        payload.media_state = Some(NativeOutputMediaState {
            current_time: Some(3.5),
            paused: Some(true),
            ended: Some(false),
            playback_rate: Some(1.0),
            captured_at_unix_ms: Some(500.0),
        });
        assert!(NativeRenderParams::from_payload(&payload).pause_media);
        payload.media_state.as_mut().unwrap().paused = Some(false);
        assert!(!NativeRenderParams::from_payload(&payload).pause_media);
    }

    #[test]
    fn native_media_start_compensates_for_handoff_elapsed_time() {
        let source = NativeOutputSource {
            path: PathBuf::from("media/test.mp4"),
            source_key: "test".to_string(),
            media_type: "video".to_string(),
            start_seconds: Some(4.0),
            captured_at_unix_ms: Some(10_000.0),
            playback_rate: 1.25,
        };
        assert_eq!(compensated_source_start_seconds(&source, 10_400.0), Some(4.5));
    }

    #[test]
    fn native_crossfade_buffer_blends_old_and_new_output() {
        let from = [rgb_u32(255, 0, 0)];
        let mut to = [rgb_u32(0, 0, 255)];
        blend_native_buffers(&from, &mut to, 0.25);
        assert_eq!(to, [rgb_u32(191, 0, 64)]);
    }

    #[test]
    fn static_output_ignores_camera_mirror_fallback() {
        let mut payload = base_payload();
        payload.params.mirror_x = None;
        payload.params.camera_mirror = Some(true);

        let params = NativeRenderParams::from_payload(&payload);

        assert!(!params.mirror_x);
    }

    #[test]
    fn camera_output_uses_camera_mirror_fallback() {
        let mut payload = base_payload();
        payload.output_mode = Some(NATIVE_CAMERA_SOURCE_KEY.to_string());
        payload.params.media_type = Some("camera".to_string());
        payload.params.mirror_x = None;
        payload.params.camera_mirror = Some(true);

        let params = NativeRenderParams::from_payload(&payload);

        assert!(params.mirror_x);
    }

    #[test]
    fn native_params_accept_glyph_metadata() {
        let mut payload = base_payload();
        payload.params.glyph_mode = Some(true);
        payload.params.charset = Some("classic-camera".to_string());
        payload.params.charset_ramp = Some(" _|\\/@".to_string());
        payload.params.font_family = Some("Menlo".to_string());
        payload.params.min_glyph_intensity = Some(96.0);

        let params = NativeRenderParams::from_payload(&payload);

        assert!(params.glyph_mode);
        assert_eq!(params.charset, "classic-camera");
        assert_eq!(params.charset_ramp, " _|\\/@");
        assert_eq!(native_charset_chars(&params), " _|\\/@");
        assert_eq!(params.font_family, "Menlo");
        assert_eq!(params.min_glyph_intensity, 96);
    }

    #[test]
    fn native_params_sanitize_bounded_multilingual_charset_ramps() {
        let mut payload = base_payload();
        payload.params.charset = Some("asciline".to_string());
        payload.params.charset_ramp = Some("not-leading-with-space".to_string());
        let params = NativeRenderParams::from_payload(&payload);
        assert_eq!(params.charset_ramp, "not-leading-with-space");

        payload.params.charset_ramp = Some(format!(" Aあ中한🙂{}", "界".repeat(120)));
        let params = NativeRenderParams::from_payload(&payload);
        assert_eq!(params.charset_ramp.chars().count(), 96);
        assert!(params.charset_ramp.starts_with(" Aあ中한"));
        assert!(!params.charset_ramp.contains('🙂'));
    }

    #[test]
    fn native_glyph_controls_resolve_to_bounded_scalar_ids_once() {
        let mut params = params();
        params.charset_ramp = " Aあ中한".to_string();
        params.glyph_depth = 3;
        params.glyph_offset = 1;
        params.glyph_reverse = true;
        assert_eq!(native_glyph_ramp_ids(&params), vec!['中' as u32, 'あ' as u32, 'A' as u32]);
    }

    #[test]
    fn native_video_source_fps_uses_media_rate_over_visual_rate() {
        let mut params = params();
        params.fps = 8.0;
        let probe = VideoProbe {
            path: PathBuf::from("demo.mp4"),
            width: 1920,
            height: 1080,
            fps: Some(24.0),
            duration_seconds: Some(30.0),
            codec_name: Some("h264".to_string()),
            pixel_format: Some("yuv420p".to_string()),
        };

        assert_eq!(native_video_source_fps(&probe, &params), 24.0);
    }

    #[test]
    fn native_video_source_fps_falls_back_to_smooth_default() {
        let mut params = params();
        params.fps = 8.0;
        let probe = VideoProbe {
            path: PathBuf::from("unknown-rate.mp4"),
            width: 1920,
            height: 1080,
            fps: None,
            duration_seconds: None,
            codec_name: None,
            pixel_format: None,
        };

        assert_eq!(
            native_video_source_fps(&probe, &params),
            DEFAULT_NATIVE_SOURCE_FPS
        );
    }

    #[test]
    fn native_camera_source_fps_keeps_camera_polling_fresh() {
        let source = NativeCameraSource {
            source_key: NATIVE_CAMERA_SOURCE_KEY.to_string(),
            device_label: None,
            capture_width: Some(1280),
            capture_height: Some(720),
            output_width: 1280,
            output_height: 720,
            capture_fps: 30.0,
        };

        assert_eq!(native_camera_source_fps(&source), 30.0);
    }

    #[test]
    fn static_svg_image_decodes_to_rgb_frame() {
        let path = Path::new(env!("CARGO_MANIFEST_DIR"))
            .parent()
            .expect("workspace root")
            .join("media/demo.svg");
        let frame = decode_static_image_frame(&path).expect("demo SVG should decode");

        assert_eq!(frame.width, 1280);
        assert_eq!(frame.height, 720);
        assert_eq!(frame.data.len(), 1280 * 720 * 3);
        assert!(frame.data.iter().any(|value| *value > 16));
    }

    #[test]
    fn color_processing_matches_shader_defaults() {
        let params = params();
        assert_eq!(process_gpu_cell_color(0, 128, 255, &params), (0, 128, 255));
    }

    #[test]
    fn color_processing_quantizes_and_blends_background() {
        let mut params = params();
        params.quantize_bits = 2;
        params.bg_blend = 0.5;
        assert_eq!(process_gpu_cell_color(255, 129, 3, &params), (128, 66, 3));
    }

    #[derive(Debug, Deserialize)]
    #[serde(rename_all = "camelCase")]
    struct RenderMathVectors {
        gpu: Vec<RenderMathVector>,
    }

    #[derive(Debug, Deserialize)]
    #[serde(rename_all = "camelCase")]
    struct RenderMathVector {
        name: String,
        rgb: [u8; 3],
        params: RenderMathVectorParams,
        expected: [u8; 3],
    }

    #[derive(Debug, Deserialize)]
    #[serde(rename_all = "camelCase")]
    struct RenderMathVectorParams {
        bright_output: bool,
        saturation_boost: f64,
        contrast_boost: f64,
        brightness: f64,
        gamma: f64,
        quantize_bits: u32,
        bg_blend: f64,
    }

    #[test]
    fn color_processing_matches_shared_vectors() {
        let vectors: RenderMathVectors = serde_json::from_str(include_str!(
            "../../renderers/shared/render-math-vectors.json"
        ))
        .expect("render math vectors should parse");

        for vector in vectors.gpu {
            let mut params = params();
            params.bright_output = vector.params.bright_output;
            params.saturation_boost = vector.params.saturation_boost;
            params.contrast_boost = vector.params.contrast_boost;
            params.brightness = vector.params.brightness;
            params.gamma = vector.params.gamma;
            params.quantize_bits = vector.params.quantize_bits;
            params.bg_blend = vector.params.bg_blend;
            assert_eq!(
                process_gpu_cell_color(vector.rgb[0], vector.rgb[1], vector.rgb[2], &params),
                (vector.expected[0], vector.expected[1], vector.expected[2]),
                "shared vector failed: {}",
                vector.name
            );
        }
    }

    #[test]
    fn bright_output_defaults_off_and_accepts_explicit_opt_in() {
        let mut payload = base_payload();
        payload.params.bright_output = None;
        let original = NativeRenderParams::from_payload(&payload);
        assert!(!original.bright_output);
        assert_eq!(process_gpu_cell_color(16, 16, 16, &original), (16, 16, 16));
        payload.params.bright_output = Some(true);
        let bright = NativeRenderParams::from_payload(&payload);
        assert!(bright.bright_output);
        assert_eq!(process_gpu_cell_color(16, 16, 16, &bright), (139, 139, 139));
    }

    #[test]
    fn bright_palette_preserves_lookup_and_base_glyph_luminance() {
        let mut payload = base_payload();
        payload.params.bright_output = Some(true);
        payload.params.palette_colors = Some(vec![[8,16,4], [4,8,16], [16,4,8]]);
        let params = NativeRenderParams::from_payload(&payload);
        let first = process_gpu_cell_sample_at(8,16,4,&params,0,0,None);
        assert_eq!((first.0,first.1,first.2), (79,159,40));
        let base_luma = native_palette_luma([8,16,4]) / 255.0;
        let display = [4.0/255.0,8.0/255.0,16.0/255.0,base_luma as f32];
        let rotated = process_gpu_cell_sample_at(8,16,4,&params,0,0,Some(&display));
        assert_ne!((first.0,first.1,first.2), (rotated.0,rotated.1,rotated.2));
        assert!((first.3-rotated.3).abs()<0.001);
    }

    #[test]
    fn native_render_and_mirror_fit_cells_without_extending_edges() {
        let mut params = params();
        params.glyph_mode = false;
        params.auto_rows = false;
        params.rows = 1;
        params.cell_width = 2;
        params.cell_height = 2;
        let frame = DecodedRgbFrame {
            alpha: None,            index: 0,
            width: 2,
            height: 1,
            data: vec![255, 0, 0, 0, 0, 255],
        };
        let mut buffer = vec![0; 16];
        render_native_frame_to_buffer(&frame, &params, &mut buffer, 4, 4, 0);

        let margin = rgb_u32(3, 4, 5);
        let red = rgb_u32(255, 0, 0);
        let blue = rgb_u32(0, 0, 255);
        assert_eq!(&buffer[..4], &[margin; 4]);
        assert_eq!(&buffer[4..8], &[red, red, blue, blue]);
        assert_eq!(&buffer[8..12], &[red, red, blue, blue]);
        assert_eq!(&buffer[12..], &[margin; 4]);
        let mirror = NativeMirrorFrame {
            width: frame.width,
            height: frame.height,
            data: frame.data,
            smoothing: false,
        };
        let mut mirrored = [0; 16];
        render_native_mirror_frame_to_buffer(&mirror, &mut mirrored, 4, 4);
        assert_eq!(buffer, mirrored);
    }

    #[test]
    fn native_render_masks_cells_with_glyph_ramp() {
        let mut params = params();
        params.glyph_mode = true;
        params.charset = "asciline".to_string();
        params.auto_rows = false;
        params.rows = 1;
        params.cols = 1;
        params.cell_width = NATIVE_GLYPH_TILE_WIDTH;
        params.cell_height = NATIVE_GLYPH_TILE_HEIGHT;
        let frame = DecodedRgbFrame {
            alpha: None,            index: 0,
            width: 1,
            height: 1,
            data: vec![255, 255, 255],
        };
        let mut buffer = vec![0; (NATIVE_GLYPH_TILE_WIDTH * NATIVE_GLYPH_TILE_HEIGHT) as usize];
        render_native_frame_to_buffer(
            &frame,
            &params,
            &mut buffer,
            NATIVE_GLYPH_TILE_WIDTH,
            NATIVE_GLYPH_TILE_HEIGHT,
            0,
        );

        let lit = buffer
            .iter()
            .filter(|color| **color == rgb_u32(255, 255, 255))
            .count();
        let background = buffer
            .iter()
            .filter(|color| **color == rgb_u32(3, 4, 5))
            .count();
        assert!(lit > 0, "glyph should draw some foreground pixels");
        assert!(background > 0, "glyph should leave background holes");
    }

    #[test]
    fn native_axis_spans_cover_cropped_output() {
        let spans = native_axis_spans(2, 2, 2.0, -2.0, 4);

        assert_eq!(
            spans,
            vec![
                NativeAxisSpan {
                    index: 0,
                    start: 0,
                    end: 2
                },
                NativeAxisSpan {
                    index: 1,
                    start: 2,
                    end: 4
                }
            ]
        );
    }

    #[test]
    fn mirror_pixels_decode_rgba_to_rgb_and_blend_alpha() {
        let frame = decode_mirror_pixels(NativeOutputPixels {
            seq: 1,
            width: 2,
            height: 1,
            rgba: vec![255, 0, 0, 255, 0, 255, 0, 128],
            smoothing: Some(false),
            label: Some("pixels".to_string()),
        })
        .expect("raw mirror pixels should decode");

        assert_eq!(frame.width, 2);
        assert_eq!(frame.height, 1);
        assert_eq!(&frame.data[..3], &[255, 0, 0]);
        assert_eq!(&frame.data[3..6], &[1, 130, 2]);
        assert!(!frame.smoothing);
    }

    #[test]
    fn native_camera_preview_packet_is_bounded_and_decodable() {
        let frame = DecodedRgbFrame {
            alpha: None,            index: 7,
            width: 1280,
            height: 720,
            data: vec![96; 1280 * 720 * 3],
        };
        let packet = encode_native_camera_preview_packet(42, &frame)
            .expect("native camera preview should encode");

        assert_eq!(&packet[..4], NATIVE_CAMERA_PREVIEW_MAGIC);
        assert_eq!(u64::from_le_bytes(packet[4..12].try_into().unwrap()), 42);
        assert_eq!(u32::from_le_bytes(packet[12..16].try_into().unwrap()), 640);
        assert_eq!(u32::from_le_bytes(packet[16..20].try_into().unwrap()), 360);
        assert_eq!(u32::from_le_bytes(packet[20..24].try_into().unwrap()), 1280);
        assert_eq!(u32::from_le_bytes(packet[24..28].try_into().unwrap()), 720);
        assert!(u32::from_le_bytes(packet[28..32].try_into().unwrap()) > 0);
        let decoded = image::load_from_memory(&packet[NATIVE_CAMERA_PREVIEW_HEADER_BYTES..])
            .expect("preview JPEG should decode");
        assert_eq!((decoded.width(), decoded.height()), (640, 360));
    }
}

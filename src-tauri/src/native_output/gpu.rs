use super::spatial;
use super::palette;
use super::{
    native_glyph_atlas_page_bytes, native_glyph_ramp_ids, native_grid_dimensions,
    native_render_uses_glyphs, native_dither_matrix, native_palette_index,
    DecodedRgbFrame, NativeRenderParams,
    DEFAULT_OUTPUT_HEIGHT, DEFAULT_OUTPUT_WIDTH,
    NATIVE_GLYPH_ATLAS_PAGE_COUNT, NATIVE_GLYPH_ATLAS_PAGE_GLYPHS,
    NATIVE_GLYPH_ATLAS_PAGE_SIZE, NATIVE_GLYPH_RAMP_BUFFER_BYTES,
    NATIVE_GLYPH_TILE_HEIGHT, NATIVE_GLYPH_TILE_WIDTH,
};
use std::borrow::Cow;
use std::collections::{hash_map::DefaultHasher, HashMap};
use std::sync::{Arc, Mutex, OnceLock, atomic::{AtomicBool, Ordering}};
#[cfg(target_os = "macos")]
use std::ffi::c_void;
#[cfg(not(target_os = "macos"))]
use std::sync::mpsc;
use std::time::{Duration, Instant};
use std::hash::{Hash, Hasher};
use tauri::{Emitter, PhysicalSize, Window};

const PALETTE_LUT_EDGE: usize = 32;
const PALETTE_LUT_SIZE: usize = PALETTE_LUT_EDGE * PALETTE_LUT_EDGE * PALETTE_LUT_EDGE;
fn feature_buffer_size() -> usize { palette::CONTRACT.max_colors * 16 + 64 * std::mem::size_of::<f32>() }

fn preferred_surface_format(formats: &[wgpu::TextureFormat]) -> Option<wgpu::TextureFormat> {
    [
        wgpu::TextureFormat::Bgra8Unorm,
        wgpu::TextureFormat::Rgba8Unorm,
    ]
    .into_iter()
    .find(|candidate| formats.contains(candidate))
    .or_else(|| formats.first().copied())
}

const CELL_PASS_WGSL: &str = r#"
struct Params {
    srcW: u32,
    srcH: u32,
    cols: u32,
    rows: u32,
    cellW: u32,
    cellH: u32,
    saturationBoost: f32,
    contrastBoost: f32,
    brightness: f32,
    gamma: f32,
    bgBlend: f32,
    quantizeBits: u32,
    jitterAmount: f32,
    jitterSpeed: f32,
    sampleX: f32,
    sampleY: f32,
    time: f32,
    mirrorX: u32,
    paletteCount: u32,
    ditherSize: u32,
    ditherStrength: f32,
    ditherScale: u32,
    ditherBias: f32,
    ditherInvert: u32,
    brightOutput: u32,
};

struct FeatureData {
    paletteColors: array<vec4<f32>, __PALETTE_CAPACITY__>,
    ditherValues: array<f32, 64>,
};

@group(0) @binding(0) var srcTex: texture_2d<f32>;
@group(0) @binding(1) var colorOut: texture_storage_2d<rgba8unorm, write>;
@group(0) @binding(2) var<uniform> params: Params;
@group(0) @binding(3) var<storage, read> paletteLut: array<u32>;
@group(0) @binding(4) var<storage, read> features: FeatureData;


struct SpatialParams { data: array<vec4f, 13>, };
@group(0) @binding(5) var<uniform> spatial: SpatialParams;
@group(0) @binding(6) var historyTex: texture_2d<f32>;
@group(0) @binding(7) var historyOut: texture_storage_2d<rgba16float, write>;
@group(0) @binding(8) var coverageHistory: texture_2d<f32>;
@group(0) @binding(9) var coverageOut: texture_storage_2d<rgba16float, write>;
fn sceneHistoryCoverage(uv: vec2f) -> f32 {
    if (effect(5).y < 0.5 || uv.x < 0.0 || uv.y < 0.0 || uv.x >= 1.0 || uv.y >= 1.0) { return 0.0; }
    return textureLoad(coverageHistory, vec2<i32>(uv * vec2f(f32(params.cols), f32(params.rows))), 0).r;
}
fn effect(index: i32) -> vec4f { return spatial.data[index]; }
fn choose(a: f32, b: f32, condition: bool) -> f32 { return select(a, b, condition); }
fn sceneProcess(color: vec3f, uv: vec2f) -> vec4f {
    let at = vec2<u32>(clamp(uv, vec2f(0.0), vec2f(0.999999)) * vec2f(f32(params.cols), f32(params.rows)));
    return processColor(color, at.x, at.y);
}
fn sceneSourceAspect() -> f32 { return f32(params.srcW) / f32(params.srcH); }
fn sceneMedia(uv: vec2f) -> vec3f {
    var sampleUV = clamp(uv, vec2f(0.0), vec2f(0.999999));
    if (params.mirrorX != 0u) { sampleUV.x = 1.0 - sampleUV.x; }
    let at = clamp(vec2<i32>(sampleUV * vec2f(f32(params.srcW), f32(params.srcH))), vec2<i32>(0), vec2<i32>(i32(params.srcW)-1, i32(params.srcH)-1));
    return textureLoad(srcTex, at, 0).rgb;
}
fn sceneCoverage(uv: vec2f) -> f32 {
    var sampleUV = clamp(uv, vec2f(0.0), vec2f(0.999999));
    if (params.mirrorX != 0u) { sampleUV.x = 1.0 - sampleUV.x; }
    let at = clamp(vec2<i32>(sampleUV * vec2f(f32(params.srcW), f32(params.srcH))), vec2<i32>(0), vec2<i32>(i32(params.srcW)-1, i32(params.srcH)-1));
    return textureLoad(srcTex, at, 0).a;
}
fn sceneHistory(uv: vec2f) -> vec4f {
    if (effect(5).y < 0.5 || uv.x < 0.0 || uv.y < 0.0 || uv.x >= 1.0 || uv.y >= 1.0) { return vec4f(0.0); }
    return textureLoad(historyTex, vec2<i32>(uv * vec2f(f32(params.cols), f32(params.rows))), 0);
}

__SPATIAL__
__CELL_COLOR__
fn sourceCell(cx: u32, cy: u32) -> vec4f {
    let cellW = f32(params.srcW) / f32(params.cols);
    let cellH = f32(params.srcH) / f32(params.rows);
    let seed = vec2<f32>(f32(cx) + params.time * params.jitterSpeed * 7.13, f32(cy) + params.time * params.jitterSpeed * 11.71);
    let jitterX = (hash(seed) - 0.5) * cellW * params.jitterAmount;
    let jitterY = (hash(seed + vec2<f32>(37.0, 91.0)) - 0.5) * cellH * params.jitterAmount;
    let cellCenterX = (f32(cx) + params.sampleX) * f32(params.srcW) / f32(params.cols);
    let cellCenterY = (f32(cy) + params.sampleY) * f32(params.srcH) / f32(params.rows);
    var sampleX = clamp(i32(cellCenterX + jitterX), 0, i32(params.srcW) - 1);
    if (params.mirrorX != 0u) {
        sampleX = i32(params.srcW) - 1 - sampleX;
    }
    let sampleY = clamp(i32(cellCenterY + jitterY), 0, i32(params.srcH) - 1);

    return textureLoad(srcTex, vec2<i32>(sampleX, sampleY), 0);
}

fn storeCell(cx: u32, cy: u32, uv: vec2f, sample: SceneSample, coverage: f32) {
    let processed = sceneFinish(processColor(sample.color, cx, cy), uv, sample.glyph);
    let at = vec2i(i32(cx), i32(cy));
    textureStore(colorOut, at, processed);
    textureStore(historyOut, at, processed);
    textureStore(coverageOut, at, vec4f(sceneCoverageFinish(coverage, uv), 0.0, 0.0, 0.0));
}

fn cellUv(cx: u32, cy: u32) -> vec2f {
    return (vec2f(f32(cx), f32(cy)) + 0.5) / vec2f(f32(params.cols), f32(params.rows));
}

// No reference to the procedural ray marchers on the media-only compile path.
@compute @workgroup_size(8, 8)
fn media(@builtin(global_invocation_id) gid: vec3<u32>) {
    if (gid.x >= params.cols || gid.y >= params.rows) { return; }
    let c = sourceCell(gid.x, gid.y);
    storeCell(gid.x, gid.y, cellUv(gid.x, gid.y), SceneSample(c.rgb, 0.0), c.a);
}

@compute @workgroup_size(8, 8)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
    let cx = gid.x;
    let cy = gid.y;
    if (cx >= params.cols || cy >= params.rows) { return; }
    let c = sourceCell(cx, cy);
    let uv = cellUv(cx, cy);
    var sample = SceneSample(c.rgb, 0.0);
    if (effect(0).x > 0.0) { sample = sceneSample(uv); }
    storeCell(cx, cy, uv, sample, c.a);
}
"#;

const RENDER_PASS_WGSL: &str = r#"
__TOUCH__
struct VertexOutput {
    @builtin(position) position: vec4<f32>,
    @location(0) uv: vec2f,
    @location(1) light: f32,
};

@vertex
fn touchMain(@builtin(vertex_index) vertexIndex: u32, @builtin(instance_index) instance: u32) -> VertexOutput {
    let cell = vec2i(i32(instance % params.cols), i32(instance / params.cols));
    let size = vec2f(f32(params.cols * params.cellW), f32(params.rows * params.cellH));
    let fit = size / vec2f(f32(params.surfaceW), f32(params.surfaceH));
    let v = touchVertex(i32(vertexIndex), vec2f(cell), vec2f(f32(params.cols), f32(params.rows)),
        size.x / size.y, textureLoad(cellColorTex, cell, 0).rgb, params.touch, params.hit, params.camera, params.zoom);
    return VertexOutput(vec4f(v.position.xy * fit / max(fit.x, fit.y), v.position.zw), v.uv, v.light);
}

@vertex
fn vertexMain(@builtin(vertex_index) vertexIndex: u32) -> VertexOutput {
    var positions = array<vec2<f32>, 3>(
        vec2<f32>(-1.0, -3.0),
        vec2<f32>(-1.0, 1.0),
        vec2<f32>(3.0, 1.0)
    );

    var output: VertexOutput;
    output.position = vec4<f32>(positions[vertexIndex], 0.0, 1.0);
    output.light = 1.0;
    return output;
}

struct RenderParams {
    cols: u32,
    rows: u32,
    cellW: u32,
    cellH: u32,
    surfaceW: u32,
    surfaceH: u32,
    glyphMode: u32,
    glyphCount: u32,
    glyphTileW: u32,
    glyphTileH: u32,
    glyphColorMode: u32,
    glyphColor: u32,
    backgroundColor: u32,
    opacity: f32,
    coverageGlyphs: u32,
    _pad2: u32,
    touch: vec4f,
    hit: vec4f,
    camera: vec4f,
    zoom: f32,
};

@group(0) @binding(0) var cellColorTex: texture_2d<f32>;
@group(0) @binding(1) var<uniform> params: RenderParams;
@group(0) @binding(2) var glyphAtlasTex: texture_2d_array<f32>;
@group(0) @binding(3) var<storage, read> glyphRamp: array<u32>;
@group(0) @binding(4) var coverageTex: texture_2d<f32>;

fn unpackColor(value: u32) -> vec3<f32> {
    return vec3<f32>(
        f32(value & 255u),
        f32((value >> 8u) & 255u),
        f32((value >> 16u) & 255u)
    ) / 255.0;
}

@fragment
fn fragmentMain(@builtin(position) position: vec4<f32>, @location(0) uv: vec2f, @location(1) light: f32) -> @location(0) vec4<f32> {
    let renderW = f32(params.cols * params.cellW);
    let renderH = f32(params.rows * params.cellH);
    let surfaceW = f32(params.surfaceW);
    let surfaceH = f32(params.surfaceH);
    let scale = min(surfaceW / renderW, surfaceH / renderH);
    let offsetX = (surfaceW - renderW * scale) * 0.5;
    let offsetY = (surfaceH - renderH * scale) * 0.5;
    let renderX = select((position.x - offsetX) / scale, uv.x * renderW, params.touch.x > 0.0);
    let renderY = select((position.y - offsetY) / scale, uv.y * renderH, params.touch.x > 0.0);

    if (renderX < 0.0 || renderY < 0.0 || renderX >= renderW || renderY >= renderH) {
        return vec4<f32>(unpackColor(params.backgroundColor), params.opacity);
    }

    let cellX = u32(renderX) / params.cellW;
    let cellY = u32(renderY) / params.cellH;
    let cx = min(cellX, params.cols - 1u);
    let cy = min(cellY, params.rows - 1u);
    let cell = textureLoad(cellColorTex, vec2<i32>(i32(cx), i32(cy)), 0);
    let coverage = textureLoad(coverageTex, vec2<i32>(i32(cx), i32(cy)), 0).r;
    if (params.touch.x > 0.0 && coverage <= 0.0) { discard; }
    if (light < 0.9 || params.glyphMode == 0u || params.glyphCount == 0u) {
        return vec4<f32>(cell.rgb * light, params.opacity * coverage);
    }

    var localX = renderX - f32(cellX * params.cellW);
    var localY = renderY - f32(cellY * params.cellH);
    var glyphMip = 0u;
    if (params.coverageGlyphs != 0u) {
        // Match the primary canvas's logical pixel centers before enlargement.
        localX = floor(localX) + 0.5;
        localY = floor(localY) + 0.5;
        let minCell = min(params.cellW, params.cellH);
        if (minCell <= 8u) { glyphMip = 1u; }
        if (minCell <= 4u) { glyphMip = 2u; }
        if (minCell <= 2u) { glyphMip = 3u; }
        if (minCell <= 1u) { glyphMip = 4u; }
    }
    let tileW = params.glyphTileW >> glyphMip;
    let tileH = params.glyphTileH >> glyphMip;
    let glyphX = min(u32(localX / f32(max(params.cellW, 1u)) * f32(tileW)), tileW - 1u);
    let glyphY = min(u32(localY / f32(max(params.cellH, 1u)) * f32(tileH)), tileH - 1u);
    let rampX = min(u32(clamp(cell.a, 0.0, 0.99999) * f32(params.glyphCount)), params.glyphCount - 1u);
    let glyphIndex = glyphRamp[rampX];
    let glyphPage = glyphIndex / 4096u;
    let glyphSlot = glyphIndex % 4096u;
    let atlasX = (glyphSlot % 64u) * tileW + glyphX;
    let atlasY = (glyphSlot / 64u) * tileH + glyphY;
    let alpha = textureLoad(
        glyphAtlasTex,
        vec2<i32>(i32(atlasX), i32(atlasY)),
        i32(glyphPage),
        i32(glyphMip)
    ).r;
    if (alpha <= 0.5) {
        return vec4<f32>(unpackColor(params.backgroundColor), params.opacity * coverage);
    }
    let foreground = select(cell.rgb, unpackColor(params.glyphColor), params.glyphColorMode == 1u);
    return vec4<f32>(foreground, params.opacity * coverage);
}
"#;

#[cfg(target_os = "macos")]
unsafe extern "C" {
    fn asciline_native_output_install_metal_view(host_view: *mut c_void) -> *mut c_void;
    fn asciline_native_output_metal_layer(output_view: *mut c_void) -> *mut c_void;
    fn asciline_native_output_resize_metal_view(output_view: *mut c_void);
    fn asciline_native_output_release_metal_view(output_view: *mut c_void);
}

#[cfg(target_os = "macos")]
struct NativeMetalView {
    view: usize,
    layer: usize,
}

#[cfg(target_os = "macos")]
unsafe impl Send for NativeMetalView {}

#[cfg(target_os = "macos")]
impl NativeMetalView {
    fn install(window: &Window) -> Result<Self, String> {
        let host_window = window
            .ns_window()
            .map_err(|error| format!("native Metal host window unavailable: {error}"))?;
        if host_window.is_null() {
            return Err("native Metal host window is null".to_string());
        }

        let output_view = unsafe { asciline_native_output_install_metal_view(host_window.cast()) };
        if output_view.is_null() {
            return Err("native Metal output view creation failed".to_string());
        }

        let layer = unsafe { asciline_native_output_metal_layer(output_view) };
        if layer.is_null() {
            unsafe {
                asciline_native_output_release_metal_view(output_view);
            }
            return Err("native Metal output view did not expose a CAMetalLayer".to_string());
        }

        Ok(Self {
            view: output_view as usize,
            layer: layer as usize,
        })
    }

    fn layer(&self) -> *mut c_void {
        self.layer as *mut c_void
    }

    fn resize(&self) {
        unsafe {
            asciline_native_output_resize_metal_view(self.view as *mut c_void);
        }
    }
}

#[cfg(target_os = "macos")]
impl Drop for NativeMetalView {
    fn drop(&mut self) {
        unsafe {
            asciline_native_output_release_metal_view(self.view as *mut c_void);
        }
    }
}

pub(crate) struct NativeGpuPresenter {
    ready_at: Instant,
    first_frame_presented: bool,
    surface: Option<wgpu::Surface<'static>>,
    pub(crate) device: wgpu::Device,
    pub(crate) queue: wgpu::Queue,
    config: wgpu::SurfaceConfiguration,
    shared: Arc<SharedGpu>,
    procedural: bool,
    render_pipeline: wgpu::RenderPipeline,
    touch_pipeline: wgpu::RenderPipeline,
    touch_depth: Option<(wgpu::Texture, wgpu::TextureView)>,
    spatial_buffer: wgpu::Buffer,
    spatial_history: spatial::History,
    next_history_texture: Option<wgpu::Texture>,
    next_history_view: Option<wgpu::TextureView>,
    next_compute_bind_group: Option<wgpu::BindGroup>,
    coverage_texture: Option<wgpu::Texture>,
    coverage_view: Option<wgpu::TextureView>,
    next_coverage_texture: Option<wgpu::Texture>,
    next_coverage_view: Option<wgpu::TextureView>,
    history_texture: Option<wgpu::Texture>,
    history_view: Option<wgpu::TextureView>,
    params_buffer: wgpu::Buffer,
    render_params_buffer: wgpu::Buffer,
    palette_lut_buffer: wgpu::Buffer,
    feature_buffer: wgpu::Buffer,
    feature_key: u64,
    feature_data: Vec<u8>,
    palette_display: Vec<f32>,
    dither_key: String,
    glyph_key: u64,
    glyph_ramp_len: u32,
    source_texture: Option<wgpu::Texture>,
    source_view: Option<wgpu::TextureView>,
    source_size: (u32, u32),
    uploaded_source_version: Option<u64>,
    cell_texture: Option<wgpu::Texture>,
    cell_view: Option<wgpu::TextureView>,
    cell_size: (u32, u32),
    _glyph_atlas_texture: wgpu::Texture,
    glyph_atlas_view: wgpu::TextureView,
    glyph_ramp_buffer: wgpu::Buffer,
    loaded_glyph_pages: [bool; NATIVE_GLYPH_ATLAS_PAGE_COUNT as usize],
    compute_bind_group: Option<wgpu::BindGroup>,
    render_bind_group: Option<wgpu::BindGroup>,
    next_render_bind_group: Option<wgpu::BindGroup>,
    rgba_frame: Vec<u8>,
    transition_targets: Option<(wgpu::Texture, wgpu::Texture, crate::video_io::gpu::Blitter)>,
    #[cfg(target_os = "macos")]
    metal_view: Option<NativeMetalView>,
}

#[derive(Debug, Clone, Copy)]
#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
pub(super) struct NativeGpuFrameOutcome {
    pub(super) surface_status: &'static str,
    pub(super) presented: bool,
    pub(super) source_uploaded: bool,
    pub(super) timing: NativeGpuFrameTiming,
}

#[derive(Debug, Clone, Copy, Default)]
#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
pub(super) struct NativeGpuFrameTiming {
    pub(super) prep_ns: u64,
    pub(super) acquire_ns: u64,
    pub(super) encode_ns: u64,
    pub(super) submit_ns: u64,
    pub(super) present_ns: u64,
    pub(super) total_ns: u64,
}

fn source_frame_needs_upload(
    uploaded_source_version: Option<u64>,
    source_frame_version: Option<u64>,
) -> bool {
    source_frame_version.is_none() || uploaded_source_version != source_frame_version
}


fn gpu_instance() -> wgpu::Instance {
    static INSTANCE: OnceLock<wgpu::Instance> = OnceLock::new();
    INSTANCE.get_or_init(wgpu::Instance::default).clone()
}

struct SharedGpu {
    adapter: wgpu::Adapter,
    device: wgpu::Device,
    queue: wgpu::Queue,
    compute_module: wgpu::ShaderModule,
    media_pipeline: OnceLock<Result<wgpu::ComputePipeline, String>>,
    scene_pipeline: OnceLock<Result<wgpu::ComputePipeline, String>>,
    render_module: wgpu::ShaderModule,
    render_pipelines: Mutex<HashMap<(wgpu::TextureFormat, bool), wgpu::RenderPipeline>>,
    alive: Arc<AtomicBool>,
}

impl SharedGpu {
    fn cells(&self, procedural: bool) -> Result<&wgpu::ComputePipeline, String> {
        let (cache, entry) = if procedural {
            (&self.scene_pipeline, "main")
        } else {
            (&self.media_pipeline, "media")
        };
        cache.get_or_init(|| {
            let start = Instant::now();
            let scope = self.device.push_error_scope(wgpu::ErrorFilter::Validation);
            let pipeline = self.device.create_compute_pipeline(&wgpu::ComputePipelineDescriptor {
                label: Some("ASCILINE native GPU cell pipeline"),
                layout: None,
                module: &self.compute_module,
                entry_point: Some(entry),
                compilation_options: Default::default(),
                cache: None,
            });
            if let Some(error) = pollster::block_on(scope.pop()) {
                return Err(format!("native GPU {entry} pipeline unavailable: {error}"));
            }
            eprintln!("[NativeOutputStartup] phase=cells-ready entry={entry} totalMs={}", start.elapsed().as_millis());
            Ok(pipeline)
        }).as_ref().map_err(Clone::clone)
    }

    fn render_pipeline(&self, format: wgpu::TextureFormat, touch: bool) -> Result<wgpu::RenderPipeline, String> {
        let mut pipelines = self.render_pipelines.lock().map_err(|_| "GPU pipeline cache poisoned")?;
        if let Some(pipeline) = pipelines.get(&(format, touch)) { return Ok(pipeline.clone()); }
        let validation = self.device.push_error_scope(wgpu::ErrorFilter::Validation);
        let pipeline = make_render_pipeline(&self.device, &self.render_module, format, touch);
        if let Some(error) = pollster::block_on(validation.pop()) {
            return Err(format!("native GPU render pipeline unavailable: {error}"));
        }
        pipelines.insert((format, touch), pipeline.clone());
        Ok(pipeline)
    }
}

fn shared_gpu(surface: Option<&wgpu::Surface<'_>>) -> Result<Arc<SharedGpu>, String> {
    static SHARED: OnceLock<Mutex<Option<Arc<SharedGpu>>>> = OnceLock::new();
    let mut cache = SHARED.get_or_init(|| Mutex::new(None)).lock().map_err(|_| "GPU cache poisoned")?;
    if let Some(shared) = cache.as_ref().filter(|s| s.alive.load(Ordering::Relaxed) &&
        surface.is_none_or(|surface| s.adapter.is_surface_supported(surface))) {
        eprintln!("[NativeOutputStartup] phase=shared-gpu-reused");
        return Ok(shared.clone());
    }
    let started_at = Instant::now();
    let instance = gpu_instance();
        let adapter = pollster::block_on(instance.request_adapter(&wgpu::RequestAdapterOptions {
            power_preference: wgpu::PowerPreference::HighPerformance,
            compatible_surface: surface,
            force_fallback_adapter: false,
        }))
        .map_err(|error| format!("native GPU adapter unavailable: {error}"))?;
        let (device, queue) = pollster::block_on(adapter.request_device(&wgpu::DeviceDescriptor {
            label: Some("ASCILINE native GPU device"),
            ..Default::default()
        }))
        .map_err(|error| format!("native GPU device unavailable: {error}"))?;


    let validation = device.push_error_scope(wgpu::ErrorFilter::Validation);
        let compute_module = device.create_shader_module(wgpu::ShaderModuleDescriptor {
            label: Some("ASCILINE native GPU cell pass"),
            source: wgpu::ShaderSource::Wgsl(Cow::Owned(cell_shader())),
        });
        let render_module = device.create_shader_module(wgpu::ShaderModuleDescriptor {
            label: Some("ASCILINE native GPU render pass"),
            source: wgpu::ShaderSource::Wgsl(Cow::Owned(render_shader())),
        });

    if let Some(error) = pollster::block_on(validation.pop()) {
        return Err(format!("native GPU pipeline unavailable: {error}"));
    }
    let alive = Arc::new(AtomicBool::new(true));
    let lost = alive.clone();
    device.set_device_lost_callback(move |_, _| { lost.store(false, Ordering::Relaxed); });
    let shared = Arc::new(SharedGpu {adapter, device, queue, compute_module, render_module,
        media_pipeline: OnceLock::new(), scene_pipeline: OnceLock::new(),
        render_pipelines: Mutex::new(HashMap::new()), alive});
    shared.cells(!SPLIT_SCENES)?;
    // Both normal presentation formats are tiny immutable objects; retaining
    // them never retains a window, camera, upload, or pending frame.
    shared.render_pipeline(wgpu::TextureFormat::Bgra8Unorm, false)?;
    shared.render_pipeline(wgpu::TextureFormat::Rgba8Unorm, false)?;
    eprintln!("[NativeOutputStartup] phase=shared-gpu-ready totalMs={}", started_at.elapsed().as_millis());
    *cache = Some(shared.clone());
    Ok(shared)
}

fn make_render_pipeline(device: &wgpu::Device, render_module: &wgpu::ShaderModule, format: wgpu::TextureFormat, touch: bool) -> wgpu::RenderPipeline {
    device.create_render_pipeline(&wgpu::RenderPipelineDescriptor {
            label: Some("ASCILINE native GPU render pipeline"),
            layout: None,
            vertex: wgpu::VertexState {
                module: render_module,
                entry_point: Some(if touch { "touchMain" } else { "vertexMain" }),
                buffers: &[],
                compilation_options: Default::default(),
            },
            primitive: wgpu::PrimitiveState::default(),
            depth_stencil: touch.then_some(wgpu::DepthStencilState {
                format: wgpu::TextureFormat::Depth24Plus,
                depth_write_enabled: Some(true),
                depth_compare: Some(wgpu::CompareFunction::Less),
                stencil: Default::default(),
                bias: Default::default(),
            }),
            multisample: wgpu::MultisampleState::default(),
            fragment: Some(wgpu::FragmentState {
                module: render_module,
                entry_point: Some("fragmentMain"),
                targets: &[Some(wgpu::ColorTargetState {
                    format,
                    blend: Some(wgpu::BlendState::ALPHA_BLENDING),
                    write_mask: wgpu::ColorWrites::ALL,
                })],
                compilation_options: Default::default(),
            }),
            multiview_mask: None,
            cache: None,
        })
}

// Windows drivers can spend seconds compiling the procedural scenes. Publish
// the media pipeline first. Exercise the split on every GPU test host.
const SPLIT_SCENES: bool = cfg!(any(target_os = "windows", test));

#[cfg(not(test))]
pub(super) fn prewarm() {
    static STARTED: OnceLock<()> = OnceLock::new();
    STARTED.get_or_init(|| {
        std::thread::spawn(|| {
            // Compile outside the singleton lock so a flat Pop Out need not wait.
            if let Err(error) = shared_gpu(None).and_then(|gpu| gpu.cells(true).map(|_| ())) {
                eprintln!("[NativeOutputStartup] prewarm unavailable: {error}");
            }
        });
    });
}

impl NativeGpuPresenter {
    #[cfg(not(target_os = "macos"))]
    pub(crate) fn new(window: &Window) -> Result<Self, String> {
        let started_at = Instant::now();
        let (instance, surface) = create_surface_on_main_thread(window)?;
        let surface_ready_at = Instant::now();
        let result = Self::new_with_surface(window, instance, surface, wgpu::PresentMode::AutoNoVsync);
        eprintln!("[NativeOutputStartup] phase=gpu-ready surfaceMs={} devicePipelineMs={} totalMs={} ready={}",
            surface_ready_at.duration_since(started_at).as_millis(), surface_ready_at.elapsed().as_millis(),
            started_at.elapsed().as_millis(), result.is_ok());
        result
    }

    #[cfg(target_os = "macos")]
    pub(crate) fn new_with_metal_view_on_current_thread(window: &Window) -> Result<Self, String> {
        let started_at = Instant::now();
        let metal_view = NativeMetalView::install(window)?;
        let instance = gpu_instance();
        let surface = unsafe {
            instance.create_surface_unsafe(wgpu::SurfaceTargetUnsafe::CoreAnimationLayer(
                metal_view.layer(),
            ))
        }
        .map_err(|error| format!("native Metal layer surface creation failed: {error}"))?;
        let mut presenter =
            Self::new_with_surface(window, instance, surface, wgpu::PresentMode::AutoNoVsync)?;
        presenter.metal_view = Some(metal_view);
        eprintln!("[NativeOutputStartup] phase=gpu-ready totalMs={} ready=true", started_at.elapsed().as_millis());
        Ok(presenter)
    }

    fn new_with_surface(
        window: &Window,
        _instance: wgpu::Instance,
        surface: wgpu::Surface<'static>,
        present_mode: wgpu::PresentMode,
    ) -> Result<Self, String> {
        let size = window
            .inner_size()
            .unwrap_or_else(|_| PhysicalSize::new(DEFAULT_OUTPUT_WIDTH, DEFAULT_OUTPUT_HEIGHT));
        let width = size.width.max(1);
        let height = size.height.max(1);

        let shared = shared_gpu(Some(&surface))?;
        let configure_at = Instant::now();
        let adapter = &shared.adapter;
        let device = shared.device.clone();
        let mut config = surface
            .get_default_config(&adapter, width, height)
            .ok_or_else(|| "native GPU surface is not supported by adapter".to_string())?;
        let surface_formats = surface.get_capabilities(&adapter).formats;
        config.format = preferred_surface_format(&surface_formats)
            .ok_or_else(|| "native GPU surface has no supported color format".to_string())?;
        config.present_mode = present_mode;
        config.desired_maximum_frame_latency = 1;
        configure_surface_checked(&surface, &device, &config)?;

        let target_at = Instant::now();
        let result = Self::with_target(shared, Some(surface), config);
        if cfg!(target_os = "windows") {
            eprintln!("[NativeOutputStartup] phase=target-ready configureMs={} resourcesMs={}",
                target_at.duration_since(configure_at).as_millis(), target_at.elapsed().as_millis());
        }
        result
    }

    pub(crate) fn offscreen(width: u32, height: u32) -> Result<Self, String> {
        crate::video_io::frame::frame_len(width, height)?;
        Self::with_target(shared_gpu(None)?, None, wgpu::SurfaceConfiguration {
            usage: wgpu::TextureUsages::RENDER_ATTACHMENT,
            format: wgpu::TextureFormat::Rgba8Unorm, width, height,
            present_mode: wgpu::PresentMode::AutoNoVsync,
            desired_maximum_frame_latency: 1, alpha_mode: wgpu::CompositeAlphaMode::Auto,
            view_formats: vec![],
        })
    }

    fn with_target(shared: Arc<SharedGpu>, surface: Option<wgpu::Surface<'static>>, config: wgpu::SurfaceConfiguration) -> Result<Self, String> {
        let device = shared.device.clone();
        let queue = shared.queue.clone();
        let render_pipeline = shared.render_pipeline(config.format, false)?;
        let touch_pipeline = shared.render_pipeline(config.format, true)?;
        let params_buffer = device.create_buffer(&wgpu::BufferDescriptor {
            label: Some("ASCILINE native GPU params"),
            size: 112,
            usage: wgpu::BufferUsages::UNIFORM | wgpu::BufferUsages::COPY_DST,
            mapped_at_creation: false,
        });
        let render_params_buffer = device.create_buffer(&wgpu::BufferDescriptor {
            label: Some("ASCILINE native GPU render params"),
            size: 128,
            usage: wgpu::BufferUsages::UNIFORM | wgpu::BufferUsages::COPY_DST,
            mapped_at_creation: false,
        });
        let palette_lut_buffer = device.create_buffer(&wgpu::BufferDescriptor {
            label: Some("ASCILINE native GPU palette LUT"),
            size: (PALETTE_LUT_SIZE * std::mem::size_of::<u32>()) as u64,
            usage: wgpu::BufferUsages::STORAGE | wgpu::BufferUsages::COPY_DST,
            mapped_at_creation: false,
        });
        let spatial_buffer = device.create_buffer(&wgpu::BufferDescriptor { label: Some("Spatial visual parameters"), size: 208, usage: wgpu::BufferUsages::UNIFORM | wgpu::BufferUsages::COPY_DST, mapped_at_creation: false });
        let feature_buffer = device.create_buffer(&wgpu::BufferDescriptor {
            label: Some("ASCILINE native GPU palette and dither features"),
            size: feature_buffer_size() as u64,
            usage: wgpu::BufferUsages::STORAGE | wgpu::BufferUsages::COPY_DST,
            mapped_at_creation: false,
        });
        let glyph_atlas_texture = device.create_texture(&wgpu::TextureDescriptor {
            label: Some("ASCILINE native GPU glyph atlas"),
            size: wgpu::Extent3d {
                width: NATIVE_GLYPH_ATLAS_PAGE_SIZE,
                height: NATIVE_GLYPH_ATLAS_PAGE_SIZE,
                depth_or_array_layers: NATIVE_GLYPH_ATLAS_PAGE_COUNT,
            },
            mip_level_count: if cfg!(target_os = "windows") { 5 } else { 1 },
            sample_count: 1,
            dimension: wgpu::TextureDimension::D2,
            format: wgpu::TextureFormat::R8Unorm,
            usage: wgpu::TextureUsages::TEXTURE_BINDING | wgpu::TextureUsages::COPY_DST,
            view_formats: &[],
        });
        let glyph_atlas_view = glyph_atlas_texture.create_view(&wgpu::TextureViewDescriptor {
            label: Some("ASCILINE native GPU glyph atlas array view"),
            dimension: Some(wgpu::TextureViewDimension::D2Array),
            ..Default::default()
        });
        let glyph_ramp_buffer = device.create_buffer(&wgpu::BufferDescriptor {
            label: Some("ASCILINE native GPU glyph ramp"),
            size: NATIVE_GLYPH_RAMP_BUFFER_BYTES as u64,
            usage: wgpu::BufferUsages::STORAGE | wgpu::BufferUsages::COPY_DST,
            mapped_at_creation: false,
        });

        Ok(Self {
            ready_at: Instant::now(),
            first_frame_presented: false,
            surface,
            device,
            queue,
            config,
            shared,
            procedural: !SPLIT_SCENES,
            render_pipeline,
            touch_pipeline,
            touch_depth: None,
            spatial_buffer,
            spatial_history: spatial::History::default(),
            next_history_texture: None,
            next_history_view: None,
            next_compute_bind_group: None,
            coverage_texture: None, coverage_view: None, next_coverage_texture: None, next_coverage_view: None,
            history_texture: None,
            history_view: None,
            params_buffer,
            render_params_buffer,
            palette_lut_buffer,
            feature_buffer,
            feature_key: u64::MAX,
            feature_data: vec![255; feature_buffer_size()],
            palette_display: vec![0.0; palette::CONTRACT.max_colors * 4],
            dither_key: String::new(),
            glyph_key: u64::MAX,
            glyph_ramp_len: 0,
            source_texture: None,
            source_view: None,
            source_size: (0, 0),
            uploaded_source_version: None,
            cell_texture: None,
            cell_view: None,
            cell_size: (0, 0),
            _glyph_atlas_texture: glyph_atlas_texture,
            glyph_atlas_view,
            glyph_ramp_buffer,
            loaded_glyph_pages: [false; NATIVE_GLYPH_ATLAS_PAGE_COUNT as usize],
            compute_bind_group: None,
            render_bind_group: None,
            next_render_bind_group: None,
            rgba_frame: Vec::new(),
            transition_targets: None,
            #[cfg(target_os = "macos")]
            metal_view: None,
        })
    }

    #[cfg(not(target_os = "macos"))]
    pub(super) fn render_frame(
        &mut self,
        window: &Window,
        frame: &DecodedRgbFrame,
        params: &NativeRenderParams,
        frame_index: usize,
        crossfade: Option<(&NativeRenderParams, f64)>,
    ) -> Result<(), String> {
        self.render_frame_with_source_version(window, frame, params, frame_index, None, crossfade)
            .map(|_| ())
    }

    pub(super) fn render_frame_with_source_version(
        &mut self,
        window: &Window,
        frame: &DecodedRgbFrame,
        params: &NativeRenderParams,
        frame_index: usize,
        source_frame_version: Option<u64>,
        crossfade: Option<(&NativeRenderParams, f64)>,
    ) -> Result<NativeGpuFrameOutcome, String> {
        let total_started_at = Instant::now();
        let prep_started_at = Instant::now();
        let surface_size = window
            .inner_size()
            .unwrap_or_else(|_| PhysicalSize::new(DEFAULT_OUTPUT_WIDTH, DEFAULT_OUTPUT_HEIGHT));
        let width = surface_size.width.max(1);
        let height = surface_size.height.max(1);
        #[cfg(target_os = "macos")]
        if self.metal_view.is_some() && (self.config.width != width || self.config.height != height)
        {
            if let Some(metal_view) = self.metal_view.as_ref() {
                metal_view.resize();
            }
        }
        self.configure_surface(width, height)?;

        // Acquire before scheduling queue writes. When the output is occluded,
        // wgpu has no render submission to retire write_texture staging buffers;
        // uploading first would therefore retain one decoded frame per source
        // tick for as long as the window stayed hidden.
        let acquire_started_at = Instant::now();
        let (output, surface_status) = self.current_surface_texture()?;
        let acquire_ns = duration_ns_u64(acquire_started_at.elapsed());
        let Some(output) = output else {
            return Ok(NativeGpuFrameOutcome {
                surface_status,
                presented: false,
                source_uploaded: false,
                timing: NativeGpuFrameTiming {
                    acquire_ns,
                    total_ns: duration_ns_u64(total_started_at.elapsed()),
                    ..Default::default()
                },
            });
        };

        let source_uploaded = self.ensure_source_texture(frame, source_frame_version)?;
        let output_view = output
            .texture
            .create_view(&wgpu::TextureViewDescriptor::default());
        let mut prep_ns = 0;
        let mut encode_ns = 0;
        let mut submit_ns = 0;
        if let Some((from, mix)) = crossfade {
            let timing = self.submit_render_pass(&output_view, frame, from, frame_index, true, 1.0)?;
            prep_ns += timing.0;
            encode_ns += timing.1;
            submit_ns += timing.2;
            let timing = self.submit_render_pass(
                &output_view,
                frame,
                params,
                frame_index,
                false,
                mix.clamp(0.0, 1.0) as f32,
            )?;
            prep_ns += timing.0;
            encode_ns += timing.1;
            submit_ns += timing.2;
        } else {
            let timing =
                self.submit_render_pass(&output_view, frame, params, frame_index, true, 1.0)?;
            prep_ns = timing.0;
            encode_ns = timing.1;
            submit_ns = timing.2;
        }
        prep_ns += duration_ns_u64(prep_started_at.elapsed()).saturating_sub(
            prep_ns.saturating_add(encode_ns).saturating_add(submit_ns),
        );
        let present_started_at = Instant::now();
        output.present();
        if !self.first_frame_presented {
            self.first_frame_presented = true;
            if std::env::var_os("ASCILINE_NATIVE_OUTPUT_SMOKE").is_some() {
                let _ = window.emit("asciline-native-output-first-present", ());
            }
            eprintln!("[NativeOutputStartup] phase=first-present afterGpuReadyMs={}", self.ready_at.elapsed().as_millis());
        }
        let present_ns = duration_ns_u64(present_started_at.elapsed());
        // Reclaim completed queue-write staging resources without blocking the
        // display-link callback. Native wgpu devices are not driven by a browser
        // event loop, so regular polling is part of their steady-state upkeep.
        let _ = self.device.poll(wgpu::PollType::Poll);
        Ok(NativeGpuFrameOutcome {
            surface_status,
            presented: true,
            source_uploaded,
            timing: NativeGpuFrameTiming {
                prep_ns,
                acquire_ns,
                encode_ns,
                submit_ns,
                present_ns,
                total_ns: duration_ns_u64(total_started_at.elapsed()),
            },
        })
    }

    pub(crate) fn reset_history(&mut self) { self.spatial_history = spatial::History::default(); }

    /// Reuses the native cell/glyph pipelines without a drawable or a window.
    /// The source may be an imported Syphon Metal texture on this same device.
    pub(crate) fn render_texture(&mut self, source: &wgpu::Texture, output: &wgpu::Texture,
        payload: &super::NativeOutputPayload, frame_index: usize) -> Result<(), String> {
        self.config.width = output.width(); self.config.height = output.height();
        self.source_size = (source.width(), source.height());
        if self.source_texture.as_ref() != Some(source) {
            self.source_texture = Some(source.clone());
            self.source_view = Some(source.create_view(&Default::default()));
            self.compute_bind_group = None; self.next_compute_bind_group = None;
        }
        let frame = DecodedRgbFrame { alpha: None, index: frame_index, width: source.width(), height: source.height(), data: vec![] };
        let view = output.create_view(&Default::default());
        let params = NativeRenderParams::from_payload(payload);
        // The frontend supplies its canonical effective params, including audio
        // modulation and tweens. Crossfades interpolate premultiplied RGBA so
        // a half-transparent source stays half-transparent through the fade.
        if let Some(transition) = &payload.transition {
            let now = palette::now_ms();
            let mix = ((now - transition.start_at_unix_ms.unwrap_or(now)) / transition.duration_ms.unwrap_or(1.0).max(1.0)).clamp(0.0, 1.0);
            if mix < 1.0 && transition.kind.as_deref() == Some("crossfade") {
                let mut from_payload = payload.clone(); from_payload.params = transition.from_params.clone();
                let from = NativeRenderParams::from_payload(&from_payload);
                let targets = self.transition_targets.take().filter(|(a, _, _)| (a.width(), a.height()) == (output.width(), output.height()));
                let (a, b, mixer) = targets.unwrap_or_else(|| (
                    crate::video_io::gpu::texture(&self.device, output.width(), output.height()),
                    crate::video_io::gpu::texture(&self.device, output.width(), output.height()),
                    crate::video_io::gpu::Blitter::new(&self.device, self.config.format)));
                self.submit_render_pass(&a.create_view(&Default::default()), &frame, &from, frame_index, true, 1.0)?;
                self.submit_render_pass(&b.create_view(&Default::default()), &frame, &params, frame_index, true, 1.0)?;
                mixer.mix(&self.device, &self.queue, &a, &b, &view, (1.0-(1.0-mix).powf(1.45)) as f32);
                self.transition_targets = Some((a, b, mixer));
                return Ok(());
            }
        }
        self.submit_render_pass(&view, &frame, &params, frame_index, true, 1.0)?;
        Ok(())
    }

    fn submit_render_pass(
        &mut self,
        output_view: &wgpu::TextureView,
        frame: &DecodedRgbFrame,
        params: &NativeRenderParams,
        frame_index: usize,
        clear: bool,
        opacity: f32,
    ) -> Result<(u64, u64, u64), String> {
        let prep_started_at = Instant::now();
        let (cols, rows) = native_grid_dimensions(params, frame.width, frame.height);
        self.ensure_cell_texture(cols, rows);
        let touch = params.spatial.option("touchEffect") > 0.0;
        if touch != self.touch_depth.is_some() {
            self.render_bind_group = None;
            self.next_render_bind_group = None;
        }
        if !touch {
            self.touch_depth = None;
        } else if self.touch_depth.as_ref().is_none_or(|(texture, _)|
            texture.width() != self.config.width || texture.height() != self.config.height) {
            let texture = self.device.create_texture(&wgpu::TextureDescriptor {
                label: Some("3D cell depth"),
                size: wgpu::Extent3d { width: self.config.width, height: self.config.height, depth_or_array_layers: 1 },
                mip_level_count: 1, sample_count: 1, dimension: wgpu::TextureDimension::D2,
                format: wgpu::TextureFormat::Depth24Plus, usage: wgpu::TextureUsages::RENDER_ATTACHMENT, view_formats: &[],
            });
            let view = texture.create_view(&Default::default());
            self.touch_depth = Some((texture, view));
        }
        self.ensure_feature_resources(params);
        self.ensure_glyph_resources(params);

        let procedural = !SPLIT_SCENES || params.spatial.option("visualMode") > 0.0;
        let cells = self.shared.cells(procedural)?;
        if self.procedural != procedural {
            // Auto layouts belong to one pipeline, including the history pair.
            self.compute_bind_group = None;
            self.next_compute_bind_group = None;
            self.procedural = procedural;
        }
        let source_view = self
            .source_view
            .as_ref()
            .ok_or_else(|| "native GPU source texture is unavailable".to_string())?;
        let cell_view = self
            .cell_view
            .as_ref()
            .ok_or_else(|| "native GPU cell texture is unavailable".to_string())?;
        if self.compute_bind_group.is_none() {
            let bind = |read: &wgpu::TextureView, write: &wgpu::TextureView, read_coverage: &wgpu::TextureView, write_coverage: &wgpu::TextureView| self.device.create_bind_group(
                &wgpu::BindGroupDescriptor {
                    label: Some("ASCILINE native GPU compute bind group"),
                    layout: &cells.get_bind_group_layout(0),
                    entries: &[
                        wgpu::BindGroupEntry {
                            binding: 0,
                            resource: wgpu::BindingResource::TextureView(source_view),
                        },
                        wgpu::BindGroupEntry {
                            binding: 1,
                            resource: wgpu::BindingResource::TextureView(cell_view),
                        },
                        wgpu::BindGroupEntry {
                            binding: 2,
                            resource: self.params_buffer.as_entire_binding(),
                        },
                        wgpu::BindGroupEntry {
                            binding: 3,
                            resource: self.palette_lut_buffer.as_entire_binding(),
                        },
                        wgpu::BindGroupEntry {
                            binding: 4,
                            resource: self.feature_buffer.as_entire_binding(),
                        },
                        wgpu::BindGroupEntry { binding: 5, resource: self.spatial_buffer.as_entire_binding() },
                        wgpu::BindGroupEntry { binding: 6, resource: wgpu::BindingResource::TextureView(read) },
                        wgpu::BindGroupEntry { binding: 7, resource: wgpu::BindingResource::TextureView(write) },
                        wgpu::BindGroupEntry { binding: 8, resource: wgpu::BindingResource::TextureView(read_coverage) },
                        wgpu::BindGroupEntry { binding: 9, resource: wgpu::BindingResource::TextureView(write_coverage) },
                    ],
                },
            );
            self.compute_bind_group = Some(bind(self.history_view.as_ref().unwrap(), self.next_history_view.as_ref().unwrap(), self.coverage_view.as_ref().unwrap(), self.next_coverage_view.as_ref().unwrap()));
            self.next_compute_bind_group = Some(bind(self.next_history_view.as_ref().unwrap(), self.history_view.as_ref().unwrap(), self.next_coverage_view.as_ref().unwrap(), self.coverage_view.as_ref().unwrap()));
        }
        let pipeline = if touch { &self.touch_pipeline } else { &self.render_pipeline };
        if self.render_bind_group.is_none() {
            let bind = |coverage: &wgpu::TextureView| self.device.create_bind_group(
                &wgpu::BindGroupDescriptor {
                    label: Some("ASCILINE native GPU render bind group"),
                    layout: &pipeline.get_bind_group_layout(0),
                    entries: &[
                        wgpu::BindGroupEntry {
                            binding: 0,
                            resource: wgpu::BindingResource::TextureView(cell_view),
                        },
                        wgpu::BindGroupEntry {
                            binding: 1,
                            resource: self.render_params_buffer.as_entire_binding(),
                        },
                        wgpu::BindGroupEntry {
                            binding: 2,
                            resource: wgpu::BindingResource::TextureView(&self.glyph_atlas_view),
                        },
                        wgpu::BindGroupEntry {
                            binding: 3,
                            resource: self.glyph_ramp_buffer.as_entire_binding(),
                        },
                        wgpu::BindGroupEntry { binding: 4, resource: wgpu::BindingResource::TextureView(coverage) },
                    ],
                },
            );
            self.render_bind_group = Some(bind(self.next_coverage_view.as_ref().unwrap()));
            self.next_render_bind_group = Some(bind(self.coverage_view.as_ref().unwrap()));
        }
        self.queue.write_buffer(
            &self.params_buffer,
            0,
            &cell_params_bytes(frame, params, cols, rows, frame_index),
        );
        self.queue.write_buffer(
            &self.render_params_buffer,
            0,
            &render_params_bytes(
                params,
                cols,
                rows,
                self.config.width,
                self.config.height,
                self.glyph_ramp_len,
                opacity,
            ),
        );
        if !clear { self.spatial_history = spatial::History::default(); }
        let effects = params.spatial.uniforms(cols, rows, params.cell_width, params.cell_height, self.glyph_ramp_len, &mut self.spatial_history, self.glyph_key ^ self.feature_key ^ u64::from(params.bright_output), palette::now_ms());
        let mut effects_bytes = [0_u8; 208];
        for (bytes, value) in effects_bytes.chunks_exact_mut(4).zip(effects) {
            bytes.copy_from_slice(&value.to_le_bytes());
        }
        self.queue.write_buffer(&self.spatial_buffer, 0, &effects_bytes);
        let prep_ns = duration_ns_u64(prep_started_at.elapsed());

        let encode_started_at = Instant::now();
        let mut encoder = self
            .device
            .create_command_encoder(&wgpu::CommandEncoderDescriptor {
                label: Some("ASCILINE native GPU frame"),
            });
        {
            let mut pass = encoder.begin_compute_pass(&wgpu::ComputePassDescriptor {
                label: Some("ASCILINE native GPU cell pass"),
                timestamp_writes: None,
            });
            pass.set_pipeline(cells);
            pass.set_bind_group(0, self.compute_bind_group.as_ref().unwrap(), &[]);
            pass.dispatch_workgroups(cols.div_ceil(8), rows.div_ceil(8), 1);
        }
        {
            let load = if clear {
                wgpu::LoadOp::Clear(wgpu::Color::TRANSPARENT)
            } else {
                wgpu::LoadOp::Load
            };
            let mut pass = encoder.begin_render_pass(&wgpu::RenderPassDescriptor {
                label: Some("ASCILINE native GPU render pass"),
                color_attachments: &[Some(wgpu::RenderPassColorAttachment {
                    view: output_view,
                    resolve_target: None,
                    ops: wgpu::Operations {
                        load,
                        store: wgpu::StoreOp::Store,
                    },
                    depth_slice: None,
                })],
                depth_stencil_attachment: self.touch_depth.as_ref().map(|(_, view)| wgpu::RenderPassDepthStencilAttachment {
                    view, depth_ops: Some(wgpu::Operations {
                        load: wgpu::LoadOp::Clear(1.0), store: wgpu::StoreOp::Discard,
                    }), stencil_ops: None,
                }),
                timestamp_writes: None,
                occlusion_query_set: None,
                multiview_mask: None,
            });
            pass.set_pipeline(pipeline);
            pass.set_bind_group(0, self.render_bind_group.as_ref().unwrap(), &[]);
            if touch { pass.draw(0..30, 0..cols * rows); } else { pass.draw(0..3, 0..1); }
        }
        let encode_ns = duration_ns_u64(encode_started_at.elapsed());
        let submit_started_at = Instant::now();
        self.queue.submit(Some(encoder.finish()));
        std::mem::swap(&mut self.coverage_texture, &mut self.next_coverage_texture);
        std::mem::swap(&mut self.coverage_view, &mut self.next_coverage_view);
        std::mem::swap(&mut self.render_bind_group, &mut self.next_render_bind_group);
        std::mem::swap(&mut self.history_texture, &mut self.next_history_texture);
        std::mem::swap(&mut self.history_view, &mut self.next_history_view);
        std::mem::swap(&mut self.compute_bind_group, &mut self.next_compute_bind_group);
        let submit_ns = duration_ns_u64(submit_started_at.elapsed());
        Ok((prep_ns, encode_ns, submit_ns))
    }

    pub(crate) fn surface_format(&self) -> wgpu::TextureFormat { self.config.format }
    pub(crate) fn present_texture(&mut self, window: &Window, blitter: &crate::video_io::gpu::Blitter, texture: &wgpu::Texture) -> Result<(), String> {
        let size = window.inner_size().map_err(|_| "Output window is unavailable")?;
        #[cfg(target_os="macos")]
        if let Some(view) = &self.metal_view { if self.config.width != size.width || self.config.height != size.height { view.resize(); } }
        self.configure_surface(size.width.max(1), size.height.max(1))?;
        if let (Some(output), _) = self.current_surface_texture()? {
            blitter.draw(&self.device, &self.queue, texture, &output.texture.create_view(&Default::default()), false, true);
            output.present();
        }
        Ok(())
    }

    fn current_surface_texture(
        &mut self,
    ) -> Result<(Option<wgpu::SurfaceTexture>, &'static str), String> {
        let surface = self.surface.as_ref().ok_or("No presentation surface")?;
        match surface.get_current_texture() {
            wgpu::CurrentSurfaceTexture::Success(texture) => Ok((Some(texture), "success")),
            wgpu::CurrentSurfaceTexture::Suboptimal(texture) => Ok((Some(texture), "suboptimal")),
            wgpu::CurrentSurfaceTexture::Timeout => Ok((None, "timeout")),
            wgpu::CurrentSurfaceTexture::Occluded => Ok((None, "occluded")),
            wgpu::CurrentSurfaceTexture::Outdated => {
                configure_surface_checked(surface, &self.device, &self.config)?;
                let surface = self.surface.as_ref().ok_or("No presentation surface")?;
        match surface.get_current_texture() {
                    wgpu::CurrentSurfaceTexture::Success(texture) => {
                        Ok((Some(texture), "outdated-success"))
                    }
                    wgpu::CurrentSurfaceTexture::Suboptimal(texture) => {
                        Ok((Some(texture), "outdated-suboptimal"))
                    }
                    wgpu::CurrentSurfaceTexture::Timeout => Ok((None, "outdated-timeout")),
                    wgpu::CurrentSurfaceTexture::Occluded => Ok((None, "outdated-occluded")),
                    status => Err(format!("native GPU surface frame unavailable: {status:?}")),
                }
            }
            status => Err(format!("native GPU surface frame unavailable: {status:?}")),
        }
    }

    fn configure_surface(&mut self, width: u32, height: u32) -> Result<(), String> {
        if self.config.width == width && self.config.height == height {
            return Ok(());
        }
        self.config.width = width;
        self.config.height = height;
        if let Some(surface) = &self.surface { configure_surface_checked(surface, &self.device, &self.config)?; }
        Ok(())
    }

    fn ensure_source_texture(
        &mut self,
        frame: &DecodedRgbFrame,
        source_frame_version: Option<u64>,
    ) -> Result<bool, String> {
        if self.source_size != (frame.width, frame.height) {
            let texture = self.device.create_texture(&wgpu::TextureDescriptor {
                label: Some("ASCILINE native GPU source texture"),
                size: wgpu::Extent3d {
                    width: frame.width,
                    height: frame.height,
                    depth_or_array_layers: 1,
                },
                mip_level_count: 1,
                sample_count: 1,
                dimension: wgpu::TextureDimension::D2,
                format: wgpu::TextureFormat::Rgba8Unorm,
                usage: wgpu::TextureUsages::TEXTURE_BINDING | wgpu::TextureUsages::COPY_DST,
                view_formats: &[],
            });
            self.source_view = Some(texture.create_view(&wgpu::TextureViewDescriptor::default()));
            self.source_texture = Some(texture);
            self.source_size = (frame.width, frame.height);
            self.uploaded_source_version = None;
            self.compute_bind_group = None;
        }

        let expected_rgb_len = frame.width as usize * frame.height as usize * 3;
        if frame.data.len() < expected_rgb_len {
            return Err("native GPU source frame has too few RGB bytes".to_string());
        }
        if !source_frame_needs_upload(self.uploaded_source_version, source_frame_version) {
            return Ok(false);
        }
        let expected_rgba_len = frame.width as usize * frame.height as usize * 4;
        if self.rgba_frame.len() != expected_rgba_len {
            self.rgba_frame.resize(expected_rgba_len, 255);
        }
        for (rgb, rgba) in frame.data[..expected_rgb_len]
            .chunks_exact(3)
            .zip(self.rgba_frame.chunks_exact_mut(4))
        {
            rgba[0] = rgb[0];
            rgba[1] = rgb[1];
            rgba[2] = rgb[2];
            rgba[3] = 255;
        }

        if let Some(alpha) = &frame.alpha {
            if alpha.len() != frame.width as usize * frame.height as usize { return Err("Invalid source coverage length".into()); }
            for (rgba, a) in self.rgba_frame.chunks_exact_mut(4).zip(alpha) { rgba[3] = *a; }
        }
        let texture = self
            .source_texture
            .as_ref()
            .ok_or_else(|| "native GPU source texture is unavailable".to_string())?;
        self.queue.write_texture(
            wgpu::TexelCopyTextureInfo {
                texture,
                mip_level: 0,
                origin: wgpu::Origin3d::ZERO,
                aspect: wgpu::TextureAspect::All,
            },
            &self.rgba_frame,
            wgpu::TexelCopyBufferLayout {
                offset: 0,
                bytes_per_row: Some(frame.width * 4),
                rows_per_image: Some(frame.height),
            },
            wgpu::Extent3d {
                width: frame.width,
                height: frame.height,
                depth_or_array_layers: 1,
            },
        );
        self.uploaded_source_version = source_frame_version;
        Ok(true)
    }

    fn ensure_feature_resources(&mut self, params: &NativeRenderParams) {
        let key = palette_feature_key(params);
        if self.feature_key != key {
            self.feature_key = key;
            self.queue.write_buffer(&self.palette_lut_buffer, 0, &palette_lut_bytes(params));
        }
        if self.dither_key != params.dither_mode {
            self.dither_key = params.dither_mode.clone();
            let bytes = palette_dither_feature_bytes(params);
            let base = palette::CONTRACT.max_colors * 16;
            self.queue.write_buffer(&self.feature_buffer, base as u64, &bytes[base..]);
        }
        palette::fill_display(&mut self.palette_display, &params.palette_colors, &params.palette_cycle_ranges,
            &params.palette_cycle_mode, params.palette_cycle_amount, params.palette_cycle_transport.time_at(palette::now_ms()));
        let mut changed = false;
        for (i, value) in self.palette_display.iter().enumerate() {
            let bytes = value.to_le_bytes();
            if self.feature_data[i * 4..i * 4 + 4] != bytes {
                self.feature_data[i * 4..i * 4 + 4].copy_from_slice(&bytes);
                changed = true;
            }
        }
        if changed {
            self.queue.write_buffer(&self.feature_buffer, 0, &self.feature_data[..palette::CONTRACT.max_colors * 16]);
        }
    }

    fn ensure_glyph_resources(&mut self, params: &NativeRenderParams) {
        let key = glyph_feature_key(params);
        if self.glyph_key == key {
            return;
        }
        self.glyph_key = key;
        let ramp = native_glyph_ramp_ids(params);
        self.glyph_ramp_len = ramp.len() as u32;

        let mut requested = [false; NATIVE_GLYPH_ATLAS_PAGE_COUNT as usize];
        if native_render_uses_glyphs(params) {
            for glyph_id in ramp.iter().copied() {
                let page = (glyph_id / NATIVE_GLYPH_ATLAS_PAGE_GLYPHS) as usize;
                if page < requested.len() {
                    requested[page] = true;
                }
            }
        }
        for (page, needed) in requested.into_iter().enumerate() {
            if !needed || self.loaded_glyph_pages[page] {
                continue;
            }
            self.queue.write_texture(
                wgpu::TexelCopyTextureInfo {
                    texture: &self._glyph_atlas_texture,
                    mip_level: 0,
                    origin: wgpu::Origin3d {
                        x: 0,
                        y: 0,
                        z: page as u32,
                    },
                    aspect: wgpu::TextureAspect::All,
                },
                native_glyph_atlas_page_bytes(page as u32),
                wgpu::TexelCopyBufferLayout {
                    offset: 0,
                    bytes_per_row: Some(NATIVE_GLYPH_ATLAS_PAGE_SIZE),
                    rows_per_image: Some(NATIVE_GLYPH_ATLAS_PAGE_SIZE),
                },
                wgpu::Extent3d {
                    width: NATIVE_GLYPH_ATLAS_PAGE_SIZE,
                    height: NATIVE_GLYPH_ATLAS_PAGE_SIZE,
                    depth_or_array_layers: 1,
                },
            );
            #[cfg(target_os = "windows")]
            for (level, pixels) in coverage_mips(native_glyph_atlas_page_bytes(page as u32), NATIVE_GLYPH_ATLAS_PAGE_SIZE).iter().enumerate() {
                let size = NATIVE_GLYPH_ATLAS_PAGE_SIZE >> (level + 1);
                self.queue.write_texture(
                    wgpu::TexelCopyTextureInfo {
                        texture: &self._glyph_atlas_texture,
                        mip_level: level as u32 + 1,
                        origin: wgpu::Origin3d { x: 0, y: 0, z: page as u32 },
                        aspect: wgpu::TextureAspect::All,
                    },
                    pixels,
                    wgpu::TexelCopyBufferLayout { offset: 0, bytes_per_row: Some(size), rows_per_image: Some(size) },
                    wgpu::Extent3d { width: size, height: size, depth_or_array_layers: 1 },
                );
            }
            self.loaded_glyph_pages[page] = true;
        }

        let mut bytes = [0; NATIVE_GLYPH_RAMP_BUFFER_BYTES];
        for (index, glyph_id) in ramp.into_iter().enumerate() {
            let offset = index * std::mem::size_of::<u32>();
            bytes[offset..offset + 4].copy_from_slice(&glyph_id.to_le_bytes());
        }
        self.queue.write_buffer(&self.glyph_ramp_buffer, 0, &bytes);
    }

    fn ensure_cell_texture(&mut self, cols: u32, rows: u32) {
        if self.cell_size == (cols, rows) {
            return;
        }
        let texture = self.device.create_texture(&wgpu::TextureDescriptor {
            label: Some("ASCILINE native GPU cell color texture"),
            size: wgpu::Extent3d {
                width: cols,
                height: rows,
                depth_or_array_layers: 1,
            },
            mip_level_count: 1,
            sample_count: 1,
            dimension: wgpu::TextureDimension::D2,
            format: wgpu::TextureFormat::Rgba8Unorm,
            usage: wgpu::TextureUsages::TEXTURE_BINDING | wgpu::TextureUsages::STORAGE_BINDING | wgpu::TextureUsages::COPY_SRC,
            view_formats: &[],
        });
        self.cell_view = Some(texture.create_view(&wgpu::TextureViewDescriptor::default()));
        self.cell_texture = Some(texture);
        let create_history = || self.device.create_texture(&wgpu::TextureDescriptor {
            label: Some("Spatial cell history"), size: wgpu::Extent3d {width: cols, height: rows, depth_or_array_layers: 1}, mip_level_count: 1, sample_count: 1,
            dimension: wgpu::TextureDimension::D2, format: wgpu::TextureFormat::Rgba16Float,
            usage: wgpu::TextureUsages::TEXTURE_BINDING | wgpu::TextureUsages::STORAGE_BINDING, view_formats: &[],
        });
        let coverage = create_history(); let next_coverage = create_history();
        self.coverage_view = Some(coverage.create_view(&Default::default()));
        self.next_coverage_view = Some(next_coverage.create_view(&Default::default()));
        self.coverage_texture = Some(coverage); self.next_coverage_texture = Some(next_coverage);
        let history = create_history();
        let next = create_history();
        self.next_history_view = Some(next.create_view(&wgpu::TextureViewDescriptor::default()));
        self.next_history_texture = Some(next);
        self.history_view = Some(history.create_view(&wgpu::TextureViewDescriptor::default()));
        self.history_texture = Some(history);
        self.spatial_history = spatial::History::default();
        self.cell_size = (cols, rows);
        self.compute_bind_group = None;
        self.render_bind_group = None; self.next_render_bind_group = None;
    }
}

fn configure_surface_checked(
    surface: &wgpu::Surface<'_>,
    device: &wgpu::Device,
    config: &wgpu::SurfaceConfiguration,
) -> Result<(), String> {
    let validation_scope = device.push_error_scope(wgpu::ErrorFilter::Validation);
    surface.configure(device, config);
    match pollster::block_on(validation_scope.pop()) {
        Some(error) => Err(format!("native GPU surface configure failed: {error}")),
        None => Ok(()),
    }
}

// Same max-coverage reduction as renderers/shared/glyph-atlas.js. Averaging
// would erase fine strokes and turn the 1px Acid Snowstorm cells black.
#[cfg(any(target_os = "windows", test))]
fn coverage_mips(base: &[u8], base_size: u32) -> Vec<Vec<u8>> {
    let mut levels: Vec<Vec<u8>> = Vec::with_capacity(4);
    let mut size = base_size as usize;
    for _ in 0..4 {
        let previous = levels.last().map(Vec::as_slice).unwrap_or(base);
        let next_size = size / 2;
        let mut next = vec![0; next_size * next_size];
        for y in 0..next_size {
            for x in 0..next_size {
                let src = y * 2 * size + x * 2;
                next[y * next_size + x] = previous[src].max(previous[src + 1])
                    .max(previous[src + size]).max(previous[src + size + 1]);
            }
        }
        levels.push(next);
        size = next_size;
    }
    levels
}

#[cfg(not(target_os = "macos"))]
fn create_surface_on_main_thread(
    window: &Window,
) -> Result<(wgpu::Instance, wgpu::Surface<'static>), String> {
    let (tx, rx) = mpsc::sync_channel(1);
    let window_for_surface = window.clone();
    // Driver discovery stays on the worker for every platform.
    let instance = gpu_instance();
    window
        .run_on_main_thread(move || {
            let result = (|| {
                let surface = instance
                    .create_surface(window_for_surface)
                    .map_err(|error| format!("native GPU surface unavailable: {error}"))?;
                Ok((instance, surface))
            })();
            let _ = tx.send(result);
        })
        .map_err(|error| error.to_string())?;
    rx.recv_timeout(Duration::from_secs(3))
        .map_err(|error| format!("native GPU surface init timed out: {error}"))?
}

fn duration_ns_u64(duration: Duration) -> u64 {
    duration.as_nanos().min(u128::from(u64::MAX)) as u64
}

fn palette_feature_key(params: &NativeRenderParams) -> u64 {
    let mut hasher = DefaultHasher::new();
    params.palette_id.hash(&mut hasher);
    params.palette_mapping.hash(&mut hasher);
    params.palette_colors.hash(&mut hasher);
    hasher.finish()
}

fn glyph_feature_key(params: &NativeRenderParams) -> u64 {
    let mut hasher = DefaultHasher::new();
    params.glyph_mode.hash(&mut hasher);
    params.solid_mode.hash(&mut hasher);
    params.pixel.hash(&mut hasher);
    params.charset.hash(&mut hasher);
    params.charset_ramp.hash(&mut hasher);
    params.glyph_depth.hash(&mut hasher);
    params.glyph_offset.hash(&mut hasher);
    params.glyph_reverse.hash(&mut hasher);
    hasher.finish()
}

fn palette_lut_bytes(params: &NativeRenderParams) -> Arc<Vec<u8>> {
    type Entry = (Vec<[u8; 3]>, String, Arc<Vec<u8>>);
    static CACHE: OnceLock<Mutex<std::collections::VecDeque<Entry>>> = OnceLock::new();
    let mut cache = CACHE.get_or_init(|| Mutex::new(std::collections::VecDeque::new()))
        .lock().unwrap_or_else(|error| error.into_inner());
    if let Some(index) = cache.iter().position(|(colors, mapping, _)|
        colors == &params.palette_colors && mapping == &params.palette_mapping) {
        let entry = cache.remove(index).unwrap();
        let bytes = entry.2.clone();
        cache.push_back(entry);
        return bytes;
    }
    let bytes = Arc::new(build_palette_lut_bytes(params));
    cache.push_back((params.palette_colors.clone(), params.palette_mapping.clone(), bytes.clone()));
    if cache.len() > 16 { cache.pop_front(); }
    bytes
}

fn build_palette_lut_bytes(params: &NativeRenderParams) -> Vec<u8> {
    let mut bytes = vec![0; PALETTE_LUT_SIZE * std::mem::size_of::<u32>()];
    if params.palette_colors.is_empty() {
        return bytes;
    }
    for r in 0..PALETTE_LUT_EDGE {
        for g in 0..PALETTE_LUT_EDGE {
            for b in 0..PALETTE_LUT_EDGE {
                let index = (r << 10) | (g << 5) | b;
                let palette_index = native_palette_index(
                    [(r * 8 + 4) as u8, (g * 8 + 4) as u8, (b * 8 + 4) as u8],
                    params,
                ) as u32;
                put_u32(&mut bytes, index * 4, palette_index);
            }
        }
    }
    bytes
}

fn palette_dither_feature_bytes(params: &NativeRenderParams) -> Vec<u8> {
    let mut bytes = vec![0; feature_buffer_size()];
    for (index, color) in params.palette_colors.iter().copied().take(palette::CONTRACT.max_colors).enumerate() {
        let offset = index * 16;
        put_f32(&mut bytes, offset, f32::from(color[0]) / 255.0);
        put_f32(&mut bytes, offset + 4, f32::from(color[1]) / 255.0);
        put_f32(&mut bytes, offset + 8, f32::from(color[2]) / 255.0);
        put_f32(&mut bytes, offset + 12, ((f64::from(color[0]) * 0.2126 + f64::from(color[1]) * 0.7152 + f64::from(color[2]) * 0.0722) / 255.0) as f32);
    }
    let (size, values) = native_dither_matrix(&params.dither_mode);
    let area = size * size;
    if area > 0 {
        for (index, value) in values.iter().copied().enumerate() {
            let threshold = (f32::from(value) + 0.5) / area as f32 - 0.5;
            put_f32(&mut bytes, palette::CONTRACT.max_colors * 16 + index * 4, threshold);
        }
    }
    bytes
}

fn cell_params_bytes(
    frame: &DecodedRgbFrame,
    params: &NativeRenderParams,
    cols: u32,
    rows: u32,
    frame_index: usize,
) -> [u8; 112] {
    let mut bytes = [0u8; 112];
    put_u32(&mut bytes, 0, frame.width);
    put_u32(&mut bytes, 4, frame.height);
    put_u32(&mut bytes, 8, cols);
    put_u32(&mut bytes, 12, rows);
    put_u32(&mut bytes, 16, (frame.width / cols.max(1)).max(1));
    put_u32(&mut bytes, 20, (frame.height / rows.max(1)).max(1));
    put_f32(&mut bytes, 24, params.saturation_boost as f32);
    put_f32(&mut bytes, 28, params.contrast_boost as f32);
    put_f32(&mut bytes, 32, params.brightness as f32);
    put_f32(&mut bytes, 36, params.gamma as f32);
    put_f32(&mut bytes, 40, params.bg_blend as f32);
    put_u32(&mut bytes, 44, params.quantize_bits);
    put_f32(&mut bytes, 48, params.jitter_amount as f32);
    put_f32(&mut bytes, 52, params.jitter_speed as f32);
    put_f32(&mut bytes, 56, params.sample_x as f32);
    put_f32(&mut bytes, 60, params.sample_y as f32);
    put_f32(
        &mut bytes,
        64,
        (frame_index as f64 / params.fps.max(1.0)) as f32,
    );
    put_u32(&mut bytes, 68, u32::from(params.mirror_x));
    put_u32(&mut bytes, 72, params.palette_colors.len().min(palette::CONTRACT.max_colors) as u32);
    put_u32(&mut bytes, 76, native_dither_matrix(&params.dither_mode).0);
    put_f32(&mut bytes, 80, params.dither_strength as f32);
    put_u32(&mut bytes, 84, params.dither_scale);
    put_f32(&mut bytes, 88, params.dither_bias as f32);
    put_u32(&mut bytes, 92, u32::from(params.dither_invert));
    put_u32(&mut bytes, 96, u32::from(params.bright_output));
    bytes
}

fn render_params_bytes(
    params: &NativeRenderParams,
    cols: u32,
    rows: u32,
    surface_width: u32,
    surface_height: u32,
    glyph_ramp_len: u32,
    opacity: f32,
) -> [u8; 128] {
    let mut bytes = [0u8; 128];
    put_u32(&mut bytes, 0, cols);
    put_u32(&mut bytes, 4, rows);
    put_u32(&mut bytes, 8, params.cell_width.max(1));
    put_u32(&mut bytes, 12, params.cell_height.max(1));
    put_u32(&mut bytes, 16, surface_width.max(1));
    put_u32(&mut bytes, 20, surface_height.max(1));
    put_u32(&mut bytes, 24, u32::from(native_render_uses_glyphs(params)));
    put_u32(&mut bytes, 28, glyph_ramp_len);
    put_u32(&mut bytes, 32, NATIVE_GLYPH_TILE_WIDTH);
    put_u32(&mut bytes, 36, NATIVE_GLYPH_TILE_HEIGHT);
    put_u32(&mut bytes, 40, u32::from(params.glyph_color_mode == "fixed"));
    put_u32(&mut bytes, 44, pack_rgb(params.glyph_color));
    put_u32(&mut bytes, 48, pack_rgb(params.background_color));
    put_f32(&mut bytes, 52, opacity.clamp(0.0, 1.0));
    put_u32(&mut bytes, 56, u32::from(cfg!(target_os = "windows")));
    for (index, value) in params.spatial.touch_uniforms(palette::now_ms()).into_iter().enumerate() {
        put_f32(&mut bytes, 64 + index * 4, value);
    }
    bytes
}

fn pack_rgb(color: [u8; 3]) -> u32 {
    color[0] as u32 | ((color[1] as u32) << 8) | ((color[2] as u32) << 16)
}

fn put_u32(bytes: &mut [u8], offset: usize, value: u32) {
    bytes[offset..offset + 4].copy_from_slice(&value.to_le_bytes());
}

fn put_f32(bytes: &mut [u8], offset: usize, value: f32) {
    bytes[offset..offset + 4].copy_from_slice(&value.to_le_bytes());
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn shared_shader_modules_accept_windows_line_endings() {
        for source in [
            include_str!("../../../renderers/shared/spatial-shader.wgsl.js"),
            include_str!("../../../renderers/shared/cell-color.wgsl.js"),
            include_str!("../../../renderers/shared/touch-geometry.wgsl.js"),
        ] {
            let unix = source.replace("\r\n", "\n");
            let windows = unix.replace('\n', "\r\n");
            assert_eq!(
                shared_wgsl_module(&windows).replace("\r\n", "\n"),
                shared_wgsl_module(&unix)
            );
        }
    }

    #[test]
    fn native_shaders_validate_with_coverage_mip_sampling() {
        for source in [cell_shader(), render_shader()] {
            let module = wgpu::naga::front::wgsl::parse_str(&source)
                .expect("native WGSL must parse on every build host");
            wgpu::naga::valid::Validator::new(
                wgpu::naga::valid::ValidationFlags::all(),
                wgpu::naga::valid::Capabilities::all(),
            ).validate(&module).expect("native shader bindings and mip loads must validate");
        }
    }

    #[test]
    fn tiny_cells_use_browser_max_coverage_masks() {
        let mut base = vec![0; 16 * 16];
        base[15 * 16 + 15] = 255;
        let levels = coverage_mips(&base, 16);
        assert_eq!(levels.iter().map(Vec::len).collect::<Vec<_>>(), [64, 16, 4, 1]);
        for level in levels {
            assert_eq!(level.iter().filter(|value| **value != 0).count(), 1);
            assert_eq!(level.last(), Some(&255));
        }
        assert_eq!(coverage_mips(&vec![0; 256], 16)[3], [0]);
    }

    #[test]
    fn source_upload_version_skips_only_identical_versioned_frames() {
        assert!(source_frame_needs_upload(None, Some(1)));
        assert!(!source_frame_needs_upload(Some(1), Some(1)));
        assert!(source_frame_needs_upload(Some(1), Some(2)));
        assert!(source_frame_needs_upload(Some(2), None));
    }

    #[test]
    fn surface_format_prefers_browser_canvas_unorm_encoding() {
        assert_eq!(
            preferred_surface_format(&[
                wgpu::TextureFormat::Bgra8UnormSrgb,
                wgpu::TextureFormat::Bgra8Unorm,
            ]),
            Some(wgpu::TextureFormat::Bgra8Unorm)
        );
        assert_eq!(
            preferred_surface_format(&[
                wgpu::TextureFormat::Rgba8UnormSrgb,
                wgpu::TextureFormat::Rgba8Unorm,
            ]),
            Some(wgpu::TextureFormat::Rgba8Unorm)
        );
        assert_eq!(
            preferred_surface_format(&[wgpu::TextureFormat::Bgra8UnormSrgb]),
            Some(wgpu::TextureFormat::Bgra8UnormSrgb)
        );
    }

    #[test]
    fn cell_params_match_webgpu_uniform_layout() {
        let params = NativeRenderParams {
            loop_media: true,
            pause_media: false,
            cols: 80,
            rows: 0,
            auto_rows: true,
            fps: 24.0,
            saturation_boost: 1.4,
            contrast_boost: 1.2,
            brightness: 1.0,
            bright_output: true,
            gamma: 1.0,
            bg_blend: 0.3,
            quantize_bits: 2,
            palette_id: "none".to_string(),
            palette_mapping: "nearest".to_string(),
            palette_colors: Vec::new(),
            palette_luminance_order: Vec::new(),
            palette_cycle_ranges: Vec::new(),
            palette_cycle_mode: "off".to_string(),
            palette_cycle_amount: 1.0,
            palette_cycle_transport: palette::Transport::default(),
            spatial: spatial::Params::default(),
            dither_mode: "none".to_string(),
            dither_strength: 0.45,
            dither_scale: 1,
            dither_bias: 0.0,
            dither_invert: false,
            jitter_amount: 0.6,
            jitter_speed: 1.0,
            sample_x: 0.5,
            sample_y: 0.5,
            cell_width: 2,
            cell_height: 3,
            aspect_correction: 1.0,
            mirror_x: true,
            pixel: false,
            solid_mode: false,
            glyph_mode: true,
            charset: "point-click".to_string(),
            charset_ramp: String::new(),
            glyph_depth: 96,
            glyph_offset: 0,
            glyph_reverse: false,
            glyph_color_mode: "source".to_string(),
            glyph_color: [255, 255, 255],
            background_color: [3, 4, 5],
            atlas_style: "neutral".to_string(),
            font_family: "Courier New".to_string(),
            min_glyph_intensity: 180,
            native_wtf_active: false,
            wtf_visibility_guard: false,
            audio_reactive_active: false,
            audio_reactive_source: String::new(),
            audio_reactive_preset: "pulse-reactor".to_string(),
            audio_reactive_sensitivity: 9.0,
            audio_reactive_beat_amount: 2.05,
            audio_reactive_bass_amount: 1.48,
            audio_reactive_mid_amount: 1.34,
            audio_reactive_treble_amount: 1.38,
            audio_reactive_flux_amount: 1.52,
            audio_reactive_presence_amount: 1.28,
            audio_reactive_density_dampening: 0.14,
            audio_reactive_noise_floor: 0.005,
        };
        let frame = DecodedRgbFrame {
            alpha: None,            index: 0,
            width: 640,
            height: 360,
            data: vec![0; 640 * 360 * 3],
        };
        let bytes = cell_params_bytes(&frame, &params, 80, 45, 12);

        assert_eq!(u32::from_le_bytes(bytes[0..4].try_into().unwrap()), 640);
        assert_eq!(u32::from_le_bytes(bytes[8..12].try_into().unwrap()), 80);
        assert_eq!(u32::from_le_bytes(bytes[44..48].try_into().unwrap()), 2);
        assert_eq!(u32::from_le_bytes(bytes[68..72].try_into().unwrap()), 1);
        assert_eq!(bytes.len(), 112);
        assert_eq!(u32::from_le_bytes(bytes[96..100].try_into().unwrap()), 1);

        let glyph_ramp_len = native_glyph_ramp_ids(&params).len() as u32;
        let glyph_key = glyph_feature_key(&params);
        let mut live_only_change = params.clone();
        live_only_change.brightness = 1.7;
        assert_eq!(glyph_feature_key(&live_only_change), glyph_key);
        let mut glyph_change = params.clone();
        glyph_change.glyph_depth = 12;
        assert_ne!(glyph_feature_key(&glyph_change), glyph_key);
        let render_bytes = render_params_bytes(&params, 80, 45, 1920, 1080, glyph_ramp_len, 1.0);
        assert_eq!(
            u32::from_le_bytes(render_bytes[24..28].try_into().unwrap()),
            1
        );
        assert_eq!(
            u32::from_le_bytes(render_bytes[28..32].try_into().unwrap()),
            glyph_ramp_len
        );
        assert_eq!(
            u32::from_le_bytes(render_bytes[32..36].try_into().unwrap()),
            16
        );
        assert_eq!(
            u32::from_le_bytes(render_bytes[36..40].try_into().unwrap()),
            16
        );
        assert_eq!(render_bytes.len(), 128);
        let mut custom = params.clone();
        custom.spatial = spatial::Params::from_input(&serde_json::from_value(serde_json::json!({
            "touchEffect":"ripple", "touchPower":3, "touchDepth":0.25, "touchStyle":"tiles",
            "sceneClockMs":4200, "sceneView":[0.5,0.125,0.25,-0.1,50], "sceneTouch":{"x":0.125,"y":1.2,"start":1000,"frozen":1500}
        })).unwrap());
        let bytes = render_params_bytes(&custom, 80, 45, 1920, 1080, glyph_ramp_len, 1.0);
        let values: Vec<_> = bytes[64..].chunks_exact(4).map(|b| f32::from_le_bytes(b.try_into().unwrap())).collect();
        assert_eq!(values, [4., 2., 0.25, 1., 0.125, 1., 0.5, 0., 0.5, 0.125, 0.25, -0.1, 4., 0., 0., 0.]);
    }
}

fn render_shader() -> String {
    RENDER_PASS_WGSL.replace("__TOUCH__", shared_wgsl_module(include_str!("../../../renderers/shared/touch-geometry.wgsl.js")))
}

fn cell_shader() -> String {
    CELL_PASS_WGSL.replace("__SPATIAL__", shared_wgsl_module(include_str!("../../../renderers/shared/spatial-shader.wgsl.js")))
        .replace("__PALETTE_CAPACITY__", &palette::CONTRACT.max_colors.to_string())
        .replace("__CELL_COLOR__", shared_wgsl_module(include_str!("../../../renderers/shared/cell-color.wgsl.js")))
}

fn shared_wgsl_module(source: &str) -> &str {
    source.trim().split_once('`')
        .and_then(|(_, body)| body.strip_suffix("`;"))
        .expect("shared WGSL module envelope")
}

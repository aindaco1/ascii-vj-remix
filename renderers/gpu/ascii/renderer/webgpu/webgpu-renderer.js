import touchGeometry from '../../../../shared/touch-geometry.wgsl.js';
import { TOUCH_FLOATS, touchUniforms } from '../../../../shared/touch.js';
import { spatialWGSL } from '../../../../shared/spatial-shader.js';
import { SPATIAL_UNIFORM_FLOATS, spatialParams, fillSpatialUniforms } from '../../../../shared/spatial.js';
import { activeGlyphRamp } from '../../../../shared/character-sets.js';
import { uploadStaticImage } from '../../../../shared/canvas-readback.js';
import { cachedGpuPipeline } from '../../../../shared/gpu-pipeline-cache.js';
import cellColorWGSL from '../../../../shared/cell-color.wgsl.js';
import { fillPaletteDisplay, paletteCycleParams } from '../../../../shared/palette-cycling.js';
/**
 * WebGPU ASCII Renderer
 * GPU-accelerated ASCII rendering supporting both video and image sources.
 *
 * Video: uses importExternalTexture() per-frame
 * Image: uploads once via copyExternalImageToTexture(), samples texture_2d<f32>
 */

import {
    DITHER_MATRICES,
    PALETTE_LUT_SIZE,
    MAX_PALETTE_COLORS,
    getPaletteLut,
    paletteById
} from '../../../../shared/palettes.js';
import { syncNativePreviewGeometry } from '../../../../shared/native-preview-geometry.js';
import {
    GLYPH_RAMP_LIMIT,
    GLYPH_RAMP_TEXTURE_COLUMNS,
    GLYPH_RAMP_TEXTURE_HEIGHT,
    GLYPH_RAMP_TEXTURE_ROW_HEIGHT,
    GLYPH_RAMP_TEXTURE_WIDTH,
    buildGlyphRampTexture,
    glyphAtlasPagesForRamp,
    glyphRampCodePoints,
    glyphResourceInputKey,
    loadGlyphAtlasPage
} from '../../../../shared/glyph-atlas.js';

// Compute shader for VIDEO sources (texture_external)
const CELL_PASS_VIDEO_WGSL = `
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
    paletteColors: array<vec4<f32>, ${MAX_PALETTE_COLORS}>,
    ditherValues: array<f32, 64>,
};

@group(0) @binding(0) var srcTex: texture_external;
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
    return textureLoad(srcTex, at).rgb;
}
fn sceneCoverage(uv: vec2f) -> f32 {
    var sampleUV = clamp(uv, vec2f(0.0), vec2f(0.999999));
    if (params.mirrorX != 0u) { sampleUV.x = 1.0 - sampleUV.x; }
    let at = clamp(vec2<i32>(sampleUV * vec2f(f32(params.srcW), f32(params.srcH))), vec2<i32>(0), vec2<i32>(i32(params.srcW)-1, i32(params.srcH)-1));
    return textureLoad(srcTex, at).a;
}
fn sceneHistory(uv: vec2f) -> vec4f {
    if (effect(5).y < 0.5 || uv.x < 0.0 || uv.y < 0.0 || uv.x >= 1.0 || uv.y >= 1.0) { return vec4f(0.0); }
    return textureLoad(historyTex, vec2<i32>(uv * vec2f(f32(params.cols), f32(params.rows))), 0);
}

${spatialWGSL}
${cellColorWGSL}
@compute @workgroup_size(8, 8)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
    let cx = gid.x;
    let cy = gid.y;
    if (cx >= params.cols || cy >= params.rows) { return; }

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

    let c = textureLoad(srcTex, vec2<i32>(sampleX, sampleY));
    let uv = (vec2f(f32(cx), f32(cy)) + 0.5) / vec2f(f32(params.cols), f32(params.rows));
    var sample = SceneSample(c.rgb, 0.0);
    if (effect(0).x > 0.0) { sample = sceneSample(uv); }
    let boosted = sceneFinish(processColor(sample.color, cx, cy), uv, sample.glyph);

    textureStore(colorOut, vec2<i32>(i32(cx), i32(cy)), boosted);
    textureStore(historyOut, vec2<i32>(i32(cx), i32(cy)), boosted);
    textureStore(coverageOut, vec2<i32>(i32(cx), i32(cy)), vec4f(sceneCoverageFinish(c.a, uv), 0.0, 0.0, 0.0));
}
`;

// Compute shader for IMAGE sources (texture_2d<f32>)
// Adds a time-based jitter to the sample point so the image animates like a living ASCII display
const CELL_PASS_IMAGE_WGSL = `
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
    paletteColors: array<vec4<f32>, ${MAX_PALETTE_COLORS}>,
    ditherValues: array<f32, 64>,
};

@group(0) @binding(0) var srcTex: texture_2d<f32>;
@group(0) @binding(1) var colorOut: texture_storage_2d<rgba8unorm, write>;
@group(0) @binding(2) var<uniform> params: Params;
@group(0) @binding(3) var<storage, read> paletteLut: array<u32>;
@group(0) @binding(4) var<storage, read> features: FeatureData;

// Simple hash for per-cell pseudo-random jitter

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

${spatialWGSL}
${cellColorWGSL}
@compute @workgroup_size(8, 8)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
    let cx = gid.x;
    let cy = gid.y;
    if (cx >= params.cols || cy >= params.rows) { return; }

    // Per-cell jitter: offset sample point within the cell each frame
    let cellW = f32(params.srcW) / f32(params.cols);
    let cellH = f32(params.srcH) / f32(params.rows);
    let seed = vec2<f32>(f32(cx) + params.time * params.jitterSpeed * 7.13, f32(cy) + params.time * params.jitterSpeed * 11.71);
    let jitterX = (hash(seed) - 0.5) * cellW * params.jitterAmount;
    let jitterY = (hash(seed + vec2<f32>(37.0, 91.0)) - 0.5) * cellH * params.jitterAmount;

    let baseCenterX = (f32(cx) + params.sampleX) * f32(params.srcW) / f32(params.cols);
    let baseCenterY = (f32(cy) + params.sampleY) * f32(params.srcH) / f32(params.rows);
    var sampleX = clamp(i32(baseCenterX + jitterX), 0, i32(params.srcW) - 1);
    if (params.mirrorX != 0u) {
        sampleX = i32(params.srcW) - 1 - sampleX;
    }
    let sampleY = clamp(i32(baseCenterY + jitterY), 0, i32(params.srcH) - 1);

    let c = textureLoad(srcTex, vec2<i32>(sampleX, sampleY), 0);

    let uv = (vec2f(f32(cx), f32(cy)) + 0.5) / vec2f(f32(params.cols), f32(params.rows));
    var sample = SceneSample(c.rgb, 0.0);
    if (effect(0).x > 0.0) { sample = sceneSample(uv); }
    let boosted = sceneFinish(processColor(sample.color, cx, cy), uv, sample.glyph);

    textureStore(colorOut, vec2<i32>(i32(cx), i32(cy)), boosted);
    textureStore(historyOut, vec2<i32>(i32(cx), i32(cy)), boosted);
    textureStore(coverageOut, vec2<i32>(i32(cx), i32(cy)), vec4f(sceneCoverageFinish(c.a, uv), 0.0, 0.0, 0.0));
}
`;

// Render pass (shared for both video and image)
const RENDER_PASS_WGSL = `
${touchGeometry}
struct VertexOutput {
    @builtin(position) position: vec4<f32>,
    @location(0) texCoord: vec2<f32>,
    @location(1) light: f32,
};

@vertex
fn vertexMain(@builtin(vertex_index) vertexIndex: u32, @builtin(instance_index) instance: u32) -> VertexOutput {
    if (params.touch.x > 0.0) {
        let cell = vec2i(i32(instance % params.cols), i32(instance / params.cols));
        let v = touchVertex(i32(vertexIndex), vec2f(cell), vec2f(f32(params.cols), f32(params.rows)),
            f32(params.canvasW) / f32(params.canvasH), textureLoad(cellColorTex, cell, 0).rgb, params.touch, params.hit, params.camera, params.zoom);
        return VertexOutput(v.position, v.uv, v.light);
    }
    var positions = array<vec2<f32>, 3>(
        vec2<f32>(-1.0, -3.0),
        vec2<f32>(-1.0, 1.0),
        vec2<f32>(3.0, 1.0)
    );
    var texCoords = array<vec2<f32>, 3>(
        vec2<f32>(0.0, 2.0),
        vec2<f32>(0.0, 0.0),
        vec2<f32>(2.0, 0.0)
    );

    var output: VertexOutput;
    output.position = vec4<f32>(positions[vertexIndex], 0.0, 1.0);
    output.texCoord = texCoords[vertexIndex];
    output.light = 1.0;
    return output;
}

struct RenderParams {
    cols: u32,
    rows: u32,
    cellW: u32,
    cellH: u32,
    canvasW: u32,
    canvasH: u32,
    glyphMode: u32,
    glyphCount: u32,
    glyphColorMode: u32,
    glyphColor: u32,
    backgroundColor: u32,
    _pad0: u32,
    _pad1: u32,
    _pad2: u32,
    touch: vec4f,
    hit: vec4f,
    camera: vec4f,
    zoom: f32,
};

@group(0) @binding(0) var cellColorTex: texture_2d<f32>;
@group(0) @binding(1) var<uniform> params: RenderParams;
@group(0) @binding(2) var glyphAtlasTex: texture_2d<f32>;
@group(0) @binding(3) var coverageTex: texture_2d<f32>;

fn unpackColor(value: u32) -> vec3<f32> {
    return vec3<f32>(
        f32(value & 255u),
        f32((value >> 8u) & 255u),
        f32((value >> 16u) & 255u)
    ) / 255.0;
}

@fragment
fn fragmentMain(@location(0) texCoord: vec2<f32>, @location(1) light: f32) -> @location(0) vec4<f32> {
    let pixelX = texCoord.x * f32(params.canvasW);
    let pixelY = texCoord.y * f32(params.canvasH);

    let cellX = u32(pixelX) / params.cellW;
    let cellY = u32(pixelY) / params.cellH;
    let cx = min(cellX, params.cols - 1u);
    let cy = min(cellY, params.rows - 1u);

    let cell = textureLoad(cellColorTex, vec2<i32>(i32(cx), i32(cy)), 0);
    let coverage = textureLoad(coverageTex, vec2<i32>(i32(cx), i32(cy)), 0).r;
    if (params.touch.x > 0.0 && coverage <= 0.0) { discard; }
    if (light < 0.9 || params.glyphMode == 0u || params.glyphCount == 0u) {
        return vec4<f32>(cell.rgb * light * coverage, coverage);
    }
    let localX = pixelX - f32(cellX * params.cellW);
    let localY = pixelY - f32(cellY * params.cellH);
    let minCellSize = max(min(params.cellW, params.cellH), 1u);
    var glyphMip = 0u;
    var glyphTileSize = 16u;
    if (minCellSize <= 8u) { glyphMip = 1u; glyphTileSize = 8u; }
    if (minCellSize <= 4u) { glyphMip = 2u; glyphTileSize = 4u; }
    if (minCellSize <= 2u) { glyphMip = 3u; glyphTileSize = 2u; }
    if (minCellSize <= 1u) { glyphMip = 4u; glyphTileSize = 1u; }
    let glyphX = min(u32(localX / f32(max(params.cellW, 1u)) * f32(glyphTileSize)), glyphTileSize - 1u);
    let glyphY = min(u32(localY / f32(max(params.cellH, 1u)) * f32(glyphTileSize)), glyphTileSize - 1u);
    let rampIndex = min(u32(clamp(cell.a, 0.0, 0.99999) * f32(params.glyphCount)), params.glyphCount - 1u);
    let rampColumn = rampIndex % ${GLYPH_RAMP_TEXTURE_COLUMNS}u;
    let rampRow = rampIndex / ${GLYPH_RAMP_TEXTURE_COLUMNS}u;
    var atlasY = rampRow * ${GLYPH_RAMP_TEXTURE_ROW_HEIGHT}u + glyphY;
    if (glyphMip == 1u) { atlasY += 16u; }
    if (glyphMip == 2u) { atlasY += 24u; }
    if (glyphMip == 3u) { atlasY += 28u; }
    if (glyphMip == 4u) { atlasY += 30u; }
    let atlasX = rampColumn * 16u + glyphX;
    let alpha = textureLoad(glyphAtlasTex, vec2<i32>(i32(atlasX), i32(atlasY)), 0).r;
    if (alpha <= 0.5) {
        return vec4<f32>(unpackColor(params.backgroundColor) * coverage, coverage);
    }
    let foreground = select(cell.rgb, unpackColor(params.glyphColor), params.glyphColorMode == 1u);
    return vec4<f32>(foreground * coverage, coverage);
}
`;

function packedColor(value, fallback = '#030405') {
    const match = /^#([0-9a-f]{6})$/i.exec(String(value || '')) || /^#([0-9a-f]{6})$/i.exec(fallback);
    const rgb = Number.parseInt(match[1], 16);
    return (rgb >> 16 & 255) | (rgb & 0xff00) | ((rgb & 255) << 16);
}

export class WebGPURenderer {
    constructor(options = {}) {
        this.device = options.device;
        this.onRuntimeFailure = options.onRuntimeFailure;
        this.failedFrames = 0;
        this.deviceLoss = options.deviceLoss;
        this.onDeviceLost = () => {
            const reason = this.deviceLoss.reason === 'destroyed' ? 'destroyed' : 'unknown';
            this._failRuntime(new Error('WebGPU device lost'), 'device-lost', reason);
        };
        this.source = options.source; // MediaSource object
        this.targetElement = options.targetElement;

        this.cols = options.cols || 120;
        this.fps = options.fps || 24;
        this.frameInterval = 1000 / this.fps;
        this.saturationBoost = options.saturationBoost ?? 1.4;
        this.contrastBoost = options.contrastBoost ?? 1.0;
        this.brightness = options.brightness ?? 1.0;
        this.brightOutput = options.brightOutput === true;
        this.gamma = options.gamma || 1.0;
        this.bgBlend = options.bgBlend || 0;
        this.quantizeBits = options.quantizeBits || 0;
        Object.assign(this, paletteCycleParams(options), spatialParams(options));
        this.spatialData = new Float32Array(SPATIAL_UNIFORM_FLOATS);
        this.spatialState = {};
        this.paletteDisplay = new Float32Array(MAX_PALETTE_COLORS * 4);
        this.paletteDisplayLast = new Float32Array(MAX_PALETTE_COLORS * 4).fill(-1);
        this.paletteLutUpdates = 0;
        this.paletteDisplayUpdates = 0;
        this.paletteId = options.paletteId || 'none';
        this.paletteMapping = options.paletteMapping || 'nearest';
        this.ditherMode = options.ditherMode || 'none';
        this.ditherStrength = options.ditherStrength ?? 0.45;
        this.ditherScale = options.ditherScale || 1;
        this.ditherBias = options.ditherBias || 0;
        this.ditherInvert = options.ditherInvert === true;
        this.solidMode = options.solidMode === true;
        this.glyphMode = options.glyphMode !== false;
        this.charset = options.charset || 'point-click';
        this.customGlyphRamp = options.customGlyphRamp || '';
        this.glyphDepth = options.glyphDepth || GLYPH_RAMP_LIMIT;
        this.glyphOffset = options.glyphOffset || 0;
        this.glyphReverse = options.glyphReverse === true;
        this.glyphColorMode = options.glyphColorMode || 'source';
        this.glyphColor = options.glyphColor || '#ffffff';
        this.backgroundColor = options.backgroundColor || '#030405';
        this.jitterAmount = options.jitterAmount || 0;
        this.jitterSpeed = options.jitterSpeed || 1;
        this.sampleX = options.sampleX ?? 0.5;
        this.sampleY = options.sampleY ?? 0.5;
        this.rowsOverride = options.rows || 0;
        this.autoRows = options.autoRows !== false;
        this.aspectCorrection = options.aspectCorrection || 1;
        this.smoothing = options.smoothing !== false;
        this.cellWidth = options.cellWidth || 8;
        this.cellHeight = options.cellHeight || 12;
        this.mirrorX = options.mirrorX === true;
        this.opaqueCanvas = options.opaqueCanvas === true;

        this.running = false;
        this.animationId = null;
        this.frameTimer = null;
        this.window = window;
        this.lastFrameTime = 0;
        this.lastRafAt = 0;
        this.initialized = false;
        this.fpsFrameCount = 0;
        this.lastFpsUpdate = 0;
        this.currentFps = 0;

        this.canvas = null;
        this.context = null;
        this.cellColorTexture = null;
        this.cellColorView = null;
        this.videoComputePipeline = null;
        this.imageComputePipeline = null;
        this.renderPipeline = null;
        this.paramsBuffer = null;
        this.renderParamsBuffer = null;
        this.paletteLutBuffer = null;
        this.featureBuffer = null;
        this.imageComputeBindGroup = null;
        this.renderBindGroup = null;
        this.paramsData = new ArrayBuffer(112);
        this.paramsView = new DataView(this.paramsData);
        this.renderData = new ArrayBuffer(64 + TOUCH_FLOATS * 4);
        this.touchData = new Float32Array(this.renderData, 64, TOUCH_FLOATS);
        this.renderView = new DataView(this.renderData);
        this.featureResourceKey = '';
        this.glyphInputKey = '';
        this.glyphResourceKey = '';
        this.glyphRampLength = 0;
        this.loadedGlyphPages = new Set();
        this.glyphAtlasTexture = null;
        this.glyphAtlasView = null;

        // Image-specific: static source texture (uploaded once)
        this.imageSourceTexture = null;
        this.imageSourceView = null;
        this.frameCount = 0;

        this.rows = 0;
        this.canvasWidth = 0;
        this.canvasHeight = 0;
    }

    async init() {
        if (!this.device) throw new Error('WebGPU device not provided');

        const doc = this.targetElement.ownerDocument || document;
        this.window = doc.defaultView || window;
        this.canvas = doc.createElement('canvas');
        this.canvas.className = 'ascii-canvas';
        this.targetElement.innerHTML = '';
        this.targetElement.appendChild(this.canvas);

        this._updateDimensions();

        this.context = this.canvas.getContext('webgpu');
        const format = navigator.gpu.getPreferredCanvasFormat();
        this.context.configure({
            device: this.device,
            format: format,
            alphaMode: this.opaqueCanvas ? 'opaque' : 'premultiplied'
        });

        this.usesExternalVideoTexture = Boolean(this.source.isVideo && !this.source.canvas);

        // Compile once per device/source kind and presentation format. Driver
        // compilation runs asynchronously so opening output keeps the UI live.
        const computeKey = this.usesExternalVideoTexture ? 'spatial-video' : 'spatial-image';
        const compute = cachedGpuPipeline(this.device, computeKey, () => {
            const module = this.device.createShaderModule({code: this.usesExternalVideoTexture ? CELL_PASS_VIDEO_WGSL : CELL_PASS_IMAGE_WGSL});
            return this.device.createComputePipelineAsync({layout: 'auto', compute: {module, entryPoint: 'main'}});
        });
        const render = touch => cachedGpuPipeline(this.device, `render:${format}:${touch}`, () => {
            const module = this.device.createShaderModule({code: RENDER_PASS_WGSL});
            return this.device.createRenderPipelineAsync({layout: 'auto',
                vertex: {module, entryPoint: 'vertexMain'},
                fragment: {module, entryPoint: 'fragmentMain', targets: [{format}]},
                depthStencil: touch ? {format: 'depth24plus', depthWriteEnabled: true, depthCompare: 'less'} : undefined,
                primitive: {topology: 'triangle-list'}});
        });
        const [computePipeline, renderPipeline, touchPipeline] = await Promise.all([
            compute, render(false), render(true), this.usesExternalVideoTexture ? null : this._uploadImageTexture()
        ]);
        if (this.usesExternalVideoTexture) this.videoComputePipeline = computePipeline;
        else this.imageComputePipeline = computePipeline;
        this.flatPipeline = this.renderPipeline = renderPipeline;
        this.touchPipeline = touchPipeline;

        this._createCellTexture();

        this.spatialBuffer = this.device.createBuffer({ size: this.spatialData.byteLength, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
        this.paramsBuffer = this.device.createBuffer({
            size: 112,
            usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST
        });

        this.renderParamsBuffer = this.device.createBuffer({
            size: this.renderData.byteLength,
            usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST
        });

        this.paletteLutBuffer = this.device.createBuffer({
            size: PALETTE_LUT_SIZE * Uint32Array.BYTES_PER_ELEMENT,
            usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST
        });

        this.featureBuffer = this.device.createBuffer({
            size: MAX_PALETTE_COLORS * 16 + 64 * Float32Array.BYTES_PER_ELEMENT,
            usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST
        });

        this.glyphAtlasTexture = this.device.createTexture({
            size: [GLYPH_RAMP_TEXTURE_WIDTH, GLYPH_RAMP_TEXTURE_HEIGHT, 1],
            format: 'rgba8unorm',
            usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT
        });
        this.glyphAtlasView = this.glyphAtlasTexture.createView();

        this.syncFeatureResources(true, false);
        await this.syncGlyphResources(true);

        this._createStableBindGroups();

        this.initialized = true;
        console.log(`[WebGPU] ${this.source.type} source, ${this.cols}x${this.rows} cells, ${this.canvasWidth}x${this.canvasHeight}px`);
    }

    async _uploadImageTexture() {
        const w = this.source.width;
        const h = this.source.height;

        this.imageSourceTexture = this.device.createTexture({
            size: [w, h],
            format: 'rgba8unorm',
            usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT
        });
        this.imageSourceView = this.imageSourceTexture.createView();
        this.imageSourceSize = [w, h];
        this.imageComputeBindGroup = null;

        uploadStaticImage(this.source,
            source => this.device.queue.copyExternalImageToTexture({source}, {texture: this.imageSourceTexture}, [w, h]),
            pixels => this.device.queue.writeTexture({texture: this.imageSourceTexture}, pixels,
                {bytesPerRow: w * 4, rowsPerImage: h}, [w, h]));

        console.log(`[WebGPU] Image texture uploaded: ${w}x${h}`);
    }

    _copyImageSourceToTexture() {
        if (!this.imageSourceTexture) return;
        const sourceEl = this.source.canvas || this.source.element;
        if (!sourceEl) return;
        if ((this.source.isNativeOutputPreview || this.source.isDynamicDimensions)
            && (this.imageSourceSize?.[0] !== this.source.width || this.imageSourceSize?.[1] !== this.source.height)) {
            this.imageSourceTexture.destroy();
            // This method performs its upload synchronously; the async signature
            // is retained for ordinary image initialization.
            void this._uploadImageTexture();
            this.syncNativePreviewGeometry();
            this._createStableBindGroups();
            return;
        }
        this.device.queue.copyExternalImageToTexture(
            { source: sourceEl },
            { texture: this.imageSourceTexture },
            [this.source.width, this.source.height]
        );
    }

    _updateDimensions() {
        const sw = this.source.width || 640;
        const sh = this.source.height || 480;
        this.rows = this.autoRows
            ? Math.max(1, Math.round(this.cols * (sh / sw) * (this.cellWidth / this.cellHeight) * this.aspectCorrection))
            : Math.max(1, Math.round(this.rowsOverride || this.rows || 1));
        this.canvasWidth = this.cols * this.cellWidth;
        this.canvasHeight = this.rows * this.cellHeight;
        if (this.canvas) {
            this.canvas.width = this.canvasWidth;
            this.canvas.height = this.canvasHeight;
            this.canvas.style.aspectRatio = `${sw} / ${sh}`;
            this.canvas.style.width = '100%';
            this.canvas.style.height = 'auto';
            this.canvas.style.maxWidth = '100%';
            this.canvas.style.maxHeight = '100%';
            this.canvas.style.imageRendering = 'pixelated';
        }
    }

    syncNativePreviewGeometry(params = this.nativePreviewParams) {
        syncNativePreviewGeometry(this, params);
    }

    _createCellTexture() {
        this.frameGlyphRamp = null;
        if (this.cellColorTexture) this.cellColorTexture.destroy();
        this.cellColorTexture = this.device.createTexture({
            size: [this.cols, this.rows],
            format: 'rgba8unorm',
            usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_SRC
        });
        this.cellColorView = this.cellColorTexture.createView();
        this.historyTexture?.destroy();
        this.historyTexture = this.device.createTexture({size: [this.cols, this.rows], format: 'rgba16float', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.STORAGE_BINDING});
        this.historyView = this.historyTexture.createView();
        this.nextHistoryTexture?.destroy();
        this.nextHistoryTexture = this.device.createTexture({size: [this.cols, this.rows], format: 'rgba16float', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.STORAGE_BINDING});
        this.nextHistoryView = this.nextHistoryTexture.createView();
        this.coverageTexture?.destroy(); this.nextCoverageTexture?.destroy();
        const coverage = () => this.device.createTexture({size: [this.cols, this.rows], format: 'rgba16float', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.COPY_SRC});
        this.coverageTexture = coverage(); this.nextCoverageTexture = coverage();
        this.coverageView = this.coverageTexture.createView(); this.nextCoverageView = this.nextCoverageTexture.createView();
        this.spatialState = {};
        this.imageComputeBindGroup = null;
        this.renderBindGroup = null;
    }

    _createStableBindGroups() {
        if (!this.cellColorView || !this.paramsBuffer || !this.renderParamsBuffer) return;
        const renderBind = coverage => this.device.createBindGroup({layout: this.renderPipeline.getBindGroupLayout(0), entries: [
            {binding: 0, resource: this.cellColorView}, {binding: 1, resource: {buffer: this.renderParamsBuffer}},
            {binding: 2, resource: this.glyphAtlasView}, {binding: 3, resource: coverage}
        ]});
        this.renderBindGroup = renderBind(this.nextCoverageView);
        this.nextRenderBindGroup = renderBind(this.coverageView);
        if (!this.usesExternalVideoTexture && this.imageComputePipeline && this.imageSourceView) {
            const bind = (read, write, coverageRead, coverageWrite) => this.device.createBindGroup({
                layout: this.imageComputePipeline.getBindGroupLayout(0),
                entries: [
                    { binding: 0, resource: this.imageSourceView },
                    { binding: 1, resource: this.cellColorView },
                    { binding: 2, resource: { buffer: this.paramsBuffer } },
                    { binding: 3, resource: { buffer: this.paletteLutBuffer } },
                    { binding: 4, resource: { buffer: this.featureBuffer } },
                    { binding: 5, resource: { buffer: this.spatialBuffer } },
                    { binding: 6, resource: read },
                    { binding: 7, resource: write },
                    { binding: 8, resource: coverageRead }, { binding: 9, resource: coverageWrite }
                ]
            });
            this.imageComputeBindGroup = bind(this.historyView, this.nextHistoryView, this.coverageView, this.nextCoverageView);
            this.nextImageComputeBindGroup = bind(this.nextHistoryView, this.historyView, this.nextCoverageView, this.coverageView);
        }
    }

    syncFeatureResources(force = false, syncGlyphs = true) {
        if (!this.device || !this.paletteLutBuffer || !this.featureBuffer) return;
        const key = `${this.paletteId}:${this.paletteMapping}`;
        if (force || key !== this.featureResourceKey) {
            this.featureResourceKey = key;
            const lut8 = getPaletteLut(this.paletteId, this.paletteMapping);
            const lut32 = new Uint32Array(PALETTE_LUT_SIZE);
            if (lut8) lut32.set(lut8);
            this.device.queue.writeBuffer(this.paletteLutBuffer, 0, lut32);
            this.paletteLutUpdates++;
        }
        if (force || this.ditherResourceKey !== this.ditherMode) {
            this.ditherResourceKey = this.ditherMode;
            const matrix = DITHER_MATRICES[this.ditherMode];
            const values = new Float32Array(64);
            if (matrix) matrix.values.forEach((value, i) => { values[i] = (value + 0.5) / matrix.values.length - 0.5; });
            this.device.queue.writeBuffer(this.featureBuffer, MAX_PALETTE_COLORS * 16, values);
        }
        this.syncPaletteDisplay(force);
        if (syncGlyphs) void this.syncGlyphResources(force);
    }

    syncPaletteDisplay(force = false) {
        fillPaletteDisplay(this.paletteDisplay, paletteById(this.paletteId), this);
        if (!force && this.paletteDisplay.every((value, i) => value === this.paletteDisplayLast[i])) return;
        this.device.queue.writeBuffer(this.featureBuffer, 0, this.paletteDisplay);
        this.paletteDisplayLast.set(this.paletteDisplay);
        this.paletteDisplayUpdates++;
    }

    async syncGlyphResources(force = false) {
        if (!this.device || !this.glyphAtlasTexture) return;
        const inputKey = glyphResourceInputKey(this);
        if (!force && inputKey === this.glyphInputKey) return;
        this.glyphInputKey = inputKey;
        const ramp = glyphRampCodePoints(this);
        this.glyphRampLength = ramp.length;
        const enabled = this.glyphMode && !this.solidMode && ramp.length > 0;
        const key = `${enabled}:${Array.from(ramp).join(',')}:${this.glyphColorMode}:${this.glyphColor}:${this.backgroundColor}`;
        if (!force && key === this.glyphResourceKey) return;
        this.glyphResourceKey = key;
        this.uploadedGlyphRamp = null;

        if (!enabled) {
            this.loadedGlyphPages.clear();
            return;
        }

        const pages = glyphAtlasPagesForRamp(ramp);
        let entries;
        try {
            entries = await Promise.all(pages.map(async (page) => [
                page,
                await loadGlyphAtlasPage(page, this.targetElement.ownerDocument || document)
            ]));
        } catch (error) {
            console.warn('[WebGPU] Glyph ramp texture unavailable:', error);
            return;
        }
        if (!this.glyphAtlasTexture || this.glyphResourceKey !== key) return;
        const pixels = buildGlyphRampTexture(ramp, new Map(entries));
        this.device.queue.writeTexture(
            { texture: this.glyphAtlasTexture },
            pixels,
            {
                bytesPerRow: GLYPH_RAMP_TEXTURE_WIDTH * 4,
                rowsPerImage: GLYPH_RAMP_TEXTURE_HEIGHT
            },
            [GLYPH_RAMP_TEXTURE_WIDTH, GLYPH_RAMP_TEXTURE_HEIGHT, 1]
        );
        this.uploadedGlyphRamp = ramp;
        if (this.glyphResourceKey === key) this.loadedGlyphPages = new Set(pages);
    }

    _renderFrame() {
        if (!this.initialized) return;

        const video = this.usesExternalVideoTexture ? this.source.element : null;
        if (video && video.readyState < 2) return;
        // Hold the decoded frame through submission. Importing an HTML video
        // directly gives WebKit ownership of a short-lived, cached texture.
        let frame = null;
        if (video && typeof this.window.VideoFrame === 'function') {
            try { frame = new this.window.VideoFrame(video); }
            catch (error) {
                if (error?.name === 'InvalidStateError') return; // Decoder is between frames.
                throw error;
            }
        }
        try { this._renderSourceFrame(frame || video); }
        finally { frame?.close(); }
    }

    _renderSourceFrame(videoSource) {

        if ((this.source.isNativeOutputPreview || this.source.isDynamicDimensions)) this.syncNativePreviewGeometry();

        this.syncPaletteDisplay();
        fillSpatialUniforms(this.spatialData, this, this.cols, this.rows, [...activeGlyphRamp(this)].length, this.spatialState);
        this.device.queue.writeBuffer(this.spatialBuffer, 0, this.spatialData);

        const sw = this.source.width || 640;
        const sh = this.source.height || 480;

        // Update params
        const pv = this.paramsView;
        pv.setUint32(0, sw, true);
        pv.setUint32(4, sh, true);
        pv.setUint32(8, this.cols, true);
        pv.setUint32(12, this.rows, true);
        const srcCellW = Math.floor(sw / this.cols);
        const srcCellH = Math.floor(sh / this.rows);
        pv.setUint32(16, srcCellW, true);
        pv.setUint32(20, srcCellH, true);
        pv.setFloat32(24, this.saturationBoost, true);
        pv.setFloat32(28, this.contrastBoost, true);
        pv.setFloat32(32, this.brightness, true);
        pv.setFloat32(36, this.gamma, true);
        pv.setFloat32(40, this.bgBlend, true);
        pv.setUint32(44, this.quantizeBits, true);
        pv.setFloat32(48, this.jitterAmount, true);
        pv.setFloat32(52, this.jitterSpeed, true);
        pv.setFloat32(56, this.sampleX, true);
        pv.setFloat32(60, this.sampleY, true);
        pv.setFloat32(64, (this.frameCount + 1) / Math.max(1, this.fps), true);
        pv.setUint32(68, this.mirrorX ? 1 : 0, true);
        pv.setUint32(72, paletteById(this.paletteId)?.colors.length || 0, true);
        pv.setUint32(76, DITHER_MATRICES[this.ditherMode]?.size || 0, true);
        pv.setFloat32(80, this.ditherStrength, true);
        pv.setUint32(84, Math.max(1, Math.round(this.ditherScale)), true);
        pv.setFloat32(88, this.ditherBias, true);
        pv.setUint32(92, this.ditherInvert ? 1 : 0, true);
        pv.setUint32(96, this.brightOutput ? 1 : 0, true);
        this.device.queue.writeBuffer(this.paramsBuffer, 0, this.paramsData);

        // Render params
        const rv = this.renderView;
        rv.setUint32(0, this.cols, true);
        rv.setUint32(4, this.rows, true);
        rv.setUint32(8, this.cellWidth, true);
        rv.setUint32(12, this.cellHeight, true);
        rv.setUint32(16, this.canvasWidth, true);
        rv.setUint32(20, this.canvasHeight, true);
        rv.setUint32(24, this.glyphMode && !this.solidMode ? 1 : 0, true);
        rv.setUint32(28, this.glyphRampLength, true);
        rv.setUint32(32, this.glyphColorMode === 'fixed' ? 1 : 0, true);
        rv.setUint32(36, packedColor(this.glyphColor, '#ffffff'), true);
        rv.setUint32(40, packedColor(this.backgroundColor), true);
        const touch = touchUniforms(this, this.touchData)[0] > 0;
        this.device.queue.writeBuffer(this.renderParamsBuffer, 0, this.renderData);
        const pipeline = touch ? this.touchPipeline : this.flatPipeline;
        if (pipeline && pipeline !== this.renderPipeline) {
            this.renderPipeline = pipeline;
            this._createStableBindGroups();
        }
        const depth = this.touchDepthTexture;
        if (depth && (!touch || depth.width !== this.canvasWidth || depth.height !== this.canvasHeight)) {
            depth.destroy();
            this.touchDepthTexture = this.touchDepthView = null;
        }
        if (touch && !this.touchDepthTexture) {
            this.touchDepthTexture = this.device.createTexture({size: [this.canvasWidth, this.canvasHeight],
                format: 'depth24plus', usage: GPUTextureUsage.RENDER_ATTACHMENT});
            this.touchDepthView = this.touchDepthTexture.createView();
        }

        // Create bind groups based on source type
        let computeBG;
        let computePipeline;

        if (this.source.isVideo && this.source.canvas) {
            this._copyImageSourceToTexture();
        }

        if (this.usesExternalVideoTexture) {
            let externalTexture;
            try {
                externalTexture = this.device.importExternalTexture({ source: videoSource });
            } catch (error) {
                // Preserve decoder-import retries on browsers that temporarily
                // cannot expose the decoded frame as a GPU texture.
                if (error?.name === 'InvalidStateError' || error?.name === 'OperationError') return;
                throw error;
            }

            computePipeline = this.videoComputePipeline;
            computeBG = this.device.createBindGroup({
                layout: computePipeline.getBindGroupLayout(0),
                entries: [
                    { binding: 0, resource: externalTexture },
                    { binding: 1, resource: this.cellColorView },
                    { binding: 2, resource: { buffer: this.paramsBuffer } },
                    { binding: 3, resource: { buffer: this.paletteLutBuffer } },
                    { binding: 4, resource: { buffer: this.featureBuffer } },
                    { binding: 5, resource: { buffer: this.spatialBuffer } },
                    { binding: 6, resource: this.historyView },
                    { binding: 7, resource: this.nextHistoryView },
                    { binding: 8, resource: this.coverageView }, { binding: 9, resource: this.nextCoverageView }
                ]
            });
        } else {
            computePipeline = this.imageComputePipeline;
            computeBG = this.imageComputeBindGroup;
        }
        const renderBG = this.renderBindGroup;
        if (!computeBG || !renderBG) return;

        this.frameOperation = 'create-command-encoder';
        const encoder = this.device.createCommandEncoder();
        this.frameOperation = 'encode-frame';

        const computePass = encoder.beginComputePass();
        computePass.setPipeline(computePipeline);
        computePass.setBindGroup(0, computeBG);
        computePass.dispatchWorkgroups(Math.ceil(this.cols / 8), Math.ceil(this.rows / 8));
        computePass.end();

        const renderPass = encoder.beginRenderPass({
            depthStencilAttachment: touch ? {view: this.touchDepthView, depthClearValue: 1,
                depthLoadOp: 'clear', depthStoreOp: 'discard'} : undefined,
            colorAttachments: [{
                view: this.context.getCurrentTexture().createView(),
                loadOp: 'clear',
                storeOp: 'store',
                clearValue: { r: 0, g: 0, b: 0, a: 0 }
            }]
        });
        renderPass.setPipeline(this.renderPipeline);
        renderPass.setBindGroup(0, renderBG);
        if (touch) renderPass.draw(30, this.cols * this.rows);
        else renderPass.draw(3);
        renderPass.end();


        this.frameOperation = 'queue-submit';
        this.device.queue.submit([encoder.finish()]);
        this.frameGlyphRamp = this.uploadedGlyphRamp;
        this.frameCount++;
        [this.coverageTexture, this.nextCoverageTexture] = [this.nextCoverageTexture, this.coverageTexture];
        [this.coverageView, this.nextCoverageView] = [this.nextCoverageView, this.coverageView];
        [this.renderBindGroup, this.nextRenderBindGroup] = [this.nextRenderBindGroup, this.renderBindGroup];
        [this.historyTexture, this.nextHistoryTexture] = [this.nextHistoryTexture, this.historyTexture];
        [this.historyView, this.nextHistoryView] = [this.nextHistoryView, this.historyView];
        [this.imageComputeBindGroup, this.nextImageComputeBindGroup] = [this.nextImageComputeBindGroup, this.imageComputeBindGroup];
    }

    _failRuntime(error, operation, reason = '') {
        if (this.runtimeFailure || !this.onRuntimeFailure) return;
        this.runtimeFailure = { error, operation, reason };
        this.stop();
        this.onRuntimeFailure(this);
    }

    start() {
        if (this.running || this.runtimeFailure) return;
        if (this.onRuntimeFailure && this.deviceLoss) {
            if (this.deviceLoss.aborted) { this.onDeviceLost(); return; }
            this.deviceLoss.addEventListener('abort', this.onDeviceLost, { once: true });
        }
        this.running = true;
        this.lastRafAt = this.window.performance?.now?.() ?? performance.now();

        const tick = (ts) => {
            if (!this.running) return;
            if (ts - this.lastFrameTime >= this.frameInterval) {
                this.renderFrame(ts);
                this.lastFrameTime = ts;
            }
        };
        const loop = (ts) => {
            this.lastRafAt = this.window.performance?.now?.() ?? performance.now();
            try { tick(ts); }
            finally {
                if (this.running) this.animationId = this.window.requestAnimationFrame(loop);
            }
        };
        this.animationId = this.window.requestAnimationFrame(loop);
        const fallbackInterval = Math.max(8, Math.min(50, this.frameInterval));
        this.frameTimer = this.window.setInterval(() => {
            if (!this.running) return;
            const now = this.window.performance?.now?.() ?? performance.now();
            const staleMs = Math.max(80, this.frameInterval * 2);
            if (now - this.lastRafAt >= staleMs) tick(now);
        }, fallbackInterval);
    }

    stop() {
        this.deviceLoss?.removeEventListener('abort', this.onDeviceLost);
        this.running = false;
        if (this.animationId) {
            this.window.cancelAnimationFrame(this.animationId);
            this.animationId = null;
        }
        if (this.frameTimer) {
            this.window.clearInterval(this.frameTimer);
            this.frameTimer = null;
        }
    }

    renderFrame(ts) {
        if (this.runtimeFailure) return;
        const beforeFrame = this.frameCount;
        this.frameOperation = 'render-frame';
        try {
            this._renderFrame();
        } catch (error) {
            if (!this.onRuntimeFailure) throw error;
            if (++this.failedFrames >= 2) this._failRuntime(error, this.frameOperation);
            return;
        }
        if (this.frameCount !== beforeFrame) {
            this.failedFrames = 0;
            this._recordFrame(ts ?? this.window.performance?.now?.() ?? performance.now());
        }
    }

    _recordFrame(ts) {
        this.fpsFrameCount++;
        if (!this.lastFpsUpdate) {
            this.lastFpsUpdate = ts;
            return;
        }
        const elapsed = ts - this.lastFpsUpdate;
        if (elapsed >= 1000) {
            this.currentFps = this.fpsFrameCount * 1000 / elapsed;
            this.fpsFrameCount = 0;
            this.lastFpsUpdate = ts;
        }
    }

    destroy() {
        this.stop();
        if (this.cellColorTexture) this.cellColorTexture.destroy();
        if (this.imageSourceTexture) this.imageSourceTexture.destroy();
        if (this.paramsBuffer) this.paramsBuffer.destroy();
        this.touchDepthTexture?.destroy();
        if (this.renderParamsBuffer) this.renderParamsBuffer.destroy();
        if (this.paletteLutBuffer) this.paletteLutBuffer.destroy();
        if (this.featureBuffer) this.featureBuffer.destroy();
        this.spatialBuffer?.destroy();
        this.historyTexture?.destroy();
        this.nextHistoryTexture?.destroy();
        this.coverageTexture?.destroy(); this.nextCoverageTexture?.destroy();
        if (this.glyphAtlasTexture) this.glyphAtlasTexture.destroy();
        this.cellColorView = null;
        this.imageSourceView = null;
        this.imageComputeBindGroup = null;
        this.renderBindGroup = null;
        this.glyphAtlasTexture = null;
        this.glyphAtlasView = null;
        this.initialized = false;
    }

    getStats() {
        return {
            backend: 'webgpu',
            sourceType: this.source?.type,
            cols: this.cols,
            rows: this.rows,
            fps: this.fps,
            currentFps: this.currentFps,
            canvasSize: `${this.canvasWidth}x${this.canvasHeight}`
        };
    }
}

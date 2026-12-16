import touchGeometry from '../../../../shared/touch-geometry.wgsl.js';
import { TOUCH_FLOATS, touchUniforms } from '../../../../shared/touch.js';
import { spatialGLSL } from '../../../../shared/spatial-shader.js';
import { SPATIAL_UNIFORM_FLOATS, spatialParams, fillSpatialUniforms } from '../../../../shared/spatial.js';
import { activeGlyphRamp } from '../../../../shared/character-sets.js';
import { uploadStaticImage } from '../../../../shared/canvas-readback.js';
import { fillPaletteDisplay, paletteCycleParams } from '../../../../shared/palette-cycling.js';
/**
 * WebGL2 ASCII Renderer
 * Fallback GPU-accelerated rendering supporting video and image sources.
 *
 * Video: texImage2D() per frame
 * Image: texImage2D() once on init
 */

import {
    DITHER_MATRICES,
    MAX_PALETTE_COLORS,
    getPaletteLut,
    paletteById
} from '../../../../shared/palettes.js';
import { syncNativePreviewGeometry } from '../../../../shared/native-preview-geometry.js';
import {
    GLYPH_ATLAS_MIP_LEVEL_COUNT,
    GLYPH_ATLAS_PAGE_COUNT,
    GLYPH_ATLAS_PAGE_SIZE,
    GLYPH_RAMP_LIMIT,
    glyphAtlasMipLevels,
    glyphAtlasPagesForRamp,
    glyphRampCodePoints,
    glyphResourceInputKey,
    loadGlyphAtlasPage
} from '../../../../shared/glyph-atlas.js';

const CELL_PASS_VERT = `#version 300 es
in vec2 a_position;
out vec2 v_texCoord;
void main() {
    gl_Position = vec4(a_position, 0.0, 1.0);
    v_texCoord = a_position * 0.5 + 0.5;
}`;

const CELL_PASS_FRAG = `#version 300 es
precision highp float;
uniform sampler2D u_source;
uniform vec2 u_gridSize;
uniform float u_saturationBoost;
uniform float u_contrastBoost;
uniform float u_brightness;
uniform int u_brightOutput;
uniform float u_gamma;
uniform float u_bgBlend;
uniform int u_quantizeBits;
uniform float u_jitterAmount;
uniform float u_jitterSpeed;
uniform float u_sampleX;
uniform float u_sampleY;
uniform float u_time;
uniform int u_mirrorX;
uniform sampler2D u_paletteLut;
uniform sampler2D u_paletteColors;
uniform int u_paletteCount;
uniform float u_ditherValues[64];
uniform int u_ditherSize;
uniform float u_ditherStrength;
uniform int u_ditherScale;
uniform float u_ditherBias;
uniform int u_ditherInvert;
in vec2 v_texCoord;
layout(location=0) out vec4 fragColor;
layout(location=1) out vec4 historyColor;
layout(location=2) out vec4 coverageColor;


uniform vec4 u_spatial[13];
uniform sampler2D u_history;
uniform sampler2D u_coverageHistory;
vec4 effect(int index);
float sceneHistoryCoverage(vec2 uv) {
    if (effect(5).y < 0.5 || uv.x < 0.0 || uv.y < 0.0 || uv.x >= 1.0 || uv.y >= 1.0) return 0.0;
    return texture(u_coverageHistory, vec2(uv.x, 1.0 - uv.y)).r;
}
vec4 effect(int index) { return u_spatial[index]; }
float choose(float a, float b, bool condition) { return condition ? b : a; }
float sceneSourceAspect() { ivec2 size = textureSize(u_source, 0); return float(size.x) / float(size.y); }
vec3 sceneMedia(vec2 uv) {
    if (u_mirrorX == 1) uv.x = 1.0 - uv.x;
    ivec2 size = textureSize(u_source, 0);
    ivec2 at = clamp(ivec2(clamp(uv, vec2(0.0), vec2(0.999999)) * vec2(size)), ivec2(0), size - 1);
    return texelFetch(u_source, ivec2(at.x, size.y - 1 - at.y), 0).rgb;
}
float sceneCoverage(vec2 uv) {
    if (u_mirrorX == 1) uv.x = 1.0 - uv.x;
    ivec2 size = textureSize(u_source, 0);
    ivec2 at = clamp(ivec2(clamp(uv, vec2(0.0), vec2(0.999999)) * vec2(size)), ivec2(0), size - 1);
    return texelFetch(u_source, ivec2(at.x, size.y - 1 - at.y), 0).a;
}
vec4 sceneHistory(vec2 uv) {
    if (effect(5).y < 0.5 || uv.x < 0.0 || uv.y < 0.0 || uv.x >= 1.0 || uv.y >= 1.0) return vec4(0.0);
    return texture(u_history, vec2(uv.x, 1.0 - uv.y));
}
vec4 sceneProcess(vec3 color, vec2 uv);
${spatialGLSL()}

// Hash for per-cell jitter
float hash(vec2 p) {
    vec3 p3 = fract(vec3(p.x, p.y, p.x) * 0.1031);
    p3 += dot(p3, vec3(p3.y + 33.33, p3.z + 33.33, p3.x + 33.33));
    return fract((p3.x + p3.y) * p3.z);
}

float orderedThreshold(ivec2 cellCoord) {
    if (u_ditherSize <= 0) return 0.0;
    int scale = max(1, u_ditherScale);
    int mx = (cellCoord.x / scale) % u_ditherSize;
    int my = (cellCoord.y / scale) % u_ditherSize;
    float threshold = u_ditherValues[my * u_ditherSize + mx];
    return u_ditherInvert == 1 ? -threshold : threshold;
}

vec3 brightenRgb(vec3 color) {
    float luma = dot(color, vec3(0.2126, 0.7152, 0.0722));
    if (luma <= 0.0) return color;
    float lifted = pow(luma, 0.22);
    vec3 scaled = color * (lifted / luma);
    float peak = max(scaled.r, max(scaled.g, scaled.b));
    float chroma = peak > 1.0 ? (1.0 - lifted) / (peak - lifted) : 1.0;
    return vec3(lifted) + (scaled - vec3(lifted)) * chroma;
}

vec4 processColor(vec3 color, vec2 cellCoord) {
    vec4 c = vec4(color, 1.0);
    c.rgb = clamp(c.rgb, 0.0, 1.0);
    float avg = (c.r + c.g + c.b) * 0.333333333;
    vec3 boosted = clamp(vec3(
        avg + (c.r - avg) * u_saturationBoost,
        avg + (c.g - avg) * u_saturationBoost,
        avg + (c.b - avg) * u_saturationBoost
    ), 0.0, 1.0);
    if (u_brightOutput == 1 && u_paletteCount == 0) boosted = brightenRgb(boosted);
    boosted = clamp((boosted - 0.5) * u_contrastBoost + 0.5, 0.0, 1.0);
    boosted = clamp(pow(boosted * u_brightness, vec3(1.0 / max(0.01, u_gamma))), 0.0, 1.0);

    if (u_quantizeBits > 0) {
        float quantum = pow(2.0, float(u_quantizeBits));
        boosted = floor(boosted * 255.0 / quantum) * quantum / 255.0;
    }

    boosted = mix(boosted, vec3(3.0 / 255.0, 4.0 / 255.0, 5.0 / 255.0), clamp(u_bgBlend, 0.0, 1.0));

    if (u_ditherSize > 0) {
        float delta = orderedThreshold(ivec2(cellCoord)) * u_ditherStrength * (64.0 / 255.0) +
            u_ditherBias * (32.0 / 255.0);
        boosted = clamp(boosted + vec3(delta), 0.0, 1.0);
    }

    if (u_paletteCount > 0) {
        ivec3 q = ivec3(clamp(floor(boosted * 255.0 / 8.0), 0.0, 31.0));
        int row = q.r * 32 + q.g;
        int paletteIndex = int(round(texelFetch(u_paletteLut, ivec2(q.b, row), 0).r * 255.0));
        vec4 mapped = texelFetch(u_paletteColors, ivec2(clamp(paletteIndex, 0, u_paletteCount - 1), 0), 0);
        if (u_brightOutput == 1) mapped = vec4(brightenRgb(mapped.rgb), pow(mapped.a, 0.22));
        return mapped;
    }

    float luma = dot(boosted, vec3(0.2126, 0.7152, 0.0722));
    return vec4(boosted, luma);
}
vec4 sceneProcess(vec3 color, vec2 uv) {
    vec2 at = floor(clamp(uv, vec2(0.0), vec2(0.999999)) * u_gridSize);
    return processColor(color, vec2(at.x, u_gridSize.y - 1.0 - at.y));
}

void main() {
    vec2 cellCoord = floor(v_texCoord * u_gridSize);
    vec2 cellCenter = (cellCoord + vec2(u_sampleX, u_sampleY)) / u_gridSize;

    // Jitter sample point within the cell (animated by time)
    vec2 cellSize = 1.0 / u_gridSize;
    vec2 seed = cellCoord + u_time * u_jitterSpeed * vec2(7.13, 11.71);
    float jx = (hash(seed) - 0.5) * cellSize.x * u_jitterAmount;
    float jy = (hash(seed + vec2(37.0, 91.0)) - 0.5) * cellSize.y * u_jitterAmount;
    vec2 sampleUV = clamp(cellCenter + vec2(jx, jy), vec2(0.0), vec2(1.0));
    if (u_mirrorX == 1) {
        sampleUV.x = 1.0 - sampleUV.x;
    }

    vec4 c = texture(u_source, sampleUV);
    vec2 sceneUV = vec2((cellCoord.x + 0.5) / u_gridSize.x, 1.0 - (cellCoord.y + 0.5) / u_gridSize.y);
    SceneSample scene = SceneSample(c.rgb, 0.0);
    if (effect(0).x > 0.0) scene = sceneSample(sceneUV);
    c = vec4(scene.color, c.a);

    fragColor = sceneFinish(processColor(c.rgb, cellCoord), sceneUV, scene.glyph);
    historyColor = fragColor;
    coverageColor = vec4(sceneCoverageFinish(c.a, sceneUV), 0., 0., 0.);
}`;

const RENDER_PASS_VERT = `#version 300 es
precision highp float;
uniform sampler2D u_cellColors;
uniform vec2 u_gridSize, u_canvasSize;
uniform vec4 u_touch, u_hit, u_camera;
uniform float u_zoom;
out vec2 v_texCoord;
out float v_light;
${spatialGLSL(touchGeometry)}
void main() {
    if (u_touch.x > 0.0) {
        ivec2 cell = ivec2(gl_InstanceID % int(u_gridSize.x), gl_InstanceID / int(u_gridSize.x));
        vec3 rgb = texelFetch(u_cellColors, ivec2(cell.x, int(u_gridSize.y) - 1 - cell.y), 0).rgb;
        TouchVertex v = touchVertex(gl_VertexID, vec2(cell), u_gridSize, u_canvasSize.x / u_canvasSize.y, rgb, u_touch, u_hit, u_camera, u_zoom);
        gl_Position = v.position;
        v_texCoord = vec2(v.uv.x, 1.0 - v.uv.y);
        v_light = v.light;
    } else {
        v_texCoord = vec2(gl_VertexID == 1 ? 2.0 : 0.0, gl_VertexID == 2 ? 2.0 : 0.0);
        gl_Position = vec4(v_texCoord * 2.0 - 1.0, 0.0, 1.0);
        v_light = 1.0;
    }
}`;

const RENDER_PASS_FRAG = `#version 300 es
precision highp float;
precision highp sampler2DArray;
precision highp usampler2D;
uniform sampler2D u_cellColors;
uniform sampler2D u_coverage;
uniform sampler2DArray u_glyphAtlas;
uniform usampler2D u_glyphRamp;
uniform vec2 u_gridSize;
uniform vec2 u_cellSize;
uniform vec2 u_canvasSize;
uniform int u_glyphMode;
uniform int u_glyphCount;
uniform int u_glyphColorMode;
uniform vec3 u_glyphColor;
uniform vec3 u_backgroundColor;
in vec2 v_texCoord;
in float v_light;
uniform vec4 u_touch;
out vec4 fragColor;

void main() {
    vec2 pixel = v_texCoord * u_canvasSize;
    vec2 cellCoord = floor(pixel / u_cellSize);
    cellCoord = clamp(cellCoord, vec2(0.0), u_gridSize - 1.0);
    vec4 cell = texelFetch(u_cellColors, ivec2(cellCoord), 0);
    float coverage = texelFetch(u_coverage, ivec2(cellCoord), 0).r;
    if (u_touch.x > 0.0 && coverage <= 0.0) { discard; }
    if (v_light < 0.9 || u_glyphMode == 0 || u_glyphCount <= 0) {
        fragColor = vec4(cell.rgb * v_light * coverage, coverage);
        return;
    }
    vec2 local = pixel - cellCoord * u_cellSize;
    float glyphScale = 16.0 / max(1.0, min(u_cellSize.x, u_cellSize.y));
    int glyphMip = int(floor(clamp(log2(glyphScale), 0.0, 4.0)));
    int glyphTileSize = 16 >> glyphMip;
    ivec2 glyphPixel = ivec2(clamp(
        floor(local / u_cellSize * float(glyphTileSize)),
        vec2(0.0),
        vec2(float(glyphTileSize - 1))
    ));
    int rampIndex = min(int(clamp(cell.a, 0.0, 0.99999) * float(u_glyphCount)), u_glyphCount - 1);
    uint glyphId = texelFetch(u_glyphRamp, ivec2(rampIndex, 0), 0).r;
    int page = int(glyphId / 4096u);
    uint slot = glyphId % 4096u;
    ivec2 atlasPixel = ivec2(
        int(slot % 64u) * glyphTileSize + glyphPixel.x,
        int(slot / 64u) * glyphTileSize + glyphPixel.y
    );
    float alpha = texelFetch(u_glyphAtlas, ivec3(atlasPixel, page), glyphMip).r;
    if (alpha <= 0.5) {
        fragColor = vec4(u_backgroundColor * coverage, coverage);
        return;
    }
    vec3 foreground = u_glyphColorMode == 1 ? u_glyphColor : cell.rgb;
    fragColor = vec4(foreground * coverage, coverage);
}`;

function colorFloats(value, fallback = '#030405') {
    const match = /^#([0-9a-f]{6})$/i.exec(String(value || '')) || /^#([0-9a-f]{6})$/i.exec(fallback);
    const packed = Number.parseInt(match[1], 16);
    return [(packed >> 16 & 255) / 255, (packed >> 8 & 255) / 255, (packed & 255) / 255];
}

function uploadGlyphAtlasPage(gl, texture, page, pixels) {
    const previousFlipY = gl.getParameter(gl.UNPACK_FLIP_Y_WEBGL);
    const previousAlignment = gl.getParameter(gl.UNPACK_ALIGNMENT);
    try {
        gl.activeTexture(gl.TEXTURE2);
        gl.bindTexture(gl.TEXTURE_2D_ARRAY, texture);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
        gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
        for (const [level, levelPixels] of glyphAtlasMipLevels(pixels).entries()) {
            const size = GLYPH_ATLAS_PAGE_SIZE >> level;
            gl.texSubImage3D(
                gl.TEXTURE_2D_ARRAY,
                level,
                0,
                0,
                page,
                size,
                size,
                1,
                gl.RED,
                gl.UNSIGNED_BYTE,
                levelPixels
            );
        }
    } finally {
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, previousFlipY);
        gl.pixelStorei(gl.UNPACK_ALIGNMENT, previousAlignment);
    }
}

export class WebGL2Renderer {
    constructor(options = {}) {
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
        this.preserveDrawingBuffer = options.preserveDrawingBuffer === true;
        this.opaqueCanvas = options.opaqueCanvas === true;
        this.desynchronized = options.desynchronized === true;

        this.running = false;
        this.animationId = null;
        this.frameTimer = null;
        this.window = window;
        this.lastFrameTime = 0;
        this.lastRafAt = 0;
        this.initialized = false;
        this.frameCount = 0;
        this.fpsFrameCount = 0;
        this.lastFpsUpdate = 0;
        this.currentFps = 0;

        this.canvas = null;
        this.gl = null;
        this.cellProgram = null;
        this.renderProgram = null;
        this.cellUniforms = null;
        this.renderUniforms = null;
        this.sourceTexture = null;
        this.cellColorTexture = null;
        this.cellFramebuffer = null;
        this.paletteLutTexture = null;
        this.glyphAtlasTexture = null;
        this.glyphRampTexture = null;
        this.loadedGlyphPages = new Set();
        this.pendingGlyphPages = new Set();
        this.glyphInputKey = '';
        this.glyphResourceKey = '';
        this.glyphRampLength = 0;
        this.featureResourceKey = '';
        this.quadVAO = null;

        this.rows = 0;
        this.canvasWidth = 0;
        this.canvasHeight = 0;
    }

    init() {
        const doc = this.targetElement.ownerDocument || document;
        this.window = doc.defaultView || window;
        this.canvas = doc.createElement('canvas');
        this.canvas.className = 'ascii-canvas';
        this.targetElement.innerHTML = '';
        this.targetElement.appendChild(this.canvas);

        this.gl = this.canvas.getContext('webgl2', {
            antialias: false,
            alpha: !this.opaqueCanvas,
            preserveDrawingBuffer: this.preserveDrawingBuffer,
            desynchronized: this.desynchronized
        });
        if (!this.gl) throw new Error('WebGL2 not available');

        this._updateDimensions();

        const gl = this.gl;

        this.cellProgram = this._createProgram(CELL_PASS_VERT, CELL_PASS_FRAG);
        this.renderProgram = this._createProgram(RENDER_PASS_VERT, RENDER_PASS_FRAG);
        this.cellUniforms = this._uniformLocations(this.cellProgram, [
            'u_spatial[0]', 'u_history', 'u_source', 'u_coverageHistory',
            'u_gridSize',
            'u_saturationBoost',
            'u_contrastBoost',
            'u_brightness', 'u_brightOutput',
            'u_gamma',
            'u_bgBlend',
            'u_quantizeBits',
            'u_jitterAmount',
            'u_jitterSpeed',
            'u_sampleX',
            'u_sampleY',
            'u_time',
            'u_mirrorX',
            'u_paletteLut',
            'u_paletteColors',
            'u_paletteCount',
            'u_ditherValues[0]',
            'u_ditherSize',
            'u_ditherStrength',
            'u_ditherScale',
            'u_ditherBias',
            'u_ditherInvert'
        ]);
        this.renderUniforms = this._uniformLocations(this.renderProgram, [
            'u_cellColors', 'u_coverage', 'u_touch', 'u_hit', 'u_camera', 'u_zoom',
            'u_glyphAtlas',
            'u_glyphRamp',
            'u_gridSize',
            'u_cellSize',
            'u_canvasSize',
            'u_glyphMode',
            'u_glyphCount',
            'u_glyphColorMode',
            'u_glyphColor',
            'u_backgroundColor'
        ]);

        // Fullscreen quad VAO
        this.quadVAO = gl.createVertexArray();
        gl.bindVertexArray(this.quadVAO);
        this.quadBuffer = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuffer);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
            -1, -1, -1, 1, 1, 1,
            -1, -1, 1, 1, 1, -1
        ]), gl.STATIC_DRAW);
        gl.enableVertexAttribArray(0);
        gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
        gl.bindVertexArray(null);

        // Source texture
        this.sourceTexture = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, this.sourceTexture);
        this._applySourceSmoothing();
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);

        // For images, upload texture once
        if (this.source.isImage) {
            uploadStaticImage(this.source,
                source => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source),
                (pixels, width, height) => {
                    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
                    try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, pixels); }
                    finally { gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); }
                }, true);
        }

        this._createCellTexture();
        this.paletteLutTexture = gl.createTexture();
        this.paletteDisplayTexture = gl.createTexture();
        gl.activeTexture(gl.TEXTURE4);
        gl.bindTexture(gl.TEXTURE_2D, this.paletteDisplayTexture);
        gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, MAX_PALETTE_COLORS, 1);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
        this.glyphAtlasTexture = gl.createTexture();
        gl.activeTexture(gl.TEXTURE2);
        gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.glyphAtlasTexture);
        gl.texStorage3D(
            gl.TEXTURE_2D_ARRAY,
            GLYPH_ATLAS_MIP_LEVEL_COUNT,
            gl.R8,
            GLYPH_ATLAS_PAGE_SIZE,
            GLYPH_ATLAS_PAGE_SIZE,
            GLYPH_ATLAS_PAGE_COUNT
        );
        gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        this.glyphRampTexture = gl.createTexture();
        gl.activeTexture(gl.TEXTURE3);
        gl.bindTexture(gl.TEXTURE_2D, this.glyphRampTexture);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);

        this.initialized = true;
        this.syncFeatureResources(true);
        console.log(`[WebGL2] ${this.source.type} source, ${this.cols}x${this.rows} cells, ${this.canvasWidth}x${this.canvasHeight}px`);
    }

    _createProgram(vertSrc, fragSrc) {
        const gl = this.gl;

        const vert = gl.createShader(gl.VERTEX_SHADER);
        gl.shaderSource(vert, vertSrc);
        gl.compileShader(vert);
        if (!gl.getShaderParameter(vert, gl.COMPILE_STATUS)) {
            throw new Error('Vertex shader: ' + gl.getShaderInfoLog(vert));
        }

        const frag = gl.createShader(gl.FRAGMENT_SHADER);
        gl.shaderSource(frag, fragSrc);
        gl.compileShader(frag);
        if (!gl.getShaderParameter(frag, gl.COMPILE_STATUS)) {
            throw new Error('Fragment shader: ' + gl.getShaderInfoLog(frag));
        }

        const prog = gl.createProgram();
        gl.attachShader(prog, vert);
        gl.attachShader(prog, frag);
        gl.linkProgram(prog);
        if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
            throw new Error('Link: ' + gl.getProgramInfoLog(prog));
        }

        gl.deleteShader(vert);
        gl.deleteShader(frag);
        return prog;
    }

    _uniformLocations(program, names) {
        return Object.fromEntries(names.map((name) => [name, this.gl.getUniformLocation(program, name)]));
    }

    _updateDimensions() {
        const sw = this.source.width || 640;
        const sh = this.source.height || 480;
        this.rows = this.autoRows
            ? Math.max(1, Math.round(this.cols * (sh / sw) * (this.cellWidth / this.cellHeight) * this.aspectCorrection))
            : Math.max(1, Math.round(this.rowsOverride || this.rows || 1));
        this.canvasWidth = this.cols * this.cellWidth;
        this.canvasHeight = this.rows * this.cellHeight;
        this.canvas.width = this.canvasWidth;
        this.canvas.height = this.canvasHeight;
        this.canvas.style.aspectRatio = `${sw} / ${sh}`;
        this.canvas.style.width = '100%';
        this.canvas.style.height = 'auto';
        this.canvas.style.maxWidth = '100%';
        this.canvas.style.maxHeight = '100%';
        this.canvas.style.imageRendering = 'pixelated';
    }

    syncNativePreviewGeometry(params = this.nativePreviewParams) {
        syncNativePreviewGeometry(this, params);
    }

    _createCellTexture() {
        this.frameGlyphRamp = null;
        const gl = this.gl;
        if (this.cellColorTexture) gl.deleteTexture(this.cellColorTexture);
        if (this.cellFramebuffer) gl.deleteFramebuffer(this.cellFramebuffer);

        if (this.historyTexture) gl.deleteTexture(this.historyTexture);
        if (this.nextHistoryTexture) gl.deleteTexture(this.nextHistoryTexture);
        this.floatHistory = Boolean(gl.getExtension('EXT_color_buffer_float'));
        const history = () => {
            const texture = gl.createTexture();
            gl.bindTexture(gl.TEXTURE_2D, texture);
            gl.texImage2D(gl.TEXTURE_2D, 0, this.floatHistory ? gl.RGBA16F : gl.RGBA8, this.cols, this.rows, 0, gl.RGBA, this.floatHistory ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
            return texture;
        };
        this.historyTexture = history(); this.nextHistoryTexture = history();
        if (this.coverageTexture) gl.deleteTexture(this.coverageTexture);
        if (this.nextCoverageTexture) gl.deleteTexture(this.nextCoverageTexture);
        this.coverageTexture = history(); this.nextCoverageTexture = history();
        this.spatialState = {};
        this.cellColorTexture = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, this.cellColorTexture);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, this.cols, this.rows, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

        this.cellFramebuffer = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.cellFramebuffer);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.cellColorTexture, 0);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }

    _applySourceSmoothing() {
        if (!this.gl || !this.sourceTexture) return;
        const gl = this.gl;
        const filter = this.smoothing ? gl.LINEAR : gl.NEAREST;
        gl.bindTexture(gl.TEXTURE_2D, this.sourceTexture);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    }

    syncFeatureResources(force = false) {
        if (!this.gl || !this.paletteLutTexture) return;
        const gl = this.gl;
        gl.useProgram(this.cellProgram);
        const key = `${this.paletteId}:${this.paletteMapping}`;
        if (force || key !== this.featureResourceKey) {
            this.featureResourceKey = key;
            const lut = getPaletteLut(this.paletteId, this.paletteMapping) || new Uint8Array(32 * 32 * 32);
            gl.activeTexture(gl.TEXTURE1);
            gl.bindTexture(gl.TEXTURE_2D, this.paletteLutTexture);
            const sourceFlipY = gl.getParameter(gl.UNPACK_FLIP_Y_WEBGL);
            try {
                gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
                gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 32, 1024, 0, gl.RED, gl.UNSIGNED_BYTE, lut);
            } finally { gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, sourceFlipY); }
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
            gl.uniform1i(this.cellUniforms.u_paletteLut, 1);
            gl.uniform1i(this.cellUniforms.u_paletteColors, 4);
            gl.uniform1i(this.cellUniforms.u_paletteCount, paletteById(this.paletteId)?.colors.length || 0);
            this.paletteLutUpdates++;
        }
        if (force || this.ditherResourceKey !== this.ditherMode) {
            this.ditherResourceKey = this.ditherMode;
            const matrix = DITHER_MATRICES[this.ditherMode];
            const values = new Float32Array(64);
            if (matrix) matrix.values.forEach((value, i) => { values[i] = (value + 0.5) / matrix.values.length - 0.5; });
            gl.uniform1fv(this.cellUniforms['u_ditherValues[0]'], values);
            gl.uniform1i(this.cellUniforms.u_ditherSize, matrix?.size || 0);
        }
        this.syncPaletteDisplay(force);
        this.syncGlyphResources(force);
    }

    syncPaletteDisplay(force = false) {
        fillPaletteDisplay(this.paletteDisplay, paletteById(this.paletteId), this);
        if (!force && this.paletteDisplay.every((value, i) => value === this.paletteDisplayLast[i])) return;
        const gl = this.gl;
        gl.activeTexture(gl.TEXTURE4);
        gl.bindTexture(gl.TEXTURE_2D, this.paletteDisplayTexture);
        const sourceFlipY = gl.getParameter(gl.UNPACK_FLIP_Y_WEBGL);
        try {
            gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
            gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, MAX_PALETTE_COLORS, 1, gl.RGBA, gl.FLOAT, this.paletteDisplay);
        } finally { gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, sourceFlipY); }
        this.paletteDisplayLast.set(this.paletteDisplay);
        this.paletteDisplayUpdates++;
    }

    syncGlyphResources(force = false) {
        if (!this.gl || !this.glyphAtlasTexture || !this.glyphRampTexture) return;
        const inputKey = glyphResourceInputKey(this);
        if (!force && inputKey === this.glyphInputKey) return;
        this.glyphInputKey = inputKey;
        const ramp = glyphRampCodePoints(this);
        this.glyphRampLength = ramp.length;
        const enabled = this.glyphMode && !this.solidMode && ramp.length > 0;
        const key = `${enabled}:${Array.from(ramp).join(',')}:${this.glyphColorMode}:${this.glyphColor}:${this.backgroundColor}`;
        if (!force && key === this.glyphResourceKey) return;
        this.glyphResourceKey = key;

        const gl = this.gl;
        const paddedRamp = new Uint32Array(GLYPH_RAMP_LIMIT);
        paddedRamp.set(ramp.subarray(0, GLYPH_RAMP_LIMIT));
        gl.activeTexture(gl.TEXTURE3);
        gl.bindTexture(gl.TEXTURE_2D, this.glyphRampTexture);
        gl.texImage2D(
            gl.TEXTURE_2D,
            0,
            gl.R32UI,
            GLYPH_RAMP_LIMIT,
            1,
            0,
            gl.RED_INTEGER,
            gl.UNSIGNED_INT,
            paddedRamp
        );
        this.uploadedGlyphRamp = enabled ? ramp : null;

        if (!enabled) return;
        for (const page of glyphAtlasPagesForRamp(ramp)) {
            if (this.loadedGlyphPages.has(page) || this.pendingGlyphPages.has(page)) continue;
            this.pendingGlyphPages.add(page);
            loadGlyphAtlasPage(page, this.targetElement.ownerDocument || document)
                .then((pixels) => {
                    if (!this.gl || !this.glyphAtlasTexture) return;
                    uploadGlyphAtlasPage(gl, this.glyphAtlasTexture, page, pixels);
                    this.loadedGlyphPages.add(page);
                })
                .catch((error) => console.warn(`[WebGL2] Glyph atlas page ${page} unavailable:`, error))
                .finally(() => this.pendingGlyphPages.delete(page));
        }
    }

    _renderFrame() {
        if (!this.initialized) return;
        if ((this.source.isNativeOutputPreview || this.source.isDynamicDimensions)) this.syncNativePreviewGeometry();

        this.syncPaletteDisplay();
        this.frameCount++;
        const gl = this.gl;

        // For video, update texture every frame
        if (this.source.isVideo) {
            const sourceEl = this.source.canvas || this.source.element;
            gl.activeTexture(gl.TEXTURE0);
            gl.bindTexture(gl.TEXTURE_2D, this.sourceTexture);
            try {
                gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sourceEl);
            } catch (e) { return; }
        }

        // Pass 1: cell colors
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.cellFramebuffer);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, this.nextHistoryTexture, 0);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT2, gl.TEXTURE_2D, this.nextCoverageTexture, 0);
        gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1, gl.COLOR_ATTACHMENT2]);
        gl.viewport(0, 0, this.cols, this.rows);
        gl.useProgram(this.cellProgram);
        const cellUniforms = this.cellUniforms;
        fillSpatialUniforms(this.spatialData, this, this.cols, this.rows, [...activeGlyphRamp(this)].length, this.spatialState);
        this.spatialData[33] = this.floatHistory ? 0 : 1;
        gl.uniform4fv(cellUniforms['u_spatial[0]'], this.spatialData);
        gl.activeTexture(gl.TEXTURE5);
        gl.bindTexture(gl.TEXTURE_2D, this.historyTexture);
        gl.uniform1i(cellUniforms.u_history, 5);
        gl.activeTexture(gl.TEXTURE6); gl.bindTexture(gl.TEXTURE_2D, this.coverageTexture);
        gl.uniform1i(cellUniforms.u_coverageHistory, 6);

        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, this.sourceTexture);
        gl.uniform1i(cellUniforms.u_source, 0);
        gl.uniform2f(cellUniforms.u_gridSize, this.cols, this.rows);
        gl.uniform1f(cellUniforms.u_saturationBoost, this.saturationBoost);
        gl.uniform1f(cellUniforms.u_contrastBoost, this.contrastBoost);
        gl.uniform1f(cellUniforms.u_brightness, this.brightness);
        gl.uniform1i(cellUniforms.u_brightOutput, this.brightOutput ? 1 : 0);
        gl.uniform1f(cellUniforms.u_gamma, this.gamma);
        gl.uniform1f(cellUniforms.u_bgBlend, this.bgBlend);
        gl.uniform1i(cellUniforms.u_quantizeBits, this.quantizeBits);
        gl.uniform1f(cellUniforms.u_jitterAmount, this.jitterAmount);
        gl.uniform1f(cellUniforms.u_jitterSpeed, this.jitterSpeed);
        gl.uniform1f(cellUniforms.u_sampleX, this.sampleX);
        gl.uniform1f(cellUniforms.u_sampleY, this.sampleY);
        gl.uniform1f(cellUniforms.u_time, this.frameCount / Math.max(1, this.fps));
        gl.uniform1i(cellUniforms.u_mirrorX, this.mirrorX ? 1 : 0);
        gl.uniform1f(cellUniforms.u_ditherStrength, this.ditherStrength);
        gl.uniform1i(cellUniforms.u_ditherScale, Math.max(1, Math.round(this.ditherScale)));
        gl.uniform1f(cellUniforms.u_ditherBias, this.ditherBias);
        gl.uniform1i(cellUniforms.u_ditherInvert, this.ditherInvert ? 1 : 0);

        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, this.paletteLutTexture);
        gl.activeTexture(gl.TEXTURE4);
        gl.bindTexture(gl.TEXTURE_2D, this.paletteDisplayTexture);

        gl.bindVertexArray(this.quadVAO);
        gl.drawArrays(gl.TRIANGLES, 0, 6);

        [this.historyTexture, this.nextHistoryTexture] = [this.nextHistoryTexture, this.historyTexture];
        // Pass 2: render to canvas
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.viewport(0, 0, this.canvasWidth, this.canvasHeight);
        gl.useProgram(this.renderProgram);
        const renderUniforms = this.renderUniforms;
        gl.activeTexture(gl.TEXTURE6); gl.bindTexture(gl.TEXTURE_2D, this.nextCoverageTexture);
        gl.uniform1i(renderUniforms.u_coverage, 6);
        [this.coverageTexture, this.nextCoverageTexture] = [this.nextCoverageTexture, this.coverageTexture];

        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, this.cellColorTexture);
        gl.uniform1i(renderUniforms.u_cellColors, 0);
        gl.uniform2f(renderUniforms.u_gridSize, this.cols, this.rows);
        gl.uniform2f(renderUniforms.u_cellSize, this.cellWidth, this.cellHeight);
        gl.uniform2f(renderUniforms.u_canvasSize, this.canvasWidth, this.canvasHeight);
        gl.uniform1i(renderUniforms.u_glyphMode, this.glyphMode && !this.solidMode ? 1 : 0);
        gl.uniform1i(renderUniforms.u_glyphCount, this.glyphRampLength);
        gl.uniform1i(renderUniforms.u_glyphColorMode, this.glyphColorMode === 'fixed' ? 1 : 0);
        gl.uniform3fv(renderUniforms.u_glyphColor, colorFloats(this.glyphColor, '#ffffff'));
        gl.uniform3fv(renderUniforms.u_backgroundColor, colorFloats(this.backgroundColor));
        gl.activeTexture(gl.TEXTURE2);
        gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.glyphAtlasTexture);
        gl.uniform1i(renderUniforms.u_glyphAtlas, 2);
        gl.activeTexture(gl.TEXTURE3);
        gl.bindTexture(gl.TEXTURE_2D, this.glyphRampTexture);
        gl.uniform1i(renderUniforms.u_glyphRamp, 3);

        gl.bindVertexArray(null);
        const data = touchUniforms(this, this.touchData ||= new Float32Array(TOUCH_FLOATS));
        gl.uniform4fv(renderUniforms.u_touch, data, 0, 4);
        gl.uniform4fv(renderUniforms.u_hit, data, 4, 4);
        if (data[0] > 0) {
            gl.uniform4fv(renderUniforms.u_camera, data, 8, 4);
            gl.uniform1f(renderUniforms.u_zoom, data[12]);
            gl.enable(gl.DEPTH_TEST);
            gl.clearColor(0, 0, 0, 0);
            gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
            gl.drawArraysInstanced(gl.TRIANGLES, 0, 30, this.cols * this.rows);
            gl.disable(gl.DEPTH_TEST);
        } else gl.drawArrays(gl.TRIANGLES, 0, 3);
        this.frameGlyphRamp = this.uploadedGlyphRamp;
    }

    renderFrame() {
        const beforeFrame = this.frameCount;
        this._renderFrame();
        if (this.frameCount !== beforeFrame) {
            const now = this.window.performance?.now?.() ?? performance.now();
            this._recordFrame(now);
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

    start() {
        if (this.running) return;
        this.running = true;
        this.lastRafAt = this.window.performance?.now?.() ?? performance.now();

        const tick = (ts) => {
            if (!this.running) return;
            if (ts - this.lastFrameTime >= this.frameInterval) {
                const beforeFrame = this.frameCount;
                this._renderFrame();
                if (this.frameCount !== beforeFrame) this._recordFrame(ts);
                this.lastFrameTime = ts;
            }
        };
        const loop = (ts) => {
            this.lastRafAt = this.window.performance?.now?.() ?? performance.now();
            tick(ts);
            if (!this.running) return;
            this.animationId = this.window.requestAnimationFrame(loop);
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

    destroy() {
        this.stop();
        const gl = this.gl;
        if (gl) {
            if (this.quadBuffer) gl.deleteBuffer(this.quadBuffer);
            if (this.quadVAO) gl.deleteVertexArray(this.quadVAO);
            if (this.coverageTexture) gl.deleteTexture(this.coverageTexture);
            if (this.nextCoverageTexture) gl.deleteTexture(this.nextCoverageTexture);
            if (this.historyTexture) gl.deleteTexture(this.historyTexture);
            if (this.nextHistoryTexture) gl.deleteTexture(this.nextHistoryTexture);
            if (this.cellColorTexture) gl.deleteTexture(this.cellColorTexture);
            if (this.paletteLutTexture) gl.deleteTexture(this.paletteLutTexture);
            if (this.paletteDisplayTexture) gl.deleteTexture(this.paletteDisplayTexture);
            if (this.glyphAtlasTexture) gl.deleteTexture(this.glyphAtlasTexture);
            if (this.glyphRampTexture) gl.deleteTexture(this.glyphRampTexture);
            if (this.sourceTexture) gl.deleteTexture(this.sourceTexture);
            if (this.cellFramebuffer) gl.deleteFramebuffer(this.cellFramebuffer);
            if (this.cellProgram) gl.deleteProgram(this.cellProgram);
            if (this.renderProgram) gl.deleteProgram(this.renderProgram);
        }
        this.cellUniforms = null;
        this.renderUniforms = null;
        this.initialized = false;
    }

    getStats() {
        return {
            backend: 'webgl2',
            sourceType: this.source?.type,
            cols: this.cols,
            rows: this.rows,
            fps: this.fps,
            currentFps: this.currentFps,
            canvasSize: `${this.canvasWidth}x${this.canvasHeight}`
        };
    }
}

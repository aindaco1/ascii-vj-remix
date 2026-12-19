import { canvasTouchGrid, projectCanvasCells } from './renderers/shared/touch-canvas.js';
import { bindTouch, freezeTouch, touchEnabled } from './renderers/shared/touch.js';
import { applyCanvasCoverage } from './renderers/shared/coverage.js';
import { VideoIoController, LiveVideoSource, isTransportSource } from './renderers/desktop/video-io.js';
import { bindYouTube, QueueAudio } from './renderers/desktop/youtube.js';
import { protectWtfVisibility } from './renderers/shared/wtf-visual-safety.js';
import { inspectWtfTarget, sampleWtfSource } from './renderers/shared/wtf-visual-probe.js';
import { renderSpatialCells } from './renderers/shared/spatial-canvas.js';
import { FRACTAL_ACCENT_PRESETS, retainedPresetAccents, randomWtfAccentParams } from './renderers/shared/fractal-accent-presets.js';
import { SPATIAL_PRESETS, randomWtfSpatialParams } from './renderers/shared/spatial-presets.js';
import { SPATIAL_DEFAULTS, SPATIAL_CONTRACT, SPATIAL_GLOBAL_KEYS, FRACTAL_VARIATIONS, SPATIAL_KEYS, SPATIAL_TWEEN_KEYS, SPATIAL_CONTROLS, spatialParams, accentsEnabled, effectsEnabled, spatialGlyphRamp } from './renderers/shared/spatial.js';
import { COLOR_CYCLE_PRESETS } from './renderers/shared/color-cycle-presets.js';
import { PALETTE_CYCLE_DEFAULTS, PALETTE_CONTRACT, paletteCycleParams, fillPaletteDisplay, createCycleTransport, setCycleTransportRate, cycleNowMs } from './renderers/shared/palette-cycling.js';
import {
    bundledDemoVideoUrl,
    detectMediaType,
    isBundledDemoVideoUrl,
    loadMediaSource,
    nativeVideoFallbackSource
} from './renderers/gpu/media-source.js?v=20260830-native-demo-fallback';
import { createRenderer, detectCapabilities } from './renderers/gpu/ascii/renderer/index.js?v=20260618-camera-source';
import {
    explicitCanvasRendererDecision
} from './renderers/gpu/ascii/renderer/backend-policy.js';
import { createRendererWithFallback } from './renderers/gpu/ascii/renderer/fallback.js';
import {
    glyphForLuma,
    processCanvasColorLegacy as processColor,
    processGpuCellColor,
    shaderHash
} from './renderers/shared/render-math.js?v=20260804-ascii-today';
import { safeCanvasImageData } from './renderers/shared/canvas-readback.js?v=20260830-crash-readback';
import { glyphForCellByte, glyphRows, readGpuText } from './renderers/shared/cell-readback.js';
import { validateBuiltInPresetBackendContract } from './renderers/shared/preset-backend-contract.js';
import {
    ASCII_TODAY_CHARACTER_SETS,
    CHARACTER_SET_IDS,
    CHARACTER_SET_OPTIONS,
    activeGlyphRamp,
    characterSetChars,
    sanitizeGlyphRamp
} from './renderers/shared/character-sets.js?v=20260804-ascii-today';
import {
    DITHER_MODE_OPTIONS,
    PALETTE_OPTIONS,
    getPaletteLut,
    paletteById
} from './renderers/shared/palettes.js?v=20260828-palette-dither';
import {
    ADVANCED_MAX_COLUMNS,
    NORMAL_ACCELERATED_MAX_COLUMNS,
    NORMAL_SOFTWARE_MAX_COLUMNS,
    requestedRows,
    resolveGridDimensions
} from './renderers/shared/density-policy.js?v=20260828-density-policy';
import {
    AUDIO_REACTIVE_CONTROLS,
    AUDIO_REACTIVE_DEFAULTS,
    AUDIO_REACTIVE_PRESETS,
    applyAudioReactiveModulation,
    audioReactivePresetTuning,
    audioReactivePresetIsCustom,
    audioReactivePrecision,
    audioReactiveSourceOptions,
    emptyAudioReactiveFeatures,
    smoothAudioReactiveFeatures,
    sanitizeAudioReactiveSettings
} from './renderers/shared/audio-reactive.js?v=20260626-audio-reactive';
import {
    MIDI_PAGE_NAMES,
    MidiMappingEngine,
    UC33E_MIOXC_BINDINGS,
    UC33E_MIOXC_PROFILE,
    coalesceMidiEvents,
    findPreferredMidiPort,
    sanitizeMidiBinding,
    sanitizeMidiBindings
} from './renderers/shared/midi-mapping.js?v=20260711-midi-control';
import {
    DEFAULT_HOLD_SECONDS,
    movePlaylistItem,
    nextPlaylistName,
    nextPlaylistIndex,
    sanitizePresetPlaylist,
    sanitizePresetPlaylists
} from './renderers/shared/preset-playlists.js';
import {
    clearTauriBrowsingData,
    captureTauriCrashReport,
    checkTauriUpdate,
    discardTauriCrashReports,
    disconnectTauriMidi,
    emitTauriEventToApp,
    finishTauriMidiSysexCapture,
    getTauriCrashReportState,
    getTauriOutputDiagnostics,
    installTauriUpdate,
    isTauriRuntime,
    isTauriUpdaterAvailable,
    listenTauriEvent,
    listTauriMidiPorts,
    listTauriOutputDisplays,
    getTauriNativeOutputCapabilities,
    openTauriMediaFile,
    openTauriOutputWindow,
    probeTauriMediaFile,
    readTauriInputAudioFeatures,
    readTauriMidiEvents,
    readTauriMediaSessionFrames,
    readTauriNativeOutputPreviewFrame,
    readTauriRawVideoFrames,
    readTauriSystemAudioFeatures,
    recordTauriMediaDiagnostic,
    requestTauriMediaPermission,
    saveTauriScreenshot,
    sendTauriOutputFrame,
    sendTauriOutputPixels,
    sendTauriOutputState,
    sendTauriMidiSysex,
    setTauriCrashReportHandler,
    setTauriCrashReportPreference,
    startTauriMediaSession,
    startTauriRawVideoSession,
    startTauriInputAudioCapture,
    startTauriMidiSysexCapture,
    startTauriSystemAudioCapture,
    stopTauriInputAudioCapture,
    stopTauriSystemAudioCapture,
    stopTauriMediaSession,
    stopTauriRawVideoSession,
    connectTauriMidi,
    submitTauriCrashReports
} from './renderers/desktop/tauri-adapter.js';
import {
    crashReportSourceLabel,
    crashReportUiState
} from './renderers/desktop/crash-report-ui.js?v=20260830-crash-context';
import {
    RendererDiagnosticLog,
    rendererFailureKey,
    rendererFailureReport
} from './renderers/desktop/renderer-diagnostics.js';
import { DesktopUpdateController } from './renderers/desktop/update-controller.js?v=20260826-launch-update';
import {
    browserScreenPlacement,
    decodeNativeCameraPreviewPacket,
    nativeCameraOwnershipPolicy,
    nativeCameraOutputMode,
    nativeMirrorFrameSize,
    nativeMirrorTargetFps,
    selectBrowserScreen
} from './renderers/desktop/output-display.js';

const $ = (id) => document.getElementById(id);

function redirectUnsafeLoopbackAlias() {
    if (location.protocol === 'http:' && location.hostname === '0.0.0.0') {
        location.replace(`http://127.0.0.1:${location.port}${location.pathname}${location.search}${location.hash}`);
    }
}

redirectUnsafeLoopbackAlias();

const els = {
    sourceMode: $('source-mode'),
    backend: $('backend'),
    togglePlay: $('toggle-play'),
    connectionStatus: $('connection-status'),
    checkUpdate: $('check-update'),
    crashReportStatus: $('crash-report-status'),
    updateStatus: $('update-status'),
    activePresetLabel: $('active-preset-label'),
    sourceLabel: $('source-label'),
    fpsMeter: $('fps-meter'),
    bufferMeter: $('buffer-meter'),
    gridMeter: $('grid-meter'),
    container: $('player-container'),
    gpuStage: $('gpu-stage'),
    canvas: $('ascii-canvas'),
    player: $('ascii-player'),
    transitionLayer: $('transition-layer'),
    overlay: $('play-overlay'),
    statsOverlay: $('stats-overlay'),
    audio: $('ascii-audio'),
    presetList: $('preset-list'),
    presetSearch: $('preset-search'),
    presetSearchStatus: $('preset-search-status'),
    savePreset: $('save-preset'),
    duplicatePreset: $('duplicate-preset'),
    updatePreset: $('update-preset'),
    deletePreset: $('delete-preset'),
    morePresets: $('more-presets'),
    presetOverflowMenu: $('preset-overflow-menu'),
    exportPresets: $('export-presets'),
    importPresets: $('import-presets'),
    managePlaylists: $('manage-playlists'),
    reloadSource: $('reload-source'),
    popoutWindow: $('popout-window'),
    takeScreenshot: $('take-screenshot'),
    copyAscii: $('copy-ascii'),
    copyDialog: $('copy-ascii-dialog'),
    copyText: $('copy-ascii-text'),
    screenshotStatus: $('screenshot-status'),
    outputDisplay: $('output-display'),
    wtfButton: $('wtf-randomize'),
    sourceList: $('source-list'),
    addCustomFile: $('add-custom-file'),
    videoControls: $('video-controls'),
    videoPlayback: $('video-playback'),
    videoMute: $('video-mute'),
    videoVolume: $('video-volume'),
    localMediaFile: $('local-media-file'),
    cameraControlsSlot: $('camera-controls-slot'),
    audioReactiveSource: $('audio-reactive-source'),
    audioReactivePreset: $('audio-reactive-preset'),
    audioReactiveInput: $('audio-reactive-input'),
    audioReactiveToggle: $('audio-reactive-toggle'),
    audioReactiveFile: $('audio-reactive-file'),
    audioReactivePickFile: $('audio-reactive-pick-file'),
    audioReactiveStatus: $('audio-reactive-status'),
    audioReactiveControls: $('audio-reactive-controls'),
    audioReactiveMeters: $('audio-reactive-meters'),
    midiPanel: $('midi-panel'),
    midiConnect: $('midi-connect'),
    midiInput: $('midi-input'),
    midiOutput: $('midi-output'),
    midiStatus: $('midi-status'),
    midiPage: $('midi-page'),
    midiLastMessage: $('midi-last-message'),
    midiSoftTakeover: $('midi-soft-takeover'),
    midiEnsureProfile: $('midi-ensure-profile'),
    midiCaptureProfile: $('midi-capture-profile'),
    midiInstallProfile: $('midi-install-profile'),
    midiVerifyProfile: $('midi-verify-profile'),
    midiLearnTarget: $('midi-learn-target'),
    midiLearn: $('midi-learn'),
    midiResetMappings: $('midi-reset-mappings'),
    midiMappingList: $('midi-mapping-list'),
    controls: $('controls'),
    crashReportDialog: $('crash-report-dialog'),
    crashReportClose: $('crash-report-close'),
    crashReportPreview: $('crash-report-preview'),
    crashReportPreference: $('crash-report-preference'),
    crashReportNote: $('crash-report-note'),
    crashReportCreate: $('crash-report-create'),
    crashReportCreateStatus: $('crash-report-create-status'),
    crashReportDiscard: $('crash-report-discard'),
    crashReportSend: $('crash-report-send'),
    playlistDialog: $('playlist-dialog'),
    playlistClose: $('playlist-close'),
    playlistSelect: $('playlist-select'),
    playlistNew: $('playlist-new'),
    playlistDelete: $('playlist-delete'),
    playlistEditor: $('playlist-editor'),
    playlistName: $('playlist-name'),
    playlistHold: $('playlist-hold'),
    playlistMode: $('playlist-mode'),
    playlistAddPreset: $('playlist-add-preset'),
    playlistAdd: $('playlist-add'),
    playlistItems: $('playlist-items'),
    playlistStatus: $('playlist-status'),
    playlistStop: $('playlist-stop'),
    playlistSave: $('playlist-save'),
    playlistPlay: $('playlist-play')
};

const STORAGE_KEY = 'asciline-remix-state-v1';
const PRESET_KEY = 'asciline-remix-user-presets-v1';
const PLAYLIST_KEY = 'asciline-remix-preset-playlists-v1';
const CUSTOM_SOURCE_KEY = 'asciline-remix-custom-source-v1';
const OUTPUT_DISPLAY_KEY = 'asciline-remix-output-display-v1';
const FPS_DEFAULT_MIGRATION_KEY = 'asciline-remix-fps-default-migrated-v1';
const DEFAULT_SOURCE_MIGRATION_KEY = 'asciline-remix-demo-image-default-migrated-v1';
const CANVAS_ASCII_JITTER_MIGRATION_KEY = 'asciline-remix-canvas-ascii-jitter-migrated-v1';
const MIDI_SETTINGS_KEY = 'ascii-vj-remix-midi-settings-v1';
const MIDI_CUSTOM_BINDINGS_KEY = 'ascii-vj-remix-midi-custom-bindings-v1';
const MIDI_SYSEX_PROFILE_KEY = 'ascii-vj-remix-uc33e-sysex-v1';
const MIDI_PRESET_SLOTS_KEY = 'ascii-vj-remix-midi-preset-slots-v1';
const DEFAULT_PRESET_ID = 'classic-camera-ascii';
const DEFAULT_RENDERER_BACKEND = 'auto';
const CUSTOM_HANDLE_DB = 'asciline-remix-custom-source-db';
const CUSTOM_HANDLE_STORE = 'handles';
const CUSTOM_HANDLE_ID = 'custom-media';
const CUSTOM_SOURCE_ID = 'custom-file';
const CAMERA_SOURCE_ID = 'camera';
const CAMERA_MEDIA_URL = 'camera://local';
const CAMERA_MIX_MEDIA_URL = 'camera://mix';
const CUSTOM_MEDIA_PICKER_OPTIONS = {
    multiple: false,
    excludeAcceptAllOption: false,
    types: [{
        description: 'Media files',
        accept: {
            'video/*': ['.mp4', '.webm', '.mkv'],
            'video/x-matroska': ['.mkv'],
            'image/*': ['.jpg', '.jpeg', '.png', '.gif', '.svg']
        }
    }]
};

const CLASSIC_CAMERA_ASCII_PARAMS = Object.freeze({
    backend: 'canvas2d',
    cols: 170,
    autoRows: true,
    cellWidth: 6,
    cellHeight: 9,
    saturationBoost: 0,
    contrastBoost: 1.75,
    brightness: 1.08,
    gamma: 1,
    bgBlend: 0.04,
    quantizeBits: 0,
    jitterAmount: 0.32,
    jitterSpeed: 0.85,
    sampleX: 0.5,
    sampleY: 0.5,
    smoothing: false,
    solidMode: false,
    glyphMode: true,
    charset: 'classic-camera',
    fontFamily: 'Courier New',
    mode: 1,
    pixel: false,
    codecQuality: 'balanced'
});

const DEFAULT_PARAMS = {
    sourceMode: 'static',
    mediaUrl: 'media/demo.svg',
    mediaType: 'image',
    sourceName: 'Demo Image',
    cameraDeviceId: '',
    cameraSelectedDeviceIds: [],
    cameraFacingMode: 'any',
    cameraResolution: 'auto',
    cameraFps: 30,
    cameraMirror: true,
    cameraLayout: 'grid',
    cameraFit: 'cover',
    loop: true,
    muted: true,
    volume: 1,
    ...CLASSIC_CAMERA_ASCII_PARAMS,
    brightOutput: false,
    // The clean-profile look is Classic Camera ASCII, but renderer selection
    // remains a global capability decision. Individual presets can still opt
    // into a specific compatibility backend.
    backend: DEFAULT_RENDERER_BACKEND,
    rows: 0,
    fps: 60,
    fpsCap: 30,
    ...PALETTE_CYCLE_DEFAULTS,
    ...SPATIAL_DEFAULTS,
    paletteId: 'none',
    paletteMapping: 'nearest',
    ditherMode: 'none',
    ditherStrength: 0.45,
    ditherScale: 1,
    ditherBias: 0,
    ditherInvert: false,
    aspectCorrection: 1,
    codec: 'adaptive',
    codecTolerance: 0,
    bufferSize: 4,
    maxBufferMultiplier: 5,
    lateDropThreshold: 0.1,
    futureWaitThreshold: 0.05,
    customGlyphRamp: '',
    glyphDepth: 96,
    glyphOffset: 0,
    glyphReverse: false,
    glyphColorMode: 'source',
    glyphColor: '#ffffff',
    backgroundColor: '#030405',
    atlasStyle: 'neutral',
    minGlyphIntensity: 180,
    advancedDensity: false,
    statsOverlay: true,
    transitionSeconds: 1.5
};

const RESPONSIVE_FRAME_MS = 1000 / 60;
const AUDIO_REACTIVE_FRAME_MS = 1000 / 120;
const NATIVE_OUTPUT_REACTIVE_SYNC_MS = AUDIO_REACTIVE_FRAME_MS;
const NATIVE_OUTPUT_TRANSITION_LEAD_MS = 64;
const CANVAS_STATIC_SAMPLE_MAX_DIMENSION = 960;
const AUTOMATED_TRANSITION_MIN_SECONDS = 1;
const AUTOMATED_TRANSITION_MAX_SECONDS = 5;
const WTF_MIN_SMOOTH_FPS = 24;
const WTF_MAX_SMOOTH_FPS = 60;
const TAURI_RAW_VIDEO_MAX_DIMENSION = 960;
const TAURI_RAW_VIDEO_MAX_PIXELS = 640 * 360;
const TAURI_RAW_VIDEO_BATCH_SIZE = 2;

const FONT_FAMILY_OPTIONS = Object.freeze([
    ['Courier New', 'Courier New'],
    ['monospace', 'Monospace'],
    ['Menlo', 'Menlo'],
    ['Consolas', 'Consolas']
]);
const FONT_FAMILY_IDS = Object.freeze(FONT_FAMILY_OPTIONS.map(([id]) => id));

const SOURCE_PRESETS = [
    { id: 'demo-image', name: 'Demo Image', mediaUrl: 'media/demo.svg', mediaType: 'image' },
    { id: 'demo-video', name: 'Demo Video', mediaUrl: bundledDemoVideoUrl(), mediaType: 'video' }
];

const CAMERA_RESOLUTION_OPTIONS = [
    ['auto', 'Auto'],
    ['640x480', '480p'],
    ['1280x720', '720p'],
    ['1920x1080', '1080p'],
    ['3840x2160', '4K']
];

const CAMERA_LAYOUT_OPTIONS = [
    ['grid', 'Grid'],
    ['horizontal', 'Split row'],
    ['vertical', 'Stack'],
    ['pip', 'PiP']
];

const CAMERA_FIT_OPTIONS = [
    ['cover', 'Fill'],
    ['contain', 'Fit']
];

const AUDIO_REACTIVE_SOURCE_OPTIONS = audioReactiveSourceOptions({ tauri: isTauriRuntime() });

const AUDIO_REACTIVE_TRANSIENT_FFT_SIZE = 256;
const AUDIO_REACTIVE_SPECTRAL_FFT_SIZE = 1024;
const AUDIO_REACTIVE_BEAT_HISTORY_MS = 300;
const AUDIO_REACTIVE_SILENCE_THRESHOLD = 0.008;
const AUDIO_REACTIVE_SILENCE_NOTICE_MS = 2200;

const CODEC_TOLERANCE = {
    lossless: 0,
    high: 4,
    balanced: 8,
    low: 16
};
const VIDEO_PLAY_TIMEOUT_MS = 900;
const GPU_QUEUE_SETTLE_TIMEOUT_MS = 160;

const ASCII_TODAY_PRESETS = Object.freeze(ASCII_TODAY_CHARACTER_SETS.map((characterSet) => Object.freeze({
    id: characterSet.id,
    name: characterSet.label,
    readonly: true,
    transitionSeconds: 1.1,
    params: Object.freeze({
        backend: 'canvas2d',
        cols: 170,
        autoRows: true,
        cellWidth: 6,
        cellHeight: 9,
        saturationBoost: 0.08,
        contrastBoost: 1.9,
        brightness: 1.06,
        gamma: 1,
        bgBlend: 0.05,
        quantizeBits: 0,
        jitterAmount: 0.3,
        jitterSpeed: 0.8,
        sampleX: 0.5,
        sampleY: 0.5,
        smoothing: false,
        solidMode: false,
        glyphMode: true,
        charset: characterSet.id,
        fontFamily: 'Courier New',
        mode: 1,
        pixel: false,
        codecQuality: 'balanced'
    })
})));
const ASCII_TODAY_PRESET_IDS = Object.freeze(ASCII_TODAY_PRESETS.map((preset) => preset.id));

const PALETTE_PRESETS = Object.freeze([
    { id: 'palette-signal-court', name: 'Signal Court', paletteId: 'signal-court', ditherMode: 'bayer4' },
    { id: 'palette-ember-gold', name: 'Ember Gold Braille', paletteId: 'ember-gold', paletteMapping: 'luminance', ditherMode: 'bayer4', charset: 'braille' },
    { id: 'palette-prism-armor', name: 'Prism Armor', paletteId: 'prism-armor', ditherMode: 'bayer2', solidMode: true, glyphMode: false, pixel: true },
    { id: 'palette-verdigris-clay', name: 'Verdigris Clay', paletteId: 'verdigris-clay', ditherMode: 'bayer8' },
    { id: 'palette-forest-kiln', name: 'Forest Kiln Hangul', paletteId: 'forest-kiln', paletteMapping: 'luminance', ditherMode: 'bayer4', charset: 'hangul' },
    { id: 'palette-soft-voltage', name: 'Soft Voltage Hiragana', paletteId: 'soft-voltage', paletteMapping: 'luminance', ditherMode: 'bayer4', charset: 'hiragana' },
    { id: 'palette-midnight-scan', name: 'Midnight Scan CJK', paletteId: 'midnight-scan', paletteMapping: 'luminance', ditherMode: 'bayer8', charset: 'cjk-basic' },
    { id: 'palette-cyan-fog', name: 'Cyan Fog Katakana', paletteId: 'cyan-fog', paletteMapping: 'luminance', ditherMode: 'bayer4', charset: 'katakana' },
    { id: 'palette-dark-parade', name: 'Dark Parade Boxes', paletteId: 'dark-parade', ditherMode: 'bayer2', charset: 'box-drawing' },
    { id: 'palette-sea-glass-array', name: 'Sea Glass Array', paletteId: 'sea-glass-array', ditherMode: 'bayer8', charset: 'cjk-marks' }
].map((preset) => Object.freeze({
    id: preset.id,
    name: preset.name,
    readonly: true,
    transitionSeconds: 1.25,
    params: Object.freeze({
        cols: preset.charset ? 240 : 360,
        autoRows: true,
        cellWidth: preset.charset ? 8 : 3,
        cellHeight: preset.charset ? 12 : 5,
        saturationBoost: 1.15,
        contrastBoost: 1.45,
        brightness: 1.04,
        gamma: 1,
        bgBlend: 0.08,
        paletteId: preset.paletteId,
        paletteMapping: preset.paletteMapping || 'nearest',
        ditherMode: preset.ditherMode,
        ditherStrength: 0.58,
        ditherScale: 1,
        ditherBias: 0,
        jitterAmount: 0.18,
        jitterSpeed: 0.65,
        smoothing: false,
        solidMode: preset.solidMode || false,
        glyphMode: preset.glyphMode ?? true,
        charset: preset.charset || 'point-click',
        mode: 3,
        pixel: preset.pixel || false,
        codecQuality: 'balanced'
    })
})));
const PALETTE_PRESET_IDS = Object.freeze(PALETTE_PRESETS.map((preset) => preset.id));

const BUILTIN_PRESETS = [
    {
        id: 'point-click-default',
        name: 'Dense Color ASCII',
        readonly: true,
        transitionSeconds: 1.5,
        params: {
            cols: 480,
            cellWidth: 2,
            cellHeight: 3,
            saturationBoost: 1.4,
            contrastBoost: 1.2,
            bgBlend: 0.3,
            jitterAmount: 0.6,
            jitterSpeed: 1,
            solidMode: false,
            glyphMode: true,
            mode: 5,
            pixel: false,
            codecQuality: 'lossless'
        }
    },
    {
        id: 'classic-camera-ascii',
        name: 'Classic Camera ASCII',
        readonly: true,
        transitionSeconds: 1.1,
        params: CLASSIC_CAMERA_ASCII_PARAMS
    },
    {
        id: 'ascii-world-mint',
        name: 'ASCII World Mint',
        readonly: true,
        transitionSeconds: 1.2,
        // Original preset inspired by yeahpython's ASCII World palette and
        // thin drawing characters: https://yeahpython.github.io/game/game.html
        params: {
            cols: 180,
            autoRows: true,
            cellWidth: 8,
            cellHeight: 12,
            saturationBoost: 0,
            contrastBoost: 1.55,
            brightness: 1,
            gamma: 1.1,
            bgBlend: 0,
            quantizeBits: 0,
            paletteId: 'none',
            ditherMode: 'none',
            jitterAmount: 0.32,
            jitterSpeed: 0.85,
            sampleX: 0.5,
            sampleY: 0.5,
            smoothing: false,
            solidMode: false,
            glyphMode: true,
            charset: 'custom',
            customGlyphRamp: '   ._-/\\|+',
            glyphDepth: 96,
            glyphOffset: 0,
            glyphReverse: false,
            glyphColorMode: 'fixed',
            glyphColor: '#15ffcd',
            backgroundColor: '#042a33',
            fontFamily: 'monospace',
            mode: 1,
            pixel: false,
            codecQuality: 'balanced'
        }
    },
    {
        id: 'ascii-city-nightshift',
        name: 'ASCII City Nightshift',
        readonly: true,
        transitionSeconds: 1.4,
        // Night-scene styling inspired by https://tweakyourpc.github.io/ascii-city/
        params: {
            cols: 200,
            autoRows: true,
            cellWidth: 8,
            cellHeight: 14,
            saturationBoost: 0.9,
            contrastBoost: 1.65,
            brightness: 0.92,
            gamma: 1.2,
            bgBlend: 0,
            quantizeBits: 0,
            paletteId: 'city-nightshift',
            paletteMapping: 'nearest',
            ditherMode: 'none',
            jitterAmount: 0.28,
            jitterSpeed: 0.65,
            sampleX: 0.5,
            sampleY: 0.5,
            smoothing: false,
            solidMode: false,
            glyphMode: true,
            charset: 'custom',
            customGlyphRamp: '  .:|#%8',
            glyphDepth: 96,
            glyphOffset: 0,
            glyphReverse: false,
            glyphColorMode: 'palette',
            backgroundColor: '#03040c',
            fontFamily: 'monospace',
            mode: 3,
            pixel: false,
            codecQuality: 'balanced'
        }
    },
    {
        id: 'ansi-newsprint',
        name: 'ANSI Newsprint',
        readonly: true,
        transitionSeconds: 1.35,
        params: {
            backend: 'canvas2d',
            cols: 210,
            autoRows: true,
            cellWidth: 5,
            cellHeight: 8,
            saturationBoost: 0.08,
            contrastBoost: 2.15,
            brightness: 1.18,
            gamma: 0.92,
            bgBlend: 0.1,
            quantizeBits: 1,
            jitterAmount: 0.28,
            jitterSpeed: 0.72,
            sampleX: 0.5,
            sampleY: 0.5,
            smoothing: false,
            solidMode: false,
            glyphMode: true,
            charset: 'asciline',
            fontFamily: 'Courier New',
            mode: 1,
            pixel: false,
            codecQuality: 'balanced'
        }
    },
    {
        id: 'terminal-mono',
        name: 'Terminal Mono',
        readonly: true,
        transitionSeconds: 1.2,
        params: {
            backend: 'canvas2d',
            cols: 140,
            autoRows: true,
            cellWidth: 7,
            cellHeight: 11,
            saturationBoost: 0,
            contrastBoost: 2.55,
            brightness: 0.9,
            gamma: 1.35,
            bgBlend: 0.28,
            quantizeBits: 2,
            jitterAmount: 0.24,
            jitterSpeed: 0.55,
            sampleX: 0.5,
            sampleY: 0.5,
            smoothing: false,
            solidMode: false,
            glyphMode: true,
            charset: 'classic-camera',
            fontFamily: 'Menlo',
            mode: 1,
            pixel: false,
            codecQuality: 'low'
        }
    },
    {
        id: 'dense-typewriter',
        name: 'Dense Typewriter',
        readonly: true,
        transitionSeconds: 1.4,
        params: {
            backend: 'canvas2d',
            cols: 260,
            autoRows: true,
            cellWidth: 4,
            cellHeight: 7,
            saturationBoost: 0.18,
            contrastBoost: 1.95,
            brightness: 1.05,
            gamma: 0.86,
            bgBlend: 0.08,
            quantizeBits: 0,
            jitterAmount: 0.38,
            jitterSpeed: 0.7,
            sampleX: 0.5,
            sampleY: 0.5,
            smoothing: false,
            solidMode: false,
            glyphMode: true,
            charset: 'point-click',
            fontFamily: 'Courier New',
            mode: 2,
            pixel: false,
            codecQuality: 'balanced'
        }
    },
    ...ASCII_TODAY_PRESETS,
    ...PALETTE_PRESETS,
    ...COLOR_CYCLE_PRESETS,
    ...SPATIAL_PRESETS,
    ...FRACTAL_ACCENT_PRESETS,
    {
        id: 'arcade-rain',
        name: 'Arcade Rain',
        readonly: true,
        transitionSeconds: 1.4,
        params: {
            cols: 520,
            cellWidth: 2,
            cellHeight: 3,
            saturationBoost: 1.65,
            contrastBoost: 1.35,
            brightness: 0.95,
            bgBlend: 0.25,
            jitterAmount: 0.45,
            jitterSpeed: 1.1,
            quantizeBits: 0,
            mode: 5,
            pixel: false,
            codecQuality: 'high'
        }
    },
    {
        id: 'posterized-dream',
        name: 'Posterized Dream',
        readonly: true,
        transitionSeconds: 1.2,
        params: {
            cols: 460,
            cellWidth: 3,
            cellHeight: 4,
            saturationBoost: 1.22,
            contrastBoost: 1.72,
            brightness: 1.04,
            bgBlend: 0.16,
            jitterAmount: 0.08,
            jitterSpeed: 0.2,
            quantizeBits: 4,
            mode: 3,
            pixel: false,
            codecQuality: 'high'
        }
    },
    {
        id: 'night-vision-terminal',
        name: 'Night Vision Terminal',
        readonly: true,
        transitionSeconds: 1.8,
        params: {
            cols: 440,
            cellWidth: 2,
            cellHeight: 3,
            saturationBoost: 0.62,
            contrastBoost: 1.55,
            brightness: 0.82,
            bgBlend: 0.34,
            jitterAmount: 0.22,
            jitterSpeed: 0.55,
            quantizeBits: 3,
            mode: 3,
            pixel: false,
            codecQuality: 'balanced'
        }
    },
    {
        id: 'ditherpunk-ultra',
        name: 'Ditherpunk Ultra',
        readonly: true,
        transitionSeconds: 1,
        params: {
            cols: 520,
            cellWidth: 2,
            cellHeight: 2,
            saturationBoost: 1.82,
            contrastBoost: 1.42,
            brightness: 1,
            bgBlend: 0.12,
            jitterAmount: 0.34,
            jitterSpeed: 1.35,
            quantizeBits: 1,
            mode: 5,
            pixel: false,
            codecQuality: 'high'
        }
    },
    {
        id: 'signal-loss',
        name: 'Signal Loss',
        readonly: true,
        transitionSeconds: 0.9,
        params: {
            cols: 390,
            cellWidth: 3,
            cellHeight: 4,
            saturationBoost: 1.3,
            contrastBoost: 1.08,
            brightness: 0.92,
            bgBlend: 0.52,
            jitterAmount: 0.8,
            jitterSpeed: 2.1,
            quantizeBits: 5,
            mode: 2,
            pixel: false,
            codecQuality: 'low'
        }
    },
    {
        id: 'pixel-mirage',
        name: 'Pixel Mirage',
        readonly: true,
        transitionSeconds: 1.1,
        params: {
            cols: 520,
            cellWidth: 2,
            cellHeight: 2,
            saturationBoost: 1.72,
            contrastBoost: 1.22,
            brightness: 1,
            bgBlend: 0.18,
            jitterAmount: 0.3,
            jitterSpeed: 0.9,
            solidMode: true,
            glyphMode: false,
            mode: 5,
            pixel: true,
            codecQuality: 'high'
        }
    },
    {
        id: 'solar-guillotine',
        name: 'Solar Guillotine',
        readonly: true,
        transitionSeconds: 0.7,
        params: {
            cols: 640,
            cellWidth: 1,
            cellHeight: 2,
            saturationBoost: 2.75,
            contrastBoost: 2.45,
            brightness: 1.18,
            gamma: 0.72,
            bgBlend: 0.04,
            jitterAmount: 0.72,
            jitterSpeed: 2.8,
            quantizeBits: 0,
            paletteId: 'solar-standard',
            ditherMode: 'bayer4',
            mode: 5,
            pixel: false,
            codecQuality: 'high'
        }
    },
    {
        id: 'acid-snowstorm',
        name: 'Acid Snowstorm',
        readonly: true,
        transitionSeconds: 0.8,
        params: {
            cols: 620,
            cellWidth: 1,
            cellHeight: 2,
            saturationBoost: 3,
            contrastBoost: 1.8,
            brightness: 1.35,
            gamma: 0.62,
            bgBlend: 0.08,
            jitterAmount: 1,
            jitterSpeed: 4,
            quantizeBits: 2,
            mode: 5,
            pixel: false,
            codecQuality: 'low'
        }
    },
    {
        id: 'blacklight-crush',
        name: 'Blacklight Crush',
        readonly: true,
        transitionSeconds: 1,
        params: {
            cols: 640,
            cellWidth: 2,
            cellHeight: 2,
            saturationBoost: 2.45,
            contrastBoost: 2.8,
            brightness: 0.68,
            gamma: 1.8,
            bgBlend: 0.06,
            jitterAmount: 0.46,
            jitterSpeed: 1.9,
            quantizeBits: 1,
            paletteId: 'moss-ultraviolet',
            ditherMode: 'bayer4',
            mode: 4,
            pixel: false,
            codecQuality: 'balanced'
        }
    },
    {
        id: 'teletext-reactor',
        name: 'Teletext Reactor',
        readonly: true,
        transitionSeconds: 1.1,
        params: {
            cols: 420,
            cellWidth: 4,
            cellHeight: 4,
            saturationBoost: 2.2,
            contrastBoost: 2.25,
            brightness: 1.08,
            gamma: 0.88,
            bgBlend: 0.18,
            jitterAmount: 0.16,
            jitterSpeed: 0.7,
            quantizeBits: 6,
            paletteId: 'primary-rite',
            ditherMode: 'bayer2',
            solidMode: true,
            glyphMode: false,
            mode: 2,
            pixel: true,
            codecQuality: 'low'
        }
    },
    {
        id: 'static-cathedral',
        name: 'Static Cathedral',
        readonly: true,
        transitionSeconds: 2.6,
        params: {
            cols: 520,
            cellWidth: 1,
            cellHeight: 1,
            saturationBoost: 0.72,
            contrastBoost: 2.95,
            brightness: 0.92,
            gamma: 1.35,
            bgBlend: 0.72,
            jitterAmount: 0.92,
            jitterSpeed: 3.4,
            quantizeBits: 5,
            mode: 3,
            pixel: false,
            codecQuality: 'low'
        }
    },
    {
        id: 'infrared-riot',
        name: 'Infrared Riot',
        readonly: true,
        transitionSeconds: 0.9,
        params: {
            cols: 560,
            cellWidth: 2,
            cellHeight: 3,
            saturationBoost: 2.9,
            contrastBoost: 1.95,
            brightness: 0.9,
            gamma: 1.55,
            bgBlend: 0.38,
            jitterAmount: 0.64,
            jitterSpeed: 2.5,
            quantizeBits: 3,
            mode: 3,
            pixel: false,
            codecQuality: 'balanced'
        }
    },
    {
        id: 'chrome-wound',
        name: 'Chrome Wound',
        readonly: true,
        transitionSeconds: 1.3,
        params: {
            cols: 520,
            cellWidth: 2,
            cellHeight: 2,
            saturationBoost: 0,
            contrastBoost: 3,
            brightness: 1.15,
            gamma: 0.58,
            bgBlend: 0.12,
            jitterAmount: 0.24,
            jitterSpeed: 1.2,
            quantizeBits: 1,
            mode: 1,
            pixel: false,
            codecQuality: 'high'
        }
    },
    {
        id: 'paper-shredder',
        name: 'Paper Shredder',
        readonly: true,
        transitionSeconds: 1.7,
        params: {
            backend: 'canvas2d',
            cols: 240,
            cellWidth: 8,
            cellHeight: 12,
            saturationBoost: 0.05,
            contrastBoost: 2.1,
            brightness: 1.55,
            gamma: 1.05,
            bgBlend: 0.82,
            jitterAmount: 0.18,
            jitterSpeed: 0.45,
            quantizeBits: 6,
            solidMode: false,
            glyphMode: true,
            mode: 2,
            pixel: false,
            codecQuality: 'low'
        }
    },
    {
        id: 'terminal-collapse',
        name: 'Terminal Collapse',
        readonly: true,
        transitionSeconds: 0.6,
        params: {
            cols: 340,
            cellWidth: 3,
            cellHeight: 5,
            saturationBoost: 0.34,
            contrastBoost: 2.75,
            brightness: 0.78,
            gamma: 1.65,
            bgBlend: 0.62,
            jitterAmount: 1,
            jitterSpeed: 3.7,
            quantizeBits: 6,
            solidMode: false,
            glyphMode: true,
            mode: 1,
            pixel: false,
            codecQuality: 'low'
        }
    },
    {
        id: 'neon-razorstorm',
        name: 'Neon Razorstorm',
        readonly: true,
        transitionSeconds: 0.85,
        params: {
            cols: 600,
            cellWidth: 1,
            cellHeight: 2,
            saturationBoost: 3,
            contrastBoost: 2.35,
            brightness: 1.08,
            gamma: 0.72,
            bgBlend: 0.08,
            jitterAmount: 0.96,
            jitterSpeed: 3.9,
            quantizeBits: 1,
            mode: 5,
            pixel: false,
            codecQuality: 'low'
        }
    },
    {
        id: 'plasma-bruise',
        name: 'Plasma Bruise',
        readonly: true,
        transitionSeconds: 1.25,
        params: {
            cols: 620,
            cellWidth: 2,
            cellHeight: 3,
            saturationBoost: 2.85,
            contrastBoost: 2.15,
            brightness: 0.92,
            gamma: 1.85,
            bgBlend: 0.18,
            jitterAmount: 0.78,
            jitterSpeed: 2.7,
            quantizeBits: 2,
            paletteId: 'jewel-circuit',
            ditherMode: 'bayer4',
            mode: 4,
            pixel: false,
            codecQuality: 'balanced'
        }
    },
    {
        id: 'toxic-halftone',
        name: 'Toxic Halftone',
        readonly: true,
        transitionSeconds: 1.05,
        params: {
            cols: 360,
            cellWidth: 4,
            cellHeight: 6,
            saturationBoost: 2.55,
            contrastBoost: 2.5,
            brightness: 1.12,
            gamma: 0.9,
            bgBlend: 0.16,
            jitterAmount: 0.52,
            jitterSpeed: 1.8,
            quantizeBits: 5,
            solidMode: false,
            glyphMode: true,
            mode: 3,
            pixel: false,
            codecQuality: 'low'
        }
    },
    {
        id: 'magma-telemetry',
        name: 'Magma Telemetry',
        readonly: true,
        transitionSeconds: 1.45,
        params: {
            cols: 520,
            cellWidth: 2,
            cellHeight: 2,
            saturationBoost: 2.7,
            contrastBoost: 2.05,
            brightness: 0.86,
            gamma: 1.2,
            bgBlend: 0.28,
            jitterAmount: 0.88,
            jitterSpeed: 3.2,
            quantizeBits: 3,
            mode: 5,
            pixel: false,
            codecQuality: 'balanced'
        }
    },
    {
        id: 'laser-rot',
        name: 'Laser Rot',
        readonly: true,
        transitionSeconds: 0.75,
        params: {
            cols: 640,
            cellWidth: 1,
            cellHeight: 2,
            saturationBoost: 2.95,
            contrastBoost: 2.65,
            brightness: 0.74,
            gamma: 1.55,
            bgBlend: 0.2,
            jitterAmount: 1,
            jitterSpeed: 4,
            quantizeBits: 0,
            mode: 5,
            pixel: false,
            codecQuality: 'low'
        }
    },
    {
        id: 'cyberdelic-riot',
        name: 'Cyberdelic Riot',
        readonly: true,
        transitionSeconds: 1.15,
        params: {
            cols: 520,
            cellWidth: 3,
            cellHeight: 3,
            saturationBoost: 3,
            contrastBoost: 1.9,
            brightness: 1.18,
            gamma: 0.68,
            bgBlend: 0.1,
            jitterAmount: 0.72,
            jitterSpeed: 2.9,
            quantizeBits: 2,
            paletteId: 'spectrum-vault',
            ditherMode: 'bayer4',
            solidMode: true,
            glyphMode: false,
            mode: 5,
            pixel: true,
            codecQuality: 'high'
        }
    },
    {
        id: 'ultraviolet-siren',
        name: 'Ultraviolet Siren',
        readonly: true,
        transitionSeconds: 1.35,
        params: {
            cols: 460,
            cellWidth: 3,
            cellHeight: 5,
            saturationBoost: 2.65,
            contrastBoost: 2.75,
            brightness: 0.82,
            gamma: 2.05,
            bgBlend: 0.24,
            jitterAmount: 0.42,
            jitterSpeed: 1.7,
            quantizeBits: 4,
            mode: 4,
            pixel: false,
            codecQuality: 'balanced'
        }
    },
    {
        id: 'glitch-orchid',
        name: 'Glitch Orchid',
        readonly: true,
        transitionSeconds: 0.95,
        params: {
            cols: 640,
            cellWidth: 1,
            cellHeight: 3,
            saturationBoost: 2.35,
            contrastBoost: 2.3,
            brightness: 1.02,
            gamma: 0.82,
            bgBlend: 0.12,
            jitterAmount: 0.94,
            jitterSpeed: 3.5,
            quantizeBits: 2,
            mode: 5,
            pixel: false,
            codecQuality: 'low'
        }
    },
    {
        id: 'gamma-sinkhole',
        name: 'Gamma Sinkhole',
        readonly: true,
        transitionSeconds: 1.05,
        params: {
            cols: 132,
            cellWidth: 8,
            cellHeight: 12,
            saturationBoost: 0.1,
            contrastBoost: 2.85,
            brightness: 1.55,
            gamma: 0.28,
            bgBlend: 0.03,
            jitterAmount: 0.9,
            jitterSpeed: 3.7,
            quantizeBits: 6,
            paletteId: 'blush-lichen',
            ditherMode: 'bayer4',
            solidMode: false,
            glyphMode: true,
            mode: 1,
            pixel: false,
            codecQuality: 'low'
        }
    },
    {
        id: 'candy-fragmenter',
        name: 'Candy Fragmenter',
        readonly: true,
        transitionSeconds: 0.8,
        params: {
            cols: 116,
            cellWidth: 9,
            cellHeight: 13,
            saturationBoost: 3,
            contrastBoost: 2.55,
            brightness: 1.05,
            gamma: 0.58,
            bgBlend: 0.05,
            jitterAmount: 1,
            jitterSpeed: 4,
            quantizeBits: 6,
            solidMode: true,
            glyphMode: false,
            mode: 5,
            pixel: true,
            codecQuality: 'low'
        }
    },
    {
        id: 'white-hot-decoder',
        name: 'White-Hot Decoder',
        readonly: true,
        transitionSeconds: 1.2,
        params: {
            cols: 180,
            cellWidth: 6,
            cellHeight: 9,
            saturationBoost: 0.04,
            contrastBoost: 3,
            brightness: 0.9,
            gamma: 2.75,
            bgBlend: 0.02,
            jitterAmount: 0.72,
            jitterSpeed: 3.25,
            quantizeBits: 6,
            solidMode: false,
            glyphMode: true,
            mode: 1,
            pixel: false,
            codecQuality: 'balanced'
        }
    },
    {
        id: 'chromatic-meltdown',
        name: 'Chromatic Meltdown',
        readonly: true,
        transitionSeconds: 0.7,
        params: {
            cols: 96,
            cellWidth: 10,
            cellHeight: 15,
            saturationBoost: 3,
            contrastBoost: 3,
            brightness: 0.84,
            gamma: 2.35,
            bgBlend: 0.04,
            jitterAmount: 1,
            jitterSpeed: 3.95,
            quantizeBits: 6,
            solidMode: true,
            glyphMode: false,
            mode: 5,
            pixel: true,
            codecQuality: 'low'
        }
    },
    {
        id: 'dead-channel-confetti',
        name: 'Dead Channel Confetti',
        readonly: true,
        transitionSeconds: 1.35,
        params: {
            cols: 150,
            cellWidth: 7,
            cellHeight: 11,
            saturationBoost: 0,
            contrastBoost: 2.35,
            brightness: 1.22,
            gamma: 0.42,
            bgBlend: 0.06,
            jitterAmount: 1,
            jitterSpeed: 4,
            quantizeBits: 6,
            solidMode: false,
            glyphMode: true,
            mode: 2,
            pixel: false,
            codecQuality: 'low'
        }
    },
    {
        id: 'sugar-voltage',
        name: 'Sugar Voltage',
        readonly: true,
        transitionSeconds: 0.9,
        params: {
            cols: 210,
            cellWidth: 5,
            cellHeight: 8,
            saturationBoost: 3,
            contrastBoost: 1.85,
            brightness: 0.88,
            gamma: 3,
            bgBlend: 0.01,
            jitterAmount: 0.94,
            jitterSpeed: 3.8,
            quantizeBits: 6,
            solidMode: false,
            glyphMode: true,
            mode: 5,
            pixel: false,
            codecQuality: 'balanced'
        }
    },
    {
        id: 'bitcrush-sunburn',
        name: 'Bitcrush Sunburn',
        readonly: true,
        transitionSeconds: 1,
        params: {
            cols: 88,
            cellWidth: 11,
            cellHeight: 16,
            saturationBoost: 2.7,
            contrastBoost: 2.95,
            brightness: 1.18,
            gamma: 0.5,
            bgBlend: 0.02,
            jitterAmount: 0.86,
            jitterSpeed: 3.55,
            quantizeBits: 6,
            solidMode: false,
            glyphMode: true,
            mode: 4,
            pixel: false,
            codecQuality: 'low'
        }
    },
    {
        id: 'neon-sledgehammer',
        name: 'Neon Sledgehammer',
        readonly: true,
        transitionSeconds: 0.65,
        params: {
            cols: 80,
            cellWidth: 12,
            cellHeight: 16,
            saturationBoost: 3,
            contrastBoost: 2.7,
            brightness: 0.96,
            gamma: 2.6,
            bgBlend: 0,
            jitterAmount: 1,
            jitterSpeed: 4,
            quantizeBits: 6,
            solidMode: true,
            glyphMode: false,
            mode: 5,
            pixel: true,
            codecQuality: 'low'
        }
    }
];

const BUILTIN_PRESET_DISPLAY_ORDER = [
    'point-click-default',
    'classic-camera-ascii',
    'ansi-newsprint',
    'terminal-mono',
    'dense-typewriter',
    ...ASCII_TODAY_PRESET_IDS,
    ...PALETTE_PRESET_IDS,
    'neon-sledgehammer',
    'arcade-rain',
    'gamma-sinkhole',
    'chrome-wound',
    'candy-fragmenter',
    'posterized-dream',
    'dead-channel-confetti',
    'solar-guillotine',
    'paper-shredder',
    'cyberdelic-riot',
    'night-vision-terminal',
    'white-hot-decoder',
    'acid-snowstorm',
    'pixel-mirage',
    'chromatic-meltdown',
    'blacklight-crush',
    'signal-loss',
    'sugar-voltage',
    'teletext-reactor',
    'bitcrush-sunburn',
    'ditherpunk-ultra',
    'terminal-collapse',
    'infrared-riot',
    'laser-rot',
    'static-cathedral',
    'toxic-halftone',
    'plasma-bruise',
    'magma-telemetry',
    'glitch-orchid',
    'ultraviolet-siren',
    'neon-razorstorm',
    'ascii-world-mint',
    'ascii-city-nightshift'
];

const EXTREME_WTF_PRESET_IDS = [
    'neon-sledgehammer',
    'gamma-sinkhole',
    'candy-fragmenter',
    'white-hot-decoder',
    'chromatic-meltdown',
    'dead-channel-confetti',
    'sugar-voltage',
    'bitcrush-sunburn',
    'terminal-collapse',
    'chrome-wound',
    'paper-shredder',
    'laser-rot'
];
const ASCII_WTF_PRESET_IDS = [
    'classic-camera-ascii',
    'ansi-newsprint',
    'terminal-mono',
    'dense-typewriter',
    ...ASCII_TODAY_PRESET_IDS
];
const WTF_ANCHOR_PRESET_IDS = [
    ...EXTREME_WTF_PRESET_IDS,
    ...ASCII_WTF_PRESET_IDS,
    ...FRACTAL_ACCENT_PRESETS.map(p => p.id)
];
const randomWtfVisualParams = () => ({...randomWtfSpatialParams(), ...randomWtfAccentParams()});
const ASCII_WTF_PRESET_ID_SET = new Set(ASCII_WTF_PRESET_IDS);

const BUILTIN_PRESET_BY_ID = new Map(BUILTIN_PRESETS.map((preset) => [preset.id, preset]));
const BUILTIN_PRESETS_DISPLAY = [
    ...BUILTIN_PRESET_DISPLAY_ORDER.map((id) => BUILTIN_PRESET_BY_ID.get(id)).filter(Boolean),
    ...BUILTIN_PRESETS.filter((preset) => !BUILTIN_PRESET_DISPLAY_ORDER.includes(preset.id))
];
const PRESET_NAME_COLLATOR = new Intl.Collator('en', { sensitivity: 'base', numeric: true });

function sortPresetsByName(presets) {
    return [...presets].sort((left, right) => (
        PRESET_NAME_COLLATOR.compare(left.name, right.name) || String(left.id).localeCompare(String(right.id))
    ));
}

function normalizePresetSearch(value) {
    return String(value || '').trim().toLocaleLowerCase('en-US');
}
const ASCII_WTF_PRESETS = ASCII_WTF_PRESET_IDS.map((id) => BUILTIN_PRESET_BY_ID.get(id)).filter(Boolean);
const WTF_ANCHOR_PRESETS = WTF_ANCHOR_PRESET_IDS.map((id) => BUILTIN_PRESET_BY_ID.get(id)).filter(Boolean);
const CANVAS_ASCII_JITTER_MIGRATIONS = ASCII_WTF_PRESETS.map((preset) => ({
    id: preset.id,
    match: {
        backend: preset.params.backend,
        cols: preset.params.cols,
        autoRows: preset.params.autoRows,
        cellWidth: preset.params.cellWidth,
        cellHeight: preset.params.cellHeight,
        glyphMode: preset.params.glyphMode,
        solidMode: preset.params.solidMode,
        pixel: preset.params.pixel,
        charset: preset.params.charset,
        fontFamily: preset.params.fontFamily,
        mode: preset.params.mode
    },
    jitterAmount: preset.params.jitterAmount,
    jitterSpeed: preset.params.jitterSpeed,
    sampleX: preset.params.sampleX,
    sampleY: preset.params.sampleY
}));

const CONTROL_GROUPS = [
    { title: 'Space / Motion', controls: SPATIAL_CONTROLS.filter(c => !c.group) },
    { title: 'Fractal Accents', controls: SPATIAL_CONTROLS.filter(c => c.group === 'Fractal Accents') },
    {
        title: 'Playback',
        controls: [
            { key: 'transitionSeconds', label: 'Default transition', type: 'range', min: 0, max: 8, step: 0.1, unit: 's' },
            { key: 'volume', label: 'Volume', type: 'range', min: 0, max: 1, step: 0.01 },
            { key: 'loop', label: 'Loop static media', type: 'checkbox' },
            { key: 'muted', label: 'Mute static media', type: 'checkbox' },
            { key: 'statsOverlay', label: 'Stats overlay', type: 'checkbox' }
        ]
    },
    {
        title: 'Grid',
        controls: [
            { key: 'cols', label: 'Columns', type: 'range', min: 80, max: ADVANCED_MAX_COLUMNS, step: 1 },
            { key: 'advancedDensity', label: 'Advanced density', description: 'Up to 900 columns · no 30 FPS guarantee', type: 'checkbox' },
            { key: 'autoRows', label: 'Auto rows', type: 'checkbox' },
            { key: 'rows', label: 'Rows', type: 'range', min: 20, max: 360, step: 1 },
            { key: 'cellWidth', label: 'Cell width', type: 'range', min: 1, max: 12, step: 1, unit: 'px' },
            { key: 'cellHeight', label: 'Cell height', type: 'range', min: 1, max: 16, step: 1, unit: 'px' },
            { key: 'aspectCorrection', label: 'Aspect correction', type: 'range', min: 0.5, max: 1.6, step: 0.01 }
        ]
    },
    {
        title: 'Color',
        controls: [
            { key: 'brightOutput', label: 'Bright output', type: 'checkbox' },
            { key: 'saturationBoost', label: 'Saturation', type: 'range', min: 0, max: 3, step: 0.01 },
            { key: 'contrastBoost', label: 'Contrast', type: 'range', min: 0, max: 3, step: 0.01 },
            { key: 'brightness', label: 'Brightness', type: 'range', min: 0, max: 2, step: 0.01 },
            { key: 'gamma', label: 'Gamma', type: 'range', min: 0.2, max: 3, step: 0.01 },
            { key: 'bgBlend', label: 'Background blend', type: 'range', min: 0, max: 1, step: 0.01 },
            { key: 'quantizeBits', label: 'Quantize bits', type: 'range', min: 0, max: 6, step: 1 },
            { key: 'paletteId', label: 'Palette', type: 'select', options: PALETTE_OPTIONS },
            { key: 'paletteCycleMode', label: 'Color cycling', type: 'select', options: [['off', 'Off'], ['classic', 'Classic'], ['blend', 'Blend']] },
            { key: 'paletteCycleSpeed', label: 'Cycle speed', type: 'range', min: -4, max: 4, step: 0.05, unit: '×' },
            { key: 'paletteCycleAmount', label: 'Cycle amount', type: 'range', min: 0, max: 1, step: 0.01 },
            { key: 'paletteMapping', label: 'Palette mapping', type: 'select', options: [['nearest', 'Nearest color'], ['luminance', 'Luminance ramp']] },
            { key: 'mode', label: 'Stream mode', type: 'select', options: [['1', '1 B&W'], ['2', '2 512c'], ['3', '3 32K'], ['4', '4 262K'], ['5', '5 16M']] },
            { key: 'pixel', label: 'Pixel stream', type: 'checkbox' }
        ]
    },
    {
        title: 'Dither',
        controls: [
            { key: 'ditherMode', label: 'Ordered dither', type: 'select', options: DITHER_MODE_OPTIONS },
            { key: 'ditherStrength', label: 'Strength', type: 'range', min: 0, max: 1, step: 0.01 },
            { key: 'ditherScale', label: 'Pattern scale', type: 'range', min: 1, max: 8, step: 1 },
            { key: 'ditherBias', label: 'Bias', type: 'range', min: -1, max: 1, step: 0.01 },
            { key: 'ditherInvert', label: 'Invert pattern', type: 'checkbox' }
        ]
    },
    {
        title: 'Sampling',
        controls: [
            { key: 'fps', label: 'Target FPS', type: 'range', min: 1, max: 60, step: 1 },
            { key: 'jitterAmount', label: 'Jitter amount', type: 'range', min: 0, max: 1, step: 0.01 },
            { key: 'jitterSpeed', label: 'Jitter speed', type: 'range', min: 0, max: 4, step: 0.01 },
            { key: 'sampleX', label: 'Sample X', type: 'range', min: 0, max: 1, step: 0.01 },
            { key: 'sampleY', label: 'Sample Y', type: 'range', min: 0, max: 1, step: 0.01 },
            { key: 'smoothing', label: 'Texture smoothing', type: 'checkbox' }
        ]
    },
    {
        title: 'Camera',
        controls: [
            { key: 'cameraSelectedDeviceIds', label: 'Devices', type: 'device-list' },
            { key: 'cameraFacingMode', label: 'Facing', type: 'select', options: [['any', 'Any'], ['user', 'Front'], ['environment', 'Rear']] },
            { key: 'cameraResolution', label: 'Capture size', type: 'select', options: CAMERA_RESOLUTION_OPTIONS },
            { key: 'cameraFps', label: 'Capture FPS', type: 'range', min: 1, max: 60, step: 1 },
            { key: 'cameraLayout', label: 'Layout', type: 'select', options: CAMERA_LAYOUT_OPTIONS },
            { key: 'cameraFit', label: 'Framing', type: 'select', options: CAMERA_FIT_OPTIONS },
            { key: 'cameraMirror', label: 'Mirror', type: 'checkbox' }
        ]
    },
    {
        title: 'Stream',
        controls: [
            { key: 'codec', label: 'Codec', type: 'select', options: [['adaptive', 'Adaptive'], ['legacy', 'Legacy raw']] },
            { key: 'codecQuality', label: 'Codec quality', type: 'select', options: [['lossless', 'Lossless'], ['high', 'High'], ['balanced', 'Balanced'], ['low', 'Low']] },
            { key: 'codecTolerance', label: 'Tolerance', type: 'range', min: 0, max: 32, step: 1 },
            { key: 'bufferSize', label: 'Buffer size', type: 'range', min: 1, max: 20, step: 1 },
            { key: 'maxBufferMultiplier', label: 'Max buffer x', type: 'range', min: 1, max: 12, step: 1 },
            { key: 'lateDropThreshold', label: 'Late drop', type: 'range', min: 0, max: 0.5, step: 0.01, unit: 's' },
            { key: 'futureWaitThreshold', label: 'Future wait', type: 'range', min: 0, max: 0.5, step: 0.01, unit: 's' },
            { key: 'fpsCap', label: 'Server FPS cap', type: 'range', min: 1, max: 60, step: 1 }
        ]
    },
    {
        title: 'Glyph / Cell',
        controls: [
            { key: 'glyphMode', label: 'Glyph mode', type: 'checkbox' },
            { key: 'solidMode', label: 'Solid mode', type: 'checkbox' },
            { key: 'charset', label: 'Glyph set', type: 'select', options: CHARACTER_SET_OPTIONS },
            { key: 'customGlyphRamp', label: 'Custom ramp', type: 'text', maxScalars: 96, placeholder: 'Type up to 96 glyphs' },
            { key: 'glyphDepth', label: 'Glyph depth', type: 'range', min: 1, max: 96, step: 1 },
            { key: 'glyphOffset', label: 'Glyph offset', type: 'range', min: 0, max: 95, step: 1 },
            { key: 'glyphReverse', label: 'Reverse ramp', type: 'checkbox' },
            { key: 'glyphColorMode', label: 'Glyph color', type: 'select', options: [['source', 'Source color'], ['fixed', 'Fixed color'], ['palette', 'Palette color']] },
            { key: 'glyphColor', label: 'Fixed glyph color', type: 'color' },
            { key: 'backgroundColor', label: 'Background color', type: 'color' },
            { key: 'fontFamily', label: 'Font family', type: 'select', options: FONT_FAMILY_OPTIONS },
            { key: 'minGlyphIntensity', label: 'Min glyph intensity', type: 'range', min: 0, max: 255, step: 1 }
        ]
    }
];

const CONTROL_CONFIG_BY_KEY = new Map(
    CONTROL_GROUPS.flatMap((group) => group.controls.map((control) => [control.key, control]))
);

function clampParamValue(key, value) {
    const config = CONTROL_CONFIG_BY_KEY.get(key);
    if (!config || typeof value !== 'number') return value;
    let next = value;
    if (Number.isFinite(config.min)) next = Math.max(config.min, next);
    if (Number.isFinite(config.max)) next = Math.min(config.max, next);
    if (Number.isFinite(config.step) && Number.isInteger(config.step)) next = Math.round(next);
    return next;
}

const CLIENT_TWEEN_KEYS = new Set([
    ...SPATIAL_TWEEN_KEYS,
    'paletteCycleSpeed', 'paletteCycleAmount',
    'saturationBoost',
    'contrastBoost',
    'brightness',
    'gamma',
    'bgBlend',
    'ditherStrength',
    'ditherBias',
    'jitterAmount',
    'jitterSpeed',
    'sampleX',
    'sampleY',
    'volume',
    'lateDropThreshold',
    'futureWaitThreshold',
    'codecTolerance'
]);

const STRUCTURAL_KEYS = new Set([
    'visualMode',
    'sourceMode',
    'backend',
    'mediaUrl',
    'mediaType',
    'cols',
    'rows',
    'autoRows',
    'cellWidth',
    'cellHeight',
    'aspectCorrection',
    'advancedDensity',
    'mode',
    'pixel',
    'solidMode',
    'glyphMode',
    'fontFamily'
]);

const STREAM_REINIT_KEYS = new Set(['cols', 'rows', 'autoRows', 'mode', 'pixel', 'fpsCap']);
const STREAM_CONTROL_KEYS = new Set(['codecQuality', 'codecTolerance', ...STREAM_REINIT_KEYS]);
const STATIC_REBUILD_KEYS = new Set([
    'visualMode',
    'backend',
    'mediaUrl',
    'mediaType',
    'cameraDeviceId',
    'cameraSelectedDeviceIds',
    'cameraFacingMode',
    'cameraResolution',
    'cameraFps',
    'cameraMirror',
    'cameraLayout',
    'cameraFit',
    'cols',
    'rows',
    'autoRows',
    'cellWidth',
    'cellHeight',
    'aspectCorrection',
    'pixel',
    'solidMode',
    'glyphMode',
    'fontFamily'
]);
const STATIC_SOURCE_KEYS = new Set(['sourceMode', 'mediaUrl', 'mediaType', 'cameraDeviceId', 'cameraSelectedDeviceIds', 'cameraFacingMode', 'cameraResolution', 'cameraFps', 'cameraMirror', 'cameraLayout', 'cameraFit']);
const CAMERA_SOURCE_PARAM_KEYS = new Set(['cameraDeviceId', 'cameraSelectedDeviceIds', 'cameraFacingMode', 'cameraResolution', 'cameraFps', 'cameraMirror', 'cameraLayout', 'cameraFit']);
const SOURCE_PARAM_KEYS = new Set(['sourceMode', 'mediaUrl', 'mediaType', 'sourceName', ...CAMERA_SOURCE_PARAM_KEYS]);
// Playback is user-owned; visual presets and WTF must leave it alone.
const PLAYBACK_PARAM_KEYS = ['volume', 'muted', 'loop'];
const PRESET_EXCLUDED_PARAM_KEYS = new Set([...SOURCE_PARAM_KEYS, ...PLAYBACK_PARAM_KEYS, ...SPATIAL_GLOBAL_KEYS, 'statsOverlay', 'advancedDensity', 'brightOutput', 'paletteCycleTransport', 'paletteCycleClockMs', 'sceneTransport', 'sceneClockMs', 'sceneResetId']);
const MAX_USER_PRESETS = 128;
const MAX_PRESET_NAME_LENGTH = 80;
const MAX_PRESET_ID_LENGTH = 96;
const USER_PRESET_KEYS = new Set(['id', 'name', 'readonly', 'transitionSeconds', 'params']);
const PRESET_PARAM_KEYS = new Set(
    Object.keys(DEFAULT_PARAMS).filter((key) => !PRESET_EXCLUDED_PARAM_KEYS.has(key))
);
const STATIC_GPU_BACKENDS = new Set(['auto', 'webgpu', 'webgl2']);
const STATIC_CANVAS_BACKENDS = new Set(['canvas2d', 'pixel-canvas']);

const CONTROL_APPLIES = {
    ...Object.fromEntries(SPATIAL_KEYS.map(key => [key, ({ params }) => params.sourceMode === 'static' && (
        key.startsWith('touch') ? key === 'touchEffect' || (touchEnabled(params) &&
            (key !== 'touchPower' || params.touchEffect !== 'view')) :
        SPATIAL_CONTRACT[key].group === 'Fractal Accents' ? true :
        SPATIAL_CONTRACT[key].modes ? SPATIAL_CONTRACT[key].modes.includes(params.visualMode) :
        key === 'visualMode' || key.startsWith('feedback') || key === 'sceneFreeze' ||
        (key === 'sceneSpeed' && (accentsEnabled(params) || (touchEnabled(params) && params.touchOrbit))) || params.visualMode !== 'flat'
    )])),
    transitionSeconds: () => true,
    volume: ({ params }) => params.sourceMode === 'stream' || isLikelyVideo(params),
    loop: ({ params }) => isLikelyVideo(params),
    muted: ({ params }) => isLikelyVideo(params),
    statsOverlay: () => true,

    cols: () => true,
    advancedDensity: () => true,
    autoRows: () => true,
    rows: ({ params }) => !params.autoRows,
    cellWidth: ({ params }) => params.sourceMode === 'static' || !params.pixel,
    cellHeight: ({ params }) => params.sourceMode === 'static' || !params.pixel,
    aspectCorrection: ({ params }) => params.sourceMode === 'static',

    saturationBoost: ({ params }) => params.sourceMode === 'static' || params.mode > 1 || params.pixel,
    contrastBoost: ({ params }) => params.sourceMode === 'static' || params.mode > 1 || params.pixel,
    brightOutput: ({ params }) => params.sourceMode === 'static' || params.mode > 1 || params.pixel,
    brightness: ({ params }) => params.sourceMode === 'static' || params.mode > 1 || params.pixel,
    gamma: ({ params }) => params.sourceMode === 'static' || params.mode > 1 || params.pixel,
    bgBlend: ({ params }) => params.sourceMode === 'static',
    quantizeBits: ({ params }) => params.sourceMode === 'static' || params.mode > 1 || params.pixel,
    paletteId: ({ params }) => params.sourceMode === 'static' || params.mode > 1 || params.pixel,
    paletteCycleMode: ({ params }) => Boolean(paletteById(params.paletteId)?.cycleRanges.length),
    paletteCycleSpeed: ({ params }) => params.paletteCycleMode !== 'off' && Boolean(paletteById(params.paletteId)?.cycleRanges.length),
    paletteCycleAmount: ({ params }) => params.paletteCycleMode !== 'off' && Boolean(paletteById(params.paletteId)?.cycleRanges.length),
    paletteMapping: ({ params }) => params.paletteId !== 'none',
    ditherMode: ({ params }) => params.sourceMode === 'static' || params.mode > 1 || params.pixel,
    ditherStrength: ({ params }) => params.ditherMode !== 'none',
    ditherScale: ({ params }) => params.ditherMode !== 'none',
    ditherBias: ({ params }) => params.ditherMode !== 'none',
    ditherInvert: ({ params }) => params.ditherMode !== 'none',
    mode: ({ params }) => params.sourceMode === 'stream',
    pixel: ({ params }) => params.sourceMode === 'stream',

    fps: ({ params }) => params.sourceMode === 'static',
    jitterAmount: ({ params }) => params.sourceMode === 'static',
    jitterSpeed: ({ params }) => params.sourceMode === 'static',
    sampleX: ({ params }) => params.sourceMode === 'static',
    sampleY: ({ params }) => params.sourceMode === 'static',
    smoothing: ({ params }) => params.sourceMode === 'static',

    cameraSelectedDeviceIds: ({ params }) => isCameraParams(params),
    cameraDeviceId: ({ params }) => isCameraParams(params),
    cameraFacingMode: ({ app, params }) => app?._cameraFacingModeApplies(params) ?? isCameraParams(params),
    cameraResolution: ({ params }) => isCameraParams(params),
    cameraFps: ({ params }) => isCameraParams(params),
    cameraLayout: ({ params }) => isCameraParams(params),
    cameraFit: ({ params }) => isCameraParams(params),
    cameraMirror: ({ params }) => isCameraParams(params),

    codec: ({ params }) => params.sourceMode === 'stream',
    codecQuality: ({ params }) => params.sourceMode === 'stream' && params.codec === 'adaptive',
    codecTolerance: ({ params }) => params.sourceMode === 'stream' && params.codec === 'adaptive',
    bufferSize: ({ params }) => params.sourceMode === 'stream',
    maxBufferMultiplier: ({ params }) => params.sourceMode === 'stream',
    lateDropThreshold: ({ params }) => params.sourceMode === 'stream',
    futureWaitThreshold: ({ params }) => params.sourceMode === 'stream',
    fpsCap: ({ params }) => params.sourceMode === 'stream',

    glyphMode: ({ params }) => !usesPixelCanvas(params) && (params.sourceMode === 'static' || params.mode > 1),
    solidMode: ({ params }) => !usesPixelCanvas(params) && (params.sourceMode === 'static' || params.mode > 1),
    atlasStyle: ({ params }) => params.glyphMode && !params.solidMode && !usesPixelCanvas(params),
    charset: ({ params }) => params.glyphMode && !params.solidMode && !usesPixelCanvas(params) && (params.sourceMode === 'static' || params.mode > 1),
    customGlyphRamp: ({ params }) => params.charset === 'custom' && params.glyphMode && !params.solidMode && !usesPixelCanvas(params),
    glyphDepth: ({ params }) => params.glyphMode && !params.solidMode && !usesPixelCanvas(params),
    glyphOffset: ({ params }) => params.glyphMode && !params.solidMode && !usesPixelCanvas(params),
    glyphReverse: ({ params }) => params.glyphMode && !params.solidMode && !usesPixelCanvas(params),
    glyphColorMode: ({ params }) => params.glyphMode && !params.solidMode && !usesPixelCanvas(params),
    glyphColor: ({ params }) => params.glyphMode && !params.solidMode && !usesPixelCanvas(params) && params.glyphColorMode === 'fixed',
    backgroundColor: ({ params }) => params.glyphMode && !params.solidMode && !usesPixelCanvas(params),
    fontFamily: ({ params }) => params.glyphMode && !params.solidMode && !usesPixelCanvas(params) && (params.sourceMode === 'static' || params.mode > 1),
    minGlyphIntensity: () => false
};

function clone(value) {
    return JSON.parse(JSON.stringify(value));
}

function stableJson(value) {
    if (Array.isArray(value)) return `[${value.map(stableJson).join(',')}]`;
    if (value && typeof value === 'object') {
        const keys = Object.keys(value).sort();
        return `{${keys.map((key) => `${JSON.stringify(key)}:${stableJson(value[key])}`).join(',')}}`;
    }
    return JSON.stringify(value);
}

function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
}

function randomBetween(min, max) {
    return min + Math.random() * (max - min);
}

function randomInt(min, max) {
    return Math.round(randomBetween(min, max));
}

function randomChoice(items) {
    return items[Math.floor(Math.random() * items.length)];
}

function randomBool(probability = 0.5) {
    return Math.random() < probability;
}

function snapToStep(value, step = 1) {
    const safeStep = Number(step) || 1;
    return Math.round(value / safeStep) * safeStep;
}

function easeInOut(t) {
    return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

function scheduleResponsiveFrame(callback, delayMs = RESPONSIVE_FRAME_MS) {
    let finished = false;
    let raf = 0;
    let timer = 0;
    const fire = (timestamp = performance.now()) => {
        if (finished) return;
        finished = true;
        if (raf) cancelAnimationFrame(raf);
        if (timer) window.clearTimeout(timer);
        callback(Number.isFinite(timestamp) ? timestamp : performance.now());
    };
    if (typeof requestAnimationFrame === 'function') {
        raf = requestAnimationFrame(fire);
    }
    timer = window.setTimeout(() => fire(performance.now()), Math.max(1, Number(delayMs) || RESPONSIVE_FRAME_MS));
    return () => {
        finished = true;
        if (raf) cancelAnimationFrame(raf);
        if (timer) window.clearTimeout(timer);
    };
}

function crossfadeOut(t) {
    return Math.pow(1 - clamp(t, 0, 1), 1.45);
}

function parseStoredJson(key, fallback) {
    try {
        const raw = localStorage.getItem(key);
        return raw ? JSON.parse(raw) : fallback;
    } catch {
        return fallback;
    }
}

function saveJson(key, value) {
    localStorage.setItem(key, JSON.stringify(value));
}

function renderSurfaceDimensions(source) {
    return {
        width: Number(source?.videoWidth || source?.naturalWidth || source?.width || 0),
        height: Number(source?.videoHeight || source?.naturalHeight || source?.height || 0)
    };
}

async function renderSurfacePng(source) {
    const { width, height } = renderSurfaceDimensions(source);
    if (!source || width < 1 || height < 1) throw new Error('The renderer does not have a frame to capture yet');
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) throw new Error('Could not create the screenshot canvas');
    context.fillStyle = '#030405';
    context.fillRect(0, 0, width, height);
    context.drawImage(source, 0, 0, width, height);
    const blob = await new Promise((resolve, reject) => {
        canvas.toBlob((value) => value ? resolve(value) : reject(new Error('Could not encode the screenshot')), 'image/png');
    });
    return new Uint8Array(await blob.arrayBuffer());
}

function openCustomHandleDb(mode = 'readonly') {
    return new Promise((resolve, reject) => {
        if (!window.indexedDB) {
            reject(new Error('IndexedDB is unavailable'));
            return;
        }
        const request = indexedDB.open(CUSTOM_HANDLE_DB, 1);
        request.onupgradeneeded = () => {
            request.result.createObjectStore(CUSTOM_HANDLE_STORE);
        };
        request.onerror = () => reject(request.error || new Error('IndexedDB open failed'));
        request.onsuccess = () => {
            const db = request.result;
            resolve({ db, transaction: db.transaction(CUSTOM_HANDLE_STORE, mode) });
        };
    });
}

function transactionDone(transaction) {
    return new Promise((resolve, reject) => {
        transaction.oncomplete = resolve;
        transaction.onerror = () => reject(transaction.error || new Error('IndexedDB transaction failed'));
        transaction.onabort = () => reject(transaction.error || new Error('IndexedDB transaction aborted'));
    });
}

async function loadCustomFileHandle() {
    try {
        const { db, transaction } = await openCustomHandleDb('readonly');
        const request = transaction.objectStore(CUSTOM_HANDLE_STORE).get(CUSTOM_HANDLE_ID);
        const handle = await new Promise((resolve, reject) => {
            request.onsuccess = () => resolve(request.result || null);
            request.onerror = () => reject(request.error);
        });
        db.close();
        return handle;
    } catch {
        return null;
    }
}

async function saveCustomFileHandle(handle) {
    try {
        const { db, transaction } = await openCustomHandleDb('readwrite');
        transaction.objectStore(CUSTOM_HANDLE_STORE).put(handle, CUSTOM_HANDLE_ID);
        await transactionDone(transaction);
        db.close();
        return true;
    } catch {
        return false;
    }
}

function findSourcePreset(mediaUrl, mediaType) {
    return SOURCE_PRESETS.find((preset) =>
        (preset.mediaUrl === mediaUrl || (preset.id === 'demo-video' && isBundledDemoVideoUrl(mediaUrl))) &&
        (!mediaType || mediaType === 'auto' || preset.mediaType === mediaType)
    );
}

function isCameraUrl(url) {
    return String(url || '').startsWith('camera://');
}

function isCustomRuntimeMediaUrl(url) {
    const value = String(url || '');
    return value.startsWith('blob:') || value.startsWith('asset:') || value.startsWith('http://asset.localhost') || value.startsWith('https://asset.localhost');
}

function isCameraParams(params) {
    return params?.sourceMode === 'static' && params?.mediaType === 'camera';
}

function shouldMirrorNativeCameraOutput(params, capabilities = {}) {
    return nativeCameraOutputMode(params, capabilities, isTauriRuntime()) === 'mirror';
}

function nativeOutputGlyphMode(params) {
    return Boolean(
        params?.glyphMode &&
        !params?.solidMode &&
        !usesPixelCanvas(params)
    );
}

function normalizeStringArray(value) {
    if (!Array.isArray(value)) return [];
    const seen = new Set();
    const out = [];
    for (const item of value) {
        const text = String(item || '').trim();
        if (!text || seen.has(text)) continue;
        seen.add(text);
        out.push(text);
    }
    return out;
}

function selectedCameraDeviceIds(params) {
    const selected = normalizeStringArray(params?.cameraSelectedDeviceIds);
    if (selected.length) return selected;
    const legacyDeviceId = String(params?.cameraDeviceId || '').trim();
    return legacyDeviceId ? [legacyDeviceId] : [''];
}

function selectedCameraCount(params) {
    const selected = selectedCameraDeviceIds(params);
    return selected.length === 1 && selected[0] === '' ? 1 : selected.length;
}

function cameraSourceName(params) {
    return selectedCameraCount(params) > 1 ? 'Camera Mix' : 'Camera';
}

function shouldRendererMirrorCamera() {
    return false;
}

function sanitizeHexColor(value, fallback) {
    const text = String(value || '').trim().toLowerCase();
    return /^#[0-9a-f]{6}$/.test(text) ? text : fallback;
}

function normalColumnLimit(params) {
    return STATIC_CANVAS_BACKENDS.has(params?.backend)
        ? NORMAL_SOFTWARE_MAX_COLUMNS
        : NORMAL_ACCELERATED_MAX_COLUMNS;
}

function normalizeParams(params, options = {}) {
    const { preserveBlob = false } = options;
    const out = { ...DEFAULT_PARAMS, ...params, ...spatialParams(params) };
    delete out.sceneTouch;
    delete out.sceneView;
    delete out.sceneTransport;
    delete out.sceneClockMs;
    delete out.sceneResetId;
    delete out.paletteCycleTransport;
    delete out.paletteCycleClockMs;
    let hasRuntimeCustomMedia = isCustomRuntimeMediaUrl(out.mediaUrl);
    if (hasRuntimeCustomMedia && !preserveBlob) {
        out.mediaUrl = DEFAULT_PARAMS.mediaUrl;
        out.mediaType = DEFAULT_PARAMS.mediaType;
        out.sourceName = DEFAULT_PARAMS.sourceName;
        hasRuntimeCustomMedia = false;
    }
    if (isCameraUrl(out.mediaUrl)) {
        out.mediaUrl = CAMERA_MEDIA_URL;
        out.mediaType = 'camera';
        out.sourceName = out.sourceName || 'Camera';
    }
    if (out.mediaUrl === 'media/point-click-test.mp4' && (!out.sourceName || out.sourceName === 'Demo Video 1' || out.sourceName === 'Point and Click Test')) {
        out.mediaUrl = DEFAULT_PARAMS.mediaUrl;
        out.mediaType = DEFAULT_PARAMS.mediaType;
        out.sourceName = DEFAULT_PARAMS.sourceName;
    }
    if (isBundledDemoVideoUrl(out.mediaUrl)) {
        out.mediaUrl = bundledDemoVideoUrl();
        out.mediaType = 'video';
        out.sourceName = 'Demo Video';
    }
    if (!['auto', 'image', 'video', 'camera', 'ndi', 'syphon'].includes(out.mediaType)) out.mediaType = mediaTypeFromName(out.mediaUrl);
    const matchedSource = hasRuntimeCustomMedia ? null : findSourcePreset(out.mediaUrl, out.mediaType);
    if (matchedSource && out.mediaType === 'auto') out.mediaType = matchedSource.mediaType;
    out.sourceName = isCameraUrl(out.mediaUrl) ? 'Camera' : matchedSource?.name || out.sourceName || sourceNameFromUrl(out.mediaUrl);
    out.mode = Number(out.mode);
    out.cols = Number(out.cols);
    out.rows = Number(out.rows);
    out.fps = clamp(Number(out.fps || DEFAULT_PARAMS.fps), 1, 60);
    out.cellWidth = Number(out.cellWidth);
    out.cellHeight = Number(out.cellHeight);
    out.cameraDeviceId = String(out.cameraDeviceId || '');
    out.cameraSelectedDeviceIds = normalizeStringArray(out.cameraSelectedDeviceIds);
    if (!out.cameraSelectedDeviceIds.length && out.cameraDeviceId) out.cameraSelectedDeviceIds = [out.cameraDeviceId];
    if (out.cameraSelectedDeviceIds.length) out.cameraDeviceId = out.cameraSelectedDeviceIds[0];
    if (!['any', 'user', 'environment'].includes(out.cameraFacingMode)) out.cameraFacingMode = 'any';
    if (!CAMERA_RESOLUTION_OPTIONS.some(([value]) => value === out.cameraResolution)) out.cameraResolution = 'auto';
    out.cameraFps = clamp(Number(out.cameraFps || DEFAULT_PARAMS.cameraFps), 1, 60);
    out.cameraMirror = Boolean(out.cameraMirror);
    if (!CAMERA_LAYOUT_OPTIONS.some(([value]) => value === out.cameraLayout)) out.cameraLayout = 'grid';
    if (!CAMERA_FIT_OPTIONS.some(([value]) => value === out.cameraFit)) out.cameraFit = 'cover';
    if (isCameraUrl(out.mediaUrl)) out.sourceName = cameraSourceName(out);
    out.codecTolerance = CODEC_TOLERANCE[out.codecQuality] ?? Number(out.codecTolerance || 0);
    for (const [key, config] of CONTROL_CONFIG_BY_KEY) {
        if (!(key in out)) continue;
        if (key === 'rows' && out.autoRows) continue;
        if (config.type === 'range') {
            const numeric = Number(out[key]);
            out[key] = clampParamValue(
                key,
                Number.isFinite(numeric) ? numeric : Number(DEFAULT_PARAMS[key] ?? config.min ?? 0)
            );
        } else if (config.type === 'checkbox') {
            out[key] = Boolean(out[key]);
        } else if (config.type === 'select' && Array.isArray(config.options)) {
            const allowedValues = config.options.map(([value]) => String(value));
            const current = String(out[key] ?? '');
            const next = allowedValues.includes(current) ? current : String(DEFAULT_PARAMS[key] ?? allowedValues[0] ?? '');
            out[key] = typeof DEFAULT_PARAMS[key] === 'number' ? Number(next) : next;
        } else if (config.type === 'text') {
            out[key] = String(out[key] ?? DEFAULT_PARAMS[key] ?? '');
        } else if (config.type === 'color') {
            out[key] = sanitizeHexColor(out[key], DEFAULT_PARAMS[key]);
        }
    }
    if (out.atlasStyle !== 'neutral') out.atlasStyle = 'neutral';
    out.customGlyphRamp = sanitizeGlyphRamp(out.customGlyphRamp);
    out.glyphColor = sanitizeHexColor(out.glyphColor, DEFAULT_PARAMS.glyphColor);
    out.backgroundColor = sanitizeHexColor(out.backgroundColor, DEFAULT_PARAMS.backgroundColor);
    out.cols = Math.min(
        Math.max(80, Math.round(Number(out.cols) || DEFAULT_PARAMS.cols)),
        out.advancedDensity ? ADVANCED_MAX_COLUMNS : normalColumnLimit(out)
    );
    return out;
}

function storedNumberMatches(params, key, expected) {
    return Number(params[key] ?? DEFAULT_PARAMS[key]) === Number(expected);
}

function storedBooleanMatches(params, key, expected) {
    return Boolean(params[key] ?? DEFAULT_PARAMS[key]) === Boolean(expected);
}

function storedStringMatches(params, key, expected) {
    return String(params[key] ?? DEFAULT_PARAMS[key]) === String(expected);
}

function canvasAsciiJitterMigrationMatch(params, migration) {
    const amount = Number(params.jitterAmount ?? 0);
    const speed = Number(params.jitterSpeed ?? 0);
    const match = migration.match;
    return (params.sourceMode || DEFAULT_PARAMS.sourceMode) === 'static' &&
        Number.isFinite(amount) && amount === 0 &&
        Number.isFinite(speed) && speed === 0 &&
        storedStringMatches(params, 'backend', match.backend) &&
        storedNumberMatches(params, 'cols', match.cols) &&
        storedBooleanMatches(params, 'autoRows', match.autoRows) &&
        storedNumberMatches(params, 'cellWidth', match.cellWidth) &&
        storedNumberMatches(params, 'cellHeight', match.cellHeight) &&
        storedBooleanMatches(params, 'glyphMode', match.glyphMode) &&
        storedBooleanMatches(params, 'solidMode', match.solidMode) &&
        storedBooleanMatches(params, 'pixel', match.pixel) &&
        storedStringMatches(params, 'charset', match.charset) &&
        storedStringMatches(params, 'fontFamily', match.fontFamily) &&
        storedNumberMatches(params, 'mode', match.mode);
}

function migrateStoredParams(params) {
    const out = { ...(params || {}) };
    if (localStorage.getItem(DEFAULT_SOURCE_MIGRATION_KEY) !== '1') {
        const oldDefaultSource = (
            out.mediaUrl === 'media/point-click-test-30s.mp4' ||
            out.mediaUrl === 'media/point-click-test.mp4' ||
            out.sourceName === 'Demo Video 1' ||
            out.sourceName === 'Point and Click Test'
        );
        if ((out.sourceMode || DEFAULT_PARAMS.sourceMode) === 'static' && oldDefaultSource) {
            out.mediaUrl = DEFAULT_PARAMS.mediaUrl;
            out.mediaType = DEFAULT_PARAMS.mediaType;
            out.sourceName = DEFAULT_PARAMS.sourceName;
        }
        localStorage.setItem(DEFAULT_SOURCE_MIGRATION_KEY, '1');
    }

    if (localStorage.getItem(FPS_DEFAULT_MIGRATION_KEY) !== '1') {
        const isOldStaticDefaultFps = (out.sourceMode || DEFAULT_PARAMS.sourceMode) === 'static' &&
            (out.fps === undefined || Number(out.fps) === 24);
        if (isOldStaticDefaultFps) out.fps = DEFAULT_PARAMS.fps;
        localStorage.setItem(FPS_DEFAULT_MIGRATION_KEY, '1');
    }

    if (localStorage.getItem(CANVAS_ASCII_JITTER_MIGRATION_KEY) !== '1') {
        const migration = CANVAS_ASCII_JITTER_MIGRATIONS.find((item) => canvasAsciiJitterMigrationMatch(out, item));
        if (migration) {
            out.jitterAmount = migration.jitterAmount;
            out.jitterSpeed = migration.jitterSpeed;
            if (!Number.isFinite(Number(out.sampleX))) out.sampleX = migration.sampleX;
            if (!Number.isFinite(Number(out.sampleY))) out.sampleY = migration.sampleY;
        }
        localStorage.setItem(CANVAS_ASCII_JITTER_MIGRATION_KEY, '1');
    }
    return out;
}

function sourceNameFromUrl(url) {
    if (isCameraUrl(url)) return 'Camera';
    const match = findSourcePreset(url);
    if (match) return match.name;
    try {
        const path = new URL(url, location.href).pathname;
        const name = decodeURIComponent(path.split('/').filter(Boolean).pop() || '');
        return name || 'Custom media';
    } catch {
        return String(url || '').split('/').pop() || 'Custom media';
    }
}

function mediaTypeFromName(name) {
    if (isCameraUrl(name)) return 'camera';
    return detectMediaType(String(name || ''));
}

function mediaTypeFromFile(file) {
    if (file.type?.startsWith('video/')) return 'video';
    if (file.type?.startsWith('image/')) return 'image';
    return mediaTypeFromName(file.name);
}

function extensionFromName(name) {
    const match = String(name || '').toLowerCase().match(/\.([a-z0-9]+)(?:[?#].*)?$/);
    return match ? match[1] : '';
}

function isMkvName(name) {
    return extensionFromName(name) === 'mkv';
}

function parseCameraResolution(value) {
    const match = String(value || '').match(/^(\d+)x(\d+)$/);
    if (!match) return null;
    return { width: Number(match[1]), height: Number(match[2]) };
}

function cameraConstraintKey(params) {
    return stableJson({
        deviceIds: selectedCameraDeviceIds(params),
        facingMode: params.cameraFacingMode || 'any',
        resolution: params.cameraResolution || 'auto',
        fps: Math.round(Number(params.cameraFps || DEFAULT_PARAMS.cameraFps))
    });
}

function cameraConstraintsFromParams(params, deviceId = '') {
    const video = {};
    if (deviceId) {
        video.deviceId = { exact: deviceId };
    } else if (params.cameraFacingMode && params.cameraFacingMode !== 'any') {
        video.facingMode = { ideal: params.cameraFacingMode };
    }

    const resolution = parseCameraResolution(params.cameraResolution);
    if (resolution) {
        video.width = { ideal: resolution.width };
        video.height = { ideal: resolution.height };
    }

    const frameRate = clamp(Math.round(Number(params.cameraFps || DEFAULT_PARAMS.cameraFps)), 1, 60);
    video.frameRate = { ideal: frameRate, max: frameRate };
    return { audio: false, video: Object.keys(video).length ? video : true };
}

function simpleCameraConstraints(deviceId = '') {
    return { audio: false, video: deviceId ? { deviceId: { exact: deviceId } } : true };
}

function isPermissionOrMissingDeviceError(error) {
    return error?.name === 'NotAllowedError' ||
        error?.name === 'SecurityError' ||
        error?.name === 'NotFoundError' ||
        isPermissionBlockedError(error);
}

function cameraErrorStatus(error) {
    if (!navigator.mediaDevices?.getUserMedia) return { status: 'unsupported', message: 'Camera unsupported' };
    if (!window.isSecureContext && !isTauriRuntime()) return { status: 'denied', message: 'Use http://127.0.0.1 or localhost' };
    if (error?.nativePermissionFailure) return { status: 'error', message: error.message };
    if (error?.name === 'NotAllowedError' || error?.name === 'SecurityError' || isPermissionBlockedError(error)) {
        return { status: 'denied', message: 'Camera permission blocked' };
    }
    if (error?.name === 'NotFoundError' || error?.name === 'OverconstrainedError') return { status: 'missing', message: 'No camera found' };
    return { status: 'error', message: error?.message || 'Camera failed' };
}

function defaultStaticSourceParams() {
    return {
        sourceMode: 'static',
        mediaUrl: DEFAULT_PARAMS.mediaUrl,
        mediaType: DEFAULT_PARAMS.mediaType,
        sourceName: DEFAULT_PARAMS.sourceName,
        cameraDeviceId: DEFAULT_PARAMS.cameraDeviceId,
        cameraSelectedDeviceIds: DEFAULT_PARAMS.cameraSelectedDeviceIds,
        cameraFacingMode: DEFAULT_PARAMS.cameraFacingMode,
        cameraResolution: DEFAULT_PARAMS.cameraResolution,
        cameraFps: DEFAULT_PARAMS.cameraFps,
        cameraMirror: DEFAULT_PARAMS.cameraMirror,
        cameraLayout: DEFAULT_PARAMS.cameraLayout,
        cameraFit: DEFAULT_PARAMS.cameraFit
    };
}

function startupSafeParams(params) {
    const normalized = normalizeParams(params);
    if (normalized.sourceMode === 'stream' || isCameraParams(normalized) || isCustomRuntimeMediaUrl(normalized.mediaUrl)) {
        return normalizeParams({ ...normalized, ...defaultStaticSourceParams() });
    }
    return normalized;
}

function audioSourceNeedsUserActivation(source) {
    return source === 'display';
}

function audioStartPromptStatus(source) {
    if (source === 'display') return isTauriRuntime() ? 'Click Start to allow system audio' : 'Click Start to choose display audio';
    if (source === 'input') return 'Click Start to allow audio input';
    return 'Click Start';
}

function isPermissionBlockedError(error) {
    const raw = `${error?.name || ''} ${error?.message || error || ''}`.toLowerCase();
    return raw.includes('notallowed') ||
        raw.includes('not allowed') ||
        raw.includes('denied') ||
        raw.includes('permission') ||
        raw.includes('user agent') ||
        raw.includes('platform in the current context');
}

function mediaPermissionError(kind, status) {
    const error = new Error(`${kind} permission ${status || 'blocked'}`);
    error.name = 'NotAllowedError';
    error.mediaPermissionStatus = status || 'blocked';
    return error;
}

function diagnosticErrorLabel(error) {
    return `${error?.name || 'Error'}: ${error?.message || String(error || '')}`;
}

function mediaDiagnosticContext(kind) {
    return `${kind} href=${location.href} origin=${location.origin} secure=${window.isSecureContext} tauri=${isTauriRuntime()} mediaDevices=${Boolean(navigator.mediaDevices)} getUserMedia=${Boolean(navigator.mediaDevices?.getUserMedia)}`;
}

function logMediaDiagnostic(message) {
    recordTauriMediaDiagnostic(message).catch(() => {});
}

function errorMessage(error) {
    if (!error) return 'Unknown error';
    if (typeof error === 'string') return error;
    if (error instanceof Error) return error.message || error.name || 'Error';
    return error.message || error.reason?.message || String(error);
}

function errorStack(error) {
    if (!error) return '';
    if (error instanceof Error) return error.stack || '';
    if (error.reason instanceof Error) return error.reason.stack || '';
    return error.stack || '';
}

function errorCrashContext(error) {
    const source = error?.reason instanceof Error ? error.reason : error;
    if (!source || typeof source !== 'object') return {};
    const out = {};
    if (source.name) out.name = String(source.name);
    const code = source.errorCode ?? source.code;
    if (code !== undefined && code !== null && code !== '') out.code = String(code);
    const statusCode = source.statusCode ?? source.status;
    if (statusCode !== undefined && statusCode !== null && statusCode !== '') out.statusCode = String(statusCode);
    return out;
}

function crashReportPreview(state) {
    const reports = Array.isArray(state?.reports) ? state.reports : [];
    const localOnlyNotice = state?.production === false
        ? 'Development build: reports stay on this device and cannot be submitted.\n\n'
        : '';
    if (!reports.length) return `${localOnlyNotice}No pending diagnostic reports.`;
    return localOnlyNotice + reports.map((report, index) => {
        const context = report.context ? JSON.stringify(report.context, null, 2) : '{}';
        return [
            `#${index + 1} ${report.kind || 'crash'} / ${report.surface || 'unknown'}`,
            `Captured: ${report.capturedAt || 'unknown'}`,
            '',
            report.message || 'Crash report',
            '',
            'Context:',
            context,
            '',
            'Stack:',
            report.stack || 'No stack captured.'
        ].join('\n');
    }).join('\n\n---\n\n');
}

function snapshotAppStorage() {
    const keys = [STORAGE_KEY, PRESET_KEY, CUSTOM_SOURCE_KEY, OUTPUT_DISPLAY_KEY];
    return keys.map((key) => [key, localStorage.getItem(key)]);
}

function restoreAppStorage(snapshot) {
    for (const [key, value] of snapshot || []) {
        if (value === null) localStorage.removeItem(key);
        else localStorage.setItem(key, value);
    }
}

function nativePermissionCommandError(kind, error) {
    const message = error?.message || String(error || 'unknown error');
    const out = new Error(`Native ${kind} permission request failed: ${message}`);
    out.name = 'NativePermissionError';
    out.nativePermissionFailure = true;
    return out;
}

async function requestNativeCapturePermission(kind) {
    if (!isTauriRuntime()) return null;
    let result = null;
    try {
        logMediaDiagnostic(`native-request start ${mediaDiagnosticContext(kind)}`);
        result = await requestTauriMediaPermission(kind);
        logMediaDiagnostic(`native-request result ${kind} ${JSON.stringify(result)}`);
    } catch (error) {
        logMediaDiagnostic(`native-request error ${kind} ${diagnosticErrorLabel(error)}`);
        console.warn(`[Permissions] Native ${kind} permission request failed:`, error);
        throw nativePermissionCommandError(kind, error);
    }
    if (!result?.available) return result;
    if (result.status !== 'granted') throw mediaPermissionError(kind, result.status);
    return result;
}

async function recoverTauriMediaCapturePermission(kind, error) {
    if (!isTauriRuntime() || !isPermissionBlockedError(error)) return false;
    logMediaDiagnostic(`webview-denied ${kind} ${diagnosticErrorLabel(error)} ${mediaDiagnosticContext(kind)}`);
    console.info(`[Permissions] Clearing WebView media permission state after ${kind} denial.`);
    const storageSnapshot = snapshotAppStorage();
    try {
        const cleared = await clearTauriBrowsingData();
        logMediaDiagnostic(`clear-browsing-data ${kind} cleared=${cleared}`);
        restoreAppStorage(storageSnapshot);
        if (!cleared) return false;
        await requestNativeCapturePermission(kind);
        return true;
    } catch (recoveryError) {
        restoreAppStorage(storageSnapshot);
        logMediaDiagnostic(`recovery-error ${kind} ${diagnosticErrorLabel(recoveryError)}`);
        console.warn(`[Permissions] WebView ${kind} permission recovery failed:`, recoveryError);
        return false;
    }
}

async function getUserMediaWithTauriRecovery(kind, constraints) {
    const pendingTimer = setTimeout(() => {
        logMediaDiagnostic(`getUserMedia pending ${kind} after=5000ms ${mediaDiagnosticContext(kind)}`);
    }, 5000);
    try {
        logMediaDiagnostic(`getUserMedia start ${kind} ${JSON.stringify(constraints)}`);
        const stream = await navigator.mediaDevices.getUserMedia(constraints);
        clearTimeout(pendingTimer);
        logMediaDiagnostic(`getUserMedia success ${kind} tracks=${stream.getTracks?.().map((track) => `${track.kind}:${track.label || 'unlabeled'}:${track.readyState}`).join(',') || 'none'}`);
        return stream;
    } catch (error) {
        clearTimeout(pendingTimer);
        logMediaDiagnostic(`getUserMedia error ${kind} ${diagnosticErrorLabel(error)}`);
        if (await recoverTauriMediaCapturePermission(kind, error)) {
            const retryPendingTimer = setTimeout(() => {
                logMediaDiagnostic(`getUserMedia retry pending ${kind} after=5000ms ${mediaDiagnosticContext(kind)}`);
            }, 5000);
            logMediaDiagnostic(`getUserMedia retry ${kind}`);
            try {
                const stream = await navigator.mediaDevices.getUserMedia(constraints);
                clearTimeout(retryPendingTimer);
                logMediaDiagnostic(`getUserMedia retry success ${kind} tracks=${stream.getTracks?.().map((track) => `${track.kind}:${track.label || 'unlabeled'}:${track.readyState}`).join(',') || 'none'}`);
                return stream;
            } catch (retryError) {
                clearTimeout(retryPendingTimer);
                logMediaDiagnostic(`getUserMedia retry error ${kind} ${diagnosticErrorLabel(retryError)}`);
                throw retryError;
            }
        }
        throw error;
    }
}

function friendlyAudioErrorMessage(error, source) {
    if (source === 'file') return error?.message || 'Choose audio file';
    if (error?.nativePermissionFailure) return error.message;
    if (error?.nativeSystemAudioFailure) return error?.message || 'Native system audio failed';
    if (error?.displayCaptureNoAudio) return error.message;
    if (!window.isSecureContext && !isTauriRuntime()) return 'Audio input requires http://127.0.0.1 or http://localhost';
    if (!navigator.mediaDevices?.getUserMedia && source === 'input') return 'Audio input unavailable';
    if (!navigator.mediaDevices?.getDisplayMedia && source === 'display') return 'Display audio unavailable';
    if (isPermissionBlockedError(error)) {
        if (source === 'display') return 'Display audio needs a Start click and a source with audio enabled.';
        if (source === 'input') return 'Microphone permission blocked. Allow mic access for this app/browser, then press Start.';
    }
    return error?.message || 'Audio failed';
}

function fileSizeLabel(size) {
    if (!Number.isFinite(size) || size <= 0) return '';
    const units = ['B', 'KB', 'MB', 'GB'];
    let value = size;
    let unit = 0;
    while (value >= 1024 && unit < units.length - 1) {
        value /= 1024;
        unit += 1;
    }
    const digits = value >= 10 || unit === 0 ? 0 : 1;
    return `${value.toFixed(digits)} ${units[unit]}`;
}

function customSourceMetaFromFile(file) {
    return {
        provider: 'browser',
        name: file.name,
        size: file.size,
        lastModified: file.lastModified,
        type: file.type || '',
        mediaType: mediaTypeFromFile(file)
    };
}

function customSourceMetaFromTauriFile(file) {
    return {
        provider: 'tauri',
        name: file.name,
        size: file.size,
        lastModified: file.lastModified,
        type: file.type || '',
        mediaType: file.mediaType || mediaTypeFromName(file.name)
    };
}

function persistedParams(params) {
    params = { ...params };
    delete params.sceneTransport;
    delete params.sceneTouch;
    delete params.sceneView;
    delete params.sceneClockMs;
    delete params.sceneResetId;
    delete params.paletteCycleTransport;
    delete params.paletteCycleClockMs;
    if (!isCustomRuntimeMediaUrl(params.mediaUrl) && !isCameraParams(params)) return params;
    return {
        ...params,
        ...defaultStaticSourceParams()
    };
}

function stripPresetExcludedParams(params) {
    const out = clone(params || {});
    for (const key of PRESET_EXCLUDED_PARAM_KEYS) delete out[key];
    return out;
}

function sanitizePresetText(value, fallback, maxLength) {
    const cleaned = String(value ?? fallback ?? '')
        .replace(/[\u0000-\u001f\u007f]/g, '')
        .trim()
        .slice(0, maxLength);
    return cleaned || fallback;
}

function sanitizePresetId(value, fallback) {
    const cleaned = String(value ?? fallback ?? '')
        .replace(/[\u0000-\u001f\u007f]/g, '')
        .replace(/[^A-Za-z0-9._:-]/g, '-')
        .replace(/-+/g, '-')
        .slice(0, MAX_PRESET_ID_LENGTH);
    return cleaned || fallback;
}

function uniquePresetId(id, usedIds) {
    let next = id;
    let suffix = 2;
    while (usedIds.has(next)) {
        const suffixText = `-${suffix}`;
        next = `${id.slice(0, Math.max(1, MAX_PRESET_ID_LENGTH - suffixText.length))}${suffixText}`;
        suffix += 1;
    }
    usedIds.add(next);
    return next;
}

function validateImportedPresetShape(preset, idx) {
    if (!preset || typeof preset !== 'object' || Array.isArray(preset)) {
        throw new Error(`Preset ${idx + 1} must be an object`);
    }
    for (const key of Object.keys(preset)) {
        if (!USER_PRESET_KEYS.has(key)) throw new Error(`Preset ${idx + 1} has unsupported field "${key}"`);
    }
    if (preset.params !== undefined && (!preset.params || typeof preset.params !== 'object' || Array.isArray(preset.params))) {
        throw new Error(`Preset ${idx + 1} params must be an object`);
    }
    for (const key of Object.keys(preset.params || {})) {
        if (!PRESET_PARAM_KEYS.has(key)) throw new Error(`Preset ${idx + 1} has unsupported parameter "${key}"`);
    }
}

function sanitizePresetParams(params) {
    const allowed = {};
    if (params && typeof params === 'object' && !Array.isArray(params)) {
        for (const [key, value] of Object.entries(params)) {
            if (PRESET_PARAM_KEYS.has(key)) allowed[key] = value;
        }
    }
    return stripPresetExcludedParams(normalizeParams(allowed));
}

function sanitizeUserPreset(preset, idx, fallbackTransitionSeconds, options = {}) {
    const strict = Boolean(options.strict);
    const usedIds = options.usedIds || new Set();
    if (strict) validateImportedPresetShape(preset, idx);
    const source = preset && typeof preset === 'object' && !Array.isArray(preset) ? preset : {};
    const fallbackId = `user-${Date.now()}-${idx}`;
    const fallbackName = `Preset ${idx + 1}`;
    const transitionSeconds = Number(source.transitionSeconds ?? fallbackTransitionSeconds);
    return {
        id: uniquePresetId(sanitizePresetId(source.id, fallbackId), usedIds),
        name: sanitizePresetText(source.name, fallbackName, MAX_PRESET_NAME_LENGTH),
        readonly: false,
        transitionSeconds: clamp(
            Number.isFinite(transitionSeconds) ? transitionSeconds : DEFAULT_PARAMS.transitionSeconds,
            CONTROL_CONFIG_BY_KEY.get('transitionSeconds')?.min ?? 0,
            CONTROL_CONFIG_BY_KEY.get('transitionSeconds')?.max ?? 8
        ),
        params: sanitizePresetParams(source.params || {})
    };
}

function renderPresetParams(params) {
    return stripPresetExcludedParams(persistedParams(params));
}

function forcedMediaType(params) {
    if (params.mediaType === 'camera') return 'camera';
    return params.mediaType === 'auto' ? undefined : params.mediaType;
}

function isLikelyVideo(params) {
    if (params.sourceMode !== 'static') return false;
    if (params.mediaType === 'camera' || isTransportSource(params)) return false;
    if (params.mediaType === 'video') return true;
    if (params.mediaType === 'image') return false;
    return detectMediaType(params.mediaUrl) === 'video';
}

function backendKind(params) {
    if (params.sourceMode === 'stream') return 'stream';
    if (STATIC_CANVAS_BACKENDS.has(params.backend)) return 'canvas';
    if (STATIC_GPU_BACKENDS.has(params.backend)) return 'gpu';
    return 'gpu';
}

function usesPixelCanvas(params) {
    return Boolean(params?.pixel || params?.backend === 'pixel-canvas');
}

function videoElementFromSource(source) {
    const element = source?.element;
    return source?.isVideo && element?.tagName === 'VIDEO' ? element : null;
}

function captureVideoPlaybackState(source, params, nextParams = params) {
    if (params.sourceMode !== 'static' || nextParams.sourceMode !== 'static') return null;
    if (params.mediaType === 'camera' || nextParams.mediaType === 'camera') return null;
    if (params.mediaUrl !== nextParams.mediaUrl || params.mediaType !== nextParams.mediaType) return null;
    const video = source?.isTauriRawVideo ? source : videoElementFromSource(source);
    if (!video) return null;
    return {
        mediaUrl: params.mediaUrl,
        mediaType: params.mediaType,
        currentTime: video.currentTime || 0,
        paused: video.paused,
        ended: video.ended,
        playbackRate: video.playbackRate || 1,
        muted: video.muted,
        loop: video.loop,
        volume: video.volume,
        capturedAt: performance.now(),
        capturedAtUnixMs: Date.now()
    };
}

function seekVideo(video, currentTime) {
    if (!Number.isFinite(currentTime)) return Promise.resolve();
    return new Promise((resolve) => {
        let done = false;
        const finish = () => {
            if (done) return;
            done = true;
            clearTimeout(timeout);
            video.removeEventListener('seeked', finish);
            resolve();
        };
        const timeout = setTimeout(finish, 1200);
        video.addEventListener('seeked', finish, { once: true });
        try {
            video.currentTime = Math.max(0, currentTime);
            if (!video.seeking && Math.abs(video.currentTime - currentTime) < 0.05) finish();
        } catch {
            finish();
        }
    });
}

async function playVideoWithMutedFallback(video, params, allowMutedFallback = true) {
    if (!video || !params) return { started: false, mutedFallback: false };
    if (!video.paused && !video.ended) return { started: true, mutedFallback: false };

    const playback = await tryPlayVideo(video);
    if (playback.started) return { started: true, mutedFallback: false, timedOut: playback.timedOut };
    if (playback.timedOut || !allowMutedFallback || video.muted || playback.error?.name === 'AbortError') {
        return { started: false, mutedFallback: false, timedOut: playback.timedOut, error: playback.error };
    }

    video.muted = true;
    params.muted = true;
    const mutedPlayback = await tryPlayVideo(video);
    return {
        started: mutedPlayback.started,
        mutedFallback: true,
        timedOut: mutedPlayback.timedOut,
        error: mutedPlayback.error
    };
}

function tryPlayVideo(video, timeoutMs = VIDEO_PLAY_TIMEOUT_MS) {
    let playPromise;
    try {
        playPromise = video.play();
    } catch (error) {
        return Promise.resolve({ started: false, timedOut: false, error });
    }

    if (!playPromise || typeof playPromise.then !== 'function') {
        return Promise.resolve({ started: !video.paused && !video.ended, timedOut: false });
    }

    let timeoutId = 0;
    return Promise.race([
        playPromise.then(
            () => ({ started: true, timedOut: false }),
            (error) => ({ started: false, timedOut: false, error })
        ),
        new Promise((resolve) => {
            timeoutId = setTimeout(() => {
                resolve({ started: !video.paused && !video.ended, timedOut: true });
            }, timeoutMs);
        })
    ]).finally(() => clearTimeout(timeoutId));
}

function settleWithTimeout(promise, timeoutMs) {
    let timeoutId = 0;
    const guarded = Promise.resolve(promise).catch(() => undefined);
    return Promise.race([
        guarded,
        new Promise((resolve) => {
            timeoutId = setTimeout(resolve, timeoutMs);
        })
    ]).finally(() => clearTimeout(timeoutId));
}

async function restoreVideoPlaybackState(source, params, state) {
    const video = videoElementFromSource(source);
    if (!video) return { mutedFallback: false };

    video.volume = params.volume;
    video.muted = params.muted;
    video.loop = params.loop;

    if (!state || state.mediaUrl !== params.mediaUrl || state.mediaType !== params.mediaType) {
        return playVideoWithMutedFallback(video, params);
    }

    video.playbackRate = state.playbackRate;
    const elapsed = state.paused || state.ended ? 0 : (performance.now() - state.capturedAt) / 1000;
    let targetTime = state.currentTime + elapsed;
    const duration = Number.isFinite(video.duration) ? video.duration : 0;
    if (duration > 0) {
        targetTime = video.loop ? targetTime % duration : Math.min(targetTime, Math.max(0, duration - 0.05));
    }
    await seekVideo(video, targetTime);

    if (state.paused || state.ended) {
        video.pause();
        return { mutedFallback: false };
    } else {
        return playVideoWithMutedFallback(video, params);
    }
}

function computeRows(params, sourceW = 16, sourceH = 9, pixelMode = false) {
    return requestedRows(params, sourceW, sourceH, pixelMode, params.cols);
}

function effectiveGridParams(params, sourceWidth = 16, sourceHeight = 9, actualBackend = params.backend) {
    const grid = resolveGridDimensions(params, sourceWidth, sourceHeight, {
        actualBackend,
        pixelMode: false
    });
    return {
        ...params,
        cols: grid.columns,
        rows: grid.rows,
        autoRows: false,
        densityRequestedColumns: grid.requestedColumns,
        densityRequestedRows: grid.requestedRows,
        densityClamped: grid.clamped,
        densityMode: grid.budget.mode
    };
}

function renderSoftwareCellSnapshot(source, params, targetWidth, targetHeight, frameCount = 0, options = {}) {
    const sourceElement = source?.canvas || source?.element || source;
    const sourceWidth = sourceElement?.videoWidth || sourceElement?.naturalWidth || sourceElement?.width || source?.width || 0;
    const sourceHeight = sourceElement?.videoHeight || sourceElement?.naturalHeight || sourceElement?.height || source?.height || 0;
    if (!sourceElement || sourceWidth <= 0 || sourceHeight <= 0 || targetWidth <= 0 || targetHeight <= 0) return null;

    let cols = Math.max(1, Math.round(params.cols || DEFAULT_PARAMS.cols));
    let rows = computeRows(params, sourceWidth, sourceHeight);
    const maxCells = options.maxCells || Infinity;
    if (Number.isFinite(maxCells) && cols * rows > maxCells) {
        const scale = Math.sqrt(maxCells / (cols * rows));
        cols = Math.max(1, Math.round(cols * scale));
        rows = Math.max(1, Math.round(rows * scale));
    }
    const sampleLimit = options.sampleLimit || 1600;
    const sampleScale = Math.min(1, sampleLimit / Math.max(sourceWidth, sourceHeight));
    const sampleWidth = Math.max(1, Math.round(sourceWidth * sampleScale));
    const sampleHeight = Math.max(1, Math.round(sourceHeight * sampleScale));

    const sampleCanvas = document.createElement('canvas');
    sampleCanvas.width = sampleWidth;
    sampleCanvas.height = sampleHeight;
    const sampleCtx = sampleCanvas.getContext('2d', { willReadFrequently: true });
    sampleCtx.drawImage(sourceElement, 0, 0, sampleWidth, sampleHeight);
    const sourcePixels = sampleCtx.getImageData(0, 0, sampleWidth, sampleHeight).data;

    const gridCanvas = document.createElement('canvas');
    gridCanvas.width = cols;
    gridCanvas.height = rows;
    const gridCtx = gridCanvas.getContext('2d');
    const gridImage = gridCtx.createImageData(cols, rows);
    const gridPixels = gridImage.data;
    const paletteLut = getPaletteLut(params.paletteId, params.paletteMapping);
    const paletteDisplay = fillPaletteDisplay(new Float32Array(PALETTE_CONTRACT.maxColors * 4), paletteById(params.paletteId), params);
    const time = frameCount / Math.max(1, params.fps || DEFAULT_PARAMS.fps);
    const sourceCellWidth = sourceWidth / cols;
    const sourceCellHeight = sourceHeight / rows;
    const jitterAmount = params.jitterAmount || 0;
    const jitterSpeed = params.jitterSpeed || 0;
    const sampleXOffset = params.sampleX ?? 0.5;
    const sampleYOffset = params.sampleY ?? 0.5;

    if (effectsEnabled(params)) {
        const coverageState = {};
        const cells = renderSpatialCells(params, sourcePixels, sampleWidth, sampleHeight, cols, rows,
            (rgb, x, y) => processGpuCellColor(...rgb, params, x, y, paletteLut, paletteDisplay), coverageState, undefined, time);
        gridPixels.set(cells);
        for (let i = 3; i < gridPixels.length; i += 4) gridPixels[i] = Math.round(coverageState.coverage[(i - 3) / 4] * 255);
    } else for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
            const seedX = col + time * jitterSpeed * 7.13;
            const seedY = row + time * jitterSpeed * 11.71;
            const jitterX = (shaderHash(seedX, seedY) - 0.5) * sourceCellWidth * jitterAmount;
            const jitterY = (shaderHash(seedX + 37, seedY + 91) - 0.5) * sourceCellHeight * jitterAmount;
            let sourceX = clamp(Math.trunc((col + sampleXOffset) * sourceWidth / cols + jitterX), 0, sourceWidth - 1);
            if (shouldRendererMirrorCamera(params)) sourceX = sourceWidth - 1 - sourceX;
            const sourceY = clamp(Math.trunc((row + sampleYOffset) * sourceHeight / rows + jitterY), 0, sourceHeight - 1);
            const sx = clamp(Math.trunc(sourceX * sampleWidth / sourceWidth), 0, sampleWidth - 1);
            const sy = clamp(Math.trunc(sourceY * sampleHeight / sourceHeight), 0, sampleHeight - 1);
            const srcIndex = (sy * sampleWidth + sx) * 4;
            const [r, g, b] = processGpuCellColor(sourcePixels[srcIndex], sourcePixels[srcIndex + 1], sourcePixels[srcIndex + 2], params, col, row, paletteLut, paletteDisplay);
            const dstIndex = (row * cols + col) * 4;
            gridPixels[dstIndex] = r;
            gridPixels[dstIndex + 1] = g;
            gridPixels[dstIndex + 2] = b;
            gridPixels[dstIndex + 3] = sourcePixels[srcIndex + 3];
        }
    }
    gridCtx.putImageData(gridImage, 0, 0);

    const renderWidth = Math.max(1, cols * Math.max(1, Math.round(params.cellWidth || DEFAULT_PARAMS.cellWidth)));
    const renderHeight = Math.max(1, rows * Math.max(1, Math.round(params.cellHeight || DEFAULT_PARAMS.cellHeight)));
    const renderCanvas = document.createElement('canvas');
    renderCanvas.width = renderWidth;
    renderCanvas.height = renderHeight;
    const renderCtx = renderCanvas.getContext('2d', { alpha: true });
    renderCtx.imageSmoothingEnabled = false;
    renderCtx.drawImage(gridCanvas, 0, 0, renderWidth, renderHeight);

    const snapshot = document.createElement('canvas');
    snapshot.width = targetWidth;
    snapshot.height = targetHeight;
    const snapshotCtx = snapshot.getContext('2d', { alpha: true });
    const scale = Math.min(targetWidth / renderWidth, targetHeight / renderHeight);
    const drawWidth = Math.max(1, Math.floor(renderWidth * scale));
    const drawHeight = Math.max(1, Math.floor(renderHeight * scale));
    const dx = Math.floor((targetWidth - drawWidth) / 2);
    const dy = Math.floor((targetHeight - drawHeight) / 2);
    snapshotCtx.imageSmoothingEnabled = Boolean(params.smoothing);
    snapshotCtx.drawImage(renderCanvas, dx, dy, drawWidth, drawHeight);
    return snapshot;
}

function cssFilter(params) {
    return `brightness(${params.brightness}) contrast(${params.contrastBoost}) saturate(${params.saturationBoost})`;
}

function canvasVisualSignal(canvas) {
    const empty = { visible: false, maxLuma: 0, avgLuma: 0, visibleRatio: 0 };
    if (!canvas?.width || !canvas?.height) return empty;
    const sample = document.createElement('canvas');
    sample.width = Math.min(960, canvas.width);
    sample.height = Math.min(540, canvas.height);
    const ctx = sample.getContext('2d', { willReadFrequently: true });
    if (!ctx) return empty;

    try {
        ctx.drawImage(canvas, 0, 0, sample.width, sample.height);
        const data = ctx.getImageData(0, 0, sample.width, sample.height).data;
        let maxLuma = 0;
        let sumLuma = 0;
        let visiblePixels = 0;
        for (let i = 0; i < data.length; i += 4) {
            const luma = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
            maxLuma = Math.max(maxLuma, luma);
            sumLuma += luma;
            if (luma > 10) visiblePixels++;
        }
        const totalPixels = data.length / 4;
        const avgLuma = sumLuma / Math.max(1, totalPixels);
        const visibleRatio = visiblePixels / Math.max(1, totalPixels);
        return {
            visible: maxLuma > 28 && (avgLuma > 1.5 || visibleRatio > 0.0025),
            maxLuma,
            avgLuma,
            visibleRatio
        };
    } catch {
        return empty;
    }
}

function canvasHasVisibleSignal(canvas) {
    return canvasVisualSignal(canvas).visible;
}

class AudioReactiveRuntime {
    constructor(app) {
        this.app = app;
        this.active = false;
        this.audioContext = null;
        this.analyser = null;
        this.transientAnalyser = null;
        this.sourceNode = null;
        this.gainNode = null;
        this.mediaElement = null;
        this.stream = null;
        this.file = null;
        this.fileUrl = null;
        this.nativeInputAudio = false;
        this.nativeDisplayAudio = false;
        this.nativeFeaturePending = false;
        this.captureGeneration = 0;
        this.nativeCaptureQueue = Promise.resolve();
        this.nativeCaptureSource = '';
        this.lastNativeFrame = null;
        this.captureTiming = null;
        this.raf = null;
        this.frequencyData = null;
        this.timeData = null;
        this.transientFrequencyData = null;
        this.previousTransientFrequencyData = null;
        this.energyHistory = [];
        this.featureSmoothing = {};
        this.lastBeatFrameAt = null;
        this.beatPulse = 0;
        this.beatCooldownUntil = 0;
        this.silenceStartedAt = 0;
        this.silenceNoticeShown = false;
        this.status = 'Idle';
        this.sourceLabel = '';
        this._loop = this._loop.bind(this);
    }

    _isCurrentCapture(generation) {
        return this.active && generation === this.captureGeneration;
    }

    _queueNativeCapture(operation) {
        const task = this.nativeCaptureQueue.then(operation);
        this.nativeCaptureQueue = task.catch(() => {});
        return task;
    }

    async start() {
        this.stop({ keepStatus: true });
        const generation = this.captureGeneration;
        this.active = true;
        this.status = 'Starting';
        this.app._syncAudioReactiveUi();
        let pendingStream = null;

        try {
            const source = this.app.audioReactive.source;
            let pendingLabel = '';
            if (source === 'input' || source === 'display') {
                const native = source === 'input'
                    ? await this._startNativeInputAudio(generation)
                    : await this._startNativeDisplayAudio(generation);
                if (!this._isCurrentCapture(generation)) return false;
                if (!native) {
                    pendingStream = source === 'input'
                        ? await this._requestInputStream(generation)
                        : await this._requestDisplayStream();
                    if (!this._isCurrentCapture(generation)) return false;
                    pendingLabel = source === 'input'
                        ? this.app._audioInputStreamLabel?.(pendingStream) || 'Mic / input'
                        : 'Display audio';
                }
            } else if (source !== 'file') {
                throw new Error(`Unsupported audio source: ${source}`);
            }

            if (!this.nativeInputAudio && !this.nativeDisplayAudio) {
                await this._ensureContext();
                if (!this._isCurrentCapture(generation)) return false;
                if (source === 'file') await this._startFileSource();
                else this._startStreamSource(pendingStream, pendingLabel);
                if (!this._isCurrentCapture(generation)) return false;
                this._configureAnalyser();
            }
            this.status = `Listening: ${this.sourceLabel || source}`;
            this._emitCurrentFrame(performance.now());
            this.raf = scheduleResponsiveFrame(this._loop, AUDIO_REACTIVE_FRAME_MS);
            this.app._syncNativeOutputWindow(this.app.renderParams());
            this.app._syncAudioReactiveUi();
            return true;
        } catch (error) {
            // A cancelled request must not disable or overwrite a newer session.
            if (!this._isCurrentCapture(generation)) return false;
            this.app.audioReactive.enabled = false;
            this.stop({ keepStatus: true });
            this.status = friendlyAudioErrorMessage(error, this.app.audioReactive.source);
            this.app._syncAudioReactiveUi();
            throw error;
        } finally {
            if (pendingStream && pendingStream !== this.stream) {
                pendingStream.getTracks?.().forEach(track => track.stop());
            }
        }
    }

    async _ensureContext() {
        const AudioContextCtor = window.AudioContext || window.webkitAudioContext;
        if (!AudioContextCtor) throw new Error('Web Audio is unavailable');
        if (!this.audioContext || this.audioContext.state === 'closed') {
            try {
                this.audioContext = new AudioContextCtor({ latencyHint: 'interactive' });
            } catch {
                this.audioContext = new AudioContextCtor();
            }
        }
        if (this.audioContext.state === 'suspended') await this.audioContext.resume();
    }

    _connectAnalyserNodes() {
        this.analyser = this.audioContext.createAnalyser();
        this.transientAnalyser = this.audioContext.createAnalyser();
        this.sourceNode.connect(this.analyser);
        this.sourceNode.connect(this.transientAnalyser);
    }

    _configureAnalyser() {
        this.analyser.fftSize = AUDIO_REACTIVE_SPECTRAL_FFT_SIZE;
        this.analyser.minDecibels = -90;
        this.analyser.maxDecibels = -15;
        this.analyser.smoothingTimeConstant = 0;
        this.transientAnalyser.fftSize = AUDIO_REACTIVE_TRANSIENT_FFT_SIZE;
        this.transientAnalyser.minDecibels = -90;
        this.transientAnalyser.maxDecibels = -15;
        this.transientAnalyser.smoothingTimeConstant = 0;
        this.frequencyData = new Uint8Array(this.analyser.frequencyBinCount);
        this.timeData = new Float32Array(this.transientAnalyser.fftSize);
        this.transientFrequencyData = new Uint8Array(this.transientAnalyser.frequencyBinCount);
        this.previousTransientFrequencyData = new Uint8Array(this.transientAnalyser.frequencyBinCount);
        this.energyHistory = [];
        this.featureSmoothing = {};
        this.lastBeatFrameAt = null;
        this.beatPulse = 0;
        this.silenceStartedAt = 0;
        this.silenceNoticeShown = false;
    }

    async _startFileSource() {
        if (!this.file) {
            this.status = 'Choose audio file';
            this.app._syncAudioReactiveUi();
            throw new Error('Choose an audio file');
        }

        this.fileUrl = URL.createObjectURL(this.file);
        this.mediaElement = new Audio();
        this.mediaElement.src = this.fileUrl;
        this.mediaElement.loop = true;
        this.mediaElement.volume = 1;
        this.mediaElement.preload = 'auto';
        this.sourceNode = this.audioContext.createMediaElementSource(this.mediaElement);
        this.gainNode = this.audioContext.createGain();
        this.gainNode.gain.value = 1;
        this._connectAnalyserNodes();
        this.sourceNode.connect(this.gainNode);
        this.gainNode.connect(this.audioContext.destination);
        this.sourceLabel = this.file.name || 'Audio file';
        await this.mediaElement.play();
    }

    async _requestInputStream(generation = this.captureGeneration) {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error('Audio input unavailable');
        await requestNativeCapturePermission('microphone');
        if (!this._isCurrentCapture(generation)) return null;
        const inputDeviceId = String(this.app.audioReactive.inputDeviceId || '').trim();
        const audio = {
            echoCancellation: false,
            noiseSuppression: false,
            autoGainControl: false,
            latency: { ideal: 0.01 }
        };
        if (inputDeviceId) audio.deviceId = { exact: inputDeviceId };
        const preferredConstraints = {
            audio,
            video: false
        };
        try {
            return await getUserMediaWithTauriRecovery('microphone', preferredConstraints);
        } catch (error) {
            if (!this._isCurrentCapture(generation)) return null;
            if (isPermissionOrMissingDeviceError(error)) throw error;
            console.warn('[AudioReactive] Preferred mic constraints failed; retrying simple mic capture:', error);
            return getUserMediaWithTauriRecovery('microphone', {
                audio: inputDeviceId ? { deviceId: { exact: inputDeviceId } } : true,
                video: false
            });
        }
    }

    _startStreamSource(stream, label) {
        if (!stream) throw new Error('Audio stream unavailable');
        this.stream = stream;
        this.sourceNode = this.audioContext.createMediaStreamSource(this.stream);
        this._connectAnalyserNodes();
        this.sourceLabel = label;
    }

    async _startNativeInputAudio(generation = this.captureGeneration) {
        if (!isTauriRuntime()) return false;
        try {
            await requestNativeCapturePermission('microphone');
            if (!this._isCurrentCapture(generation)) return false;
            const deviceLabel = this.app._audioInputDeviceLabel?.() || '';
            logMediaDiagnostic(`native-input-audio start input ${deviceLabel || 'default'}`);
            this.nativeCaptureSource = 'input';
            const response = await this._queueNativeCapture(() => this._isCurrentCapture(generation) ? startTauriInputAudioCapture(deviceLabel) : null);
            if (!this._isCurrentCapture(generation)) return false;
            logMediaDiagnostic(`native-input-audio result input ${JSON.stringify(response)}`);
            if (!response?.available) return false;
            if (!response.active) throw new Error(response.message || 'Native microphone audio did not start');
            this.nativeInputAudio = true;
            this.nativeFeaturePending = false;
            this.sourceLabel = response.sourceLabel || deviceLabel || 'Microphone';
            return true;
        } catch (error) {
            if (!this._isCurrentCapture(generation)) return false;
            logMediaDiagnostic(`native-input-audio error input ${diagnosticErrorLabel(error)}`);
            error.nativeInputAudioFailure = true;
            throw error;
        }
    }

    async _startNativeDisplayAudio(generation = this.captureGeneration) {
        if (!isTauriRuntime()) return false;
        try {
            logMediaDiagnostic('native-system-audio start display');
            this.nativeCaptureSource = 'display';
            const response = await this._queueNativeCapture(() => this._isCurrentCapture(generation) ? startTauriSystemAudioCapture() : null);
            if (!this._isCurrentCapture(generation)) return false;
            logMediaDiagnostic(`native-system-audio result display ${JSON.stringify(response)}`);
            if (!response?.available) return false;
            if (!response.active) throw new Error(response.message || 'Native system audio did not start');
            this.nativeDisplayAudio = true;
            this.nativeFeaturePending = false;
            this.sourceLabel = response.sourceLabel || 'System audio';
            return true;
        } catch (error) {
            if (!this._isCurrentCapture(generation)) return false;
            logMediaDiagnostic(`native-system-audio error display ${diagnosticErrorLabel(error)}`);
            error.nativeSystemAudioFailure = true;
            throw error;
        }
    }

    async _requestDisplayStream() {
        if (!navigator.mediaDevices?.getDisplayMedia) throw new Error('Display audio unavailable');
        const constraints = {
            video: true,
            audio: {
                suppressLocalAudioPlayback: false,
                echoCancellation: false,
                noiseSuppression: false,
                autoGainControl: false
            },
            systemAudio: 'include',
            windowAudio: 'system'
        };
        logMediaDiagnostic(`getDisplayMedia start display ${JSON.stringify(constraints)}`);
        const stream = await navigator.mediaDevices.getDisplayMedia(constraints);
        const audioTracks = stream.getAudioTracks?.() || [];
        const videoTracks = stream.getVideoTracks?.() || [];
        logMediaDiagnostic(`getDisplayMedia success display audioTracks=${audioTracks.length} videoTracks=${videoTracks.length} tracks=${stream.getTracks?.().map((track) => `${track.kind}:${track.label || 'unlabeled'}:${track.readyState}`).join(',') || 'none'}`);
        if (!stream.getAudioTracks?.().length) {
            stream.getTracks?.().forEach((track) => track.stop());
            const error = new Error('Selected display source has no audio track. On macOS, app/window audio usually needs native system-audio capture.');
            error.name = 'NoAudioTrackError';
            error.displayCaptureNoAudio = true;
            throw error;
        }
        return stream;
    }

    setFile(file) {
        this.file = file;
        this.status = file ? `Loaded: ${file.name}` : 'Idle';
        this.app._syncAudioReactiveUi();
    }

    updateSettings() {
        this.app._audioReactiveSettingsChanged();
        if (this.active) this._emitCurrentFrame();
        if (this.active) this.app._syncNativeOutputWindow(this.app.renderParams());
    }

    _loop(now) {
        if (!this.active) return;
        this._emitCurrentFrame(now);
        this.raf = scheduleResponsiveFrame(this._loop, AUDIO_REACTIVE_FRAME_MS);
    }

    _emitCurrentFrame(now = performance.now()) {
        if (!this.active) return;
        if (this.nativeDisplayAudio || this.nativeInputAudio) {
            this._emitNativeFrame(now);
            return;
        }
        if (!this.analyser || !this.transientAnalyser || !this.frequencyData || !this.timeData || !this.transientFrequencyData) return;
        const features = this._analyze(now);
        this._monitorSignal(features, now);
        const effectiveParams = applyAudioReactiveModulation(this.app.params, features, this.app.audioReactive, { clampParamValue });
        this.app.applyAudioReactiveFrame(effectiveParams, features);
    }

    async _emitNativeFrame(now = performance.now()) {
        const source = this.nativeDisplayAudio ? 'display' : this.nativeInputAudio ? 'input' : '';
        if (this.nativeFeaturePending || !this.active || !source) return;
        this.nativeFeaturePending = true;
        const generation = this.captureGeneration;
        const requestedAt = performance.now();
        try {
            const raw = source === 'display'
                ? await readTauriSystemAudioFeatures()
                : await readTauriInputAudioFeatures();
            if (generation !== this.captureGeneration || !this.active || (source === 'display' && !this.nativeDisplayAudio) || (source === 'input' && !this.nativeInputAudio)) return;
            if (!raw?.available || !raw.active) {
                this.status = raw?.lastError || 'Native system audio stopped';
                this.app._syncAudioReactiveUi();
                return;
            }
            // Polling can outpace capture. Do not re-apply a stale frame or
            // smooth it twice, and timestamp delivery rather than the request.
            if (Number.isFinite(raw.frames) && raw.frames === this.lastNativeFrame) return;
            this.lastNativeFrame = raw.frames;
            now = performance.now();
            this.captureTiming = {
                analysisWindowMs: Number(raw.analysisWindowMs || 0),
                ipcMs: now - requestedAt,
                featureAgeUpperBoundMs: Number(raw.ageMs || 0) + now - requestedAt
            };
            const features = this._smoothExternalFeatures(raw, now);
            this._monitorSignal(features, now);
            const effectiveParams = applyAudioReactiveModulation(this.app.params, features, this.app.audioReactive, { clampParamValue });
            this.app.applyAudioReactiveFrame(effectiveParams, features);
        } catch (error) {
            if (generation === this.captureGeneration && this.active && (this.nativeDisplayAudio || this.nativeInputAudio)) {
                this.status = error?.message || 'Native system audio failed';
                this.app._syncAudioReactiveUi();
            }
        } finally {
            if (generation === this.captureGeneration) this.nativeFeaturePending = false;
        }
    }

    _smoothExternalFeatures(raw, now = performance.now()) {
        return smoothAudioReactiveFeatures(this.featureSmoothing, raw, this.app.audioReactive.smoothing, now);
    }

    _analyze(now) {
        this.analyser.getByteFrequencyData(this.frequencyData);
        this.transientAnalyser.getFloatTimeDomainData(this.timeData);
        this.transientAnalyser.getByteFrequencyData(this.transientFrequencyData);

        let sumSquares = 0;
        for (let i = 0; i < this.timeData.length; i++) sumSquares += this.timeData[i] * this.timeData[i];
        const rms = clamp(Math.sqrt(sumSquares / Math.max(1, this.timeData.length)) * 2.4, 0, 1);

        const sampleRate = this.audioContext?.sampleRate || 48000;
        const bass = this._bandAverage(20, 160, sampleRate);
        const lowMid = this._bandAverage(160, 650, sampleRate);
        const mid = this._bandAverage(250, 2200, sampleRate);
        const highMid = this._bandAverage(650, 2400, sampleRate);
        const treble = this._bandAverage(2400, 9000, sampleRate);
        const presence = this._bandAverage(3000, 6200, sampleRate);
        const shape = this._spectralShape(sampleRate, rms);
        const flux = this._spectralFlux();

        const beatPulse = this._detectBeat(rms, flux, now, shape.density);
        const raw = {
            rms,
            bass,
            lowMid,
            mid,
            highMid,
            treble,
            presence,
            brightness: shape.brightness,
            flux,
            density: shape.density,
            beatPulse,
            phase: now * 0.012
        };

        this.previousTransientFrequencyData.set(this.transientFrequencyData);
        return this._smoothExternalFeatures(raw, now);
    }

    _monitorSignal(features, now) {
        if (this.app.audioReactive.source !== 'display') return;

        const audible = Math.max(
            features.rms || 0,
            features.bass || 0,
            features.mid || 0,
            features.treble || 0
        ) > AUDIO_REACTIVE_SILENCE_THRESHOLD;

        if (audible) {
            this.silenceStartedAt = 0;
            if (this.silenceNoticeShown) {
                this.silenceNoticeShown = false;
                this.status = `Listening: ${this.sourceLabel || 'Display audio'}`;
                this.app._syncAudioReactiveUi();
            }
            return;
        }

        if (!this.silenceStartedAt) this.silenceStartedAt = now;
        if (!this.silenceNoticeShown && now - this.silenceStartedAt >= AUDIO_REACTIVE_SILENCE_NOTICE_MS) {
            this.silenceNoticeShown = true;
            this.status = 'No display audio detected from the selected source.';
            this.app._syncAudioReactiveUi();
        }
    }

    _bandAverage(minHz, maxHz, sampleRate) {
        const nyquist = sampleRate / 2;
        const start = Math.max(0, Math.floor(minHz / nyquist * this.frequencyData.length));
        const end = Math.min(this.frequencyData.length - 1, Math.ceil(maxHz / nyquist * this.frequencyData.length));
        if (end <= start) return 0;
        let sum = 0;
        for (let i = start; i <= end; i++) sum += this.frequencyData[i] / 255;
        return clamp(sum / Math.max(1, end - start + 1), 0, 1);
    }

    _spectralShape(sampleRate, rms) {
        if (!this.frequencyData?.length) return { brightness: 0, density: 0 };
        let weighted = 0;
        let sum = 0;
        let active = 0;
        for (let i = 0; i < this.frequencyData.length; i++) {
            const value = this.frequencyData[i] / 255;
            if (value > 0.16) active++;
            sum += value;
            weighted += value * (i / Math.max(1, this.frequencyData.length - 1));
        }
        const centroid = sum > 0 ? weighted / sum : 0;
        const brightness = clamp(centroid * 1.35, 0, 1);
        const fill = active / this.frequencyData.length;
        const averageEnergy = sum / this.frequencyData.length;
        const density = clamp(fill * 1.25 + averageEnergy * 0.55 + rms * 0.25, 0, 1);
        return { brightness, density };
    }

    _spectralFlux() {
        if (!this.previousTransientFrequencyData) return 0;
        let positive = 0;
        for (let i = 0; i < this.transientFrequencyData.length; i++) {
            const diff = this.transientFrequencyData[i] - this.previousTransientFrequencyData[i];
            if (diff > 0) positive += diff;
        }
        return clamp(positive / (255 * this.transientFrequencyData.length * 0.18), 0, 1);
    }

    _detectBeat(rms, flux, now, density = 0) {
        const dt = Math.max(0, now - (this.lastBeatFrameAt ?? now));
        this.lastBeatFrameAt = now;
        this.energyHistory.push({ rms, now });
        while (this.energyHistory.length > 1 && this.energyHistory[0].now < now - AUDIO_REACTIVE_BEAT_HISTORY_MS) this.energyHistory.shift();
        const avg = this.energyHistory.reduce((sum, value) => sum + value.rms, 0) / Math.max(1, this.energyHistory.length);
        const dense = clamp(Number(density || 0), 0, 1);
        const threshold = Math.max(0.035, avg * (1.22 + dense * 0.3));
        const fluxGate = 0.08 + dense * 0.08;
        const beat = now > this.beatCooldownUntil && rms > threshold && (flux > fluxGate || rms > avg * (1.55 + dense * 0.35));
        if (beat) {
            this.beatPulse = 1;
            this.beatCooldownUntil = now + 135 + dense * 65;
        } else {
            this.beatPulse *= Math.pow(0.82 - dense * 0.05, dt / (1000 / 60));
        }
        return clamp(this.beatPulse, 0, 1);
    }

    stop(options = {}) {
        const { keepStatus = false } = options;
        this.active = false;
        this.captureGeneration++;
        this.lastNativeFrame = null;
        this.captureTiming = null;
        const hadNativeInputAudio = this.nativeInputAudio || this.nativeCaptureSource === 'input';
        const hadNativeDisplayAudio = this.nativeDisplayAudio || this.nativeCaptureSource === 'display';
        this.nativeCaptureSource = '';
        this.nativeInputAudio = false;
        this.nativeDisplayAudio = false;
        this.nativeFeaturePending = false;
        if (this.raf) {
            if (typeof this.raf === 'function') this.raf();
            else cancelAnimationFrame(this.raf);
        }
        this.raf = null;
        this.sourceNode?.disconnect?.();
        this.gainNode?.disconnect?.();
        this.analyser?.disconnect?.();
        this.transientAnalyser?.disconnect?.();
        this.sourceNode = null;
        this.gainNode = null;
        this.analyser = null;
        this.transientAnalyser = null;
        if (this.mediaElement) {
            this.mediaElement.pause();
            this.mediaElement.src = '';
            this.mediaElement = null;
        }
        if (this.stream) {
            this.stream.getTracks?.().forEach((track) => track.stop());
            this.stream = null;
        }
        if (this.fileUrl) {
            URL.revokeObjectURL(this.fileUrl);
            this.fileUrl = null;
        }
        if (hadNativeDisplayAudio) {
            this._queueNativeCapture(stopTauriSystemAudioCapture).catch((error) => console.warn('[AudioReactive] Native system audio stop failed:', error));
        }
        if (hadNativeInputAudio) {
            this._queueNativeCapture(stopTauriInputAudioCapture).catch((error) => console.warn('[AudioReactive] Native microphone stop failed:', error));
        }
        this.frequencyData = null;
        this.timeData = null;
        this.transientFrequencyData = null;
        this.previousTransientFrequencyData = null;
        this.energyHistory = [];
        this.featureSmoothing = {};
        this.lastBeatFrameAt = null;
        this.beatPulse = 0;
        this.silenceStartedAt = 0;
        this.silenceNoticeShown = false;
        if (!keepStatus) this.status = 'Idle';
        this.app.clearAudioReactiveFrame();
        this.app._syncNativeOutputWindow(this.app.renderParams());
        this.app._syncAudioReactiveUi();
    }
}

class CameraMixer {
    constructor() {
        this.canvas = document.createElement('canvas');
        this.ctx = this.canvas.getContext('2d', { alpha: false });
        this.slots = new Map();
        this.activeSlots = [];
        this.params = { ...DEFAULT_PARAMS };
        this.outputStream = null;
        this.raf = null;
        this.running = false;
        this.lastFrame = 0;
        this.lastRafAt = 0;
        this.frameCount = 0;
        this.frameTimer = null;
        this.width = 640;
        this.height = 480;
        this.canvas.width = this.width;
        this.canvas.height = this.height;
    }

    async configure(cameraSpecs, params) {
        this.params = { ...params };
        const nextIds = new Set(cameraSpecs.map((spec) => spec.id));
        for (const [id, slot] of this.slots.entries()) {
            if (!nextIds.has(id)) {
                this._destroySlot(slot);
                this.slots.delete(id);
            }
        }

        const activeSlots = [];
        for (const spec of cameraSpecs) {
            activeSlots.push(await this._ensureSlot(spec));
        }
        this.activeSlots = activeSlots;
        this._configureCanvas();
        this.start();
        return this;
    }

    async _ensureSlot(spec) {
        const existing = this.slots.get(spec.id);
        if (existing && existing.stream === spec.stream) {
            existing.label = spec.label;
            return existing;
        }
        if (existing) this._destroySlot(existing);

        const video = document.createElement('video');
        video.srcObject = spec.stream;
        video.autoplay = true;
        video.loop = false;
        video.muted = true;
        video.playsInline = true;
        video.style.display = 'none';
        document.body.appendChild(video);

        const slot = {
            id: spec.id,
            label: spec.label,
            stream: spec.stream,
            video,
            width: 640,
            height: 480
        };
        await this._waitForVideo(slot);
        this.slots.set(spec.id, slot);
        return slot;
    }

    _waitForVideo(slot) {
        const video = slot.video;
        const track = slot.stream.getVideoTracks?.()[0] || null;
        const settings = track?.getSettings?.() || {};
        return new Promise((resolve) => {
            let settled = false;
            const finish = () => {
                if (settled) return;
                if (video.videoWidth > 0 && video.videoHeight > 0) {
                    settled = true;
                    cleanup();
                    slot.width = video.videoWidth;
                    slot.height = video.videoHeight;
                    resolve();
                }
            };
            const timeout = setTimeout(() => {
                if (settled) return;
                settled = true;
                cleanup();
                slot.width = video.videoWidth || settings.width || 640;
                slot.height = video.videoHeight || settings.height || 480;
                resolve();
            }, 3500);
            const cleanup = () => {
                clearTimeout(timeout);
                video.removeEventListener('loadedmetadata', finish);
                video.removeEventListener('loadeddata', finish);
                video.removeEventListener('canplay', finish);
            };
            video.addEventListener('loadedmetadata', finish);
            video.addEventListener('loadeddata', finish);
            video.addEventListener('canplay', finish);
            video.play().then(finish).catch(() => finish());
        });
    }

    _configureCanvas() {
        const slots = this.activeSlots;
        if (slots.length <= 1) {
            this.width = slots[0]?.width || 640;
            this.height = slots[0]?.height || 480;
        } else if (this.params.cameraLayout === 'vertical') {
            this.width = 720;
            this.height = 1280;
        } else {
            this.width = 1280;
            this.height = 720;
        }
        if (this.canvas.width !== this.width || this.canvas.height !== this.height) {
            this.canvas.width = this.width;
            this.canvas.height = this.height;
        }
    }

    start() {
        if (this.running) return;
        if (!this.outputStream) {
            if (!this.canvas.captureStream) throw new Error('Canvas captureStream is unavailable');
            this.outputStream = this.canvas.captureStream(Math.max(1, Math.round(this.params.cameraFps || DEFAULT_PARAMS.cameraFps)));
        }
        this.running = true;
        this.lastRafAt = performance.now();
        this._draw = this._draw.bind(this);
        this.raf = requestAnimationFrame(this._draw);
        const fallbackInterval = Math.max(8, Math.min(50, 1000 / Math.max(1, this.params.cameraFps || DEFAULT_PARAMS.cameraFps)));
        this.frameTimer = setInterval(() => {
            if (!this.running) return;
            const now = performance.now();
            const staleMs = Math.max(80, 2000 / Math.max(1, this.params.cameraFps || DEFAULT_PARAMS.cameraFps));
            if (now - this.lastRafAt >= staleMs) this._draw(now, true);
        }, fallbackInterval);
    }

    _draw(ts, fromTimer = false) {
        if (!this.running) return;
        if (!fromTimer) this.lastRafAt = performance.now();
        const interval = 1000 / Math.max(1, this.params.cameraFps || DEFAULT_PARAMS.cameraFps);
        if (!this.lastFrame || ts - this.lastFrame >= interval) {
            this._renderFrame();
            this.lastFrame = ts;
        }
        if (this.running && !fromTimer) this.raf = requestAnimationFrame(this._draw);
    }

    _renderFrame() {
        const ctx = this.ctx;
        ctx.fillStyle = '#030405';
        ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
        const slots = this.activeSlots.filter((slot) => slot.video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA);
        if (!slots.length) {
            this.frameCount++;
            return;
        }

        const rects = this._layoutRects(slots.length);
        slots.forEach((slot, index) => this._drawSlot(slot, rects[index]));
        this.frameCount++;
    }

    _layoutRects(count) {
        const w = this.canvas.width;
        const h = this.canvas.height;
        if (count <= 1) return [{ x: 0, y: 0, w, h }];
        if (this.params.cameraLayout === 'horizontal') {
            return Array.from({ length: count }, (_, index) => {
                const cellW = w / count;
                return { x: Math.round(index * cellW), y: 0, w: Math.ceil(cellW), h };
            });
        }
        if (this.params.cameraLayout === 'vertical') {
            return Array.from({ length: count }, (_, index) => {
                const cellH = h / count;
                return { x: 0, y: Math.round(index * cellH), w, h: Math.ceil(cellH) };
            });
        }
        if (this.params.cameraLayout === 'pip') {
            const insetW = Math.round(w * 0.28);
            const insetH = Math.round(h * 0.28);
            const gap = Math.round(Math.min(w, h) * 0.025);
            return Array.from({ length: count }, (_, index) => {
                if (index === 0) return { x: 0, y: 0, w, h };
                const slot = index - 1;
                return {
                    x: w - insetW - gap,
                    y: gap + slot * (insetH + gap),
                    w: insetW,
                    h: insetH
                };
            });
        }

        const cols = Math.ceil(Math.sqrt(count));
        const rows = Math.ceil(count / cols);
        const cellW = w / cols;
        const cellH = h / rows;
        return Array.from({ length: count }, (_, index) => ({
            x: Math.round((index % cols) * cellW),
            y: Math.round(Math.floor(index / cols) * cellH),
            w: Math.ceil(cellW),
            h: Math.ceil(cellH)
        }));
    }

    _drawSlot(slot, rect) {
        if (!rect) return;
        const video = slot.video;
        const sourceW = video.videoWidth || slot.width || 640;
        const sourceH = video.videoHeight || slot.height || 480;
        const sourceRatio = sourceW / Math.max(1, sourceH);
        const targetRatio = rect.w / Math.max(1, rect.h);
        const contain = this.params.cameraFit === 'contain';
        let sx = 0;
        let sy = 0;
        let sw = sourceW;
        let sh = sourceH;
        let dx = rect.x;
        let dy = rect.y;
        let dw = rect.w;
        let dh = rect.h;

        if (contain) {
            if (sourceRatio > targetRatio) {
                dh = rect.w / sourceRatio;
                dy = rect.y + (rect.h - dh) / 2;
            } else {
                dw = rect.h * sourceRatio;
                dx = rect.x + (rect.w - dw) / 2;
            }
        } else if (sourceRatio > targetRatio) {
            sw = sourceH * targetRatio;
            sx = (sourceW - sw) / 2;
        } else {
            sh = sourceW / targetRatio;
            sy = (sourceH - sh) / 2;
        }

        const ctx = this.ctx;
        ctx.save();
        ctx.beginPath();
        ctx.rect(rect.x, rect.y, rect.w, rect.h);
        ctx.clip();
        if (this.params.cameraMirror) {
            ctx.translate(dx + dw, dy);
            ctx.scale(-1, 1);
            ctx.drawImage(video, sx, sy, sw, sh, 0, 0, dw, dh);
        } else {
            ctx.drawImage(video, sx, sy, sw, sh, dx, dy, dw, dh);
        }
        ctx.restore();
    }

    getSourceStream() {
        if (!this.outputStream) this.start();
        return this.outputStream;
    }

    _destroySlot(slot) {
        slot.video.pause();
        slot.video.srcObject = null;
        slot.video.remove();
    }

    destroy() {
        this.running = false;
        if (this.raf) cancelAnimationFrame(this.raf);
        this.raf = null;
        if (this.frameTimer) clearInterval(this.frameTimer);
        this.frameTimer = null;
        for (const slot of this.slots.values()) this._destroySlot(slot);
        this.slots.clear();
        this.activeSlots = [];
        if (this.outputStream) {
            this.outputStream.getTracks?.().forEach((track) => track.stop());
            this.outputStream = null;
        }
    }
}

function tauriRawVideoDecodeSize(probe) {
    const sourceWidth = Math.max(1, Number(probe?.width) || 640);
    const sourceHeight = Math.max(1, Number(probe?.height) || 360);
    const scale = Math.min(
        1,
        TAURI_RAW_VIDEO_MAX_DIMENSION / sourceWidth,
        TAURI_RAW_VIDEO_MAX_DIMENSION / sourceHeight,
        Math.sqrt(TAURI_RAW_VIDEO_MAX_PIXELS / Math.max(1, sourceWidth * sourceHeight))
    );
    return {
        width: Math.max(2, Math.round(sourceWidth * scale)),
        height: Math.max(2, Math.round(sourceHeight * scale))
    };
}

function decodeBase64Bytes(base64) {
    const binary = atob(String(base64 || ''));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
}

class TauriRawVideoSource {
    constructor(file, params, options = {}) {
        this.file = file;
        this.params = { ...params };
        this.options = { ...options };
        this.type = 'video';
        this.element = null;
        this.canvas = document.createElement('canvas');
        this.ctx = this.canvas.getContext('2d', { alpha: true });
        this.width = 640;
        this.height = 360;
        this.ready = false;
        this.isVideo = true;
        this.isImage = false;
        this.isTauriRawVideo = true;
        this.sessionId = null;
        this.probe = null;
        this.fps = 30;
        this.loop = params.loop !== false;
        this.paused = false;
        this.ended = false;
        this.destroyed = false;
        this.frameQueue = [];
        this.reading = false;
        this.raf = 0;
        this.currentTime = 0;
        this.clockStart = 0;
        this.imageData = null;
        this.rgba = null;
    }

    async start() {
        this.probe = await probeTauriMediaFile(this.file);
        if (this.destroyed) return this;
        // A visual Target FPS change must never retime an existing FFmpeg stream.
        this.fps = Math.max(1, Math.min(60, Number(this.probe?.fps) || 30));
        const size = tauriRawVideoDecodeSize(this.probe);
        this.width = size.width;
        this.height = size.height;
        this.canvas.width = this.width;
        this.canvas.height = this.height;
        this.element = this.canvas;
        try {
            if (this.options.queueAudio && window.AudioContext) {
                this.audio = new QueueAudio(this.file.id, decodeBase64Bytes);
                this.audio.update(this.params);
            }
            await this._startSession();
        } catch (error) {
            this.destroy();
            throw error;
        }
        if (this.destroyed) return this;
        this.ready = true;
        this._schedule();
        return this;
    }

    updateParams(params) {
        this.params = { ...params };
        this.loop = params.loop !== false;
        this.audio?.update(params);
    }

    play() {
        if (this.destroyed || this.ended) return Promise.resolve();
        if (this.paused) this.clockStart = performance.now() - this.currentTime * 1000;
        this.paused = false;
        this._schedule();
        return Promise.resolve();
    }

    pause() {
        this.audio?.stop();
        this.paused = true;
    }

    destroy() {
        this.audio?.destroy();
        this.destroyed = true;
        this.paused = true;
        this.ended = true;
        if (this.raf) cancelAnimationFrame(this.raf);
        this.raf = 0;
        this.frameQueue.length = 0;
        const sessionId = this.sessionId;
        this.sessionId = null;
        if (sessionId) stopTauriRawVideoSession(sessionId).catch(() => {});
    }

    async _startSession() {
        this.audio?.stop();
        const durationSeconds = Number(this.probe?.durationSeconds) || 0;
        const maxFrames = durationSeconds > 0
            ? Math.min(1000000, Math.max(1, Math.ceil(durationSeconds * this.fps) + 2))
            : 1000000;
        const init = await startTauriRawVideoSession(this.file, {
            width: this.width,
            height: this.height,
            maxFrames,
            fps: this.fps,
            startSeconds: 0
        });
        if (!init?.sessionId) throw new Error('FFmpeg raw video session did not start');
        if (this.destroyed) {
            await stopTauriRawVideoSession(init.sessionId).catch(() => {});
            return;
        }
        this.sessionId = init.sessionId;
        this.fps = Math.max(1, Math.min(60, Number(init.fps) || this.fps || 30));
        await this._readFrames(1);
        if (this.destroyed) return;
        const first = this.frameQueue.shift();
        if (!first) throw new Error('FFmpeg did not produce an initial video frame');
        this._drawFrame(first);
        this.clockStart = performance.now();
        this._prefetch();
    }

    async _readFrames(maxFrames = TAURI_RAW_VIDEO_BATCH_SIZE) {
        if (this.reading || !this.sessionId || this.ended) return;
        this.reading = true;
        try {
            const sessionId = this.sessionId;
            const batch = await readTauriRawVideoFrames(sessionId, maxFrames);
            if (sessionId !== this.sessionId) return;
            const frames = Array.isArray(batch?.frames) ? batch.frames : [];
            this.frameQueue.push(...frames);
            // Rust closes the reader at EOF. Its last batch may still contain frames.
            if (batch?.ended) this.sessionId = null;
        } finally {
            this.reading = false;
        }
    }

    _prefetch() {
        if (!this.sessionId || this.reading || this.frameQueue.length >= TAURI_RAW_VIDEO_BATCH_SIZE) return;
        this._readFrames().catch((error) => {
            if (this.destroyed) return;
            console.warn('[TauriRawVideoSource] Frame read failed:', error);
            this.pause();
        });
    }

    _schedule() {
        if (this.raf || this.paused || this.ended) return;
        this.raf = requestAnimationFrame((now) => {
            this.raf = 0;
            this._tick(now).catch((error) => {
                console.warn('[TauriRawVideoSource] Playback failed:', error);
                this.pause();
            });
        });
    }

    async _tick(now) {
        if (this.paused || this.ended) return;
        this.audio?.tick(this.clockStart);
        const elapsed = (now - this.clockStart) / 1000 + 0.00001;
        // Keep the newest due image on a late tick without accumulating clock drift.
        let due;
        while (this.frameQueue.length && this.frameQueue[0].timeSeconds <= elapsed) {
            due = this.frameQueue.shift();
        }
        if (due) {
            this._drawFrame(due);
        } else if (!this.sessionId && !this.frameQueue.length && elapsed >= this.currentTime + 1 / this.fps) {
            if (!this.loop) {
                this.ended = true;
                this.pause();
                return;
            }
            await this._startSession();
        }
        this._prefetch();
        this._schedule();
    }

    _drawFrame(frame) {
        this.currentTime = frame.timeSeconds;
        const rgb = decodeBase64Bytes(frame.rgbBase64);
        const alpha = frame.alphaBase64 ? decodeBase64Bytes(frame.alphaBase64) : null;
        const pixelCount = this.width * this.height;
        if (!this.imageData || this.imageData.width !== this.width || this.imageData.height !== this.height) {
            this.imageData = this.ctx.createImageData(this.width, this.height);
            this.rgba = this.imageData.data;
        }
        for (let src = 0, dst = 0; src < pixelCount * 3; src += 3, dst += 4) {
            this.rgba[dst] = rgb[src] || 0;
            this.rgba[dst + 1] = rgb[src + 1] || 0;
            this.rgba[dst + 2] = rgb[src + 2] || 0;
            this.rgba[dst + 3] = alpha?.[dst / 4] ?? 255;
        }
        this.ctx.putImageData(this.imageData, 0, 0);
    }
}

class NativeOutputCameraPreviewSource {
    constructor(params = {}) {
        this.params = { ...params };
        this.type = 'camera';
        this.canvas = document.createElement('canvas');
        this.ctx = this.canvas.getContext('2d', { alpha: false, desynchronized: true });
        this.element = this.canvas;
        this.width = 640;
        this.height = 360;
        this.canvas.width = this.width;
        this.canvas.height = this.height;
        this.ready = false;
        this.isVideo = true;
        this.isImage = false;
        this.isNativeOutputPreview = true;
        this.running = false;
        this.raf = 0;
        this.version = 0;
        this.lastReadAt = 0;
        this.targetFps = Math.min(30, Math.max(12, Number(params.cameraFps || params.fps) || 30));
        this.stats = {
            startedAtMs: performance.now(),
            stoppedAtMs: 0,
            polls: 0,
            emptyPolls: 0,
            frames: 0,
            errors: 0,
            bytes: 0,
            sourceWidth: 0,
            sourceHeight: 0,
            width: 0,
            height: 0,
            totalReadMs: 0,
            maxReadMs: 0,
            lastReadMs: 0,
            totalDecodeMs: 0,
            maxDecodeMs: 0,
            lastDecodeMs: 0,
            totalEncodeMs: 0,
            maxEncodeMs: 0,
            lastEncodeMs: 0
        };
    }

    async start() {
        if (!this.ctx) throw new Error('Native camera preview canvas is unavailable');
        this.running = true;
        const deadline = performance.now() + 4000;
        while (this.running && performance.now() < deadline) {
            if (await this._readAndDraw()) {
                this.ready = true;
                this._schedule();
                return this;
            }
            await new Promise((resolve) => window.setTimeout(resolve, 24));
        }
        this.destroy();
        throw new Error('Native camera preview did not produce a frame within 4 seconds');
    }

    updateParams(params = {}) {
        this.params = { ...params };
        this.targetFps = Math.min(30, Math.max(12, Number(params.cameraFps || params.fps) || 30));
    }

    _schedule() {
        if (!this.running || this.raf) return;
        this.raf = requestAnimationFrame((now) => {
            this.raf = 0;
            const interval = 1000 / Math.max(1, this.targetFps);
            if (now - this.lastReadAt < interval) {
                this._schedule();
                return;
            }
            this.lastReadAt = now;
            this._readAndDraw()
                .catch((error) => {
                    this.stats.errors++;
                    console.info('[Camera] Native preview frame unavailable:', error);
                })
                .finally(() => this._schedule());
        });
    }

    async _readAndDraw() {
        if (!this.running) return false;
        const readStartedAt = performance.now();
        this.stats.polls++;
        const value = await readTauriNativeOutputPreviewFrame(this.version);
        const readElapsedMs = performance.now() - readStartedAt;
        this.stats.lastReadMs = readElapsedMs;
        this.stats.totalReadMs += readElapsedMs;
        this.stats.maxReadMs = Math.max(this.stats.maxReadMs, readElapsedMs);
        const packet = decodeNativeCameraPreviewPacket(value);
        if (!packet) {
            this.stats.emptyPolls++;
            return false;
        }

        const decodeStartedAt = performance.now();
        const blob = new Blob([packet.jpeg], { type: 'image/jpeg' });
        const bitmap = await this._decodeBitmap(blob);
        const decodeElapsedMs = performance.now() - decodeStartedAt;
        if (!this.running) {
            bitmap?.close?.();
            return false;
        }
        if (this.canvas.width !== packet.width || this.canvas.height !== packet.height) {
            this.canvas.width = packet.width;
            this.canvas.height = packet.height;
        }
        this.ctx.imageSmoothingEnabled = true;
        this.ctx.drawImage(bitmap, 0, 0, packet.width, packet.height);
        bitmap?.close?.();

        this.version = packet.version;
        this.width = packet.width;
        this.height = packet.height;
        this.stats.frames++;
        this.stats.bytes += packet.jpeg.byteLength;
        this.stats.sourceWidth = packet.sourceWidth;
        this.stats.sourceHeight = packet.sourceHeight;
        this.stats.width = packet.width;
        this.stats.height = packet.height;
        this.stats.lastDecodeMs = decodeElapsedMs;
        this.stats.totalDecodeMs += decodeElapsedMs;
        this.stats.maxDecodeMs = Math.max(this.stats.maxDecodeMs, decodeElapsedMs);
        this.stats.lastEncodeMs = packet.encodeMs;
        this.stats.totalEncodeMs += packet.encodeMs;
        this.stats.maxEncodeMs = Math.max(this.stats.maxEncodeMs, packet.encodeMs);
        return true;
    }

    async _decodeBitmap(blob) {
        if (typeof createImageBitmap === 'function') {
            try {
                return await createImageBitmap(blob);
            } catch (error) {
                console.info('[Camera] ImageBitmap decode unavailable; using image decode:', error);
            }
        }
        const url = URL.createObjectURL(blob);
        try {
            const image = new Image();
            image.decoding = 'async';
            image.src = url;
            await image.decode();
            return image;
        } finally {
            URL.revokeObjectURL(url);
        }
    }

    diagnostics() {
        const stoppedAtMs = this.stats.stoppedAtMs || performance.now();
        const elapsedSeconds = Math.max(0, (stoppedAtMs - this.stats.startedAtMs) / 1000);
        const average = (total, count) => count > 0 ? total / count : 0;
        const rounded = (value) => Math.round(Math.max(0, Number(value) || 0) * 100) / 100;
        return {
            active: Boolean(this.running),
            transport: 'binary-jpeg',
            targetFps: rounded(this.targetFps),
            acceptedFps: rounded(elapsedSeconds > 0 ? this.stats.frames / elapsedSeconds : 0),
            polls: this.stats.polls,
            emptyPolls: this.stats.emptyPolls,
            frames: this.stats.frames,
            errors: this.stats.errors,
            sourceWidth: this.stats.sourceWidth,
            sourceHeight: this.stats.sourceHeight,
            width: this.stats.width,
            height: this.stats.height,
            encodedKiBPerSecond: rounded(elapsedSeconds > 0 ? this.stats.bytes / 1024 / elapsedSeconds : 0),
            readMs: {
                last: rounded(this.stats.lastReadMs),
                average: rounded(average(this.stats.totalReadMs, this.stats.polls)),
                max: rounded(this.stats.maxReadMs)
            },
            encodeMs: {
                last: rounded(this.stats.lastEncodeMs),
                average: rounded(average(this.stats.totalEncodeMs, this.stats.frames)),
                max: rounded(this.stats.maxEncodeMs)
            },
            decodeMs: {
                last: rounded(this.stats.lastDecodeMs),
                average: rounded(average(this.stats.totalDecodeMs, this.stats.frames)),
                max: rounded(this.stats.maxDecodeMs)
            }
        };
    }

    destroy() {
        this.running = false;
        this.stats.stoppedAtMs ||= performance.now();
        if (this.raf) cancelAnimationFrame(this.raf);
        this.raf = 0;
    }
}

class CanvasStaticRenderer {
    constructor(targetElement) {
        this.targetElement = targetElement;
        this.document = targetElement.ownerDocument || document;
        this.window = this.document.defaultView || window;
        this.canvas = null;
        this.ctx = null;
        this.offscreen = this.document.createElement('canvas');
        this.offctx = this.offscreen.getContext('2d', { willReadFrequently: true });
        this.source = null;
        this.params = null;
        this.running = false;
        this.raf = null;
        this.frameTimer = null;
        this.lastFrame = 0;
        this.lastRafAt = 0;
        this.rows = 0;
        this.sampleWidth = 0;
        this.sampleHeight = 0;
        this.frameCount = 0;
        this.fpsFrameCount = 0;
        this.lastFpsUpdate = 0;
        this.currentFps = 0;
        this.ownsSource = true;
        this.requestedParams = null;
        this.paletteLutKey = '';
        this.paletteLut = null;
        this.paletteDisplay = new Float32Array(PALETTE_CONTRACT.maxColors * 4);
        this.glyphRamp = '';
        this.colorCssCache = new Map();
        this.readbackBlocked = false;
    }

    async start(params, options = {}) {
        this.requestedParams = { ...params };
        this.readbackBlocked = false;
        this.ownsSource = options.ownsSource !== false;
        this.source = options.source || await loadMediaSource(params.mediaUrl, {
            type: forcedMediaType(params),
            loop: params.loop,
            muted: params.muted
        });
        const actualBackend = params.backend === 'pixel-canvas' ? 'pixel-canvas' : 'canvas2d';
        this.params = effectiveGridParams(params, this.source?.width, this.source?.height, actualBackend);
        this._syncPaletteLut();
        this.glyphRamp = spatialGlyphRamp(activeGlyphRamp(this.params), this.params);
        this.canvas = this.document.createElement('canvas');
        this.canvas.className = 'ascii-canvas';
        this.ctx = this.canvas.getContext('2d', { alpha: true });
        this.targetElement.innerHTML = '';
        this.targetElement.appendChild(this.canvas);
        this._configureCanvas();
        if (this.source.isVideo && !options.preservePlayback) {
            const playback = await restoreVideoPlaybackState(this.source, params, options.mediaState);
            if (playback?.mutedFallback) this.params.muted = true;
        }
        this.running = true;
        this.lastRafAt = this.window.performance?.now?.() ?? performance.now();
        this._loop = this._loop.bind(this);
        this.raf = this.window.requestAnimationFrame(this._loop);
        const fallbackInterval = Math.max(8, Math.min(50, 1000 / Math.max(1, this.params.fps)));
        this.frameTimer = this.window.setInterval(() => {
            if (!this.running) return;
            const now = this.window.performance?.now?.() ?? performance.now();
            const staleMs = Math.max(80, 2000 / Math.max(1, this.params.fps));
            if (now - this.lastRafAt >= staleMs) this._loop(now, true);
        }, fallbackInterval);
    }

    updateParams(params) {
        const actualBackend = params.backend === 'pixel-canvas' ? 'pixel-canvas' : 'canvas2d';
        const next = effectiveGridParams(params, this.source?.width, this.source?.height, actualBackend);
        const needsResize = next.cols !== this.params.cols ||
            next.rows !== this.params.rows ||
            next.backend !== this.params.backend ||
            next.cellWidth !== this.params.cellWidth ||
            next.cellHeight !== this.params.cellHeight ||
            next.pixel !== this.params.pixel ||
            next.solidMode !== this.params.solidMode;
        this.requestedParams = { ...params };
        this.params = next;
        this._syncPaletteLut();
        this.glyphRamp = spatialGlyphRamp(activeGlyphRamp(this.params), this.params);
        if (this.source?.element) {
            this.source.element.volume = params.volume;
            this.source.element.muted = params.muted;
            this.source.element.loop = params.loop;
        }
        this.source?.updateParams?.(params);
        if (needsResize) this._configureCanvas();
    }

    _syncPaletteLut() {
        const key = `${this.params?.paletteId || 'none'}:${this.params?.paletteMapping || 'nearest'}`;
        if (key === this.paletteLutKey) return;
        this.paletteLutKey = key;
        this.paletteLut = getPaletteLut(this.params?.paletteId, this.params?.paletteMapping);
        this.colorCssCache.clear();
    }

    _colorCss(r, g, b) {
        const key = (r << 16) | (g << 8) | b;
        let css = this.colorCssCache.get(key);
        if (!css) {
            css = `rgb(${r},${g},${b})`;
            if (this.colorCssCache.size >= 4096) this.colorCssCache.clear();
            this.colorCssCache.set(key, css);
        }
        return css;
    }

    _configureCanvas() {
        const sw = this.source?.width || 640;
        const sh = this.source?.height || 360;
        this.rows = computeRows(this.params, sw, sh);
        this.canvas.width = this.params.cols * this.params.cellWidth;
        this.canvas.height = this.rows * this.params.cellHeight;
        this.canvas.style.aspectRatio = `${sw} / ${sh}`;
        this.canvas.style.filter = 'none';
        this.canvas.style.imageRendering = this.params.smoothing ? 'auto' : 'pixelated';
        const sampleScale = Math.min(1, CANVAS_STATIC_SAMPLE_MAX_DIMENSION / Math.max(sw, sh));
        this.sampleWidth = Math.max(this.params.cols, Math.round(sw * sampleScale));
        this.sampleHeight = Math.max(this.rows, Math.round(sh * sampleScale));
        this.offscreen.width = this.sampleWidth;
        this.offscreen.height = this.sampleHeight;
    }

    // Collect only the next scheduled paint. Avoid advancing feedback/jitter or
    // sampling a live source a second time just to reconstruct its text.
    readGlyphText() {
        return new Promise(resolve => {
            const timer = this.window.setTimeout(() => this.finishTextCopy?.(), 2000);
            this.finishTextCopy = text => {
                this.window.clearTimeout(timer);
                this.finishTextCopy = null;
                resolve(text);
            };
        });
    }

    _loop(ts, fromTimer = false) {
        if (!this.running) return;
        if (!fromTimer) this.lastRafAt = this.window.performance?.now?.() ?? performance.now();
        const interval = 1000 / Math.max(1, this.params.fps);
        if (ts - this.lastFrame >= interval) {
            const beforeFrame = this.frameCount;
            const text = this.renderFrame(Boolean(this.finishTextCopy) && nativeOutputGlyphMode(this.params));
            this.finishTextCopy?.(text);
            if (this.frameCount !== beforeFrame) this._recordFrame(ts);
            this.lastFrame = ts;
        }
        if (!fromTimer) this.raf = this.window.requestAnimationFrame(this._loop);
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

    renderFrame(copyText = false) {
        if (this.readbackBlocked) return;
        const sourceEl = this.source.canvas || this.source.element;
        if (!sourceEl) return;
        if (this.source.isDynamicDimensions && (this.lastSourceWidth !== this.source.width || this.lastSourceHeight !== this.source.height)) { this.lastSourceWidth = this.source.width; this.lastSourceHeight = this.source.height; this._configureCanvas(); }
        const cols = this.params.cols;
        const sampleWidth = Math.max(cols, this.sampleWidth || cols);
        const sampleHeight = Math.max(this.rows, this.sampleHeight || this.rows);
        try {
            this.offctx.clearRect(0, 0, sampleWidth, sampleHeight);
            this.offctx.imageSmoothingEnabled = Boolean(this.params.smoothing);
            if (shouldRendererMirrorCamera(this.params)) {
                this.offctx.save();
                this.offctx.translate(sampleWidth, 0);
                this.offctx.scale(-1, 1);
                this.offctx.drawImage(sourceEl, 0, 0, sampleWidth, sampleHeight);
                this.offctx.restore();
            } else {
                this.offctx.drawImage(sourceEl, 0, 0, sampleWidth, sampleHeight);
            }
        } catch {
            return;
        }
        const img = safeCanvasImageData(
            this.offctx,
            0,
            0,
            sampleWidth,
            sampleHeight,
            (error) => {
                this.readbackBlocked = true;
                console.info('[CanvasRenderer] Source pixel readback unavailable:', error);
            }
        );
        if (!img) return;
        const data = img.data;
        fillPaletteDisplay(this.paletteDisplay, paletteById(this.params.paletteId), this.params);
        const ctx = this.ctx;
        const time = this.frameCount / Math.max(1, this.params.fps || DEFAULT_PARAMS.fps);
        const jitterAmount = Number(this.params.jitterAmount || 0);
        const jitterSpeed = Number(this.params.jitterSpeed || 0);
        const sourceCellWidth = sampleWidth / cols;
        const sourceCellHeight = sampleHeight / this.rows;
        const sampleXOffset = clamp(Number(this.params.sampleX ?? 0.5), 0, 1);
        const sampleYOffset = clamp(Number(this.params.sampleY ?? 0.5), 0, 1);
        ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
        ctx.fillStyle = this.params.backgroundColor || '#030405';
        ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
        ctx.textBaseline = 'top';
        ctx.font = `bold ${Math.max(1, this.params.cellHeight)}px ${this.params.fontFamily}, monospace`;
        this.touchGrid = canvasTouchGrid(this);
        if (effectsEnabled(this.params)) {
            const cells = renderSpatialCells(this.params, data, sampleWidth, sampleHeight, cols, this.rows,
                (rgb, x, y) => (accentsEnabled(this.params) && this.params.visualMode === 'flat' ? processColor : processGpuCellColor)(...rgb, this.params, x, y, this.paletteLut, this.paletteDisplay),
                this.spatialState ||= {}, undefined, time);
            const ramp = [...this.glyphRamp];
            for (let y = 0; y < this.rows; y++) for (let x = 0; x < cols; x++) {
                const i = (y * cols + x) * 4;
                if (this.touchGrid) this.touchGrid.lum[y * cols + x] = (0.2126 * cells[i] + 0.7152 * cells[i+1] + 0.0722 * cells[i+2]) / 255;
                ctx.fillStyle = this.params.glyphColorMode === 'fixed' && this.params.glyphMode
                    ? this.params.glyphColor : this._colorCss(cells[i], cells[i + 1], cells[i + 2]);
                if (usesPixelCanvas(this.params) || this.params.solidMode || !this.params.glyphMode) {
                    ctx.fillRect(x * this.params.cellWidth, y * this.params.cellHeight, this.params.cellWidth, this.params.cellHeight);
                } else {
                    ctx.fillText(glyphForCellByte(cells[i + 3], ramp), x * this.params.cellWidth, y * this.params.cellHeight);
                }
            }
            applyCanvasCoverage(ctx, this.spatialState.coverage, cols, this.rows, this.coverageState ||= {});
            if (this.touchGrid) projectCanvasCells(this, this.spatialState.coverage);
            this.frameCount++;
            if (copyText) return glyphRows(cols, this.rows, i => this.spatialState.coverage[i] > 0
                ? glyphForCellByte(cells[i * 4 + 3], ramp) : ' ');
            return;
        }
        this.spatialState = null;
        const glyphs = copyText ? [] : null;
        if (this.coverage?.length !== cols * this.rows) this.coverage = new Float32Array(cols * this.rows);
        for (let y = 0; y < this.rows; y++) {
            for (let x = 0; x < cols; x++) {
                const seedX = x + time * jitterSpeed * 7.13;
                const seedY = y + time * jitterSpeed * 11.71;
                const jitterX = (shaderHash(seedX, seedY) - 0.5) * sourceCellWidth * jitterAmount;
                const jitterY = (shaderHash(seedX + 37, seedY + 91) - 0.5) * sourceCellHeight * jitterAmount;
                const sampleX = clamp(Math.trunc((x + sampleXOffset) * sourceCellWidth + jitterX), 0, sampleWidth - 1);
                const sampleY = clamp(Math.trunc((y + sampleYOffset) * sourceCellHeight + jitterY), 0, sampleHeight - 1);
                const i = (sampleY * sampleWidth + sampleX) * 4;
                this.coverage[y * cols + x] = data[i + 3] / 255;
                const [r, g, b, baseLuma] = processColor(
                    data[i], data[i + 1], data[i + 2], this.params, x, y, this.paletteLut, this.paletteDisplay
                );
                if (this.touchGrid) this.touchGrid.lum[y * cols + x] = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
                ctx.fillStyle = this.params.glyphColorMode === 'fixed' && this.params.glyphMode
                    ? this.params.glyphColor
                    : this._colorCss(r, g, b);
                if (usesPixelCanvas(this.params) || this.params.solidMode || !this.params.glyphMode) {
                    ctx.fillRect(x * this.params.cellWidth, y * this.params.cellHeight, this.params.cellWidth, this.params.cellHeight);
                } else {
                    const luma = baseLuma ?? (0.2126 * r + 0.7152 * g + 0.0722 * b);
                    const glyph = glyphForLuma(luma, this.params, this.glyphRamp);
                    if (glyphs) glyphs.push(data[i + 3] ? glyph : ' ');
                    ctx.fillText(glyph, x * this.params.cellWidth, y * this.params.cellHeight);
                }
            }
        }
        applyCanvasCoverage(ctx, this.coverage, cols, this.rows, this.coverageState ||= {});
        if (this.touchGrid) projectCanvasCells(this, this.coverage);
        this.frameCount++;
        if (glyphs) return glyphRows(cols, this.rows, i => glyphs[i]);
    }

    getStats() {
        return {
            backend: usesPixelCanvas(this.params) || this.params.solidMode ? 'pixel-canvas' : 'canvas2d',
            sourceType: this.source?.type || 'static',
            cols: this.params.cols,
            rows: this.rows,
            requestedCols: this.requestedParams?.cols || this.params.cols,
            densityClamped: Boolean(this.params.densityClamped),
            fps: this.params.fps,
            currentFps: this.currentFps,
            canvasSize: this.canvas ? `${this.canvas.width}x${this.canvas.height}` : '-'
        };
    }

    destroy() {
        this.running = false;
        this.finishTextCopy?.();
        if (this.raf) this.window.cancelAnimationFrame(this.raf);
        if (this.frameTimer) this.window.clearInterval(this.frameTimer);
        if (this.ownsSource) this.source?.destroy?.();
        this.raf = null;
        this.frameTimer = null;
        this.targetElement.innerHTML = '';
    }
}

class StaticRuntime {
    constructor(app) {
        this.app = app;
        this.generation = 0;
        this.renderer = null;
        this.source = null;
        this.usingCanvasFallback = false;
        this.mediaUrl = null;
        this.mediaType = null;
    }

    _activateRenderer(next) {
        this.renderer = next.renderer;
        this.usingCanvasFallback = next.usingCanvasFallback;
        this._recoverPreview(this.renderer);
    }

    async _recoverPreview(failed) {
        const failure = failed?.runtimeFailure;
        if (!failure || failed !== this.renderer || this.crossfading || this.recovering === failed) return;
        this.recovering = failed;
        const generation = this.generation;
        const params = this.app.renderParams();
        const oldLayer = failed.canvas?.parentElement;
        const layer = this._makeRendererLayer();
        layer.style.visibility = 'hidden';
        const current = () => generation === this.generation && failed === this.renderer;
        let next;
        const context = { phase: 'preview-recovery', requestedBackend: params.backend };
        this.app._recordRendererDiagnostic({ ...context, event: failure.operation, reason: failure.reason,
            actualBackend: 'webgpu', errorName: failure.error.name });
        try {
            next = await this._createRendererForParams(params, layer, {
                rendererContext: context, preservePlayback: true, current,
                skipWebGPU: Boolean(failed.rebuiltAfterFailure)
            });
            if (!current()) return;
            next.renderer.rebuiltAfterFailure = true;
            this._applyRendererParams(next.renderer, this.app.renderParams());
            failed.destroy();
            oldLayer?.remove();
            layer.style.visibility = '';
            this._activateRenderer(next);
            const backend = next.stats?.backend;
            if (!next.renderer.runtimeFailure) this.app._queueRendererFailureReport(failure.error, {
                ...context, actualBackend: backend, fallbackBackend: backend === 'webgpu' ? '' : backend,
                recovered: true
            });
        } catch (error) {
            if (current()) this.app._queueRendererFailureReport(error, {
                ...context, actualBackend: 'webgpu', recovered: false
            });
        } finally {
            if (!next || this.renderer !== next.renderer) {
                next?.renderer.destroy();
                layer.remove();
            }
            if (this.recovering === failed) this.recovering = null;
        }
    }

    _makeRendererLayer(className = 'renderer-buffer-current') {
        const layer = document.createElement('div');
        layer.className = `renderer-buffer-layer ${className}`;
        els.gpuStage.appendChild(layer);
        return layer;
    }

    _canvasRendererDecision(params) {
        return explicitCanvasRendererDecision(params);
    }

    _ensureCurrentRendererLayer() {
        const canvas = this.renderer?.canvas || els.gpuStage.querySelector('canvas');
        const parent = canvas?.parentElement;
        if (parent?.classList.contains('renderer-buffer-layer')) return parent;

        const layer = this._makeRendererLayer('renderer-buffer-current');
        while (els.gpuStage.firstChild && els.gpuStage.firstChild !== layer) {
            layer.appendChild(els.gpuStage.firstChild);
        }
        return layer;
    }

    _rendererOptions(params, targetElement) {
        const preferredBackend = params.backend === 'auto' ? undefined : params.backend;
        const effective = effectiveGridParams(
            params,
            this.source?.width,
            this.source?.height,
            preferredBackend || 'webgpu'
        );
        return {
            source: this.source,
            targetElement,
            cols: effective.cols,
            rows: effective.rows,
            autoRows: false,
            aspectCorrection: effective.aspectCorrection,
            fps: params.fps,
            saturationBoost: params.saturationBoost,
            contrastBoost: params.contrastBoost,
            brightness: params.brightness,
            brightOutput: params.brightOutput,
            gamma: params.gamma,
            bgBlend: params.bgBlend,
            quantizeBits: params.quantizeBits,
            ...paletteCycleParams(params, this.app?.paletteCycleTransport || this.paletteCycleTransport || params.paletteCycleTransport),
            ...spatialParams(params, this.app?.sceneTransport || this.sceneTransport || params.sceneTransport),
            paletteId: params.paletteId,
            paletteMapping: params.paletteMapping,
            ditherMode: params.ditherMode,
            ditherStrength: params.ditherStrength,
            ditherScale: params.ditherScale,
            ditherBias: params.ditherBias,
            ditherInvert: params.ditherInvert,
            jitterAmount: params.jitterAmount,
            jitterSpeed: params.jitterSpeed,
            sampleX: params.sampleX,
            sampleY: params.sampleY,
            smoothing: params.smoothing,
            cellWidth: params.cellWidth,
            cellHeight: params.cellHeight,
            solidMode: params.solidMode,
            glyphMode: params.glyphMode,
            charset: params.charset,
            customGlyphRamp: params.customGlyphRamp,
            glyphDepth: params.glyphDepth,
            glyphOffset: params.glyphOffset,
            glyphReverse: params.glyphReverse,
            glyphColorMode: params.glyphColorMode,
            glyphColor: params.glyphColor,
            backgroundColor: params.backgroundColor,
            atlasStyle: params.atlasStyle,
            mirrorX: shouldRendererMirrorCamera(params),
            preserveDrawingBuffer: true,
            preferredBackend
        };
    }

    _applyRendererParams(renderer, params) {
        if (!renderer) return;
        if (renderer instanceof CanvasStaticRenderer) {
            renderer.updateParams({ ...params, paletteCycleTransport: this.app.paletteCycleTransport, sceneTransport: this.app.sceneTransport });
            return;
        }
        renderer.saturationBoost = params.saturationBoost;
        renderer.contrastBoost = params.contrastBoost;
        renderer.brightness = params.brightness;
        renderer.brightOutput = params.brightOutput;
        renderer.gamma = params.gamma;
        renderer.bgBlend = params.bgBlend;
        renderer.quantizeBits = params.quantizeBits;
        Object.assign(renderer, paletteCycleParams(params, this.app.paletteCycleTransport), spatialParams(params, this.app.sceneTransport));
        renderer.paletteId = params.paletteId;
        renderer.paletteMapping = params.paletteMapping;
        renderer.ditherMode = params.ditherMode;
        renderer.ditherStrength = params.ditherStrength;
        renderer.ditherScale = params.ditherScale;
        renderer.ditherBias = params.ditherBias;
        renderer.ditherInvert = params.ditherInvert;
        renderer.jitterAmount = params.jitterAmount;
        renderer.jitterSpeed = params.jitterSpeed;
        renderer.sampleX = params.sampleX;
        renderer.sampleY = params.sampleY;
        renderer.fps = params.fps;
        renderer.frameInterval = 1000 / Math.max(1, params.fps);
        renderer.smoothing = params.smoothing;
        renderer.cellWidth = params.cellWidth;
        renderer.cellHeight = params.cellHeight;
        renderer.solidMode = params.solidMode;
        renderer.glyphMode = params.glyphMode;
        renderer.charset = params.charset;
        renderer.customGlyphRamp = params.customGlyphRamp;
        renderer.glyphDepth = params.glyphDepth;
        renderer.glyphOffset = params.glyphOffset;
        renderer.glyphReverse = params.glyphReverse;
        renderer.glyphColorMode = params.glyphColorMode;
        renderer.glyphColor = params.glyphColor;
        renderer.backgroundColor = params.backgroundColor;
        renderer.atlasStyle = params.atlasStyle;
        renderer.mirrorX = shouldRendererMirrorCamera(params);
        renderer.syncNativePreviewGeometry?.(params);
        renderer.syncFeatureResources?.();
        if (renderer._applySourceSmoothing) renderer._applySourceSmoothing();
        if (renderer.canvas) {
            renderer.canvas.style.filter = 'none';
            renderer.canvas.style.imageRendering = params.smoothing ? 'auto' : 'pixelated';
        }
        if (this.source?.element) {
            this.source.element.volume = params.volume;
            this.source.element.muted = params.muted;
            this.source.element.loop = params.loop;
        }
        this.source?.updateParams?.(params);
    }

    async _createCanvasRenderer(params, layer, options = {}) {
        layer.innerHTML = '';
        const renderer = new CanvasStaticRenderer(layer);
        await renderer.start(params, {
            source: this.source,
            ownsSource: false,
            preservePlayback: options.preservePlayback || this.app.videoPaused,
            mediaState: options.mediaState || null
        });
        return { renderer, stats: renderer.getStats(), usingCanvasFallback: true };
    }

    async _createRendererForParams(params, layer, options = {}) {
        const rendererContext = options.rendererContext || {};
        const canvasDecision = this._canvasRendererDecision(params);
        if (canvasDecision) {
            if (canvasDecision.compatibilityReason) {
                this.app._recordRendererDiagnostic({
                    event: 'compatibility-fallback',
                    reason: canvasDecision.compatibilityReason,
                    requestedBackend: params.backend,
                    actualBackend: 'canvas2d',
                    fallbackBackend: 'canvas2d',
                    ...rendererContext
                });
            }
            return this._createCanvasRenderer(canvasDecision.params, layer, options);
        }

        this.app._recordRendererDiagnostic({
            event: 'create-start',
            requestedBackend: params.backend,
            ...rendererContext
        });
        let preferredRenderer = null;
        const created = await createRendererWithFallback(
            async () => {
                preferredRenderer = await createRenderer({
                    ...this._rendererOptions(params, layer),
                    skipWebGPU: options.skipWebGPU,
                    onRuntimeFailure: renderer => this._recoverPreview(renderer)
                });
                if (options.current && !options.current()) throw new Error('Preview superseded');
                if (this.source?.isVideo && options.mediaState) {
                    await restoreVideoPlaybackState(this.source, params, options.mediaState);
                    if (options.current && !options.current()) throw new Error('Preview superseded');
                }
                preferredRenderer.start();
                this._applyRendererParams(preferredRenderer, params);
                return {
                    renderer: preferredRenderer,
                    stats: preferredRenderer.getStats?.() || null,
                    usingCanvasFallback: false
                };
            },
            async (error) => {
                preferredRenderer?.stop?.();
                preferredRenderer?.destroy?.();
                if (options.current && !options.current()) throw error;
                console.warn('[StaticRuntime] GPU renderer failed, falling back to canvas:', error);
                this.app._recordRendererDiagnostic({
                    event: 'create-failed',
                    requestedBackend: params.backend,
                    errorName: error?.name,
                    errorCode: error?.errorCode ?? error?.code,
                    message: error?.message || error,
                    ...rendererContext
                });
                return this._createCanvasRenderer(
                    { ...params, backend: 'canvas2d' },
                    layer,
                    options
                );
            }
        );
        const result = created.value;
        const actualBackend = result.stats?.backend || (result.usingCanvasFallback ? 'canvas2d' : params.backend);
        this.app._recordRendererDiagnostic({
            event: created.fallbackError ? 'fallback-active' : 'create-success',
            requestedBackend: params.backend,
            actualBackend,
            fallbackBackend: created.fallbackError ? actualBackend : '',
            ...rendererContext
        });
        if (created.fallbackError && !options.preservePlayback) {
            this.app._queueRendererFailureReport(created.fallbackError, {
                phase: rendererContext.phase || 'renderer-create',
                presetId: rendererContext.presetId,
                requestedBackend: params.backend,
                actualBackend,
                fallbackBackend: actualBackend,
                recovered: true
            });
        }
        return result;
    }

    async start(params, options = {}) {
        this.destroy({ clearStage: options.preserveStage !== true });
        els.gpuStage.classList.add('active');
        els.canvas.style.display = 'none';
        els.player.style.display = 'none';
        const layer = this._makeRendererLayer('renderer-buffer-current');
        if (!explicitCanvasRendererDecision(params)) {
            void detectCapabilities().catch(error => console.info('[Renderer] Early capability probe failed:', error));
        }
        const generation = this.generation;
        const source = await this.app.loadStaticSource(params, options);
        if (generation !== this.generation) {
            source?.destroy?.();
            layer.remove();
            return;
        }
        this.source = source;
        this.mediaUrl = params.mediaUrl;
        this.mediaType = params.mediaType;
        return this._installRenderer(params, layer, {
            mediaState: options.mediaState,
            rendererContext: options.rendererContext || {
                phase: 'start',
                presetId: this.app.activePresetId
            }
        });
    }

    async _installRenderer(params, layer, options) {
        const generation = this.generation;
        const current = () => this.generation === generation;
        let next;
        try {
            next = await this._createRendererForParams(params, layer, { ...options, current });
        } catch (error) {
            layer.remove();
            if (!current()) return;
            throw error;
        }
        if (!current()) {
            next.renderer.destroy();
            layer.remove();
            return;
        }
        this._activateRenderer(next);
        this.updateParams(params);
        return next.stats;
    }

    canReuseSource(params) {
        return Boolean(
            params.sourceMode === 'static' &&
            this.source &&
            this.mediaUrl === params.mediaUrl &&
            this.mediaType === params.mediaType
        );
    }

    async rebuildRenderer(params, rendererContext = {}) {
        this.generation++;
        this.crossfading = false;
        if (!this.canReuseSource(params)) {
            return this.start(params);
        }

        const oldLayer = this.renderer?.canvas?.parentElement;
        this.renderer?.stop?.();
        this.renderer?.destroy?.();
        oldLayer?.remove?.();

        const layer = this._makeRendererLayer('renderer-buffer-current');
        return this._installRenderer(params, layer, { rendererContext });
    }

    async prepareCrossfadeRenderer(params, rendererContext = {}) {
        if (!this.canReuseSource(params)) return null;

        const generation = ++this.generation;
        this.recovering = null;
        this.crossfading = true;
        const oldRenderer = this.renderer;
        const oldLayer = this._ensureCurrentRendererLayer();
        oldLayer.classList.remove('renderer-buffer-current');
        oldLayer.classList.add('renderer-buffer-outgoing');
        oldLayer.style.zIndex = '2';
        oldLayer.style.opacity = '1';

        const nextLayer = this._makeRendererLayer('renderer-buffer-incoming');
        nextLayer.style.zIndex = '1';
        nextLayer.style.opacity = '1';
        els.gpuStage.insertBefore(nextLayer, oldLayer);

        let next;
        try {
            next = await this._createRendererForParams(params, nextLayer, { rendererContext });
        } catch (error) {
            if (this.generation === generation) this.cancelCrossfadeRenderer({ oldRenderer, oldLayer, nextLayer, generation });
            else nextLayer.remove();
            throw error;
        }
        if (this.generation !== generation) {
            next.renderer.destroy();
            nextLayer.remove();
            return null;
        }
        const nextRenderer = next.renderer;
        this.renderer = nextRenderer;
        this.mediaUrl = params.mediaUrl;
        this.mediaType = params.mediaType;
        this.usingCanvasFallback = next.usingCanvasFallback;

        return {
            generation,
            oldRenderer,
            oldLayer,
            nextRenderer,
            nextLayer,
            stats: next.stats
        };
    }

    finishCrossfadeRenderer(prepared) {
        if (!prepared) return;
        prepared.oldRenderer?.stop?.();
        prepared.oldRenderer?.destroy?.();
        prepared.oldLayer?.remove?.();
        if (prepared.generation !== this.generation) return;
        prepared.nextLayer?.classList.remove('renderer-buffer-incoming');
        prepared.nextLayer?.classList.add('renderer-buffer-current');
        if (prepared.nextLayer) {
            prepared.nextLayer.style.zIndex = '';
            prepared.nextLayer.style.opacity = '';
        }
        this.crossfading = false;
        this._recoverPreview(this.renderer);
    }

    cancelCrossfadeRenderer(prepared) {
        if (!prepared) return;
        prepared.nextRenderer?.stop?.();
        prepared.nextRenderer?.destroy?.();
        prepared.nextLayer?.remove?.();
        if (prepared.generation !== this.generation) {
            prepared.oldRenderer?.destroy?.();
            prepared.oldLayer?.remove?.();
            return;
        }
        this.renderer = prepared.oldRenderer;
        prepared.oldLayer?.classList.remove('renderer-buffer-outgoing');
        prepared.oldLayer?.classList.add('renderer-buffer-current');
        if (prepared.oldLayer) {
            prepared.oldLayer.style.zIndex = '';
            prepared.oldLayer.style.opacity = '';
        }
        this.crossfading = false;
        this._recoverPreview(this.renderer);
    }

    updateParams(params) {
        if (!this.renderer) return;
        this._applyRendererParams(this.renderer, params);
    }

    getStats() {
        return this.renderer?.getStats?.() || null;
    }

    destroy(options = {}) {
        this.generation++;
        this.crossfading = false;
        const { clearStage = true } = options;
        const layer = this.renderer?.canvas?.parentElement;
        this.renderer?.stop?.();
        this.renderer?.destroy?.();
        this.source?.destroy?.();
        this.renderer = null;
        this.source = null;
        this.mediaUrl = null;
        this.mediaType = null;
        if (clearStage) {
            els.gpuStage.innerHTML = '';
            els.gpuStage.classList.remove('active');
        } else {
            layer?.remove?.();
        }
    }
}

class StreamRuntime {
    constructor(app) {
        this.app = app;
        this.ws = null;
        this.codecDecoder = null;
        this.epoch = 0;
        this.pendingPackets = [];
        this.inputEnded = false;
        this.frameBuffer = [];
        this.state = 'idle';
        this.ready = false;
        this.renderMode = 1;
        this.pixelMode = false;
        this.targetFps = 24;
        this.gridCols = 0;
        this.gridRows = 0;
        this.charWidth = 0;
        this.charHeight = 0;
        this.xPos = null;
        this.yPos = null;
        this.dotImageData = null;
        this.selectionBuffer = null;
        this.textDecoder = new TextDecoder();
        this.streamStartTime = 0;
        this.frameCount = 0;
        this.currentFps = 0;
        this.lastFpsUpdate = 0;
        this.raf = null;
        this.transport = 'websocket';
        this.nativeSessionId = null;
        this.nativeSourceFile = null;
        this.nativeReadInFlight = false;
        this.nativePumpTimer = 0;
        this.nativeReinitTimer = 0;
        this.nativeBatchSize = 4;
        this.pendingQueueIndex = null;
        this.ctx = els.canvas.getContext('2d', { alpha: false });
        this.renderFrame = this.renderFrame.bind(this);
    }

    async start(params, options = {}) {
        this.stop();
        els.gpuStage.classList.remove('active');
        els.gpuStage.innerHTML = '';
        els.canvas.style.display = 'block';
        this.state = 'connecting';
        this.frameBuffer.length = 0;
        this.frameCount = 0;
        this.currentFps = 0;
        this.transport = 'websocket';
        let autoFallbackStarted = false;
        const fallbackToStatic = () => {
            if (!options.autoStart || autoFallbackStarted) return false;
            autoFallbackStarted = true;
            this.app._fallbackToDefaultStatic();
            return true;
        };

        const nativeFile = this._nativeStreamFileForParams(params);
        if (nativeFile) {
            const epoch = this.epoch;
            try {
                await this._startNative(nativeFile, params);
                return;
            } catch (error) {
                if (this.epoch !== epoch) return;
                console.warn('[StreamRuntime] Native stream failed, falling back to WebSocket:', error);
                this._resetNativeSession();
                this.transport = 'websocket';
                this.app.setConnection('Native stream unavailable');
                if (fallbackToStatic()) return;
            }
        }

        this._startWebSocket(params, fallbackToStatic);
    }

    _nativeStreamFileForParams(params) {
        if (!isTauriRuntime() || params.codec !== 'adaptive') return null;
        if (params.mode <= 1 && !params.pixel) return null;
        const file = this.app.customTauriFile;
        if (!file?.id || this.app.customSourceStatus !== 'present') return null;
        if (params.mediaUrl && file.url && params.mediaUrl !== file.url && !isCustomRuntimeMediaUrl(params.mediaUrl)) return null;
        return file;
    }

    _startWebSocket(params, fallbackToStatic) {
        const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
        const codec = params.codec === 'adaptive' ? 'adaptive' : 'legacy';
        this.ws = new WebSocket(`${protocol}//${location.host}/ws?codec=${codec}`);
        this.ws.binaryType = 'arraybuffer';
        this.ws.onopen = () => {
            this.app.setConnection('Buffering');
            this.sendControl(params, 'all');
        };
        this.ws.onmessage = (event) => this._handleMessage(event, params);
        this.ws.onclose = (event) => {
            if (this.state === 'playing' && event.code === 1000) {
                this.inputEnded = true;
                return;
            }
            if (fallbackToStatic()) return;
            this.app.setConnection('Stream disconnected');
            this.stop(false);
        };
        this.ws.onerror = () => {
            this.app.setConnection('Connection error');
            fallbackToStatic();
        };
    }

    async _startNative(file, params) {
        const epoch = this.epoch;
        this.transport = 'native';
        this.nativeSourceFile = file;
        this.app.setConnection('Opening native stream');
        const probe = await probeTauriMediaFile(file);
        if (this.epoch !== epoch) return;

        const sourceWidth = probe?.width || 16;
        const sourceHeight = probe?.height || 9;
        const cols = Math.max(1, Math.round(params.cols));
        const rows = computeRows(params, sourceWidth, sourceHeight, params.pixel);
        const sourceFps = Number.isFinite(probe?.fps) && probe.fps > 0 ? probe.fps : Math.max(1, Math.round(params.fpsCap || params.fps || 24));
        const durationFrames = Number.isFinite(probe?.durationSeconds) && probe.durationSeconds > 0
            ? Math.ceil(probe.durationSeconds * sourceFps) + 2
            : 100000;
        const maxFrames = Math.round(clamp(durationFrames, 1, 100000));
        const init = await startTauriMediaSession(file, {
            width: cols,
            height: rows,
            maxFrames,
            mode: params.mode,
            pixel: params.pixel,
            codecTolerance: params.codecTolerance,
            verifyDecode: false
        });
        if (this.epoch !== epoch) {
            if (init?.sessionId) stopTauriMediaSession(init.sessionId).catch(() => {});
            return;
        }
        if (!init?.sessionId) throw new Error('Native media session did not start');

        this.nativeSessionId = init.sessionId;
        this._handleInit({
            fps: init.fps || sourceFps,
            mode: init.mode,
            cols: init.cols,
            rows: init.rows,
            pixel: init.pixel,
            queueIndex: null,
            native: true
        }, params);
        this._startNativeGate(file.name || 'Native stream');
        this._scheduleNativePump(0);
    }

    _handleMessage(event, params) {
        if (typeof event.data === 'string') {
            if (event.data.startsWith('Error:')) {
                this.app.setConnection(event.data);
                return;
            }
            if (event.data.startsWith('INIT:')) {
                const p = event.data.split(':');
                this._handleInit({
                    fps: parseFloat(p[1]),
                    mode: parseInt(p[2], 10),
                    cols: parseInt(p[3], 10),
                    rows: parseInt(p[4], 10),
                    pixel: p.length > 5 && parseInt(p[5], 10) === 1,
                    queueIndex: p.length > 6 ? parseInt(p[6], 10) : null,
                    native: false
                }, params);
                this._startAudioGate(this.pendingQueueIndex, params);
                return;
            }
            if (this.state !== 'playing' || this.inputEnded) return;
            const newlineIdx = event.data.indexOf('\n');
            const frameIndex = parseInt(event.data.substring(0, newlineIdx), 10);
            const frameTime = frameIndex / this.targetFps;
            const frameData = event.data.substring(newlineIdx + 1);
            this.frameBuffer.push({ data: frameData, time: frameTime });
            this._trimBuffer();
            return;
        }

        if (this.state !== 'playing' || this.inputEnded) return;
        const epoch = this.epoch;
        this._pushBinaryFrame(event.data).catch(error => {
            if (epoch !== this.epoch) return;
            console.warn('[StreamRuntime] decode failed', error);
            this.app.setConnection('Stream decode failed');
            this.stop(false);
        });
    }

    _resetTimeline() {
        this.epoch++;
        this.cancelAudioGate?.();
        this.pendingPackets.length = 0;
        this.inputEnded = false;
        this.presented = false;
        this.frameBuffer.length = 0;
        this.codecDecoder = null;
        this.ready = false;
    }

    _handleInit(init, params) {
        this._resetTimeline();
        this.dotImageData = null;
        this.selectionBuffer = null;
        els.player.textContent = '';
        this.ctx.clearRect(0, 0, els.canvas.width, els.canvas.height);
        this.targetFps = Number(init.fps) || 24;
        this.renderMode = Number(init.mode) || 1;
        this.pixelMode = Boolean(init.pixel);
        this.pendingQueueIndex = init.queueIndex ?? null;
        this._buildCanvas(Math.max(1, Math.round(init.cols)), Math.max(1, Math.round(init.rows)), this.pixelMode);
        if (this.app.params.codec === 'adaptive' && window.AscilineCodec && (this.renderMode > 1 || this.pixelMode)) {
            this.codecDecoder = window.AscilineCodec.makeDecoder(this.pixelMode ? 3 : 4);
        }
        this.state = 'playing';
    }

    async _pushBinaryFrame(message) {
        const bytes = message instanceof Uint8Array ? message : new Uint8Array(message);
        if (this.codecDecoder) {
            // Each delta depends on the previous reconstruction. Fail a saturated
            // session instead of skipping compressed packets or growing a backlog.
            if (this.pendingPackets.length >= Math.max(4, this._bufferLimit())) {
                throw new Error('Stream decode queue full');
            }
            this.pendingPackets.push(bytes);
            if (this.pendingPackets.length > 1) return;
            const epoch = this.epoch;
            while (this.pendingPackets.length) {
                const { frameIndex, frame } = await this.codecDecoder.decode(this.pendingPackets[0]);
                if (epoch !== this.epoch) return;
                this.pendingPackets.shift();
                this.frameBuffer.push({ data: frame, time: frameIndex / this.targetFps });
                this._trimBuffer();
            }
            return;
        }

        const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
        const frameIndex = view.getUint32(0, false);
        const frameData = bytes.subarray(4);
        this.frameBuffer.push({ data: frameData, time: frameIndex / this.targetFps });
        this._trimBuffer();
    }

    _startNativeGate(sourceName) {
        this.ready = true;
        this.streamStartTime = performance.now();
        this.lastFpsUpdate = this.streamStartTime;
        this.app.setConnection(`Native stream: ${sourceName}`);
        if (!this.raf) this.raf = requestAnimationFrame(this.renderFrame);
    }

    _scheduleNativePump(delay = 0) {
        if (this.transport !== 'native' || !this.nativeSessionId || this.nativePumpTimer) return;
        const epoch = this.epoch;
        this.nativePumpTimer = setTimeout(() => {
            this.nativePumpTimer = 0;
            this._pumpNativeFrames().catch((error) => {
                if (epoch !== this.epoch) return;
                console.warn('[StreamRuntime] Native frame pump failed:', error);
                if (this.state !== 'idle') {
                    this.app.setConnection(error?.message || 'Native stream failed');
                    this.stop(false);
                }
            });
        }, delay);
    }

    async _pumpNativeFrames() {
        if (this.transport !== 'native' || !this.nativeSessionId || this.state !== 'playing' || this.nativeReadInFlight) return;
        const epoch = this.epoch;
        const max = this._bufferLimit();
        if (this.frameBuffer.length >= max) {
            this._scheduleNativePump(8);
            return;
        }

        this.nativeReadInFlight = true;
        try {
            const sessionId = this.nativeSessionId;
            const headroom = Math.max(1, max - this.frameBuffer.length);
            const batchSize = clamp(Math.min(headroom, this.nativeBatchSize), 1, this.nativeBatchSize);
            const batch = await readTauriMediaSessionFrames(sessionId, Math.round(batchSize));
            if (epoch !== this.epoch) return;
            const frames = Array.isArray(batch?.frames) ? batch.frames : [];

            for (const frame of frames) {
                await this._pushBinaryFrame(new Uint8Array(frame.message));
                if (epoch !== this.epoch) return;
            }

            if (batch?.ended) {
                this.nativeSessionId = null;
                this.inputEnded = true;
                return;
            }
        } finally {
            if (epoch === this.epoch) this.nativeReadInFlight = false;
        }

        if (this.transport === 'native' && this.nativeSessionId && this.state === 'playing') {
            this._scheduleNativePump(this.frameBuffer.length < max ? 0 : 8);
        }
    }

    _resetNativeSession() {
        if (this.nativePumpTimer) {
            clearTimeout(this.nativePumpTimer);
            this.nativePumpTimer = 0;
        }
        if (this.nativeReinitTimer) {
            clearTimeout(this.nativeReinitTimer);
            this.nativeReinitTimer = 0;
        }
        const sessionId = this.nativeSessionId;
        this.nativeSessionId = null;
        this.nativeSourceFile = null;
        this.nativeReadInFlight = false;
        if (sessionId) stopTauriMediaSession(sessionId).catch(() => {});
    }

    _bufferLimit() {
        const { bufferSize, maxBufferMultiplier } = this.app.params;
        return Math.max(1, Math.min(240, Math.floor(bufferSize * maxBufferMultiplier) || 1));
    }

    _trimBuffer() {
        const max = this._bufferLimit();
        while (this.frameBuffer.length > max) this.frameBuffer.shift();
    }

    _startAudioGate(queueIndex, params) {
        const begin = () => {
            this.cancelAudioGate?.();
            if (this.ready) return;
            this.ready = true;
            this.streamStartTime = performance.now();
            this.lastFpsUpdate = this.streamStartTime;
            this.app.setConnection('Playing');
            if (!this.raf) this.raf = requestAnimationFrame(this.renderFrame);
        };

        if (!els.audio) {
            begin();
            return;
        }
        els.audio.pause();
        const qs = queueIndex !== null ? `?v=${queueIndex}&` : '?';
        els.audio.src = `/audio${qs}t=${Date.now()}`;
        els.audio.volume = params.volume;
        els.audio.load();
        els.audio.play().catch(() => {});
        if (els.audio.readyState >= 3) {
            begin();
        } else {
            els.audio.addEventListener('playing', begin, { once: true });
            const timer = setTimeout(begin, 500);
            this.cancelAudioGate = () => {
                els.audio.removeEventListener('playing', begin);
                clearTimeout(timer);
                this.cancelAudioGate = null;
            };
        }
    }

    _buildCanvas(cols, rows, pixelMode) {
        this.gridCols = cols;
        this.gridRows = rows;
        const canvas = els.canvas;
        const player = els.player;
        const ctx = this.ctx;
        canvas.style.filter = 'none';
        canvas.style.imageRendering = this.app.params.smoothing ? 'auto' : 'pixelated';
        canvas.style.display = 'block';
        player.style.display = 'none';

        if (pixelMode) {
            canvas.width = cols;
            canvas.height = rows;
            this.dotImageData = ctx.createImageData(cols, rows);
            for (let i = 3; i < this.dotImageData.data.length; i += 4) {
                this.dotImageData.data[i] = 255;
            }
        } else {
            this.dotImageData = null;
            ctx.font = `bold ${Math.max(1, this.app.params.cellHeight * 3)}px ${this.app.params.fontFamily}, monospace`;
            this.charWidth = Math.max(1, ctx.measureText('M').width);
            this.charHeight = Math.max(1, this.app.params.cellHeight * 3);
            canvas.width = Math.round(cols * this.charWidth);
            canvas.height = Math.round(rows * this.charHeight);
            this.selectionBuffer = new Uint8Array((cols + 1) * rows);
            for (let r = 0; r < rows; r++) this.selectionBuffer[r * (cols + 1) + cols] = 10;
            this.xPos = new Float32Array(cols);
            this.yPos = new Float32Array(rows);
            for (let c = 0; c < cols; c++) this.xPos[c] = c * this.charWidth;
            for (let r = 0; r < rows; r++) this.yPos[r] = r * this.charHeight;
            player.style.fontSize = `${this.charHeight}px`;
            player.style.lineHeight = `${this.charHeight}px`;
        }

        this.app.updateMeters();
    }

    renderFrame(now) {
        this.raf = null;
        if (this.state !== 'playing' || !this.ready) return;
        const params = this.app.params;
        if (this.inputEnded && !this.pendingPackets.length && !this.frameBuffer.length) {
            if (this.nativeSourceFile && this.presented && params.loop) {
                const epoch = this.epoch;
                this._startNative(this.nativeSourceFile, params).catch(error => {
                    if (epoch !== this.epoch) return;
                    this.app.setConnection(error?.message || 'Native stream failed');
                    this.stop(false);
                });
            } else {
                this.app.setConnection('Stream ended');
                this.stop(false, true);
            }
            return;
        }
        this.raf = requestAnimationFrame(this.renderFrame);
        let masterClock;
        if (els.audio && els.audio.readyState >= 1 && !els.audio.paused) {
            masterClock = els.audio.currentTime;
        } else {
            masterClock = (now - this.streamStartTime) / 1000;
        }

        if (this.frameBuffer.length === 0) return;
        while (this.frameBuffer.length > 1 && this.frameBuffer[0].time < masterClock - params.lateDropThreshold) {
            this.frameBuffer.shift();
        }
        if (this.frameBuffer[0].time > masterClock + params.futureWaitThreshold) return;

        const frame = this.frameBuffer.shift().data;
        this.presented = true;
        this.frameCount++;
        if (now - this.lastFpsUpdate >= 1000) {
            this.currentFps = this.frameCount;
            this.frameCount = 0;
            this.lastFpsUpdate = now;
            this.app.updateMeters();
        }

        if (this.renderMode === 1 && !this.pixelMode) {
            els.player.style.display = 'block';
            els.player.style.color = '#fff';
            els.player.textContent = frame;
            return;
        }

        if (this.pixelMode) {
            this._renderPixelFrame(frame);
        } else {
            this._renderAsciiFrame(frame);
        }
    }

    _renderPixelFrame(frame) {
        if (!this.dotImageData || !frame) return;
        const params = this.app.renderParams();
        const data = this.dotImageData.data;
        for (let src = 0, dst = 0; src < frame.length; src += 3, dst += 4) {
            const [r, g, b] = processColor(frame[src + 2], frame[src + 1], frame[src], params);
            data[dst] = r;
            data[dst + 1] = g;
            data[dst + 2] = b;
        }
        this.ctx.putImageData(this.dotImageData, 0, 0);
    }

    _renderAsciiFrame(frame) {
        const ctx = this.ctx;
        const params = this.app.renderParams();
        const glyphRamp = activeGlyphRamp(params);
        ctx.fillStyle = params.backgroundColor || '#030405';
        ctx.fillRect(0, 0, els.canvas.width, els.canvas.height);
        ctx.font = `bold ${this.charHeight}px ${params.fontFamily}, monospace`;
        ctx.textBaseline = 'top';
        const fixedGlyphColor = params.glyphMode && !params.solidMode && params.glyphColorMode === 'fixed';
        if (fixedGlyphColor) ctx.fillStyle = params.glyphColor;

        let col = 0;
        let row = 0;
        let prevPacked = -1;
        for (let idx = 0; idx < frame.length; idx += 4) {
            const [r, g, b] = processColor(frame[idx + 1], frame[idx + 2], frame[idx + 3], params);
            const packed = (r << 16) | (g << 8) | b;
            if (!fixedGlyphColor && packed !== prevPacked) {
                ctx.fillStyle = `rgb(${r},${g},${b})`;
                prevPacked = packed;
            }
            const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
            const glyph = params.solidMode || !params.glyphMode ? '' : glyphForLuma(luma, params, glyphRamp);
            if (glyph) {
                ctx.fillText(glyph, this.xPos[col], this.yPos[row]);
                const codePoint = glyph.codePointAt(0);
                this.selectionBuffer[row * (this.gridCols + 1) + col] = codePoint <= 0x7e ? codePoint : 32;
            } else {
                ctx.fillRect(this.xPos[col], this.yPos[row], this.charWidth, this.charHeight);
                this.selectionBuffer[row * (this.gridCols + 1) + col] = 32;
            }
            col++;
            if (col >= this.gridCols) {
                col = 0;
                row++;
            }
        }
        els.player.style.display = 'block';
        els.player.style.color = 'transparent';
        els.player.textContent = this.textDecoder.decode(this.selectionBuffer);
    }

    _controlPayload(params, key = 'all') {
        const payload = {};
        if (key === 'all' || key === 'cols' || key === 'rows' || key === 'autoRows') {
            payload.cols = params.cols;
            payload.rows = params.autoRows ? 0 : params.rows;
        }
        if (key === 'all' || key === 'mode') payload.mode = params.mode;
        if (key === 'all' || key === 'pixel') payload.pixel = params.pixel;
        if (key === 'all' || key === 'codecQuality') {
            payload.codecQuality = params.codecQuality;
            payload.codecTolerance = params.codecTolerance;
        }
        if (key === 'all' || key === 'codecTolerance') payload.codecTolerance = params.codecTolerance;
        if (key === 'all' || key === 'fpsCap') payload.fpsCap = params.fpsCap;
        return payload;
    }

    sendControl(params, key = 'all') {
        if (this.transport !== 'websocket') return;
        if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
        const paramsPayload = this._controlPayload(params, key);
        if (Object.keys(paramsPayload).length === 0) return;
        const payload = {
            type: 'params',
            params: paramsPayload
        };
        this.ws.send(JSON.stringify(payload));
    }

    updateParams(params, key) {
        els.canvas.style.filter = 'none';
        if (els.audio) els.audio.volume = params.volume;
        if (this.transport === 'native') {
            if (STREAM_REINIT_KEYS.has(key) || key === 'codecQuality' || key === 'codecTolerance') {
                clearTimeout(this.nativeReinitTimer);
                this.nativeReinitTimer = setTimeout(() => {
                    this.nativeReinitTimer = 0;
                    this.app.restart().catch((error) => console.warn('[StreamRuntime] Native stream restart failed:', error));
                }, 160);
            }
            return;
        }
        if (STREAM_CONTROL_KEYS.has(key)) this.sendControl(params, key);
    }

    getStats() {
        return {
            backend: this.transport === 'native'
                ? (this.pixelMode ? 'native pixel stream' : 'native canvas stream')
                : (this.pixelMode ? 'pixel-canvas-stream' : 'canvas2d-stream'),
            sourceType: 'stream',
            cols: this.gridCols,
            rows: this.gridRows,
            fps: this.targetFps,
            buffer: this.frameBuffer.length,
            currentFps: this.currentFps
        };
    }

    stop(resetUi = true, holdLastFrame = false) {
        this.state = 'idle';
        this._resetTimeline();
        if (this.raf) cancelAnimationFrame(this.raf);
        this.raf = null;
        this._resetNativeSession();
        this.transport = 'websocket';
        if (this.ws) {
            this.ws.onopen = this.ws.onmessage = this.ws.onerror = this.ws.onclose = null;
            this.ws.close();
            this.ws = null;
        }
        if (els.audio) {
            els.audio.pause();
            els.audio.src = '';
        }
        if (!holdLastFrame) {
            this.ctx.clearRect(0, 0, els.canvas.width, els.canvas.height);
            els.player.textContent = '';
            els.player.style.display = 'none';
        }
        if (resetUi) this.app.setConnection('Disconnected');
    }
}

class MidiControllerRuntime {
    constructor(app) {
        this.app = app;
        const storedSettings = parseStoredJson(MIDI_SETTINGS_KEY, {});
        this.settings = {
            inputName: typeof storedSettings?.inputName === 'string' ? storedSettings.inputName.slice(0, 200) : '',
            outputName: typeof storedSettings?.outputName === 'string' ? storedSettings.outputName.slice(0, 200) : '',
            softTakeover: storedSettings?.softTakeover !== false,
            ensureProfile: storedSettings?.ensureProfile === true
        };
        this.customBindings = sanitizeMidiBindings(parseStoredJson(MIDI_CUSTOM_BINDINGS_KEY, []));
        this.sysexProfile = this._sanitizeStoredSysex(parseStoredJson(MIDI_SYSEX_PROFILE_KEY, null));
        this.ports = { inputs: [], outputs: [] };
        this.connected = false;
        this.busy = false;
        this.captureMode = null;
        this.learnArmed = false;
        this.activePage = null;
        this.lastMessage = '';
        this.status = 'Disconnected';
        this.pollToken = 0;
        this.portWatchTimer = null;
        this.presetEntry = '';
        this.mappingSignature = null;
        this.engine = new MidiMappingEngine({
            bindings: this._composedBindings(),
            softTakeover: this.settings.softTakeover,
            getTarget: (target) => this.app.midiTargetDescriptor(target),
            applyTarget: (target, payload) => this.app.applyMidiTarget(target, payload)
        });
    }

    _sanitizeStoredSysex(profile) {
        if (!profile || typeof profile !== 'object' || !Array.isArray(profile.packets)) return null;
        const packets = profile.packets
            .filter((packet) => typeof packet === 'string' && packet.length > 0 && packet.length <= 400000)
            .slice(0, 2048);
        const encodedBytes = packets.reduce((sum, packet) => sum + packet.length, 0);
        if (!packets.length || encodedBytes > 400000) return null;
        return {
            schemaVersion: 1,
            profileId: UC33E_MIOXC_PROFILE.id,
            packets,
            packetCount: packets.length,
            totalBytes: Math.max(0, Number(profile.totalBytes || 0)),
            capturedAt: String(profile.capturedAt || '')
        };
    }

    _bindingInputKey(binding) {
        return `${binding.kind}:${binding.channel}:${binding.number}`;
    }

    _composedBindings() {
        const overrides = new Set(this.customBindings.map((binding) => this._bindingInputKey(binding)));
        return [
            ...UC33E_MIOXC_BINDINGS.filter((binding) => !overrides.has(this._bindingInputKey(binding))),
            ...this.customBindings
        ];
    }

    async init() {
        if (!els.midiPanel) return;
        els.midiPanel.hidden = !isTauriRuntime();
        if (!isTauriRuntime()) return;
        this._buildTargetOptions();
        this._bindUi();
        this._syncUi();
        await this.refreshPorts();
        this.portWatchTimer = window.setInterval(() => this._watchPorts(), 2000);
        const preferredInput = findPreferredMidiPort(this.ports.inputs, UC33E_MIOXC_PROFILE.inputNamePattern);
        const preferredOutput = findPreferredMidiPort(this.ports.outputs, UC33E_MIOXC_PROFILE.outputNamePattern);
        if (preferredInput?.name === els.midiInput?.value && preferredOutput?.name === els.midiOutput?.value) {
            await this.connect({ automatic: true }).catch((error) => {
                this.status = error?.message || String(error);
                this._syncUi();
            });
        }
    }

    _buildTargetOptions() {
        if (!els.midiLearnTarget) return;
        els.midiLearnTarget.innerHTML = '';
        for (const target of this.app.midiTargetDescriptors()) {
            const option = document.createElement('option');
            option.value = target.id;
            option.textContent = target.label;
            els.midiLearnTarget.appendChild(option);
        }
    }

    _bindUi() {
        els.midiConnect?.addEventListener('click', () => {
            const operation = this.connected ? this.disconnect() : this.connect();
            operation.catch((error) => {
                this.status = error?.message || String(error);
                this._syncUi();
            });
        });
        els.midiInput?.addEventListener('change', () => {
            this.settings.inputName = els.midiInput.value;
            this._persistSettings();
        });
        els.midiOutput?.addEventListener('change', () => {
            this.settings.outputName = els.midiOutput.value;
            this._persistSettings();
        });
        els.midiSoftTakeover?.addEventListener('change', () => {
            this.settings.softTakeover = Boolean(els.midiSoftTakeover.checked);
            this.engine.setSoftTakeover(this.settings.softTakeover);
            this._persistSettings();
            this._syncUi();
        });
        els.midiEnsureProfile?.addEventListener('change', () => {
            this.settings.ensureProfile = Boolean(els.midiEnsureProfile.checked);
            this._persistSettings();
            if (this.settings.ensureProfile && !this.sysexProfile) {
                this.status = 'Capture the UC-33e profile before enabling restore on connection';
            }
            this._syncUi();
        });
        els.midiCaptureProfile?.addEventListener('click', () => {
            const operation = this.captureMode ? this.finishCapture() : this.startCapture('capture');
            operation.catch((error) => this._setError(error));
        });
        els.midiVerifyProfile?.addEventListener('click', () => {
            const operation = this.captureMode === 'verify' ? this.finishCapture() : this.startCapture('verify');
            operation.catch((error) => this._setError(error));
        });
        els.midiInstallProfile?.addEventListener('click', () => {
            this.installProfile().catch((error) => this._setError(error));
        });
        els.midiLearn?.addEventListener('click', () => {
            this.learnArmed = !this.learnArmed;
            this.status = this.learnArmed ? 'Move or press one UC-33e control' : (this.connected ? 'Connected' : 'Disconnected');
            this._syncUi();
        });
        els.midiResetMappings?.addEventListener('click', () => {
            this.customBindings = [];
            saveJson(MIDI_CUSTOM_BINDINGS_KEY, []);
            this.engine.setBindings(this._composedBindings());
            this.status = 'Built-in UC-33e map restored';
            this._syncUi();
        });
    }

    _setError(error) {
        this.busy = false;
        this.status = error?.message || String(error || 'MIDI operation failed');
        this._syncUi();
    }

    _persistSettings() {
        saveJson(MIDI_SETTINGS_KEY, this.settings);
    }

    async refreshPorts() {
        this.ports = await listTauriMidiPorts();
        this._fillPortSelect(els.midiInput, this.ports.inputs, this.settings.inputName, 'No MIDI input');
        this._fillPortSelect(els.midiOutput, this.ports.outputs, this.settings.outputName, 'No MIDI output');
        const preferredInput = findPreferredMidiPort(this.ports.inputs, UC33E_MIOXC_PROFILE.inputNamePattern);
        const preferredOutput = findPreferredMidiPort(this.ports.outputs, UC33E_MIOXC_PROFILE.outputNamePattern);
        if (!els.midiInput.value && preferredInput) els.midiInput.value = preferredInput.name;
        if (!els.midiOutput.value && preferredOutput) els.midiOutput.value = preferredOutput.name;
        this.settings.inputName = els.midiInput.value || '';
        this.settings.outputName = els.midiOutput.value || '';
        this._persistSettings();
        this.status = preferredInput && preferredOutput ? 'mioXC ready' : 'Connect the mioXC input and output';
        this._syncUi();
    }

    _fillPortSelect(select, ports, preferredName, emptyLabel) {
        if (!select) return;
        select.innerHTML = '';
        if (!ports.length) {
            const option = document.createElement('option');
            option.value = '';
            option.textContent = emptyLabel;
            select.appendChild(option);
            select.disabled = true;
            return;
        }
        select.disabled = false;
        for (const port of ports) {
            const option = document.createElement('option');
            option.value = port.name;
            option.textContent = port.name;
            select.appendChild(option);
        }
        const match = ports.find((port) => port.name === preferredName) ||
            findPreferredMidiPort(ports, UC33E_MIOXC_PROFILE.inputNamePattern) || ports[0];
        select.value = match?.name || '';
    }

    async connect(options = {}) {
        if (this.busy || this.connected) return;
        const inputName = els.midiInput?.value || this.settings.inputName;
        const outputName = els.midiOutput?.value || this.settings.outputName;
        if (!inputName || !outputName) throw new Error('Select both mioXC MIDI ports');
        this.busy = true;
        this.status = 'Connecting to mioXC';
        this._syncUi();
        try {
            const state = await connectTauriMidi(inputName, outputName);
            this.connected = Boolean(state?.connected);
            this.settings.inputName = inputName;
            this.settings.outputName = outputName;
            this._persistSettings();
            this.status = this.connected ? 'Connected' : 'Connection failed';
            this._startPolling();
            if (this.connected && this.settings.ensureProfile && this.sysexProfile) {
                await this.installProfile({ automatic: true });
            }
        } finally {
            this.busy = false;
            this._syncUi();
        }
        if (!options.automatic) this._syncUi();
    }

    async disconnect() {
        this.pollToken++;
        await disconnectTauriMidi();
        this.connected = false;
        this.captureMode = null;
        this.status = 'Disconnected';
        this._syncUi();
    }

    async destroy() {
        if (this.portWatchTimer) window.clearInterval(this.portWatchTimer);
        this.portWatchTimer = null;
        if (this.connected) await this.disconnect();
    }

    async _watchPorts() {
        if (this.busy || this.captureMode) return;
        try {
            const ports = await listTauriMidiPorts();
            const inputAvailable = ports.inputs.some((port) => port.name === this.settings.inputName);
            const outputAvailable = ports.outputs.some((port) => port.name === this.settings.outputName);
            if (this.connected && (!inputAvailable || !outputAvailable)) {
                await this.disconnect();
                this.status = 'mioXC disconnected — waiting for reconnection';
                this._syncUi();
                return;
            }
            if (!this.connected && inputAvailable && outputAvailable) {
                await this.refreshPorts();
                await this.connect({ automatic: true });
            }
        } catch (error) {
            if (this.connected) {
                this.status = error?.message || 'MIDI port refresh failed';
                this._syncUi();
            }
        }
    }

    _startPolling() {
        const token = ++this.pollToken;
        const poll = async () => {
            if (!this.connected || token !== this.pollToken) return;
            try {
                const events = await readTauriMidiEvents(256);
                this._handleEvents(events);
            } catch (error) {
                this.connected = false;
                this.status = error?.message || 'mioXC disconnected';
                this._syncUi();
                return;
            }
            window.setTimeout(poll, 16);
        };
        poll();
    }

    _handleEvents(events) {
        if (!Array.isArray(events) || !events.length) return;
        const last = events.at(-1);
        this.lastMessage = this._eventLabel(last);
        if (last.channel >= 1 && last.channel <= 4) this.activePage = last.channel;
        const mappingEvents = coalesceMidiEvents(events, this.engine.bindings);
        for (const event of mappingEvents) {
            if (this.learnArmed && this._learnFromEvent(event)) continue;
            this.engine.process(event);
        }
        this._syncUi();
    }

    _eventLabel(event) {
        if (!event) return 'No MIDI messages';
        if (event.kind === 'sysex') return `SysEx ${event.byteLength || 0} bytes`;
        const channel = event.channel ? `CH${event.channel}` : 'SYS';
        const number = event.number === null || event.number === undefined ? '' : ` ${event.number}`;
        const value = event.value === null || event.value === undefined ? '' : ` = ${event.value}`;
        return `${channel} ${event.kind}${number}${value}`;
    }

    _learnFromEvent(event) {
        if (!event || !['cc', 'noteOn'].includes(event.kind)) return false;
        if (event.kind === 'cc' && Number(event.value || 0) === 0 && Number(event.number || 0) >= 34) return false;
        const targetId = els.midiLearnTarget?.value;
        const target = this.app.midiTargetDescriptor(targetId);
        if (!target) return false;
        const binding = sanitizeMidiBinding({
            id: `learned-${Date.now()}`,
            channel: event.channel,
            kind: event.kind,
            number: event.number,
            target: targetId,
            mode: target.type === 'action' ? 'action' : 'continuous',
            pickup: target.type !== 'action'
        });
        const inputKey = this._bindingInputKey(binding);
        this.customBindings = this.customBindings.filter((item) => this._bindingInputKey(item) !== inputKey);
        this.customBindings.push(binding);
        saveJson(MIDI_CUSTOM_BINDINGS_KEY, this.customBindings);
        this.engine.setBindings(this._composedBindings());
        this.learnArmed = false;
        this.status = `Learned ${event.kind} CH${event.channel} ${event.number} → ${target.label}`;
        return true;
    }

    async startCapture(mode = 'capture') {
        if (!this.connected) throw new Error('Connect the mioXC before capturing SysEx');
        if (mode === 'verify' && !this.sysexProfile) throw new Error('Capture a profile before verification');
        await startTauriMidiSysexCapture();
        this.captureMode = mode;
        this.status = mode === 'verify'
            ? 'Press UC-33e MEMORY DUMP, then Finish Verify'
            : 'Press UC-33e MEMORY DUMP, then Finish Capture';
        this._syncUi();
    }

    async finishCapture() {
        if (!this.captureMode) return;
        const mode = this.captureMode;
        const dump = await finishTauriMidiSysexCapture();
        this.captureMode = null;
        if (dump?.overflow) throw new Error('SysEx capture exceeded the safety limit');
        if (!dump?.packetCount || !dump?.packets?.length) throw new Error('No complete SysEx packets were captured');
        if (mode === 'verify') {
            const matches = this.sysexProfile?.packets?.length === dump.packets.length &&
                this.sysexProfile.packets.every((packet, index) => packet === dump.packets[index]);
            this.status = matches
                ? `Profile verified: ${dump.packetCount} packets, ${dump.totalBytes} bytes`
                : 'Verification mismatch: the UC-33e dump differs from the stored profile';
        } else {
            this.sysexProfile = this._sanitizeStoredSysex({
                packets: dump.packets,
                totalBytes: dump.totalBytes,
                capturedAt: new Date().toISOString()
            });
            saveJson(MIDI_SYSEX_PROFILE_KEY, this.sysexProfile);
            this.status = `Profile captured: ${dump.packetCount} packets, ${dump.totalBytes} bytes`;
        }
        this._syncUi();
    }

    async installProfile(options = {}) {
        if (!this.connected) throw new Error('Connect the mioXC before restoring SysEx');
        const packets = this.sysexProfile?.packets?.length
            ? this.sysexProfile.packets
            : UC33E_MIOXC_PROFILE.sysexPackets;
        if (!packets?.length) throw new Error('Capture the canonical UC-33e profile before installing it');
        if (!options.automatic && !confirm('Install the ASCII VJ Remix profile? This overwrites all 33 UC-33e memories.')) return;
        this.busy = true;
        this.status = options.automatic ? 'Ensuring UC-33e profile' : 'Installing UC-33e profile';
        this._syncUi();
        try {
            const result = await sendTauriMidiSysex(packets, UC33E_MIOXC_PROFILE.packetDelayMs);
            this.status = `Sent ${result.packetCount} packets. Press UC preset 1 to activate.`;
        } finally {
            this.busy = false;
            this._syncUi();
        }
    }

    rearmSoftTakeover() {
        this.engine.rearmPickup();
        this.status = 'Soft takeover re-armed';
        this._syncUi();
    }

    appendPresetDigit(value) {
        if (!Number.isInteger(value) || value < 0 || value > 9) return;
        this.presetEntry = `${this.presetEntry}${value}`.slice(-3);
        this.status = `Preset slot ${this.presetEntry} — press Enter`;
        this._syncUi();
    }

    clearPresetEntry() {
        this.presetEntry = '';
        this.status = 'Preset entry cleared';
        this._syncUi();
    }

    consumePresetEntry() {
        const value = Number(this.presetEntry);
        this.presetEntry = '';
        return Number.isInteger(value) && value >= 1 && value <= 128 ? value : null;
    }

    _renderMappings() {
        if (!els.midiMappingList) return;
        const signature = JSON.stringify(this.customBindings);
        if (signature === this.mappingSignature) return;
        this.mappingSignature = signature;
        els.midiMappingList.innerHTML = '';
        if (!this.customBindings.length) {
            const empty = document.createElement('div');
            empty.className = 'midi-mapping-item';
            empty.textContent = 'Built-in 4-page UC-33e map active';
            els.midiMappingList.appendChild(empty);
            return;
        }
        for (const binding of this.customBindings) {
            const item = document.createElement('div');
            item.className = 'midi-mapping-item';
            const label = document.createElement('span');
            label.textContent = `CH${binding.channel} ${binding.kind} ${binding.number} → ${binding.target}`;
            const remove = document.createElement('button');
            remove.type = 'button';
            remove.textContent = 'Remove';
            remove.addEventListener('click', () => {
                this.customBindings = this.customBindings.filter((candidate) => candidate.id !== binding.id);
                saveJson(MIDI_CUSTOM_BINDINGS_KEY, this.customBindings);
                this.engine.setBindings(this._composedBindings());
                this._syncUi();
            });
            item.append(label, remove);
            els.midiMappingList.appendChild(item);
        }
    }

    _syncUi() {
        if (!els.midiPanel || !isTauriRuntime()) return;
        els.midiConnect.textContent = this.connected ? 'Disconnect' : 'Connect';
        els.midiConnect.setAttribute('aria-pressed', this.connected ? 'true' : 'false');
        els.midiConnect.disabled = this.busy;
        els.midiStatus.textContent = this.status;
        els.midiStatus.classList.toggle('connected', this.connected);
        els.midiPage.textContent = this.activePage ? `Page ${this.activePage} ${MIDI_PAGE_NAMES[this.activePage]}` : 'Page —';
        els.midiLastMessage.textContent = this.lastMessage || 'No MIDI messages';
        els.midiSoftTakeover.checked = Boolean(this.settings.softTakeover);
        els.midiEnsureProfile.checked = Boolean(this.settings.ensureProfile);
        els.midiCaptureProfile.textContent = this.captureMode === 'capture' ? 'Finish Capture' : 'Capture Profile';
        els.midiVerifyProfile.textContent = this.captureMode === 'verify' ? 'Finish Verify' : 'Verify';
        els.midiCaptureProfile.disabled = this.busy || !this.connected || this.captureMode === 'verify';
        els.midiVerifyProfile.disabled = this.busy || !this.connected || !this.sysexProfile || this.captureMode === 'capture';
        els.midiInstallProfile.disabled = this.busy || !this.connected || !this.sysexProfile;
        els.midiLearn.setAttribute('aria-pressed', this.learnArmed ? 'true' : 'false');
        els.midiLearn.textContent = this.learnArmed ? 'Cancel Learn' : 'Arm Learn';
        this._renderMappings();
    }
}

class RendererLabApp {
    constructor() {
        const hasStoredParams = localStorage.getItem(STORAGE_KEY) !== null;
        this.params = startupSafeParams(migrateStoredParams(parseStoredJson(STORAGE_KEY, DEFAULT_PARAMS)));
        this.videoPaused = false;
        this.paletteCycleTransport = createCycleTransport();
        this.sceneTransport = createCycleTransport();
        this.sceneResetId = 0;
        this.effectiveParams = null;
        this.audioReactive = { ...AUDIO_REACTIVE_DEFAULTS };
        this.audioReactiveInputs = new Map();
        this.audioInputDevices = [];
        this.audioInputDeviceSignature = '';
        this.audioReactiveFeatures = null;
        this.audioReactiveLastUi = 0;
        this.audioReactiveRevision = 0;
        this.audioReactiveRuntime = new AudioReactiveRuntime(this);
        this.midiRuntime = new MidiControllerRuntime(this);
        this._midiTargetDescriptors = null;
        this.userPresets = parseStoredJson(PRESET_KEY, []);
        const validPlaylistPresetIds = new Set([
            ...BUILTIN_PRESETS_DISPLAY,
            ...this.userPresets
        ].map((preset) => preset?.id).filter(Boolean));
        this.playlists = sanitizePresetPlaylists(
            parseStoredJson(PLAYLIST_KEY, { playlists: [] }),
            { validPresetIds: validPlaylistPresetIds }
        ).playlists;
        this.activePlaylistId = this.playlists[0]?.id || '';
        this.playlistDraft = null;
        this.playlistTimer = null;
        this.playlistPlayback = null;
        this.playlistPlaybackToken = 0;
        this.activePresetId = hasStoredParams ? null : DEFAULT_PRESET_ID;
        this.presetSearchQuery = '';
        this.transitionToken = 0;
        this.staticRuntime = new StaticRuntime(this);
        this.streamRuntime = new StreamRuntime(this);
        this.running = false;
        this.starting = false;
        this.startToken = 0;
        this.rebuildTimer = null;
        this.controlInputs = new Map();
        this.transitioning = false;
        this.transitionFadeCanvas = null;
        this.popout = null;
        this.popoutStage = null;
        this.popoutCanvas = null;
        this.popoutCtx = null;
        this.popoutVideo = null;
        this.popoutStream = null;
        this.popoutRaf = null;
        this.popoutRenderer = null;
        this.nativeOutputActive = false;
        this.nativeOutputCapabilities = {
            nativeCamera: false,
            nativeCameraExclusive: false,
            nativeCameraExclusiveFallback: false,
            nativeCameraPreviewBridge: false,
            nativeCameraMirrorFallback: false,
            mirror: false
        };
        this.nativeOutputLastSync = 0;
        this.nativeOutputSyncInFlight = false;
        this.nativeOutputPendingPayload = null;
        this.nativeOutputPendingMinInterval = 0;
        this.nativeOutputSyncTimer = null;
        this.nativeOutputMirrorRaf = null;
        this.nativeOutputMirrorBusy = false;
        this.nativeOutputMirrorCanvas = null;
        this.nativeOutputMirrorSendPending = false;
        this.nativeOutputMirrorLastSendStart = 0;
        this.nativeOutputMirrorSeq = 0;
        this.nativeOutputMirrorStats = this._newNativeOutputMirrorStats();
        this.nativeOutputCameraFallbackActive = false;
        this.nativeOutputExclusiveCameraActive = false;
        this.nativeOutputSharedCameraAttempted = false;
        this.nativeOutputSharedCameraActive = false;
        this.nativeOutputSharedCameraFailureReason = '';
        this.nativeOutputPreviewSource = null;
        this.nativeOutputCameraRestoreToken = 0;
        this.nativeOutputCameraRestorePending = false;
        this.nativeOutputCameraRestoreAttemptCount = 0;
        this.nativeOutputCameraRestoreOkCount = 0;
        this.nativeOutputCameraRestoreFailedCount = 0;
        this.nativeOutputPrewarmed = false;
        this.nativeOutputPrewarmPending = false;
        this.nativeOutputSyncAttemptCount = 0;
        this.nativeOutputSyncOkCount = 0;
        this.nativeOutputSyncFailedCount = 0;
        this.nativeOutputLastSyncElapsedMs = 0;
        this.nativeOutputTransition = null;
        this.nativeOutputTransitionArming = false;
        this.nativeOutputTransitionArmAttemptCount = 0;
        this.nativeOutputTransitionArmOkCount = 0;
        this.nativeOutputTransitionArmFailedCount = 0;
        this.screenshotBusy = false;
        this.copyBusy = false;
        this.screenshotStatusTimer = null;
        this.uiPerfSmokeActive = false;
        this.outputDisplay = parseStoredJson(OUTPUT_DISPLAY_KEY, 'auto');
        this.outputDisplays = [];
        this.meterTimer = null;
        this.localObjectUrl = null;
        this.customFile = null;
        this.customTauriFile = null;
        this.customFileHandle = null;
        this.customSourceMeta = parseStoredJson(CUSTOM_SOURCE_KEY, null);
        this.customSourceStatus = this.customSourceMeta?.provider === 'tauri' ? 'needs-access' : this.customSourceMeta ? 'missing' : 'empty';
        this.cameraDevices = [];
        this.cameraStream = null;
        this.cameraStreams = new Map();
        this.cameraCapabilities = new Map();
        this.cameraConstraintKey = null;
        this.cameraMixer = null;
        this.cameraStatus = navigator.mediaDevices?.getUserMedia ? 'needs-access' : 'unsupported';
        this.cameraError = '';
        this.wtfActive = false;
        this.wtfToken = 0;
        this.desktopUpdater = new DesktopUpdateController({
            checkForUpdate: checkTauriUpdate,
            installUpdate: installTauriUpdate,
            onStateChange: () => this._syncDesktopUpdateUi()
        });
        this.crashReportState = null;
        this.crashReportBusy = false;
        this.rendererDiagnostics = new RendererDiagnosticLog();
        this.reportedRendererFailureKeys = new Set();
        this.warmMediaElements = [];
        this.videoIo = new VideoIoController(this);
    }

    async init() {
        this._startWebViewKeepalive();
        await this._bindTauriSmokeEvents();
        this.desktopUpdater.setAvailable(await isTauriUpdaterAvailable());
        void this.desktopUpdater.checkOnLaunch();
        void this._initCrashReporter().catch(error => console.warn('[CrashReporter] Initialization failed:', error));
        if (isTauriRuntime()) {
            try {
                this.nativeOutputCapabilities = await getTauriNativeOutputCapabilities();
            } catch (error) {
                console.warn('[TauriOutput] Native output capabilities unavailable; using mirror fallback:', error);
                this.nativeOutputCapabilities = {
                    nativeCamera: false,
                    nativeCameraExclusive: false,
                    nativeCameraExclusiveFallback: false,
                    nativeCameraPreviewBridge: false,
                    nativeCameraMirrorFallback: false,
                    mirror: true
                };
            }
        }
        if (isTransportSource(this.params)) this.params = normalizeParams({ ...this.params, ...defaultStaticSourceParams() });
        await this.videoIo.init();
        await this._restoreCustomSource();
        if (els.takeScreenshot) els.takeScreenshot.hidden = !isTauriRuntime();
        this._buildControls();
        this._buildAudioReactiveControls();
        this._bindEvents();
        // Images/videos can render while devices are discovered. Camera startup
        // must retain the selected ID before opening its capture/mixer streams.
        const cameraDevicesReady = this._refreshCameraDevices();
        const devicesReady = Promise.allSettled([
            this.midiRuntime.init(), this._refreshOutputDisplays(),
            cameraDevicesReady, this._refreshAudioInputDevices()
        ]);
        this._renderSourceList();
        this._renderPresets();
        this._syncInputs();
        this._applyVisualState();
        this.updateMeters();
        this._startMeterTimer();
        this.setConnection('Disconnected');
        this._syncDesktopUpdateUi();
        if (isCameraParams(this.params)) await cameraDevicesReady;
        this._autoStart();
        void devicesReady.then(() => this._autoStartAudioReactive());
        this._warmBuiltInMedia();
        this.initializationComplete = true;
    }

    _startWebViewKeepalive() {
        if (!navigator.locks?.request) return;
        navigator.locks.request('asciline-remix-render-keepalive', { mode: 'shared' }, () => new Promise(() => {}))
            .catch((error) => console.info('[Renderer] WebView keepalive lock unavailable:', error));
    }

    async _initCrashReporter() {
        if (!isTauriRuntime()) return;
        setTauriCrashReportHandler((report) => {
            this._captureCrashReport(report).catch((error) => {
                console.warn('[CrashReporter] Capture failed:', error);
            });
        });
        window.addEventListener('error', (event) => {
            this._captureCrashReport({
                kind: 'frontend-error',
                surface: 'frontend',
                message: event.message || errorMessage(event.error),
                stack: errorStack(event.error),
                context: {
                    source: crashReportSourceLabel(event.filename),
                    lineno: event.lineno || 0,
                    colno: event.colno || 0,
                    ...errorCrashContext(event.error)
                }
            }).catch((error) => console.warn('[CrashReporter] Window error capture failed:', error));
        });
        window.addEventListener('unhandledrejection', (event) => {
            this._captureCrashReport({
                kind: 'unhandled-rejection',
                surface: 'frontend',
                message: errorMessage(event.reason),
                stack: errorStack(event.reason),
                context: errorCrashContext(event.reason)
            }).catch((error) => console.warn('[CrashReporter] Rejection capture failed:', error));
        });
        await this._refreshCrashReportState();
        if (this.crashReportState?.production
            && this.crashReportState?.preference === 'always'
            && this.crashReportState?.pendingCount > 0) {
            await this._sendCrashReports({ automatic: true });
        }
    }

    _crashReportContext() {
        const stats = this.staticRuntime?.getStats?.() || {};
        return {
            backend: this.params.backend,
            requestedBackend: this.params.backend,
            actualBackend: stats.backend || '',
            presetId: this.activePresetId || '',
            sourceMode: this.params.sourceMode,
            mediaType: this.params.mediaType,
            nativeOutputActive: this.nativeOutputActive
        };
    }

    async _captureCrashReport(report) {
        if (!isTauriRuntime()) return;
        const state = await captureTauriCrashReport({
            ...report,
            context: {
                ...this._crashReportContext(),
                ...(report.context || {})
            }
        });
        this._setCrashReportState(state);
        if (state?.production && state?.preference === 'always' && state?.pendingCount > 0) {
            await this._sendCrashReports({ automatic: true });
        }
    }

    _recordRendererDiagnostic(event = {}) {
        return this.rendererDiagnostics.record({
            sourceMode: this.params.sourceMode,
            mediaType: this.params.mediaType,
            presetId: event.presetId || this.activePresetId,
            atMs: performance.now(),
            ...event
        });
    }

    _queueRendererFailureReport(error, context = {}) {
        const stats = this.staticRuntime?.getStats?.() || {};
        const reportContext = {
            phase: context.phase || 'renderer',
            presetId: context.presetId || this.activePresetId,
            requestedBackend: context.requestedBackend || this.params.backend,
            actualBackend: context.actualBackend || stats.backend || '',
            fallbackBackend: context.fallbackBackend || '',
            recovered: Boolean(context.recovered),
            sourceMode: this.params.sourceMode,
            mediaType: this.params.mediaType
        };
        this._recordRendererDiagnostic({
            event: reportContext.recovered ? 'renderer-fallback' : 'renderer-failed',
            ...reportContext,
            errorName: error?.name,
            errorCode: error?.errorCode ?? error?.code,
            message: error?.message || error
        });

        const key = rendererFailureKey(error, reportContext);
        if (this.reportedRendererFailureKeys.has(key)) return;
        this.reportedRendererFailureKeys.add(key);
        if (this.reportedRendererFailureKeys.size > 16) {
            this.reportedRendererFailureKeys.delete(this.reportedRendererFailureKeys.values().next().value);
        }
        const report = rendererFailureReport(error, reportContext, this.rendererDiagnostics.snapshot());
        this._captureCrashReport(report).catch((captureError) => {
            console.warn('[CrashReporter] Renderer diagnostic capture failed:', captureError);
        });
    }

    async _refreshCrashReportState() {
        if (!isTauriRuntime()) return;
        try {
            this._setCrashReportState(await getTauriCrashReportState());
        } catch (error) {
            console.warn('[CrashReporter] State unavailable:', error);
        }
    }

    _setCrashReportState(state) {
        this.crashReportState = state || null;
        this._syncCrashReportUi();
    }

    _syncCrashReportUi() {
        const ui = crashReportUiState({
            tauri: isTauriRuntime(),
            state: this.crashReportState,
            busy: this.crashReportBusy
        });
        if (els.crashReportStatus) {
            els.crashReportStatus.hidden = ui.hidden;
            els.crashReportStatus.classList.toggle('pending', ui.pending);
            els.crashReportStatus.textContent = ui.label;
            els.crashReportStatus.title = ui.title;
        }
        if (els.crashReportPreference && this.crashReportState?.preference) {
            els.crashReportPreference.value = this.crashReportState.preference;
        }
        if (els.crashReportPreview && !els.crashReportDialog?.hidden) {
            els.crashReportPreview.value = crashReportPreview(this.crashReportState);
        }
        if (els.crashReportSend) {
            els.crashReportSend.disabled = ui.sendDisabled;
        }
        if (els.crashReportCreate) {
            els.crashReportCreate.disabled = this.crashReportBusy || !isTauriRuntime();
        }
        if (els.crashReportDiscard) {
            els.crashReportDiscard.disabled = ui.discardDisabled;
        }
    }

    _openCrashReportDialog() {
        if (!els.crashReportDialog) return;
        els.crashReportPreview.value = crashReportPreview(this.crashReportState);
        els.crashReportDialog.hidden = false;
        els.crashReportStatus?.setAttribute('aria-expanded', 'true');
        els.crashReportClose?.focus();
        this._syncCrashReportUi();
    }

    _closeCrashReportDialog() {
        if (!els.crashReportDialog || els.crashReportDialog.hidden) return;
        els.crashReportDialog.hidden = true;
        els.crashReportStatus?.setAttribute('aria-expanded', 'false');
        els.crashReportStatus?.focus();
    }

    _manualDiagnosticContext() {
        const rendererStats = this.staticRuntime?.getStats?.() || {};
        return {
            ...this._crashReportContext(),
            activePlaylistId: this.playlistPlayback?.playlistId || '',
            cameraStatus: this.cameraStatus,
            running: this.running,
            transitioning: this.transitioning,
            nativeOutputCapabilities: this.nativeOutputCapabilities,
            nativeOutputAdapter: getTauriOutputDiagnostics(),
            nativeOutputSync: {
                attempts: this.nativeOutputSyncAttemptCount,
                succeeded: this.nativeOutputSyncOkCount,
                failed: this.nativeOutputSyncFailedCount,
                lastElapsedMs: this.nativeOutputLastSyncElapsedMs,
                cameraFallbackActive: this.nativeOutputCameraFallbackActive,
                exclusiveCameraActive: this.nativeOutputExclusiveCameraActive,
                sharedCameraAttempted: this.nativeOutputSharedCameraAttempted,
                sharedCameraActive: this.nativeOutputSharedCameraActive,
                sharedCameraFailureReason: this.nativeOutputSharedCameraFailureReason,
                previewRestorePending: this.nativeOutputCameraRestorePending,
                previewRestoreAttempts: this.nativeOutputCameraRestoreAttemptCount,
                previewRestoreSucceeded: this.nativeOutputCameraRestoreOkCount,
                previewRestoreFailed: this.nativeOutputCameraRestoreFailedCount
            },
            nativeOutputPreview: this._nativeOutputPreviewDiagnostics(),
            nativeOutputMirror: this._nativeOutputMirrorDiagnostics(),
            renderer: {
                backend: rendererStats.backend || '',
                fps: Number(rendererStats.fps || 0),
                cols: Number(rendererStats.cols || this.params.cols || 0),
                rows: Number(rendererStats.rows || this.params.rows || 0)
            },
            rendererDiagnostics: this.rendererDiagnostics.snapshot()
        };
    }

    async _createDiagnosticReport() {
        if (!isTauriRuntime() || this.crashReportBusy) return;
        let shouldSendAutomatically = false;
        this.crashReportBusy = true;
        if (els.crashReportCreateStatus) els.crashReportCreateStatus.textContent = 'Capturing…';
        this._syncCrashReportUi();
        try {
            const note = String(els.crashReportNote?.value || '').trim().slice(0, 500);
            await this._captureCrashReport({
                kind: 'manual-diagnostic',
                surface: 'manual',
                message: note || 'Manual diagnostic snapshot',
                stack: '',
                context: this._manualDiagnosticContext()
            });
            shouldSendAutomatically = Boolean(
                this.crashReportState?.production
                && this.crashReportState?.preference === 'always'
                && this.crashReportState?.pendingCount > 0
            );
            if (els.crashReportNote) els.crashReportNote.value = '';
            if (els.crashReportCreateStatus) els.crashReportCreateStatus.textContent = 'Current state captured';
        } catch (error) {
            console.warn('[CrashReporter] Manual capture failed:', error);
            if (els.crashReportCreateStatus) els.crashReportCreateStatus.textContent = 'Capture failed';
        } finally {
            this.crashReportBusy = false;
            this._syncCrashReportUi();
        }
        if (shouldSendAutomatically) await this._sendCrashReports({ automatic: true });
    }

    async _setCrashReportPreference(value) {
        if (!isTauriRuntime()) return;
        try {
            this._setCrashReportState(await setTauriCrashReportPreference(value));
            if (value === 'always'
                && this.crashReportState?.production
                && this.crashReportState?.pendingCount > 0) {
                await this._sendCrashReports({ automatic: true });
            }
        } catch (error) {
            console.warn('[CrashReporter] Preference update failed:', error);
        }
    }

    async _sendCrashReports(options = {}) {
        if (!isTauriRuntime() || this.crashReportBusy) return;
        if (!this.crashReportState?.production) return;
        if (this.crashReportState?.preference === 'off') return;
        this.crashReportBusy = true;
        this._syncCrashReportUi();
        try {
            const state = await submitTauriCrashReports();
            this._setCrashReportState(state);
            if (!options.automatic && state?.lastResult?.failed > 0) {
                alert('Diagnostic report submission failed. The report remains queued.');
            }
        } catch (error) {
            console.warn('[CrashReporter] Submission failed:', error);
            if (!options.automatic) alert('Diagnostic report submission failed. The report remains queued.');
        } finally {
            this.crashReportBusy = false;
            this._syncCrashReportUi();
        }
    }

    async _discardCrashReports() {
        if (!isTauriRuntime() || this.crashReportBusy) return;
        this.crashReportBusy = true;
        this._syncCrashReportUi();
        try {
            this._setCrashReportState(await discardTauriCrashReports());
            this._closeCrashReportDialog();
        } catch (error) {
            console.warn('[CrashReporter] Discard failed:', error);
        } finally {
            this.crashReportBusy = false;
            this._syncCrashReportUi();
        }
    }

    async _refreshOutputDisplays() {
        if (!els.outputDisplay) return;

        let displays = [];
        if (isTauriRuntime()) {
            try {
                displays = await listTauriOutputDisplays();
            } catch (error) {
                console.info('[TauriOutput] Display list unavailable:', error);
            }
        }

        this.outputDisplays = Array.isArray(displays) ? displays : [];
        const previousValue = this.outputDisplay || 'auto';
        const options = [
            {
                value: 'auto',
                label: this.outputDisplays.length > 1 ? 'Auto external' : 'Auto'
            },
            ...this.outputDisplays.map((display) => ({
                value: display.id,
                label: display.label || `Display ${display.index + 1}`
            }))
        ];

        els.outputDisplay.innerHTML = '';
        for (const option of options) {
            const element = document.createElement('option');
            element.value = option.value;
            element.textContent = option.label;
            els.outputDisplay.appendChild(element);
        }

        this.outputDisplay = options.some((option) => option.value === previousValue)
            ? previousValue
            : 'auto';
        els.outputDisplay.value = this.outputDisplay;
        els.outputDisplay.disabled = options.length <= 1 && !('getScreenDetails' in window);
        els.outputDisplay.closest('.output-display-field')?.classList.toggle('is-disabled', els.outputDisplay.disabled);
    }

    async _restoreCustomSource() {
        if (this.customSourceMeta?.provider === 'tauri') {
            this.customSourceStatus = 'needs-access';
            return;
        }

        const handle = await loadCustomFileHandle();
        if (!handle) return;

        this.customFileHandle = handle;
        const permission = typeof handle.queryPermission === 'function'
            ? await handle.queryPermission({ mode: 'read' }).catch(() => 'prompt')
            : 'granted';
        if (permission === 'granted') {
            await this._loadCustomFileFromHandle(handle);
        } else {
            this.customSourceStatus = permission === 'prompt' ? 'needs-access' : 'missing';
        }
    }

    async _loadCustomFileFromHandle(handle) {
        try {
            const file = await handle.getFile();
            this.customFileHandle = handle;
            this.customTauriFile = null;
            this._setCustomFile(file);
            return true;
        } catch (error) {
            console.warn('[Source] Custom file handle is not readable:', error);
            this.customFile = null;
            this.customTauriFile = null;
            this.customSourceStatus = 'missing';
            this._clearLocalObjectUrl();
            return false;
        }
    }

    _setCustomFile(file) {
        this.customTauriFile = null;
        this.customFile = file;
        this.customSourceMeta = customSourceMetaFromFile(file);
        this.customSourceStatus = 'present';
        saveJson(CUSTOM_SOURCE_KEY, this.customSourceMeta);
        this._renderSourceList();
    }

    _setCustomTauriFile(file) {
        this.customFile = null;
        this.customFileHandle = null;
        this.customTauriFile = file;
        this.customSourceMeta = customSourceMetaFromTauriFile(file);
        this.customSourceStatus = 'present';
        this._clearLocalObjectUrl();
        saveJson(CUSTOM_SOURCE_KEY, this.customSourceMeta);
        this._renderSourceList();
    }

    async _refreshCameraDevices(options = {}) {
        if (!navigator.mediaDevices?.enumerateDevices) {
            this.cameraDevices = [];
            this.cameraStatus = 'unsupported';
            this.cameraError = 'Camera unsupported';
            this._syncCameraDeviceOptions();
            if (options.render !== false) this._renderSourceList();
            return;
        }

        try {
            const devices = await navigator.mediaDevices.enumerateDevices();
            this.cameraDevices = devices.filter((device) => device.kind === 'videoinput');
            if (this.cameraStream && this._cameraStreamActive()) this.cameraStatus = 'ready';
            else if (this.cameraDevices.length === 0 && this.cameraStatus !== 'needs-access') this.cameraStatus = 'missing';
            this.cameraError = '';
        } catch (error) {
            const status = cameraErrorStatus(error);
            this.cameraDevices = [];
            this.cameraStatus = status.status;
            this.cameraError = status.message;
        }

        this._syncCameraDeviceOptions();
        if (options.render !== false) this._renderSourceList();
    }

    async _refreshAudioInputDevices(options = {}) {
        if (!navigator.mediaDevices?.enumerateDevices) {
            this.audioInputDevices = [];
            this.audioInputDeviceSignature = '';
            this._syncAudioInputOptions();
            return;
        }

        const previousSignature = this.audioInputDeviceSignature;
        const previousSelected = this.audioReactive.inputDeviceId || '';
        try {
            const devices = await navigator.mediaDevices.enumerateDevices();
            this.audioInputDevices = devices.filter((device) => device.kind === 'audioinput');
        } catch (error) {
            console.warn('[AudioReactive] Audio input device refresh failed:', error);
            this.audioInputDevices = [];
        }

        this.audioInputDeviceSignature = this.audioInputDevices
            .map((device) => `${device.deviceId || ''}:${device.groupId || ''}`)
            .join('|');
        this._syncAudioInputOptions();

        const deviceSetChanged = Boolean(previousSignature) &&
            this.audioInputDeviceSignature !== previousSignature;
        const selectedChanged = (this.audioReactive.inputDeviceId || '') !== previousSelected;
        if (
            options.restart === true &&
            (deviceSetChanged || selectedChanged) &&
            this.audioReactive.source === 'input' &&
            (this.audioReactive.enabled || this.audioReactiveRuntime.active)
        ) {
            this.audioReactive.enabled = true;
            this.audioReactiveRuntime.status = 'Audio input changed';
            this._syncAudioReactiveUi(true);
            this._restartAudioReactive().catch((error) => console.warn('[AudioReactive] Device-change restart failed:', error));
        }
    }

    _audioInputOptions() {
        const concrete = this.audioInputDevices.filter((device) =>
            device.deviceId &&
            device.deviceId !== 'default' &&
            device.deviceId !== 'communications'
        );
        const devices = concrete.length ? concrete : this.audioInputDevices;
        return devices.map((device, index) => [
            device.deviceId,
            device.label || `Input ${index + 1}`
        ]);
    }

    _syncAudioInputOptions() {
        const input = els.audioReactiveInput;
        if (!input) return;

        const options = this._audioInputOptions();
        const selectedExists = options.some(([value]) => value === this.audioReactive.inputDeviceId);
        if (options.length && !selectedExists) {
            this.audioReactive.inputDeviceId = String(options[0][0] || '');
        }

        input.innerHTML = '';
        if (!options.length) {
            const option = document.createElement('option');
            option.value = '';
            option.textContent = 'System input';
            input.appendChild(option);
            this.audioReactive.inputDeviceId = '';
        } else {
            for (const [value, label] of options) {
                const option = document.createElement('option');
                option.value = value;
                option.textContent = label;
                input.appendChild(option);
            }
        }
        input.value = this.audioReactive.inputDeviceId || '';
        input.closest('.field')?.toggleAttribute('hidden', this.audioReactive.source !== 'input');
    }

    _audioInputDeviceLabel(deviceId = this.audioReactive.inputDeviceId) {
        if (!deviceId) return this.audioInputDevices[0]?.label || 'Mic / input';
        const index = this.audioInputDevices.findIndex((device) => device.deviceId === deviceId);
        if (index >= 0) return this.audioInputDevices[index].label || `Input ${index + 1}`;
        return 'Selected input';
    }

    _audioInputStreamLabel(stream) {
        const track = stream?.getAudioTracks?.()[0] || null;
        const settings = track?.getSettings?.() || {};
        if (settings.deviceId) this.audioReactive.inputDeviceId = settings.deviceId;
        this._refreshAudioInputDevices({ render: false }).catch((error) => console.warn('[AudioReactive] Input label refresh failed:', error));
        return track?.label || this._audioInputDeviceLabel(settings.deviceId || this.audioReactive.inputDeviceId);
    }

    _syncCameraDeviceOptions() {
        const legacyEntry = this.controlInputs.get('cameraDeviceId');
        const listEntry = this.controlInputs.get('cameraSelectedDeviceIds');
        if (!legacyEntry && !listEntry) return;

        let selected = normalizeStringArray(this.params.cameraSelectedDeviceIds);
        const legacySelected = this.params.cameraDeviceId || '';
        if (!selected.length && legacySelected) selected = [legacySelected];
        const options = this.cameraDevices.map((device, index) => [
            device.deviceId,
            device.label || `Camera ${index + 1}`
        ]);
        if (isCameraParams(this.params) && !selected.length && options.length) {
            const defaultDeviceId = String(options[0][0] || '');
            if (defaultDeviceId) {
                selected = [defaultDeviceId];
                this.params.cameraSelectedDeviceIds = selected;
                this.params.cameraDeviceId = defaultDeviceId;
                this.params.sourceName = cameraSourceName(this.params);
            }
        }
        const selectedSet = new Set(selected);
        for (const id of selected) {
            if (id && !options.some(([value]) => value === id)) options.push([id, 'Selected camera']);
        }
        if (legacySelected && !options.some(([value]) => value === legacySelected)) {
            options.push([legacySelected, 'Selected camera']);
        }

        if (legacyEntry) {
            const input = legacyEntry.input;
            input.innerHTML = '';
            for (const [value, label] of options) {
                const option = document.createElement('option');
                option.value = value;
                option.textContent = label;
                input.appendChild(option);
            }
            input.value = legacySelected;
            this._syncControlValue('cameraDeviceId');
        }

        if (listEntry) {
            const input = listEntry.input;
            const disabled = listEntry.row.classList.contains('control-hidden');
            input.innerHTML = '';
            input.setAttribute('role', 'group');
            input.setAttribute('aria-label', 'Camera devices');

            if (!options.length) {
                const empty = document.createElement('div');
                empty.className = 'camera-device-empty';
                empty.textContent = 'No cameras';
                input.appendChild(empty);
                this._syncControlValue('cameraSelectedDeviceIds');
                return;
            }

            for (const [value, label] of options) {
                const item = document.createElement('label');
                item.className = 'camera-device-item';

                const checkbox = document.createElement('input');
                checkbox.type = 'checkbox';
                checkbox.value = value;
                checkbox.checked = selected.length ? selectedSet.has(value) : options[0][0] === value;
                checkbox.disabled = disabled;

                const name = document.createElement('span');
                name.textContent = label;

                item.append(checkbox, name);
                input.appendChild(item);
            }
            this._syncControlValue('cameraSelectedDeviceIds');
        }
    }

    _cameraDeviceLabel(deviceId = this.params.cameraDeviceId) {
        if (!deviceId) return this.cameraDevices[0]?.label || 'Camera 1';
        const index = this.cameraDevices.findIndex((device) => device.deviceId === deviceId);
        if (index >= 0) return this.cameraDevices[index].label || `Camera ${index + 1}`;
        return 'Selected camera';
    }

    _cameraSelectionLabel(params = this.params) {
        const selected = normalizeStringArray(params.cameraSelectedDeviceIds);
        if (!selected.length) return this.cameraDevices.length ? '1 cam' : 'No cams';
        if (selected.length === 1) return '1 cam';
        return `${selected.length} cams`;
    }

    _cameraFacingModeApplies(params = this.params) {
        if (!isCameraParams(params)) return false;
        const explicitSelection = normalizeStringArray(params.cameraSelectedDeviceIds).length > 0 ||
            Boolean(String(params.cameraDeviceId || '').trim());
        if (explicitSelection) return false;

        const capabilities = this.cameraCapabilities.get('');
        if (!capabilities) return true;
        const facingModes = normalizeStringArray(capabilities.facingMode);
        return facingModes.length > 1;
    }

    _firstCameraStream() {
        for (const stream of this.cameraStreams.values()) {
            if (stream?.getVideoTracks?.().some((track) => track.readyState === 'live')) return stream;
        }
        return null;
    }

    _cameraStreamActive() {
        return Boolean(this._firstCameraStream());
    }

    _stopCameraStream(options = {}) {
        const { render = true } = options;
        const streams = new Set(this.cameraStreams.values());
        if (this.cameraStream) streams.add(this.cameraStream);
        const hadCamera = streams.size > 0 || this.cameraMixer;

        this.cameraMixer?.destroy?.();
        this.cameraMixer = null;
        streams.forEach((stream) => stream.getTracks?.().forEach((track) => track.stop()));
        this.cameraStreams.clear();
        this.cameraCapabilities.clear();
        this.cameraStream = null;
        this.cameraConstraintKey = null;
        if (hadCamera && (this.cameraStatus === 'ready' || this.cameraStatus === 'requesting')) this.cameraStatus = 'needs-access';
        if (hadCamera && render) this._renderSourceList();
    }

    _cameraSpecsFromStreams(params = this.params) {
        return selectedCameraDeviceIds(params).map((requestedId, index) => {
            const stream = this.cameraStreams.get(requestedId);
            if (!stream?.getVideoTracks?.().some((track) => track.readyState === 'live')) return null;
            const track = stream.getVideoTracks()[0];
            const settings = track?.getSettings?.() || {};
            const id = requestedId || settings.deviceId || `default-${index}`;
            const label = requestedId
                ? this._cameraDeviceLabel(requestedId)
                : this._cameraDeviceLabel(settings.deviceId || '');
            return { id, label, stream };
        }).filter(Boolean);
    }

    _watchCameraStream(streamKey, stream) {
        stream.getVideoTracks?.().forEach((track) => {
            track.addEventListener('ended', () => {
                if (this.cameraStreams.get(streamKey) === stream) this.cameraStreams.delete(streamKey);
                this.cameraCapabilities.delete(streamKey);
                if (this.cameraStream === stream) this.cameraStream = this._firstCameraStream();
                if (this._cameraStreamActive()) {
                    this.cameraStatus = 'ready';
                    this.cameraError = '';
                    this.cameraMixer?.configure(this._cameraSpecsFromStreams(this.params), this.params)
                        .catch((error) => console.warn('[Camera] Mixer reconfigure failed:', error));
                } else {
                    this.cameraMixer?.destroy?.();
                    this.cameraMixer = null;
                    this.cameraConstraintKey = null;
                    this.cameraStatus = 'missing';
                    this.cameraError = 'Camera disconnected';
                }
                this._updateControlVisibility();
                this._renderSourceList();
            }, { once: true });
        });
    }

    async _ensureCameraMixer(params = this.params) {
        if (!navigator.mediaDevices?.getUserMedia) {
            this.cameraStatus = 'unsupported';
            this.cameraError = 'Camera unsupported';
            this._renderSourceList();
            throw new Error(this.cameraError);
        }

        const key = cameraConstraintKey(params);
        if (this._cameraStreamActive() && this.cameraMixer && this.cameraConstraintKey === key) {
            await this.cameraMixer.configure(this._cameraSpecsFromStreams(params), params);
            this.cameraStream = this._firstCameraStream();
            this.cameraStatus = 'ready';
            this.cameraError = '';
            this._renderSourceList();
            return this.cameraMixer;
        }

        this._stopCameraStream({ render: false });
        this.cameraStatus = 'requesting';
        this.cameraError = '';
        this._renderSourceList();
        this.setConnection('Requesting camera');

        try {
            await requestNativeCapturePermission('camera');
        } catch (error) {
            const status = cameraErrorStatus(error);
            this._stopCameraStream({ render: false });
            this.cameraStatus = status.status;
            this.cameraError = status.message;
            this._renderSourceList();
            throw new Error(status.message);
        }

        const requestedIds = selectedCameraDeviceIds(params);
        const opened = [];
        let firstError = null;

        for (const requestedId of requestedIds) {
            try {
                let stream;
                try {
                    stream = await getUserMediaWithTauriRecovery('camera', cameraConstraintsFromParams(params, requestedId));
                } catch (error) {
                    if (isPermissionOrMissingDeviceError(error)) throw error;
                    console.warn('[Camera] Preferred constraints failed; retrying simple camera capture:', requestedId || 'default', error);
                    stream = await getUserMediaWithTauriRecovery('camera', simpleCameraConstraints(requestedId));
                }
                this.cameraStreams.set(requestedId, stream);
                const track = stream.getVideoTracks?.()[0] || null;
                this.cameraCapabilities.set(requestedId, track?.getCapabilities?.() || {});
                this._watchCameraStream(requestedId, stream);
                opened.push({ requestedId, stream });
            } catch (error) {
                firstError ||= error;
                console.warn('[Camera] Device request failed:', requestedId || 'default', error);
            }
        }

        try {
            if (!opened.length) throw firstError || new Error('No camera stream opened');

            this.cameraStream = this._firstCameraStream();
            this.cameraConstraintKey = key;
            this.cameraStatus = 'ready';
            await this._refreshCameraDevices({ render: false });
            this.cameraError = opened.length < requestedIds.length ? `${opened.length} of ${requestedIds.length} cameras active` : '';
            this.cameraMixer = new CameraMixer();
            await this.cameraMixer.configure(this._cameraSpecsFromStreams(params), params);
            this._updateControlVisibility();
            this._renderSourceList();
            return this.cameraMixer;
        } catch (error) {
            const status = cameraErrorStatus(error);
            this._stopCameraStream({ render: false });
            this.cameraStatus = status.status;
            this.cameraError = status.message;
            this._renderSourceList();
            throw new Error(status.message);
        }
    }

    _canUseTauriRawVideoSource(params) {
        if (!isTauriRuntime() || params.mediaType !== 'video') return false;
        return Boolean(this._tauriRawVideoFile(params));
    }

    _tauriRawVideoFile(params) {
        return nativeVideoFallbackSource(params, this.youtube?.owns(params.mediaUrl) ? this.youtube.file : this.customTauriFile);
    }

    _shouldUseTauriRawVideoSource(params) {
        if (!isTauriRuntime()) return false;
        const file = this._tauriRawVideoFile(params);
        if (file && this.youtube?.owns(params.mediaUrl)) {
            const video = document.createElement('video');
            if (!video.canPlayType('video/mp4; codecs="avc1.42E01E, mp4a.40.2"')) return true;
        }
        return Boolean(file && isMkvName(file.name || params.mediaUrl));
    }

    async _loadTauriRawVideoSource(params, options) {
        const file = this._tauriRawVideoFile(params);
        if (!file) throw new Error('Native video source is unavailable');
        const source = new TauriRawVideoSource(file, params, { ...options, queueAudio: this.youtube?.owns(params.mediaUrl) });
        return source.start();
    }

    _shouldUseNativeOutputCameraPreview(params = this.params) {
        return Boolean(
            isTauriRuntime()
            && isCameraParams(params)
            && this.nativeOutputActive
            && this.nativeOutputExclusiveCameraActive
            && this.nativeOutputCapabilities?.nativeCameraPreviewBridge
        );
    }

    async _loadNativeOutputCameraPreview(params) {
        const source = new NativeOutputCameraPreviewSource(params);
        this.nativeOutputPreviewSource = source;
        try {
            const started = await source.start();
            this.cameraStatus = 'ready';
            this.cameraError = '';
            this._renderSourceList();
            return started;
        } catch (error) {
            this.cameraStatus = 'error';
            this.cameraError = error?.message || 'Native camera preview unavailable';
            this._renderSourceList();
            throw error;
        }
    }

    async loadStaticSource(params, options = {}) {
        if (isTransportSource(params)) { this._stopCameraStream(); return new LiveVideoSource(this.videoIo); }
        if (isCameraParams(params)) {
            if (this._shouldUseNativeOutputCameraPreview(params)) {
                return this._loadNativeOutputCameraPreview(params);
            }
            const mixer = await this._ensureCameraMixer(params);
            return loadMediaSource(CAMERA_MIX_MEDIA_URL, {
                type: 'camera-mix',
                stream: mixer.getSourceStream(),
                stopTracks: false,
                readyTimeoutMs: options.readyTimeoutMs
            });
        }

        this._stopCameraStream();
        if (this._shouldUseTauriRawVideoSource(params)) {
            return this._loadTauriRawVideoSource(params, options);
        }
        try {
            return await loadMediaSource(params.mediaUrl, {
                type: forcedMediaType(params),
                loop: params.loop,
                anonymous: this.youtube?.owns(params.mediaUrl),
                muted: params.muted
            });
        } catch (error) {
            if (!this._canUseTauriRawVideoSource(params)) throw error;
            console.warn('[Source] Platform video decoder failed; retrying with bundled FFmpeg:', error);
            return this._loadTauriRawVideoSource(params, options);
        }
    }

    _cameraSourceEntry() {
        const streams = [...this.cameraStreams.values()];
        const activeTracks = streams.flatMap((stream) => stream.getVideoTracks?.() || [])
            .filter((track) => track.readyState === 'live');
        const firstSettings = activeTracks[0]?.getSettings?.() || {};
        const selectedCount = selectedCameraCount(this.params);
        const detailParts = [selectedCount > 1 ? 'Local camera mix' : 'Local camera'];
        if (this.cameraStatus === 'ready' && activeTracks.length > 1) {
            detailParts.push(`${activeTracks.length} cameras`);
            detailParts.push(this.params.cameraLayout);
        } else if (this.cameraStatus === 'ready' && firstSettings.width && firstSettings.height) {
            detailParts.push(`${firstSettings.width}x${firstSettings.height}`);
        } else if (this.cameraDevices.length > 1) {
            detailParts.push(`${this.cameraDevices.length} devices`);
        } else {
            const label = this._cameraSelectionLabel(this.params);
            if (label && label !== 'Default') detailParts.push(label);
        }
        if (this.cameraError) detailParts.push(this.cameraError);

        const statusMap = {
            ready: ['Ready', 'ready'],
            requesting: ['Requesting', 'requesting'],
            denied: ['Denied', 'missing'],
            missing: ['No camera', 'missing'],
            unsupported: ['Unsupported', 'missing'],
            error: ['Error', 'missing'],
            'needs-access': ['Allow', 'needs-access']
        };
        const [status, statusType] = statusMap[this.cameraStatus] || statusMap['needs-access'];
        return {
            id: CAMERA_SOURCE_ID,
            name: cameraSourceName(this.params),
            detail: detailParts.join(' · '),
            status,
            statusType
        };
    }

    _sourceEntries() {
        const builtIns = SOURCE_PRESETS.map((preset) => ({
            id: preset.id,
            name: preset.name,
            detail: preset.mediaType === 'video' ? 'Built-in video' : 'Built-in image',
            status: 'Ready',
            statusType: 'ready'
        }));
        const cameraEntry = this._cameraSourceEntry();
        builtIns.push(...this.videoIo.entries());

        if (!this.customSourceMeta && !this.customFile && !this.customTauriFile) return [...builtIns, cameraEntry];

        const meta = this.customSourceMeta || (this.customTauriFile ? customSourceMetaFromTauriFile(this.customTauriFile) : customSourceMetaFromFile(this.customFile));
        const status = this.customSourceStatus === 'present' ? 'Present' :
            this.customSourceStatus === 'needs-access' ? 'Needs access' :
            'Missing';
        const sourceKind = meta.provider === 'tauri' ? 'Desktop file' : meta.mediaType === 'image' ? 'Custom image' : 'Custom video';
        const detailParts = [sourceKind, fileSizeLabel(meta.size)].filter(Boolean);
        return [
            ...builtIns,
            cameraEntry,
            {
                id: CUSTOM_SOURCE_ID,
                name: meta.name || 'Custom file',
                detail: detailParts.join(' · '),
                status,
                statusType: this.customSourceStatus
            }
        ];
    }

    _activeSourceId() {
        if (this.youtube?.owns(this.params.mediaUrl)) return 'youtube';
        if (isTransportSource(this.params)) return `video-io:${this.params.mediaType}`;
        if (isCameraParams(this.params)) return CAMERA_SOURCE_ID;
        const matched = findSourcePreset(this.params.mediaUrl, this.params.mediaType);
        if (matched) return matched.id;
        if (isCustomRuntimeMediaUrl(this.params.mediaUrl) && (this.customFile || this.customTauriFile || this.customSourceMeta)) return CUSTOM_SOURCE_ID;
        return SOURCE_PRESETS[0]?.id || '';
    }

    _renderSourceList() {
        els.sourceList.innerHTML = '';
        const activeId = this._activeSourceId();
        for (const entry of this._sourceEntries()) {
            const item = document.createElement('button');
            item.type = 'button';
            item.className = 'source-option';
            item.dataset.sourceId = entry.id;
            item.setAttribute('role', 'option');
            item.setAttribute('aria-selected', entry.id === activeId ? 'true' : 'false');
            if (entry.id === activeId) item.classList.add('active');
            if (entry.statusType) item.classList.add(`source-${entry.statusType}`);

            const copy = document.createElement('span');
            copy.className = 'source-option-copy';

            const name = document.createElement('span');
            name.className = 'source-option-name';
            name.textContent = entry.name;

            const detail = document.createElement('span');
            detail.className = 'source-option-detail';
            detail.textContent = entry.detail;

            const status = document.createElement('span');
            status.className = 'source-option-status';
            status.textContent = entry.status;

            copy.append(name, detail);
            item.append(copy, status);
            item.addEventListener('click', () => {
                this._selectSource(entry.id).catch((error) => {
                    console.warn('[Source] Selection failed:', error);
                    this.setConnection(error?.message || 'Source failed');
                });
            });
            els.sourceList.appendChild(item);
        }
    }

    _buildControls() {
        els.controls.innerHTML = '';
        if (els.cameraControlsSlot) els.cameraControlsSlot.innerHTML = '';
        for (const group of CONTROL_GROUPS) {
            const section = document.createElement('section');
            section.className = 'control-group';
            section.dataset.group = group.title;
            const heading = document.createElement('h2');
            heading.textContent = group.title;
            section.appendChild(heading);
            for (const config of group.controls) {
                const row = document.createElement('div');
                row.className = 'control-row';
                row.dataset.controlKey = config.key;
                row.dataset.controlType = config.type;
                const label = document.createElement('label');
                label.className = 'control-label';
                label.htmlFor = `control-${config.key}`;
                const labelText = document.createElement('span');
                labelText.textContent = config.label;
                label.appendChild(labelText);
                if (config.description) {
                    const description = document.createElement('small');
                    description.id = `description-${config.key}`;
                    description.textContent = config.description;
                    label.appendChild(description);
                }
                const input = this._makeControl(config);
                if (config.description) input.setAttribute('aria-describedby', `description-${config.key}`);
                const value = document.createElement('output');
                value.className = 'control-value';
                value.id = `value-${config.key}`;
                if (config.type === 'select') value.hidden = true;
                row.append(label, input, value);
                section.appendChild(row);
                this.controlInputs.set(config.key, { input, value, config, row, section });
            }
            if (group.title === 'Space / Motion') {
                const trigger = document.createElement('button');
                trigger.id = 'touch-trigger';
                trigger.type = 'button';
                trigger.textContent = 'Trigger at center';
                this.touchTrigger = trigger;
                this.controlInputs.get('touchOrbit').row.after(trigger);
                bindTouch(this, els.gpuStage, trigger);
                const reset = document.createElement('button');
                reset.type = 'button'; reset.textContent = 'Reset scene / trails';
                reset.addEventListener('click', () => this._resetScene());
                section.appendChild(reset);
            }
            if (group.title === 'Fractal Accents') {
                const next = document.createElement('button');
                next.type = 'button'; next.textContent = 'Another variation';
                next.id = 'accent-next-variation';
                next.addEventListener('click', () => this._nextAccentVariation());
                section.appendChild(next);
            }
            const target = group.title === 'Camera' && els.cameraControlsSlot
                ? els.cameraControlsSlot
                : els.controls;
            target.appendChild(section);
        }
    }

    _nextAccentVariation() {
        this.params.accentVariation = (this.params.accentVariation + 1) % FRACTAL_VARIATIONS.length;
        this._syncInputValues(['accentVariation']);
        this._paramChanged('accentVariation');
        return true;
    }

    _resetScene() {
        this.sceneTransport.touch = this.sceneTransport.view = null;
        Object.assign(this.sceneTransport, createCycleTransport(this.running && !this.params.sceneFreeze ? this.params.sceneSpeed : 0));
        this.params.sceneOffset = 0;
        this.sceneResetId++;
        for (const renderer of [this.staticRuntime?.renderer, this.popoutRenderer]) {
            if (renderer) renderer.spatialState = renderer instanceof CanvasStaticRenderer ? null : {};
        }
        this._syncInputValues(['sceneOffset']);
        this._persist();
        this._applyEffectiveRendererParams(this.renderParams());
        return true;
    }

    _buildAudioReactiveControls() {
        if (!els.audioReactiveControls || !els.audioReactiveSource || !els.audioReactivePreset) return;
        els.audioReactiveControls.innerHTML = '';
        els.audioReactiveSource.innerHTML = '';
        els.audioReactivePreset.innerHTML = '';
        const customOption = document.createElement('option');
        customOption.value = '__custom';
        customOption.textContent = 'Custom';
        customOption.disabled = true;
        customOption.hidden = true;
        els.audioReactivePreset.appendChild(customOption);
        this.audioReactiveInputs.clear();

        for (const [value, label] of AUDIO_REACTIVE_SOURCE_OPTIONS) {
            const option = document.createElement('option');
            option.value = value;
            option.textContent = label;
            els.audioReactiveSource.appendChild(option);
        }
        for (const preset of AUDIO_REACTIVE_PRESETS) {
            const option = document.createElement('option');
            option.value = preset.id;
            option.textContent = preset.name;
            els.audioReactivePreset.appendChild(option);
        }

        for (const config of AUDIO_REACTIVE_CONTROLS) {
            const row = document.createElement('label');
            row.className = 'audio-control-row';
            row.htmlFor = `audio-reactive-${config.key}`;

            const name = document.createElement('span');
            name.textContent = config.label;

            const input = document.createElement('input');
            input.id = `audio-reactive-${config.key}`;
            input.type = 'range';
            input.min = config.min;
            input.max = config.max;
            input.step = config.step;
            input.value = String(this.audioReactive[config.key]);

            const output = document.createElement('output');
            output.textContent = Number(this.audioReactive[config.key]).toFixed(audioReactivePrecision(config));

            row.append(name, input, output);
            els.audioReactiveControls.appendChild(row);
            this.audioReactiveInputs.set(config.key, { input, output, config });
        }
        this._syncAudioReactiveUi(true);
    }

    _makeControl(config) {
        let input;
        if (config.type === 'device-list') {
            input = document.createElement('div');
            input.className = 'camera-device-list';
        } else if (config.type === 'select') {
            input = document.createElement('select');
            for (const [value, label] of config.options) {
                const option = document.createElement('option');
                option.value = value;
                option.textContent = label;
                input.appendChild(option);
            }
        } else {
            input = document.createElement('input');
            input.type = config.type;
            if (config.type === 'range') {
                input.min = config.min;
                input.max = config.max;
                input.step = config.step;
            }
            if (config.placeholder) input.placeholder = config.placeholder;
            if (config.type === 'text') input.autocomplete = 'off';
        }
        input.id = `control-${config.key}`;
        input.addEventListener('input', () => this._handleControlInput(config.key));
        input.addEventListener('change', () => this._handleControlInput(config.key, true));
        return input;
    }

    _bindEvents() {
        els.sourceMode.addEventListener('change', () => {
            this.params.sourceMode = els.sourceMode.value;
            this._paramChanged('sourceMode', true);
        });
        els.backend.addEventListener('change', () => {
            this.params.backend = els.backend.value;
            if (!this.params.advancedDensity) {
                this.params.cols = Math.min(this.params.cols, normalColumnLimit(this.params));
            }
            this._syncDensityControl();
            this._syncInputValues(['cols']);
            this._paramChanged('backend', true);
        });
        els.addCustomFile.addEventListener('click', () => this._openCustomFilePicker());
        this.youtube = bindYouTube(this);
        els.videoPlayback.addEventListener('click', () => this._toggleVideoPlayback());
        els.videoMute.addEventListener('click', () => {
            const silent = this.params.muted || this.params.volume === 0;
            if (this.params.volume === 0) this.params.volume = DEFAULT_PARAMS.volume;
            this.params.muted = !silent;
            this._syncInputValues(['muted', 'volume']);
            this._paramChanged('muted');
        });
        els.videoVolume.addEventListener('input', () => {
            this.params.volume = Number(els.videoVolume.value);
            if (this.params.volume > 0) this.params.muted = false;
            this._syncInputValues(['muted', 'volume']);
            this._paramChanged('volume');
        });
        els.localMediaFile.addEventListener('change', () => this._selectLocalMediaFile());
        els.togglePlay.addEventListener('click', () => this.toggle());
        els.checkUpdate?.addEventListener('click', () => {
            this.desktopUpdater.activate().catch((error) => console.warn('[Updater] Action failed:', error));
        });
        els.crashReportStatus?.addEventListener('click', () => this._openCrashReportDialog());
        els.crashReportClose?.addEventListener('click', () => this._closeCrashReportDialog());
        els.crashReportCreate?.addEventListener('click', () => this._createDiagnosticReport());
        els.crashReportSend?.addEventListener('click', () => this._sendCrashReports());
        els.crashReportDiscard?.addEventListener('click', () => this._discardCrashReports());
        els.crashReportPreference?.addEventListener('change', () => this._setCrashReportPreference(els.crashReportPreference.value));
        els.crashReportDialog?.addEventListener('click', (event) => {
            if (event.target === els.crashReportDialog) this._closeCrashReportDialog();
        });
        els.overlay.addEventListener('click', () => this.start());
        els.reloadSource.addEventListener('click', () => this._reloadSource());
        els.savePreset.addEventListener('click', () => this._saveCurrentPreset());
        els.duplicatePreset.addEventListener('click', () => this._duplicatePreset());
        els.updatePreset.addEventListener('click', () => this._updatePreset());
        els.deletePreset.addEventListener('click', () => this._deletePreset());
        els.presetSearch?.addEventListener('input', () => {
            this.presetSearchQuery = normalizePresetSearch(els.presetSearch.value);
            this._renderPresets();
        });
        els.presetSearch?.addEventListener('keydown', (event) => {
            if (event.key !== 'Escape' || !els.presetSearch.value) return;
            event.preventDefault();
            event.stopPropagation();
            els.presetSearch.value = '';
            this.presetSearchQuery = '';
            this._renderPresets();
        });
        els.morePresets.addEventListener('click', (event) => {
            event.stopPropagation();
            this._togglePresetOverflow();
        });
        els.presetOverflowMenu.addEventListener('click', (event) => event.stopPropagation());
        els.managePlaylists?.addEventListener('click', () => this._openPlaylistDialog());
        els.exportPresets.addEventListener('click', () => {
            this._closePresetOverflow({ restoreFocus: true });
            this._exportPresets();
        });
        els.importPresets.addEventListener('click', () => {
            this._closePresetOverflow({ restoreFocus: true });
            this._importPresets();
        });
        els.popoutWindow.addEventListener('click', () => this.openPopout());
        els.takeScreenshot?.addEventListener('click', () => this._takeScreenshot());
        els.copyAscii.addEventListener('click', () => this._copyAscii());
        els.copyDialog.addEventListener('close', () => {
            els.copyText.value = '';
            els.copyAscii.focus();
        });
        els.playlistClose?.addEventListener('click', () => this._closePlaylistDialog());
        els.playlistDialog?.addEventListener('click', (event) => {
            if (event.target === els.playlistDialog) this._closePlaylistDialog();
        });
        els.playlistSelect?.addEventListener('change', () => this._loadPlaylistDraft(els.playlistSelect.value));
        els.playlistNew?.addEventListener('click', () => this._newPlaylist());
        els.playlistDelete?.addEventListener('click', () => this._deletePlaylist());
        els.playlistAdd?.addEventListener('click', () => this._addPlaylistDraftItem());
        els.playlistSave?.addEventListener('click', () => this._savePlaylistDraft());
        els.playlistPlay?.addEventListener('click', () => {
            this._startPlaylistPlayback().catch((error) => {
                console.warn('[Playlist] Start failed:', error);
                this._setPlaylistStatus('Playlist failed');
            });
        });
        els.playlistStop?.addEventListener('click', () => this._stopPlaylistPlayback());
        for (const input of [els.playlistName, els.playlistHold, els.playlistMode]) {
            input?.addEventListener('input', () => this._setPlaylistStatus('Unsaved changes'));
        }
        els.outputDisplay?.addEventListener('change', () => {
            this.outputDisplay = els.outputDisplay.value || 'auto';
            saveJson(OUTPUT_DISPLAY_KEY, this.outputDisplay);
            if (this.nativeOutputActive) {
                this._openNativeOutputWindow().catch((error) => console.warn('[TauriOutput] Reposition failed:', error));
            }
        });
        els.wtfButton.addEventListener('click', () => this.toggleWtf());
        els.audioReactiveSource?.addEventListener('change', () => {
            this._setAudioReactiveSource(els.audioReactiveSource.value)
                .catch((error) => console.warn('[AudioReactive] Source switch failed:', error));
        });
        els.audioReactiveInput?.addEventListener('change', () => {
            this.audioReactive.inputDeviceId = els.audioReactiveInput.value || '';
            this._syncAudioReactiveUi(true);
            if (this.audioReactive.source !== 'input') return;
            this.audioReactive.enabled = true;
            this.audioReactiveRuntime.status = 'Switching audio input';
            this._restartAudioReactive()
                .catch((error) => console.warn('[AudioReactive] Input switch failed:', error));
        });
        els.audioReactivePreset?.addEventListener('change', () => {
            this._selectAudioReactivePreset(els.audioReactivePreset.value);
        });
        els.audioReactiveToggle?.addEventListener('click', () => this._toggleAudioReactive());
        els.audioReactivePickFile?.addEventListener('click', () => els.audioReactiveFile?.click());
        els.audioReactiveFile?.addEventListener('change', () => {
            const file = els.audioReactiveFile.files?.[0] || null;
            this.audioReactiveRuntime.setFile(file);
            if (file) {
                this.audioReactive.enabled = true;
                this.audioReactive.source = 'file';
                this._restartAudioReactive().catch((error) => console.warn('[AudioReactive] Start failed:', error));
            }
        });
        for (const [key, entry] of this.audioReactiveInputs.entries()) {
            entry.input.addEventListener('input', () => {
                const numeric = Number(entry.input.value);
                this.audioReactive[key] = Number.isFinite(numeric) ? numeric : AUDIO_REACTIVE_DEFAULTS[key];
                this.audioReactive = sanitizeAudioReactiveSettings(this.audioReactive);
                this.audioReactiveRuntime.updateSettings();
                this._syncAudioReactiveUi();
            });
        }
        navigator.mediaDevices?.addEventListener?.('devicechange', () => {
            this._refreshCameraDevices().catch((error) => console.warn('[Camera] Device refresh failed:', error));
            this._refreshAudioInputDevices({ restart: true }).catch((error) => console.warn('[AudioReactive] Device refresh failed:', error));
        });
        document.addEventListener('click', () => this._closePresetOverflow());
        window.addEventListener('keydown', (event) => {
            if (event.key === 'Escape') {
                this._closePresetOverflow({ restoreFocus: true });
                this._closeCrashReportDialog();
                this._closePlaylistDialog();
            }
        });
        window.addEventListener('resize', () => this._applyVisualState());
        window.addEventListener('beforeunload', () => {
            if (this.meterTimer) window.clearInterval(this.meterTimer);
            if (this.screenshotStatusTimer) window.clearTimeout(this.screenshotStatusTimer);
            this._stopPlaylistPlayback();
            this._stopWtf();
            this.audioReactiveRuntime.stop();
            this._clearLocalObjectUrl();
            this._stopCameraStream();
            this.midiRuntime.destroy().catch(() => {});
            this._stopNativeOutputMirror();
            this._closePopout();
        });
    }

    async _bindTauriSmokeEvents() {
        if (!isTauriRuntime()) return;
        const bindings = [
            {
                event: 'asciline-ui-perf-smoke',
                label: 'UI perf',
                handler: (event) => {
                    this._runUiPerfSmoke(event?.payload || {})
                        .catch((error) => logMediaDiagnostic(`[ASCILINE_UI_PERF_ERROR] ${diagnosticErrorLabel(error)}`));
                }
            },
            {
                event: 'asciline-updater-ui-smoke',
                label: 'Updater UI',
                handler: () => {
                    this._reportUpdaterUiSmoke()
                        .catch((error) => console.warn('[Smoke] Updater UI report failed:', error));
                }
            }
        ];
        for (const binding of bindings) {
            try {
                await listenTauriEvent(binding.event, binding.handler);
            } catch (error) {
                console.warn(`[Smoke] ${binding.label} smoke listener failed:`, error);
            }
        }
    }

    async _reportUpdaterUiSmoke() {
        const updateControl = els.checkUpdate;
        const updateStatus = els.updateStatus;
        const reportsControl = els.crashReportStatus;
        const controlVisible = (control) => Boolean(
            control &&
            !control.hidden &&
            window.getComputedStyle(control).display !== 'none' &&
            control.getClientRects().length > 0
        );
        await emitTauriEventToApp('asciline-updater-ui-smoke-result', {
            updateControlPresent: Boolean(updateControl),
            updateControlVisible: controlVisible(updateControl),
            updateStatusPresent: Boolean(updateStatus),
            reportsControlPresent: Boolean(reportsControl),
            reportsControlVisible: controlVisible(reportsControl),
            reportsControlLabel: reportsControl?.textContent?.trim() || '',
            backendStatusAbsent: !document.getElementById('backend-status')
        });
    }

    async _runPrimaryPresetSweep() {
        if (this.uiPerfSmokeActive) return;
        this.uiPerfSmokeActive = true;
        logMediaDiagnostic('[ASCILINE_UI_PERF_PHASE] begin');
        const wait = (ms) => new Promise((resolve) => window.setTimeout(resolve, ms));
        const report = {
            ok: false,
            kind: 'primary-preset-sweep',
            presetCount: BUILTIN_PRESETS.length,
            passed: 0,
            flatMediaPassed: 0,
            failures: [],
            backends: {},
            glyphBackends: {},
            acceleratedEligible: 0,
            acceleratedPassed: 0,
            canvasEligible: 0,
            source: 'media/demo.svg'
        };

        try {
            this._stopWtf();
            this.audioReactiveRuntime.stop();
            this.audioReactive.enabled = false;
            await this._waitForTransitionIdle(12000);
            await this._waitForStartIdle(12000);
            if (!this.running) {
                await this.start({ autoStart: true });
                await this._waitForStartIdle(12000);
            }
            for (const preset of BUILTIN_PRESETS) {
                const target = normalizeParams({
                    ...DEFAULT_PARAMS,
                    sourceMode: 'static',
                    mediaUrl: 'media/demo.svg',
                    mediaType: 'image',
                    sourceName: 'Demo Image',
                    statsOverlay: true,
                    ...stripPresetExcludedParams(preset.params)
                }, { preserveBlob: true });
                target.transitionSeconds = this.params.transitionSeconds;

                try {
                    await this._transitionTo(target, 0.02);
                    this.activePresetId = preset.id;
                    await this._paintCurrentFrame(4, 2);

                    let signal = canvasVisualSignal(this.staticRuntime.renderer?.canvas);
                    for (let attempt = 0; attempt < 2 && !signal.visible; attempt++) {
                        await wait(100);
                        await this._paintCurrentFrame(2, 1);
                        signal = canvasVisualSignal(this.staticRuntime.renderer?.canvas);
                    }

                    const renderer = this.staticRuntime.renderer;
                    const stats = this.staticRuntime.getStats() || {};
                    const backend = String(stats.backend || 'missing');
                    const sourceRatio = Number(this.staticRuntime.source?.width || 0) /
                        Math.max(1, Number(this.staticRuntime.source?.height || 0));
                    const canvasRatio = Number(renderer?.canvas?.width || 0) /
                        Math.max(1, Number(renderer?.canvas?.height || 0));
                    const ratioError = sourceRatio > 0 ? Math.abs(canvasRatio - sourceRatio) / sourceRatio : 1;
                    const expectsCanvas = preset.params.backend === 'canvas2d' ||
                        preset.params.backend === 'pixel-canvas';
                    const expectsAcceleration = !expectsCanvas && STATIC_GPU_BACKENDS.has(target.backend);
                    const usesCanvas = backend === 'canvas2d' || backend === 'pixel-canvas';
                    const usesAcceleration = backend === 'webgpu' || backend === 'webgl2';
                    const backendOk = expectsCanvas ? usesCanvas : !expectsAcceleration || usesAcceleration;
                    const glError = Number(renderer?.gl?.getError?.() || 0);
                    const reasons = [];
                    if (!signal.visible) reasons.push('blank');
                    if (!backendOk) reasons.push(`backend:${backend}`);
                    if (!renderer?.running) reasons.push('stopped');
                    if (ratioError > 0.035) reasons.push(`aspect:${ratioError.toFixed(3)}`);
                    if (glError) reasons.push(`gl:${glError}`);
                    if (this.params.visualMode === 'flat' &&
                        (renderer?.params || renderer)?.visualMode === 'flat' &&
                        this._nativeOutputPayload().params.visualMode === 'flat') {
                        report.flatMediaPassed += 1;
                    } else {
                        reasons.push('space-motion:not-flat');
                    }

                    report.backends[backend] = (report.backends[backend] || 0) + 1;
                    if (expectsCanvas) report.canvasEligible += 1;
                    if (expectsAcceleration) {
                        report.acceleratedEligible += 1;
                        if (usesAcceleration) report.acceleratedPassed += 1;
                    }
                    if (target.glyphMode && !target.solidMode) {
                        report.glyphBackends[backend] = (report.glyphBackends[backend] || 0) + 1;
                    }
                    if (reasons.length) {
                        report.failures.push({ id: preset.id, reasons });
                    } else {
                        report.passed += 1;
                    }
                } catch (error) {
                    report.failures.push({ id: preset.id, reasons: [diagnosticErrorLabel(error)] });
                }
            }
            report.backendContract = validateBuiltInPresetBackendContract(report);
            if (!report.backendContract.ok) {
                report.failures.push({
                    id: '__preset-backend-contract__',
                    reasons: report.backendContract.mismatches
                });
            }
            report.ok = report.passed === report.presetCount && report.failures.length === 0;
        } finally {
            this.uiPerfSmokeActive = false;
            await recordTauriMediaDiagnostic(
                `[ASCILINE_UI_PERF_REPORT] ${JSON.stringify(report)}`
            ).catch(() => {});
            await emitTauriEventToApp('asciline-ui-perf-smoke-result', {ok: report.ok}).catch(() => {});
        }
    }

    async _runUiPerfSmoke(payload = {}) {
        if (payload.presetSweep === true) return this._runPrimaryPresetSweep();
        if (this.uiPerfSmokeActive) return;
        this.uiPerfSmokeActive = true;
        logMediaDiagnostic('[ASCILINE_UI_PERF_PHASE] begin');
        const wait = (ms) => new Promise((resolve) => window.setTimeout(resolve, ms));
        const durationMs = Math.max(3000, Number(payload.durationMs) || 9000);
        const sampleMs = Math.max(120, Number(payload.sampleMs) || 500);
        const columns = clamp(Math.round(Number(payload.columns) || DEFAULT_PARAMS.cols), 80, 900);
        const syntheticAudio = payload.syntheticAudio === true;
        const wtf = payload.wtf === true;
        const nativeAudio = payload.nativeAudio === true && !syntheticAudio;
        const spatial = spatialParams(payload.spatial || {});
        const mediaUrl = String(payload.mediaUrl || DEFAULT_PARAMS.mediaUrl);
        const backend = STATIC_GPU_BACKENDS.has(payload.backend) || STATIC_CANVAS_BACKENDS.has(payload.backend)
            ? payload.backend
            : 'auto';
        const paletteId = String(payload.paletteId || DEFAULT_PARAMS.paletteId);
        const ditherMode = String(payload.ditherMode || DEFAULT_PARAMS.ditherMode);
        const charset = String(payload.charset || DEFAULT_PARAMS.charset);
        const soak = payload.soak === true;
        const structuralTransitions = payload.structuralTransitions === true;
        const sourceName = sourceNameFromUrl(mediaUrl) || 'UI Perf Demo';
        const startedAt = performance.now();
        const syncStart = {
            attempts: this.nativeOutputSyncAttemptCount,
            ok: this.nativeOutputSyncOkCount,
            failed: this.nativeOutputSyncFailedCount,
            transitionAttempts: this.nativeOutputTransitionArmAttemptCount,
            transitionOk: this.nativeOutputTransitionArmOkCount,
            transitionFailed: this.nativeOutputTransitionArmFailedCount
        };
        let sampledRenderer = null;
        let rendererChanges = 0;

        const sample = () => {
            const renderer = this.staticRuntime.renderer;
            if (renderer && renderer !== sampledRenderer) {
                sampledRenderer = renderer;
                rendererChanges += 1;
            }
            const stats = this.staticRuntime.getStats();
            return {
                t: performance.now() - startedAt,
                frameCount: Number(renderer?.frameCount || 0),
                reportedFps: Number(stats?.currentFps || 0),
                targetFps: Number(stats?.fps || this.params.fps || 0),
                backend: stats?.backend || this.params.backend,
                sourceType: stats?.sourceType || 'unknown',
                rendererRunning: Boolean(renderer?.running),
                documentVisible: document.visibilityState === 'visible',
                documentFocused: document.hasFocus(),
                rendererAnimationId: Number(renderer?.animationId || renderer?.raf || 0),
                videoReadyState: this.staticRuntime.source?.isTauriRawVideo && this.staticRuntime.source.ready
                    ? HTMLMediaElement.HAVE_CURRENT_DATA : Number(this.staticRuntime.source?.element?.readyState ?? -1),
                videoPaused: Boolean(this.staticRuntime.source?.paused ?? this.staticRuntime.source?.element?.paused),
                videoCurrentTime: Number(this.staticRuntime.source?.currentTime ?? this.staticRuntime.source?.element?.currentTime ?? 0),
                cols: Number(stats?.cols || this.params.cols || 0),
                rows: Number(stats?.rows || computeRows(this.params) || 0),
                nativeAttempts: this.nativeOutputSyncAttemptCount - syncStart.attempts,
                nativeOk: this.nativeOutputSyncOkCount - syncStart.ok,
                nativeFailed: this.nativeOutputSyncFailedCount - syncStart.failed,
                nativeLastSyncMs: this.nativeOutputLastSyncElapsedMs,
                audioCaptureTiming: nativeAudio ? this.audioReactiveRuntime.captureTiming : null,
                nativeTransitionAttempts: this.nativeOutputTransitionArmAttemptCount - syncStart.transitionAttempts,
                nativeTransitionOk: this.nativeOutputTransitionArmOkCount - syncStart.transitionOk,
                nativeTransitionFailed: this.nativeOutputTransitionArmFailedCount - syncStart.transitionFailed
            };
        };

        const report = {
            ok: false,
            mediaUrl,
            durationMs,
            sampleMs,
            columns,
            syntheticAudio,
            wtf,
            nativeAudio,
            spatial,
            backend,
            paletteId,
            ditherMode,
            charset,
            soak,
            structuralTransitions,
            samples: [],
            phases: {},
            mainAvgFps: 0,
            mainP10Fps: 0,
            mainP50Fps: 0,
            mainMinFps: 0,
            mainP95FrameMs: 0,
            mainP99FrameMs: 0,
            actualBackends: [],
            nativeSyncHz: 0,
            nativeOkHz: 0,
            nativeFailed: 0,
            nativeTransitionArmed: 0,
            nativeTransitionFailed: 0,
            outputDisplayCount: 0,
            rendererChanges: 0,
            frameResetCount: 0,
            finalFrameCount: 0,
            hasVisibleSignal: false,
            videoTimeAdvanced: false,
            frontendErrors: 0,
            videoFrameSupported: typeof window.VideoFrame === 'function',
            error: null
        };
        const onFrontendError = () => { report.frontendErrors++; };
        window.addEventListener('error', onFrontendError);
        window.addEventListener('unhandledrejection', onFrontendError);

        const collectPhase = async (phase, phaseDurationMs) => {
            logMediaDiagnostic(`[ASCILINE_UI_PERF_PHASE] ${phase}`);
            if (touchEnabled(spatial) && spatial.touchEffect !== 'view' && !spatial.sceneFreeze) {
                const previousHit = this.sceneTransport.touch;
                this.touchTrigger.click();
                if (this.sceneTransport.touch === previousHit) throw new Error('3D trigger did not fire');
            }
            let previous = sample();
            const deadline = performance.now() + Math.max(sampleMs, phaseDurationMs);
            while (performance.now() < deadline) {
                await wait(sampleMs);
                const current = sample();
                const dt = Math.max(1, current.t - previous.t);
                const frameReset = current.frameCount < previous.frameCount;
                const frameDelta = frameReset ? 0 : Math.max(0, current.frameCount - previous.frameCount);
                const syncDelta = Math.max(0, current.nativeAttempts - previous.nativeAttempts);
                const okDelta = Math.max(0, current.nativeOk - previous.nativeOk);
                report.samples.push({
                    phase,
                    ...current,
                    frameReset,
                    measuredFps: frameReset ? null : frameDelta * 1000 / dt,
                    nativeSyncHz: syncDelta * 1000 / dt,
                    nativeOkHz: okDelta * 1000 / dt
                });
                previous = current;
            }
        };

        const summarizeSamples = (samples) => {
            const fpsValues = samples.map((item) => item.measuredFps).filter(Number.isFinite);
            const frameMsValues = fpsValues
                .filter((value) => value > 0)
                .map((value) => 1000 / value);
            const syncValues = samples.map((item) => item.nativeSyncHz).filter(Number.isFinite);
            const okValues = samples.map((item) => item.nativeOkHz).filter(Number.isFinite);
            const percentile = (values, fraction) => {
                if (!values.length) return 0;
                const sorted = [...values].sort((left, right) => left - right);
                const index = (sorted.length - 1) * fraction;
                const lower = Math.floor(index);
                const upper = Math.ceil(index);
                if (lower === upper) return sorted[lower];
                return sorted[lower] + (sorted[upper] - sorted[lower]) * (index - lower);
            };
            return {
                count: samples.length,
                hiddenSamples: samples.filter((item) => !item.documentVisible).length,
                unfocusedSamples: samples.filter((item) => !item.documentFocused).length,
                mainAvgFps: fpsValues.length ? fpsValues.reduce((sum, value) => sum + value, 0) / fpsValues.length : 0,
                mainP10Fps: percentile(fpsValues, 0.1),
                mainP50Fps: percentile(fpsValues, 0.5),
                mainMinFps: fpsValues.length ? Math.min(...fpsValues) : 0,
                mainP50FrameMs: percentile(frameMsValues, 0.5),
                mainP95FrameMs: percentile(frameMsValues, 0.95),
                mainP99FrameMs: percentile(frameMsValues, 0.99),
                nativeSyncHz: syncValues.length ? syncValues.reduce((sum, value) => sum + value, 0) / syncValues.length : 0,
                nativeOkHz: okValues.length ? okValues.reduce((sum, value) => sum + value, 0) / okValues.length : 0
            };
        };

        let syntheticAudioTimer = null;
        const applySyntheticAudio = () => {
            const seconds = (performance.now() - startedAt) / 1000;
            const pulse = (Math.sin(seconds * Math.PI * 2 * 1.7) + 1) * 0.5;
            const sway = (Math.sin(seconds * Math.PI * 2 * 0.37) + 1) * 0.5;
            const features = {
                rms: 0.28 + pulse * 0.32,
                bass: 0.2 + pulse * 0.66,
                lowMid: 0.24 + sway * 0.42,
                mid: 0.22 + (1 - pulse) * 0.38,
                highMid: 0.2 + sway * 0.5,
                treble: 0.18 + (1 - sway) * 0.56,
                presence: 0.25 + pulse * 0.4,
                brightness: 0.22 + sway * 0.5,
                flux: 0.15 + pulse * 0.72,
                density: 0.35 + sway * 0.38,
                beatPulse: pulse,
                phase: seconds
            };
            const effectiveParams = applyAudioReactiveModulation(
                this.params,
                features,
                this.audioReactive,
                { clampParamValue }
            );
            this.applyAudioReactiveFrame(effectiveParams, features);
        };

        try {
            const initDeadline = performance.now() + 12000;
            while (!this.initializationComplete && performance.now() < initDeadline) await wait(50);
            await this._waitForStartIdle(12000);
            await this._waitForTransitionIdle(12000);
            this.audioReactiveRuntime.stop({keepStatus: true});
            await this._refreshOutputDisplays();
            report.outputDisplayCount = this.outputDisplays.length;
            const hasSecondaryOutput = report.outputDisplayCount > 1;

            this._stopWtf();
            this.params = normalizeParams({
                ...DEFAULT_PARAMS,
                ...spatial,
                sourceMode: 'static',
                backend,
                mediaUrl,
                mediaType: 'video',
                sourceName,
                loop: true,
                muted: true,
                fps: DEFAULT_PARAMS.fps,
                cols: columns,
                statsOverlay: true,
                paletteId,
                ditherMode,
                charset
            }, { preserveBlob: true });
            this._syncInputs();
            this._persist();
            this._applyVisualState();
            this._renderSourceList();

            if (this.running) {
                await this.restart({ mediaState: null });
            } else {
                await this.start({ autoStart: true });
            }
            const readyDeadline = performance.now() + 4500;
            while (performance.now() < readyDeadline) {
                const current = sample();
                if (current.rendererRunning && current.sourceType === 'video' && current.videoReadyState >= 2) {
                    break;
                }
                await wait(120);
            }
            await wait(500);

            if (syntheticAudio) {
                this.audioReactiveRuntime.stop({ keepStatus: true });
                this.audioReactive = sanitizeAudioReactiveSettings({
                    ...this.audioReactive,
                    enabled: true,
                    preset: 'pulse-reactor'
                });
                applySyntheticAudio();
                syntheticAudioTimer = window.setInterval(applySyntheticAudio, AUDIO_REACTIVE_FRAME_MS);
            } else if (nativeAudio) {
                this.audioReactive.source = 'input';
                await this.audioReactiveRuntime.start();
                if (!this.audioReactiveRuntime.nativeInputAudio) throw new Error('Native audio latency check requires native input capture');
            }

            // The smoke harness drives the real target/transition path itself.
            // Avoid starting a competing WTF loop during measured phases.
            if (wtf) { this.wtfActive = true; this._syncWtfButton(); }
            const transitionTargets = [
                {
                    brightness: 0.76,
                    contrastBoost: 1.85,
                    saturationBoost: 1.95,
                    gamma: 1.32,
                    bgBlend: 0.18,
                    jitterAmount: 0.82,
                    jitterSpeed: 2.1,
                    sampleX: 0.35,
                    sampleY: 0.65
                },
                {
                    brightness: 1.18,
                    contrastBoost: 0.9,
                    saturationBoost: 0.85,
                    gamma: 0.78,
                    bgBlend: 0.46,
                    jitterAmount: 0.24,
                    jitterSpeed: 0.7,
                    sampleX: 0.62,
                    sampleY: 0.38
                }
            ];
            if (structuralTransitions) {
                Object.assign(transitionTargets[0], { glyphMode: false, solidMode: true });
                Object.assign(transitionTargets[1], { glyphMode: true, solidMode: false });
            }
            if (soak) {
                await this.openPopout();
                await wait(1000);
                await collectPhase('soak', durationMs);
            } else {
                const phaseDurationMs = Math.max(1500, Math.floor(durationMs / 3));
                await collectPhase('main', phaseDurationMs);

                await this.openPopout();
                await wait(1000);
                await collectPhase('popout', phaseDurationMs);

                const transitionDeadline = performance.now() + phaseDurationMs;
                const transitionChurn = (async () => {
                    let targetIndex = 0;
                    while (performance.now() < transitionDeadline) {
                        const target = wtf ? await this._makeWtfTarget(0.55) : normalizeParams({
                            ...this.params,
                            ...transitionTargets[targetIndex % transitionTargets.length]
                        }, { preserveBlob: true });
                        if (target) await this._transitionTo(target, 0.55);
                        else await wait(100);
                        targetIndex += 1;
                    }
                })();
                await collectPhase('transition', phaseDurationMs);
                await transitionChurn;
            }

            const usable = report.samples.filter((item) => item.t > 1500);
            const phaseNames = soak ? ['soak'] : ['main', 'popout', 'transition'];
            report.phases = phaseNames.reduce((phases, phase) => {
                phases[phase] = summarizeSamples(usable.filter((item) => item.phase === phase));
                return phases;
            }, {});
            const overall = summarizeSamples(usable);
            report.mainAvgFps = overall.mainAvgFps;
            report.mainP10Fps = overall.mainP10Fps;
            report.mainP50Fps = overall.mainP50Fps;
            report.mainMinFps = overall.mainMinFps;
            report.mainP95FrameMs = overall.mainP95FrameMs;
            report.mainP99FrameMs = overall.mainP99FrameMs;
            report.actualBackends = [...new Set(usable.map((item) => item.backend).filter(Boolean))];
            report.nativeSyncHz = overall.nativeSyncHz;
            report.nativeOkHz = overall.nativeOkHz;
            report.nativeFailed = Math.max(0, this.nativeOutputSyncFailedCount - syncStart.failed);
            report.nativeTransitionArmed = Math.max(0, this.nativeOutputTransitionArmOkCount - syncStart.transitionOk);
            report.nativeTransitionFailed = Math.max(0, this.nativeOutputTransitionArmFailedCount - syncStart.transitionFailed);
            report.rendererChanges = rendererChanges;
            report.frameResetCount = usable.filter((item) => item.frameReset).length;
            report.finalFrameCount = Number(usable.at(-1)?.frameCount || 0);
            if (nativeAudio) {
                report.audioCaptureTiming = Object.fromEntries(['analysisWindowMs', 'ipcMs', 'featureAgeUpperBoundMs'].map(key => {
                    const values = usable.map(s => s.audioCaptureTiming?.[key]).filter(Number.isFinite).sort((a,b)=>a-b);
                    return [key, { samples:values.length, p50:values[Math.floor(values.length*.5)], p95:values[Math.min(values.length-1,Math.floor(values.length*.95))], max:values.at(-1) }];
                }));
                if (!report.audioCaptureTiming.analysisWindowMs.samples) throw new Error('No native capture timing samples');
            }
            const videoTimes = usable.map((item) => item.videoCurrentTime).filter(Number.isFinite);
            report.videoTimeAdvanced = videoTimes.length > 1 &&
                Math.max(...videoTimes) - Math.min(...videoTimes) > 0.05;
            for (let attempt = 0; attempt < 3 && !report.hasVisibleSignal; attempt++) {
                report.hasVisibleSignal = canvasHasVisibleSignal(this.staticRuntime.renderer?.canvas);
                if (!report.hasVisibleSignal) await wait(100);
            }
            // A 30 FPS timer commonly measures just below 30 because sample
            // boundaries do not land exactly on frame boundaries.
            const steadyFpsFloor = Math.max(
                1,
                Math.min(30, Number(this.params.fpsCap || DEFAULT_PARAMS.fpsCap)) - 0.5
            );
            report.ok = soak
                ? (
                    report.phases.soak.mainAvgFps >= 30 &&
                    report.phases.soak.mainP95FrameMs <= 33.3 &&
                    report.phases.soak.nativeOkHz >= 30 &&
                    report.hasVisibleSignal &&
                    report.videoTimeAdvanced &&
                    report.nativeFailed === 0
                )
                : (
                    report.phases.main.mainAvgFps >= steadyFpsFloor &&
                    report.phases.popout.mainAvgFps >= 24 &&
                    report.phases.transition.mainAvgFps >= 24 &&
                    (!hasSecondaryOutput || report.nativeTransitionArmed > 0 || report.phases.transition.nativeOkHz >= 30) &&
                    report.hasVisibleSignal &&
                    report.videoTimeAdvanced &&
                    report.nativeFailed === 0 &&
                    report.nativeTransitionFailed === 0
                );
        } catch (error) {
            report.error = diagnosticErrorLabel(error);
        } finally {
            if (syntheticAudioTimer) window.clearInterval(syntheticAudioTimer);
            if (syntheticAudio) this.clearAudioReactiveFrame();
            if (nativeAudio) this.audioReactiveRuntime.stop({keepStatus:true});
            this._stopWtf();
            this.uiPerfSmokeActive = false;
            window.removeEventListener('error', onFrontendError);
            window.removeEventListener('unhandledrejection', onFrontendError);
            report.ok = report.ok && report.frontendErrors === 0;
            const compactPhases = Object.fromEntries(Object.entries(report.phases).map(([phase, stats]) => [
                phase,
                {
                    hiddenSamples: stats.hiddenSamples,
                    unfocusedSamples: stats.unfocusedSamples,
                    mainAvgFps: stats.mainAvgFps,
                    mainMinFps: stats.mainMinFps,
                    mainP95FrameMs: stats.mainP95FrameMs,
                    mainP99FrameMs: stats.mainP99FrameMs,
                    nativeOkHz: stats.nativeOkHz
                }
            ]));
            const compactSummary = JSON.parse(JSON.stringify({
                ok: report.ok,
                mediaUrl: report.mediaUrl,
                columns: report.columns,
                touchEffect: spatial.touchEffect,
                syntheticAudio: report.syntheticAudio,
                wtf: report.wtf,
                nativeAudio: report.nativeAudio,
                backend: report.backend,
                paletteId: report.paletteId,
                ditherMode: report.ditherMode,
                charset: report.charset,
                soak: report.soak,
                structuralTransitions: report.structuralTransitions,
                actualBackends: report.actualBackends,
                nativeFailed: report.nativeFailed,
                nativeTransitionArmed: report.nativeTransitionArmed,
                nativeTransitionFailed: report.nativeTransitionFailed,
                outputDisplayCount: report.outputDisplayCount,
                rendererChanges: report.rendererChanges,
                frameResetCount: report.frameResetCount,
                finalFrameCount: report.finalFrameCount,
                hasVisibleSignal: report.hasVisibleSignal,
                videoTimeAdvanced: report.videoTimeAdvanced,
                frontendErrors: report.frontendErrors,
                videoFrameSupported: report.videoFrameSupported,
                error: report.error,
                sampleCount: report.samples.length
            }, (_key, value) => (
                typeof value === 'number' && !Number.isInteger(value)
                    ? Math.round(value * 1000) / 1000
                    : value
            )));
            // Keep each diagnostic below the adapter's 1000-character bound.
            // The smoke runner joins these bounded summaries after the final report.
            for (const [phase, stats] of Object.entries(compactPhases)) {
                await recordTauriMediaDiagnostic(`[ASCILINE_UI_PERF_PHASE_REPORT] ${JSON.stringify({phase, ...stats})}`).catch(() => {});
            }
            if (report.audioCaptureTiming) {
                await recordTauriMediaDiagnostic(`[ASCILINE_UI_PERF_AUDIO_REPORT] ${JSON.stringify(report.audioCaptureTiming)}`).catch(() => {});
            }
            await recordTauriMediaDiagnostic(
                `[ASCILINE_UI_PERF_REPORT] ${JSON.stringify(compactSummary)}`
            ).catch(() => {});
            await emitTauriEventToApp('asciline-ui-perf-smoke-result', {ok: report.ok}).catch(() => {});
        }
    }

    _startMeterTimer() {
        if (this.meterTimer) window.clearInterval(this.meterTimer);
        this.meterTimer = window.setInterval(() => this.updateMeters(), 500);
    }

    renderParams() {
        if (this.audioReactiveRuntime?.active && this.audioReactiveFeatures) {
            this.effectiveParams = applyAudioReactiveModulation(this.params, this.audioReactiveFeatures, this.audioReactive, { clampParamValue });
            return { ...this._wtfRenderParams(this.effectiveParams), paletteCycleTransport: this.paletteCycleTransport, sceneTransport: this.sceneTransport };
        }
        this.effectiveParams = null;
        return { ...this._wtfRenderParams(this.params), paletteCycleTransport: this.paletteCycleTransport, sceneTransport: this.sceneTransport };
    }

    _mediaLoop(params) {
        return params.loop && !(this.youtube?.multiple && this.youtube.owns(params.mediaUrl));
    }

    _wtfRenderParams(params) {
        if (params.loop && !this._mediaLoop(params)) params = { ...params, loop: false };
        return this.wtfActive ? protectWtfVisibility(params) : params;
    }

    _mainPreviewRenderParams(params = this.renderParams()) {
        return params;
    }

    _applyMainPreviewRendererParams(params = this.renderParams(), key = 'preview') {
        if (!this.running) return;
        const previewParams = this._mainPreviewRenderParams(params);
        if (this.params.sourceMode === 'static') {
            this.staticRuntime.updateParams(previewParams);
        } else {
            this.streamRuntime.updateParams(previewParams, key);
        }
    }

    _applyEffectiveRendererParams(params = this.renderParams(), key = 'live') {
        if (!this.running) return;
        params = this._wtfRenderParams(params);
        if (this.sceneTransport.touch) freezeTouch(this.sceneTransport, params.sceneFreeze);
        if (!this.transitioning) {
            setCycleTransportRate(this.paletteCycleTransport, params.paletteCycleSpeed);
            setCycleTransportRate(this.sceneTransport, (params.sceneFreeze ? 0 : params.sceneSpeed));
        }
        params = { ...params, paletteCycleTransport: this.paletteCycleTransport, sceneTransport: this.sceneTransport };
        this._applyMainPreviewRendererParams(params, key);
        this._updatePopoutRendererParams(params);
        this._syncNativeOutputWindow(params, key === 'audioReactive' ? NATIVE_OUTPUT_REACTIVE_SYNC_MS : 0);
    }

    applyAudioReactiveFrame(effectiveParams, features) {
        this.audioReactiveFeatures = features;
        this.effectiveParams = effectiveParams;
        this._applyEffectiveRendererParams(effectiveParams, 'audioReactive');

        const now = performance.now();
        if (now - this.audioReactiveLastUi >= 80) {
            this.audioReactiveLastUi = now;
            this._syncAudioReactiveUi();
        }
    }

    clearAudioReactiveFrame() {
        const hadEffectiveParams = Boolean(this.effectiveParams || this.audioReactiveFeatures);
        this.effectiveParams = null;
        this.audioReactiveFeatures = null;
        this._audioReactiveSettingsChanged();
        if (hadEffectiveParams) this._applyEffectiveRendererParams(this.params, 'audioReactive');
        this._syncAudioReactiveUi(true);
    }

    _audioReactiveSettingsChanged() {
        this.audioReactiveRevision = (this.audioReactiveRevision || 0) + 1;
        // Control edits, including Stop, take effect during an autonomous
        // native transition. The remaining tween continues from the app.
        if (this.nativeOutputTransition) {
            this._finishNativeOutputTransition(this.nativeOutputTransition.token, this.renderParams());
        }
    }

    _selectAudioReactivePreset(id) {
        const tuning = audioReactivePresetTuning(id);
        if (!tuning) return false;
        this.audioReactive = { ...this.audioReactive, ...tuning, preset: id };
        this.audioReactiveRuntime.updateSettings();
        this._syncAudioReactiveUi(true);
        return true;
    }

    async _setAudioReactiveSource(source) {
        this.audioReactive.source = source;
        this.audioReactiveRuntime.stop({ keepStatus: true });
        this.clearAudioReactiveFrame();
        this._syncAudioReactiveUi(true);

        if (source === 'file') {
            if (!this.audioReactiveRuntime.file) {
                this.audioReactive.enabled = false;
                this.audioReactiveRuntime.status = 'Choose audio file';
                this._syncAudioReactiveUi(true);
                return;
            }
            this.audioReactive.enabled = true;
            this.audioReactiveRuntime.status = 'Starting audio file';
            this._syncAudioReactiveUi(true);
            await this._restartAudioReactive();
            return;
        }

        this.audioReactive.enabled = true;
        this.audioReactiveRuntime.status = source === 'display'
            ? (isTauriRuntime() ? 'Starting system audio' : 'Choose display audio source')
            : 'Requesting audio input';
        this._syncAudioReactiveUi(true);
        await this._restartAudioReactive();
    }

    _autoStartAudioReactive() {
        if (!this.audioReactive.enabled) {
            this._syncAudioReactiveUi();
            return;
        }
        if (audioSourceNeedsUserActivation(this.audioReactive.source)) {
            this.audioReactive.enabled = false;
            this.audioReactiveRuntime.status = audioStartPromptStatus(this.audioReactive.source);
            this._syncAudioReactiveUi(true);
            return;
        }
        this.audioReactiveRuntime.status = 'Requesting audio input';
        this._syncAudioReactiveUi(true);
        requestAnimationFrame(() => {
            this._restartAudioReactive().catch((error) => {
                console.warn('[AudioReactive] Auto-start failed:', error);
            });
        });
    }

    async _restartAudioReactive(options = {}) {
        const { promptForFile = false } = options;
        if (!this.audioReactive.enabled) {
            this.audioReactiveRuntime.stop();
            return;
        }

        if (this.audioReactive.source === 'file' && !this.audioReactiveRuntime.file) {
            this.audioReactive.enabled = false;
            this.audioReactiveRuntime.stop({ keepStatus: true });
            this.audioReactiveRuntime.status = 'Choose audio file';
            this._syncAudioReactiveUi();
            if (promptForFile) els.audioReactiveFile?.click();
            return;
        }

        await this.audioReactiveRuntime.start();
    }

    async _toggleAudioReactive() {
        if (this.audioReactive.enabled || this.audioReactiveRuntime.active) {
            this.audioReactive.enabled = false;
            this.audioReactiveRuntime.stop();
            this._syncAudioReactiveUi();
            return;
        }
        this.audioReactive.enabled = true;
        try {
            await this._restartAudioReactive({ promptForFile: true });
        } catch (error) {
            console.warn('[AudioReactive] Start failed:', error);
        }
    }

    _syncAudioReactiveUi(force = false) {
        if (!els.audioReactiveControls) return;

        if (els.audioReactiveSource) els.audioReactiveSource.value = this.audioReactive.source;
        if (els.audioReactivePreset) {
            const custom = audioReactivePresetIsCustom(this.audioReactive);
            const option = els.audioReactivePreset.querySelector('option[value="__custom"]');
            if (option) {
                const name = AUDIO_REACTIVE_PRESETS.find(p => p.id === this.audioReactive.preset)?.name || 'Audio';
                const label = `${name} (Custom)`;
                if (option.textContent !== label) option.textContent = label;
                option.hidden = !custom;
            }
            if (force || document.activeElement !== els.audioReactivePreset) {
                els.audioReactivePreset.value = custom ? '__custom' : this.audioReactive.preset;
            }
        }
        if (els.audioReactiveInput) {
            els.audioReactiveInput.value = this.audioReactive.inputDeviceId || '';
            els.audioReactiveInput.disabled = this.audioReactive.source !== 'input';
            els.audioReactiveInput.closest('.field')?.toggleAttribute('hidden', this.audioReactive.source !== 'input');
        }

        const enabled = Boolean(this.audioReactive.enabled);
        const active = Boolean(this.audioReactiveRuntime.active);
        if (els.audioReactiveToggle) {
            els.audioReactiveToggle.textContent = enabled ? 'Stop' : 'Start';
            els.audioReactiveToggle.classList.toggle('active', enabled);
            els.audioReactiveToggle.setAttribute('aria-pressed', enabled ? 'true' : 'false');
        }
        if (els.audioReactivePickFile) {
            const isFileSource = this.audioReactive.source === 'file';
            els.audioReactivePickFile.disabled = !isFileSource;
            els.audioReactivePickFile.textContent = this.audioReactiveRuntime.file ? 'Change File' : 'Audio File';
        }
        if (els.audioReactiveStatus) {
            const loadedFile = this.audioReactiveRuntime.file?.name;
            const status = active
                ? this.audioReactiveRuntime.status
                : enabled && this.audioReactiveRuntime.status && this.audioReactiveRuntime.status !== 'Idle'
                    ? this.audioReactiveRuntime.status
                : loadedFile
                    ? `Loaded: ${loadedFile}`
                    : this.audioReactiveRuntime.status || 'Idle';
            els.audioReactiveStatus.textContent = status;
            els.audioReactiveStatus.title = status;
        }

        for (const [key, entry] of this.audioReactiveInputs.entries()) {
            const value = Number(this.audioReactive[key]);
            if (force || document.activeElement !== entry.input) entry.input.value = String(value);
            const precision = audioReactivePrecision(entry.config);
            entry.output.textContent = Number.isFinite(value) ? value.toFixed(precision) : (0).toFixed(precision);
        }

        const features = this.audioReactiveFeatures || {};
        const labels = { rms: 'RMS', bass: 'Bass', mid: 'Mid', treble: 'Treble', flux: 'Flux', density: 'Dense' };
        els.audioReactiveMeters?.querySelectorAll('[data-meter]').forEach((meter) => {
            const key = meter.dataset.meter;
            const level = clamp(Number(features[key] || 0), 0, 1);
            meter.style.setProperty('--level', `${Math.round(level * 100)}%`);
            meter.textContent = `${labels[key] || key} ${Math.round(level * 100)}`;
        });
    }

    _autoStart() {
        let attempts = 0;
        const tryStart = () => {
            if (this.running || this.starting) return;
            attempts++;
            this.start({ autoStart: true }).catch((error) => {
                console.warn('[Renderer] Auto-start failed:', error);
            }).then(() => {
                if (this.running) return;
                if (attempts < 3) {
                    setTimeout(tryStart, attempts * 500);
                    return;
                }
                this._startDefaultStaticFallback().catch((error) => console.warn('[Renderer] Default fallback failed:', error));
            });
        };
        scheduleResponsiveFrame(tryStart);
        if (document.readyState !== 'complete') {
            window.addEventListener('load', () => {
                if (!this.running && !this.starting) tryStart();
            }, { once: true });
        }
    }

    _warmBuiltInMedia() {
        for (const preset of SOURCE_PRESETS) {
            if (preset.mediaType !== 'video') continue;
            const video = document.createElement('video');
            video.src = preset.mediaUrl;
            video.preload = 'auto';
            video.muted = true;
            video.loop = true;
            video.playsInline = true;
            video.style.display = 'none';
            video.addEventListener('loadeddata', () => {
                if (!video.paused) video.pause();
            }, { once: true });
            document.body.appendChild(video);
            video.load();
            this.warmMediaElements.push(video);
        }
    }

    _clearLocalObjectUrl() {
        const oldUrl = this.localObjectUrl;
        this.localObjectUrl = null;
        if (oldUrl) setTimeout(() => URL.revokeObjectURL(oldUrl), 2000);
    }

    async _startDefaultStaticFallback() {
        if (this.running || this.starting) return;
        this.params = normalizeParams({
            ...this.params,
            ...defaultStaticSourceParams()
        });
        this._syncInputs();
        this._applyVisualState();
        this._persist();
        await this.start({ autoStart: true });
    }

    _ensureCustomObjectUrl() {
        if (!this.customFile) return null;
        if (!this.localObjectUrl) this.localObjectUrl = URL.createObjectURL(this.customFile);
        return this.localObjectUrl;
    }

    async _openCustomFilePicker() {
        if (isTauriRuntime()) {
            try {
                const result = await openTauriMediaFile();
                if (result.available) {
                    if (result.file) {
                        this._setCustomTauriFile(result.file);
                        await this._activateCustomSource();
                    }
                    this._renderSourceList();
                    return;
                }
            } catch (error) {
                console.warn('[Source] Tauri custom file picker failed:', error);
                this.customSourceStatus = this.customSourceMeta ? 'needs-access' : 'empty';
            }
        }

        if (window.showOpenFilePicker) {
            try {
                const [handle] = await window.showOpenFilePicker(CUSTOM_MEDIA_PICKER_OPTIONS);
                if (!handle) return;
                await saveCustomFileHandle(handle);
                const loaded = await this._loadCustomFileFromHandle(handle);
                if (loaded) await this._activateCustomSource();
            } catch (error) {
                if (error?.name !== 'AbortError') console.warn('[Source] Custom file picker failed:', error);
            }
            this._renderSourceList();
            return;
        }

        els.localMediaFile.value = '';
        els.localMediaFile.click();
    }

    _selectLocalMediaFile() {
        const file = els.localMediaFile.files?.[0];
        if (!file) return;
        this.customFileHandle = null;
        this.customTauriFile = null;
        this._clearLocalObjectUrl();
        this._setCustomFile(file);
        this._activateCustomSource();
    }

    async _selectSource(id) {
        if (id.startsWith("video-io:")) return this.videoIo.discover(id.split(":")[1]);
        const preset = SOURCE_PRESETS.find((item) => item.id === id);
        if (preset) {
            this._clearLocalObjectUrl();
            await this._switchStaticSource({
                sourceMode: 'static',
                mediaUrl: preset.mediaUrl,
                mediaType: preset.mediaType,
                sourceName: preset.name
            });
            return;
        }

        if (id === CAMERA_SOURCE_ID) {
            await this._activateCameraSource();
            return;
        }

        if (id === CUSTOM_SOURCE_ID) await this._activateCustomSource();
    }

    async _activateCameraSource() {
        this._clearLocalObjectUrl();
        const nextParams = normalizeParams({
            ...this.params,
            sourceMode: 'static',
            mediaUrl: CAMERA_MEDIA_URL,
            mediaType: 'camera',
            sourceName: cameraSourceName(this.params),
            muted: true
        });
        // Windows native ownership must be settled before asking WebView2 for
        // the same device. loadStaticSource performs the appropriate acquisition.
        if (!this.nativeOutputCapabilities?.nativeCameraPreviewBridge) {
            await this._ensureCameraMixer(nextParams);
        }
        await this._switchStaticSource(nextParams);
    }

    async _activateCustomSource() {
        if (this.customTauriFile) {
            const meta = this.customSourceMeta || customSourceMetaFromTauriFile(this.customTauriFile);
            this.customSourceStatus = 'present';
            await this._switchStaticSource({
                sourceMode: 'static',
                mediaUrl: this.customTauriFile.url,
                mediaType: meta.mediaType,
                sourceName: meta.name
            }, { preserveBlob: true });
            return;
        }

        if (!this.customFile && this.customFileHandle) {
            const permission = typeof this.customFileHandle.requestPermission === 'function'
                ? await this.customFileHandle.requestPermission({ mode: 'read' }).catch(() => 'denied')
                : 'granted';
            if (permission === 'granted') await this._loadCustomFileFromHandle(this.customFileHandle);
            else this.customSourceStatus = permission === 'prompt' ? 'needs-access' : 'missing';
        }

        if (!this.customFile) {
            if (!this.customFileHandle) await this._openCustomFilePicker();
            this._renderSourceList();
            return;
        }

        const objectUrl = this._ensureCustomObjectUrl();
        if (!objectUrl) return;
        const meta = this.customSourceMeta || customSourceMetaFromFile(this.customFile);
        this.customSourceStatus = 'present';
        await this._switchStaticSource({
            sourceMode: 'static',
            mediaUrl: objectUrl,
            mediaType: meta.mediaType,
            sourceName: meta.name
        }, { preserveBlob: true });
    }

    async _switchStaticSource(sourceParams, options = {}) {
        if (!this.youtube?.owns(sourceParams.mediaUrl)) this.youtube?.leave({reset:true});
        this.sceneTransport.touch = null;
        if (!this.nativeOutputCapabilities?.nativeCameraPreviewBridge) {
            return this._switchStaticSourceNow(sourceParams, options);
        }
        const previous = this.nativeOutputSourceSwitchPromise || Promise.resolve();
        const pending = previous.catch(() => {}).then(() => this._switchStaticSourceNow(sourceParams, options));
        this.nativeOutputSourceSwitchPromise = pending;
        try { return await pending; }
        finally {
            if (this.nativeOutputSourceSwitchPromise === pending) this.nativeOutputSourceSwitchPromise = null;
        }
    }

    async _switchStaticSourceNow(sourceParams, options = {}) {
        if (!isTransportSource(sourceParams)) await this.videoIo.releaseInput();
        clearTimeout(this.rebuildTimer);
        if (this.nativeOutputCapabilities?.nativeCameraPreviewBridge) await this.nativeOutputOpenPromise;
        const resumeWtf = options.interruptTransition !== false
            ? await this._prepareForSourceSwitch()
            : false;
        const previousSourceMode = this.params.sourceMode;
        const previousWasCamera = isCameraParams(this.params);
        const nextParams = normalizeParams({
            ...this.params,
            ...sourceParams,
            sourceMode: 'static'
        }, { preserveBlob: options.preserveBlob !== false });
        const nextIsCamera = isCameraParams(nextParams);
        const sourceChanged = this.params.sourceMode !== nextParams.sourceMode ||
            this.params.mediaUrl !== nextParams.mediaUrl ||
            this.params.mediaType !== nextParams.mediaType;

        const handoffNative = Boolean(sourceChanged && this.nativeOutputActive
            && this.nativeOutputCapabilities?.nativeCameraPreviewBridge);
        try {
            if (handoffNative) {
                this.nativeOutputSourceSwitching = true;
                this.nativeOutputPendingPayload = null;
                await this.nativeOutputSyncPromise;
                this._stopNativeOutputMirror();
            }
            this.params = nextParams;
            this._syncInputs();
            this._persist();
            this._applyVisualState();
            this._syncPresetToolbar();
            this._renderSourceList();

            if (previousWasCamera && !nextIsCamera) this._stopCameraStream({ render: false });
            if (handoffNative) {
                this.nativeOutputCameraFallbackActive = false;
                if (nextIsCamera) {
                    await this._openNativeOutputWindow({ sourceSwitch: true, deferPreviewRestart: true });
                } else {
                    // This acknowledgement comes after the old native worker has
                    // relinquished capture, before any later camera switch starts.
                    const ok = await sendTauriOutputState(this._nativeOutputPayload());
                    this.nativeOutputActive = Boolean(ok);
                    this.nativeOutputExclusiveCameraActive = false;
                    this.nativeOutputSharedCameraActive = false;
                    this.nativeOutputSharedCameraAttempted = false;
                }
            }
            if (!sourceChanged && this.running) {
                if (resumeWtf) this._resumeWtfAfterSourceSwitch();
                return;
            }
            this.videoPaused = false;

            if (this.starting) {
                this.startToken++;
                this.starting = false;
                this.running = false;
                this.staticRuntime.destroy();
                this.streamRuntime.stop(false);
            }

            if (this.running && previousSourceMode === 'static') await this._restartStaticSourceFast({ mediaState: null });
            else if (this.running) await this.restart({ mediaState: null });
            else await this.start({ autoStart: true });
            if (resumeWtf) this._resumeWtfAfterSourceSwitch();
        } finally {
            if (handoffNative) {
                this.nativeOutputSourceSwitching = false;
                this._syncNativeOutputWindow();
            }
        }
    }

    async _prepareForSourceSwitch() {
        const resumeWtf = this.wtfActive;
        if (resumeWtf) this._stopWtf();
        if (!this.transitioning) return resumeWtf;
        this._cancelActiveTransition();
        await new Promise((resolve) => scheduleResponsiveFrame(resolve));
        return resumeWtf;
    }

    _cancelActiveTransition({ keepRenderer = false } = {}) {
        this.retainedTransitionRendererToken = keepRenderer ? this.transitionToken : null;
        this.transitionToken++;
        this.transitioning = false;
        this._hideTransitionLayer();
    }

    _resumeWtfAfterSourceSwitch() {
        if (this.wtfActive) return;
        requestAnimationFrame(() => {
            if (!this.wtfActive) this._startWtf();
        });
    }

    _reloadSource() {
        this._prepareForSourceSwitch()
            .catch((error) => console.warn('[Source] Transition interrupt failed:', error))
            .then((resumeWtf) => {
                if (isCameraParams(this.params)) this._stopCameraStream();
                return this.restart().then(() => resumeWtf);
            })
            .then((resumeWtf) => {
                if (resumeWtf) this._resumeWtfAfterSourceSwitch();
            })
            .catch((error) => {
                console.warn('[Source] Reload failed:', error);
            });
    }

    _handleControlInput(key) {
        const entry = this.controlInputs.get(key);
        if (!entry) return;
        const { input, config } = entry;
        if (config.type === 'checkbox') {
            this.params[key] = input.checked;
        } else if (config.type === 'device-list') {
            const checked = [...input.querySelectorAll('input[type="checkbox"]:checked')].map((item) => item.value);
            const selected = checked.filter(Boolean);
            this.params[key] = selected;
            this.params.cameraDeviceId = selected[0] || '';
            if (isCameraParams(this.params)) this.params.sourceName = cameraSourceName(this.params);
            this._syncCameraDeviceOptions();
        } else if (config.type === 'select') {
            this.params[key] = key === 'mode' ? Number(input.value) : input.value;
            if (key === 'cameraDeviceId') {
                this.params.cameraSelectedDeviceIds = input.value ? [input.value] : [];
                if (isCameraParams(this.params)) this.params.sourceName = cameraSourceName(this.params);
                this._syncCameraDeviceOptions();
            }
        } else if (config.type === 'text') {
            const raw = String(input.value || '');
            this.params[key] = key === 'customGlyphRamp'
                ? sanitizeGlyphRamp(raw, { maxScalars: config.maxScalars })
                : raw;
            if (key === 'customGlyphRamp') {
                const removed = Math.max(0, [...raw].length - [...this.params[key]].length);
                input.dataset.removedScalars = String(removed);
                input.title = removed
                    ? `${removed} unsupported or excess Unicode scalar${removed === 1 ? '' : 's'} removed`
                    : 'Up to 96 supported Unicode scalar values';
            }
            if (input.value !== this.params[key]) input.value = this.params[key];
        } else if (config.type === 'color') {
            this.params[key] = sanitizeHexColor(input.value, DEFAULT_PARAMS[key]);
        } else {
            const numeric = Number(input.value);
            this.params[key] = Number.isInteger(config.step) ? Math.round(numeric) : numeric;
        }
        if (key === 'advancedDensity' && !this.params.advancedDensity) {
            this.params.cols = Math.min(this.params.cols, normalColumnLimit(this.params));
            this._syncDensityControl();
            this._syncInputValues(['cols']);
        } else if (key === 'advancedDensity') {
            this._syncDensityControl();
        }
        if (key === 'codecQuality') {
            this.params.codecTolerance = CODEC_TOLERANCE[this.params.codecQuality] ?? this.params.codecTolerance;
        }
        this._syncControlValue(key);
        this._paramChanged(key, STRUCTURAL_KEYS.has(key));
    }

    _paramChanged(key, structural = false) {
        if (key === 'muted' || key === 'volume') this._syncVideoControls();
        if (key === 'touchEffect') this.sceneTransport.touch = null;
        // A direct control or MIDI edit owns the current value. Stop any preset
        // tween before its next frame can overwrite the edit; a live crossfade
        // keeps the incoming scene instead of restoring the outgoing renderer.
        if (this.transitioning && !SOURCE_PARAM_KEYS.has(key)) {
            this._cancelActiveTransition({ keepRenderer: true });
            this.activePresetId = null;
            this._renderPresets();
        }
        if (key === 'sceneSpeed' || key === 'sceneFreeze') setCycleTransportRate(this.sceneTransport, this.running && !this.params.sceneFreeze ? this.params.sceneSpeed : 0);
        if (key === 'paletteCycleSpeed') setCycleTransportRate(this.paletteCycleTransport, this.running ? this.params.paletteCycleSpeed : 0);
        this._persist();
        this._applyVisualState();
        this._syncPresetToolbar();
        if (!this.running) return;

        if (key === 'sourceMode') {
            this._prepareForSourceSwitch()
                .then((resumeWtf) => this.restart().then(() => resumeWtf))
                .then((resumeWtf) => {
                    if (resumeWtf) this._resumeWtfAfterSourceSwitch();
                })
                .catch((error) => console.warn('[Renderer] Source mode switch failed:', error));
            return;
        }

        if (this.params.sourceMode === 'stream') {
            if (key === 'codec') {
                this.restart();
                return;
            }
            this.streamRuntime.updateParams(this.params, key);
            return;
        }

        if (STATIC_REBUILD_KEYS.has(key) || structural) {
            clearTimeout(this.rebuildTimer);
            if (STATIC_SOURCE_KEYS.has(key)) {
                this._prepareForSourceSwitch()
                    .then((resumeWtf) => this.restart({ mediaState: null }).then(() => resumeWtf))
                    .then((resumeWtf) => {
                        if (resumeWtf) this._resumeWtfAfterSourceSwitch();
                    })
                    .catch((error) => console.warn('[Renderer] Source restart failed:', error));
                return;
            }
            const preserveStaticMedia = !STATIC_SOURCE_KEYS.has(key);
            this.rebuildTimer = setTimeout(() => this.restart({ preserveStaticMedia }), 250);
            return;
        }
        this._applyEffectiveRendererParams(this.renderParams(), key);
    }

    _playbackVideo() {
        if (!this.running || !isLikelyVideo(this.params)) return null;
        const source = this._staticMediaSource();
        return source?.isTauriRawVideo ? source : videoElementFromSource(source);
    }

    _syncVideoControls() {
        const video = this._playbackVideo();
        els.videoControls.hidden = !video;
        if (!video) return;
        els.videoPlayback.textContent = video.paused || video.ended ? 'Play' : 'Pause';
        const silent = this.params.muted || this.params.volume === 0;
        const silentVideo = video.isTauriRawVideo && !video.audio;
        els.videoMute.textContent = silentVideo ? 'No audio' : silent ? 'Unmute' : 'Mute';
        els.videoMute.disabled = els.videoVolume.disabled = Boolean(silentVideo);
        els.videoVolume.value = this.params.volume;
        els.videoVolume.title = Math.round(this.params.volume * 100) + '%';
    }

    async _toggleVideoPlayback() {
        const video = this._playbackVideo();
        if (!video) return;
        this.videoPaused = !video.paused && !video.ended;
        if (this.videoPaused) video.pause();
        else if (video.isTauriRawVideo) {
            if (video.ended) await this.restart();
            else await video.play();
        } else {
            await this._ensureStaticVideoPlayback({ replay:true });
        }
        this._syncVideoControls();
        this._syncNativeOutputWindow(this.renderParams(), 0, { force:true, gesture:true });
    }

    async _ensureStaticVideoPlayback({ replay = false } = {}) {
        const video = this._playbackVideo();
        if (!video || video.isTauriRawVideo || this.videoPaused || (video.ended && !replay)) return;

        const mutedBefore = Boolean(this.params.muted);
        video.volume = this.params.volume;
        video.loop = this._mediaLoop(this.params);
        video.muted = this.params.muted;

        const playback = await playVideoWithMutedFallback(video, this.params);
        const mutedInput = this.controlInputs.get('muted')?.input;
        if (playback.mutedFallback || mutedBefore !== Boolean(this.params.muted) || mutedInput?.checked !== Boolean(this.params.muted)) {
            this._syncInputs();
            this._persist();
        }
    }

    _scheduleStaticVideoPlaybackEnsure(reason = 'staticVideoPlayback') {
        if (!this.running || this.videoPaused || this.params.sourceMode !== 'static') return;
        const run = () => {
            const video = videoElementFromSource(this._staticMediaSource());
            if (!video || !video.paused || video.ended || this.videoPaused) return;
            this._ensureStaticVideoPlayback().catch((error) => {
                console.info(`[Renderer] Static video playback ensure failed (${reason}):`, error);
            });
        };
        run();
        [80, 250, 750, 1500].forEach((delay) => window.setTimeout(run, delay));
    }

    async start(options = {}) {
        if (this.running || this.starting) return;
        this.starting = true;
        const startedAt = performance.now();
        logMediaDiagnostic('[RendererStartup] begin');
        setCycleTransportRate(this.paletteCycleTransport, this.params.paletteCycleSpeed);
        setCycleTransportRate(this.sceneTransport, (this.params.sceneFreeze ? 0 : this.params.sceneSpeed));
        const token = ++this.startToken;
        els.overlay.classList.add('hidden');
        els.togglePlay.textContent = 'Stop';
        try {
            if (this.params.sourceMode === 'static') {
                await this.staticRuntime.start(this.params, options);
                if (token !== this.startToken) return;
                this.running = true;
                await this._ensureStaticVideoPlayback();
                this.setConnection(this._staticConnectionLabel());
            } else {
                this.staticRuntime.destroy();
                await this.streamRuntime.start(this.params, options);
                if (token !== this.startToken) return;
                this.running = true;
            }
            this._applyEffectiveRendererParams(this.renderParams());
            logMediaDiagnostic(`[RendererStartup] ready backend=${this.staticRuntime.getStats()?.backend || 'stream'} elapsedMs=${Math.round(performance.now() - startedAt)}`);
            scheduleResponsiveFrame(() => {
                void this._prewarmNativeOutputWindow().catch(error => console.info('[TauriOutput] Prewarm unavailable:', error));
            });
        } catch (error) {
            logMediaDiagnostic(`[RendererStartup] failed ${diagnosticErrorLabel(error)}`);
            setCycleTransportRate(this.paletteCycleTransport, 0);
            setCycleTransportRate(this.sceneTransport, 0);
            console.error(error);
            this.setConnection(error.message || 'Start failed');
            this.running = false;
            els.overlay.classList.remove('hidden');
            els.togglePlay.textContent = 'Start';
        } finally {
            if (token === this.startToken) this.starting = false;
        }
        this.updateMeters();
        if (this.popout && !this.popout.closed) {
            this._restartPopoutOutput().catch((error) => console.warn('[Popout] Restart failed:', error));
        }
    }

    stop() {
        this.youtube?.leave({resume:true});
        this.videoPaused = false;
        this.sceneTransport.touch = null;
        setCycleTransportRate(this.paletteCycleTransport, 0);
        setCycleTransportRate(this.sceneTransport, 0);
        if (this.nativeOutputActive) this._syncNativeOutputWindow(this.renderParams(), 0, { force: true });
        this.nativeOutputCameraRestoreToken++;
        this.nativeOutputCameraRestorePending = false;
        this.startToken++;
        this.starting = false;
        this.running = false;
        this._stopPopoutOutput();
        this._stopNativeOutputMirror();
        this.staticRuntime.destroy();
        this.streamRuntime.stop();
        if (isCameraParams(this.params)) this._stopCameraStream();
        els.togglePlay.textContent = 'Start';
        els.overlay.classList.remove('hidden');
        this.updateMeters();
    }

    async restart(options = {}) {
        if (!this.running) return;
        const mediaState = options.mediaState || (options.preserveStaticMedia ? this._captureStaticMediaState() : null);
        const canReuseStaticSource = this.params.sourceMode === 'static' &&
            (options.reuseStaticMedia || options.preserveStaticMedia || mediaState) &&
            this.staticRuntime.canReuseSource(this.params);

        if (canReuseStaticSource) {
            await this.staticRuntime.rebuildRenderer(this.params, options.rendererContext);
            await this._ensureStaticVideoPlayback();
            this.setConnection(this._staticConnectionLabel());
            this._applyEffectiveRendererParams(this.renderParams());
            this.updateMeters();
            if (this.popout && !this.popout.closed) {
                this._restartPopoutOutput().catch((error) => console.warn('[Popout] Restart failed:', error));
            }
            return;
        }

        this._stopPopoutOutput();
        this.staticRuntime.destroy();
        this.streamRuntime.stop(false);
        this.running = false;
        await this.start({ ...options, mediaState });
    }

    async _restartStaticSourceFast(options = {}) {
        if (!this.running || this.params.sourceMode !== 'static') {
            await this.restart(options);
            return;
        }

        const previousRuntime = this.staticRuntime;
        const previousLayer = previousRuntime.renderer?.canvas?.parentElement || null;
        if (previousLayer) previousLayer.style.zIndex = '2';

        const nextRuntime = new StaticRuntime(this);
        try {
            await nextRuntime.start(this.params, { ...options, preserveStage: true });
            this.staticRuntime = nextRuntime;
            previousRuntime.destroy({ clearStage: false });
            const nextLayer = nextRuntime.renderer?.canvas?.parentElement || null;
            if (nextLayer) nextLayer.style.zIndex = '';
            await this._ensureStaticVideoPlayback();
            this.setConnection(this._staticConnectionLabel());
            this._applyEffectiveRendererParams(this.renderParams());
            this.updateMeters();
            if (this.popout && !this.popout.closed) {
                this._restartPopoutOutput().catch((error) => console.warn('[Popout] Restart failed:', error));
            }
        } catch (error) {
            nextRuntime.destroy({ clearStage: false });
            if (previousLayer) previousLayer.style.zIndex = '';
            throw error;
        }
    }

    toggle() {
        if (this.running) this.stop();
        else this.start();
    }

    _fallbackToDefaultStatic() {
        if (this.params.sourceMode !== 'stream') return;
        this.streamRuntime.stop(false);
        this.staticRuntime.destroy();
        this.running = false;
        this.params = normalizeParams({
            ...this.params,
            ...defaultStaticSourceParams()
        });
        this._syncInputs();
        this._applyVisualState();
        this.start({ autoStart: true });
    }

    _staticConnectionLabel() {
        return isCameraParams(this.params) ? cameraSourceName(this.params) : 'Static media';
    }

    async openPopout() {
        if (this.videoIo.active) { await this._refreshOutputDisplays(); return this.videoIo.openPopout(); }
        await this._refreshOutputDisplays();

        if (this.popout && !this.popout.closed) {
            this.popout.focus();
            return;
        }

        if (this.nativeOutputActive) {
            await this._openNativeOutputWindow();
            return;
        }

        if (this._canUseNativeRenderOutputWindow() && await this._openNativeOutputWindow()) return;
        if (!isTauriRuntime() && this._openBrowserMirrorPopout()) return;
        if (await this._openNativeOutputWindow()) return;
        if (this._openBrowserMirrorPopout()) return;
        alert('Pop-out was blocked by the browser.');
    }

    _openBrowserMirrorPopout() {
        const win = window.open('', 'asciline-remix-popout', 'popup=yes,width=1280,height=720');
        if (!win) return false;

        this.popout = win;
        try { win.opener = null; } catch {}
        try {
            win.document.open();
            win.document.write(`<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>ASCII VJ Remix Output</title>
<style>
html,body{width:100%;height:100%;margin:0;overflow:hidden;background:#030405;color:#e6edf3;font-family:Inter,ui-sans-serif,system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
#mirror-stage,#mirror-canvas,#mirror-video{position:fixed;inset:0;width:100vw;height:100vh;background:#030405}
#mirror-stage{display:grid;place-items:center;overflow:hidden;padding:1vmin;box-sizing:border-box}
#mirror-stage canvas{display:block;width:auto!important;height:auto!important;max-width:98vw!important;max-height:98vh!important;object-fit:contain;image-rendering:pixelated}
#mirror-video{display:none;object-fit:contain}
body.is-fullscreen #mirror-stage{padding:0}
body.is-fullscreen #mirror-stage canvas{width:100vw!important;height:100vh!important;max-width:none!important;max-height:none!important}
#mirror-canvas{display:none}
.popout-bar{position:fixed;top:10px;right:10px;display:flex;gap:8px;opacity:.28;transition:opacity .15s ease}
.popout-bar:hover{opacity:1}
button{min-height:30px;border:1px solid #2a3440;border-radius:6px;background:#18202a;color:#e6edf3;padding:0 10px;font:12px/1 inherit;cursor:pointer}
button:hover{background:#202a35}
</style>
</head>
<body>
<div id="mirror-stage"></div>
<video id="mirror-video" muted autoplay playsinline></video>
<canvas id="mirror-canvas"></canvas>
<div class="popout-bar">
<button id="fullscreen-output" type="button">Fullscreen</button>
<button id="close-output" type="button">Close</button>
</div>
</body>
</html>`);
            win.document.close();
        } catch (error) {
            console.info('[Popout] Browser mirror window unavailable:', error);
            this.popout = null;
            try {
                win.close();
            } catch {}
            return false;
        }

        this.popoutStage = win.document.getElementById('mirror-stage');
        this.popoutVideo = win.document.getElementById('mirror-video');
        this.popoutCanvas = win.document.getElementById('mirror-canvas');
        this.popoutCtx = this.popoutCanvas.getContext('2d', { alpha: false });
        win.document.getElementById('fullscreen-output').addEventListener('click', () => {
            win.document.documentElement.requestFullscreen?.().catch(() => {});
        });
        win.document.addEventListener('fullscreenchange', () => {
            win.document.body.classList.toggle('is-fullscreen', Boolean(win.document.fullscreenElement));
        });
        win.document.getElementById('close-output').addEventListener('click', () => this._closePopout());
        win.addEventListener('beforeunload', () => this._closePopout(false), { once: true });

        this._updatePopoutButton();
        this._restartPopoutOutput().catch((error) => console.warn('[Popout] Start failed:', error));
        this._placePopoutOnExternalScreen(win);
        return true;
    }

    _canUseNativeOutputWindow() {
        return isTauriRuntime();
    }

    _canUseNativeRenderOutputWindow(params = this.params) {
        if (!this._canUseNativeOutputWindow()) return false;
        if (effectsEnabled(params) && STATIC_CANVAS_BACKENDS.has(params.backend)) return false;
        if (params?.sourceMode !== 'static') return false;
        if (isCameraParams(params)) return false;
        if (String(params?.mediaUrl || '').startsWith('blob:')) return false;
        return Boolean(params?.mediaUrl);
    }

    _canUseNativeCameraOutputWindow(params = this.params) {
        if (!this._canUseNativeOutputWindow()) return false;
        if (effectsEnabled(params) && STATIC_CANVAS_BACKENDS.has(params.backend)) return false;
        if (!isCameraParams(params)) return false;
        if (this._shouldMirrorNativeCameraOutput(params)) return false;
        return selectedCameraCount(params) === 1;
    }

    _shouldMirrorNativeCameraOutput(params = this.params) {
        return shouldMirrorNativeCameraOutput(params, this.nativeOutputCapabilities);
    }

    _nativeOutputGlyphMode(params = this.renderParams()) {
        return nativeOutputGlyphMode(params);
    }

    _nativeCameraOutputMeta(params = this.params) {
        if (this.nativeOutputCameraFallbackActive) return null;
        if (!this._canUseNativeCameraOutputWindow(params)) return null;
        const selectedIds = selectedCameraDeviceIds(params);
        const selectedLabels = selectedIds
            .filter((id) => String(id || '').trim())
            .map((id) => this._cameraDeviceLabel(id))
            .filter((label) => label && label !== 'Selected camera' && label !== 'Camera 1');
        const stream = selectedIds[0] ? this.cameraStreams.get(selectedIds[0]) : this._firstCameraStream();
        const settings = stream?.getVideoTracks?.()[0]?.getSettings?.() || {};
        const key = cameraConstraintKey(params);
        const cached = this.nativeOutputCameraMeta?.key === key ? this.nativeOutputCameraMeta : null;
        const meta = {
            deviceLabel: selectedLabels[0] || '',
            selectedLabels,
            captureWidth: Number(settings.width || 0) || cached?.captureWidth || null,
            captureHeight: Number(settings.height || 0) || cached?.captureHeight || null
        };
        if (this.nativeOutputCapabilities?.nativeCameraPreviewBridge) this.nativeOutputCameraMeta = { ...meta, key };
        return meta;
    }

    _nativeOutputParams(params, cameraMeta = this._nativeCameraOutputMeta(this.params)) {
        const source = this._staticMediaSource();
        const effective = effectiveGridParams(
            params,
            cameraMeta?.captureWidth || source?.width || 1920,
            cameraMeta?.captureHeight || source?.height || 1080,
            'webgpu'
        );
        return {
            ...effective,
            ...paletteCycleParams(params, this.paletteCycleTransport),
            ...spatialParams(params, this.sceneTransport),
            sceneClockMs: cycleNowMs(),
            sceneResetId: this.sceneResetId,
            sceneTouch: this.sceneTransport.touch ?? null,
            sceneView: this.sceneTransport.view ?? null,
            paletteColors: paletteById(params.paletteId)?.colors || [],
            paletteCycleRanges: paletteById(params.paletteId)?.cycleRanges || [],
            paletteCycleClockMs: cycleNowMs(),
            glyphMode: this._nativeOutputGlyphMode(params),
            charsetRamp: characterSetChars(params.charset, params.customGlyphRamp),
            sourceMode: this.params.sourceMode,
            mediaUrl: this.params.mediaUrl,
            mediaType: this.params.mediaType,
            sourceName: this.params.sourceName,
            loop: this._mediaLoop(this.params),
            muted: this.params.muted,
            volume: this.params.volume,
            cameraDeviceLabel: cameraMeta?.deviceLabel || '',
            cameraSelectedDeviceLabels: cameraMeta?.selectedLabels || [],
            cameraResolution: this.params.cameraResolution,
            cameraCaptureWidth: cameraMeta?.captureWidth || null,
            cameraCaptureHeight: cameraMeta?.captureHeight || null,
            cameraFps: this.params.cameraFps,
            cameraMirror: cameraMeta ? this.params.cameraMirror : null,
            mirrorX: cameraMeta ? Boolean(this.params.cameraMirror) : Boolean(params.mirrorX),
            // The app already resolves WTF into concrete transition params; native-side WTF would double-modulate Pop Out.
            nativeWtfActive: false,
            wtfVisibilityGuard: Boolean(this.wtfActive),
            // Audio is also resolved above, including the shared release envelope.
            audioReactiveActive: false,
            audioReactiveSource: this.audioReactive.source,
            audioReactivePreset: this.audioReactive.preset,
            audioReactiveSensitivity: this.audioReactive.sensitivity,
            audioReactiveBeatAmount: this.audioReactive.beatAmount,
            audioReactiveBassAmount: this.audioReactive.bassAmount,
            audioReactiveMidAmount: this.audioReactive.midAmount,
            audioReactiveTrebleAmount: this.audioReactive.trebleAmount,
            audioReactiveFluxAmount: this.audioReactive.fluxAmount,
            audioReactivePresenceAmount: this.audioReactive.presenceAmount,
            audioReactiveDensityDampening: this.audioReactive.densityDampening,
            audioReactiveNoiseFloor: this.audioReactive.noiseFloor
        };
    }

    _nativeOutputPayload(params = this.renderParams(), transition = null) {
        const cameraMeta = this._nativeCameraOutputMeta(this.params);
        // Armed transitions carry base endpoints and run without parameter IPC.
        // Keep their native audio response; ordinary updates are already modulated.
        const audioReactiveActive = Boolean(transition && this.audioReactiveRuntime?.active);
        const outputMode = cameraMeta
            ? 'native-camera'
            : this._canUseNativeRenderOutputWindow(this.params)
                ? 'static'
                : 'mirror';
        return {
            outputMode,
            allowCameraMirrorFallback: Boolean(
                outputMode === 'native-camera'
                && this.nativeOutputCapabilities?.nativeCameraMirrorFallback
            ),
            label: this.params.sourceName || sourceNameFromUrl(this.params.mediaUrl),
            nativeSourceId: this._nativeOutputSourceId(),
            params: { ...this._nativeOutputParams(params, cameraMeta), audioReactiveActive },
            mediaState: outputMode === 'static' ? this._captureStaticMediaState() : null,
            transition: transition ? {
                kind: transition.kind,
                startAtUnixMs: transition.startAtUnixMs,
                durationMs: transition.durationMs,
                fromParams: { ...this._nativeOutputParams(transition.fromParams, cameraMeta), audioReactiveActive }
            } : null
        };
    }

    _nativeOutputSourceId() {
        if (this.youtube?.owns(this.params.mediaUrl)) return this.youtube.file.id;
        if (this.customTauriFile?.id && this.params.mediaUrl === this.customTauriFile.url) {
            return this.customTauriFile.id;
        }
        return null;
    }

    async _openNativeOutputWindow(options = {}) {
        if (!this.nativeOutputCapabilities?.nativeCameraPreviewBridge) return this._openNativeOutputWindowNow(options);
        if (!options.sourceSwitch) await this.nativeOutputSourceSwitchPromise;
        if (this.nativeOutputOpenPromise) return this.nativeOutputOpenPromise;
        const pending = this._openNativeOutputWindowNow(options);
        this.nativeOutputOpenPromise = pending;
        try { return await pending; }
        finally { if (this.nativeOutputOpenPromise === pending) this.nativeOutputOpenPromise = null; }
    }

    async _openNativeOutputWindowNow(options = {}) {
        if (!this._canUseNativeOutputWindow()) return false;
        const outputAlreadyActive = this.nativeOutputActive && !options.sourceSwitch;
        const previousCameraFallbackActive = this.nativeOutputCameraFallbackActive;
        const previousExclusiveCameraActive = this.nativeOutputExclusiveCameraActive;
        const previousSharedCameraAttempted = this.nativeOutputSharedCameraAttempted;
        const previousSharedCameraActive = this.nativeOutputSharedCameraActive;
        const previousSharedCameraFailureReason = this.nativeOutputSharedCameraFailureReason;
        let exclusiveCameraReleased = Boolean(
            outputAlreadyActive && previousExclusiveCameraActive
        );
        try {
            this.nativeOutputCameraRestoreToken++;
            this.nativeOutputCameraRestorePending = false;
            if (!outputAlreadyActive) {
                this.nativeOutputCameraFallbackActive = false;
                this.nativeOutputExclusiveCameraActive = false;
                this.nativeOutputSharedCameraAttempted = false;
                this.nativeOutputSharedCameraActive = false;
                this.nativeOutputSharedCameraFailureReason = '';
            }
            const payload = this._nativeOutputPayload();
            const cameraOwnership = nativeCameraOwnershipPolicy(
                this.params,
                this.nativeOutputCapabilities,
                true
            );
            if (!outputAlreadyActive && cameraOwnership.releaseBeforeOpen) {
                this._stopCameraStream({ render: false });
                exclusiveCameraReleased = true;
            }
            const openOptions = {
                outputDisplay: this.outputDisplay,
                onClosed: () => {
                    const restoreExclusiveCamera = this.nativeOutputExclusiveCameraActive;
                    this.nativeOutputActive = false;
                    this.nativeOutputCameraFallbackActive = false;
                    this.nativeOutputExclusiveCameraActive = false;
                    this.nativeOutputSharedCameraAttempted = false;
                    this.nativeOutputSharedCameraActive = false;
                    this._resetNativeOutputSyncState();
                    this._stopNativeOutputMirror();
                    this._applyMainPreviewRendererParams(this.renderParams(), 'nativeOutputClosed');
                    this._updatePopoutButton();
                    if (restoreExclusiveCamera) {
                        void this._restoreCameraPreviewAfterNativeOutput();
                    }
                }
            };
            let opened = false;
            if (!outputAlreadyActive && cameraOwnership.retryExclusive) {
                this.nativeOutputSharedCameraAttempted = true;
                opened = await openTauriOutputWindow(payload, {
                    ...openOptions,
                    deferCameraFallback: true
                });
                this.nativeOutputSharedCameraActive = Boolean(opened);
                if (!opened) {
                    this.nativeOutputSharedCameraFailureReason = getTauriOutputDiagnostics()
                        .nativeCameraFailureReason || 'Windows shared camera capture was unavailable';
                    this._stopCameraStream({ render: false });
                    exclusiveCameraReleased = true;
                }
            }
            if (!opened) {
                opened = await openTauriOutputWindow(payload, {
                    ...openOptions,
                    preserveCameraFailureReason: this.nativeOutputSharedCameraAttempted
                });
            }
            this.nativeOutputActive = Boolean(opened);
            if (outputAlreadyActive && opened) {
                this.nativeOutputCameraFallbackActive = previousCameraFallbackActive;
                this.nativeOutputExclusiveCameraActive = previousExclusiveCameraActive;
                this.nativeOutputSharedCameraAttempted = previousSharedCameraAttempted;
                this.nativeOutputSharedCameraActive = previousSharedCameraActive;
                this.nativeOutputSharedCameraFailureReason = previousSharedCameraFailureReason;
            } else {
                this.nativeOutputCameraFallbackActive = Boolean(
                    opened && isCameraParams(this.params) && payload.outputMode === 'mirror'
                );
                this.nativeOutputExclusiveCameraActive = Boolean(
                    opened && exclusiveCameraReleased && payload.outputMode === 'native-camera'
                );
                this.nativeOutputSharedCameraActive = Boolean(
                    opened
                    && this.nativeOutputSharedCameraAttempted
                    && !exclusiveCameraReleased
                    && payload.outputMode === 'native-camera'
                );
            }
            if (opened && exclusiveCameraReleased && payload.outputMode === 'mirror' && !options.deferPreviewRestart) {
                await this._restoreCameraPreviewAfterNativeOutput();
            }
            this.nativeOutputLastSync = performance.now();
            this._updatePopoutButton();
            if (opened) {
                if (this.nativeOutputExclusiveCameraActive
                    && !options.deferPreviewRestart
                    && this.nativeOutputCapabilities?.nativeCameraPreviewBridge
                    && (!outputAlreadyActive || !this.staticRuntime.source?.isNativeOutputPreview)) {
                    if (this.running) await this.restart();
                    else await this.start({ autoStart: true });
                }
                this._applyMainPreviewRendererParams(this.renderParams(), 'nativeOutputOpen');
                this._scheduleStaticVideoPlaybackEnsure('nativeOutputOpen');
                this._syncNativeOutputMode(payload.outputMode);
                return true;
            }
        } catch (error) {
            console.warn('[TauriOutput] Native output failed, falling back to browser pop-out:', error);
            this.nativeOutputActive = false;
            this.nativeOutputCameraFallbackActive = false;
            this.nativeOutputExclusiveCameraActive = false;
            this.nativeOutputSharedCameraAttempted = false;
            this.nativeOutputSharedCameraActive = false;
            this._resetNativeOutputSyncState();
            this._stopNativeOutputMirror();
            this._applyMainPreviewRendererParams(this.renderParams(), 'nativeOutputFailed');
            this._updatePopoutButton();
        }
        if (exclusiveCameraReleased && !this.nativeOutputActive && !options.deferPreviewRestart) {
            await this._restoreCameraPreviewAfterNativeOutput();
        }
        return false;
    }

    async _restoreCameraPreviewAfterNativeOutput() {
        if (!isCameraParams(this.params)) return false;
        if (this.nativeOutputActive && !this.nativeOutputCameraFallbackActive) return false;

        const token = ++this.nativeOutputCameraRestoreToken;
        const retryDelays = [0, 160, 500];
        this.nativeOutputCameraRestorePending = true;
        try {
            for (const delay of retryDelays) {
                if (delay) await new Promise((resolve) => window.setTimeout(resolve, delay));
                if (token !== this.nativeOutputCameraRestoreToken
                    || !isCameraParams(this.params)
                    || (this.nativeOutputActive && !this.nativeOutputCameraFallbackActive)) {
                    return false;
                }

                this.nativeOutputCameraRestoreAttemptCount++;
                if (this.running) await this.restart();
                else await this.start({ autoStart: true });
                if (this.running && this.cameraStatus === 'ready' && this._cameraStreamActive()) {
                    this.nativeOutputCameraRestoreOkCount++;
                    return true;
                }
            }

            this.nativeOutputCameraRestoreFailedCount++;
            console.warn(
                '[Camera] Preview restore after native output failed:',
                this.cameraError || this.cameraStatus || 'camera did not reopen'
            );
            return false;
        } finally {
            if (token === this.nativeOutputCameraRestoreToken) {
                this.nativeOutputCameraRestorePending = false;
            }
        }
    }

    async _prewarmNativeOutputWindow() {
        if (!isTauriRuntime() || this.nativeGpuPrewarmed) return false;
        this.nativeGpuPrewarmed = true;
        await getTauriNativeOutputCapabilities(true);
        return true;
    }

    _syncNativeOutputWindow(params = this.renderParams(), minIntervalMs = 0, options = {}) {
        if (this.nativeOutputSourceSwitching) return;
        if (!this.nativeOutputActive || !this._canUseNativeOutputWindow()) return;
        const transition = options.gesture ? this.nativeOutputTransition : null;
        if (!options.force && (this.nativeOutputTransitionArming || (this.nativeOutputTransition && !transition))) return;
        // A live gesture updates both endpoints without changing the fade clock.
        const payload = this._nativeOutputPayload(transition?.toParams ?? params, transition);
        this.nativeOutputPendingPayload = payload;
        this.nativeOutputPendingMinInterval = Math.max(0, Number(minIntervalMs) || 0);
        this._flushNativeOutputWindowSync();
    }

    _flushNativeOutputWindowSync() {
        if (this.nativeOutputSourceSwitching) return;
        if (!this.nativeOutputActive || !this._canUseNativeOutputWindow()) {
            this._resetNativeOutputSyncState();
            return;
        }
        if (this.nativeOutputSyncInFlight || !this.nativeOutputPendingPayload) return;
        const now = performance.now();
        const minIntervalMs = this.nativeOutputPendingMinInterval;
        if (minIntervalMs > 0 && now - this.nativeOutputLastSync < minIntervalMs) {
            if (!this.nativeOutputSyncTimer) {
                const delay = Math.max(0, minIntervalMs - (now - this.nativeOutputLastSync));
                this.nativeOutputSyncTimer = window.setTimeout(() => {
                    this.nativeOutputSyncTimer = null;
                    this._flushNativeOutputWindowSync();
                }, delay);
            }
            return;
        }
        const payload = this.nativeOutputPendingPayload;
        this.nativeOutputPendingPayload = null;
        this.nativeOutputPendingMinInterval = 0;
        this.nativeOutputLastSync = now;
        this.nativeOutputSyncInFlight = true;
        const syncStartedAt = performance.now();
        this.nativeOutputSyncAttemptCount++;
        this.nativeOutputSyncPromise = sendTauriOutputState(payload).then((ok) => {
            if (!ok) {
                const restoreExclusiveCamera = this.nativeOutputExclusiveCameraActive;
                this.nativeOutputSyncFailedCount++;
                this.nativeOutputActive = false;
                this.nativeOutputExclusiveCameraActive = false;
                this.nativeOutputSharedCameraActive = false;
                this._resetNativeOutputSyncState();
                this._stopNativeOutputMirror();
                this._applyMainPreviewRendererParams(this.renderParams(), 'nativeOutputLost');
                if (restoreExclusiveCamera) {
                    void this._restoreCameraPreviewAfterNativeOutput();
                }
            } else {
                this.nativeOutputSyncOkCount++;
                this.nativeOutputLastSyncElapsedMs = performance.now() - syncStartedAt;
                const video = videoElementFromSource(this._staticMediaSource());
                if (video?.paused && !video.ended) this._scheduleStaticVideoPlaybackEnsure('nativeOutputSync');
                this._syncNativeOutputMode(payload.outputMode);
            }
            this._updatePopoutButton();
        }).finally(() => {
            this.nativeOutputSyncInFlight = false;
            if (this.nativeOutputPendingPayload) {
                this._flushNativeOutputWindowSync();
            }
        });
    }

    _resetNativeOutputSyncState() {
        if (this.nativeOutputSyncTimer) {
            window.clearTimeout(this.nativeOutputSyncTimer);
            this.nativeOutputSyncTimer = null;
        }
        this.nativeOutputPendingPayload = null;
        this.nativeOutputPendingMinInterval = 0;
        this.nativeOutputSyncInFlight = false;
        this.nativeOutputTransition = null;
        this.nativeOutputTransitionArming = false;
    }

    async _armNativeOutputTransition(from, to, durationMs, kind, token) {
        const audioRevision = this.audioReactiveRevision;
        const localStart = () => {
            const startAtUnixMs = Date.now();
            setCycleTransportRate(this.paletteCycleTransport, this.running ? to.paletteCycleSpeed : 0, cycleNowMs(), durationMs);
            setCycleTransportRate(this.sceneTransport, this.running ? (to.sceneFreeze ? 0 : to.sceneSpeed) : 0, cycleNowMs(), durationMs);
            return { armed: false, startAtUnixMs };
        };
        if (this.videoIo.active) {
            const result = localStart();
            this.videoIo.transition = { kind, startAtUnixMs: result.startAtUnixMs, durationMs, fromParams: from };
            return result;
        }
        if (this.nativeOutputSourceSwitching) return localStart();
        if (!this.nativeOutputActive || !this._canUseNativeOutputWindow()) {
            return localStart();
        }

        this.nativeOutputTransitionArming = true;
        const waitDeadline = performance.now() + 750;
        while (this.nativeOutputSyncInFlight && performance.now() < waitDeadline) {
            await new Promise((resolve) => window.setTimeout(resolve, 1));
        }
        if (token !== this.transitionToken || this.nativeOutputSyncInFlight) {
            this.nativeOutputTransitionArming = false;
            return localStart();
        }

        if (this.nativeOutputSyncTimer) {
            window.clearTimeout(this.nativeOutputSyncTimer);
            this.nativeOutputSyncTimer = null;
        }
        this.nativeOutputPendingPayload = null;
        this.nativeOutputPendingMinInterval = 0;

        const startAtUnixMs = Date.now() + NATIVE_OUTPUT_TRANSITION_LEAD_MS;
        setCycleTransportRate(this.paletteCycleTransport, this.running ? to.paletteCycleSpeed : 0, cycleNowMs() + NATIVE_OUTPUT_TRANSITION_LEAD_MS, durationMs);
        setCycleTransportRate(this.sceneTransport, this.running ? (to.sceneFreeze ? 0 : to.sceneSpeed) : 0, cycleNowMs() + NATIVE_OUTPUT_TRANSITION_LEAD_MS, durationMs);
        const payload = this._nativeOutputPayload(to, {
            kind,
            startAtUnixMs,
            durationMs,
            fromParams: from
        });
        const syncStartedAt = performance.now();
        this.nativeOutputSyncInFlight = true;
        this.nativeOutputSyncAttemptCount++;
        this.nativeOutputTransitionArmAttemptCount++;
        let restoreExclusiveCamera = false;
        let ok = false;
        try {
            this.nativeOutputSyncPromise = sendTauriOutputState(payload);
            ok = await this.nativeOutputSyncPromise;
            if (ok) {
                this.nativeOutputSyncOkCount++;
                this.nativeOutputTransitionArmOkCount++;
                this.nativeOutputLastSyncElapsedMs = performance.now() - syncStartedAt;
            } else {
                restoreExclusiveCamera = this.nativeOutputExclusiveCameraActive;
                this.nativeOutputSyncFailedCount++;
                this.nativeOutputTransitionArmFailedCount++;
                this.nativeOutputActive = false;
                this.nativeOutputExclusiveCameraActive = false;
                this.nativeOutputSharedCameraActive = false;
            }
        } finally {
            this.nativeOutputSyncInFlight = false;
            this.nativeOutputTransitionArming = false;
        }

        if (!ok || token !== this.transitionToken) {
            if (!ok) {
                this._stopNativeOutputMirror();
                this._applyMainPreviewRendererParams(this.renderParams(), 'nativeOutputLost');
                this._updatePopoutButton();
                if (restoreExclusiveCamera) {
                    void this._restoreCameraPreviewAfterNativeOutput();
                }
            }
            return localStart();
        }

        this.nativeOutputTransition = { token, kind, startAtUnixMs, durationMs, fromParams: from, toParams: to };
        if (audioRevision !== this.audioReactiveRevision) {
            this._finishNativeOutputTransition(token, this.renderParams());
        }
        return { armed: true, startAtUnixMs };
    }

    _finishNativeOutputTransition(token, params = this.renderParams()) {
        if (this.nativeOutputTransition?.token !== token) return;
        this.nativeOutputTransition = null;
        this._syncNativeOutputWindow(params, 0, { force: true });
    }

    _syncNativeOutputMode(outputMode = this._nativeOutputPayload().outputMode) {
        if (!this.nativeOutputActive) return;
        if (outputMode === 'mirror') {
            this._startNativeOutputMirror();
        } else {
            this._stopNativeOutputMirror();
        }
    }

    _startNativeOutputMirror() {
        if (!this.nativeOutputActive) {
            this._stopNativeOutputMirror();
            return;
        }
        if (this.nativeOutputMirrorRaf) return;

        this.nativeOutputMirrorStats = this._newNativeOutputMirrorStats();

        const canvas = this.nativeOutputMirrorCanvas || document.createElement('canvas');
        const ctx = canvas.getContext('2d', {
            alpha: false,
            desynchronized: true,
            willReadFrequently: true
        });
        if (!ctx) return;
        this.nativeOutputMirrorCanvas = canvas;

        let lastFrameAt = 0;
        this._pushNativeOutputMirrorFrame(ctx, canvas, performance.now(), { force: true }).catch((error) => {
            console.info('[TauriOutput] Initial mirror frame failed:', error);
        });

        const draw = async (now) => {
            this.nativeOutputMirrorRaf = requestAnimationFrame(draw);
            if (!this.nativeOutputActive) {
                this._stopNativeOutputMirror();
                return;
            }

            const params = this.renderParams();
            const fps = nativeMirrorTargetFps(params.fps, this.nativeOutputCameraFallbackActive);
            this.nativeOutputMirrorStats.targetFps = fps;
            if (now - lastFrameAt < 1000 / fps) return;
            if (this.nativeOutputMirrorBusy) {
                this.nativeOutputMirrorStats.busySkips++;
                return;
            }
            lastFrameAt = now;
            await this._pushNativeOutputMirrorFrame(ctx, canvas, now);
        };

        this.nativeOutputMirrorRaf = requestAnimationFrame(draw);
    }

    _canvasToDataUrlAsync(canvas, type, quality) {
        return new Promise((resolve, reject) => {
            if (!canvas.toBlob) {
                try {
                    resolve(canvas.toDataURL(type, quality));
                } catch (error) {
                    reject(error);
                }
                return;
            }
            canvas.toBlob((blob) => {
                if (!blob) {
                    reject(new Error('Mirror frame encoding failed'));
                    return;
                }
                const reader = new FileReader();
                reader.onload = () => resolve(String(reader.result || ''));
                reader.onerror = () => reject(reader.error || new Error('Mirror frame read failed'));
                reader.readAsDataURL(blob);
            }, type, quality);
        });
    }

    async _pushNativeOutputMirrorFrame(ctx, canvas, now = performance.now(), options = {}) {
        if (this.nativeOutputMirrorBusy && !options.force) {
            this.nativeOutputMirrorStats.busySkips++;
            return false;
        }
        const stats = this.nativeOutputMirrorStats;
        stats.attempts++;
        stats.targetFps = nativeMirrorTargetFps(
            this.renderParams().fps,
            this.nativeOutputCameraFallbackActive
        );
        const params = this.renderParams();
        const source = this._activeRenderSurface();
        const sourceWidth = source?.videoWidth || source?.naturalWidth || source?.width || 0;
        const sourceHeight = source?.videoHeight || source?.naturalHeight || source?.height || 0;
        if (!source || sourceWidth <= 0 || sourceHeight <= 0) {
            stats.sourceSkips++;
            return false;
        }

        const { width, height } = nativeMirrorFrameSize(
            sourceWidth,
            sourceHeight,
            this.nativeOutputCameraFallbackActive,
            Boolean(options.force)
        );
        if (canvas.width !== width || canvas.height !== height) {
            canvas.width = width;
            canvas.height = height;
        }

        const totalStartedAt = performance.now();
        this.nativeOutputMirrorBusy = true;
        try {
            const readbackStartedAt = performance.now();
            ctx.imageSmoothingEnabled = Boolean(params.smoothing);
            ctx.fillStyle = '#030405';
            ctx.fillRect(0, 0, width, height);
            ctx.drawImage(source, 0, 0, width, height);
            stats.captured++;
            stats.lastWidth = width;
            stats.lastHeight = height;
            const seq = ++this.nativeOutputMirrorSeq;
            this.nativeOutputMirrorSendPending = true;
            this.nativeOutputMirrorLastSendStart = performance.now();
            const label = this.params.sourceName || sourceNameFromUrl(this.params.mediaUrl) || 'Live output';
            let ok = null;
            try {
                const pixels = ctx.getImageData(0, 0, width, height);
                const readbackElapsedMs = performance.now() - readbackStartedAt;
                stats.rawReadbacks++;
                stats.lastReadbackMs = readbackElapsedMs;
                stats.totalReadbackMs += readbackElapsedMs;
                stats.maxReadbackMs = Math.max(stats.maxReadbackMs, readbackElapsedMs);
                stats.rawBytes += pixels.data.byteLength;
                const sendStartedAt = performance.now();
                ok = await sendTauriOutputPixels({
                    seq,
                    width,
                    height,
                    rgba: new Uint8Array(pixels.data.buffer),
                    smoothing: Boolean(params.smoothing),
                    label
                });
                const sendElapsedMs = performance.now() - sendStartedAt;
                stats.lastSendMs = sendElapsedMs;
                stats.totalSendMs += sendElapsedMs;
                stats.maxSendMs = Math.max(stats.maxSendMs, sendElapsedMs);
                if (ok !== null) stats.transport = 'raw-rgba';
            } catch (error) {
                console.info('[TauriOutput] Raw mirror pixels unavailable:', error);
            }
            if (ok === null) {
                stats.encodedFallbacks++;
                const sendStartedAt = performance.now();
                let dataUrl = await this._canvasToDataUrlAsync(canvas, 'image/webp', options.force ? 0.72 : 0.58);
                if (!String(dataUrl).startsWith('data:image/webp')) {
                    dataUrl = await this._canvasToDataUrlAsync(canvas, 'image/jpeg', options.force ? 0.72 : 0.58);
                }
                ok = await sendTauriOutputFrame({
                    seq,
                    dataUrl,
                    width,
                    height,
                    smoothing: Boolean(params.smoothing),
                    label
                });
                const sendElapsedMs = performance.now() - sendStartedAt;
                stats.lastSendMs = sendElapsedMs;
                stats.totalSendMs += sendElapsedMs;
                stats.maxSendMs = Math.max(stats.maxSendMs, sendElapsedMs);
                stats.transport = 'encoded-image';
            }
            if (seq === this.nativeOutputMirrorSeq) this.nativeOutputMirrorSendPending = false;
            if (ok) stats.accepted++;
            else stats.rejected++;
            const totalElapsedMs = performance.now() - totalStartedAt;
            stats.lastTotalMs = totalElapsedMs;
            stats.totalElapsedMs += totalElapsedMs;
            stats.maxTotalMs = Math.max(stats.maxTotalMs, totalElapsedMs);
            if (!ok) {
                this.nativeOutputActive = false;
                this._stopNativeOutputMirror();
                this._updatePopoutButton();
            }
            return Boolean(ok);
        } catch (error) {
            console.info('[TauriOutput] Mirror frame failed:', error);
            return false;
        } finally {
            this.nativeOutputMirrorBusy = false;
            if (performance.now() - this.nativeOutputMirrorLastSendStart > 1200) {
                this.nativeOutputMirrorSendPending = false;
            }
        }
    }

    _stopNativeOutputMirror() {
        if (this.nativeOutputMirrorRaf) cancelAnimationFrame(this.nativeOutputMirrorRaf);
        this.nativeOutputMirrorRaf = null;
        this.nativeOutputMirrorBusy = false;
        this.nativeOutputMirrorSendPending = false;
        if (!this.nativeOutputMirrorStats.stoppedAtMs) {
            this.nativeOutputMirrorStats.stoppedAtMs = performance.now();
        }
    }

    _nativeOutputPreviewDiagnostics() {
        if (this.nativeOutputPreviewSource?.diagnostics) {
            return this.nativeOutputPreviewSource.diagnostics();
        }
        return {
            active: false,
            transport: 'none',
            targetFps: 0,
            acceptedFps: 0,
            polls: 0,
            emptyPolls: 0,
            frames: 0,
            errors: 0,
            sourceWidth: 0,
            sourceHeight: 0,
            width: 0,
            height: 0,
            encodedKiBPerSecond: 0,
            readMs: { last: 0, average: 0, max: 0 },
            encodeMs: { last: 0, average: 0, max: 0 },
            decodeMs: { last: 0, average: 0, max: 0 }
        };
    }

    _newNativeOutputMirrorStats() {
        return {
            startedAtMs: performance.now(),
            stoppedAtMs: 0,
            targetFps: 0,
            attempts: 0,
            busySkips: 0,
            sourceSkips: 0,
            captured: 0,
            rawReadbacks: 0,
            accepted: 0,
            rejected: 0,
            encodedFallbacks: 0,
            rawBytes: 0,
            lastWidth: 0,
            lastHeight: 0,
            lastReadbackMs: 0,
            totalReadbackMs: 0,
            maxReadbackMs: 0,
            lastSendMs: 0,
            totalSendMs: 0,
            maxSendMs: 0,
            lastTotalMs: 0,
            totalElapsedMs: 0,
            maxTotalMs: 0,
            transport: 'none'
        };
    }

    _nativeOutputMirrorDiagnostics() {
        const stats = this.nativeOutputMirrorStats || this._newNativeOutputMirrorStats();
        const endedAtMs = stats.stoppedAtMs || performance.now();
        const elapsedSeconds = Math.max(0, (endedAtMs - stats.startedAtMs) / 1000);
        const average = (total, count) => count > 0 ? total / count : 0;
        const rounded = (value) => Math.round(Math.max(0, Number(value) || 0) * 100) / 100;
        return {
            active: Boolean(this.nativeOutputMirrorRaf && this.nativeOutputActive),
            transport: stats.transport,
            targetFps: rounded(stats.targetFps),
            acceptedFps: rounded(elapsedSeconds > 0 ? stats.accepted / elapsedSeconds : 0),
            attempts: stats.attempts,
            captured: stats.captured,
            accepted: stats.accepted,
            rejected: stats.rejected,
            busySkips: stats.busySkips,
            sourceSkips: stats.sourceSkips,
            encodedFallbacks: stats.encodedFallbacks,
            width: stats.lastWidth,
            height: stats.lastHeight,
            rawMiBPerSecond: rounded(elapsedSeconds > 0 ? stats.rawBytes / 1048576 / elapsedSeconds : 0),
            readbackMs: {
                last: rounded(stats.lastReadbackMs),
                average: rounded(average(stats.totalReadbackMs, stats.rawReadbacks)),
                max: rounded(stats.maxReadbackMs)
            },
            sendMs: {
                last: rounded(stats.lastSendMs),
                average: rounded(average(stats.totalSendMs, stats.accepted + stats.rejected)),
                max: rounded(stats.maxSendMs)
            },
            totalMs: {
                last: rounded(stats.lastTotalMs),
                average: rounded(average(stats.totalElapsedMs, stats.accepted + stats.rejected)),
                max: rounded(stats.maxTotalMs)
            }
        };
    }

    async _placePopoutOnExternalScreen(win) {
        if (!('getScreenDetails' in window)) return;
        try {
            const details = await window.getScreenDetails();
            const target = selectBrowserScreen(details.screens, details.currentScreen, this.outputDisplay);
            if (!target || win.closed) return;
            const placement = browserScreenPlacement(target);
            if (!placement) return;
            win.moveTo(placement.x, placement.y);
            win.resizeTo(placement.width, placement.height);
        } catch (error) {
            console.info('[Popout] Screen placement unavailable:', error);
        }
    }

    async _restartPopoutOutput() {
        if (!this.popout || this.popout.closed) return;
        this._stopPopoutOutput({ clear: true, keepWindow: true });
        if (this._startPopoutStreamMirror()) return;
        this._startPopoutMirror();
    }

    _stopPopoutOutput(options = {}) {
        const { clear = false } = options;
        const win = this.popout;
        if (this.popoutRaf && win && !win.closed) {
            win.cancelAnimationFrame(this.popoutRaf);
        }
        this.popoutRaf = null;
        this.popoutStream?.getTracks?.().forEach((track) => track.stop());
        this.popoutStream = null;
        if (this.popoutVideo) {
            this.popoutVideo.pause?.();
            this.popoutVideo.srcObject = null;
            this.popoutVideo.style.display = 'none';
        }
        this.popoutRenderer?.stop?.();
        this.popoutRenderer?.destroy?.();
        this.popoutRenderer = null;
        if (clear) {
            if (this.popoutStage) this.popoutStage.innerHTML = '';
            if (this.popoutCanvas && this.popoutCtx) {
                this.popoutCtx.fillStyle = '#030405';
                this.popoutCtx.fillRect(0, 0, this.popoutCanvas.width || 1, this.popoutCanvas.height || 1);
            }
        }
    }

    _startPopoutStreamMirror() {
        const win = this.popout;
        if (!win || win.closed || !this.popoutVideo) return false;
        const source = this._activeRenderSurface();
        if (!source || typeof source.captureStream !== 'function') return false;

        try {
            const params = this.renderParams();
            const fps = Math.min(30, Math.max(12, Number(params.fps) || 24));
            const stream = source.captureStream(fps);
            if (!stream?.getVideoTracks?.().length) return false;

            this.popoutStream = stream;
            if (this.popoutStage) this.popoutStage.style.display = 'none';
            if (this.popoutCanvas) this.popoutCanvas.style.display = 'none';
            this.popoutVideo.srcObject = stream;
            this.popoutVideo.style.display = 'block';
            this.popoutVideo.play?.().catch((error) => {
                console.info('[Popout] Captured stream playback delayed:', error);
            });
            return true;
        } catch (error) {
            console.info('[Popout] Captured stream mirror unavailable:', error);
            this.popoutStream?.getTracks?.().forEach((track) => track.stop());
            this.popoutStream = null;
            if (this.popoutVideo) {
                this.popoutVideo.srcObject = null;
                this.popoutVideo.style.display = 'none';
            }
            return false;
        }
    }

    async _startPopoutRenderer() {
        const source = this._staticMediaSource();
        if (!source || !this.popoutStage || !this.popoutCanvas) return false;
        const params = this.renderParams();

        this.popoutStage.style.display = 'grid';
        this.popoutCanvas.style.display = 'none';
        this.popoutStage.innerHTML = '';

        try {
            if (this.params.backend === 'canvas2d' || this.params.backend === 'pixel-canvas') {
                const renderer = new CanvasStaticRenderer(this.popoutStage);
                await renderer.start(params, {
                    preservePlayback: true,
                    source,
                    ownsSource: false
                });
                this.popoutRenderer = renderer;
                return true;
            }

            // WebGL2 is the safer popout default in Chromium-derived browsers; explicit WebGPU still wins.
            const preferredBackend = this.params.backend === 'auto' ? 'webgl2' : this.params.backend;
            this.popoutRenderer = await createRenderer({
                source,
                targetElement: this.popoutStage,
                cols: params.cols,
                rows: params.autoRows ? 0 : params.rows,
                autoRows: params.autoRows,
                aspectCorrection: params.aspectCorrection,
                fps: params.fps,
                saturationBoost: params.saturationBoost,
                contrastBoost: params.contrastBoost,
                brightness: params.brightness,
                brightOutput: params.brightOutput,
                gamma: params.gamma,
                bgBlend: params.bgBlend,
                quantizeBits: params.quantizeBits,
                ...paletteCycleParams(params, this.app?.paletteCycleTransport || this.paletteCycleTransport || params.paletteCycleTransport),
                ...spatialParams(params, this.app?.sceneTransport || this.sceneTransport || params.sceneTransport),
                paletteId: params.paletteId,
                paletteMapping: params.paletteMapping,
                ditherMode: params.ditherMode,
                ditherStrength: params.ditherStrength,
                ditherScale: params.ditherScale,
                ditherBias: params.ditherBias,
                ditherInvert: params.ditherInvert,
                jitterAmount: params.jitterAmount,
                jitterSpeed: params.jitterSpeed,
                sampleX: params.sampleX,
                sampleY: params.sampleY,
                smoothing: params.smoothing,
                cellWidth: params.cellWidth,
                cellHeight: params.cellHeight,
                solidMode: params.solidMode,
                glyphMode: params.glyphMode,
                charset: params.charset,
                customGlyphRamp: params.customGlyphRamp,
                glyphDepth: params.glyphDepth,
                glyphOffset: params.glyphOffset,
                glyphReverse: params.glyphReverse,
                glyphColorMode: params.glyphColorMode,
                glyphColor: params.glyphColor,
                backgroundColor: params.backgroundColor,
                mirrorX: shouldRendererMirrorCamera(this.params),
                preserveDrawingBuffer: true,
                preferredBackend
            });
            this.popoutRenderer.start();
            this._updatePopoutRendererParams(params);
            return true;
        } catch (error) {
            console.warn('[Popout] Native renderer failed, falling back to mirror:', error);
            this.popoutRenderer?.stop?.();
            this.popoutRenderer?.destroy?.();
            this.popoutRenderer = null;
            this.popoutStage.innerHTML = '';
            return false;
        }
    }

    _updatePopoutRendererParams(params = this.renderParams()) {
        if (!this.popoutRenderer) return;
        if (this.popoutRenderer instanceof CanvasStaticRenderer) {
            this.popoutRenderer.updateParams(params);
            return;
        }
        this.popoutRenderer.saturationBoost = params.saturationBoost;
        this.popoutRenderer.contrastBoost = params.contrastBoost;
        this.popoutRenderer.brightness = params.brightness;
        this.popoutRenderer.brightOutput = params.brightOutput;
        this.popoutRenderer.gamma = params.gamma;
        this.popoutRenderer.bgBlend = params.bgBlend;
        this.popoutRenderer.quantizeBits = params.quantizeBits;
        Object.assign(this.popoutRenderer, paletteCycleParams(params, this.paletteCycleTransport), spatialParams(params, this.sceneTransport));
        this.popoutRenderer.paletteId = params.paletteId;
        this.popoutRenderer.paletteMapping = params.paletteMapping;
        this.popoutRenderer.ditherMode = params.ditherMode;
        this.popoutRenderer.ditherStrength = params.ditherStrength;
        this.popoutRenderer.ditherScale = params.ditherScale;
        this.popoutRenderer.ditherBias = params.ditherBias;
        this.popoutRenderer.ditherInvert = params.ditherInvert;
        this.popoutRenderer.jitterAmount = params.jitterAmount;
        this.popoutRenderer.jitterSpeed = params.jitterSpeed;
        this.popoutRenderer.sampleX = params.sampleX;
        this.popoutRenderer.sampleY = params.sampleY;
        this.popoutRenderer.fps = params.fps;
        this.popoutRenderer.frameInterval = 1000 / Math.max(1, params.fps);
        this.popoutRenderer.smoothing = params.smoothing;
        this.popoutRenderer.cellWidth = params.cellWidth;
        this.popoutRenderer.cellHeight = params.cellHeight;
        this.popoutRenderer.solidMode = params.solidMode;
        this.popoutRenderer.glyphMode = params.glyphMode;
        this.popoutRenderer.charset = params.charset;
        this.popoutRenderer.customGlyphRamp = params.customGlyphRamp;
        this.popoutRenderer.glyphDepth = params.glyphDepth;
        this.popoutRenderer.glyphOffset = params.glyphOffset;
        this.popoutRenderer.glyphReverse = params.glyphReverse;
        this.popoutRenderer.glyphColorMode = params.glyphColorMode;
        this.popoutRenderer.glyphColor = params.glyphColor;
        this.popoutRenderer.backgroundColor = params.backgroundColor;
        this.popoutRenderer.mirrorX = shouldRendererMirrorCamera(this.params);
        this.popoutRenderer.syncFeatureResources?.();
        if (this.popoutRenderer._applySourceSmoothing) this.popoutRenderer._applySourceSmoothing();
        if (this.popoutRenderer.canvas) {
            this.popoutRenderer.canvas.style.filter = 'none';
            this.popoutRenderer.canvas.style.imageRendering = params.smoothing ? 'auto' : 'pixelated';
        }
    }

    _startPopoutMirror() {
        const win = this.popout;
        if (!win || win.closed || !this.popoutCanvas || !this.popoutCtx) return;
        if (this.popoutRaf) win.cancelAnimationFrame(this.popoutRaf);
        if (this.popoutStage) this.popoutStage.style.display = 'none';
        if (this.popoutVideo) this.popoutVideo.style.display = 'none';
        this.popoutCanvas.style.display = 'block';
        let lastDrawAt = 0;

        const draw = (now = 0) => {
            if (!this.popout || this.popout.closed) {
                this._closePopout(false);
                return;
            }
            const params = this.renderParams();
            const fps = Math.min(30, Math.max(12, Number(params.fps) || 24));
            if (now - lastDrawAt < 1000 / fps) {
                this.popoutRaf = this.popout.requestAnimationFrame(draw);
                return;
            }
            lastDrawAt = now;

            const source = this._activeRenderSurface();
            const dpr = Math.max(1, this.popout.devicePixelRatio || 1);
            const width = Math.max(1, Math.min(1920, Math.floor(this.popout.innerWidth * dpr)));
            const height = Math.max(1, Math.min(1080, Math.floor(this.popout.innerHeight * dpr)));
            if (this.popoutCanvas.width !== width || this.popoutCanvas.height !== height) {
                this.popoutCanvas.width = width;
                this.popoutCanvas.height = height;
            }

            const ctx = this.popoutCtx;
            ctx.fillStyle = '#030405';
            ctx.fillRect(0, 0, width, height);

            const sourceWidth = source?.videoWidth || source?.naturalWidth || source?.width || 0;
            const sourceHeight = source?.videoHeight || source?.naturalHeight || source?.height || 0;
            if (source && sourceWidth > 0 && sourceHeight > 0) {
                const scale = Math.min(width / sourceWidth, height / sourceHeight);
                const drawWidth = Math.max(1, Math.floor(sourceWidth * scale));
                const drawHeight = Math.max(1, Math.floor(sourceHeight * scale));
                const dx = Math.floor((width - drawWidth) / 2);
                const dy = Math.floor((height - drawHeight) / 2);
                ctx.imageSmoothingEnabled = Boolean(params.smoothing);
                try {
                    ctx.drawImage(source, dx, dy, drawWidth, drawHeight);
                } catch (error) {
                    console.info('[Popout] Active surface could not be mirrored:', error);
                }
            }

            this.popoutRaf = this.popout.requestAnimationFrame(draw);
        };

        this.popoutRaf = win.requestAnimationFrame(draw);
    }

    _activeRenderSurface() {
        if (this.params.sourceMode === 'stream') {
            if (els.canvas.width > 0 && els.canvas.height > 0 && els.canvas.style.display !== 'none') return els.canvas;
            return null;
        }

        const renderer = this.staticRuntime.renderer;
        if (renderer?.canvas) return renderer.canvas;
        const stageCanvas = els.gpuStage.querySelector('canvas');
        if (stageCanvas) return stageCanvas;
        const source = this.staticRuntime.source;
        return source?.canvas || source?.element || null;
    }

    _setScreenshotStatus(message, timeoutMs = 4200) {
        if (!els.screenshotStatus) return;
        els.screenshotStatus.textContent = message;
        if (this.screenshotStatusTimer) window.clearTimeout(this.screenshotStatusTimer);
        this.screenshotStatusTimer = message && timeoutMs > 0
            ? window.setTimeout(() => {
                els.screenshotStatus.textContent = '';
                this.screenshotStatusTimer = null;
            }, timeoutMs)
            : null;
    }

    _syncCopyButton() {
        const renderer = this.staticRuntime.renderer;
        let reason = '';
        if (this.copyBusy) reason = 'Copying…';
        else if (!this.running || !renderer || this.params.sourceMode !== 'static') reason = 'Start a local renderer to copy text';
        else if (this.staticRuntime.crossfading || this.transitionFadeCanvas) reason = 'Wait for the crossfade to finish';
        else if (!nativeOutputGlyphMode(this.params)) reason = 'Choose glyph mode to copy text';
        else if (renderer.readbackBlocked || !(renderer.readGlyphText ? renderer.frameCount : renderer.frameGlyphRamp)) reason = 'No glyph frame available';
        els.copyAscii.disabled = Boolean(reason);
        els.copyAscii.title = reason || els.copyAscii.getAttribute('aria-label');
        return !reason;
    }

    async _copyAscii() {
        if (!this._syncCopyButton()) return;
        this.copyBusy = true;
        this._syncCopyButton();
        this._setScreenshotStatus('Copying…', 0);
        try {
            const renderer = this.staticRuntime.renderer;
            const frame = renderer.readGlyphText ? renderer.readGlyphText() : readGpuText(renderer);
            const text = frame.then(value => {
                if (!value || this.staticRuntime.renderer !== renderer || this.staticRuntime.crossfading || this.transitionFadeCanvas) {
                    throw new Error('No stable glyph frame');
                }
                return value;
            });
            try {
                // WebKit needs the clipboard request in the click handler, even
                // when WebGPU is still mapping its one-shot staging buffer.
                if (navigator.clipboard?.write && window.ClipboardItem) {
                    const data = text.then(value => new Blob([value], { type: 'text/plain' }));
                    // Access can be denied before the clipboard consumes data.
                    const write = async () => navigator.clipboard.write([new ClipboardItem({ 'text/plain': data })]);
                    await Promise.all([write(), data]);
                } else {
                    await navigator.clipboard.writeText(await text);
                }
                this._setScreenshotStatus('Text copied');
            } catch {
                els.copyText.value = await text;
                els.copyDialog.showModal();
                els.copyText.select();
                this._setScreenshotStatus('');
            }
        } catch {
            this._setScreenshotStatus('Frame unavailable');
        } finally {
            this.copyBusy = false;
            this._syncCopyButton();
        }
    }

    async _takeScreenshot() {
        if (!isTauriRuntime() || this.screenshotBusy) return;
        this.screenshotBusy = true;
        if (els.takeScreenshot) els.takeScreenshot.disabled = true;
        this._setScreenshotStatus('Saving…', 0);
        try {
            const pngBytes = await renderSurfacePng(this._activeRenderSurface());
            const result = await saveTauriScreenshot(pngBytes);
            this._setScreenshotStatus(`Saved ${result?.fileName || 'to Desktop'}`);
        } catch (error) {
            console.warn('[Screenshot] Capture failed:', error);
            this._setScreenshotStatus('Screenshot failed');
            this._captureCrashReport({
                kind: 'frontend-error',
                surface: 'renderer',
                message: errorMessage(error),
                stack: errorStack(error),
                context: { phase: 'screenshot' }
            }).catch(() => {});
        } finally {
            this.screenshotBusy = false;
            if (els.takeScreenshot) els.takeScreenshot.disabled = false;
        }
    }

    _staticMediaSource() {
        return this.staticRuntime.source || this.staticRuntime.renderer?.source || null;
    }

    _captureStaticMediaState(nextParams = this.params) {
        if (!this.staticRuntime.canReuseSource(this.params)) return null;
        return captureVideoPlaybackState(this._staticMediaSource(), this.params, nextParams);
    }

    _closePopout(closeWindow = true) {
        const win = this.popout;
        this._stopPopoutOutput();
        if (closeWindow && win && !win.closed) win.close();
        this.popout = null;
        this.popoutStage = null;
        this.popoutVideo = null;
        this.popoutCanvas = null;
        this.popoutCtx = null;
        this._updatePopoutButton();
    }

    _updatePopoutButton() {
        if (this.nativeOutputActive) {
            els.popoutWindow.textContent = 'Show Output';
            return;
        }
        els.popoutWindow.textContent = this.popout && !this.popout.closed ? 'Show Pop-Out' : 'Pop Out';
    }

    setConnection(text) {
        els.connectionStatus.textContent = text;
    }

    _syncDesktopUpdateUi() {
        if (!els.checkUpdate) return;

        const { available, busy, silent, status, update } = this.desktopUpdater.snapshot();
        els.checkUpdate.hidden = !available;
        if (els.updateStatus) {
            els.updateStatus.hidden = !available || !status;
            els.updateStatus.textContent = available ? status : '';
        }
        if (!available) return;

        els.checkUpdate.disabled = busy;
        els.checkUpdate.textContent = busy && !silent && !update ? 'Check' : (update ? 'Install' : 'Update');
        els.checkUpdate.classList.toggle('active', Boolean(update));
    }

    _syncSourceControls() {
        els.sourceMode.value = this.params.sourceMode;
        els.backend.value = this.params.backend;
        els.backend.disabled = this.params.sourceMode === 'stream';
        els.sourceLabel.textContent = this._currentSourceName();
        this._renderSourceList();
    }

    _currentSourceName() {
        if (isCameraParams(this.params)) return cameraSourceName(this.params);
        if (this.params.sourceMode === 'stream' && this.customTauriFile?.id && this.customSourceStatus === 'present') {
            return this.customSourceMeta?.name || this.customTauriFile.name || 'Native stream';
        }
        const matched = findSourcePreset(this.params.mediaUrl, this.params.mediaType);
        return matched?.name || this.params.sourceName || sourceNameFromUrl(this.params.mediaUrl);
    }

    _applyVisualState() {
        const params = this.renderParams();
        this._syncSourceControls();
        this._updateControlVisibility();
        els.statsOverlay.classList.toggle('hidden', !this.params.statsOverlay);
        this._updateRendererBackground(params);
        this.updateMeters();
    }

    _updateRendererBackground(params = this.renderParams()) {
        els.container.style.backgroundColor = `rgba(3, 4, 5, ${clamp(1 - params.bgBlend * 0.35, 0.65, 1)})`;
    }

    _controlContext() {
        return {
            app: this,
            params: this.params,
            kind: backendKind(this.params),
            isVideo: isLikelyVideo(this.params)
        };
    }

    _controlApplies(key) {
        const predicate = CONTROL_APPLIES[key];
        return predicate ? predicate(this._controlContext()) : true;
    }

    _syncTouchTrigger() {
        if (this.touchTrigger) this.touchTrigger.disabled = !this.running || this.params.sceneFreeze;
    }

    _updateControlVisibility() {
        const touch = this.params.sourceMode === 'static' && touchEnabled(this.params);
        els.gpuStage.classList.toggle('touch-enabled', touch);
        els.gpuStage.tabIndex = touch ? 0 : -1;
        if (touch) els.gpuStage.setAttribute('aria-label', '3D preview. Arrows orbit, Shift and arrows pan, plus or minus zoom, Home resets the view.');
        else els.gpuStage.removeAttribute('aria-label');
        const trigger = this.touchTrigger;
        if (trigger) {
            trigger.hidden = !touch || this.params.touchEffect === 'view';
            const hint = $('description-touchEffect');
            hint.hidden = !touch;
            hint.textContent = (trigger.hidden ? '' : 'Click to trigger. ') + SPATIAL_CONTRACT.touchEffect.description;
            this._syncTouchTrigger();
        }
        els.sourceList.closest('.source-panel')?.classList.toggle('control-hidden', this.params.sourceMode !== 'static');
        const sections = new Set();
        for (const [key, entry] of this.controlInputs.entries()) {
            const visible = this._controlApplies(key);
            entry.row.classList.toggle('control-hidden', !visible);
            entry.input.disabled = !visible;
            if (entry.config.type === 'device-list') {
                entry.input.querySelectorAll('input').forEach((item) => {
                    item.disabled = !visible;
                });
            }
            sections.add(entry.section);
        }
        for (const section of sections) {
            const visibleRows = [...section.querySelectorAll('.control-row')].some((row) => !row.classList.contains('control-hidden'));
            section.classList.toggle('control-hidden', !visibleRows);
        }
    }

    updateMeters() {
        this.youtube?.tick();
        this._syncVideoControls();
        const renderParams = this.renderParams();
        this._syncTouchTrigger();
        this._syncCopyButton();
        const streamStats = this.streamRuntime.getStats();
        const staticStats = this.staticRuntime.getStats();
        const stats = this.params.sourceMode === 'stream' ? streamStats : staticStats;
        const fps = stats?.currentFps ?? 0;
        const target = stats?.fps ?? renderParams.fps;
        els.fpsMeter.textContent = `FPS ${Math.round(fps)}/${Math.round(target)}`;
        els.bufferMeter.textContent = this.params.sourceMode === 'stream'
            ? `BUF ${stats?.buffer ?? this.streamRuntime.frameBuffer.length ?? 0}`
            : 'BUF n/a';
        const rows = stats?.rows || (renderParams.autoRows ? 'auto' : renderParams.rows);
        els.gridMeter.textContent = `${stats?.cols || renderParams.cols} x ${rows}`;
        const overlay = [
            `preset=${this._currentPresetName()}`,
            `source=${this._currentSourceName()}`,
            `backend=${stats?.backend || this.params.backend}`,
            `grid=${stats?.cols || renderParams.cols}x${rows}`,
            `fps=${Math.round(fps)}/${Math.round(target)}`,
            `transition=${this.params.transitionSeconds.toFixed(1)}s`,
            `audio=${this.audioReactiveRuntime.active ? this.audioReactive.preset : 'off'}`
        ];
        els.statsOverlay.textContent = overlay.join('\n');
    }

    _syncInputs() {
        this._syncSourceControls();
        this._syncCameraDeviceOptions();
        this._syncDensityControl();
        this._syncInputValues(this.controlInputs.keys());
    }

    _syncDensityControl() {
        const entry = this.controlInputs.get('cols');
        if (!entry) return;
        const max = this.params.advancedDensity ? ADVANCED_MAX_COLUMNS : normalColumnLimit(this.params);
        entry.input.max = String(max);
        entry.input.title = this.params.advancedDensity
            ? 'Advanced density may render below 30 FPS'
            : `Normal density is performance-guarded through ${max} columns`;
    }

    _syncInputValues(keys) {
        for (const key of keys) {
            const entry = this.controlInputs.get(key);
            if (!entry) continue;
            const { input, config } = entry;
            if (config.type === 'checkbox') input.checked = Boolean(this.params[key]);
            else if (config.type === 'device-list') {
                this._syncControlValue(key);
                continue;
            } else input.value = String(this.params[key]);
            this._syncControlValue(key);
        }
    }

    _syncControlValue(key) {
        const entry = this.controlInputs.get(key);
        if (!entry) return;
        const { value, config } = entry;
        const current = this.params[key];
        if (config.type === 'checkbox') {
            value.textContent = current ? 'on' : 'off';
        } else if (config.type === 'device-list') {
            value.textContent = this._cameraSelectionLabel(this.params);
        } else if (key === 'cameraDeviceId') {
            value.textContent = this._cameraDeviceLabel(current);
        } else if (key === 'customGlyphRamp') {
            const removed = Number(entry.input.dataset.removedScalars || 0);
            value.textContent = `${[...String(current || '')].length}/96${removed ? ` · ${removed} removed` : ''}`;
        } else if (key === 'accentVariation') {
            value.textContent = FRACTAL_VARIATIONS[current]?.name || String(current);
            entry.input.setAttribute('aria-valuetext', value.textContent);
        } else if (typeof current === 'number') {
            value.textContent = `${Number.isInteger(current) ? current : current.toFixed(2)}${config.unit || ''}`;
        } else {
            value.textContent = String(current);
        }
    }

    _allPresets() {
        return [...BUILTIN_PRESETS_DISPLAY, ...this.userPresets];
    }

    _alphabeticalPresets() {
        return [
            ...sortPresetsByName(BUILTIN_PRESETS_DISPLAY),
            ...sortPresetsByName(this.userPresets)
        ];
    }

    _currentPresetName() {
        if (this.wtfActive) return 'WTF';
        const active = this._allPresets().find((p) => p.id === this.activePresetId);
        return active?.name || 'Custom';
    }

    _renderPresets() {
        els.presetList.innerHTML = '';
        const query = normalizePresetSearch(this.presetSearchQuery || els.presetSearch?.value);
        const matchesQuery = (preset) => !query || normalizePresetSearch(preset.name).includes(query);
        const sections = [
            {
                id: 'builtin',
                label: 'Built-in',
                presets: sortPresetsByName(BUILTIN_PRESETS_DISPLAY).filter(matchesQuery),
                empty: 'No built-in matches'
            },
            {
                id: 'user',
                label: 'My Presets',
                presets: sortPresetsByName(this.userPresets).filter(matchesQuery),
                empty: query ? 'No saved matches' : 'No saved presets'
            }
        ];
        let visibleCount = 0;

        for (const section of sections) {
            const group = document.createElement('section');
            group.className = 'preset-section';
            group.setAttribute('aria-labelledby', `preset-section-${section.id}`);

            const heading = document.createElement('h3');
            heading.id = `preset-section-${section.id}`;
            heading.textContent = section.label;
            group.appendChild(heading);

            const items = document.createElement('div');
            items.className = 'preset-section-items';
            if (!section.presets.length) {
                const empty = document.createElement('p');
                empty.className = 'preset-empty';
                empty.textContent = section.empty;
                items.appendChild(empty);
            }

            for (const preset of section.presets) {
                visibleCount += 1;
                items.appendChild(this._presetButton(preset));
            }
            group.appendChild(items);
            els.presetList.appendChild(group);
        }

        if (els.presetSearchStatus) {
            const total = BUILTIN_PRESETS_DISPLAY.length + this.userPresets.length;
            els.presetSearchStatus.textContent = query
                ? `${visibleCount} of ${total} presets`
                : `${BUILTIN_PRESETS_DISPLAY.length} built-in · ${this.userPresets.length} saved`;
        }
        els.activePresetLabel.textContent = this._currentPresetName();
        this._syncPresetToolbar();
    }

    _presetButton(preset) {
        const transitionSeconds = Number(preset.transitionSeconds ?? this.params.transitionSeconds);
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'preset-item';
        if (preset.id === this.activePresetId) button.classList.add('active');
        if (preset.readonly) button.classList.add('readonly');
        button.title = `${preset.name} - ${transitionSeconds.toFixed(1)}s transition${preset.readonly ? ' - built-in' : ''}`;

        const name = document.createElement('span');
        name.className = 'preset-name';
        name.textContent = preset.name;

        const meta = document.createElement('span');
        meta.className = 'preset-meta';
        meta.textContent = `${transitionSeconds.toFixed(1)}s`;

        button.append(name, meta);
        button.addEventListener('click', () => this.applyPreset(preset.id));
        return button;
    }

    _syncPresetToolbar() {
        const active = this._allPresets().find((p) => p.id === this.activePresetId);
        const selectedUserPreset = this._selectedUserPreset();
        const selectedUserPresetDirty = selectedUserPreset ? this._isUserPresetDirty(selectedUserPreset) : false;
        els.duplicatePreset.disabled = !active;
        els.updatePreset.disabled = !selectedUserPresetDirty;
        els.deletePreset.disabled = !selectedUserPreset;
        els.exportPresets.disabled = this.userPresets.length === 0;
    }

    _togglePresetOverflow() {
        if (els.presetOverflowMenu.hidden) this._openPresetOverflow();
        else this._closePresetOverflow();
    }

    _openPresetOverflow() {
        els.presetOverflowMenu.hidden = false;
        els.morePresets.setAttribute('aria-expanded', 'true');
        els.managePlaylists?.focus();
    }

    _closePresetOverflow(options = {}) {
        if (!els.presetOverflowMenu || els.presetOverflowMenu.hidden) return;
        els.presetOverflowMenu.hidden = true;
        els.morePresets.setAttribute('aria-expanded', 'false');
        if (options.restoreFocus) els.morePresets.focus();
    }

    _validPlaylistPresetIds() {
        return new Set(this._allPresets().map((preset) => preset.id));
    }

    _persistPlaylists() {
        const state = sanitizePresetPlaylists(
            { playlists: this.playlists },
            { validPresetIds: this._validPlaylistPresetIds() }
        );
        this.playlists = state.playlists;
        if (!this.playlists.some((playlist) => playlist.id === this.activePlaylistId)) {
            this.activePlaylistId = this.playlists[0]?.id || '';
        }
        saveJson(PLAYLIST_KEY, state);
        this._syncPlaylistPlaybackUi();
    }

    _playlistById(id = this.activePlaylistId) {
        return this.playlists.find((playlist) => playlist.id === id) || null;
    }

    _playlistPresetName(id) {
        return this._allPresets().find((preset) => preset.id === id)?.name || 'Missing preset';
    }

    _setPlaylistStatus(message) {
        if (els.playlistStatus) els.playlistStatus.textContent = message || '';
    }

    _renderPlaylistSelect() {
        if (!els.playlistSelect) return;
        els.playlistSelect.innerHTML = '';
        if (!this.playlists.length) {
            const option = document.createElement('option');
            option.value = '';
            option.textContent = 'No playlists saved';
            els.playlistSelect.appendChild(option);
        } else {
            for (const playlist of this.playlists) {
                const option = document.createElement('option');
                option.value = playlist.id;
                option.textContent = playlist.name;
                els.playlistSelect.appendChild(option);
            }
        }
        els.playlistSelect.value = this.activePlaylistId;
    }

    _renderPlaylistPresetOptions() {
        if (!els.playlistAddPreset) return;
        const selected = els.playlistAddPreset.value;
        els.playlistAddPreset.innerHTML = '';
        for (const preset of this._alphabeticalPresets()) {
            const option = document.createElement('option');
            option.value = preset.id;
            option.textContent = preset.name;
            els.playlistAddPreset.appendChild(option);
        }
        if ([...els.playlistAddPreset.options].some((option) => option.value === selected)) {
            els.playlistAddPreset.value = selected;
        }
    }

    _loadPlaylistDraft(id = this.activePlaylistId) {
        const playlist = this._playlistById(id);
        this.activePlaylistId = playlist?.id || '';
        this.playlistDraft = playlist ? clone(playlist) : null;
        this._renderPlaylistEditor();
    }

    _renderPlaylistEditor() {
        const draft = this.playlistDraft;
        const enabled = Boolean(draft);
        this._renderPlaylistSelect();
        this._renderPlaylistPresetOptions();
        els.playlistEditor?.classList.toggle('is-empty', !enabled);
        for (const control of [
            els.playlistName,
            els.playlistHold,
            els.playlistMode,
            els.playlistAddPreset,
            els.playlistAdd,
            els.playlistSave,
            els.playlistPlay
        ]) {
            if (control) control.disabled = !enabled;
        }
        if (els.playlistDelete) els.playlistDelete.disabled = !enabled;
        if (els.playlistName) els.playlistName.value = draft?.name || '';
        if (els.playlistHold) els.playlistHold.value = String(draft?.holdSeconds ?? DEFAULT_HOLD_SECONDS);
        if (els.playlistMode) els.playlistMode.value = draft?.playbackMode || 'sequential';
        if (!els.playlistItems) return;
        els.playlistItems.innerHTML = '';
        if (!draft?.presetIds?.length) {
            const empty = document.createElement('li');
            empty.className = 'playlist-empty';
            empty.textContent = enabled ? 'Add presets to build this playlist' : 'Create a playlist to begin';
            els.playlistItems.appendChild(empty);
        } else {
            draft.presetIds.forEach((presetId, index) => {
                const item = document.createElement('li');
                item.className = 'playlist-item';

                const number = document.createElement('span');
                number.className = 'playlist-item-number';
                number.textContent = String(index + 1);

                const name = document.createElement('span');
                name.className = 'playlist-item-name';
                name.textContent = this._playlistPresetName(presetId);

                const up = document.createElement('button');
                up.type = 'button';
                up.textContent = '↑';
                up.title = `Move ${name.textContent} up`;
                up.setAttribute('aria-label', up.title);
                up.disabled = index === 0;
                up.addEventListener('click', () => this._movePlaylistDraftItem(index, index - 1));

                const down = document.createElement('button');
                down.type = 'button';
                down.textContent = '↓';
                down.title = `Move ${name.textContent} down`;
                down.setAttribute('aria-label', down.title);
                down.disabled = index === draft.presetIds.length - 1;
                down.addEventListener('click', () => this._movePlaylistDraftItem(index, index + 1));

                const remove = document.createElement('button');
                remove.type = 'button';
                remove.textContent = '×';
                remove.title = `Remove ${name.textContent}`;
                remove.setAttribute('aria-label', remove.title);
                remove.addEventListener('click', () => this._removePlaylistDraftItem(index));

                item.append(number, name, up, down, remove);
                els.playlistItems.appendChild(item);
            });
        }
        this._syncPlaylistPlaybackUi();
    }

    _updatePlaylistDraftFromInputs() {
        if (!this.playlistDraft) return null;
        this.playlistDraft = sanitizePresetPlaylist({
            ...this.playlistDraft,
            name: els.playlistName?.value,
            holdSeconds: els.playlistHold?.value,
            playbackMode: els.playlistMode?.value
        }, 0, { validPresetIds: this._validPlaylistPresetIds() });
        return this.playlistDraft;
    }

    _openPlaylistDialog() {
        if (!els.playlistDialog) return;
        this._closePresetOverflow();
        this._loadPlaylistDraft();
        els.playlistDialog.hidden = false;
        els.managePlaylists?.setAttribute('aria-expanded', 'true');
        if (!this.playlistPlayback) this._setPlaylistStatus('');
        else if (!els.playlistStatus?.textContent) this._setPlaylistStatus('Playlist loop is running');
        els.playlistSelect?.focus();
    }

    _closePlaylistDialog(options = {}) {
        if (!els.playlistDialog || els.playlistDialog.hidden) return;
        els.playlistDialog.hidden = true;
        els.managePlaylists?.setAttribute('aria-expanded', 'false');
        if (options.restoreFocus !== false) els.morePresets?.focus();
    }

    _newPlaylist() {
        const playlist = sanitizePresetPlaylist({
            id: `playlist-${Date.now()}`,
            name: nextPlaylistName(this.playlists),
            holdSeconds: DEFAULT_HOLD_SECONDS,
            playbackMode: 'sequential',
            presetIds: []
        }, this.playlists.length, { validPresetIds: this._validPlaylistPresetIds() });
        this.playlists.push(playlist);
        this.activePlaylistId = playlist.id;
        this._persistPlaylists();
        this._loadPlaylistDraft(playlist.id);
        this._setPlaylistStatus('Playlist created');
        els.playlistName?.focus();
        els.playlistName?.select();
    }

    _deletePlaylist() {
        const playlist = this._playlistById();
        if (!playlist || !confirm(`Delete playlist "${playlist.name}"?`)) return;
        if (this.playlistPlayback?.playlistId === playlist.id) this._stopPlaylistPlayback();
        this.playlists = this.playlists.filter((item) => item.id !== playlist.id);
        this.activePlaylistId = this.playlists[0]?.id || '';
        this._persistPlaylists();
        this._loadPlaylistDraft();
        this._setPlaylistStatus('Playlist deleted');
    }

    _savePlaylistDraft() {
        const draft = this._updatePlaylistDraftFromInputs();
        if (!draft) return false;
        const index = this.playlists.findIndex((playlist) => playlist.id === draft.id);
        if (index < 0) this.playlists.push(draft);
        else this.playlists[index] = draft;
        this.activePlaylistId = draft.id;
        this._persistPlaylists();
        this._loadPlaylistDraft(draft.id);
        this._setPlaylistStatus('Playlist saved');
        return true;
    }

    _addPlaylistDraftItem() {
        const draft = this._updatePlaylistDraftFromInputs();
        if (!draft || !els.playlistAddPreset?.value) return;
        draft.presetIds.push(els.playlistAddPreset.value);
        this._renderPlaylistEditor();
        this._setPlaylistStatus('Unsaved changes');
    }

    _movePlaylistDraftItem(fromIndex, toIndex) {
        const draft = this._updatePlaylistDraftFromInputs();
        if (!draft) return;
        draft.presetIds = movePlaylistItem(draft.presetIds, fromIndex, toIndex);
        this._renderPlaylistEditor();
        this._setPlaylistStatus('Unsaved changes');
    }

    _removePlaylistDraftItem(index) {
        const draft = this._updatePlaylistDraftFromInputs();
        if (!draft) return;
        draft.presetIds.splice(index, 1);
        this._renderPlaylistEditor();
        this._setPlaylistStatus('Unsaved changes');
    }

    _syncPlaylistPlaybackUi() {
        const playing = Boolean(this.playlistPlayback);
        if (els.playlistStop) els.playlistStop.disabled = !playing;
        if (els.playlistPlay) els.playlistPlay.textContent = playing ? 'Restart Loop' : 'Play Loop';
        if (els.managePlaylists) {
            els.managePlaylists.textContent = playing ? 'Playlists · Playing' : 'Playlists';
            els.managePlaylists.setAttribute('aria-haspopup', 'dialog');
        }
    }

    async _startPlaylistPlayback() {
        if (!this._savePlaylistDraft()) return;
        const playlist = this._playlistById();
        if (!playlist?.presetIds.length) {
            this._setPlaylistStatus('Add at least one preset');
            return;
        }
        this._stopPlaylistPlayback({ announce: false });
        const token = ++this.playlistPlaybackToken;
        const activeIndex = playlist.presetIds.findIndex((presetId) => presetId === this.activePresetId);
        this.playlistPlayback = { playlistId: playlist.id, index: activeIndex, token };
        this._syncPlaylistPlaybackUi();
        this._closePlaylistDialog();
        await this._advancePlaylistPlayback(token);
    }

    async _advancePlaylistPlayback(token) {
        const playback = this.playlistPlayback;
        if (!playback || playback.token !== token) return;
        const playlist = this._playlistById(playback.playlistId);
        if (!playlist?.presetIds.length) {
            this._stopPlaylistPlayback();
            return;
        }
        const excludedIndices = playlist.presetIds
            .map((presetId, index) => presetId === this.activePresetId ? index : -1)
            .filter((index) => index >= 0);
        let index = nextPlaylistIndex({
            length: playlist.presetIds.length,
            currentIndex: playback.index,
            mode: playlist.playbackMode,
            excludedIndices
        });
        if (index < 0) index = playback.index >= 0 ? playback.index : 0;
        playback.index = index;
        const presetId = playlist.presetIds[index];
        const presetName = this._playlistPresetName(presetId);
        const requestedTransitionSeconds = Number(this.params.transitionSeconds);
        const transitionSeconds = clamp(
            Number.isFinite(requestedTransitionSeconds)
                ? requestedTransitionSeconds
                : DEFAULT_PARAMS.transitionSeconds,
            AUTOMATED_TRANSITION_MIN_SECONDS,
            AUTOMATED_TRANSITION_MAX_SECONDS
        );
        if (presetId !== this.activePresetId) {
            this._setPlaylistStatus(`Transitioning to ${index + 1}/${playlist.presetIds.length} · ${presetName}`);
            await this.applyPreset(presetId, { source: 'playlist', transitionSeconds });
        }
        if (!this.playlistPlayback || this.playlistPlayback.token !== token) return;
        if (this.activePresetId !== presetId) {
            this._stopPlaylistPlayback({ announce: false });
            this._setPlaylistStatus(`Playlist stopped · Could not play ${presetName}`);
            return;
        }
        this._setPlaylistStatus(`Playing ${index + 1}/${playlist.presetIds.length} · ${presetName}`);
        this.playlistTimer = window.setTimeout(
            () => this._advancePlaylistPlayback(token).catch((error) => {
                console.warn('[Playlist] Playback failed:', error);
                this._stopPlaylistPlayback();
            }),
            Math.max(1, Number(playlist.holdSeconds) || DEFAULT_HOLD_SECONDS) * 1000
        );
    }

    _stopPlaylistPlayback(options = {}) {
        if (this.playlistTimer) window.clearTimeout(this.playlistTimer);
        this.playlistTimer = null;
        const wasPlaying = Boolean(this.playlistPlayback);
        this.playlistPlayback = null;
        this.playlistPlaybackToken += 1;
        this._syncPlaylistPlaybackUi();
        if (wasPlaying && options.announce !== false) this._setPlaylistStatus('Playlist stopped');
    }

    _savedUserPresetParams(preset) {
        const params = normalizeParams({
            ...DEFAULT_PARAMS,
            ...(preset?.params || {})
        });
        params.transitionSeconds = Number(
            preset?.transitionSeconds ??
            preset?.params?.transitionSeconds ??
            params.transitionSeconds
        );
        return renderPresetParams(params);
    }

    _isUserPresetDirty(preset = this._selectedUserPreset()) {
        if (!preset) return false;
        return stableJson(renderPresetParams(this.params)) !== stableJson(this._savedUserPresetParams(preset));
    }

    _currentSourceParams() {
        const source = {};
        for (const key of SOURCE_PARAM_KEYS) source[key] = this.params[key];
        return source;
    }

    _baseForPreset(preset) {
        if (!preset?.readonly) return this.params;
        return {
            ...DEFAULT_PARAMS,
            ...this._currentSourceParams(),
            statsOverlay: this.params.statsOverlay,
            brightOutput: this.params.brightOutput,
            ...Object.fromEntries([...SPATIAL_GLOBAL_KEYS, ...PLAYBACK_PARAM_KEYS].map(key => [key, this.params[key]]))
        };
    }

    toggleWtf() {
        if (this.wtfActive) this._stopWtf();
        else this._startWtf();
    }

    _syncWtfButton() {
        els.wtfButton.classList.toggle('active', this.wtfActive);
        els.wtfButton.setAttribute('aria-pressed', this.wtfActive ? 'true' : 'false');
    }

    _startWtf() {
        if (this.wtfActive) return;
        this._stopPlaylistPlayback({ announce: false });
        this.wtfActive = true;
        this.wtfToken++;
        this.activePresetId = null;
        this._syncWtfButton();
        this._renderPresets();
        els.activePresetLabel.textContent = 'WTF';
        this._syncNativeOutputWindow(this.renderParams());
        this._runWtfLoop(this.wtfToken);
    }

    _stopWtf() {
        if (!this.wtfActive) return;
        this.wtfActive = false;
        this.wtfToken++;
        this._syncWtfButton();
        this._renderPresets();
        this._syncNativeOutputWindow(this.renderParams());
    }

    async _runWtfLoop(token) {
        while (this.wtfActive && token === this.wtfToken) {
            if (!this.running) {
                await this.start({ autoStart: true }).catch((error) => console.warn('[WTF] Start failed:', error));
                if (this.starting) {
                    await this._waitForStartIdle();
                }
            }
            if (this.transitioning) {
                await new Promise((resolve) => setTimeout(resolve, 120));
                continue;
            }

            const seconds = randomBetween(
                AUTOMATED_TRANSITION_MIN_SECONDS,
                AUTOMATED_TRANSITION_MAX_SECONDS
            );
            const target = await this._makeWtfTarget(seconds);
            if (!this.wtfActive || token !== this.wtfToken) break;
            if (!target) {
                await new Promise(resolve => setTimeout(resolve, 500));
                continue;
            }
            try {
                const completed = await this._transitionTo(target, seconds);
                if (!completed || !this.wtfActive || token !== this.wtfToken) break;
                this.activePresetId = null;
                els.activePresetLabel.textContent = this.wtfActive ? 'WTF' : 'Custom';
            } catch (error) {
                console.warn('[WTF] Transition failed:', error);
            }

            if (this.wtfActive && token === this.wtfToken) {
                await new Promise((resolve) => setTimeout(resolve, 80));
            }
        }
        if (token === this.wtfToken) {
            this.wtfActive = false;
            this._syncWtfButton();
        }
    }

    async _makeWtfTarget(seconds) {
        // Draw once: retries and the checked fallback preserve the 95/5 split.
        const spatial = randomWtfVisualParams();
        const source = sampleWtfSource(this._staticMediaSource());
        // Readback failure is not evidence of a safe look. Retry on a later frame.
        if (!source && this.params.sourceMode === 'static') return null;
        for (let attempt = 0; attempt < 16; attempt++) {
            const target = protectWtfVisibility(this._randomWtfTarget(seconds, spatial));
            if (await this._isSafeWtfTarget(target, source)) return target;
        }
        // Do not inherit a black fixed foreground, blank custom ramp, palette
        // collapse or dark feedback from the look that exhausted the retries.
        const target = normalizeParams({
            ...this.params, ...spatial, transitionSeconds: seconds,
            saturationBoost: 1, contrastBoost: 1, brightness: 1.35, gamma: 2.2,
            bgBlend: 0, quantizeBits: 0, paletteId: 'none', paletteCycleMode: 'off',
            ditherMode: 'none', glyphColorMode: 'source', glyphReverse: false,
            glyphOffset: 0, charset: 'classic-camera', glyphDepth: 96,
            glyphMode: false, solidMode: true, pixel: false, backgroundColor: '#030405',
            edgeAmount: 0, feedbackAmount: 0, jitterAmount: 0,
            fps: WTF_MAX_SMOOTH_FPS, fpsCap: WTF_MAX_SMOOTH_FPS, cols: 240, autoRows: true
        }, { preserveBlob: true });
        return await this._isSafeWtfTarget(target, source) ? target : null;
    }

    _randomWtfTarget(seconds, spatial = randomWtfVisualParams()) {
        const target = { ...this.params, transitionSeconds: seconds };
        const currentSolidVisual = this.params.sourceMode === 'static' &&
            (Boolean(this.params.solidMode) || usesPixelCanvas(this.params));
        const anchor = currentSolidVisual && randomBool(0.58)
            ? randomChoice(ASCII_WTF_PRESETS)
            : randomBool(0.48)
                ? randomChoice(WTF_ANCHOR_PRESETS)
                : null;
        const asciiAnchor = anchor ? ASCII_WTF_PRESET_ID_SET.has(anchor.id) : false;
        const anchorParams = anchor ? stripPresetExcludedParams(anchor.params || {}) : null;
        if (anchorParams) Object.assign(target, anchorParams);
        const staticMode = target.sourceMode === 'static';

        if (staticMode) {
            target.backend = 'auto';
        }

        const lowColumnBias = asciiAnchor || Boolean(anchorParams) || randomBool(0.38);
        target.cols = lowColumnBias ? randomInt(80, 280) : randomInt(280, 780);
        target.autoRows = true;
        target.rows = 0;
        const cellScale = lowColumnBias ? randomInt(5, 12) : randomInt(1, 6);
        target.cellWidth = cellScale;
        target.cellHeight = Math.max(2, Math.min(16, Math.round(cellScale * randomBetween(1.35, 1.65))));
        target.aspectCorrection = 1;

        target.saturationBoost = snapToStep(randomBool(0.54)
            ? randomChoice([randomBetween(0, 0.22), randomBetween(2.55, 3)])
            : randomBetween(0.22, 2.65), 0.01);
        target.contrastBoost = snapToStep(randomBool(0.62)
            ? randomBetween(2.2, 3)
            : randomBetween(0.75, 2.35), 0.01);
        target.brightness = snapToStep(randomBetween(0.72, 1.48), 0.01);
        target.gamma = snapToStep(randomBool(0.58)
            ? randomChoice([randomBetween(0.28, 0.68), randomBetween(2.25, 3)])
            : randomBetween(0.68, 2.25), 0.01);
        target.bgBlend = snapToStep(randomBool(0.66)
            ? randomBetween(0, 0.12)
            : randomBetween(0.12, 0.5), 0.01);
        target.quantizeBits = randomBool(0.64) ? randomInt(5, 6) : randomInt(0, 5);
        target.paletteId = randomBool(0.72) ? randomChoice(PALETTE_OPTIONS.slice(1))[0] : 'none';
        target.paletteMapping = randomBool(0.24) ? 'luminance' : 'nearest';
        target.ditherMode = randomBool(0.74) ? randomChoice(DITHER_MODE_OPTIONS.slice(1))[0] : 'none';
        target.ditherStrength = snapToStep(randomBetween(0.18, 0.82), 0.01);
        target.ditherScale = randomInt(1, 4);
        target.ditherBias = snapToStep(randomBetween(-0.18, 0.18), 0.01);
        target.ditherInvert = randomBool(0.5);

        if (target.sourceMode === 'stream') {
            target.mode = randomInt(1, 5);
            target.pixel = randomBool(0.4);
        } else {
            target.pixel = Boolean(anchorParams?.pixel) && randomBool(0.72);
        }

        target.fps = randomInt(WTF_MIN_SMOOTH_FPS, WTF_MAX_SMOOTH_FPS);
        target.jitterAmount = snapToStep(randomBool(0.72) ? randomBetween(0.72, 1) : randomBetween(0, 0.72), 0.01);
        target.jitterSpeed = snapToStep(randomBool(0.72) ? randomBetween(2.7, 4) : randomBetween(0, 2.7), 0.01);
        target.sampleX = snapToStep(randomBetween(0.08, 0.92), 0.01);
        target.sampleY = snapToStep(randomBetween(0.08, 0.92), 0.01);
        target.smoothing = randomBool(0.5);

        target.codec = randomChoice(['adaptive', 'legacy']);
        target.codecQuality = randomChoice(['lossless', 'high', 'balanced', 'low']);
        target.codecTolerance = target.codec === 'adaptive'
            ? randomInt(0, 24)
            : this.params.codecTolerance;
        target.bufferSize = randomInt(1, 12);
        target.maxBufferMultiplier = randomInt(2, 10);
        target.lateDropThreshold = snapToStep(randomBetween(0.02, 0.35), 0.01);
        target.futureWaitThreshold = snapToStep(randomBetween(0.01, 0.32), 0.01);
        target.fpsCap = randomInt(WTF_MIN_SMOOTH_FPS, WTF_MAX_SMOOTH_FPS);

        const canvasBackend = backendKind(target) === 'canvas';
        target.solidMode = Boolean(anchorParams?.solidMode) || (canvasBackend ? randomBool(0.34) : randomBool(0.2));
        target.glyphMode = target.solidMode ? false : (anchorParams?.glyphMode ?? randomBool(0.66));
        target.charset = randomChoice(CHARACTER_SET_IDS);
        target.glyphDepth = randomInt(12, 96);
        target.glyphOffset = 0;
        target.glyphReverse = randomBool(0.28);
        target.fontFamily = randomChoice(FONT_FAMILY_IDS);
        target.minGlyphIntensity = randomInt(70, 230);
        if (asciiAnchor && anchorParams) {
            this._applyAsciiWtfAnchor(target, anchorParams);
        }

        return normalizeParams({ ...target, ...spatial }, { preserveBlob: true });
    }

    _applyAsciiWtfAnchor(target, anchorParams, options = {}) {
        const around = (key, spread, min, max) => {
            const base = Number(anchorParams[key] ?? target[key]);
            const value = Number.isFinite(base) ? base : Number(DEFAULT_PARAMS[key] || 0);
            return snapToStep(clamp(value + randomBetween(-spread, spread), min, max), 0.01);
        };
        const nudgeInt = (key, spread, min, max) => {
            const base = Number(anchorParams[key] ?? target[key]);
            const value = Number.isFinite(base) ? base : Number(DEFAULT_PARAMS[key] || min);
            return Math.round(clamp(value + randomInt(-spread, spread), min, max));
        };

        target.backend = options.preserveBackend || anchorParams.backend || 'canvas2d';
        target.cols = Math.round(clamp(Number(anchorParams.cols || target.cols) * randomBetween(0.9, 1.12), 80, 320));
        target.aspectCorrection = 1;
        target.cellWidth = nudgeInt('cellWidth', 1, 2, 9);
        target.cellHeight = nudgeInt('cellHeight', 1, 3, 13);
        target.saturationBoost = around('saturationBoost', 0.12, 0, 3);
        target.contrastBoost = around('contrastBoost', 0.28, 0, 3);
        target.brightness = around('brightness', 0.12, 0.4, 2);
        target.gamma = around('gamma', 0.16, 0.2, 3);
        target.bgBlend = around('bgBlend', 0.06, 0, 1);
        target.quantizeBits = nudgeInt('quantizeBits', 1, 0, 6);
        target.jitterAmount = around('jitterAmount', 0.08, 0, 0.22);
        target.jitterSpeed = around('jitterSpeed', 0.18, 0, 0.5);
        target.sampleX = Number(anchorParams.sampleX ?? 0.5);
        target.sampleY = Number(anchorParams.sampleY ?? 0.5);
        target.smoothing = Boolean(anchorParams.smoothing);
        target.solidMode = false;
        target.glyphMode = true;
        target.charset = anchorParams.charset || target.charset;
        target.fontFamily = anchorParams.fontFamily || target.fontFamily;
        target.pixel = false;
        target.mode = Number(anchorParams.mode ?? target.mode);
        target.codecQuality = anchorParams.codecQuality || target.codecQuality;
    }

    async _isSafeWtfTarget(target, source = sampleWtfSource(this._staticMediaSource())) {
        try {
            return await inspectWtfTarget(target, source, {
                time: (this.staticRuntime?.renderer?.frameCount || 0) / Math.max(1, target.fps),
                audio: this.audioReactiveRuntime?.active ? this.audioReactive : null
            });
        } catch {
            return false;
        }
    }

    _waitForTransitionIdle(timeoutMs = 6000) {
        if (!this.transitioning) return Promise.resolve(true);
        const start = performance.now();
        return new Promise((resolve) => {
            const check = () => {
                if (!this.transitioning) {
                    resolve(true);
                    return;
                }
                if (performance.now() - start >= timeoutMs) {
                    resolve(false);
                    return;
                }
                scheduleResponsiveFrame(check);
            };
            scheduleResponsiveFrame(check);
        });
    }

    _waitForStartIdle(timeoutMs = 6000) {
        if (!this.starting) return Promise.resolve(true);
        const start = performance.now();
        return new Promise((resolve) => {
            const check = () => {
                if (!this.starting) {
                    resolve(true);
                    return;
                }
                if (performance.now() - start >= timeoutMs) {
                    resolve(false);
                    return;
                }
                scheduleResponsiveFrame(check);
            };
            scheduleResponsiveFrame(check);
        });
    }

    async applyPreset(id, options = {}) {
        if (options.source !== 'playlist') this._stopPlaylistPlayback({ announce: false });
        const preset = this._allPresets().find((p) => p.id === id);
        if (this.wtfActive) this._stopWtf();
        if (!preset) return;
        if (this.transitioning) {
            const ready = await this._waitForTransitionIdle();
            if (!ready) return;
        }
        const previousPresetId = this.activePresetId;
        const previousParams = { ...this.params };
        const presetParams = stripPresetExcludedParams(preset.params);
        const target = normalizeParams(
            { ...this._baseForPreset(preset), ...presetParams, ...retainedPresetAccents(preset, this.params) },
            { preserveBlob: true }
        );
        target.statsOverlay = this.params.statsOverlay;
        const transitionOverride = Number(options.transitionSeconds);
        const transitionSeconds = Number.isFinite(transitionOverride)
            ? transitionOverride
            : (preset.transitionSeconds ?? this.params.transitionSeconds);
        target.transitionSeconds = this.params.transitionSeconds;
        const targetChanged = Object.keys(target).some((key) => target[key] !== this.params[key]);
        if (preset.id === this.activePresetId && !targetChanged) {
            this._renderPresets();
            return;
        }
        try {
            const completed = await this._transitionTo(target, transitionSeconds, {
                phase: 'preset-transition',
                presetId: preset.id,
                source: options.source || 'direct'
            });
            if (!completed) return;
            if (!preset.readonly) {
                preset.params = presetParams;
                this._persistPresets();
            }
            this.activePresetId = preset.id;
        } catch (error) {
            this.activePresetId = previousPresetId;
            this.params = previousParams;
            this._syncInputs();
            this._persist();
            this._applyVisualState();
            this._applyEffectiveRendererParams(this.renderParams(), 'preset-rollback');
            this._queueRendererFailureReport(error, {
                phase: 'preset-transition',
                presetId: preset.id,
                requestedBackend: target.backend,
                actualBackend: this.staticRuntime.getStats()?.backend || '',
                recovered: false
            });
            console.error(error);
        }
        this.midiRuntime?.rearmSoftTakeover();
        this._renderPresets();
    }

    async _transitionTo(target, seconds, rendererContext = {}) {
        const token = ++this.transitionToken;
        const before = { ...this.params };
        if (before.sceneFreeze !== target.sceneFreeze) freezeTouch(this.sceneTransport, target.sceneFreeze);
        const changed = Object.keys(target).filter((key) => target[key] !== before[key]);
        const needsRebuild = changed.some((key) => STRUCTURAL_KEYS.has(key)) ||
            ((before.paletteCycleMode !== 'off' || target.paletteCycleMode !== 'off') &&
            changed.some((key) => ['paletteId', 'paletteCycleMode'].includes(key)));
        if (seconds <= 0) {
            if (token !== this.transitionToken) return false;
            const mediaState = this._captureStaticMediaState(target);
            this.params = target;
            setCycleTransportRate(this.paletteCycleTransport, this.running ? target.paletteCycleSpeed : 0);
            setCycleTransportRate(this.sceneTransport, this.running && !target.sceneFreeze ? target.sceneSpeed : 0);
            this._syncInputs();
            this._persist();
            if (this.running) await this.restart({ mediaState });
            else this._applyVisualState();
            return token === this.transitionToken;
        }
        if (needsRebuild) {
            const fade = this._crossfadeRebuild(target, seconds, token, rendererContext);
            this._syncCopyButton();
            return fade.finally(() => this._syncCopyButton());
        }
        return this._tweenParams(before, target, seconds, {}, token);
    }

    _transitionFrameParams(from, to, t) {
        const eased = easeInOut(clamp(t, 0, 1));
        const frame = { ...to };
        for (const key of Object.keys(to)) {
            if (CLIENT_TWEEN_KEYS.has(key) && typeof from[key] === 'number' && typeof to[key] === 'number') {
                frame[key] = from[key] + (to[key] - from[key]) * eased;
            } else if (t < 0.5 && Object.prototype.hasOwnProperty.call(from, key)) {
                frame[key] = from[key];
            }
        }
        return frame;
    }

    async _tweenParams(from, to, seconds, options = {}, token = this.transitionToken) {
        this.transitioning = true;
        const duration = Math.max(1, seconds * 1000);
        const nativeTransition = await this._armNativeOutputTransition(
            from,
            to,
            duration,
            'tween',
            token
        );
        if (token !== this.transitionToken) {
            this._finishNativeOutputTransition(token, this.renderParams());
            if (this.retainedTransitionRendererToken === token && !this.transitioning) {
                this._applyEffectiveRendererParams(this.renderParams(), 'transition-interrupted');
            }
            return false;
        }
        return new Promise((resolve) => {
            const start = performance.now() + Math.max(0, nativeTransition.startAtUnixMs - Date.now());
            const changedKeys = Object.keys(to).filter((key) => to[key] !== from[key]);
            const tweenInputKeys = changedKeys.filter((key) => CLIENT_TWEEN_KEYS.has(key));
            const discreteInputKeys = changedKeys.filter((key) => !CLIENT_TWEEN_KEYS.has(key));
            const updatesBackground = changedKeys.includes('bgBlend');
            let discreteInputsSynced = false;
            const cancel = () => {
                this._finishNativeOutputTransition(token, this.renderParams());
                if (token === this.transitionToken && !options.keepTransitioning) this.transitioning = false;
                resolve(false);
            };
            const step = (now) => {
                if (token !== this.transitionToken) {
                    cancel();
                    return;
                }
                const t = clamp((now - start) / duration, 0, 1);
                this.params = this._transitionFrameParams(from, to, t);
                this._syncInputValues(tweenInputKeys);
                if (!discreteInputsSynced && t >= 0.5) {
                    this._syncInputValues(discreteInputKeys);
                    discreteInputsSynced = true;
                }
                if (updatesBackground) {
                    this._updateRendererBackground(this.renderParams());
                }
                if (this.running) {
                    this._applyEffectiveRendererParams(this.renderParams(), 'transition');
                }
                if (t < 1) {
                    scheduleResponsiveFrame(step);
                } else {
                    if (token !== this.transitionToken) {
                        cancel();
                        return;
                    }
                    this.params = to;
                    this._syncInputs();
                    this._persist();
                    this._applyVisualState();
                    this._applyEffectiveRendererParams(this.renderParams(), 'transition');
                    this._finishNativeOutputTransition(token, this.renderParams());
                    if (!options.keepTransitioning) this.transitioning = false;
                    resolve(true);
                }
            };
            scheduleResponsiveFrame(step);
        });
    }

    _captureTransitionFrame() {
        const rect = els.container.getBoundingClientRect();
        const dpr = Math.max(1, window.devicePixelRatio || 1);
        const width = Math.max(1, Math.floor(rect.width * dpr));
        const height = Math.max(1, Math.floor(rect.height * dpr));
        const activeSurface = this._activeRenderSurface();
        let oldSnapshot = null;

        if (activeSurface) {
            const source = activeSurface;
            const sourceWidth = source?.videoWidth || source?.naturalWidth || source?.width || 0;
            const sourceHeight = source?.videoHeight || source?.naturalHeight || source?.height || 0;
            if (sourceWidth > 0 && sourceHeight > 0) {
                const snapshot = document.createElement('canvas');
                snapshot.width = width;
                snapshot.height = height;
                const ctx = snapshot.getContext('2d', { alpha: true });
                const scale = Math.min(width / sourceWidth, height / sourceHeight);
                const drawWidth = Math.max(1, Math.floor(sourceWidth * scale));
                const drawHeight = Math.max(1, Math.floor(sourceHeight * scale));
                const dx = Math.floor((width - drawWidth) / 2);
                const dy = Math.floor((height - drawHeight) / 2);

                try {
                    ctx.clearRect(0, 0, width, height);
                    ctx.fillStyle = '#030405';
                    ctx.fillRect(0, 0, width, height);
                    ctx.imageSmoothingEnabled = Boolean(this.params.smoothing);
                    ctx.filter = 'none';
                    ctx.drawImage(source, dx, dy, drawWidth, drawHeight);
                    if (canvasHasVisibleSignal(snapshot)) oldSnapshot = snapshot;
                    else console.debug('[Transition] Render surface capture was blank; using software preset snapshot.');
                } catch (error) {
                    console.info('[Transition] Surface could not be captured:', error);
                }
            }
        }

        oldSnapshot ||= this._makeSoftwareTransitionSnapshot(this.params, width, height);
        if (!oldSnapshot) return false;
        return this._showTransitionSnapshot(oldSnapshot);
    }

    _styleTransitionCanvas(canvas) {
        canvas.style.position = 'absolute';
        canvas.style.inset = '0';
        canvas.style.width = '100%';
        canvas.style.height = '100%';
        canvas.style.objectFit = 'contain';
        canvas.style.imageRendering = 'pixelated';
    }

    _showTransitionSnapshot(snapshot) {
        els.transitionLayer.innerHTML = '';
        els.transitionLayer.style.opacity = '1';
        this.transitionFadeCanvas = snapshot;
        this._styleTransitionCanvas(snapshot);
        els.transitionLayer.appendChild(snapshot);
        els.transitionLayer.style.display = 'block';
        return true;
    }

    _insertTransitionUnderlay(snapshot) {
        if (!snapshot || !this.transitionFadeCanvas || !els.transitionLayer.contains(this.transitionFadeCanvas)) return false;
        this._styleTransitionCanvas(snapshot);
        els.transitionLayer.insertBefore(snapshot, this.transitionFadeCanvas);
        return true;
    }

    _makeSoftwareTransitionSnapshot(params, width, height, options = {}) {
        if (params.sourceMode !== 'static') return false;
        const source = this._staticMediaSource();
        const frameCount = Number(this.staticRuntime.renderer?.frameCount ?? 0);
        try {
            const snapshot = renderSoftwareCellSnapshot(source, { ...params, sceneTransport: this.sceneTransport }, width, height, frameCount, {
                maxCells: options.maxCells ?? 35000,
                sampleLimit: options.sampleLimit ?? 700
            });
            return snapshot && canvasHasVisibleSignal(snapshot) ? snapshot : null;
        } catch (error) {
            console.info('[Transition] Software preset snapshot failed:', error);
            return null;
        }
    }

    _hideTransitionLayer() {
        els.transitionLayer.style.display = 'none';
        els.transitionLayer.style.opacity = '0';
        els.transitionLayer.innerHTML = '';
        this.transitionFadeCanvas = null;
    }

    async _paintCurrentFrame(frameCount = 5, minPaintedFrames = 2) {
        const renderer = this.staticRuntime.renderer;
        const startFrame = Number(renderer?.frameCount ?? 0);
        let advanced = !renderer || !Number.isFinite(startFrame);
        for (let i = 0; i < frameCount; i++) {
            if (renderer?.renderFrame) {
                renderer.renderFrame();
            } else if (renderer?._renderFrame) {
                renderer._renderFrame();
            }
            if (renderer?.device?.queue?.onSubmittedWorkDone) {
                await settleWithTimeout(renderer.device.queue.onSubmittedWorkDone(), GPU_QUEUE_SETTLE_TIMEOUT_MS);
            }
            if (Number(renderer?.frameCount ?? startFrame) > startFrame) advanced = true;
            await new Promise((resolve) => scheduleResponsiveFrame(resolve));
            if (advanced && i + 1 >= minPaintedFrames) break;
        }
        await new Promise((resolve) => scheduleResponsiveFrame(resolve));
        return advanced;
    }

    _crossfadeLiveRenderer(target, seconds, token = this.transitionToken, rendererContext = {}) {
        this.transitioning = true;
        return new Promise((resolve, reject) => {
            const duration = Math.max(80, seconds * 1000);
            const runtime = this.staticRuntime;
            const from = { ...this.params };
            let prepared = null;
            let finished = false;
            const active = () => token === this.transitionToken;

            const cancel = () => {
                if (finished) return;
                finished = true;
                this._finishNativeOutputTransition(token, this.renderParams());
                if (this.retainedTransitionRendererToken === token) {
                    runtime.finishCrossfadeRenderer(prepared);
                    this._applyEffectiveRendererParams(this.renderParams(), 'transition-interrupted');
                } else {
                    runtime.cancelCrossfadeRenderer(prepared);
                }
                if (active()) this.transitioning = false;
                resolve(false);
            };

            const finish = () => {
                if (finished) return;
                finished = true;
                if (!active()) {
                    this._finishNativeOutputTransition(token, this.renderParams());
                    runtime.cancelCrossfadeRenderer(prepared);
                    resolve(false);
                    return;
                }
                this._finishNativeOutputTransition(token, target);
                runtime.finishCrossfadeRenderer(prepared);
                this.transitioning = false;
                resolve(true);
            };

            const run = async () => {
                if (!active()) {
                    cancel();
                    return;
                }
                this.params = target;
                this._syncInputs();
                this._persist();
                this._applyVisualState();

                prepared = await runtime.prepareCrossfadeRenderer(target, rendererContext);
                if (!active()) {
                    cancel();
                    return;
                }
                if (!prepared) {
                    await this.restart({ mediaState: this._captureStaticMediaState(target) });
                    if (!active()) {
                        cancel();
                        return;
                    }
                    finish();
                    return;
                }

                await this._ensureStaticVideoPlayback();
                this.setConnection(this._staticConnectionLabel());
                this._applyMainPreviewRendererParams(this.renderParams(), 'transition');
                this._updatePopoutRendererParams(this.renderParams());
                this.updateMeters();
                if (this.popout && !this.popout.closed) {
                    this._restartPopoutOutput().catch((error) => console.warn('[Popout] Restart failed:', error));
                }

                await this._paintCurrentFrame(3, 1);

                const nativeTransition = await this._armNativeOutputTransition(
                    from,
                    target,
                    duration,
                    'crossfade',
                    token
                );
                if (!active()) {
                    cancel();
                    return;
                }
                const start = performance.now() + Math.max(0, nativeTransition.startAtUnixMs - Date.now());
                const step = (now) => {
                    if (!active()) {
                        cancel();
                        return;
                    }
                    const t = clamp((now - start) / duration, 0, 1);
                    const outputParams = this._transitionFrameParams(from, target, t);
                    if (prepared?.oldLayer) prepared.oldLayer.style.opacity = String(crossfadeOut(t));
                    this._updatePopoutRendererParams(outputParams);
                    this._syncNativeOutputWindow(outputParams, NATIVE_OUTPUT_REACTIVE_SYNC_MS);
                    if (t < 1) scheduleResponsiveFrame(step);
                    else finish();
                };
                scheduleResponsiveFrame(step);
            };

            run().catch((error) => {
                runtime.cancelCrossfadeRenderer(prepared);
                this._finishNativeOutputTransition(token, from);
                if (active()) {
                    this.params = from;
                    this._syncInputs();
                    this._persist();
                    this._applyVisualState();
                    this._applyEffectiveRendererParams(this.renderParams(), 'transition-rollback');
                    this.transitioning = false;
                }
                reject(error);
            });
        });
    }

    _crossfadeRebuild(target, seconds, token = this.transitionToken, rendererContext = {}) {
        if (
            this.running &&
            this.params.sourceMode === 'static' &&
            target.sourceMode === 'static' &&
            this.staticRuntime.canReuseSource(target)
        ) {
            return this._crossfadeLiveRenderer(target, seconds, token, rendererContext);
        }

        this.transitioning = true;
        return new Promise((resolve) => {
            const duration = Math.max(80, seconds * 1000);
            const captured = this.running ? this._captureTransitionFrame() : false;
            const mediaState = this._captureStaticMediaState(target);
            let fadeDone = !captured;
            let rebuildDone = false;
            let finished = false;
            let fadeStarted = false;
            const active = () => token === this.transitionToken;

            const cancel = () => {
                if (finished) return;
                finished = true;
                if (active()) {
                    this._hideTransitionLayer();
                    this.transitioning = false;
                }
                resolve(false);
            };

            const finish = () => {
                if (finished || !fadeDone || !rebuildDone) return;
                finished = true;
                if (!active()) {
                    resolve(false);
                    return;
                }
                this._hideTransitionLayer();
                this.transitioning = false;
                resolve(true);
            };

            const startFade = () => {
                if (!captured || fadeStarted) return;
                fadeStarted = true;
                const start = performance.now();
                const step = (now) => {
                    if (!active()) {
                        cancel();
                        return;
                    }
                    const t = clamp((now - start) / duration, 0, 1);
                    const opacity = String(crossfadeOut(t));
                    if (this.transitionFadeCanvas) this.transitionFadeCanvas.style.opacity = opacity;
                    else els.transitionLayer.style.opacity = opacity;
                    if (t < 1) {
                        scheduleResponsiveFrame(step);
                    } else {
                        fadeDone = true;
                        finish();
                    }
                };
                scheduleResponsiveFrame(step);
            };

            const prepareUnderlayThenFade = () => {
                if (!captured) return;
                const width = this.transitionFadeCanvas?.width || 0;
                const height = this.transitionFadeCanvas?.height || 0;
                const fallbackTimer = window.setTimeout(startFade, 90);
                scheduleResponsiveFrame(() => {
                    window.setTimeout(() => {
                        if (!active()) {
                            window.clearTimeout(fallbackTimer);
                            cancel();
                            return;
                        }
                        try {
                            const underlay = this._makeSoftwareTransitionSnapshot(target, width, height, { maxCells: 30000, sampleLimit: 700 });
                            if (underlay) this._insertTransitionUnderlay(underlay);
                        } finally {
                            window.clearTimeout(fallbackTimer);
                            startFade();
                        }
                    }, 0);
                });
            };

            const rebuild = async () => {
                if (!active()) {
                    cancel();
                    return;
                }
                this.params = target;
                this._syncInputs();
                this._persist();
                if (this.running) {
                    await this.restart({ mediaState, rendererContext });
                    if (!active()) {
                        cancel();
                        return;
                    }
                    if (this.params.sourceMode === 'static') {
                        const painted = await this._paintCurrentFrame();
                        if (!painted) await new Promise((resolve) => setTimeout(resolve, 120));
                    }
                } else {
                    this._applyVisualState();
                }
                rebuildDone = true;
                finish();
            };

            prepareUnderlayThenFade();
            rebuild().catch((error) => {
                console.error(error);
                rebuildDone = true;
                fadeDone = true;
                finish();
            });
        });
    }

    _saveCurrentPreset() {
        const name = prompt('Preset name', 'Custom Remix');
        if (name) this._saveNamedPreset(name);
    }

    _saveNamedPreset(name) {
        if (this.userPresets.length >= MAX_USER_PRESETS) return false;
        const preset = {
            id: `user-${Date.now()}`,
            name,
            transitionSeconds: this.params.transitionSeconds,
            readonly: false,
            params: renderPresetParams(this.params)
        };
        if (this.userPresets.some(({ id }) => id === preset.id)) return false;
        const previous = this.userPresets;
        this.userPresets = [...previous, preset];
        try {
            this._persistPresets();
        } catch (error) {
            this.userPresets = previous;
            throw error;
        }
        this.activePresetId = preset.id;
        this._renderPresets();
        return true;
    }

    _selectedUserPreset() {
        return this.userPresets.find((p) => p.id === this.activePresetId);
    }

    _duplicatePreset() {
        const source = this._allPresets().find((p) => p.id === this.activePresetId);
        if (!source) return;
        const name = prompt('Duplicate preset name', `${source.name} Copy`);
        if (!name) return;
        const preset = {
            ...clone(source),
            id: `user-${Date.now()}`,
            name,
            readonly: false,
            params: stripPresetExcludedParams(source.params)
        };
        this.userPresets.push(preset);
        this.activePresetId = preset.id;
        this._persistPresets();
        this._renderPresets();
    }

    _updatePreset() {
        const preset = this._selectedUserPreset();
        if (!preset || !this._isUserPresetDirty(preset)) return;
        preset.params = renderPresetParams(this.params);
        preset.transitionSeconds = this.params.transitionSeconds;
        this._persistPresets();
        this._renderPresets();
    }

    async _deletePreset() {
        const preset = this._selectedUserPreset();
        if (!preset) return;
        if (!confirm(`Delete preset "${preset.name}"?`)) return;
        this.userPresets = this.userPresets.filter((p) => p.id !== preset.id);
        this.activePresetId = DEFAULT_PRESET_ID;
        this._persistPresets();
        const fallback = BUILTIN_PRESETS.find((item) => item.id === this.activePresetId);
        if (fallback) {
            const fallbackParams = stripPresetExcludedParams(fallback.params);
            const target = normalizeParams(
                { ...this._baseForPreset(fallback), ...fallbackParams },
                { preserveBlob: true }
            );
            target.transitionSeconds = this.params.transitionSeconds;
            target.statsOverlay = this.params.statsOverlay;
            try {
                await this._transitionTo(target, fallback.transitionSeconds ?? this.params.transitionSeconds);
            } catch (error) {
                console.error(error);
            }
        }
        this._renderPresets();
    }

    _sanitizedUserPresets() {
        const usedIds = new Set(BUILTIN_PRESETS.map((preset) => preset.id));
        return (Array.isArray(this.userPresets) ? this.userPresets : [])
            .slice(0, MAX_USER_PRESETS)
            .map((preset, idx) => sanitizeUserPreset(
                preset,
                idx,
                this.params.transitionSeconds,
                { usedIds }
            ));
    }

    async _exportPresets() {
        const payload = JSON.stringify({ presets: this._sanitizedUserPresets() }, null, 2);
        try {
            await navigator.clipboard.writeText(payload);
            alert('User presets copied to clipboard.');
        } catch {
            prompt('Copy preset JSON', payload);
        }
    }

    _importPresets() {
        const raw = prompt('Paste preset JSON');
        if (!raw) return;
        try {
            const parsed = JSON.parse(raw);
            const incoming = Array.isArray(parsed) ? parsed : parsed.presets;
            if (!Array.isArray(incoming)) throw new Error('Missing presets array');
            if (incoming.length > MAX_USER_PRESETS) {
                throw new Error(`Import is limited to ${MAX_USER_PRESETS} presets`);
            }
            const usedIds = new Set(BUILTIN_PRESETS.map((preset) => preset.id));
            this.userPresets = incoming.map((preset, idx) => sanitizeUserPreset(
                preset,
                idx,
                this.params.transitionSeconds,
                { strict: true, usedIds }
            ));
            if (!this._allPresets().some((preset) => preset.id === this.activePresetId)) {
                this.activePresetId = DEFAULT_PRESET_ID;
            }
            this._persistPresets();
            this._renderPresets();
        } catch (error) {
            alert(`Import failed: ${error.message}`);
        }
    }

    midiTargetDescriptors() {
        if (this._midiTargetDescriptors) return this._midiTargetDescriptors;
        const targets = [];
        const excludedGroups = new Set(['Camera', 'Stream']);
        for (const group of CONTROL_GROUPS) {
            if (excludedGroups.has(group.title)) continue;
            for (const config of group.controls) {
                if (config.type === 'range') {
                    targets.push({
                        id: `visual.${config.key}`,
                        label: `Visual / ${config.label}`,
                        type: 'range',
                        min: config.min,
                        max: config.max,
                        step: config.step
                    });
                } else if (config.type === 'select') {
                    targets.push({
                        id: `visual.${config.key}`,
                        label: `Visual / ${config.label}`,
                        type: 'enum',
                        options: config.options.map(([value]) => typeof DEFAULT_PARAMS[config.key] === 'number' ? Number(value) : value)
                    });
                }
            }
        }
        targets.push({
            id: 'visual.backend',
            label: 'Visual / Backend',
            type: 'enum',
            options: ['auto', 'webgpu', 'webgl2', 'canvas2d', 'pixel-canvas']
        });
        targets.push({ id: 'macro.visualIntensity', label: 'Macro / Visual Intensity', type: 'range', min: 0, max: 1, step: 0.01 });
        for (const config of AUDIO_REACTIVE_CONTROLS) {
            targets.push({
                id: `audio.${config.key}`,
                label: `Audio / ${config.label}`,
                type: 'range',
                min: config.min,
                max: config.max,
                step: config.step
            });
        }
        targets.push({
            id: 'audio.preset',
            label: 'Audio / Reactive Preset',
            type: 'enum',
            options: AUDIO_REACTIVE_PRESETS.map((preset) => preset.id)
        });
        const actions = [
            ['action.preset.previous', 'Action / Previous Visual Preset'],
            ['action.preset.next', 'Action / Next Visual Preset'],
            ['action.preset.clear', 'Action / Clear Preset Entry'],
            ['action.preset.enter', 'Action / Apply Preset Entry'],
            ['action.wtf.toggle', 'Action / Toggle WTF'],
            ['action.audio.toggle', 'Action / Toggle Audio Reactivity'],
            ['action.visual.sceneFreeze.toggle', 'Action / Freeze Scene'],
            ['action.visual.sceneReset', 'Action / Reset Scene and Trails'],
            ['action.visual.accentVariation.next', 'Action / Another Fractal Variation'],
            ['action.visual.accentSubtleLimit.toggle', 'Action / Toggle Subtle Limit'],
            ['action.visual.glyphMode.toggle', 'Action / Toggle Glyph Mode'],
            ['action.visual.solidMode.toggle', 'Action / Toggle Solid Mode'],
            ['action.visual.smoothing.toggle', 'Action / Toggle Smoothing'],
            ['action.visual.autoRows.toggle', 'Action / Toggle Auto Rows'],
            ['action.visual.palette.next', 'Action / Next Palette'],
            ['action.visual.dither.next', 'Action / Next Dither Mode'],
            ['action.visual.ditherInvert.toggle', 'Action / Invert Dither'],
            ['action.visual.charset.next', 'Action / Next Character Set'],
            ['action.visual.fontFamily.next', 'Action / Next Font'],
            ['action.audio.preset.previous', 'Action / Previous Audio Preset'],
            ['action.audio.preset.next', 'Action / Next Audio Preset'],
            ['action.audio.reset', 'Action / Reset Audio Settings'],
            ['action.visual.resetPreset', 'Action / Reset Current Visual Preset'],
            ['action.midi.rearmPickup', 'Action / Re-arm Soft Takeover']
        ];
        for (const [id, label] of actions) targets.push({ id, label, type: 'action' });
        this._midiTargetDescriptors = targets;
        return this._midiTargetDescriptors;
    }

    midiTargetDescriptor(id) {
        const template = this.midiTargetDescriptors().find((target) => target.id === id);
        if (!template) return null;
        const descriptor = { ...template };
        if (id.startsWith('visual.')) descriptor.value = this.params[id.slice('visual.'.length)];
        else if (id.startsWith('audio.')) descriptor.value = this.audioReactive[id.slice('audio.'.length)];
        else if (id === 'macro.visualIntensity') descriptor.value = clamp((Number(this.params.contrastBoost || 1) - 0.55) / 2, 0, 1);
        return descriptor;
    }

    _applyMidiVisualValue(key, value) {
        const config = CONTROL_CONFIG_BY_KEY.get(key);
        if (key === 'backend') {
            const allowed = ['auto', 'webgpu', 'webgl2', 'canvas2d', 'pixel-canvas'];
            if (!allowed.includes(value)) return false;
            this.params.backend = value;
        } else if (!config || !['range', 'select', 'checkbox'].includes(config.type)) {
            return false;
        } else if (config.type === 'range') {
            const numeric = Number(value);
            if (!Number.isFinite(numeric)) return false;
            this.params[key] = clampParamValue(key, numeric);
        } else if (config.type === 'select') {
            const allowed = config.options.map(([option]) => typeof DEFAULT_PARAMS[key] === 'number' ? Number(option) : option);
            if (!allowed.includes(value)) return false;
            this.params[key] = value;
        } else {
            this.params[key] = Boolean(value);
        }
        if (this.wtfActive) this._stopWtf();
        this._syncInputs();
        this._paramChanged(key, STRUCTURAL_KEYS.has(key));
        return true;
    }

    _applyMidiAudioValue(key, value) {
        if (key === 'preset') {
            return this._selectAudioReactivePreset(value);
        } else {
            const config = AUDIO_REACTIVE_CONTROLS.find((control) => control.key === key);
            if (!config) return false;
            const numeric = Number(value);
            if (!Number.isFinite(numeric)) return false;
            this.audioReactive[key] = clamp(numeric, config.min, config.max);
        }
        this.audioReactive = sanitizeAudioReactiveSettings(this.audioReactive);
        this.audioReactiveRuntime.updateSettings();
        this._syncAudioReactiveUi(true);
        return true;
    }

    _applyMidiVisualIntensity(value) {
        const amount = clamp(Number(value || 0), 0, 1);
        this.params.brightness = clampParamValue('brightness', 0.65 + amount * 0.85);
        this.params.contrastBoost = clampParamValue('contrastBoost', 0.55 + amount * 2);
        this.params.saturationBoost = clampParamValue('saturationBoost', 0.4 + amount * 2.35);
        this.params.gamma = clampParamValue('gamma', 1.5 - amount * 0.78);
        this.params.bgBlend = clampParamValue('bgBlend', 0.52 - amount * 0.4);
        if (this.wtfActive) this._stopWtf();
        this._syncInputs();
        this._persist();
        this._applyVisualState();
        if (this.running) this._applyEffectiveRendererParams(this.renderParams(), 'midi-macro');
        return true;
    }

    _cycleMidiPreset(direction) {
        const presets = this._alphabeticalPresets();
        if (!presets.length) return false;
        const current = Math.max(0, presets.findIndex((preset) => preset.id === this.activePresetId));
        const index = (current + direction + presets.length) % presets.length;
        this.applyPreset(presets[index].id).catch((error) => console.warn('[MIDI] Preset change failed:', error));
        return true;
    }

    _midiPresetSlots() {
        const presets = this._allPresets();
        const available = new Map(presets.map((preset) => [preset.id, preset]));
        const stored = parseStoredJson(MIDI_PRESET_SLOTS_KEY, []);
        const storedIds = Array.isArray(stored) ? stored.slice(0, 128) : [];
        const ids = storedIds.map(() => null);
        const assigned = new Set();
        for (let index = 0; index < storedIds.length; index++) {
            const id = storedIds[index];
            if (typeof id === 'string' && available.has(id) && !assigned.has(id)) {
                ids[index] = id;
                assigned.add(id);
            }
        }
        for (const preset of presets) {
            if (assigned.has(preset.id)) continue;
            if (ids.length < 128) ids.push(preset.id);
            else {
                const open = ids.indexOf(null);
                if (open < 0) break;
                ids[open] = preset.id;
            }
            assigned.add(preset.id);
        }
        saveJson(MIDI_PRESET_SLOTS_KEY, ids);
        return Array.from({ length: 128 }, (_, index) => available.get(ids[index]) || null);
    }

    _cycleAudioPreset(direction) {
        const presets = AUDIO_REACTIVE_PRESETS;
        const current = Math.max(0, presets.findIndex((preset) => preset.id === this.audioReactive.preset));
        const index = (current + direction + presets.length) % presets.length;
        return this._applyMidiAudioValue('preset', presets[index].id);
    }

    applyMidiTarget(target, payload = {}) {
        if (payload.kind === 'value') {
            if (target === 'macro.visualIntensity') return this._applyMidiVisualIntensity(payload.value);
            if (target.startsWith('visual.')) return this._applyMidiVisualValue(target.slice('visual.'.length), payload.value);
            if (target.startsWith('audio.')) return this._applyMidiAudioValue(target.slice('audio.'.length), payload.value);
            return false;
        }
        const binding = payload.binding || {};
        switch (target) {
            case 'action.preset.previous': return this._cycleMidiPreset(-1);
            case 'action.preset.next': return this._cycleMidiPreset(1);
            case 'action.preset.digit':
                this.midiRuntime.appendPresetDigit(binding.digit);
                return true;
            case 'action.preset.clear':
                this.midiRuntime.clearPresetEntry();
                return true;
            case 'action.preset.enter': {
                const slot = this.midiRuntime.consumePresetEntry();
                const preset = slot ? this._midiPresetSlots()[slot - 1] : null;
                if (!preset) {
                    this.midiRuntime.status = slot ? `Preset slot ${slot} is empty` : 'Enter a preset slot from 1 to 128';
                    this.midiRuntime._syncUi();
                    return false;
                }
                this.applyPreset(preset.id).catch((error) => console.warn('[MIDI] Preset slot failed:', error));
                return true;
            }
            case 'action.wtf.toggle':
                this.toggleWtf();
                return true;
            case 'action.audio.toggle':
                this._toggleAudioReactive().catch((error) => console.warn('[MIDI] Audio toggle failed:', error));
                return true;
            case 'action.visual.sceneFreeze.toggle': return this._applyMidiVisualValue('sceneFreeze', !this.params.sceneFreeze);
            case 'action.visual.sceneReset': return this._resetScene();
            case 'action.visual.accentVariation.next': return this._nextAccentVariation();
            case 'action.visual.accentSubtleLimit.toggle': return this._applyMidiVisualValue('accentSubtleLimit', !this.params.accentSubtleLimit);
            case 'action.visual.glyphMode.toggle': return this._applyMidiVisualValue('glyphMode', !this.params.glyphMode);
            case 'action.visual.solidMode.toggle': return this._applyMidiVisualValue('solidMode', !this.params.solidMode);
            case 'action.visual.smoothing.toggle': return this._applyMidiVisualValue('smoothing', !this.params.smoothing);
            case 'action.visual.autoRows.toggle': return this._applyMidiVisualValue('autoRows', !this.params.autoRows);
            case 'action.visual.palette.next': {
                const ids = PALETTE_OPTIONS.map(([id]) => id);
                const current = ids.indexOf(this.params.paletteId);
                return this._applyMidiVisualValue('paletteId', ids[(current + 1) % ids.length]);
            }
            case 'action.visual.dither.next': {
                const ids = DITHER_MODE_OPTIONS.map(([id]) => id);
                const current = ids.indexOf(this.params.ditherMode);
                return this._applyMidiVisualValue('ditherMode', ids[(current + 1) % ids.length]);
            }
            case 'action.visual.ditherInvert.toggle': return this._applyMidiVisualValue('ditherInvert', !this.params.ditherInvert);
            case 'action.visual.charset.next': {
                const current = CHARACTER_SET_IDS.indexOf(this.params.charset);
                return this._applyMidiVisualValue('charset', CHARACTER_SET_IDS[(current + 1) % CHARACTER_SET_IDS.length]);
            }
            case 'action.visual.fontFamily.next': {
                const current = FONT_FAMILY_IDS.indexOf(this.params.fontFamily);
                return this._applyMidiVisualValue('fontFamily', FONT_FAMILY_IDS[(current + 1) % FONT_FAMILY_IDS.length]);
            }
            case 'action.audio.preset.previous': return this._cycleAudioPreset(-1);
            case 'action.audio.preset.next': return this._cycleAudioPreset(1);
            case 'action.audio.preset.select': {
                const preset = AUDIO_REACTIVE_PRESETS[binding.presetIndex];
                return preset ? this._applyMidiAudioValue('preset', preset.id) : false;
            }
            case 'action.audio.reset': {
                const preserved = {
                    enabled: this.audioReactive.enabled,
                    source: this.audioReactive.source,
                    inputDeviceId: this.audioReactive.inputDeviceId
                };
                this.audioReactive = { ...AUDIO_REACTIVE_DEFAULTS, ...preserved };
                this.audioReactiveRuntime.updateSettings();
                this._syncAudioReactiveUi(true);
                return true;
            }
            case 'action.visual.resetPreset':
                if (this.activePresetId) this.applyPreset(this.activePresetId).catch((error) => console.warn('[MIDI] Preset reset failed:', error));
                return Boolean(this.activePresetId);
            case 'action.midi.rearmPickup':
                this.midiRuntime.rearmSoftTakeover();
                return true;
            default: return false;
        }
    }

    _persist() {
        const prefs = persistedParams(this.params);
        if (this.youtube?.localMute != null) prefs.muted = this.youtube.localMute;
        saveJson(STORAGE_KEY, prefs);
    }

    _persistPresets() {
        this.userPresets = this._sanitizedUserPresets();
        saveJson(PRESET_KEY, this.userPresets);
        this._persistPlaylists();
    }
}

const app = new RendererLabApp();
app.init();
window.ascilineRemix = app;

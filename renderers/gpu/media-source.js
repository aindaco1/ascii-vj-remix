/**
 * Media Source - Unified abstraction for video and image sources
 * Normalizes different media types for the ASCII rendering pipeline.
 */

const MEDIA_EXTENSIONS = {
    video: ['.mp4', '.webm', '.mkv'],
    image: ['.jpg', '.jpeg', '.png', '.tif', '.tiff', '.gif', '.svg']
};

const TIFF_EXTENSIONS = ['.tif', '.tiff'];
const BUNDLED_DEMO_VIDEO_URLS = Object.freeze({
    mp4: 'media/demo-video-2.mp4',
    webm: 'media/demo-video-2.webm'
});

function bundledDemoVideoUrl(userAgent = globalThis.navigator?.userAgent || '') {
    const normalized = String(userAgent || '');
    const linuxDesktop = /\bLinux\b/i.test(normalized) && !/Android|CrOS/i.test(normalized);
    return linuxDesktop ? BUNDLED_DEMO_VIDEO_URLS.webm : BUNDLED_DEMO_VIDEO_URLS.mp4;
}

function isBundledDemoVideoUrl(url) {
    const normalized = String(url || '');
    return Object.values(BUNDLED_DEMO_VIDEO_URLS).includes(normalized);
}

function bundledDemoVideoNativeSource(url) {
    if (!isBundledDemoVideoUrl(url)) return null;
    const mediaUrl = String(url);
    return {
        id: `bundled:${mediaUrl}`,
        provider: 'tauri-bundled',
        url: mediaUrl,
        name: mediaUrl.split('/').pop() || 'Demo Video',
        mediaType: 'video'
    };
}

function nativeVideoFallbackSource(params, selectedNativeFile = null) {
    if (params?.mediaType !== 'video') return null;
    if (
        selectedNativeFile?.id &&
        params.mediaUrl === selectedNativeFile.url
    ) {
        return selectedNativeFile;
    }
    return bundledDemoVideoNativeSource(params.mediaUrl);
}

function detectMediaType(url) {
    const lower = url.toLowerCase();
    if (lower.startsWith('camera://')) return 'camera';
    for (const ext of MEDIA_EXTENSIONS.video) {
        if (lower.endsWith(ext)) return 'video';
    }
    for (const ext of MEDIA_EXTENSIONS.image) {
        if (lower.endsWith(ext)) return 'image';
    }
    console.warn('[MediaSource] Unknown extension, defaulting to video:', url);
    return 'video';
}

function isTiff(url) {
    const lower = url.toLowerCase();
    return TIFF_EXTENSIONS.some(ext => lower.endsWith(ext));
}

function shouldUseAnonymousCrossOrigin(url) {
    const value = String(url || '');
    return /^https?:\/\//i.test(value) && !/^https?:\/\/asset\.localhost(?::\d+)?\//i.test(value);
}

/**
 * Load a media source (video or image) and return a normalized interface
 * @param {string} url - URL of the media file
 * @param {Object} options - Options
 * @param {string} options.type - Force media type ('video', 'image', 'camera', or 'camera-mix'), auto-detected if omitted
 * @param {boolean} options.loop - Loop video (default: true)
 * @param {boolean} options.muted - Mute video (default: true)
 * @param {boolean} options.anonymous - Request CORS for a registered local video
 * @returns {Promise<MediaSource>} Resolved media source
 */
async function loadMediaSource(url, options = {}) {
    const type = options.type || detectMediaType(url);

    if (type === 'camera' || type === 'camera-mix') {
        return loadCameraSource(options.stream, { ...options, sourceType: type });
    } else if (type === 'video') {
        return loadVideoSource(url, options);
    } else {
        return loadImageSource(url, options);
    }
}

// New identity per decoded frame, shared by every consumer of this element.
// Only arm a callback when someone needs a reusable texture or IPC packet.
// A missing or suspended callback must never freeze an active source.
function videoFrames(video) {
    let token = Symbol();
    let callback;
    let updatedAt = -Infinity;
    const invalidate = () => {
        token = Symbol();
        updatedAt = performance.now();
    };
    const events = ['loadeddata', 'seeked', 'resize', 'pause', 'ended'];
    for (const event of events) video.addEventListener(event, invalidate);

    return {
        current() {
            if (typeof video.requestVideoFrameCallback !== 'function' ||
                video.seeking || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) return null;
            if (callback == null) {
                try {
                    callback = video.requestVideoFrameCallback(() => {
                        callback = null;
                        invalidate();
                    });
                } catch { return null; }
            }
            if (!video.paused && performance.now() - updatedAt > 100) return null;
            return token;
        },
        destroy() {
            if (callback != null) video.cancelVideoFrameCallback?.(callback);
            for (const event of events) video.removeEventListener(event, invalidate);
        }
    };
}

async function loadCameraSource(stream, options = {}) {
    if (!stream) throw new Error('Camera stream is not available');

    const video = document.createElement('video');
    video.srcObject = stream;
    video.autoplay = true;
    video.loop = false;
    video.muted = true;
    video.playsInline = true;
    video.style.display = 'none';
    document.body.appendChild(video);

    const track = stream.getVideoTracks?.()[0] || null;
    const settings = track?.getSettings?.() || {};

    await new Promise((resolve, reject) => {
        let settled = false;
        const finish = () => {
            if (settled) return;
            if (video.videoWidth > 0 && video.videoHeight > 0) {
                settled = true;
                cleanup();
                resolve();
            }
        };
        const timeout = setTimeout(() => {
            if (settled) return;
            if (video.videoWidth > 0 && video.videoHeight > 0) {
                settled = true;
                cleanup();
                resolve();
                return;
            }
            if (settings.width && settings.height) {
                settled = true;
                cleanup();
                resolve();
                return;
            }
            settled = true;
            cleanup();
            reject(new Error('Camera did not produce video dimensions'));
        }, options.readyTimeoutMs || 3500);
        const fail = () => {
            if (settled) return;
            settled = true;
            cleanup();
            reject(new Error('Camera video element failed'));
        };
        const cleanup = () => {
            clearTimeout(timeout);
            video.removeEventListener('loadedmetadata', finish);
            video.removeEventListener('loadeddata', finish);
            video.removeEventListener('canplay', finish);
            video.removeEventListener('error', fail);
        };
        video.addEventListener('loadedmetadata', finish);
        video.addEventListener('loadeddata', finish);
        video.addEventListener('canplay', finish);
        video.addEventListener('error', fail, { once: true });
        video.play().then(finish).catch(() => finish());
    });

    const width = video.videoWidth || settings.width || 640;
    const height = video.videoHeight || settings.height || 480;

    const sourceType = options.sourceType || 'camera';

    const frames = videoFrames(video);
    return {
        type: sourceType,
        element: video,
        canvas: null,
        width,
        height,
        ready: true,
        isVideo: true,
        isImage: false,
        isCamera: true,
        isCameraMix: sourceType === 'camera-mix',
        stream,

        get frameToken() { return frames.current(); },
        play() { return video.play(); },
        pause() { video.pause(); },
        destroy() {
            frames.destroy();
            video.pause();
            video.srcObject = null;
            video.remove();
            if (options.stopTracks !== false) {
                stream.getTracks?.().forEach((streamTrack) => streamTrack.stop());
            }
        }
    };
}

async function loadVideoSource(url, options = {}) {
    const video = document.createElement('video');
    // WebKit silences cross-origin media in Web Audio without a CORS-enabled load.
    if (options.anonymous || shouldUseAnonymousCrossOrigin(url)) video.crossOrigin = 'anonymous';
    video.src = url;
    video.loop = options.loop !== false;
    video.muted = options.muted !== false;
    video.playsInline = true;
    video.preload = 'auto';
    video.style.display = 'none';
    document.body.appendChild(video);

    await new Promise((resolve, reject) => {
        let settled = false;
        const finish = () => {
            if (settled) return;
            if (video.videoWidth > 0 && video.videoHeight > 0 && video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
                settled = true;
                cleanup();
                resolve();
            }
        };
        const timeout = setTimeout(() => {
            if (settled) return;
            if (video.videoWidth > 0 && video.videoHeight > 0) {
                settled = true;
                cleanup();
                resolve();
                return;
            }
            settled = true;
            cleanup();
            reject(new Error(`Video load timed out: ${url}`));
        }, options.readyTimeoutMs || 5000);
        const fail = () => {
            if (settled) return;
            settled = true;
            cleanup();
            reject(new Error(`Video load failed: ${url}`));
        };
        const cleanup = () => {
            clearTimeout(timeout);
            video.removeEventListener('loadedmetadata', finish);
            video.removeEventListener('loadeddata', finish);
            video.removeEventListener('canplay', finish);
            video.removeEventListener('canplaythrough', finish);
            video.removeEventListener('error', fail);
        };
        video.addEventListener('loadedmetadata', finish);
        video.addEventListener('loadeddata', finish);
        video.addEventListener('canplay', finish);
        video.addEventListener('canplaythrough', finish);
        video.addEventListener('error', fail, { once: true });
        video.load();
    });

    const frames = videoFrames(video);
    return {
        type: 'video',
        element: video,
        canvas: null,
        width: video.videoWidth,
        height: video.videoHeight,
        ready: true,
        isVideo: true,
        isImage: false,

        get frameToken() { return frames.current(); },
        play() { return video.play(); },
        pause() { video.pause(); },
        destroy() {
            frames.destroy();
            video.pause();
            video.remove();
        }
    };
}

async function loadImageSource(url, options = {}) {
    // TIFF files need a vendored decoder for local-only browser/Tauri builds.
    if (isTiff(url)) {
        return loadTiffSource(url);
    }

    const img = new Image();
    if (shouldUseAnonymousCrossOrigin(url)) img.crossOrigin = 'anonymous';

    await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = () => reject(new Error(`Image load failed: ${url}`));
        img.src = url;
    });

    // Draw image to canvas for GPU texture upload
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0);

    return makeImageResult(img, canvas, img.naturalWidth, img.naturalHeight);
}

async function loadTiffSource(url) {
    throw new Error(`TIFF decoding is disabled until a local decoder is vendored: ${url}`);
}

function makeImageResult(img, canvas, width, height) {
    return {
        type: 'image',
        element: img || canvas,
        canvas: canvas,
        width: width,
        height: height,
        ready: true,
        isVideo: false,
        isImage: true,
        frameToken: Symbol(),

        play() { /* no-op for images */ },
        pause() { /* no-op for images */ },
        destroy() { /* nothing to clean up */ }
    };
}

export {
    bundledDemoVideoNativeSource,
    BUNDLED_DEMO_VIDEO_URLS,
    bundledDemoVideoUrl,
    isBundledDemoVideoUrl,
    nativeVideoFallbackSource,
    loadMediaSource,
    detectMediaType,
    MEDIA_EXTENSIONS
};

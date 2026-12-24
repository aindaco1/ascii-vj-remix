import assert from 'node:assert/strict';
import { loadMediaSource } from '../renderers/gpu/media-source.js';
import { VideoIoController } from '../renderers/desktop/video-io.js';

let now = 0;
globalThis.performance = { now: () => now };
globalThis.HTMLMediaElement = { HAVE_CURRENT_DATA: 2 };
Object.defineProperty(globalThis, 'localStorage', { value: { getItem() {}, setItem() {} } });

class Video extends EventTarget {
    videoWidth = 2;
    videoHeight = 1;
    readyState = 2;
    style = {};
    load() { this.dispatchEvent(new Event('loadeddata')); }
    pause() { this.paused = true; this.dispatchEvent(new Event('pause')); }
    requestVideoFrameCallback(callback) {
        assert.ok(!this.pending);
        this.pending = callback;
        return 0;
    }
    cancelVideoFrameCallback(id) { assert.equal(id, 0); this.pending = null; }
    present() { const fn = this.pending; this.pending = null; fn(); }
    remove() {}
}

let reads = 0, syncs = 0, writes = 0, fail = false, duringWrite;
const context = {
    clearRect() {}, drawImage() {},
    getImageData() { reads++; return { data: new Uint8ClampedArray(8) }; }
};
globalThis.document = {
    body: { appendChild() {} },
    createElement: tag => tag === 'video' ? new Video() : { getContext: () => context },
    getElementById: id => id.startsWith('video-io-') ? {} : null, querySelector: () => null
};
globalThis.window = { __TAURI_INTERNALS__: {
    async invoke(name, bytes) {
        if (name === 'configure_video_io') return 2;
        if (name === 'update_video_io_params') { syncs++; return; }
        assert.equal(name, 'write_video_io_frame');
        assert.equal(bytes.length, 48);
        if (fail) throw Error('retry');
        writes++;
        duringWrite?.();
    }
} };

const source = await loadMediaSource('sample.mp4');
const video = source.element;
const app = {
    params: { mediaType: 'video', mediaUrl: 'sample.mp4' },
    staticRuntime: { source, getStats: () => ({ backend: 'webgpu' }) },
    _activeRenderSurface: () => video,
    _nativeOutputPayload() {}, renderParams() {}
};
const io = new VideoIoController(app);
io.lastSource = 'video:sample.mp4';
io.popout = true;
await io.tick();
assert.equal(writes, 1, 'deliver first frame before callback');
video.present();
await io.tick();
await io.tick();
assert.equal(reads, 2, 'skip redundant pixel readback');
assert.equal(syncs, 3, 'effects continue on identical inputs');
video.present();
fail = true;
await io.tick();
fail = false;
duringWrite = () => video.present();
await io.tick();
duringWrite = null;
await io.tick();
assert.equal(writes, 4, 'retry failed transfer and retain a newer frame arriving during IPC');
now += 250;
await io.tick();
await io.tick();
assert.equal(writes, 6, 'stalled notifications fall back to fresh reads');
video.pause();
await io.tick();
await io.tick();
assert.equal(writes, 7);
video.dispatchEvent(new Event('seeked'));
await io.tick();
video.dispatchEvent(new Event('resize'));
await io.tick();
assert.equal(writes, 9, 'paused seek and size changes invalidate a frame');
source.destroy();
assert.equal(video.pending, null);

const untracked = await loadMediaSource('sample.mp4');
untracked.element.requestVideoFrameCallback = undefined;
app.staticRuntime.source = untracked;
await io.tick();
await io.tick();
assert.equal(writes, 11, 'unsupported callbacks always refresh');
untracked.destroy();
const still = { isImage: true, element: video, frameToken: Symbol() };
app.staticRuntime.source = still;
await io.tick();
await io.tick();
assert.equal(writes, 12, 'static images upload once');
io.config.fps = 30;
await io.configure();
await io.tick();
assert.equal(writes, 13, 'configuration changes force first-frame delivery');
app.staticRuntime.getStats = () => ({ backend: 'canvas2d' });
await io.tick();
await io.tick();
assert.equal(writes, 15, 'finished Canvas visuals always advance');
console.log('Source frame reuse, delivery, paused seeks, fallback and mirror paths passed.');

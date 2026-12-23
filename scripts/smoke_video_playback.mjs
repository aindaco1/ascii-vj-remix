import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { deflateSync } from 'node:zlib';
import { withSmokeBrowser } from './lib/browser-smoke.mjs';

// Platform identities exercise source/preset policy, not native OS audio drivers.
const platforms = {
    macOS: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15',
    Windows: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
    Linux: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/605.1.15'
};
await withSmokeBrowser({ args: ['--autoplay-policy=no-user-gesture-required'] }, async (browser, url) => {
    for (const [platform, userAgent] of Object.entries(platforms)) {
        const page = await browser.newPage({ userAgent, viewport: { width: 1280, height: 900 } });
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.goto(url);
        await page.waitForFunction(() => window.ascilineRemix?.running);
        if (process.env.ASCILINE_PLAYBACK_MEDIA && platform === 'macOS') {
            await page.locator('#local-media-file').setInputFiles(resolve(process.env.ASCILINE_PLAYBACK_MEDIA));
        } else {
            await page.evaluate(async () => {
                const { bundledDemoVideoUrl } = await import('/renderers/gpu/media-source.js');
                await window.ascilineRemix._switchStaticSource({
                    sourceMode: 'static', mediaUrl: bundledDemoVideoUrl(), mediaType: 'video', sourceName: 'Playback test'
                });
            });
        }
        await page.waitForFunction(() => {
            const video = window.ascilineRemix?._staticMediaSource()?.element;
            return video?.tagName === 'VIDEO' && video.readyState >= 2 && !video.paused;
        });
        const result = await page.evaluate(async ({ soakMs }) => {
            const app = window.ascilineRemix;
            const video = app._staticMediaSource().element;
            const grid = app._nativeOutputParams({ ...app.params, cols:120, autoRows:true,
                cellWidth:2, cellHeight:4, aspectCorrection:1 });
            const rows = Math.round(grid.cols * video.videoHeight / video.videoWidth * 0.5);
            if (grid.rows !== rows) throw Error('Pop Out grid ignores video aspect ratio');
            const expected = { muted: false, volume: 0.63, loop: false };
            Object.assign(app.params, expected);
            app.staticRuntime.updateParams(app.params);
            const failures = [];
            const check = (actual, label) => {
                for (const key of Object.keys(expected)) {
                    if (actual[key] !== expected[key]) failures.push(`${label}: ${key}=${actual[key]}, expected ${expected[key]}`);
                }
            };
            let signal = null;
            if (soakMs) {
                video.currentTime = 0;
                const context = new AudioContext();
                await context.resume();
                const analyser = context.createAnalyser();
                context.createMediaElementSource(video).connect(analyser);
                analyser.connect(context.destination);
                const samples = new Float32Array(analyser.fftSize);
                signal = { readings: 0, nonSilent: 0, maxSilentSeconds: 0 };
                let silenceStarted = null;
                signal.read = () => {
                    analyser.getFloatTimeDomainData(samples);
                    const rms = Math.sqrt(samples.reduce((sum, value) => sum + value * value, 0) / samples.length);
                    signal.readings++;
                    if (rms > 0.00001) { signal.nonSilent++; silenceStarted = null; }
                    else {
                        silenceStarted ??= video.currentTime;
                        signal.maxSilentSeconds = Math.max(signal.maxSilentSeconds, video.currentTime - silenceStarted);
                    }
                };
            }
            const before = video.currentTime;
            if (soakMs) {
                const deadline = performance.now() + soakMs;
                while (performance.now() < deadline) {
                    await new Promise(resolve => setTimeout(resolve, 250));
                    check(video, 'unattended playback');
                    if (!video.ended) signal.read();
                    if (video.error) throw new Error(`Media error ${video.error.code}`);
                    if (video.paused && !video.ended) throw new Error('Playback paused before the end');
                }
            }
            const unattended = { from: before, to: video.currentTime, duration: video.duration, ended: video.ended, muted: video.muted, volume: video.volume };
            if (signal) {
                delete signal.read;
                unattended.signal = signal;
                if (!signal.nonSilent) failures.push('No decoded audio signal during soak');
                if (video.currentTime - before < Math.min(soakMs / 1000, video.duration) - 3) failures.push('Playback did not advance through the soak');
            }
            // Check every built-in and old saved settings, including WTF anchors.
            for (const preset of app._allPresets()) {
                check(app._baseForPreset(preset), `base ${preset.id}`);
            }
            for (let i = 0; i < 128; i++) check(app._randomWtfTarget(1), `WTF ${i}`);
            // Exercise actual preset application and renderer replacement on both families.
            for (const backend of ['canvas2d', 'auto']) {
                const preset = app._allPresets().find(p => p.params.backend === backend);
                if (!preset) throw new Error(`No ${backend} preset`);
                await app.applyPreset(preset.id, { transitionSeconds: 0.05 });
                check(app.params, `applied ${preset.id}`);
                check(app._staticMediaSource().element, `video ${preset.id}`);
                if (app._staticMediaSource().element !== video) failures.push('Preset replaced the video element');
            }
            app.userPresets.push({ id: 'playback-legacy', name: 'Legacy playback', readonly: false,
                params: { brightness: 1.1, muted: true, volume: 0, loop: true } });
            await app.applyPreset('playback-legacy', { transitionSeconds: 0.05 });
            check(app.params, 'legacy saved preset');
            check(app._staticMediaSource().element, 'legacy video');
            // Explicit user edits still work, and visual randomization retains silence too.
            Object.assign(expected, { muted: true, volume: 0.27, loop: true });
            Object.assign(app.params, expected);
            app.staticRuntime.updateParams(app.params);
            check(video, 'manual playback edit');
            for (let i = 0; i < 128; i++) check(app._randomWtfTarget(1), `muted WTF ${i}`);
            const transition = app._transitionTo({ ...app.params, brightness: 1.4 }, 0.5);
            await new Promise(resolve => setTimeout(resolve, 40));
            expected.muted = false;
            app.params.muted = false;
            app._paramChanged('muted');
            await transition;
            check(app.params, 'manual edit during transition');
            check(video, 'video after transition edit');
            return { unattended, failures: failures.slice(0, 12), failureCount: failures.length };
        }, { soakMs: platform === 'macOS' ? Number(process.env.ASCILINE_PLAYBACK_SOAK_MS || 0) : 0 });
        console.log(`${platform}: ${JSON.stringify(result)}`);
        assert.deepEqual(errors, [], `${platform}: uncaught errors`);
        assert.equal(result.failureCount, 0, `${platform}: playback settings changed`);
        await page.close();
    }
    console.log('Video playback survives presets, legacy saved presets, and WTF for all three platform identities.');
    const media = await browser.newPage();
    const errors = [];
    media.on('pageerror', error => errors.push(error.message));
    await media.goto(url);
    await media.waitForFunction(() => window.ascilineRemix?.running);
    await media.evaluate(checkPlaybackBoundaries, [
        [0, 0, 0, 0, 1, ...deflateSync(Buffer.alloc(16, 1))],
        [0, 0, 0, 1, 0, ...Buffer.alloc(16, 2)],
        [0, 0, 0, 2, 2, ...deflateSync(Buffer.from([1, 0, 0, 0, 3, 3, 3, 3]))]
    ]);
    assert.deepEqual(errors, [], 'uncaught playback boundary errors');
    console.log('FFmpeg clock, short clips, teardown and ordered stream decode passed with synthetic IPC and packets.');
});

// Exercise the actual browser source, canvas and codec. Only the transport and
// animation ticks are simulated. The browser context is discarded after this test.
async function checkPlaybackBoundaries(packets) {
    const app = window.ascilineRemix;
    app.audioReactive.enabled = false;
    app.stop();
    window.requestAnimationFrame = () => 1;
    const check = (ok, message) => { if (!ok) throw Error(message); };
    const waitFor = async (condition) => {
        for (let i = 0; i < 100 && !condition(); ++i) await new Promise(resolve => setTimeout(resolve, 5));
        check(condition(), 'Timed out waiting for playback');
    };
    // A slow source or GPU creation can resolve after Stop or a source swap.
    const runtime = app.staticRuntime;
    let finishSource, finishRenderer, destroyed = 0;
    const delayed = () => ({ destroy() { destroyed++; } });
    app.loadStaticSource = () => new Promise(resolve => { finishSource = () => resolve(delayed()); });
    const params = { ...app.params, sourceMode:'static', backend:'canvas2d' };
    const load = runtime.start(params);
    runtime.destroy();
    finishSource();
    await load;
    check(destroyed === 1 && !runtime.source, 'Late source survived Stop');
    runtime._createRendererForParams = () => new Promise(resolve => {
        finishRenderer = () => resolve({renderer:delayed()});
    });
    const opening = runtime.start(params);
    finishSource();
    await waitFor(() => finishRenderer);
    runtime.destroy();
    finishRenderer();
    await opening;
    check(destroyed === 3 && !runtime.renderer, 'Late renderer replaced a stopped preview');
    delete runtime._createRendererForParams;
    delete app.loadStaticSource;
    let size, index, opens = 0, releaseOpen, releaseRead, stopped;
    const probe = { fps: 60, width: 2, height: 2, durationSeconds: 4 };
    window.__TAURI_INTERNALS__ = { async invoke(command, args) {
        switch (command) {
            case 'probe_registered_media': return probe;
            case 'start_raw_video_session': {
                const sessionId = 'raw-' + ++opens;
                index = 0;
                if (releaseOpen) await releaseOpen.promise;
                return { ...probe, sessionId };
            }
            case 'read_raw_video_frames': {
                if (releaseRead && index > 0) await releaseRead.promise;
                const frames = [];
                while (index < size && frames.length < args.maxFrames) {
                    const rgbBase64 = btoa(String.fromCharCode(index).repeat(12));
                    frames.push({ timeSeconds: index / 60, index, rgbBase64 });
                    index++;
                }
                // Match RawVideoSessions::read_frames, including an empty EOF
                // when the last frame exactly filled the previous batch.
                return { frames, ended: frames.length < args.maxFrames };
            }
            case 'stop_raw_video_session': stopped = args.sessionId; return true;
            case 'read_media_session_frames': return { frames: packets.map(message => ({ message })), ended: true };
            default: throw Error('Unexpected playback command ' + command);
        }
    }};
    const open = async (length, loop = false) => {
        size = length;
        return app._loadTauriRawVideoSource({
            ...app.params, mediaUrl: 'media/demo-video-2.mp4', mediaType: 'video', fps: 60, loop
        }, {});
    };
    const pixel = raw => raw.ctx.getImageData(0, 0, 1, 1).data[0];
    const tick = async (raw, frame) => {
        await waitFor(() => !raw.reading);
        check(raw.frameQueue.length <= 3, 'Raw frame backlog');
        await raw._tick(raw.clockStart + frame * 1000 / 60);
    };
    for (const loop of [false, true]) for (let length = 1; length <= 6; length++) {
        const raw = await open(length, loop);
        const seen = new Set();
        for (let frame = 0; frame < length; frame++) {
            await tick(raw, frame);
            check(pixel(raw) === frame, 'Wrong raw frame ' + frame + ' of ' + length);
            check(raw.frameToken && !seen.has(raw.frameToken), 'Decoded frame reused a stale upload identity');
            seen.add(raw.frameToken);
        }
        await tick(raw, length);
        check(raw.ended === !loop && pixel(raw) === (loop ? 0 : length - 1), 'Tail lost on EOF or loop');
        check(seen.has(raw.frameToken) === !loop, 'Only fresh pixels should require another upload');
        raw.destroy();
    }
    const raw = await open(240);
    const initialOpens = opens;
    for (let i = 1; i <= 120; i++) {
        if (i === 30 || i === 90) raw.updateParams({ fps: i === 30 ? 30 : 60, loop: false });
        await tick(raw, i);
        check(opens === initialOpens && pixel(raw) === i && raw.currentTime === i / 60, 'Target FPS retimed playback');
    }
    raw.destroy();

    releaseRead = Promise.withResolvers();
    const interrupted = await open(5);
    interrupted.destroy();
    releaseRead.resolve();
    await waitFor(() => !interrupted.reading);
    check(!interrupted.frameQueue.length, 'Destroyed source accepted a late read');
    releaseRead = null;
    const restarting = await open(1, true);
    await waitFor(() => !restarting.reading);
    releaseOpen = Promise.withResolvers();
    const pending = restarting._tick(restarting.clockStart + 50);
    restarting.destroy();
    releaseOpen.resolve();
    await pending;
    check(stopped === 'raw-' + opens && !restarting.sessionId, 'Destroyed source leaked a new loop session');

    const stream = app.streamRuntime;
    Object.assign(app.params, { codec: 'adaptive', bufferSize: 4, maxBufferMultiplier: 2, loop: false });
    const init = () => stream._handleInit({ fps: 30, mode: 5, cols: 2, rows: 2, pixel: false }, app.params);
    const send = packet => stream._handleMessage({ data: Uint8Array.from(packet).buffer }, app.params);
    window.WebSocket = class { close() {} };
    stream._startWebSocket(app.params, () => false);
    init();
    packets.forEach(send);
    stream.ws.onclose({ code: 1000 });
    await waitFor(() => !stream.pendingPackets.length);
    const frames = stream.frameBuffer.map(frame => frame.data);
    check(frames.length === 3 && frames[0][0] === 1 && frames[1][0] === 2 &&
        frames[2][0] === 2 && frames[2][4] === 3, 'Out-of-order adaptive decode');
    const drain = () => {
        stream.ready = true;
        for (let i = 0; i < 4; i++) stream.renderFrame(stream.streamStartTime + i * 1000 / 30);
        check(stream.frameCount === 3 && stream.state === 'idle', 'EOF failed to drain decoded frames');
    };
    drain();
    init();
    stream.transport = 'native';
    stream.nativeSessionId = 'test';
    stream.frameCount = 0;
    await stream._pumpNativeFrames();
    drain();
    for (const stop of [false, true]) {
        init();
        const slow = stream._pushBinaryFrame(Uint8Array.from(packets[0]));
        if (stop) stream.stop(false);
        init();
        send(packets[1]);
        await slow;
        await waitFor(() => !stream.pendingPackets.length);
        check(stream.frameBuffer.length === 1 && stream.frameBuffer[0].data[0] === 2, 'Stale decode crossed INIT');
    }
    init();
    for (let i = 0; i < 9; i++) send(packets[0]);
    await waitFor(() => stream.state === 'idle');
    check(!stream.pendingPackets.length, 'Overflow retained pending packets');
}

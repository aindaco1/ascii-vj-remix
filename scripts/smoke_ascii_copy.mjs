import assert from 'node:assert/strict';
import { rendererPage, withSmokeBrowser } from './lib/browser-smoke.mjs';
import { glyphForCellByte } from '../renderers/shared/cell-readback.js';
import { MAX_GLYPH_RAMP_SCALARS } from '../renderers/shared/character-sets.js';

// Match the normalized texture sample and f32 glyph index in both shaders.
for (let size = 1; size <= MAX_GLYPH_RAMP_SCALARS; size++) {
    const ramp = Array.from({ length: size }, (_, index) => index);
    for (let alpha = 0; alpha <= 255; alpha++) {
        const scaled = Math.fround(Math.fround(alpha / 255) * size);
        assert.equal(glyphForCellByte(alpha, ramp), Math.min(size - 1, Math.floor(scaled)));
    }
}

// Clipboards are synthetic. The buttons, sources, shaders and readbacks are real.
await withSmokeBrowser({ gpu: true }, async (browser, url) => {
    const { page, errors } = await rendererPage(browser, url, { width: 1024, height: 720 });
    const results = await page.evaluate(async () => {
        const app = window.ascilineRemix;
        const button = document.getElementById('copy-ascii');
        const status = document.getElementById('screenshot-status');
        const dialog = document.getElementById('copy-ascii-dialog');
        const field = document.getElementById('copy-ascii-text');
        const assert = (condition, message) => { if (!condition) throw Error(message); };
        const waitFor = async predicate => {
            const deadline = performance.now() + 4000;
            while (!predicate()) {
                if (performance.now() > deadline) throw Error('Timed out: ' + button.title + ' ' + status.textContent);
                await new Promise(resolve => setTimeout(resolve, 20));
            }
        };
        app.stop();
        app.audioReactive.enabled = false;
        document.getElementById('take-screenshot').hidden = false;
        status.textContent = 'Frame unavailable';
        const toolbar = button.closest('.preview-toolbar');
        assert(toolbar.scrollHeight <= toolbar.clientHeight && toolbar.scrollWidth <= toolbar.clientWidth,
            'Toolbar overflow at minimum window size');
        assert(button.disabled, 'Stopped renderer allowed copying');
        assert(button.getAttribute('aria-label') === 'Copy as ASCII text', 'Missing copy button name');
        const { SPATIAL_DEFAULTS } = await import('/renderers/shared/spatial.js');
        const cols = 18, rows = 8;
        const canvas = document.createElement('canvas');
        canvas.width = cols * 6;
        canvas.height = rows * 6;
        const ctx = canvas.getContext('2d');
        // Exact known ramp, with distinct top/bottom rows and transparent cells
        // all the way to the right edge. Also include partial coverage.
        const expected = Array.from({ length: rows }, (_, y) => Array.from({ length: cols }, (_, x) => {
            if (x === cols - 1 || x === y) return ' ';
            const white = y < rows / 2;
            ctx.globalAlpha = x === 8 ? 0.5 : 1;
            ctx.fillStyle = white ? '#fff' : '#000';
            ctx.fillRect(x * 6, y * 6, 6, 6);
            return white ? 'Ω' : '漢';
        }).join('')).join('\n');
        app.loadStaticSource = async () => ({
            canvas, element: canvas, width: canvas.width, height: canvas.height,
            ready: true, isImage: true, isVideo: false, type: 'image', destroy() {}
        });

        const writes = [];
        const clipboard = {
            async write([item]) {
                assert(item.types.length === 1 && item.types[0] === 'text/plain', 'Only plain text may leave the preview');
                writes.push(await (await item.getType('text/plain')).text());
            }
        };
        Object.defineProperty(navigator, 'clipboard', { value: clipboard });
        const copy = async () => {
            await waitFor(() => !button.disabled);
            button.click();
            assert(button.disabled, 'Concurrent capture was not blocked');
            await waitFor(() => !app.copyBusy);
        };
        const results = [];
        for (const backend of ['webgl2', 'webgpu', 'canvas2d']) {
            app.params = {
                ...app.params, ...SPATIAL_DEFAULTS, backend, cols, rows, autoRows: false,
                jitterAmount: 0, sampleX: 0.5, sampleY: 0.5, quantizeBits: 0, paletteId: 'none',
                ditherMode: 'none', glyphMode: true, solidMode: false, pixel: false, charset: 'custom',
                customGlyphRamp: 'AΩ漢B', glyphOffset: 1, glyphDepth: 2, glyphReverse: true
            };
            await app.start();
            const renderer = app.staticRuntime.renderer;
            assert(renderer?.getStats().backend === backend, 'Fallback from ' + backend);
            // Like smoke:spatial, avoid the unavailable headless swap chain.
            let attachment;
            if (backend === 'webgpu') {
                attachment = renderer.device.createTexture({
                    size: [renderer.canvasWidth, renderer.canvasHeight],
                    format: navigator.gpu.getPreferredCanvasFormat(),
                    usage: GPUTextureUsage.RENDER_ATTACHMENT
                });
                renderer.context = { getCurrentTexture: () => attachment };
            }
            await copy();
            assert(status.textContent === 'Text copied', backend + ' failed: ' + status.textContent);
            assert(writes.at(-1) === expected,
                backend + ' wrong glyphs, coverage or orientation: ' + JSON.stringify(writes.at(-1)));
            assert(!renderer.finishTextCopy && !dialog.open, 'Capture stayed active');
            app.params.visualMode = 'relief';
            app.staticRuntime.updateParams(app.params);
            await waitFor(() => renderer.readGlyphText || renderer.frameGlyphRamp?.length === 10);
            await copy();
            const text = writes.at(-1);
            assert(text !== expected && text.split('\n').length === rows && text.split('\n').every(line =>
                line.length === cols && [...line].every(c => 'Ω漢-|/\\~+#. '.includes(c))), backend + ' invalid spatial ramp');
            assert(app.staticRuntime.renderer === renderer, 'Capture replaced the renderer');
            if (backend === 'webgpu') {
                const { device } = renderer;
                const createBuffer = device.createBuffer.bind(device);
                let released = false;
                device.createBuffer = options => {
                    const buffer = createBuffer(options);
                    if (options.usage & GPUBufferUsage.MAP_READ) {
                        buffer.mapAsync = async () => { throw Error('Simulated readback failure'); };
                        const destroy = buffer.destroy.bind(buffer);
                        buffer.destroy = () => { destroy(); released = true; };
                    }
                    return buffer;
                };
                await copy();
                device.createBuffer = createBuffer;
                assert(released && status.textContent === 'Frame unavailable' && !dialog.open, 'Failed readback leaked');
            }
            results.push(backend);
            if (backend !== 'canvas2d') app.stop();
            attachment?.destroy();
        }

        const fade = app._transitionTo({ ...app.params, solidMode: true, glyphMode: false }, 0.25);
        assert(button.disabled && button.title.includes('crossfade'), 'Crossfade allowed copying');
        await fade;
        assert(button.disabled, 'Solid frame allowed copying');
        app.params = { ...app.params, solidMode: false, glyphMode: true, pixel: true };
        app.updateMeters();
        assert(button.disabled, 'Pixel frame allowed copying');
        app.params = { ...app.params, pixel: false, visualMode: 'flat' };
        await app.restart({ preserveStaticMedia: true });
        delete clipboard.write;
        clipboard.writeText = async value => writes.push(value);
        await copy();
        assert(writes.length === 7 && writes.at(-1) === expected, 'writeText fallback failed');
        clipboard.writeText = async () => { throw new DOMException('Blocked', 'NotAllowedError'); };
        await copy();
        assert(dialog.open && document.activeElement === field && field.value === expected &&
            field.selectionStart === 0 && field.selectionEnd === expected.length,
            'Denied clipboard did not offer selected text');
        dialog.close();
        await waitFor(() => field.value === '' && document.activeElement === button);
        // A WebView can deny a clipboard write before the frame is ready.
        // Interrupt capture as well. Neither operation should leave a rejection.
        clipboard.write = clipboard.writeText;
        button.click();
        const pending = app.staticRuntime.renderer;
        app.stop();
        await waitFor(() => !app.copyBusy);
        assert(status.textContent === 'Frame unavailable' && !pending.finishTextCopy && !dialog.open,
            'Interrupted copy leaked a stale frame');
        return results;
    });
    assert.deepEqual(errors, []);
    console.log('Copy as ASCII text passed on', results.join(', '));
});

import assert from 'node:assert/strict';
import { rendererPage, withSmokeBrowser } from './lib/browser-smoke.mjs';
import { TOUCH_FLOATS, freezeTouch, touchPoint, touchUniforms } from '../renderers/shared/touch.js';
import { spatialParams, spatialPresetParams } from '../renderers/shared/spatial.js';

const transport = { touch: { x: 0.125, y: 1, start: 1000 } };
const params = spatialParams({ touchEffect:'ripple', touchPower:3, touchDepth:0.25, touchStyle:'tiles' }, transport);
freezeTouch(transport, true, 1500);
const sample = now => [...touchUniforms(params, new Float32Array(TOUCH_FLOATS), now)];
assert.deepEqual(sample(4200), [4, 2, 0.25, 1, 0.125, 1, 0.5, 0, 0, 0, 0, 0, 1, 0, 0, 0]);
freezeTouch(transport, false, 4200);
assert.equal(sample(4700)[6], 1);
assert.ok(!('touchEffect' in spatialPresetParams(params)));
const box = { width: 100, height: 50, getBoundingClientRect: () => ({ left:10, top:10, width:100, height:100 }) };
assert.equal(touchPoint(box, {clientX:60,clientY:15}), null);
assert.deepEqual(touchPoint(box, {clientX:35,clientY:60}), {x:0.25,y:0.5});

await withSmokeBrowser({ gpu: true }, async (browser, url) => {
    const { page, errors } = await rendererPage(browser, url, { width: 1280, height: 900 });
    await page.evaluate(async () => {
        const app = window.ascilineRemix;
        const { SPATIAL_DEFAULTS } = await import('/renderers/shared/spatial.js');
        const { readGpuText } = await import('/renderers/shared/cell-readback.js');
        const check = (value, message) => { if (!value) throw Error(message); };
        app.stop();
        app.audioReactive.enabled = false;
        const fixture = document.createElement('canvas');
        fixture.width = 256; fixture.height = 128;
        const ctx = fixture.getContext('2d');
        for (let y = 0; y < 16; y++) for (let x = 0; x < 32; x++) {
            ctx.fillStyle = `rgb(${(x * 40 + y * 17) % 256}, ${y * 16}, ${255 - x * 8})`;
            ctx.fillRect(x * 8, y * 8, 8, 8);
        }
        app.loadStaticSource = async () => ({canvas:fixture, element:fixture, type:'image', ready:true, isImage:true,
            width:fixture.width, height:fixture.height, destroy() {}});
        const trigger = document.getElementById('touch-trigger');
        const select = document.getElementById('control-touchEffect');
        const change = value => { select.value = value; select.dispatchEvent(new Event('change')); };
        for (const backend of ['webgl2','webgpu','canvas2d']) {
            app.params = {...app.params, ...SPATIAL_DEFAULTS, backend, cols:32, rows:16, autoRows:false,
                cellWidth:8, cellHeight:8, jitterAmount:0, paletteId:'none', ditherMode:'none', glyphMode:true,
                solidMode:false, pixel:false, charset:'classic-camera', glyphOffset:0, glyphDepth:64 };
            app._syncInputs();
            await app.start();
            const r = app.staticRuntime.renderer;
            check(r?.getStats().backend === backend, backend + ' fell back');
            const {width, height} = r.canvas;
            // Render deterministically. Headless WebGPU uses the same shader and
            // presentation format with a readable offscreen attachment.
            let texture, buffer;
            if (r.device) {
                texture = r.device.createTexture({size:[width,height], format:navigator.gpu.getPreferredCanvasFormat(),
                    usage:GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC});
                r.context = { getCurrentTexture: () => texture };
                buffer = r.device.createBuffer({size:width * height * 4,usage:GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ});
            }
            const capture = async age => {
                app.sceneTransport.touch = {x:0.45,y:0.5,start:0,frozen:age};
                let pixels;
                if (r.device) {
                    r._renderFrame();
                    const cmd = r.device.createCommandEncoder();
                    cmd.copyTextureToBuffer({texture}, {buffer,bytesPerRow:width*4}, [width,height]);
                    r.device.queue.submit([cmd.finish()]);
                    await buffer.mapAsync(GPUMapMode.READ);
                    pixels = new Uint8Array(buffer.getMappedRange()).slice();
                    buffer.unmap();
                } else if (r.gl) {
                    const gl = r.gl;
                    r._renderFrame();
                    pixels = new Uint8Array(width * height * 4);
                    gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
                    check(gl.getError() === gl.NO_ERROR, 'WebGL draw failed');
                } else {
                    r.renderFrame();
                    pixels = r.ctx.getImageData(0,0,width,height).data;
                }
                return pixels;
            };
            const diff = (a,b) => a.reduce((n,v,i) => n + Number(Math.abs(v-b[i])>8), 0);
            const flat = await capture(0);
            const glyphText = () => r.gl || r.device ? readGpuText(r) : r.renderFrame(true);
            const original = await glyphText();
            const results = [];
            for (const effect of ['hole','bump','repel','ripple','blast','melt']) {
                change(effect);
                check(!trigger.hidden && !trigger.disabled && app.params.touchEffect === effect, 'Unavailable ' + effect);
                const rest = await capture(4000);
                const peak = await capture(385);
                check(diff(peak,rest) > 100, backend + ' inert ' + effect);
                check(results.every(prev => diff(prev,peak) > 100), backend + ' indistinguishable ' + effect);
                results.push(peak);
                check(await glyphText() === original, 'Motion affected text grid');
                check(diff(rest,await capture(4000)) === 0, backend + ' failed to recover ' + effect);
            }
            app.params.touchStyle = 'tiles';
            app._paramChanged('touchStyle');
            check(diff(results.at(-1),await capture(385)) > 50, 'Tiles and columns must differ');
            change('view');
            check(trigger.hidden, 'View only exposed an inactive trigger');
            const neutral = await capture(0);
            app.sceneTransport.view = [0.45, -0.15, 0.1, -0.08, 1.3];
            check(diff(neutral,await capture(0)) > 500, backend + ' view did not move');
            app.sceneTransport.view = null;
            change('off');
            check(trigger.hidden && diff(flat,await capture(0)) === 0, 'Flat output did not recover');
            check(!r.touchDepthTexture && !r.touchGrid, 'Unused depth retained');
            check(app.staticRuntime.renderer === r, 'Changing effects restarted playback');
            texture?.destroy(); buffer?.destroy();
            console.log('[touch] Six effects, text, recovery and off passed on ' + backend);
            if (backend !== 'canvas2d') app.stop();
        }
        change('bump');
        const canvas = app.staticRuntime.renderer.canvas;
        const rect = canvas.getBoundingClientRect();
        const point = {x:rect.left+rect.width*0.4,y:rect.top+rect.height*0.5};
        check(document.elementFromPoint(point.x, point.y)?.closest('#gpu-stage'), 'Preview hit target occluded');
        window.touchTestPoint = point;
    });
    const point = await page.evaluate(() => window.touchTestPoint);
    await page.mouse.move(point.x, point.y);
    await page.waitForFunction(() => window.ascilineRemix.sceneTransport.touch?.hover);
    await page.mouse.click(point.x, point.y);
    const hit = await page.evaluate(() => window.ascilineRemix._nativeOutputPayload().params.sceneTouch);
    assert.ok(hit.x < 0.5 && Math.abs(hit.y - 0.5) < 0.01 && hit.start > 0);
    await page.mouse.down();
    await page.mouse.move(point.x + 42, point.y + 23);
    await page.mouse.up();
    const state = () => page.evaluate(() => window.ascilineRemix._nativeOutputPayload().params);
    const rotated = await state();
    assert.ok(rotated.sceneView[0] > 0 && rotated.sceneView[1] > 0);
    assert.equal(rotated.sceneTouch.start, hit.start, 'A drag triggered a click');
    await page.mouse.down({button:'right'});
    await page.mouse.move(point.x, point.y);
    await page.mouse.up({button:'right'});
    assert.ok((await state()).sceneView[2] < 0);
    await page.mouse.wheel(0,-100);
    await page.waitForFunction(() => window.ascilineRemix.sceneTransport.view[4] > 1);
    await page.locator('#gpu-stage').focus();
    await page.keyboard.press('Home');
    assert.equal((await state()).sceneView, null);
    await page.mouse.move(0,0);
    await page.evaluate(() => {
        const button = document.getElementById('touch-trigger');
        const group = button.closest('details');
        if (group) group.open = true;
        button.focus();
    });
    await page.keyboard.press('Enter');
    assert.equal(await page.evaluate(() => window.ascilineRemix.sceneTransport.touch.x), 0.5);
    // Simulate native transport latency. A mid-fade gesture must preserve both
    // visual endpoints and the start time already in use by Pop Out.
    const fade = await page.evaluate(async () => {
        const app = window.ascilineRemix;
        const transition = {kind:'crossfade', startAtUnixMs:Date.now()-300, durationMs:1000,
            fromParams:{...app.params,brightness:0.8}, toParams:{...app.params,brightness:1.2}};
        app.nativeOutputTransition = transition;
        app.nativeOutputActive = app.transitioning = app.nativeOutputTransitionArming = true;
        app._canUseNativeOutputWindow = () => true;
        app._flushNativeOutputWindowSync = () => {};
        app.updateMeters();
        app.sceneTransport.touch = null;
        app.touchTrigger.click();
        const tick = () => new Promise(resolve => requestAnimationFrame(resolve));
        await tick();
        app.nativeOutputTransitionArming = false;
        await tick();
        const payload = app.nativeOutputPendingPayload;
        app.nativeOutputActive = app.transitioning = false;
        app._resetNativeOutputSyncState();
        return [payload?.transition?.startAtUnixMs === transition.startAtUnixMs,
            payload?.transition?.fromParams.brightness, payload?.params.brightness,
            payload?.transition?.fromParams.sceneTouch?.x, payload?.params.sceneTouch?.x];
    });
    assert.deepEqual(fade, [true,0.8,1.2,0.5,0.5]);
    assert.ok(await page.evaluate(() => {
        const app = window.ascilineRemix;
        app.params.sceneFreeze = true; app._paramChanged('sceneFreeze');
        const frozen = app.sceneTransport.touch?.frozen;
        document.getElementById('touch-trigger').click();
        const held = frozen && frozen === app.sceneTransport.touch?.frozen;
        app._resetScene();
        return held && !app.sceneTransport.touch;
    }));
    assert.deepEqual(errors, []);
    console.log('[touch] Pointer, keyboard, native payload, freeze and reset passed');
});

import assert from 'node:assert/strict';
import { withSmokeBrowser } from './lib/browser-smoke.mjs';

// Exercise the desktop controls and local playback without opening a browser,
// contacting YouTube, or interacting with the user's own files.
await withSmokeBrowser({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] }, async (browser, home) => {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route(/^https?:\/\/(?!127\.0\.0\.1:)/, route => {
        errors.push('Unexpected external request');
        return route.abort();
    });
    await page.addInitScript(() => {
        window.studioCalls = [];
        window.selections = 0;
        window.__TAURI_INTERNALS__ = {
            transformCallback: () => 1,
            async invoke(command, args) {
                if (command === 'get_video_io_status' || command === 'software_license_status') return {};
                if (command === 'list_midi_ports') return { inputs: [], outputs: [] };
                if (command === 'plugin:window|available_monitors') return [];
                if (command === 'open_youtube_studio') {
                    window.studioCalls.push(args);
                    if (window.failOpen) throw Error('No browser');
                }
                if (command === 'select_media_file') {
                    if (++window.selections === 1) return null;
                    const data = await (await fetch('media/demo-video-2.mp4')).blob();
                    return { id: 'test', name: 'Studio export.mp4', assetUrl: URL.createObjectURL(data) };
                }
                return null;
            }
        };
    });
    await page.goto(home);
    await page.waitForFunction(() => window.ascilineRemix?.running);
    const trigger = page.locator('#youtube-import');
    const link = page.locator('#youtube-link');
    const submit = page.locator('#youtube-form button');
    const status = page.locator('#youtube-status');
    const pick = page.locator('#youtube-pick');
    const current = () => page.evaluate(() => window.ascilineRemix.params.mediaUrl);
    const initial = await current();
    await trigger.click();
    await link.fill('https://youtube.com.invalid/watch?v=aZ1_2-3XYZ4');
    await link.press('Enter');
    assert.match(await status.textContent(), /HTTPS/);
    await link.press('Escape');
    await link.waitFor({ state: 'hidden' });
    assert.equal(await page.evaluate(() => document.activeElement.id), 'youtube-import');
    assert.deepEqual(await page.evaluate(() => window.studioCalls), []);

    await trigger.click();
    assert.equal(await link.inputValue(), '');
    await submit.click();
    await link.fill('https://youtu.be/aZ1_2-3XYZ4?si=unused');
    await submit.click();
    assert.deepEqual(await page.evaluate(() => window.studioCalls), [{ videoId: null }, { videoId: 'aZ1_2-3XYZ4' }]);
    assert.equal(await link.inputValue(), '');
    await page.evaluate(() => { window.failOpen = true; });
    await submit.click();
    assert.match(await status.textContent(), /studio\.youtube\.com/);

    await pick.click();
    assert.equal(await page.evaluate(() => window.selections), 1);
    assert.equal(await current(), initial);
    await trigger.click();
    await pick.click();
    await page.waitForFunction(() => {
        const app = window.ascilineRemix;
        const video = app._staticMediaSource()?.element;
        return app.running && app.params.sourceName === 'Studio export.mp4' &&
            video?.tagName === 'VIDEO' && video.currentTime > 0 && !video.paused;
    });
    assert.match(await current(), /^blob:/);
    assert.equal(page.url(), home);
    assert.deepEqual(errors, []);
    console.log('YouTube Studio import smoke passed.');
});

import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import { findChromiumExecutable } from './chromium.mjs';

// Keep module discovery and HMR from reloading a running playback fixture.
export async function withSmokeBrowser(options, test) {
    const server = await createServer({
        optimizeDeps: { noDiscovery: true },
        server: { host: '127.0.0.1', port: 0, hmr: false, watch: null }
    });
    let browser;
    try {
        await server.listen();
        browser = await chromium.launch({
            executablePath: findChromiumExecutable({preferInstalled: options.gpu === true}),
            headless: true,
            args: options.gpu ? ['--enable-unsafe-webgpu'] : options.args
        });
        await test(browser, server.resolvedUrls.local[0]);
    } finally {
        await browser?.close();
        await server.close();
    }
}

export async function rendererPage(browser, url, viewport) {
    const page = await browser.newPage({ viewport });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => {
        if (message.type() === 'error' || /invalid texture|invalid commandbuffer|validation error/i.test(message.text())) {
            errors.push(message.text());
        }
    });
    // The WebGPU cases install a readable offscreen target before drawing.
    await page.addInitScript(() => {
        localStorage.setItem('asciline-remix-state-v1', JSON.stringify({ backend: 'webgl2' }));
    });
    await page.goto(url);
    await page.waitForFunction(() => window.ascilineRemix?.running);
    return { page, errors };
}

import assert from 'node:assert/strict';
import { startFrameLoop } from '../renderers/shared/frame-loop.js';

function simulate(fps, draw = () => {}) {
    let now = 0, frame, timer;
    const frames = [];
    const win = {
        performance: { now: () => now },
        requestAnimationFrame(fn) { frame = fn; return 0; },
        cancelAnimationFrame(id) { assert.equal(id, 0); frame = null; },
        setInterval(fn) { timer = fn; return 0; },
        clearInterval(id) { assert.equal(id, 0); timer = null; }
    };
    const loop = startFrameLoop(win, () => 1000 / fps, ts => {
        frames.push(ts);
        draw();
    });
    return {
        frames,
        tick(ts) { now = ts; frame?.(ts); },
        poll(ts) { now = ts; timer?.(); },
        rate(next) { fps = next; },
        stop() { loop.stop(); assert.equal(frame, null); assert.equal(timer, null); }
    };
}

// Rounded and slightly jittery callbacks used to skip whole refreshes.
for (const hz of [60, 90, 120, 144]) {
    for (const fps of [1, 24, 30, 50, 60]) {
        const clock = simulate(fps);
        for (let i = 0; i < hz * 10; i++) clock.tick(Math.round(i * 1000 / hz + Math.sin(i) * 0.6));
        assert.equal(clock.frames.length, fps * 10, `${fps} FPS at ${hz} Hz`);
        clock.stop();
    }
}

const clock = simulate(60);
clock.tick(0);
clock.tick(16);
clock.poll(50); // rAF still healthy.
clock.rate(30);
clock.tick(33);
clock.tick(50);
clock.tick(60_000); // Wake without replaying overdue frames.
clock.tick(60_001);
clock.rate(60);
clock.tick(60_016);
clock.poll(60_130);
clock.tick(60_129); // Previously queued rAF after the timer.
clock.tick(60_146);
assert.deepEqual(clock.frames, [0, 16, 50, 60_000, 60_016, 60_130, 60_146]);
clock.stop();
const failing = simulate(60, () => { if (failing.frames.length === 1) throw Error('miss'); });
assert.throws(() => failing.tick(10), /miss/);
failing.tick(27);
assert.deepEqual(failing.frames, [10, 27]);
failing.stop();
console.log('Preview pacing, live target changes, stalls and timer recovery passed.');

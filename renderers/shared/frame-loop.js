// Keep deadlines on the requested cadence. Starting a new interval at each
// callback loses a whole refresh when a 60 Hz timestamp rounds down to 16 ms.
export function startFrameLoop(win, getInterval, draw) {
    const now = () => win.performance.now();
    let interval = getInterval();
    let lastRafAt = now();
    let lastDraw;
    let deadline;
    let stopped = false;

    function tick(ts) {
        const nextInterval = getInterval();
        if (interval !== nextInterval || deadline === undefined) {
            interval = nextInterval;
            deadline = lastDraw === undefined ? ts : lastDraw + interval;
        }
        if (ts + 2 < deadline) return;
        // After a stall, draw once and discard missed deadlines.
        if (ts + 2 >= deadline + interval) deadline = ts;
        deadline += interval;
        lastDraw = ts;
        draw(ts);
    }

    function onFrame(ts) {
        if (stopped) return;
        lastRafAt = now();
        try { tick(ts); }
        finally {
            if (!stopped) animationId = win.requestAnimationFrame(onFrame);
        }
    }

    let animationId = win.requestAnimationFrame(onFrame);
    // A background webview may suspend rAF while output is still active.
    const timer = win.setInterval(() => {
        const ts = now();
        if (!stopped && ts - lastRafAt >= Math.max(80, getInterval() * 2)) tick(ts);
    }, Math.max(8, Math.min(50, interval)));

    return {
        get animationId() { return animationId; },
        stop() {
            stopped = true;
            win.cancelAnimationFrame(animationId);
            win.clearInterval(timer);
        }
    };
}

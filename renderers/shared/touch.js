// Gesture positions and phase live with the scene clock, outside preset data.
import { cycleNowMs, cycleTimeAt } from './palette-cycling.js';
import { SPATIAL_CONTRACT } from './spatial.js';

const clamp = (x, min = 0, max = 1) => Math.max(min, Math.min(max, x));
const home = [0, 0, 0, 0, 1]; // yaw, pitch, pan X/Y, zoom
export const TOUCH_FLOATS = 16; // four aligned vec4s after the existing presentation params
const modes = SPATIAL_CONTRACT.touchEffect.options.map(([id]) => id);
export const touchEnabled = p => modes.indexOf(p.touchEffect) > 0;
export function touchUniforms(p, out, now = cycleNowMs()) {
    const hit = p.sceneTransport?.touch;
    out[0] = Math.max(0, modes.indexOf(p.touchEffect));
    out[1] = p.touchPower ?? 1;
    out[2] = p.touchDepth ?? 0.6;
    out[3] = p.touchStyle === 'tiles' ? 1 : 0;
    out[4] = hit?.x ?? 0.5;
    out[5] = hit?.y ?? 0.5;
    out[6] = hit?.start != null ? Math.max(0, Math.min(5, ((hit.frozen ?? now) - hit.start) / 1000)) : -1;
    out[7] = hit?.hover ? 1 : 0;
    return fillView(out, p.sceneTransport, p.touchOrbit, now);
}

function fillView(out, transport, orbit, now) {
    out.set(transport?.view || home, 8);
    if (orbit) {
        const t = cycleTimeAt(transport, now);
        out[8] += 0.24 * Math.sin(t * 0.65);
        out[9] += 0.12 * Math.sin(t * 0.83);
    }
    return out;
}

export function freezeTouch(transport, freeze, now = cycleNowMs()) {
    const hit = transport.touch;
    if (!hit) return;
    if (freeze) hit.frozen ??= now;
    else if (hit.frozen != null) {
        if (hit.start != null) hit.start += now - hit.frozen;
        delete hit.frozen;
    }
}

// Canvas elements may letterbox the backing store with object-fit: contain.
export function touchPoint(canvas, event) {
    if (!canvas?.width || !canvas.height) return null;
    const r = canvas.getBoundingClientRect();
    const scale = Math.min(r.width / canvas.width, r.height / canvas.height);
    if (!(scale > 0)) return null;
    const x = (event.clientX - r.left - r.width / 2) / (canvas.width * scale) + 0.5;
    const y = (event.clientY - r.top - r.height / 2) / (canvas.height * scale) + 0.5;
    return x === clamp(x) && y === clamp(y) ? { x, y } : null;
}

// Unproject onto the grid plane. The screen ray and plane normal are in
// camera coordinates. Ignore nearly edge-on and out-of-picture intersections.
function gridPoint(app, canvas, point, view) {
    if (!point) return null;
    fillView(view, app.sceneTransport, app.params.touchOrbit, cycleNowMs());
    const aspect = canvas.width / canvas.height;
    const sx = (point.x - 0.5 - view[10]) * aspect / view[12];
    const sy = (point.y - 0.5 - view[11]) / view[12];
    const a = Math.sin(view[8]), b = Math.cos(view[8]);
    const c = Math.sin(view[9]), d = Math.cos(view[9]);
    const dx = (sx - 0.12) * 0.42, dy = (sy - 0.31) * 0.42;
    const denom = b * d + a * dx + b * c * dy;
    if (denom < 0.01) return null;
    const z = (a * sx + b * c * sy) / denom;
    const x = (sx - dx * z) / b;
    const y = (sy - dy * z + x * a * c) / d;
    const u = x / aspect + 0.5, v = y + 0.5;
    return u === clamp(u) && v === clamp(v) ? { x:u, y:v } : null;
}

export function bindTouch(app, stage, trigger) {
    let frame = 0, previousSpan = 0;
    const pointers = new Map();
    const view = new Float32Array(TOUCH_FLOATS);
    const sync = () => {
        if (!frame) frame = requestAnimationFrame(() => {
            frame = 0;
            if (!app.running || !app.nativeOutputActive) return;
            if (app.nativeOutputTransitionArming) return sync();
            app._syncNativeOutputWindow(app.renderParams(), 0, {gesture:true});
        });
    };
    const active = () => app.running && app.params.sourceMode === 'static' &&
        touchEnabled(app.params) && !app.params.sceneFreeze;
    const move = (dx, dy, pan = false, zoom = 1) => {
        const [a,b,x,y,k] = app.sceneTransport.view || home;
        app.sceneTransport.view = [
            clamp(a + (pan ? 0 : dx * 3), -0.85, 0.85), clamp(b + (pan ? 0 : dy * 3), -0.75, 0.75),
            clamp(x + (pan ? dx : 0), -0.75, 0.75), clamp(y + (pan ? dy : 0), -0.75, 0.75),
            clamp(k * zoom, 0.35, 4)
        ];
        sync();
    };
    const set = hit => { app.sceneTransport.touch = hit; sync(); };
    const fire = point => {
        if (point && active() && app.params.touchEffect !== 'view') set({ ...point, start: cycleNowMs() });
    };
    trigger.addEventListener('click', () => fire({x: 0.5, y: 0.5}));
    const leave = () => {
        if (app.sceneTransport.touch?.hover && !app.params.sceneFreeze) set(null);
    };
    const pick = e => {
        const canvas = app.staticRuntime.renderer?.canvas;
        return gridPoint(app, canvas, touchPoint(canvas, e), view);
    };
    const span = () => {
        const [a,b] = pointers.values();
        return Math.hypot(a.x - b.x, a.y - b.y);
    };
    stage.addEventListener('pointerdown', e => {
        if (![0,2].includes(e.button) || !active() || pointers.size >= 2) return;
        stage.setPointerCapture(e.pointerId);
        pointers.set(e.pointerId, {x:e.clientX, y:e.clientY, pan:e.shiftKey || e.button === 2});
        if (pointers.size === 2) {
            previousSpan = span();
            for (const p of pointers.values()) p.dragged = true;
        }
    });
    stage.addEventListener('pointermove', e => {
        if (!active()) return;
        const p = pointers.get(e.pointerId);
        if (p) {
            const dx = e.clientX - p.x, dy = e.clientY - p.y;
            if (!p.dragged && Math.hypot(dx, dy) < 4) return;
            leave();
            p.x = e.clientX; p.y = e.clientY; p.dragged = true;
            if (pointers.size === 2) {
                const next = span();
                if (previousSpan > 0) move(0, 0, false, next / previousSpan);
                previousSpan = next;
            } else move(dx / stage.clientWidth, dy / stage.clientHeight, p.pan);
            return;
        }
        if (!e.isPrimary || !['hole', 'bump', 'repel'].includes(app.params.touchEffect)) return;
        const hit = app.sceneTransport.touch;
        if (app.params.touchEffect === 'hole' && hit?.start != null && cycleNowMs() - hit.start < 2400) return;
        const point = pick(e);
        if (point) set({ ...point, hover: true });
        else leave();
    });
    stage.addEventListener('pointerup', e => {
        const p = pointers.get(e.pointerId);
        pointers.delete(e.pointerId);
        if (p && !p.dragged && !p.pan) fire(pick(e));
    });
    stage.addEventListener('lostpointercapture', e => pointers.delete(e.pointerId));
    stage.addEventListener('pointercancel', e => { pointers.delete(e.pointerId); leave(); });
    stage.addEventListener('pointerleave', leave);
    window.addEventListener('blur', () => { pointers.clear(); leave(); });
    stage.addEventListener('contextmenu', e => { if (active()) e.preventDefault(); });
    stage.addEventListener('wheel', e => {
        if (!active()) return;
        e.preventDefault();
        move(0, 0, false, Math.exp(-clamp(e.deltaY, -150, 150) * 0.002));
    }, {passive:false});
    stage.addEventListener('keydown', e => {
        if (!active() || e.ctrlKey || e.metaKey || e.altKey) return;
        const arrows = {ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
        if (arrows[e.key]) {
            const [x,y] = arrows[e.key];
            move(x * 0.04, y * 0.04, e.shiftKey);
        } else if (['+', '=', '-'].includes(e.key)) move(0, 0, false, e.key === '-' ? 0.9 : 1/0.9);
        else if (e.key === 'Home') { app.sceneTransport.view = null; sync(); }
        else if (e.key === 'Enter' || e.key === ' ') trigger.click();
        else return;
        e.preventDefault();
    });
}

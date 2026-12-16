// Software reference for touch-geometry.wgsl.js. Project the already composed
// cells in depth order. The input is the same canvas used by the mirror.
import { TOUCH_FLOATS, touchEnabled, touchUniforms } from './touch.js';

const fract = n => n - Math.floor(n);
const clamp = n => Math.max(0, Math.min(1, n));
function smooth(a, b, value) {
    const t = clamp((value - a) / (b - a));
    return t * t * (3 - 2 * t);
}

export function canvasTouchGrid(renderer) {
    if (!touchEnabled(renderer.params)) return null;
    const count = renderer.params.cols * renderer.rows;
    if (renderer.touchGrid?.lum.length === count) return renderer.touchGrid;
    const surface = renderer.document.createElement('canvas');
    return {
        surface, source: surface.getContext('2d'), data: new Float32Array(TOUCH_FLOATS),
        lum: new Float32Array(count), pose: new Float32Array(count * 4),
        order: Uint32Array.from({length: count}, (_, i) => i)
    };
}

export function projectCanvasCells(renderer, coverage) {
    const { ctx, canvas, params, rows, touchGrid } = renderer;
    const { cols, cellWidth: w, cellHeight: h } = params;
    const { surface, source, data, lum, pose, order } = touchGrid;
    const [kind, power, depth, tiles, u, v, age, hover, yaw, pitch, panX, panY, zoom] = touchUniforms(params, data);
    const aspect = canvas.width / canvas.height;
    const a = Math.sin(yaw), b = Math.cos(yaw), c = Math.sin(pitch), dPitch = Math.cos(pitch);
    const push = power * (age >= 0 ? 1 - smooth(0.12, 0.85, age) : hover);
    for (let i = 0; i < lum.length; i++) {
        const col = i % cols, row = Math.floor(i / cols);
        let x = ((col + 0.5) / cols - 0.5) * aspect, y = (row + 0.5) / rows - 0.5;
        let z = (0.22 + lum[i] * 2.3) * depth / rows, spin = 0;
        const dx = x - (u - 0.5) * aspect, dy = y - (v - 0.5);
        const d = Math.sqrt(dx * dx + dy * dy), brush = Math.exp(-28 * d * d);
        if (kind === 1) {
            const t = age - Math.min(d, 1) * 0.32;
            const release = smooth(1, 1.45, t);
            const pull = age < 0 ? brush * hover : smooth(0, 0.72, t) * (1 - release)
                - 0.18 * release * (1 - smooth(1.45, 2.08, t));
            const f = Math.min(1, power * pull), angle = f * (3.5 + 3 * brush);
            x += (dx * Math.cos(angle) - dy * Math.sin(angle)) * (1 - 0.96 * f) - dx;
            y += (dx * Math.sin(angle) + dy * Math.cos(angle)) * (1 - 0.96 * f) - dy;
            z -= 0.35 * f;
            spin = f * 4.5;
        } else if (kind === 2) {
            z += 0.32 * push * brush;
        } else if (kind === 3) {
            const f = 0.18 * push * brush / Math.max(d, 0.001);
            x += f * dx; y += f * dy; z += 0.04 * push * brush;
        } else if (kind === 4 && age >= 0) {
            const front = d - age * 0.82;
            z += 0.13 * power * Math.exp(-55 * front * front) * Math.cos(37 * front) * (1 - smooth(0.4, 2, age));
        } else if (kind === 5 && age >= 0) {
            const seed = fract(col * 0.7548777 + row * 0.5698403);
            const t = clamp((age - 0.33 * d) / (0.59 + 0.46 * seed));
            const strength = power * (1 - smooth(0.04, 0.52, d));
            const drift = t * (1 - smooth(1.18, 2, age)) * strength;
            const f = (0.4 + 0.22 * seed) * drift / Math.max(d, 0.001);
            x += f * dx; y += f * dy; z += strength * (1 + 0.65 * seed) * t * (1 - t);
            spin = (seed - 0.5) * 18 * drift;
        } else if (kind === 6 && age >= 0) {
            const t = age - Math.min(d, 1) * 0.7;
            const liquid = power * smooth(0, 0.94, t) * (1 - smooth(1.1, 2.1, t));
            const dark = 1 - smooth(0.08, 0.78, lum[i]);
            y += dark * liquid * (0.2 + 0.33 * fract(col * 0.618034));
            z += liquid * (0.04 - 0.1 * dark);
        }
        const turned = x * a + z * b;
        pose[i*4] = x * b - z * a;
        pose[i*4+1] = y * dPitch - turned * c;
        pose[i*4+2] = Math.max(-0.95, Math.min(0.95, y * c + turned * dPitch));
        pose[i*4+3] = spin;
    }
    // Resolve ties by cell index so a completed gesture returns to the same pixels.
    order.sort((a, b) => pose[a*4+2] - pose[b*4+2] || a - b);
    if (surface.width !== canvas.width || surface.height !== canvas.height) {
        surface.width = canvas.width;
        surface.height = canvas.height;
    }
    source.globalCompositeOperation = 'copy';
    source.drawImage(canvas, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    for (const i of order) {
        if (coverage[i] <= 0) continue;
        const x = pose[i*4], y = pose[i*4+1], z = pose[i*4+2], spin = pose[i*4+3];
        const k = 1 / (1 - 0.42 * z);
        const px = (x + (x - 0.12) * (k - 1)) * canvas.height * zoom + canvas.width * (0.5 + panX);
        const py = (y + (y - 0.31) * (k - 1)) * canvas.height * zoom + canvas.height * (0.5 + panY);
        const cos = Math.cos(spin * 0.74) * k * zoom, sin = Math.sin(spin * 0.74) * k * zoom, tilt = Math.cos(spin + pitch);
        ctx.setTransform(cos * b, sin * b - cos * a * c, -sin * tilt, cos * tilt, px, py);
        if (!tiles && depth > 0) {
            ctx.fillStyle = 'rgba(40,45,52,0.55)';
            ctx.globalAlpha = coverage[i];
            ctx.fillRect(-w/2, h/2, w, h * depth * (0.04 + 0.31 * lum[i]));
            ctx.globalAlpha = 1;
        }
        ctx.drawImage(surface, i % cols * w, Math.floor(i / cols) * h, w, h, -w/2, -h/2, w, h);
    }
    ctx.restore();
}

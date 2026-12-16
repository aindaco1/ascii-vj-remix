// Shared browser/native instanced cell mesh. Positions are measured in image
// heights, +Y down, +Z toward the audience. The untouched grid is the rest pose.
export default /* wgsl */ `
struct TouchVertex {
    position: vec4f,
    uv: vec2f,
    light: f32,
};
fn touchRotate(p: vec2f, angle: f32) -> vec2f {
    return vec2f(p.x * cos(angle) - p.y * sin(angle), p.x * sin(angle) + p.y * cos(angle));
}
fn touchPose(p: vec2f, focus: vec2f, cfg: vec4f, hit: vec4f, lum: f32, seed: f32) -> vec4f {
    let delta: vec2f = p - focus;
    let d: f32 = length(delta);
    let axis: vec2f = delta / max(d, 0.001);
    let brush: f32 = exp(-28.0 * d * d);
    let age: f32 = hit.z;
    var push: f32 = hit.w;
    var offset: vec2f = vec2f(0.0);
    var lift: f32 = 0.0;
    var spin: f32 = 0.0;
    if (age >= 0.0) { push = 1.0 - smoothstep(0.12, 0.85, age); }
    if (cfg.x == 1.0) {
        var pull: f32 = brush * hit.w;
        if (age >= 0.0 && age < 2.4) {
            let t: f32 = max(0.0, age - min(d, 1.0) * 0.32);
            let gather: f32 = smoothstep(0.0, 0.72, t);
            let release: f32 = smoothstep(1.0, 1.45, t);
            pull = gather * (1.0 - release) - 0.18 * release * (1.0 - smoothstep(1.45, 2.08, t));
        }
        let force: f32 = min(1.0, cfg.y * pull);
        offset = touchRotate(delta, force * (3.5 + 3.0 * brush)) * (1.0 - 0.96 * force) - delta;
        lift = -0.35 * force;
        spin = force * 4.5;
    } else if (cfg.x == 2.0) {
        lift = 0.32 * push * brush * cfg.y;
    } else if (cfg.x == 3.0) {
        offset = axis * (0.18 * push * brush * cfg.y);
        lift = 0.04 * push * brush * cfg.y;
    } else if (cfg.x == 4.0 && age >= 0.0 && age < 2.0) {
        let front: f32 = d - age * 0.82;
        let wave: f32 = exp(-55.0 * front * front) * cos(37.0 * front);
        lift = 0.13 * cfg.y * wave * (1.0 - smoothstep(0.4, 2.0, age));
    } else if (cfg.x == 5.0 && age >= 0.0 && age < 2.0) {
        let t: f32 = clamp((age - 0.33 * d) / (0.59 + 0.46 * seed), 0.0, 1.0);
        let power: f32 = cfg.y * (1.0 - smoothstep(0.04, 0.52, d));
        let drift: f32 = t * (1.0 - smoothstep(1.18, 2.0, age));
        offset = axis * (0.4 + 0.22 * seed) * drift * power;
        lift = power * (1.0 + 0.65 * seed) * t * (1.0 - t);
        spin = (seed - 0.5) * 18.0 * drift * power;
    } else if (cfg.x == 6.0 && age >= 0.0 && age < 2.8) {
        let t: f32 = age - min(d, 1.0) * 0.7;
        let liquid: f32 = cfg.y * smoothstep(0.0, 0.94, t) * (1.0 - smoothstep(1.10, 2.10, t));
        let dark: f32 = 1.0 - smoothstep(0.08, 0.78, lum);
        offset.y = dark * liquid * (0.20 + 0.33 * seed);
        lift = liquid * (0.04 - 0.10 * dark);
    }
    return vec4f(offset, lift, spin);
}
fn touchVertex(id: i32, cell: vec2f, grid: vec2f, aspect: f32, rgb: vec3f, cfg: vec4f, hit: vec4f, camera: vec4f, zoom: f32) -> TouchVertex {
    let size: vec2f = vec2f(aspect, 1.0);
    let pitch: vec2f = size / grid;
    let center: vec2f = (cell + 0.5) / grid;
    let p: vec2f = (center - 0.5) * size;
    let lum: f32 = dot(rgb, vec3f(0.2126, 0.7152, 0.0722));
    var seed: f32 = fract(dot(cell, vec2f(0.7548777, 0.5698403)));
    if (cfg.x == 6.0) { seed = fract(cell.x * 0.618034); }
    let pose: vec4f = touchPose(p, (hit.xy - 0.5) * size, cfg, hit, lum, seed);
    let face: i32 = id / 6;
    let corner: i32 = id % 6;
    var tile: vec2f = vec2f(0.0);
    if (corner == 1 || corner == 2 || corner == 4) { tile.x = 1.0; }
    if (corner == 2 || corner == 4 || corner == 5) { tile.y = 1.0; }
    let widthScale: f32 = 1.0 - 0.015 * cfg.z;
    let height: f32 = (0.22 + lum * 2.3) * cfg.z * pitch.y;
    var slab: f32 = height + 0.08 * cfg.z * pitch.y;
    if (cfg.w > 0.5) { slab = 0.14 * cfg.z * pitch.y; }
    var local: vec3f = vec3f((tile - 0.5) * pitch * widthScale, 0.5 * slab);
    var light: f32 = 1.0;
    if (face == 1 || face == 2) {
        local.z = (tile.x - 0.5) * slab;
        local.x = (f32(face) - 1.5) * pitch.x * widthScale;
        light = 0.58;
    } else if (face == 3 || face == 4) {
        local.z = (tile.y - 0.5) * slab;
        local.y = (f32(face) - 3.5) * pitch.y * widthScale;
        light = 0.36;
    }
    let tilt: vec2f = touchRotate(local.yz, pose.w);
    let xy: vec2f = touchRotate(vec2f(local.x, tilt.x), pose.w * 0.74);
    let world: vec2f = p + pose.xy + xy;
    let yaw: vec2f = touchRotate(vec2f(world.x, height + pose.z + tilt.y - 0.5 * slab), camera.x);
    let pitchAngle: vec2f = touchRotate(vec2f(world.y, yaw.y), camera.y);
    let z: f32 = clamp(pitchAngle.y, -0.95, 0.95);
    let projected: vec2f = (vec2f(yaw.x, pitchAngle.x) + vec2f(-0.12, -0.31)) / (1.0 - z * 0.42) + vec2f(0.12, 0.31);
    let clip: vec2f = (projected * zoom / size + camera.zw) * vec2f(2.0, -2.0);
    return TouchVertex(vec4f(clip, 0.5 - 0.48 * z, 1.0), (cell + mix(vec2f(0.001), vec2f(0.999), tile)) / grid, light);
}
`;

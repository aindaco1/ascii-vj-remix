// Cell alpha selects the glyph. Source coverage lives in a different texture.
// Keep the spatial smoke and explicit clipboard capture on one readback path.
export function glyphForCellByte(alpha, ramp) {
    // Multiply first so an exact boundary (e.g. 147 × 85 / 255) stays exact.
    return ramp[Math.min(ramp.length - 1, Math.floor(alpha * ramp.length / 255))];
}

export function glyphRows(cols, rows, glyphAt) {
    const lines = [];
    for (let y = 0; y < rows; y++) {
        let line = '';
        for (let x = 0; x < cols; x++) line += glyphAt(y * cols + x);
        lines.push(line);
    }
    return lines.join('\n');
}

function readWebGL({ gl, cols, rows, cellFramebuffer, floatHistory }, cells, covered) {
    if (gl.isContextLost()) throw new Error('Cell buffer unavailable');
    const previous = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, cellFramebuffer);
    const previousRead = gl.getParameter(gl.READ_BUFFER);
    try {
        const raw = new Uint8Array(cells.length);
        gl.readBuffer(gl.COLOR_ATTACHMENT0);
        gl.readPixels(0, 0, cols, rows, gl.RGBA, gl.UNSIGNED_BYTE, raw);
        for (let y = 0; y < rows; y++) {
            const start = (rows - 1 - y) * cols * 4;
            cells.set(raw.subarray(start, start + cols * 4), y * cols * 4);
        }
        if (covered) {
            const mask = floatHistory ? new Float32Array(cells.length) : raw;
            gl.readBuffer(gl.COLOR_ATTACHMENT2);
            gl.readPixels(0, 0, cols, rows, gl.RGBA, floatHistory ? gl.FLOAT : gl.UNSIGNED_BYTE, mask);
            for (let y = 0; y < rows; y++) {
                const start = (rows - 1 - y) * cols * 4;
                for (let x = 0; x < cols; x++) covered[y * cols + x] = mask[start + 4 * x] > 0;
            }
        }
        if (gl.getError() !== gl.NO_ERROR) throw new Error('Cell readback failed');
    } finally {
        gl.readBuffer(previousRead);
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, previous);
    }
}

async function readWebGPU({ device, cols, rows, cellColorTexture, coverageTexture }, cells, covered) {
    const align = n => Math.ceil(n / 256) * 256;
    const stride = align(cols * 4); // rgba8unorm
    const offset = stride * rows;
    const maskStride = covered ? align(cols * 8) : 0; // rgba16float
    const buffer = device.createBuffer({
        size: offset + maskStride * rows,
        usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ
    });
    try {
        const encoder = device.createCommandEncoder();
        encoder.copyTextureToBuffer({ texture: cellColorTexture }, { buffer, bytesPerRow: stride }, [cols, rows]);
        if (covered) {
            encoder.copyTextureToBuffer({ texture: coverageTexture }, { buffer, offset, bytesPerRow: maskStride }, [cols, rows]);
        }
        device.queue.submit([encoder.finish()]);
        await buffer.mapAsync(GPUMapMode.READ);
        const bytes = buffer.getMappedRange();
        const raw = new Uint8Array(bytes);
        const mask = covered && new Uint16Array(bytes, offset);
        for (let y = 0; y < rows; y++) {
            cells.set(raw.subarray(y * stride, y * stride + cols * 4), y * cols * 4);
            // Coverage is in [0, 1]. Only the zero/nonzero distinction matters.
            if (mask) for (let x = 0; x < cols; x++) {
                covered[y * cols + x] = (mask[y * maskStride / 2 + x * 4] & 0x7fff) !== 0;
            }
        }
    } finally {
        buffer.destroy(); // Also unmaps the staging buffer.
    }
}

export async function readGpuCells(renderer, withCoverage = false) {
    const { cols, rows } = renderer;
    const cells = new Uint8Array(cols * rows * 4);
    const covered = withCoverage ? new Uint8Array(cols * rows) : null;
    if (renderer.gl) readWebGL(renderer, cells, covered);
    else await readWebGPU(renderer, cells, covered);
    return { cells, covered };
}

export async function readGpuText(renderer) {
    const { cols, rows, frameGlyphRamp } = renderer;
    if (!frameGlyphRamp?.length) throw new Error('No glyph frame');
    const ramp = Array.from(frameGlyphRamp, id => String.fromCodePoint(id));
    const { cells, covered } = await readGpuCells(renderer, true);
    return glyphRows(cols, rows, i => covered[i] ? glyphForCellByte(cells[i * 4 + 3], ramp) : ' ');
}

#!/usr/bin/env node
/**
 * Node.js Offline SDF Magic Circle & Seamless FBM Noise Baker
 * --------------------------------------------------------------------------
 * Pure Node.js (zero external npm dependencies) baker that generates:
 *   - assets/vfx/elem_circle.png    (512x512 RGBA)
 *   - assets/vfx/gold_circle.png    (512x512 RGBA)
 *   - assets/vfx/arcane_circle.png  (512x512 RGBA)
 *   - assets/vfx/plasma_noise.png   (256x256 RGBA, seamless periodic tileable)
 *   - assets/vfx/star_flare.png     (256x256 RGBA)
 *   - src/vfx-bundle.js             (window.VFX_BUNDLE Base64 Data URLs)
 */

"use strict";

const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");

const ROOT = path.resolve(__dirname, "..");
const OUT_DIR = path.join(ROOT, "assets", "vfx");
const BUNDLE_PATH = path.join(ROOT, "src", "vfx-bundle.js");

// ---------------------------------------------------------------------------
// 1. Minimal Pure-Node PNG Encoder (RGBA8)
// ---------------------------------------------------------------------------
const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  CRC_TABLE[n] = c >>> 0;
}
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const tBuf = Buffer.from(type, "ascii");
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([tBuf, data])), 0);
  return Buffer.concat([len, tBuf, data, crcBuf]);
}
function encodePNG(w, h, rgba) {
  const stride = w * 4 + 1;
  const raw = Buffer.alloc(stride * h);
  for (let y = 0; y < h; y++) {
    const rowStart = y * stride;
    raw[rowStart] = 0;
    rgba.copy(raw, rowStart + 1, y * w * 4, (y + 1) * w * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const idat = zlib.deflateSync(raw, { level: 6 });
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", idat),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

// ---------------------------------------------------------------------------
// 2. SDF & Noise Math Primitives
// ---------------------------------------------------------------------------
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (e0, e1, x) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};

function sdRing(px, py, r, hw) {
  return Math.abs(Math.hypot(px, py) - r) - hw;
}

function sdSegment(px, py, ax, ay, bx, by, hw) {
  const pax = px - ax;
  const pay = py - ay;
  const bax = bx - ax;
  const bay = by - ay;
  const denom = bax * bax + bay * bay || 1e-8;
  const h = clamp((pax * bax + pay * bay) / denom, 0, 1);
  return Math.hypot(pax - bax * h, pay - bay * h) - hw;
}

function sdPolygonWire(px, py, radius, sides, rotRad, hw) {
  let minD = 1e9;
  for (let i = 0; i < sides; i++) {
    const a0 = rotRad + (i / sides) * Math.PI * 2;
    const a1 = rotRad + ((i + 1) / sides) * Math.PI * 2;
    const d = sdSegment(
      px, py,
      Math.cos(a0) * radius, Math.sin(a0) * radius,
      Math.cos(a1) * radius, Math.sin(a1) * radius,
      hw
    );
    if (d < minD) minD = d;
  }
  return minD;
}

function sdStarWire(px, py, outerR, innerR, points, rotRad, hw) {
  let minD = 1e9;
  const total = points * 2;
  for (let i = 0; i < total; i++) {
    const a0 = rotRad + (i / total) * Math.PI * 2;
    const a1 = rotRad + ((i + 1) / total) * Math.PI * 2;
    const r0 = i % 2 === 0 ? outerR : innerR;
    const r1 = (i + 1) % 2 === 0 ? outerR : innerR;
    const d = sdSegment(
      px, py,
      Math.cos(a0) * r0, Math.sin(a0) * r0,
      Math.cos(a1) * r1, Math.sin(a1) * r1,
      hw
    );
    if (d < minD) minD = d;
  }
  return minD;
}

function hashPeriodic(ix, iy, period, seed = 0) {
  const px = ((ix % period) + period) % period;
  const py = ((iy % period) + period) % period;
  const h = Math.sin(px * 127.1 + py * 311.7 + seed * 74.7) * 43758.5453123;
  return h - Math.floor(h);
}

function periodicValueNoise(u, v, period, seed = 0) {
  const x = u * period;
  const y = v * period;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hashPeriodic(ix, iy, period, seed);
  const b = hashPeriodic(ix + 1, iy, period, seed);
  const c = hashPeriodic(ix, iy + 1, period, seed);
  const d = hashPeriodic(ix + 1, iy + 1, period, seed);
  return lerp(lerp(a, b, ux), lerp(c, d, ux), uy);
}

function fbmPeriodic(u, v, basePeriod = 4, octaves = 4, seed = 0) {
  let val = 0;
  let amp = 0.5;
  let norm = 0;
  let p = basePeriod;
  for (let i = 0; i < octaves; i++) {
    val += amp * periodicValueNoise(u, v, p, seed + i * 19);
    norm += amp;
    amp *= 0.5;
    p *= 2;
  }
  return val / norm;
}

function worleyPeriodic(u, v, period = 6, seed = 11) {
  const x = u * period;
  const y = v * period;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  let minDist = 9.0;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const cx = ix + dx;
      const cy = iy + dy;
      const jx = hashPeriodic(cx, cy, period, seed);
      const jy = hashPeriodic(cx, cy, period, seed + 37);
      const dist = Math.hypot((cx + jx) - x, (cy + jy) - y);
      if (dist < minDist) minDist = dist;
    }
  }
  return clamp(1.0 - minDist * 0.92, 0, 1);
}

function renderSdfCircleTexture(size, evalPixel) {
  const rgba = Buffer.alloc(size * size * 4);
  const aa = 2.5 / size;
  for (let y = 0; y < size; y++) {
    const py = ((y + 0.5) / size) * 2 - 1;
    for (let x = 0; x < size; x++) {
      const px = ((x + 0.5) / size) * 2 - 1;
      const idx = (y * size + x) * 4;
      const res = evalPixel(px, py, aa);
      rgba[idx] = clamp(Math.round(res.r * 255), 0, 255);
      rgba[idx + 1] = clamp(Math.round(res.g * 255), 0, 255);
      rgba[idx + 2] = clamp(Math.round(res.b * 255), 0, 255);
      rgba[idx + 3] = clamp(Math.round(res.a * 255), 0, 255);
    }
  }
  return rgba;
}

// ---------------------------------------------------------------------------
// 3. Asset Generators
// ---------------------------------------------------------------------------
function bakeElemCircle() {
  const S = 512;
  return renderSdfCircleTexture(S, (px, py, aa) => {
    const r = Math.hypot(px, py);
    const ang = Math.atan2(py, px);

    // Outer double rings
    let d = Math.min(sdRing(px, py, 0.90, 0.014), sdRing(px, py, 0.83, 0.008));

    // 24 radial rune ticks between 0.77 and 0.83
    const sector = (Math.PI * 2) / 24;
    const localAng = ((ang % sector) + sector) % sector - sector * 0.5;
    const rx = Math.cos(localAng) * r;
    const ry = Math.sin(localAng) * r;
    d = Math.min(d, sdSegment(rx, ry, 0.76, 0, 0.83, 0, 0.006));

    // Inscribed square + 45 deg diamond
    d = Math.min(
      d,
      sdPolygonWire(px, py, 0.72, 4, 0, 0.011),
      sdPolygonWire(px, py, 0.72, 4, Math.PI * 0.25, 0.011)
    );

    // 4 cardinal elemental orb nodes (N, S, E, W)
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) * 0.5;
      const cx = Math.cos(a) * 0.72;
      const cy = Math.sin(a) * 0.72;
      d = Math.min(d, sdRing(px - cx, py - cy, 0.075, 0.010));
      d = Math.min(d, Math.hypot(px - cx, py - cy) - 0.025);
    }

    // Inner ring + 4-point center star
    d = Math.min(
      d,
      sdRing(px, py, 0.36, 0.009),
      sdStarWire(px, py, 0.32, 0.11, 4, 0, 0.009)
    );

    const lineCov = smoothstep(aa, -aa, d);
    const softGlow = Math.exp(-Math.max(0, d) * 34.0) * 0.62;
    const alpha = clamp(Math.max(lineCov, softGlow), 0, 1) * smoothstep(0.99, 0.92, r);
    const tint = lerp(0.86, 1.0, lineCov);
    return { r: tint, g: lerp(0.94, 1.0, lineCov), b: 1.0, a: alpha };
  });
}

function bakeGoldCircle() {
  const S = 512;
  return renderSdfCircleTexture(S, (px, py, aa) => {
    const r = Math.hypot(px, py);
    const ang = Math.atan2(py, px);

    // Outer 3 concentric rings
    let d = Math.min(
      sdRing(px, py, 0.92, 0.014),
      sdRing(px, py, 0.86, 0.007),
      sdRing(px, py, 0.73, 0.011)
    );

    // 36 precision gear / clock teeth between 0.75 and 0.85
    const toothCount = 36;
    const sec = (Math.PI * 2) / toothCount;
    const la = ((ang % sec) + sec) % sec - sec * 0.5;
    const rx = Math.cos(la) * r;
    const ry = Math.sin(la) * r;
    d = Math.min(d, sdSegment(rx, ry, 0.75, 0, 0.85, 0, 0.012));

    // Hexagram (2 opposing equilateral triangles)
    d = Math.min(
      d,
      sdPolygonWire(px, py, 0.71, 3, -Math.PI * 0.5, 0.012),
      sdPolygonWire(px, py, 0.71, 3, Math.PI * 0.5, 0.012)
    );

    // Core alchemical rings & 6 spokes
    d = Math.min(d, sdRing(px, py, 0.34, 0.011), sdRing(px, py, 0.20, 0.008));
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      d = Math.min(d, sdSegment(px, py, Math.cos(a) * 0.20, Math.sin(a) * 0.20, Math.cos(a) * 0.34, Math.sin(a) * 0.34, 0.007));
    }

    const lineCov = smoothstep(aa, -aa, d);
    const softGlow = Math.exp(-Math.max(0, d) * 32.0) * 0.65;
    const alpha = clamp(Math.max(lineCov, softGlow), 0, 1) * smoothstep(0.99, 0.93, r);
    return { r: 1.0, g: lerp(0.88, 0.98, lineCov), b: lerp(0.55, 0.92, lineCov), a: alpha };
  });
}

function bakeArcaneCircle() {
  const S = 512;
  return renderSdfCircleTexture(S, (px, py, aa) => {
    const r = Math.hypot(px, py);
    const ang = Math.atan2(py, px);

    // Outer 48-dash arcane rune ring at r = 0.91
    const dashStep = (Math.PI * 2) / 48;
    const dashLocal = ((ang % dashStep) + dashStep) % dashStep;
    let d = 1e9;
    if (dashLocal < dashStep * 0.58) {
      d = Math.min(d, sdRing(px, py, 0.91, 0.013));
    }
    d = Math.min(d, sdRing(px, py, 0.85, 0.008));

    // Octagram (2 rotated squares at r = 0.84)
    d = Math.min(
      d,
      sdPolygonWire(px, py, 0.84, 4, 0, 0.010),
      sdPolygonWire(px, py, 0.84, 4, Math.PI * 0.25, 0.010)
    );

    // 3 eccentric astrolabe orbit circles
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.3;
      const ox = Math.cos(a) * 0.11;
      const oy = Math.sin(a) * 0.11;
      d = Math.min(d, sdRing(px - ox, py - oy, 0.56, 0.007));
    }

    // Center 8-pointed solar star & core ring
    d = Math.min(
      d,
      sdRing(px, py, 0.36, 0.009),
      sdStarWire(px, py, 0.34, 0.14, 8, 0, 0.009),
      Math.hypot(px, py) - 0.045
    );

    const lineCov = smoothstep(aa, -aa, d);
    const softGlow = Math.exp(-Math.max(0, d) * 34.0) * 0.65;
    const alpha = clamp(Math.max(lineCov, softGlow), 0, 1) * smoothstep(0.99, 0.93, r);
    return { r: lerp(0.88, 1.0, lineCov), g: lerp(0.90, 1.0, lineCov), b: 1.0, a: alpha };
  });
}

function bakePlasmaNoise() {
  const S = 256;
  const rgba = Buffer.alloc(S * S * 4);
  for (let y = 0; y < S; y++) {
    const v = y / S;
    for (let x = 0; x < S; x++) {
      const u = x / S;
      const idx = (y * S + x) * 4;
      // R: smooth low-frequency plasma flow
      const rVal = fbmPeriodic(u, v, 4, 4, 3);
      // G: high-frequency vertical/diagonal energy streaks (periodic along both axes)
      const gVal = fbmPeriodic(u * 2.0, v, 4, 4, 41) * 0.65 + periodicValueNoise(u, v, 16, 73) * 0.35;
      // B: cellular/voronoi spark pattern
      const bVal = worleyPeriodic(u, v, 6, 17);
      rgba[idx] = clamp(Math.round(rVal * 255), 0, 255);
      rgba[idx + 1] = clamp(Math.round(gVal * 255), 0, 255);
      rgba[idx + 2] = clamp(Math.round(bVal * 255), 0, 255);
      rgba[idx + 3] = 255;
    }
  }
  return rgba;
}

function bakeStarFlare() {
  const S = 256;
  const rgba = Buffer.alloc(S * S * 4);
  for (let y = 0; y < S; y++) {
    const ny = ((y + 0.5) / S) * 2 - 1;
    for (let x = 0; x < S; x++) {
      const nx = ((x + 0.5) / S) * 2 - 1;
      const r = Math.hypot(nx, ny);
      const core = Math.exp(-(nx * nx + ny * ny) * 14.0);
      const halo = Math.exp(-(nx * nx + ny * ny) * 4.2) * 0.45;
      const spikeH = Math.exp(-Math.abs(ny) * 26.0) * Math.exp(-Math.abs(nx) * 2.4) * 0.9;
      const spikeV = Math.exp(-Math.abs(nx) * 26.0) * Math.exp(-Math.abs(ny) * 2.4) * 0.9;
      const dx = (nx + ny) * 0.70710678;
      const dy = (ny - nx) * 0.70710678;
      const diag1 = Math.exp(-Math.abs(dy) * 34.0) * Math.exp(-Math.abs(dx) * 4.5) * 0.42;
      const diag2 = Math.exp(-Math.abs(dx) * 34.0) * Math.exp(-Math.abs(dy) * 4.5) * 0.42;
      const edgeFade = smoothstep(1.0, 0.70, r);
      const intensity = clamp((core + halo + spikeH + spikeV + diag1 + diag2) * edgeFade, 0, 1);

      const idx = (y * S + x) * 4;
      rgba[idx] = 255;
      rgba[idx + 1] = clamp(Math.round(lerp(228, 255, core) ), 0, 255);
      rgba[idx + 2] = 255;
      rgba[idx + 3] = clamp(Math.round(intensity * 255), 0, 255);
    }
  }
  return rgba;
}

function main() {
  const bundleOnly = process.argv.includes("--bundle-only");
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const specs = [
    { key: "elem_circle", size: 512, gen: bakeElemCircle },
    { key: "gold_circle", size: 512, gen: bakeGoldCircle },
    { key: "arcane_circle", size: 512, gen: bakeArcaneCircle },
    { key: "plasma_noise", size: 256, gen: bakePlasmaNoise },
    { key: "star_flare", size: 256, gen: bakeStarFlare },
  ];

  const bundle = {};
  for (const s of specs) {
    const outPath = path.join(OUT_DIR, `${s.key}.png`);
    let png;
    if (bundleOnly && fs.existsSync(outPath)) {
      png = fs.readFileSync(outPath);
      console.log(`[bake_vfx_assets] Bundled existing ${s.key}.png -> ${png.length} bytes`);
    } else {
      const rgba = s.gen();
      png = encodePNG(s.size, s.size, rgba);
      fs.writeFileSync(outPath, png);
      console.log(`[bake_vfx_assets] ${s.key}.png (${s.size}x${s.size}) -> ${png.length} bytes`);
    }
    bundle[s.key] = `data:image/png;base64,${png.toString("base64")}`;
  }

  for (let i = 1; i <= 6; i++) {
    const key = `skill_fx_${i}`;
    const outPath = path.join(OUT_DIR, `${key}.png`);
    if (fs.existsSync(outPath)) {
      const png = fs.readFileSync(outPath);
      bundle[key] = `data:image/png;base64,${png.toString("base64")}`;
      console.log(`[bake_vfx_assets] Bundled ${key}.png -> ${png.length} bytes`);
    }
  }

  for (const key of [
    "holy_cross_seal",
    "rainbow_star_seal",
    "vfx_s1_fireball",
    "vfx_s3_water_dragon_wave",
    "vfx_s3_dragon_head",
    "vfx_s3_water_splash",
    "vfx_s5_classic_meteor",
    "vfx_s6_holy_cross",
    "vfx_s8_genesis_star",
  ]) {
    const outPath = path.join(OUT_DIR, `${key}.png`);
    if (fs.existsSync(outPath)) {
      const png = fs.readFileSync(outPath);
      bundle[key] = `data:image/png;base64,${png.toString("base64")}`;
      console.log(`[bake_vfx_assets] Bundled ${key}.png -> ${png.length} bytes`);
    }
  }

  const bundleSource =
    "// Auto-generated by scripts/bake_vfx_assets.js — Do not edit manually\n" +
    "(function () {\n" +
    '  "use strict";\n' +
    `  window.VFX_BUNDLE = ${JSON.stringify(bundle, null, 2)};\n` +
    "})();\n";
  fs.writeFileSync(BUNDLE_PATH, bundleSource, "utf8");
  console.log(`[bake_vfx_assets] Bundle written -> ${path.relative(ROOT, BUNDLE_PATH)} (${Buffer.byteLength(bundleSource)} bytes)`);
}

main();

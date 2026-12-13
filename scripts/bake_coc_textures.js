#!/usr/bin/env node
/**
 * Node.js Offline Clash of Clans Stylized Hand-Painted Texture Baker
 * --------------------------------------------------------------------------
 * Pure Node.js (zero external npm dependencies) baker that generates:
 *   - assets/coc/coc_grass.png       (256x256 RGBA, seamless tileable)
 *   - assets/coc/coc_cobble.png      (256x256 RGBA, seamless tileable)
 *   - assets/coc/coc_roof_tile.png   (256x256 RGBA, seamless tileable)
 *   - assets/coc/coc_timber.png      (256x256 RGBA, seamless tileable)
 *   - assets/coc/coc_contact_ao.png  (256x256 RGBA radial contact shadow)
 *   - src/coc-textures-bundle.js     (window.COC_TEXTURES_BUNDLE Base64 Data URLs)
 */

"use strict";

const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");

const ROOT = path.resolve(__dirname, "..");
const OUT_DIR = path.join(ROOT, "assets", "coc");
const BUNDLE_PATH = path.join(ROOT, "src", "coc-textures-bundle.js");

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
  const idat = zlib.deflateSync(raw, { level: 6 });
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", idat),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

// ---------------------------------------------------------------------------
// 2. Periodic Noise & Math Primitives
// ---------------------------------------------------------------------------
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (e0, e1, x) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};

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
    val += amp * periodicValueNoise(u, v, p, seed + i * 23);
    norm += amp;
    amp *= 0.5;
    p *= 2;
  }
  return val / norm;
}

function setPixel(buf, idx, r, g, b, a = 255) {
  buf[idx] = clamp(Math.round(r), 0, 255);
  buf[idx + 1] = clamp(Math.round(g), 0, 255);
  buf[idx + 2] = clamp(Math.round(b), 0, 255);
  buf[idx + 3] = clamp(Math.round(a), 0, 255);
}

// ---------------------------------------------------------------------------
// 3. Five CoC Stylized Textures (256x256)
// ---------------------------------------------------------------------------
function bakeCocGrass() {
  const S = 256;
  const rgba = Buffer.alloc(S * S * 4);
  const flowerSpots = [
    [0.14, 0.22, [255, 250, 210]],
    [0.18, 0.24, [255, 214, 92]],
    [0.62, 0.16, [255, 245, 248]],
    [0.65, 0.19, [255, 146, 184]],
    [0.38, 0.72, [255, 252, 224]],
    [0.84, 0.64, [255, 224, 102]],
    [0.87, 0.67, [255, 255, 245]],
    [0.24, 0.88, [255, 168, 200]],
  ];

  for (let y = 0; y < S; y++) {
    const v = y / S;
    for (let x = 0; x < S; x++) {
      const u = x / S;
      const idx = (y * S + x) * 4;

      const patch = fbmPeriodic(u, v, 3, 3, 5);
      const blade = fbmPeriodic(u * 1.4, v * 0.75, 12, 3, 19);
      const highlight = smoothstep(0.55, 0.85, patch);

      // Vibrant Clash of Clans Emerald & Sunlit Lime Meadow
      let r = lerp(82, 126, patch) + blade * 24 + highlight * 22;
      let g = lerp(164, 206, patch) + blade * 22 + highlight * 20;
      let b = lerp(52, 76, patch) + blade * 10;

      // Hand-painted grass blade clusters
      const tuft = smoothstep(0.68, 0.82, periodicValueNoise(u, v, 16, 41));
      r = lerp(r, r * 0.86, tuft * 0.45);
      g = lerp(g, g * 1.06, tuft * 0.45);

      // Tiny wildflowers
      for (const [fx, fy, fcol] of flowerSpots) {
        let dx = Math.abs(u - fx);
        let dy = Math.abs(v - fy);
        if (dx > 0.5) dx = 1 - dx;
        if (dy > 0.5) dy = 1 - dy;
        const d = Math.hypot(dx, dy);
        if (d < 0.017) {
          const w = smoothstep(0.017, 0.007, d);
          r = lerp(r, fcol[0], w);
          g = lerp(g, fcol[1], w);
          b = lerp(b, fcol[2], w);
        }
      }
      setPixel(rgba, idx, r, g, b, 255);
    }
  }
  return rgba;
}

function bakeCocCobble() {
  const S = 256;
  const rgba = Buffer.alloc(S * S * 4);
  const cols = 4;
  const rows = 4;

  for (let y = 0; y < S; y++) {
    const v = y / S;
    for (let x = 0; x < S; x++) {
      const u = x / S;
      const idx = (y * S + x) * 4;

      const row = Math.floor(v * rows);
      const offsetU = (row % 2) * 0.5;
      const gx = (u * cols + offsetU) % cols;
      const gy = (v * rows) % rows;
      const cellX = Math.floor(gx);
      const cellY = row;
      const lx = gx - Math.floor(gx) - 0.5;
      const ly = gy - Math.floor(gy) - 0.5;

      // Rounded-box SDF inside cell
      const bx = 0.41;
      const by = 0.40;
      const rad = 0.09;
      const qx = Math.max(Math.abs(lx) - (bx - rad), 0);
      const qy = Math.max(Math.abs(ly) - (by - rad), 0);
      const dist = Math.hypot(qx, qy) - rad;

      const grain = fbmPeriodic(u, v, 8, 3, 73);
      const h = hashPeriodic(cellX, cellY, 8, 91);

      // Warm cream/sandstone stone palette
      const stoneBaseR = lerp(206, 232, h) + (grain - 0.5) * 18;
      const stoneBaseG = lerp(188, 214, h) + (grain - 0.5) * 16;
      const stoneBaseB = lerp(152, 176, h) + (grain - 0.5) * 14;

      // Warm mortar gap + moss speckle
      const moss = smoothstep(0.66, 0.85, fbmPeriodic(u, v, 6, 3, 109));
      const gapR = lerp(96, 78, moss);
      const gapG = lerp(84, 128, moss);
      const gapB = lerp(68, 64, moss);

      const stoneMask = smoothstep(0.03, -0.025, dist);
      // Top-left bevel highlight & bottom-right bevel shadow
      const bevel = clamp((-lx * 0.35 - ly * 0.65) * 32, -26, 28) * stoneMask;

      const r = lerp(gapR, stoneBaseR + bevel, stoneMask);
      const g = lerp(gapG, stoneBaseG + bevel, stoneMask);
      const b = lerp(gapB, stoneBaseB + bevel * 0.8, stoneMask);
      setPixel(rgba, idx, r, g, b, 255);
    }
  }
  return rgba;
}

function bakeCocRoofTile() {
  const S = 256;
  const rgba = Buffer.alloc(S * S * 4);
  const cols = 6;
  const rows = 6;

  for (let y = 0; y < S; y++) {
    const v = y / S;
    for (let x = 0; x < S; x++) {
      const u = x / S;
      const idx = (y * S + x) * 4;

      const row = Math.floor(v * rows);
      const shift = (row % 2) * 0.5;
      const gx = (u * cols + shift) % cols;
      const gy = (v * rows) % 1.0;
      const cellX = Math.floor(gx);
      const lx = (gx - cellX) - 0.5;

      // Scalloped bottom arc per shingle
      const bottomEdge = 0.88 - lx * lx * 0.62;
      const isSeamV = smoothstep(0.06, 0.0, Math.abs(gy - bottomEdge));
      const isSeamH = smoothstep(0.07, 0.0, Math.abs(Math.abs(lx) - 0.48));
      const seam = Math.max(isSeamV, isSeamH * 0.65);

      const h = hashPeriodic(cellX, row, 12, 131);
      const grain = fbmPeriodic(u, v, 8, 3, 149);
      const shade = 1.0 - gy * 0.22 + (h - 0.5) * 0.14 + (grain - 0.5) * 0.08;
      const rimGlow = smoothstep(0.16, 0.04, Math.abs(gy - (bottomEdge - 0.10))) * 0.14;

      // Light warm terracotta-ivory neutral base so color tinting looks rich on red/blue/gold roofs
      const lum = clamp(shade + rimGlow - seam * 0.36, 0.38, 1.0);
      setPixel(rgba, idx, 248 * lum, 232 * lum, 218 * lum, 255);
    }
  }
  return rgba;
}

function bakeCocTimber() {
  const S = 256;
  const rgba = Buffer.alloc(S * S * 4);
  const planks = 4;

  for (let y = 0; y < S; y++) {
    const v = y / S;
    for (let x = 0; x < S; x++) {
      const u = x / S;
      const idx = (y * S + x) * 4;

      const plankIdx = Math.floor(v * planks);
      const pv = (v * planks) % 1.0;
      const seam = smoothstep(0.055, 0.0, Math.min(pv, 1.0 - pv));

      // Stretched wood grain along U
      const grain = fbmPeriodic(u * 0.5, v * 4.5, 6, 4, 211 + plankIdx * 7);
      const streak = Math.sin((v * 24 + grain * 5.0) * Math.PI) * 0.5 + 0.5;
      const h = hashPeriodic(plankIdx, 0, 8, 19);

      let r = lerp(142, 182, h) + (grain - 0.5) * 28 + streak * 12;
      let g = lerp(90, 122, h) + (grain - 0.5) * 20 + streak * 8;
      let b = lerp(46, 68, h) + (grain - 0.5) * 14;

      // Iron corner rivets near plank seams
      for (const rx of [0.10, 0.90]) {
        for (const ry of [0.22, 0.78]) {
          const d = Math.hypot(u - rx, pv - ry);
          if (d < 0.042) {
            const w = smoothstep(0.042, 0.02, d);
            r = lerp(r, 72, w);
            g = lerp(g, 80, w);
            b = lerp(b, 94, w);
          }
        }
      }

      r = lerp(r, 54, seam * 0.78);
      g = lerp(g, 34, seam * 0.78);
      b = lerp(b, 20, seam * 0.78);
      setPixel(rgba, idx, r, g, b, 255);
    }
  }
  return rgba;
}

function bakeCocContactAO() {
  const S = 256;
  const rgba = Buffer.alloc(S * S * 4);
  for (let y = 0; y < S; y++) {
    const py = ((y + 0.5) / S) * 2 - 1;
    for (let x = 0; x < S; x++) {
      const px = ((x + 0.5) / S) * 2 - 1;
      const idx = (y * S + x) * 4;
      const r = Math.hypot(px, py);
      const alpha = smoothstep(0.98, 0.18, r) * 0.58;
      setPixel(rgba, idx, 16, 28, 22, alpha * 255);
    }
  }
  return rgba;
}

// ---------------------------------------------------------------------------
// 4. Guide 10 v2 PBR Textures (Checker Grass, Stone+Bump, Wood+Bump, Iron, Gold, Lava, Rect AO)
// ---------------------------------------------------------------------------
function bakeCocGrassChecker() {
  const S = 512;
  const rgba = Buffer.alloc(S * S * 4);
  const subTiles = 4;
  const wildflowers = [
    [0.12, 0.18, [230, 226, 206]],
    [0.64, 0.14, [212, 198, 224]],
    [0.37, 0.69, [224, 214, 178]],
    [0.86, 0.78, [228, 224, 208]],
  ];

  for (let y = 0; y < S; y++) {
    const v = y / S;
    for (let x = 0; x < S; x++) {
      const u = x / S;
      const idx = (y * S + x) * 4;

      const tx = Math.floor(u * subTiles);
      const ty = Math.floor(v * subTiles);
      const isAlt = (tx + ty) % 2 === 0;
      const lx = (u * subTiles) % 1.0;
      const ly = (v * subTiles) % 1.0;

      // Diagonal anisotropic grass brush strokes + patch FBM
      const diag = fbmPeriodic((u + v * 0.65) * 1.6, (v - u * 0.65) * 0.85, 8, 3, 21);
      const patch = fbmPeriodic(u, v, 4, 3, 7);
      const seam = smoothstep(0.035, 0.0, Math.min(lx, 1 - lx, ly, 1 - ly));

      // Rich Lush Emerald-Meadow CoC Checker Grass ("초록초록" Alchemist Village, zero white glare)
      let r = isAlt ? lerp(44, 60, patch) : lerp(56, 74, patch);
      let g = isAlt ? lerp(108, 134, patch) : lerp(124, 152, patch);
      let b = isAlt ? lerp(34, 48, patch) : lerp(40, 56, patch);

      r += (diag - 0.5) * 14 - seam * 10;
      g += (diag - 0.5) * 20 - seam * 14;
      b += (diag - 0.5) * 8 - seam * 7;

      for (const [fx, fy, fc] of wildflowers) {
        let dx = Math.abs(u - fx);
        let dy = Math.abs(v - fy);
        if (dx > 0.5) dx = 1 - dx;
        if (dy > 0.5) dy = 1 - dy;
        const d = Math.hypot(dx, dy);
        if (d < 0.008) {
          const w = smoothstep(0.008, 0.002, d) * 0.65;
          r = lerp(r, fc[0], w);
          g = lerp(g, fc[1], w);
          b = lerp(b, fc[2], w);
        }
      }

      setPixel(rgba, idx, r, g, b, 255);
    }
  }
  return { w: S, h: S, rgba };
}

function evalStoneBlock(u, v, cols = 6, rows = 8) {
  const row = Math.floor(v * rows);
  const shift = (row % 2) * 0.5;
  const gx = (u * cols + shift) % cols;
  const gy = (v * rows) % 1.0;
  const cellX = Math.floor(gx);
  const lx = (gx - cellX) - 0.5;
  const ly = gy - 0.5;

  const qx = Math.max(Math.abs(lx) - 0.39, 0);
  const qy = Math.max(Math.abs(ly) - 0.37, 0);
  const dist = Math.hypot(qx, qy) - 0.07;
  const mask = smoothstep(0.028, -0.025, dist);
  const edgeSlope = smoothstep(0.028, -0.10, dist);
  return { cellX, row, lx, ly, mask, edgeSlope };
}

function bakeCocStoneAlbedo() {
  const S = 512;
  const rgba = Buffer.alloc(S * S * 4);
  for (let y = 0; y < S; y++) {
    const v = y / S;
    for (let x = 0; x < S; x++) {
      const u = x / S;
      const idx = (y * S + x) * 4;
      const st = evalStoneBlock(u, v);
      const grain = fbmPeriodic(u, v, 10, 3, 55);
      const crack = smoothstep(0.76, 0.86, fbmPeriodic(u * 1.5, v * 1.5, 12, 2, 137));
      const h = hashPeriodic(st.cellX, st.row, 16, 83);

      // Warm mossy alchemist-village stone tones (non-glaring, blends with lush green)
      const baseR = lerp(102, 122, h) + (grain - 0.5) * 15 - crack * 14;
      const baseG = lerp(100, 118, h) + (grain - 0.5) * 14 - crack * 12;
      const baseB = lerp(90, 106, h) + (grain - 0.5) * 13 - crack * 11;

      const moss = smoothstep(0.55, 0.82, fbmPeriodic(u, v, 6, 3, 193));
      const bevel = clamp((-st.lx * 0.35 - st.ly * 0.65) * 24, -20, 20) * st.mask;
      const r = lerp(lerp(52, 46, moss), baseR + bevel, st.mask);
      const g = lerp(lerp(54, 84, moss), baseG + bevel, st.mask);
      const b = lerp(lerp(48, 42, moss), baseB + bevel * 0.85, st.mask);
      setPixel(rgba, idx, r, g, b, 255);
    }
  }
  return { w: S, h: S, rgba };
}

function bakeCocStoneBump() {
  const S = 256;
  const rgba = Buffer.alloc(S * S * 4);
  for (let y = 0; y < S; y++) {
    const v = y / S;
    for (let x = 0; x < S; x++) {
      const u = x / S;
      const idx = (y * S + x) * 4;
      const st = evalStoneBlock(u, v);
      const grain = fbmPeriodic(u, v, 10, 3, 55);
      const h = clamp(lerp(14, 224, st.edgeSlope) + (grain - 0.5) * 28 * st.mask, 0, 255);
      setPixel(rgba, idx, h, h, h, 255);
    }
  }
  return { w: S, h: S, rgba };
}

function bakeCocWoodPlank() {
  const S = 256;
  const rgba = Buffer.alloc(S * S * 4);
  const planks = 5;
  for (let y = 0; y < S; y++) {
    const v = y / S;
    for (let x = 0; x < S; x++) {
      const u = x / S;
      const idx = (y * S + x) * 4;
      const pIdx = Math.floor(v * planks);
      const pv = (v * planks) % 1.0;
      const seam = smoothstep(0.05, 0.0, Math.min(pv, 1.0 - pv));
      const grain = fbmPeriodic(u * 0.45, v * 5.0, 6, 4, 307 + pIdx * 11);
      const streak = Math.sin((v * 30 + grain * 5.5) * Math.PI) * 0.5 + 0.5;
      const h = hashPeriodic(pIdx, 0, 8, 43);

      // Warm CoC honey-oak planks (#8d5724 ~ #b6793b)
      let r = lerp(144, 186, h) + (grain - 0.5) * 26 + streak * 10;
      let g = lerp(89, 122, h) + (grain - 0.5) * 18 + streak * 7;
      let b = lerp(38, 60, h) + (grain - 0.5) * 12;

      for (const nx of [0.08, 0.92]) {
        for (const ny of [0.25, 0.75]) {
          const d = Math.hypot(u - nx, pv - ny);
          if (d < 0.036) {
            const w = smoothstep(0.036, 0.014, d);
            r = lerp(r, 56, w);
            g = lerp(g, 58, w);
            b = lerp(b, 68, w);
          }
        }
      }

      r = lerp(r, 52, seam * 0.82);
      g = lerp(g, 32, seam * 0.82);
      b = lerp(b, 18, seam * 0.82);
      setPixel(rgba, idx, r, g, b, 255);
    }
  }
  return { w: S, h: S, rgba };
}

function bakeCocWoodBump() {
  const S = 256;
  const rgba = Buffer.alloc(S * S * 4);
  const planks = 5;
  for (let y = 0; y < S; y++) {
    const v = y / S;
    for (let x = 0; x < S; x++) {
      const u = x / S;
      const idx = (y * S + x) * 4;
      const pIdx = Math.floor(v * planks);
      const pv = (v * planks) % 1.0;
      const seam = smoothstep(0.06, 0.0, Math.min(pv, 1.0 - pv));
      const grain = fbmPeriodic(u * 0.45, v * 5.0, 6, 4, 307 + pIdx * 11);
      const h = clamp(lerp(205, 22, seam) + (grain - 0.5) * 42 * (1 - seam), 0, 255);
      setPixel(rgba, idx, h, h, h, 255);
    }
  }
  return { w: S, h: S, rgba };
}

function bakeCocForgedIron() {
  const S = 256;
  const rgba = Buffer.alloc(S * S * 4);
  for (let y = 0; y < S; y++) {
    const v = y / S;
    for (let x = 0; x < S; x++) {
      const u = x / S;
      const idx = (y * S + x) * 4;
      const hammer = fbmPeriodic(u, v, 10, 4, 401);
      const edgeWear = smoothstep(0.08, 0.0, Math.min(u, 1 - u, v, 1 - v));
      const r = lerp(70, 96, hammer) + edgeWear * 28;
      const g = lerp(76, 104, hammer) + edgeWear * 30;
      const b = lerp(92, 122, hammer) + edgeWear * 34;
      setPixel(rgba, idx, r, g, b, 255);
    }
  }
  return { w: S, h: S, rgba };
}

function bakeCocBrushedGold() {
  const S = 256;
  const rgba = Buffer.alloc(S * S * 4);
  for (let y = 0; y < S; y++) {
    const v = y / S;
    for (let x = 0; x < S; x++) {
      const u = x / S;
      const idx = (y * S + x) * 4;
      const brush = fbmPeriodic(u * 0.3, v * 6.0, 8, 3, 509);
      let r = lerp(218, 246, brush);
      let g = lerp(164, 208, brush);
      let b = lerp(58, 104, brush);
      for (const rx of [0.12, 0.50, 0.88]) {
        const d = Math.hypot(u - rx, v - 0.5);
        if (d < 0.045) {
          const w = smoothstep(0.045, 0.018, d);
          r = lerp(r, 255, w * 0.65);
          g = lerp(g, 232, w * 0.65);
          b = lerp(b, 140, w * 0.65);
        }
      }
      setPixel(rgba, idx, r, g, b, 255);
    }
  }
  return { w: S, h: S, rgba };
}

function bakeCocLavaMagma() {
  const S = 256;
  const rgba = Buffer.alloc(S * S * 4);
  for (let y = 0; y < S; y++) {
    const v = y / S;
    for (let x = 0; x < S; x++) {
      const u = x / S;
      const idx = (y * S + x) * 4;
      const n1 = fbmPeriodic(u, v, 5, 4, 613);
      const n2 = fbmPeriodic(u + 0.31, v + 0.17, 7, 3, 641);
      const vein = 1.0 - Math.abs(n1 - n2) * 3.4;
      const heat = clamp(smoothstep(0.32, 0.92, vein), 0, 1);

      // Basalt crust (#2a1818) -> orange magma (#ff5500) -> golden core (#fff098)
      let r = lerp(42, 255, smoothstep(0.0, 0.55, heat));
      let g = lerp(24, 150, smoothstep(0.15, 0.80, heat)) + smoothstep(0.70, 1.0, heat) * 90;
      let b = lerp(24, 30, heat) + smoothstep(0.75, 1.0, heat) * 125;
      setPixel(rgba, idx, r, g, b, 255);
    }
  }
  return { w: S, h: S, rgba };
}

function bakeCocContactAORect() {
  const S = 256;
  const rgba = Buffer.alloc(S * S * 4);
  for (let y = 0; y < S; y++) {
    const py = ((y + 0.5) / S) * 2 - 1;
    for (let x = 0; x < S; x++) {
      const px = ((x + 0.5) / S) * 2 - 1;
      const idx = (y * S + x) * 4;
      const qx = Math.max(Math.abs(px) - 0.58, 0);
      const qy = Math.max(Math.abs(py) - 0.58, 0);
      const d = Math.hypot(qx, qy);
      const alpha = smoothstep(0.42, 0.04, d) * 0.62;
      setPixel(rgba, idx, 14, 22, 18, alpha * 255);
    }
  }
  return { w: S, h: S, rgba };
}

function main() {
  const bundleOnly = process.argv.includes("--bundle-only");
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const specs = [
    { key: "coc_grass", w: 256, h: 256, gen: bakeCocGrass },
    { key: "coc_cobble", w: 256, h: 256, gen: bakeCocCobble },
    { key: "coc_roof_tile", w: 256, h: 256, gen: bakeCocRoofTile },
    { key: "coc_timber", w: 256, h: 256, gen: bakeCocTimber },
    { key: "coc_contact_ao", w: 256, h: 256, gen: bakeCocContactAO },
    { key: "coc_grass_checker", gen: bakeCocGrassChecker },
    { key: "coc_stone_albedo", gen: bakeCocStoneAlbedo },
    { key: "coc_stone_bump", gen: bakeCocStoneBump },
    { key: "coc_wood_plank", gen: bakeCocWoodPlank },
    { key: "coc_wood_bump", gen: bakeCocWoodBump },
    { key: "coc_forged_iron", gen: bakeCocForgedIron },
    { key: "coc_brushed_gold", gen: bakeCocBrushedGold },
    { key: "coc_lava_magma", gen: bakeCocLavaMagma },
    { key: "coc_contact_ao_rect", gen: bakeCocContactAORect },
  ];

  const bundle = {};
  for (const s of specs) {
    const outPng = path.join(OUT_DIR, `${s.key}.png`);
    let png;
    if (bundleOnly && fs.existsSync(outPng)) {
      png = fs.readFileSync(outPng);
      console.log(`[CoC Baker] Bundled existing ${s.key}.png (${(png.length / 1024).toFixed(1)} KB)`);
    } else {
      const res = s.gen();
      const w = res.w || s.w || 256;
      const h = res.h || s.h || 256;
      const rgba = res.rgba || res;
      png = encodePNG(w, h, rgba);
      fs.writeFileSync(outPng, png);
      console.log(`[CoC Baker] Baked ${s.key}.png (${w}x${h}, ${(png.length / 1024).toFixed(1)} KB)`);
    }
    bundle[s.key] = `data:image/png;base64,${png.toString("base64")}`;
  }

  const js = [
    "// Auto-generated by scripts/bake_coc_textures.js (Node.js Offline CoC Atlas Baker)",
    "// Do not hand-edit. Re-run `node scripts/bake_coc_textures.js` to regenerate.",
    "(function () {",
    '  "use strict";',
    `  window.COC_TEXTURES_BUNDLE = ${JSON.stringify(bundle)};`,
    "})();",
    "",
  ].join("\n");
  fs.writeFileSync(BUNDLE_PATH, js, "utf8");
  console.log(`[CoC Baker] Generated bundle ${path.relative(ROOT, BUNDLE_PATH)} (${(Buffer.byteLength(js) / 1024).toFixed(1)} KB)`);
}

main();

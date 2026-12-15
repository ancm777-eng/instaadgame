#!/usr/bin/env node
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");
const { execFileSync } = require("node:child_process");

const ROOT = path.resolve(__dirname, "..");
const DOTENV_PATH = path.join(ROOT, ".env");
const RAW_DIR = "C:/Users/ancm7/.gemini/antigravity/brain/57d5c9c1-d14a-4c95-b500-71b131c7fbb2/scratch/batch2_raw";

const MONSTER_PROMPTS = {
  monster_forest:
    "2D hand-drawn dark-ink-outlined cel-shaded storybook game monster sprite: cute stylish chibi horned woodland deer-sprite warrior wearing a mossy leaf cloak and holding a carved wooden spear, adorable expressive eyes, warm forest green and chestnut brown palette. Front-3/4 view, isolated full body centered on pure solid #FFFFFF white background, NO ground slab, NO floor shadow, NO text, NO UI.",
  boss_forest:
    "2D hand-drawn dark-ink-outlined cel-shaded storybook game boss monster sprite: cute yet majestic chibi ancient mossy forest bear king wearing a blooming antler-branch crown with glowing cyan forest runes, lush moss fur shoulders. Front-3/4 view, isolated full body centered on pure solid #FFFFFF white background, NO ground slab, NO floor shadow, NO text, NO UI.",
  monster_orc:
    "2D hand-drawn dark-ink-outlined cel-shaded storybook game monster sprite: cute stylish chibi emerald-green orc scout shaman wearing a leather bandana, bone necklace, and carrying a carved wooden spirit axe, playful fierce grin. Front-3/4 view, isolated full body centered on pure solid #FFFFFF white background, NO ground slab, NO floor shadow, NO text, NO UI.",
  boss_orc:
    "2D hand-drawn dark-ink-outlined cel-shaded storybook game boss monster sprite: stylish chibi orc warlord chief wearing a horned bronze-iron helmet, fur shoulder cape, holding a glowing amber battle axe, expressive bold grin. Front-3/4 view, isolated full body centered on pure solid #FFFFFF white background, NO ground slab, NO floor shadow, NO text, NO UI.",
  monster_zombie:
    "2D hand-drawn dark-ink-outlined cel-shaded storybook game monster sprite: cute spooky-cute chibi undead skeleton acolyte in a tattered indigo-moss hooded robe with glowing cyan eyes holding a tiny bone lantern. Front-3/4 view, isolated full body centered on pure solid #FFFFFF white background, NO ground slab, NO floor shadow, NO text, NO UI.",
  boss_zombie:
    "2D hand-drawn dark-ink-outlined cel-shaded storybook game boss monster sprite: stylish chibi armored necro-titan skeleton king wearing a jagged cyan-rune iron crown and purple tattered cloak, holding a glowing soul staff. Front-3/4 view, isolated full body centered on pure solid #FFFFFF white background, NO ground slab, NO floor shadow, NO text, NO UI.",
  monster_vampire:
    "2D hand-drawn dark-ink-outlined cel-shaded storybook game monster sprite: cute stylish chibi crimson vampire noble in an elegant high-collar burgundy-black cape with tiny bat wings and cute fangs, confident smirk. Front-3/4 view, isolated full body centered on pure solid #FFFFFF white background, NO ground slab, NO floor shadow, NO text, NO UI.",
  boss_vampire:
    "2D hand-drawn dark-ink-outlined cel-shaded storybook game boss monster sprite: stylish chibi crimson blood lord count wearing an ornate gold-trimmed scarlet velvet cape, glowing ruby amulet, surrounded by tiny shadow bats. Front-3/4 view, isolated full body centered on pure solid #FFFFFF white background, NO ground slab, NO floor shadow, NO text, NO UI.",
  monster_demon:
    "2D hand-drawn dark-ink-outlined cel-shaded storybook game monster sprite: cute stylish chibi abyssal imp mage with curved obsidian horns, purple-crimson wing tips, and a glowing violet flame wand, mischievous grin. Front-3/4 view, isolated full body centered on pure solid #FFFFFF white background, NO ground slab, NO floor shadow, NO text, NO UI.",
  boss_demon:
    "2D hand-drawn dark-ink-outlined cel-shaded storybook game boss monster sprite: stylish chibi grand abyssal demon lord with majestic curved gold-banded horns, obsidian armor with glowing crimson-starlight runes and blazing wings. Front-3/4 view, isolated full body centered on pure solid #FFFFFF white background, NO ground slab, NO floor shadow, NO text, NO UI.",
  monster_forest_1:
    "2D hand-drawn dark-ink-outlined cel-shaded storybook game monster sprite: cute stylish chibi woodland squirrel warrior with a big fluffy chestnut tail, green leaf bandana, acorn cap shield, holding a tiny wooden dagger, bright expressive eyes. Front-3/4 view, isolated full body centered on pure solid #FFFFFF white background, NO ground slab, NO floor shadow, NO text, NO UI.",
  monster_orc_2:
    "2D hand-drawn dark-ink-outlined cel-shaded storybook game monster sprite: cute stylish chibi emerald orc shaman wearing a feathered tribal wooden mask, bone bead necklace, holding a glowing turquoise-crystal totem staff, expressive grin. Front-3/4 view, isolated full body centered on pure solid #FFFFFF white background, NO ground slab, NO floor shadow, NO text, NO UI.",
  monster_zombie_1:
    "2D hand-drawn dark-ink-outlined cel-shaded storybook game monster sprite: spooky-cute chibi mossy graveyard zombie wearing a stitched patchwork tunic, holding a cute mini crooked tombstone shield, glowing pastel green eyes. Front-3/4 view, isolated full body centered on pure solid #FFFFFF white background, NO ground slab, NO floor shadow, NO text, NO UI.",
  monster_vampire_1:
    "2D hand-drawn dark-ink-outlined cel-shaded storybook game monster sprite: cute stylish chibi crimson bat familiar with velvety spread dark-crimson wings, fluffy burgundy neck ruff, big glowing ruby eyes, cute tiny fang smile. Front-3/4 view, isolated full body centered on pure solid #FFFFFF white background, NO ground slab, NO floor shadow, NO text, NO UI.",
  monster_demon_1:
    "2D hand-drawn dark-ink-outlined cel-shaded storybook game monster sprite: cute mischievous chibi abyssal imp with glowing ember horns, curled pointy tail, small bat-like demon wings, holding a fiery golden-ember mini pitchfork. Front-3/4 view, isolated full body centered on pure solid #FFFFFF white background, NO ground slab, NO floor shadow, NO text, NO UI.",
};

const VFX_PROMPTS = {
  elem_circle: {
    size: 512,
    prompt:
      "Top-down 2D magical VFX texture: dazzling glowing cyan, emerald, and warm gold elemental alchemy magic circle with ornate geometric runes, star emblems, and luminous energy rings, centered inside frame with dark margin, isolated on pure solid pitch #000000 black background. No text, no characters.",
  },
  gold_circle: {
    size: 512,
    prompt:
      "Top-down 2D magical VFX texture: radiant golden alchemy transmutation circle with intricate interlocking golden gears, scarlet philosopher gem runes, and brilliant starlight sparkles, centered inside frame with dark margin, isolated on pure solid pitch #000000 black background. No text, no characters.",
  },
  arcane_circle: {
    size: 512,
    prompt:
      "Top-down 2D magical VFX texture: dazzling cosmic violet, cyan, and gold dimensional starlight magic circle with celestial astrolabe rings, constellation sigils, and radiant nebula glow, centered inside frame with dark margin, isolated on pure solid pitch #000000 black background. No text, no characters.",
  },
  star_flare: {
    size: 256,
    prompt:
      "2D magical VFX sprite: brilliant multi-point golden-cyan starlight flare burst with crisp luminous rays and sparkling magic dust centered on pure solid pitch #000000 black background, fading cleanly to black at edges. No text, no characters.",
  },
};

const ROAD_PROMPT =
  "Seamless tileable top-down 2D hand-painted dark-ink-outlined storybook game ground texture of a simple Elven Forest dirt path: warm earthy brown-tan soil path with scattered flat mossy stepping stones and subtle sage-green grassy moss tufts, simple clean pattern that blends smoothly with lush forest grass. Full-bleed edge-to-edge seamless square ground texture with NO white border, NO text, NO characters, NO UI.";

// PNG Encoder / Decoder
const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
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
function paethPredictor(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}
function decodePngRgba(buf) {
  let pos = 8;
  let width = 0, height = 0, bitDepth = 8, colorType = 6, interlace = 0;
  let palette = null, trns = null;
  const idatChunks = [];
  while (pos + 8 <= buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.subarray(pos + 4, pos + 8).toString("ascii");
    const data = buf.subarray(pos + 8, pos + 8 + len);
    pos += 12 + len;
    if (type === "IHDR") {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
      interlace = data[12];
    } else if (type === "PLTE") palette = data;
    else if (type === "tRNS") trns = data;
    else if (type === "IDAT") idatChunks.push(data);
    else if (type === "IEND") break;
  }
  if (interlace !== 0 || (bitDepth !== 8 && bitDepth !== 16)) {
    throw new Error(`Unsupported PNG (${bitDepth}, ${interlace})`);
  }
  const channels = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[colorType];
  const sampleStep = bitDepth === 16 ? 2 : 1;
  const bpp = channels * sampleStep;
  const raw = zlib.inflateSync(Buffer.concat(idatChunks));
  const scanLen = width * bpp;
  const unfilt = Buffer.alloc(width * height * bpp);
  for (let y = 0; y < height; y++) {
    const srcOff = y * (scanLen + 1);
    const filterType = raw[srcOff];
    const dstOff = y * scanLen;
    for (let x = 0; x < scanLen; x++) {
      const val = raw[srcOff + 1 + x];
      const left = x >= bpp ? unfilt[dstOff + x - bpp] : 0;
      const up = y > 0 ? unfilt[(y - 1) * scanLen + x] : 0;
      const upLeft = y > 0 && x >= bpp ? unfilt[(y - 1) * scanLen + x - bpp] : 0;
      let recon = val;
      if (filterType === 1) recon = (val + left) & 0xff;
      else if (filterType === 2) recon = (val + up) & 0xff;
      else if (filterType === 3) recon = (val + ((left + up) >>> 1)) & 0xff;
      else if (filterType === 4) recon = (val + paethPredictor(left, up, upLeft)) & 0xff;
      unfilt[dstOff + x] = recon;
    }
  }
  const rgba = Buffer.alloc(width * height * 4);
  for (let i = 0, n = width * height; i < n; i++) {
    const outIdx = i * 4;
    const s = i * bpp;
    if (colorType === 6) {
      rgba[outIdx] = unfilt[s]; rgba[outIdx + 1] = unfilt[s + sampleStep];
      rgba[outIdx + 2] = unfilt[s + sampleStep * 2]; rgba[outIdx + 3] = unfilt[s + sampleStep * 3];
    } else if (colorType === 2) {
      rgba[outIdx] = unfilt[s]; rgba[outIdx + 1] = unfilt[s + sampleStep];
      rgba[outIdx + 2] = unfilt[s + sampleStep * 2]; rgba[outIdx + 3] = 255;
    } else if (colorType === 0) {
      const g = unfilt[s];
      rgba[outIdx] = g; rgba[outIdx + 1] = g; rgba[outIdx + 2] = g; rgba[outIdx + 3] = 255;
    } else if (colorType === 4) {
      const g = unfilt[s];
      rgba[outIdx] = g; rgba[outIdx + 1] = g; rgba[outIdx + 2] = g; rgba[outIdx + 3] = unfilt[s + sampleStep];
    } else if (colorType === 3) {
      const idx = unfilt[i];
      rgba[outIdx] = palette ? palette[idx * 3] : 0;
      rgba[outIdx + 1] = palette ? palette[idx * 3 + 1] : 0;
      rgba[outIdx + 2] = palette ? palette[idx * 3 + 2] : 0;
      rgba[outIdx + 3] = trns && idx < trns.length ? trns[idx] : 255;
    }
  }
  return { width, height, rgba };
}

function decodeBuffer(rawBuf) {
  if (rawBuf.length >= 8 && rawBuf.subarray(0, 8).toString("hex") === "89504e470d0a1a0a") {
    return decodePngRgba(rawBuf);
  }
  const tmpFile = path.join(RAW_DIR, `_tmp_${Date.now()}_${Math.random().toString(36).slice(2)}.img`);
  fs.writeFileSync(tmpFile, rawBuf);
  try {
    const ps = `
Add-Type -AssemblyName System.Drawing
$bmp = [System.Drawing.Bitmap]::FromFile('${tmpFile.replace(/'/g, "''")}')
$ms = New-Object System.IO.MemoryStream
$bmp.Save($ms, [System.Drawing.Imaging.ImageFormat]::Png)
[Convert]::ToBase64String($ms.ToArray())
$bmp.Dispose()
`;
    const encoded = Buffer.from(ps, "utf16le").toString("base64");
    const b64 = execFileSync("powershell.exe", ["-NoProfile", "-EncodedCommand", encoded], {
      encoding: "utf8",
      maxBuffer: 50 * 1024 * 1024,
    }).trim();
    return decodePngRgba(Buffer.from(b64, "base64"));
  } finally {
    if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
  }
}

function removeWhiteBgBfs(width, height, rgba, tolerance = 32) {
  const out = Buffer.from(rgba);
  const corners = [[0, 0], [width - 1, 0], [0, height - 1], [width - 1, height - 1]];
  let sumR = 0, sumG = 0, sumB = 0;
  for (const [cx, cy] of corners) {
    const idx = (cy * width + cx) * 4;
    sumR += out[idx]; sumG += out[idx + 1]; sumB += out[idx + 2];
  }
  const avgR = Math.round(sumR / 4), avgG = Math.round(sumG / 4), avgB = Math.round(sumB / 4);
  const visited = new Uint8Array(width * height);
  const bgMask = new Uint8Array(width * height);
  const queue = new Int32Array(width * height);
  let head = 0, tail = 0;
  for (let x = 0; x < width; x++) {
    const t = x, b = (height - 1) * width + x;
    if (!visited[t]) { visited[t] = 1; queue[tail++] = t; }
    if (!visited[b]) { visited[b] = 1; queue[tail++] = b; }
  }
  for (let y = 0; y < height; y++) {
    const l = y * width, r = y * width + (width - 1);
    if (!visited[l]) { visited[l] = 1; queue[tail++] = l; }
    if (!visited[r]) { visited[r] = 1; queue[tail++] = r; }
  }
  const maxDist = tolerance * 3;
  while (head < tail) {
    const p = queue[head++];
    const idx = p * 4;
    const dist = Math.abs(out[idx] - avgR) + Math.abs(out[idx + 1] - avgG) + Math.abs(out[idx + 2] - avgB);
    if (out[idx + 3] >= 10 && dist > maxDist) continue;
    out[idx + 3] = 0;
    bgMask[p] = 1;
    const x = p % width, y = (p - x) / width;
    if (x > 0 && !visited[p - 1]) { visited[p - 1] = 1; queue[tail++] = p - 1; }
    if (x + 1 < width && !visited[p + 1]) { visited[p + 1] = 1; queue[tail++] = p + 1; }
    if (y > 0 && !visited[p - width]) { visited[p - width] = 1; queue[tail++] = p - width; }
    if (y + 1 < height && !visited[p + width]) { visited[p + width] = 1; queue[tail++] = p + width; }
  }
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const p = y * width + x;
      if (bgMask[p]) continue;
      if (!(bgMask[p - 1] || bgMask[p + 1] || bgMask[p - width] || bgMask[p + width])) continue;
      const idx = p * 4;
      const r = out[idx], g = out[idx + 1], b = out[idx + 2];
      const lum = (r + g + b) / 3;
      const sat = Math.max(r, g, b) - Math.min(r, g, b);
      if (lum > 185 && sat < 38) {
        const factor = Math.max(0, Math.min(1, (242 - lum) / 57));
        out[idx + 3] = Math.round(out[idx + 3] * factor);
      }
    }
  }
  return out;
}

function fitToSquare(srcW, srcH, srcRgba, size = 512) {
  let minX = srcW, minY = srcH, maxX = -1, maxY = -1;
  for (let y = 0; y < srcH; y++) {
    for (let x = 0; x < srcW; x++) {
      if (srcRgba[(y * srcW + x) * 4 + 3] > 16) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX || maxY < minY) return Buffer.alloc(size * size * 4);
  const cropW = maxX - minX + 1, cropH = maxY - minY + 1;
  const maxBox = Math.round(size * 0.92);
  const scale = Math.min(maxBox / cropW, maxBox / cropH);
  const outW = Math.max(1, Math.round(cropW * scale));
  const outH = Math.max(1, Math.round(cropH * scale));
  const offsetX = Math.floor((size - outW) / 2);
  const offsetY = Math.max(10, size - Math.round(size * 0.04) - outH);
  const dst = Buffer.alloc(size * size * 4);
  const invScale = 1 / scale;
  for (let dy = 0; dy < outH; dy++) {
    const sy = minY + Math.min(cropH - 1, Math.max(0, (dy + 0.5) * invScale - 0.5));
    const y0 = Math.floor(sy), y1 = Math.min(srcH - 1, y0 + 1), fy = sy - y0;
    for (let dx = 0; dx < outW; dx++) {
      const sx = minX + Math.min(cropW - 1, Math.max(0, (dx + 0.5) * invScale - 0.5));
      const x0 = Math.floor(sx), x1 = Math.min(srcW - 1, x0 + 1), fx = sx - x0;
      const i00 = (y0 * srcW + x0) * 4, i10 = (y0 * srcW + x1) * 4;
      const i01 = (y1 * srcW + x0) * 4, i11 = (y1 * srcW + x1) * 4;
      const w00 = (1 - fx) * (1 - fy), w10 = fx * (1 - fy), w01 = (1 - fx) * fy, w11 = fx * fy;
      const a00 = srcRgba[i00 + 3] / 255, a10 = srcRgba[i10 + 3] / 255;
      const a01 = srcRgba[i01 + 3] / 255, a11 = srcRgba[i11 + 3] / 255;
      const outA = a00 * w00 + a10 * w10 + a01 * w01 + a11 * w11;
      const dstIdx = ((offsetY + dy) * size + (offsetX + dx)) * 4;
      if (outA > 0.002) {
        const pr = srcRgba[i00] * a00 * w00 + srcRgba[i10] * a10 * w10 + srcRgba[i01] * a01 * w01 + srcRgba[i11] * a11 * w11;
        const pg = srcRgba[i00 + 1] * a00 * w00 + srcRgba[i10 + 1] * a10 * w10 + srcRgba[i01 + 1] * a01 * w01 + srcRgba[i11 + 1] * a11 * w11;
        const pb = srcRgba[i00 + 2] * a00 * w00 + srcRgba[i10 + 2] * a10 * w10 + srcRgba[i01 + 2] * a01 * w01 + srcRgba[i11 + 2] * a11 * w11;
        dst[dstIdx] = Math.min(255, Math.round(pr / outA));
        dst[dstIdx + 1] = Math.min(255, Math.round(pg / outA));
        dst[dstIdx + 2] = Math.min(255, Math.round(pb / outA));
        dst[dstIdx + 3] = Math.min(255, Math.round(outA * 255));
      }
    }
  }
  return dst;
}

function resizeFullBleed(srcW, srcH, srcRgba, size = 512) {
  const dst = Buffer.alloc(size * size * 4);
  const scaleX = srcW / size, scaleY = srcH / size;
  for (let dy = 0; dy < size; dy++) {
    const sy = Math.min(srcH - 1, Math.max(0, (dy + 0.5) * scaleY - 0.5));
    const y0 = Math.floor(sy), y1 = Math.min(srcH - 1, y0 + 1), fy = sy - y0;
    for (let dx = 0; dx < size; dx++) {
      const sx = Math.min(srcW - 1, Math.max(0, (dx + 0.5) * scaleX - 0.5));
      const x0 = Math.floor(sx), x1 = Math.min(srcW - 1, x0 + 1), fx = sx - x0;
      const i00 = (y0 * srcW + x0) * 4, i10 = (y0 * srcW + x1) * 4;
      const i01 = (y1 * srcW + x0) * 4, i11 = (y1 * srcW + x1) * 4;
      const w00 = (1 - fx) * (1 - fy), w10 = fx * (1 - fy), w01 = (1 - fx) * fy, w11 = fx * fy;
      const dstIdx = (dy * size + dx) * 4;
      dst[dstIdx] = Math.min(255, Math.round(srcRgba[i00] * w00 + srcRgba[i10] * w10 + srcRgba[i01] * w01 + srcRgba[i11] * w11));
      dst[dstIdx + 1] = Math.min(255, Math.round(srcRgba[i00 + 1] * w00 + srcRgba[i10 + 1] * w10 + srcRgba[i01 + 1] * w01 + srcRgba[i11 + 1] * w11));
      dst[dstIdx + 2] = Math.min(255, Math.round(srcRgba[i00 + 2] * w00 + srcRgba[i10 + 2] * w10 + srcRgba[i01 + 2] * w01 + srcRgba[i11 + 2] * w11));
      dst[dstIdx + 3] = 255;
    }
  }
  return dst;
}

function blackBgToLuminousAlpha(size, rgba) {
  const out = Buffer.from(rgba);
  const half = size * 0.5;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const r = out[idx], g = out[idx + 1], b = out[idx + 2];
      const maxC = Math.max(r, g, b);
      // Soft radial vignette so additive textures never show hard square edges
      const nx = (x + 0.5 - half) / half;
      const ny = (y + 0.5 - half) / half;
      const rad = Math.hypot(nx, ny);
      const edgeFade = rad <= 0.82 ? 1.0 : Math.max(0, Math.min(1, (0.99 - rad) / 0.17));
      const lumAlpha = maxC <= 10 ? 0 : Math.min(255, Math.round(((maxC - 10) / 245) * 255));
      out[idx + 3] = Math.round(lumAlpha * edgeFade);
    }
  }
  return out;
}

function readDotEnvKey() {
  if (!fs.existsSync(DOTENV_PATH)) return "";
  for (const raw of fs.readFileSync(DOTENV_PATH, "utf8").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    const k = line.slice(0, eq).trim();
    if (k === "GEMINI_API_KEY" || k === "GOOGLE_API_KEY") {
      return line.slice(eq + 1).trim().replace(/^['"]|['"]$/g, "");
    }
  }
  return "";
}

async function generateImageBuffer(apiKey, prompt) {
  const resp = await fetch("https://generativelanguage.googleapis.com/v1beta/interactions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": apiKey,
      "Api-Revision": "2026-05-20",
    },
    body: JSON.stringify({
      model: "gemini-nano-banana-3",
      input: prompt,
      response_format: { type: "image", aspect_ratio: "1:1" },
    }),
  });
  if (resp.ok) {
    const body = await resp.json();
    let b64 = body?.output_image?.data || "";
    if (!b64 && Array.isArray(body.steps)) {
      for (const step of body.steps) {
        if (step?.type === "model_output" && Array.isArray(step.content)) {
          for (const block of step.content) {
            if (block?.type === "image" && block.data) b64 = block.data;
          }
        }
      }
    }
    if (b64) return Buffer.from(String(b64).replace(/^data:[^;]+;base64,/, "").trim(), "base64");
  }
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-image:generateContent?key=${encodeURIComponent(apiKey)}`;
  const resp2 = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { responseModalities: ["IMAGE"] },
    }),
  });
  if (!resp2.ok) {
    throw new Error(`HTTP ${resp2.status}: ${(await resp2.text()).slice(0, 200)}`);
  }
  const body2 = await resp2.json();
  for (const p of body2?.candidates?.[0]?.content?.parts || []) {
    const d = p?.inlineData?.data || p?.inline_data?.data;
    if (d) return Buffer.from(d, "base64");
  }
  throw new Error("No image data returned");
}

async function main() {
  const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || readDotEnvKey();
  if (!apiKey) throw new Error("Missing GEMINI_API_KEY");
  fs.mkdirSync(RAW_DIR, { recursive: true });

  const tasks = [];
  for (const [id, prompt] of Object.entries(MONSTER_PROMPTS)) {
    tasks.push({ kind: "monster", id, prompt, out: path.join(ROOT, "assets", "characters", `${id}.png`), size: 512 });
  }
  for (const [id, spec] of Object.entries(VFX_PROMPTS)) {
    tasks.push({ kind: "vfx", id, prompt: spec.prompt, out: path.join(ROOT, "assets", "vfx", `${id}.png`), size: spec.size });
  }
  tasks.push({
    kind: "road",
    id: "siege_road_tile",
    prompt: ROAD_PROMPT,
    out: path.join(ROOT, "assets", "environment", "siege_road_tile.png"),
    size: 512,
  });

  const onlyArg = process.argv.find((a) => a.startsWith("--only="));
  const onlyId = onlyArg ? onlyArg.slice("--only=".length) : "";
  const stageMonstersOnly = process.argv.includes("--stage-monsters");
  const STAGE_MONSTER_IDS = new Set([
    "monster_forest_1",
    "monster_orc_2",
    "monster_zombie_1",
    "monster_vampire_1",
    "monster_demon_1",
  ]);
  const filtered = onlyId
    ? tasks.filter((t) => t.id === onlyId)
    : stageMonstersOnly
      ? tasks.filter((t) => STAGE_MONSTER_IDS.has(t.id))
      : tasks;

  const failed = [];
  const CONCURRENCY = 4;
  let cursor = 0;

  async function worker() {
    while (cursor < filtered.length) {
      const t = filtered[cursor++];
      try {
        const rawBuf = await generateImageBuffer(apiKey, t.prompt);
        const img = decodeBuffer(rawBuf);
        let outRgba;
        if (t.kind === "monster") {
          outRgba = fitToSquare(img.width, img.height, removeWhiteBgBfs(img.width, img.height, img.rgba, 32), t.size);
        } else if (t.kind === "vfx") {
          outRgba = blackBgToLuminousAlpha(t.size, resizeFullBleed(img.width, img.height, img.rgba, t.size));
        } else {
          outRgba = resizeFullBleed(img.width, img.height, img.rgba, t.size);
        }
        fs.mkdirSync(path.dirname(t.out), { recursive: true });
        fs.writeFileSync(t.out, encodePNG(t.size, t.size, outRgba));
        console.log(`OK ${t.id} -> ${path.relative(ROOT, t.out)}`);
      } catch (err) {
        console.error(`FAIL ${t.id}: ${err.message}`);
        failed.push(t.id);
      }
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
  console.log(JSON.stringify({ total: tasks.length, failed }));
  if (failed.length > 0) process.exitCode = 1;
}

main();

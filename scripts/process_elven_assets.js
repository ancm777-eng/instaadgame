#!/usr/bin/env node
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");
const { execFileSync } = require("node:child_process");

const ROOT = path.resolve(__dirname, "..");
const TARGET_SIZE = 512;

const ASSET_DEST = {
  sales_stall: "assets/buildings/sales_stall.png",
  gold_kiln: "assets/buildings/gold_kiln.png",
  cauldron_station: "assets/buildings/cauldron_station.png",
  star_gold_mixer: "assets/buildings/star_gold_mixer.png",
  energy_lab: "assets/buildings/energy_lab.png",
  fairy_shrine: "assets/buildings/fairy_shrine.png",
  arch_gate: "assets/buildings/arch_gate.png",
  fairy_tree_1: "assets/environment/fairy_tree_1.png",
  fairy_tree_2: "assets/environment/fairy_tree_2.png",
  fairy_tree_3: "assets/environment/fairy_tree_3.png",
  glow_mushroom_1: "assets/environment/glow_mushroom_1.png",
  glow_mushroom_2: "assets/environment/glow_mushroom_2.png",
  meadow_tile: "assets/environment/meadow_tile.png",
};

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
  if (!Buffer.isBuffer(buf) || buf.length < 33 || buf.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a") {
    throw new Error("Invalid PNG header");
  }
  let pos = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 8;
  let colorType = 6;
  let interlace = 0;
  let palette = null;
  let trns = null;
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
    } else if (type === "PLTE") {
      palette = data;
    } else if (type === "tRNS") {
      trns = data;
    } else if (type === "IDAT") {
      idatChunks.push(data);
    } else if (type === "IEND") {
      break;
    }
  }

  if (interlace !== 0 || (bitDepth !== 8 && bitDepth !== 16)) {
    throw new Error(`Unsupported PNG format (bitDepth=${bitDepth}, interlace=${interlace})`);
  }

  const channelsMap = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };
  const channels = channelsMap[colorType];
  if (!channels) throw new Error(`Unsupported PNG colorType=${colorType}`);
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
      rgba[outIdx] = unfilt[s];
      rgba[outIdx + 1] = unfilt[s + sampleStep];
      rgba[outIdx + 2] = unfilt[s + sampleStep * 2];
      rgba[outIdx + 3] = unfilt[s + sampleStep * 3];
    } else if (colorType === 2) {
      rgba[outIdx] = unfilt[s];
      rgba[outIdx + 1] = unfilt[s + sampleStep];
      rgba[outIdx + 2] = unfilt[s + sampleStep * 2];
      rgba[outIdx + 3] = 255;
    } else if (colorType === 0) {
      const g = unfilt[s];
      rgba[outIdx] = g;
      rgba[outIdx + 1] = g;
      rgba[outIdx + 2] = g;
      rgba[outIdx + 3] = 255;
    } else if (colorType === 4) {
      const g = unfilt[s];
      rgba[outIdx] = g;
      rgba[outIdx + 1] = g;
      rgba[outIdx + 2] = g;
      rgba[outIdx + 3] = unfilt[s + sampleStep];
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

function decodeImageFile(filePath) {
  const rawBuf = fs.readFileSync(filePath);
  if (rawBuf.length >= 8 && rawBuf.subarray(0, 8).toString("hex") === "89504e470d0a1a0a") {
    return decodePngRgba(rawBuf);
  }
  const ps = `
Add-Type -AssemblyName System.Drawing
$bmp = [System.Drawing.Bitmap]::FromFile('${filePath.replace(/'/g, "''")}')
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
}

function removeBackgroundBfs(width, height, rgba, tolerance = 32) {
  const out = Buffer.from(rgba);
  const corners = [
    [0, 0],
    [width - 1, 0],
    [0, height - 1],
    [width - 1, height - 1],
  ];

  let transparentCorners = 0;
  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  for (const [cx, cy] of corners) {
    const idx = (cy * width + cx) * 4;
    if (out[idx + 3] < 24) transparentCorners++;
    sumR += out[idx];
    sumG += out[idx + 1];
    sumB += out[idx + 2];
  }
  if (transparentCorners === 4) return out;

  const avgR = Math.round(sumR / 4);
  const avgG = Math.round(sumG / 4);
  const avgB = Math.round(sumB / 4);
  const visited = new Uint8Array(width * height);
  const bgMask = new Uint8Array(width * height);
  const queue = new Int32Array(width * height);
  let head = 0;
  let tail = 0;

  for (let x = 0; x < width; x++) {
    const pTop = x;
    const pBot = (height - 1) * width + x;
    if (!visited[pTop]) { visited[pTop] = 1; queue[tail++] = pTop; }
    if (!visited[pBot]) { visited[pBot] = 1; queue[tail++] = pBot; }
  }
  for (let y = 0; y < height; y++) {
    const pLeft = y * width;
    const pRight = y * width + (width - 1);
    if (!visited[pLeft]) { visited[pLeft] = 1; queue[tail++] = pLeft; }
    if (!visited[pRight]) { visited[pRight] = 1; queue[tail++] = pRight; }
  }

  const maxDist = tolerance * 3;
  while (head < tail) {
    const p = queue[head++];
    const idx = p * 4;
    if (out[idx + 3] < 10) {
      out[idx + 3] = 0;
      bgMask[p] = 1;
    } else {
      const dist =
        Math.abs(out[idx] - avgR) +
        Math.abs(out[idx + 1] - avgG) +
        Math.abs(out[idx + 2] - avgB);
      if (dist > maxDist) continue;
      out[idx + 3] = 0;
      bgMask[p] = 1;
    }

    const x = p % width;
    const y = (p - x) / width;
    if (x > 0 && !visited[p - 1]) { visited[p - 1] = 1; queue[tail++] = p - 1; }
    if (x + 1 < width && !visited[p + 1]) { visited[p + 1] = 1; queue[tail++] = p + 1; }
    if (y > 0 && !visited[p - width]) { visited[p - width] = 1; queue[tail++] = p - width; }
    if (y + 1 < height && !visited[p + width]) { visited[p + width] = 1; queue[tail++] = p + width; }
  }

  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const p = y * width + x;
      if (bgMask[p]) continue;
      const touchesBg = bgMask[p - 1] || bgMask[p + 1] || bgMask[p - width] || bgMask[p + width];
      if (!touchesBg) continue;
      const idx = p * 4;
      const r = out[idx];
      const g = out[idx + 1];
      const b = out[idx + 2];
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      const lum = (r + g + b) / 3;
      const sat = maxC - minC;
      if (lum > 185 && sat < 38) {
        const factor = Math.max(0, Math.min(1, (242 - lum) / 57));
        out[idx + 3] = Math.round(out[idx + 3] * factor);
      }
    }
  }
  return out;
}

function fitToSquare512(srcW, srcH, srcRgba) {
  let minX = srcW;
  let minY = srcH;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < srcH; y++) {
    for (let x = 0; x < srcW; x++) {
      const a = srcRgba[(y * srcW + x) * 4 + 3];
      if (a > 16) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    return Buffer.alloc(TARGET_SIZE * TARGET_SIZE * 4);
  }

  const cropW = maxX - minX + 1;
  const cropH = maxY - minY + 1;
  const maxBox = 472;
  const scale = Math.min(maxBox / cropW, maxBox / cropH);
  const outW = Math.max(1, Math.round(cropW * scale));
  const outH = Math.max(1, Math.round(cropH * scale));
  const offsetX = Math.floor((TARGET_SIZE - outW) / 2);
  const bottomMargin = 20;
  const offsetY = Math.max(12, TARGET_SIZE - bottomMargin - outH);

  const dst = Buffer.alloc(TARGET_SIZE * TARGET_SIZE * 4);
  const invScale = 1 / scale;

  for (let dy = 0; dy < outH; dy++) {
    const sy = minY + Math.min(cropH - 1, Math.max(0, (dy + 0.5) * invScale - 0.5));
    const y0 = Math.floor(sy);
    const y1 = Math.min(srcH - 1, y0 + 1);
    const fy = sy - y0;

    for (let dx = 0; dx < outW; dx++) {
      const sx = minX + Math.min(cropW - 1, Math.max(0, (dx + 0.5) * invScale - 0.5));
      const x0 = Math.floor(sx);
      const x1 = Math.min(srcW - 1, x0 + 1);
      const fx = sx - x0;

      const i00 = (y0 * srcW + x0) * 4;
      const i10 = (y0 * srcW + x1) * 4;
      const i01 = (y1 * srcW + x0) * 4;
      const i11 = (y1 * srcW + x1) * 4;

      const w00 = (1 - fx) * (1 - fy);
      const w10 = fx * (1 - fy);
      const w01 = (1 - fx) * fy;
      const w11 = fx * fy;

      const a00 = srcRgba[i00 + 3] / 255;
      const a10 = srcRgba[i10 + 3] / 255;
      const a01 = srcRgba[i01 + 3] / 255;
      const a11 = srcRgba[i11 + 3] / 255;

      const outA = a00 * w00 + a10 * w10 + a01 * w01 + a11 * w11;
      const dstIdx = ((offsetY + dy) * TARGET_SIZE + (offsetX + dx)) * 4;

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

function resizeFullBleed512(srcW, srcH, srcRgba) {
  const dst = Buffer.alloc(TARGET_SIZE * TARGET_SIZE * 4);
  const scaleX = srcW / TARGET_SIZE;
  const scaleY = srcH / TARGET_SIZE;

  for (let dy = 0; dy < TARGET_SIZE; dy++) {
    const sy = Math.min(srcH - 1, Math.max(0, (dy + 0.5) * scaleY - 0.5));
    const y0 = Math.floor(sy);
    const y1 = Math.min(srcH - 1, y0 + 1);
    const fy = sy - y0;

    for (let dx = 0; dx < TARGET_SIZE; dx++) {
      const sx = Math.min(srcW - 1, Math.max(0, (dx + 0.5) * scaleX - 0.5));
      const x0 = Math.floor(sx);
      const x1 = Math.min(srcW - 1, x0 + 1);
      const fx = sx - x0;

      const i00 = (y0 * srcW + x0) * 4;
      const i10 = (y0 * srcW + x1) * 4;
      const i01 = (y1 * srcW + x0) * 4;
      const i11 = (y1 * srcW + x1) * 4;

      const w00 = (1 - fx) * (1 - fy);
      const w10 = fx * (1 - fy);
      const w01 = (1 - fx) * fy;
      const w11 = fx * fy;

      const dstIdx = (dy * TARGET_SIZE + dx) * 4;
      dst[dstIdx] = Math.min(255, Math.round(srcRgba[i00] * w00 + srcRgba[i10] * w10 + srcRgba[i01] * w01 + srcRgba[i11] * w11));
      dst[dstIdx + 1] = Math.min(255, Math.round(srcRgba[i00 + 1] * w00 + srcRgba[i10 + 1] * w10 + srcRgba[i01 + 1] * w01 + srcRgba[i11 + 1] * w11));
      dst[dstIdx + 2] = Math.min(255, Math.round(srcRgba[i00 + 2] * w00 + srcRgba[i10 + 2] * w10 + srcRgba[i01 + 2] * w01 + srcRgba[i11 + 2] * w11));
      dst[dstIdx + 3] = 255;
    }
  }
  return dst;
}

function parseArgs(argv) {
  const args = {};
  for (const raw of argv) {
    if (raw.startsWith("--")) {
      const eq = raw.indexOf("=");
      if (eq > 2) args[raw.slice(2, eq)] = raw.slice(eq + 1);
    }
  }
  return args;
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  let processed = 0;

  for (const [id, relOut] of Object.entries(ASSET_DEST)) {
    const srcPath = args[id];
    if (!srcPath) continue;
    if (!fs.existsSync(srcPath)) {
      throw new Error(`Missing source image for ${id}: ${srcPath}`);
    }
    const img = decodeImageFile(srcPath);
    const outRgba = id === "meadow_tile"
      ? resizeFullBleed512(img.width, img.height, img.rgba)
      : fitToSquare512(img.width, img.height, removeBackgroundBfs(img.width, img.height, img.rgba, 32));

    const outPath = path.join(ROOT, relOut);
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, encodePNG(TARGET_SIZE, TARGET_SIZE, outRgba));
    console.log(`Saved 512x512 RGBA: ${relOut}`);
    processed++;
  }

  if (processed === 0) {
    console.log("No --<assetId>=<path> arguments provided.");
  }
}

main();

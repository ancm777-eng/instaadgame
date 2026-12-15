#!/usr/bin/env node
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");
const { execFileSync } = require("node:child_process");

const ROOT = path.resolve(__dirname, "..");
const DOTENV_PATH = path.join(ROOT, ".env");
const STYLE_REF_PATH = "C:/Users/ancm7/.gemini/antigravity/brain/99cbcd9e-4a03-4bed-82db-5ef2f5903c4c/.user_uploaded/media_1797343043390_1d5d4882.jpg";
const OUT_DIR = path.join(ROOT, "assets", "characters");
const SCRATCH_RAW_DIR = "C:/Users/ancm7/.gemini/antigravity/brain/99cbcd9e-4a03-4bed-82db-5ef2f5903c4c/scratch/cute_monsters_raw";

const STYLE_RULES =
  "Match ONLY the adorable cute round plush chibi pastel storybook creature style, clean dark-brown ink outlines, big glossy sparkly eyes, rosy cheeks, and soft cel-shading of the reference image. " +
  "Draw ONE single isolated creature in 3/4 side view facing STRICTLY LEFT (head, nose, and gaze pointing toward the LEFT edge of the canvas). " +
  "Pure transparent background, NO diorama base, NO pedestal, NO floor slab, NO tiles, NO ground shadow, NO text, NO UI, NO border.";

const MONSTER_PROMPTS = {
  // Phase 1: Pure Cute Woodland Animals (NO humanoid body, NO clothes, NO weapons)
  monster_forest_1:
    "Adorable plump round chibi baby woodland squirrel with a huge fluffy pastel chestnut tail, tiny stubby paws, holding a cute glossy golden acorn, rosy cheeks. Pure animal critter, no clothes, no weapons. " + STYLE_RULES,
  monster_forest:
    "Adorable chubby pastel baby woodland fawn deer standing on four tiny hooves, creamy caramel fur with white spots, big glossy eyes, and tiny sakura-pink budding antlers with two little leaves. Pure animal critter, NO humanoid body, NO cloak, NO spear. " + STYLE_RULES,
  monster_forest_3:
    "Cute plump round pastel baby forest hedgehog with soft mint-crystal and berry-tinted spines, cream tummy, rosy cheeks, tiny paws. Pure animal critter, no clothes, no weapons. " + STYLE_RULES,
  boss_forest:
    "Majestic yet super-cute chubby pastel baby woodland bear king with fluffy moss-and-flower ruff, sparkling cyan rune gem on forehead, wearing a tiny golden sprout-and-crystal crown. Pure animal critter, no clothes. " + STYLE_RULES,

  // Phase 2: Cute Chibi Pastel Orc Critters
  monster_orc:
    "Adorable plump round pastel mint-green baby orc monster critter with big sparkly eyes, tiny cute rounded tusks, wearing a little leaf headband and holding a tiny smooth wooden toy club. " + STYLE_RULES,
  monster_orc_2:
    "Cute chubby pastel-emerald baby orc shaman critter wearing a colorful miniature feather charm hat and holding a glowing pastel turquoise crystal rattle staff, rosy cheeks. " + STYLE_RULES,
  monster_orc_3:
    "Adorable plump round pastel-peach and moss-green baby war-boar critter with tiny curly ivory tusks, fluffy caramel mane, cute snout, four little hooves. " + STYLE_RULES,
  boss_orc:
    "Grand chubby chibi pastel-emerald baby orc warlord king with shiny miniature horned golden helmet, fluffy cream fur collar, and chunky glowing amber-crystal hammer, cheerful bold expression. " + STYLE_RULES,

  // Phase 3: Spooky-Cute Chibi Pastel Undead Critters
  monster_zombie_1:
    "Spooky-cute plump round pastel-mint and lavender baby zombie critter neatly wrapped in cozy cream bandages with big glossy pastel-green eyes and a tiny white daisy sprouting on top of its head. " + STYLE_RULES,
  monster_zombie:
    "Spooky-cute round marshmallow mini skeleton-ghost critter wearing an oversized pastel indigo-lavender witch hood and holding a tiny glowing cyan star-lantern. " + STYLE_RULES,
  monster_zombie_3:
    "Adorable plump pastel ghostly pumpkin puppy floating with a wispy lavender spirit tail, wearing a cute carved pastel-orange jack-o-lantern beret, big sparkly eyes. " + STYLE_RULES,
  boss_zombie:
    "Spooky-cute chubby pastel-violet skeletal king critter wearing a sparkling icy-cyan crystal crown, puffy royal purple cape, and surrounded by two tiny floating pastel blue soul-wisps. " + STYLE_RULES,

  // Phase 4: Cute Pastel Gothic Vampire Critters
  monster_vampire_1:
    "Adorable round plush pastel-plum and berry-crimson baby bat critter with soft velvety spread wings, fluffy pink neck ruff, big glossy ruby eyes, and one tiny cute fang. " + STYLE_RULES,
  monster_vampire:
    "Cute plump marshmallow-chibi vampire kitten noble with tiny bat-wing ears, wearing a ruffled burgundy velvet cape with a pink rose bow, big sparkly crimson eyes and tiny fang. " + STYLE_RULES,
  monster_vampire_3:
    "Adorable plump pastel-silver and crimson baby gothic wolf pup with fluffy rose-decorated mane and a shiny heart ruby collar gem, four cute paws. " + STYLE_RULES,
  boss_vampire:
    "Regal plump chibi scarlet-and-gold vampire cat-bat sovereign wearing a miniature ruby crown, rose-petal royal cloak, and accompanied by two tiny heart-winged mini bats. " + STYLE_RULES,

  // Phase 5: Cute Pastel Starlight-Abyssal Demon Critters
  monster_demon_1:
    "Adorable round pastel-magenta and peach baby imp critter with tiny glowing amber-gold horns, stubby bat wings, and a curled heart-tipped tail, playful smile. " + STYLE_RULES,
  monster_demon:
    "Cute plump chibi lilac-and-obsidian baby demon fox-cat mage wearing a starry golden horn-tiara with tiny glowing violet-pink starlight wisps floating beside it. " + STYLE_RULES,
  monster_demon_3:
    "Chubby adorable pastel-coral and obsidian baby crystal dragon with sparkling fiery crystal back scales, stubby wings, soft golden belly, and big starry eyes. " + STYLE_RULES,
  boss_demon:
    "Grand chubby chibi celestial-abyssal dragon-demon king with curved gold-banded pastel crystal horns, starry violet-crimson wings, and a glowing rainbow star-gem on its chest. " + STYLE_RULES,
};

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
  fs.mkdirSync(SCRATCH_RAW_DIR, { recursive: true });
  const tmpFile = path.join(SCRATCH_RAW_DIR, `_tmp_${Date.now()}_${Math.random().toString(36).slice(2)}.img`);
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

function hasTransparentCorners(width, height, rgba) {
  const corners = [[0, 0], [width - 1, 0], [0, height - 1], [width - 1, height - 1]];
  let transparentCount = 0;
  for (const [cx, cy] of corners) {
    if (rgba[(cy * width + cx) * 4 + 3] < 20) transparentCount++;
  }
  return transparentCount >= 3;
}

function cleanSparseAlpha(width, height, rgba) {
  const out = Buffer.from(rgba);
  for (let i = 0; i < width * height; i++) {
    const a = out[i * 4 + 3];
    if (a < 16) out[i * 4 + 3] = 0;
  }
  return out;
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
  const maxBox = Math.round(size * 0.90);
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

function flipHorizontalPng(filePath) {
  const buf = fs.readFileSync(filePath);
  const { width, height, rgba } = decodePngRgba(buf);
  const out = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const src = (y * width + (width - 1 - x)) * 4;
      const dst = (y * width + x) * 4;
      out[dst] = rgba[src];
      out[dst + 1] = rgba[src + 1];
      out[dst + 2] = rgba[src + 2];
      out[dst + 3] = rgba[src + 3];
    }
  }
  fs.writeFileSync(filePath, encodePNG(width, height, out));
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

async function generateCuteMonsterBuffer(apiKey, refB64, prompt) {
  const inputPayload = refB64
    ? [
        { type: "image", mime_type: "image/jpeg", data: refB64 },
        { type: "text", text: prompt },
      ]
    : prompt;

  const resp = await fetch("https://generativelanguage.googleapis.com/v1beta/interactions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": apiKey,
      "Api-Revision": "2026-05-20",
    },
    body: JSON.stringify({
      model: "gemini-nano-banana-3",
      input: inputPayload,
      response_modalities: ["image"],
      generation_config: { thinking_level: "medium" },
      response_format: {
        type: "image",
        background: "transparent",
        mime_type: "image/png",
        aspect_ratio: "1:1",
        image_size: "1K",
      },
    }),
  });

  if (!resp.ok) {
    const errTxt = await resp.text();
    throw new Error(`HTTP ${resp.status}: ${errTxt.slice(0, 300)}`);
  }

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
  if (!b64) throw new Error("No image data returned from Nano Banana 3");
  return Buffer.from(String(b64).replace(/^data:[^;]+;base64,/, "").trim(), "base64");
}

async function main() {
  const flipArg = process.argv.find((a) => a.startsWith("--flip="));
  if (flipArg) {
    const ids = flipArg.slice("--flip=".length).split(",").map((s) => s.trim()).filter(Boolean);
    for (const id of ids) {
      const fp = path.join(OUT_DIR, `${id}.png`);
      if (!fs.existsSync(fp)) throw new Error(`Missing file: ${fp}`);
      flipHorizontalPng(fp);
      console.log(`FLIPPED ${id} -> ${path.relative(ROOT, fp)}`);
    }
    return;
  }

  const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || readDotEnvKey();
  if (!apiKey) throw new Error("Missing GEMINI_API_KEY");
  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.mkdirSync(SCRATCH_RAW_DIR, { recursive: true });

  const refB64 = fs.existsSync(STYLE_REF_PATH) ? fs.readFileSync(STYLE_REF_PATH).toString("base64") : "";
  if (!refB64) throw new Error(`Style reference not found: ${STYLE_REF_PATH}`);

  const onlyArg = process.argv.find((a) => a.startsWith("--only="));
  const onlySet = onlyArg
    ? new Set(onlyArg.slice("--only=".length).split(",").map((s) => s.trim()).filter(Boolean))
    : null;

  const entries = Object.entries(MONSTER_PROMPTS).filter(([id]) => !onlySet || onlySet.has(id));
  const failed = [];
  const CONCURRENCY = 4;
  let cursor = 0;

  async function worker() {
    while (cursor < entries.length) {
      const [id, prompt] = entries[cursor++];
      try {
        const rawBuf = await generateCuteMonsterBuffer(apiKey, refB64, prompt);
        const img = decodeBuffer(rawBuf);
        const cleaned = hasTransparentCorners(img.width, img.height, img.rgba)
          ? cleanSparseAlpha(img.width, img.height, img.rgba)
          : removeWhiteBgBfs(img.width, img.height, img.rgba, 30);
        const outRgba = fitToSquare(img.width, img.height, cleaned, 512);
        const outPath = path.join(OUT_DIR, `${id}.png`);
        fs.writeFileSync(outPath, encodePNG(512, 512, outRgba));
        console.log(`OK ${id} (${img.width}x${img.height} -> 512x512)`);
      } catch (err) {
        console.error(`FAIL ${id}: ${err.message}`);
        failed.push({ id, error: err.message });
      }
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
  console.log(JSON.stringify({ generated: entries.length - failed.length, total: entries.length, failed }));
  if (failed.length > 0) process.exitCode = 1;
}

main();

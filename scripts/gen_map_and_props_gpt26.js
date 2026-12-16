#!/usr/bin/env node
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const {
  decodeAnyImageRgba,
  floodFillRemoveBg,
  encodePNG,
} = require("./gen_ai_sprites.js");

const ROOT = path.resolve(__dirname, "..");
const TARGET_SIZE = 512;

const TILE_STYLE =
  "Top-down 90-degree orthographic flat seamless game ground texture filling the entire square frame edge-to-edge, " +
  "charming cozy storybook fairy-tale RPG aesthetic, soft warm pastel-tinted painterly brushstrokes, calm low-contrast surface so buildings and characters stand out cleanly, " +
  "NO cast shadows, NO perspective tilt, NO border, NO text, NO characters.";

const PROP_STYLE =
  "Charming, simple, uncluttered 2D storybook fairy-tale RPG village structure/prop sprite in a cozy isometric 3/4 front view, " +
  "clean rounded silhouettes, soft warm pastel palette with gentle sunlit highlights and crisp clean outlines, minimal clutter, " +
  "completely isolated on a flat pure solid snow-white (#FFFFFF) background with generous white margin around all edges. " +
  "NO ground grass patch, NO cast shadow, NO text, NO characters.";

const SPECS = [
  // 3 Seamless Map Ground Tiles
  {
    id: "meadow_tile",
    kind: "tiles",
    tileable: true,
    out: "assets/environment/meadow_tile.png",
    prompt: `${TILE_STYLE} Texture: Sunlit fairy-tale meadow grass ('햇살 초원 잔디'), soft painterly sage-green and spring-meadow grass blades with tiny sparse cream-white daisies and soft clover tufts, uniform gentle lighting across the entire tile.`,
  },
  {
    id: "siege_road_tile",
    kind: "tiles",
    tileable: true,
    out: "assets/environment/siege_road_tile.png",
    prompt: `${TILE_STYLE} Texture: Cozy fairy-tale village cobblestone & sandy path ('동화 숲길 타일'), smooth rounded cream-beige and warm honey-tan stepping stones nestled in soft golden-ochre dirt with tiny hints of pastel sage moss between stones, uniform flat top-down lighting.`,
  },
  {
    id: "timber_plank_tile",
    kind: "tiles",
    tileable: true,
    out: "assets/environment/timber_plank_tile.png",
    prompt: `${TILE_STYLE} Texture: Cozy fairy-tale workshop wooden plank deck ('공방 목재 판자 타일'), warm honey-oak horizontal timber planks with soft rounded grain lines and subtle tiny brass corner rivets, warm sunlit storybook wood tone.`,
  },

  // 10 Non-Building Structures & Environment Props
  {
    id: "arch_gate",
    kind: "props",
    tileable: false,
    out: "assets/buildings/arch_gate.png",
    prompt: `${PROP_STYLE} Structure: Simple charming fairy-tale Village Archway Gate ('동쪽 수호 아치 관문') with rounded ivory-cream stone pillars, warm honey-timber arch beam, cute terracotta-and-gold crest roof, gentle green ivy vines, and a glowing sky-blue rune keystone at the top center.`,
  },
  {
    id: "fence_segment",
    kind: "props",
    tileable: false,
    out: "assets/buildings/fence_segment.png",
    prompt: `${PROP_STYLE} Structure: Simple cute fairy-tale low Village Fence Segment ('통나무 석재 울타리') made of two short rounded honey-wood posts with cream-stone bases, smooth horizontal timber rails, and one tiny blooming green-and-pink vine leaf.`,
  },
  {
    id: "gem_pedestal",
    kind: "props",
    tileable: false,
    out: "assets/buildings/gem_pedestal.png",
    prompt: `${PROP_STYLE} Structure: Simple adorable fairy-tale Coin & Gem Pedestal ('돈 받는 곳 받침대'), a stout rounded ivory marble pillar trimmed with warm gold bands and topped with a plump sky-blue velvet cushion.`,
  },
  {
    id: "crystal_node",
    kind: "props",
    tileable: false,
    out: "assets/environment/crystal_node.png",
    prompt: `${PROP_STYLE} Resource Node: Simple fairy-tale Ore Crystal Boulder ('광석 채집 노드'), a smooth rounded warm-grey mossy stone sprouted with four clean faceted sparkling sapphire and sky-blue mineral crystals.`,
  },
  {
    id: "stardust_node",
    kind: "props",
    tileable: false,
    out: "assets/environment/stardust_node.png",
    prompt: `${PROP_STYLE} Resource Node: Simple fairy-tale Stardust Blossom Tuft ('별가루 채집 노드'), a neat rounded cluster of soft mint-green leaves cradling glowing pastel-lavender crystals and sparkling golden star-shaped stardust blossoms.`,
  },
  {
    id: "fairy_tree_1",
    kind: "props",
    tileable: false,
    out: "assets/environment/fairy_tree_1.png",
    prompt: `${PROP_STYLE} Tree: Simple fairy-tale Cherry Blossom Tree ('요정 벚꽃 나무') with a smooth curved warm-brown trunk and fluffy rounded cloud-like pastel-pink sakura blossom canopy puffs with tiny floating petals.`,
  },
  {
    id: "fairy_tree_2",
    kind: "props",
    tileable: false,
    out: "assets/environment/fairy_tree_2.png",
    prompt: `${PROP_STYLE} Tree: Simple fairy-tale Sunlit Emerald Oak Tree ('요정 에메랄드 나무') with a sturdy smooth warm-brown trunk and plump rounded cloud-like spring-green and sunlit-mint leaf canopy puffs dotted with tiny cream flowers.`,
  },
  {
    id: "fairy_tree_3",
    kind: "props",
    tileable: false,
    out: "assets/environment/fairy_tree_3.png",
    prompt: `${PROP_STYLE} Tree: Simple fairy-tale Lantern Pine Tree ('요정 등불 소나무') with rounded layered teal-emerald evergreen tiers and two tiny warm glowing golden fairy lanterns hanging gently from its lower boughs.`,
  },
  {
    id: "glow_mushroom_1",
    kind: "props",
    tileable: false,
    out: "assets/environment/glow_mushroom_1.png",
    prompt: `${PROP_STYLE} Prop: Simple cute fairy-tale Mint Glow Mushroom cluster ('발광 버섯 민트'), two plump storybook toadstools with smooth cream stems and rounded pastel-mint caps dotted with glowing aqua spots.`,
  },
  {
    id: "glow_mushroom_2",
    kind: "props",
    tileable: false,
    out: "assets/environment/glow_mushroom_2.png",
    prompt: `${PROP_STYLE} Prop: Simple cute fairy-tale Rose-Pink Glow Mushroom cluster ('발광 버섯 분홍'), two plump storybook toadstools with smooth cream stems and rounded pastel-pink caps dotted with warm glowing cream-gold spots.`,
  },
];

function resizeFullBleedSeamless512(srcW, srcH, srcRgba) {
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

  // Toroidal border cross-fade (32px) so Three.js RepeatWrapping tiles seamlessly
  const src = Buffer.from(dst);
  const blend = 32;
  const half = TARGET_SIZE >> 1;
  for (let y = 0; y < TARGET_SIZE; y++) {
    const dyEdge = Math.min(y, TARGET_SIZE - 1 - y);
    for (let x = 0; x < TARGET_SIZE; x++) {
      const dxEdge = Math.min(x, TARGET_SIZE - 1 - x);
      const edgeDist = Math.min(dxEdge, dyEdge);
      if (edgeDist >= blend) continue;
      const t = edgeDist / blend;
      const m = t * t * (3 - 2 * t);
      const sx = (x + half) % TARGET_SIZE;
      const sy = (y + half) % TARGET_SIZE;
      const idx = (y * TARGET_SIZE + x) * 4;
      const sIdx = (sy * TARGET_SIZE + sx) * 4;
      dst[idx] = Math.round(src[idx] * m + src[sIdx] * (1 - m));
      dst[idx + 1] = Math.round(src[idx + 1] * m + src[sIdx + 1] * (1 - m));
      dst[idx + 2] = Math.round(src[idx + 2] * m + src[sIdx + 2] * (1 - m));
      dst[idx + 3] = 255;
    }
  }
  return dst;
}

function cleanWhiteEdgesAndFit512(srcW, srcH, srcRgba) {
  const noBg = floodFillRemoveBg(srcW, srcH, srcRgba, 42);
  const out = Buffer.from(noBg);
  for (let y = 1; y < srcH - 1; y++) {
    for (let x = 1; x < srcW - 1; x++) {
      const idx = (y * srcW + x) * 4;
      if (out[idx + 3] === 0) continue;
      const up = noBg[((y - 1) * srcW + x) * 4 + 3];
      const dn = noBg[((y + 1) * srcW + x) * 4 + 3];
      const lf = noBg[(y * srcW + (x - 1)) * 4 + 3];
      const rt = noBg[(y * srcW + (x + 1)) * 4 + 3];
      if (up === 0 || dn === 0 || lf === 0 || rt === 0) {
        const lum = (out[idx] + out[idx + 1] + out[idx + 2]) / 3;
        if (lum > 200) {
          const factor = Math.max(0, Math.min(1, (245 - lum) / 55));
          out[idx + 3] = Math.round(out[idx + 3] * factor);
        }
      }
    }
  }

  let minX = srcW;
  let minY = srcH;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < srcH; y++) {
    for (let x = 0; x < srcW; x++) {
      if (out[(y * srcW + x) * 4 + 3] > 16) {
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
  const offsetY = Math.max(12, TARGET_SIZE - 20 - outH);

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

      const a00 = out[i00 + 3] / 255;
      const a10 = out[i10 + 3] / 255;
      const a01 = out[i01 + 3] / 255;
      const a11 = out[i11 + 3] / 255;

      const outA = a00 * w00 + a10 * w10 + a01 * w01 + a11 * w11;
      const dstIdx = ((offsetY + dy) * TARGET_SIZE + (offsetX + dx)) * 4;
      if (outA > 0.002) {
        const pr = out[i00] * a00 * w00 + out[i10] * a10 * w10 + out[i01] * a01 * w01 + out[i11] * a11 * w11;
        const pg = out[i00 + 1] * a00 * w00 + out[i10 + 1] * a10 * w10 + out[i01 + 1] * a01 * w01 + out[i11 + 1] * a11 * w11;
        const pb = out[i00 + 2] * a00 * w00 + out[i10 + 2] * a10 * w10 + out[i01 + 2] * a01 * w01 + out[i11 + 2] * a11 * w11;
        dst[dstIdx] = Math.min(255, Math.round(pr / outA));
        dst[dstIdx + 1] = Math.min(255, Math.round(pg / outA));
        dst[dstIdx + 2] = Math.min(255, Math.round(pb / outA));
        dst[dstIdx + 3] = Math.min(255, Math.round(outA * 255));
      }
    }
  }
  return dst;
}

async function generateOne(apiKey, model, spec, attempt = 1) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 180_000);
  try {
    const resp = await fetch("https://api.openai.com/v1/images/generations", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        prompt: spec.prompt,
        n: 1,
        size: "1024x1024",
        quality: "high",
        output_format: "png",
      }),
      signal: controller.signal,
    });
    if (!resp.ok) {
      const errTxt = await resp.text();
      if ((resp.status === 429 || resp.status >= 500) && attempt < 3) {
        await new Promise((r) => setTimeout(r, 2500 * attempt));
        return generateOne(apiKey, model, spec, attempt + 1);
      }
      throw new Error(`HTTP ${resp.status} for ${spec.id}: ${errTxt.slice(0, 400)}`);
    }
    const body = await resp.json();
    const b64 = body?.data?.[0]?.b64_json;
    if (!b64) {
      throw new Error(`No b64_json returned for ${spec.id}: ${JSON.stringify(body).slice(0, 300)}`);
    }
    const rawBuf = Buffer.from(b64, "base64");
    const decoded = decodeAnyImageRgba(rawBuf);
    const outRgba = spec.tileable
      ? resizeFullBleedSeamless512(decoded.width, decoded.height, decoded.rgba)
      : cleanWhiteEdgesAndFit512(decoded.width, decoded.height, decoded.rgba);
    const pngBuf = encodePNG(TARGET_SIZE, TARGET_SIZE, outRgba);

    const outPath = path.join(ROOT, spec.out);
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, pngBuf);
    console.log(`OK ${spec.id} -> ${spec.out} (${pngBuf.length} bytes)`);
  } finally {
    clearTimeout(timer);
  }
}

async function main() {
  const apiKey = (process.env.OPENAI_API_KEY || "").trim();
  if (!apiKey) throw new Error("Missing OPENAI_API_KEY environment variable.");
  const model = (process.env.OPENAI_IMAGE_MODEL || "gpt-image-2.6-sunburst").trim();

  const onlyArg = process.argv.find((a) => a.startsWith("--only="));
  const idsArg = process.argv.find((a) => a.startsWith("--ids="));
  let targets = SPECS;
  if (onlyArg) {
    const kind = onlyArg.slice("--only=".length).trim();
    targets = targets.filter((s) => s.kind === kind);
  }
  if (idsArg) {
    const set = new Set(idsArg.slice("--ids=".length).split(",").map((x) => x.trim()).filter(Boolean));
    targets = targets.filter((s) => set.has(s.id));
  }
  if (targets.length === 0) throw new Error("No matching targets.");

  console.log(`Generating ${targets.length} map/prop sprites with model=${model}...`);
  const CONCURRENCY = 4;
  for (let i = 0; i < targets.length; i += CONCURRENCY) {
    const batch = targets.slice(i, i + CONCURRENCY);
    await Promise.all(batch.map((spec) => generateOne(apiKey, model, spec)));
  }
}

main().catch((err) => {
  console.error("ERROR:", err.message || err);
  process.exit(1);
});

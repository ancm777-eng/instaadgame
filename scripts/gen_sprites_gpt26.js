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

const MONSTER_STYLE =
  "Cute high-craft 2D chibi fantasy RPG monster game sprite, crisp dark-brown/inked storybook outlines, vibrant painterly cel-shading, dynamic lively silhouette, " +
  "full-body centered front-3/4 view facing slightly left, completely isolated on a flat pure solid snow-white (#FFFFFF) background with generous white margin around all edges. " +
  "NO cast shadow on the floor, NO ground circle, NO background scenery, NO text, NO border, NO props detached from the character.";

const BUILDING_STYLE =
  "Charming, simple, uncluttered 2D storybook fairy-tale RPG village building sprite in a cozy isometric 3/4 front view, " +
  "clean rounded silhouettes, soft warm pastel palette with gentle sunlit highlights and crisp clean outlines, minimal clutter so every shape reads clearly at small game size, " +
  "completely isolated on a flat pure solid snow-white (#FFFFFF) background with generous white margin around all edges. " +
  "NO ground grass patch, NO cast shadow, NO text, NO characters, NO floating UI.";

const SPECS = [
  // 20 Monsters (diverse colors, accessories, silhouettes across 5 Phases)
  {
    id: "monster_forest_1",
    kind: "monsters",
    out: "assets/characters/monster_forest_1.png",
    prompt: `${MONSTER_STYLE} Character: Tiny playful Forest Squirrel scout ('숲 다람쥐') with bright chestnut-orange and warm cream fur, an oversized fluffy curled tail, a fresh emerald-green leaf scarf around its neck, rosy cheeks, and clutching a shiny golden acorn.`,
  },
  {
    id: "monster_forest",
    kind: "monsters",
    out: "assets/characters/monster_forest.png",
    prompt: `${MONSTER_STYLE} Character: Gentle pastel fawn-gold Baby Flower Deer ('아기 꽃사슴') with creamy white spots on its back, sparkling sapphire eyes, tiny translucent sky-blue crystal antlers, and a colorful cherry-blossom pink and mint flower wreath around its neck and antlers.`,
  },
  {
    id: "monster_forest_3",
    kind: "monsters",
    out: "assets/characters/monster_forest_3.png",
    prompt: `${MONSTER_STYLE} Character: Plump chunky Acorn Hedgehog bruiser ('도토리 고슴도치') with mossy-teal and rich walnut spines, warm amber belly, cute stubby paws, wearing a giant carved wooden acorn-cap helmet with a bright autumn leaf crest.`,
  },
  {
    id: "boss_forest",
    kind: "monsters",
    out: "assets/characters/boss_forest.png",
    prompt: `${MONSTER_STYLE} Boss Character: Colossal majestic Ancient Forest Bear King ('고대 숲의 곰왕') with rich mahogany fur, emerald moss shoulder pads, glowing golden tree-branch antlers blooming with tiny white flowers, a carved wooden royal crown, a flowering vine cape, and holding a glowing mossy totem staff.`,
  },
  {
    id: "monster_orc",
    kind: "monsters",
    out: "assets/characters/monster_orc.png",
    prompt: `${MONSTER_STYLE} Character: Nimble Little Orc Scout ('꼬마 오크 정찰병') with bright lime-green skin, cute tiny upward tusks, oversized brass aviator goggles pushed onto its forehead, a vivid crimson bandana, leather vest, and holding a wooden slingshot.`,
  },
  {
    id: "monster_orc_2",
    kind: "monsters",
    out: "assets/characters/monster_orc_2.png",
    prompt: `${MONSTER_STYLE} Character: Mystical Little Orc Shaman ('꼬마 오크 주술사') with turquoise-olive skin, wearing a colorful feathered tribal wooden mask tilted on its head, a deep indigo-purple hooded cloak with gold trim, and carrying a crooked staff dangling a glowing amber spirit lantern.`,
  },
  {
    id: "monster_orc_3",
    kind: "monsters",
    out: "assets/characters/monster_orc_3.png",
    prompt: `${MONSTER_STYLE} Character: Wide sturdy Little Orc Charger ('꼬마 오크 돌격병') with deep jade-green muscular chibi build, chunky spiked bronze pauldrons, a horned iron warrior helmet, and hefting a massive studded stone-and-iron warhammer.`,
  },
  {
    id: "boss_orc",
    kind: "monsters",
    out: "assets/characters/boss_orc.png",
    prompt: `${MONSTER_STYLE} Boss Character: Towering fearsome yet stylized Great Orc Warchief King ('대족장 오크 킹') with dark emerald skin, a gilded mammoth-tusk crown, fiery orange wolf-fur shoulder mantle, scarred belt of war medals, and wielding a colossal twin-bladed golden battleaxe.`,
  },
  {
    id: "monster_zombie_1",
    kind: "monsters",
    out: "assets/characters/monster_zombie_1.png",
    prompt: `${MONSTER_STYLE} Character: Cute bouncy Bandaged Baby Zombie ('붕대 아기 좀비') with soft mint-lavender skin, wrapped in trailing warm-ivory mummy bandages, bright glowing amber eyes, and a glowing turquoise paper talisman fluttering from its forehead.`,
  },
  {
    id: "monster_zombie",
    kind: "monsters",
    out: "assets/characters/monster_zombie.png",
    prompt: `${MONSTER_STYLE} Character: Mischievous Little Skeleton Lantern Mage ('해골 랜턴 꼬마') made of clean ivory chibi bones wearing a tattered royal-cobalt wizard hood and scarf, holding a crooked dark-wood staff with a blazing neon-cyan soul lantern.`,
  },
  {
    id: "monster_zombie_3",
    kind: "monsters",
    out: "assets/characters/monster_zombie_3.png",
    prompt: `${MONSTER_STYLE} Character: Spooky-cute Pumpkin Ghost ('호박 유령 꼬마') with a vibrant tangerine jack-o'-lantern head glowing lime-green inside its carved grin, wearing a crooked plum witch hat with a gold buckle, and a swirling amethyst-violet ghostly cape tail.`,
  },
  {
    id: "boss_zombie",
    kind: "monsters",
    out: "assets/characters/boss_zombie.png",
    prompt: `${MONSTER_STYLE} Boss Character: Towering Necro Titan ('네크로 타이탄') clad in heavy obsidian-and-bone plate armor wrapped in glowing spectral emerald soul-fire chains, floating violet rune crown above a horned skull helm, wielding a monumental crescent soul-flame scythe.`,
  },
  {
    id: "monster_vampire_1",
    kind: "monsters",
    out: "assets/characters/monster_vampire_1.png",
    prompt: `${MONSTER_STYLE} Character: Adorable Blood Baby Bat ('핏빛 아기 박쥐') with velvety plum-violet body and wide ruby-crimson scalloped wings spread out, big golden eyes, tiny white fangs, pointy ears, and a neat crimson velvet bow tie.`,
  },
  {
    id: "monster_vampire",
    kind: "monsters",
    out: "assets/characters/monster_vampire.png",
    prompt: `${MONSTER_STYLE} Character: Dainty Little Vampire Noble ('꼬마 뱀파이어 귀족') with porcelain skin, sleek silver hair, ruby eyes, dressed in a wine-red and gold-embroidered velvet tailcoat with a dramatic high collar, holding a floating crimson crystal goblet.`,
  },
  {
    id: "monster_vampire_3",
    kind: "monsters",
    out: "assets/characters/monster_vampire_3.png",
    prompt: `${MONSTER_STYLE} Character: Sleek Rose Vampire Knight ('장미 뱀파이어 기사') in gleaming silver-and-burgundy gothic plate armor, wearing a plumed visored knight helm and flowing thorny crimson rose-vine cape, wielding a glowing scarlet rapier and rose-crested kite shield.`,
  },
  {
    id: "boss_vampire",
    kind: "monsters",
    out: "assets/characters/boss_vampire.png",
    prompt: `${MONSTER_STYLE} Boss Character: Regal True Ancestor Blood Lord ('진조 블러드 로드') with colossal feathered crimson-and-black bat wings, ornate golden crescent moon crown, billowing midnight-crimson velvet mantle, glowing ruby runes, and floating blood-crystal orbs.`,
  },
  {
    id: "monster_demon_1",
    kind: "monsters",
    out: "assets/characters/monster_demon_1.png",
    prompt: `${MONSTER_STYLE} Character: Cheeky Abyss Baby Imp ('심연 아기 임프') with bright magenta-coral skin, curly golden ram horns, tiny bat wings, pointed spade tail, mischievous toothy grin, and wielding a crackling neon-pink star trident.`,
  },
  {
    id: "monster_demon",
    kind: "monsters",
    out: "assets/characters/monster_demon.png",
    prompt: `${MONSTER_STYLE} Character: Mysterious Starfire Little Demon Warlock ('별불꽃 꼬마 마도사') with violet-slate skin, sleek black horns, dressed in an indigo-and-starlight-gold constellation robe and pointed hood, with glowing cyan and magenta astral fireballs orbiting its hands.`,
  },
  {
    id: "monster_demon_3",
    kind: "monsters",
    out: "assets/characters/monster_demon_3.png",
    prompt: `${MONSTER_STYLE} Character: Chunky Baby Lava Dragon ('용암 아기 드래곤') with obsidian-charcoal armored scales cracked with glowing molten magma-orange and gold lines, stubby blazing wings, fiery belly, curved amber horns, and a flame-tipped tail.`,
  },
  {
    id: "boss_demon",
    kind: "monsters",
    out: "assets/characters/boss_demon.png",
    prompt: `${MONSTER_STYLE} Boss Character: Colossal Supreme Abyssal Demon King ('심연의 대마왕') with grand curved obsidian-and-gold horns, regal cosmic-purple and molten-crimson armor, four fiery ethereal wings, a glowing celestial-abyssal halo behind its head, and a cataclysmic starfire greatsword.`,
  },

  // 6 Fairy-Tale Buildings (simpler, uncluttered, storybook aesthetic)
  {
    id: "sales_stall",
    kind: "buildings",
    out: "assets/buildings/sales_stall.png",
    prompt: `${BUILDING_STYLE} Building: Simple cute fairy-tale Gem & Ore Trading Stall ('원석 교역소') made of warm honey-oak wood with a scalloped sky-blue and cream striped fabric awning, a clean wooden counter displaying three sparkling blue ore crystals and a plump golden coin pouch.`,
  },
  {
    id: "gold_kiln",
    kind: "buildings",
    out: "assets/buildings/gold_kiln.png",
    prompt: `${BUILDING_STYLE} Building: Simple cozy fairy-tale Gold Smelting Cottage Kiln ('금 나와라 뚝딱 가마') built of rounded pastel-cream stone with a warm terracotta shingled roof, a plump stone chimney puffing gentle golden sparkles, a glowing orange arched hearth doorway, and a neat little stack of gleaming gold bars beside the door.`,
  },
  {
    id: "cauldron_station",
    kind: "buildings",
    out: "assets/buildings/cauldron_station.png",
    prompt: `${BUILDING_STYLE} Building: Simple whimsical fairy-tale Stardust Workshop Cottage ('별가루 뭉치기 공방') with rounded timber walls, a tall curved pastel-blue pointed roof hung with two golden star charms, and a big glowing turquoise starlight cauldron bubbling peacefully at the front entrance.`,
  },
  {
    id: "star_gold_mixer",
    kind: "buildings",
    out: "assets/buildings/star_gold_mixer.png",
    prompt: `${BUILDING_STYLE} Building: Simple enchanting fairy-tale Crystal-Dome Alchemy Gazebo ('우주최강 금별 믹서기') with graceful warm golden-white arches, a translucent pastel-aqua glass dome roof topped by a golden star finial, and a radiant rose-pink Philosopher's Stone gem floating serenely in the center.`,
  },
  {
    id: "energy_lab",
    kind: "buildings",
    out: "assets/buildings/energy_lab.png",
    prompt: `${BUILDING_STYLE} Building: Simple dreamy fairy-tale Arcane Wizard Tower Cottage ('몽글몽글 연구실') with smooth ivory plaster walls, a curved whimsical lavender-violet conical roof speckled with tiny gold stars, a glowing round arched window, and a luminous amethyst crystal spire at the tip.`,
  },
  {
    id: "fairy_shrine",
    kind: "buildings",
    out: "assets/buildings/fairy_shrine.png",
    prompt: `${BUILDING_STYLE} Building: Simple adorable fairy-tale Blossom Pavilion Shrine ('요정 소환소') with slender ivory stone pillars gently twined with fresh green vines, a soft pastel-pink flower-petal dome roof, and a warm glowing golden heart-star lantern hanging cleanly in the open archway.`,
  },
];

function cleanWhiteEdgesAndFit512(srcW, srcH, srcRgba) {
  const noBg = floodFillRemoveBg(srcW, srcH, srcRgba, 42);

  // Soft anti-alias de-fringe on border pixels touching alpha=0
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
    const outRgba = cleanWhiteEdgesAndFit512(decoded.width, decoded.height, decoded.rgba);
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

  console.log(`Generating ${targets.length} sprites with model=${model}...`);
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

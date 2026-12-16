#!/usr/bin/env node
"use strict";

const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.resolve(__dirname, "..");
const OUT_DIR = path.join(ROOT, "assets", "vfx");

const SKILL_VFX_SPECS = [
  {
    key: "skill_fx_1",
    file: "skill_fx_1.png",
    name: "홍련의 불씨 (Crimson Ember Seed)",
    prompt:
      "2D fantasy RPG spell VFX sprite icon isolated on a completely pure solid pitch-black (#000000) background with generous black margin around all edges, designed for additive game VFX blending. " +
      "Skill theme: 'Crimson Ember Seed' (홍련의 불씨, pure condensed flame element). " +
      "A small, ultra-dense, intensely condensed seed of pure crimson-scarlet fire with a blinding incandescent white-gold molten core, wrapped in swirling razor-sharp crimson and vermilion flame ribbons, glowing orange-gold ember sparks, and a delicate radiant heat halo. " +
      "Crisp high-contrast anime-fantasy game spell effect artwork, luminous glowing edges, isolated single spell effect, NO characters, NO hands, NO text, NO borders, NO ground plane.",
  },
  {
    key: "skill_fx_2",
    file: "skill_fx_2.png",
    name: "질풍의 나선 (Gale Spiral / Rasengan)",
    prompt:
      "2D fantasy RPG spell VFX sprite isolated on a completely pure solid pitch-black (#000000) background with generous black margin around all edges, designed for additive game VFX blending. " +
      "Skill theme: 'Gale Spiral' (질풍의 나선, high-density spinning wind spiral chakra orb). " +
      "A tightly compressed spherical vortex of turbulent high-velocity wind currents spinning violently on multiple intersecting axes like an arcane gale Rasengan, featuring a blazing white-cyan pressurized core, translucent razor-sharp turquoise, azure, and seafoam-emerald wind ribbons, and swirling sonic shockwave rings. " +
      "Crisp anime-fantasy RPG spell VFX art, luminous energy glow, isolated floating effect, NO characters, NO hands, NO text, NO borders.",
  },
  {
    key: "skill_fx_3",
    file: "skill_fx_3.png",
    name: "심연의 수룡 (Abyssal Water Dragon)",
    prompt:
      "2D fantasy RPG spell VFX sprite isolated on a completely pure solid pitch-black (#000000) background with generous black margin around all edges, designed for additive game VFX blending. " +
      "Skill theme: 'Abyssal Water Dragon' (심연의 수룡, surging deep-sea torrent water dragon). " +
      "A majestic, fierce eastern water dragon sculpted entirely out of surging deep-abyssal sapphire ocean currents and glowing cyan-turquoise water torrents, roaring forward with a flowing crest of luminous sea-foam, swirling whirlpool rings, glistening water droplets, and piercing glowing aqua eyes. " +
      "Crisp anime-fantasy RPG magic effect illustration, dynamic coiled S-curve silhouette, isolated elemental spell VFX, NO human characters, NO text, NO background scenery.",
  },
  {
    key: "skill_fx_4",
    file: "skill_fx_4.png",
    name: "천공의 뇌전선풍 (Heavenly Thunder Cyclone)",
    prompt:
      "2D fantasy RPG spell VFX sprite isolated on a completely pure solid pitch-black (#000000) background with generous black margin around all edges, designed for additive game VFX blending. " +
      "Skill theme: 'Heavenly Thunder Cyclone' (천공의 뇌전선풍, evolved tempest spiral + heavenly lightning). " +
      "A towering, violently spinning funnel cyclone of storm-blue and violet hurricane winds fused with jagged golden-white and electric-cyan heavenly lightning bolts spiraling around and striking through the tornado core, crackling plasma arcs, electrified wind rings, and bright spark discharges. " +
      "Crisp anime-fantasy RPG spell VFX artwork, dramatic glowing contrast, isolated tornado-lightning effect, NO characters, NO terrain, NO text.",
  },
  {
    key: "skill_fx_5",
    file: "skill_fx_5.png",
    name: "성운의 붕괴 (Nebula Collapse)",
    prompt:
      "2D fantasy RPG spell VFX sprite isolated on a completely pure solid pitch-black (#000000) background with generous black margin around all edges, designed for additive game VFX blending. " +
      "Skill theme: 'Nebula Collapse' (성운의 붕괴, cosmic meteor descending from a space nebula rift). " +
      "A cataclysmic celestial meteor hurtling downward out of a torn deep-violet and magenta cosmic nebula rift, the jagged dark-obsidian meteoroid cracked open with blazing golden-amber and cyan starlight magma inside, trailing shimmering comet stardust, shattered orbital energy rings, and radiant cosmic shockwaves. " +
      "Crisp anime-fantasy RPG ultimate spell VFX illustration, vibrant glow, isolated floating effect, NO characters, NO planet surface, NO text.",
  },
  {
    key: "skill_fx_6",
    file: "skill_fx_6.png",
    name: "창세 연성술 (Genesis Alchemy)",
    prompt:
      "2D fantasy RPG ultimate spell VFX sprite isolated on a completely pure solid pitch-black (#000000) background with generous black margin around all edges, designed for additive game VFX blending. " +
      "Skill theme: 'Genesis Alchemy' (창세 연성술, dimensional energy + light of creation + 3-axis astrolabe supernova). " +
      "A transcendent cosmic creation supernova burst framed by three interlocking 3D golden-prismatic astrolabe alchemy rings with intricate geometric star glyphs, swirling iridescent milky-way galaxy spiral arms in gold,violet, rose, and cyan, newborn glowing mini-stars and radiant crystal prisms erupting from a dazzling white-gold Light of Creation core. " +
      "Crisp anime-fantasy RPG grand finale spell VFX artwork, luminous jewel-like brilliance, isolated floating effect, NO characters, NO text.",
  },
];

async function generateOne(apiKey, spec) {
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
        model: process.env.OPENAI_IMAGE_MODEL || "gpt-image-2",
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
      throw new Error(`HTTP ${resp.status} for ${spec.key}: ${errTxt.slice(0, 500)}`);
    }
    const body = await resp.json();
    const b64 = body?.data?.[0]?.b64_json;
    if (!b64) {
      throw new Error(`No b64_json returned for ${spec.key}: ${JSON.stringify(body).slice(0, 400)}`);
    }
    const buf = Buffer.from(b64, "base64");
    const outPath = path.join(OUT_DIR, spec.file);
    fs.writeFileSync(outPath, buf);
    console.log(`OK ${spec.key} (${spec.name}) -> ${path.relative(ROOT, outPath)} (${buf.length} bytes)`);
  } finally {
    clearTimeout(timer);
  }
}

async function main() {
  const apiKey = (process.env.OPENAI_API_KEY || "").trim();
  if (!apiKey) {
    throw new Error("Missing OPENAI_API_KEY environment variable.");
  }
  fs.mkdirSync(OUT_DIR, { recursive: true });

  const onlyArg = process.argv.find((a) => a.startsWith("--only="));
  const onlyKey = onlyArg ? onlyArg.slice("--only=".length).trim() : "";
  const targets = onlyKey ? SKILL_VFX_SPECS.filter((s) => s.key === onlyKey) : SKILL_VFX_SPECS;
  if (targets.length === 0) {
    throw new Error(`Unknown --only key: ${onlyKey}`);
  }

  const CONCURRENCY = 3;
  for (let i = 0; i < targets.length; i += CONCURRENCY) {
    const batch = targets.slice(i, i + CONCURRENCY);
    await Promise.all(batch.map((spec) => generateOne(apiKey, spec)));
  }
}

main().catch((err) => {
  console.error("ERROR:", err.message || err);
  process.exit(1);
});

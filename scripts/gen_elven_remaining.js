#!/usr/bin/env node
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

const ROOT = path.resolve(__dirname, "..");
const DOTENV_PATH = path.join(ROOT, ".env");
const OUT_DIR = "C:/Users/ancm7/.gemini/antigravity/brain/57d5c9c1-d14a-4c95-b500-71b131c7fbb2/scratch/elven_raw";

const PROMPTS = {
  arch_gate:
    "2D hand-drawn dark-ink-outlined cel-shaded storybook game structure sprite: Ornate Elven Forest Fortress Arch Gate woven from intertwined living ancient tree boughs, weathered mossy limestone pillars, delicate curved silver-gold elven filigree arch at top, glowing cyan guardian runes and hanging golden lantern. Front-3/4 view, rich emerald-moss and limestone-gold colors, isolated centered on pure solid #FFFFFF white background, no ground slab, no floor shadow, no text, no UI.",
  meadow_tile:
    "Seamless tileable top-down 2D hand-painted dark-ink-outlined storybook game ground texture of a lush Elven Forest mossy floor: warm olive-sage and emerald grass patches, tiny clover tufts, dappled forest sunlight, small mossy pebbles, tiny red and golden forest blossoms. Rich medium-toned forest green, never bright white, never washed out. Full-bleed edge-to-edge seamless square ground texture with NO white border, NO white background, NO text, NO characters, NO UI.",
  fairy_tree_3:
    "2D hand-drawn dark-ink-outlined cel-shaded storybook game tree sprite: Enchanted Elven Willow-Canopy Treehouse Tree with emerald-teal willow canopy, miniature wooden treehouse platform wrapped around gnarled trunk, tiny hanging golden lantern and trailing ivy. Front-3/4 view, isolated centered on pure solid #FFFFFF white background, no ground slab, no floor shadow, no text, no UI.",
  glow_mushroom_2:
    "2D hand-drawn dark-ink-outlined cel-shaded storybook game prop sprite: Bioluminescent Purple-and-Teal Glowing Elven Forest Mushroom Cluster with mossy leaves at the base and tiny glowing sparkles. Front-3/4 view, isolated centered on pure solid #FFFFFF white background, no ground slab, no floor shadow, no text, no UI.",
};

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

async function callInteractions(apiKey, prompt) {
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
  if (!resp.ok) {
    const txt = await resp.text();
    const err = new Error(`Interactions HTTP ${resp.status}: ${txt.slice(0, 220)}`);
    err.status = resp.status;
    throw err;
  }
  const body = await resp.json();
  let b64 = body && body.output_image && body.output_image.data ? body.output_image.data : "";
  if (!b64 && Array.isArray(body.steps)) {
    for (const step of body.steps) {
      if (step && step.type === "model_output" && Array.isArray(step.content)) {
        for (const block of step.content) {
          if (block && block.type === "image" && block.data) b64 = block.data;
        }
      }
    }
  }
  if (!b64) throw new Error("No image bytes in Interactions response");
  return Buffer.from(String(b64).replace(/^data:[^;]+;base64,/, "").trim(), "base64");
}

async function callGenerateContent(apiKey, prompt) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-image:generateContent?key=${encodeURIComponent(apiKey)}`;
  const resp = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { responseModalities: ["IMAGE"] },
    }),
  });
  if (!resp.ok) {
    const txt = await resp.text();
    throw new Error(`generateContent HTTP ${resp.status}: ${txt.slice(0, 220)}`);
  }
  const body = await resp.json();
  const parts = body?.candidates?.[0]?.content?.parts || [];
  for (const p of parts) {
    const data = p?.inlineData?.data || p?.inline_data?.data;
    if (data) return Buffer.from(data, "base64");
  }
  throw new Error("No inlineData image in generateContent response");
}

async function main() {
  const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || readDotEnvKey();
  if (!apiKey) {
    console.error("No GEMINI_API_KEY found.");
    process.exit(1);
  }
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const succeeded = [];
  const failed = [];

  for (const [id, prompt] of Object.entries(PROMPTS)) {
    let imgBuf = null;
    try {
      imgBuf = await callInteractions(apiKey, prompt);
    } catch (e1) {
      console.warn(`[${id}] Interactions failed: ${e1.message}`);
      if (e1.status === 400 || e1.status === 404) {
        try {
          imgBuf = await callGenerateContent(apiKey, prompt);
        } catch (e2) {
          console.warn(`[${id}] generateContent fallback failed: ${e2.message}`);
        }
      }
    }

    if (imgBuf && imgBuf.length > 100) {
      const ext = imgBuf.subarray(0, 4).toString("hex") === "89504e47" ? "png" : "jpg";
      const outPath = path.join(OUT_DIR, `${id}.${ext}`);
      fs.writeFileSync(outPath, imgBuf);
      console.log(`GENERATED ${id} -> ${outPath}`);
      succeeded.push({ id, outPath });
    } else {
      failed.push(id);
    }
  }

  if (succeeded.length > 0) {
    const args = succeeded.map((s) => `--${s.id}=${s.outPath}`);
    execFileSync(process.execPath, [path.join(ROOT, "scripts", "process_elven_assets.js"), ...args], {
      stdio: "inherit",
    });
  }

  console.log(JSON.stringify({ succeeded: succeeded.map((s) => s.id), failed }));
}

main();

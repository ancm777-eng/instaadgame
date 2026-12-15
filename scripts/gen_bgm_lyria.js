#!/usr/bin/env node
"use strict";

const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.resolve(__dirname, "..");
const DOTENV_PATH = path.join(ROOT, ".env");
const OUT_DIR = path.join(ROOT, "assets", "audio");

const BGM_TRACKS = [
  {
    id: "bgm_peace",
    file: "bgm_peace.mp3",
    prompt:
      "Compose a refined, sophisticated 2-minute concert-hall medieval-fantasy capital town RPG theme inspired by classic orchestral JRPG town scores. " +
      "Sunlit, noble, heartwarming, and elegant at around 104 BPM in a bright major key with rich harmonic depth and memorable lyrical phrasing: " +
      "delicate classical nylon-string guitar and concert harp arpeggios, expressive solo wooden flute and warm oboe trading a graceful singing melody, " +
      "lush layered chamber strings with rich cello countermelodies and warm pizzicato double bass, sparkling celesta and harpsichord filigree, " +
      "and subtle French horn warmth with gentle brushed percussion and soft tambourine. " +
      "Structured with a luminous harp-and-strings intro, noble lyrical A theme, sweeping romantic strings B section, delicate woodwind-and-celesta bridge, and an uplifting seamless cadence for looping. " +
      "Studio-mastered orchestral acoustic clarity, warm natural reverb, instrumental only, no vocals, no singing, no lyrics, no spoken words.",
  },
  {
    id: "bgm_battle",
    file: "bgm_battle.mp3",
    prompt:
      "Compose a grand, sophisticated 2-minute symphonic-rock castle siege RPG battle theme blending high-craft chamber orchestra with crisp heroic drive. " +
      "Urgent, dramatic, and majestic at around 146 BPM in a passionate minor key with intricate counterpoint and dynamic tension: " +
      "virtuosic solo violin and soaring cello melody answered by noble French horns and heroic brass fanfares, urgent baroque-style harpsichord and grand piano arpeggios, " +
      "tight staccato string ostinatos, articulate melodic lead electric guitar layered cleanly with orchestral brass, and punchy tight acoustic drums with crisp snare and orchestral timpani. " +
      "Structured with a dramatic timpani-and-brass siege fanfare intro, relentless driving A theme, soaring heroic symphonic chorus, refined harpsichord-and-strings breakdown, and a breathtaking triumphant climax designed for seamless looping. " +
      "Crisp studio-mastered symphonic mix with clear separation, instrumental only, no vocals, no singing, no lyrics, no spoken words.",
  },
];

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

function extractAudioFromInteraction(body) {
  let b64 = body?.output_audio?.data || "";
  if (!b64 && Array.isArray(body?.steps)) {
    for (const step of body.steps) {
      if (step?.type === "model_output" && Array.isArray(step.content)) {
        for (const block of step.content) {
          if (block?.type === "audio" && block.data) {
            b64 = block.data;
          }
        }
      }
    }
  }
  if (!b64) return null;
  return Buffer.from(String(b64).replace(/^data:[^;]+;base64,/, "").trim(), "base64");
}

function isValidMp3(buf) {
  if (!buf || buf.length < 16) return false;
  if (buf[0] === 0x49 && buf[1] === 0x44 && buf[2] === 0x33) return true; // ID3
  if (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0) return true; // MPEG frame sync
  return false;
}

async function generateTrack(apiKey, track) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 300_000);
  try {
    const resp = await fetch("https://generativelanguage.googleapis.com/v1beta/interactions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
        "Api-Revision": "2026-05-20",
      },
      body: JSON.stringify({
        model: "lyria-4",
        input: track.prompt,
      }),
      signal: controller.signal,
    });
    if (!resp.ok) {
      const errTxt = await resp.text();
      throw new Error(`HTTP ${resp.status}: ${errTxt.slice(0, 400)}`);
    }
    const body = await resp.json();
    const audioBuf = extractAudioFromInteraction(body);
    if (!audioBuf) {
      throw new Error(`No audio returned (status=${body?.status}): ${JSON.stringify(body).slice(0, 400)}`);
    }
    if (!isValidMp3(audioBuf)) {
      throw new Error(`Unexpected audio header bytes: ${audioBuf.subarray(0, 8).toString("hex")}`);
    }
    const outPath = path.join(OUT_DIR, track.file);
    fs.writeFileSync(outPath, audioBuf);
    console.log(`OK ${track.id} -> ${path.relative(ROOT, outPath)} (${audioBuf.length} bytes)`);
  } finally {
    clearTimeout(timer);
  }
}

async function main() {
  const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || readDotEnvKey();
  if (!apiKey) throw new Error("Missing GEMINI_API_KEY");
  fs.mkdirSync(OUT_DIR, { recursive: true });

  const onlyArg = process.argv.find((a) => a.startsWith("--only="));
  const onlyId = onlyArg ? onlyArg.slice("--only=".length).trim() : "";
  const tracks = onlyId ? BGM_TRACKS.filter((t) => t.id === onlyId) : BGM_TRACKS;

  await Promise.all(tracks.map((t) => generateTrack(apiKey, t)));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

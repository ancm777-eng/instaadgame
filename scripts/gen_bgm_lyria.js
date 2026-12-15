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
      "Create a 2-minute vibrant whimsical fairy-tale MMORPG town background music piece inspired by Ragnarok Online Prontera/Payon and MapleStory Henesys/Ellinia. " +
      "Bright warm major key around 118 BPM with rich melodic development and zero repetition fatigue: " +
      "sparkling fingerpicked acoustic guitar, dancing Celtic wooden flute and sweet oboe duet, bouncy pizzicato strings, warm accordion chords, shimmering concert harp arpeggios, sparkling glockenspiel chimes, and gentle tambourine with light brushed snare. " +
      "Structured with a charming intro, joyful playful main theme A, dreamy expressive violin and flute B section, whimsical celesta music-box bridge, and an uplifting joyful return suitable for seamless looping. " +
      "Instrumental only, no vocals, no singing, no lyrics, no spoken words.",
  },
  {
    id: "bgm_battle",
    file: "bgm_battle.mp3",
    prompt:
      "Create a 2-minute exciting whimsical fairy-tale RPG adventure battle background music piece inspired by Ragnarok Online and MapleStory field and boss themes. " +
      "Energetic heroic tempo around 136 BPM with dynamic melodic interplay, colorful counterpoint, and multi-section progression so it never feels monotonous: " +
      "soaring heroic solo violin and bright flute lead melodies, driving Baroque harpsichord and crisp acoustic rhythm guitar, energetic staccato strings, punchy orchestral percussion with light timpani and snare rolls, sparkling glockenspiel accents, and warm melodic bassline. " +
      "Structured with a dramatic opening motif, energetic main battle theme, triumphant uplifting bridge, and exciting return suitable for seamless looping. " +
      "Instrumental only, no vocals, no singing, no lyrics, no spoken words.",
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
        model: "lyria-3.5",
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

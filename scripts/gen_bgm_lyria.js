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
      "Create a 2-minute bright, noble, heartwarming medieval-fantasy capital town RPG background music piece in the style of Ragnarok Online's Theme of Prontera. " +
      "Cheerful, welcoming, sunlit tempo around 108 BPM in a bright major key with a memorable, uplifting melodic flow: " +
      "crisp classical acoustic guitar and lute arpeggios, singing wooden flute and warm oboe carrying the graceful main melody, warm concert strings and pizzicato bass, delicate harpsichord and concert harp flourishes, and light gentle tambourine and soft snare rhythm. " +
      "Structured with a sunlit town-square intro, iconic cheerful A melody, sweeping warm strings B section, playful flute-and-lute bridge, and a joyful seamless return for looping. " +
      "Instrumental only, no vocals, no singing, no lyrics, no spoken words.",
  },
  {
    id: "bgm_battle",
    file: "bgm_battle.mp3",
    prompt:
      "Create a 2-minute heroic, urgent, driving symphonic-rock castle siege RPG battle background music piece in the style of Ragnarok Online's War of Emperium (Siege / Wanna Be Free). " +
      "Energetic, dramatic, fast-paced tempo around 148 BPM in a passionate minor key: " +
      "driving melodic electric guitar riffs and punchy bassline fused with soaring solo violin and heroic brass fanfare, urgent staccato strings ostinato, rapid harpsichord and piano arpeggios, and powerful driving drums with crisp snare and crash cymbals. " +
      "Structured with an intense siege-horn intro, relentless driving A riff, soaring heroic melodic chorus, dramatic violin-and-harpsichord breakdown, and an explosive climax suitable for seamless looping. " +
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

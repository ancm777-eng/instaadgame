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
      "Compose a bright, joyful, sunlit 2-minute classic 2000s Korean MMORPG fantasy capital town theme in the spirit of Ragnarok Online's Prontera town theme / SoundTeMP soundtracks. " +
      "Upbeat, cheerful, lively, and welcoming medieval-fantasy capital plaza atmosphere at around 124 BPM in a radiant major key with a crisp 4/4 bouncy march/stroll groove—explicitly joyful and energetic, avoiding wistful, bittersweet, or melancholic mood: " +
      "bright acoustic steel-string and nylon-string guitar strums and arpeggios, cheerful accordion and concertina chords, crisp wooden flute, recorder, and bright oboe trading a catchy bouncy melody, " +
      "warm French horn and light brass fanfare accents, sparkling glockenspiel, celesta, harpsichord, and mandolin plucks, lively chamber violins with bouncy pizzicato strings and walking acoustic bass, " +
      "and crisp tambourine, light marching snare rim taps, triangle, and soft shakers. " +
      "Structured with a short sunlit fanfare-and-guitar intro, catchy bouncy flute-and-oboe A theme, joyful soaring strings-and-brass B theme with glockenspiel filigree, playful woodwind-and-mandolin bridge, and an uplifting full-ensemble reprise resolving cleanly for seamless looping. " +
      "Studio-mastered acoustic fantasy clarity, warm natural hall reverb, instrumental only, no vocals, no singing, no lyrics, no spoken words.",
  },
  {
    id: "bgm_battle",
    file: "bgm_battle.mp3",
    prompt:
      "Compose a bright, spirited, heroic 2-minute classic Ragnarok Online / SoundTeMP-inspired fantasy adventure battle theme full of upbeat momentum and catchy melodic energy. " +
      "Upbeat, exciting, and triumphant at around 144 BPM in a bright heroic major/dorian-inflected key—energetic and exhilarating rather than brooding or bittersweet: " +
      "spirited solo violin, bright flute, and oboe trading fast catchy heroic lines, bold French horn and brass fanfare stabs, rapid harpsichord, acoustic guitar, and mandolin arpeggios, " +
      "sparkling glockenspiel accents, soaring bright strings, and driving acoustic drums with crisp marching snare, tambourine, and punchy timpani. " +
      "Structured with an energetic fanfare intro, driving upbeat A theme, soaring heroic brass-and-strings chorus, lively flute-and-harpsichord breakdown, and a triumphant seamless-loop finale. " +
      "Crisp studio-mastered symphonic mix with clear instrument separation, instrumental only, no vocals, no singing, no lyrics, no spoken words.",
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

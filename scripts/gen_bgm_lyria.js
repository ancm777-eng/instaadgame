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
      "Compose a refined, deeply nostalgic 2-minute classic 2000s Korean MMORPG fantasy town theme in the spirit of classic Ragnarok Online / SoundTeMP town soundtracks. " +
      "Sunlit yet wistful, bittersweet, and heartwarming at around 102 BPM in a warm major key with poignant relative-minor turns, gentle maj7/add9 harmonic longing, and memorable lyrical phrasing: " +
      "sparkling classical nylon-string acoustic guitar and delicate Celtic harp arpeggios, expressive wistful solo wooden flute and airy ocarina/pan-flute trading a tender, slightly melancholic melody, " +
      "baroque harpsichord and crystalline celesta / music-box filigree, lush emotional chamber strings with tender cello countermelodies and warm pizzicato bass, " +
      "and soft brushed acoustic percussion with delicate tambourine. " +
      "Structured with a gentle misty harp-and-flute intro, nostalgic lyrical A theme, bittersweet soaring strings B section, delicate music-box-and-guitar bridge, and a warm yearning cadence for seamless looping. " +
      "Studio-mastered acoustic fantasy clarity, warm natural hall reverb, instrumental only, no vocals, no singing, no lyrics, no spoken words.",
  },
  {
    id: "bgm_battle",
    file: "bgm_battle.mp3",
    prompt:
      "Compose a grand, emotionally evocative 2-minute classic Ragnarok Online-inspired fantasy adventure battle theme blending symphonic JRPG strings with nostalgic melodic drive. " +
      "Passionate, urgent, yet infused with bittersweet heroic yearning at around 142 BPM in an expressive minor key with soaring nostalgic melodic lifts: " +
      "virtuosic solo violin and soaring wooden flute answered by warm French horns and emotional chamber strings, cascading baroque harpsichord and grand piano arpeggios, " +
      "driving melodic rhythm guitar layered cleanly with lush orchestral strings, shimmering celesta accents, and tight punchy acoustic drums with crisp snare and orchestral timpani. " +
      "Structured with an atmospheric harpsichord-and-strings intro, relentless nostalgic A theme, soaring bittersweet heroic chorus, delicate violin-and-harp breakdown, and a triumphant yet poignant climax for seamless looping. " +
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

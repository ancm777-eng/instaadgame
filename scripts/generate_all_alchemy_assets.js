#!/usr/bin/env node
/**
 * Unified Reference-Guided Gemini Asset Generator (50 Assets)
 * ---------------------------------------------------------------------------
 * Generates all 50 visual assets across:
 *   - assets/coc/*.png          (10 color textures, 512x512 seamless opaque)
 *   - assets/vfx/*.png          (5 VFX sprites/noise, 512x512 or 256x256)
 *   - assets/{characters,buildings,environment,items,ui}/*.png (35 sprites, 512x512)
 *
 * Attaches `assets/reference/hero_style_ref.png` on every Interactions API call
 * (`gemini-nano-banana-3`) so the entire alchemy village shares a cohesive
 * cel-shaded anime fantasy art style.
 *
 * Usage:
 *   node scripts/generate_all_alchemy_assets.js
 *   node scripts/generate_all_alchemy_assets.js --group=coc
 *   node scripts/generate_all_alchemy_assets.js --only=wizard_idle,cauldron_station
 */

"use strict";

const fs = require("node:fs");
const path = require("node:path");
const {
  MODEL_NAME,
  INTERACTIONS_URL,
  decodeAnyImageRgba,
  floodFillRemoveBg,
  encodePNG,
} = require("./gen_ai_sprites.js");

const ROOT = path.resolve(__dirname, "..");
const DOTENV_PATH = path.join(ROOT, ".env");
const REF_IMAGE_PATH = path.join(ROOT, "assets", "reference", "hero_style_ref.png");
const MANIFEST_PATH = path.join(ROOT, "assets", "asset_manifest.json");

const STYLE_ANCHOR =
  "Match the exact art style of the attached reference character image: vibrant 2D cel-shaded anime fantasy game illustration, crisp clean dark brown-black lineart, warm hand-painted shading with soft specular highlights, cozy alchemy village & light brass steampunk details, consistent color palette.";

const CHARACTER_IDENTITY =
  "Depict the EXACT protagonist character from the attached reference image: young smiling chibi adventurer with spiky black hair, straw hat with red band and brass steampunk goggles & gears, open red short-sleeve jacket with golden arcane circle emblem on the back, yellow waist sash, rolled-up blue shorts, sandals, leather potion bandolier with glowing cyan and magenta vials, and glowing cyan alchemy bracer.";

const COC_SPECS = [
  {
    id: "coc_grass",
    group: "coc",
    path: "assets/coc/coc_grass.png",
    size: 512,
    mode: "opaque",
    prompt:
      "Seamless tileable top-down game ground texture, 1:1 square, filling the entire frame edge-to-edge. Lush sunlit emerald and warm lime-green fairy-meadow grass with stylized hand-painted grass blade clusters and tiny clover accents, flat even diffuse lighting without harsh directional shadows, no border, no frame. " +
      STYLE_ANCHOR,
  },
  {
    id: "coc_grass_checker",
    group: "coc",
    path: "assets/coc/coc_grass_checker.png",
    size: 512,
    mode: "opaque",
    prompt:
      "Seamless tileable top-down game ground texture, 1:1 square, filling the entire frame edge-to-edge. Soft alternating warm meadow grass and subtly lighter sunlit garden grass patches in a gentle stylized fantasy lawn pattern, tiny wildflowers and clover tufts, flat even diffuse lighting, no border. " +
      STYLE_ANCHOR,
  },
  {
    id: "coc_cobble",
    group: "coc",
    path: "assets/coc/coc_cobble.png",
    size: 512,
    mode: "opaque",
    prompt:
      "Seamless tileable top-down game path texture, 1:1 square, filling the entire frame edge-to-edge. Cozy fantasy alchemy village cobblestone pavement with rounded warm cream-gray and sandy beige stones, soft emerald moss nestled in mortar cracks, clean dark linework accents, flat even lighting, no border. " +
      STYLE_ANCHOR,
  },
  {
    id: "coc_roof_tile",
    group: "coc",
    path: "assets/coc/coc_roof_tile.png",
    size: 512,
    mode: "opaque",
    prompt:
      "Seamless tileable game roof texture, 1:1 square, filling the entire frame edge-to-edge. Stylized warm terracotta-red and crimson-coral overlapping roof shingles matching the warm red jacket hue of the reference character, subtle golden-amber edge highlights and clean dark lineart seams, flat even lighting. " +
      STYLE_ANCHOR,
  },
  {
    id: "coc_stone_albedo",
    group: "coc",
    path: "assets/coc/coc_stone_albedo.png",
    size: 512,
    mode: "opaque",
    prompt:
      "Seamless tileable game wall texture, 1:1 square, filling the entire frame edge-to-edge. Warm fantasy workshop dressed stone masonry blocks in soft sandstone, warm taupe, and slate gray tones with clean stylized cracks and faint brass rivets, flat even diffuse lighting, no border. " +
      STYLE_ANCHOR,
  },
  {
    id: "coc_timber",
    group: "coc",
    path: "assets/coc/coc_timber.png",
    size: 512,
    mode: "opaque",
    prompt:
      "Seamless tileable game material texture, 1:1 square, filling the entire frame edge-to-edge. Warm carved honey-oak timber beams with stylized hand-painted wood grain, subtle dark linework knots, and warm chestnut shading, flat even lighting, no border. " +
      STYLE_ANCHOR,
  },
  {
    id: "coc_wood_plank",
    group: "coc",
    path: "assets/coc/coc_wood_plank.png",
    size: 512,
    mode: "opaque",
    prompt:
      "Seamless tileable game floor texture, 1:1 square, filling the entire frame edge-to-edge. Cozy alchemy workshop horizontal oak wooden planks with clean dark outline seams, warm golden-brown wood grain, and tiny brass nail heads at plank ends, flat even lighting, no border. " +
      STYLE_ANCHOR,
  },
  {
    id: "coc_forged_iron",
    group: "coc",
    path: "assets/coc/coc_forged_iron.png",
    size: 512,
    mode: "opaque",
    prompt:
      "Seamless tileable game metal texture, 1:1 square, filling the entire frame edge-to-edge. Stylized steampunk forged dark gunmetal iron plates with clean beveled edges, subtle cel-shaded metallic highlights, and warm bronze-brass corner rivets, flat even lighting, no border. " +
      STYLE_ANCHOR,
  },
  {
    id: "coc_brushed_gold",
    group: "coc",
    path: "assets/coc/coc_brushed_gold.png",
    size: 512,
    mode: "opaque",
    prompt:
      "Seamless tileable game metal texture, 1:1 square, filling the entire frame edge-to-edge. Warm brushed alchemy brass and antique gold metal surface matching the brass goggles and gears on the reference character's hat, soft cel-shaded specular bands and subtle engraved star filigree, flat lighting. " +
      STYLE_ANCHOR,
  },
  {
    id: "coc_lava_magma",
    group: "coc",
    path: "assets/coc/coc_lava_magma.png",
    size: 512,
    mode: "opaque",
    prompt:
      "Seamless tileable top-down game texture, 1:1 square, filling the entire frame edge-to-edge. Stylized glowing cyan-violet and warm amber-gold arcane alchemy magma and cooled dark obsidian crust veins, luminous cel-shaded energy cracks, no border. " +
      STYLE_ANCHOR,
  },
];

const VFX_SPECS = [
  {
    id: "elem_circle",
    group: "vfx",
    path: "assets/vfx/elem_circle.png",
    size: 512,
    mode: "black_to_alpha",
    prompt:
      "Top-down flat 2D game VFX magic circle sprite, perfectly centered inside the 1:1 frame with generous black margin around the outer ring, isolated on a PURE SOLID BLACK (#000000) background. Glowing cyan-blue and violet elemental alchemy sigil ring with star runes, geometric triangles, and delicate steampunk gear notches, inspired by the arcane emblem on the reference character's back. No floor, no text.",
  },
  {
    id: "gold_circle",
    group: "vfx",
    path: "assets/vfx/gold_circle.png",
    size: 512,
    mode: "black_to_alpha",
    prompt:
      "Top-down flat 2D game VFX magic circle sprite, perfectly centered inside the 1:1 frame with generous black margin around the outer ring, isolated on a PURE SOLID BLACK (#000000) background. Radiant warm golden-amber alchemy transmutation circle with crisp geometric star runes and brass clockwork ring ticks matching the golden emblem on the reference character's red jacket. No floor, no text.",
  },
  {
    id: "arcane_circle",
    group: "vfx",
    path: "assets/vfx/arcane_circle.png",
    size: 512,
    mode: "black_to_alpha",
    prompt:
      "Top-down flat 2D game VFX magic circle sprite, perfectly centered inside the 1:1 frame with generous black margin around the outer ring, isolated on a PURE SOLID BLACK (#000000) background. Luminous arcane cyan and magenta-pink celestial alchemy ring with crescent moons, starlight runes, and glowing bracer-blue outer glyphs. No floor, no text.",
  },
  {
    id: "plasma_noise",
    group: "vfx",
    path: "assets/vfx/plasma_noise.png",
    size: 256,
    mode: "opaque",
    prompt:
      "Seamless tileable 1:1 square abstract energy texture filling the entire frame edge-to-edge. Swirling cel-shaded anime arcane plasma wisps in luminous cyan, turquoise, and soft magenta-violet potion mist on a deep indigo base, smooth looping flow, no sharp borders. " +
      STYLE_ANCHOR,
  },
  {
    id: "star_flare",
    group: "vfx",
    path: "assets/vfx/star_flare.png",
    size: 256,
    mode: "black_to_alpha",
    prompt:
      "Centered 2D game VFX starburst flare sprite with generous black margin around edges, isolated on a PURE SOLID BLACK (#000000) background. Crisp anime-style four-pointed radiant cyan-white and warm golden starlight sparkle burst with clean glowing rays. No text.",
  },
];

const SPRITE_PROMPTS = {
  wizard_idle:
    CHARACTER_IDENTITY +
    " Single character only (NOT a turnaround sheet), standing idle pose facing front-right isometric 3/4 view, holding a glowing cyan crystal-tipped brass alchemy wand upright in right hand. Isolated centered on a solid pure white (#FFFFFF) background, no cast shadow on floor, no text, no UI. " +
    STYLE_ANCHOR,
  wizard_run:
    CHARACTER_IDENTITY +
    " Single character only (NOT a turnaround sheet), energetic sprinting pose in isometric 3/4 view, leaning forward with red jacket flaring and potion vials glinting while holding a glowing cyan alchemy wand. Isolated centered on a solid pure white (#FFFFFF) background, no cast shadow, no text. " +
    STYLE_ANCHOR,
  wizard_swing:
    CHARACTER_IDENTITY +
    " Single character only (NOT a turnaround sheet), dynamic action spell-casting swing pose in isometric 3/4 view, sweeping a glowing cyan-and-gold crystal alchemy wand forward with a crisp bright cyan arcane slash trail. Isolated centered on a solid pure white (#FFFFFF) background, no cast shadow, no text. " +
    STYLE_ANCHOR,
  fairy_worker:
    "Single cute chibi fairy alchemist assistant in isometric 3/4 view (NOT a sheet). Mint-emerald petal tunic, tiny brass alchemy goggles pushed up on forehead, translucent shimmering cyan fairy wings, leather mini-satchel, holding a tiny glowing golden star lantern. Isolated centered on a solid pure white (#FFFFFF) background, no floor shadow, no text. " +
    STYLE_ANCHOR,
  customer_1:
    "Single cute chibi squirrel merchant villager in isometric 3/4 view (NOT a sheet). Fluffy warm russet squirrel ears and big tail, cozy leather apron over cream tunic, brass-buckled satchel, tiny round spectacles, carrying a small wooden basket with glowing potion vials. Isolated centered on a solid pure white (#FFFFFF) background, no floor shadow, no text. " +
    STYLE_ANCHOR,
  customer_2:
    "Single cute chibi woodland fairy noble lady customer in isometric 3/4 view (NOT a sheet). Pastel lavender flower-trimmed dress, delicate translucent butterfly wings, dainty brass hairclip, holding a small velvet coin pouch. Isolated centered on a solid pure white (#FFFFFF) background, no floor shadow, no text. " +
    STYLE_ANCHOR,
  customer_3:
    "Single cute chibi fox apprentice alchemist customer in isometric 3/4 view (NOT a sheet). Warm orange fox ears and fluffy white-tipped tail, teal hooded capelet with brass clasp, leather belt with tiny glass vials, holding a rolled parchment scroll. Isolated centered on a solid pure white (#FFFFFF) background, no floor shadow, no text. " +
    STYLE_ANCHOR,
  customer_4:
    "Single cute chibi rabbit village ranger customer in isometric 3/4 view (NOT a sheet). Tall cream-brown bunny ears with a small green scarf, quilted travel vest, brass compass pouch at waist, holding a tiny star-shaped lantern. Isolated centered on a solid pure white (#FFFFFF) background, no floor shadow, no text. " +
    STYLE_ANCHOR,
  slime_normal:
    "Single cute bouncy chibi forest slime monster in isometric 3/4 view (NOT a sheet). Glossy translucent emerald-mint jelly body with floating tiny starlight bubbles and a cheerful mischievous anime face, wearing a tiny sprout leaf on top. Isolated centered on a solid pure white (#FFFFFF) background, no floor shadow, no text. " +
    STYLE_ANCHOR,
  slime_king:
    "Single fierce-cute chibi King Slime boss monster in isometric 3/4 view (NOT a sheet). Large glossy translucent rose-magenta jelly body with swirling arcane sparkles inside, wearing an ornate golden-brass crown studded with glowing cyan mana gems and tiny steampunk gears. Isolated centered on a solid pure white (#FFFFFF) background, no floor shadow, no text. " +
    STYLE_ANCHOR,
  cauldron_station:
    "Single game building asset, isometric 3/4 view, isolated centered on a solid pure white (#FFFFFF) background. Enchanted giant brass-and-bronze alchemy cauldron with steampunk copper pipes, carved glowing cyan arcane circle runes matching the reference character's jacket emblem, overflowing with luminous magenta and cyan potion bubbles, tiny oak step-ladder leaning on the side. No ground plane, no floor shadow. " +
    STYLE_ANCHOR,
  sales_stall:
    "Single game building asset, isometric 3/4 view, isolated centered on a solid pure white (#FFFFFF) background. Cozy alchemy village wooden shop stall with warm red-and-cream striped fabric awning matching the reference character's red jacket, polished oak counter displaying glowing cyan, magenta, and gold potion bottles, hanging brass star lantern and small steampunk gear signs. No ground plane, no floor shadow. " +
    STYLE_ANCHOR,
  gem_pedestal:
    "Single game structure asset, isometric 3/4 view, isolated centered on a solid pure white (#FFFFFF) background. Ornate carved sandstone and brushed brass mana pedestal inlaid with glowing cyan arcane runes, cradling a floating faceted golden-cyan crystal prism on a velvet cushion. No ground plane, no floor shadow. " +
    STYLE_ANCHOR,
  harvester_cart:
    "Single game vehicle asset, isometric 3/4 view, isolated centered on a solid pure white (#FFFFFF) background. Charming fantasy alchemy wooden harvest cart with brass-rimmed spoked wheels, steampunk clockwork gear axle, glowing cyan lantern in front, and woven baskets overflowing with sparkling crystals and colorful herbs. No ground plane, no floor shadow. " +
    STYLE_ANCHOR,
  arch_gate:
    "Single game structure asset, isometric 3/4 view, isolated centered on a solid pure white (#FFFFFF) background. Cozy alchemy village entrance archway built from warm cobblestone pillars, curved honey-oak timber beams, red terracotta shingle cap roof, brass gear ornaments, and two hanging glowing cyan lanterns. No ground plane, no floor shadow. " +
    STYLE_ANCHOR,
  fence_segment:
    "Single game prop asset, isometric 3/4 view, isolated centered on a solid pure white (#FFFFFF) background. Short fantasy village boundary fence segment made of warm rounded timber logs bound by brass straps atop low mossy cobblestone bases, with a tiny glowing lantern post. No ground plane, no floor shadow. " +
    STYLE_ANCHOR,
  fairy_tree_1:
    "Single game environment tree asset, isometric 3/4 view, isolated centered on a solid pure white (#FFFFFF) background. Lush storybook cherry blossom tree with fluffy layered pink and soft coral-blossom canopy, warm gnarled chestnut trunk, and a tiny glowing brass-and-cyan star lantern hanging from a branch. No ground plane, no floor shadow. " +
    STYLE_ANCHOR,
  fairy_tree_2:
    "Single game environment tree asset, isometric 3/4 view, isolated centered on a solid pure white (#FFFFFF) background. Vibrant fantasy emerald-mint alchemy forest tree with rounded fluffy sunlit leaf clusters, warm twisted bark trunk, and tiny glowing golden berries tucked among leaves. No ground plane, no floor shadow. " +
    STYLE_ANCHOR,
  fairy_tree_3:
    "Single game environment tree asset, isometric 3/4 view, isolated centered on a solid pure white (#FFFFFF) background. Cozy stylized fairy-forest pine tree with tiered deep teal-emerald boughs, warm wood trunk, and miniature glowing amber alchemy lanterns dangling from lower branches. No ground plane, no floor shadow. " +
    STYLE_ANCHOR,
  glow_mushroom_1:
    "Single game environment prop, isometric 3/4 view, isolated centered on a solid pure white (#FFFFFF) background. Cluster of cute bioluminescent mint-cyan alchemy mushrooms with creamy stems and glowing turquoise spots. No ground plane, no floor shadow. " +
    STYLE_ANCHOR,
  glow_mushroom_2:
    "Single game environment prop, isometric 3/4 view, isolated centered on a solid pure white (#FFFFFF) background. Cluster of cute bioluminescent rose-magenta fairy mushrooms with creamy stems and glowing starlight spots. No ground plane, no floor shadow. " +
    STYLE_ANCHOR,
  crystal_node:
    "Single game resource node asset, isometric 3/4 view, isolated centered on a solid pure white (#FFFFFF) background. Cluster of faceted glowing cyan and violet starlight mana crystals jutting out of mossy warm gray rocks with tiny brass survey tags. No ground plane, no floor shadow. " +
    STYLE_ANCHOR,
  berry_node:
    "Single game resource node asset, isometric 3/4 view, isolated centered on a solid pure white (#FFFFFF) background. Lush rounded fantasy alchemy herb bush bursting with glossy glowing ruby, amber, and cyan magical berries and tiny golden blossoms. No ground plane, no floor shadow. " +
    STYLE_ANCHOR,
  meadow_tile:
    "Seamless tileable top-down game ground texture, 1:1 square, filling the entire frame edge-to-edge. Sunlit warm emerald meadow grass with soft hand-painted anime grass tufts and tiny white and yellow clover flowers, flat even lighting, no border. " +
    STYLE_ANCHOR,
  timber_plank_tile:
    "Seamless tileable top-down game floor texture, 1:1 square, filling the entire frame edge-to-edge. Warm honey-oak wooden workshop floorboards with crisp dark lineart grooves, stylized wood grain, and tiny brass corner rivets, flat even lighting, no border. " +
    STYLE_ANCHOR,
  brick_crystal:
    "Single game item icon, isometric 3/4 view, isolated centered on a solid pure white (#FFFFFF) background. Neat stackable glowing cyan starlight crystal ingot wrapped with a tiny brass alchemy band. No floor shadow, no text. " +
    STYLE_ANCHOR,
  brick_berry:
    "Single game item icon, isometric 3/4 view, isolated centered on a solid pure white (#FFFFFF) background. Neat wooden alchemy crate tray filled with glossy rainbow magical berries tied with a golden ribbon. No floor shadow, no text. " +
    STYLE_ANCHOR,
  brick_jelly:
    "Single game item icon, isometric 3/4 view, isolated centered on a solid pure white (#FFFFFF) background. Glossy translucent emerald-mint and rose cube of refined alchemy slime jelly on a small brass saucer. No floor shadow, no text. " +
    STYLE_ANCHOR,
  brick_potion:
    "Single game item icon, isometric 3/4 view, isolated centered on a solid pure white (#FFFFFF) background. Small oak alchemy tray holding three glowing glass potion flasks (cyan, magenta, and golden-amber) matching the vials on the reference character's belt. No floor shadow, no text. " +
    STYLE_ANCHOR,
  hex_mana_gem:
    "Single game currency icon, isometric 3/4 view, isolated centered on a solid pure white (#FFFFFF) background. Faceted hexagonal radiant cyan-blue and golden-rimmed mana gem ingot with crisp anime cel-shaded specular gleams. No floor shadow, no text. " +
    STYLE_ANCHOR,
  guide_arrow:
    "Single 2D game UI arrow icon, isolated centered on a solid pure white (#FFFFFF) background. Chunky stylized glowing emerald-lime and golden-brass fantasy directional arrow with crisp dark lineart and soft inner glow. No text. " +
    STYLE_ANCHOR,
  slash_arc:
    "Single 2D game combat VFX icon, isolated centered on a solid pure white (#FFFFFF) background. Dynamic curved anime crescent magic slash arc in luminous cyan-white and golden-amber sparks with crisp cel-shaded energy trails. No text. " +
    STYLE_ANCHOR,
  gem_icon:
    "Single 2D game HUD icon, centered on a solid pure white (#FFFFFF) background. Sparkling faceted cyan-gold mana gemstone framed with a subtle brass gear rim, crisp cel-shaded anime game UI badge style. No text. " +
    STYLE_ANCHOR,
  potion_icon:
    "Single 2D game HUD icon, centered on a solid pure white (#FFFFFF) background. Round corked glass alchemy potion flask filled with swirling luminous cyan-and-magenta elixir and a tiny golden star charm tied to its neck. No text. " +
    STYLE_ANCHOR,
  crystal_icon:
    "Single 2D game HUD icon, centered on a solid pure white (#FFFFFF) background. Cluster of three crisp faceted glowing sky-cyan starlight crystals with warm golden sparkle accents. No text. " +
    STYLE_ANCHOR,
  gold_kiln:
    "Single game building asset, isometric 3/4 view, isolated centered on a solid pure white (#FFFFFF) background. Cozy fantasy alchemy gold smelting kiln made of warm sandstone bricks, terracotta red chimney cap, brass steampunk bellows and gears, glowing molten gold furnace mouth and golden ingot crucible on side. No ground plane, no floor shadow. " +
    STYLE_ANCHOR,
  star_gold_mixer:
    "Single game building asset, isometric 3/4 view, isolated centered on a solid pure white (#FFFFFF) background. Whimsical grand alchemy star-gold fusion mixer machine with twin glass domes swirling with golden and cyan liquid, brass clockwork gears, copper pipes, and a radiant red-and-gold Philosopher's Stone core at the top. No ground plane, no floor shadow. " +
    STYLE_ANCHOR,
  energy_lab:
    "Single game building asset, isometric 3/4 view, isolated centered on a solid pure white (#FFFFFF) background. Grand fantasy alchemist research laboratory cottage with warm terracotta-red shingle conical roof, glowing cyan starlight telescope & arcane crystal dome, oak timber framing, brass gear clock on front gable, and glowing potion windows. No ground plane, no floor shadow. " +
    STYLE_ANCHOR,
  fairy_shrine:
    "Single game building asset, isometric 3/4 view, isolated centered on a solid pure white (#FFFFFF) background. Enchanted woodland fairy summoning shrine gazebo made of carved cream stone pillars, moss-draped oak arch, hanging glowing cyan-and-gold star lanterns, and a floating luminous pink-cyan fairy crystal fountain in the center. No ground plane, no floor shadow. " +
    STYLE_ANCHOR,
  stardust_node:
    "Single game resource node asset, isometric 3/4 view, isolated centered on a solid pure white (#FFFFFF) background. Carved runic stone pedestal ringed with mossy grass, brass alchemy collar, and floating glowing violet-lavender stardust crystals and golden starlight sparks hovering above it. No ground plane, no floor shadow. " +
    STYLE_ANCHOR,
  monster_forest:
    "Single cute-fierce chibi forest beast monster in isometric 3/4 view facing left (NOT a sheet). Mischievous wild grey-brown woodland wolf-cub warrior with spiky fur, mossy shoulder pad, and a tiny wooden club. Isolated centered on a solid pure white (#FFFFFF) background, no floor shadow, no text. " +
    STYLE_ANCHOR,
  boss_forest:
    "Single imposing chibi boss monster in isometric 3/4 view facing left (NOT a sheet). Ancient Forest Bear King wearing carved mossy oak armor, brass shoulder pauldrons, and a leafy golden antler crown, clutching a massive rune-carved log hammer. Isolated centered on a solid pure white (#FFFFFF) background, no floor shadow, no text. " +
    STYLE_ANCHOR,
  monster_orc:
    "Single cute-fierce chibi orc warrior monster in isometric 3/4 view facing left (NOT a sheet). Olive-green orc fighter wearing riveted iron-and-leather shoulder armor and a horned brass helmet, carrying a chunky notched battle axe. Isolated centered on a solid pure white (#FFFFFF) background, no floor shadow, no text. " +
    STYLE_ANCHOR,
  boss_orc:
    "Single imposing chibi boss monster in isometric 3/4 view facing left (NOT a sheet). Giant Orc Warlord chieftain in spiked forged-iron & crimson cape armor with glowing amber warpaint, wielding a huge brass-geared iron warhammer. Isolated centered on a solid pure white (#FFFFFF) background, no floor shadow, no text. " +
    STYLE_ANCHOR,
  monster_zombie:
    "Single cute-spooky chibi graveyard zombie knight in isometric 3/4 view facing left (NOT a sheet). Mint-slate undead soldier in dented tarnished iron breastplate, tattered scarf, and glowing toxic-lime eyes, holding a notched short sword. Isolated centered on a solid pure white (#FFFFFF) background, no floor shadow, no text. " +
    STYLE_ANCHOR,
  boss_zombie:
    "Single imposing chibi boss monster in isometric 3/4 view facing left (NOT a sheet). Towering Necro Titan undead colossus clad in weathered bone-and-iron citadel armor with glowing violet-emerald rune fissures and a spectral crown. Isolated centered on a solid pure white (#FFFFFF) background, no floor shadow, no text. " +
    STYLE_ANCHOR,
  monster_vampire:
    "Single cute-cool chibi vampire noble monster in isometric 3/4 view facing left (NOT a sheet). Pale aristocratic bat-eared knight in crimson-and-midnight-navy high-collar cape with golden brass brooch and glowing ruby eyes. Isolated centered on a solid pure white (#FFFFFF) background, no floor shadow, no text. " +
    STYLE_ANCHOR,
  boss_vampire:
    "Single imposing chibi boss monster in isometric 3/4 view facing left (NOT a sheet). Blood Lord progenitor vampire archduke with sweeping crimson-lined dark wings, ornate golden gothic crown, and floating glowing ruby blood-magic orbs. Isolated centered on a solid pure white (#FFFFFF) background, no floor shadow, no text. " +
    STYLE_ANCHOR,
  monster_demon:
    "Single cute-fierce chibi abyssal demon warrior in isometric 3/4 view facing left (NOT a sheet). Crimson-skinned horned imp-knight wearing dark obsidian-and-brass armor with glowing ember cracks and a flaming pitchfork trident. Isolated centered on a solid pure white (#FFFFFF) background, no floor shadow, no text. " +
    STYLE_ANCHOR,
  boss_demon:
    "Single imposing chibi final boss monster in isometric 3/4 view facing left (NOT a sheet). Abyssal Demon Overlord with colossal curved obsidian horns, blazing magma-and-gold chest runes, dark bat wings, and a glowing arcane-crimson greatsword. Isolated centered on a solid pure white (#FFFFFF) background, no floor shadow, no text. " +
    STYLE_ANCHOR,
};

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function readDotEnvKey() {
  if (!fs.existsSync(DOTENV_PATH)) return "";
  const lines = fs.readFileSync(DOTENV_PATH, "utf8").split(/\r?\n/);
  for (const raw of lines) {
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

function resolveApiKey() {
  const candidates = [
    process.env.GEMINI_API_KEY || "",
    process.env.GOOGLE_API_KEY || "",
    readDotEnvKey(),
  ];
  for (const c of candidates) {
    if (c && c.startsWith("AIza")) return c;
  }
  return "";
}

function resizeRgba(srcW, srcH, srcRgba, dstW, dstH) {
  if (srcW === dstW && srcH === dstH) {
    return Buffer.from(srcRgba);
  }
  const dst = Buffer.alloc(dstW * dstH * 4);
  const scaleX = srcW / dstW;
  const scaleY = srcH / dstH;

  for (let dy = 0; dy < dstH; dy++) {
    const sy = (dy + 0.5) * scaleY - 0.5;
    const y0 = Math.max(0, Math.min(srcH - 1, Math.floor(sy)));
    const y1 = Math.max(0, Math.min(srcH - 1, y0 + 1));
    const fy = Math.max(0, Math.min(1, sy - y0));

    for (let dx = 0; dx < dstW; dx++) {
      const sx = (dx + 0.5) * scaleX - 0.5;
      const x0 = Math.max(0, Math.min(srcW - 1, Math.floor(sx)));
      const x1 = Math.max(0, Math.min(srcW - 1, x0 + 1));
      const fx = Math.max(0, Math.min(1, sx - x0));

      const w00 = (1 - fx) * (1 - fy);
      const w10 = fx * (1 - fy);
      const w01 = (1 - fx) * fy;
      const w11 = fx * fy;

      const i00 = (y0 * srcW + x0) * 4;
      const i10 = (y0 * srcW + x1) * 4;
      const i01 = (y1 * srcW + x0) * 4;
      const i11 = (y1 * srcW + x1) * 4;

      const a00 = srcRgba[i00 + 3] / 255;
      const a10 = srcRgba[i10 + 3] / 255;
      const a01 = srcRgba[i01 + 3] / 255;
      const a11 = srcRgba[i11 + 3] / 255;

      const outA = a00 * w00 + a10 * w10 + a01 * w01 + a11 * w11;
      const dstIdx = (dy * dstW + dx) * 4;

      if (outA > 0.002) {
        const pr =
          srcRgba[i00] * a00 * w00 +
          srcRgba[i10] * a10 * w10 +
          srcRgba[i01] * a01 * w01 +
          srcRgba[i11] * a11 * w11;
        const pg =
          srcRgba[i00 + 1] * a00 * w00 +
          srcRgba[i10 + 1] * a10 * w10 +
          srcRgba[i01 + 1] * a01 * w01 +
          srcRgba[i11 + 1] * a11 * w11;
        const pb =
          srcRgba[i00 + 2] * a00 * w00 +
          srcRgba[i10 + 2] * a10 * w10 +
          srcRgba[i01 + 2] * a01 * w01 +
          srcRgba[i11 + 2] * a11 * w11;
        dst[dstIdx] = clamp(Math.round(pr / outA), 0, 255);
        dst[dstIdx + 1] = clamp(Math.round(pg / outA), 0, 255);
        dst[dstIdx + 2] = clamp(Math.round(pb / outA), 0, 255);
        dst[dstIdx + 3] = clamp(Math.round(outA * 255), 0, 255);
      }
    }
  }
  return dst;
}

function forceOpaque(rgba) {
  const out = Buffer.from(rgba);
  for (let i = 3; i < out.length; i += 4) {
    out[i] = 255;
  }
  return out;
}

function convertBlackToAlpha(w, h, rgba) {
  const out = Buffer.from(rgba);
  const cx = (w - 1) * 0.5;
  const cy = (h - 1) * 0.5;
  const maxR = Math.min(w, h) * 0.5;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const r = out[idx];
      const g = out[idx + 1];
      const b = out[idx + 2];
      const peak = Math.max(r, g, b);

      // Suppress faint dark compression noise near pure black
      let a = peak <= 12 ? 0 : clamp(Math.round(peak * 1.25), 0, 255);

      // Smooth radial fade at edges so there are zero square borders
      const distNorm = Math.hypot(x - cx, y - cy) / maxR;
      if (distNorm > 0.86) {
        const fade = clamp(1 - (distNorm - 0.86) / (0.99 - 0.86), 0, 1);
        a = Math.round(a * fade);
      }

      if (a > 0 && peak > 0) {
        // Un-premultiply dark background slightly for vibrant additive/normal blending
        const boost = Math.min(2.2, 255 / Math.max(peak, 24));
        out[idx] = clamp(Math.round(r * Math.min(boost, 1.35)), 0, 255);
        out[idx + 1] = clamp(Math.round(g * Math.min(boost, 1.35)), 0, 255);
        out[idx + 2] = clamp(Math.round(b * Math.min(boost, 1.35)), 0, 255);
      }
      out[idx + 3] = a;
    }
  }
  return out;
}

function postProcessImage(rawBuf, spec) {
  const decoded = decodeAnyImageRgba(rawBuf);
  let rgba = decoded.rgba;

  if (spec.mode === "white_bg_cutout") {
    const cut = floodFillRemoveBg(decoded.width, decoded.height, rgba, 42);
    rgba = resizeRgba(decoded.width, decoded.height, cut, spec.size, spec.size);
  } else if (spec.mode === "black_to_alpha") {
    const resized = resizeRgba(decoded.width, decoded.height, rgba, spec.size, spec.size);
    rgba = convertBlackToAlpha(spec.size, spec.size, resized);
  } else {
    const resized = resizeRgba(decoded.width, decoded.height, rgba, spec.size, spec.size);
    rgba = forceOpaque(resized);
  }

  return encodePNG(spec.size, spec.size, rgba);
}

async function callGeminiWithReference(apiKey, refBase64, prompt) {
  const resp = await fetch(INTERACTIONS_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": apiKey,
      "Api-Revision": "2026-05-20",
    },
    body: JSON.stringify({
      model: MODEL_NAME,
      input: [
        { type: "text", text: prompt },
        { type: "image", mime_type: "image/png", data: refBase64 },
      ],
      response_format: {
        type: "image",
        mime_type: "image/png",
        aspect_ratio: "1:1",
      },
    }),
  });

  if (!resp.ok) {
    const errText = await resp.text();
    const err = new Error(`Gemini API HTTP ${resp.status}: ${errText.slice(0, 320)}`);
    err.status = resp.status;
    throw err;
  }

  const body = await resp.json();
  let b64 = body && body.output_image && body.output_image.data ? body.output_image.data : "";

  if (!b64 && Array.isArray(body.steps)) {
    for (const step of body.steps) {
      if (step && step.type === "model_output" && Array.isArray(step.content)) {
        for (const block of step.content) {
          if (block && block.type === "image" && block.data) {
            b64 = block.data;
          }
        }
      }
    }
  }

  if (!b64) {
    throw new Error("No image bytes returned in Gemini Interactions API response");
  }

  const cleanB64 = String(b64).replace(/^data:[^;]+;base64,/, "").trim();
  return Buffer.from(cleanB64, "base64");
}

function isRetryable(err) {
  if (!err) return false;
  if (err.status === 429 || (err.status >= 500 && err.status < 600)) return true;
  const msg = err.message || "";
  return /fetch failed|ENOTFOUND|ECONNREFUSED|EAI_AGAIN|ETIMEDOUT|ECONNRESET|socket|network|No image bytes/i.test(
    msg
  );
}

async function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function generateWithRetries(apiKey, refBase64, spec, maxAttempts = 3) {
  let lastErr = null;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const rawBuf = await callGeminiWithReference(apiKey, refBase64, spec.prompt);
      const pngBuf = postProcessImage(rawBuf, spec);
      const outPath = path.join(ROOT, spec.path);
      fs.mkdirSync(path.dirname(outPath), { recursive: true });
      fs.writeFileSync(outPath, pngBuf);
      return { id: spec.id, ok: true, bytes: pngBuf.length, attempt };
    } catch (err) {
      lastErr = err;
      if (attempt < maxAttempts && isRetryable(err)) {
        const delayMs = 1500 * Math.pow(2, attempt - 1);
        console.warn(
          `[retry ${attempt}/${maxAttempts}] ${spec.id} failed (${err.message}); waiting ${delayMs}ms...`
        );
        await sleep(delayMs);
        continue;
      }
      break;
    }
  }
  return { id: spec.id, ok: false, error: lastErr ? lastErr.message : "Unknown error" };
}

function buildAllSpecs() {
  const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, "utf8"));
  const spriteSpecs = manifest.assets.map((entry) => {
    const prompt = SPRITE_PROMPTS[entry.id];
    if (!prompt) {
      throw new Error(`Missing prompt definition for manifest asset '${entry.id}'`);
    }
    return {
      id: entry.id,
      group: "sprites",
      path: entry.path,
      size: entry.width || 512,
      mode: entry.tileable ? "opaque" : "white_bg_cutout",
      prompt,
    };
  });
  return [...COC_SPECS, ...VFX_SPECS, ...spriteSpecs];
}

function parseArgs(argv) {
  let group = "all";
  let only = null;
  let concurrency = 4;
  for (const arg of argv) {
    if (arg.startsWith("--group=")) group = arg.slice("--group=".length).trim();
    else if (arg.startsWith("--only=")) {
      only = new Set(
        arg
          .slice("--only=".length)
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean)
      );
    } else if (arg.startsWith("--concurrency=")) {
      const n = Number(arg.slice("--concurrency=".length));
      if (Number.isFinite(n) && n >= 1 && n <= 8) concurrency = Math.floor(n);
    }
  }
  return { group, only, concurrency };
}

async function runPool(items, concurrency, worker) {
  const results = new Array(items.length);
  let cursor = 0;

  async function next() {
    while (true) {
      const idx = cursor++;
      if (idx >= items.length) return;
      results[idx] = await worker(items[idx], idx);
    }
  }

  const runners = Array.from({ length: Math.min(concurrency, items.length) }, () => next());
  await Promise.all(runners);
  return results;
}

async function main() {
  const { group, only, concurrency } = parseArgs(process.argv.slice(2));
  const apiKey = resolveApiKey();
  if (!apiKey) {
    console.error("[generate_all_alchemy_assets] Missing valid GEMINI_API_KEY in .env or environment.");
    process.exit(1);
  }
  if (!fs.existsSync(REF_IMAGE_PATH)) {
    console.error(`[generate_all_alchemy_assets] Missing reference image: ${REF_IMAGE_PATH}`);
    process.exit(1);
  }

  const refBase64 = fs.readFileSync(REF_IMAGE_PATH).toString("base64");
  let specs = buildAllSpecs();
  if (group !== "all") {
    specs = specs.filter((s) => s.group === group);
  }
  if (only) {
    specs = specs.filter((s) => only.has(s.id));
  }

  if (specs.length === 0) {
    console.error("[generate_all_alchemy_assets] No matching targets to generate.");
    process.exit(1);
  }

  console.log(
    `[generate_all_alchemy_assets] Starting ${specs.length} targets via ${MODEL_NAME} (concurrency=${concurrency})...`
  );

  let doneCount = 0;
  const results = await runPool(specs, concurrency, async (spec) => {
    const res = await generateWithRetries(apiKey, refBase64, spec, 3);
    doneCount++;
    if (res.ok) {
      console.log(
        `[${doneCount}/${specs.length}] OK ${spec.id} -> ${spec.path} (${(res.bytes / 1024).toFixed(1)} KB)`
      );
    } else {
      console.error(`[${doneCount}/${specs.length}] FAIL ${spec.id}: ${res.error}`);
    }
    return res;
  });

  const failed = results.filter((r) => !r.ok);
  console.log(
    `[generate_all_alchemy_assets] Finished: ${results.length - failed.length}/${results.length} succeeded.`
  );
  if (failed.length > 0) {
    console.error(
      `[generate_all_alchemy_assets] Failed IDs: ${failed.map((f) => f.id).join(",")}`
    );
    process.exit(1);
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}

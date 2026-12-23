// =============================================================================
// src/game-rules.js - Pure Game Rules, Constants & State Calculations
// Zero DOM / Three.js dependencies. Preserves all v2.1 mechanics verbatim.
// =============================================================================
(function () {
  "use strict";

  const SAVE_KEY = "fairy_alchemy_atelier_v2_1";

  // Timing Constants (Guide 03 & Guide 08)
  const STAGES_PER_PHASE = 4;
  const TOTAL_STAGES = 20;
  const FIRST_STAGE_DELAY = 140; // 2 minutes 20 seconds
  const STAGE_BREAK_INTERVAL = 60; // 1 minute rest
  const STAGE_BATTLE_DURATION = 30; // 30 seconds
  const SPAWN_TICK_INTERVAL = 2 / 3; // 1.5 monsters per second
  const BOSS_SPAWN_TICK_INTERVAL = 2.0; // 2 seconds per triple-monster spawn on boss stage
  const NORMAL_SPAWN_COUNT = 1; // 1 monster every 2/3s = 1.5/s
  const LAB_CYCLE_SEC = 0;

  const HERO_SPAWN = { x: 0.0, z: 2.5 };
  const GATE_POS = { x: 18.0, z: 0.0 };
  const HERO_COMBAT_X_MIN = 5.0;
  const HERO_ATTACK_RANGE = 4.5; // +1 tile radius (was 3.5)

  const ITEM_META = {
    ore: { id: "ore", label: "광석", icon: "🪨", sellValue: 10, canDirectSell: true, color: 0x3b82f6 },
    stardust: { id: "stardust", label: "별가루", icon: "✨", sellValue: 0, canDirectSell: false, color: 0xd8b4fe },
    gold: { id: "gold", label: "금", icon: "🪙", sellValue: 300, canDirectSell: true, color: 0xf5b942 },
    star_crystal: { id: "star_crystal", label: "별빛 결정", icon: "💠", sellValue: 0, canDirectSell: false, color: 0x38bdf8 },
    philosopher_stone: { id: "philosopher_stone", label: "현자의 돌", icon: "💎", sellValue: 6000, canDirectSell: true, color: 0xf43f5e },
  };

  const ENERGY_META = {
    1: { key: "dim1", icon: "🔮", name: "1차 차원 에너지", accent: "#c084fc", hex: 0xc084fc },
    2: { key: "dim2", icon: "🔴", name: "2차 차원 에너지", accent: "#ef4444", hex: 0xef4444 },
    3: { key: "dim3", icon: "🌟", name: "3차 차원 에너지", accent: "#facc15", hex: 0xfacc15 },
  };

  const BUILDING_POS = {
    ore_market: { x: -14.8, z: 6.4 },
    gold_kiln: { x: -6.8, z: -4.2 },
    star_crystal_workshop: { x: 13.8, z: 6.4 },
    star_gold_mixer: { x: 12.8, z: -7.8 },
    fairy_shrine: { x: -12.6, z: -10.5 },
    energy_lab: { x: 0.0, z: -13.0 },
    energy_lab_in: { x: -1.6, z: -9.4 },
    energy_lab_tile: { x: 1.6, z: -9.4 },
  };

  const LAB_LEVELS = [
    null,
    { lv: 1, cost: 400, reqGold: 0, reqCrystal: 0, reqStone: 0, reqSkillStage: 0, reqSkillLv: 0, inputType: "stardust", inputAmt: 5, out: { 1: 10 }, desc: "별가루 5 → 🔮 1차 10 (즉시)" },
    { lv: 2, cost: 1500, reqGold: 0, reqCrystal: 0, reqStone: 0, reqSkillStage: 1, reqSkillLv: 2, inputType: "stardust", inputAmt: 5, out: { 1: 15 }, desc: "별가루 5 → 🔮 1차 15 (즉시)" },
    { lv: 3, cost: 3000, reqGold: 10, reqCrystal: 0, reqStone: 0, reqSkillStage: 3, reqSkillLv: 2, inputType: "star_crystal", inputAmt: 2, out: { 2: 10 }, desc: "별빛 결정 2 → 🔴 2차 10 (즉시)" },
    { lv: 4, cost: 5000, reqGold: 20, reqCrystal: 10, reqStone: 0, reqSkillStage: 4, reqSkillLv: 2, inputType: "star_crystal", inputAmt: 2, out: { 2: 20 }, desc: "별빛 결정 2 → 🔴 2차 20 (즉시)" },
    { lv: 5, cost: 20000, reqGold: 0, reqCrystal: 0, reqStone: 5, reqSkillStage: 6, reqSkillLv: 2, inputType: "philosopher_stone", inputAmt: 1, out: { 3: 20 }, desc: "현자의 돌 1 → 🌟 3차 20 (즉시)" },
  ];

  const FAIRY_DEFS = [
    { idx: 0, role: "ore", tier: 1, cost: 50, speed: 5.2, yieldPerHit: 1, title: "1번째 동료 · 조로 (광석)", desc: "광석 채굴 후 금 가마 투입 및 생산된 금 자동 회수 (미건설 시 교역소)" },
    { idx: 1, role: "stardust", tier: 1, cost: 80, speed: 5.2, yieldPerHit: 1, title: "2번째 동료 · 나미 (별가루)", desc: "연구실 Lv.1~2에는 연구실 투입·에너지 회수, Lv.3+ 시 공방 투입·결정 회수 (공방 미건설 시 대기)" },
    { idx: 2, role: "ore", tier: 2, cost: 50, speed: 10.4, yieldPerHit: 2, title: "3번째 동료 · 상디 (광석 ×2)", desc: "이속·채집량 2배! 금 가마 투입 및 생산된 금 자동 회수 (미건설 시 교역소)" },
    { idx: 3, role: "stardust", tier: 2, cost: 120, speed: 10.4, yieldPerHit: 2, title: "4번째 동료 · 쵸파 (별가루 ×2)", desc: "이속·채집량 2배! 연구실·공방 투입 및 생산 자원 자동 회수" },
  ];

  const SPEED_UPGRADE_COST = 100; // 2차 차원 에너지 100개 -> 이동 속도 1.25배
  const FAIRY_SPEED_UPGRADE_COSTS = [
    null,
    { tier: 2, amt: 100, mult: 1.15 },
  ];
  const RESOURCE_SPEED_UPGRADE_COST = 100; // 2차 차원 에너지 100개 -> 광석/별가루 리젠 속도 2배 & 동료 처리 속도 +15%
  const RESOURCE_SPEED_UPGRADE_COSTS = [
    null,
    { tier: 2, amt: 100, mult: 2.0, secText: "2초", fairyMult: 1.15 },
    { tier: 3, amt: 100, mult: 4.0, secText: "1초", fairyMult: 1.3225 },
  ];

  const WALL_SPECS = [
    null,
    { lv: 1, hp: 100, cost: 0, reqGold: 0, reqCrystal: 0 },
    { lv: 2, hp: 200, cost: 2000, reqGold: 0, reqCrystal: 0 },
    { lv: 3, hp: 500, cost: 4000, reqGold: 5, reqCrystal: 0 },
    { lv: 4, hp: 700, cost: 10000, reqGold: 10, reqCrystal: 4 },
    { lv: 5, hp: 1000, cost: 20000, reqGold: 15, reqCrystal: 10 },
  ];
  const REPAIR_COST_PER_HP = 10; // 1 HP = 10💵 (keeps repair economy identical after HP / 10)
  const BAG_CAPS = [15, 30, 50];
  const BAG_UPGRADE_COSTS = [500, 1000];

  const SKILL_LEVEL_NAMES = ["", "일반", "강화"];

  function getSkillLevelLabel(lv) {
    return SKILL_LEVEL_NAMES[lv >= 2 ? 2 : 1] || "일반";
  }

  const SKILL_EVOLUTIONS = [
    null,
    {
      stage: 1, name: "홍련의 불씨", element: "화염 · 순수 불꽃", icon: "🔥", reqLabLv: 0,
      vfxDesc: "타오르는 고열의 화염구를 적에게 발사해 폭발시키는 기초 화염 술식.",
      maxLv: 2, cooldowns: [0, 0.60, 0.50], radius: HERO_ATTACK_RANGE, damages: [0, 30, 50],
      costs: [null, { tier: 0, amt: 0 }, { tier: 1, amt: 80 }],
    },
    {
      stage: 2, name: "질풍의 나선", element: "바람 · 고밀도 회전 기류", icon: "🌪️", reqLabLv: 2,
      vfxDesc: "고밀도로 응축된 차크라 회전 구체(나선환)를 적에게 돌진시켜 갈아낸 뒤 충격파로 터뜨리는 기술.",
      maxLv: 2, cooldowns: [0, 0.55, 0.45], radius: HERO_ATTACK_RANGE, damages: [0, 110, 135],
      costs: [null, { tier: 1, amt: 160 }, { tier: 1, amt: 240 }],
    },
    {
      stage: 3, name: "심연의 수룡", element: "심해 · 격류의 수룡", icon: "🐉", reqLabLv: 2,
      vfxDesc: "적의 발밑에서 수룡이 머리부터 솟구쳐 시계 방향으로 원을 그리며 타격해 거대한 물보라를 터뜨리는 중급 오의.",
      maxLv: 2, cooldowns: [0, 0.50, 0.40], radius: HERO_ATTACK_RANGE, damages: [0, 250, 300],
      costs: [null, { tier: 1, amt: 300 }, { tier: 1, amt: 400 }],
    },
    {
      stage: 4, name: "천공의 벼락", element: "뇌전 · 천둥 벼락", icon: "⚡", reqLabLv: 3,
      vfxDesc: "검푸른 뇌운에서 강렬한 천둥 벼락이 내리꽂혀 적을 강타하는 상위 뇌전 술식.",
      maxLv: 2, cooldowns: [0, 0.45, 0.36], radius: HERO_ATTACK_RANGE, damages: [0, 450, 540],
      costs: [null, { tier: 2, amt: 50 }, { tier: 2, amt: 100 }],
    },
    {
      stage: 5, name: "성운의 붕괴", element: "천체 · 우주 운석 강하", icon: "☄️", reqLabLv: 4,
      vfxDesc: "대기의 원소를 넘어 우주(천체)의 운석을 끌어내려 전장을 초토화.",
      maxLv: 2, cooldowns: [0, 0.40, 0.32], radius: HERO_ATTACK_RANGE, damages: [0, 1000, 1280],
      costs: [null, { tier: 2, amt: 300 }, { tier: 2, amt: 400 }],
    },
    {
      stage: 6, name: "성좌의 심판", element: "성좌 · 신성한 홀리크로스", icon: "✝️", reqLabLv: 4,
      vfxDesc: "하늘의 성좌에서 거대한 황금빛 홀리크로스가 강하해 신성한 빛의 십자가로 심판하는 천체 비술.",
      maxLv: 2, cooldowns: [0, 0.36, 0.28], radius: HERO_ATTACK_RANGE, damages: [0, 2700, 2800],
      costs: [null, { tier: 2, amt: 500 }, { tier: 2, amt: 600 }],
    },
    {
      stage: 7, name: "은하의 소용돌이", element: "차원 · 시공 은하 소용돌이", icon: "🌌", reqLabLv: 5,
      vfxDesc: "보랏빛 은하 차원문이 열리며 별빛 소용돌이가 적을 감싸고 성간 파동을 일으키는 초월 오의.",
      maxLv: 2, cooldowns: [0, 0.30, 0.24], radius: HERO_ATTACK_RANGE, damages: [0, 4500, 4800],
      costs: [null, { tier: 3, amt: 100 }, { tier: 3, amt: 150 }],
    },
    {
      stage: 8, name: "창세 연성술", element: "차원 에너지 + 창조의 빛", icon: "🌠", reqLabLv: 5,
      vfxDesc: "찬란한 일곱 빛깔 무지개 아치와 쏟아지는 별빛 결정이 전장을 정화하는 궁극의 창세 비술.",
      maxLv: 2, cooldowns: [0, 0.22, 0.18], radius: HERO_ATTACK_RANGE, damages: [0, 6600, 7200],
      costs: [null, { tier: 3, amt: 250 }, { tier: 3, amt: 400 }],
    },
  ];

  const PHASE_THEMES = {
    1: { name: "숲속 동물", species: "forest", monsters: [
      { name: "숲 다람쥐", spriteId: "monster_forest_1", hp: 50, spd: 5.25, atk: 0.285, cash: 8, scale: 0.78 },
      { name: "아기 꽃사슴", spriteId: "monster_forest", hp: 100, spd: 5.0, atk: 0.475, cash: 14, scale: 1.08 },
      { name: "도토리 고슴도치", spriteId: "monster_forest_3", hp: 150, spd: 4.75, atk: 0.57, cash: 18, scale: 1.30 },
    ], boss: { name: "고대 숲의 곰왕", spriteId: "boss_forest", hp: 9000, spd: 2.625, atk: 0.7125, cash: 250, scale: 2.55 } },
    2: { name: "오크", species: "orc", monsters: [
      { name: "꼬마 오크 정찰병", spriteId: "monster_orc", hp: 200, spd: 4.875, atk: 0.72, cash: 20, scale: 0.86 },
      { name: "꼬마 오크 주술사", spriteId: "monster_orc_2", hp: 300, spd: 4.125, atk: 1.08, cash: 34, scale: 1.12, ranged: true },
      { name: "꼬마 오크 돌격병", spriteId: "monster_orc_3", hp: 400, spd: 5.375, atk: 1.35, cash: 44, scale: 1.38 },
    ], boss: { name: "대족장 오크 킹", spriteId: "boss_orc", hp: 24000, spd: 2.75, atk: 1.44, cash: 800, scale: 2.75 } },
    3: { name: "좀비", species: "zombie", monsters: [
      { name: "붕대 아기 좀비", spriteId: "monster_zombie_1", hp: 500, spd: 3.75, atk: 1.36, cash: 55, scale: 0.82 },
      { name: "해골 랜턴 꼬마", spriteId: "monster_zombie", hp: 750, spd: 4.0, atk: 1.87, cash: 90, scale: 1.10, ranged: true },
      { name: "호박 유령 꼬마", spriteId: "monster_zombie_3", hp: 1000, spd: 4.5, atk: 2.295, cash: 115, scale: 1.34 },
    ], boss: { name: "네크로 타이탄", spriteId: "boss_zombie", hp: 60000, spd: 2.5, atk: 3.1875, cash: 2000, scale: 2.90 } },
    4: { name: "뱀파이어", species: "vampire", monsters: [
      { name: "핏빛 아기 박쥐", spriteId: "monster_vampire_1", hp: 1500, spd: 6.0, atk: 2.16, cash: 80, scale: 0.80 },
      { name: "꼬마 뱀파이어 귀족", spriteId: "monster_vampire", hp: 2000, spd: 4.75, atk: 2.96, cash: 130, scale: 1.14, ranged: true },
      { name: "장미 뱀파이어 기사", spriteId: "monster_vampire_3", hp: 2500, spd: 5.5, atk: 3.52, cash: 165, scale: 1.42 },
    ], boss: { name: "진조 블러드 로드", spriteId: "boss_vampire", hp: 150000, spd: 3.0, atk: 4.6, cash: 3500, scale: 3.05 } },
    5: { name: "악마", species: "demon", monsters: [
      { name: "가고일", spriteId: "monster_demon_1", hp: 5000, spd: 5.875, atk: 3.3, cash: 150, scale: 0.92 },
      { name: "악령주술사", spriteId: "monster_demon", hp: 7500, spd: 4.875, atk: 4.5, cash: 220, scale: 1.18, ranged: true },
      { name: "데스나이트", spriteId: "monster_demon_3", hp: 10000, spd: 5.25, atk: 5.55, cash: 280, scale: 1.48 },
    ], boss: { name: "심연의 대마왕", spriteId: "boss_demon", hp: 300000, spd: 2.75, atk: 7.875, cash: 10000, scale: 3.30 } },
  };

  function createDefaultState() {
    return {
      gems: 50,
      dim1: 0,
      dim2: 0,
      dim3: 0,
      bagLv: 0,
      speedUpgraded: false,
      fairySpeedLv: 0,
      resourceSpeedLv: 0,
      resourceSpeedUpgraded: false,
      goldKilnBuilt: false,
      starWorkshopBuilt: false,
      mixerBuilt: false,
      labLv: 0,
      fairyCount: 0,
      wallLv: 1,
      gateHp: 100,
      wallHpScaledV2: true,
      wallHpScaleVer: 3,
      skillStage: 1,
      skillLv: 1,
      stage: 1,
      allCleared: false,
      muted: false,
      tutStep: 1,
      tutSoldOre: false,
      resources: {
        ore: 0,
        stardust: 0,
        gold: 0,
        star_crystal: 0,
        philosopher_stone: 0,
      },
      obtained: {
        ore: false,
        stardust: false,
        gold: false,
        star_crystal: false,
        philosopher_stone: false,
        dim1: false,
        dim2: false,
        dim3: false,
      },
      labStored: { 1: 0, 2: 0, 3: 0 },
    };
  }

  function getWallMaxHp(wallLv) {
    const spec = WALL_SPECS[Math.max(1, Math.min(5, wallLv))];
    return spec ? spec.hp : 100;
  }

  function getHeroBagCap(bagLv) {
    return BAG_CAPS[Math.max(0, Math.min(2, bagLv))] || 15;
  }

  function getActiveSkillSpec(skillStage, skillLv) {
    const st = SKILL_EVOLUTIONS[Math.max(1, Math.min(SKILL_EVOLUTIONS.length - 1, skillStage || 1))];
    if (!st) return null;
    const lv = Math.max(1, Math.min(st.maxLv, skillLv || 1));
    return {
      stage: st.stage,
      lv,
      lvLabel: getSkillLevelLabel(lv),
      name: st.name,
      element: st.element,
      icon: st.icon,
      damage: st.damages[lv] || st.damages[1],
      cooldown: st.cooldowns[lv] || st.cooldowns[1],
      radius: st.radius,
    };
  }

  window.GameRules = {
    SAVE_KEY,
    STAGES_PER_PHASE,
    TOTAL_STAGES,
    FIRST_STAGE_DELAY,
    STAGE_BREAK_INTERVAL,
    STAGE_BATTLE_DURATION,
    SPAWN_TICK_INTERVAL,
    BOSS_SPAWN_TICK_INTERVAL,
    NORMAL_SPAWN_COUNT,
    LAB_CYCLE_SEC,
    HERO_SPAWN,
    GATE_POS,
    HERO_COMBAT_X_MIN,
    HERO_ATTACK_RANGE,
    ITEM_META,
    ENERGY_META,
    BUILDING_POS,
    LAB_LEVELS,
    FAIRY_DEFS,
    WALL_SPECS,
    REPAIR_COST_PER_HP,
    BAG_CAPS,
    BAG_UPGRADE_COSTS,
    SPEED_UPGRADE_COST,
    FAIRY_SPEED_UPGRADE_COSTS,
    RESOURCE_SPEED_UPGRADE_COST,
    RESOURCE_SPEED_UPGRADE_COSTS,
    SKILL_LEVEL_NAMES,
    SKILL_EVOLUTIONS,
    PHASE_THEMES,
    createDefaultState,
    getWallMaxHp,
    getHeroBagCap,
    getSkillLevelLabel,
    getActiveSkillSpec,
  };
})();

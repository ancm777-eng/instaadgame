// =============================================================================
// src/game-rules.js - Pure Game Rules, Constants & State Calculations
// Zero DOM / Three.js dependencies. Preserves all v2.1 mechanics verbatim.
// =============================================================================
(function () {
  "use strict";

  const SAVE_KEY = "fairy_alchemy_atelier_v2_1";

  // Timing Constants (Guide 03 & Guide 08)
  const STAGES_PER_PHASE = 3;
  const TOTAL_STAGES = 15;
  const FIRST_STAGE_DELAY = 140; // 2 minutes 20 seconds
  const STAGE_BREAK_INTERVAL = 60; // 1 minute rest
  const STAGE_BATTLE_DURATION = 36; // 36 seconds
  const SPAWN_TICK_INTERVAL = 2 / 3; // 1.5 monsters per second
  const NORMAL_SPAWN_COUNT = 1; // 1 monster every 2/3s = 1.5/s
  const LAB_CYCLE_SEC = 0;

  const HERO_SPAWN = { x: 0.0, z: 2.5 };
  const GATE_POS = { x: 18.0, z: 0.0 };
  const HERO_COMBAT_X_MIN = 5.0;
  const HERO_ATTACK_RANGE = 4.5; // +1 tile radius (was 3.5)

  const ITEM_META = {
    ore: { id: "ore", label: "광석", icon: "⛏️", sellValue: 10, canDirectSell: true, color: 0x3b82f6 },
    stardust: { id: "stardust", label: "별가루", icon: "✨", sellValue: 0, canDirectSell: false, color: 0xd8b4fe },
    gold: { id: "gold", label: "금", icon: "🪙", sellValue: 150, canDirectSell: true, color: 0xf5b942 },
    star_crystal: { id: "star_crystal", label: "별빛 결정", icon: "💠", sellValue: 0, canDirectSell: false, color: 0x38bdf8 },
    philosopher_stone: { id: "philosopher_stone", label: "현자의 돌", icon: "💎", sellValue: 4000, canDirectSell: true, color: 0xf43f5e },
  };

  const ENERGY_META = {
    1: { key: "dim1", icon: "🔮", name: "1차 차원 에너지", accent: "#c084fc", hex: 0xc084fc },
    2: { key: "dim2", icon: "🔴", name: "2차 차원 에너지", accent: "#ef4444", hex: 0xef4444 },
    3: { key: "dim3", icon: "🌟", name: "3차 차원 에너지", accent: "#facc15", hex: 0xfacc15 },
  };

  const BUILDING_POS = {
    ore_market: { x: -14.8, z: 6.4 },
    gold_kiln: { x: -15.0, z: -4.2 },
    star_crystal_workshop: { x: 13.8, z: 6.4 },
    star_gold_mixer: { x: 14.8, z: -7.8 },
    fairy_shrine: { x: -12.6, z: -13.0 },
    energy_lab: { x: 0.0, z: -13.0 },
    energy_lab_in: { x: -4.0, z: -13.0 },
    energy_lab_tile: { x: -4.0, z: -9.0 },
  };

  const LAB_LEVELS = [
    null,
    { lv: 1, cost: 400, reqGold: 0, reqCrystal: 0, reqStone: 0, reqSkillStage: 1, reqSkillLv: 1, reqFairies: 0, inputType: "stardust", inputAmt: 5, out: { 1: 7 }, desc: "별가루 5 → 🔮 1차 7 (즉시)" },
    { lv: 2, cost: 1600, reqGold: 0, reqCrystal: 0, reqStone: 0, reqSkillStage: 1, reqSkillLv: 1, reqFairies: 0, inputType: "stardust", inputAmt: 5, out: { 1: 12 }, desc: "별가루 5 → 🔮 1차 12 (즉시)" },
    { lv: 3, cost: 4500, reqGold: 2, reqCrystal: 0, reqStone: 0, reqSkillStage: 2, reqSkillLv: 3, reqFairies: 2, inputType: "star_crystal", inputAmt: 2, out: { 2: 10 }, desc: "별빛 결정 2 → 🔴 2차 10 (즉시) · 스킬 2단계 Lv.3 + 요정 2기 필요" },
    { lv: 4, cost: 14000, reqGold: 6, reqCrystal: 3, reqStone: 0, reqSkillStage: 2, reqSkillLv: 3, reqFairies: 2, inputType: "star_crystal", inputAmt: 2, out: { 2: 17 }, desc: "별빛 결정 2 → 🔴 2차 17 (즉시)" },
    { lv: 5, cost: 30000, reqGold: 6, reqCrystal: 5, reqStone: 1, reqSkillStage: 4, reqSkillLv: 3, reqFairies: 4, inputType: "philosopher_stone", inputAmt: 1, out: { 3: 17 }, desc: "현자의 돌 1 → 🌟 3차 17 (즉시) · 스킬 4단계 Lv.3 + 요정 4기 필요" },
  ];

  const FAIRY_DEFS = [
    { idx: 0, role: "ore", tier: 1, cost: 50, speed: 5.2, yieldPerHit: 1, title: "1번째 동료 · 조로 (광석)", desc: "광석 채굴 후 금 가마 투입·금 자동 회수 (💵 1,000 이하 시 금 자동 판매, 미건설 시 교역소)" },
    { idx: 1, role: "stardust", tier: 1, cost: 80, speed: 5.2, yieldPerHit: 1, title: "2번째 동료 · 나미 (별가루)", desc: "연구실 Lv.1~2에는 연구실 투입, Lv.3+ 시 공방 투입 (공방 미건설 시 마을 중앙에서 안내하며 대기)" },
    { idx: 2, role: "ore", tier: 2, cost: 50, speed: 10.4, yieldPerHit: 2, title: "3번째 동료 · 상디 (광석 ×2)", desc: "이속·채집량 2배! 금 가마 투입·금 자동 회수 (💵 1,000 이하 시 금 자동 판매, 미건설 시 교역소)" },
    { idx: 3, role: "stardust", tier: 2, cost: 120, speed: 10.4, yieldPerHit: 2, title: "4번째 동료 · 쵸파 (별가루 ×2)", desc: "이속·채집량 2배! 연구실 Lv.3+ & 공방 시 공방 우선 투입" },
  ];

  const SPEED_UPGRADE_COST = 100; // 2차 차원 에너지 100개 -> 이동 속도 1.5배
  const RESOURCE_SPEED_UPGRADE_COST = 100; // 2차 차원 에너지 100개 -> 자원 생산/재생 속도 2배

  const WALL_SPECS = [
    null,
    { lv: 1, hp: 1000, cost: 0, reqGold: 0, reqCrystal: 0 },
    { lv: 2, hp: 2000, cost: 2000, reqGold: 0, reqCrystal: 0 },
    { lv: 3, hp: 3000, cost: 4000, reqGold: 4, reqCrystal: 0 },
    { lv: 4, hp: 4000, cost: 10000, reqGold: 8, reqCrystal: 4 },
    { lv: 5, hp: 5000, cost: 20000, reqGold: 12, reqCrystal: 10 },
  ];
  const BAG_CAPS = [15, 30, 50];
  const BAG_UPGRADE_COSTS = [500, 1000];

  const SKILL_EVOLUTIONS = [
    null,
    {
      stage: 1, name: "홍련의 불씨", element: "화염 · 순수 불꽃", icon: "🔥",
      vfxDesc: "작지만 고밀도로 응축된 순수 불꽃의 씨앗을 쏘아 보내는 기초 술식.",
      maxLv: 3, cooldowns: [0, 0.70, 0.54, 0.40], radius: HERO_ATTACK_RANGE, damages: [0, 48, 72, 108],
      costs: [null, { tier: 0, amt: 0 }, { tier: 1, amt: 40 }, { tier: 1, amt: 60 }],
    },
    {
      stage: 2, name: "질풍의 나선", element: "바람 · 고밀도 회전 기류", icon: "🌪️",
      vfxDesc: "전방에 고밀도로 회전하는 소형 기류 구체를 형성해 꿰뚫는 기술.",
      maxLv: 3, cooldowns: [0, 0.65, 0.49, 0.36], radius: HERO_ATTACK_RANGE, damages: [0, 260, 380, 540],
      costs: [null, { tier: 1, amt: 80 }, { tier: 1, amt: 90 }, { tier: 1, amt: 140 }],
    },
    {
      stage: 3, name: "심연의 수룡", element: "심해 · 격류의 수룡", icon: "🐉",
      vfxDesc: "깊은 바다의 격류가 거대한 용의 형상을 이루며 적을 집어삼키는 중급 오의.",
      maxLv: 3, cooldowns: [0, 0.60, 0.45, 0.33], radius: HERO_ATTACK_RANGE, damages: [0, 1300, 1900, 2700],
      costs: [null, { tier: 2, amt: 50 }, { tier: 2, amt: 60 }, { tier: 2, amt: 100 }],
    },
    {
      stage: 4, name: "천공의 뇌전선풍", element: "폭풍 + 뇌전 · 진화 나선", icon: "⚡",
      vfxDesc: "2단계의 '나선(회오리)'이 하늘의 뇌전과 결합해, 거대한 번개 폭풍의 소용돌이로 진화한 상위 술식.",
      maxLv: 3, cooldowns: [0, 0.55, 0.42, 0.30], radius: HERO_ATTACK_RANGE, damages: [0, 6200, 9000, 13000],
      costs: [null, { tier: 2, amt: 100 }, { tier: 2, amt: 110 }, { tier: 2, amt: 160 }],
    },
    {
      stage: 5, name: "성운의 붕괴", element: "천체 · 우주 운석 강하", icon: "☄️",
      vfxDesc: "대기의 원소를 넘어 우주(천체)의 운석을 끌어내려 전장을 초토화.",
      maxLv: 3, cooldowns: [0, 0.50, 0.38, 0.27], radius: HERO_ATTACK_RANGE, damages: [0, 28000, 41000, 60000],
      costs: [null, { tier: 3, amt: 50 }, { tier: 3, amt: 60 }, { tier: 3, amt: 100 }],
    },
    {
      stage: 6, name: "창세 연성술", element: "차원 에너지 + 창조의 빛", icon: "🌠",
      vfxDesc: "은하수 빛 전장 + 3축 입체 마법진 + 작은 우주 탄생 초신성 폭발",
      maxLv: 1, cooldowns: [0, 0.24], radius: HERO_ATTACK_RANGE, damages: [0, 125000],
      costs: [null, { tier: 3, amt: 160 }],
    },
  ];

  const PHASE_THEMES = {
    1: { name: "숲속 동물", species: "forest", monsters: [
      { name: "숲 다람쥐", spriteId: "monster_forest_1", hp: 60, spd: 4.2, atk: 3, cash: 8, scale: 0.85 },
      { name: "아기 꽃사슴", spriteId: "monster_forest", hp: 135, spd: 4.0, atk: 5, cash: 14, scale: 1.0 },
      { name: "도토리 고슴도치", spriteId: "monster_forest_3", hp: 210, spd: 3.8, atk: 6, cash: 18, scale: 0.95 },
    ], boss: { name: "고대 숲의 곰왕", spriteId: "boss_forest", hp: 4800, spd: 2.1, atk: 15, cash: 250, scale: 2.3 } },
    2: { name: "오크", species: "orc", monsters: [
      { name: "꼬마 오크 정찰병", spriteId: "monster_orc", hp: 576, spd: 3.9, atk: 8, cash: 20, scale: 0.92 },
      { name: "꼬마 오크 주술사", spriteId: "monster_orc_2", hp: 1296, spd: 3.3, atk: 12, cash: 34, scale: 1.0, ranged: true },
      { name: "꼬마 오크 멧돼지", spriteId: "monster_orc_3", hp: 1950, spd: 4.3, atk: 15, cash: 44, scale: 1.04 },
    ], boss: { name: "대족장 오크 킹", spriteId: "boss_orc", hp: 32400, spd: 2.2, atk: 32, cash: 800, scale: 2.45 } },
    3: { name: "좀비", species: "zombie", monsters: [
      { name: "붕대 아기 좀비", spriteId: "monster_zombie_1", hp: 3713, spd: 3.0, atk: 16, cash: 55, scale: 0.94 },
      { name: "해골 랜턴 꼬마", spriteId: "monster_zombie", hp: 8100, spd: 3.2, atk: 22, cash: 90, scale: 1.02, ranged: true },
      { name: "호박 유령 강아지", spriteId: "monster_zombie_3", hp: 12200, spd: 3.6, atk: 27, cash: 115, scale: 1.0 },
    ], boss: { name: "네크로 타이탄", spriteId: "boss_zombie", hp: 281250, spd: 2.0, atk: 75, cash: 2000, scale: 2.6 } },
    4: { name: "뱀파이어", species: "vampire", monsters: [
      { name: "핏빛 아기 박쥐", spriteId: "monster_vampire_1", hp: 19890, spd: 4.8, atk: 27, cash: 80, scale: 0.9 },
      { name: "꼬마 뱀파이어 귀족", spriteId: "monster_vampire", hp: 44625, spd: 3.8, atk: 37, cash: 130, scale: 1.04, ranged: true },
      { name: "장미 늑대 사역마", spriteId: "monster_vampire_3", hp: 66000, spd: 4.4, atk: 44, cash: 165, scale: 1.05 },
    ], boss: { name: "진조 블러드 로드", spriteId: "boss_vampire", hp: 1173000, spd: 2.4, atk: 115, cash: 3500, scale: 2.75 } },
    5: { name: "악마", species: "demon", monsters: [
      { name: "심연 아기 임프", spriteId: "monster_demon_1", hp: 114000, spd: 4.7, atk: 44, cash: 150, scale: 0.95 },
      { name: "별불꽃 꼬마 마도사", spriteId: "monster_demon", hp: 246000, spd: 3.9, atk: 60, cash: 220, scale: 1.08, ranged: true },
      { name: "용암 아기 드래곤", spriteId: "monster_demon_3", hp: 360000, spd: 4.2, atk: 74, cash: 280, scale: 1.12 },
    ], boss: { name: "심연의 대마왕", spriteId: "boss_demon", hp: 7200000, spd: 2.2, atk: 210, cash: 10000, scale: 3.0 } },
  };

  function createDefaultState() {
    return {
      gems: 50,
      dim1: 0,
      dim2: 0,
      dim3: 0,
      bagLv: 0,
      speedUpgraded: false,
      resourceSpeedUpgraded: false,
      goldKilnBuilt: false,
      starWorkshopBuilt: false,
      mixerBuilt: false,
      labLv: 0,
      fairyCount: 0,
      wallLv: 1,
      gateHp: 1000,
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
    return spec ? spec.hp : 1000;
  }

  function getHeroBagCap(bagLv) {
    return BAG_CAPS[Math.max(0, Math.min(2, bagLv))] || 15;
  }

  function getActiveSkillSpec(skillStage, skillLv) {
    const st = SKILL_EVOLUTIONS[Math.max(1, Math.min(6, skillStage || 1))];
    if (!st) return null;
    const lv = Math.max(1, Math.min(st.maxLv, skillLv || 1));
    return {
      stage: st.stage,
      lv,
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
    BAG_CAPS,
    BAG_UPGRADE_COSTS,
    SPEED_UPGRADE_COST,
    RESOURCE_SPEED_UPGRADE_COST,
    SKILL_EVOLUTIONS,
    PHASE_THEMES,
    createDefaultState,
    getWallMaxHp,
    getHeroBagCap,
    getActiveSkillSpec,
  };
})();

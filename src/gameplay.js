// =============================================================================
// src/gameplay.js - Fairy Alchemy Atelier v2.1
// Guides 01~04 Implementation: 5 Resources, 4 Buildings + 4x 1-Tile Storages,
// Monggle Energy Lab (Lv.1~5), 4 Fairies, 5-Tier Wall + Repair,
// 25-Stage / 5-Phase Defense, and 6-Stage Skill Evolution + 3D VFX
// =============================================================================

(function () {
  "use strict";

  const GR = (typeof window !== "undefined" && window.GameRules) || null;
  const SAVE_KEY = GR ? GR.SAVE_KEY : "fairy_alchemy_atelier_v2_1";

  // Timing Constants (Guide 03 & Guide 08)
  const STAGES_PER_PHASE = GR && GR.STAGES_PER_PHASE ? GR.STAGES_PER_PHASE : 4;
  const TOTAL_STAGES = GR ? GR.TOTAL_STAGES : 20;
  const FIRST_STAGE_DELAY = GR ? GR.FIRST_STAGE_DELAY : 90;
  const STAGE_BREAK_INTERVAL = GR ? GR.STAGE_BREAK_INTERVAL : 60;
  const STAGE_BATTLE_DURATION = GR ? GR.STAGE_BATTLE_DURATION : 30;
  const SPAWN_TICK_INTERVAL = GR ? GR.SPAWN_TICK_INTERVAL : 2 / 3;
  const BOSS_SPAWN_TICK_INTERVAL = GR && GR.BOSS_SPAWN_TICK_INTERVAL ? GR.BOSS_SPAWN_TICK_INTERVAL : 2.0;
  const NORMAL_SPAWN_COUNT = GR ? GR.NORMAL_SPAWN_COUNT : 1;
  const LAB_CYCLE_SEC = GR ? GR.LAB_CYCLE_SEC : 0;

  const HERO_SPAWN = GR ? GR.HERO_SPAWN : { x: 0.0, z: 2.5 };
  const GATE_POS = GR ? GR.GATE_POS : { x: 18.0, z: 0.0 };
  const HERO_COMBAT_X_MIN = GR ? GR.HERO_COMBAT_X_MIN : 5.0;
  const HERO_ATTACK_RANGE = GR ? GR.HERO_ATTACK_RANGE : 4.5;

  const ARCANE_SVGS = {
    ore: `<svg viewBox="0 0 24 24"><polygon points="6,19 3,13 7,7 14,5 21,10 19,18" fill="#475569"/><polygon points="11,6 16,9 14,15 9,12" fill="#38bdf8"/><polygon points="5,13 9,11 10,16 6,17" fill="#7dd3fc"/></svg>`,
    stardust: `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3" fill="#d8b4fe"/><circle cx="7" cy="9" r="2.2" fill="#a855f7"/><circle cx="16.5" cy="8.5" r="2.1" fill="#fef08a"/><circle cx="15.5" cy="16" r="2.4" fill="#c084fc"/><circle cx="7.5" cy="16.5" r="1.7" fill="#fde047"/></svg>`,
    gold: `<svg viewBox="0 0 24 24"><polygon points="6,8 18,8 21,16 3,16" fill="#f59e0b"/><polygon points="8,8 16,8 18,12 6,12" fill="#fef08a"/><polygon points="3,16 21,16 19,19 5,19" fill="#b45309"/></svg>`,
    star_crystal: `<svg viewBox="0 0 24 24"><polygon points="12,2 20,10 12,22 4,10" fill="#06b6d4"/><polygon points="12,2 20,10 12,13" fill="#67e8f9"/><polygon points="12,2 12,13 4,10" fill="#cffafe"/><polygon points="12,13 20,10 12,22" fill="#0284c7"/></svg>`,
    philosopher_stone: `<svg viewBox="0 0 24 24"><circle cx="12" cy="13" r="8.5" stroke="#facc15" stroke-width="2.2" fill="none"/><polygon points="12,2.5 14,6 10,6" fill="#fde047"/><circle cx="12" cy="13" r="5" fill="#f43f5e"/><circle cx="10.5" cy="11.5" r="1.7" fill="#ffe4e6" opacity="0.85"/></svg>`,
    bag: `<svg viewBox="0 0 24 24"><path d="M7 8c0-2.5 2.2-4.5 5-4.5S17 5.5 17 8" fill="none" stroke="#fde047" stroke-width="2" stroke-linecap="round"/><rect x="4" y="8" width="16" height="13" rx="4" fill="#b45309"/><path d="M4 11.5h16" stroke="#fde047" stroke-width="2"/><rect x="10" y="10" width="4" height="3.5" rx="1" fill="#fef08a"/></svg>`,
    kiln: `<svg viewBox="0 0 24 24"><path d="M4 20h16v-7a8 8 0 0 0-16 0v7z" fill="#b45309" stroke="#facc15" stroke-width="1.5"/><path d="M12 10c2 2.5 3 4.2 3 6a3 3 0 0 1-6 0c0-1.8 1-3.5 3-6z" fill="#fb923c"/><circle cx="12" cy="16.5" r="1.4" fill="#fef08a"/></svg>`,
    workshop: `<svg viewBox="0 0 24 24"><polygon points="12,3 18,9 12,15 6,9" fill="#38bdf8"/><polygon points="12,3 18,9 12,9" fill="#e0f2fe"/><path d="M4 17h16l-2 4H6l-2-4z" fill="#6366f1"/></svg>`,
    mixer: `<svg viewBox="0 0 24 24"><polygon points="12,2 14.9,8.3 21.8,9.2 16.7,14 18,20.9 12,17.5 6,20.9 7.3,14 2.2,9.2 9.1,8.3" fill="#facc15" stroke="#b45309" stroke-width="1.4" stroke-linejoin="round"/><polygon points="12,4.5 13.9,9 18.6,9.6 15.1,12.9 16,17.5 12,15.2 8,17.5 8.9,12.9 5.4,9.6 10.1,9" fill="#fef08a" opacity="0.6"/></svg>`,
    lab: `<svg viewBox="0 0 24 24"><ellipse cx="12" cy="12" rx="9.5" ry="4.5" transform="rotate(-25 12 12)" fill="none" stroke="#f7dca1" stroke-width="1.7"/><circle cx="12" cy="12" r="5" fill="#7e22ce"/><circle cx="10.5" cy="10.5" r="1.8" fill="#e9d5ff"/></svg>`,
    fairy: `<svg viewBox="0 0 24 24"><path d="M12 13C8 6 3 6 4 11c1 3 5 3 8 2zm0 0c4-7 9-7 8-2-1 3-5 3-8 2z" fill="#f472b6"/><path d="M12 13c-3 2-5 5-3 7 2 1 3-3 3-7zm0 0c3 2 5 5 3 7-2 1-3-3-3-7z" fill="#fbcfe8"/><polygon points="12,3 13.2,6 16,6.5 13.8,8.5 14.5,11 12,9.5 9.5,11 10.2,8.5 8,6.5 10.8,6" fill="#fef08a"/></svg>`,
    wall: `<svg viewBox="0 0 24 24"><path d="M12 2L4 5.5v6c0 5.2 3.4 9.7 8 10.8 4.6-1.1 8-5.6 8-10.8v-6L12 2z" fill="#475569" stroke="#f7dca1" stroke-width="1.8"/><path d="M7 9h2v2h2V9h2v2h2V9h2v4H7V9z" fill="#cbd5e1"/></svg>`,
    repair: `<svg viewBox="0 0 24 24"><path d="M14.7 6.3a4 4 0 0 0-5.4 5.4l-5.6 5.6 2 2 5.6-5.6a4 4 0 0 0 5.4-5.4l-2.3 2.3-2-2 2.3-2.3z" fill="#fde047"/><path d="M5 6l3-3 3 3-1.5 1.5L19 17l-2 2-9.5-9.5L6 11z" fill="#cbd5e1" opacity="0.85"/></svg>`,
    speed: `<svg viewBox="0 0 24 24"><path d="M13 2L4 14h6l-1 8 9-12h-6z" fill="#f87171" stroke="#fecaca" stroke-width="1.2"/><circle cx="17.5" cy="6.5" r="2.2" fill="#fde047"/></svg>`,
    resource_speed: `<svg viewBox="0 0 24 24"><polygon points="12,2 19,9 12,22 5,9" fill="#38bdf8" stroke="#bae6fd" stroke-width="1.3"/><path d="M9 11l3-4 3 4h-2v5h-2v-5H9z" fill="#fef08a"/></svg>`,
  };

  function getArcaneIconHtml(key, extraClass = "") {
    const svg = ARCANE_SVGS[key];
    if (!svg) return key;
    if (!extraClass) return svg;
    return svg.replace("<svg ", `<svg class="${extraClass}" `);
  }

  // Pure Game Rules Aliases (sourced from window.GameRules when loaded)
  const ITEM_META = GR.ITEM_META;
  const ENERGY_META = GR.ENERGY_META;
  const BUILDING_POS = GR.BUILDING_POS;
  const LAB_LEVELS = GR.LAB_LEVELS;
  const FAIRY_DEFS = GR.FAIRY_DEFS;
  const WALL_SPECS = GR.WALL_SPECS;
  const REPAIR_COST_PER_HP = (GR && GR.REPAIR_COST_PER_HP) || 10;
  const BAG_CAPS = GR.BAG_CAPS;
  const BAG_UPGRADE_COSTS = GR.BAG_UPGRADE_COSTS;
  const SPEED_UPGRADE_COST = GR.SPEED_UPGRADE_COST || 100;
  const FAIRY_SPEED_UPGRADE_COSTS = GR.FAIRY_SPEED_UPGRADE_COSTS || [null, { tier: 2, amt: 100, mult: 1.15 }];
  const RESOURCE_SPEED_UPGRADE_COST = GR.RESOURCE_SPEED_UPGRADE_COST || 100;
  const RESOURCE_SPEED_UPGRADE_COSTS = GR.RESOURCE_SPEED_UPGRADE_COSTS || [null, { tier: 2, amt: 100, mult: 2.0, secText: "2초", fairyMult: 1.15 }, { tier: 3, amt: 100, mult: 4.0, secText: "1초", fairyMult: 1.3225 }];
  const SKILL_EVOLUTIONS = GR.SKILL_EVOLUTIONS;
  const getSkillLevelLabel = GR.getSkillLevelLabel || ((lv) => (lv >= 2 ? "강화" : "일반"));
  const PHASE_THEMES = GR.PHASE_THEMES;

  function createDefaultState() {
    return GR.createDefaultState();
  }

  let state = createDefaultState();

  const player = {
    x: HERO_SPAWN.x,
    z: HERO_SPAWN.z,
    vx: 0,
    vz: 0,
    rotY: 0,
    swingTimer: 0,
    swingDuration: 0.14,
    bags: { ore: [], star: [] },
    backVisuals: [],
    harvestCooldown: 0,
    transferCooldown: 0,
  };

  const input = { keys: new Set(), joyX: 0, joyY: 0, joyActive: false, joyId: null, originX: 0, originY: 0 };

  const runtime = {
    time: 0,
    farmNodes: [],
    storages: {},
    buildings: {},
    labTile: null,
    labTiles: {},
    labInputQueue: [],
    labInputVisuals: [],
    labProgress: 0,
    fairies: [],
    stepPads: [],
    monsters: [],
    projectiles: [],
    fxMeshes: [],
    flyingBricks: [],
    popAnims: [],
    dustTimer: 0,
    skillCooldown: 0,
    stageActive: false,
    stageTimer: FIRST_STAGE_DELAY,
    stageSnapshot: null,
    battleElapsed: 0,
    spawnTickTimer: 0,
    finalSpawnDone: false,
    bossMobCursor: 0,
    gameOver: false,
    shopOpen: false,
    shopTab: "wall",
    highlightCardId: null,
    reqBuildingTarget: null,
    guideTargetOverride: null,
    hasActiveTileHint: false,
    tileEdgeFlags: {},
    toastTimer: 0,
    missingResTimer: 0,
    missingResCd: 0,
    tutPopupTimer: 0,
    lastShownTutStep: 0,
    tutorialRing: null,
    lastHudSync: 0,
    autoSaveTimer: 0,
    _pendingWorldRestore: null,
    _lastHbfKey: "",
    _lastHbfPosKey: "",
    _lastShopKey: "",
    _lastGuideStep: "",
    _lastGuideText: "",
    mixerFlyVfxCd: 0,
    labProdFxCd: 0,
    transferSfxCd: 0,
    _hintState: { visible: false, ico: "", title: "", src: "" },
    philosopherHalo: null,
    sageAuraRing: null,
    attackRangeRing: null,
    genesisTimer: 0,
    _dmgFloatCountThisCast: 0,
    floatingTexts: [],
    floatPool: [],
    floatPoolCursor: 0,
  };

  const sceneObjs = { hero: null, gate: null };
  let _initialized = false;
  let _worldBuilt = false;
  let _skipSaveOnUnload = false;
  let _domBound = false;
  let _domAbortController = null;
  let _rafId = null;
  let _lastRafTs = 0;

  // ---------------------------------------------------------------------------
  // Audio Helper
  // ---------------------------------------------------------------------------
  let _audioCtx = null;
  let _lastToneTs = 0;
  let _lastToneFreq = 0;
  function playTone(freq, dur = 0.08, type = "sine", gainVal = 0.10) {
    if (state.muted || typeof window === "undefined") return;
    const nowMs = typeof performance !== "undefined" ? performance.now() : Date.now();
    if (Math.abs(freq - _lastToneFreq) < 1 && nowMs - _lastToneTs < 35) return;
    _lastToneTs = nowMs;
    _lastToneFreq = freq;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      if (!_audioCtx) _audioCtx = new AC();
      if (_audioCtx.state === "suspended") _audioCtx.resume();
      const now = _audioCtx.currentTime;
      const osc = _audioCtx.createOscillator();
      const gain = _audioCtx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(Math.max(0.001, gainVal * 2.0), now);
      gain.gain.exponentialRampToValueAtTime(0.0004, now + dur);
      osc.connect(gain);
      gain.connect(_audioCtx.destination);
      osc.onended = () => {
        try {
          osc.disconnect();
          gain.disconnect();
        } catch (e) {}
      };
      osc.start(now);
      osc.stop(now + dur + 0.02);
    } catch (e) {}
  }

  function showToast(msg) {
    runtime.toastTimer = 2.6;
    const el = document.getElementById("toast-banner");
    if (el) {
      el.textContent = msg;
      el.classList.add("show");
    }
  }

  const RESOURCE_SOURCES = {
    ore: "남서쪽 ⛏️ 광석 채집장 또는 동료 채집",
    stardust: "남동쪽 ✨ 별가루 채집장 또는 동료 채집",
    gold: "🔥 금 나와라 뚝딱 가마 (제작 후 수거)",
    star_crystal: "✨ 별가루 뭉치기 공방 (제작 후 수거)",
    philosopher_stone: "⭐ 우주최강 금별 믹서기 (제작 후 수거)",
  };

  let _hintDom = null;
  function getHintDom() {
    if (typeof document === "undefined") return null;
    if (!_hintDom) {
      const el = document.getElementById("missing-resource-popup");
      if (!el) return null;
      _hintDom = {
        el,
        icoEl: document.getElementById("mrp-ico"),
        titleEl: document.getElementById("mrp-title"),
        srcEl: document.getElementById("mrp-src"),
      };
    }
    return _hintDom;
  }

  function syncHintPopup(visible, ico = "", title = "", src = "") {
    const dom = getHintDom();
    if (!dom) return;
    const hs = runtime._hintState;
    if (!visible) {
      if (hs.visible) {
        dom.el.classList.remove("show");
        hs.visible = false;
      }
      return;
    }
    if (ico !== hs.ico) {
      hs.ico = ico;
      if (dom.icoEl) {
        if (ico === "🪨") dom.icoEl.innerHTML = getArcaneIconHtml("ore", "svg-cur");
        else if (ico === "💎") dom.icoEl.innerHTML = getArcaneIconHtml("philosopher_stone", "svg-cur");
        else dom.icoEl.textContent = ico;
      }
    }
    if (title !== hs.title) {
      hs.title = title;
      if (dom.titleEl) dom.titleEl.textContent = title;
    }
    if (src !== hs.src) {
      hs.src = src;
      if (dom.srcEl) dom.srcEl.textContent = src;
    }
    if (!hs.visible) {
      dom.el.classList.add("show");
      hs.visible = true;
    }
  }

  function showMissingResourcePopup(itemType) {
    if (runtime.missingResCd > 0) return;
    const meta = ITEM_META[itemType];
    const src = RESOURCE_SOURCES[itemType];
    if (!meta || !src) return;
    runtime.missingResCd = 1.6;
    runtime.missingResTimer = 2.2;
    syncHintPopup(true, meta.icon, `${meta.label}이(가) 없습니다!`, `얻는 곳: ${src}`);
  }

  function ensureFloatPool() {
    if (runtime.floatPool.length > 0 || typeof document === "undefined") return;
    const overlay = document.getElementById("fx-overlay");
    if (!overlay) return;
    for (let i = 0; i < 24; i++) {
      const div = document.createElement("div");
      div.className = "float-txt";
      div.style.animation = "none";
      div.style.display = "none";
      overlay.appendChild(div);
      runtime.floatPool.push({ el: div, active: false, x: 0, y: 0, life: 0, maxLife: 1.0 });
    }
  }

  function spawnFloatingText(x, y, z, text, color = "#f7dca1") {
    if (!window.Engine || typeof document === "undefined") return;
    ensureFloatPool();
    if (runtime.floatPool.length === 0) return;
    const pos = window.Engine.worldToScreen({ x, y, z });
    const slot = runtime.floatPool[runtime.floatPoolCursor % runtime.floatPool.length];
    runtime.floatPoolCursor = (runtime.floatPoolCursor + 1) % runtime.floatPool.length;
    slot.active = true;
    slot.life = 0;
    slot.maxLife = 1.0;
    slot.x = pos.x;
    slot.y = pos.y;
    slot.el.textContent = text;
    slot.el.style.color = color;
    slot.el.style.left = `${pos.x}px`;
    slot.el.style.top = `${pos.y}px`;
    slot.el.style.opacity = "1";
    slot.el.style.transform = "translate3d(-50%, -20%, 0) scale(1)";
    slot.el.style.display = "block";
  }

  // ---------------------------------------------------------------------------
  // Helpers: Phase, Wall, Bag, Lab, Skill
  // ---------------------------------------------------------------------------
  function getCurrentPhase() {
    return Math.min(5, Math.ceil(state.stage / STAGES_PER_PHASE));
  }

  function getWallMaxHp() {
    return GR ? GR.getWallMaxHp(state.wallLv) : 100;
  }

  function getHeroBagCap() {
    return GR ? GR.getHeroBagCap(state.bagLv) : 15;
  }

  function getResourceSpeedLevel() {
    return Math.max(0, Math.min(2, state.resourceSpeedLv != null ? state.resourceSpeedLv : (state.resourceSpeedUpgraded ? 1 : 0)));
  }

  function getResourceFairySpeedMult() {
    return Math.pow(1.15, getResourceSpeedLevel());
  }

  function getBagKeyForItem(type) {
    return type === "stardust" || type === "star_crystal" ? "star" : "ore";
  }

  function getBagForItem(type) {
    return player.bags[getBagKeyForItem(type)];
  }

  function canAddToBag(type) {
    return getBagForItem(type).length < getHeroBagCap();
  }

  function markObtained(key) {
    if (!state.obtained) state.obtained = createDefaultState().obtained;
    if (key in state.obtained) state.obtained[key] = true;
  }

  function hasObtained(key) {
    return Boolean(state.obtained && state.obtained[key]);
  }

  function addToBag(type) {
    markObtained(type);
    getBagForItem(type).push(type);
  }

  function takeFromBag(type) {
    const bag = getBagForItem(type);
    const idx = bag.indexOf(type);
    if (idx === -1) return false;
    bag.splice(idx, 1);
    return true;
  }

  function consumeResource(type) {
    if (takeFromBag(type)) return true;
    if (state.resources && state.resources[type] > 0) {
      state.resources[type] -= 1;
      return true;
    }
    return false;
  }

  function getTotalBagCount() {
    return player.bags.ore.length + player.bags.star.length;
  }

  function countInBags(type) {
    const bag = getBagForItem(type);
    let c = 0;
    for (let i = 0; i < bag.length; i++) if (bag[i] === type) c++;
    return c;
  }

  function getTotalItemCount(type) {
    return countInBags(type) + ((state.resources && state.resources[type]) || 0);
  }

  function consumeMultipleResources(type, amt) {
    if (amt <= 0) return true;
    if (getTotalItemCount(type) < amt) return false;
    for (let i = 0; i < amt; i++) {
      if (!consumeResource(type)) return false;
    }
    return true;
  }

  function getWallHpDisplayNum(hp, maxHp) {
    const v = Math.max(0, Number(hp) || 0);
    if (v <= 0) return 0;
    const cap = maxHp != null ? Math.round(maxHp) : null;
    if (cap != null && v >= cap - 1e-6) return cap;
    const floored = Math.floor(v + 1e-9);
    return Math.max(1, cap != null ? Math.min(cap - 1, floored) : floored);
  }

  function formatHpNum(v) {
    return Math.round(Math.max(0, Number(v) || 0)).toLocaleString();
  }

  function getRepairUnit() {
    return getCurrentPhase() * 10; // Phase 1~5: 10~50 HP per click
  }

  function getRepairUnitCost() {
    return getRepairUnit() * REPAIR_COST_PER_HP; // Phase 1~5: 100~500💵 (1 HP = 10💵)
  }

  function getFullRepairCost() {
    const missing = Math.max(0, getWallMaxHp() - state.gateHp);
    if (missing <= 1e-6) return 0;
    return Math.max(getRepairUnitCost(), Math.ceil(missing * REPAIR_COST_PER_HP));
  }

  function migrateWallHpScale(targetState) {
    if (!targetState) return;
    const maxHp = GR ? GR.getWallMaxHp(targetState.wallLv || 1) : 100;
    const ver = Number(targetState.wallHpScaleVer) || 0;
    if (ver < 3) {
      if (typeof targetState.gateHp === "number" && targetState.gateHp > 0) {
        if (targetState.wallHpScaledV2) {
          // V2 (÷100) -> V3 (÷10): ×10
          targetState.gateHp = Math.min(maxHp, targetState.gateHp * 10);
        } else {
          // V1 (original) -> V3 (÷10): ÷10
          targetState.gateHp = Math.min(maxHp, targetState.gateHp / 10);
        }
      }
      targetState.wallHpScaledV2 = true;
      targetState.wallHpScaleVer = 3;
    }
    if (typeof targetState.gateHp === "number" && targetState.gateHp > maxHp) {
      targetState.gateHp = maxHp;
    }
  }

  function canUpgradeLab() {
    if (state.labLv >= 5) return { ok: false, reason: "MAX", missingType: null };
    const next = LAB_LEVELS[state.labLv + 1];
    if (next.reqSkillStage > 0) {
      const reqLv = next.reqSkillLv || 2;
      const hasSkill = state.skillStage > next.reqSkillStage || (state.skillStage === next.reqSkillStage && state.skillLv >= reqLv);
      if (!hasSkill) {
        const reqDef = SKILL_EVOLUTIONS[next.reqSkillStage];
        const reqLvLabel = getSkillLevelLabel(reqLv);
        return {
          ok: false,
          reason: `스킬 ${next.reqSkillStage}단계 ${reqLvLabel} 필요`,
          missingType: "skill",
          reqSkillStage: next.reqSkillStage,
          reqSkillLv: reqLv,
          reqSkillName: reqDef ? reqDef.name : `${next.reqSkillStage}단계`,
        };
      }
    }
    if (state.gems < next.cost) {
      return { ok: false, reason: `💵 ${next.cost.toLocaleString()}`, missingType: "cash" };
    }
    if (next.reqGold > 0 && getTotalItemCount("gold") < next.reqGold) {
      return { ok: false, reason: `🪙 금 ${next.reqGold} 필요`, missingType: "gold" };
    }
    if (next.reqCrystal > 0 && getTotalItemCount("star_crystal") < next.reqCrystal) {
      return { ok: false, reason: `💠 결정 ${next.reqCrystal} 필요`, missingType: "star_crystal" };
    }
    if (next.reqStone > 0 && getTotalItemCount("philosopher_stone") < next.reqStone) {
      return { ok: false, reason: `💎 현자의 돌 ${next.reqStone} 필요`, missingType: "philosopher_stone" };
    }
    return { ok: true, next, missingType: null };
  }

  function getSkillCooldown(def, lv = state.skillLv) {
    if (!def) return 0.7;
    const arr = def.cooldowns;
    if (Array.isArray(arr) && arr.length > 0) {
      return arr[Math.min(arr.length - 1, Math.max(1, lv || 1))] || arr[1] || 0.7;
    }
    return def.cooldown || 0.7;
  }

  function getNextSkillUpgradeSpec() {
    const cur = SKILL_EVOLUTIONS[state.skillStage];
    if (!cur) return null;
    if (state.skillLv < cur.maxLv) {
      const nextLv = state.skillLv + 1;
      const cost = cur.costs[nextLv];
      return { action: "levelup", targetStage: state.skillStage, targetLv: nextLv, cost, title: `${cur.stage}단계 [${cur.name}] ${getSkillLevelLabel(nextLv)}` };
    }
    if (state.skillStage < SKILL_EVOLUTIONS.length - 1) {
      const nextDef = SKILL_EVOLUTIONS[state.skillStage + 1];
      const cost = nextDef.costs[1];
      return { action: "evolve", targetStage: nextDef.stage, targetLv: 1, cost, title: `${nextDef.stage}단계 [${nextDef.name}] 스킬 진화!` };
    }
    return { action: "max", title: "최종 창세 연성술 완성" };
  }

  function getEnergyAmount(tier) {
    return tier === 1 ? state.dim1 : tier === 2 ? state.dim2 : tier === 3 ? state.dim3 : 0;
  }

  function addEnergyAmount(tier, amt) {
    if (amt > 0) markObtained(`dim${tier}`);
    if (tier === 1) state.dim1 = Math.max(0, state.dim1 + amt);
    else if (tier === 2) state.dim2 = Math.max(0, state.dim2 + amt);
    else if (tier === 3) state.dim3 = Math.max(0, state.dim3 + amt);
  }

  function getLabStepPadPos() {
    if (state.labLv <= 0) {
      // Initial build pad: south of the lab
      return { x: BUILDING_POS.energy_lab.x, z: BUILDING_POS.energy_lab.z + 3.6 };
    }
    // Level-up pad (Lv.2+): to the right of the collection tile
    return { x: BUILDING_POS.energy_lab_tile.x + 3.2, z: BUILDING_POS.energy_lab_tile.z };
  }

  function getMissingProducerForEnergyTier(tier) {
    const labPad = getLabStepPadPos();
    const labIn = { x: BUILDING_POS.energy_lab_in.x, z: BUILDING_POS.energy_lab_in.z };
    if (tier === 1) {
      if (state.labLv < 1) {
        return {
          guidePos: labPad,
          guideLabel: "🔮 몽글몽글 연구실 건설 타일",
          title: "🔮 1차 차원 에너지가 필요합니다!",
          desc: "아직 🔮 1차 차원 에너지를 얻은 적이 없습니다. 먼저 북쪽 중앙 [🔮 몽글몽글 연구실] 타일에 올라가 연구실 Lv.1을 건설한 뒤 별가루를 투입하세요!",
        };
      }
      if (!hasObtained("dim1")) {
        return {
          guidePos: labIn,
          guideLabel: "🔮 몽글몽글 연구실 투입구",
          title: "🔮 1차 차원 에너지가 필요합니다!",
          desc: "아직 🔮 1차 차원 에너지를 수거한 적이 없습니다. [🔮 몽글몽글 연구실] 투입구에 ✨ 별가루를 넣고, 에너지 타일에서 🔮 1차 에너지를 수거하세요!",
        };
      }
    }
    if (tier === 2) {
      if (state.labLv < 3) {
        return {
          guidePos: labPad,
          guideLabel: "🔮 몽글몽글 연구실 타일",
          title: "🔴 2차 차원 에너지가 필요합니다!",
          desc: "🔴 2차 차원 에너지를 생산하려면 먼저 북쪽 [🔮 몽글몽글 연구실] 타일에서 연구실을 Lv.3으로 업그레이드하세요!",
        };
      }
      if (!hasObtained("dim2")) {
        return {
          guidePos: labIn,
          guideLabel: "🔮 몽글몽글 연구실 투입구",
          title: "🔴 2차 차원 에너지가 필요합니다!",
          desc: "아직 🔴 2차 차원 에너지를 수거한 적이 없습니다. [🔮 몽글몽글 연구실] 투입구에 💠 별빛 결정 2개를 넣고, 우측 에너지 타일에서 🔴 2차 에너지를 수거하세요!",
        };
      }
    }
    if (tier === 3) {
      if (state.labLv < 5) {
        return {
          guidePos: labPad,
          guideLabel: "🔮 몽글몽글 연구실 타일",
          title: "🌟 3차 차원 에너지가 필요합니다!",
          desc: "🌟 3차 차원 에너지를 생산하려면 먼저 북쪽 [🔮 몽글몽글 연구실] 타일에서 연구실을 Lv.5로 업그레이드하세요!",
        };
      }
      if (!hasObtained("dim3")) {
        return {
          guidePos: labIn,
          guideLabel: "🔮 몽글몽글 연구실 투입구",
          title: "🌟 3차 차원 에너지가 필요합니다!",
          desc: "아직 🌟 3차 차원 에너지를 수거한 적이 없습니다. [🔮 몽글몽글 연구실]에 💎 현자의 돌 1개를 넣고, 우측 에너지 타일에서 🌟 3차 에너지를 수거하세요!",
        };
      }
    }
    return null;
  }

  function getMissingProducerForItem(itemType) {
    if (itemType === "ore") {
      return {
        guidePos: { x: -7.8, z: 14.2 },
        guideLabel: "⛏️ 남서쪽 광석 채집장",
        title: "⛏️ 광석이 필요합니다!",
        desc: "아직 ⛏️ 광석을 캔 적이 없습니다. 남서쪽 [⛏️ 광석 채집장]으로 이동해 광석을 채굴하세요!",
      };
    }
    if (itemType === "stardust") {
      return {
        guidePos: { x: 7.8, z: 14.2 },
        guideLabel: "✨ 남동쪽 별가루 채집장",
        title: "✨ 별가루가 필요합니다!",
        desc: "아직 ✨ 별가루를 캔 적이 없습니다. 남동쪽 [✨ 별가루 채집장]으로 이동해 별가루를 채굴하세요!",
      };
    }
    if (itemType === "gold") {
      if (!state.goldKilnBuilt) {
        return {
          guidePos: { x: BUILDING_POS.gold_kiln.x, z: BUILDING_POS.gold_kiln.z + 3.4 },
          guideLabel: "🔥 금 나와라 뚝딱 가마 건설 타일",
          title: "🪙 금을 얻으려면 가마가 필요합니다!",
          desc: "아직 🪙 금을 얻은 적이 없습니다. 먼저 서쪽 [🔥 금 나와라 뚝딱 가마] 타일에서 가마를 지은 뒤 광석 20개를 넣어 금을 생산하세요!",
        };
      }
      return {
        guidePos: { x: BUILDING_POS.gold_kiln.x + 1.5, z: BUILDING_POS.gold_kiln.z + 3.4 },
        guideLabel: "🔥 금 나와라 뚝딱 가마",
        title: "🪙 금이 필요합니다!",
        desc: "아직 🪙 금을 수거한 적이 없습니다. [🔥 금 나와라 뚝딱 가마]에 광석 20개를 투입해 금을 만들고 금 회수 타일에서 수거하세요!",
      };
    }
    if (itemType === "star_crystal") {
      if (!state.starWorkshopBuilt) {
        return {
          guidePos: { x: 9.4, z: 7.8 },
          guideLabel: "✨ 별가루 뭉치기 공방 건설 타일",
          title: "💠 별빛 결정을 얻으려면 공방이 필요합니다!",
          desc: "아직 💠 별빛 결정을 얻은 적이 없습니다. 먼저 남동쪽 [✨ 별가루 뭉치기 공방] 타일에서 공방을 지은 뒤 별가루 10개를 넣어 생산하세요!",
        };
      }
      return {
        guidePos: { x: 9.4, z: 7.8 },
        guideLabel: "✨ 별가루 뭉치기 공방",
        title: "💠 별빛 결정이 필요합니다!",
        desc: "아직 💠 별빛 결정을 수거한 적이 없습니다. [✨ 별가루 뭉치기 공방]에 별가루 10개를 투입해 결정을 만들고 회수 타일에서 수거하세요!",
      };
    }
    if (itemType === "philosopher_stone") {
      if (!state.mixerBuilt) {
        return {
          guidePos: { x: BUILDING_POS.star_gold_mixer.x, z: BUILDING_POS.star_gold_mixer.z + 3.4 },
          guideLabel: "⭐ 우주최강 금별 믹서기 건설 타일",
          title: "💎 현자의 돌을 얻으려면 믹서기가 필요합니다!",
          desc: "아직 💎 현자의 돌을 얻은 적이 없습니다. 먼저 북동쪽 [⭐ 우주최강 금별 믹서기] 타일에서 믹서기를 지은 뒤 금 10개와 별빛 결정 20개를 넣어 생산하세요!",
        };
      }
      return {
        guidePos: { x: BUILDING_POS.star_gold_mixer.x + 1.5, z: BUILDING_POS.star_gold_mixer.z + 3.4 },
        guideLabel: "⭐ 우주최강 금별 믹서기",
        title: "💎 현자의 돌이 필요합니다!",
        desc: "아직 💎 현자의 돌을 수거한 적이 없습니다. [⭐ 우주최강 금별 믹서기]에 금 10개+별빛 결정 20개를 투입해 회수 타일에서 수거하세요!",
      };
    }
    return null;
  }

  function getMarketSellMode() {
    if (state.mixerBuilt) return "philosopher_stone";
    if (state.goldKilnBuilt) return "gold";
    return "ore";
  }

  const sellModalState = { gold: 0, stone: 0 };

  function syncSellModalUI() {
    const ownedGold = getTotalItemCount("gold");
    const ownedStone = getTotalItemCount("philosopher_stone");
    sellModalState.gold = Math.max(0, Math.min(ownedGold, sellModalState.gold));
    sellModalState.stone = Math.max(0, Math.min(ownedStone, sellModalState.stone));

    const goldVal = ITEM_META.gold.sellValue;
    const stoneVal = ITEM_META.philosopher_stone.sellValue;
    const totalCash = sellModalState.gold * goldVal + sellModalState.stone * stoneVal;

    const elGoldOwned = document.getElementById("sell-gold-owned");
    const elStoneOwned = document.getElementById("sell-stone-owned");
    const elGoldQty = document.getElementById("sell-gold-qty");
    const elStoneQty = document.getElementById("sell-stone-qty");
    const elGoldPrice = document.getElementById("sell-gold-price");
    const elStonePrice = document.getElementById("sell-stone-price");
    const elTotal = document.getElementById("sell-total-cash");
    const btnConfirm = document.getElementById("btn-confirm-sell-modal");

    if (elGoldOwned) elGoldOwned.textContent = `보유: ${ownedGold}개`;
    if (elStoneOwned) elStoneOwned.textContent = `보유: ${ownedStone}개`;
    if (elGoldQty) elGoldQty.textContent = String(sellModalState.gold);
    if (elStoneQty) elStoneQty.textContent = String(sellModalState.stone);
    if (elGoldPrice) elGoldPrice.textContent = `(개당 💵 ${goldVal.toLocaleString()})`;
    if (elStonePrice) elStonePrice.textContent = `(개당 💵 ${stoneVal.toLocaleString()})`;
    if (elTotal) elTotal.textContent = `💵 ${totalCash.toLocaleString()}`;
    if (btnConfirm) btnConfirm.disabled = totalCash <= 0;
  }

  function openSellModal(mode) {
    const modal = document.getElementById("sell-modal");
    if (!modal) return;
    sellModalState.gold = 0;
    sellModalState.stone = 0;
    const titleEl = document.getElementById("sell-modal-title");
    const subEl = document.getElementById("sell-modal-sub");
    if (titleEl) {
      titleEl.textContent = mode === "philosopher_stone"
        ? "💎 원석 교역소 · 현자의 돌 & 금 판매"
        : "🪙 원석 교역소 · 금 판매";
    }
    if (subEl) {
      subEl.textContent = "판매할 수량을 0부터 선택하고 판매 버튼을 누르세요 (일시 정지 중)";
    }
    syncSellModalUI();
    clearInputs();
    modal.classList.add("open");
  }

  function closeSellModal() {
    document.getElementById("sell-modal")?.classList.remove("open");
    clearInputs();
  }

  function showReqBuildingModal(spec) {
    if (!spec) return;
    runtime.reqBuildingTarget = spec;
    const modal = document.getElementById("req-building-modal");
    if (!modal) return;
    const titleEl = document.getElementById("req-building-title");
    const descEl = document.getElementById("req-building-desc");
    const goBtn = document.getElementById("btn-go-req-building");
    if (titleEl) titleEl.textContent = spec.title;
    if (descEl) descEl.textContent = spec.desc;
    if (goBtn) {
      goBtn.textContent = spec.btnLabel || (spec.openSkills ? "스킬 진화 열기" : "위치 안내받기");
      goBtn.style.display = spec.openSkills || spec.guidePos ? "inline-block" : "none";
    }
    modal.classList.add("open");
    syncHUD(true);
  }

  // ---------------------------------------------------------------------------
  // World Setup: Nodes, 1-Tile Storages, 4 Buildings, Lab & 3 Energy Tiles
  // ---------------------------------------------------------------------------
  function buildWorld() {
    const Engine = window.Engine;
    const Entities = window.Entities;
    if (!Engine || !Entities) return;

    Engine.populateGlbScenery();

    // Hero
    sceneObjs.hero = Entities.createPlayerHero();
    sceneObjs.hero.root.position.set(player.x, 0, player.z);
    if (sceneObjs.hero.guideArrowGroup) sceneObjs.hero.guideArrowGroup.visible = state.tutStep <= 6;
    Engine.unitGroup.add(sceneObjs.hero.root);

    // Tutorial 3D Target Ring on ground
    const tutRing = new THREE.Mesh(
      new THREE.RingGeometry(1.15, 1.48, 28),
      new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide, transparent: true, opacity: 0.78 })
    );
    tutRing.rotation.x = -Math.PI * 0.5;
    tutRing.position.y = 0.08;
    tutRing.visible = false;
    Engine.vfxGroup.add(tutRing);
    runtime.tutorialRing = tutRing;

    // East Gate
    sceneObjs.gate = Entities.createVillageGate(GATE_POS.x, GATE_POS.z, "🏰 동쪽 수호 성벽");
    Engine.stationGroup.add(sceneObjs.gate.root);
    Entities.updateVillageGateTier(sceneObjs.gate, Math.min(3, state.wallLv - 1));

    // South Resource Nodes: 18 Ore (SW) & 18 Stardust (SE) — widened spacing for comfortable movement
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 6; c++) {
        const ox = -13.0 + c * 2.1;
        const oz = 11.8 + r * 2.4;
        const oreEnt = Entities.createResourceNode("ore", ox, oz);
        Engine.nodeGroup.add(oreEnt.root);
        runtime.farmNodes.push({ kind: "ore", x: ox, z: oz, hp: 2, maxHp: 2, respawnTimer: 0, entity: oreEnt });

        const sx = 2.5 + c * 2.1;
        const sz = 11.8 + r * 2.4;
        const starEnt = Entities.createResourceNode("stardust", sx, sz);
        Engine.nodeGroup.add(starEnt.root);
        runtime.farmNodes.push({ kind: "stardust", x: sx, z: sz, hp: 2, maxHp: 2, respawnTimer: 0, entity: starEnt });
      }
    }

    // Ore & Stardust Gathering Zone Signposts (South Valley Entrances)
    const oreSign = Entities.createResourceSignpost({
      x: -3.2,
      z: 10.1,
      title: "⛏️ 광석 채집장",
      subtitle: "교역소 · 금 가마 재료",
      accent: "#60a5fa",
    });
    Engine.stationGroup.add(oreSign.root);
    const starSign = Entities.createResourceSignpost({
      x: 3.2,
      z: 10.1,
      title: "✨ 별가루 채집장",
      subtitle: "연구실 · 별빛 공방 재료",
      accent: "#d8b4fe",
    });
    Engine.stationGroup.add(starSign.root);

    // 1) Ore Market + Single Progression Sell Pallet + Unified Cash Pedestal
    const omPos = BUILDING_POS.ore_market;
    const omEnt = Entities.createSalesStall(omPos.x, omPos.z, "🏛️ 원석 교역소");
    Engine.stationGroup.add(omEnt.root);
    const omPallet = Entities.createWoodenPalletZone({ x: -10.8, z: 7.6, accentColor: "#60a5fa", badgeText: "📥 광석 놓는 곳" });
    Engine.stationGroup.add(omPallet.root);
    const omPed = Entities.createGemPedestal(-10.8, 3.8, "💰 돈 받는 곳");
    Engine.stationGroup.add(omPed.root);
    runtime.buildings.ore_market = {
      x: omPos.x, z: omPos.z,
      sellX: -10.8, sellZ: 7.6,
      cashX: -10.8, cashZ: 3.8,
      entity: omEnt, sellPallet: omPallet,
      pedestal: omPed, cash: 0, cashUnit: 10, cashVisuals: [], queue: [], cooldown: 0,
    };

    // 2) Gold Kiln (West, shifted +3 right) + South Input Pallet & Output Collection Tile
    const gkPos = BUILDING_POS.gold_kiln;
    const gkEnt = Entities.createProductionMachine("cutter");
    gkEnt.root.position.set(gkPos.x, 0, gkPos.z);
    Engine.stationGroup.add(gkEnt.root);
    const gkBanner = Entities.createOverheadBannerSprite({ text: "🔥 금 가마 (미건설)", accentColor: "#f5b942", borderColor: "#f5b942", x: gkPos.x, y: 5.45, z: gkPos.z, w: 3.4, h: 0.78 });
    Engine.stationGroup.add(gkBanner);
    const gkInX = gkPos.x - 1.5;
    const gkInZ = gkPos.z + 3.4;
    const gkOutX = gkPos.x + 1.5;
    const gkOutZ = gkPos.z + 3.4;
    const gkInPallet = Entities.createWoodenPalletZone({ x: gkInX, z: gkInZ, accentColor: "#60a5fa", badgeText: "📥 광석 넣는 곳" });
    Engine.stationGroup.add(gkInPallet.root);
    const gkOutTile = Entities.createEnergyTile({ x: gkOutX, z: gkOutZ, accent: "#f5b942", orbType: "gold" });
    gkOutTile.collectPin = Entities.createCollectPinSprite({ icon: "🪙", countText: "", bgColor: "#d97706", y: 2.45, visible: false });
    gkOutTile.root.add(gkOutTile.collectPin);
    Engine.stationGroup.add(gkOutTile.root);
    const gkBp = Entities.createBlueprintGhost({ x: gkPos.x, z: gkPos.z, w: 2.8, d: 2.3, h: 2.1, accentHex: "#f5b942" });
    Engine.stationGroup.add(gkBp.root);
    runtime.buildings.gold_kiln = { x: gkPos.x, z: gkPos.z, inX: gkInX, inZ: gkInZ, outX: gkOutX, outZ: gkOutZ, entity: gkEnt, banner: gkBanner, inPallet: gkInPallet, outTile: gkOutTile, blueprint: gkBp, outCount: 0, inQueue: [], progress: 0 };

    // 3) Star Crystal Workshop (SE) + Input Pallet + Output Collection Tile
    const swPos = BUILDING_POS.star_crystal_workshop;
    const swEnt = Entities.createProductionMachine("cauldron");
    swEnt.root.position.set(swPos.x, 0, swPos.z);
    Engine.stationGroup.add(swEnt.root);
    const swBanner = Entities.createOverheadBannerSprite({ text: "✨ 별가루 공방 (미건설)", accentColor: "#38bdf8", borderColor: "#38bdf8", x: swPos.x, y: 5.45, z: swPos.z, w: 3.4, h: 0.78 });
    Engine.stationGroup.add(swBanner);
    const swPallet = Entities.createWoodenPalletZone({ x: 9.4, z: 7.8, accentColor: "#d8b4fe", badgeText: "📥 별가루 넣는 곳" });
    Engine.stationGroup.add(swPallet.root);
    const swOutTile = Entities.createEnergyTile({ x: 9.4, z: 3.8, accent: "#38bdf8", orbType: "star_crystal" });
    swOutTile.collectPin = Entities.createCollectPinSprite({ icon: "💠", countText: "", bgColor: "#0284c7", y: 2.45, visible: false });
    swOutTile.root.add(swOutTile.collectPin);
    Engine.stationGroup.add(swOutTile.root);
    const swBp = Entities.createBlueprintGhost({ x: swPos.x, z: swPos.z, w: 2.8, d: 2.3, h: 2.0, accentHex: "#38bdf8" });
    Engine.stationGroup.add(swBp.root);
    runtime.buildings.star_crystal_workshop = { x: swPos.x, z: swPos.z, inX: 9.4, inZ: 7.8, outX: 9.4, outZ: 3.8, entity: swEnt, banner: swBanner, inPallet: swPallet, outTile: swOutTile, blueprint: swBp, outCount: 0, inQueue: [], progress: 0 };

    // 4) Star Gold Mixer (NE, shifted -2 left) + South Input Pallet & Philosopher's Stone Collection Tile
    const mxPos = BUILDING_POS.star_gold_mixer;
    const mxEnt = Entities.createProductionMachine("distillery");
    mxEnt.root.position.set(mxPos.x, 0, mxPos.z);
    Engine.stationGroup.add(mxEnt.root);
    const mxBanner = Entities.createOverheadBannerSprite({ text: "⭐ 금별 믹서기 (미건설)", accentColor: "#facc15", borderColor: "#f59e0b", x: mxPos.x, y: 5.55, z: mxPos.z, w: 3.6, h: 0.80 });
    Engine.stationGroup.add(mxBanner);
    const mxInX = mxPos.x - 1.5;
    const mxInZ = mxPos.z + 3.4;
    const mxOutX = mxPos.x + 1.5;
    const mxOutZ = mxPos.z + 3.4;
    const mxInPallet = Entities.createWoodenPalletZone({ x: mxInX, z: mxInZ, accentColor: "#f5b942", badgeText: "📥 금·결정 넣는 곳" });
    Engine.stationGroup.add(mxInPallet.root);
    const mxOutTile = Entities.createEnergyTile({ x: mxOutX, z: mxOutZ, accent: "#f43f5e", orbType: "philosopher_stone" });
    mxOutTile.collectPin = Entities.createCollectPinSprite({ icon: "💎", countText: "", bgColor: "#e11d48", y: 2.45, visible: false });
    mxOutTile.root.add(mxOutTile.collectPin);
    Engine.stationGroup.add(mxOutTile.root);
    const mxBp = Entities.createBlueprintGhost({ x: mxPos.x, z: mxPos.z, w: 2.9, d: 2.4, h: 2.3, accentHex: "#facc15" });
    Engine.stationGroup.add(mxBp.root);
    runtime.buildings.star_gold_mixer = { x: mxPos.x, z: mxPos.z, inX: mxInX, inZ: mxInZ, outX: mxOutX, outZ: mxOutZ, entity: mxEnt, banner: mxBanner, inPallet: mxInPallet, outTile: mxOutTile, blueprint: mxBp, outCount: 0, inGold: [], inCrystal: [], progress: 0 };

    // 5) North Tech District: Crewmate Shrine, Monggle Energy Lab, Single Unified Energy Tile
    const fairyPos = BUILDING_POS.fairy_shrine;
    const fairyEnt = Entities.createCategoryBuilding("automation_guild", fairyPos.x, fairyPos.z, "🏴‍☠️ 동료 소환소", "#ff88c2");
    Engine.stationGroup.add(fairyEnt.root);
    runtime.buildings.fairy_shrine = { x: fairyPos.x, z: fairyPos.z, entity: fairyEnt };

    const labPos = BUILDING_POS.energy_lab;
    const labEnt = Entities.createCategoryBuilding("alchemy_lab", labPos.x, labPos.z, "", "#c084fc");
    Engine.stationGroup.add(labEnt.root);
    const labBanner = Entities.createOverheadBannerSprite({ text: "🔮 몽글몽글 연구실 (미건설)", accentColor: "#c084fc", borderColor: "#c084fc", x: labPos.x, y: 6.25, z: labPos.z, w: 4.1, h: 0.92 });
    Engine.stationGroup.add(labBanner);
    const labPallet = Entities.createWoodenPalletZone({ x: BUILDING_POS.energy_lab_in.x, z: BUILDING_POS.energy_lab_in.z, accentColor: "#d8b4fe", badgeText: "📥 연구 재료 투입" });
    Engine.stationGroup.add(labPallet.root);
    const labBp = Entities.createBlueprintGhost({ x: labPos.x, z: labPos.z, w: 3.1, d: 2.6, h: 2.2, accentHex: "#c084fc" });
    Engine.stationGroup.add(labBp.root);
    runtime.buildings.energy_lab = { x: labPos.x, z: labPos.z, inX: BUILDING_POS.energy_lab_in.x, inZ: BUILDING_POS.energy_lab_in.z, entity: labEnt, banner: labBanner, pallet: labPallet, blueprint: labBp };

    const uniTile = Entities.createEnergyTile({ x: BUILDING_POS.energy_lab_tile.x, z: BUILDING_POS.energy_lab_tile.z, accent: ENERGY_META[1].accent });
    uniTile.collectPin = Entities.createCollectPinSprite({ icon: "✨", countText: "", bgColor: "#9333ea", y: 2.45, visible: false });
    uniTile.root.add(uniTile.collectPin);
    Engine.stationGroup.add(uniTile.root);
    runtime.labTile = uniTile;
    runtime.labTiles = { 1: uniTile, 2: uniTile, 3: uniTile };

    // Build / Upgrade 3D Step Pads on the floor (widened spacing for clean navigation)
    const padConfigs = [
      { id: "fairy_shrine", x: fairyPos.x + 3.9, z: fairyPos.z, icon: "🏴‍☠️", title: "동료 소환", accent: "#ff88c2" },
      { id: "energy_lab", x: labPos.x, z: labPos.z + 3.6, icon: "🔮", title: "몽글몽글 연구실", accent: "#c084fc" },
      { id: "gold_kiln", x: gkPos.x, z: gkPos.z + 3.4, icon: "🔥", title: "금 나와라 뚝딱 가마", accent: "#f5b942" },
      { id: "star_crystal_workshop", x: 9.4, z: 7.8, icon: "✨", title: "별가루 뭉치기 공방", accent: "#38bdf8" },
      { id: "star_gold_mixer", x: mxPos.x, z: mxPos.z + 3.4, icon: "⭐", title: "우주최강 금별 믹서기", accent: "#facc15" },
    ];
    for (const pc of padConfigs) {
      const padEnt = Entities.createStepPad({ id: pc.id, x: pc.x, z: pc.z, icon: pc.icon, title: pc.title, accent: pc.accent, priceText: "건설", canAfford: false });
      Engine.stationGroup.add(padEnt.root);
      runtime.stepPads.push({ ...pc, entity: padEnt, progress: 0, wasOnPad: false, buyCooldown: 0 });
    }

    // Hero Attack Range Ring (PPT 3x3 Grid: r = HERO_ATTACK_RANGE)
    const atkRing = new THREE.Mesh(
      new THREE.RingGeometry(HERO_ATTACK_RANGE - 0.14, HERO_ATTACK_RANGE, 36),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide, transparent: true, opacity: 0.42, depthWrite: false })
    );
    atkRing.rotation.x = -Math.PI * 0.5;
    atkRing.position.y = 0.06;
    atkRing.renderOrder = 1;
    atkRing.visible = false;
    sceneObjs.hero.root.add(atkRing);
    runtime.attackRangeRing = atkRing;

    // Hero Skill 4 Floating Philosopher's Stone Halo & Stage 1~6 Aura Ring
    const halo = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.28, 0),
      new THREE.MeshLambertMaterial({ color: 0xff1e56, emissive: 0xe11d48, emissiveIntensity: 0.8 })
    );
    halo.position.set(0, 3.55, 0);
    halo.visible = false;
    sceneObjs.hero.root.add(halo);
    runtime.philosopherHalo = halo;

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(1.1, 1.4, 28),
      new THREE.MeshBasicMaterial({ color: 0xf5c451, side: THREE.DoubleSide, transparent: true, opacity: 0.6, depthWrite: false })
    );
    ring.rotation.x = -Math.PI * 0.5;
    ring.position.y = 0.07;
    ring.renderOrder = 1;
    ring.visible = false;
    sceneObjs.hero.root.add(ring);
    runtime.sageAuraRing = ring;

    syncBuildingVisibility();
    syncFairiesCount();
    applyLoadedWorldState();
    _worldBuilt = true;
  }

  function syncBuildingVisibility() {
    if (runtime.buildings.ore_market && runtime.buildings.ore_market.sellPallet && runtime.buildings.ore_market.sellPallet.bannerSprite && window.Entities && window.Entities.updateOverheadBannerSprite) {
      const mode = getMarketSellMode();
      const label = mode === "philosopher_stone"
        ? "💎 현자의 돌 판매"
        : mode === "gold"
          ? "🪙 금 판매"
          : "📥 광석 놓는 곳";
      const accent = mode === "philosopher_stone"
        ? "#f43f5e"
        : mode === "gold"
          ? "#f5b942"
          : "#60a5fa";
      window.Entities.updateOverheadBannerSprite(runtime.buildings.ore_market.sellPallet.bannerSprite, label, accent);
    }
    if (runtime.buildings.gold_kiln) {
      runtime.buildings.gold_kiln.entity.root.visible = state.goldKilnBuilt;
      if (runtime.buildings.gold_kiln.inPallet) runtime.buildings.gold_kiln.inPallet.root.visible = state.goldKilnBuilt;
      if (runtime.buildings.gold_kiln.outTile) runtime.buildings.gold_kiln.outTile.root.visible = state.goldKilnBuilt;
      if (runtime.buildings.gold_kiln.blueprint) runtime.buildings.gold_kiln.blueprint.root.visible = !state.goldKilnBuilt;
      if (window.Entities && window.Entities.updateOverheadBannerSprite && runtime.buildings.gold_kiln.banner) {
        window.Entities.updateOverheadBannerSprite(
          runtime.buildings.gold_kiln.banner,
          state.goldKilnBuilt ? "🔥 금 나와라 뚝딱 가마" : "🔥 금 가마 (미건설)",
          "#f5b942"
        );
      }
    }
    if (runtime.buildings.star_crystal_workshop) {
      runtime.buildings.star_crystal_workshop.entity.root.visible = state.starWorkshopBuilt;
      if (runtime.buildings.star_crystal_workshop.inPallet) runtime.buildings.star_crystal_workshop.inPallet.root.visible = state.starWorkshopBuilt;
      if (runtime.buildings.star_crystal_workshop.outTile) runtime.buildings.star_crystal_workshop.outTile.root.visible = state.starWorkshopBuilt;
      if (runtime.buildings.star_crystal_workshop.blueprint) runtime.buildings.star_crystal_workshop.blueprint.root.visible = !state.starWorkshopBuilt;
      if (window.Entities && window.Entities.updateOverheadBannerSprite && runtime.buildings.star_crystal_workshop.banner) {
        window.Entities.updateOverheadBannerSprite(
          runtime.buildings.star_crystal_workshop.banner,
          state.starWorkshopBuilt ? "✨ 별가루 뭉치기 공방" : "✨ 별가루 공방 (미건설)",
          "#38bdf8"
        );
      }
    }
    if (runtime.buildings.star_gold_mixer) {
      runtime.buildings.star_gold_mixer.entity.root.visible = state.mixerBuilt;
      if (runtime.buildings.star_gold_mixer.inPallet) runtime.buildings.star_gold_mixer.inPallet.root.visible = state.mixerBuilt;
      if (runtime.buildings.star_gold_mixer.outTile) runtime.buildings.star_gold_mixer.outTile.root.visible = state.mixerBuilt;
      if (runtime.buildings.star_gold_mixer.blueprint) runtime.buildings.star_gold_mixer.blueprint.root.visible = !state.mixerBuilt;
      if (window.Entities && window.Entities.updateOverheadBannerSprite && runtime.buildings.star_gold_mixer.banner) {
        window.Entities.updateOverheadBannerSprite(
          runtime.buildings.star_gold_mixer.banner,
          state.mixerBuilt ? "⭐ 우주최강 금별 믹서기" : "⭐ 금별 믹서기 (미건설)",
          "#facc15"
        );
      }
    }
    if (runtime.buildings.energy_lab) {
      const built = state.labLv > 0;
      runtime.buildings.energy_lab.entity.root.visible = built;
      runtime.buildings.energy_lab.pallet.root.visible = built;
      if (runtime.buildings.energy_lab.blueprint) runtime.buildings.energy_lab.blueprint.root.visible = !built;
      if (window.Entities && window.Entities.updateAlchemyLabTier) {
        window.Entities.updateAlchemyLabTier(runtime.buildings.energy_lab.entity, Math.min(3, state.labLv));
      }
      if (window.Entities && window.Entities.updateOverheadBannerSprite && runtime.buildings.energy_lab.banner) {
        window.Entities.updateOverheadBannerSprite(
          runtime.buildings.energy_lab.banner,
          built ? `🔮 몽글몽글 연구실 Lv.${state.labLv}` : "🔮 몽글몽글 연구실 (미건설)",
          "#c084fc"
        );
      }
      const labPad = runtime.stepPads && runtime.stepPads.find((p) => p.id === "energy_lab");
      if (labPad) {
        const pos = getLabStepPadPos();
        labPad.x = pos.x;
        labPad.z = pos.z;
        if (labPad.entity && labPad.entity.root) {
          labPad.entity.root.position.set(pos.x, 0, pos.z);
        }
      }
    }
    if (runtime.labTile) {
      runtime.labTile.root.visible = state.labLv >= 1;
      const activeTier = state.labLv >= 5 ? 3 : state.labLv >= 3 ? 2 : 1;
      if (runtime.labTile.t1Group) runtime.labTile.t1Group.visible = activeTier === 1;
      if (runtime.labTile.t2Group) runtime.labTile.t2Group.visible = activeTier === 2;
      if (runtime.labTile.t3Group) runtime.labTile.t3Group.visible = activeTier === 3;
      if (runtime.labTile.ring && runtime.labTile.ring.material) {
        runtime.labTile.ring.material.color.setHex(ENERGY_META[activeTier].hex);
      }
    }
  }

  function syncFairiesCount() {
    const Engine = window.Engine;
    const Entities = window.Entities;
    if (!Engine || !Entities) return;
    while (runtime.fairies.length < state.fairyCount) {
      const idx = runtime.fairies.length;
      const def = FAIRY_DEFS[idx];
      const ent = Entities.createFairyWorker(idx);
      ent.root.position.set(HERO_SPAWN.x + (idx - 1.5) * 1.4, 0, HERO_SPAWN.z + 1.5);
      Engine.unitGroup.add(ent.root);
      runtime.fairies.push({ idx, def, x: ent.root.position.x, z: ent.root.position.z, bag: [], backVisuals: [], sparkleCd: 0, state: "seek", targetNode: null, workCd: 0, entity: ent });
    }
    while (runtime.fairies.length > state.fairyCount) {
      const removed = runtime.fairies.pop();
      if (removed && removed.entity && removed.entity.root && removed.entity.root.parent) {
        removed.entity.root.parent.remove(removed.entity.root);
      }
    }
  }

  // ---------------------------------------------------------------------------
  // VFX & Combat (6-Stage Skill Evolution + Boss Immunity)
  // ---------------------------------------------------------------------------
  // Shared Geometry & Material Pools for lightweight Burst/Shockwave VFX (Zero Stage-15 ANR)
  let _burstGeo = null;
  const _burstMatMap = new Map();
  let _ringGeo = null;
  const _ringMatPool = [];
  let _ringMatCursor = 0;

  function getBurstGeo() {
    if (!_burstGeo) _burstGeo = new THREE.OctahedronGeometry(0.14, 0);
    return _burstGeo;
  }

  function getBurstMat(color) {
    if (_burstMatMap.has(color)) return _burstMatMap.get(color);
    const mat = new THREE.MeshBasicMaterial({ color });
    _burstMatMap.set(color, mat);
    return mat;
  }

  function spawnBurstVfx(x, y, z, color, count = 6) {
    const Engine = window.Engine;
    if (window.RenderPools && window.RenderPools.spawnBurst(x, y, z, color, count, Boolean(Engine && Engine.IS_MOBILE))) {
      return;
    }
    if (!Engine || !Engine.vfxGroup) return;
    const cap = Engine.IS_MOBILE ? Math.min(3, count) : Math.min(6, count);
    const geo = getBurstGeo();
    const mat = getBurstMat(color);
    for (let i = 0; i < cap; i++) {
      while (runtime.fxMeshes.length >= 48) {
        const oldest = runtime.fxMeshes.shift();
        if (oldest && oldest.mesh && Engine.vfxGroup) Engine.vfxGroup.remove(oldest.mesh);
      }
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, y, z);
      Engine.vfxGroup.add(mesh);
      const ang = (Math.PI * 2 * i) / cap + Math.random() * 0.4;
      const spd = 2.0 + Math.random() * 3.0;
      runtime.fxMeshes.push({ mesh, vx: Math.cos(ang) * spd, vy: 2.2 + Math.random() * 2.0, vz: Math.sin(ang) * spd, life: 0, maxLife: 0.42, gravity: 7.5 });
    }
  }

  function spawnFlyingItem(itemType, sx, sy, sz, tx, ty, tz, onArrive) {
    if (window.RenderPools && window.RenderPools.spawnFlyingItem(itemType, sx, sy, sz, tx, ty, tz, onArrive)) {
      return;
    }
    const Engine = window.Engine;
    const Entities = window.Entities;
    if (!Engine || !Engine.vfxGroup || !Entities) {
      if (onArrive) onArrive();
      return;
    }
    const mesh = Entities.createItemBlock(itemType);
    mesh.scale.setScalar(0.68);
    mesh.position.set(sx, sy, sz);
    Engine.vfxGroup.add(mesh);
    runtime.flyingBricks.push({ mesh, sx, sy, sz, tx, ty, tz, t: 0, dur: 0.22, onArrive });
  }

  function triggerBuildingPopIn(rootObj) {
    if (!rootObj) return;
    rootObj.scale.set(0.05, 0.05, 0.05);
    runtime.popAnims.push({ obj: rootObj, t: 0, dur: 0.42 });
    spawnBurstVfx(rootObj.position.x, 1.2, rootObj.position.z, 0xf7dca1, 14);
  }

  function syncCrateStack(anchor, itemList, poolList, maxDraw = 12, cols = 1, xOffset = 0) {
    if (!anchor || !window.Entities || !Array.isArray(itemList) || !Array.isArray(poolList)) return;
    const count = Math.min(itemList.length, maxDraw);
    while (poolList.length < count) {
      const m = window.Entities.createItemBlock(itemList[poolList.length] || "ore");
      m.scale.setScalar(0.75);
      anchor.add(m);
      poolList.push(m);
    }
    while (poolList.length > count) {
      anchor.remove(poolList.pop());
    }
    for (let i = 0; i < count; i++) {
      const wantType = itemList[i] || "ore";
      if (poolList[i].userData && poolList[i].userData.itemType !== wantType) {
        anchor.remove(poolList[i]);
        const fresh = window.Entities.createItemBlock(wantType);
        fresh.scale.setScalar(0.75);
        anchor.add(fresh);
        poolList[i] = fresh;
      }
      const col = cols > 1 ? i % cols : 0;
      const layer = Math.floor(i / cols);
      poolList[i].position.set(xOffset + (cols > 1 ? (col - 0.5) * 0.72 : 0), layer * 0.19, 0);
    }
  }

  function syncCashPedestal(b) {
    if (!b || !b.pedestal || !b.pedestal.stackAnchor || !window.Entities) return;
    const cash = b.cash || 0;
    const unit = b.cashUnit || 10;
    const targetCount = cash <= 0 ? 0 : Math.min(45, Math.max(1, Math.ceil(cash / unit)));
    if (!b.cashVisuals) b.cashVisuals = [];

    while (b.cashVisuals.length < targetCount) {
      const m = window.Entities.createItemBlock("cash_bundle");
      m.scale.setScalar(0.92);
      b.pedestal.stackAnchor.add(m);
      b.cashVisuals.push(m);
    }
    while (b.cashVisuals.length > targetCount) {
      b.pedestal.stackAnchor.remove(b.cashVisuals.pop());
    }
    for (let i = 0; i < targetCount; i++) {
      const slot = i % 9;
      const col = slot % 3;
      const row = Math.floor(slot / 3);
      const layer = Math.floor(i / 9);
      const mesh = b.cashVisuals[i];
      mesh.position.set((col - 1) * 0.56, layer * 0.145, (row - 1) * 0.42);
      mesh.rotation.y = layer % 2 === 0 ? 0.06 : -0.06;
    }

    if (b.pedestal.glowRing) {
      if (cash > 0) {
        const pulse = 0.5 + 0.5 * Math.sin(runtime.time * 5.0);
        b.pedestal.glowRing.material.opacity = 0.42 + pulse * 0.32;
        const sc = 1.0 + pulse * 0.06;
        b.pedestal.glowRing.scale.set(sc, sc, 1);
      } else {
        b.pedestal.glowRing.material.opacity = 0.22;
        b.pedestal.glowRing.scale.set(1, 1, 1);
      }
    }

    if (b.pedestal.amountSprite) {
      if (cash > 0) {
        const layers = Math.ceil(targetCount / 9);
        const amtY = Math.max(2.12, 1.45 + layers * 0.16);
        b.pedestal.amountSprite.visible = true;
        b.pedestal.amountSprite.position.y = amtY;
        window.Entities.updateOverheadBannerSprite(
          b.pedestal.amountSprite,
          `💰 💵 ${cash.toLocaleString()}`,
          "#fef08a"
        );
        if (!b.pedestal.collectPin && b.pedestal.root) {
          b.pedestal.collectPin = window.Entities.createCollectPinSprite({ icon: "💵", countText: "", bgColor: "#16a34a", y: amtY + 0.92, visible: false });
          b.pedestal.root.add(b.pedestal.collectPin);
        }
        if (b.pedestal.collectPin) {
          window.Entities.updateCollectPinSprite(b.pedestal.collectPin, {
            icon: "💵",
            countText: cash >= 1000 ? `${(cash / 1000).toFixed(1)}k` : String(cash),
            bgColor: "#16a34a",
            visible: true,
            pulseTime: runtime.time,
            baseY: amtY + 0.92
          });
        }
      } else {
        b.pedestal.amountSprite.visible = false;
        if (b.pedestal.collectPin) b.pedestal.collectPin.visible = false;
      }
    }
  }

  function spawnShockwaveRing(x, y, z, color, maxScale, dur = 0.4) {
    if (window.RenderPools && window.RenderPools.spawnRing(x, y, z, color, maxScale, dur)) {
      return;
    }
    const Engine = window.Engine;
    if (!Engine || !Engine.vfxGroup) return;
    if (!_ringGeo) _ringGeo = new THREE.RingGeometry(0.55, 0.8, 24);
    if (_ringMatPool.length === 0) {
      for (let i = 0; i < 8; i++) {
        _ringMatPool.push(new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, transparent: true, opacity: 0.85 }));
      }
    }
    while (runtime.fxMeshes.length >= 48) {
      const oldest = runtime.fxMeshes.shift();
      if (oldest && oldest.mesh && Engine.vfxGroup) Engine.vfxGroup.remove(oldest.mesh);
    }
    const mat = _ringMatPool[_ringMatCursor % _ringMatPool.length];
    _ringMatCursor = (_ringMatCursor + 1) % _ringMatPool.length;
    mat.color.setHex(color);
    mat.opacity = 0.85;
    const mesh = new THREE.Mesh(_ringGeo, mat);
    mesh.rotation.x = -Math.PI * 0.5;
    mesh.position.set(x, y, z);
    Engine.vfxGroup.add(mesh);
    runtime.fxMeshes.push({ mesh, isRing: true, maxScale, life: 0, maxLife: dur });
  }

  const SKILL_DMG_COLORS = {
    1: "#fb923c",
    2: "#34d399",
    3: "#38bdf8",
    4: "#fde047",
    5: "#e879f9",
    6: "#38bdf8",
    7: "#c084fc",
    8: "#fef08a",
  };

  function damageMonster(m, rawDmg) {
    if (m.hp <= 0) return;
    if (m.isBoss) {
      const reqStage = m.phase + 1; // Phase 1→2, 2→3, 3→4, 4→5, 5→6
      if (state.skillStage < reqStage) {
        if (!m._immuneToastCd || runtime.time > m._immuneToastCd) {
          m._immuneToastCd = runtime.time + 1.2;
          spawnFloatingText(m.x, 2.8, m.z, `🛡️ 스킬 ${reqStage}단계 필요!`, "#fb7185");
          spawnShockwaveRing(m.x, 0.2, m.z, 0xfb7185, 2.2, 0.3);
        }
        return;
      }
    }
    m.lastHitStage = state.skillStage;
    m.hp -= rawDmg;
    m.hitFlashTimer = 0.14;
    if (runtime._dmgFloatCountThisCast < 6) {
      runtime._dmgFloatCountThisCast++;
      spawnFloatingText(m.x, 2.1, m.z, `-${rawDmg.toLocaleString()}`, SKILL_DMG_COLORS[state.skillStage] || "#f7dca1");
    }
    const ratio = Math.max(0, m.hp / Math.max(1, m.maxHp));
    if (m.entity && m.entity.hpFillPivot) {
      m.entity.hpFillPivot.scale.x = Math.max(0.001, ratio);
    }
  }

  function castEvolvedSkill(target) {
    const def = SKILL_EVOLUTIONS[state.skillStage];
    if (!def || !target) return;
    const dmg = def.damages[Math.min(def.damages.length - 1, state.skillLv)] || 48;
    const tx = target.x;
    const tz = target.z;
    const st = state.skillStage;

    runtime._dmgFloatCountThisCast = 0;

    // Single-target skill hit (1 monster only, prioritizing normal mobs over bosses)
    damageMonster(target, dmg);

    // Dedicated 1~6 Stage 3D VFX + GLSL Shaders (Guide 06 & Guide 08) + HD-2D Slash Arc
    if (window.RenderPools && window.RenderPools.spawnSlashArc) {
      window.RenderPools.spawnSlashArc(tx, 1.05, tz, tx - player.x, 2.2);
    }
    if (window.SkillVFX) {
      window.SkillVFX.castStageSkill(st, { x: player.x, z: player.z }, { x: tx, z: tz }, def.radius, [{ x: tx, z: tz }], state.skillLv);
    }

    if (st === 1) {
      // Crimson Ember Seed pop
      playTone(460, 0.08, "triangle", 0.045);
    } else if (st === 2) {
      // Gale Spiral whoosh
      playTone(680, 0.09, "sine", 0.05);
      playTone(920, 0.06, "triangle", 0.035);
    } else if (st === 3) {
      // Abyssal Water Dragon surge
      if (window.Engine) window.Engine.addShake(0.11);
      playTone(320, 0.14, "sine", 0.055);
      playTone(480, 0.10, "triangle", 0.04);
    } else if (st === 4) {
      // Heavenly Thunder Cyclone snap
      if (window.Engine) window.Engine.addShake(0.16);
      playTone(1160, 0.06, "sawtooth", 0.055);
      playTone(230, 0.14, "square", 0.045);
    } else if (st === 5) {
      // Nebula Collapse meteor impact
      if (window.Engine) window.Engine.addShake(0.26);
      playTone(170, 0.20, "sawtooth", 0.06);
      playTone(360, 0.14, "triangle", 0.045);
    } else if (st === 6) {
      // Constellation Judgment celestial lances
      if (window.Engine) window.Engine.addShake(0.14);
      playTone(760, 0.14, "sine", 0.055);
      playTone(1040, 0.10, "triangle", 0.04);
    } else if (st === 7) {
      // Galaxy Vortex cosmic swirl
      if (window.Engine) window.Engine.addShake(0.18);
      playTone(440, 0.16, "sine", 0.055);
      playTone(660, 0.14, "triangle", 0.045);
    } else if (st === 8) {
      runtime.genesisTimer = 0.55;
      if (window.Engine) window.Engine.addShake(0.06);
      playTone(528, 0.18, "sine", 0.05);
      playTone(792, 0.16, "triangle", 0.035);
    }
  }

  // ---------------------------------------------------------------------------
  // Stage & Monster Spawner (25 Stages / 5 Phases)
  // ---------------------------------------------------------------------------
  function spawnMonster(theme, spec, isBoss, phase, hpMult = 1.0) {
    const Engine = window.Engine;
    const Entities = window.Entities;
    if (!Engine || !Entities) return;

    const ent = (window.RenderPools && window.RenderPools.acquireMonster)
      ? window.RenderPools.acquireMonster(theme.species, phase, isBoss, spec.spriteId || null)
      : Entities.createCuteMonster(theme.species, phase, isBoss, spec.spriteId || null);
    const sx = 34.0 + Math.random() * 2.5;
    const sz = (Math.random() - 0.5) * 5.6;
    const scaledHp = Math.round(spec.hp * hpMult);
    ent.root.position.set(sx, 0, sz);
    ent.root.scale.setScalar(spec.scale || 1.0);
    Engine.unitGroup.add(ent.root);

    runtime.monsters.push({
      name: spec.name,
      spriteId: spec.spriteId || null,
      phase,
      isBoss,
      ranged: !!spec.ranged,
      x: sx,
      z: sz,
      hp: scaledHp,
      maxHp: scaledHp,
      atk: spec.atk,
      speed: spec.spd,
      cash: spec.cash,
      range: spec.ranged ? 4.8 : isBoss ? 2.2 : 1.5,
      atkCd: isBoss ? 1.5 : 1.2,
      atkTimer: 0.4,
      baseScale: spec.scale || 1.0,
      hitFlashTimer: 0,
      entity: ent,
    });
  }

  function settleSkippedBreak(skipped) {
    if (skipped <= 0) return { fairyCashGain: 0, settledEnergy: 0, craftSettled: 0 };
    const gk = runtime.buildings.gold_kiln;
    const sw = runtime.buildings.star_crystal_workshop;
    const mx = runtime.buildings.star_gold_mixer;

    // 1. Fairy instant settlement
    const cap = getHeroBagCap();
    const fairySpeedMult = Math.pow(1.15, Math.max(0, Math.min(1, state.fairySpeedLv || 0)));
    const fairyThroughputMult = fairySpeedMult * getResourceFairySpeedMult();
    let fairyCashGain = 0;
    for (const f of runtime.fairies) {
      const tripSec = (f.def.yieldPerHit >= 2 ? 12 : 22) / fairyThroughputMult;
      const trips = Math.floor(skipped / tripSec);
      if (trips <= 0) continue;
      const totalItems = trips * cap;
      if (f.def.role === "ore") {
        markObtained("ore");
        if (state.goldKilnBuilt && gk) {
          for (let k = 0; k < totalItems; k++) gk.inQueue.push("ore");
        } else {
          const earned = totalItems * ITEM_META.ore.sellValue;
          state.gems += earned;
          fairyCashGain += earned;
          state.tutSoldOre = true;
        }
      } else {
        markObtained("stardust");
        if (state.labLv >= 3 && state.starWorkshopBuilt && sw) {
          for (let k = 0; k < totalItems; k++) sw.inQueue.push("stardust");
        } else if (state.labLv > 0 && LAB_LEVELS[state.labLv].inputType === "stardust") {
          for (let k = 0; k < totalItems; k++) runtime.labInputQueue.push("stardust");
        } else {
          state.resources.stardust = (state.resources.stardust || 0) + totalItems;
        }
      }
    }

    // 2. Monggle Energy Lab instant settlement (zero production delay)
    let settledEnergy = 0;
    if (state.labLv > 0) {
      const spec = LAB_LEVELS[state.labLv];
      let validInQ = 0;
      for (let k = 0; k < runtime.labInputQueue.length; k++) {
        if (runtime.labInputQueue[k] === spec.inputType) validInQ++;
      }
      const batches = Math.floor(validInQ / spec.inputAmt);
      if (batches > 0) {
        let rem = batches * spec.inputAmt;
        for (let k = runtime.labInputQueue.length - 1; k >= 0 && rem > 0; k--) {
          if (runtime.labInputQueue[k] === spec.inputType) {
            runtime.labInputQueue.splice(k, 1);
            rem--;
          }
        }
        for (const [tStr, amt] of Object.entries(spec.out)) {
          const t = Number(tStr);
          const totalOut = amt * batches;
          state.labStored[t] = (state.labStored[t] || 0) + totalOut;
          settledEnergy += totalOut;
        }
      }
      runtime.labProgress = 0;
    }

    // 3. Processing buildings queued work instant settlement
    let craftSettled = 0;
    if (state.goldKilnBuilt && gk) {
      const c = Math.floor(gk.inQueue.length / 20);
      if (c > 0) {
        gk.inQueue.splice(0, c * 20);
        gk.outCount += c;
        craftSettled += c;
      }
      if (gk.outCount > 0 && runtime.fairies.some((f) => f.def.role === "ore")) {
        markObtained("gold");
        state.resources.gold = (state.resources.gold || 0) + gk.outCount;
        gk.outCount = 0;
      }
    }
    if (state.starWorkshopBuilt && sw) {
      const c = Math.floor(sw.inQueue.length / 10);
      if (c > 0) {
        sw.inQueue.splice(0, c * 10);
        sw.outCount += c;
        craftSettled += c;
      }
      if (sw.outCount > 0 && runtime.fairies.some((f) => f.def.role === "stardust")) {
        markObtained("star_crystal");
        state.resources.star_crystal = (state.resources.star_crystal || 0) + sw.outCount;
        sw.outCount = 0;
      }
    }
    if (state.labLv > 0 && LAB_LEVELS[state.labLv].inputType === "stardust" && runtime.fairies.some((f) => f.def.role === "stardust")) {
      for (const tier of [1, 2, 3]) {
        const amt = state.labStored[tier] || 0;
        if (amt > 0) {
          state.labStored[tier] = 0;
          addEnergyAmount(tier, amt);
        }
      }
    }
    if (state.mixerBuilt && mx) {
      const c = Math.min(Math.floor(mx.inGold.length / 10), Math.floor(mx.inCrystal.length / 20));
      if (c > 0) {
        mx.inGold.splice(0, c * 10);
        mx.inCrystal.splice(0, c * 20);
        mx.outCount = (mx.outCount || 0) + c;
        craftSettled += c;
      }
    }

    return { fairyCashGain, settledEnergy, craftSettled };
  }

  function startStage(stageNum, isEarlyBonus = false) {
    const s = Math.max(1, Math.min(TOTAL_STAGES, stageNum));
    const skipped = isEarlyBonus && runtime.stageTimer > 0 ? Math.max(0, runtime.stageTimer) : 0;
    state.stage = s;
    runtime.stageActive = true;
    runtime.stageTimer = 0;
    runtime.battleElapsed = 0;
    runtime.spawnTickTimer = 0;
    runtime.finalSpawnDone = false;
    runtime.bossMobCursor = 0;
    if (window.ClassicalBGM) window.ClassicalBGM.setMode("battle");

    let earlySummary = "";
    if (isEarlyBonus) {
      const bonus = s * 50;
      state.gems += bonus;
      const res = settleSkippedBreak(skipped);
      const gainParts = [`보너스 +💵 ${bonus}`];
      if (res.fairyCashGain > 0) gainParts.push(`동료 +💵 ${res.fairyCashGain.toLocaleString()}`);
      if (res.settledEnergy > 0) gainParts.push(`연구 +⚡${res.settledEnergy}`);
      if (res.craftSettled > 0) gainParts.push(`가공 +${res.craftSettled}`);
      earlySummary = gainParts.join(" · ");
      spawnFloatingText(player.x, 2.2, player.z, `⚡ 조기 시작 +💵 ${(bonus + res.fairyCashGain).toLocaleString()}`, "#f7dca1");
      if (res.settledEnergy > 0) {
        spawnFloatingText(BUILDING_POS.energy_lab.x, 2.4, BUILDING_POS.energy_lab.z + 2.5, `⚡ 휴식 ${Math.ceil(skipped)}초 정산 +${res.settledEnergy}`, "#c084fc");
      }
    }

    const phase = getCurrentPhase();
    const theme = PHASE_THEMES[phase];
    const isBossStage = s % STAGES_PER_PHASE === 0;
    if (isBossStage) {
      spawnMonster(theme, theme.boss, true, phase);
      showToast(`👑 STAGE ${s} 보스 출현! [${theme.boss.name}] (스킬 ${phase + 1}단계부터 피해!)${earlySummary ? ` · ${earlySummary}` : ""}`);
      if (window.Engine) window.Engine.panCameraTo(22, 0, 1.3);
    } else if (isEarlyBonus && skipped > 0) {
      showToast(`⚡ STAGE ${s}/${TOTAL_STAGES} 조기 시작! (${Math.ceil(skipped)}초 정산: ${earlySummary})`);
    } else {
      showToast(`⚔️ STAGE ${s}/${TOTAL_STAGES} 시작! [${theme.name}]`);
    }
    spawnStageTick();
    saveGame(false);
  }

  function spawnStageTick() {
    const phase = getCurrentPhase();
    const theme = PHASE_THEMES[phase];
    const idxInPhase = (state.stage - 1) % STAGES_PER_PHASE; // 0..3
    if (idxInPhase === STAGES_PER_PHASE - 1) {
      // Boss stage (4th stage of each phase): spawn all 3 normal monsters of the phase together (1.5x HP)
      for (let i = 0; i < theme.monsters.length; i++) {
        spawnMonster(theme, theme.monsters[i], false, phase, 1.5);
      }
    } else {
      const spec = theme.monsters[idxInPhase];
      for (let i = 0; i < NORMAL_SPAWN_COUNT; i++) {
        spawnMonster(theme, spec, false, phase);
      }
    }
  }

  function startNextStageNow() {
    if (runtime.gameOver || state.allCleared) return;
    if (runtime.stageActive) {
      showToast("⚔️ 현재 Stage 전투가 진행 중입니다!");
      return;
    }
    startStage(state.stage, true);
  }

  // ---------------------------------------------------------------------------
  // Main Update Loops
  // ---------------------------------------------------------------------------
  function updatePlayer(dt) {
    let mx = input.joyActive ? input.joyX : 0;
    let mz = input.joyActive ? input.joyY : 0;
    if (input.keys.has("KeyW") || input.keys.has("ArrowUp")) mz -= 1;
    if (input.keys.has("KeyS") || input.keys.has("ArrowDown")) mz += 1;
    if (input.keys.has("KeyA") || input.keys.has("ArrowLeft")) mx -= 1;
    if (input.keys.has("KeyD") || input.keys.has("ArrowRight")) mx += 1;

    const len = Math.hypot(mx, mz);
    if (len > 1) { mx /= len; mz /= len; }
    const spd = 8.2 * (state.speedUpgraded ? 1.25 : 1.0);
    player.vx = mx * spd;
    player.vz = mz * spd;

    // Allow hero to exit East Gate corridor (|z| <= 4.6) out to battlefield x <= 33.5
    const nextX = Math.max(-16.5, Math.min(33.5, player.x + player.vx * dt));
    let nextZ = Math.max(-15.0, Math.min(18.2, player.z + player.vz * dt));
    if (nextX > 17.2 && Math.abs(player.z) <= 4.6) {
      nextZ = Math.max(-4.6, Math.min(4.6, nextZ));
    }
    const maxX = Math.abs(nextZ) <= 4.6 ? 33.5 : 17.2;
    player.x = Math.min(maxX, nextX);
    player.z = nextZ;

    // Prevent hero from clipping through solid buildings
    const blockers = [
      { x: BUILDING_POS.ore_market.x, z: BUILDING_POS.ore_market.z, rx: 1.85, rz: 1.25 },
      { x: BUILDING_POS.fairy_shrine.x, z: BUILDING_POS.fairy_shrine.z, rx: 1.9, rz: 1.5 },
    ];
    if (state.goldKilnBuilt) blockers.push({ x: BUILDING_POS.gold_kiln.x, z: BUILDING_POS.gold_kiln.z, rx: 1.6, rz: 1.3 });
    if (state.starWorkshopBuilt) blockers.push({ x: BUILDING_POS.star_crystal_workshop.x, z: BUILDING_POS.star_crystal_workshop.z, rx: 1.6, rz: 1.3 });
    if (state.mixerBuilt) blockers.push({ x: BUILDING_POS.star_gold_mixer.x, z: BUILDING_POS.star_gold_mixer.z, rx: 1.6, rz: 1.3 });
    if (state.labLv > 0) blockers.push({ x: BUILDING_POS.energy_lab.x, z: BUILDING_POS.energy_lab.z, rx: 2.2, rz: 1.6 });
    for (const b of blockers) {
      const dx = player.x - b.x;
      const dz = player.z - b.z;
      if (Math.abs(dx) < b.rx && Math.abs(dz) < b.rz) {
        const ox = b.rx - Math.abs(dx);
        const oz = b.rz - Math.abs(dz);
        if (ox < oz) player.x = b.x + Math.sign(dx || 1) * b.rx;
        else player.z = b.z + Math.sign(dz || 1) * b.rz;
      }
    }

    if (Math.hypot(player.vx, player.vz) > 0.3) {
      player.rotY = Math.atan2(player.vx, player.vz);
    }
    if (player.swingTimer > 0) player.swingTimer = Math.max(0, player.swingTimer - dt);

    if (sceneObjs.hero && window.Entities) {
      sceneObjs.hero.root.position.set(player.x, 0, player.z);
      sceneObjs.hero.root.rotation.y = sceneObjs.hero.isHD2D ? 0 : player.rotY;
      window.Entities.animatePlayerHero(sceneObjs.hero, {
        vx: player.vx, vz: player.vz, moveSpeed: spd,
        swingProgress: player.swingTimer > 0 ? 1 - player.swingTimer / player.swingDuration : 0,
        bagCount: getTotalBagCount(), dt,
      });
    }

    if (runtime.philosopherHalo) {
      runtime.philosopherHalo.visible = false;
    }
    if (runtime.sageAuraRing) {
      runtime.sageAuraRing.visible = false;
    }
    if (runtime.attackRangeRing) {
      runtime.attackRangeRing.visible = runtime.stageActive || player.x >= HERO_COMBAT_X_MIN;
    }

    const hbf = typeof document !== "undefined" ? document.getElementById("hero-bag-float") : null;
    if (hbf && window.Engine && getTotalBagCount() > 0) {
      const heroH = (sceneObjs.hero && sceneObjs.hero.sprite && sceneObjs.hero.sprite.userData._baseH) || 3.15;
      const p = window.Engine.worldToScreen({ x: player.x, y: heroH * 1.95, z: player.z });
      const px = Math.round(p.x);
      const py = Math.round(p.y);
      const posKey = `${px}|${py}`;
      if (posKey !== runtime._lastHbfPosKey) {
        runtime._lastHbfPosKey = posKey;
        hbf.style.left = `${px}px`;
        hbf.style.top = `${py}px`;
      }
    }
  }

  function updateHarvestAndLogistics(dt) {
    if (runtime.transferSfxCd > 0) runtime.transferSfxCd = Math.max(0, runtime.transferSfxCd - dt);
    if (runtime.mixerFlyVfxCd > 0) runtime.mixerFlyVfxCd = Math.max(0, runtime.mixerFlyVfxCd - dt);
    if (runtime.labProdFxCd > 0) runtime.labProdFxCd = Math.max(0, runtime.labProdFxCd - dt);
    const resSpdLv = Math.max(0, Math.min(2, state.resourceSpeedLv != null ? state.resourceSpeedLv : (state.resourceSpeedUpgraded ? 1 : 0)));
    const resRateMult = resSpdLv >= 2 ? 4.0 : resSpdLv === 1 ? 2.0 : 1.0;
    // 1. Node respawn, hit wobble & hero harvest with parabolic flying item juice
    for (const node of runtime.farmNodes) {
      if (node.respawnTimer > 0) {
        node.respawnTimer -= dt * resRateMult;
        if (node.respawnTimer <= 0) {
          node.respawnTimer = 0;
          node.hp = node.maxHp;
          if (node.entity && node.entity.visualRoot) node.entity.visualRoot.scale.set(1, 1, 1);
        }
      } else if (node.hitAnim > 0) {
        node.hitAnim = Math.max(0, node.hitAnim - dt);
        if (node.entity && node.entity.visualRoot) {
          const wob = 1 + Math.sin(node.hitAnim * 36) * 0.18;
          node.entity.visualRoot.scale.set(wob, 2 - wob, wob);
        }
      }
    }

    if (player.harvestCooldown > 0) player.harvestCooldown -= dt;
    if (player.harvestCooldown <= 0) {
      let best = null;
      let bestD = 2.8;
      for (const n of runtime.farmNodes) {
        if (n.respawnTimer > 0) continue;
        if (!canAddToBag(n.kind)) continue;
        const d = Math.hypot(n.x - player.x, n.z - player.z);
        if (d < bestD) { bestD = d; best = n; }
      }
      if (best) {
        player.harvestCooldown = 0.28;
        player.swingTimer = player.swingDuration;
        best.hp -= 1;
        best.hitAnim = 0.22;
        const meta = ITEM_META[best.kind];
        spawnBurstVfx(best.x, 0.85, best.z, meta.color, 5);
        if (best.hp <= 0) {
          best.respawnTimer = 4.0;
          if (best.entity && best.entity.visualRoot) best.entity.visualRoot.scale.set(0.01, 0.01, 0.01);
        }
        addToBag(best.kind);
        spawnFlyingItem(best.kind, best.x, 0.9, best.z, player.x, 1.4, player.z);
        spawnFloatingText(best.x, 1.5, best.z, `+1 ${meta.icon}`, "#bae6fd");
        playTone(540 + Math.min(260, getBagForItem(best.kind).length * 14), 0.05, "sine", 0.06);
      }
    }

    // 2. Manual Hero Transfers (Bags / Stored Resources -> Buildings) & Live Tile Hints
    if (player.transferCooldown > 0) player.transferCooldown -= dt;

    let activeTileHint = null;
    const consumeFromHero = (type) => {
      if (!consumeResource(type)) return false;
      player.transferCooldown = 0.06;
      if (runtime.transferSfxCd <= 0) {
        runtime.transferSfxCd = 0.11;
        playTone(420, 0.04, "triangle", 0.03);
      }
      return true;
    };
    const hasHeroItem = (type) => countInBags(type) > 0 || ((state.resources && state.resources[type]) || 0) > 0;
    const edgeCheckMissingItem = (edgeKey, isOn, itemType) => {
      const wasOn = Boolean(runtime.tileEdgeFlags[edgeKey]);
      runtime.tileEdgeFlags[edgeKey] = isOn;
      if (isOn && !wasOn && !hasHeroItem(itemType) && !hasObtained(itemType)) {
        const spec = getMissingProducerForItem(itemType);
        if (spec) showReqBuildingModal(spec);
      }
    };

    // Ore Market: single progression sell pallet (ore -> gold -> philosopher_stone)
    const om = runtime.buildings.ore_market;
    if (om) {
      const onPallet = Math.hypot(player.x - om.sellX, player.z - om.sellZ) < 1.55;
      if (window.Entities && om.sellPallet) window.Entities.updateWoodenPalletZone(om.sellPallet, onPallet ? 1 : 0, runtime.time);
      const sellMode = getMarketSellMode();
      const wasOnMarketSell = Boolean(runtime.tileEdgeFlags.ore_market_sell);
      runtime.tileEdgeFlags.ore_market_sell = onPallet;
      if (sellMode === "ore") {
        edgeCheckMissingItem("ore_market", onPallet, "ore");
        if (onPallet) {
          activeTileHint = {
            ico: "🪨",
            title: "원석 교역소 · 필요 재료: 🪨 광석",
            src: `광석 1개 → 💵 10 (${RESOURCE_SOURCES.ore})`,
          };
          if (player.transferCooldown <= 0 && consumeFromHero("ore")) {
            om.cash += 10;
            spawnFloatingText(om.sellX, 2.0, om.sellZ, "+💵 10", "#4ade80");
          }
        }
      } else {
        if (onPallet) {
          if (sellMode === "gold") {
            const goldVal = ITEM_META.gold.sellValue;
            activeTileHint = {
              ico: "🪙",
              title: "원석 교역소 금 판매 · 수량 선택 판매",
              src: `금 1개 → 💵 ${goldVal.toLocaleString()} (${RESOURCE_SOURCES.gold})`,
            };
          } else {
            const stoneVal = ITEM_META.philosopher_stone.sellValue;
            activeTileHint = {
              ico: "💎",
              title: "원석 교역소 현자의 돌 판매 · 수량 선택 판매",
              src: `현자의 돌 1개 → 💵 ${stoneVal.toLocaleString()} (${RESOURCE_SOURCES.philosopher_stone})`,
            };
          }
          if (!wasOnMarketSell) {
            openSellModal(sellMode);
          }
        }
      }
    }

    // Gold Kiln: deposit ore (20 -> 1 gold) via dedicated input pallet ONLY
    const gk = runtime.buildings.gold_kiln;
    const onGkPallet = Boolean(gk && state.goldKilnBuilt && Math.hypot(player.x - gk.inX, player.z - gk.inZ) < 1.95);
    const onGkIn = onGkPallet;
    if (window.Entities && gk && gk.inPallet) window.Entities.updateWoodenPalletZone(gk.inPallet, onGkPallet ? 1 : 0, runtime.time);
    edgeCheckMissingItem("gold_kiln_in", onGkIn, "ore");
    if (onGkIn) {
      activeTileHint = {
        ico: "🪨",
        title: "금 나와라 뚝딱 가마 · 필요 재료: 🪨 광석 20개",
        src: `현재 투입: 🪨 ${gk.inQueue.length}/20 → 🪙 금 1개 (${RESOURCE_SOURCES.ore})`,
      };
      if (player.transferCooldown <= 0 && consumeFromHero("ore")) {
        gk.inQueue.push("ore");
      }
    }
    // Gold Kiln output tile: collect produced gold into global state.resources.gold
    if (gk && state.goldKilnBuilt && gk.outCount > 0 && Math.hypot(player.x - gk.outX, player.z - gk.outZ) < 2.0) {
      const amt = gk.outCount;
      gk.outCount = 0;
      state.resources.gold += amt;
      markObtained("gold");
      spawnFloatingText(player.x, 2.2, player.z, `+🪙 금 ${amt}`, "#f5b942");
      playTone(840, 0.08, "triangle", 0.05);
    }

    // Star Crystal Workshop: deposit stardust (10 -> 1 star_crystal) via dedicated input pallet ONLY
    const sw = runtime.buildings.star_crystal_workshop;
    if (sw && state.starWorkshopBuilt) {
      const onSwPallet = Math.hypot(player.x - sw.inX, player.z - sw.inZ) < 1.95;
      if (window.Entities && sw.inPallet) window.Entities.updateWoodenPalletZone(sw.inPallet, onSwPallet ? 1 : 0, runtime.time);
      edgeCheckMissingItem("star_workshop_in", onSwPallet, "stardust");
      if (onSwPallet) {
        activeTileHint = {
          ico: "✨",
          title: "별가루 뭉치기 공방 · 필요 재료: ✨ 별가루 10개",
          src: `현재 투입: ✨ ${sw.inQueue.length}/10 → 💠 별빛 결정 1개 (${RESOURCE_SOURCES.stardust})`,
        };
        if (player.transferCooldown <= 0 && consumeFromHero("stardust")) {
          sw.inQueue.push("stardust");
        }
      }
      // Collect produced star_crystal into global state.resources.star_crystal
      if (sw.outCount > 0 && Math.hypot(player.x - sw.outX, player.z - sw.outZ) < 2.0) {
        const amt = sw.outCount;
        sw.outCount = 0;
        state.resources.star_crystal += amt;
        markObtained("star_crystal");
        spawnFloatingText(player.x, 2.2, player.z, `+💠 별빛 결정 ${amt}`, "#38bdf8");
        playTone(880, 0.08, "triangle", 0.05);
      }
    } else {
      runtime.tileEdgeFlags.star_workshop_in = false;
    }

    // Star Gold Mixer: deposit gold & star_crystal (10 + 20 -> 1 philosopher_stone) via dedicated input pallet ONLY
    const mx = runtime.buildings.star_gold_mixer;
    const onMxPallet = Boolean(mx && state.mixerBuilt && Math.hypot(player.x - mx.inX, player.z - mx.inZ) < 1.95);
    const onMx = onMxPallet;
    if (window.Entities && mx && mx.inPallet) window.Entities.updateWoodenPalletZone(mx.inPallet, onMxPallet ? 1 : 0, runtime.time);
    const wasOnMx = Boolean(runtime.tileEdgeFlags.star_gold_mixer);
    runtime.tileEdgeFlags.star_gold_mixer = onMx;
    if (onMx) {
      const hasGold = hasHeroItem("gold");
      const hasCrystal = hasHeroItem("star_crystal");
      if (!wasOnMx) {
        if (!hasGold && !hasObtained("gold")) {
          const spec = getMissingProducerForItem("gold");
          if (spec) showReqBuildingModal(spec);
        } else if (!hasCrystal && !hasObtained("star_crystal")) {
          const spec = getMissingProducerForItem("star_crystal");
          if (spec) showReqBuildingModal(spec);
        }
      }
      const missGoldProd = !hasGold && !state.goldKilnBuilt ? getMissingProducerForItem("gold") : null;
      const missCrystalProd = !hasCrystal && !state.starWorkshopBuilt ? getMissingProducerForItem("star_crystal") : null;
      let mixerSrc = `현재 투입: 🪙 금 ${mx.inGold.length}/10 · 💠 결정 ${mx.inCrystal.length}/20 → 💎 현자의 돌`;
      if (missGoldProd) mixerSrc = `⚠️ ${missGoldProd.desc}`;
      else if (missCrystalProd) mixerSrc = `⚠️ ${missCrystalProd.desc}`;
      activeTileHint = {
        ico: "⭐",
        title: "우주최강 금별 믹서기 · 필요 재료: 🪙 금 10 + 💠 별빛 결정 20",
        src: mixerSrc,
      };
      if (player.transferCooldown <= 0) {
        const maxCrystalAllowed = Math.floor(mx.inGold.length / 10) * 20;
        const shouldFeedCrystal = mx.inCrystal.length < maxCrystalAllowed && hasHeroItem("star_crystal");
        if (shouldFeedCrystal && consumeFromHero("star_crystal")) {
          mx.inCrystal.push("star_crystal");
          if (runtime.mixerFlyVfxCd <= 0) {
            runtime.mixerFlyVfxCd = 0.14;
            spawnFlyingItem("star_crystal", player.x, 1.3, player.z, mx.x, 1.1, mx.z);
          }
        } else if (consumeFromHero("gold")) {
          mx.inGold.push("gold");
          if (runtime.mixerFlyVfxCd <= 0) {
            runtime.mixerFlyVfxCd = 0.14;
            spawnFlyingItem("gold", player.x, 1.3, player.z, mx.x, 1.1, mx.z);
          }
        }
      }
    }
    // Star Gold Mixer output tile: collect produced philosopher_stone into global resources
    if (mx && state.mixerBuilt && mx.outCount > 0 && Math.hypot(player.x - mx.outX, player.z - mx.outZ) < 2.0) {
      const amt = mx.outCount;
      mx.outCount = 0;
      state.resources.philosopher_stone = (state.resources.philosopher_stone || 0) + amt;
      markObtained("philosopher_stone");
      spawnFloatingText(player.x, 2.2, player.z, `+💎 현자의 돌 ${amt}`, "#f43f5e");
      playTone(920, 0.1, "triangle", 0.05);
    }

    // Energy Lab input pallet at (-4.5, -12.6)
    const lab = runtime.buildings.energy_lab;
    const labInX = lab && lab.inX !== undefined ? lab.inX : BUILDING_POS.energy_lab_in.x;
    const labInZ = lab && lab.inZ !== undefined ? lab.inZ : BUILDING_POS.energy_lab_in.z;
    const onLabIn = Boolean(lab && state.labLv > 0 && Math.hypot(player.x - labInX, player.z - labInZ) < 2.2);
    if (onLabIn) {
      const spec = LAB_LEVELS[state.labLv];
      const reqType = spec.inputType;
      const reqMeta = ITEM_META[reqType];
      let validLabIn = 0;
      for (let i = 0; i < runtime.labInputQueue.length; i++) {
        if (runtime.labInputQueue[i] === reqType) validLabIn++;
      }
      edgeCheckMissingItem("energy_lab_in", true, reqType);
      const hasReq = hasHeroItem(reqType);
      const missProd = !hasReq && !hasObtained(reqType) ? getMissingProducerForItem(reqType) : null;
      activeTileHint = {
        ico: reqMeta.icon,
        title: `몽글몽글 연구실 Lv.${state.labLv} · 필요 재료: ${reqMeta.icon} ${reqMeta.label} ${spec.inputAmt}개`,
        src: missProd ? `⚠️ ${missProd.desc}` : `현재 투입: ${validLabIn}/${spec.inputAmt} (${RESOURCE_SOURCES[reqType]})`,
      };
      if (player.transferCooldown <= 0 && consumeFromHero(reqType)) {
        runtime.labInputQueue.push(reqType);
      }
    } else {
      runtime.tileEdgeFlags.energy_lab_in = false;
    }

    runtime.hasActiveTileHint = Boolean(activeTileHint);

    // Update live Material Tile Requirement Banner
    if (activeTileHint) {
      syncHintPopup(true, activeTileHint.ico, activeTileHint.title, activeTileHint.src);
    }

    // Collect cash pedestals
    for (const key of ["ore_market"]) {
      const b = runtime.buildings[key];
      if (!b || !b.pedestal || b.cash <= 0) continue;
      const px = b.cashX !== undefined ? b.cashX : b.x;
      const pz = b.cashZ !== undefined ? b.cashZ : b.z + 2.4;
      if (Math.hypot(player.x - px, player.z - pz) < 2.1) {
        const amt = b.cash;
        b.cash = 0;
        state.gems += amt;
        if (key === "ore_market") state.tutSoldOre = true;
        spawnBurstVfx(px, 0.9, pz, 0x4ade80, 6);
        spawnFloatingText(player.x, 2.1, player.z, `+💵 ${amt.toLocaleString()}`, "#4ade80");
        playTone(740, 0.08, "sine", 0.05);
      }
    }

    // Collect Energy from Single Unified Lab Output Tile (3.8, -12.6)
    const uniTile = runtime.labTile;
    if (uniTile && uniTile.root.visible && Math.hypot(player.x - uniTile.x, player.z - uniTile.z) < 2.0) {
      let pickedAny = false;
      for (const tier of [1, 2, 3]) {
        const amt = state.labStored[tier] || 0;
        if (amt > 0) {
          state.labStored[tier] = 0;
          addEnergyAmount(tier, amt);
          spawnFloatingText(player.x, 2.2, player.z, `+${ENERGY_META[tier].icon} ${amt}`, ENERGY_META[tier].accent);
          pickedAny = true;
        }
      }
      if (pickedAny) playTone(880, 0.08, "triangle", 0.05);
    }

    // 3. Building Craft Loops & Overhead Queue / Output Tile Banners
    if (om && om.entity) {
      window.Entities.animateProductionMachine(om.entity, (om.cash || 0) > 0, dt);
    }

    if (gk && state.goldKilnBuilt) {
      let produced = 0;
      while (gk.inQueue.length >= 20) {
        gk.inQueue.splice(0, 20);
        gk.outCount += 1;
        produced += 1;
      }
      gk.progress = 0;
      if (produced > 0) spawnBurstVfx(gk.outX, 1.0, gk.outZ, 0xf5b942, 6);
      window.Entities.animateProductionMachine(gk.entity, produced > 0 || gk.outCount > 0, dt);
      if (gk.banner) {
        window.Entities.updateOverheadBannerSprite(gk.banner, `🔥 금 가마 (🪨 ${gk.inQueue.length}/20)`, "#f5b942", undefined, undefined, 120);
      }
      if (gk.outTile) {
        gk.outTile.orb.rotation.y += dt * 1.8;
        window.Entities.updateOverheadBannerSprite(gk.outTile.topSprite, "🪙 금 수거", "#f5b942");
        window.Entities.updateOverheadBannerSprite(gk.outTile.bottomSprite, `보관: ${gk.outCount}`, "#f7dca1", undefined, undefined, 120);
        if (gk.outTile.collectPin) {
          window.Entities.updateCollectPinSprite(gk.outTile.collectPin, {
            icon: "🪙",
            countText: gk.outCount > 0 ? String(gk.outCount) : "",
            bgColor: "#d97706",
            visible: gk.outCount > 0,
            pulseTime: runtime.time,
            baseY: 2.45,
            throttleMs: 120
          });
        }
      }
    }

    if (sw && state.starWorkshopBuilt) {
      let produced = 0;
      while (sw.inQueue.length >= 10) {
        sw.inQueue.splice(0, 10);
        sw.outCount += 1;
        produced += 1;
      }
      sw.progress = 0;
      if (produced > 0) spawnBurstVfx(sw.outX, 1.0, sw.outZ, 0x38bdf8, 6);
      window.Entities.animateProductionMachine(sw.entity, produced > 0 || sw.outCount > 0, dt);
      if (sw.banner) {
        window.Entities.updateOverheadBannerSprite(sw.banner, `✨ 별가루 공방 (✨ ${sw.inQueue.length}/10)`, "#38bdf8", undefined, undefined, 120);
      }
      if (sw.outTile) {
        sw.outTile.orb.rotation.y += dt * 1.8;
        window.Entities.updateOverheadBannerSprite(sw.outTile.topSprite, "💠 결정 수거", "#38bdf8");
        window.Entities.updateOverheadBannerSprite(sw.outTile.bottomSprite, `보관: ${sw.outCount}`, "#f7dca1", undefined, undefined, 120);
        if (sw.outTile.collectPin) {
          window.Entities.updateCollectPinSprite(sw.outTile.collectPin, {
            icon: "💠",
            countText: sw.outCount > 0 ? String(sw.outCount) : "",
            bgColor: "#0284c7",
            visible: sw.outCount > 0,
            pulseTime: runtime.time,
            baseY: 2.45,
            throttleMs: 120
          });
        }
      }
    }

    if (mx && state.mixerBuilt) {
      let produced = 0;
      while (mx.inGold.length >= 10 && mx.inCrystal.length >= 20) {
        mx.inGold.splice(0, 10);
        mx.inCrystal.splice(0, 20);
        mx.outCount = (mx.outCount || 0) + 1;
        produced += 1;
      }
      mx.progress = 0;
      if (produced > 0) {
        spawnFloatingText(mx.outX, 2.2, mx.outZ, `+💎 현자의 돌 ${produced > 1 ? produced + "개 " : ""}완성!`, "#f43f5e");
        spawnBurstVfx(mx.outX, 1.2, mx.outZ, 0xf43f5e, 6);
      }
      window.Entities.animateProductionMachine(mx.entity, produced > 0 || (mx.outCount || 0) > 0, dt);
      if (mx.banner) {
        window.Entities.updateOverheadBannerSprite(mx.banner, `⭐ 금별 믹서기 (🪙${mx.inGold.length}/10 · 💠${mx.inCrystal.length}/20)`, "#facc15", undefined, undefined, 120);
      }
      if (mx.outTile) {
        mx.outTile.orb.rotation.y += dt * 1.8;
        window.Entities.updateOverheadBannerSprite(mx.outTile.topSprite, "💎 현자의 돌 수거", "#f43f5e");
        window.Entities.updateOverheadBannerSprite(mx.outTile.bottomSprite, `보관: ${mx.outCount || 0}`, "#f7dca1", undefined, undefined, 120);
        if (mx.outTile.collectPin) {
          window.Entities.updateCollectPinSprite(mx.outTile.collectPin, {
            icon: "💎",
            countText: (mx.outCount || 0) > 0 ? String(mx.outCount) : "",
            bgColor: "#e11d48",
            visible: (mx.outCount || 0) > 0,
            pulseTime: runtime.time,
            baseY: 2.45,
            throttleMs: 120
          });
        }
      }
    }

    // Sync Visual 3D Cash Bundle Stacks & Amount Badges on Pedestals
    for (const key of ["ore_market"]) {
      syncCashPedestal(runtime.buildings[key]);
    }

    // 4. Monggle Energy Lab (Instant transmutation with zero production delay)
    if (state.labLv > 0) {
      const spec = LAB_LEVELS[state.labLv];
      let validCount = 0;
      for (let i = 0; i < runtime.labInputQueue.length; i++) {
        if (runtime.labInputQueue[i] === spec.inputType) validCount++;
      }
      const activeTier = state.labLv >= 5 ? 3 : state.labLv >= 3 ? 2 : 1;
      let producedAny = false;
      while (validCount >= spec.inputAmt) {
        let rem = spec.inputAmt;
        for (let i = runtime.labInputQueue.length - 1; i >= 0 && rem > 0; i--) {
          if (runtime.labInputQueue[i] === spec.inputType) {
            runtime.labInputQueue.splice(i, 1);
            rem--;
          }
        }
        validCount -= spec.inputAmt;
        for (const [tStr, amt] of Object.entries(spec.out)) {
          const t = Number(tStr);
          state.labStored[t] = (state.labStored[t] || 0) + amt;
        }
        producedAny = true;
      }
      runtime.labProgress = 0;
      if (producedAny && runtime.labProdFxCd <= 0) {
        runtime.labProdFxCd = 0.18;
        if (runtime.labTile) spawnBurstVfx(runtime.labTile.x, 1.0, runtime.labTile.z, ENERGY_META[activeTier].hex, 6);
        playTone(960, 0.12, "triangle", 0.05);
      }

      if (runtime.labTile && runtime.labTile.root.visible) {
        runtime.labTile.orb.rotation.y += dt * 1.8;
        const storedAmt = state.labStored[activeTier] || 0;
        const topText = `${ENERGY_META[activeTier].icon} 즉시 연성 (${ITEM_META[spec.inputType].icon} ${validCount}/${spec.inputAmt})`;
        window.Entities.updateOverheadBannerSprite(runtime.labTile.topSprite, topText, ENERGY_META[activeTier].accent, undefined, undefined, 120);
        window.Entities.updateOverheadBannerSprite(runtime.labTile.bottomSprite, `보관: ${storedAmt}`, "#f7dca1", undefined, undefined, 120);
        if (runtime.labTile.collectPin) {
          window.Entities.updateCollectPinSprite(runtime.labTile.collectPin, {
            icon: ENERGY_META[activeTier].icon,
            countText: storedAmt > 0 ? String(storedAmt) : "",
            bgColor: activeTier === 3 ? "#d97706" : activeTier === 2 ? "#dc2626" : "#9333ea",
            visible: storedAmt > 0,
            pulseTime: runtime.time,
            baseY: 2.45,
            throttleMs: 120
          });
        }
      }
    }

    // 5. Category Building Animations & Blueprint Ghost Animations
    if (window.Entities) {
      if (state.labLv > 0 && runtime.buildings.energy_lab) {
        window.Entities.animateCategoryBuilding(runtime.buildings.energy_lab.entity, dt);
      }
      if (runtime.buildings.fairy_shrine) {
        window.Entities.animateCategoryBuilding(runtime.buildings.fairy_shrine.entity, dt);
      }
    }
    for (const key of ["gold_kiln", "star_crystal_workshop", "star_gold_mixer", "energy_lab"]) {
      const b = runtime.buildings[key];
      if (b && b.blueprint && b.blueprint.root.visible) {
        b.blueprint.runeRing.rotation.z += dt * 0.6;
        b.blueprint.holoMesh.position.y = 1.2 + Math.sin(runtime.time * 2.2) * 0.08;
      }
    }
  }

  function updateFairies(dt) {
    const carryCap = getHeroBagCap();
    const om = runtime.buildings.ore_market;
    const gk = runtime.buildings.gold_kiln;
    const sw = runtime.buildings.star_crystal_workshop;
    const lab = runtime.buildings.energy_lab;
    const labInX = lab && lab.inX !== undefined ? lab.inX : BUILDING_POS.energy_lab_in.x;
    const labInZ = lab && lab.inZ !== undefined ? lab.inZ : BUILDING_POS.energy_lab_in.z;

    const fairySpeedMult = Math.pow(1.15, Math.max(0, Math.min(1, state.fairySpeedLv || 0)));
    const resFairyMult = getResourceFairySpeedMult();

    for (const f of runtime.fairies) {
      if (f.workCd > 0) f.workCd -= dt;
      const d = f.def;
      const moveSpd = d.speed * fairySpeedMult * resFairyMult;
      if (f.entity) f.entity._idle = false;

      // Stardust allies (Nami, Chopper): if Lab is Lv.3+ and Crystal Workshop is NOT built, wait at village center
      if (d.role === "stardust") {
        if (state.labLv >= 3 && !state.starWorkshopBuilt) {
          if (f.state !== "wait_workshop") {
            f.state = "wait_workshop";
            if (d.idx === 1 && !f.namiWarnedWorkshop) {
              f.namiWarnedWorkshop = true;
              showToast("🧭 나미: 연구실 3단계엔 별빛 결정이 필요해요! 남동쪽에 [✨ 별가루 뭉치기 공방]을 지어주세요!");
              spawnFloatingText(f.x, 2.4, f.z, "💬 결정 공방을 지어주세요!", "#38bdf8");
            }
          }
          if (d.idx === 1 && f.entity && f.entity.speechBubble) f.entity.speechBubble.visible = true;
        } else if (f.state === "wait_workshop") {
          if (f.entity && f.entity.speechBubble) f.entity.speechBubble.visible = false;
          if (d.idx === 1) f.namiWarnedWorkshop = false;
          f.state = f.bag.length >= carryCap ? "deliver_workshop" : "seek";
          if (f.state === "seek") f.targetNode = null;
        }
      }

      if (f.state === "wait_workshop") {
        const cx = HERO_SPAWN.x;
        const cz = HERO_SPAWN.z;
        const dx = cx - f.x;
        const dz = cz - f.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.35) {
          f.x += (dx / dist) * moveSpd * dt;
          f.z += (dz / dist) * moveSpd * dt;
          if (!f.entity.isHD2D) f.entity.root.rotation.y = Math.atan2(dx, dz);
        } else if (f.entity) {
          f.entity._idle = true;
        }
      } else if (f.state === "seek") {
        if (!f.targetNode || f.targetNode.respawnTimer > 0) {
          const list = runtime.farmNodes.filter((n) => n.kind === d.role && n.respawnTimer <= 0);
          if (list.length > 0) {
            const claimed = new Set();
            for (const other of runtime.fairies) {
              if (other !== f && other.targetNode) claimed.add(other.targetNode);
            }
            const unclaimed = list.filter((n) => !claimed.has(n));
            const pool = unclaimed.length > 0 ? unclaimed : list;
            let bestNode = pool[0];
            let bestDist = Math.hypot(bestNode.x - f.x, bestNode.z - f.z);
            for (let i = 1; i < pool.length; i++) {
              const distToNode = Math.hypot(pool[i].x - f.x, pool[i].z - f.z);
              if (distToNode < bestDist) {
                bestDist = distToNode;
                bestNode = pool[i];
              }
            }
            f.targetNode = bestNode;
          }
        }
        if (f.targetNode) {
          const dx = f.targetNode.x - f.x;
          const dz = f.targetNode.z - f.z;
          const dist = Math.hypot(dx, dz);
          if (dist > 1.0) {
            f.x += (dx / dist) * moveSpd * dt;
            f.z += (dz / dist) * moveSpd * dt;
            if (!f.entity.isHD2D) f.entity.root.rotation.y = Math.atan2(dx, dz);
          } else if (f.workCd <= 0) {
            f.workCd = 0.45 / resFairyMult;
            for (let k = 0; k < d.yieldPerHit && f.bag.length < carryCap; k++) {
              f.bag.push(d.role);
            }
            f.targetNode.hp -= 1;
            if (f.targetNode.hp <= 0) {
              f.targetNode.respawnTimer = 4.0;
              if (f.targetNode.entity && f.targetNode.entity.visualRoot) f.targetNode.entity.visualRoot.scale.set(0.01, 0.01, 0.01);
              f.targetNode = null;
            }
            if (f.bag.length >= carryCap) {
              if (d.role === "ore") {
                f.state = ((d.idx === 0 || d.idx === 2) && state.goldKilnBuilt && gk)
                  ? "deliver_kiln"
                  : "deliver_market";
              } else {
                f.state = (state.labLv >= 3 && state.starWorkshopBuilt && sw)
                  ? "deliver_workshop"
                  : "deliver_lab";
              }
            }
          }
        }
      } else if (f.state === "deliver_kiln") {
        const gx = gk && gk.inX !== undefined ? gk.inX : BUILDING_POS.gold_kiln.x;
        const gz = gk && gk.inZ !== undefined ? gk.inZ : BUILDING_POS.gold_kiln.z;
        const dx = gx - f.x;
        const dz = gz - f.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 1.1) {
          f.x += (dx / dist) * moveSpd * dt;
          f.z += (dz / dist) * moveSpd * dt;
          if (!f.entity.isHD2D) f.entity.root.rotation.y = Math.atan2(dx, dz);
        } else {
          const count = f.bag.length;
          f.bag.length = 0;
          if (count > 0 && gk) {
            markObtained("ore");
            for (let k = 0; k < count; k++) gk.inQueue.push("ore");
            let produced = 0;
            while (gk.inQueue.length >= 20) {
              gk.inQueue.splice(0, 20);
              gk.outCount += 1;
              produced += 1;
            }
            if (produced > 0) {
              gk.progress = 0;
              spawnBurstVfx(gk.outX, 1.0, gk.outZ, 0xf5b942, 6);
            }
            spawnFloatingText(f.x, 1.7, f.z, `+🪨 ${count} → 금 가마!`, "#f5b942");
          }
          if (gk && gk.outCount > 0) {
            f.state = "collect_kiln_gold";
          } else {
            f.state = "seek";
            f.targetNode = null;
          }
        }
      } else if (f.state === "collect_kiln_gold") {
        if (!gk || !state.goldKilnBuilt) {
          f.state = "seek";
          f.targetNode = null;
        } else {
          const dx = gk.outX - f.x;
          const dz = gk.outZ - f.z;
          const dist = Math.hypot(dx, dz);
          if (dist > 1.1) {
            f.x += (dx / dist) * moveSpd * dt;
            f.z += (dz / dist) * moveSpd * dt;
            if (!f.entity.isHD2D) f.entity.root.rotation.y = Math.atan2(dx, dz);
          } else if (gk.outCount > 0) {
            const amt = gk.outCount;
            gk.outCount = 0;
            markObtained("gold");
            state.resources.gold = (state.resources.gold || 0) + amt;
            spawnFloatingText(gk.outX, 2.0, gk.outZ, `+🪙 금 ${amt} 회수`, "#f5b942");
            playTone(840, 0.06, "triangle", 0.04);
            f.state = "seek";
            f.targetNode = null;
          } else {
            f.state = "seek";
            f.targetNode = null;
          }
        }
      } else if (f.state === "collect_workshop_crystal") {
        if (!sw || !state.starWorkshopBuilt) {
          f.state = "seek";
          f.targetNode = null;
        } else {
          const dx = sw.outX - f.x;
          const dz = sw.outZ - f.z;
          const dist = Math.hypot(dx, dz);
          if (dist > 1.1) {
            f.x += (dx / dist) * moveSpd * dt;
            f.z += (dz / dist) * moveSpd * dt;
            if (!f.entity.isHD2D) f.entity.root.rotation.y = Math.atan2(dx, dz);
          } else if (sw.outCount > 0) {
            const amt = sw.outCount;
            sw.outCount = 0;
            markObtained("star_crystal");
            state.resources.star_crystal = (state.resources.star_crystal || 0) + amt;
            spawnFloatingText(sw.outX, 2.0, sw.outZ, `+💠 결정 ${amt} 회수`, "#38bdf8");
            playTone(840, 0.06, "triangle", 0.04);
            f.state = "seek";
            f.targetNode = null;
          } else {
            f.state = "seek";
            f.targetNode = null;
          }
        }
      } else if (f.state === "collect_lab_energy") {
        const uniTile = runtime.labTile;
        if (!uniTile || !uniTile.root.visible || state.labLv <= 0) {
          f.state = "seek";
          f.targetNode = null;
        } else {
          const dx = uniTile.x - f.x;
          const dz = uniTile.z - f.z;
          const dist = Math.hypot(dx, dz);
          if (dist > 1.4) {
            f.x += (dx / dist) * moveSpd * dt;
            f.z += (dz / dist) * moveSpd * dt;
            if (!f.entity.isHD2D) f.entity.root.rotation.y = Math.atan2(dx, dz);
          } else {
            let pickedAny = false;
            for (const tier of [1, 2, 3]) {
              const amt = state.labStored[tier] || 0;
              if (amt > 0) {
                state.labStored[tier] = 0;
                addEnergyAmount(tier, amt);
                spawnFloatingText(uniTile.x, 2.0, uniTile.z, `+${ENERGY_META[tier].icon} ${amt} 회수`, ENERGY_META[tier].accent);
                pickedAny = true;
              }
            }
            if (pickedAny) playTone(880, 0.08, "triangle", 0.05);
            f.state = "seek";
            f.targetNode = null;
          }
        }
      } else if (f.state === "deliver_market") {
        const tx = om ? om.sellX : BUILDING_POS.ore_market.x;
        const tz = om ? om.sellZ : BUILDING_POS.ore_market.z + 2.3;
        const dx = tx - f.x;
        const dz = tz - f.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 1.2) {
          f.x += (dx / dist) * moveSpd * dt;
          f.z += (dz / dist) * moveSpd * dt;
          if (!f.entity.isHD2D) f.entity.root.rotation.y = Math.atan2(dx, dz);
        } else {
          const count = f.bag.length;
          f.bag.length = 0;
          if (count > 0 && om) {
            markObtained("ore");
            const earned = count * ITEM_META.ore.sellValue;
            om.cash += earned;
            state.tutSoldOre = true;
            spawnFloatingText(tx, 1.8, tz, `+🪨 ${count} → 💵 ${earned}`, "#fde047");
          }
          f.state = "collect_cash";
        }
      } else if (f.state === "collect_cash") {
        const cx = om ? om.cashX : BUILDING_POS.ore_market.x - 2.5;
        const cz = om ? om.cashZ : BUILDING_POS.ore_market.z + 2.3;
        const dx = cx - f.x;
        const dz = cz - f.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 1.2) {
          f.x += (dx / dist) * moveSpd * dt;
          f.z += (dz / dist) * moveSpd * dt;
          if (!f.entity.isHD2D) f.entity.root.rotation.y = Math.atan2(dx, dz);
        } else {
          if (om && om.cash > 0) {
            const amt = om.cash;
            om.cash = 0;
            state.gems += amt;
            spawnBurstVfx(cx, 0.9, cz, 0x4ade80, 6);
            spawnFloatingText(cx, 2.0, cz, `+💵 ${amt.toLocaleString()}`, "#4ade80");
            playTone(740, 0.07, "sine", 0.04);
          }
          f.state = "seek";
          f.targetNode = null;
        }
      } else if (f.state === "deliver_workshop") {
        const sx = sw ? sw.inX : BUILDING_POS.star_crystal_workshop.x;
        const sz = sw ? sw.inZ : BUILDING_POS.star_crystal_workshop.z + 2.3;
        const dx = sx - f.x;
        const dz = sz - f.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 1.1) {
          f.x += (dx / dist) * moveSpd * dt;
          f.z += (dz / dist) * moveSpd * dt;
          if (!f.entity.isHD2D) f.entity.root.rotation.y = Math.atan2(dx, dz);
        } else {
          const count = f.bag.length;
          f.bag.length = 0;
          if (count > 0 && sw) {
            markObtained("stardust");
            for (let k = 0; k < count; k++) sw.inQueue.push("stardust");
            let produced = 0;
            while (sw.inQueue.length >= 10) {
              sw.inQueue.splice(0, 10);
              sw.outCount += 1;
              produced += 1;
            }
            if (produced > 0) {
              sw.progress = 0;
              spawnBurstVfx(sw.outX, 1.0, sw.outZ, 0x38bdf8, 6);
            }
            spawnFloatingText(f.x, 1.7, f.z, `+✨ ${count} → 별가루 공방!`, "#38bdf8");
          }
          if (sw && sw.outCount > 0) {
            f.state = "collect_workshop_crystal";
          } else {
            f.state = "seek";
            f.targetNode = null;
          }
        }
      } else {
        // deliver_lab (stardust fairies -> direct feed into labInputQueue when Lab accepts stardust)
        const dx = labInX - f.x;
        const dz = labInZ - f.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 1.3) {
          f.x += (dx / dist) * moveSpd * dt;
          f.z += (dz / dist) * moveSpd * dt;
          if (!f.entity.isHD2D) f.entity.root.rotation.y = Math.atan2(dx, dz);
        } else {
          const count = f.bag.length;
          f.bag.length = 0;
          if (count > 0) markObtained("stardust");
          let put = 0;
          if (state.labLv > 0 && LAB_LEVELS[state.labLv].inputType === "stardust") {
            put = count;
            for (let k = 0; k < put; k++) runtime.labInputQueue.push("stardust");
          }
          const rem = count - put;
          if (rem > 0) state.resources.stardust = (state.resources.stardust || 0) + rem;
          if (put > 0) {
            spawnFloatingText(f.x, 1.7, f.z, `+✨ ${put} → 연구실 투입!`, "#d8b4fe");
          } else if (rem > 0) {
            spawnFloatingText(f.x, 1.6, f.z, `+✨ ${rem}`, "#d8b4fe");
          }
          const hasLabStored = [1, 2, 3].some((t) => (state.labStored[t] || 0) > 0);
          if ((put > 0 || hasLabStored) && runtime.labTile && runtime.labTile.root.visible) {
            f.state = "collect_lab_energy";
          } else {
            f.state = "seek";
            f.targetNode = null;
          }
        }
      }
      f.entity.root.position.set(f.x, 0, f.z);
      if (f.entity.bagAnchor) {
        syncCrateStack(f.entity.bagAnchor, f.bag, f.backVisuals || (f.backVisuals = []), 5, 1, 0);
      }
      if (f.bag.length > 0) {
        f.sparkleCd = (f.sparkleCd || 0) - dt;
        if (f.sparkleCd <= 0) {
          f.sparkleCd = 0.7;
          spawnBurstVfx(f.x, 0.7, f.z, d.role === "ore" ? 0x60a5fa : 0xd8b4fe, 1);
        }
      }
      window.Entities.animateFairy(f.entity, dt);
    }
  }

  function updateCombatAndStages(dt) {
    // Stage Timer
    if (!runtime.stageActive && !state.allCleared) {
      runtime.stageTimer -= dt;
      if (runtime.stageTimer <= 0) {
        startStage(state.stage, false);
      }
    } else if (runtime.stageActive) {
      runtime.battleElapsed += dt;
      if (runtime.battleElapsed < STAGE_BATTLE_DURATION) {
        const isBossStage = state.stage % STAGES_PER_PHASE === 0;
        const tickInterval = isBossStage ? BOSS_SPAWN_TICK_INTERVAL : SPAWN_TICK_INTERVAL;
        runtime.spawnTickTimer += dt;
        while (runtime.spawnTickTimer >= tickInterval) {
          runtime.spawnTickTimer -= tickInterval;
          spawnStageTick();
        }
      } else {
        if (!runtime.finalSpawnDone) {
          runtime.finalSpawnDone = true;
          spawnStageTick();
        }
        if (runtime.monsters.length === 0) {
          // Stage Clear!
          runtime.stageActive = false;
          if (window.ClassicalBGM) window.ClassicalBGM.setMode("peace");
          const cleared = state.stage;
          const bonus = cleared * 80 * (cleared % STAGES_PER_PHASE === 0 ? 2 : 1);
          state.gems += bonus;
          spawnFloatingText(GATE_POS.x - 1, 2.5, 0, `🎉 STAGE ${cleared} 클리어 +💵 ${bonus.toLocaleString()}`, "#facc15");
          if (cleared >= TOTAL_STAGES) {
            state.allCleared = true;
            saveGame(false);
            showGameOverModal(true);
          } else {
            state.stage = cleared + 1;
            runtime.stageTimer = STAGE_BREAK_INTERVAL;
            captureStageSnapshot();
            saveGame(false);
            showToast(`🏆 STAGE ${cleared} 클리어! 60초 휴식 후 STAGE ${state.stage} 시작`);
          }
        }
      }
    }

    // Auto-Skill when hero is near or outside East Gate combat zone (3x3 radius, mob-first priority)
    if (runtime.skillCooldown > 0) runtime.skillCooldown -= dt;
    if (player.x >= HERO_COMBAT_X_MIN && runtime.skillCooldown <= 0 && runtime.monsters.length > 0) {
      let bestMob = null;
      let bestMobD = HERO_ATTACK_RANGE;
      let bestBoss = null;
      let bestBossD = HERO_ATTACK_RANGE;
      for (const m of runtime.monsters) {
        if (m.hp <= 0) continue;
        const d = Math.hypot(m.x - player.x, m.z - player.z);
        if (d > HERO_ATTACK_RANGE) continue;
        if (m.isBoss) {
          if (d < bestBossD) { bestBossD = d; bestBoss = m; }
        } else {
          if (d < bestMobD) { bestMobD = d; bestMob = m; }
        }
      }
      const nearest = bestMob || bestBoss;
      if (nearest) {
        const def = SKILL_EVOLUTIONS[state.skillStage];
        runtime.skillCooldown = getSkillCooldown(def);
        player.swingTimer = player.swingDuration;
        castEvolvedSkill(nearest);
      }
    }

    // Monsters AI & Deaths
    const Engine = window.Engine;
    for (let i = runtime.monsters.length - 1; i >= 0; i--) {
      const m = runtime.monsters[i];
      if (m.hp <= 0) {
        if (window.RenderPools && window.RenderPools.releaseMonster) {
          window.RenderPools.releaseMonster(m.entity);
        } else if (Engine && Engine.unitGroup && m.entity && m.entity.root) {
          Engine.unitGroup.remove(m.entity.root);
        }
        state.gems += m.cash;
        if (m.lastHitStage === 8) {
          spawnShockwaveRing(m.x, 0.25, m.z, 0xfef08a, 1.8, 0.45);
        } else {
          spawnBurstVfx(m.x, 0.8, m.z, 0x4ade80, 5);
        }
        spawnFloatingText(m.x, 1.8, m.z, `+💵 ${m.cash}`, "#4ade80");
        runtime.monsters.splice(i, 1);
        continue;
      }

      if (m.atkTimer > 0) m.atkTimer -= dt;
      const goalX = GATE_POS.x + 1.2;
      const dx = goalX - m.x;
      const dist = Math.abs(dx);
      if (dist > m.range) {
        m.x += Math.sign(dx) * Math.min(dist - m.range * 0.8, m.speed * dt);
      } else if (m.atkTimer <= 0) {
        m.atkTimer = m.atkCd;
        state.gateHp = Math.max(0, state.gateHp - m.atk);
        spawnBurstVfx(GATE_POS.x + 0.4, 1.2, m.z, 0xfb7185, 4);
        if (state.gateHp <= 0 && !runtime.gameOver) {
          runtime.gameOver = true;
          showGameOverModal(false);
        }
      }
      m.entity.root.position.set(m.x, 0, m.z);
      if (!m.entity.isHD2D) m.entity.root.rotation.y = -Math.PI * 0.5;
      if (m.hitFlashTimer > 0) {
        m.hitFlashTimer = Math.max(0, m.hitFlashTimer - dt);
        const bounce = 1 + Math.sin((m.hitFlashTimer / 0.14) * Math.PI) * 0.18;
        m.entity.root.scale.setScalar((m.baseScale || 1.0) * bounce);
        if (m.entity.sprite && m.entity.sprite.material) {
          m.entity.sprite.material.color.setHex(m.hitFlashTimer > 0.03 ? 0xff9eb5 : 0xffffff);
        }
      } else {
        m.entity.root.scale.setScalar(m.baseScale || 1.0);
        if (m.entity.sprite && m.entity.sprite.material) {
          m.entity.sprite.material.color.setHex(0xffffff);
        }
      }
      window.Entities.animateCuteMonster(m.entity, dt, false);
    }
  }

  function updateVfx(dt) {
    const Engine = window.Engine;
    if (window.RenderPools) {
      window.RenderPools.update(dt);
    }
    for (let i = runtime.fxMeshes.length - 1; i >= 0; i--) {
      const fx = runtime.fxMeshes[i];
      fx.life += dt;
      if (fx.life >= fx.maxLife) {
        if (Engine && Engine.vfxGroup && fx.mesh) Engine.vfxGroup.remove(fx.mesh);
        runtime.fxMeshes.splice(i, 1);
        continue;
      }
      const p = fx.life / fx.maxLife;
      if (fx.isRing) {
        const sc = 0.5 + p * fx.maxScale;
        fx.mesh.scale.set(sc, sc, 1);
        fx.mesh.material.opacity = 1 - p;
      } else {
        fx.vy -= (fx.gravity || 0) * dt;
        fx.mesh.position.x += fx.vx * dt;
        fx.mesh.position.y = Math.max(0.1, fx.mesh.position.y + fx.vy * dt);
        fx.mesh.position.z += fx.vz * dt;
        fx.mesh.scale.setScalar(1 - p * 0.8);
      }
    }

    const genEl = document.getElementById("genesis-overlay");
    if (genEl) {
      if (runtime.genesisTimer > 0) {
        runtime.genesisTimer -= dt;
        genEl.classList.add("active");
      } else {
        genEl.classList.remove("active");
      }
    }

    // Animate parabolic flying item blocks
    for (let i = runtime.flyingBricks.length - 1; i >= 0; i--) {
      const fb = runtime.flyingBricks[i];
      fb.t += dt;
      const p = Math.min(1, fb.t / fb.dur);
      fb.mesh.position.set(
        fb.sx + (fb.tx - fb.sx) * p,
        fb.sy + (fb.ty - fb.sy) * p + Math.sin(p * Math.PI) * 1.45,
        fb.sz + (fb.tz - fb.sz) * p
      );
      fb.mesh.rotation.y += dt * 7;
      if (p >= 1) {
        if (Engine && Engine.vfxGroup) Engine.vfxGroup.remove(fb.mesh);
        if (fb.onArrive) fb.onArrive();
        runtime.flyingBricks.splice(i, 1);
      }
    }

    // Animate elastic building pop-in bounce (Elastic-Out overshoot)
    for (let i = runtime.popAnims.length - 1; i >= 0; i--) {
      const pa = runtime.popAnims[i];
      pa.t += dt;
      const p = Math.min(1, pa.t / pa.dur);
      let ease = 1;
      if (p < 1) {
        const c4 = (2 * Math.PI) / 3;
        ease = p <= 0 ? 0.05 : 1 + Math.pow(2, -10 * p) * Math.sin((p * 10 - 0.75) * c4);
      }
      pa.obj.scale.setScalar(Math.max(0.05, ease));
      if (p >= 1) {
        pa.obj.scale.setScalar(1);
        runtime.popAnims.splice(i, 1);
      }
    }

    // Animate pooled floating texts smoothly on GPU transform
    for (let i = 0; i < runtime.floatPool.length; i++) {
      const slot = runtime.floatPool[i];
      if (!slot.active) continue;
      slot.life += dt;
      if (slot.life >= slot.maxLife) {
        slot.active = false;
        slot.el.style.display = "none";
        continue;
      }
      const p = slot.life / slot.maxLife;
      const dy = -20 - p * 44;
      const sc = p < 0.18 ? 0.85 + (p / 0.18) * 0.2 : 1.05 - p * 0.1;
      slot.el.style.opacity = String(Math.max(0, 1 - Math.pow(p, 2.2)));
      slot.el.style.transform = `translate3d(-50%, ${dy}px, 0) scale(${sc})`;
    }

    // Subtle footstep starlight dust while hero runs (reduced rate for mobile perf)
    if (Math.hypot(player.vx, player.vz) > 1.5) {
      runtime.dustTimer += dt;
      if (runtime.dustTimer >= 0.36) {
        runtime.dustTimer = 0;
        spawnBurstVfx(player.x, 0.15, player.z, 0xd8b4fe, 1);
      }
    }
  }

  // ---------------------------------------------------------------------------
  // HUD & Bottom-Sheet Shop UI
  // ---------------------------------------------------------------------------
  function formatClock(sec) {
    const s = Math.max(0, Math.ceil(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
  }

  function syncHUD(force = false) {
    if (!force && runtime.time - runtime.lastHudSync < 0.1) return;
    runtime.lastHudSync = runtime.time;

    const setText = (id, txt) => { const el = document.getElementById(id); if (el) el.textContent = txt; };
    const phase = getCurrentPhase();
    setText("ui-stage-badge", `STAGE ${state.stage}/${TOTAL_STAGES} · P${phase}`);

    const timerEl = document.getElementById("ui-wave-timer");
    const nowBtn = document.getElementById("btn-wave-now");
    const paused = isGamePaused();
    if (runtime.stageActive) {
      const left = Math.max(0, STAGE_BATTLE_DURATION - runtime.battleElapsed);
      if (timerEl) {
        timerEl.textContent = left > 0
          ? `${paused ? "⏸ " : ""}전투 ${formatClock(left)}`
          : `${paused ? "⏸ " : ""}전투 · 잔여 ${runtime.monsters.length}`;
        timerEl.classList.add("battle");
        timerEl.classList.toggle("paused", paused);
      }
      if (nowBtn) nowBtn.style.display = "none";
    } else if (state.allCleared) {
      if (timerEl) {
        timerEl.textContent = "완전 클리어!";
        timerEl.classList.remove("battle", "paused");
      }
      if (nowBtn) nowBtn.style.display = "none";
    } else {
      if (timerEl) {
        timerEl.textContent = `${paused ? "⏸ " : ""}${formatClock(runtime.stageTimer)}`;
        timerEl.classList.remove("battle");
        timerEl.classList.toggle("paused", paused);
      }
      if (nowBtn) nowBtn.style.display = paused ? "none" : "inline-flex";
    }

    const maxHp = getWallMaxHp();
    setText("ui-hp", `${formatHpNum(getWallHpDisplayNum(state.gateHp, maxHp))}/${maxHp.toLocaleString()}`);
    const hpFill = document.getElementById("ui-hp-fill");
    if (hpFill) hpFill.style.width = `${Math.max(0, Math.min(100, (state.gateHp / maxHp) * 100))}%`;

    setText("ui-gems", state.gems.toLocaleString());
    setText("ui-dim1", state.dim1.toLocaleString());
    setText("ui-dim2", state.dim2.toLocaleString());
    setText("ui-dim3", state.dim3.toLocaleString());

    const activeDimTier = state.labLv >= 5 ? 3 : state.labLv >= 3 ? 2 : 1;
    if (typeof document !== "undefined") {
      const d1 = document.querySelector(".cur-dim1");
      const d2 = document.querySelector(".cur-dim2");
      const d3 = document.querySelector(".cur-dim3");
      if (d1) d1.style.display = activeDimTier === 1 ? "" : "none";
      if (d2) d2.style.display = activeDimTier === 2 ? "" : "none";
      if (d3) d3.style.display = activeDimTier === 3 ? "" : "none";
    }

    const cap = getHeroBagCap();
    const oreLen = player.bags.ore.length;
    const starLen = player.bags.star.length;

    const res = state.resources || { ore: 0, stardust: 0, gold: 0, star_crystal: 0, philosopher_stone: 0 };
    setText("ui-res-gold", (res.gold || 0).toLocaleString());
    setText("ui-res-crystal", (res.star_crystal || 0).toLocaleString());
    setText("ui-res-stone", (res.philosopher_stone || 0).toLocaleString());

    const invEl = document.getElementById("invasion-banner");
    if (invEl) {
      const hunting = player.x >= HERO_COMBAT_X_MIN && Math.abs(player.z) <= 9.0;
      const showInv = runtime.stageActive && runtime.monsters.length > 0 && !hunting;
      invEl.style.display = showInv ? "block" : "none";
    }

    const curSkill = SKILL_EVOLUTIONS[state.skillStage];
    const curCd = getSkillCooldown(curSkill);
    setText("ui-skill-ico", curSkill.icon);
    setText("ui-skill-stage", `${curSkill.stage}단계 · ${getSkillLevelLabel(state.skillLv)}`);
    setText("ui-skill-name", curSkill.name);
    const cdEl = document.getElementById("ui-skill-cd");
    if (cdEl) cdEl.style.height = `${Math.max(0, Math.min(100, (runtime.skillCooldown / Math.max(0.01, curCd)) * 100))}%`;

    // Minimal Hero floating bag pill (only visible while carrying items)
    const hbf = document.getElementById("hero-bag-float");
    if (hbf && window.Engine) {
      if (getTotalBagCount() === 0) {
        hbf.style.display = "none";
      } else {
        const heroH = (sceneObjs.hero && sceneObjs.hero.sprite && sceneObjs.hero.sprite.userData._baseH) || 3.15;
        const p = window.Engine.worldToScreen({ x: player.x, y: heroH * 1.95, z: player.z });
        hbf.style.display = "block";
        hbf.style.left = `${p.x}px`;
        hbf.style.top = `${p.y}px`;
        const hbfKey = `${oreLen}|${starLen}|${cap}`;
        if (hbfKey !== runtime._lastHbfKey) {
          runtime._lastHbfKey = hbfKey;
          const hbfCap = document.getElementById("hbf-cap");
          if (hbfCap) hbfCap.innerHTML = `${getArcaneIconHtml("ore", "svg-cur")} ${oreLen}/${cap} · ✨ ${starLen}/${cap}`;
          const fill = document.getElementById("hbf-bar-fill");
          if (fill) fill.style.width = `${Math.min(100, (Math.max(oreLen, starLen) / cap) * 100)}%`;
          const maxBadge = document.getElementById("hbf-max-badge");
          if (maxBadge) {
            const oreFull = oreLen >= cap;
            const starFull = starLen >= cap;
            maxBadge.style.display = (oreFull || starFull) ? "inline-flex" : "none";
            if (oreFull && starFull) maxBadge.textContent = "ALL FULL";
            else if (oreFull) maxBadge.innerHTML = `${getArcaneIconHtml("ore", "svg-cur")} FULL`;
            else if (starFull) maxBadge.textContent = "✨ FULL";
          }
        }
      }
    }

    // Action button highlights & ready dots
    const guideBagReady = (state.tutStep || 1) === 1 && state.bagLv === 0 && state.gems >= BAG_UPGRADE_COSTS[0];
    const shopBtn = document.getElementById("btn-open-shop");
    if (shopBtn) shopBtn.classList.toggle("qa-highlight", guideBagReady);
    const shopDot = document.getElementById("dot-shop-ready");
    if (shopDot) {
      const canBag = state.bagLv < 2 && state.gems >= BAG_UPGRADE_COSTS[state.bagLv];
      shopDot.style.display = (guideBagReady || canBag) ? "block" : "none";
    }

    const nextSk = getNextSkillUpgradeSpec();
    const skDot = document.getElementById("dot-skill-ready");
    if (skDot) {
      const canSk = nextSk && nextSk.cost && getEnergyAmount(nextSk.cost.tier) >= nextSk.cost.amt;
      skDot.style.display = canSk ? "block" : "none";
    }
    const bossNeedSkill = !state.allCleared && state.stage % STAGES_PER_PHASE === 0 && state.skillStage < (getCurrentPhase() + 1);
    const guideSkillReady = (state.tutStep || 1) === 5 && state.dim1 >= 80;
    const skillBtn = document.getElementById("btn-open-skills");
    if (skillBtn) skillBtn.classList.toggle("qa-highlight", bossNeedSkill || guideSkillReady);

    if (runtime.shopOpen) {
      const shopKey = [
        runtime.shopTab, state.gems, state.dim1, state.dim2, state.dim3,
        res.gold || 0, res.star_crystal || 0, res.philosopher_stone || 0,
        state.bagLv, state.speedUpgraded ? 1 : 0, state.fairySpeedLv || 0, state.resourceSpeedLv != null ? state.resourceSpeedLv : (state.resourceSpeedUpgraded ? 1 : 0),
        state.wallLv, Math.round(state.gateHp * 10), state.labLv,
        state.skillStage, state.skillLv, state.stage, state.fairyCount,
        runtime.highlightCardId || "", state.tutStep || 1,
      ].join("|");
      if (force || shopKey !== runtime._lastShopKey) {
        runtime._lastShopKey = shopKey;
        renderShop();
      }
    }
  }

  function renderShop() {
    const body = document.getElementById("shop-body");
    if (!body) return;
    const setText = (id, txt) => { const el = document.getElementById(id); if (el) el.textContent = txt; };
    const phase = getCurrentPhase();
    setText("ui-shop-stats", `Stage ${state.stage}/${TOTAL_STAGES} · Phase ${phase} (${PHASE_THEMES[phase].name}) · 동료 ${state.fairyCount}/4`);
    const activeDimTier = state.labLv >= 5 ? 3 : state.labLv >= 3 ? 2 : 1;
    setText("ui-shop-cash", `💵 ${state.gems.toLocaleString()}`);
    setText("ui-shop-dim", `${ENERGY_META[activeDimTier].icon} ${getEnergyAmount(activeDimTier).toLocaleString()}`);

    const guideBagReady = (state.tutStep || 1) === 1 && state.bagLv === 0 && state.gems >= BAG_UPGRADE_COSTS[0];
    const cards = [];
    const addCard = (ico, title, lvTxt, desc, btnTxt, disabled, onClick, active = false, cardId = null, lockedHint = false, secondaryBtn = null) => {
      const isGuideBag = cardId === "bag_upgrade" && guideBagReady;
      const isHighlight = Boolean((cardId && runtime.highlightCardId === cardId) || isGuideBag);
      const hlLabel = isGuideBag ? "📍 가이드 추천" : "📍 선택됨";
      const card = document.createElement("div");
      card.className = `upgrade-card${active ? " active-tier" : ""}${isHighlight ? " highlight-card" : ""}`;
      if (cardId) card.dataset.cardId = cardId;
      card.innerHTML = `
        <div class="uc-left">
          <div class="uc-ico">${ico}</div>
          <div>
            <div class="uc-title">${title}<span class="uc-lv">${lvTxt}</span>${isHighlight ? `<span class="uc-hl-badge">${hlLabel}</span>` : ""}</div>
            <div class="uc-desc">${desc}</div>
          </div>
        </div>
      `;
      const btn = document.createElement("button");
      btn.className = `uc-btn${lockedHint ? " locked-hint" : ""}`;
      btn.textContent = btnTxt;
      btn.disabled = lockedHint ? false : disabled;
      btn.onclick = onClick;
      if (secondaryBtn) {
        const row = document.createElement("div");
        row.className = "uc-btn-row";
        const btn2 = document.createElement("button");
        btn2.className = `uc-btn secondary${secondaryBtn.lockedHint ? " locked-hint" : ""}`;
        btn2.textContent = secondaryBtn.text;
        btn2.disabled = secondaryBtn.lockedHint ? false : secondaryBtn.disabled;
        btn2.onclick = secondaryBtn.onClick;
        row.appendChild(btn);
        row.appendChild(btn2);
        card.appendChild(row);
      } else {
        card.appendChild(btn);
      }
      cards.push(card);
    };

    if (runtime.shopTab === "wall") {
      // Bag Upgrade Card (Moved into Wall/Maintenance tab per PPTX layout)
      const isBagMax = state.bagLv >= 2;
      const bagCost = isBagMax ? 0 : BAG_UPGRADE_COSTS[state.bagLv];
      const canBuyBag = !isBagMax && state.gems >= bagCost;
      addCard(getArcaneIconHtml("bag"), "영웅·동료 가방 확장", `Lv.${state.bagLv}/2 (각 ${getHeroBagCap()}칸)`,
        isBagMax
          ? "최대 적재 용량 달성 (광석·별가루 각 50칸)"
          : `광석·별가루 가방 & 동료 적재량 ${getHeroBagCap()} → ${BAG_CAPS[state.bagLv + 1]}칸 동시 확장`,
        isBagMax ? "MAX" : `💵 ${bagCost.toLocaleString()}`,
        isBagMax || !canBuyBag,
        () => {
          if (isBagMax || !canBuyBag) return;
          state.gems -= bagCost;
          state.bagLv++;
          showToast(`🎒 가방 & 동료 적재량 각 ${getHeroBagCap()}칸으로 확장!`);
          playTone(880, 0.14, "triangle", 0.08);
          syncHUD(true);
          saveGame(false);
        }, false, "bag_upgrade");

      // Hero Move Speed Upgrade (1.25x, costs 100 dim2)
      const isSpdMax = Boolean(state.speedUpgraded);
      const curDim2 = getEnergyAmount(2);
      const hasDim2 = curDim2 >= SPEED_UPGRADE_COST;
      let spdMissing = null;
      if (!isSpdMax && !hasDim2 && !hasObtained("dim2")) {
        spdMissing = getMissingProducerForEnergyTier(2);
      }
      addCard(getArcaneIconHtml("speed"), "영웅 이동 속도 강화", isSpdMax ? "Lv.1/1 (1.25×)" : "Lv.0/1",
        isSpdMax ? "이동 속도 1.25배 강화 완료!" : "캐릭터 이동 속도를 1.25배로 영구 증가 · 필요: 🔴 2차 차원 에너지 100",
        isSpdMax ? "MAX" : `🔴 ${SPEED_UPGRADE_COST}`,
        isSpdMax || !hasDim2,
        () => {
          if (spdMissing) {
            showReqBuildingModal(spdMissing);
            return;
          }
          if (isSpdMax || !hasDim2) return;
          addEnergyAmount(2, -SPEED_UPGRADE_COST);
          state.speedUpgraded = true;
          showToast("⚡ 영웅 이동 속도 1.25배 강화 완료!");
          playTone(987, 0.16, "triangle", 0.10);
          syncHUD(true);
          saveGame(false);
        }, false, "speed_upgrade", Boolean(spdMissing));

      // Fairy Move Speed 1-Stage Upgrade (Lv.1: 1.15x @ 100 dim2)
      const fairySpdLv = Math.max(0, Math.min(1, state.fairySpeedLv || 0));
      const isFairySpdMax = fairySpdLv >= 1;
      const nextFairySpd = !isFairySpdMax ? FAIRY_SPEED_UPGRADE_COSTS[fairySpdLv + 1] : null;
      const hasFairySpdEnergy = Boolean(nextFairySpd && getEnergyAmount(nextFairySpd.tier) >= nextFairySpd.amt);
      let fairySpdMissing = null;
      if (nextFairySpd && !hasFairySpdEnergy && !hasObtained(`dim${nextFairySpd.tier}`)) {
        fairySpdMissing = getMissingProducerForEnergyTier(nextFairySpd.tier);
      }
      const curFairyMult = Math.pow(1.15, fairySpdLv);
      const curFairyPct = Math.round(curFairyMult * 100);
      const nextFairyPct = nextFairySpd ? Math.round(nextFairySpd.mult * 100) : curFairyPct;
      const fairySpdBadge = fairySpdLv === 0
        ? "Lv.0/1"
        : `Lv.${fairySpdLv}/1 (${curFairyMult.toFixed(2)}×)`;
      const fairySpdDesc = isFairySpdMax
        ? "동료 이동 속도 강화 완료! (1.15배 · +15%)"
        : `동료 이동 속도 1.15배 증가 (${curFairyPct}% → ${nextFairyPct}%) · 필요: ${ENERGY_META[nextFairySpd.tier].icon} ${ENERGY_META[nextFairySpd.tier].name} ${nextFairySpd.amt}`;
      addCard(getArcaneIconHtml("speed"), "동료 이동 속도 강화", fairySpdBadge,
        fairySpdDesc,
        isFairySpdMax ? "MAX" : `${ENERGY_META[nextFairySpd.tier].icon} ${nextFairySpd.amt}`,
        isFairySpdMax || !hasFairySpdEnergy,
        () => {
          if (fairySpdMissing) {
            showReqBuildingModal(fairySpdMissing);
            return;
          }
          if (isFairySpdMax || !nextFairySpd || !hasFairySpdEnergy) return;
          addEnergyAmount(nextFairySpd.tier, -nextFairySpd.amt);
          state.fairySpeedLv = fairySpdLv + 1;
          const multNow = Math.pow(1.15, state.fairySpeedLv);
          showToast(`⚡ 동료 이동 속도 ${state.fairySpeedLv}단계 (${multNow.toFixed(2)}배) 강화 완료!`);
          playTone(1010, 0.16, "triangle", 0.10);
          syncHUD(true);
          saveGame(false);
        }, false, "fairy_speed_upgrade", Boolean(fairySpdMissing));

      // Resource Respawn & Companion Processing Speed 2-Stage Upgrade (Lv.1: 2x/+15% @ 100 dim2, Lv.2: 4x/+32% @ 100 dim3)
      const resSpdLv = getResourceSpeedLevel();
      const isResSpdMax = resSpdLv >= 2;
      const nextResSpd = !isResSpdMax ? RESOURCE_SPEED_UPGRADE_COSTS[resSpdLv + 1] : null;
      const hasResSpdEnergy = Boolean(nextResSpd && getEnergyAmount(nextResSpd.tier) >= nextResSpd.amt);
      let resSpdMissing = null;
      if (nextResSpd && !hasResSpdEnergy && !hasObtained(`dim${nextResSpd.tier}`)) {
        resSpdMissing = getMissingProducerForEnergyTier(nextResSpd.tier);
      }
      const curResMult = resSpdLv >= 2 ? 4.0 : resSpdLv === 1 ? 2.0 : 1.0;
      const curResSec = resSpdLv >= 2 ? "1초" : resSpdLv === 1 ? "2초" : "4초";
      const curResFairyPct = Math.round((getResourceFairySpeedMult() - 1) * 100);
      const nextResFairyPct = nextResSpd ? Math.round(((nextResSpd.fairyMult || Math.pow(1.15, resSpdLv + 1)) - 1) * 100) : curResFairyPct;
      const resSpdBadge = resSpdLv === 0 ? "Lv.0/2" : `Lv.${resSpdLv}/2 (리젠 ${curResMult.toFixed(0)}× · 동료 +${curResFairyPct}%)`;
      const resSpdDesc = isResSpdMax
        ? "광석·별가루 리젠 4배 (1초) · 동료 전체 처리 속도 +32% (단계당 +15%) 강화 완료!"
        : `리젠 속도 ${nextResSpd.mult.toFixed(0)}배 (${curResSec} → ${nextResSpd.secText}) · 동료 전체 처리 속도 +15% (누적 +${nextResFairyPct}%) · 필요: ${ENERGY_META[nextResSpd.tier].icon} ${ENERGY_META[nextResSpd.tier].name} ${nextResSpd.amt}`;
      addCard(getArcaneIconHtml("resource_speed"), "광석·별가루 리젠 속도 강화", resSpdBadge,
        resSpdDesc,
        isResSpdMax ? "MAX" : `${ENERGY_META[nextResSpd.tier].icon} ${nextResSpd.amt}`,
        isResSpdMax || !hasResSpdEnergy,
        () => {
          if (resSpdMissing) {
            showReqBuildingModal(resSpdMissing);
            return;
          }
          if (isResSpdMax || !nextResSpd || !hasResSpdEnergy) return;
          addEnergyAmount(nextResSpd.tier, -nextResSpd.amt);
          state.resourceSpeedLv = resSpdLv + 1;
          state.resourceSpeedUpgraded = true;
          showToast(`⚡ 리젠 속도 ${nextResSpd.mult.toFixed(0)}배 (${nextResSpd.secText}) & 동료 전체 처리 속도 +15% (누적 +${nextResFairyPct}%) 강화 완료!`);
          playTone(1046, 0.16, "triangle", 0.10);
          syncHUD(true);
          saveGame(false);
        }, false, "resource_speed_upgrade", Boolean(resSpdMissing));

      const nextWall = state.wallLv + 1;
      const wallSpec = nextWall <= 5 ? WALL_SPECS[nextWall] : null;
      const canPhase = Boolean(wallSpec && phase >= nextWall);
      const hasCash = Boolean(wallSpec && state.gems >= wallSpec.cost);
      const hasGold = Boolean(wallSpec && getTotalItemCount("gold") >= wallSpec.reqGold);
      const hasCrystal = Boolean(wallSpec && getTotalItemCount("star_crystal") >= wallSpec.reqCrystal);
      const canBuyWall = Boolean(wallSpec && canPhase && hasCash && hasGold && hasCrystal);

      let wallMissingProd = null;
      let wallBtnTxt = "MAX";
      let wallDesc = "최고 단계 성벽 완성";
      if (wallSpec) {
        const reqParts = [`💵 ${wallSpec.cost.toLocaleString()}`];
        if (wallSpec.reqGold > 0) reqParts.push(`🪙 금 ${wallSpec.reqGold}`);
        if (wallSpec.reqCrystal > 0) reqParts.push(`💠 결정 ${wallSpec.reqCrystal}`);
        wallDesc = `다음 단계: HP ${wallSpec.hp.toLocaleString()} (Phase ${nextWall} 해금) · 필요: ${reqParts.join(" + ")}`;
        if (!canPhase) {
          wallBtnTxt = `Phase ${nextWall} 필요`;
        } else if (!hasGold && (!state.goldKilnBuilt || !hasObtained("gold") || hasCash)) {
          wallBtnTxt = `🪙 금 ${wallSpec.reqGold} 필요`;
          if (!state.goldKilnBuilt || !hasObtained("gold")) wallMissingProd = getMissingProducerForItem("gold");
        } else if (!hasCrystal && (!state.starWorkshopBuilt || !hasObtained("star_crystal") || hasCash)) {
          wallBtnTxt = `💠 결정 ${wallSpec.reqCrystal} 필요`;
          if (!state.starWorkshopBuilt || !hasObtained("star_crystal")) wallMissingProd = getMissingProducerForItem("star_crystal");
        } else if (!hasCash) {
          wallBtnTxt = `💵 ${wallSpec.cost.toLocaleString()}`;
        } else {
          wallBtnTxt = wallSpec.reqGold > 0 || wallSpec.reqCrystal > 0
            ? `💵 ${wallSpec.cost.toLocaleString()} + 재료`
            : `💵 ${wallSpec.cost.toLocaleString()}`;
        }
      }

      addCard(getArcaneIconHtml("wall"), "성벽 최대 체력 강화", `${state.wallLv}/5단계 (HP ${getWallMaxHp().toLocaleString()})`,
        wallDesc,
        wallBtnTxt,
        state.wallLv >= 5 || !canBuyWall,
        () => {
          if (wallMissingProd) {
            showReqBuildingModal(wallMissingProd);
            return;
          }
          if (!wallSpec || !canBuyWall) return;
          state.gems -= wallSpec.cost;
          if (wallSpec.reqGold > 0) consumeMultipleResources("gold", wallSpec.reqGold);
          if (wallSpec.reqCrystal > 0) consumeMultipleResources("star_crystal", wallSpec.reqCrystal);
          const prevMaxHp = getWallMaxHp();
          state.wallLv++;
          const hpGain = Math.max(0, getWallMaxHp() - prevMaxHp);
          state.gateHp = Math.min(getWallMaxHp(), state.gateHp + hpGain);
          if (window.Entities && sceneObjs.gate) window.Entities.updateVillageGateTier(sceneObjs.gate, Math.min(3, state.wallLv - 1));
          showToast(`🏰 성벽 ${state.wallLv}단계 강화! (최대 HP ${getWallMaxHp().toLocaleString()})`);
          syncHUD(true);
          saveGame(false);
        }, false, null, Boolean(wallMissingProd));

      const unitAmt = getRepairUnit();
      const unitCost = getRepairUnitCost();
      const maxHp = getWallMaxHp();
      const curHpNum = getWallHpDisplayNum(state.gateHp, maxHp);
      const missing = Math.max(0, maxHp - state.gateHp);
      const hasMissing = missing > 1e-6;
      const missDispNum = hasMissing ? Math.max(1, maxHp - curHpNum) : 0;
      const healDispNum = hasMissing ? Math.min(unitAmt, missDispNum) : 0;
      const fullCost = getFullRepairCost();
      const hpBadge = hasMissing
        ? `HP ${formatHpNum(curHpNum)}/${maxHp.toLocaleString()} (-${formatHpNum(missDispNum)})`
        : `HP ${formatHpNum(curHpNum)}/${maxHp.toLocaleString()}`;
      addCard(getArcaneIconHtml("repair"), "성벽 긴급 보수", hpBadge,
        `1회 보수: +${unitAmt.toLocaleString()} HP 회복 · 💵 ${unitCost.toLocaleString()} (1 HP = 💵 ${REPAIR_COST_PER_HP.toLocaleString()} · 최소 ${unitAmt} HP)`,
        !hasMissing ? "완전함" : `+${formatHpNum(healDispNum)} HP · 💵 ${unitCost.toLocaleString()}`,
        !hasMissing || state.gems < unitCost,
        () => {
          if (!hasMissing || state.gems < unitCost) return;
          state.gems -= unitCost;
          const beforeDisp = getWallHpDisplayNum(state.gateHp, maxHp);
          state.gateHp = Math.min(maxHp, state.gateHp + unitAmt);
          const afterDisp = getWallHpDisplayNum(state.gateHp, maxHp);
          const actualHeal = Math.max(1, afterDisp - beforeDisp);
          showToast(`🛠️ 성벽 +${formatHpNum(actualHeal)} HP 보수! (현재 HP ${formatHpNum(afterDisp)}/${maxHp.toLocaleString()} · -💵 ${unitCost.toLocaleString()})`);
          playTone(760, 0.08, "triangle", 0.05);
          syncHUD(true);
          saveGame(false);
        }, false, null, false, missing > unitAmt + 1e-6 ? {
          text: `완전 보수 · 💵 ${fullCost.toLocaleString()}`,
          disabled: state.gems < fullCost,
          onClick: () => {
            if (!hasMissing || state.gems < fullCost) return;
            state.gems -= fullCost;
            const beforeDisp = getWallHpDisplayNum(state.gateHp, maxHp);
            state.gateHp = maxHp;
            const actualHeal = Math.max(1, maxHp - beforeDisp);
            showToast(`🛠️ 성벽 완전 보수 +${formatHpNum(actualHeal)} HP! (현재 HP ${maxHp.toLocaleString()}/${maxHp.toLocaleString()} · -💵 ${fullCost.toLocaleString()})`);
            playTone(840, 0.10, "triangle", 0.06);
            syncHUD(true);
            saveGame(false);
          },
        } : null);
    } else if (runtime.shopTab === "skills") {
      const nextSpec = getNextSkillUpgradeSpec();
      const maxStage = SKILL_EVOLUTIONS.length - 1;
      const calcDps = (d, lv) => Math.round((d.damages[lv] || 0) / Math.max(0.01, d.cooldowns[lv] || 1));
      for (let s = 1; s <= maxStage; s++) {
        const def = SKILL_EVOLUTIONS[s];
        const isCurrent = state.skillStage === s;
        const isDone = state.skillStage > s;
        const isNextEvo = nextSpec && nextSpec.action === "evolve" && nextSpec.targetStage === s;
        const isCurLvUp = isCurrent && nextSpec && nextSpec.action === "levelup";

        let btnTxt = isDone ? "진화 완료" : isCurrent ? (s === maxStage ? "최종 완성" : "MAX") : "잠김";
        let canClick = false;
        let missingProd = null;
        if (isCurLvUp) {
          btnTxt = `${getSkillLevelLabel(nextSpec.targetLv)} (${ENERGY_META[nextSpec.cost.tier].icon} ${nextSpec.cost.amt})`;
          canClick = getEnergyAmount(nextSpec.cost.tier) >= nextSpec.cost.amt;
          if (!canClick) missingProd = getMissingProducerForEnergyTier(nextSpec.cost.tier);
        } else if (isNextEvo) {
          const reqLabLv = def.reqLabLv || 0;
          if (state.labLv < reqLabLv) {
            btnTxt = `연구실 Lv.${reqLabLv} 필요`;
            canClick = false;
            missingProd = {
              guidePos: getLabStepPadPos(),
              guideLabel: "🔮 몽글몽글 연구실 건설 타일",
              title: `🔮 연구실 Lv.${reqLabLv} 필요!`,
              desc: `${s}단계 [${def.name}] 스킬로 진화하려면 먼저 북쪽 중앙 [🔮 몽글몽글 연구실]을 Lv.${reqLabLv}까지 업그레이드하세요!`,
            };
          } else {
            btnTxt = `스킬 진화 (${ENERGY_META[nextSpec.cost.tier].icon} ${nextSpec.cost.amt})`;
            canClick = getEnergyAmount(nextSpec.cost.tier) >= nextSpec.cost.amt;
            if (!canClick) missingProd = getMissingProducerForEnergyTier(nextSpec.cost.tier);
          }
        }

        const reqLabNote = (def.reqLabLv || 0) > 0 && state.skillStage < s
          ? ` · 필요: 🔮 연구실 Lv.${def.reqLabLv}`
          : "";
        let dpsLine = "";
        if (isCurLvUp) {
          dpsLine = `<br>초당 공격력: ${calcDps(def, state.skillLv).toLocaleString()} → <b>${calcDps(def, nextSpec.targetLv).toLocaleString()}</b>`;
        } else if (isCurrent) {
          dpsLine = `<br>초당 공격력: <b>${calcDps(def, state.skillLv).toLocaleString()}</b>`;
        } else if (isDone) {
          dpsLine = `<br>최대 초당 공격력: ${calcDps(def, def.maxLv).toLocaleString()}`;
        } else {
          dpsLine = `<br>진화 시 초당 공격력: <b>${calcDps(def, 1).toLocaleString()}</b>${def.maxLv > 1 ? ` (강화 시 ${calcDps(def, def.maxLv).toLocaleString()})` : ""}${reqLabNote}`;
        }

        addCard(def.icon, `${s}단계 · ${def.name}`, isCurrent ? getSkillLevelLabel(state.skillLv) : (isDone ? "완료" : ""),
          `<b>${def.element}</b>${dpsLine}<br>${def.vfxDesc}`,
          btnTxt, !canClick,
          () => {
            if (missingProd) {
              showReqBuildingModal(missingProd);
              return;
            }
            addEnergyAmount(nextSpec.cost.tier, -nextSpec.cost.amt);
            state.skillStage = nextSpec.targetStage;
            state.skillLv = nextSpec.targetLv;
            showToast(`✨ ${def.name} ${nextSpec.action === "evolve" ? "스킬 진화!" : `${getSkillLevelLabel(state.skillLv)} 달성!`}`);
            playTone(880, 0.14, "triangle", 0.06);
            syncHUD(true);
            saveGame(false);
          }, isCurrent, null, Boolean(missingProd));
      }
    }

    body.innerHTML = "";
    cards.forEach((c) => body.appendChild(c));
  }

  function openShop(tab = "wall", highlightCardId = null) {
    const safeTab = tab === "skills" ? "skills" : "wall";
    runtime.shopOpen = true;
    runtime.shopTab = safeTab;
    runtime.highlightCardId = highlightCardId;
    document.getElementById("settings-popover")?.classList.remove("open");
    document.querySelectorAll(".shop-tab").forEach((b) => b.classList.toggle("active", b.dataset.tab === safeTab));
    const modal = document.getElementById("shop-modal");
    if (modal) modal.classList.add("open");
    renderShop();
    if (highlightCardId) {
      const hlEl = document.querySelector("#shop-body .upgrade-card.highlight-card");
      if (hlEl && hlEl.scrollIntoView) {
        requestAnimationFrame(() => hlEl.scrollIntoView({ behavior: "smooth", block: "center" }));
      }
    }
    syncHUD(true);
  }

  function closeShop() {
    runtime.shopOpen = false;
    runtime.highlightCardId = null;
    const modal = document.getElementById("shop-modal");
    if (modal) modal.classList.remove("open");
    syncHUD(true);
  }

  function showGameOverModal(victory) {
    const modal = document.getElementById("gameover-modal");
    if (!modal) return;
    document.getElementById("gameover-badge").textContent = victory ? "👑 VICTORY" : "💥 DEFEAT";
    document.getElementById("gameover-title").textContent = victory ? `🎉 ${TOTAL_STAGES} Stage 최종 대마왕 격파!` : "💔 성벽이 무너졌습니다!";
    document.getElementById("gameover-desc").textContent = victory
      ? "축하합니다! 창세 연성술로 모든 악마 군단을 물리쳤습니다."
      : "성벽을 보수·강화하고 스킬 진화를 올려 다시 도전하세요.";
    modal.classList.add("open");
  }

  // ---------------------------------------------------------------------------
  // Save / Load & DOM Bindings
  // ---------------------------------------------------------------------------
  function captureStageSnapshot() {
    const om = runtime.buildings.ore_market;
    const gk = runtime.buildings.gold_kiln;
    const sw = runtime.buildings.star_crystal_workshop;
    const mx = runtime.buildings.star_gold_mixer;
    runtime.stageSnapshot = {
      state: JSON.parse(JSON.stringify(state)),
      bags: {
        ore: [...player.bags.ore],
        star: [...player.bags.star],
      },
      labInputQueue: [...runtime.labInputQueue],
      buildings: {
        ore_market: { cash: om ? om.cash : 0 },
        gold_kiln: gk ? { inQueue: [...gk.inQueue], outCount: gk.outCount || 0, progress: gk.progress || 0 } : { inQueue: [], outCount: 0, progress: 0 },
        star_crystal_workshop: sw ? { inQueue: [...sw.inQueue], outCount: sw.outCount || 0, progress: sw.progress || 0 } : { inQueue: [], outCount: 0, progress: 0 },
        star_gold_mixer: mx ? { inGold: [...mx.inGold], inCrystal: [...mx.inCrystal], outCount: mx.outCount || 0, progress: mx.progress || 0 } : { inGold: [], inCrystal: [], outCount: 0, progress: 0 },
      },
      stageTimer: state.stage <= 1 ? FIRST_STAGE_DELAY : STAGE_BREAK_INTERVAL,
    };
  }

  function restoreStageSnapshot() {
    const snap = runtime.stageSnapshot;
    if (!snap || !snap.state) {
      state.gateHp = getWallMaxHp();
      runtime.stageTimer = state.stage <= 1 ? FIRST_STAGE_DELAY : STAGE_BREAK_INTERVAL;
      return;
    }
    const prevMuted = state.muted;
    const restoredState = JSON.parse(JSON.stringify(snap.state));
    state = { ...createDefaultState(), ...restoredState };
    state.muted = prevMuted;
    state.resources = { ...createDefaultState().resources, ...(restoredState.resources || {}) };
    state.obtained = { ...createDefaultState().obtained, ...(restoredState.obtained || {}) };
    state.labStored = { 1: 0, 2: 0, 3: 0, ...(restoredState.labStored || {}) };
    state.wallHpScaledV2 = Boolean(restoredState.wallHpScaledV2);
    state.wallHpScaleVer = Number(restoredState.wallHpScaleVer) || 0;
    migrateWallHpScale(state);
    if (!state.gateHp || state.gateHp <= 0) state.gateHp = getWallMaxHp();

    player.bags = {
      ore: Array.isArray(snap.bags?.ore) ? [...snap.bags.ore] : [],
      star: Array.isArray(snap.bags?.star) ? [...snap.bags.star] : [],
    };
    runtime.labInputQueue = Array.isArray(snap.labInputQueue) ? [...snap.labInputQueue] : [];
    runtime.labProgress = 0;

    const bSnap = snap.buildings || {};
    const om = runtime.buildings.ore_market;
    const gk = runtime.buildings.gold_kiln;
    const sw = runtime.buildings.star_crystal_workshop;
    const mx = runtime.buildings.star_gold_mixer;
    if (om) om.cash = (bSnap.ore_market && bSnap.ore_market.cash) || 0;
    if (gk) {
      gk.inQueue = Array.isArray(bSnap.gold_kiln?.inQueue) ? [...bSnap.gold_kiln.inQueue] : [];
      gk.outCount = (bSnap.gold_kiln && bSnap.gold_kiln.outCount) || 0;
      gk.progress = (bSnap.gold_kiln && bSnap.gold_kiln.progress) || 0;
    }
    if (sw) {
      sw.inQueue = Array.isArray(bSnap.star_crystal_workshop?.inQueue) ? [...bSnap.star_crystal_workshop.inQueue] : [];
      sw.outCount = (bSnap.star_crystal_workshop && bSnap.star_crystal_workshop.outCount) || 0;
      sw.progress = (bSnap.star_crystal_workshop && bSnap.star_crystal_workshop.progress) || 0;
    }
    if (mx) {
      mx.inGold = Array.isArray(bSnap.star_gold_mixer?.inGold) ? [...bSnap.star_gold_mixer.inGold] : [];
      mx.inCrystal = Array.isArray(bSnap.star_gold_mixer?.inCrystal) ? [...bSnap.star_gold_mixer.inCrystal] : [];
      mx.outCount = (bSnap.star_gold_mixer && bSnap.star_gold_mixer.outCount) || 0;
      mx.progress = (bSnap.star_gold_mixer && bSnap.star_gold_mixer.progress) || 0;
    }

    for (const fb of runtime.flyingBricks) {
      if (fb && fb.mesh && fb.mesh.parent) fb.mesh.parent.remove(fb.mesh);
    }
    runtime.flyingBricks.length = 0;

    for (const n of runtime.farmNodes) {
      n.hp = n.maxHp || 3;
      n.respawnTimer = 0;
      if (n.entity && n.entity.visualRoot) n.entity.visualRoot.scale.set(1, 1, 1);
    }
    for (const p of runtime.stepPads) p.progress = 0;

    syncBuildingVisibility();
    syncFairiesCount();
    for (const f of runtime.fairies) {
      f.bag.length = 0;
      f.state = "seek";
      f.targetNode = null;
      f.workCd = 0;
      f.x = HERO_SPAWN.x + (f.idx - 1.5) * 1.4;
      f.z = HERO_SPAWN.z + 1.5;
      if (f.entity && f.entity.root) f.entity.root.position.set(f.x, 0, f.z);
      if (f.entity && f.entity.bagAnchor) {
        syncCrateStack(f.entity.bagAnchor, f.bag, f.backVisuals || (f.backVisuals = []), 5, 1, 0);
      }
    }
    if (window.Entities && sceneObjs.gate) {
      window.Entities.updateVillageGateTier(sceneObjs.gate, Math.min(3, Math.max(0, state.wallLv - 1)));
    }
    if (om) syncCashPedestal(om);
    if (sceneObjs.hero && sceneObjs.hero.backStackAnchor) {
      syncCrateStack(sceneObjs.hero.backStackAnchor, [...player.bags.ore, ...player.bags.star], player.backVisuals || (player.backVisuals = []), 12, 2, 0);
    }
    const maxSnapTimer = state.stage <= 1 ? FIRST_STAGE_DELAY : STAGE_BREAK_INTERVAL;
    runtime.stageTimer = snap.stageTimer != null ? Math.max(0, Math.min(maxSnapTimer, snap.stageTimer)) : maxSnapTimer;
  }

  const VALID_FAIRY_STATES = new Set([
    "seek", "wait_workshop", "deliver_kiln", "collect_kiln_gold",
    "deliver_market", "collect_cash", "deliver_workshop",
    "collect_workshop_crystal", "deliver_lab", "collect_lab_energy",
  ]);

  function serializeWorldRuntime() {
    const om = runtime.buildings.ore_market;
    const gk = runtime.buildings.gold_kiln;
    const sw = runtime.buildings.star_crystal_workshop;
    const mx = runtime.buildings.star_gold_mixer;
    return {
      stageActive: Boolean(runtime.stageActive && !state.allCleared),
      stageTimer: Math.max(0, Number(runtime.stageTimer) || 0),
      battleElapsed: runtime.stageActive ? Math.max(0, Number(runtime.battleElapsed) || 0) : 0,
      spawnTickTimer: runtime.stageActive ? Math.max(0, Number(runtime.spawnTickTimer) || 0) : 0,
      finalSpawnDone: runtime.stageActive ? Boolean(runtime.finalSpawnDone) : false,
      bossMobCursor: runtime.stageActive ? Math.max(0, Number(runtime.bossMobCursor) || 0) : 0,
      skillCooldown: Math.max(0, Number(runtime.skillCooldown) || 0),
      lastShownTutStep: Number(runtime.lastShownTutStep) || 0,
      labInputQueue: [...runtime.labInputQueue],
      buildings: {
        ore_market: { cash: om ? Math.max(0, Number(om.cash) || 0) : 0 },
        gold_kiln: gk ? { inQueue: [...gk.inQueue], outCount: gk.outCount || 0, progress: gk.progress || 0 } : { inQueue: [], outCount: 0, progress: 0 },
        star_crystal_workshop: sw ? { inQueue: [...sw.inQueue], outCount: sw.outCount || 0, progress: sw.progress || 0 } : { inQueue: [], outCount: 0, progress: 0 },
        star_gold_mixer: mx ? { inGold: [...mx.inGold], inCrystal: [...mx.inCrystal], outCount: mx.outCount || 0, progress: mx.progress || 0 } : { inGold: [], inCrystal: [], outCount: 0, progress: 0 },
      },
      fairies: runtime.fairies.map((f) => ({
        idx: f.idx,
        x: f.x,
        z: f.z,
        bag: [...f.bag],
        state: f.state,
        workCd: f.workCd || 0,
      })),
      farmNodes: runtime.farmNodes.map((n) => ({
        hp: n.hp,
        respawnTimer: n.respawnTimer || 0,
      })),
      monsters: runtime.stageActive
        ? runtime.monsters.filter((m) => m.hp > 0).map((m) => ({
            name: m.name,
            spriteId: m.spriteId || null,
            phase: m.phase,
            isBoss: Boolean(m.isBoss),
            ranged: Boolean(m.ranged),
            x: m.x,
            z: m.z,
            hp: m.hp,
            maxHp: m.maxHp,
            atk: m.atk,
            speed: m.speed,
            cash: m.cash,
            range: m.range,
            atkCd: m.atkCd,
            atkTimer: m.atkTimer,
            baseScale: m.baseScale,
          }))
        : [],
    };
  }

  function applyLoadedWorldState() {
    if (state.gateHp <= 0) {
      restoreStageSnapshot();
      runtime._pendingWorldRestore = null;
      return;
    }

    // Sync hero 3D back crate visuals from loaded bags
    if (sceneObjs.hero && sceneObjs.hero.backStackAnchor) {
      syncCrateStack(
        sceneObjs.hero.backStackAnchor,
        [...player.bags.ore, ...player.bags.star],
        player.backVisuals || (player.backVisuals = []),
        12,
        2,
        0
      );
    }

    const pending = runtime._pendingWorldRestore;
    if (!pending) return;

    const om = runtime.buildings.ore_market;
    const gk = runtime.buildings.gold_kiln;
    const sw = runtime.buildings.star_crystal_workshop;
    const mx = runtime.buildings.star_gold_mixer;
    const bSnap = pending.buildings;
    if (bSnap) {
      if (om && bSnap.ore_market) {
        om.cash = Math.max(0, Number(bSnap.ore_market.cash) || 0);
        syncCashPedestal(om);
      }
      if (gk && bSnap.gold_kiln) {
        gk.inQueue = Array.isArray(bSnap.gold_kiln.inQueue) ? [...bSnap.gold_kiln.inQueue] : [];
        gk.outCount = Math.max(0, Number(bSnap.gold_kiln.outCount) || 0);
        gk.progress = Math.max(0, Number(bSnap.gold_kiln.progress) || 0);
        if (state.goldKilnBuilt && window.Entities) {
          if (gk.banner) window.Entities.updateOverheadBannerSprite(gk.banner, `🔥 금 가마 (🪨 ${gk.inQueue.length}/20)`, "#f5b942");
          if (gk.outTile) {
            window.Entities.updateOverheadBannerSprite(gk.outTile.bottomSprite, `보관: ${gk.outCount}`, "#f7dca1");
            if (gk.outTile.collectPin) {
              window.Entities.updateCollectPinSprite(gk.outTile.collectPin, {
                icon: "🪙",
                countText: gk.outCount > 0 ? String(gk.outCount) : "",
                bgColor: "#d97706",
                visible: gk.outCount > 0,
                pulseTime: runtime.time,
                baseY: 2.45,
              });
            }
          }
        }
      }
      if (sw && bSnap.star_crystal_workshop) {
        sw.inQueue = Array.isArray(bSnap.star_crystal_workshop.inQueue) ? [...bSnap.star_crystal_workshop.inQueue] : [];
        sw.outCount = Math.max(0, Number(bSnap.star_crystal_workshop.outCount) || 0);
        sw.progress = Math.max(0, Number(bSnap.star_crystal_workshop.progress) || 0);
        if (state.starWorkshopBuilt && window.Entities) {
          if (sw.banner) window.Entities.updateOverheadBannerSprite(sw.banner, `✨ 별가루 공방 (✨ ${sw.inQueue.length}/10)`, "#38bdf8");
          if (sw.outTile) {
            window.Entities.updateOverheadBannerSprite(sw.outTile.bottomSprite, `보관: ${sw.outCount}`, "#f7dca1");
            if (sw.outTile.collectPin) {
              window.Entities.updateCollectPinSprite(sw.outTile.collectPin, {
                icon: "💠",
                countText: sw.outCount > 0 ? String(sw.outCount) : "",
                bgColor: "#0284c7",
                visible: sw.outCount > 0,
                pulseTime: runtime.time,
                baseY: 2.45,
              });
            }
          }
        }
      }
      if (mx && bSnap.star_gold_mixer) {
        mx.inGold = Array.isArray(bSnap.star_gold_mixer.inGold) ? [...bSnap.star_gold_mixer.inGold] : [];
        mx.inCrystal = Array.isArray(bSnap.star_gold_mixer.inCrystal) ? [...bSnap.star_gold_mixer.inCrystal] : [];
        mx.outCount = Math.max(0, Number(bSnap.star_gold_mixer.outCount) || 0);
        mx.progress = Math.max(0, Number(bSnap.star_gold_mixer.progress) || 0);
        if (state.mixerBuilt && window.Entities) {
          if (mx.banner) window.Entities.updateOverheadBannerSprite(mx.banner, `⭐ 금별 믹서기 (🪙${mx.inGold.length}/10 · 💠${mx.inCrystal.length}/20)`, "#facc15");
          if (mx.outTile) {
            window.Entities.updateOverheadBannerSprite(mx.outTile.bottomSprite, `보관: ${mx.outCount}`, "#f7dca1");
            if (mx.outTile.collectPin) {
              window.Entities.updateCollectPinSprite(mx.outTile.collectPin, {
                icon: "💎",
                countText: mx.outCount > 0 ? String(mx.outCount) : "",
                bgColor: "#e11d48",
                visible: mx.outCount > 0,
                pulseTime: runtime.time,
                baseY: 2.45,
              });
            }
          }
        }
      }
    }

    // Sync Energy Lab tile counts immediately on frame 1
    if (state.labLv > 0 && runtime.labTile && runtime.labTile.root.visible && window.Entities) {
      const spec = LAB_LEVELS[state.labLv];
      let validCount = 0;
      for (let i = 0; i < runtime.labInputQueue.length; i++) {
        if (runtime.labInputQueue[i] === spec.inputType) validCount++;
      }
      const activeTier = state.labLv >= 5 ? 3 : state.labLv >= 3 ? 2 : 1;
      const storedAmt = state.labStored[activeTier] || 0;
      const topText = `${ENERGY_META[activeTier].icon} 즉시 연성 (${ITEM_META[spec.inputType].icon} ${validCount}/${spec.inputAmt})`;
      window.Entities.updateOverheadBannerSprite(runtime.labTile.topSprite, topText, ENERGY_META[activeTier].accent);
      window.Entities.updateOverheadBannerSprite(runtime.labTile.bottomSprite, `보관: ${storedAmt}`, "#f7dca1");
      if (runtime.labTile.collectPin) {
        window.Entities.updateCollectPinSprite(runtime.labTile.collectPin, {
          icon: ENERGY_META[activeTier].icon,
          countText: storedAmt > 0 ? String(storedAmt) : "",
          bgColor: activeTier === 3 ? "#d97706" : activeTier === 2 ? "#dc2626" : "#9333ea",
          visible: storedAmt > 0,
          pulseTime: runtime.time,
          baseY: 2.45,
        });
      }
    }

    // Restore companions (positions, bags, AI state)
    if (Array.isArray(pending.fairies)) {
      const cap = getHeroBagCap();
      for (const fSnap of pending.fairies) {
        const f = runtime.fairies.find((item) => item.idx === fSnap.idx);
        if (!f) continue;
        const fx = Number(fSnap.x);
        const fz = Number(fSnap.z);
        if (Number.isFinite(fx)) f.x = Math.max(-16.5, Math.min(33.5, fx));
        if (Number.isFinite(fz)) f.z = Math.max(-15.0, Math.min(18.2, fz));
        f.bag = Array.isArray(fSnap.bag) ? fSnap.bag.slice(0, cap) : [];
        f.state = VALID_FAIRY_STATES.has(fSnap.state) ? fSnap.state : "seek";
        f.workCd = Math.max(0, Number(fSnap.workCd) || 0);
        f.targetNode = null;
        if (f.entity && f.entity.root) f.entity.root.position.set(f.x, 0, f.z);
        if (f.entity && f.entity.bagAnchor) {
          syncCrateStack(f.entity.bagAnchor, f.bag, f.backVisuals || (f.backVisuals = []), 5, 1, 0);
        }
      }
    }

    // Restore farm nodes HP & respawn timers
    if (Array.isArray(pending.farmNodes)) {
      const count = Math.min(runtime.farmNodes.length, pending.farmNodes.length);
      for (let i = 0; i < count; i++) {
        const n = runtime.farmNodes[i];
        const ns = pending.farmNodes[i];
        if (!ns) continue;
        const maxHp = n.maxHp || 2;
        n.respawnTimer = Math.max(0, Number(ns.respawnTimer) || 0);
        n.hp = Math.max(0, Math.min(maxHp, ns.hp != null ? (Number(ns.hp) || 0) : maxHp));
        if (n.entity && n.entity.visualRoot) {
          const s = n.respawnTimer > 0 ? 0.01 : 1;
          n.entity.visualRoot.scale.set(s, s, s);
        }
      }
    }

    // Restore active battle monsters
    if (runtime.stageActive && Array.isArray(pending.monsters) && window.Engine && window.Entities) {
      const Engine = window.Engine;
      const Entities = window.Entities;
      for (const ms of pending.monsters) {
        if (!ms || !(Number(ms.hp) > 0)) continue;
        const phase = Math.max(1, Math.min(5, Number(ms.phase) || getCurrentPhase()));
        const theme = PHASE_THEMES[phase] || PHASE_THEMES[getCurrentPhase()];
        const isBoss = Boolean(ms.isBoss);
        const spriteId = ms.spriteId || null;
        const ent = (window.RenderPools && window.RenderPools.acquireMonster)
          ? window.RenderPools.acquireMonster(theme.species, phase, isBoss, spriteId)
          : Entities.createCuteMonster(theme.species, phase, isBoss, spriteId);
        const mxPos = Number.isFinite(Number(ms.x)) ? Number(ms.x) : 34.0;
        const mzPos = Number.isFinite(Number(ms.z)) ? Number(ms.z) : 0;
        const baseScale = Math.max(0.2, Number(ms.baseScale) || 1.0);
        const maxHp = Math.max(1, Number(ms.maxHp) || Number(ms.hp) || 1);
        const hp = Math.max(1, Math.min(maxHp, Number(ms.hp) || maxHp));
        ent.root.position.set(mxPos, 0, mzPos);
        ent.root.scale.setScalar(baseScale);
        if (ent.hpFillPivot) {
          ent.hpFillPivot.scale.x = Math.max(0.001, hp / maxHp);
        }
        Engine.unitGroup.add(ent.root);
        runtime.monsters.push({
          name: ms.name || theme.name,
          spriteId,
          phase,
          isBoss,
          ranged: Boolean(ms.ranged),
          x: mxPos,
          z: mzPos,
          hp,
          maxHp,
          atk: Math.max(0, Number(ms.atk) || 0),
          speed: Math.max(0.1, Number(ms.speed) || 3),
          cash: Math.max(0, Number(ms.cash) || 0),
          range: Math.max(0.5, Number(ms.range) || (ms.ranged ? 4.8 : isBoss ? 2.2 : 1.5)),
          atkCd: Math.max(0.2, Number(ms.atkCd) || (isBoss ? 1.5 : 1.2)),
          atkTimer: Math.max(0, Number(ms.atkTimer) || 0.4),
          baseScale,
          hitFlashTimer: 0,
          entity: ent,
        });
      }
    }

    runtime._pendingWorldRestore = null;
  }

  function saveGame(toast = false) {
    if (_skipSaveOnUnload) return;
    if (!toast && (runtime.gameOver || !_worldBuilt)) return;
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify({
        state,
        bags: player.bags,
        playerPos: { x: player.x, z: player.z },
        runtime: _worldBuilt ? serializeWorldRuntime() : undefined,
        stageSnapshot: runtime.stageSnapshot,
      }));
      if (toast) showToast("💾 진행 상황이 저장되었습니다!");
    } catch (e) {}
  }

  function loadGame() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      runtime.stageSnapshot = parsed && parsed.stageSnapshot ? parsed.stageSnapshot : null;
      if (parsed && parsed.state) {
        state = { ...createDefaultState(), ...parsed.state };
        state.stage = Math.max(1, Math.min(TOTAL_STAGES, Number(state.stage) || 1));
        state.skillStage = Math.max(1, Math.min(SKILL_EVOLUTIONS.length - 1, Number(state.skillStage) || 1));
        state.skillLv = Math.max(1, Math.min(2, Number(state.skillLv) || 1));
        state.fairySpeedLv = Math.max(0, Math.min(1, Number(state.fairySpeedLv) || 0));
        state.resourceSpeedLv = Math.max(0, Math.min(2, state.resourceSpeedLv != null ? (Number(state.resourceSpeedLv) || 0) : (state.resourceSpeedUpgraded ? 1 : 0)));
        if (state.resourceSpeedLv > 0) state.resourceSpeedUpgraded = true;
        state.resources = { ...createDefaultState().resources, ...(parsed.state.resources || {}) };
        if (parsed.state.storages) {
          state.resources.ore += (parsed.state.storages.storage_ore || []).length;
          state.resources.stardust += (parsed.state.storages.storage_stardust || []).length;
          state.resources.gold += (parsed.state.storages.storage_gold || []).length;
          state.resources.star_crystal += (parsed.state.storages.storage_star_crystal || []).length;
          delete state.storages;
        }
        state.labStored = { 1: 0, 2: 0, 3: 0, ...(parsed.state.labStored || {}) };
        state.obtained = { ...createDefaultState().obtained, ...(parsed.state.obtained || {}) };
        state.wallHpScaledV2 = Boolean(parsed.state.wallHpScaledV2);
        state.wallHpScaleVer = Number(parsed.state.wallHpScaleVer) || 0;
        migrateWallHpScale(state);
      }
      if (runtime.stageSnapshot && runtime.stageSnapshot.state) {
        migrateWallHpScale(runtime.stageSnapshot.state);
      }
      if (parsed && parsed.bags) {
        player.bags = {
          ore: Array.isArray(parsed.bags.ore) ? parsed.bags.ore : [],
          star: Array.isArray(parsed.bags.star) ? parsed.bags.star : [],
        };
      } else if (parsed && Array.isArray(parsed.bag)) {
        player.bags = { ore: [], star: [] };
        for (const item of parsed.bag) addToBag(item);
      }
      if (parsed && parsed.playerPos) {
        const px = Number(parsed.playerPos.x);
        const pz = Number(parsed.playerPos.z);
        if (Number.isFinite(px)) player.x = Math.max(-16.5, Math.min(33.5, px));
        if (Number.isFinite(pz)) player.z = Math.max(-15.0, Math.min(18.2, pz));
      }
      const rt = parsed && parsed.runtime && typeof parsed.runtime === "object" ? parsed.runtime : null;
      const defaultTimer = state.stage <= 1 ? FIRST_STAGE_DELAY : STAGE_BREAK_INTERVAL;
      runtime.stageActive = Boolean(rt && rt.stageActive) && !state.allCleared;
      if (rt && typeof rt.stageTimer === "number" && Number.isFinite(rt.stageTimer)) {
        runtime.stageTimer = runtime.stageActive ? 0 : Math.max(0, Math.min(FIRST_STAGE_DELAY, rt.stageTimer));
      } else {
        runtime.stageTimer = runtime.stageActive ? 0 : defaultTimer;
      }
      runtime.battleElapsed = runtime.stageActive ? Math.max(0, Number(rt.battleElapsed) || 0) : 0;
      runtime.spawnTickTimer = runtime.stageActive ? Math.max(0, Number(rt.spawnTickTimer) || 0) : 0;
      runtime.finalSpawnDone = runtime.stageActive ? Boolean(rt.finalSpawnDone) : false;
      runtime.bossMobCursor = runtime.stageActive ? Math.max(0, Number(rt.bossMobCursor) || 0) : 0;
      runtime.skillCooldown = rt ? Math.max(0, Number(rt.skillCooldown) || 0) : 0;
      runtime.lastShownTutStep = rt ? Math.max(0, Number(rt.lastShownTutStep) || 0) : 0;
      runtime.labInputQueue = rt && Array.isArray(rt.labInputQueue) ? [...rt.labInputQueue] : [];
      runtime._pendingWorldRestore = rt ? {
        buildings: rt.buildings || null,
        fairies: Array.isArray(rt.fairies) ? rt.fairies : null,
        farmNodes: Array.isArray(rt.farmNodes) ? rt.farmNodes : null,
        monsters: Array.isArray(rt.monsters) ? rt.monsters : null,
      } : null;
      // Infer obtained flags for backward-compatible saves
      if ((state.resources.ore || 0) > 0 || countInBags("ore") > 0 || state.tutSoldOre || state.goldKilnBuilt) state.obtained.ore = true;
      if ((state.resources.stardust || 0) > 0 || countInBags("stardust") > 0 || state.starWorkshopBuilt || state.labLv > 0) state.obtained.stardust = true;
      if ((state.resources.gold || 0) > 0 || countInBags("gold") > 0) state.obtained.gold = true;
      if ((state.resources.star_crystal || 0) > 0 || countInBags("star_crystal") > 0) state.obtained.star_crystal = true;
      if ((state.resources.philosopher_stone || 0) > 0 || countInBags("philosopher_stone") > 0) state.obtained.philosopher_stone = true;
      if (state.dim1 > 0 || state.fairyCount > 0 || state.skillStage > 1 || state.skillLv > 1) state.obtained.dim1 = true;
      if (state.dim2 > 0 || state.fairyCount >= 3 || state.skillStage >= 4 || state.fairySpeedLv >= 1 || state.resourceSpeedLv >= 1) state.obtained.dim2 = true;
      if (state.dim3 > 0 || state.skillStage >= 7 || state.resourceSpeedLv >= 2) state.obtained.dim3 = true;
    } catch (e) {}
  }

  const RES_INFO_MAP = {
    cash: {
      title: "💵 캐시 (골드)",
      obtain: "원석 교역소(광석·금·현자의 돌) 판매 · 몬스터 처치",
      use: "가방 확장, 성벽 강화·보수, 가마·공방·믹서기·연구실 Lv.1~5 건설",
    },
    dim1: {
      title: "🔮 1차 차원 에너지",
      obtain: "몽글몽글 연구실 Lv.1~2 생산 (별가루 5 → 10~15개)",
      use: "동료 1·2명 소환(50/80), 스킬 1~3단계 연성 (Lv.3 승급 시 2차로 10:1 자동 전환)",
    },
    dim2: {
      title: "🔴 2차 차원 에너지",
      obtain: "몽글몽글 연구실 Lv.3~4 생산 (별빛 결정 2 → 10~20개)",
      use: "동료 3·4명 소환(50/120), 이동·동료·리젠 속도 강화(100), 스킬 4~6단계 연성 (Lv.5 승급 시 3차로 10:1 자동 전환)",
    },
    dim3: {
      title: "🌟 3차 차원 에너지",
      obtain: "몽글몽글 연구실 Lv.5 생산 (현자의 돌 1 → 20개)",
      use: "광석·별가루 리젠·동료 처리 속도 2차 강화(100), 스킬 7~8단계 최종 창세 연성술 진화",
    },
    ore: {
      title: `<svg viewBox="0 0 24 24" class="svg-cur" aria-hidden="true"><polygon points="6,19 3,13 7,7 14,5 21,10 19,18" fill="#475569"/><polygon points="11,6 16,9 14,15 9,12" fill="#38bdf8"/><polygon points="5,13 9,11 10,16 6,17" fill="#7dd3fc"/></svg> 광석`,
      obtain: "남서쪽 광석 채집장 · 동료 1·3번 자동 채집",
      use: "원석 교역소 직판(10💵) · 금 나와라 뚝딱 가마 투입(20개 → 금 1개)",
    },
    stardust: {
      title: "✨ 별가루",
      obtain: "남동쪽 별가루 채집장 · 동료 2·4번 자동 채집",
      use: "연구실 Lv.1~2 연료(5개) · 별가루 뭉치기 공방 투입(10개 → 결정 1개)",
    },
    gold: {
      title: "🪙 금",
      obtain: "🔥 금 나와라 뚝딱 가마 제작 (광석 20 → 금 1)",
      use: "원석 교역소 판매(300💵), 믹서기 투입(10개), 연구실 Lv.3~5 & 성벽 3~5단계 필수 재료",
    },
    star_crystal: {
      title: "💠 별빛 결정",
      obtain: "✨ 별가루 뭉치기 공방 제작 (별가루 10 → 결정 1)",
      use: "연구실 Lv.3~4 연료(2개), 믹서기 투입(20개), 연구실 Lv.4~5 & 성벽 4~5단계 재료",
    },
    philosopher_stone: {
      title: `<svg viewBox="0 0 24 24" class="svg-cur" aria-hidden="true"><circle cx="12" cy="13" r="8.5" stroke="#facc15" stroke-width="2.2" fill="none"/><polygon points="12,2.5 14,6 10,6" fill="#fde047"/><circle cx="12" cy="13" r="5" fill="#f43f5e"/><circle cx="10.5" cy="11.5" r="1.7" fill="#ffe4e6" opacity="0.85"/></svg> 현자의 돌`,
      obtain: "⭐ 우주최강 금별 믹서기 제작 (금 10 + 별빛 결정 20 → 1개)",
      use: "원석 교역소 판매(6,000💵), 연구실 Lv.5 승급 & Lv.5 전용 연료(1개 → 3차 20)",
    },
  };

  function showFairyInfoModal(f) {
    if (!f) return;
    const modal = document.getElementById("fairy-info-modal");
    if (!modal) return;
    const badge = document.getElementById("fairy-info-badge");
    const title = document.getElementById("fairy-info-title");
    const role = document.getElementById("fairy-info-role");
    const bonus = document.getElementById("fairy-info-bonus");
    if (badge) badge.textContent = f.tier === 2 ? "ADVANCED CREW · 2.0×" : "STRAW HAT CREW · 1.0×";
    if (title) title.textContent = `🏴‍☠️ ${f.title} 합류 완료!`;
    if (role) role.textContent = f.desc;
    if (bonus) {
      bonus.textContent = f.tier === 2
        ? `⚡ 고급 배율: 이동속도 2배(${f.speed}) · 1회 채집 2개 · 가방 한도(${getHeroBagCap()}칸) 동기화`
        : `🌿 기본 배율: 이동속도 ${f.speed} · 1회 채집 1개 · 가방 한도(${getHeroBagCap()}칸) 동기화`;
    }
    modal.classList.add("open");
    syncHUD(true);
  }

  function bindDOM() {
    if (_domBound) return;
    _domBound = true;
    if (_domAbortController) _domAbortController.abort();
    _domAbortController = typeof AbortController === "function" ? new AbortController() : null;
    const sigOpt = _domAbortController ? { signal: _domAbortController.signal } : undefined;

    window.addEventListener("keydown", (e) => {
      input.keys.add(e.code);
      if (!e.repeat && !runtime.shopOpen && window.SkillVFX) {
        const m = /^Digit([1-8])$/.exec(e.code);
        if (m) {
          const st = Number(m[1]);
          const previewLv = e.shiftKey ? 2 : 1;
          const def = SKILL_EVOLUTIONS[st];
          const alive = runtime.monsters.find((mob) => mob && mob.hp > 0);
          const tx = alive ? alive.x : player.x + 5.0;
          const tz = alive ? alive.z : player.z;
          window.SkillVFX.castStageSkill(st, { x: player.x, z: player.z }, { x: tx, z: tz }, def ? def.radius : 4.5, [{ x: tx, z: tz }], previewLv);
          if (def) showToast(`✨ ${st}단계 · ${def.name} [${getSkillLevelLabel(previewLv)}] 미리보기`);
        }
      }
    }, sigOpt);
    window.addEventListener("keyup", (e) => input.keys.delete(e.code), sigOpt);

    const joyZone = document.getElementById("joystick-zone");
    const joyBase = document.getElementById("joystick-base");
    const joyStick = document.getElementById("joystick-stick");
    const joyHint = document.getElementById("joystick-hint");

    if (joyZone) {
      joyZone.addEventListener("pointerdown", (e) => {
        input.joyActive = true;
        input.joyId = e.pointerId;
        const rect = joyZone.getBoundingClientRect();
        input.originX = e.clientX - rect.left;
        input.originY = e.clientY - rect.top;
        input.joyX = 0; input.joyY = 0;
        if (joyBase) {
          joyBase.style.display = "block";
          joyBase.style.left = `${input.originX}px`;
          joyBase.style.top = `${input.originY}px`;
        }
        if (joyStick) joyStick.style.transform = "translate(0px, 0px)";
        if (joyHint) joyHint.style.display = "none";
      });
      window.addEventListener("pointermove", (e) => {
        if (!input.joyActive || e.pointerId !== input.joyId) return;
        const rect = joyZone.getBoundingClientRect();
        const dx = (e.clientX - rect.left) - input.originX;
        const dy = (e.clientY - rect.top) - input.originY;
        const maxR = 38;
        const d = Math.hypot(dx, dy);
        const cl = Math.min(maxR, d);
        const ang = Math.atan2(dy, dx);
        const sx = d > 0 ? Math.cos(ang) * cl : 0;
        const sy = d > 0 ? Math.sin(ang) * cl : 0;
        input.joyX = sx / maxR;
        input.joyY = sy / maxR;
        if (joyStick) joyStick.style.transform = `translate(${sx}px, ${sy}px)`;
      }, sigOpt);
      const endJoy = (e) => {
        if (e.pointerId !== input.joyId) return;
        input.joyActive = false; input.joyX = 0; input.joyY = 0;
        if (joyBase) {
          joyBase.style.display = "block";
          joyBase.style.left = "";
          joyBase.style.top = "";
        }
        if (joyStick) joyStick.style.transform = "translate(0px, 0px)";
      };
      window.addEventListener("pointerup", endJoy, sigOpt);
      window.addEventListener("pointercancel", endJoy, sigOpt);
    }

    document.getElementById("btn-start-mission")?.addEventListener("click", () => {
      document.getElementById("opening-modal")?.classList.remove("open");
      if (window.ClassicalBGM) {
        window.ClassicalBGM.setMuted(Boolean(state.muted));
        window.ClassicalBGM.setMode(runtime.stageActive ? "battle" : "peace");
        window.ClassicalBGM.start();
      }
      triggerTutorialStepPopup(state.tutStep);
      syncHUD(true);
    });
    window.addEventListener("pointerdown", () => {
      if (window.ClassicalBGM) {
        window.ClassicalBGM.setMuted(Boolean(state.muted));
        window.ClassicalBGM.setMode(runtime.stageActive ? "battle" : "peace");
        window.ClassicalBGM.start();
      }
    }, { once: true });
    document.getElementById("btn-wave-now")?.addEventListener("click", startNextStageNow);
    document.getElementById("btn-open-shop")?.addEventListener("click", () => openShop("wall"));
    document.getElementById("btn-open-skills")?.addEventListener("click", () => openShop("skills"));
    document.getElementById("active-skill-pill")?.addEventListener("click", () => openShop("skills"));
    document.getElementById("btn-wall-quick")?.addEventListener("click", () => openShop("wall"));
    document.getElementById("btn-close-shop")?.addEventListener("click", closeShop);
    document.getElementById("sheet-close-bar")?.addEventListener("click", closeShop);

    document.querySelectorAll(".shop-tab").forEach((btn) => {
      btn.addEventListener("click", () => openShop(btn.dataset.tab));
    });

    const settingsPop = document.getElementById("settings-popover");
    document.getElementById("btn-settings-toggle")?.addEventListener("click", (e) => {
      e.stopPropagation();
      settingsPop?.classList.toggle("open");
      syncHUD(true);
    });
    document.addEventListener("click", (e) => {
      if (!settingsPop || !settingsPop.classList.contains("open")) return;
      const toggleBtn = document.getElementById("btn-settings-toggle");
      if (settingsPop.contains(e.target) || (toggleBtn && toggleBtn.contains(e.target))) return;
      settingsPop.classList.remove("open");
      syncHUD(true);
    });

    document.getElementById("btn-home")?.addEventListener("click", () => {
      player.x = HERO_SPAWN.x; player.z = HERO_SPAWN.z;
      settingsPop?.classList.remove("open");
      showToast("🏡 중앙 광장으로 귀환했습니다.");
      syncHUD(true);
    });
    const muteBtn = document.getElementById("btn-mute");
    if (muteBtn) muteBtn.textContent = state.muted ? "🔇 사운드 OFF" : "🔊 사운드 ON";
    muteBtn?.addEventListener("click", (e) => {
      state.muted = !state.muted;
      e.currentTarget.textContent = state.muted ? "🔇 사운드 OFF" : "🔊 사운드 ON";
      if (window.ClassicalBGM) window.ClassicalBGM.setMuted(state.muted);
      saveGame(false);
    });
    document.getElementById("btn-save")?.addEventListener("click", () => {
      settingsPop?.classList.remove("open");
      saveGame(true);
      syncHUD(true);
    });
    document.getElementById("btn-reset")?.addEventListener("click", () => {
      settingsPop?.classList.remove("open");
      document.getElementById("reset-modal")?.classList.add("open");
      syncHUD(true);
    });
    document.getElementById("btn-cancel-reset")?.addEventListener("click", () => {
      document.getElementById("reset-modal")?.classList.remove("open");
      syncHUD(true);
    });
    document.getElementById("btn-confirm-reset")?.addEventListener("click", () => {
      _skipSaveOnUnload = true;
      localStorage.removeItem(SAVE_KEY);
      location.reload();
    });

    document.getElementById("btn-close-req-building")?.addEventListener("click", () => {
      document.getElementById("req-building-modal")?.classList.remove("open");
      syncHUD(true);
    });
    document.getElementById("btn-close-fairy-info")?.addEventListener("click", () => {
      document.getElementById("fairy-info-modal")?.classList.remove("open");
      syncHUD(true);
    });

    document.getElementById("btn-sell-gold-minus")?.addEventListener("click", () => {
      sellModalState.gold = Math.max(0, sellModalState.gold - 1);
      syncSellModalUI();
    });
    document.getElementById("btn-sell-gold-plus")?.addEventListener("click", () => {
      const owned = getTotalItemCount("gold");
      sellModalState.gold = Math.min(owned, sellModalState.gold + 1);
      syncSellModalUI();
    });
    document.getElementById("btn-sell-gold-max")?.addEventListener("click", () => {
      sellModalState.gold = getTotalItemCount("gold");
      syncSellModalUI();
    });
    document.getElementById("btn-sell-stone-minus")?.addEventListener("click", () => {
      sellModalState.stone = Math.max(0, sellModalState.stone - 1);
      syncSellModalUI();
    });
    document.getElementById("btn-sell-stone-plus")?.addEventListener("click", () => {
      const owned = getTotalItemCount("philosopher_stone");
      sellModalState.stone = Math.min(owned, sellModalState.stone + 1);
      syncSellModalUI();
    });
    document.getElementById("btn-sell-stone-max")?.addEventListener("click", () => {
      sellModalState.stone = getTotalItemCount("philosopher_stone");
      syncSellModalUI();
    });
    document.getElementById("btn-close-sell-modal")?.addEventListener("click", () => {
      closeSellModal();
    });
    document.getElementById("btn-confirm-sell-modal")?.addEventListener("click", () => {
      const goldQty = Math.min(getTotalItemCount("gold"), sellModalState.gold);
      const stoneQty = Math.min(getTotalItemCount("philosopher_stone"), sellModalState.stone);
      if (goldQty <= 0 && stoneQty <= 0) return;
      if (goldQty > 0) consumeMultipleResources("gold", goldQty);
      if (stoneQty > 0) consumeMultipleResources("philosopher_stone", stoneQty);
      const earned = goldQty * ITEM_META.gold.sellValue + stoneQty * ITEM_META.philosopher_stone.sellValue;
      const om = runtime.buildings.ore_market;
      if (om) {
        om.cash += earned;
        spawnFloatingText(om.sellX, 2.0, om.sellZ, `+💵 ${earned.toLocaleString()}`, "#4ade80");
      } else {
        state.gems += earned;
      }
      playTone(840, 0.1, "triangle", 0.08);
      showToast(`💰 판매 완료! +💵 ${earned.toLocaleString()} (돈 받는 곳에서 수거하세요)`);
      closeSellModal();
      syncHUD(true);
      saveGame(false);
    });

    const resPop = document.getElementById("res-info-popover");
    document.querySelectorAll("[data-res-info]").forEach((pill) => {
      pill.addEventListener("click", (e) => {
        e.stopPropagation();
        const key = pill.dataset.resInfo;
        const info = RES_INFO_MAP[key];
        if (!resPop || !info) return;
        const same = resPop.style.display !== "none" && resPop.dataset.activeKey === key;
        if (same) {
          resPop.style.display = "none";
          return;
        }
        resPop.dataset.activeKey = key;
        document.getElementById("res-info-title").innerHTML = info.title;
        document.getElementById("res-info-obtain").textContent = info.obtain;
        document.getElementById("res-info-use").textContent = info.use;
        resPop.style.display = "block";
      });
    });
    document.getElementById("btn-close-res-info")?.addEventListener("click", () => {
      if (resPop) resPop.style.display = "none";
    });
    document.addEventListener("click", (e) => {
      if (!resPop || resPop.style.display === "none") return;
      if (resPop.contains(e.target) || (e.target.closest && e.target.closest("[data-res-info]"))) return;
      resPop.style.display = "none";
    });
    document.getElementById("btn-go-req-building")?.addEventListener("click", () => {
      document.getElementById("req-building-modal")?.classList.remove("open");
      const target = runtime.reqBuildingTarget;
      runtime.reqBuildingTarget = null;
      if (target && target.openSkills) {
        openShop("skills");
      } else if (target && target.guidePos) {
        if (runtime.shopOpen) closeShop();
        runtime.guideTargetOverride = {
          x: target.guidePos.x,
          z: target.guidePos.z,
          timer: 8.5,
          label: target.guideLabel || "목표 위치",
        };
        if (window.Engine && window.Engine.panCameraTo) {
          window.Engine.panCameraTo(target.guidePos.x, target.guidePos.z, 1.0);
        }
        showToast(`📍 [${target.guideLabel || "목표 위치"}]로 안내합니다! 노란 화살표를 따라가세요.`);
        syncHUD(true);
      } else {
        syncHUD(true);
      }
    });

    document.getElementById("btn-retry-wave")?.addEventListener("click", () => {
      document.getElementById("gameover-modal")?.classList.remove("open");
      runtime.gameOver = false;
      runtime.monsters.forEach((m) => {
        if (window.RenderPools && window.RenderPools.releaseMonster) {
          window.RenderPools.releaseMonster(m.entity);
        } else {
          window.Engine?.unitGroup?.remove(m.entity.root);
        }
      });
      runtime.monsters = [];
      runtime.projectiles = [];
      if (window.RenderPools && window.RenderPools.clearActive) window.RenderPools.clearActive();
      if (window.SkillVFX) window.SkillVFX.clearAll();
      runtime.stageActive = false;
      runtime.battleElapsed = 0;
      runtime.spawnTickTimer = 0;
      runtime.finalSpawnDone = false;
      runtime.bossMobCursor = 0;
      runtime.skillCooldown = 0;
      restoreStageSnapshot();
      player.x = HERO_SPAWN.x;
      player.z = HERO_SPAWN.z;
      player.vx = 0;
      player.vz = 0;
      if (window.ClassicalBGM) window.ClassicalBGM.setMode("peace");
      saveGame(false);
      showToast(
        state.stage <= 1
          ? "⏪ Stage 1 시작 전 대기 시점(01:30)으로 모든 상태가 롤백되었습니다."
          : `⏪ Stage ${state.stage - 1} 종료 직후 휴식 시점(01:00)으로 모든 상태가 롤백되었습니다.`
      );
      syncHUD(true);
    });
    document.getElementById("btn-gameover-reset")?.addEventListener("click", () => {
      _skipSaveOnUnload = true;
      localStorage.removeItem(SAVE_KEY);
      location.reload();
    });
  }

  const TUTORIAL_STEPS = {
    1: { title: "1. 광석 캐서 가방 업그레이드", desc: "광석을 캐서 원석 교역소에 팔아 💵 500원을 모은 뒤, 하단 [🏰 성장·성벽] 메뉴에서 [🎒 가방 확장]을 구매하세요!" },
    2: { title: "2. 연구실 Lv.1 지어보기", desc: "💵 400원을 모아 북쪽 [🔮 몽글몽글 연구실] 건설 타일 위로 올라가세요!" },
    3: { title: "3. 별가루 캐서 1차 에너지 만들기", desc: "남동쪽에서 별가루 5개를 캐서 북쪽 연구실 투입구에 넣고 우측 타일에서 🔮 1차 에너지를 수거하세요!" },
    4: { title: "4. 1번째 동료(광석) 소환하기", desc: "🔮 1차 에너지 50개를 모아 북서쪽 [🏴‍☠️ 동료 소환] 타일에서 1번째 동료를 소환하세요!" },
    5: { title: "5. 스킬 강화 해보기", desc: "🔮 1차 에너지 40개를 모아 [✨ 스킬 진화] 버튼에서 1단계 [강화]로 업그레이드하세요!" },
    6: { title: "6. 금 나와라 뚝딱 가마 지어보기", desc: "💵 1,000원을 모아 서쪽 [🔥 금 나와라 뚝딱 가마] 건설 타일 위로 올라가세요!" },
  };

  function getBossSkillWarningText(reqStage) {
    const needByTier = { 1: 0, 2: 0, 3: 0 };
    let st = state.skillStage;
    let lv = state.skillLv;
    while (st < reqStage) {
      const cur = SKILL_EVOLUTIONS[st];
      if (!cur) break;
      if (lv < cur.maxLv) {
        lv++;
        const c = cur.costs[lv];
        if (c && c.tier > 0) needByTier[c.tier] += c.amt;
      } else {
        st++;
        lv = 1;
        const nxt = SKILL_EVOLUTIONS[st];
        const c = nxt && nxt.costs[1];
        if (c && c.tier > 0) needByTier[c.tier] += c.amt;
      }
    }
    const parts = [];
    for (const t of [1, 2, 3]) {
      const rem = Math.max(0, needByTier[t] - getEnergyAmount(t));
      if (rem > 0) parts.push(`${ENERGY_META[t].icon} ${rem} 더 필요`);
    }
    const phase = getCurrentPhase();
    const bossName = PHASE_THEMES[phase].boss.name;
    const statusTxt = parts.length > 0 ? parts.join(", ") : "지금 [✨ 스킬 진화] 가능!";
    return `⚠️ 다음 STAGE ${state.stage} 보스 [${bossName}] — 스킬 ${reqStage}단계 필수! (${statusTxt})`;
  }

  function triggerTutorialStepPopup(stepNum) {
    if (stepNum < 1 || stepNum > 6) return;
    if (runtime.lastShownTutStep === stepNum) return;
    runtime.lastShownTutStep = stepNum;
    const info = TUTORIAL_STEPS[stepNum];
    const el = document.getElementById("tutorial-popup");
    if (!el || !info) return;
    document.getElementById("tp-step").textContent = `초보자 가이드 ${stepNum} / 6`;
    document.getElementById("tp-title").textContent = info.title;
    document.getElementById("tp-desc").textContent = info.desc;
    el.classList.add("show");
    runtime.tutPopupTimer = 2.8;
  }

  function updateTutorial(dt) {
    if (runtime.tutPopupTimer > 0) {
      runtime.tutPopupTimer -= dt;
      if (runtime.tutPopupTimer <= 0) {
        document.getElementById("tutorial-popup")?.classList.remove("show");
      }
    }

    if (runtime.guideTargetOverride) {
      runtime.guideTargetOverride.timer -= dt;
      const gDist = Math.hypot(runtime.guideTargetOverride.x - player.x, runtime.guideTargetOverride.z - player.z);
      if (runtime.guideTargetOverride.timer <= 0 || gDist < 2.0) {
        runtime.guideTargetOverride = null;
      }
    }

    const stepNum = state.tutStep || 1;
    const stepEl = document.getElementById("ui-guide-step");
    const textEl = document.getElementById("ui-guide-text");
    const setGuideBanner = (stepTxt, bodyTxt) => {
      if (stepEl && stepTxt !== runtime._lastGuideStep) {
        runtime._lastGuideStep = stepTxt;
        stepEl.textContent = stepTxt;
      }
      if (textEl && bodyTxt !== runtime._lastGuideText) {
        runtime._lastGuideText = bodyTxt;
        textEl.textContent = bodyTxt;
      }
    };
    const bossReqStage = getCurrentPhase() + 1;
    const showBossWarn = !runtime.stageActive && !state.allCleared && state.stage % STAGES_PER_PHASE === 0 && state.skillStage < bossReqStage;

    if (stepNum > 6) {
      if (runtime.guideTargetOverride) {
        const gt = runtime.guideTargetOverride;
        const gdx = gt.x - player.x;
        const gdz = gt.z - player.z;
        const gDist = Math.hypot(gdx, gdz);
        if (sceneObjs.hero && sceneObjs.hero.guideArrowGroup) {
          sceneObjs.hero.guideArrowGroup.visible = gDist > 1.8;
          if (gDist > 0.2) sceneObjs.hero.guideArrowGroup.rotation.y = Math.atan2(gdx, gdz) - (sceneObjs.hero.isHD2D ? 0 : player.rotY);
        }
        if (runtime.tutorialRing) {
          runtime.tutorialRing.visible = gDist > 1.8;
          runtime.tutorialRing.position.set(gt.x, 0.08, gt.z);
          const pulse = 1.0 + Math.sin(runtime.time * 5.0) * 0.14;
          runtime.tutorialRing.scale.set(pulse, pulse, 1);
        }
      } else {
        if (sceneObjs.hero && sceneObjs.hero.guideArrowGroup) sceneObjs.hero.guideArrowGroup.visible = false;
        if (runtime.tutorialRing) runtime.tutorialRing.visible = false;
      }
      if (runtime.guideTargetOverride) {
        setGuideBanner(`P${getCurrentPhase()}`, `📍 [${runtime.guideTargetOverride.label}] 위치로 이동하세요!`);
      } else if (showBossWarn) {
        setGuideBanner("👑 BOSS", getBossSkillWarningText(bossReqStage));
      } else {
        const hunting = player.x >= HERO_COMBAT_X_MIN && Math.abs(player.z) <= 9.0;
        const bodyTxt = runtime.stageActive
          ? (hunting
            ? `⚔️ Stage ${state.stage} 전투 중! (남은 몬스터 ${runtime.monsters.length}마리)`
            : `⚔️ Stage ${state.stage} 몬스터 침공! 동쪽 성문으로 이동하세요.`)
          : `휴식 시간! 자원 가공·연구·스킬 진화를 준비하세요.`;
        setGuideBanner(`P${getCurrentPhase()}`, bodyTxt);
      }
      return;
    }

    const oreCount = countInBags("ore");
    const starCount = countInBags("stardust");
    const om = runtime.buildings.ore_market;
    let target = { x: -7.8, z: 14.2 };
    let msg = "";

    if (stepNum === 1) {
      if (state.bagLv >= 1) {
        state.tutStep = 2;
        triggerTutorialStepPopup(2);
        return;
      }
      if (state.gems >= 500) {
        target = { x: player.x, z: player.z };
        msg = "💵 500 확보! 우측 하단 [🏰 성장·성벽] 메뉴에서 [🎒 가방 확장]을 구매하세요!";
      } else if (om && om.cash > 0) {
        target = { x: om.cashX, z: om.cashZ };
        msg = `교역소 수익을 수거하세요! (💵 ${state.gems}/500)`;
      } else if (oreCount > 0) {
        target = { x: om.sellX, z: om.sellZ };
        msg = `원석 교역소 [🪨 광석 놓는 곳]에 팔아 💵 500 모으기 (${state.gems}/500)`;
      } else {
        target = { x: -7.8, z: 14.2 };
        msg = `남서쪽 광산에서 광석을 캐서 💵 500을 모으세요! (${state.gems}/500)`;
      }
    } else if (stepNum === 2) {
      if (state.labLv >= 1) {
        state.tutStep = 3;
        triggerTutorialStepPopup(3);
        return;
      }
      if (state.gems >= 400) {
        target = getLabStepPadPos();
        msg = "💵 400 확보! 북쪽 [🔮 몽글몽글 연구실] 건설 타일 위로 올라가세요!";
      } else if (om && om.cash > 0) {
        target = { x: om.cashX, z: om.cashZ };
        msg = `교역소 수익을 수거하세요! (💵 ${state.gems}/400)`;
      } else if (oreCount > 0) {
        target = { x: om.sellX, z: om.sellZ };
        msg = `광석을 [🪨 광석 놓는 곳]에 팔아 💵 400을 모으세요! (${state.gems}/400)`;
      } else {
        target = { x: -7.8, z: 14.2 };
        msg = `광석을 캐서 💵 400원을 모으세요! (${state.gems}/400)`;
      }
    } else if (stepNum === 3) {
      if (state.dim1 >= 10) {
        state.tutStep = 4;
        triggerTutorialStepPopup(4);
        return;
      }
      if (state.labStored[1] > 0) {
        target = { x: BUILDING_POS.energy_lab_tile.x, z: BUILDING_POS.energy_lab_tile.z };
        msg = "🔮 1차 에너지 타일 위로 걸어가 에너지를 수거하세요!";
      } else if (runtime.labInputQueue.length >= 5) {
        target = { x: BUILDING_POS.energy_lab_tile.x, z: BUILDING_POS.energy_lab_tile.z };
        msg = "연구실 즉시 연성 완료! 에너지 타일에서 수거하세요!";
      } else if (starCount > 0) {
        target = { x: BUILDING_POS.energy_lab_in.x, z: BUILDING_POS.energy_lab_in.z };
        msg = `북쪽 연구실 투입구로 별가루(${starCount}개)를 넣으세요!`;
      } else {
        target = { x: 7.8, z: 14.2 };
        msg = `남동쪽 별빛 채집지에서 별가루 5개를 캐세요! (${runtime.labInputQueue.length}/5)`;
      }
    } else if (stepNum === 4) {
      if (state.fairyCount >= 1) {
        state.tutStep = 5;
        triggerTutorialStepPopup(5);
        return;
      }
      if (state.dim1 >= 50) {
        target = { x: BUILDING_POS.fairy_shrine.x + 3.4, z: BUILDING_POS.fairy_shrine.z };
        msg = "🔮 50 달성! 북서쪽 [🏴‍☠️ 동료 소환] 타일 위로 올라가세요!";
      } else if (state.labStored[1] > 0) {
        target = { x: BUILDING_POS.energy_lab_tile.x, z: BUILDING_POS.energy_lab_tile.z };
        msg = `🔮 연구소 에너지 타일에서 1차 에너지를 수거하세요! (${state.dim1}/50)`;
      } else if (starCount > 0 || (state.resources && state.resources.stardust > 0)) {
        target = { x: BUILDING_POS.energy_lab_in.x, z: BUILDING_POS.energy_lab_in.z };
        msg = `연구실에 별가루를 넣어 🔮 50개를 모으세요! (${state.dim1}/50)`;
      } else {
        target = { x: 7.8, z: 14.2 };
        msg = `별가루를 캐서 연구실에 넣고 🔮 50개를 모으세요! (${state.dim1}/50)`;
      }
    } else if (stepNum === 5) {
      if (state.skillStage > 1 || state.skillLv >= 2) {
        state.tutStep = 6;
        triggerTutorialStepPopup(6);
        return;
      }
      if (state.dim1 >= 80) {
        target = { x: player.x, z: player.z };
        msg = "🔮 80 달성! 우측 하단 [✨ 스킬 진화]에서 1단계 [강화]로 업그레이드하세요!";
      } else if (state.labStored[1] > 0) {
        target = { x: BUILDING_POS.energy_lab_tile.x, z: BUILDING_POS.energy_lab_tile.z };
        msg = `🔮 연구소 에너지 타일에서 1차 에너지를 수거하세요! (${state.dim1}/80)`;
      } else if (starCount > 0 || (state.resources && state.resources.stardust > 0)) {
        target = { x: BUILDING_POS.energy_lab_in.x, z: BUILDING_POS.energy_lab_in.z };
        msg = `연구실에 별가루를 넣어 🔮 80개를 모으세요! (${state.dim1}/80)`;
      } else {
        target = { x: 7.8, z: 14.2 };
        msg = `별가루를 캐서 연구실에 넣고 🔮 80개를 모으세요! (${state.dim1}/80)`;
      }
    } else if (stepNum === 6) {
      if (state.goldKilnBuilt) {
        state.tutStep = 7;
        state.gems += 200;
        showToast("🎉 초보자 가이드 6단계 완료! 보너스 +💵 200 지급!");
        playTone(987, 0.16, "triangle", 0.07);
        return;
      }
      if (state.gems >= 1000) {
        target = { x: BUILDING_POS.gold_kiln.x, z: BUILDING_POS.gold_kiln.z + 3.4 };
        msg = "💵 1,000 확보! 서쪽 [🔥 금 나와라 뚝딱 가마] 건설 타일 위로 올라가세요!";
      } else if (om && om.cash > 0) {
        target = { x: om.cashX, z: om.cashZ };
        msg = `교역소 수익을 수거하세요! (💵 ${state.gems}/1,000)`;
      } else if (oreCount > 0) {
        target = { x: om.sellX, z: om.sellZ };
        msg = `광석을 팔아 💵 1,000원을 모으세요! (${state.gems}/1,000)`;
      } else {
        target = { x: -7.8, z: 14.2 };
        msg = `광석을 캐서 💵 1,000원을 모으세요! (${state.gems}/1,000)`;
      }
    }

    if (showBossWarn && !runtime.guideTargetOverride) {
      setGuideBanner("👑 BOSS", getBossSkillWarningText(bossReqStage));
    } else {
      setGuideBanner(`가이드 ${stepNum}/6`, msg);
    }

    // Point 3D Hero Guide Arrow & Pulsing Ground Ring toward target (or guide override)
    const activeTarget = runtime.guideTargetOverride || target;
    const dx = activeTarget.x - player.x;
    const dz = activeTarget.z - player.z;
    const dist = Math.hypot(dx, dz);
    if (sceneObjs.hero && sceneObjs.hero.guideArrowGroup) {
      sceneObjs.hero.guideArrowGroup.visible = dist > 1.8;
      if (dist > 0.2) {
        sceneObjs.hero.guideArrowGroup.rotation.y = Math.atan2(dx, dz) - (sceneObjs.hero.isHD2D ? 0 : player.rotY);
      }
    }
    if (runtime.tutorialRing) {
      runtime.tutorialRing.visible = dist > 1.8;
      runtime.tutorialRing.position.set(activeTarget.x, 0.08, activeTarget.z);
      const pulse = 1.0 + Math.sin(runtime.time * 5.0) * 0.14;
      runtime.tutorialRing.scale.set(pulse, pulse, 1);
    }
  }

  function updateStepPads(dt) {
    if (!window.Entities || !window.Entities.updateStepPadTexture) return;
    let activePadHint = null;
    for (const pad of runtime.stepPads) {
      if (pad.buyCooldown > 0) pad.buyCooldown = Math.max(0, pad.buyCooldown - dt);

      let lvTxt = "미건설";
      let subtitleTxt = "";
      let priceTxt = "MAX";
      let resourceLines = null;
      let lockText = "";
      let canAfford = false;
      let isMax = false;
      let onBuy = null;
      let missingTitle = "";
      let missingSrc = "";
      let neverObtainedSpec = null;

      if (pad.id === "fairy_shrine") {
        isMax = state.fairyCount >= 4;
        lvTxt = `${state.fairyCount}/4명`;
        if (isMax) {
          subtitleTxt = "동료 4명 모두 소환";
          priceTxt = "MAX";
          resourceLines = ["✨ MAX"];
        } else {
          const f = FAIRY_DEFS[state.fairyCount];
          const eMeta = ENERGY_META[f.tier];
          const curEnergy = getEnergyAmount(f.tier);
          subtitleTxt = `필요: ${eMeta.icon} ${eMeta.name}`;
          priceTxt = `${eMeta.icon} ${f.cost}`;
          resourceLines = [`${eMeta.icon} ${f.cost}`];
          canAfford = curEnergy >= f.cost;
          onBuy = () => {
            addEnergyAmount(f.tier, -f.cost);
            state.fairyCount++;
            syncFairiesCount();
            showToast(`🏴‍☠️ ${f.title} 합류 완료!`);
            playTone(880, 0.14, "triangle", 0.12);
            showFairyInfoModal(f);
            syncHUD(true);
          };
          if (!canAfford) {
            missingTitle = `동료 소환 · 필요 자원: ${eMeta.icon} ${eMeta.name} ${f.cost}개 (보유: ${curEnergy}개)`;
            missingSrc = `얻는 곳: 🔮 몽글몽글 연구실 (${f.tier === 1 ? "Lv.1~2" : "Lv.3~4"})`;
            neverObtainedSpec = getMissingProducerForEnergyTier(f.tier);
          }
        }
      } else if (pad.id === "energy_lab") {
        lvTxt = state.labLv <= 0 ? "미건설" : `Lv.${state.labLv}/5`;
        if (state.labLv >= 5) {
          isMax = true;
          subtitleTxt = "최고 레벨 달성";
          priceTxt = "MAX";
          resourceLines = ["✨ MAX"];
        } else {
          const chk = canUpgradeLab();
          const next = LAB_LEVELS[state.labLv + 1];
          const costParts = [`💵 ${next.cost.toLocaleString()}`];
          const matParts = [];
          if (next.reqGold > 0) { costParts.push(`🪙${next.reqGold}`); matParts.push(`🪙 ${next.reqGold}`); }
          if (next.reqCrystal > 0) { costParts.push(`💠${next.reqCrystal}`); matParts.push(`💠 ${next.reqCrystal}`); }
          if (next.reqStone > 0) { costParts.push(`💎${next.reqStone}`); matParts.push(`💎 ${next.reqStone}`); }
          const costStr = costParts.join(" · ");
          canAfford = chk.ok;
          subtitleTxt = `필요: ${costStr}${chk.ok ? "" : ` (${chk.reason})`}`;
          priceTxt = chk.ok ? costStr : chk.reason;
          resourceLines = matParts.length > 0
            ? [`💵 ${next.cost.toLocaleString()}`, matParts.join(" · ")]
            : [`💵 ${next.cost.toLocaleString()}`];
          if (!chk.ok && (chk.missingType === "skill" || chk.missingType === "fairy")) {
            lockText = `🔒 ${chk.reason}`;
          }
          onBuy = () => {
            const oldSpec = state.labLv > 0 ? LAB_LEVELS[state.labLv] : null;
            state.gems -= next.cost;
            if (next.reqGold > 0) consumeMultipleResources("gold", next.reqGold);
            if (next.reqCrystal > 0) consumeMultipleResources("star_crystal", next.reqCrystal);
            if (next.reqStone > 0) consumeMultipleResources("philosopher_stone", next.reqStone);

            let refundedCount = 0;
            let oldLabel = "";
            if (oldSpec && oldSpec.inputType !== next.inputType && runtime.labInputQueue.length > 0) {
              refundedCount = runtime.labInputQueue.length;
              oldLabel = (ITEM_META[oldSpec.inputType] && ITEM_META[oldSpec.inputType].label) || oldSpec.inputType;
              for (const item of runtime.labInputQueue) {
                state.resources[item] = (state.resources[item] || 0) + 1;
              }
              runtime.labInputQueue.length = 0;
              runtime.labProgress = 0;
            }

            state.labLv++;

            // Auto-convert remaining lower-tier energy 10:1 on Lv.3 and Lv.5 promotions
            let convMsg = "";
            if (state.labLv === 3) {
              const leftover1 = (state.dim1 || 0) + (state.labStored[1] || 0);
              state.dim1 = 0;
              state.labStored[1] = 0;
              const conv2 = Math.floor(leftover1 / 10);
              if (conv2 > 0) addEnergyAmount(2, conv2);
              convMsg = ` · 잔여 🔮${leftover1} → 🔴+${conv2} 자동 전환!`;
            } else if (state.labLv === 5) {
              const leftover2 = (state.dim2 || 0) + (state.labStored[2] || 0);
              state.dim2 = 0;
              state.labStored[2] = 0;
              const conv3 = Math.floor(leftover2 / 10);
              if (conv3 > 0) addEnergyAmount(3, conv3);
              convMsg = ` · 잔여 🔴${leftover2} → 🌟+${conv3} 자동 전환!`;
            }

            syncBuildingVisibility();
            triggerBuildingPopIn(runtime.buildings.energy_lab.entity.root);
            if (refundedCount > 0) {
              showToast(`🔮 연구실 Lv.${state.labLv} 완공!${convMsg} (${oldLabel} ${refundedCount}개 환불)`);
              spawnFloatingText(BUILDING_POS.energy_lab.x, 2.8, BUILDING_POS.energy_lab.z, `🔮 연구실 Lv.${state.labLv} 완공!`, "#c084fc");
            } else {
              showToast(`🔮 몽글몽글 연구실 Lv.${state.labLv} 완공!${convMsg}`);
            }
            playTone(880, 0.14, "triangle", 0.12);
            syncHUD(true);
          };
          if (!canAfford) {
            if (chk.missingType === "skill") {
              missingTitle = `연구실 Lv.${state.labLv + 1} · 필요 조건: ✨ 스킬 ${chk.reqSkillStage}단계 [${chk.reqSkillName}] ${getSkillLevelLabel(chk.reqSkillLv)}`;
              missingSrc = "하단 [✨ 스킬 진화] 메뉴에서 해당 스킬을 강화한 뒤 연구실을 업그레이드하세요!";
            } else if (chk.missingType === "gold") {
              missingTitle = `연구실 Lv.${state.labLv + 1} · 필요 재료: 🪙 금 ${next.reqGold}개 (보유: ${getTotalItemCount("gold")}개)`;
              missingSrc = RESOURCE_SOURCES.gold;
              if (!hasObtained("gold") || !state.goldKilnBuilt) {
                neverObtainedSpec = getMissingProducerForItem("gold");
              }
            } else if (chk.missingType === "star_crystal") {
              missingTitle = `연구실 Lv.${state.labLv + 1} · 필요 재료: 💠 별빛 결정 ${next.reqCrystal}개 (보유: ${getTotalItemCount("star_crystal")}개)`;
              missingSrc = RESOURCE_SOURCES.star_crystal;
              if (!hasObtained("star_crystal") || !state.starWorkshopBuilt) {
                neverObtainedSpec = getMissingProducerForItem("star_crystal");
              }
            } else if (chk.missingType === "philosopher_stone") {
              missingTitle = `연구실 Lv.${state.labLv + 1} · 필요 재료: 💎 현자의 돌 ${next.reqStone}개 (보유: ${getTotalItemCount("philosopher_stone")}개)`;
              missingSrc = RESOURCE_SOURCES.philosopher_stone;
              if (!hasObtained("philosopher_stone") || !state.mixerBuilt) {
                neverObtainedSpec = getMissingProducerForItem("philosopher_stone");
              }
            } else {
              missingTitle = `연구실 Lv.${state.labLv + 1} · 필요 자원: 💵 캐시 ${next.cost.toLocaleString()} (보유: 💵 ${state.gems.toLocaleString()})`;
              missingSrc = "얻는 곳: 원석 교역소(광석·금·현자의 돌 판매) 또는 몬스터 처치";
              if (!hasObtained("ore") && !state.tutSoldOre) {
                neverObtainedSpec = {
                  guidePos: { x: -7.8, z: 14.2 },
                  guideLabel: "⛏️ 남서쪽 광석 채집장",
                  title: `💵 캐시 ${next.cost.toLocaleString()}원이 필요합니다!`,
                  desc: "아직 광석을 캐서 판매한 적이 없습니다. 남서쪽 [⛏️ 광석 채집장]에서 광석을 캐서 [🏛️ 원석 교역소]에 팔아 캐시를 얻으세요!",
                };
              }
            }
          }
        }
      } else if (pad.id === "gold_kiln") {
        isMax = state.goldKilnBuilt;
        lvTxt = isMax ? "가동 중" : "미건설";
        subtitleTxt = "필요: 💵 1,000 · 광석20→금1";
        priceTxt = isMax ? "완공" : "💵 1,000";
        resourceLines = isMax ? ["완공"] : ["💵 1,000"];
        canAfford = !isMax && state.gems >= 1000;
        onBuy = () => {
          state.gems -= 1000;
          state.goldKilnBuilt = true;
          syncBuildingVisibility();
          triggerBuildingPopIn(runtime.buildings.gold_kiln.entity.root);
          showToast("🔥 금 나와라 뚝딱 가마 완공!");
          playTone(880, 0.14, "triangle", 0.12);
          syncHUD(true);
        };
        if (!isMax && !canAfford) {
          missingTitle = `금 나와라 뚝딱 가마 · 필요 자원: 💵 캐시 1,000 (보유: 💵 ${state.gems.toLocaleString()})`;
          missingSrc = "얻는 곳: 원석 교역소(광석) · 몬스터 처치";
          if (!hasObtained("ore") && !state.tutSoldOre) {
            neverObtainedSpec = {
              guidePos: { x: -7.8, z: 14.2 },
              guideLabel: "⛏️ 남서쪽 광석 채집장",
              title: "💵 캐시 1,000원이 필요합니다!",
              desc: "아직 광석을 캐서 판매한 적이 없습니다. 남서쪽 [⛏️ 광석 채집장]에서 광석을 캐서 [🏛️ 원석 교역소]에 팔아 캐시를 얻으세요!",
            };
          }
        }
      } else if (pad.id === "star_crystal_workshop") {
        isMax = state.starWorkshopBuilt;
        lvTxt = isMax ? "가동 중" : "미건설";
        subtitleTxt = "필요: 💵 2,000 · 별가루10→결정1";
        priceTxt = isMax ? "완공" : "💵 2,000";
        resourceLines = isMax ? ["완공"] : ["💵 2,000"];
        canAfford = !isMax && state.gems >= 2000;
        onBuy = () => {
          state.gems -= 2000;
          state.starWorkshopBuilt = true;
          syncBuildingVisibility();
          triggerBuildingPopIn(runtime.buildings.star_crystal_workshop.entity.root);
          showToast("✨ 별가루 뭉치기 공방 완공!");
          playTone(880, 0.14, "triangle", 0.12);
          syncHUD(true);
        };
        if (!isMax && !canAfford) {
          missingTitle = `별가루 뭉치기 공방 · 필요 자원: 💵 캐시 2,000 (보유: 💵 ${state.gems.toLocaleString()})`;
          missingSrc = "얻는 곳: 원석 교역소(광석·금 판매) · 몬스터 처치";
          if (!hasObtained("ore") && !state.tutSoldOre) {
            neverObtainedSpec = {
              guidePos: { x: -7.8, z: 14.2 },
              guideLabel: "⛏️ 남서쪽 광석 채집장",
              title: "💵 캐시 2,000원이 필요합니다!",
              desc: "아직 광석을 캐서 판매한 적이 없습니다. 남서쪽 [⛏️ 광석 채집장]에서 광석을 캐서 [🏛️ 원석 교역소]에 팔아 캐시를 얻으세요!",
            };
          }
        }
      } else if (pad.id === "star_gold_mixer") {
        isMax = state.mixerBuilt;
        lvTxt = isMax ? "가동 중" : "미건설";
        subtitleTxt = "필요: 💵 10,000 · 금10+결정20→현자의돌";
        priceTxt = isMax ? "완공" : "💵 10,000";
        resourceLines = isMax ? ["완공"] : ["💵 10,000"];
        canAfford = !isMax && state.gems >= 10000;
        onBuy = () => {
          state.gems -= 10000;
          state.mixerBuilt = true;
          syncBuildingVisibility();
          triggerBuildingPopIn(runtime.buildings.star_gold_mixer.entity.root);
          showToast("⭐ 우주최강 금별 믹서기 완공!");
          playTone(880, 0.14, "triangle", 0.12);
          syncHUD(true);
        };
        if (!isMax && !canAfford) {
          missingTitle = `우주최강 금별 믹서기 · 필요 자원: 💵 캐시 10,000 (보유: 💵 ${state.gems.toLocaleString()})`;
          missingSrc = "얻는 곳: 원석 교역소(금 300💵 · 광석 10💵 판매) · 몬스터 처치";
          if (!hasObtained("gold") && !state.goldKilnBuilt) {
            neverObtainedSpec = {
              guidePos: { x: BUILDING_POS.gold_kiln.x, z: BUILDING_POS.gold_kiln.z + 3.4 },
              guideLabel: "🔥 금 나와라 뚝딱 가마 건설 타일",
              title: "💵 캐시 10,000원이 필요합니다!",
              desc: "큰 자금을 모으려면 먼저 서쪽 [🔥 금 나와라 뚝딱 가마]를 지어 광석을 금(300💵)으로 가공·판매하세요!",
            };
          }
        }
      }

      // Hide production pads once built (keep energy_lab pad visible until Lv.5 MAX)
      pad.entity.root.visible = !isMax;

      const onPad = pad.entity.root.visible && Math.abs(player.x - pad.x) < 1.65 && Math.abs(player.z - pad.z) < 1.35;
      if (onPad && !isMax && canAfford && onBuy && pad.buyCooldown <= 0) {
        pad.progress = Math.min(1, pad.progress + dt / 0.45);
        if (pad.progress >= 1) {
          pad.progress = 0;
          pad.buyCooldown = 0.65;
          onBuy();
          saveGame(false);
        }
      } else {
        pad.progress = Math.max(0, pad.progress - dt * 2.5);
        if (onPad && !isMax && !canAfford) {
          activePadHint = {
            ico: pad.icon,
            title: missingTitle || `${pad.title} · 필요 자원: ${priceTxt}`,
            src: missingSrc || subtitleTxt,
          };
          if (!pad.wasOnPad) {
            if (neverObtainedSpec) {
              showReqBuildingModal(neverObtainedSpec);
            } else {
              showToast(`⚠️ ${missingTitle || `${pad.title}: ${priceTxt} 필요`}`);
            }
          }
        }
      }
      pad.wasOnPad = onPad;

      window.Entities.updateStepPadTexture(pad.entity, {
        title: pad.title,
        subtitle: subtitleTxt,
        resourceLines,
        lockText,
        icon: pad.icon,
        accentHex: pad.accent,
        levelText: lvTxt,
        price: priceTxt,
        canAfford,
        isMax,
        isStepped: onPad,
        paidRatio: pad.progress,
      });
    }

    if (activePadHint) {
      syncHintPopup(true, activePadHint.ico, activePadHint.title, activePadHint.src);
    } else if (!runtime.hasActiveTileHint && runtime.missingResTimer <= 0) {
      syncHintPopup(false);
    }
  }

  function isGamePaused() {
    if (runtime.shopOpen) return true;
    if (typeof document === "undefined") return false;
    if (document.getElementById("settings-popover")?.classList.contains("open")) return true;
    if (document.getElementById("opening-modal")?.classList.contains("open")) return true;
    if (document.getElementById("reset-modal")?.classList.contains("open")) return true;
    if (document.getElementById("gameover-modal")?.classList.contains("open")) return true;
    if (document.getElementById("req-building-modal")?.classList.contains("open")) return true;
    if (document.getElementById("fairy-info-modal")?.classList.contains("open")) return true;
    if (document.getElementById("sell-modal")?.classList.contains("open")) return true;
    return false;
  }

  function clearInputs() {
    input.keys.clear();
    input.joyActive = false;
    input.joyX = 0;
    input.joyY = 0;
    player.vx = 0;
    player.vz = 0;
    const joyStick = document.getElementById("joystick-stick");
    if (joyStick) joyStick.style.transform = "translate(0px, 0px)";
  }

  function step(dt) {
    if (runtime.gameOver || isGamePaused()) {
      clearInputs();
      return;
    }
    runtime.time += dt;
    if (runtime.toastTimer > 0) {
      runtime.toastTimer -= dt;
      if (runtime.toastTimer <= 0) document.getElementById("toast-banner")?.classList.remove("show");
    }
    if (runtime.missingResCd > 0) runtime.missingResCd -= dt;
    if (runtime.missingResTimer > 0) {
      runtime.missingResTimer -= dt;
      if (runtime.missingResTimer <= 0 && !runtime.hasActiveTileHint) syncHintPopup(false);
    }
    updatePlayer(dt);
    updateHarvestAndLogistics(dt);
    updateStepPads(dt);
    updateFairies(dt);
    updateCombatAndStages(dt);
    updateVfx(dt);
    if (window.SkillVFX) window.SkillVFX.update(dt);
    updateTutorial(dt);
    if (window.Engine) {
      window.Engine.update({ x: player.x, z: player.z }, { x: player.vx, z: player.vz }, dt);
    }
    syncHUD(false);
    runtime.autoSaveTimer += dt;
    if (runtime.autoSaveTimer >= 5.0) {
      runtime.autoSaveTimer = 0;
      saveGame(false);
    }
  }

  function loop(ts) {
    if (!_lastRafTs) _lastRafTs = ts;
    const dt = Math.min(0.05, Math.max(0.001, (ts - _lastRafTs) / 1000));
    _lastRafTs = ts;
    step(dt);
    if (window.Engine) window.Engine.render();
    _rafId = requestAnimationFrame(loop);
  }

  function updateLoadingUI(loaded, total, pct) {
    if (typeof document === "undefined") return;
    const fill = document.getElementById("loading-bar-fill");
    const pctEl = document.getElementById("loading-pct");
    const statusEl = document.getElementById("loading-status");
    if (fill) fill.style.width = `${pct}%`;
    if (pctEl) pctEl.textContent = `${pct}%`;
    if (statusEl) {
      statusEl.textContent = total > 0 ? `에셋 디코딩 중 (${loaded}/${total})` : "준비 완료";
    }
  }

  async function init() {
    if (_initialized) return;
    _initialized = true;
    loadGame();

    if (typeof window !== "undefined" && window.AssetPreloader && typeof window.AssetPreloader.preloadAll === "function") {
      try {
        await window.AssetPreloader.preloadAll(updateLoadingUI);
      } catch (e) {
        console.warn("Asset preloading fallback:", e);
      }
    }

    const container = document.getElementById("webgl-container");
    if (window.Engine) window.Engine.init(container);
    if (window.SkillVFX) window.SkillVFX.init();
    if (window.RenderPools && window.Engine) {
      window.RenderPools.init(window.Engine.vfxGroup, window.Engine.unitGroup);
    }

    buildWorld();
    if (!runtime.stageSnapshot || !runtime.stageSnapshot.state || runtime.stageSnapshot.state.stage !== state.stage) {
      captureStageSnapshot();
    }
    bindDOM();
    if (window.ClassicalBGM) {
      window.ClassicalBGM.setMuted(Boolean(state.muted));
      window.ClassicalBGM.setMode(runtime.stageActive ? "battle" : "peace");
    }

    const sigOpt = _domAbortController ? { signal: _domAbortController.signal } : undefined;
    window.addEventListener("resize", () => window.Engine && window.Engine.resize(), sigOpt);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") saveGame(false);
      else if (document.visibilityState === "visible") _lastRafTs = 0;
    }, sigOpt);
    window.addEventListener("beforeunload", () => {
      saveGame(false);
    }, sigOpt);
    window.addEventListener("pagehide", () => {
      saveGame(false);
      if (_rafId) { cancelAnimationFrame(_rafId); _rafId = null; }
      if (_domAbortController) _domAbortController.abort();
      if (window.RenderPools) window.RenderPools.disposeAll();
      if (window.AssetPreloader) window.AssetPreloader.disposeAll();
      if (window.Engine && window.Engine.dispose) window.Engine.dispose();
    }, sigOpt);

    syncHUD(true);
    const loadingOverlay = document.getElementById("asset-loading-overlay");
    if (loadingOverlay) loadingOverlay.classList.add("hidden");
    _rafId = requestAnimationFrame(loop);
  }

  if (typeof document !== "undefined") {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
    else init();
  }
})();

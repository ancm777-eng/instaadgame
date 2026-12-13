// =============================================================================
// src/config.js - Balance, Layout & Asset Mapping Constants (Pure Data)
// =============================================================================
(function (root) {
  "use strict";

  const AlchemyConfig = {
    SAVE_KEY: "fairy_alchemy_arcade_idle_v1",

    WORLD_BOUNDS: {
      minX: -14,
      maxX: 14,
      minZ: -11,
      maxZ: 11,
    },

    PLAYER: {
      baseSpeed: 6.4,
      upgradedSpeed: 8.6,
      baseCapacity: 5,
      upgradedCapacity: 10,
      attackRange: 2.7,
      attackCooldown: 0.52,
      attackDamage: 34,
      pickupRadius: 2.0,
      transferInterval: 0.16,
      spawn: { x: -0.5, z: 0.2 },
    },

    SLIMES: [
      {
        id: "slime_1",
        kind: "normal",
        spriteId: "slime_normal",
        x: -8.6,
        z: -3.0,
        maxHp: 100,
        dropCount: 2,
        respawnSec: 4.5,
        worldScale: 1.55,
      },
      {
        id: "slime_2",
        kind: "normal",
        spriteId: "slime_normal",
        x: -9.8,
        z: 1.6,
        maxHp: 100,
        dropCount: 2,
        respawnSec: 4.5,
        worldScale: 1.55,
      },
      {
        id: "slime_3",
        kind: "king",
        spriteId: "slime_king",
        x: -7.2,
        z: 4.6,
        maxHp: 180,
        dropCount: 4,
        respawnSec: 7.5,
        worldScale: 2.35,
      },
    ],

    CAULDRONS: [
      {
        id: "cauldron_1",
        label: "연금 가마솥 #1",
        initiallyUnlocked: true,
        unlockKey: null,
        pos: { x: -0.4, z: -3.2 },
        inputPos: { x: -2.6, z: -3.2 },
        outputPos: { x: 1.9, z: -3.2 },
        zoneRadius: 1.65,
        cookDuration: 1.5,
        maxInput: 8,
        maxOutput: 10,
        collisionRadius: 1.05,
      },
      {
        id: "cauldron_2",
        label: "제2 연금 가마솥",
        initiallyUnlocked: false,
        unlockKey: "cauldron2",
        pos: { x: -0.4, z: 3.5 },
        inputPos: { x: -2.6, z: 3.5 },
        outputPos: { x: 1.9, z: 3.5 },
        zoneRadius: 1.65,
        cookDuration: 1.5,
        maxInput: 8,
        maxOutput: 10,
        collisionRadius: 1.05,
      },
    ],

    STALL: {
      pos: { x: 7.4, z: -0.6 },
      depositPos: { x: 5.0, z: -0.6 },
      depositRadius: 1.75,
      maxDisplay: 12,
      sellPrice: 15,
      serveDuration: 0.7,
      collisionRadius: 1.15,
    },

    CASH_ZONE: {
      pedestalPos: { x: 7.6, z: 2.8 },
      pickupPos: { x: 5.4, z: 2.8 },
      pickupRadius: 2.1,
      collisionRadius: 0.72,
    },

    CUSTOMERS: {
      maxCount: 4,
      speed: 3.8,
      spawnPos: { x: 11.4, z: -7.2 },
      exitPos: { x: 11.4, z: -7.6 },
      queueSlots: [
        { x: 9.3, z: -0.6 },
        { x: 10.4, z: -2.0 },
        { x: 11.0, z: -3.5 },
        { x: 11.3, z: -5.0 },
      ],
      spawnInterval: 2.4,
    },

    UNLOCKS: {
      worker: {
        key: "worker",
        cost: 50,
        pos: { x: 3.2, z: -6.8 },
        radius: 1.55,
        title: "요정 일꾼 고용",
        sub: "포션 자동 운반",
        iconId: "fairy_worker",
      },
      upgrade: {
        key: "upgrade",
        cost: 100,
        pos: { x: -4.4, z: -6.8 },
        radius: 1.55,
        title: "가방·이속 강화",
        sub: "적재 10 · 이속↑",
        iconId: "crystal_icon",
      },
      cauldron2: {
        key: "cauldron2",
        cost: 150,
        pos: { x: -0.4, z: 3.5 },
        radius: 1.75,
        title: "제2 가마솥 증설",
        sub: "생산 속도 2배",
        iconId: "cauldron_station",
      },
    },

    WORKER: {
      speed: 5.5,
      capacity: 4,
      homePos: { x: 3.4, z: -4.8 },
      transferInterval: 0.22,
    },

    UNLOCK_DRAIN_PER_SEC: 55,

    ITEM_SPRITES: {
      raw: "brick_jelly",
      cooked: "brick_potion",
      cash: "hex_mana_gem",
    },
  };

  root.AlchemyConfig = AlchemyConfig;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = AlchemyConfig;
  }
})(typeof window !== "undefined" ? window : globalThis);

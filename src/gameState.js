// =============================================================================
// src/gameState.js - Pure Simulation, Economy, AI & Save State (Zero Three.js)
// =============================================================================
(function (root) {
  "use strict";

  const CONFIG =
    root.AlchemyConfig ||
    (typeof require === "function" ? require("./config.js") : null);

  if (!CONFIG) {
    throw new Error("AlchemyConfig must be loaded before AlchemyGameState");
  }

  function dist2D(ax, az, bx, bz) {
    return Math.hypot(ax - bx, az - bz);
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function moveTowards(entity, tx, tz, speed, dt) {
    const dx = tx - entity.x;
    const dz = tz - entity.z;
    const d = Math.hypot(dx, dz);
    if (d < 1e-4) return true;
    if (Math.abs(dx) > 0.02) {
      entity.facingX = dx >= 0 ? 1 : -1;
    }
    const step = speed * dt;
    if (step >= d) {
      entity.x = tx;
      entity.z = tz;
      return true;
    }
    entity.x += (dx / d) * step;
    entity.z += (dz / d) * step;
    return false;
  }

  function getCashPileSlotCoords(slotIdx) {
    const base = CONFIG.CASH_ZONE.pickupPos;
    const col = slotIdx % 3;
    const row = Math.floor(slotIdx / 3) % 2;
    return {
      x: base.x + (col - 1) * 0.52 + 0.55,
      z: base.z + (row - 0.5) * 0.52,
    };
  }

  function createGameState(options = {}) {
    const storage =
      options.storage !== undefined
        ? options.storage
        : typeof localStorage !== "undefined"
        ? localStorage
        : null;

    let nextEntityId = 1;
    let _drainFrac = 0;

    const state = {
      cash: 0,
      totalEarned: 0,
      totalSold: 0,
      elapsed: 0,
      player: {
        x: CONFIG.PLAYER.spawn.x,
        z: CONFIG.PLAYER.spawn.z,
        vx: 0,
        vz: 0,
        facingX: 1,
        moving: false,
        stack: [], // array of "raw" | "cooked"
        attackCooldown: 0,
        attackAnimTimer: 0,
        transferTimer: 0,
        maxFlashTimer: 0,
        maxNotifyCooldown: 0,
      },
      slimes: [],
      groundItems: [],
      cauldrons: [],
      stall: {
        displayCount: 0,
        serveTimer: 0,
      },
      cashPiles: [],
      customers: [],
      customerSpawnTimer: 0.6,
      worker: {
        active: false,
        state: "idle",
        targetCauldronId: null,
        x: CONFIG.WORKER.homePos.x,
        z: CONFIG.WORKER.homePos.z,
        facingX: -1,
        stack: [],
        transferTimer: 0,
      },
      unlocks: {},
      events: [],
    };

    function emit(type, payload) {
      state.events.push(Object.assign({ type }, payload || {}));
    }

    function initFreshState() {
      _drainFrac = 0;
      nextEntityId = 1;
      state.cash = 0;
      state.totalEarned = 0;
      state.totalSold = 0;
      state.elapsed = 0;

      state.player.x = CONFIG.PLAYER.spawn.x;
      state.player.z = CONFIG.PLAYER.spawn.z;
      state.player.vx = 0;
      state.player.vz = 0;
      state.player.facingX = 1;
      state.player.moving = false;
      state.player.stack = [];
      state.player.attackCooldown = 0;
      state.player.attackAnimTimer = 0;
      state.player.transferTimer = 0;
      state.player.maxFlashTimer = 0;
      state.player.maxNotifyCooldown = 0;

      state.slimes = CONFIG.SLIMES.map((cfg) => ({
        id: cfg.id,
        kind: cfg.kind,
        spriteId: cfg.spriteId,
        x: cfg.x,
        z: cfg.z,
        homeX: cfg.x,
        homeZ: cfg.z,
        hp: cfg.maxHp,
        maxHp: cfg.maxHp,
        dropCount: cfg.dropCount,
        respawnSec: cfg.respawnSec,
        worldScale: cfg.worldScale,
        alive: true,
        respawnTimer: 0,
        hitFlashTimer: 0,
        facingX: 1,
      }));

      state.groundItems = [];
      state.cauldrons = CONFIG.CAULDRONS.map((cfg) => ({
        id: cfg.id,
        unlocked: Boolean(cfg.initiallyUnlocked),
        inputCount: 0,
        outputCount: 0,
        progress: 0,
        cooking: false,
      }));

      state.stall.displayCount = 0;
      state.stall.serveTimer = 0;
      state.cashPiles = [];
      state.customers = [];
      state.customerSpawnTimer = 0.5;

      state.worker.active = false;
      state.worker.state = "idle";
      state.worker.targetCauldronId = null;
      state.worker.x = CONFIG.WORKER.homePos.x;
      state.worker.z = CONFIG.WORKER.homePos.z;
      state.worker.facingX = -1;
      state.worker.stack = [];
      state.worker.transferTimer = 0;

      state.unlocks = {};
      Object.keys(CONFIG.UNLOCKS).forEach((key) => {
        const u = CONFIG.UNLOCKS[key];
        state.unlocks[key] = {
          key: u.key,
          unlocked: false,
          paid: 0,
          cost: u.cost,
        };
      });
      state.events = [];
    }

    initFreshState();

    function getStackCapacity() {
      return state.unlocks.upgrade && state.unlocks.upgrade.unlocked
        ? CONFIG.PLAYER.upgradedCapacity
        : CONFIG.PLAYER.baseCapacity;
    }

    function getPlayerSpeed() {
      return state.unlocks.upgrade && state.unlocks.upgrade.unlocked
        ? CONFIG.PLAYER.upgradedSpeed
        : CONFIG.PLAYER.baseSpeed;
    }

    function countStackType(stack, itemType) {
      let c = 0;
      for (let i = 0; i < stack.length; i++) {
        if (stack[i] === itemType) c++;
      }
      return c;
    }

    function popLastOfType(stack, itemType) {
      for (let i = stack.length - 1; i >= 0; i--) {
        if (stack[i] === itemType) {
          stack.splice(i, 1);
          return true;
        }
      }
      return false;
    }

    function resolveObstacles(entity, radius) {
      const obstacles = [];
      for (let i = 0; i < CONFIG.CAULDRONS.length; i++) {
        const cCfg = CONFIG.CAULDRONS[i];
        const cState = state.cauldrons[i];
        if (cState && cState.unlocked) {
          obstacles.push({
            x: cCfg.pos.x,
            z: cCfg.pos.z,
            r: cCfg.collisionRadius + radius,
          });
        }
      }
      obstacles.push({
        x: CONFIG.STALL.pos.x,
        z: CONFIG.STALL.pos.z,
        r: CONFIG.STALL.collisionRadius + radius,
      });
      obstacles.push({
        x: CONFIG.CASH_ZONE.pedestalPos.x,
        z: CONFIG.CASH_ZONE.pedestalPos.z,
        r: CONFIG.CASH_ZONE.collisionRadius + radius,
      });

      for (let i = 0; i < obstacles.length; i++) {
        const ob = obstacles[i];
        const dx = entity.x - ob.x;
        const dz = entity.z - ob.z;
        const d = Math.hypot(dx, dz);
        if (d < ob.r) {
          if (d < 1e-4) {
            entity.z = ob.z + ob.r;
          } else {
            entity.x = ob.x + (dx / d) * ob.r;
            entity.z = ob.z + (dz / d) * ob.r;
          }
        }
      }

      entity.x = clamp(
        entity.x,
        CONFIG.WORLD_BOUNDS.minX + 0.6,
        CONFIG.WORLD_BOUNDS.maxX - 0.6
      );
      entity.z = clamp(
        entity.z,
        CONFIG.WORLD_BOUNDS.minZ + 0.6,
        CONFIG.WORLD_BOUNDS.maxZ - 0.6
      );
    }

    function updatePlayerMovement(dt, input) {
      const ix = input && typeof input.x === "number" ? input.x : 0;
      const iz = input && typeof input.z === "number" ? input.z : 0;
      const mag = Math.hypot(ix, iz);
      const p = state.player;
      const speed = getPlayerSpeed();

      if (mag > 0.05) {
        const norm = mag > 1 ? 1 / mag : 1;
        const dx = ix * norm;
        const dz = iz * norm;
        p.vx = dx * speed;
        p.vz = dz * speed;
        p.x += p.vx * dt;
        p.z += p.vz * dt;
        p.moving = true;
        if (Math.abs(dx) > 0.08) {
          p.facingX = dx >= 0 ? 1 : -1;
        }
      } else {
        p.vx = 0;
        p.vz = 0;
        p.moving = false;
      }

      resolveObstacles(p, 0.45);
    }

    function updateSlimesAndAutoHunt(dt) {
      const p = state.player;
      p.attackCooldown = Math.max(0, p.attackCooldown - dt);
      p.attackAnimTimer = Math.max(0, p.attackAnimTimer - dt);

      let nearest = null;
      let nearestDist = CONFIG.PLAYER.attackRange;

      for (let i = 0; i < state.slimes.length; i++) {
        const s = state.slimes[i];
        s.hitFlashTimer = Math.max(0, s.hitFlashTimer - dt);
        if (!s.alive) {
          s.respawnTimer -= dt;
          if (s.respawnTimer <= 0) {
            s.alive = true;
            s.hp = s.maxHp;
            s.respawnTimer = 0;
            s.x = s.homeX;
            s.z = s.homeZ;
          }
          continue;
        }
        const d = dist2D(p.x, p.z, s.x, s.z);
        if (d <= nearestDist) {
          nearestDist = d;
          nearest = s;
        }
      }

      if (nearest && p.attackCooldown <= 0) {
        if (Math.abs(nearest.x - p.x) > 0.05) {
          p.facingX = nearest.x >= p.x ? 1 : -1;
        }
        p.attackCooldown = CONFIG.PLAYER.attackCooldown;
        p.attackAnimTimer = 0.28;
        nearest.hp = Math.max(0, nearest.hp - CONFIG.PLAYER.attackDamage);
        nearest.hitFlashTimer = 0.16;

        emit("attack", {
          x: p.x,
          z: p.z,
          targetX: nearest.x,
          targetZ: nearest.z,
          facingX: p.facingX,
        });
        emit("slime_hit", {
          slimeId: nearest.id,
          x: nearest.x,
          z: nearest.z,
          damage: CONFIG.PLAYER.attackDamage,
          hp: nearest.hp,
          maxHp: nearest.maxHp,
        });

        if (nearest.hp <= 0) {
          nearest.alive = false;
          nearest.respawnTimer = nearest.respawnSec;
          for (let k = 0; k < nearest.dropCount; k++) {
            const angle = (k / nearest.dropCount) * Math.PI * 2 + state.elapsed;
            const radius = 0.75 + (k % 2) * 0.35;
            const dropX = clamp(
              nearest.x + Math.cos(angle) * radius,
              CONFIG.WORLD_BOUNDS.minX + 0.8,
              CONFIG.WORLD_BOUNDS.maxX - 0.8
            );
            const dropZ = clamp(
              nearest.z + Math.sin(angle) * radius,
              CONFIG.WORLD_BOUNDS.minZ + 0.8,
              CONFIG.WORLD_BOUNDS.maxZ - 0.8
            );
            state.groundItems.push({
              id: nextEntityId++,
              type: "raw",
              x: dropX,
              z: dropZ,
              startX: nearest.x,
              startZ: nearest.z,
              spawnAge: 0,
            });
          }
          emit("slime_die", {
            slimeId: nearest.id,
            x: nearest.x,
            z: nearest.z,
            dropCount: nearest.dropCount,
          });
        }
      }
    }

    function updateGroundPickups(dt) {
      const p = state.player;
      const cap = getStackCapacity();
      p.maxFlashTimer = Math.max(0, p.maxFlashTimer - dt);
      p.maxNotifyCooldown = Math.max(0, p.maxNotifyCooldown - dt);

      for (let i = state.groundItems.length - 1; i >= 0; i--) {
        const item = state.groundItems[i];
        item.spawnAge += dt;
        if (item.spawnAge < 0.22) continue;

        const d = dist2D(p.x, p.z, item.x, item.z);
        if (d <= CONFIG.PLAYER.pickupRadius) {
          if (p.stack.length < cap) {
            p.stack.push(item.type);
            state.groundItems.splice(i, 1);
            emit("pickup_item", {
              itemType: item.type,
              spriteId: CONFIG.ITEM_SPRITES[item.type],
              fromX: item.x,
              fromZ: item.z,
              toX: p.x,
              toZ: p.z,
            });
          } else {
            p.maxFlashTimer = 0.35;
            if (p.maxNotifyCooldown <= 0) {
              p.maxNotifyCooldown = 1.2;
              emit("stack_max", { x: p.x, z: p.z });
            }
          }
        }
      }
    }

    function updateCauldronsAndTransfers(dt) {
      const p = state.player;
      const cap = getStackCapacity();
      p.transferTimer = Math.max(0, p.transferTimer - dt);

      // 1) Process active cauldrons
      for (let i = 0; i < state.cauldrons.length; i++) {
        const c = state.cauldrons[i];
        const cfg = CONFIG.CAULDRONS[i];
        if (!c.unlocked) {
          c.cooking = false;
          continue;
        }
        if (c.inputCount > 0 && c.outputCount < cfg.maxOutput) {
          c.cooking = true;
          c.progress += dt / cfg.cookDuration;
          if (c.progress >= 1) {
            c.progress -= 1;
            c.inputCount--;
            c.outputCount++;
            emit("cook_complete", {
              cauldronId: c.id,
              x: cfg.pos.x,
              z: cfg.pos.z,
              outputX: cfg.outputPos.x,
              outputZ: cfg.outputPos.z,
            });
          }
        } else {
          c.cooking = false;
          c.progress = 0;
        }
      }

      if (p.transferTimer > 0) return;

      // 2) Player deposits raw jelly into unlocked cauldron input zones
      for (let i = 0; i < state.cauldrons.length; i++) {
        const c = state.cauldrons[i];
        const cfg = CONFIG.CAULDRONS[i];
        if (!c.unlocked) continue;
        if (dist2D(p.x, p.z, cfg.inputPos.x, cfg.inputPos.z) <= cfg.zoneRadius) {
          if (c.inputCount < cfg.maxInput && popLastOfType(p.stack, "raw")) {
            c.inputCount++;
            p.transferTimer = CONFIG.PLAYER.transferInterval;
            emit("transfer_arc", {
              itemType: "raw",
              spriteId: CONFIG.ITEM_SPRITES.raw,
              fromX: p.x,
              fromZ: p.z,
              toX: cfg.pos.x,
              toZ: cfg.pos.z,
            });
            return;
          }
        }
      }

      // 3) Player picks up cooked potions from unlocked cauldron output zones
      for (let i = 0; i < state.cauldrons.length; i++) {
        const c = state.cauldrons[i];
        const cfg = CONFIG.CAULDRONS[i];
        if (!c.unlocked) continue;
        if (dist2D(p.x, p.z, cfg.outputPos.x, cfg.outputPos.z) <= cfg.zoneRadius) {
          if (c.outputCount > 0) {
            if (p.stack.length < cap) {
              c.outputCount--;
              p.stack.push("cooked");
              p.transferTimer = CONFIG.PLAYER.transferInterval;
              emit("transfer_arc", {
                itemType: "cooked",
                spriteId: CONFIG.ITEM_SPRITES.cooked,
                fromX: cfg.outputPos.x,
                fromZ: cfg.outputPos.z,
                toX: p.x,
                toZ: p.z,
              });
              return;
            } else {
              p.maxFlashTimer = 0.35;
              if (p.maxNotifyCooldown <= 0) {
                p.maxNotifyCooldown = 1.2;
                emit("stack_max", { x: p.x, z: p.z });
              }
            }
          }
        }
      }

      // 4) Player deposits cooked potions at Sales Stall
      if (
        dist2D(p.x, p.z, CONFIG.STALL.depositPos.x, CONFIG.STALL.depositPos.z) <=
        CONFIG.STALL.depositRadius
      ) {
        if (
          state.stall.displayCount < CONFIG.STALL.maxDisplay &&
          popLastOfType(p.stack, "cooked")
        ) {
          state.stall.displayCount++;
          p.transferTimer = CONFIG.PLAYER.transferInterval;
          emit("transfer_arc", {
            itemType: "cooked",
            spriteId: CONFIG.ITEM_SPRITES.cooked,
            fromX: p.x,
            fromZ: p.z,
            toX: CONFIG.STALL.pos.x,
            toZ: CONFIG.STALL.pos.z,
          });
        }
      }
    }

    function updateCustomersAndSales(dt) {
      const custCfg = CONFIG.CUSTOMERS;
      const slots = custCfg.queueSlots;

      // Spawn customers up to queue capacity
      const activeQueued = state.customers.filter((c) => c.state !== "leaving");
      state.customerSpawnTimer -= dt;
      if (activeQueued.length < custCfg.maxCount && state.customerSpawnTimer <= 0) {
        const occupied = new Set(activeQueued.map((c) => c.queueIdx));
        let openIdx = -1;
        for (let i = 0; i < slots.length; i++) {
          if (!occupied.has(i)) {
            openIdx = i;
            break;
          }
        }
        if (openIdx !== -1) {
          const variant = ((nextEntityId - 1) % 4) + 1;
          state.customers.push({
            id: nextEntityId++,
            variant,
            state: "to_queue",
            queueIdx: openIdx,
            x: custCfg.spawnPos.x,
            z: custCfg.spawnPos.z,
            facingX: -1,
          });
          state.customerSpawnTimer = custCfg.spawnInterval;
        }
      }

      // Move customers & serve slot 0
      let frontServed = false;
      for (let i = state.customers.length - 1; i >= 0; i--) {
        const c = state.customers[i];
        if (c.state === "leaving") {
          const done = moveTowards(
            c,
            custCfg.exitPos.x,
            custCfg.exitPos.z,
            custCfg.speed,
            dt
          );
          if (done) {
            state.customers.splice(i, 1);
          }
          continue;
        }

        const slot = slots[c.queueIdx] || slots[slots.length - 1];
        const arrived = moveTowards(c, slot.x, slot.z, custCfg.speed, dt);
        if (arrived) {
          c.state = "waiting";
          c.facingX = -1;
        } else {
          c.state = "to_queue";
        }

        if (c.queueIdx === 0 && c.state === "waiting") {
          if (state.stall.displayCount > 0) {
            state.stall.serveTimer += dt;
            if (state.stall.serveTimer >= CONFIG.STALL.serveDuration) {
              state.stall.serveTimer = 0;
              state.stall.displayCount--;
              state.totalSold++;
              c.state = "leaving";
              frontServed = true;

              const slotIdx = state.cashPiles.length;
              const pileCoords = getCashPileSlotCoords(slotIdx);
              state.cashPiles.push({
                id: nextEntityId++,
                value: CONFIG.STALL.sellPrice,
                x: pileCoords.x,
                z: pileCoords.z,
                slotIdx,
              });

              emit("sale", {
                x: CONFIG.STALL.pos.x,
                z: CONFIG.STALL.pos.z,
                pileX: pileCoords.x,
                pileZ: pileCoords.z,
                price: CONFIG.STALL.sellPrice,
              });
            }
          } else {
            state.stall.serveTimer = 0;
          }
        }
      }

      if (frontServed) {
        const remaining = state.customers
          .filter((c) => c.state !== "leaving")
          .sort((a, b) => a.queueIdx - b.queueIdx);
        for (let i = 0; i < remaining.length; i++) {
          remaining[i].queueIdx = i;
          remaining[i].state = "to_queue";
        }
      }
    }

    function updateCashCollection() {
      const p = state.player;
      const inCashZone =
        dist2D(p.x, p.z, CONFIG.CASH_ZONE.pickupPos.x, CONFIG.CASH_ZONE.pickupPos.z) <=
        CONFIG.CASH_ZONE.pickupRadius;

      let collectedTotal = 0;
      for (let i = state.cashPiles.length - 1; i >= 0; i--) {
        const pile = state.cashPiles[i];
        const nearPile = dist2D(p.x, p.z, pile.x, pile.z) <= CONFIG.PLAYER.pickupRadius;
        if (inCashZone || nearPile) {
          state.cash += pile.value;
          state.totalEarned += pile.value;
          collectedTotal += pile.value;
          emit("cash_pickup", {
            value: pile.value,
            fromX: pile.x,
            fromZ: pile.z,
            toX: p.x,
            toZ: p.z,
          });
          state.cashPiles.splice(i, 1);
        }
      }

      if (collectedTotal > 0) {
        // Re-index remaining pile slots cleanly
        for (let i = 0; i < state.cashPiles.length; i++) {
          state.cashPiles[i].slotIdx = i;
          const pos = getCashPileSlotCoords(i);
          state.cashPiles[i].x = pos.x;
          state.cashPiles[i].z = pos.z;
        }
      }
    }

    function updateWorkerAI(dt) {
      const w = state.worker;
      if (!w.active) return;

      w.transferTimer = Math.max(0, w.transferTimer - dt);

      // Find unlocked cauldron with cooked output
      let bestCauldronIdx = -1;
      let bestOut = 0;
      for (let i = 0; i < state.cauldrons.length; i++) {
        const c = state.cauldrons[i];
        if (c.unlocked && c.outputCount > bestOut) {
          bestOut = c.outputCount;
          bestCauldronIdx = i;
        }
      }

      const stallHasRoom = state.stall.displayCount < CONFIG.STALL.maxDisplay;

      if (
        w.stack.length > 0 &&
        stallHasRoom &&
        (w.stack.length >= CONFIG.WORKER.capacity || bestCauldronIdx === -1)
      ) {
        w.state = "to_stall";
        const arrived = moveTowards(
          w,
          CONFIG.STALL.depositPos.x,
          CONFIG.STALL.depositPos.z,
          CONFIG.WORKER.speed,
          dt
        );
        if (arrived && w.transferTimer <= 0 && stallHasRoom) {
          if (popLastOfType(w.stack, "cooked")) {
            state.stall.displayCount++;
            w.transferTimer = CONFIG.WORKER.transferInterval;
            emit("transfer_arc", {
              itemType: "cooked",
              spriteId: CONFIG.ITEM_SPRITES.cooked,
              fromX: w.x,
              fromZ: w.z,
              toX: CONFIG.STALL.pos.x,
              toZ: CONFIG.STALL.pos.z,
            });
          }
        }
        return;
      }

      if (bestCauldronIdx !== -1 && w.stack.length < CONFIG.WORKER.capacity) {
        const c = state.cauldrons[bestCauldronIdx];
        const cfg = CONFIG.CAULDRONS[bestCauldronIdx];
        w.state = "to_output";
        w.targetCauldronId = c.id;
        const arrived = moveTowards(
          w,
          cfg.outputPos.x,
          cfg.outputPos.z,
          CONFIG.WORKER.speed,
          dt
        );
        if (arrived && w.transferTimer <= 0 && c.outputCount > 0) {
          c.outputCount--;
          w.stack.push("cooked");
          w.transferTimer = CONFIG.WORKER.transferInterval;
          emit("transfer_arc", {
            itemType: "cooked",
            spriteId: CONFIG.ITEM_SPRITES.cooked,
            fromX: cfg.outputPos.x,
            fromZ: cfg.outputPos.z,
            toX: w.x,
            toZ: w.z,
          });
        }
        return;
      }

      w.state = "idle";
      w.targetCauldronId = null;
      moveTowards(
        w,
        CONFIG.WORKER.homePos.x,
        CONFIG.WORKER.homePos.z,
        CONFIG.WORKER.speed * 0.75,
        dt
      );
    }

    function applyUnlockEffect(key) {
      if (key === "worker") {
        state.worker.active = true;
      } else if (key === "cauldron2") {
        if (state.cauldrons[1]) {
          state.cauldrons[1].unlocked = true;
        }
      }
    }

    function updateUnlockZones(dt) {
      const p = state.player;
      let anyTicked = false;

      const keys = Object.keys(CONFIG.UNLOCKS);
      for (let i = 0; i < keys.length; i++) {
        const key = keys[i];
        const padCfg = CONFIG.UNLOCKS[key];
        const u = state.unlocks[key];
        if (!u || u.unlocked) continue;

        const d = dist2D(p.x, p.z, padCfg.pos.x, padCfg.pos.z);
        if (d <= padCfg.radius && state.cash > 0) {
          anyTicked = true;
          const remaining = u.cost - u.paid;
          _drainFrac += Math.min(
            state.cash,
            remaining,
            CONFIG.UNLOCK_DRAIN_PER_SEC * dt
          );
          const whole = Math.min(state.cash, remaining, Math.floor(_drainFrac));
          if (whole >= 1) {
            state.cash -= whole;
            u.paid += whole;
            _drainFrac -= whole;
            emit("unlock_tick", {
              key,
              amount: whole,
              fromX: p.x,
              fromZ: p.z,
              toX: padCfg.pos.x,
              toZ: padCfg.pos.z,
            });
          }

          if (u.paid >= u.cost) {
            u.paid = u.cost;
            u.unlocked = true;
            applyUnlockEffect(key);
            save();
            emit("unlock_complete", {
              key,
              title: padCfg.title,
              x: padCfg.pos.x,
              z: padCfg.pos.z,
            });
          }
          break;
        }
      }

      if (!anyTicked) {
        _drainFrac = 0;
      }
    }

    function update(dt, input) {
      const safeDt = Math.min(Math.max(dt || 0, 0), 0.1);
      state.elapsed += safeDt;

      updatePlayerMovement(safeDt, input || { x: 0, z: 0 });
      updateSlimesAndAutoHunt(safeDt);
      updateGroundPickups(safeDt);
      updateCauldronsAndTransfers(safeDt);
      updateCustomersAndSales(safeDt);
      updateCashCollection();
      updateWorkerAI(safeDt);
      updateUnlockZones(safeDt);

      return state;
    }

    function drainEvents() {
      if (state.events.length === 0) return [];
      const out = state.events.slice();
      state.events.length = 0;
      return out;
    }

    function getGuideTarget() {
      const rawHeld = countStackType(state.player.stack, "raw");
      const cookedHeld = countStackType(state.player.stack, "cooked");

      if (cookedHeld > 0 && state.stall.displayCount < CONFIG.STALL.maxDisplay) {
        return {
          x: CONFIG.STALL.depositPos.x,
          z: CONFIG.STALL.depositPos.z,
          label: "판매대에 익힌 포션 진열하기",
        };
      }

      if (state.cashPiles.length >= 2 || (state.cashPiles.length > 0 && state.cash < 50)) {
        return {
          x: CONFIG.CASH_ZONE.pickupPos.x,
          z: CONFIG.CASH_ZONE.pickupPos.z,
          label: "마나 보석(재화) 수금하기",
        };
      }

      const unlockOrder = ["worker", "upgrade", "cauldron2"];
      for (let i = 0; i < unlockOrder.length; i++) {
        const key = unlockOrder[i];
        const u = state.unlocks[key];
        const cfg = CONFIG.UNLOCKS[key];
        if (u && !u.unlocked && state.cash >= u.cost - u.paid) {
          return {
            x: cfg.pos.x,
            z: cfg.pos.z,
            label: `${cfg.title} 해금 가능! (${u.cost - u.paid}💎)`,
          };
        }
      }

      for (let i = 0; i < state.cauldrons.length; i++) {
        const c = state.cauldrons[i];
        if (c.unlocked && c.outputCount > 0 && state.player.stack.length < getStackCapacity()) {
          return {
            x: CONFIG.CAULDRONS[i].outputPos.x,
            z: CONFIG.CAULDRONS[i].outputPos.z,
            label: "완성된 포션 챙기기",
          };
        }
      }

      if (rawHeld > 0) {
        return {
          x: CONFIG.CAULDRONS[0].inputPos.x,
          z: CONFIG.CAULDRONS[0].inputPos.z,
          label: "가마솥에 슬라임 젤리 투입하기",
        };
      }

      if (state.groundItems.length > 0 && state.player.stack.length < getStackCapacity()) {
        return {
          x: state.groundItems[0].x,
          z: state.groundItems[0].z,
          label: "바닥의 슬라임 젤리 줍기",
        };
      }

      const aliveSlime = state.slimes.find((s) => s.alive) || state.slimes[0];
      return {
        x: aliveSlime.x,
        z: aliveSlime.z,
        label: "서쪽 숲에서 슬라임 사냥하기",
      };
    }

    function save() {
      if (!storage) return false;
      try {
        const payload = {
          version: 1,
          cash: state.cash,
          totalEarned: state.totalEarned,
          totalSold: state.totalSold,
          playerStack: state.player.stack.slice(0, getStackCapacity()),
          cauldrons: state.cauldrons.map((c) => ({
            id: c.id,
            unlocked: c.unlocked,
            inputCount: c.inputCount,
            outputCount: c.outputCount,
            progress: c.progress,
          })),
          stallDisplayCount: state.stall.displayCount,
          cashPilesCount: state.cashPiles.length,
          unlocks: state.unlocks,
        };
        storage.setItem(CONFIG.SAVE_KEY, JSON.stringify(payload));
        return true;
      } catch (_err) {
        return false;
      }
    }

    function load() {
      if (!storage) return false;
      try {
        const raw = storage.getItem(CONFIG.SAVE_KEY);
        if (!raw) return false;
        const data = JSON.parse(raw);
        if (!data || data.version !== 1) return false;

        initFreshState();

        state.cash = Math.max(0, Math.floor(Number(data.cash) || 0));
        state.totalEarned = Math.max(0, Math.floor(Number(data.totalEarned) || 0));
        state.totalSold = Math.max(0, Math.floor(Number(data.totalSold) || 0));

        if (data.unlocks && typeof data.unlocks === "object") {
          Object.keys(state.unlocks).forEach((key) => {
            const savedU = data.unlocks[key];
            if (savedU) {
              state.unlocks[key].unlocked = Boolean(savedU.unlocked);
              state.unlocks[key].paid = clamp(
                Math.floor(Number(savedU.paid) || 0),
                0,
                state.unlocks[key].cost
              );
              if (state.unlocks[key].unlocked) {
                applyUnlockEffect(key);
              }
            }
          });
        }

        if (Array.isArray(data.playerStack)) {
          const cap = getStackCapacity();
          state.player.stack = data.playerStack
            .filter((t) => t === "raw" || t === "cooked")
            .slice(0, cap);
        }

        if (Array.isArray(data.cauldrons)) {
          for (let i = 0; i < state.cauldrons.length; i++) {
            const savedC = data.cauldrons[i];
            if (!savedC) continue;
            state.cauldrons[i].unlocked =
              Boolean(CONFIG.CAULDRONS[i].initiallyUnlocked) ||
              Boolean(savedC.unlocked) ||
              Boolean(
                CONFIG.CAULDRONS[i].unlockKey &&
                  state.unlocks[CONFIG.CAULDRONS[i].unlockKey] &&
                  state.unlocks[CONFIG.CAULDRONS[i].unlockKey].unlocked
              );
            state.cauldrons[i].inputCount = clamp(
              Math.floor(Number(savedC.inputCount) || 0),
              0,
              CONFIG.CAULDRONS[i].maxInput
            );
            state.cauldrons[i].outputCount = clamp(
              Math.floor(Number(savedC.outputCount) || 0),
              0,
              CONFIG.CAULDRONS[i].maxOutput
            );
            state.cauldrons[i].progress = clamp(Number(savedC.progress) || 0, 0, 0.99);
          }
        }

        state.stall.displayCount = clamp(
          Math.floor(Number(data.stallDisplayCount) || 0),
          0,
          CONFIG.STALL.maxDisplay
        );

        const pilesCount = clamp(Math.floor(Number(data.cashPilesCount) || 0), 0, 24);
        for (let i = 0; i < pilesCount; i++) {
          const pos = getCashPileSlotCoords(i);
          state.cashPiles.push({
            id: nextEntityId++,
            value: CONFIG.STALL.sellPrice,
            x: pos.x,
            z: pos.z,
            slotIdx: i,
          });
        }

        return true;
      } catch (_err) {
        return false;
      }
    }

    function reset() {
      initFreshState();
      if (storage) {
        try {
          storage.removeItem(CONFIG.SAVE_KEY);
        } catch (_err) {}
      }
      return state;
    }

    return {
      state,
      update,
      drainEvents,
      getStackCapacity,
      getPlayerSpeed,
      getGuideTarget,
      save,
      load,
      reset,
    };
  }

  root.AlchemyGameState = { createGameState };
  if (typeof module !== "undefined" && module.exports) {
    module.exports = { createGameState };
  }
})(typeof window !== "undefined" ? window : globalThis);

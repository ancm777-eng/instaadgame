// =============================================================================
// src/main.js - Input (Floating Virtual Joystick + Keyboard), Audio, HUD & Loop
// =============================================================================
(function () {
  "use strict";

  const CONFIG = window.AlchemyConfig;
  const GameStateApi = window.AlchemyGameState;
  const SPRITES = window.AlchemySprites;
  const SceneApi = window.AlchemyScene;

  function createSfx() {
    let ctx = null;
    let muted = false;

    function ensureCtx() {
      if (muted) return null;
      if (!ctx && typeof window !== "undefined") {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) ctx = new AC();
      }
      if (ctx && ctx.state === "suspended") {
        ctx.resume().catch(() => {});
      }
      return ctx;
    }

    function tone(freq, dur, type = "sine", gainVal = 0.08, endFreq = null) {
      const c = ensureCtx();
      if (!c) return;
      const now = c.currentTime;
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq) {
        osc.frequency.exponentialRampToValueAtTime(endFreq, now + dur);
      }
      g.gain.setValueAtTime(gainVal, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + dur);
      osc.connect(g);
      g.connect(c.destination);
      osc.start(now);
      osc.stop(now + dur);
    }

    return {
      setMuted(m) {
        muted = Boolean(m);
      },
      isMuted() {
        return muted;
      },
      unlockAudio() {
        ensureCtx();
      },
      hit() {
        tone(220, 0.09, "triangle", 0.09, 110);
      },
      pop(pitch = 1) {
        tone(440 * pitch, 0.08, "sine", 0.07, 660 * pitch);
      },
      cook() {
        tone(523, 0.12, "sine", 0.07, 784);
      },
      cash(pitch = 1) {
        tone(880 * pitch, 0.11, "triangle", 0.08, 1320 * pitch);
      },
      unlock() {
        tone(523, 0.14, "triangle", 0.09, 659);
        setTimeout(() => tone(659, 0.14, "triangle", 0.09, 784), 90);
        setTimeout(() => tone(784, 0.24, "triangle", 0.1, 1046), 180);
      },
    };
  }

  function boot() {
    const containerEl = document.getElementById("webgl-container");
    const fxOverlayEl = document.getElementById("fx-overlay");
    const joystickLayer = document.getElementById("joystick-layer");
    const joystickBase = document.getElementById("joystick-base");
    const joystickKnob = document.getElementById("joystick-knob");
    const dragHint = document.getElementById("drag-hint");

    const uiCash = document.getElementById("ui-cash");
    const uiStackPill = document.getElementById("ui-stack-pill");
    const uiStackText = document.getElementById("ui-stack-text");
    const uiStackMax = document.getElementById("ui-stack-max");
    const uiGuideText = document.getElementById("ui-guide-text");

    const chipWorker = document.getElementById("chip-worker");
    const chipUpgrade = document.getElementById("chip-upgrade");
    const chipCauldron2 = document.getElementById("chip-cauldron2");

    const btnMute = document.getElementById("btn-mute");
    const btnReset = document.getElementById("btn-reset");
    const resetModal = document.getElementById("reset-modal");
    const btnCancelReset = document.getElementById("btn-cancel-reset");
    const btnConfirmReset = document.getElementById("btn-confirm-reset");

    // Populate HUD PNG icons directly from bundled Data URLs (zero 404s)
    const imgCash = document.getElementById("img-cash-icon");
    const imgStack = document.getElementById("img-stack-icon");
    if (imgCash) imgCash.src = SPRITES.getDataUrl("gem_icon");
    if (imgStack) imgStack.src = SPRITES.getDataUrl("potion_icon");

    const game = GameStateApi.createGameState();
    game.load();

    const sceneMgr = SceneApi.createSceneManager(containerEl);
    const sfx = createSfx();
    let bgmStarted = false;

    function startAudioOnce() {
      sfx.unlockAudio();
      if (!bgmStarted && window.ClassicalBGM) {
        bgmStarted = true;
        window.ClassicalBGM.start("peace");
        window.ClassicalBGM.setMuted(sfx.isMuted());
      }
    }

    // -------------------------------------------------------------------------
    // Floating Virtual Joystick + Keyboard WASD / Arrow Controls
    // -------------------------------------------------------------------------
    const MAX_JOY_RADIUS = 54;
    const DEADZONE = 6;
    const joy = {
      active: false,
      pointerId: null,
      originX: 0,
      originY: 0,
      vx: 0,
      vz: 0,
    };
    const keysDown = new Set();
    let hintFaded = false;

    function fadeHint() {
      if (hintFaded || !dragHint) return;
      hintFaded = true;
      dragHint.classList.add("faded");
    }

    joystickLayer.addEventListener("pointerdown", (e) => {
      if (e.button !== undefined && e.button !== 0 && e.pointerType === "mouse") return;
      startAudioOnce();
      fadeHint();
      joy.active = true;
      joy.pointerId = e.pointerId;
      joy.originX = e.clientX;
      joy.originY = e.clientY;
      joy.vx = 0;
      joy.vz = 0;

      joystickBase.style.left = `${e.clientX}px`;
      joystickBase.style.top = `${e.clientY}px`;
      joystickKnob.style.transform = "translate(0px, 0px)";
      joystickBase.classList.add("active");
      try {
        joystickLayer.setPointerCapture(e.pointerId);
      } catch (_err) {}
    });

    joystickLayer.addEventListener("pointermove", (e) => {
      if (!joy.active || e.pointerId !== joy.pointerId) return;
      const dx = e.clientX - joy.originX;
      const dy = e.clientY - joy.originY;
      const dist = Math.hypot(dx, dy);

      if (dist <= DEADZONE) {
        joy.vx = 0;
        joy.vz = 0;
        joystickKnob.style.transform = `translate(${dx}px, ${dy}px)`;
        return;
      }

      const clamped = Math.min(dist, MAX_JOY_RADIUS);
      const nx = dx / dist;
      const ny = dy / dist;
      const normMag = clamped / MAX_JOY_RADIUS;
      joy.vx = nx * normMag;
      joy.vz = ny * normMag;
      joystickKnob.style.transform = `translate(${nx * clamped}px, ${ny * clamped}px)`;
    });

    function releaseJoystick(e) {
      if (!joy.active) return;
      if (e && e.pointerId !== undefined && e.pointerId !== joy.pointerId) return;
      joy.active = false;
      joy.pointerId = null;
      joy.vx = 0;
      joy.vz = 0;
      joystickBase.classList.remove("active");
      joystickKnob.style.transform = "translate(0px, 0px)";
    }

    joystickLayer.addEventListener("pointerup", releaseJoystick);
    joystickLayer.addEventListener("pointercancel", releaseJoystick);
    window.addEventListener("blur", () => {
      releaseJoystick();
      keysDown.clear();
    });

    window.addEventListener("keydown", (e) => {
      const k = e.key.toLowerCase();
      if (
        k === "w" ||
        k === "a" ||
        k === "s" ||
        k === "d" ||
        k === "arrowup" ||
        k === "arrowdown" ||
        k === "arrowleft" ||
        k === "arrowright"
      ) {
        startAudioOnce();
        fadeHint();
        keysDown.add(k);
      }
    });

    window.addEventListener("keyup", (e) => {
      keysDown.delete(e.key.toLowerCase());
    });

    function getMovementInput() {
      let kx = 0;
      let kz = 0;
      if (keysDown.has("a") || keysDown.has("arrowleft")) kx -= 1;
      if (keysDown.has("d") || keysDown.has("arrowright")) kx += 1;
      if (keysDown.has("w") || keysDown.has("arrowup")) kz -= 1;
      if (keysDown.has("s") || keysDown.has("arrowdown")) kz += 1;

      const x = joy.active ? joy.vx : kx;
      const z = joy.active ? joy.vz : kz;
      const mag = Math.hypot(x, z);
      if (mag > 1) return { x: x / mag, z: z / mag };
      return { x, z };
    }

    // -------------------------------------------------------------------------
    // Floating 3D->2D Text Popups & HUD
    // -------------------------------------------------------------------------
    function spawnFloatingText(x, y, z, text, kind = "info") {
      if (!fxOverlayEl) return;
      const proj = sceneMgr.projectToScreen(x, y, z);
      if (!proj.visible) return;
      const el = document.createElement("div");
      el.className = `fx-float ${kind}`;
      el.textContent = text;
      el.style.left = `${proj.x}px`;
      el.style.top = `${proj.y}px`;
      fxOverlayEl.appendChild(el);
      setTimeout(() => {
        if (el.parentNode) el.parentNode.removeChild(el);
      }, 880);
    }

    function handleEvents(events) {
      for (let i = 0; i < events.length; i++) {
        const ev = events[i];
        switch (ev.type) {
          case "attack":
            sfx.hit();
            break;
          case "slime_hit":
            spawnFloatingText(ev.x, 1.5, ev.z, `-${ev.damage}`, "dmg");
            break;
          case "slime_die":
            spawnFloatingText(ev.x, 1.9, ev.z, `젤리 +${ev.dropCount}`, "info");
            break;
          case "pickup_item":
            sfx.pop(1.0);
            sceneMgr.spawnParabolicArc(ev.spriteId, ev.fromX, ev.fromZ, ev.toX, ev.toZ, 1.35, 0.22);
            break;
          case "transfer_arc":
            sfx.pop(1.18);
            sceneMgr.spawnParabolicArc(ev.spriteId, ev.fromX, ev.fromZ, ev.toX, ev.toZ, 1.65, 0.28);
            break;
          case "cook_complete":
            sfx.cook();
            spawnFloatingText(ev.x, 2.3, ev.z, "포션 완성!", "info");
            break;
          case "sale":
            sfx.cash(0.92);
            break;
          case "cash_pickup":
            sfx.cash(1.16);
            sceneMgr.spawnParabolicArc(
              CONFIG.ITEM_SPRITES.cash,
              ev.fromX,
              ev.fromZ,
              ev.toX,
              ev.toZ,
              1.8,
              0.3
            );
            spawnFloatingText(ev.toX, 2.1, ev.toZ, `+${ev.value} 💎`, "cash");
            break;
          case "unlock_tick":
            sfx.pop(1.4);
            sceneMgr.spawnParabolicArc(
              CONFIG.ITEM_SPRITES.cash,
              ev.fromX,
              ev.fromZ,
              ev.toX,
              ev.toZ,
              1.1,
              0.18
            );
            break;
          case "unlock_complete":
            sfx.unlock();
            sceneMgr.spawnUnlockBurst(ev.x, ev.z);
            spawnFloatingText(ev.x, 2.2, ev.z, `✨ ${ev.title} 해금!`, "unlock");
            break;
          case "stack_max":
            spawnFloatingText(ev.x, 2.5, ev.z, "가방 MAX!", "dmg");
            break;
          default:
            break;
        }
      }
    }

    let lastCash = -1;
    let lastStackStr = "";
    let lastGuide = "";

    function updateHud(state, guideTarget) {
      if (state.cash !== lastCash) {
        lastCash = state.cash;
        uiCash.textContent = state.cash.toLocaleString("ko-KR");
      }

      const cap = game.getStackCapacity();
      const count = state.player.stack.length;
      const stackStr = `${count} / ${cap}`;
      if (stackStr !== lastStackStr) {
        lastStackStr = stackStr;
        uiStackText.textContent = stackStr;
        const full = count >= cap;
        uiStackPill.classList.toggle("is-full", full);
        uiStackMax.style.display = full ? "inline-block" : "none";
      }

      chipWorker.classList.toggle("done", Boolean(state.unlocks.worker.unlocked));
      chipUpgrade.classList.toggle("done", Boolean(state.unlocks.upgrade.unlocked));
      chipCauldron2.classList.toggle("done", Boolean(state.unlocks.cauldron2.unlocked));

      if (guideTarget && guideTarget.label !== lastGuide) {
        lastGuide = guideTarget.label;
        uiGuideText.textContent = guideTarget.label;
      }
    }

    // -------------------------------------------------------------------------
    // HUD Buttons (Sound & Reset)
    // -------------------------------------------------------------------------
    btnMute.addEventListener("click", () => {
      startAudioOnce();
      const next = !sfx.isMuted();
      sfx.setMuted(next);
      if (window.ClassicalBGM) window.ClassicalBGM.setMuted(next);
      btnMute.textContent = next ? "🔇" : "🔊";
    });

    btnReset.addEventListener("click", () => {
      resetModal.classList.add("open");
      resetModal.setAttribute("aria-hidden", "false");
    });

    btnCancelReset.addEventListener("click", () => {
      resetModal.classList.remove("open");
      resetModal.setAttribute("aria-hidden", "true");
    });

    btnConfirmReset.addEventListener("click", () => {
      game.reset();
      lastCash = -1;
      lastStackStr = "";
      lastGuide = "";
      resetModal.classList.remove("open");
      resetModal.setAttribute("aria-hidden", "true");
      spawnFloatingText(
        game.state.player.x,
        2.0,
        game.state.player.z,
        "초기화 완료!",
        "info"
      );
    });

    window.addEventListener("resize", () => sceneMgr.resize());
    window.addEventListener("beforeunload", () => game.save());

    // -------------------------------------------------------------------------
    // Main Game Loop
    // -------------------------------------------------------------------------
    let lastTs = performance.now();
    let saveAccum = 0;

    function frame(now) {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;

      const input = getMovementInput();
      game.update(dt, input);
      const events = game.drainEvents();
      const guideTarget = game.getGuideTarget();

      handleEvents(events);
      sceneMgr.sync(dt, game.state, guideTarget);
      updateHud(game.state, guideTarget);

      saveAccum += dt;
      if (saveAccum >= 3.0) {
        saveAccum = 0;
        game.save();
      }

      requestAnimationFrame(frame);
    }

    requestAnimationFrame(frame);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();

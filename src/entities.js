// =============================================================================
// src/entities.js - Unified Entity Builders Wiring ChibiCharacters, GLB Props,
// 3D Slatted Wooden Pallets, and Floor Card Gauge Step Pads (Zero Floating Boxes)
// =============================================================================

(function () {
  "use strict";

  function chibi() {
    return window.ChibiCharacters;
  }

  function loader() {
    return window.AssetLoader;
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w * 0.5, h * 0.5);
    ctx.beginPath();
    if (typeof ctx.roundRect === "function") {
      ctx.roundRect(x, y, w, h, rad);
    } else {
      ctx.moveTo(x + rad, y);
      ctx.lineTo(x + w - rad, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
      ctx.lineTo(x + w, y + h - rad);
      ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
      ctx.lineTo(x + rad, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
      ctx.lineTo(x, y + rad);
      ctx.quadraticCurveTo(x, y, x + rad, y);
      ctx.closePath();
    }
  }

  function sr() {
    return typeof window !== "undefined" ? window.SpriteRenderer : null;
  }

  function preloader() {
    return typeof window !== "undefined" ? window.AssetPreloader : null;
  }

  function addAo(parent, radius, yOffset = 0.025) {
    if (typeof window !== "undefined" && window.Engine && typeof window.Engine.addContactAO === "function") {
      return window.Engine.addContactAO(parent, radius, yOffset);
    }
    return null;
  }

  // ---------------------------------------------------------------------------
  // Character / Stack / Machine / Truck Delegates -> HD-2D SpriteRenderer + Fallbacks
  // ---------------------------------------------------------------------------
  function createPlayerHero() {
    const SR = sr();
    if (SR && typeof THREE !== "undefined") {
      const root = new THREE.Group();
      addAo(root, 0.92, 0.025);

      const sprite = SR.createBillboardSprite("hero_front", {
        w: 3.15,
        h: 3.15,
        anchorY: 0.04,
        renderOrder: 50,
      });
      root.add(sprite);

      const backStackAnchor = new THREE.Group();
      backStackAnchor.position.set(-0.85, 0.95, -0.25);
      root.add(backStackAnchor);

      const guideArrowGroup = new THREE.Group();
      const arrowHolder = new THREE.Group();
      arrowHolder.position.set(0, 0.06, 1.55);
      arrowHolder.rotation.y = -Math.PI * 0.5;
      const arrowTex = preloader() ? preloader().getSpriteTexture("guide_arrow", false) : null;
      const arrowMat = new THREE.MeshBasicMaterial({
        map: arrowTex || null,
        color: arrowTex ? 0xffffff : 0x4ade80,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const arrowMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.18, 1.18), arrowMat);
      arrowMesh.rotation.x = -Math.PI * 0.5;
      arrowMesh.renderOrder = 3;
      arrowHolder.add(arrowMesh);
      guideArrowGroup.add(arrowHolder);
      root.add(guideArrowGroup);

      return {
        root,
        sprite,
        backStackAnchor,
        guideArrowGroup,
        isHD2D: true,
        _facingLeft: false,
        _facingDir: "front",
        _animTime: 0,
        tierScale: 1.0,
      };
    }
    return chibi().createAlchemistHero();
  }

  function updateHeroTier(hero, tier) {
    if (hero && hero.isHD2D && hero.sprite) {
      hero.tierScale = 1 + Math.min(tier || 0, 5) * 0.035;
      const sz = 3.15 * hero.tierScale;
      hero.sprite.userData._baseW = sz;
      hero.sprite.userData._baseH = sz;
      return;
    }
    return chibi().updateHeroTier(hero, tier);
  }

  function animatePlayerHero(hero, state, dt) {
    if (hero && hero.isHD2D && sr()) {
      return sr().animateHeroSprite(hero, state, dt);
    }
    return chibi().animateHero(hero, state, dt);
  }

  function createFairyWorker(idx = 0) {
    const SR = sr();
    if (SR && typeof THREE !== "undefined") {
      const root = new THREE.Group();
      addAo(root, 0.68, 0.025);

      const isOre = idx % 2 === 0;
      const isTier2 = idx >= 2;
      const roleRing = new THREE.Mesh(
        new THREE.RingGeometry(0.46, 0.62, 20),
        new THREE.MeshBasicMaterial({
          color: isTier2 ? 0xfacc15 : (isOre ? 0x38bdf8 : 0xc084fc),
          side: THREE.DoubleSide,
          transparent: true,
          opacity: isTier2 ? 0.65 : 0.45,
          depthWrite: false,
        })
      );
      roleRing.rotation.x = -Math.PI * 0.5;
      roleRing.position.y = 0.03;
      roleRing.renderOrder = 1;
      root.add(roleRing);

      const CREW_ASSETS = ["crew_zoro", "crew_nami", "crew_sanji", "crew_chopper"];
      const crewAssetId = CREW_ASSETS[idx % CREW_ASSETS.length];
      const sprite = SR.createBillboardSprite(crewAssetId, {
        w: isTier2 ? 2.45 : 2.25,
        h: isTier2 ? 2.45 : 2.25,
        anchorY: 0.04,
        color: 0xffffff,
        renderOrder: 48,
        phase: (idx * 1.37) % (Math.PI * 2),
      });
      root.add(sprite);

      const bagAnchor = new THREE.Group();
      bagAnchor.position.set(0, 0.72, -0.28);
      bagAnchor.scale.setScalar(0.75);
      root.add(bagAnchor);

      let speechBubble = null;
      if (idx === 1 && typeof createOverheadBannerSprite === "function") {
        speechBubble = createOverheadBannerSprite({
          text: "💬 별빛 결정 공방을 지어줘!",
          accentColor: "#38bdf8",
          borderColor: "#38bdf8",
          x: 0,
          y: 4.45,
          z: 0,
          w: 4.8,
          h: 0.92,
        });
        speechBubble.visible = false;
        root.add(speechBubble);
      }

      return {
        root,
        sprite,
        bagAnchor,
        speechBubble,
        crewAssetId,
        isHD2D: true,
        _idle: false,
        _facingLeft: false,
        _animTime: (idx * 1.37) % (Math.PI * 2),
      };
    }
    return chibi().createFairyWorker(idx);
  }

  function animateFairy(fairy, dt) {
    if (fairy && fairy.isHD2D && sr()) {
      return sr().animateFairySprite(fairy, dt);
    }
    return chibi().animateFairy(fairy, dt);
  }

  function createCustomer(variantIdx, roleType = "villager") {
    return chibi().createAnimalCustomer(variantIdx, roleType);
  }

  function animateCustomer(cust, walking, dt) {
    return chibi().animateCustomer(cust, walking, dt);
  }

  const ITEM_SPRITE_BY_TYPE = {
    ore: "brick_crystal",
    blue_ore: "brick_crystal",
    stardust: "crystal_icon",
    gold: "hex_mana_gem",
    star_crystal: "brick_crystal",
    philosopher_stone: "brick_potion",
    cash_bundle: "hex_mana_gem",
    berry: "brick_berry",
    jelly: "brick_jelly",
  };

  function createItemBlock(itemType) {
    const SR = sr();
    if (SR && typeof THREE !== "undefined") {
      const assetId = ITEM_SPRITE_BY_TYPE[itemType] || "brick_crystal";
      const g = new THREE.Group();
      const sp = SR.createBillboardSprite(assetId, {
        w: 0.58,
        h: 0.58,
        anchorY: 0.25,
        alphaTest: 0.05,
      });
      g.add(sp);
      g.userData.itemType = itemType;
      return g;
    }
    return chibi().createResourceCrate(itemType);
  }

  function cocBld() {
    return typeof window !== "undefined" ? window.CocBuildings : null;
  }

  const MACHINE_SPRITE_BY_KIND = {
    cutter: "gold_kiln",
    cauldron: "cauldron_station",
    distillery: "star_gold_mixer",
  };

  function createProductionMachine(kind) {
    const SR = sr();
    const assetId = MACHINE_SPRITE_BY_KIND[kind];
    if (SR && assetId && typeof THREE !== "undefined") {
      const root = new THREE.Group();
      addAo(root, 2.35, 0.025);
      const visualRoot = new THREE.Group();
      const sprite = SR.createBillboardSprite(assetId, {
        w: 4.65,
        h: 4.65,
        anchorY: 0.06,
      });
      visualRoot.add(sprite);
      root.add(visualRoot);
      return { root, visualRoot, sprite, isHD2D: true, _animTime: 0 };
    }
    if (cocBld() && typeof cocBld().createProductionMachine === "function") {
      return cocBld().createProductionMachine(kind);
    }
    return chibi().createProductionMachine(kind);
  }

  function animateProductionMachine(machine, processing, dt) {
    if (machine && machine.isHD2D && sr()) {
      return sr().animateBuildingSprite(machine, processing, dt);
    }
    if (cocBld() && typeof cocBld().animateProductionMachine === "function" && machine && (machine.cogs || machine.liquid || machine.turbineMesh || machine.activeGlow)) {
      return cocBld().animateProductionMachine(machine, processing, dt);
    }
    return chibi().animateProductionMachine(machine, processing, dt);
  }

  function createHarvesterCart() {
    return chibi().createHarvesterTruck();
  }

  function animateHarvesterTruck(truck, speed, dt) {
    return chibi().animateHarvesterTruck(truck, speed, dt);
  }

  function createRoyalTradeWagon() {
    return chibi().createRoyalTradeWagon();
  }

  function animateRoyalTradeWagon(wagon, speed, dt) {
    return chibi().animateRoyalTradeWagon(wagon, speed, dt);
  }

  const MONSTER_SPECIES_SET = new Set(["forest", "orc", "zombie", "vampire", "demon"]);

  function createCuteMonster(species, waveTier, isBoss = false, spriteId = null) {
    const SR = sr();
    if (SR && typeof THREE !== "undefined") {
      const root = new THREE.Group();
      addAo(root, isBoss ? 1.5 : 1.05, 0.024);
      const validSpecies = MONSTER_SPECIES_SET.has(species);
      const assetId = spriteId || (validSpecies
        ? `${isBoss ? "boss_" : "monster_"}${species}`
        : (isBoss ? "slime_king" : "slime_normal"));

      const sprite = SR.createBillboardSprite(assetId, {
        w: 2.78,
        h: 2.78,
        anchorY: 0.06,
      });
      root.add(sprite);

      const barRoot = new THREE.Group();
      barRoot.position.set(0, 5.35, 0);
      const bg = new THREE.Mesh(
        new THREE.BoxGeometry(1.45, 0.17, 0.08),
        new THREE.MeshBasicMaterial({ color: 0x1e132e, toneMapped: false, depthTest: false, depthWrite: false })
      );
      bg.renderOrder = 60;
      barRoot.add(bg);
      const fillPivot = new THREE.Group();
      fillPivot.position.set(-0.68, 0, 0.02);
      const fill = new THREE.Mesh(
        new THREE.BoxGeometry(1.36, 0.11, 0.07),
        new THREE.MeshBasicMaterial({ color: 0xff5277, toneMapped: false, depthTest: false, depthWrite: false })
      );
      fill.position.set(0.68, 0, 0);
      fill.renderOrder = 61;
      fillPivot.add(fill);
      barRoot.add(fillPivot);
      root.add(barRoot);

      return {
        root,
        sprite,
        hpFillPivot: fillPivot,
        isHD2D: true,
        species,
        isBoss,
        _animTime: Math.random() * 6.28,
      };
    }
    return chibi().createCuteMonster(species, waveTier);
  }

  function animateCuteMonster(monster, dt, slowed) {
    if (monster && monster.isHD2D && sr()) {
      return sr().animateMonsterSprite(monster, dt, slowed);
    }
    return chibi().animateCuteMonster(monster, dt, slowed);
  }

  function createDefenseTurret(kind) {
    return chibi().createDefenseTurret(kind);
  }

  function animateDefenseTurret(turret, active, dt) {
    return chibi().animateDefenseTurret(turret, active, dt);
  }

  function drawOreCanvasIcon(ctx, cx, cy, size) {
    const s = size / 24;
    ctx.save();
    ctx.translate(cx - size * 0.5, cy - size * 0.5);
    ctx.scale(s, s);
    ctx.beginPath();
    ctx.moveTo(6, 19); ctx.lineTo(3, 13); ctx.lineTo(7, 7); ctx.lineTo(14, 5); ctx.lineTo(21, 10); ctx.lineTo(19, 18);
    ctx.closePath();
    ctx.fillStyle = "#475569";
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(11, 6); ctx.lineTo(16, 9); ctx.lineTo(14, 15); ctx.lineTo(9, 12);
    ctx.closePath();
    ctx.fillStyle = "#38bdf8";
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(5, 13); ctx.lineTo(9, 11); ctx.lineTo(10, 16); ctx.lineTo(6, 17);
    ctx.closePath();
    ctx.fillStyle = "#7dd3fc";
    ctx.fill();
    ctx.restore();
  }

  function drawStoneCanvasIcon(ctx, cx, cy, size) {
    const s = size / 24;
    ctx.save();
    ctx.translate(cx - size * 0.5, cy - size * 0.5);
    ctx.scale(s, s);
    ctx.beginPath();
    ctx.arc(12, 13, 8.5, 0, Math.PI * 2);
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = "#facc15";
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(12, 2.5); ctx.lineTo(14, 6); ctx.lineTo(10, 6);
    ctx.closePath();
    ctx.fillStyle = "#fde047";
    ctx.fill();
    ctx.beginPath();
    ctx.arc(12, 13, 5, 0, Math.PI * 2);
    ctx.fillStyle = "#f43f5e";
    ctx.fill();
    ctx.beginPath();
    ctx.arc(10.5, 11.5, 1.7, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(255, 228, 230, 0.85)";
    ctx.fill();
    ctx.restore();
  }

  function drawCanvasTextWithResourceIcons(ctx, text, cx, cy, fontSize, fillStyle, strokeStyle, lineWidth, maxW) {
    const str = String(text || "");
    if (!str.includes("🪨") && !str.includes("💎")) {
      ctx.textAlign = "center";
      ctx.lineWidth = lineWidth;
      ctx.strokeStyle = strokeStyle;
      if (maxW) ctx.strokeText(str, cx, cy, maxW);
      else ctx.strokeText(str, cx, cy);
      ctx.fillStyle = fillStyle;
      if (maxW) ctx.fillText(str, cx, cy, maxW);
      else ctx.fillText(str, cx, cy);
      return;
    }
    const tokens = str.split(/(🪨|💎)/g).filter(Boolean);
    const iconSize = fontSize * 0.96;
    let totalW = 0;
    for (const tok of tokens) {
      totalW += (tok === "🪨" || tok === "💎") ? iconSize : ctx.measureText(tok).width;
    }
    const scaleX = maxW && totalW > maxW ? maxW / totalW : 1;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(scaleX, scaleX);
    let curX = -totalW * 0.5;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    for (const tok of tokens) {
      if (tok === "🪨") {
        drawOreCanvasIcon(ctx, curX + iconSize * 0.5, 0, iconSize);
        curX += iconSize;
      } else if (tok === "💎") {
        drawStoneCanvasIcon(ctx, curX + iconSize * 0.5, 0, iconSize);
        curX += iconSize;
      } else {
        ctx.lineWidth = lineWidth;
        ctx.strokeStyle = strokeStyle;
        ctx.strokeText(tok, curX, 0);
        ctx.fillStyle = fillStyle;
        ctx.fillText(tok, curX, 0);
        curX += ctx.measureText(tok).width;
      }
    }
    ctx.restore();
  }

  function drawOverheadBannerCanvas(canvas, ctx, opts) {
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    const borderColor = opts.borderColor || "#e6c27a";
    const accentColor = opts.accentColor || "#fffbeb";
    const pad = 16;
    const boxW = w - pad * 2;
    const boxH = h - pad * 2 - 4;
    const r = 26;

    // Parse optional CoC Shield Badge ("Lv.2" or "(미건설)") from banner text
    let rawText = String(opts.text || "");
    let shieldBadge = opts.shieldText || "";
    if (!shieldBadge) {
      const lvMatch = rawText.match(/\s+(Lv\.\d+)$/);
      const unbuiltMatch = rawText.match(/\s+\((미건설)\)$/);
      if (lvMatch) {
        shieldBadge = lvMatch[1];
        rawText = rawText.slice(0, lvMatch.index).trim();
      } else if (unbuiltMatch) {
        shieldBadge = "미건설";
        rawText = rawText.slice(0, unbuiltMatch.index).trim();
      }
    }

    ctx.save();
    // Cozy warm wood-slate ribbon backing
    roundRectPath(ctx, pad, pad, boxW, boxH, r);
    const bgGrad = ctx.createLinearGradient(0, pad, 0, pad + boxH);
    bgGrad.addColorStop(0, "rgba(44, 35, 58, 0.94)");
    bgGrad.addColorStop(1, "rgba(22, 18, 34, 0.96)");
    ctx.fillStyle = bgGrad;
    ctx.fill();

    ctx.lineWidth = 5;
    ctx.strokeStyle = borderColor;
    ctx.stroke();

    // Inner cozy champagne stitching border
    roundRectPath(ctx, pad + 8, pad + 8, boxW - 16, boxH - 16, Math.max(10, r - 8));
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = "rgba(255, 244, 214, 0.34)";
    ctx.stroke();

    // Bottom center pointer triangle (▼)
    const ptrX = w * 0.5;
    const ptrY = pad + boxH;
    ctx.beginPath();
    ctx.moveTo(ptrX - 10, ptrY - 1);
    ctx.lineTo(ptrX + 10, ptrY - 1);
    ctx.lineTo(ptrX, ptrY + 9);
    ctx.closePath();
    ctx.fillStyle = borderColor;
    ctx.fill();

    let textCenterX = w * 0.5;
    if (shieldBadge) {
      // Draw CoC Citadel Shield Crest on the left side
      const sx = pad + 68;
      const sy = pad + boxH * 0.5;
      const sw = 46;
      const sh = 52;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(sx - sw, sy - sh * 0.8);
      ctx.lineTo(sx + sw, sy - sh * 0.8);
      ctx.lineTo(sx + sw, sy + sh * 0.12);
      ctx.quadraticCurveTo(sx + sw * 0.6, sy + sh * 0.85, sx, sy + sh);
      ctx.quadraticCurveTo(sx - sw * 0.6, sy + sh * 0.85, sx - sw, sy + sh * 0.12);
      ctx.closePath();
      ctx.fillStyle = shieldBadge === "미건설" ? "#3b2f4a" : "#1f2937";
      ctx.fill();
      ctx.lineWidth = 4.5;
      ctx.strokeStyle = "#fde68a";
      ctx.stroke();

      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = `900 ${shieldBadge.length > 3 ? 29 : 36}px "Pretendard", sans-serif`;
      ctx.fillStyle = shieldBadge === "미건설" ? "#fda4af" : "#fef08a";
      ctx.fillText(shieldBadge, sx, sy + 2);
      ctx.restore();
      textCenterX = w * 0.5 + 42;
    } else {
      // Top star crest & side diamond ornaments
      const topX = w * 0.5;
      const topY = pad;
      ctx.beginPath();
      ctx.moveTo(topX, topY - 10);
      ctx.lineTo(topX + 10, topY + 2);
      ctx.lineTo(topX, topY + 11);
      ctx.lineTo(topX - 10, topY + 2);
      ctx.closePath();
      ctx.fillStyle = "#fde68a";
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = borderColor;
      ctx.stroke();

      const midY = pad + boxH * 0.5;
      for (const dx of [pad + 24, w - pad - 24]) {
        ctx.beginPath();
        ctx.moveTo(dx, midY - 7);
        ctx.lineTo(dx + 7, midY);
        ctx.lineTo(dx, midY + 7);
        ctx.lineTo(dx - 7, midY);
        ctx.closePath();
        ctx.fillStyle = "#f7dca1";
        ctx.fill();
      }
    }

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const hasSub = Boolean(opts.subtitle);
    const maxTextW = boxW - (shieldBadge ? 176 : 64);
    const fontSize = hasSub ? 64 : (rawText.length > 14 ? 60 : 72);
    ctx.font = `900 ${fontSize}px "Pretendard", "Jua", "Malgun Gothic", sans-serif`;
    ctx.shadowColor = "rgba(0, 0, 0, 0.72)";
    ctx.shadowBlur = 0;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 3;
    ctx.lineWidth = 7;
    ctx.strokeStyle = "rgba(10, 8, 22, 0.95)";
    const titleY = hasSub ? pad + boxH * 0.36 : pad + boxH * 0.52;
    drawCanvasTextWithResourceIcons(ctx, rawText, textCenterX, titleY, fontSize, accentColor, "rgba(10, 8, 22, 0.95)", 7, maxTextW);

    if (hasSub) {
      ctx.font = '800 44px "Pretendard", "Malgun Gothic", sans-serif';
      ctx.lineWidth = 5;
      ctx.strokeText(opts.subtitle, textCenterX, pad + boxH * 0.74, maxTextW);
      ctx.fillStyle = "#e2e8f0";
      ctx.fillText(opts.subtitle, textCenterX, pad + boxH * 0.74, maxTextW);
    }
    ctx.restore();
  }

  function configureUiCanvasTexture(tex) {
    if (!tex || typeof THREE === "undefined") return tex;
    tex.generateMipmaps = false;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    return tex;
  }

  function createOverheadBannerSprite(opts = {}) {
    const canvas = document.createElement("canvas");
    canvas.width = opts.canvasW || 768;
    canvas.height = opts.canvasH || 204;
    const ctx = canvas.getContext("2d");
    const normOpts = {
      text: opts.text || "",
      subtitle: opts.subtitle || "",
      accentColor: opts.accentColor || "#fffbeb",
      bgColor: opts.bgColor || "rgba(20, 16, 40, 0.92)",
      borderColor: opts.borderColor || "#fbbf24",
    };
    drawOverheadBannerCanvas(canvas, ctx, normOpts);

    const tex = configureUiCanvasTexture(new THREE.CanvasTexture(canvas));
    tex.needsUpdate = true;
    const mat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.position.set(opts.x || 0, opts.y != null ? opts.y : 4.1, opts.z || 0);
    sprite.scale.set((opts.w || 4.8) * 1.28, (opts.h || 1.15) * 1.34, 1);
    sprite.renderOrder = opts.renderOrder != null ? opts.renderOrder : 999;
    sprite.userData = { canvas, ctx, tex, opts: normOpts, _lastKey: `${normOpts.text}|${normOpts.subtitle}|${normOpts.accentColor}|${normOpts.borderColor}`, _lastDrawTs: 0 };
    return sprite;
  }

  function updateOverheadBannerSprite(sprite, text, accentColor, subtitle, borderColor, throttleMs = 0) {
    if (!sprite || !sprite.userData || !sprite.userData.canvas) return;
    const u = sprite.userData;
    const nextText = text != null ? String(text) : u.opts.text;
    const nextSub = subtitle !== undefined ? String(subtitle) : u.opts.subtitle;
    const nextAcc = accentColor || u.opts.accentColor;
    const nextBorder = borderColor || u.opts.borderColor;
    const key = `${nextText}|${nextSub}|${nextAcc}|${nextBorder}`;
    if (key === u._lastKey) return;
    const now = typeof performance !== "undefined" ? performance.now() : Date.now();
    if (throttleMs > 0 && u._lastDrawTs && now - u._lastDrawTs < throttleMs) return;
    u._lastDrawTs = now;
    u._lastKey = key;
    u.opts.text = nextText;
    u.opts.subtitle = nextSub;
    u.opts.accentColor = nextAcc;
    u.opts.borderColor = nextBorder;
    drawOverheadBannerCanvas(u.canvas, u.ctx, u.opts);
    if (u.tex) u.tex.needsUpdate = true;
  }

  function createZoneHeaderBanner(title, subtitle = "", x = 0, y = 5.4, z = 0, accentColor = "#fffbeb", borderColor = "#f59e0b") {
    return createOverheadBannerSprite({
      text: title,
      subtitle,
      x,
      y,
      z,
      w: 7.2,
      h: 1.65,
      canvasW: 768,
      canvasH: 184,
      accentColor,
      bgColor: "rgba(16, 12, 32, 0.94)",
      borderColor,
      renderOrder: 1000,
    });
  }

  function createDistrictPlatform(opts = {}) {
    const theme = opts.theme || "alchemy";
    const x = opts.x || 0;
    const z = opts.z || 0;
    const w = opts.w || 14;
    const d = opts.d || 11;
    const root = new THREE.Group();
    root.position.set(x, 0, z);

    const palettes = {
      alchemy: { fill: "#4a2570", rim: "#f1c40f", sub: "#9b59b6", hex: 0x9b59b6 },
      defense: { fill: "#23395d", rim: "#00e5ff", sub: "#2980b9", hex: 0x00e5ff },
      training: { fill: "#1b5e3a", rim: "#a3ffcb", sub: "#2ecc71", hex: 0x2ecc71 },
      factory: { fill: "#5c2e1f", rim: "#fbbf24", sub: "#e67e22", hex: 0xe67e22 },
      guild: { fill: "#145352", rim: "#f9e79f", sub: "#1abc9c", hex: 0x1abc9c },
    };
    const pal = palettes[theme] || palettes.alchemy;

    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = pal.fill;
    ctx.fillRect(0, 0, 512, 512);

    ctx.strokeStyle = "rgba(255,255,255,0.08)";
    ctx.lineWidth = 4;
    for (let i = 64; i < 512; i += 64) {
      ctx.beginPath(); ctx.moveTo(i, 16); ctx.lineTo(i, 496); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(16, i); ctx.lineTo(496, i); ctx.stroke();
    }

    ctx.strokeStyle = pal.sub;
    ctx.lineWidth = 22;
    ctx.strokeRect(14, 14, 484, 484);
    ctx.strokeStyle = pal.rim;
    ctx.lineWidth = 7;
    ctx.strokeRect(24, 24, 464, 464);

    if (theme === "alchemy") {
      ctx.strokeStyle = "rgba(241, 196, 15, 0.55)";
      ctx.lineWidth = 6;
      ctx.beginPath(); ctx.arc(256, 256, 175, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(256, 256, 128, 0, Math.PI * 2); ctx.stroke();
    } else if (theme === "factory") {
      ctx.fillStyle = "rgba(251, 191, 36, 0.65)";
      for (const ax of [128, 256, 384]) {
        ctx.beginPath();
        ctx.moveTo(ax, 380);
        ctx.lineTo(ax - 24, 420);
        ctx.lineTo(ax + 24, 420);
        ctx.closePath();
        ctx.fill();
      }
    }

    const tex = new THREE.CanvasTexture(canvas);
    const slab = new THREE.Mesh(
      new THREE.PlaneGeometry(w, d),
      new THREE.MeshBasicMaterial({ map: tex, transparent: false })
    );
    slab.rotation.x = -Math.PI * 0.5;
    slab.position.y = 0.016;
    root.add(slab);

    if (theme === "defense") {
      const stoneMat = chibi().makeToonMat(0x334155);
      const cyanMat = chibi().makeToonMat(0x00e5ff, { emissive: 0x0ea5e9, emissiveIntensity: 0.55 });
      for (const [cx, cz] of [[-w * 0.46, -d * 0.45], [w * 0.46, -d * 0.45], [-w * 0.46, d * 0.45], [w * 0.46, d * 0.45]]) {
        chibi().addOutlinedMesh(root, new THREE.CylinderGeometry(0.38, 0.46, 1.35, 6), stoneMat, { pos: [cx, 0.68, cz] });
        chibi().addOutlinedMesh(root, new THREE.OctahedronGeometry(0.28, 0), cyanMat, { pos: [cx, 1.58, cz] });
      }
    }
    return root;
  }

  function createVillageGate(x = 24.0, z = 0.0, badgeText = "🏰 동쪽 수호 성문") {
    if (typeof THREE !== "undefined") {
      const root = new THREE.Group();
      root.position.set(x, 0, z);
      addAo(root, { w: 3.6, d: 11.6, yOffset: 0.025 });

      const getTex = (name, rx, ry) => (
        typeof window !== "undefined" && window.Engine && typeof window.Engine.getCocTexture === "function"
          ? window.Engine.getCocTexture(name, rx, ry)
          : null
      );
      const stoneBmp = getTex("coc_stone_bump", 1, 1);
      const ironTex = getTex("coc_forged_iron", 1, 1);
      const woodPlk = getTex("coc_wood_plank", 1, 1);

      const wallStoneMat = new THREE.MeshStandardMaterial({
        color: 0x8f8a7c,
        bumpMap: stoneBmp || null,
        bumpScale: 0.04,
        roughness: 0.88,
        metalness: 0.05,
      });
      const darkStoneMat = new THREE.MeshStandardMaterial({
        color: 0x5c6066,
        bumpMap: stoneBmp || null,
        bumpScale: 0.045,
        roughness: 0.90,
        metalness: 0.06,
      });
      const capStoneMat = new THREE.MeshStandardMaterial({
        color: 0xa69f8a,
        bumpMap: stoneBmp || null,
        bumpScale: 0.03,
        roughness: 0.82,
        metalness: 0.05,
      });
      const ironMat = new THREE.MeshStandardMaterial({
        color: ironTex ? 0x525866 : 0x353a45,
        map: ironTex || null,
        roughness: 0.45,
        metalness: 0.72,
      });
      const timberMat = new THREE.MeshStandardMaterial({
        color: 0x5c3e26,
        map: woodPlk || null,
        roughness: 0.86,
        metalness: 0.04,
      });
      const emberMat = new THREE.MeshBasicMaterial({ color: 0xf97316 });

      const addBox = (parent, w, h, d, mat, px, py, pz, rx = 0, ry = 0, rz = 0) => {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
        mesh.position.set(px, py, pz);
        if (rx || ry || rz) mesh.rotation.set(rx, ry, rz);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        parent.add(mesh);
        return mesh;
      };

      // Centerline x_local = 0.2 matches world x = 18.2 (the East perimeter wall)
      const cx = 0.2;

      // 1) Seamless North & South Curtain Wall Wings connecting top-to-bottom with East Wall
      // North wing (z = -6.4 .. -3.8)
      addBox(root, 0.88, 0.28, 2.8, capStoneMat, cx, 0.14, -5.0);
      addBox(root, 0.76, 1.05, 2.7, wallStoneMat, cx, 0.78, -5.0);
      addBox(root, 0.86, 0.22, 2.75, darkStoneMat, cx, 1.38, -5.0);
      // Stepped rampart merlons on North wing
      addBox(root, 0.34, 0.34, 0.46, darkStoneMat, cx + 0.22, 1.65, -5.55);
      addBox(root, 0.34, 0.34, 0.46, darkStoneMat, cx + 0.22, 1.65, -4.65);

      // South wing (z = +3.8 .. +5.8)
      addBox(root, 0.88, 0.28, 2.2, capStoneMat, cx, 0.14, 4.75);
      addBox(root, 0.76, 1.05, 2.1, wallStoneMat, cx, 0.78, 4.75);
      addBox(root, 0.86, 0.22, 2.15, darkStoneMat, cx, 1.38, 4.75);
      addBox(root, 0.34, 0.34, 0.46, darkStoneMat, cx + 0.22, 1.65, 5.25);
      addBox(root, 0.34, 0.34, 0.46, darkStoneMat, cx + 0.22, 1.65, 4.45);

      // 2) Twin Heavy Square Stone Bastion Towers (z = -3.65 and z = +3.65)
      [-3.65, 3.65].forEach((tz) => {
        const tower = new THREE.Group();
        tower.position.set(cx, 0, tz);
        // Heavy battered base plinth
        addBox(tower, 2.05, 0.56, 2.05, darkStoneMat, 0, 0.28, 0);
        // Main rugged masonry tower shaft
        addBox(tower, 1.72, 2.65, 1.72, wallStoneMat, 0, 1.88, 0);
        // Horizontal stone & iron reinforcement bands
        addBox(tower, 1.82, 0.20, 1.82, darkStoneMat, 0, 1.65, 0);
        addBox(tower, 1.80, 0.14, 1.80, ironMat, 0, 2.55, 0);
        // Corbelled parapet ledge & dark oak floor deck
        addBox(tower, 1.98, 0.36, 1.98, darkStoneMat, 0, 3.36, 0);
        addBox(tower, 1.56, 0.16, 1.56, timberMat, 0, 3.58, 0);
        // Chunky castle battlements (8 merlons around tower top)
        [
          [-0.82, -0.82], [0, -0.82], [0.82, -0.82],
          [-0.82, 0],                 [0.82, 0],
          [-0.82, 0.82],  [0, 0.82],  [0.82, 0.82],
        ].forEach(([mx, mz]) => {
          addBox(tower, 0.34, 0.42, 0.34, capStoneMat, mx, 3.74, mz);
        });
        // Iron wall torch on the east (outer siege) face
        addBox(tower, 0.26, 0.12, 0.12, ironMat, 0.96, 2.10, 0);
        addBox(tower, 0.14, 0.32, 0.14, ironMat, 1.08, 2.22, 0);
        addBox(tower, 0.16, 0.18, 0.16, emberMat, 1.08, 2.44, 0);
        root.add(tower);
      });

      // 3) Heavy Timber & Iron Gate Jambs + Threshold Sill
      addBox(root, 1.32, 0.14, 6.2, darkStoneMat, cx, 0.07, 0);
      addBox(root, 0.24, 0.16, 5.6, ironMat, cx + 0.32, 0.09, 0);
      [-2.62, 2.62].forEach((jz) => {
        addBox(root, 0.84, 2.55, 0.42, timberMat, cx, 1.32, jz);
        addBox(root, 0.90, 0.18, 0.48, ironMat, cx, 0.72, jz);
        addBox(root, 0.90, 0.18, 0.48, ironMat, cx, 1.92, jz);
      });

      // 4) Heavy Overhead Gatehouse Bridge & Battlements spanning z = -3.0 .. +3.0
      addBox(root, 1.12, 0.36, 5.8, timberMat, cx, 2.68, 0);
      addBox(root, 1.28, 0.76, 6.0, wallStoneMat, cx, 3.22, 0);
      addBox(root, 1.44, 0.22, 6.1, darkStoneMat, cx, 3.68, 0);
      // Front & rear stone merlons along the overhead bridge
      [-2.1, -1.05, 0, 1.05, 2.1].forEach((mz) => {
        addBox(root, 0.28, 0.36, 0.46, capStoneMat, cx + 0.56, 3.94, mz);
        addBox(root, 0.28, 0.36, 0.46, capStoneMat, cx - 0.56, 3.94, mz);
      });
      // Center forged-iron fortress crest plate
      addBox(root, 1.36, 0.62, 0.96, ironMat, cx, 3.22, 0);

      // 5) Rugged Forged-Iron Portcullis Grate (suspended in upper archway so hero passes freely)
      const portcullis = new THREE.Group();
      for (let pz = -2.1; pz <= 2.11; pz += 0.6) {
        addBox(portcullis, 0.10, 0.82, 0.10, ironMat, cx + 0.24, 2.16, pz);
      }
      addBox(portcullis, 0.12, 0.10, 5.0, ironMat, cx + 0.24, 2.38, 0);
      addBox(portcullis, 0.12, 0.10, 5.0, ironMat, cx + 0.24, 1.92, 0);
      root.add(portcullis);

      // Subtle iron-blue siege energy barrier plane (attack flash feedback + compatibility)
      const barrierMat = new THREE.MeshBasicMaterial({
        color: 0x64748b,
        transparent: true,
        opacity: 0.12,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const barrierMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.25, 2.5), barrierMat);
      barrierMesh.position.set(cx + 0.35, 1.30, 0);
      barrierMesh.scale.z = 5.4;
      barrierMesh.rotation.y = Math.PI * 0.5;
      root.add(barrierMesh);

      // 6) 3-Stage Rugged Fortress Reinforcement Subgroups (Wall Lv.2 / Lv.3 / Lv.4+)
      const tier1Group = new THREE.Group();
      tier1Group.visible = false;
      [-3.65, 3.65].forEach((tz) => {
        addBox(tier1Group, 1.88, 0.42, 1.88, ironMat, cx, 0.92, tz);
        addBox(tier1Group, 1.88, 0.28, 1.88, ironMat, cx, 2.95, tz);
      });
      addBox(tier1Group, 1.38, 0.16, 5.8, ironMat, cx, 2.86, 0);
      root.add(tier1Group);

      const tier2Group = new THREE.Group();
      tier2Group.visible = false;
      [-3.65, 3.65].forEach((tz) => {
        const sign = tz < 0 ? -1 : 1;
        // Heavy stone buttress & iron roof brazier
        addBox(tier2Group, 1.75, 1.65, 0.48, darkStoneMat, cx, 0.85, tz + sign * 1.18);
        addBox(tier2Group, 0.54, 0.28, 0.54, ironMat, cx, 3.80, tz);
        addBox(tier2Group, 0.34, 0.26, 0.34, emberMat, cx, 4.02, tz);
      });
      root.add(tier2Group);

      const tier3Group = new THREE.Group();
      tier3Group.visible = false;
      [-3.65, 3.65].forEach((tz) => {
        // Elevated stone watchtower turret crown
        addBox(tier3Group, 1.24, 0.92, 1.24, darkStoneMat, cx, 4.10, tz);
        addBox(tier3Group, 1.36, 0.22, 1.36, ironMat, cx, 4.62, tz);
      });
      [-1.55, 0, 1.55].forEach((sz) => {
        addBox(tier3Group, 1.48, 0.42, 0.54, ironMat, cx, 3.55, sz);
      });
      root.add(tier3Group);

      const hpBarGroup = new THREE.Group();
      hpBarGroup.position.set(cx, 4.75, 0);
      const barBg = new THREE.Mesh(
        new THREE.BoxGeometry(5.36, 0.34, 0.36),
        new THREE.MeshBasicMaterial({ color: 0x161224 })
      );
      hpBarGroup.add(barBg);
      const hpFillPivot = new THREE.Group();
      hpFillPivot.position.set(-2.6, 0.06, 0);
      const barFg = new THREE.Mesh(
        new THREE.BoxGeometry(5.2, 0.24, 0.40),
        new THREE.MeshBasicMaterial({ color: 0x4ade80 })
      );
      barFg.position.set(2.6, 0, 0);
      hpFillPivot.add(barFg);
      hpBarGroup.add(hpFillPivot);
      root.add(hpBarGroup);

      let bannerSprite = null;
      if (badgeText) {
        bannerSprite = createOverheadBannerSprite({
          text: badgeText,
          x: cx,
          y: 5.85,
          z: 0,
          w: 5.0,
          h: 1.15,
          accentColor: "#e2e8f0",
          borderColor: "#94a3b8",
          renderOrder: 999,
        });
        root.add(bannerSprite);
      }

      return {
        root,
        portcullis,
        tier1Group,
        tier2Group,
        tier3Group,
        barrierMesh,
        barrierMat,
        hpFillPivot,
        hpFgMesh: barFg,
        bannerSprite,
        isHD2D: true,
        tier: 0,
        _phase: 0,
      };
    }

    const gate = chibi().createVillageGate();
    gate.root.position.set(x, 0, z);
    if (badgeText) {
      const sprite = createOverheadBannerSprite({
        text: badgeText,
        x: 0,
        y: 4.5,
        z: 0,
        w: 5.0,
        h: 1.15,
        accentColor: "#e2e8f0",
        borderColor: "#94a3b8",
        renderOrder: 999,
      });
      gate.root.add(sprite);
      gate.bannerSprite = sprite;
    }
    return gate;
  }

  function createSouthResourceGate(x = 0.0, z = 20.0, badgeText = "⛏️ 남쪽 자원 채집 출입구") {
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    const matWood = chibi().makeToonMat(0x8c562c);
    const matStone = chibi().makeToonMat(0x7c86a8);
    const matLeaf = chibi().makeToonMat(0x4ade80);
    const matGold = chibi().makeToonMat(0xfacc15, { emissive: 0xd97706, emissiveIntensity: 0.25 });

    [-4.2, 4.2].forEach((px) => {
      const post = new THREE.Group();
      post.position.set(px, 0, 0);
      chibi().addOutlinedMesh(post, new THREE.BoxGeometry(0.92, 0.36, 0.92), matStone, { pos: [0, 0.18, 0] });
      chibi().addOutlinedMesh(post, new THREE.CylinderGeometry(0.26, 0.34, 1.95, 8), matWood, { pos: [0, 1.25, 0] });
      chibi().addOutlinedMesh(post, new THREE.ConeGeometry(0.64, 0.56, 6), matLeaf, { pos: [0, 2.45, 0] });
      chibi().addOutlinedMesh(post, new THREE.OctahedronGeometry(0.20, 0), matGold, { pos: [0, 2.86, 0] });
      group.add(post);
    });
    if (badgeText) {
      const sprite = createOverheadBannerSprite({
        text: badgeText,
        x: 0,
        y: 4.1,
        z: 0,
        w: 5.2,
        h: 1.15,
        accentColor: "#dcfce7",
        borderColor: "#4ade80",
        renderOrder: 999,
      });
      group.add(sprite);
      group.userData.bannerSprite = sprite;
    }
    return group;
  }

  function updateVillageGateTier(gate, tier) {
    if (gate && gate.isHD2D) {
      const t = Math.max(0, Math.min(3, Math.floor(Number(tier) || 0)));
      gate.tier = t;
      if (gate.tier1Group) gate.tier1Group.visible = t >= 1;
      if (gate.tier2Group) gate.tier2Group.visible = t >= 2;
      if (gate.tier3Group) gate.tier3Group.visible = t >= 3;
      const tierColors = [0x64748b, 0x94a3b8, 0xd97706, 0xf59e0b];
      if (gate.barrierMat) {
        gate.barrierMat.color.setHex(tierColors[t] || 0x64748b);
        gate.barrierMat.opacity = 0.10 + t * 0.03;
      }
      return;
    }
    return chibi().updateVillageGateTier(gate, tier);
  }

  function animateVillageGate(gate, underAttack, dt) {
    if (gate && gate.isHD2D) {
      gate._phase = (gate._phase || 0) + (dt || 0.016);
      if (gate.barrierMat) {
        gate.barrierMat.opacity = (underAttack ? 0.28 : 0.10) + Math.sin(gate._phase * 4) * 0.04;
      }
      return;
    }
    return chibi().animateVillageGate(gate, underAttack, dt);
  }

  const CATEGORY_SPRITE_BY_KIND = {
    alchemy_lab: "energy_lab",
    automation_guild: "fairy_shrine",
  };

  function createCategoryBuilding(kind, x = 0, z = 0, badgeText = "", accentHex = "#ffd56b") {
    const SR = sr();
    const assetId = CATEGORY_SPRITE_BY_KIND[kind];
    if (SR && assetId && typeof THREE !== "undefined") {
      const root = new THREE.Group();
      root.position.set(x, 0, z);
      const isLab = kind === "alchemy_lab";
      addAo(root, isLab ? 2.7 : 2.4, 0.025);
      const visualRoot = new THREE.Group();
      const sprite = SR.createBillboardSprite(assetId, {
        w: isLab ? 5.45 : 4.85,
        h: isLab ? 5.45 : 4.85,
        anchorY: 0.06,
      });
      visualRoot.add(sprite);
      root.add(visualRoot);

      let bannerSprite = null;
      if (badgeText) {
        bannerSprite = createOverheadBannerSprite({
          text: badgeText,
          x: 0,
          y: 5.75,
          z: 0,
          w: 3.9,
          h: 0.92,
          accentColor: accentHex,
          borderColor: accentHex,
          renderOrder: 999,
        });
        root.add(bannerSprite);
      }
      return { root, visualRoot, sprite, bannerSprite, isHD2D: true, kind, _animTime: 0 };
    }

    const bld = (cocBld() && (kind === "alchemy_lab" || kind === "automation_guild"))
      ? cocBld().createCategoryBuilding(kind)
      : chibi().createCategoryBuilding(kind);
    bld.root.position.set(x, 0, z);
    if (badgeText) {
      const sprite = createOverheadBannerSprite({
        text: badgeText,
        x: 0,
        y: 5.6,
        z: 0,
        w: 3.9,
        h: 0.92,
        accentColor: accentHex,
        borderColor: accentHex,
        renderOrder: 999,
      });
      bld.root.add(sprite);
      bld.bannerSprite = sprite;
    }
    return bld;
  }

  function updateAlchemyLabTier(lab, tier) {
    if (lab && lab.isHD2D && lab.sprite) {
      const t = Math.max(0, Math.min(3, Number(tier) || 0));
      const sz = 5.45 * (1 + t * 0.03);
      lab.sprite.userData._baseW = sz;
      lab.sprite.userData._baseH = sz;
      return;
    }
    return chibi().updateAlchemyLabTier(lab, tier);
  }

  function animateCategoryBuilding(building, dt) {
    if (building && building.isHD2D && sr()) {
      return sr().animateBuildingSprite(building, true, dt);
    }
    return chibi().animateCategoryBuilding(building, dt);
  }

  // ---------------------------------------------------------------------------
  // Open Chibi Market Counter (ZERO overhead tent roofs -> Never occludes player!)
  // & High-Contrast Floor Apron Labels ("📦 광석 파는 곳" vs "💵 돈 받는 곳")
  // ---------------------------------------------------------------------------
  function createFloorApronBanner(w = 2.6, text = "", borderColor = "#ffffff", bgColor = "rgba(18, 26, 48, 0.92)") {
    if (!text) return null;
    let tex = null;
    if (typeof document !== "undefined") {
      const W = 512;
      const H = 160;
      const canvas = document.createElement("canvas");
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.clearRect(0, 0, W, H);
        roundRectPath(ctx, 10, 12, W - 20, H - 24, 28);
        ctx.fillStyle = bgColor;
        ctx.fill();
        ctx.lineWidth = 10;
        ctx.strokeStyle = borderColor;
        ctx.stroke();

        ctx.font = "900 54px Jua, Pretendard Variable, Apple SD Gothic Neo, system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.lineWidth = 8;
        ctx.strokeStyle = "rgba(10, 12, 24, 0.95)";
        ctx.strokeText(text, W * 0.5, H * 0.52);
        ctx.fillStyle = "#ffffff";
        ctx.fillText(text, W * 0.5, H * 0.52);

        tex = new THREE.CanvasTexture(canvas);
        if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
        else if (THREE.sRGBEncoding) tex.encoding = THREE.sRGBEncoding;
        tex.needsUpdate = true;
      }
    }
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      map: tex,
      transparent: true,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.92), mat);
    mesh.rotation.x = -Math.PI * 0.5;
    return mesh;
  }

  function createSalesStall(x = -16.5, z = 0.5, badgeText = "🏛️ 원석 교역소") {
    const SR = sr();
    if (SR && typeof THREE !== "undefined") {
      const root = new THREE.Group();
      root.position.set(x, 0, z);
      addAo(root, 2.45, 0.025);
      const visualRoot = new THREE.Group();
      const sprite = SR.createBillboardSprite("sales_stall", {
        w: 4.75,
        h: 4.75,
        anchorY: 0.06,
      });
      visualRoot.add(sprite);
      root.add(visualRoot);

      const stockAnchor = new THREE.Group();
      stockAnchor.position.set(0.35, 1.08, 0);
      root.add(stockAnchor);

      let bannerSprite = null;
      if (badgeText) {
        bannerSprite = createOverheadBannerSprite({
          text: badgeText,
          x: 0,
          y: 5.55,
          z: 0,
          w: 3.7,
          h: 0.88,
          accentColor: "#e0f2fe",
          borderColor: "#38bdf8",
          renderOrder: 999,
        });
        root.add(bannerSprite);
      }
      return { root, visualRoot, sprite, stockAnchor, bannerSprite, isHD2D: true, _animTime: 0 };
    }
    if (cocBld() && typeof cocBld().createOreMarketBuilding === "function") {
      const bld = cocBld().createOreMarketBuilding();
      bld.root.position.set(x, 0, z);
      if (badgeText) {
        const sprite = createOverheadBannerSprite({
          text: badgeText,
          x: 0,
          y: 5.4,
          z: 0,
          w: 3.7,
          h: 0.88,
          accentColor: "#e0f2fe",
          borderColor: "#38bdf8",
          renderOrder: 999,
        });
        bld.root.add(sprite);
        bld.bannerSprite = sprite;
      }
      return bld;
    }
    const root = new THREE.Group();
    root.position.set(x, 0, z);
    if (typeof window !== "undefined" && window.Engine && typeof window.Engine.addContactAO === "function") {
      window.Engine.addContactAO(root, 2.0, 0.025);
    }

    const visualRoot = new THREE.Group();
    root.add(visualRoot);

    // Low-profile Open Oak Market Counter (CoC Timber texture + bright cream slab)
    const timberTex = typeof window !== "undefined" && window.Engine && window.Engine.getCocTexture
      ? window.Engine.getCocTexture("coc_timber", 1, 1)
      : null;
    const matWood = chibi().makeToonMat(timberTex ? 0xe5b27a : 0x9b6234, { map: timberTex, mapKey: "coc_timber_stall" });
    const matCounterTop = chibi().makeToonMat(0xf5dfba);
    const matStripes = chibi().makeToonMat(0x38bdf8);
    const matGold = chibi().makeToonMat(0xfacc15);

    chibi().addOutlinedMesh(visualRoot, new THREE.BoxGeometry(2.95, 0.92, 1.75), matWood, {
      pos: [0, 0.46, 0],
      castShadow: true,
      receiveShadow: true,
      outlineScale: 1.035,
    });
    chibi().addOutlinedMesh(visualRoot, new THREE.BoxGeometry(3.15, 0.14, 1.92), matCounterTop, {
      pos: [0, 0.98, 0],
      castShadow: true,
      receiveShadow: true,
      outlineScale: 1.03,
    });
    chibi().addOutlinedMesh(visualRoot, new THREE.BoxGeometry(2.8, 0.24, 0.10), matStripes, {
      pos: [0, 0.72, 0.89],
      castShadow: false,
      outline: false,
    });
    // Low side sample barrel & glowing signpost totem on West back-corner (max y = 1.25m)
    chibi().addOutlinedMesh(visualRoot, new THREE.BoxGeometry(0.85, 0.22, 0.65), matGold, {
      pos: [-0.8, 1.15, -0.35],
      castShadow: false,
      outlineScale: 1.04,
    });

    if (badgeText) {
      const sprite = createOverheadBannerSprite({
        text: badgeText,
        x: 0,
        y: 3.85,
        z: 0,
        w: 4.5,
        h: 1.05,
        accentColor: "#e0f2fe",
        borderColor: "#38bdf8",
        renderOrder: 999,
      });
      root.add(sprite);
    }

    const stockAnchor = new THREE.Group();
    stockAnchor.position.set(0.35, 1.08, 0);
    root.add(stockAnchor);

    return { root, visualRoot, stockAnchor };
  }

  function createGemPedestal(x = -10.4, z = 0.4, badgeText = "💰 돈 받는 곳") {
    const root = new THREE.Group();
    root.position.set(x, 0, z);

    const visualRoot = new THREE.Group();
    root.add(visualRoot);

    // Stepped Sturdy 3x3 Cash Collection Platform Base (CoC 보물 수금대)
    const stoneAlb = typeof window !== "undefined" && window.Engine && window.Engine.getCocTexture ? window.Engine.getCocTexture("coc_stone_albedo", 1, 1) : null;
    const goldTex = typeof window !== "undefined" && window.Engine && window.Engine.getCocTexture ? window.Engine.getCocTexture("coc_brushed_gold", 1, 1) : null;
    const baseMat = new THREE.MeshStandardMaterial({
      color: stoneAlb ? 0x8ea894 : 0x264d36,
      map: stoneAlb || null,
      roughness: 0.78,
      metalness: 0.08,
    });
    const rimMat = chibi().makeToonMat(0x2ecc71, { emissive: 0x16a34a, emissiveIntensity: 0.30 });
    const goldMat = new THREE.MeshStandardMaterial({
      color: goldTex ? 0xffffff : 0xf7cb4d,
      map: goldTex || null,
      roughness: 0.28,
      metalness: 0.84,
      emissive: 0xd97706,
      emissiveIntensity: 0.16,
    });
    const gemCapMat = chibi().makeToonMat(0x4ade80, { emissive: 0x22c55e, emissiveIntensity: 0.55 });

    // Lower stepped stone foundation + upper deck
    chibi().addOutlinedMesh(visualRoot, new THREE.BoxGeometry(2.72, 0.14, 2.42), baseMat, {
      pos: [0, 0.07, 0],
      castShadow: true,
      receiveShadow: true,
      outlineScale: 1.02,
    });
    chibi().addOutlinedMesh(visualRoot, new THREE.BoxGeometry(2.48, 0.16, 2.18), baseMat, {
      pos: [0, 0.20, 0],
      castShadow: true,
      receiveShadow: true,
      outlineScale: 1.02,
    });
    const innerPad = new THREE.Mesh(new THREE.BoxGeometry(2.18, 0.05, 1.88), rimMat);
    innerPad.position.set(0, 0.285, 0);
    visualRoot.add(innerPad);
    // Brushed-gold perimeter trim bars
    for (const [bx, bz, bw, bd] of [
      [0, 1.02, 2.38, 0.12],
      [0, -1.02, 2.38, 0.12],
      [-1.16, 0, 0.12, 2.12],
      [1.16, 0, 0.12, 2.12],
    ]) {
      const trim = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.07, bd), goldMat);
      trim.position.set(bx, 0.295, bz);
      visualRoot.add(trim);
    }

    // 4 Corner Ornate Golden Coin Pillars with Emerald Finial Gems
    const pillarGeo = new THREE.CylinderGeometry(0.11, 0.14, 0.44, 10);
    const capCoinGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.07, 12);
    const gemFinialGeo = new THREE.OctahedronGeometry(0.09, 0);
    for (const [px, pz] of [[-1.08, -0.92], [1.08, -0.92], [-1.08, 0.92], [1.08, 0.92]]) {
      chibi().addOutlinedMesh(visualRoot, pillarGeo, baseMat, { pos: [px, 0.39, pz], outlineScale: 1.05 });
      chibi().addOutlinedMesh(visualRoot, capCoinGeo, goldMat, { pos: [px, 0.63, pz], outlineScale: 1.06 });
      const gf = new THREE.Mesh(gemFinialGeo, gemCapMat);
      gf.position.set(px, 0.74, pz);
      visualRoot.add(gf);
    }

    // Pulsing Emerald Floor Ring around Cash Pedestal
    const glowRing = new THREE.Mesh(
      new THREE.RingGeometry(1.42, 1.66, 28),
      new THREE.MeshBasicMaterial({ color: 0x4ade80, side: THREE.DoubleSide, transparent: true, opacity: 0.28, depthWrite: false })
    );
    glowRing.rotation.x = -Math.PI * 0.5;
    glowRing.position.y = 0.032;
    root.add(glowRing);

    // 3x3 Tall Cash Bundle Skyscraper Anchor
    const stackAnchor = new THREE.Group();
    stackAnchor.position.set(0, 0.27, 0);
    root.add(stackAnchor);

    if (sr()) {
      const pedSprite = sr().createBillboardSprite("gem_pedestal", {
        w: 1.65,
        h: 1.65,
        anchorY: 0.06,
      });
      pedSprite.position.set(0, 0.26, -0.82);
      visualRoot.add(pedSprite);
    }

    // Fixed Overhead Mini Sign ("💰 돈 받는 곳" etc.) so empty/full cash pedestals are always clear
    const labelSprite = createOverheadBannerSprite({
      text: badgeText,
      accentColor: "#bbf7d0",
      borderColor: "#4ade80",
      x: 0,
      y: 1.32,
      z: 0,
      w: 3.1,
      h: 0.74,
      renderOrder: 998,
    });
    root.add(labelSprite);

    // Overhead Dynamic Cash Amount Badge (visible when cash > 0)
    const amountSprite = createOverheadBannerSprite({
      text: "",
      accentColor: "#fef08a",
      borderColor: "#4ade80",
      x: 0,
      y: 2.05,
      z: 0,
      w: 2.7,
      h: 0.70,
      renderOrder: 999,
    });
    amountSprite.visible = false;
    root.add(amountSprite);

    return { root, visualRoot, stackAnchor, amountSprite, labelSprite, glowRing };
  }

  function createShowcaseCounter({ x = -7.6, z = -11.4, kind = "jewel", accentColor = 0xc56bff } = {}) {
    const root = new THREE.Group();
    root.position.set(x, 0, z);

    const visualRoot = new THREE.Group();
    root.add(visualRoot);

    const baseColor = kind === "jewel" ? 0x5c367a : 0x2f685a;
    const topColor = kind === "jewel" ? 0xe7c6ff : 0xc7ffea;
    const matBase = chibi().makeToonMat(baseColor);
    const matTop = chibi().makeToonMat(topColor);
    const matAccent = chibi().makeToonMat(accentColor, { emissive: accentColor, emissiveIntensity: 0.25 });

    chibi().addOutlinedMesh(visualRoot, new THREE.BoxGeometry(2.55, 0.88, 1.85), matBase, {
      pos: [0, 0.44, 0],
      castShadow: true,
      receiveShadow: true,
      outlineScale: 1.035,
    });
    chibi().addOutlinedMesh(visualRoot, new THREE.BoxGeometry(2.68, 0.14, 1.98), matTop, {
      pos: [0, 0.95, 0],
      castShadow: true,
      receiveShadow: true,
      outlineScale: 1.03,
    });
    chibi().addOutlinedMesh(visualRoot, new THREE.BoxGeometry(2.36, 0.16, 0.12), matAccent, {
      pos: [0, 0.72, 0.94],
      castShadow: false,
      outline: false,
    });

    const stockAnchor = new THREE.Group();
    stockAnchor.position.set(0, 1.05, 0);
    root.add(stockAnchor);

    return { root, visualRoot, stockAnchor };
  }

  function createResourceNode(kind, x, z) {
    const root = new THREE.Group();
    root.position.set(x, 0, z);
    if (typeof window !== "undefined" && window.Engine && typeof window.Engine.addContactAO === "function") {
      window.Engine.addContactAO(root, 1.05, 0.024);
    }

    const visualRoot = new THREE.Group();
    root.add(visualRoot);

    const V10_NODES = {
      ore: { ring: 0x3b82f6, build: () => {
        const rockDark = chibi().makeToonMat(0x3a4458);
        const rockMid = chibi().makeToonMat(0x526078);
        const mossMat = chibi().makeToonMat(0x3a823c);
        const veinMain = new THREE.MeshStandardMaterial({
          color: 0x38bdf8,
          emissive: 0x0284c7,
          emissiveIntensity: 0.46,
          roughness: 0.18,
          metalness: 0.65,
        });
        const veinBright = new THREE.MeshStandardMaterial({
          color: 0x93c5fd,
          emissive: 0x3b82f6,
          emissiveIntensity: 0.58,
          roughness: 0.14,
          metalness: 0.72,
        });
        // Rugged layered basalt boulder cluster
        chibi().addOutlinedMesh(visualRoot, new THREE.DodecahedronGeometry(0.72, 0), rockDark, { pos: [0, 0.36, 0], scale: [1.22, 0.72, 1.15] });
        chibi().addOutlinedMesh(visualRoot, new THREE.DodecahedronGeometry(0.46, 0), rockMid, { pos: [-0.40, 0.28, 0.28], rot: [0.4, 0.8, 0.2], scale: [1.08, 0.78, 1.0] });
        chibi().addOutlinedMesh(visualRoot, new THREE.DodecahedronGeometry(0.36, 0), rockMid, { pos: [0.42, 0.24, -0.22], rot: [-0.3, 0.5, 0.4], scale: [1.0, 0.7, 1.1] });
        // Mossy base tuft
        const moss = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22, 0), mossMat);
        moss.position.set(0.36, 0.14, 0.38);
        moss.scale.set(1.2, 0.55, 1.1);
        visualRoot.add(moss);
        // 5 angled faceted cobalt/cyan metallic crystal shards
        const shards = [
          [0.02, 0.88, 0.02, 0.26, 0.78, 0.08, 0.2, -0.06, veinBright],
          [-0.26, 0.68, 0.18, 0.18, 0.56, 0.28, 0.5, 0.32, veinMain],
          [0.28, 0.66, 0.16, 0.19, 0.58, 0.22, -0.4, -0.34, veinMain],
          [-0.14, 0.62, -0.26, 0.16, 0.50, -0.32, 0.3, 0.18, veinMain],
          [0.22, 0.54, -0.24, 0.15, 0.44, -0.26, -0.2, -0.38, veinBright],
        ];
        shards.forEach(([sx, sy, sz, rad, ht, rx, ry, rz, m]) => {
          chibi().addOutlinedMesh(visualRoot, new THREE.ConeGeometry(rad, ht, 6), m, {
            pos: [sx, sy, sz],
            rot: [rx, ry, rz],
            outlineScale: 1.05,
          });
        });
      }},
      stardust: { ring: 0xd8b4fe, build: () => {
        const plinthMat = chibi().makeToonMat(0x3a2d54);
        const mossRingMat = chibi().makeToonMat(0x3b8644);
        const goldRimMat = new THREE.MeshStandardMaterial({ color: 0xf4c85b, roughness: 0.28, metalness: 0.82 });
        const starMat1 = new THREE.MeshStandardMaterial({
          color: 0xd8b4fe,
          emissive: 0x9333ea,
          emissiveIntensity: 0.52,
          roughness: 0.16,
          metalness: 0.45,
        });
        const starMat2 = new THREE.MeshStandardMaterial({
          color: 0xfef08a,
          emissive: 0xfacc15,
          emissiveIntensity: 0.50,
          roughness: 0.18,
          metalness: 0.55,
        });
        // Carved runic stone base + golden collar + moss rim
        chibi().addOutlinedMesh(visualRoot, new THREE.CylinderGeometry(0.68, 0.78, 0.18, 8), plinthMat, { pos: [0, 0.09, 0] });
        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.045, 6, 16), goldRimMat);
        rim.rotation.x = Math.PI * 0.5;
        rim.position.y = 0.19;
        visualRoot.add(rim);
        const moss = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), mossRingMat);
        moss.position.set(-0.48, 0.14, 0.34);
        moss.scale.set(1.2, 0.55, 1.0);
        visualRoot.add(moss);
        // Central faceted amethyst spire + 4 satellite golden/violet crystal prisms
        chibi().addOutlinedMesh(visualRoot, new THREE.OctahedronGeometry(0.42, 0), starMat1, { pos: [0, 0.84, 0], scale: [0.82, 1.65, 0.82] });
        chibi().addOutlinedMesh(visualRoot, new THREE.ConeGeometry(0.18, 0.56, 6), starMat2, { pos: [-0.34, 0.50, 0.22], rot: [0.22, 0.4, 0.36] });
        chibi().addOutlinedMesh(visualRoot, new THREE.ConeGeometry(0.17, 0.52, 6), starMat2, { pos: [0.34, 0.48, -0.18], rot: [-0.22, 0.1, -0.34] });
        chibi().addOutlinedMesh(visualRoot, new THREE.ConeGeometry(0.15, 0.46, 6), starMat1, { pos: [0.24, 0.44, 0.30], rot: [0.32, -0.2, -0.28] });
        chibi().addOutlinedMesh(visualRoot, new THREE.ConeGeometry(0.15, 0.44, 6), starMat1, { pos: [-0.24, 0.44, -0.28], rot: [-0.30, 0.2, 0.28] });
        // Floating top starlight shard
        const floatGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.13, 0), starMat2);
        floatGem.position.set(0, 1.56, 0);
        visualRoot.add(floatGem);
      }},
      fire_mana_stone: { ring: 0xff6b35, build: () => {
        chibi().addOutlinedMesh(visualRoot, new THREE.DodecahedronGeometry(0.62, 0), chibi().makeToonMat(0x3f2e3e), { pos: [0, 0.42, 0], scale: [1.15, 0.78, 1.1] });
        const flameMat = chibi().makeToonMat(0xff6b35, { emissive: 0xe63946, emissiveIntensity: 0.45 });
        chibi().addOutlinedMesh(visualRoot, new THREE.OctahedronGeometry(0.45, 0), flameMat, { pos: [0, 0.92, 0], scale: [0.9, 1.5, 0.9] });
        chibi().addOutlinedMesh(visualRoot, new THREE.OctahedronGeometry(0.28, 0), flameMat, { pos: [-0.34, 0.62, 0.2], rot: [-0.3, 0.2, 0.4], scale: [0.85, 1.3, 0.85] });
      }},
      spirit_dew: { ring: 0x22d3ee, build: () => {
        chibi().addOutlinedMesh(visualRoot, new THREE.CylinderGeometry(0.72, 0.78, 0.14, 12), chibi().makeToonMat(0x10b981), { pos: [0, 0.12, 0] });
        const dewMat = chibi().makeToonMat(0x67e8f9, { emissive: 0x06b6d4, emissiveIntensity: 0.42 });
        chibi().addOutlinedMesh(visualRoot, new THREE.SphereGeometry(0.36, 12, 12), dewMat, { pos: [0, 0.62, 0], scale: [1, 1.32, 1] });
        chibi().addOutlinedMesh(visualRoot, new THREE.SphereGeometry(0.22, 10, 10), dewMat, { pos: [0.32, 0.42, 0.22], scale: [1, 1.25, 1] });
      }},
      lightning_crystal: { ring: 0xfacc15, build: () => {
        chibi().addOutlinedMesh(visualRoot, new THREE.DodecahedronGeometry(0.58, 0), chibi().makeToonMat(0x334155), { pos: [0, 0.36, 0], scale: [1.15, 0.72, 1.1] });
        const zapMat = chibi().makeToonMat(0xfef08a, { emissive: 0xfacc15, emissiveIntensity: 0.55 });
        chibi().addOutlinedMesh(visualRoot, new THREE.OctahedronGeometry(0.42, 0), zapMat, { pos: [0, 0.95, 0], rot: [0.2, 0.4, -0.2], scale: [0.65, 1.65, 0.65] });
        chibi().addOutlinedMesh(visualRoot, new THREE.OctahedronGeometry(0.28, 0), zapMat, { pos: [0.34, 0.68, -0.18], rot: [-0.25, 0.1, -0.35], scale: [0.65, 1.4, 0.65] });
      }},
      moon_mushroom: { ring: 0xa855f7, build: () => {
        const stemM = chibi().makeToonMat(0xfef3c7);
        const capM = chibi().makeToonMat(0x8b5cf6, { emissive: 0x6d28d9, emissiveIntensity: 0.42 });
        for (const [mx, mz, sc] of [[0, 0, 1.0], [-0.36, 0.26, 0.68], [0.34, -0.18, 0.72]]) {
          chibi().addOutlinedMesh(visualRoot, new THREE.CylinderGeometry(0.14 * sc, 0.18 * sc, 0.55 * sc, 8), stemM, { pos: [mx, 0.28 * sc, mz] });
          chibi().addOutlinedMesh(visualRoot, new THREE.SphereGeometry(0.42 * sc, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.56), capM, { pos: [mx, 0.52 * sc, mz] });
        }
      }},
      star_meteorite: { ring: 0xfbbf24, build: () => {
        chibi().addOutlinedMesh(visualRoot, new THREE.IcosahedronGeometry(0.62, 0), chibi().makeToonMat(0x312e81), { pos: [0, 0.52, 0] });
        chibi().addOutlinedMesh(visualRoot, new THREE.OctahedronGeometry(0.36, 0), chibi().makeToonMat(0xfbbf24, { emissive: 0xf59e0b, emissiveIntensity: 0.55 }), { pos: [0.16, 0.98, 0.12] });
      }},
      dragon_scale_flower: { ring: 0xf43f5e, build: () => {
        chibi().addOutlinedMesh(visualRoot, new THREE.DodecahedronGeometry(0.55, 0), chibi().makeToonMat(0x15803d), { pos: [0, 0.34, 0], scale: [1.15, 0.68, 1.15] });
        const roseMat = chibi().makeToonMat(0xf43f5e, { emissive: 0xe11d48, emissiveIntensity: 0.45 });
        chibi().addOutlinedMesh(visualRoot, new THREE.ConeGeometry(0.44, 0.62, 6), roseMat, { pos: [0, 0.74, 0], rot: [Math.PI, 0, 0] });
        chibi().addOutlinedMesh(visualRoot, new THREE.SphereGeometry(0.2, 10, 10), chibi().makeToonMat(0xfde047), { pos: [0, 0.95, 0] });
      }},
    };

    const customNode = V10_NODES[kind];
    const isOre = kind === "ore" || kind === "blue_ore" || kind === "crystal";
    const role = isOre ? "rock_crystal" : "berry_bush";
    const L = loader();

    let built = false;
    if (sr() && (isOre || kind === "stardust")) {
      const nodeSprite = sr().createBillboardSprite(isOre ? "crystal_node" : "stardust_node", {
        w: 2.25,
        h: 2.25,
        anchorY: 0.06,
        flipped: ((Math.abs(Math.round(x + z))) % 2) === 1,
      });
      if (nodeSprite) {
        visualRoot.add(nodeSprite);
        built = true;
      }
    }
    if (!built && customNode) {
      customNode.build();
      built = true;
    } else if (!built && L && L.hasRole && L.hasRole(role)) {
      const inst = L.createInstance(role, {
        targetHeight: isOre ? 1.55 : 1.42,
        tint: isOre ? 0x3b9eff : 0x52eb7d,
        tintStrength: isOre ? 0.32 : 0.24,
        emissiveTint: isOre ? 0x1470ff : 0x26c45a,
        emissiveIntensity: isOre ? 0.26 : 0.14,
        castShadow: true,
        receiveShadow: true,
      });
      if (inst && inst.root) {
        inst.root.rotation.y = ((Math.abs(x * 7 + z * 13)) % 6.28);
        visualRoot.add(inst.root);
        built = true;
      }
    }

    if (!built) {
      if (isOre) {
        const rockMat = chibi().makeToonMat(0x525a75);
        const mat = chibi().makeToonMat(0x3a9cff, { emissive: 0x1668d9, emissiveIntensity: 0.35 });
        chibi().addOutlinedMesh(visualRoot, new THREE.DodecahedronGeometry(0.62, 0), rockMat, {
          pos: [0, 0.42, 0],
          scale: [1.15, 0.78, 1.1],
        });
        chibi().addOutlinedMesh(visualRoot, new THREE.OctahedronGeometry(0.46, 0), mat, {
          pos: [0, 0.86, 0],
          scale: [0.95, 1.45, 0.95],
        });
        chibi().addOutlinedMesh(visualRoot, new THREE.OctahedronGeometry(0.30, 0), mat, {
          pos: [0.36, 0.54, 0.22],
          rot: [0.3, 0.4, -0.35],
          scale: [0.9, 1.35, 0.9],
        });
      } else {
        // 무지개 약초 (Vibrant emerald stem patch + glowing rainbow blossoms)
        const bushMat = chibi().makeToonMat(0x3bc254);
        const herbPalette = [0xff62b8, 0xffd245, 0x58e0ff, 0xb875ff];
        chibi().addOutlinedMesh(visualRoot, new THREE.DodecahedronGeometry(0.58, 1), bushMat, {
          pos: [0, 0.48, 0],
          scale: [1.12, 0.84, 1.12],
        });
        [[-0.32, 0.78, 0.30], [0.34, 0.76, 0.26], [0, 0.98, 0.08], [-0.18, 0.62, -0.32]].forEach(([bx, by, bz], idx) => {
          const c = herbPalette[idx % herbPalette.length];
          chibi().addOutlinedMesh(
            visualRoot,
            new THREE.DodecahedronGeometry(0.17, 0),
            chibi().makeToonMat(c, { emissive: c, emissiveIntensity: 0.28 }),
            { pos: [bx, by, bz] }
          );
        });
      }
    }

    // Subtle ground highlight ring
    const ringMat = new THREE.MeshBasicMaterial({
      color: customNode ? customNode.ring : (isOre ? 0x3b9eff : 0x52eb7d),
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });
    const ringMesh = new THREE.Mesh(new THREE.RingGeometry(0.66, 0.80, 18), ringMat);
    ringMesh.rotation.x = -Math.PI * 0.5;
    ringMesh.position.y = 0.03;
    root.add(ringMesh);

    return { root, visualRoot, ringMesh, kind };
  }

  // ---------------------------------------------------------------------------
  // 3D Slatted Wooden Pallet + White-Bordered Drop / Pickup Zone
  // ---------------------------------------------------------------------------
  function makePalletMatTexture(w = 256, h = 256, accentColor = "#ffffff", badgeText = "") {
    if (typeof document === "undefined") return null;
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    ctx.clearRect(0, 0, w, h);

    // Calm dark obsidian floor zone background
    roundRectPath(ctx, 10, 10, w - 20, h - 20, 22);
    ctx.fillStyle = "rgba(14, 20, 40, 0.58)";
    ctx.fill();

    // Subtle center magic circle ring
    ctx.save();
    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.5, Math.min(w, h) * 0.24, 0, Math.PI * 2);
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = "rgba(247, 220, 161, 0.26)";
    ctx.stroke();
    ctx.restore();

    // Accent inner dashed border
    ctx.save();
    roundRectPath(ctx, 22, 22, w - 44, h - 44, 14);
    ctx.setLineDash([10, 8]);
    ctx.lineWidth = 4;
    ctx.strokeStyle = accentColor;
    ctx.stroke();
    ctx.restore();

    // Clear Center Downward Input Arrow (▼) indicating "Drop / Input Resources Here"
    ctx.save();
    const cx = w * 0.5;
    const cy = h * 0.5;
    ctx.beginPath();
    ctx.moveTo(cx - 22, cy - 34);
    ctx.lineTo(cx + 22, cy - 34);
    ctx.lineTo(cx + 22, cy - 2);
    ctx.lineTo(cx + 42, cy - 2);
    ctx.lineTo(cx, cy + 40);
    ctx.lineTo(cx - 42, cy - 2);
    ctx.lineTo(cx - 22, cy - 2);
    ctx.closePath();
    ctx.fillStyle = "rgba(255, 255, 255, 0.55)";
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = accentColor;
    ctx.stroke();
    ctx.restore();

    // Champagne gold corner brackets (┌ ┐ └ ┘)
    const arm = 36;
    const pad = 12;
    const x0 = pad, y0 = pad, x1 = w - pad, y1 = h - pad;
    ctx.save();
    ctx.strokeStyle = "#f7dca1";
    ctx.lineWidth = 7;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    // TL
    ctx.beginPath(); ctx.moveTo(x0, y0 + arm); ctx.lineTo(x0, y0); ctx.lineTo(x0 + arm, y0); ctx.stroke();
    // TR
    ctx.beginPath(); ctx.moveTo(x1 - arm, y0); ctx.lineTo(x1, y0); ctx.lineTo(x1, y0 + arm); ctx.stroke();
    // BL
    ctx.beginPath(); ctx.moveTo(x0, y1 - arm); ctx.lineTo(x0, y1); ctx.lineTo(x0 + arm, y1); ctx.stroke();
    // BR
    ctx.beginPath(); ctx.moveTo(x1 - arm, y1); ctx.lineTo(x1, y1); ctx.lineTo(x1, y1 - arm); ctx.stroke();
    ctx.restore();

    if (badgeText) {
      ctx.font = "900 32px Pretendard, system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "bottom";
      ctx.fillStyle = "rgba(0,0,0,0.65)";
      ctx.fillText(badgeText, w * 0.5 + 2, h - 20);
      ctx.fillStyle = "#ffffff";
      ctx.fillText(badgeText, w * 0.5, h - 22);
    }

    const tex = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    else if (THREE.sRGBEncoding) tex.encoding = THREE.sRGBEncoding;
    tex.needsUpdate = true;
    return tex;
  }

  function createWoodenPalletZone(opts = {}) {
    const x = opts.x || 0;
    const z = opts.z || 0;
    const w = opts.w || 2.35;
    const d = opts.d || 1.95;
    const accentHex = opts.accentColor || "#5ef0ff";
    const badgeText = opts.badgeText || "";

    const root = new THREE.Group();
    root.position.set(x, 0, z);

    // White-bordered floor mat (uncovered label is drawn separately on front floor apron)
    const matTex = makePalletMatTexture(256, 256, accentHex, "");
    const floorMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      map: matTex,
      transparent: true,
      depthWrite: false,
    });
    const matMesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), floorMat);
    matMesh.rotation.x = -Math.PI * 0.5;
    matMesh.position.y = 0.026;
    root.add(matMesh);

    // 3D Slatted Wooden Pallet with PBR Oak Planks, Iron Brackets & Corner Bollards
    const palletGroup = new THREE.Group();
    const pw = w * 0.74;
    const pd = d * 0.70;
    const woodPlk = typeof window !== "undefined" && window.Engine && window.Engine.getCocTexture ? window.Engine.getCocTexture("coc_wood_plank", 1, 1) : null;
    const woodBmp = typeof window !== "undefined" && window.Engine && window.Engine.getCocTexture ? window.Engine.getCocTexture("coc_wood_bump", 1, 1) : null;
    const matRunner = new THREE.MeshStandardMaterial({
      color: woodPlk ? 0xa37b58 : 0x7c4f2b,
      map: woodPlk || null,
      bumpMap: woodBmp || null,
      bumpScale: 0.025,
      roughness: 0.78,
      metalness: 0.04,
    });
    const matSlat = new THREE.MeshStandardMaterial({
      color: woodPlk ? 0xe3c49d : 0xc48b52,
      map: woodPlk || null,
      bumpMap: woodBmp || null,
      bumpScale: 0.025,
      roughness: 0.72,
      metalness: 0.04,
    });
    const matBracket = new THREE.MeshStandardMaterial({ color: 0x353c4a, roughness: 0.42, metalness: 0.76 });
    const matRopeCollar = new THREE.MeshLambertMaterial({ color: 0xc9a36a });

    // 3 bottom support runners along Z
    [-pw * 0.38, 0, pw * 0.38].forEach((rx) => {
      chibi().addOutlinedMesh(palletGroup, new THREE.BoxGeometry(0.18, 0.10, pd), matRunner, {
        pos: [rx, 0.065, 0],
        castShadow: true,
        receiveShadow: true,
        outlineScale: 1.03,
      });
    });

    // 5 top slatted oak deck boards across X
    const slatCount = 5;
    const slatD = (pd * 0.78) / slatCount;
    for (let i = 0; i < slatCount; i++) {
      const sz = -pd * 0.42 + (i / (slatCount - 1)) * (pd * 0.84);
      chibi().addOutlinedMesh(palletGroup, new THREE.BoxGeometry(pw, 0.06, slatD), matSlat, {
        pos: [0, 0.14, sz],
        castShadow: true,
        receiveShadow: true,
        outlineScale: 1.02,
      });
    }

    // 4 Corner miniature bollards with iron caps & rope collars
    const bollardGeo = new THREE.CylinderGeometry(0.07, 0.085, 0.34, 7);
    const ropeGeo = new THREE.TorusGeometry(0.082, 0.022, 5, 10);
    const capGeo = new THREE.CylinderGeometry(0.08, 0.08, 0.04, 7);
    for (const [bx, bz] of [[-pw * 0.46, -pd * 0.46], [pw * 0.46, -pd * 0.46], [-pw * 0.46, pd * 0.46], [pw * 0.46, pd * 0.46]]) {
      const post = new THREE.Mesh(bollardGeo, matRunner);
      post.position.set(bx, 0.18, bz);
      post.castShadow = true;
      palletGroup.add(post);
      const rp = new THREE.Mesh(ropeGeo, matRopeCollar);
      rp.rotation.x = Math.PI * 0.5;
      rp.position.set(bx, 0.24, bz);
      palletGroup.add(rp);
      const cp = new THREE.Mesh(capGeo, matBracket);
      cp.position.set(bx, 0.36, bz);
      palletGroup.add(cp);
    }
    root.add(palletGroup);

    // Stack anchor cleanly above top pallet slats
    const stackAnchor = new THREE.Group();
    stackAnchor.position.set(0, 0.17, 0);
    root.add(stackAnchor);

    let bannerSprite = null;
    if (badgeText) {
      bannerSprite = createOverheadBannerSprite({
        text: badgeText,
        subtitle: opts.overheadSub || "",
        x: 0,
        y: opts.overheadY != null ? opts.overheadY : 1.55,
        z: 0,
        w: opts.overheadW || 3.1,
        h: opts.overheadH || 0.74,
        accentColor: accentHex,
        borderColor: accentHex,
        renderOrder: 998,
      });
      root.add(bannerSprite);
    }

    return { root, matMesh, floorMat, palletGroup, stackAnchor, bannerSprite, w, d };
  }

  function updateWoodenPalletZone(zone, activeRatio = 0, pulseTime = 0) {
    if (!zone || !zone.matMesh) return;
    const pulse = activeRatio > 0 ? 1 + Math.sin(pulseTime * 9) * 0.04 : 1.0;
    zone.matMesh.scale.set(pulse, pulse, 1);
  }

  // ---------------------------------------------------------------------------
  // 3D Floor Card Gauge Mat Step-Pad (ZERO floating labelMesh!)
  // Thick white corner brackets (┌ ┐ └ ┘) + bottom-to-top emerald green fill
  // ---------------------------------------------------------------------------
  function drawStepPadCanvas(pad, opts) {
    const canvas = pad.cardCanvas;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const W = canvas.width;
    const H = canvas.height;
    ctx.clearRect(0, 0, W, H);

    const paidRatio = Math.max(0, Math.min(1, opts.paidRatio || 0));
    const isMax = !!opts.isMax;
    const unlocked = opts.unlocked !== false;
    const canAfford = !!opts.canAfford;
    const isActive = !!opts.isStepped;
    const icon = opts.icon || "✨";
    const title = opts.title || "";
    const price = opts.price || "";
    const levelText = opts.levelText || "";
    const accentHex = opts.accentHex || "#52f0ff";

    const padX = 16;
    const padY = 16;
    const cw = W - padX * 2;
    const ch = H - padY * 2;
    const radius = 34;

    // 1. Inlaid Stone Socket + Dark Slate Card Backing clipped inside rounded rectangle
    ctx.save();
    roundRectPath(ctx, padX - 8, padY - 8, cw + 16, ch + 16, radius + 6);
    ctx.fillStyle = "rgba(110, 104, 94, 0.86)";
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = "rgba(54, 50, 44, 0.90)";
    ctx.stroke();

    roundRectPath(ctx, padX, padY, cw, ch, radius);
    const cardGrad = ctx.createLinearGradient(0, padY, 0, padY + ch);
    if (unlocked) {
      cardGrad.addColorStop(0, isActive ? "rgba(44, 48, 62, 0.94)" : "rgba(34, 36, 46, 0.90)");
      cardGrad.addColorStop(1, "rgba(22, 24, 32, 0.94)");
    } else {
      cardGrad.addColorStop(0, "rgba(30, 32, 46, 0.65)");
      cardGrad.addColorStop(1, "rgba(18, 20, 32, 0.72)");
    }
    ctx.fillStyle = cardGrad;
    ctx.fill();
    ctx.clip();

    // 2. Bottom-to-top green progress fill gauge
    const fillRatio = isMax ? 1 : paidRatio;
    if (fillRatio > 0.005) {
      const fillH = ch * fillRatio;
      const fillTop = padY + ch - fillH;
      const grad = ctx.createLinearGradient(0, padY + ch, 0, fillTop);
      if (isMax) {
        grad.addColorStop(0, "rgba(255, 196, 46, 0.78)");
        grad.addColorStop(1, "rgba(255, 232, 108, 0.88)");
      } else {
        grad.addColorStop(0, "rgba(18, 178, 86, 0.88)");
        grad.addColorStop(1, "rgba(74, 252, 142, 0.94)");
      }
      ctx.fillStyle = grad;
      ctx.fillRect(padX, fillTop, cw, fillH);

      // Bright glowing meniscus bar at fill frontier
      if (fillRatio < 0.995) {
        ctx.fillStyle = "#d8ffe6";
        ctx.fillRect(padX, fillTop, cw, 6);
      }
    }

    // Subtle top accent tint stripe
    ctx.fillStyle = accentHex;
    ctx.globalAlpha = 0.85;
    ctx.fillRect(padX, padY, cw, 10);
    ctx.globalAlpha = 1;
    ctx.restore();

    // 3. Thin dark-tinted inner perimeter
    roundRectPath(ctx, padX, padY, cw, ch, radius);
    ctx.lineWidth = 4;
    ctx.strokeStyle = canAfford && unlocked ? "rgba(120, 255, 176, 0.95)" : "rgba(255, 255, 255, 0.35)";
    ctx.stroke();

    // 4. Four thick white corner brackets (┌ ┐ └ ┘)
    const arm = 48;
    const inset = 6;
    const x0 = padX + inset;
    const y0 = padY + inset;
    const x1 = padX + cw - inset;
    const y1 = padY + ch - inset;
    const cr = 22;

    ctx.lineWidth = 14;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = isMax ? "#ffe36e" : canAfford ? "#fde047" : "rgba(230, 194, 122, 0.55)";

    // Top-Left ┌
    ctx.beginPath();
    ctx.moveTo(x0, y0 + arm);
    ctx.lineTo(x0, y0 + cr);
    ctx.quadraticCurveTo(x0, y0, x0 + cr, y0);
    ctx.lineTo(x0 + arm, y0);
    ctx.stroke();

    // Top-Right ┐
    ctx.beginPath();
    ctx.moveTo(x1 - arm, y0);
    ctx.lineTo(x1 - cr, y0);
    ctx.quadraticCurveTo(x1, y0, x1, y0 + cr);
    ctx.lineTo(x1, y0 + arm);
    ctx.stroke();

    // Bottom-Left └
    ctx.beginPath();
    ctx.moveTo(x0, y1 - arm);
    ctx.lineTo(x0, y1 - cr);
    ctx.quadraticCurveTo(x0, y1, x0 + cr, y1);
    ctx.lineTo(x0 + arm, y1);
    ctx.stroke();

    // Bottom-Right ┘
    ctx.beginPath();
    ctx.moveTo(x1 - arm, y1);
    ctx.lineTo(x1 - cr, y1);
    ctx.quadraticCurveTo(x1, y1, x1, y1 - cr);
    ctx.lineTo(x1, y1 - arm);
    ctx.stroke();

    // 5. Integrated Card Typography, Direction Chip & Icon on the Floor Mat
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    // Optional Directional Selection Badge (◀ 서쪽 / ▶ 동쪽 / ▲ 북쪽 / ▼ 남쪽) at top-left
    if (opts.dirLabel) {
      const dirW = 156;
      const dirH = 48;
      const dirX = x0 + 18;
      const dirY = y0 + 20;
      roundRectPath(ctx, dirX, dirY, dirW, dirH, 16);
      ctx.fillStyle = "rgba(18, 28, 56, 0.92)";
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = accentHex;
      ctx.stroke();
      ctx.font = "900 28px Pretendard, system-ui, sans-serif";
      ctx.fillStyle = "#ffe57f";
      ctx.fillText(opts.dirLabel, dirX + dirW * 0.5, dirY + dirH * 0.5 + 1);
    }

    // Level pill chip at top-right inside frame
    if (levelText) {
      const chipW = 150;
      const chipH = 50;
      const chipX = x1 - chipW - 18;
      const chipY = y0 + 18;
      roundRectPath(ctx, chipX, chipY, chipW, chipH, 16);
      ctx.fillStyle = isMax ? "#f59e0b" : "rgba(15, 23, 42, 0.88)";
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = "rgba(255,255,255,0.65)";
      ctx.stroke();
      ctx.font = "900 32px Pretendard, system-ui, sans-serif";
      ctx.fillStyle = "#ffffff";
      ctx.fillText(levelText, chipX + chipW * 0.5, chipY + chipH * 0.5 + 1);
    }

    // Optional Lock Reason Badge (e.g. "🔒 스킬 2단계 MAX")
    const lockText = opts.lockText || "";
    if (lockText) {
      const lockW = Math.min(cw - 24, 340);
      const lockH = 48;
      const lockX = x0 + 18;
      const lockY = y0 + 18;
      roundRectPath(ctx, lockX, lockY, lockW, lockH, 16);
      ctx.fillStyle = "rgba(127, 29, 29, 0.92)";
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = "#fda4af";
      ctx.stroke();
      ctx.font = "900 28px Pretendard, system-ui, sans-serif";
      ctx.fillStyle = "#ffe4e6";
      ctx.fillText(lockText, lockX + lockW * 0.5, lockY + lockH * 0.5 + 1);
    }

    // Giant Required Resource Pill Only (1.5x larger typography for crisp mobile readability)
    const lines = Array.isArray(opts.resourceLines) && opts.resourceLines.length > 0
      ? opts.resourceLines
      : (price ? [String(price)] : [icon]);

    const pillW = cw - 16;
    const pillH = lines.length >= 2 ? 236 : 204;
    const pillX = (W - pillW) * 0.5;
    const pillY = lockText ? H * 0.31 : H * 0.28;
    roundRectPath(ctx, pillX, pillY, pillW, pillH, 30);
    if (isMax) {
      ctx.fillStyle = "rgba(180, 110, 12, 0.94)";
    } else if (canAfford) {
      const pGrad = ctx.createLinearGradient(pillX, pillY, pillX, pillY + pillH);
      pGrad.addColorStop(0, "rgba(22, 163, 74, 0.94)");
      pGrad.addColorStop(1, "rgba(12, 108, 52, 0.96)");
      ctx.fillStyle = pGrad;
    } else {
      ctx.fillStyle = "rgba(18, 22, 36, 0.90)";
    }
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = isMax ? "#fff3a8" : canAfford ? "#6ee7b7" : "rgba(252, 211, 77, 0.65)";
    ctx.stroke();

    const textColor = isMax ? "#fff8cc" : canAfford ? "#ffffff" : "#fde68a";
    const strokeCol = canAfford && !isMax ? "rgba(6, 46, 22, 0.85)" : "rgba(8, 12, 22, 0.95)";
    if (lines.length === 1) {
      const line = String(lines[0]);
      const fontSize = line.length <= 7 ? 102 : line.length <= 10 ? 84 : line.length <= 14 ? 66 : 54;
      ctx.font = `900 ${fontSize}px Pretendard, Apple Color Emoji, Segoe UI Emoji, system-ui, sans-serif`;
      const cy = pillY + pillH * 0.52;
      drawCanvasTextWithResourceIcons(ctx, line, W * 0.5, cy, fontSize, textColor, strokeCol, 11, pillW - 24);
    } else {
      const topY = pillY + pillH * 0.31;
      const botY = pillY + pillH * 0.72;
      lines.slice(0, 2).forEach((ln, idx) => {
        const s = String(ln);
        const fontSize = s.length <= 8 ? 72 : s.length <= 12 ? 60 : 50;
        ctx.font = `900 ${fontSize}px Pretendard, Apple Color Emoji, Segoe UI Emoji, system-ui, sans-serif`;
        const yy = idx === 0 ? topY : botY;
        drawCanvasTextWithResourceIcons(ctx, s, W * 0.5, yy, fontSize, textColor, strokeCol, 9, pillW - 24);
      });
    }
  }

  function createStepPad(opts = {}) {
    const w = opts.w || 3.3;
    const d = opts.d || 2.55;
    const root = new THREE.Group();
    root.position.set(opts.x || 0, 0, opts.z || 0);

    let cardCanvas = null;
    let cardTex = null;
    if (typeof document !== "undefined") {
      cardCanvas = document.createElement("canvas");
      cardCanvas.width = 512;
      cardCanvas.height = 396;
      cardTex = configureUiCanvasTexture(new THREE.CanvasTexture(cardCanvas));
      if (THREE.SRGBColorSpace) cardTex.colorSpace = THREE.SRGBColorSpace;
      else if (THREE.sRGBEncoding) cardTex.encoding = THREE.sRGBEncoding;
    }

    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      map: cardTex,
      transparent: true,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
    mesh.rotation.x = -Math.PI * 0.5;
    mesh.position.y = 0.08;
    mesh.renderOrder = 2;
    root.add(mesh);

    const pad = {
      id: opts.id || "",
      root,
      mesh,
      mat,
      cardCanvas,
      cardTex,
      w,
      d,
      _lastKey: "",
    };

    updateStepPadTexture(pad, opts);
    return pad;
  }

  function updateStepPadTexture(pad, opts = {}) {
    if (!pad) return;
    const qRatio = Math.round((opts.paidRatio || 0) * 24) / 24;
    const key = [
      opts.icon || "",
      opts.lockText || "",
      Array.isArray(opts.resourceLines) ? opts.resourceLines.join(",") : "",
      opts.price || "",
      opts.levelText || "",
      opts.dirLabel || "",
      qRatio,
      opts.isMax ? 1 : 0,
      opts.unlocked === false ? 0 : 1,
      opts.canAfford ? 1 : 0,
      opts.isStepped ? 1 : 0,
      opts.accentHex || "",
    ].join("|");

    if (pad.mesh) {
      const targetScale = opts.isStepped ? 1.045 : 1.0;
      pad.mesh.scale.set(targetScale, targetScale, 1);
    }
    if (key === pad._lastKey) return;
    pad._lastKey = key;

    if (pad.cardCanvas) {
      drawStepPadCanvas(pad, { ...opts, paidRatio: qRatio });
      if (pad.cardTex) pad.cardTex.needsUpdate = true;
    }
  }

  function createHotAirBalloon() {
    return chibi().createHotAirBalloon ? chibi().createHotAirBalloon() : { root: new THREE.Group() };
  }
  function animateHotAirBalloon(b, dt, moving) {
    return chibi().animateHotAirBalloon ? chibi().animateHotAirBalloon(b, dt, moving) : undefined;
  }
  function createArmoredTrain() {
    return chibi().createArmoredTrain ? chibi().createArmoredTrain() : { root: new THREE.Group() };
  }
  function animateArmoredTrain(tr, speed, dt) {
    return chibi().animateArmoredTrain ? chibi().animateArmoredTrain(tr, speed, dt) : undefined;
  }
  function createSmallStorage(opts = {}) {
    const x = opts.x || 0;
    const z = opts.z || 0;
    const accentHex = opts.accent || "#e6c27a";
    const title = opts.title || "창고";
    const root = new THREE.Group();
    root.position.set(x, 0, z);

    // 1-tile (2.0m x 2.0m) Storybook Arcane Timber & Brass Depot
    const rimColor = new THREE.Color(accentHex);
    const woodMat = new THREE.MeshLambertMaterial({ color: 0x4a3525 });
    const slateMat = new THREE.MeshLambertMaterial({ color: 0x1c2340 });
    const brassMat = new THREE.MeshLambertMaterial({ color: 0xd9ae5e });
    const glowMat = new THREE.MeshBasicMaterial({ color: rimColor, side: THREE.DoubleSide, transparent: true, opacity: 0.55 });

    const base = new THREE.Mesh(new THREE.BoxGeometry(2.02, 0.22, 2.02), slateMat);
    base.position.y = 0.11;
    base.receiveShadow = true;
    root.add(base);

    const rim = new THREE.Mesh(new THREE.BoxGeometry(2.12, 0.08, 2.12), brassMat);
    rim.position.y = 0.05;
    root.add(rim);

    // Glowing arcane floor rune ring
    const runeRing = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.78, 20), glowMat);
    runeRing.rotation.x = -Math.PI * 0.5;
    runeRing.position.y = 0.23;
    root.add(runeRing);

    // Chunky timber corner posts + wooden side rails + brass caps
    const postGeo = new THREE.BoxGeometry(0.22, 0.85, 0.22);
    const capGeo = new THREE.OctahedronGeometry(0.14, 0);
    const capMat = new THREE.MeshLambertMaterial({ color: rimColor, emissive: rimColor, emissiveIntensity: 0.45 });
    for (const [px, pz] of [[-0.86, -0.86], [0.86, -0.86], [-0.86, 0.86], [0.86, 0.86]]) {
      const post = new THREE.Mesh(postGeo, woodMat);
      post.position.set(px, 0.54, pz);
      post.castShadow = true;
      root.add(post);
      const cap = new THREE.Mesh(capGeo, capMat);
      cap.position.set(px, 1.04, pz);
      root.add(cap);
    }
    // Side wooden rail slats (open front for visual clarity)
    const railBack = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.14, 0.10), woodMat);
    railBack.position.set(0, 0.62, -0.86);
    root.add(railBack);
    for (const sx of [-0.86, 0.86]) {
      const railSide = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.14, 1.72), woodMat);
      railSide.position.set(sx, 0.62, 0);
      root.add(railSide);
    }

    const stackAnchor = new THREE.Group();
    stackAnchor.position.set(0, 0.24, 0);
    root.add(stackAnchor);

    // Compact, non-cluttered overhead badge
    const bannerSprite = createOverheadBannerSprite({
      text: `${title} · 0`,
      accentColor: accentHex,
      borderColor: accentHex,
      scaleX: 2.15,
      scaleY: 0.54,
    });
    bannerSprite.position.set(0, 1.92, 0);
    root.add(bannerSprite);

    return { root, stackAnchor, bannerSprite, x, z, accent: accentHex, title };
  }

  function createEnergyTile(opts = {}) {
    const x = opts.x || 0;
    const z = opts.z || 0;
    const accentHex = opts.accent || "#c084fc";
    const root = new THREE.Group();
    root.position.set(x, 0, z);
    if (typeof window !== "undefined" && window.Engine && typeof window.Engine.addContactAO === "function") {
      window.Engine.addContactAO(root, 1.45, 0.024);
    }

    // Octagonal Carved Runic Stone Altar + Brushed Gold Rim + 4 Mini Crystal Pylons
    const stoneAlb = typeof window !== "undefined" && window.Engine && window.Engine.getCocTexture ? window.Engine.getCocTexture("coc_stone_albedo", 1, 1) : null;
    const goldTex = typeof window !== "undefined" && window.Engine && window.Engine.getCocTexture ? window.Engine.getCocTexture("coc_brushed_gold", 1, 1) : null;
    const altarMat = new THREE.MeshStandardMaterial({
      color: stoneAlb ? 0x9992ab : 0x3b3556,
      map: stoneAlb || null,
      roughness: 0.78,
      metalness: 0.10,
    });
    const brassRimMat = new THREE.MeshStandardMaterial({
      color: goldTex ? 0xffffff : 0xdba33a,
      map: goldTex || null,
      roughness: 0.28,
      metalness: 0.84,
    });
    const pylonCrystalMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(accentHex),
      emissive: new THREE.Color(accentHex),
      emissiveIntensity: 0.55,
      roughness: 0.2,
      metalness: 0.4,
    });
    const tile = new THREE.Mesh(new THREE.CylinderGeometry(1.16, 1.28, 0.16, 8), altarMat);
    tile.position.y = 0.08;
    tile.receiveShadow = true;
    tile.castShadow = true;
    root.add(tile);

    const goldRing = new THREE.Mesh(new THREE.TorusGeometry(1.06, 0.048, 6, 8), brassRimMat);
    goldRing.rotation.x = Math.PI * 0.5;
    goldRing.rotation.z = Math.PI / 8;
    goldRing.position.y = 0.165;
    root.add(goldRing);

    const pylonPostGeo = new THREE.CylinderGeometry(0.07, 0.10, 0.34, 6);
    const pylonTipGeo = new THREE.OctahedronGeometry(0.11, 0);
    for (let i = 0; i < 4; i++) {
      const ang = (i * Math.PI) / 2 + Math.PI / 4;
      const px = Math.cos(ang) * 0.98;
      const pz = Math.sin(ang) * 0.98;
      const pp = new THREE.Mesh(pylonPostGeo, altarMat);
      pp.position.set(px, 0.28, pz);
      pp.castShadow = true;
      root.add(pp);
      const pt = new THREE.Mesh(pylonTipGeo, pylonCrystalMat);
      pt.position.set(px, 0.52, pz);
      root.add(pt);
    }

    const ringMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(accentHex), side: THREE.DoubleSide, transparent: true, opacity: 0.82 });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.84, 24), ringMat);
    ring.rotation.x = -Math.PI * 0.5;
    ring.position.y = 0.168;
    root.add(ring);

    const orb = new THREE.Group();
    orb.position.y = 0.82;
    root.add(orb);

    // Tier 1 silhouette (1st Dim Energy: Purple Octahedron + 1 Ring)
    const t1Group = new THREE.Group();
    t1Group.add(new THREE.Mesh(
      new THREE.OctahedronGeometry(0.30, 0),
      new THREE.MeshLambertMaterial({ color: 0xa855f7, emissive: 0x9333ea, emissiveIntensity: 0.7 })
    ));
    const t1Ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.38, 0.04, 6, 16),
      new THREE.MeshLambertMaterial({ color: 0xe6c27a, emissive: 0xa855f7, emissiveIntensity: 0.3 })
    );
    t1Ring.rotation.set(Math.PI * 0.45, 0.3, 0);
    t1Group.add(t1Ring);
    orb.add(t1Group);

    // Tier 2 silhouette (2nd Dim Energy: Red Sphere + X-Crossed Rings)
    const t2Group = new THREE.Group();
    t2Group.visible = false;
    t2Group.add(new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 12, 10),
      new THREE.MeshLambertMaterial({ color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 0.8 })
    ));
    const t2RingMat = new THREE.MeshLambertMaterial({ color: 0xfecaca, emissive: 0xf87171, emissiveIntensity: 0.45 });
    const t2R1 = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.036, 6, 18), t2RingMat);
    t2R1.rotation.set(0.75, 0.5, 0);
    const t2R2 = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.036, 6, 18), t2RingMat);
    t2R2.rotation.set(-0.75, -0.5, 0);
    t2Group.add(t2R1, t2R2);
    orb.add(t2Group);

    // Tier 3 silhouette (3rd Dim Energy: Radiant Gold Sun + 4 Spike Rays)
    const t3Group = new THREE.Group();
    t3Group.visible = false;
    t3Group.add(new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.25, 0),
      new THREE.MeshLambertMaterial({ color: 0xfacc15, emissive: 0xf59e0b, emissiveIntensity: 0.85 })
    ));
    const t3RayMat = new THREE.MeshLambertMaterial({ color: 0xfef08a, emissive: 0xfbbf24, emissiveIntensity: 0.65 });
    const spikeGeo = new THREE.ConeGeometry(0.075, 0.28, 4);
    for (let i = 0; i < 4; i++) {
      const ang = (i * Math.PI) / 2;
      const sp = new THREE.Mesh(spikeGeo, t3RayMat);
      sp.position.set(Math.cos(ang) * 0.28, 0, Math.sin(ang) * 0.28);
      sp.rotation.set(0, -ang, -Math.PI * 0.5);
      t3Group.add(sp);
    }
    const t3Halo = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.04, 6, 20), t3RayMat);
    t3Halo.rotation.x = Math.PI * 0.5;
    t3Group.add(t3Halo);
    orb.add(t3Group);

    if (opts.orbType && opts.orbType !== "energy") {
      t1Group.visible = false;
      t2Group.visible = false;
      t3Group.visible = false;
      const itemOrb = createItemBlock(opts.orbType);
      itemOrb.scale.setScalar(1.15);
      itemOrb.position.set(0, -0.15, 0);
      orb.add(itemOrb);
    }

    const topSprite = createOverheadBannerSprite({
      text: "대기 중",
      accentColor: accentHex,
      borderColor: accentHex,
      w: 3.55,
      h: 0.90,
    });
    topSprite.position.set(0, 2.35, 0);
    root.add(topSprite);

    const bottomSprite = createOverheadBannerSprite({
      text: "보관: 0",
      accentColor: "#f7dca1",
      borderColor: accentHex,
      w: 2.9,
      h: 0.78,
    });
    bottomSprite.position.set(0, 0.45, 1.35);
    root.add(bottomSprite);

    return { root, orb, t1Group, t2Group, t3Group, ring, topSprite, bottomSprite, x, z, accent: accentHex };
  }

  function createResourceSignpost(opts = {}) {
    const x = opts.x || 0;
    const z = opts.z || 0;
    const accentHex = opts.accent || "#60a5fa";
    const title = opts.title || "";
    const subtitle = opts.subtitle || "";
    const root = new THREE.Group();
    root.position.set(x, 0, z);

    const accentColor = new THREE.Color(accentHex);
    const woodPlk = typeof window !== "undefined" && window.Engine && window.Engine.getCocTexture ? window.Engine.getCocTexture("coc_wood_plank", 1, 1) : null;
    const stoneMat = chibi().makeToonMat(0x4b5263);
    const woodMat = new THREE.MeshStandardMaterial({
      color: woodPlk ? 0xd9b388 : 0x8c5832,
      map: woodPlk || null,
      roughness: 0.74,
      metalness: 0.05,
    });
    const darkWoodMat = chibi().makeToonMat(0x52301a);
    const roofMat = chibi().makeToonMat(0x3a6b48);
    const ironMat = new THREE.MeshStandardMaterial({ color: 0x2f3645, roughness: 0.40, metalness: 0.76 });
    const accentMat = chibi().makeToonMat(accentColor, { emissive: accentColor, emissiveIntensity: 0.45 });

    // Stepped stone plinth base
    chibi().addOutlinedMesh(root, new THREE.CylinderGeometry(0.46, 0.56, 0.22, 8), stoneMat, {
      pos: [0, 0.11, 0],
      castShadow: true,
      receiveShadow: true,
      outlineScale: 1.03,
    });
    // Vertical timber post + iron collar
    chibi().addOutlinedMesh(root, new THREE.BoxGeometry(0.22, 1.95, 0.22), woodMat, {
      pos: [0, 1.12, 0],
      castShadow: true,
      outlineScale: 1.03,
    });
    const collar = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.12, 0.28), ironMat);
    collar.position.set(0, 0.34, 0);
    root.add(collar);
    // Horizontal carved wooden signboard panel + glowing accent frame
    chibi().addOutlinedMesh(root, new THREE.BoxGeometry(1.52, 0.62, 0.16), darkWoodMat, {
      pos: [0, 1.48, 0.08],
      castShadow: true,
      outlineScale: 1.03,
    });
    chibi().addOutlinedMesh(root, new THREE.BoxGeometry(1.32, 0.44, 0.19), accentMat, {
      pos: [0, 1.48, 0.09],
      outline: false,
    });
    // Gabled mini shingled alchemist roof over the signboard
    const roofL = new THREE.Mesh(new THREE.BoxGeometry(1.70, 0.09, 0.46), roofMat);
    roofL.position.set(0, 1.95, -0.10);
    roofL.rotation.x = -0.45;
    roofL.castShadow = true;
    root.add(roofL);
    const roofR = new THREE.Mesh(new THREE.BoxGeometry(1.70, 0.09, 0.46), roofMat);
    roofR.position.set(0, 1.95, 0.22);
    roofR.rotation.x = 0.45;
    roofR.castShadow = true;
    root.add(roofR);
    // Glowing top emblem
    chibi().addOutlinedMesh(root, new THREE.OctahedronGeometry(0.18, 0), accentMat, {
      pos: [0, 2.26, 0.06],
      outlineScale: 1.06,
    });

    const bannerSprite = createOverheadBannerSprite({
      text: title,
      subtitle,
      x: 0,
      y: 2.75,
      z: 0,
      w: 3.3,
      h: 0.88,
      accentColor: accentHex,
      borderColor: accentHex,
      renderOrder: 999,
    });
    root.add(bannerSprite);

    return { root, bannerSprite, x, z };
  }

  function createGoldenAirship() {
    return chibi().createGoldenAirship ? chibi().createGoldenAirship() : { root: new THREE.Group() };
  }
  function animateGoldenAirship(ship, dt) {
    return chibi().animateGoldenAirship ? chibi().animateGoldenAirship(ship, dt) : undefined;
  }

  function createBlueprintGhost(opts = {}) {
    const x = opts.x || 0;
    const z = opts.z || 0;
    const w = opts.w || 2.8;
    const d = opts.d || 2.4;
    const h = opts.h || 2.2;
    const accentHex = opts.accentHex || "#38bdf8";
    const accentNum = typeof accentHex === "string" ? parseInt(accentHex.replace("#", ""), 16) : accentHex;

    const root = new THREE.Group();
    root.position.set(x, 0, z);

    // 1. Stone foundation plinth + 4 gold corner studs
    const plinth = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.3, 0.12, d + 0.3),
      new THREE.MeshLambertMaterial({ color: 0x1e293b })
    );
    plinth.position.y = 0.06;
    plinth.castShadow = false;
    plinth.receiveShadow = true;
    root.add(plinth);

    const studMat = new THREE.MeshStandardMaterial({ color: 0xe6c27a, metalness: 0.85, roughness: 0.25 });
    const studGeo = new THREE.BoxGeometry(0.18, 0.18, 0.18);
    for (const [sx, sz] of [[-w * 0.5, -d * 0.5], [w * 0.5, -d * 0.5], [-w * 0.5, d * 0.5], [w * 0.5, d * 0.5]]) {
      const stud = new THREE.Mesh(studGeo, studMat);
      stud.position.set(sx, 0.13, sz);
      stud.castShadow = false;
      root.add(stud);
    }

    // 2. Translucent arcane hologram wire box + core volume
    const holoMesh = new THREE.Group();
    holoMesh.position.y = 0.16 + h * 0.5;
    const boxGeo = new THREE.BoxGeometry(w * 0.82, h, d * 0.82);
    const wire = new THREE.LineSegments(
      new THREE.EdgesGeometry(boxGeo),
      new THREE.LineBasicMaterial({ color: accentNum, transparent: true, opacity: 0.55 })
    );
    holoMesh.add(wire);
    const core = new THREE.Mesh(
      boxGeo,
      new THREE.MeshBasicMaterial({
        color: accentNum,
        transparent: true,
        opacity: 0.10,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    holoMesh.add(core);
    root.add(holoMesh);

    // 3. Rotating floor rune ring
    const runeRing = new THREE.Mesh(
      new THREE.RingGeometry(w * 0.32, w * 0.38, 24),
      new THREE.MeshBasicMaterial({
        color: accentNum,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.45,
        depthWrite: false,
      })
    );
    runeRing.rotation.x = -Math.PI * 0.5;
    runeRing.position.y = 0.135;
    root.add(runeRing);

    return { root, holoMesh, runeRing };
  }

  // ---------------------------------------------------------------------------
  // CoC Glossy Speech-Bubble Collect Pin (수거 가능 자원 말풍선 핀)
  // ---------------------------------------------------------------------------
  function drawCollectPinCanvas(canvas, ctx, opts) {
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    const bg = opts.bgColor || "#22c55e";
    const pad = 14;
    const bw = w - pad * 2;
    const bh = h - pad * 2 - 22;
    const r = 28;

    ctx.save();
    // Speech bubble path + pointer tail
    ctx.beginPath();
    ctx.moveTo(pad + r, pad);
    ctx.lineTo(pad + bw - r, pad);
    ctx.quadraticCurveTo(pad + bw, pad, pad + bw, pad + r);
    ctx.lineTo(pad + bw, pad + bh - r);
    ctx.quadraticCurveTo(pad + bw, pad + bh, pad + bw - r, pad + bh);
    ctx.lineTo(w * 0.5 + 16, pad + bh);
    ctx.lineTo(w * 0.5, pad + bh + 20);
    ctx.lineTo(w * 0.5 - 16, pad + bh);
    ctx.lineTo(pad + r, pad + bh);
    ctx.quadraticCurveTo(pad, pad + bh, pad, pad + bh - r);
    ctx.lineTo(pad, pad + r);
    ctx.quadraticCurveTo(pad, pad, pad + r, pad);
    ctx.closePath();

    ctx.fillStyle = bg;
    ctx.fill();
    ctx.lineWidth = 9;
    ctx.strokeStyle = "#1a1423";
    ctx.stroke();

    // Glossy top specular highlight band
    ctx.save();
    ctx.clip();
    ctx.fillStyle = "rgba(255, 255, 255, 0.34)";
    ctx.beginPath();
    ctx.ellipse(w * 0.5, pad + 18, bw * 0.48, 26, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Crisp center icon
    if (opts.icon === "🪨") {
      drawOreCanvasIcon(ctx, w * 0.5, pad + bh * 0.45, 68);
    } else if (opts.icon === "💎") {
      drawStoneCanvasIcon(ctx, w * 0.5, pad + bh * 0.45, 68);
    } else {
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = "68px Apple Color Emoji, Segoe UI Emoji, Noto Color Emoji, sans-serif";
      ctx.fillStyle = "#ffffff";
      ctx.fillText(opts.icon || "🪙", w * 0.5, pad + bh * 0.45);
    }

    // Count pill at bottom-right
    if (opts.countText) {
      const txt = String(opts.countText);
      const pw = Math.min(bw - 12, Math.max(58, txt.length * 22 + 22));
      const ph = 36;
      const px = pad + bw - pw - 6;
      const py = pad + bh - ph - 4;
      roundRectPath(ctx, px, py, pw, ph, 14);
      ctx.fillStyle = "rgba(18, 16, 30, 0.92)";
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = "#fef08a";
      ctx.stroke();
      ctx.font = "900 22px Pretendard, system-ui, sans-serif";
      ctx.fillStyle = "#ffffff";
      ctx.fillText(txt, px + pw * 0.5, py + ph * 0.5 + 1);
    }
    ctx.restore();
  }

  function createCollectPinSprite(opts = {}) {
    const canvas = document.createElement("canvas");
    canvas.width = 160;
    canvas.height = 180;
    const ctx = canvas.getContext("2d");
    const normOpts = {
      icon: opts.icon || "🪙",
      countText: opts.countText || "",
      bgColor: opts.bgColor || "#22c55e",
    };
    drawCollectPinCanvas(canvas, ctx, normOpts);
    const tex = configureUiCanvasTexture(new THREE.CanvasTexture(canvas));
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    const mat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(mat);
    const baseY = opts.y != null ? opts.y : 2.35;
    sprite.position.set(opts.x || 0, baseY, opts.z || 0);
    sprite.scale.set(opts.w || 1.25, opts.h || 1.40, 1);
    sprite.renderOrder = 1001;
    sprite.visible = Boolean(opts.visible);
    sprite.userData = { canvas, ctx, tex, opts: normOpts, baseY, _lastKey: `${normOpts.icon}|${normOpts.countText}|${normOpts.bgColor}`, _lastDrawTs: 0 };
    return sprite;
  }

  function updateCollectPinSprite(sprite, opts = {}) {
    if (!sprite || !sprite.userData || !sprite.userData.canvas) return;
    const u = sprite.userData;
    const wasVisible = sprite.visible;
    if (opts.visible !== undefined) sprite.visible = Boolean(opts.visible);
    if (!sprite.visible) return;

    const icon = opts.icon != null ? opts.icon : u.opts.icon;
    const countText = opts.countText != null ? String(opts.countText) : u.opts.countText;
    const bgColor = opts.bgColor || u.opts.bgColor;
    const key = `${icon}|${countText}|${bgColor}`;
    if (key !== u._lastKey) {
      const now = typeof performance !== "undefined" ? performance.now() : Date.now();
      const shouldThrottle = opts.throttleMs > 0 && wasVisible && u._lastDrawTs && now - u._lastDrawTs < opts.throttleMs;
      if (!shouldThrottle) {
        u._lastDrawTs = now;
        u._lastKey = key;
        u.opts.icon = icon;
        u.opts.countText = countText;
        u.opts.bgColor = bgColor;
        drawCollectPinCanvas(u.canvas, u.ctx, u.opts);
        if (u.tex) u.tex.needsUpdate = true;
      }
    }
    if (opts.pulseTime != null) {
      sprite.position.y = (opts.baseY != null ? opts.baseY : u.baseY) + Math.abs(Math.sin(opts.pulseTime * 4.2)) * 0.24;
    }
  }

  window.Entities = {
    createOverheadBannerSprite,
    updateOverheadBannerSprite,
    createCollectPinSprite,
    updateCollectPinSprite,
    createZoneHeaderBanner,
    createDistrictPlatform,
    createPlayerHero,
    updateHeroTier,
    animatePlayerHero,
    animateHero: animatePlayerHero,
    createFairyWorker,
    animateFairy,
    createCustomer,
    animateCustomer,
    createItemBlock,
    createProductionMachine,
    animateProductionMachine,
    createHarvesterCart,
    animateHarvesterTruck,
    createRoyalTradeWagon,
    animateRoyalTradeWagon,
    createHotAirBalloon,
    animateHotAirBalloon,
    createArmoredTrain,
    animateArmoredTrain,
    createGoldenAirship,
    animateGoldenAirship,
    createBlueprintGhost,
    createCuteMonster,
    animateCuteMonster,
    createDefenseTurret,
    animateDefenseTurret,
    createVillageGate,
    createSouthResourceGate,
    updateVillageGateTier,
    animateVillageGate,
    createCategoryBuilding,
    updateAlchemyLabTier,
    animateCategoryBuilding,
    createSalesStall,
    createShowcaseCounter,
    createGemPedestal,
    createResourceNode,
    createSmallStorage,
    createEnergyTile,
    createResourceSignpost,
    createWoodenPalletZone,
    updateWoodenPalletZone,
    createStepPad,
    updateStepPadTexture,
  };
})();

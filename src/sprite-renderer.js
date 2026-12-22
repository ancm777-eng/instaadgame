// =============================================================================
// src/sprite-renderer.js - HD-2D Billboard Sprite Factory & Juice Animators
// Renders gemini-nano-banana-3 sprites inside the Three.js 3D scene with
// ground-aligned pivots, zero-alloc texture flipping, squash & stretch, and hit flashes.
// =============================================================================
(function () {
  "use strict";

  function preloader() {
    return typeof window !== "undefined" ? window.AssetPreloader : null;
  }

  function createBillboardSprite(assetId, opts = {}) {
    if (typeof THREE === "undefined") return null;
    const pl = preloader();
    const map = pl ? pl.getSpriteTexture(assetId, Boolean(opts.flipped)) : null;
    const mat = new THREE.SpriteMaterial({
      map: map || null,
      color: opts.color !== undefined ? opts.color : 0xffffff,
      transparent: true,
      alphaTest: opts.alphaTest !== undefined ? opts.alphaTest : 0.08,
      depthWrite: false,
      toneMapped: false,
      opacity: opts.opacity !== undefined ? opts.opacity : 1.0,
    });
    const sprite = new THREE.Sprite(mat);
    const anchorY = opts.anchorY !== undefined ? opts.anchorY : 0.06;
    sprite.center.set(opts.anchorX !== undefined ? opts.anchorX : 0.5, anchorY);
    const w = opts.w !== undefined ? opts.w : 2.0;
    const h = opts.h !== undefined ? opts.h : w;
    sprite.scale.set(w, h, 1);
    sprite.renderOrder = opts.renderOrder !== undefined ? opts.renderOrder : 40;
    sprite.userData._assetId = assetId;
    sprite.userData._baseW = w;
    sprite.userData._baseH = h;
    sprite.userData._flipped = Boolean(opts.flipped);
    sprite.userData._animPhase = opts.phase !== undefined ? opts.phase : Math.random() * Math.PI * 2;
    return sprite;
  }

  function setSpriteTexture(sprite, assetId, flipped = false) {
    if (!sprite || !sprite.material) return;
    const pl = preloader();
    if (!pl) return;
    const nextFlipped = Boolean(flipped);
    if (sprite.userData._assetId === assetId && sprite.userData._flipped === nextFlipped && sprite.material.map) {
      return;
    }
    const tex = pl.getSpriteTexture(assetId, nextFlipped);
    if (!tex) return;
    const needsRecompile = !sprite.material.map;
    sprite.material.map = tex;
    if (needsRecompile) sprite.material.needsUpdate = true;
    sprite.userData._assetId = assetId;
    sprite.userData._flipped = nextFlipped;
  }

  function animateHeroSprite(hero, state, dt) {
    if (!hero || !hero.sprite) return;
    const sp = hero.sprite;
    const step = Math.min(0.05, dt || 0.016);
    hero._animTime = (hero._animTime || 0) + step;

    const vx = state && state.vx ? state.vx : 0;
    const vz = state && state.vz ? state.vz : 0;
    const spd = Math.hypot(vx, vz);
    const swingP = state && state.swingProgress ? state.swingProgress : 0;

    if (spd > 0.25) {
      if (Math.abs(vx) >= Math.abs(vz)) {
        hero._facingDir = vx < 0 ? "left" : "right";
      } else {
        hero._facingDir = vz < 0 ? "back" : "front";
      }
      hero._facingLeft = vx < 0;
    }

    const dir = hero._facingDir || "front";
    setSpriteTexture(sp, `hero_${dir}`, false);

    const bw = sp.userData._baseW || 3.15;
    const bh = sp.userData._baseH || 3.15;
    if (swingP > 0) {
      const punch = Math.sin(swingP * Math.PI);
      sp.scale.set(bw * (1 + punch * 0.14), bh * (1 - punch * 0.07), 1);
      sp.position.y = punch * 0.14;
      sp.material.rotation = (hero._facingLeft ? 1 : -1) * punch * 0.12;
    } else if (spd > 0.25) {
      const freq = 13.0;
      const bounce = Math.abs(Math.sin(hero._animTime * freq));
      const squash = Math.sin(hero._animTime * freq * 2) * 0.045;
      sp.scale.set(bw * (1 - squash), bh * (1 + squash), 1);
      sp.position.y = bounce * 0.16;
      sp.material.rotation = Math.sin(hero._animTime * freq) * 0.04;
    } else {
      const breathe = Math.sin(hero._animTime * 3.0) * 0.024;
      sp.scale.set(bw * (1 - breathe * 0.5), bh * (1 + breathe), 1);
      sp.position.y = 0;
      sp.material.rotation = 0;
    }
  }

  function animateFairySprite(fairy, dt) {
    if (!fairy || !fairy.sprite) return;
    const sp = fairy.sprite;
    const step = Math.min(0.05, dt || 0.016);
    fairy._animTime = (fairy._animTime || sp.userData._animPhase || 0) + step;

    const root = fairy.root;
    if (root && fairy._prevX !== undefined) {
      const dx = root.position.x - fairy._prevX;
      if (Math.abs(dx) > 0.004) fairy._facingLeft = dx < 0;
    }
    if (root) fairy._prevX = root.position.x;

    const assetId = fairy.crewAssetId || "fairy_worker";
    setSpriteTexture(sp, assetId, Boolean(fairy._facingLeft));

    const bw = sp.userData._baseW || 2.25;
    const bh = sp.userData._baseH || 2.25;
    if (fairy._idle) {
      const breathe = Math.sin(fairy._animTime * 3.0) * 0.025;
      sp.position.y = 0;
      sp.scale.set(bw * (1 - breathe * 0.5), bh * (1 + breathe), 1);
      sp.material.rotation = 0;
    } else {
      const walkBob = Math.abs(Math.sin(fairy._animTime * 9.0)) * 0.14;
      const pulse = Math.sin(fairy._animTime * 11.0) * 0.035;
      sp.position.y = walkBob;
      sp.scale.set(bw * (1 - pulse * 0.5), bh * (1 + pulse), 1);
      sp.material.rotation = Math.sin(fairy._animTime * 4.5) * 0.04;
    }
  }

  function animateMonsterSprite(monster, dt, slowed) {
    if (!monster || !monster.sprite) return;
    const sp = monster.sprite;
    const step = Math.min(0.05, dt || 0.016);
    monster._animTime = (monster._animTime || sp.userData._animPhase || 0) + step * (slowed ? 0.55 : 1.0);

    const bw = sp.userData._baseW || 2.78;
    const bh = sp.userData._baseH || 2.78;
    const walk = Math.abs(Math.sin(monster._animTime * 8.2));
    const sq = Math.sin(monster._animTime * 16.4) * 0.05;
    sp.position.y = walk * 0.12;
    sp.scale.set(bw * (1 - sq), bh * (1 + sq), 1);
    sp.material.rotation = Math.sin(monster._animTime * 8.2) * 0.04;
  }

  function animateBuildingSprite(bld, processing, dt) {
    if (!bld || !bld.sprite) return;
    const sp = bld.sprite;
    const step = Math.min(0.05, dt || 0.016);
    bld._animTime = (bld._animTime || 0) + step;

    const bw = sp.userData._baseW || 3.4;
    const bh = sp.userData._baseH || 3.4;
    if (processing) {
      const pulse = Math.sin(bld._animTime * 8.5) * 0.045;
      sp.scale.set(bw * (1 + pulse), bh * (1 - pulse * 0.7), 1);
      sp.position.y = Math.max(0, Math.sin(bld._animTime * 8.5)) * 0.04;
    } else {
      const idle = Math.sin(bld._animTime * 2.1) * 0.012;
      sp.scale.set(bw * (1 - idle * 0.4), bh * (1 + idle), 1);
      sp.position.y = 0;
    }
  }

  function animateTreeSway(treeSprite, time, phase) {
    if (!treeSprite || !treeSprite.material) return;
    treeSprite.material.rotation = Math.sin(time * 1.45 + phase) * 0.032;
  }

  window.SpriteRenderer = {
    createBillboardSprite,
    setSpriteTexture,
    animateHeroSprite,
    animateFairySprite,
    animateMonsterSprite,
    animateBuildingSprite,
    animateTreeSway,
  };
})();

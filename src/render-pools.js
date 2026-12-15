// =============================================================================
// src/render-pools.js - Object Pooling for VFX, Flying Items, Slash Arcs & Mobs
// Eliminates per-frame Three.js geometry/material/mesh allocations and GC stalls.
// =============================================================================
(function () {
  "use strict";

  const ITEM_SPRITE_MAP = {
    ore: "brick_crystal",
    stardust: "crystal_icon",
    gold: "hex_mana_gem",
    star_crystal: "brick_crystal",
    philosopher_stone: "brick_potion",
    cash_bundle: "hex_mana_gem",
  };

  let _vfxGroup = null;
  let _unitGroup = null;
  let _burstGeo = null;
  const _burstMatMap = new Map();
  const _burstPool = [];
  const _ringPool = [];
  let _ringGeo = null;
  const _slashPool = [];
  const _flyingPool = [];
  const _monsterPool = new Map();

  function getBurstMat(color) {
    if (_burstMatMap.has(color)) return _burstMatMap.get(color);
    const mat = new THREE.MeshBasicMaterial({ color });
    _burstMatMap.set(color, mat);
    return mat;
  }

  function init(vfxGroup, unitGroup) {
    _vfxGroup = vfxGroup || null;
    _unitGroup = unitGroup || null;
    if (typeof THREE === "undefined" || !_vfxGroup) return;

    if (!_burstGeo) _burstGeo = new THREE.SphereGeometry(0.11, 6, 6);
    if (_burstPool.length === 0) {
      const defaultMat = getBurstMat(0xffffff);
      for (let i = 0; i < 48; i++) {
        const mesh = new THREE.Mesh(_burstGeo, defaultMat);
        mesh.visible = false;
        _vfxGroup.add(mesh);
        _burstPool.push({
          mesh,
          active: false,
          vx: 0,
          vy: 0,
          vz: 0,
          life: 0,
          maxLife: 0.42,
          gravity: 7.5,
        });
      }
    }

    if (!_ringGeo) _ringGeo = new THREE.RingGeometry(0.55, 0.8, 24);
    if (_ringPool.length === 0) {
      for (let i = 0; i < 12; i++) {
        const mat = new THREE.MeshBasicMaterial({
          color: 0xffffff,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.85,
          depthWrite: false,
        });
        const mesh = new THREE.Mesh(_ringGeo, mat);
        mesh.rotation.x = -Math.PI * 0.5;
        mesh.visible = false;
        _vfxGroup.add(mesh);
        _ringPool.push({
          mesh,
          mat,
          active: false,
          maxScale: 2,
          life: 0,
          maxLife: 0.4,
        });
      }
    }

    if (_slashPool.length === 0 && window.SpriteRenderer) {
      for (let i = 0; i < 6; i++) {
        const sp = window.SpriteRenderer.createBillboardSprite("slash_arc", {
          w: 2.0,
          h: 2.0,
          anchorY: 0.5,
          alphaTest: 0.03,
          renderOrder: 12,
        });
        if (sp) {
          sp.visible = false;
          _vfxGroup.add(sp);
          _slashPool.push({
            sprite: sp,
            active: false,
            life: 0,
            maxLife: 0.22,
            baseScale: 2.0,
          });
        }
      }
    }

    if (_flyingPool.length === 0 && window.SpriteRenderer) {
      for (let i = 0; i < 24; i++) {
        const sp = window.SpriteRenderer.createBillboardSprite("brick_crystal", {
          w: 0.64,
          h: 0.64,
          anchorY: 0.5,
          alphaTest: 0.05,
          renderOrder: 10,
        });
        if (sp) {
          sp.visible = false;
          _vfxGroup.add(sp);
          _flyingPool.push({
            sprite: sp,
            active: false,
            sx: 0,
            sy: 0,
            sz: 0,
            tx: 0,
            ty: 0,
            tz: 0,
            t: 0,
            dur: 0.22,
            onArrive: null,
          });
        }
      }
    }
  }

  function spawnBurst(x, y, z, color, count = 6, isMobile = false) {
    if (!_vfxGroup) return false;
    const cap = isMobile ? Math.min(3, count) : Math.min(6, count);
    const mat = getBurstMat(color);
    let spawned = 0;
    for (let i = 0; i < cap; i++) {
      let slot = null;
      for (let j = 0; j < _burstPool.length; j++) {
        if (!_burstPool[j].active) {
          slot = _burstPool[j];
          break;
        }
      }
      if (!slot) {
        slot = _burstPool[0];
        for (let j = 1; j < _burstPool.length; j++) {
          if (_burstPool[j].life > slot.life) slot = _burstPool[j];
        }
      }
      if (!slot) break;
      slot.active = true;
      slot.life = 0;
      slot.maxLife = 0.42;
      slot.gravity = 7.5;
      const ang = (Math.PI * 2 * i) / cap + Math.random() * 0.4;
      const spd = 2.0 + Math.random() * 3.0;
      slot.vx = Math.cos(ang) * spd;
      slot.vy = 2.2 + Math.random() * 2.0;
      slot.vz = Math.sin(ang) * spd;
      slot.mesh.material = mat;
      slot.mesh.position.set(x, y, z);
      slot.mesh.scale.setScalar(1);
      slot.mesh.visible = true;
      spawned++;
    }
    return spawned > 0;
  }

  function spawnRing(x, y, z, color, maxScale, dur = 0.4) {
    if (!_vfxGroup || _ringPool.length === 0) return false;
    let slot = null;
    for (let i = 0; i < _ringPool.length; i++) {
      if (!_ringPool[i].active) {
        slot = _ringPool[i];
        break;
      }
    }
    if (!slot) {
      slot = _ringPool[0];
      for (let i = 1; i < _ringPool.length; i++) {
        if (_ringPool[i].life > slot.life) slot = _ringPool[i];
      }
    }
    slot.active = true;
    slot.life = 0;
    slot.maxLife = dur;
    slot.maxScale = maxScale;
    slot.mat.color.setHex(color);
    slot.mat.opacity = 0.85;
    slot.mesh.position.set(x, y, z);
    slot.mesh.scale.set(0.5, 0.5, 1);
    slot.mesh.visible = true;
    return true;
  }

  function spawnSlashArc(x, y, z, dirX = 1, scale = 2.0) {
    if (!_vfxGroup || _slashPool.length === 0) return false;
    let slot = null;
    for (let i = 0; i < _slashPool.length; i++) {
      if (!_slashPool[i].active) {
        slot = _slashPool[i];
        break;
      }
    }
    if (!slot) slot = _slashPool[0];
    if (window.SpriteRenderer) {
      window.SpriteRenderer.setSpriteTexture(slot.sprite, "slash_arc", dirX < 0);
    }
    slot.active = true;
    slot.life = 0;
    slot.maxLife = 0.22;
    slot.baseScale = scale;
    slot.sprite.position.set(x, y, z);
    slot.sprite.material.opacity = 0.95;
    slot.sprite.material.rotation = (dirX < 0 ? 0.35 : -0.35);
    slot.sprite.scale.setScalar(scale * 0.7);
    slot.sprite.visible = true;
    return true;
  }

  function spawnFlyingItem(itemType, sx, sy, sz, tx, ty, tz, onArrive) {
    if (!_vfxGroup || _flyingPool.length === 0) return false;
    let slot = null;
    for (let i = 0; i < _flyingPool.length; i++) {
      if (!_flyingPool[i].active) {
        slot = _flyingPool[i];
        break;
      }
    }
    if (!slot) {
      // Force-complete oldest flying item if pool saturated
      slot = _flyingPool[0];
      if (slot.onArrive) slot.onArrive();
    }
    const assetId = ITEM_SPRITE_MAP[itemType] || "brick_crystal";
    if (window.SpriteRenderer) {
      window.SpriteRenderer.setSpriteTexture(slot.sprite, assetId, false);
    }
    slot.active = true;
    slot.sx = sx;
    slot.sy = sy;
    slot.sz = sz;
    slot.tx = tx;
    slot.ty = ty;
    slot.tz = tz;
    slot.t = 0;
    slot.dur = 0.22;
    slot.onArrive = onArrive || null;
    slot.sprite.position.set(sx, sy, sz);
    slot.sprite.scale.setScalar(0.68);
    slot.sprite.visible = true;
    return true;
  }

  function acquireMonster(species, waveTier, isBoss, spriteId = null) {
    const key = spriteId || `${species || "forest"}_${isBoss ? "boss" : "mob"}`;
    const bucket = _monsterPool.get(key);
    let ent = bucket && bucket.length > 0 ? bucket.pop() : null;
    if (!ent && window.Entities) {
      ent = window.Entities.createCuteMonster(species, waveTier, isBoss, spriteId);
      if (ent) ent._poolKey = key;
    }
    if (ent && ent.root) {
      ent.root.visible = true;
      if (ent.hpFillPivot) ent.hpFillPivot.scale.x = 1;
      if (ent.sprite && ent.sprite.material) {
        ent.sprite.material.color.setHex(0xffffff);
      }
    }
    return ent;
  }

  function releaseMonster(ent) {
    if (!ent || !ent.root) return;
    if (_unitGroup) _unitGroup.remove(ent.root);
    ent.root.visible = false;
    const key = ent._poolKey;
    if (!key) return;
    let bucket = _monsterPool.get(key);
    if (!bucket) {
      bucket = [];
      _monsterPool.set(key, bucket);
    }
    if (bucket.length < 24) {
      bucket.push(ent);
    }
  }

  function update(dt) {
    for (let i = 0; i < _burstPool.length; i++) {
      const fx = _burstPool[i];
      if (!fx.active) continue;
      fx.life += dt;
      if (fx.life >= fx.maxLife) {
        fx.active = false;
        fx.mesh.visible = false;
        continue;
      }
      const p = fx.life / fx.maxLife;
      fx.vy -= fx.gravity * dt;
      fx.mesh.position.x += fx.vx * dt;
      fx.mesh.position.y = Math.max(0.1, fx.mesh.position.y + fx.vy * dt);
      fx.mesh.position.z += fx.vz * dt;
      fx.mesh.scale.setScalar(Math.max(0.05, 1 - p * 0.8));
    }

    for (let i = 0; i < _ringPool.length; i++) {
      const r = _ringPool[i];
      if (!r.active) continue;
      r.life += dt;
      if (r.life >= r.maxLife) {
        r.active = false;
        r.mesh.visible = false;
        continue;
      }
      const p = r.life / r.maxLife;
      const sc = 0.5 + p * r.maxScale;
      r.mesh.scale.set(sc, sc, 1);
      r.mat.opacity = (1 - p) * 0.85;
    }

    for (let i = 0; i < _slashPool.length; i++) {
      const s = _slashPool[i];
      if (!s.active) continue;
      s.life += dt;
      if (s.life >= s.maxLife) {
        s.active = false;
        s.sprite.visible = false;
        continue;
      }
      const p = s.life / s.maxLife;
      const sc = s.baseScale * (0.75 + p * 0.55);
      s.sprite.scale.setScalar(sc);
      s.sprite.material.opacity = 1 - p * p;
    }

    for (let i = 0; i < _flyingPool.length; i++) {
      const fb = _flyingPool[i];
      if (!fb.active) continue;
      fb.t += dt;
      const p = Math.min(1, fb.t / fb.dur);
      fb.sprite.position.set(
        fb.sx + (fb.tx - fb.sx) * p,
        fb.sy + (fb.ty - fb.sy) * p + Math.sin(p * Math.PI) * 1.45,
        fb.sz + (fb.tz - fb.sz) * p
      );
      fb.sprite.material.rotation = p * 4.5;
      const pop = 0.68 * (1 + Math.sin(p * Math.PI) * 0.25);
      fb.sprite.scale.setScalar(pop);
      if (p >= 1) {
        fb.active = false;
        fb.sprite.visible = false;
        fb.sprite.material.rotation = 0;
        const cb = fb.onArrive;
        fb.onArrive = null;
        if (cb) cb();
      }
    }
  }

  function clearActive() {
    for (let i = 0; i < _burstPool.length; i++) {
      _burstPool[i].active = false;
      _burstPool[i].mesh.visible = false;
    }
    for (let i = 0; i < _ringPool.length; i++) {
      _ringPool[i].active = false;
      _ringPool[i].mesh.visible = false;
    }
    for (let i = 0; i < _slashPool.length; i++) {
      _slashPool[i].active = false;
      _slashPool[i].sprite.visible = false;
    }
    for (let i = 0; i < _flyingPool.length; i++) {
      _flyingPool[i].active = false;
      _flyingPool[i].sprite.visible = false;
      _flyingPool[i].onArrive = null;
    }
  }

  function disposeAll() {
    clearActive();
    if (_burstGeo) {
      _burstGeo.dispose();
      _burstGeo = null;
    }
    _burstMatMap.forEach((m) => m && m.dispose && m.dispose());
    _burstMatMap.clear();
    _burstPool.length = 0;
    if (_ringGeo) {
      _ringGeo.dispose();
      _ringGeo = null;
    }
    for (const r of _ringPool) {
      if (r.mat && r.mat.dispose) r.mat.dispose();
    }
    _ringPool.length = 0;
    for (const s of _slashPool) {
      if (s.sprite && s.sprite.material && s.sprite.material.dispose) s.sprite.material.dispose();
    }
    _slashPool.length = 0;
    for (const f of _flyingPool) {
      if (f.sprite && f.sprite.material && f.sprite.material.dispose) f.sprite.material.dispose();
    }
    _flyingPool.length = 0;
    _monsterPool.clear();
  }

  window.RenderPools = {
    init,
    spawnBurst,
    spawnRing,
    spawnSlashArc,
    spawnFlyingItem,
    acquireMonster,
    releaseMonster,
    update,
    clearActive,
    disposeAll,
  };
})();

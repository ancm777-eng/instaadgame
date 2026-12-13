// =============================================================================
// src/sprites.js - Asset-Bundle Mapper, Billboard Planes & Canvas Floor UI
// =============================================================================
(function (root) {
  "use strict";

  const _spriteTexCache = {};
  const _cocTexCache = {};
  const _vfxTexCache = {};
  let _manifestById = null;
  let _planeUnitGeo = null;

  function ensureManifestMap() {
    if (_manifestById) return _manifestById;
    _manifestById = {};
    const manifest = root.ASSET_MANIFEST;
    if (manifest && Array.isArray(manifest.assets)) {
      for (let i = 0; i < manifest.assets.length; i++) {
        const entry = manifest.assets[i];
        _manifestById[entry.id] = entry;
      }
    }
    return _manifestById;
  }

  function applySrgb(tex) {
    if (!tex || typeof THREE === "undefined") return;
    if (THREE.SRGBColorSpace) {
      tex.colorSpace = THREE.SRGBColorSpace;
    } else if (THREE.sRGBEncoding) {
      tex.encoding = THREE.sRGBEncoding;
    }
  }

  function makeTextureFromSrc(src, linear = false) {
    if (typeof THREE === "undefined" || !src) return null;
    if (typeof Image === "function") {
      const img = new Image();
      const tex = new THREE.Texture(img);
      img.onload = () => {
        tex.needsUpdate = true;
      };
      img.src = src;
      if (!linear) applySrgb(tex);
      return tex;
    }
    const tex = new THREE.TextureLoader().load(src);
    if (!linear) applySrgb(tex);
    return tex;
  }

  function getDataUrl(id) {
    const urls = root.ASSET_DATA_URLS;
    if (urls && urls[id]) return urls[id];
    const map = ensureManifestMap();
    return map[id] ? map[id].path : "";
  }

  function getManifestMeta(id) {
    const map = ensureManifestMap();
    return map[id] || null;
  }

  function getSpriteTexture(id) {
    if (_spriteTexCache[id]) return _spriteTexCache[id];
    const src = getDataUrl(id);
    if (!src) return null;
    const tex = makeTextureFromSrc(src, false);
    if (tex) {
      tex.wrapS = THREE.ClampToEdgeWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.minFilter = THREE.LinearFilter;
      tex.magFilter = THREE.LinearFilter;
      _spriteTexCache[id] = tex;
    }
    return tex;
  }

  function getCocTexture(name, repeatX = 1, repeatY = 1) {
    const cacheKey = `${name}:${repeatX}x${repeatY}`;
    if (_cocTexCache[cacheKey]) return _cocTexCache[cacheKey];

    const bundle = root.COC_TEXTURES_BUNDLE;
    const src = bundle && bundle[name];
    if (!src || typeof THREE === "undefined") return null;

    let base = _cocTexCache[name];
    if (!base) {
      const isLinear =
        name === "coc_contact_ao" ||
        name === "coc_contact_ao_rect" ||
        name === "coc_stone_bump" ||
        name === "coc_wood_bump";
      base = makeTextureFromSrc(src, isLinear);
      if (isLinear) {
        base.wrapS = THREE.ClampToEdgeWrapping;
        base.wrapT = THREE.ClampToEdgeWrapping;
      } else {
        base.wrapS = THREE.RepeatWrapping;
        base.wrapT = THREE.RepeatWrapping;
      }
      _cocTexCache[name] = base;
    }

    if (repeatX === 1 && repeatY === 1) return base;
    const cloned = base.clone();
    cloned.wrapS = base.wrapS;
    cloned.wrapT = base.wrapT;
    cloned.repeat.set(repeatX, repeatY);
    if (base.colorSpace) cloned.colorSpace = base.colorSpace;
    if (base.encoding) cloned.encoding = base.encoding;
    cloned.needsUpdate = true;
    _cocTexCache[cacheKey] = cloned;
    return cloned;
  }

  function getVfxTexture(name, repeat = false) {
    const key = `${name}:${repeat ? "rep" : "clamp"}`;
    if (_vfxTexCache[key]) return _vfxTexCache[key];
    const bundle = root.VFX_BUNDLE;
    const src = bundle && bundle[name];
    if (!src || typeof THREE === "undefined") return null;
    const tex = makeTextureFromSrc(src, false);
    if (repeat) {
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
    } else {
      tex.wrapS = THREE.ClampToEdgeWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
    }
    _vfxTexCache[key] = tex;
    return tex;
  }

  function unitPlaneGeo() {
    if (!_planeUnitGeo) {
      _planeUnitGeo = new THREE.PlaneGeometry(1, 1);
    }
    return _planeUnitGeo;
  }

  function createBillboard(assetId, opts = {}) {
    const meta = getManifestMeta(assetId);
    const defaultW = meta && meta.worldSize ? meta.worldSize.w : 1.5;
    const defaultH = meta && meta.worldSize ? meta.worldSize.h : 1.5;
    const w = opts.width || (opts.scale ? opts.scale : defaultW);
    const h = opts.height || (opts.scale ? opts.scale * (defaultH / defaultW) : defaultH);
    const anchorY =
      opts.anchorY !== undefined
        ? opts.anchorY
        : meta && meta.anchor
        ? meta.anchor.y
        : 0.9;

    const group = new THREE.Group();
    const tex = getSpriteTexture(assetId);
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      alphaTest: opts.alphaTest !== undefined ? opts.alphaTest : 0.12,
      side: THREE.DoubleSide,
      depthWrite: opts.depthWrite !== undefined ? opts.depthWrite : true,
    });

    const mesh = new THREE.Mesh(unitPlaneGeo(), mat);
    mesh.scale.set(w, h, 1);
    mesh.position.y = (anchorY - 0.5) * h + (opts.yOffset || 0);
    if (opts.renderOrder !== undefined) {
      mesh.renderOrder = opts.renderOrder;
    }
    group.add(mesh);

    let currentId = assetId;
    let facingSign = 1;

    return {
      group,
      mesh,
      material: mat,
      baseWidth: w,
      baseHeight: h,
      baseAnchorY: anchorY,
      setTexture(nextId) {
        if (currentId === nextId) return;
        const nextTex = getSpriteTexture(nextId);
        if (nextTex) {
          mat.map = nextTex;
          mat.needsUpdate = true;
          currentId = nextId;
        }
      },
      setFacing(dirX) {
        facingSign = dirX < 0 ? -1 : 1;
        mesh.scale.x = Math.abs(mesh.scale.x) * facingSign;
      },
      setSquash(sx, sy) {
        mesh.scale.x = w * sx * facingSign;
        mesh.scale.y = h * sy;
        mesh.position.y = (anchorY - 0.5) * (h * sy) + (opts.yOffset || 0);
      },
      setTint(hex) {
        mat.color.setHex(hex);
      },
      setOpacity(alpha) {
        mat.opacity = alpha;
      },
    };
  }

  function createContactShadow(radius = 0.85, opacity = 0.65) {
    const tex = getCocTexture("coc_contact_ao");
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(unitPlaneGeo(), mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.scale.set(radius * 2, radius * 2, 1);
    mesh.position.y = 0.025;
    mesh.renderOrder = 1;
    return mesh;
  }

  function roundRect(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w * 0.5, h * 0.5);
    ctx.beginPath();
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

  function createCanvasBar(worldW = 1.4, worldH = 0.22) {
    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 44;
    const ctx = canvas.getContext("2d");
    const tex = new THREE.CanvasTexture(canvas);
    applySrgb(tex);

    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(unitPlaneGeo(), mat);
    mesh.scale.set(worldW, worldH, 1);
    mesh.renderOrder = 20;

    let lastKey = "";

    function update(ratio, fillColor = "#4ade80", label = "") {
      const clamped = Math.max(0, Math.min(1, ratio));
      const pctKey = `${Math.round(clamped * 100)}|${fillColor}|${label}`;
      if (pctKey === lastKey) return;
      lastKey = pctKey;

      ctx.clearRect(0, 0, canvas.width, canvas.height);
      roundRect(ctx, 4, 4, 248, 36, 16);
      ctx.fillStyle = "rgba(15, 23, 42, 0.88)";
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = "#f7dca1";
      ctx.stroke();

      if (clamped > 0.01) {
        const innerW = Math.max(12, Math.round(236 * clamped));
        roundRect(ctx, 10, 10, innerW, 24, 10);
        ctx.fillStyle = fillColor;
        ctx.fill();
      }

      if (label) {
        ctx.font = "bold 18px sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = "#ffffff";
        ctx.strokeStyle = "rgba(0,0,0,0.75)";
        ctx.lineWidth = 4;
        ctx.strokeText(label, 128, 22);
        ctx.fillText(label, 128, 22);
      }

      tex.needsUpdate = true;
    }

    update(1, "#4ade80", "");
    return { mesh, update };
  }

  function createMaxBadge() {
    const canvas = document.createElement("canvas");
    canvas.width = 192;
    canvas.height = 80;
    const ctx = canvas.getContext("2d");

    roundRect(ctx, 8, 8, 176, 64, 28);
    const grad = ctx.createLinearGradient(0, 8, 0, 72);
    grad.addColorStop(0, "#fb7185");
    grad.addColorStop(1, "#be123c");
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = "#fef08a";
    ctx.stroke();

    ctx.font = "900 34px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#ffffff";
    ctx.strokeStyle = "#4c0519";
    ctx.lineWidth = 5;
    ctx.strokeText("MAX!", 96, 42);
    ctx.fillText("MAX!", 96, 42);

    const tex = new THREE.CanvasTexture(canvas);
    applySrgb(tex);
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(unitPlaneGeo(), mat);
    mesh.scale.set(1.15, 0.48, 1);
    mesh.renderOrder = 25;
    return mesh;
  }

  function createThoughtBubble() {
    const group = new THREE.Group();
    const bgCanvas = document.createElement("canvas");
    bgCanvas.width = 160;
    bgCanvas.height = 160;
    const ctx = bgCanvas.getContext("2d");

    roundRect(ctx, 14, 14, 132, 114, 38);
    ctx.fillStyle = "rgba(255, 252, 240, 0.94)";
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = "#241434";
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(68, 126);
    ctx.lineTo(80, 148);
    ctx.lineTo(94, 126);
    ctx.closePath();
    ctx.fillStyle = "rgba(255, 252, 240, 0.94)";
    ctx.fill();
    ctx.stroke();

    const bgTex = new THREE.CanvasTexture(bgCanvas);
    applySrgb(bgTex);
    const bgMat = new THREE.MeshBasicMaterial({
      map: bgTex,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const bgMesh = new THREE.Mesh(unitPlaneGeo(), bgMat);
    bgMesh.scale.set(0.85, 0.85, 1);
    bgMesh.renderOrder = 18;
    group.add(bgMesh);

    const iconMat = new THREE.MeshBasicMaterial({
      map: getSpriteTexture("potion_icon"),
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const iconMesh = new THREE.Mesh(unitPlaneGeo(), iconMat);
    iconMesh.scale.set(0.56, 0.56, 1);
    iconMesh.position.set(0, 0.05, 0.02);
    iconMesh.renderOrder = 19;
    group.add(iconMesh);

    return group;
  }

  function createZoneRing(label, accentHex = "#38bdf8", radius = 1.55) {
    const canvas = document.createElement("canvas");
    canvas.width = 384;
    canvas.height = 384;
    const ctx = canvas.getContext("2d");
    const cx = 192;
    const cy = 192;

    ctx.beginPath();
    ctx.arc(cx, cy, 174, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(15, 23, 42, 0.24)";
    ctx.fill();
    ctx.lineWidth = 10;
    ctx.setLineDash([22, 14]);
    ctx.strokeStyle = accentHex;
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.beginPath();
    ctx.arc(cx, cy, 152, 0, Math.PI * 2);
    ctx.lineWidth = 4;
    ctx.strokeStyle = "rgba(255,255,255,0.45)";
    ctx.stroke();

    if (label) {
      roundRect(ctx, 84, 290, 216, 56, 20);
      ctx.fillStyle = "rgba(15, 23, 42, 0.84)";
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = accentHex;
      ctx.stroke();

      ctx.font = "bold 28px 'Jua', sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#f8fafc";
      ctx.fillText(label, cx, 319);
    }

    const tex = new THREE.CanvasTexture(canvas);
    applySrgb(tex);
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(unitPlaneGeo(), mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.scale.set(radius * 2, radius * 2, 1);
    mesh.position.y = 0.035;
    mesh.renderOrder = 2;
    return mesh;
  }

  function createUnlockPadVisual(padConfig) {
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext("2d");

    const tex = new THREE.CanvasTexture(canvas);
    applySrgb(tex);
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(unitPlaneGeo(), mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.scale.set(padConfig.radius * 2.15, padConfig.radius * 2.15, 1);
    mesh.position.set(padConfig.pos.x, 0.045, padConfig.pos.z);
    mesh.renderOrder = 3;

    let lastKey = "";

    function draw(paid, cost, unlocked) {
      const rem = Math.max(0, cost - paid);
      const pct = cost > 0 ? Math.min(1, paid / cost) : 1;
      const key = `${paid}|${cost}|${unlocked}`;
      if (key === lastKey) return;
      lastKey = key;

      ctx.clearRect(0, 0, 512, 512);
      if (unlocked) {
        tex.needsUpdate = true;
        mesh.visible = false;
        return;
      }
      mesh.visible = true;

      // Outer glowing card
      roundRect(ctx, 28, 28, 456, 456, 72);
      const bg = ctx.createLinearGradient(0, 28, 0, 484);
      bg.addColorStop(0, "rgba(18, 28, 54, 0.88)");
      bg.addColorStop(1, "rgba(30, 41, 72, 0.92)");
      ctx.fillStyle = bg;
      ctx.fill();
      ctx.lineWidth = 14;
      ctx.strokeStyle = "#facc15";
      ctx.stroke();

      // Circular gauge track
      const cx = 256;
      const cy = 205;
      const r = 104;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.lineWidth = 22;
      ctx.strokeStyle = "rgba(148, 163, 184, 0.25)";
      ctx.stroke();

      if (pct > 0) {
        ctx.beginPath();
        ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * pct);
        ctx.lineWidth = 22;
        ctx.lineCap = "round";
        ctx.strokeStyle = "#38bdf8";
        ctx.stroke();
      }

      // Cost number inside ring
      ctx.font = "900 58px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#fef08a";
      ctx.fillText(`💎 ${rem}`, cx, cy);

      // Title & subtitle
      ctx.font = "bold 40px 'Jua', sans-serif";
      ctx.fillStyle = "#ffffff";
      ctx.fillText(padConfig.title, cx, 368);

      ctx.font = "bold 28px sans-serif";
      ctx.fillStyle = "#7dd3fc";
      ctx.fillText(padConfig.sub, cx, 422);

      tex.needsUpdate = true;
    }

    draw(0, padConfig.cost, false);
    return { mesh, update: draw };
  }

  root.AlchemySprites = {
    getDataUrl,
    getManifestMeta,
    getSpriteTexture,
    getCocTexture,
    getVfxTexture,
    createBillboard,
    createContactShadow,
    createCanvasBar,
    createMaxBadge,
    createThoughtBubble,
    createZoneRing,
    createUnlockPadVisual,
  };
})(typeof window !== "undefined" ? window : globalThis);

// =============================================================================
// src/engine.js - Mobile Portrait 3D Scene, Luxury Arcane Atelier Lighting,
// Compact Compound Floor, South Resource Valley & East Siege Gate
// =============================================================================

(function () {
  "use strict";

  const ORTHO_HALF_H_PORTRAIT = 10.6;
  const ORTHO_HALF_H_LANDSCAPE = 10.8;
  const CAM_OFFSET = new THREE.Vector3(0, 31.0, 20.5);
  const CAM_LOOK_AHEAD = 0.0;
  const SHADOW_FRUSTUM_HALF = 23;
  const IS_MOBILE =
    typeof navigator !== "undefined" &&
    (/Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent || "") ||
      (navigator.maxTouchPoints > 1 && typeof window !== "undefined" && window.innerWidth <= 1024));

  // Compact 36m x 28m Luxury Atelier Compound
  const TOWN_BOUNDS = {
    minX: -18,
    maxX: 18,
    minZ: -16,
    maxZ: 12,
    cornerRadius: 2.5,
  };

  let renderer = null;
  let scene = null;
  let camera = null;
  let dirLight = null;
  let containerEl = null;
  let bloomComposer = null;

  let worldGroup = null;
  let envGroup = null;
  let stationGroup = null;
  let nodeGroup = null;
  let itemGroup = null;
  let unitGroup = null;
  let vfxGroup = null;

  const camTarget = new THREE.Vector3(0, 0.8, 0);
  const camDesiredPos = new THREE.Vector3(0, 22, 17);
  const lookAheadVec = new THREE.Vector3(0, 0, 0);
  let _viewportW = 390;
  let _viewportH = 844;
  const _projVec = typeof THREE !== "undefined" ? new THREE.Vector3() : null;
  let shakeIntensity = 0;

  let _shadowTex = null;
  let _glowTex = null;
  const _cocTexCache = {};
  let _cocAoGeo = null;
  let _cocAoMat = null;
  let _sceneryPopulated = false;
  let meadowMesh = null;
  let eastLaneMesh = null;
  const camPan = { active: false, tx: 0, tz: 0, timer: 0, duration: 1.4 };
  const fireflies = [];
  const swayTrees = [];
  let ambientTime = 0;

  function getCocTexture(name, repeatX = 1, repeatY = 1) {
    if (typeof window !== "undefined" && window.AssetPreloader && typeof window.AssetPreloader.getCocTexture === "function") {
      const pre = window.AssetPreloader.getCocTexture(name, repeatX, repeatY);
      if (pre) return pre;
    }
    const cacheKey = name + ":" + repeatX + "x" + repeatY;
    if (_cocTexCache[cacheKey]) return _cocTexCache[cacheKey];
    const bundle = typeof window !== "undefined" ? window.COC_TEXTURES_BUNDLE : null;
    if (!bundle || !bundle[name] || typeof THREE === "undefined") return null;

    let base = _cocTexCache[name];
    if (!base) {
      if (typeof Image === "function") {
        const img = new Image();
        base = new THREE.Texture(img);
        img.onload = () => { base.needsUpdate = true; };
        img.src = bundle[name];
      } else {
        base = new THREE.TextureLoader().load(bundle[name]);
      }
      const isLinear =
        name === "coc_contact_ao" ||
        name === "coc_contact_ao_rect" ||
        name === "coc_stone_bump" ||
        name === "coc_wood_bump";
      if (!isLinear && THREE.SRGBColorSpace) base.colorSpace = THREE.SRGBColorSpace;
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
    cloned.needsUpdate = true;
    _cocTexCache[cacheKey] = cloned;
    return cloned;
  }

  let _cocAoRectMat = null;

  function addContactAO(parentGroup, radius = 1.8, yOffset = 0.025) {
    if (!parentGroup || typeof THREE === "undefined") return null;
    if (!_cocAoGeo) {
      _cocAoGeo = new THREE.PlaneGeometry(1, 1);
    }
    if (radius && typeof radius === "object") {
      const w = radius.w || 3.0;
      const d = radius.d || 2.6;
      const yo = radius.yOffset != null ? radius.yOffset : yOffset;
      if (!_cocAoRectMat) {
        const aoRectTex = getCocTexture("coc_contact_ao_rect") || getCocTexture("coc_contact_ao") || getShadowTexture();
        _cocAoRectMat = new THREE.MeshBasicMaterial({
          map: aoRectTex,
          transparent: true,
          opacity: 0.78,
          depthWrite: false,
        });
      }
      const mesh = new THREE.Mesh(_cocAoGeo, _cocAoRectMat);
      mesh.rotation.x = -Math.PI * 0.5;
      mesh.position.set(0, yo, 0);
      mesh.scale.set(w, d, 1);
      parentGroup.add(mesh);
      return mesh;
    }
    if (!_cocAoMat) {
      const aoTex = getCocTexture("coc_contact_ao") || getShadowTexture();
      _cocAoMat = new THREE.MeshBasicMaterial({
        map: aoTex,
        transparent: true,
        opacity: 0.74,
        depthWrite: false,
      });
    }
    const mesh = new THREE.Mesh(_cocAoGeo, _cocAoMat);
    mesh.rotation.x = -Math.PI * 0.5;
    mesh.position.set(0, yOffset, 0);
    mesh.scale.set(radius * 2, radius * 2, 1);
    parentGroup.add(mesh);
    return mesh;
  }

  function makeRadialCanvasTexture(innerRgba, midRgba, outerRgba, size = 128) {
    if (typeof document === "undefined") return null;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    const cx = size * 0.5;
    const grad = ctx.createRadialGradient(cx, cx, 0, cx, cx, cx);
    grad.addColorStop(0, innerRgba);
    grad.addColorStop(0.45, midRgba);
    grad.addColorStop(1, outerRgba);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    const tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    return tex;
  }

  function getShadowTexture() {
    if (!_shadowTex) {
      _shadowTex = makeRadialCanvasTexture("rgba(6,10,22,0.58)", "rgba(6,10,22,0.22)", "rgba(6,10,22,0)", 128);
    }
    return _shadowTex;
  }

  function getGlowTexture() {
    if (!_glowTex) {
      _glowTex = makeRadialCanvasTexture("rgba(255,255,255,0.95)", "rgba(255,255,255,0.38)", "rgba(255,255,255,0)", 128);
    }
    return _glowTex;
  }

  function makeMeadowTexture() {
    if (typeof document === "undefined") return null;
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    // Lush Organic Elven Forest Mossy Ground (Rich Olive / Sage / Emerald, Zero Whiteout)
    ctx.fillStyle = "#3f5c39";
    ctx.fillRect(0, 0, 512, 512);

    const tile = 64;
    const mossTones = ["#4d6e46", "#587c4f", "#44633e", "#5f8454"];
    for (let row = 0; row * tile < 512; row++) {
      for (let col = 0; col * tile < 512; col++) {
        const x = col * tile;
        const y = row * tile;
        const hash = Math.abs((row * 17 + col * 31) % mossTones.length);
        ctx.fillStyle = mossTones[hash];
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(x + 2, y + 2, tile - 4, tile - 4, 12);
        else ctx.rect(x + 2, y + 2, tile - 4, tile - 4);
        ctx.fill();

        // Soft dappled sunlight highlight & mossy crevice edge
        ctx.fillStyle = "rgba(182, 218, 138, 0.14)";
        ctx.fillRect(x + 8, y + 5, tile - 16, 4);
        ctx.fillStyle = "rgba(28, 46, 26, 0.22)";
        ctx.fillRect(x + 8, y + tile - 7, tile - 16, 4);
      }
    }

    // Dappled forest sunbeams & small mossy pebbles
    for (let i = 0; i < 24; i++) {
      const px = (i * 139 + 41) % 512;
      const py = (i * 193 + 17) % 512;
      ctx.fillStyle = i % 3 === 0 ? "rgba(220, 232, 148, 0.16)" : "rgba(116, 124, 102, 0.38)";
      ctx.beginPath();
      ctx.arc(px, py, i % 3 === 0 ? 14 + (i % 8) : 3 + (i % 3), 0, Math.PI * 2);
      ctx.fill();
    }

    // Warm forest clover tufts & tiny red/gold wildflowers
    const flowers = ["rgba(235, 118, 92, 0.78)", "rgba(245, 212, 108, 0.78)", "rgba(176, 148, 224, 0.72)"];
    for (let i = 0; i < 52; i++) {
      ctx.fillStyle = flowers[i % flowers.length];
      ctx.beginPath();
      ctx.arc((i * 107 + 23) % 512, (i * 151 + 37) % 512, 2.0 + (i % 2), 0, Math.PI * 2);
      ctx.fill();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(16, 16);
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  function makeCompoundFloorTexture() {
    if (typeof document === "undefined") return null;
    const W = 1024;
    const H = 800;
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    // Transparent Lush Alchemist Village Path & Plaza Overlay (lets lush green checker grass shine through 75%+ of the village!)
    ctx.clearRect(0, 0, W, H);

    const wx = (x) => ((x - TOWN_BOUNDS.minX) / (TOWN_BOUNDS.maxX - TOWN_BOUNDS.minX)) * W;
    const wz = (z) => ((z - TOWN_BOUNDS.minZ) / (TOWN_BOUNDS.maxZ - TOWN_BOUNDS.minZ)) * H;

    function drawCobbleStrip(x0, z0, x1, z1) {
      const px = wx(x0);
      const py = wz(z0);
      const pw = wx(x1) - px;
      const ph = wz(z1) - py;
      ctx.save();
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(px, py, pw, ph, 22);
      else ctx.rect(px, py, pw, ph);
      ctx.fillStyle = "rgba(92, 82, 60, 0.78)";
      ctx.fill();
      ctx.lineWidth = 5;
      ctx.strokeStyle = "rgba(85, 122, 82, 0.78)";
      ctx.stroke();
      ctx.clip();

      const stoneW = 28;
      const stoneH = 22;
      const tones = ["#a89878", "#968768", "#b5a687", "#8b7e62", "#9f9070"];
      const startRow = Math.floor(py / stoneH) - 1;
      const endRow = Math.ceil((py + ph) / stoneH) + 1;
      const startCol = Math.floor(px / stoneW) - 1;
      const endCol = Math.ceil((px + pw) / stoneW) + 1;
      for (let r = startRow; r <= endRow; r++) {
        const shift = (r % 2) * (stoneW * 0.5);
        for (let c = startCol; c <= endCol; c++) {
          const sx = c * stoneW + shift;
          const sy = r * stoneH;
          const hash = Math.abs((r * 29 + c * 17) % tones.length);
          ctx.fillStyle = tones[hash];
          ctx.beginPath();
          if (ctx.roundRect) ctx.roundRect(sx + 2, sy + 2, stoneW - 4, stoneH - 4, 6);
          else ctx.rect(sx + 2, sy + 2, stoneW - 4, stoneH - 4);
          ctx.fill();
          ctx.fillStyle = "rgba(255, 245, 214, 0.18)";
          ctx.fillRect(sx + 5, sy + 4, stoneW - 10, 2);
          ctx.fillStyle = "rgba(38, 42, 28, 0.30)";
          ctx.fillRect(sx + 5, sy + stoneH - 5, stoneW - 10, 2);
        }
      }
      ctx.restore();
    }

    // Weathered Elven Flagstone Cross-Walkways
    drawCobbleStrip(-16.8, -1.1, 17.6, 2.2);
    drawCobbleStrip(-2.1, -14.8, 2.1, 11.8);

    // Subtle North Elven Sanctuary Magic Circle Trim on Mossy Grass
    ctx.save();
    ctx.translate(wx(0), wz(-10.8));
    ctx.fillStyle = "rgba(42, 74, 62, 0.35)";
    ctx.beginPath(); ctx.arc(0, 0, 74, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "rgba(139, 233, 253, 0.65)";
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, 0, 70, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = "rgba(255, 232, 133, 0.55)";
    ctx.beginPath(); ctx.arc(0, 0, 50, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();

    // Central Elven Mossy Stone & Antique Gold Medallion Plaza around Spawn (0, 2.5)
    ctx.save();
    ctx.translate(wx(0), wz(2.5));
    ctx.beginPath(); ctx.arc(0, 0, 58, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(132, 118, 88, 0.88)"; ctx.fill();
    ctx.lineWidth = 5; ctx.strokeStyle = "rgba(196, 164, 107, 0.85)"; ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, 42, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(82, 102, 74, 0.82)"; ctx.fill();
    ctx.lineWidth = 2.5; ctx.strokeStyle = "rgba(139, 233, 253, 0.55)"; ctx.stroke();
    ctx.strokeStyle = "rgba(235, 206, 138, 0.52)";
    ctx.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 4;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * -36, Math.sin(a) * -36);
      ctx.lineTo(Math.cos(a) * 36, Math.sin(a) * 36);
      ctx.stroke();
    }
    ctx.restore();

    const tex = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  function buildEnvironmentFloor() {
    const meadowMat = new THREE.MeshLambertMaterial({ color: 0xdce6d4, map: makeMeadowTexture() });
    meadowMesh = new THREE.Mesh(new THREE.PlaneGeometry(180, 180), meadowMat);
    const meadow = meadowMesh;
    meadow.rotation.x = -Math.PI * 0.5;
    meadow.position.y = -0.06;
    meadow.receiveShadow = true;
    envGroup.add(meadow);

    function addFarmPlot(cx, cz, w, d, soilColor, borderColor) {
      const border = new THREE.Mesh(
        new THREE.BoxGeometry(w + 0.7, 0.1, d + 0.7),
        new THREE.MeshLambertMaterial({ color: borderColor })
      );
      border.position.set(cx, -0.05, cz);
      border.receiveShadow = true;
      envGroup.add(border);

      const soil = new THREE.Mesh(
        new THREE.PlaneGeometry(w, d),
        new THREE.MeshLambertMaterial({ color: soilColor })
      );
      soil.rotation.x = -Math.PI * 0.5;
      soil.position.set(cx, 0.03, cz);
      soil.receiveShadow = true;
      envGroup.add(soil);
    }

    // South Resource Valley: SW Ore Quarry & SE Enchanted Forest Glade
    addFarmPlot(-7.8, 14.4, 13.0, 8.6, 0x677882, 0x4e606b);
    addFarmPlot(7.8, 14.4, 13.0, 8.6, 0x5a6e59, 0x7c946b);

    // South Path (Warm Forest Earth)
    const southPath = new THREE.Mesh(
      new THREE.BoxGeometry(3.8, 0.04, 10.0),
      new THREE.MeshLambertMaterial({ color: 0x8e7c60 })
    );
    southPath.position.set(0, 0.015, 14.0);
    southPath.receiveShadow = true;
    envGroup.add(southPath);

    // East Monster Siege Lane (x = 18..40) - Simple Forest Path with Soft Edge Blend
    let roadAlphaTex = null;
    if (typeof document !== "undefined") {
      const ac = document.createElement("canvas");
      ac.width = 64;
      ac.height = 128;
      const actx = ac.getContext("2d");
      if (actx) {
        const g = actx.createLinearGradient(0, 0, 0, 128);
        g.addColorStop(0.0, "#000000");
        g.addColorStop(0.16, "#ffffff");
        g.addColorStop(0.84, "#ffffff");
        g.addColorStop(1.0, "#000000");
        actx.fillStyle = g;
        actx.fillRect(0, 0, 64, 128);
        roadAlphaTex = new THREE.CanvasTexture(ac);
        roadAlphaTex.needsUpdate = true;
      }
    }
    const roadMat = new THREE.MeshLambertMaterial({
      color: 0xdce4d2,
      alphaMap: roadAlphaTex || null,
      transparent: Boolean(roadAlphaTex),
      depthWrite: false,
    });
    eastLaneMesh = new THREE.Mesh(new THREE.PlaneGeometry(22.0, 9.2), roadMat);
    eastLaneMesh.rotation.x = -Math.PI * 0.5;
    eastLaneMesh.position.set(29.0, 0.02, 0);
    eastLaneMesh.receiveShadow = true;
    envGroup.add(eastLaneMesh);

    // Transparent Mossy Cobblestone Path Overlay over the Lush Green Grass (NO giant gray slab!)
    const compTex = makeCompoundFloorTexture();
    const deckMat = new THREE.MeshLambertMaterial({
      color: 0xffffff,
      map: compTex,
      transparent: true,
      depthWrite: false,
    });
    const w = TOWN_BOUNDS.maxX - TOWN_BOUNDS.minX;
    const d = TOWN_BOUNDS.maxZ - TOWN_BOUNDS.minZ;

    const topMesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), deckMat);
    topMesh.rotation.x = -Math.PI * 0.5;
    topMesh.position.set(0, 0.015, (TOWN_BOUNDS.minZ + TOWN_BOUNDS.maxZ) * 0.5);
    topMesh.receiveShadow = true;
    topMesh.renderOrder = -1;
    envGroup.add(topMesh);

    // Ornate Wrought-Iron Alchemist Street Lanterns (Zero-PointLight Light-Pool Decals for Mobile Perf!)
    const lanternSpots = [
      [-14.5, 2.2], [-4.2, 2.2], [4.2, 2.2], [14.5, 2.2],
      [-7.5, -8.6], [7.5, -8.6],
    ];
    const postMat = new THREE.MeshStandardMaterial({ color: 0x2d3340, roughness: 0.46, metalness: 0.72 });
    const lanternStoneMat = new THREE.MeshLambertMaterial({ color: 0x64625a });
    const lanternBrassMat = new THREE.MeshStandardMaterial({ color: 0xdba33a, roughness: 0.30, metalness: 0.82 });
    const lanternLeafMat = new THREE.MeshLambertMaterial({ color: 0x3b8c3b });
    const lanternFlowerMat = new THREE.MeshLambertMaterial({ color: 0xf472b6 });
    const glassMat = new THREE.MeshBasicMaterial({ color: 0xffe49c });
    const glowTex = getGlowTexture();
    const sharedLanternSpriteMat = glowTex
      ? new THREE.SpriteMaterial({
          map: glowTex,
          color: 0xffb84d,
          transparent: true,
          opacity: 0.55,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      : null;
    const sharedPoolMat = glowTex
      ? new THREE.MeshBasicMaterial({
          map: glowTex,
          color: 0xffd27d,
          transparent: true,
          opacity: 0.22,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      : null;
    const sharedPoolGeo = new THREE.PlaneGeometry(3.8, 3.8);
    const sharedBaseGeo = new THREE.CylinderGeometry(0.24, 0.32, 0.36, 8);
    const sharedPostGeo = new THREE.CylinderGeometry(0.065, 0.10, 2.55, 8);
    const sharedArmGeo = new THREE.BoxGeometry(0.56, 0.08, 0.08);
    const sharedCageCapGeo = new THREE.ConeGeometry(0.24, 0.22, 6);
    const sharedLampGeo = new THREE.CylinderGeometry(0.14, 0.11, 0.30, 6);
    const sharedLeafGeo = new THREE.DodecahedronGeometry(0.18, 0);
    const sharedPetalGeo = new THREE.SphereGeometry(0.07, 6, 6);

    for (const [lx, lz] of lanternSpots) {
      const g = new THREE.Group();
      g.position.set(lx, 0, lz);
      addContactAO(g, 0.75, 0.022);
      const base = new THREE.Mesh(sharedBaseGeo, lanternStoneMat);
      base.position.y = 0.18;
      base.castShadow = true;
      g.add(base);
      const post = new THREE.Mesh(sharedPostGeo, postMat);
      post.position.y = 1.52;
      post.castShadow = true;
      g.add(post);
      // Curved bracket arm extending toward road
      const armDir = lz > 0 ? -1 : 1;
      const arm = new THREE.Mesh(sharedArmGeo, postMat);
      arm.position.set(0, 2.74, armDir * 0.22);
      arm.rotation.y = Math.PI * 0.5;
      g.add(arm);
      const cap = new THREE.Mesh(sharedCageCapGeo, lanternBrassMat);
      cap.position.set(0, 2.66, armDir * 0.44);
      g.add(cap);
      const lamp = new THREE.Mesh(sharedLampGeo, glassMat);
      lamp.position.set(0, 2.42, armDir * 0.44);
      g.add(lamp);
      // Miniature mossy flower tuft at lantern base
      const tuft = new THREE.Mesh(sharedLeafGeo, lanternLeafMat);
      tuft.position.set(0.24, 0.14, 0.18);
      tuft.scale.set(1.1, 0.7, 1.1);
      g.add(tuft);
      const petal = new THREE.Mesh(sharedPetalGeo, lanternFlowerMat);
      petal.position.set(0.26, 0.24, 0.20);
      g.add(petal);
      if (sharedLanternSpriteMat) {
        const sp = new THREE.Sprite(sharedLanternSpriteMat);
        sp.position.set(0, 2.42, armDir * 0.44);
        sp.scale.set(2.0, 2.0, 1);
        g.add(sp);
      }
      if (sharedPoolMat) {
        const pool = new THREE.Mesh(sharedPoolGeo, sharedPoolMat);
        pool.rotation.x = -Math.PI * 0.5;
        pool.position.y = 0.04;
        g.add(pool);
      }
      envGroup.add(g);
    }

    // Floating Elven Forest Wisps & Fireflies (Pooled Shared Materials, Mobile Cap 14)
    if (glowTex) {
      const ffColors = [0xffe885, 0x8be9fd, 0xb8ff9e];
      const ffMats = ffColors.map((col) => new THREE.SpriteMaterial({
        map: glowTex,
        color: col,
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }));
      const ffCount = IS_MOBILE ? 14 : 28;
      for (let i = 0; i < ffCount; i++) {
        const sp = new THREE.Sprite(ffMats[i % ffMats.length]);
        const bx = (Math.random() - 0.5) * 34;
        const bz = -14 + Math.random() * 34;
        const by = 0.8 + Math.random() * 2.6;
        sp.position.set(bx, by, bz);
        sp.scale.setScalar(0.32 + Math.random() * 0.25);
        envGroup.add(sp);
        fireflies.push({ sp, bx, by, bz, phase: Math.random() * 6.28, spd: 0.8 + Math.random() * 1.1 });
      }
    }

    // 1. Terrace Stone Balustrade & Corner Obelisks (Weathered Mossy Limestone & Antique Elven Gold)
    const slateMat = new THREE.MeshLambertMaterial({ color: 0x8d8978 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xc4a46b, metalness: 0.55, roughness: 0.35 });
    const obCrystalMat = new THREE.MeshStandardMaterial({
      color: 0x5eead4,
      emissive: 0x2dd4bf,
      emissiveIntensity: 0.5,
      roughness: 0.15,
      metalness: 0.2,
    });

    function addBalustradeRun(x0, z0, x1, z1) {
      const len = Math.hypot(x1 - x0, z1 - z0);
      if (len < 0.4) return;
      const cx = (x0 + x1) * 0.5;
      const cz = (z0 + z1) * 0.5;
      const isHoriz = Math.abs(x1 - x0) >= Math.abs(z1 - z0);
      const curbMesh = new THREE.Mesh(
        new THREE.BoxGeometry(isHoriz ? len : 0.34, 0.34, isHoriz ? 0.34 : len),
        slateMat
      );
      curbMesh.position.set(cx, 0.17, cz);
      curbMesh.castShadow = false;
      curbMesh.receiveShadow = true;
      envGroup.add(curbMesh);

      const postCount = Math.max(2, Math.floor(len / 4.5) + 1);
      const postGeo = new THREE.BoxGeometry(0.46, 0.58, 0.46);
      const capGeo = new THREE.BoxGeometry(0.54, 0.12, 0.54);
      for (let i = 0; i < postCount; i++) {
        const t = postCount === 1 ? 0.5 : i / (postCount - 1);
        const px = x0 + (x1 - x0) * t;
        const pz = z0 + (z1 - z0) * t;
        const post = new THREE.Mesh(postGeo, slateMat);
        post.position.set(px, 0.29, pz);
        post.castShadow = false;
        envGroup.add(post);
        const cap = new THREE.Mesh(capGeo, brassMat);
        cap.position.set(px, 0.62, pz);
        cap.castShadow = false;
        envGroup.add(cap);
      }
    }

    // North wall, West wall (extended south), South outer wall (z = 19.2), East wall (gap z in [-5.5, 5.5])
    addBalustradeRun(TOWN_BOUNDS.minX, TOWN_BOUNDS.minZ, TOWN_BOUNDS.maxX, TOWN_BOUNDS.minZ);
    addBalustradeRun(TOWN_BOUNDS.minX, TOWN_BOUNDS.minZ, TOWN_BOUNDS.minX, 19.2);
    addBalustradeRun(TOWN_BOUNDS.minX, 19.2, TOWN_BOUNDS.maxX, 19.2);
    addBalustradeRun(TOWN_BOUNDS.maxX, TOWN_BOUNDS.minZ, TOWN_BOUNDS.maxX, -5.5);
    addBalustradeRun(TOWN_BOUNDS.maxX, 5.5, TOWN_BOUNDS.maxX, 19.2);

    // Four Corner Arcane Obelisks
    const obBaseGeo = new THREE.CylinderGeometry(0.45, 0.62, 0.45, 6);
    const obShaftGeo = new THREE.CylinderGeometry(0.24, 0.38, 1.75, 6);
    const obRingGeo = new THREE.TorusGeometry(0.40, 0.05, 6, 14);
    const obGemGeo = new THREE.OctahedronGeometry(0.28, 0);
    for (const [ox, oz] of [
      [TOWN_BOUNDS.minX, TOWN_BOUNDS.minZ],
      [TOWN_BOUNDS.maxX, TOWN_BOUNDS.minZ],
      [TOWN_BOUNDS.minX, 19.2],
      [TOWN_BOUNDS.maxX, 19.2],
    ]) {
      const ob = new THREE.Group();
      ob.position.set(ox, 0, oz);
      const b = new THREE.Mesh(obBaseGeo, slateMat); b.position.y = 0.22; b.castShadow = false; ob.add(b);
      const s = new THREE.Mesh(obShaftGeo, slateMat); s.position.y = 1.25; s.castShadow = false; ob.add(s);
      const r = new THREE.Mesh(obRingGeo, brassMat); r.position.y = 1.95; r.rotation.x = Math.PI * 0.5; r.castShadow = false; ob.add(r);
      const c = new THREE.Mesh(obGemGeo, obCrystalMat); c.position.y = 2.48; c.scale.set(0.85, 1.35, 0.85); c.castShadow = false; ob.add(c);
      envGroup.add(ob);
    }

    // 2. Natural Border Props for South Gathering Zones (castShadow = false)
    const rockMat = new THREE.MeshLambertMaterial({ color: 0x677078 });
    const oreVeinMat = new THREE.MeshStandardMaterial({ color: 0x60a5fa, emissive: 0x3b82f6, emissiveIntensity: 0.4, roughness: 0.2 });
    for (const [rx, rz, sc] of [[-14.6, 10.6, 0.85], [-14.8, 17.8, 1.05], [-2.0, 18.2, 0.78], [-13.5, 18.4, 0.7]]) {
      const rk = new THREE.Mesh(new THREE.DodecahedronGeometry(0.65 * sc, 0), rockMat);
      rk.position.set(rx, 0.35 * sc, rz);
      rk.scale.set(1.2, 0.75, 1.0);
      rk.castShadow = false;
      envGroup.add(rk);
      const vein = new THREE.Mesh(new THREE.OctahedronGeometry(0.28 * sc, 0), oreVeinMat);
      vein.position.set(rx + 0.15, 0.65 * sc, rz);
      vein.castShadow = false;
      envGroup.add(vein);
    }

    const starSpireMat = new THREE.MeshStandardMaterial({ color: 0xa78bfa, emissive: 0x7c3aed, emissiveIntensity: 0.45, roughness: 0.15 });
    const starCapMat = new THREE.MeshLambertMaterial({ color: 0xfef08a, emissive: 0xfacc15, emissiveIntensity: 0.25 });
    for (let mi = 0; mi < 4; mi++) {
      const [sx, sz, sc] = [[14.5, 10.7, 0.9], [14.6, 17.8, 1.05], [1.8, 18.2, 0.8], [13.2, 18.4, 0.72]][mi];
      const sp = new THREE.Mesh(new THREE.OctahedronGeometry(0.38 * sc, 0), starSpireMat);
      sp.position.set(sx, 0.55 * sc, sz);
      sp.scale.set(0.75, 1.6, 0.75);
      sp.castShadow = false;
      envGroup.add(sp);
      if (typeof window !== "undefined" && window.SpriteRenderer) {
        const mSpr = window.SpriteRenderer.createBillboardSprite(
          mi % 2 === 0 ? "glow_mushroom_1" : "glow_mushroom_2",
          { w: 0.95 * sc, h: 0.95 * sc, anchorY: 0.06 }
        );
        if (mSpr) {
          mSpr.position.set(sx - 0.36, 0.02, sz + 0.28);
          envGroup.add(mSpr);
          continue;
        }
      }
      const mush = new THREE.Mesh(new THREE.SphereGeometry(0.24 * sc, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.55), starCapMat);
      mush.position.set(sx - 0.32, 0.22 * sc, sz + 0.24);
      mush.castShadow = false;
      envGroup.add(mush);
    }

    // 3. Distant Misty Elven Forest Canopy Silhouettes (Floating Islands & Spires)
    const horizonMat = new THREE.MeshLambertMaterial({ color: 0x284333 });
    const horizonSpireMat = new THREE.MeshLambertMaterial({ color: 0x365944 });
    for (const [hx, hz, hs] of [[-28, -32, 1.2], [0, -38, 1.45], [26, -30, 1.15], [-32, 10, 1.1], [-26, 32, 1.05], [26, 30, 1.2]]) {
      const isl = new THREE.Group();
      isl.position.set(hx, -0.5, hz);
      const base = new THREE.Mesh(new THREE.ConeGeometry(3.6 * hs, 4.8 * hs, 6), horizonMat);
      base.rotation.x = Math.PI;
      base.position.y = -2.2 * hs;
      base.castShadow = false;
      isl.add(base);
      const spire = new THREE.Mesh(new THREE.ConeGeometry(1.1 * hs, 4.2 * hs, 5), horizonSpireMat);
      spire.position.y = 2.0 * hs;
      spire.castShadow = false;
      isl.add(spire);
      envGroup.add(isl);
    }
  }

  function populateGlbScenery() {
    if (_sceneryPopulated || !envGroup) return;
    _sceneryPopulated = true;

    if (meadowMesh && meadowMesh.material && typeof window !== "undefined" && window.AssetPreloader) {
      const elvenTex = window.AssetPreloader.getSpriteTexture("meadow_tile", false);
      if (elvenTex) {
        elvenTex.wrapS = THREE.RepeatWrapping;
        elvenTex.wrapT = THREE.RepeatWrapping;
        elvenTex.repeat.set(16, 16);
        elvenTex.needsUpdate = true;
        meadowMesh.material.map = elvenTex;
        meadowMesh.material.color.setHex(0xeaf2e4);
        meadowMesh.material.needsUpdate = true;
      }
    }
    if (eastLaneMesh && eastLaneMesh.material && typeof window !== "undefined" && window.AssetPreloader) {
      const roadTex = window.AssetPreloader.getSpriteTexture("siege_road_tile", false);
      if (roadTex) {
        roadTex.wrapS = THREE.RepeatWrapping;
        roadTex.wrapT = THREE.RepeatWrapping;
        roadTex.repeat.set(3.2, 1.4);
        roadTex.needsUpdate = true;
        eastLaneMesh.material.map = roadTex;
        eastLaneMesh.material.color.setHex(0xe6ecdc);
        eastLaneMesh.material.needsUpdate = true;
      }
    }

    const Loader = window.AssetLoader;
    const hasTree = Loader && Loader.hasRole && Loader.hasRole("tree");
    const treePositions = [
      [-21, -15], [-21, -5], [-21, 5], [-16, 25], [16, 25],
      [0, -20], [-12, -20], [12, -20], [21, -12], [21, 12],
      [-21, 14], [21, -20], [-16.2, -14.2], [16.2, -14.2], [-16.0, 10.2], [16.0, 10.2],
    ];
    const sharedTrunkGeo = new THREE.CylinderGeometry(0.20, 0.36, 1.55, 8);
    const sharedRootGeo = new THREE.ConeGeometry(0.50, 0.45, 7);
    const sharedCrownBaseGeo = new THREE.DodecahedronGeometry(1.18, 1);
    const sharedCrownSideGeo = new THREE.DodecahedronGeometry(0.86, 1);
    const sharedCrownTopGeo = new THREE.DodecahedronGeometry(0.76, 1);
    const sharedTrunkMat = new THREE.MeshLambertMaterial({ color: 0x5c3c24 });
    const sharedCrownDarkMat = new THREE.MeshLambertMaterial({ color: 0x2a6b30 });
    const sharedCrownMidMat = new THREE.MeshLambertMaterial({ color: 0x3b8c3b });
    const sharedCrownSunMat = new THREE.MeshLambertMaterial({ color: 0x62b846 });
    const sharedBloomMat = new THREE.MeshLambertMaterial({ color: 0xfde047 });
    const sharedBloomGeo = new THREE.SphereGeometry(0.09, 6, 6);

    const SR = typeof window !== "undefined" ? window.SpriteRenderer : null;
    const treeIds = ["fairy_tree_1", "fairy_tree_2", "fairy_tree_3"];
    for (let ti = 0; ti < treePositions.length; ti++) {
      const [tx, tz] = treePositions[ti];
      const isCornerTree = Math.abs(tx) < 17 && Math.abs(tz) < 15;
      const sc = isCornerTree ? 0.84 : (0.95 + (ti % 3) * 0.14);
      const g = new THREE.Group();
      g.position.set(tx, 0, tz);
      g.scale.setScalar(sc);
      addContactAO(g, 1.55, 0.022);

      if (SR) {
        const treeId = treeIds[ti % treeIds.length];
        const treeSp = SR.createBillboardSprite(treeId, {
          w: 3.9,
          h: 4.1,
          anchorY: 0.06,
          flipped: ti % 2 === 1,
          phase: ti * 0.9,
        });
        if (treeSp) {
          g.add(treeSp);
          swayTrees.push({ sprite: treeSp, phase: ti * 0.9 });
          envGroup.add(g);
          continue;
        }
      }

      g.rotation.y = (ti * 1.7) % 6.28;
      const rootFlare = new THREE.Mesh(sharedRootGeo, sharedTrunkMat);
      rootFlare.position.y = 0.22;
      g.add(rootFlare);
      const trunk = new THREE.Mesh(sharedTrunkGeo, sharedTrunkMat);
      trunk.position.y = 0.85;
      trunk.castShadow = true;
      g.add(trunk);

      const c1 = new THREE.Mesh(sharedCrownBaseGeo, sharedCrownDarkMat);
      c1.position.set(0, 1.85, 0);
      c1.scale.set(1.15, 0.78, 1.12);
      c1.castShadow = true;
      g.add(c1);

      const c2 = new THREE.Mesh(sharedCrownSideGeo, sharedCrownMidMat);
      c2.position.set(-0.62, 2.15, 0.35);
      c2.castShadow = true;
      g.add(c2);

      const c3 = new THREE.Mesh(sharedCrownSideGeo, sharedCrownMidMat);
      c3.position.set(0.58, 2.12, -0.32);
      c3.castShadow = true;
      g.add(c3);

      const c4 = new THREE.Mesh(sharedCrownTopGeo, sharedCrownSunMat);
      c4.position.set(0.06, 2.68, 0.08);
      c4.scale.set(1.08, 0.86, 1.08);
      c4.castShadow = true;
      g.add(c4);

      const fl = new THREE.Mesh(sharedBloomGeo, sharedBloomMat);
      fl.position.set(0.52, 0.12, 0.42);
      g.add(fl);

      envGroup.add(g);
    }

    // --- Alchemist Village Cozy Landscaping (Zero PointLights for 60fps mobile) ---
    const stoneAlb = getCocTexture("coc_stone_albedo", 1, 1);
    const stoneBmp = getCocTexture("coc_stone_bump", 1, 1);
    const woodPlk = getCocTexture("coc_wood_plank", 1, 1);
    const woodBmp = getCocTexture("coc_wood_bump", 1, 1);
    const ironTex = getCocTexture("coc_forged_iron", 1, 1);
    const goldTex = getCocTexture("coc_brushed_gold", 1, 1);

    const matWood = new THREE.MeshStandardMaterial({
      color: 0x7c5838,
      map: woodPlk || null,
      bumpMap: woodBmp || null,
      bumpScale: 0.03,
      roughness: 0.74,
      metalness: 0.04,
    });
    const matIron = new THREE.MeshStandardMaterial({
      color: ironTex ? 0x6b7280 : 0x4a525e,
      map: ironTex || null,
      roughness: 0.42,
      metalness: 0.52,
    });
    const matStone = new THREE.MeshStandardMaterial({
      color: 0xa69f8a,
      map: null,
      bumpMap: stoneBmp || null,
      bumpScale: 0.03,
      roughness: 0.78,
      metalness: 0.04,
    });
    const matGoldWall = new THREE.MeshStandardMaterial({
      color: 0xc4a46b,
      map: goldTex || null,
      roughness: 0.32,
      metalness: 0.55,
    });
    const matRope = new THREE.MeshLambertMaterial({ color: 0xa68a5c });
    const matLanternGlow = new THREE.MeshBasicMaterial({ color: 0xffe49c });
    const matHerb = new THREE.MeshLambertMaterial({ color: 0x4d7c49 });
    const matLavender = new THREE.MeshLambertMaterial({ color: 0xa78bfa, emissive: 0x7c3aed, emissiveIntensity: 0.22 });
    const matMintShroom = new THREE.MeshLambertMaterial({ color: 0x5eead4, emissive: 0x2dd4bf, emissiveIntensity: 0.25 });
    const matCopper = new THREE.MeshStandardMaterial({ color: 0xb88446, roughness: 0.38, metalness: 0.75 });
    const matPotionBlue = new THREE.MeshLambertMaterial({ color: 0x60a5fa, emissive: 0x3b82f6, emissiveIntensity: 0.30 });

    // 0A) InstancedMesh CoC Stone Perimeter Walls (North, West, East w/ Gate Opening, Outer South enclosing Resource Valley)
    if (typeof THREE.InstancedMesh === "function") {
      const wallSegs = [];
      const addWallSeg = (x, z, rotY = 0, isCorner = false) => {
        wallSegs.push({ x, z, rotY, isCorner });
      };
      // North wall (z = -16.2, x = -17.5 .. +17.5)
      for (let x = -17.5; x <= 17.51; x += 1.4) {
        addWallSeg(x, -16.2, 0, Math.abs(x) > 17.0);
      }
      // West wall (x = -18.2, z = -14.8 .. +19.2)
      for (let z = -14.8; z <= 19.3; z += 1.4) {
        addWallSeg(-18.2, z, Math.PI * 0.5, z > 18.4);
      }
      // East wall (x = +18.2, leaving |z| < 5.2 wide open for East Siege Gate!)
      for (let z = -14.8; z <= -5.2; z += 1.4) {
        addWallSeg(18.2, z, Math.PI * 0.5, z > -6.0);
      }
      for (let z = 5.4; z <= 19.3; z += 1.4) {
        addWallSeg(18.2, z, Math.PI * 0.5, z < 6.2 || z > 18.4);
      }
      // Outer South wall (z = +19.2, continuous south of Ore & Stardust zones)
      for (let x = -17.5; x <= 17.51; x += 1.4) {
        addWallSeg(x, 19.2, 0, Math.abs(x) > 17.0);
      }

      const trimGeo = new THREE.BoxGeometry(1.36, 0.28, 0.84);
      const blockGeo = new THREE.BoxGeometry(1.26, 0.90, 0.72);
      const trimInst = new THREE.InstancedMesh(trimGeo, matGoldWall, wallSegs.length);
      const blockInst = new THREE.InstancedMesh(blockGeo, matStone, wallSegs.length);
      blockInst.castShadow = true;
      blockInst.receiveShadow = true;
      trimInst.receiveShadow = true;

      const dummy = new THREE.Object3D();
      wallSegs.forEach((ws, idx) => {
        const hScale = ws.isCorner ? 1.28 : 1.0;
        const wScale = ws.isCorner ? 1.08 : 1.0;
        dummy.position.set(ws.x, 0.14, ws.z);
        dummy.rotation.set(0, ws.rotY, 0);
        dummy.scale.set(wScale, 1.0, wScale);
        dummy.updateMatrix();
        trimInst.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(ws.x, 0.28 + 0.45 * hScale, ws.z);
        dummy.scale.set(wScale, hScale, wScale);
        dummy.updateMatrix();
        blockInst.setMatrixAt(idx, dummy.matrix);
      });
      trimInst.instanceMatrix.needsUpdate = true;
      blockInst.instanceMatrix.needsUpdate = true;
      envGroup.add(trimInst, blockInst);
    }

    // 1) 8 Warm Alchemy Lantern Posts along main crossroads & gate entrances
    const lanternBaseGeo = new THREE.BoxGeometry(0.36, 0.22, 0.36);
    const lanternPostGeo = new THREE.CylinderGeometry(0.07, 0.09, 1.85, 8);
    const lanternArmGeo = new THREE.BoxGeometry(0.42, 0.08, 0.08);
    const lanternGlassGeo = new THREE.OctahedronGeometry(0.18, 0);
    const lanternCapGeo = new THREE.ConeGeometry(0.24, 0.18, 6);
    const lanternCoords = [
      [-3.2, -2.2], [3.2, -2.2], [-3.2, 3.2], [3.2, 3.2],
      [-2.8, 9.4], [2.8, 9.4], [16.2, -3.6], [16.2, 3.6],
    ];
    for (const [lx, lz] of lanternCoords) {
      const post = new THREE.Group();
      post.position.set(lx, 0, lz);
      const base = new THREE.Mesh(lanternBaseGeo, matStone);
      base.position.y = 0.11;
      const shaft = new THREE.Mesh(lanternPostGeo, matIron);
      shaft.position.y = 1.05;
      shaft.castShadow = true;
      const arm = new THREE.Mesh(lanternArmGeo, matIron);
      arm.position.set(lx < 0 ? 0.16 : -0.16, 1.92, 0);
      const glass = new THREE.Mesh(lanternGlassGeo, matLanternGlow);
      glass.position.set(lx < 0 ? 0.32 : -0.32, 1.74, 0);
      const cap = new THREE.Mesh(lanternCapGeo, matIron);
      cap.position.set(lx < 0 ? 0.32 : -0.32, 1.94, 0);
      post.add(base, shaft, arm, glass, cap);
      envGroup.add(post);
    }

    // 2) 8 Herb Planter Boxes & Glowing Pastel Mushrooms on non-blocking village corners
    const planterBoxGeo = new THREE.BoxGeometry(1.35, 0.28, 0.85);
    const shrubGeo = new THREE.DodecahedronGeometry(0.28, 0);
    const shroomStemGeo = new THREE.CylinderGeometry(0.04, 0.05, 0.16, 6);
    const shroomCapGeo = new THREE.SphereGeometry(0.12, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.55);
    const planterCoords = [
      [-17.1, -9.8], [-17.1, 1.2], [-17.1, 9.6], [16.9, -12.0],
      [16.9, 10.2], [-6.8, -15.2], [7.2, -15.2], [0.0, -15.3],
    ];
    for (let i = 0; i < planterCoords.length; i++) {
      const [px, pz] = planterCoords[i];
      const box = new THREE.Group();
      box.position.set(px, 0, pz);
      const frame = new THREE.Mesh(planterBoxGeo, matStone);
      frame.position.y = 0.14;
      const b1 = new THREE.Mesh(shrubGeo, matHerb);
      b1.position.set(-0.32, 0.34, 0);
      const b2 = new THREE.Mesh(shrubGeo, i % 2 === 0 ? matLavender : matHerb);
      b2.position.set(0.05, 0.38, 0.06);
      const sStem = new THREE.Mesh(shroomStemGeo, matStone);
      sStem.position.set(0.38, 0.32, -0.05);
      const sCap = new THREE.Mesh(shroomCapGeo, i % 2 === 0 ? matMintShroom : matLavender);
      sCap.position.set(0.38, 0.40, -0.05);
      box.add(frame, b1, b2, sStem, sCap);
      envGroup.add(box);
    }

    // 3) Cozy Alchemy Oak Barrels, Potion Jars & Low Stone Wall Borders at Town Corners
    const barrelGeo = new THREE.CylinderGeometry(0.26, 0.28, 0.58, 10);
    const bandGeo = new THREE.TorusGeometry(0.27, 0.028, 6, 12);
    const jarGeo = new THREE.SphereGeometry(0.14, 8, 8);
    const wallSegGeo = new THREE.BoxGeometry(1.8, 0.38, 0.28);
    const cornerCoords = [
      { x: -16.9, z: 17.8, rot: 0 },
      { x: 16.7, z: 17.8, rot: 0 },
      { x: -16.9, z: -15.0, rot: 0 },
      { x: 16.7, z: -15.0, rot: 0 },
    ];
    for (const c of cornerCoords) {
      const cluster = new THREE.Group();
      cluster.position.set(c.x, 0, c.z);
      const wall = new THREE.Mesh(wallSegGeo, matStone);
      wall.position.set(0, 0.19, c.z > 0 ? 0.55 : -0.55);
      const b1 = new THREE.Mesh(barrelGeo, matWood);
      b1.position.set(-0.28, 0.29, 0);
      const band1 = new THREE.Mesh(bandGeo, matCopper);
      band1.rotation.x = Math.PI * 0.5;
      band1.position.set(-0.28, 0.42, 0);
      const b2 = new THREE.Mesh(barrelGeo, matWood);
      b2.position.set(0.28, 0.29, -0.08);
      const jar = new THREE.Mesh(jarGeo, matPotionBlue);
      jar.position.set(-0.28, 0.66, 0);
      cluster.add(wall, b1, band1, b2, jar);
      envGroup.add(cluster);
    }
  }

  function setUnlockedEraVisuals() {}

  function panCameraTo(tx, tz, durationSec = 1.4) {
    camPan.active = true;
    camPan.tx = Number(tx) || 0;
    camPan.tz = Number(tz) || 0;
    camPan.timer = 0;
    camPan.duration = Math.max(0.4, Number(durationSec) || 1.4);
  }

  function getCameraPanState() {
    return { ...camPan };
  }

  function createProceduralEnvMap(webglRenderer) {
    if (!webglRenderer || typeof THREE.PMREMGenerator !== "function" || typeof document === "undefined") return null;
    try {
      const c = document.createElement("canvas");
      c.width = 128;
      c.height = 64;
      const ctx = c.getContext("2d");
      if (!ctx) return null;

      const grad = ctx.createLinearGradient(0, 0, 0, 64);
      grad.addColorStop(0.0, "#5d8c68");
      grad.addColorStop(0.45, "#3e6649");
      grad.addColorStop(1.0, "#243d2c");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 128, 64);

      // Warm soft key hotspot for metallic highlights without washing out terrain
      const keyGrad = ctx.createRadialGradient(34, 14, 1, 34, 14, 22);
      keyGrad.addColorStop(0.0, "rgba(255, 236, 192, 0.85)");
      keyGrad.addColorStop(0.45, "rgba(245, 214, 154, 0.36)");
      keyGrad.addColorStop(1.0, "rgba(245, 214, 154, 0.0)");
      ctx.fillStyle = keyGrad;
      ctx.fillRect(0, 0, 128, 64);

      const envTex = new THREE.CanvasTexture(c);
      if (THREE.EquirectangularReflectionMapping !== undefined) {
        envTex.mapping = THREE.EquirectangularReflectionMapping;
      }
      if (THREE.SRGBColorSpace) envTex.colorSpace = THREE.SRGBColorSpace;
      envTex.needsUpdate = true;

      const pmrem = new THREE.PMREMGenerator(webglRenderer);
      if (typeof pmrem.compileEquirectangularShader === "function") pmrem.compileEquirectangularShader();
      const rt = pmrem.fromEquirectangular(envTex);
      pmrem.dispose();
      envTex.dispose();
      return rt ? rt.texture : null;
    } catch (e) {
      return null;
    }
  }

  function init(container) {
    containerEl = container;
    const width = container ? container.clientWidth || 390 : 390;
    const height = container ? container.clientHeight || 844 : 844;
    _viewportW = width;
    _viewportH = height;

    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x2c4a38);
    if (typeof THREE.FogExp2 === "function") {
      scene.fog = new THREE.FogExp2(0x3a5c46, 0.0020);
    }

    const initAspect = width / Math.max(1, height);
    const initHalfH = initAspect < 1 ? ORTHO_HALF_H_PORTRAIT : ORTHO_HALF_H_LANDSCAPE;
    const initHalfW = initHalfH * initAspect;
    camera = new THREE.OrthographicCamera(-initHalfW, initHalfW, initHalfH, -initHalfH, 0.5, 180);
    camera.position.copy(CAM_OFFSET);
    camera.lookAt(0, 0.85, 0);

    if (typeof THREE.WebGLRenderer === "function" && container) {
      try {
        renderer = new THREE.WebGLRenderer({ antialias: !IS_MOBILE, powerPreference: "high-performance" });
      } catch (err) {
        console.warn("WebGLRenderer init failed:", err);
        renderer = null;
      }
    }
    if (renderer && container) {
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(width, height);
      if (typeof window !== "undefined" && window.AssetPreloader && typeof window.AssetPreloader.attachRenderer === "function") {
        window.AssetPreloader.attachRenderer(renderer);
      }
      if (renderer.shadowMap) {
        renderer.shadowMap.enabled = true;
        if (THREE.PCFSoftShadowMap !== undefined) renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      }
      if (THREE.ACESFilmicToneMapping !== undefined) {
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
      }
      renderer.toneMappingExposure = 0.94;
      if (THREE.SRGBColorSpace !== undefined && renderer.outputColorSpace !== undefined) {
        renderer.outputColorSpace = THREE.SRGBColorSpace;
      }
      container.innerHTML = "";
      container.appendChild(renderer.domElement);

      const envMap = createProceduralEnvMap(renderer);
      if (envMap) {
        scene.environment = envMap;
      } else if (!IS_MOBILE && THREE.RoomEnvironment && THREE.PMREMGenerator) {
        try {
          const pmrem = new THREE.PMREMGenerator(renderer);
          scene.environment = pmrem.fromScene(new THREE.RoomEnvironment(), 0.04).texture;
          pmrem.dispose();
        } catch (e) {}
      }
    }

    // Atmospheric Elven Forest Dappled Sunlight (Rich Emerald Bounce, Zero Whiteout)
    const hemi = new THREE.HemisphereLight(0xdff5d8, 0x2f4d36, 0.68);
    scene.add(hemi);

    dirLight = new THREE.DirectionalLight(0xfff1c9, 0.80);
    dirLight.position.set(-14, 34, 18);
    dirLight.castShadow = true;
    if (dirLight.shadow) {
      const shadowRes = IS_MOBILE ? 1024 : 2048;
      dirLight.shadow.mapSize.set(shadowRes, shadowRes);
      dirLight.shadow.camera.left = -SHADOW_FRUSTUM_HALF;
      dirLight.shadow.camera.right = SHADOW_FRUSTUM_HALF;
      dirLight.shadow.camera.top = SHADOW_FRUSTUM_HALF;
      dirLight.shadow.camera.bottom = -SHADOW_FRUSTUM_HALF;
      dirLight.shadow.camera.near = 4;
      dirLight.shadow.camera.far = 105;
      dirLight.shadow.bias = -0.0004;
      if ("normalBias" in dirLight.shadow) dirLight.shadow.normalBias = 0.03;
    }
    scene.add(dirLight);
    if (dirLight.target) scene.add(dirLight.target);

    const rimLight = new THREE.DirectionalLight(0x7dd3b0, 0.28);
    rimLight.position.set(16, 22, -20);
    rimLight.castShadow = false;
    scene.add(rimLight);

    worldGroup = new THREE.Group();
    envGroup = new THREE.Group();
    stationGroup = new THREE.Group();
    nodeGroup = new THREE.Group();
    itemGroup = new THREE.Group();
    unitGroup = new THREE.Group();
    vfxGroup = new THREE.Group();

    worldGroup.add(envGroup);
    worldGroup.add(stationGroup);
    worldGroup.add(nodeGroup);
    worldGroup.add(itemGroup);
    worldGroup.add(unitGroup);
    worldGroup.add(vfxGroup);
    scene.add(worldGroup);

    buildEnvironmentFloor();

    if (renderer && typeof window.ArcaneBloomComposer === "function") {
      try {
        bloomComposer = new window.ArcaneBloomComposer(renderer, scene, camera, {
          threshold: 0.88,
          strength: 0.28,
          radius: 0.38,
          isMobile: IS_MOBILE,
        });
      } catch (e) {
        bloomComposer = null;
      }
    }
  }

  function resize() {
    if (!containerEl || !camera) return;
    const w = containerEl.clientWidth || 390;
    const h = containerEl.clientHeight || 844;
    _viewportW = w;
    _viewportH = h;
    const aspect = w / Math.max(1, h);
    const halfH = aspect < 1 ? ORTHO_HALF_H_PORTRAIT : ORTHO_HALF_H_LANDSCAPE;
    const halfW = halfH * aspect;
    camera.left = -halfW;
    camera.right = halfW;
    camera.top = halfH;
    camera.bottom = -halfH;
    camera.updateProjectionMatrix();
    if (renderer) {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (renderer.setPixelRatio) renderer.setPixelRatio(dpr);
      renderer.setSize(w, h);
      if (bloomComposer) bloomComposer.setSize(w, h, dpr);
    }
  }

  function addShake(amount) {
    shakeIntensity = Math.min(0.65, shakeIntensity + amount);
  }

  function update(targetPos, targetVel, dt) {
    if (!camera) return;
    const step = Math.min(0.05, dt || 0.016);

    let desiredAheadX = 0;
    let desiredAheadZ = 0;
    if (targetVel) {
      const speed = Math.hypot(targetVel.x || 0, targetVel.z || 0);
      if (speed > 0.25) {
        const factor = Math.min(1, speed / 7.0) * CAM_LOOK_AHEAD;
        desiredAheadX = ((targetVel.x || 0) / speed) * factor;
        desiredAheadZ = ((targetVel.z || 0) / speed) * factor;
      }
    }
    const laLerp = 1 - Math.exp(-5.0 * step);
    lookAheadVec.x += (desiredAheadX - lookAheadVec.x) * laLerp;
    lookAheadVec.z += (desiredAheadZ - lookAheadVec.z) * laLerp;

    if (camPan.active) {
      camPan.timer += step;
      if (camPan.timer >= camPan.duration) camPan.active = false;
    }

    const tx = camPan.active ? camPan.tx : ((targetPos ? targetPos.x : 0) + lookAheadVec.x);
    const tz = camPan.active ? camPan.tz : ((targetPos ? targetPos.z : 0) + lookAheadVec.z);

    const camLerp = 1 - Math.exp(-(camPan.active ? 5.5 : 12.0) * step);
    camTarget.x += (tx - camTarget.x) * camLerp;
    camTarget.z += (tz - camTarget.z) * camLerp;
    camTarget.y = 0.85;

    camDesiredPos.set(
      camTarget.x + CAM_OFFSET.x,
      camTarget.y + CAM_OFFSET.y,
      camTarget.z + CAM_OFFSET.z
    );

    if (shakeIntensity > 0.001) {
      camDesiredPos.x += (Math.random() - 0.5) * shakeIntensity;
      camDesiredPos.y += (Math.random() - 0.5) * shakeIntensity * 0.6;
      shakeIntensity *= Math.exp(-12 * step);
    } else {
      shakeIntensity = 0;
    }

    camera.position.copy(camDesiredPos);
    camera.lookAt(camTarget);

    if (dirLight) {
      const shadowRes = IS_MOBILE ? 1024 : 2048;
      const texel = (SHADOW_FRUSTUM_HALF * 2) / shadowRes;
      const sx = Math.round(camTarget.x / texel) * texel;
      const sz = Math.round(camTarget.z / texel) * texel;
      dirLight.position.set(sx - 14, 34, sz + 18);
      if (dirLight.target) {
        dirLight.target.position.set(sx, 0, sz);
        dirLight.target.updateMatrixWorld();
      }
    }

    // Animate ambient starlight fireflies & HD-2D tree wind sway
    ambientTime += step;
    for (const f of fireflies) {
      const t = ambientTime * f.spd + f.phase;
      f.sp.position.set(
        f.bx + Math.sin(t * 0.7) * 0.9,
        f.by + Math.sin(t * 1.3) * 0.45,
        f.bz + Math.cos(t * 0.6) * 0.9
      );
      const pulse = 0.25 + 0.16 * Math.sin(t * 1.6);
      f.sp.scale.setScalar(pulse);
    }
    if (typeof window !== "undefined" && window.SpriteRenderer && swayTrees.length > 0) {
      for (let i = 0; i < swayTrees.length; i++) {
        window.SpriteRenderer.animateTreeSway(swayTrees[i].sprite, ambientTime, swayTrees[i].phase);
      }
    }
  }

  function worldToScreen(vec3) {
    if (!camera) return { x: 0, y: 0 };
    const p = _projVec || new THREE.Vector3();
    p.set(vec3.x, vec3.y, vec3.z);
    p.project(camera);
    const w = _viewportW > 0 ? _viewportW : (containerEl ? containerEl.clientWidth || 390 : 390);
    const h = _viewportH > 0 ? _viewportH : (containerEl ? containerEl.clientHeight || 844 : 844);
    return {
      x: (p.x * 0.5 + 0.5) * w,
      y: (-p.y * 0.5 + 0.5) * h,
    };
  }

  function render() {
    if (renderer && scene && camera) {
      if (bloomComposer && bloomComposer.enabled) {
        bloomComposer.render();
      } else {
        renderer.render(scene, camera);
      }
    }
  }

  function dispose() {
    fireflies.length = 0;
    swayTrees.length = 0;
    _sceneryPopulated = false;
    if (_shadowTex && _shadowTex.dispose) { _shadowTex.dispose(); _shadowTex = null; }
    if (_glowTex && _glowTex.dispose) { _glowTex.dispose(); _glowTex = null; }
    if (_cocAoGeo && _cocAoGeo.dispose) { _cocAoGeo.dispose(); _cocAoGeo = null; }
    if (_cocAoMat && _cocAoMat.dispose) { _cocAoMat.dispose(); _cocAoMat = null; }
    if (_cocAoRectMat && _cocAoRectMat.dispose) { _cocAoRectMat.dispose(); _cocAoRectMat = null; }
    Object.keys(_cocTexCache).forEach((k) => {
      if (_cocTexCache[k] && _cocTexCache[k].dispose) _cocTexCache[k].dispose();
      delete _cocTexCache[k];
    });
    if (bloomComposer && bloomComposer.dispose) bloomComposer.dispose();
    bloomComposer = null;
    if (renderer && renderer.dispose) renderer.dispose();
    renderer = null;
  }

  window.Engine = {
    init,
    resize,
    update,
    addShake,
    worldToScreen,
    render,
    dispose,
    setUnlockedEraVisuals,
    panCameraTo,
    getCameraPanState,
    populateGlbScenery,
    getShadowTexture,
    getGlowTexture,
    getCocTexture,
    addContactAO,
    IS_MOBILE,
    TOWN_BOUNDS,
    get scene() { return scene; },
    get camera() { return camera; },
    get worldGroup() { return worldGroup; },
    get envGroup() { return envGroup; },
    get stationGroup() { return stationGroup; },
    get nodeGroup() { return nodeGroup; },
    get itemGroup() { return itemGroup; },
    get unitGroup() { return unitGroup; },
    get vfxGroup() { return vfxGroup; },
  };
})();

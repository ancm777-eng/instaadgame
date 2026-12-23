// =============================================================================
// src/skill-vfx.js - 1~6 Stage Evolved Skill VFX & Custom GLSL Shaders
// WebGL1 / Three.js r128 compatible, geometry & texture cached.
// =============================================================================

(function () {
  "use strict";

  const textures = {};
  const geoCache = new Map();
  const activeEffects = [];
  const MAX_ACTIVE_VFX = 14;
  const _plasmaPool = [];
  const _vortexPool = [];
  const _domePool = [];
  const UP_VEC = typeof THREE !== "undefined" ? new THREE.Vector3(0, 1, 0) : null;
  let _initialized = false;
  let _elapsed = 0;

  function cachedGeo(key, builder) {
    if (geoCache.has(key)) return geoCache.get(key);
    const g = builder();
    geoCache.set(key, g);
    return g;
  }

  function loadBundledTexture(key, repeat = false) {
    if (textures[key]) return textures[key];
    if (typeof THREE === "undefined") return null;
    if (typeof window !== "undefined" && window.AssetPreloader && typeof window.AssetPreloader.getVfxTexture === "function") {
      const pre = window.AssetPreloader.getVfxTexture(key, repeat);
      if (pre) {
        textures[key] = pre;
        return pre;
      }
    }
    const bundle = typeof window !== "undefined" ? window.VFX_BUNDLE : null;
    const src = bundle && bundle[key];
    if (!src) return null;

    const tex = new THREE.Texture();
    const img = new Image();
    img.onload = () => {
      tex.image = img;
      tex.needsUpdate = true;
    };
    img.src = src;
    if (repeat) {
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
    }
    tex.minFilter = THREE.LinearMipmapLinearFilter || THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    textures[key] = tex;
    return tex;
  }

  function init() {
    if (_initialized) return;
    _initialized = true;
    loadBundledTexture("elem_circle", false);
    loadBundledTexture("gold_circle", false);
    loadBundledTexture("arcane_circle", false);
    loadBundledTexture("plasma_noise", true);
    loadBundledTexture("star_flare", false);
    loadBundledTexture("holy_cross_seal", false);
    loadBundledTexture("rainbow_star_seal", false);
    loadBundledTexture("vfx_s1_fireball", false);
    loadBundledTexture("vfx_s3_water_dragon_wave", false);
    loadBundledTexture("vfx_s3_dragon_head", false);
    loadBundledTexture("vfx_s3_water_splash", false);
    loadBundledTexture("vfx_s5_classic_meteor", false);
    loadBundledTexture("vfx_s6_holy_cross", false);
    loadBundledTexture("vfx_s8_genesis_star", false);
    for (let i = 1; i <= 6; i++) {
      loadBundledTexture(`skill_fx_${i}`, false);
    }

    if (typeof THREE !== "undefined" && typeof THREE.ShaderMaterial === "function") {
      for (let i = 0; i < 20; i++) {
        const m = createPlasmaBeamMaterial(0xc084fc, 0xffffff);
        m.userData._pooledShader = true;
        m.userData._inUse = false;
        _plasmaPool.push(m);
      }
      for (let i = 0; i < 4; i++) {
        const m = createVortexPortalMaterial(0x7e22ce, 0x38bdf8);
        m.userData._pooledShader = true;
        m.userData._inUse = false;
        _vortexPool.push(m);
      }
      for (let i = 0; i < 4; i++) {
        const m = createSupernovaDomeMaterial();
        m.userData._pooledShader = true;
        m.userData._inUse = false;
        _domePool.push(m);
      }
    }
  }

  function acquirePlasmaMat(colorHex, coreHex, fx) {
    let mat = _plasmaPool.find((m) => !m.userData._inUse);
    if (!mat) {
      mat = createPlasmaBeamMaterial(colorHex, coreHex);
      mat.userData._pooledShader = true;
      _plasmaPool.push(mat);
    }
    mat.userData._inUse = true;
    mat.uniforms.uColor.value.setHex(colorHex);
    mat.uniforms.uCoreColor.value.setHex(coreHex);
    mat.uniforms.uOpacity.value = 1.0;
    if (fx) fx.pooledShaders.push(mat);
    return mat;
  }

  function acquireVortexMat(colorA, colorB, fx) {
    let mat = _vortexPool.find((m) => !m.userData._inUse);
    if (!mat) {
      mat = createVortexPortalMaterial(colorA, colorB);
      mat.userData._pooledShader = true;
      _vortexPool.push(mat);
    }
    mat.userData._inUse = true;
    mat.uniforms.uColorA.value.setHex(colorA);
    mat.uniforms.uColorB.value.setHex(colorB);
    mat.uniforms.uOpacity.value = 1.0;
    if (fx) fx.pooledShaders.push(mat);
    return mat;
  }

  function acquireDomeMat(fx) {
    let mat = _domePool.find((m) => !m.userData._inUse);
    if (!mat) {
      mat = createSupernovaDomeMaterial();
      mat.userData._pooledShader = true;
      _domePool.push(mat);
    }
    mat.userData._inUse = true;
    mat.uniforms.uProgress.value = 0;
    if (fx) fx.pooledShaders.push(mat);
    return mat;
  }

  // ---------------------------------------------------------------------------
  // Procedural 3D Gear Geometry Cache (Stage 3: Golden Alchemy)
  // ---------------------------------------------------------------------------
  function getGearGeometry(outerR = 0.9, innerR = 0.34, teeth = 10, depth = 0.09) {
    const key = `gear_${outerR}_${innerR}_${teeth}_${depth}`;
    return cachedGeo(key, () => {
      const shape = new THREE.Shape();
      const baseR = outerR * 0.80;
      const steps = teeth * 4;
      for (let i = 0; i < steps; i++) {
        const a = (i / steps) * Math.PI * 2;
        const phase = i % 4;
        const r = phase === 1 || phase === 2 ? outerR : baseR;
        const x = Math.cos(a) * r;
        const y = Math.sin(a) * r;
        if (i === 0) shape.moveTo(x, y);
        else shape.lineTo(x, y);
      }
      shape.closePath();

      const hole = new THREE.Path();
      hole.absarc(0, 0, innerR, 0, Math.PI * 2, true);
      shape.holes.push(hole);

      const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
      geo.center();
      geo.rotateX(Math.PI * 0.5);
      return geo;
    });
  }

  function getStarGeometry(outerR = 0.36, innerR = 0.16, depth = 0.08) {
    const key = `star_${outerR}_${innerR}_${depth}`;
    return cachedGeo(key, () => {
      const shape = new THREE.Shape();
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2 - Math.PI * 0.5;
        const r = i % 2 === 0 ? outerR : innerR;
        const x = Math.cos(a) * r;
        const y = Math.sin(a) * r;
        if (i === 0) shape.moveTo(x, y);
        else shape.lineTo(x, y);
      }
      shape.closePath();
      const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
      geo.center();
      return geo;
    });
  }

  function getFlameDropGeometry() {
    return cachedGeo("vfx_s1_flame_drop", () => {
      const pts = [
        new THREE.Vector2(0.0, -0.34),
        new THREE.Vector2(0.22, -0.28),
        new THREE.Vector2(0.30, -0.10),
        new THREE.Vector2(0.24, 0.14),
        new THREE.Vector2(0.12, 0.38),
        new THREE.Vector2(0.0, 0.64),
      ];
      return new THREE.LatheGeometry(pts, 12);
    });
  }

  // ---------------------------------------------------------------------------
  // Custom GLSL ShaderMaterials (WebGL1 / GLSL ES 1.00)
  // ---------------------------------------------------------------------------
  const COMMON_VERT = [
    "varying vec2 vUv;",
    "varying vec3 vNormal;",
    "varying vec3 vViewDir;",
    "void main() {",
    "  vUv = uv;",
    "  vec4 mvPos = modelViewMatrix * vec4(position, 1.0);",
    "  vNormal = normalize(normalMatrix * normal);",
    "  vViewDir = normalize(-mvPos.xyz);",
    "  gl_Position = projectionMatrix * mvPos;",
    "}",
  ].join("\n");

  function createPlasmaBeamMaterial(colorHex, coreHex) {
    const noiseTex = loadBundledTexture("plasma_noise", true);
    return new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: 1.0 },
        uColor: { value: new THREE.Color(colorHex) },
        uCoreColor: { value: new THREE.Color(coreHex || 0xffffff) },
        uNoiseTex: { value: noiseTex },
      },
      vertexShader: COMMON_VERT,
      fragmentShader: [
        "uniform float uTime;",
        "uniform float uOpacity;",
        "uniform vec3 uColor;",
        "uniform vec3 uCoreColor;",
        "uniform sampler2D uNoiseTex;",
        "varying vec2 vUv;",
        "varying vec3 vNormal;",
        "varying vec3 vViewDir;",
        "void main() {",
        "  vec2 uv1 = vec2(vUv.x * 2.0, vUv.y * 2.5 - uTime * 3.8);",
        "  vec2 uv2 = vec2(vUv.x * 3.0 + 0.37, vUv.y * 1.8 - uTime * 5.2);",
        "  vec4 n1 = texture2D(uNoiseTex, uv1);",
        "  vec4 n2 = texture2D(uNoiseTex, uv2);",
        "  float energy = clamp(n1.r * 0.55 + n2.g * 0.65, 0.0, 1.4);",
        "  float vFade = smoothstep(0.0, 0.12, vUv.y) * smoothstep(1.0, 0.85, vUv.y);",
        "  float facing = abs(dot(normalize(vNormal), normalize(vViewDir)));",
        "  float core = pow(facing, 1.5) * (0.65 + energy * 0.45);",
        "  vec3 col = mix(uColor, uCoreColor, clamp(core * 1.15, 0.0, 1.0));",
        "  float alpha = vFade * clamp((0.35 + energy * 0.85) * (0.4 + facing * 0.75), 0.0, 1.0) * uOpacity;",
        "  gl_FragColor = vec4(col * (0.9 + energy * 0.5), alpha);",
        "}",
      ].join("\n"),
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
  }

  function createVortexPortalMaterial(colorA, colorB) {
    const noiseTex = loadBundledTexture("plasma_noise", true);
    return new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: 1.0 },
        uColorA: { value: new THREE.Color(colorA) },
        uColorB: { value: new THREE.Color(colorB) },
        uNoiseTex: { value: noiseTex },
      },
      vertexShader: COMMON_VERT,
      fragmentShader: [
        "uniform float uTime;",
        "uniform float uOpacity;",
        "uniform vec3 uColorA;",
        "uniform vec3 uColorB;",
        "uniform sampler2D uNoiseTex;",
        "varying vec2 vUv;",
        "void main() {",
        "  vec2 p = vUv - vec2(0.5);",
        "  float r = length(p) * 2.0;",
        "  if (r > 1.0) discard;",
        "  float a = atan(p.y, p.x);",
        "  float swirl = a + r * 5.0 - uTime * 4.5;",
        "  vec2 suv = vec2(swirl / 6.283185, r * 1.3 - uTime * 1.15);",
        "  vec4 n = texture2D(uNoiseTex, suv);",
        "  float ringRim = smoothstep(0.45, 0.92, r) * smoothstep(1.0, 0.88, r);",
        "  float coreHole = smoothstep(0.05, 0.45, r);",
        "  float spiralGlow = clamp(n.r * 0.7 + n.b * 0.6, 0.0, 1.2);",
        "  vec3 col = mix(uColorA, uColorB, clamp(r * 0.85 + n.g * 0.35, 0.0, 1.0));",
        "  col += vec3(0.95, 0.92, 1.0) * ringRim * 0.75;",
        "  float alpha = (spiralGlow * coreHole * (1.0 - r * 0.7) + ringRim * 0.95) * uOpacity;",
        "  gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));",
        "}",
      ].join("\n"),
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
  }

  function createSupernovaDomeMaterial() {
    const noiseTex = loadBundledTexture("plasma_noise", true);
    return new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uProgress: { value: 0 },
        uNoiseTex: { value: noiseTex },
      },
      vertexShader: COMMON_VERT,
      fragmentShader: [
        "uniform float uTime;",
        "uniform float uProgress;",
        "uniform sampler2D uNoiseTex;",
        "varying vec2 vUv;",
        "varying vec3 vNormal;",
        "varying vec3 vViewDir;",
        "void main() {",
        "  float fresnel = pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewDir))), 2.2);",
        "  vec4 n = texture2D(uNoiseTex, vec2(vUv.x * 3.0 + uTime * 0.8, vUv.y * 3.0 - uTime * 1.1));",
        "  vec3 gold = vec3(1.0, 0.88, 0.35);",
        "  vec3 violet = vec3(0.75, 0.45, 1.0);",
        "  vec3 cyan = vec3(0.32, 0.88, 1.0);",
        "  vec3 cosmic = mix(violet, cyan, n.r);",
        "  cosmic = mix(cosmic, gold, clamp(fresnel * 1.2 + n.b * 0.3, 0.0, 1.0));",
        "  float fade = (1.0 - smoothstep(0.35, 1.0, uProgress));",
        "  float alpha = clamp((fresnel * 1.15 + n.g * 0.25) * fade, 0.0, 1.0);",
        "  gl_FragColor = vec4(cosmic * 1.25, alpha);",
        "}",
      ].join("\n"),
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
  }

  // ---------------------------------------------------------------------------
  // Lightweight Effect Builders & Pool Disposal
  // ---------------------------------------------------------------------------
  function makeCirclePlane(texKey, colorHex, radius, opacity = 0.96, additive = true) {
    const tex = loadBundledTexture(texKey, false);
    const mat = new THREE.MeshBasicMaterial({
      color: tex ? 0xffffff : colorHex,
      map: tex || null,
      transparent: true,
      opacity,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      depthWrite: false,
      toneMapped: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(
      cachedGeo("vfx_unit_plane", () => new THREE.PlaneGeometry(2, 2)),
      mat
    );
    mesh.rotation.x = -Math.PI * 0.5;
    mesh.scale.set(radius * 1.28, radius * 1.28, 1);
    mesh.renderOrder = 12;
    return mesh;
  }

  function makeFlareSprite(colorHex, size = 1.6, opacity = 0.98) {
    const tex = loadBundledTexture("star_flare", false);
    const mat = new THREE.SpriteMaterial({
      color: tex ? 0xffffff : colorHex,
      map: tex || null,
      transparent: true,
      opacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    const sp = new THREE.Sprite(mat);
    sp.scale.set(size * 1.32, size * 1.32, 1);
    sp.renderOrder = 60;
    return sp;
  }

  function makeSkillArtSprite(texKey, size = 2.4, opacity = 1.0, additive = false) {
    const tex = loadBundledTexture(texKey, false);
    const mat = new THREE.SpriteMaterial({
      color: 0xffffff,
      map: tex || null,
      transparent: true,
      opacity,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      depthWrite: false,
      toneMapped: false,
    });
    const sp = new THREE.Sprite(mat);
    sp.scale.set(size, size, 1);
    sp.renderOrder = additive ? 66 : 64;
    return sp;
  }

  function makeOrb(colorHex, radius = 0.22) {
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const m = new THREE.Mesh(
      cachedGeo("vfx_unit_sphere", () => new THREE.SphereGeometry(1, 12, 10)),
      mat
    );
    m.scale.setScalar(radius);
    return m;
  }

  function registerEffect(dur, onUpdate) {
    const Engine = window.Engine;
    if (!Engine || !Engine.vfxGroup) return null;
    while (activeEffects.length >= MAX_ACTIVE_VFX) {
      const oldest = activeEffects.shift();
      if (oldest) {
        if (oldest.root) Engine.vfxGroup.remove(oldest.root);
        releaseEffectResources(oldest);
      }
    }
    const root = new THREE.Group();
    Engine.vfxGroup.add(root);
    const fx = { root, t: 0, dur, onUpdate, mats: [], pooledShaders: [] };
    activeEffects.push(fx);
    return fx;
  }

  function disposeGroupMaterials(root) {
    root.traverse((obj) => {
      if (obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (m && !m.userData._pooledShader && m.dispose) m.dispose();
        }
      }
    });
  }

  function releaseEffectResources(fx) {
    if (!fx) return;
    if (Array.isArray(fx.pooledShaders)) {
      for (const sm of fx.pooledShaders) {
        if (sm && sm.userData) sm.userData._inUse = false;
      }
      fx.pooledShaders.length = 0;
    }
    if (fx.root) disposeGroupMaterials(fx.root);
  }

  function spawnMicroSpark(x, y, z, colorHex, count = 4, speed = 2.8, life = 0.35) {
    const isMobile = window.Engine && window.Engine.IS_MOBILE;
    const actualCount = isMobile ? Math.max(2, Math.ceil(count * 0.5)) : Math.min(8, count);
    const sharedMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 1,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const fx = registerEffect(life, (p, dt) => {
      sharedMat.opacity = Math.max(0, 1 - p);
      for (const s of fx._sparks) {
        s.mesh.position.x += s.vx * dt;
        s.mesh.position.y += s.vy * dt;
        s.mesh.position.z += s.vz * dt;
        s.vy -= 4.5 * dt;
        s.mesh.scale.setScalar(s.size * (1 - p * 0.85));
      }
    });
    if (!fx) {
      sharedMat.dispose();
      return;
    }
    fx._sparks = [];
    const geo = cachedGeo("vfx_spark_oct", () => new THREE.OctahedronGeometry(1, 0));
    for (let i = 0; i < actualCount; i++) {
      const mesh = new THREE.Mesh(geo, sharedMat);
      mesh.position.set(x, y, z);
      const size = 0.10 + Math.random() * 0.08;
      mesh.scale.setScalar(size);
      fx.root.add(mesh);
      const ang = Math.random() * Math.PI * 2;
      const spd = speed * (0.45 + Math.random() * 0.75);
      fx._sparks.push({ mesh, vx: Math.cos(ang) * spd, vy: 1.2 + Math.random() * 2.4, vz: Math.sin(ang) * spd, size });
    }
  }

  // ---------------------------------------------------------------------------
  // Stage 1: 홍련의 화염구 (Blazing Fireball - 3D Molten Core + NB3 Fireball Art)
  // ---------------------------------------------------------------------------
  function playStage1(heroPos, targetPos, radius, isEnhanced = false) {
    const castCircle = makeCirclePlane("elem_circle", 0xf97316, isEnhanced ? 1.55 : 1.25, 0.80);
    castCircle.position.set(heroPos.x, 0.08, heroPos.z);

    const sx = heroPos.x;
    const sy = 1.10;
    const sz = heroPos.z;
    const mx = (sx + targetPos.x) * 0.5;
    const mz = (sz + targetPos.z) * 0.5;
    const my = isEnhanced ? 2.25 : 1.90;
    const dx = targetPos.x - sx;
    const dz = targetPos.z - sz;
    const len = Math.max(0.01, Math.hypot(dx, dz));
    const perpX = -dz / len;
    const perpZ = dx / len;

    const tailGeo = cachedGeo("vfx_s1_fb_tail", () => new THREE.ConeGeometry(0.38, 1.85, 12, 1, true));
    const coreGeo = cachedGeo("vfx_s1_fb_core", () => new THREE.SphereGeometry(0.34, 14, 12));
    const auraGeo = cachedGeo("vfx_s1_fb_aura", () => new THREE.SphereGeometry(0.52, 14, 12));

    const coreMat = new THREE.MeshBasicMaterial({
      color: 0xfffbeb,
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const outerMat = new THREE.MeshBasicMaterial({
      color: 0xf97316,
      transparent: true,
      opacity: 0.82,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    function createFireball(tailMat, artSize) {
      const g = new THREE.Group();
      const tailPivot = new THREE.Group();
      const tail = new THREE.Mesh(tailGeo, tailMat);
      tail.position.y = -0.95;
      tail.rotation.z = Math.PI;
      tailPivot.add(tail);

      const core = new THREE.Mesh(coreGeo, coreMat);
      const aura = new THREE.Mesh(auraGeo, outerMat);
      g.add(tailPivot, aura, core);

      const artSprite = makeSkillArtSprite("vfx_s1_fireball", artSize, 0.98, false);
      artSprite.renderOrder = 65;
      g.add(artSprite);

      return { group: g, tailPivot, tailMat, artSprite, artSize };
    }

    const ballCount = isEnhanced ? 2 : 1;
    const balls = [];

    const impactBlastMat = new THREE.MeshBasicMaterial({
      color: 0xf97316,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const impactBlast = new THREE.Mesh(
      cachedGeo("vfx_s1_blast_sphere", () => new THREE.SphereGeometry(0.85, 16, 14)),
      impactBlastMat
    );
    impactBlast.position.set(targetPos.x, 1.0, targetPos.z);
    impactBlast.visible = false;

    const impactArt = makeSkillArtSprite("vfx_s1_fireball", isEnhanced ? 3.2 : 2.5, 0, false);
    impactArt.position.set(targetPos.x, 1.15, targetPos.z);
    impactArt.renderOrder = 67;
    impactArt.visible = false;

    const impactRing = new THREE.Mesh(
      cachedGeo("vfx_ring_geo", () => new THREE.RingGeometry(0.75, 0.96, 28)),
      new THREE.MeshBasicMaterial({
        color: 0xef4444,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    impactRing.rotation.x = -Math.PI * 0.5;
    impactRing.position.set(targetPos.x, 0.12, targetPos.z);

    const goldRing = new THREE.Mesh(
      cachedGeo("vfx_ring_geo", () => new THREE.RingGeometry(0.75, 0.96, 28)),
      new THREE.MeshBasicMaterial({
        color: isEnhanced ? 0xfacc15 : 0xf97316,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    goldRing.rotation.x = -Math.PI * 0.5;
    goldRing.position.set(targetPos.x, 0.18, targetPos.z);

    const fwdDir = new THREE.Vector3();
    const curPos = new THREE.Vector3();
    let impacted = false;
    let trailCd = 0;

    const fx = registerEffect(1.06, (p, dt) => {
      castCircle.rotation.z += dt * 2.4;
      castCircle.material.opacity = Math.max(0, 1 - p * 2.5) * 0.80;

      const flyP = Math.min(1, p / 0.42);
      if (flyP < 1) {
        const u = 1 - flyP;
        const bx = u * u * sx + 2 * u * flyP * mx + flyP * flyP * targetPos.x;
        const by = u * u * sy + 2 * u * flyP * my + flyP * flyP * 1.0;
        const bz = u * u * sz + 2 * u * flyP * mz + flyP * flyP * targetPos.z;
        const tx = 2 * u * (mx - sx) + 2 * flyP * (targetPos.x - mx);
        const ty = 2 * u * (my - sy) + 2 * flyP * (1.0 - my);
        const tz = 2 * u * (mz - sz) + 2 * flyP * (targetPos.z - mz);
        fwdDir.set(tx, ty, tz).normalize();

        balls.forEach((b, idx) => {
          b.tailMat.uniforms.uTime.value = _elapsed * 1.3;
          const phase = flyP * Math.PI * 5 + idx * Math.PI;
          const helixR = isEnhanced ? Math.sin(flyP * Math.PI) * 0.52 : 0;
          const ox = Math.cos(phase) * helixR * perpX;
          const oz = Math.cos(phase) * helixR * perpZ;
          const oy = isEnhanced ? Math.sin(phase) * helixR * 0.72 : 0;
          curPos.set(bx + ox, by + oy, bz + oz);
          b.group.position.copy(curPos);
          if (UP_VEC && fwdDir.lengthSq() > 0.001) {
            b.tailPivot.quaternion.setFromUnitVectors(UP_VEC, fwdDir);
          }
          if (b.artSprite && b.artSprite.material) {
            b.artSprite.material.rotation = _elapsed * (idx === 0 ? -9.0 : 9.0);
          }
          const pulse = 1 + Math.sin(flyP * Math.PI * 6 + idx) * 0.09;
          b.group.scale.setScalar(pulse);
        });

        trailCd -= dt;
        if (trailCd <= 0) {
          trailCd = isEnhanced ? 0.042 : 0.055;
          balls.forEach((b, idx) => {
            spawnMicroSpark(b.group.position.x, b.group.position.y, b.group.position.z, idx === 1 ? 0xfde047 : 0xf97316, 2, 1.4, 0.28);
          });
        }
      } else {
        if (!impacted) {
          impacted = true;
          balls.forEach((b) => { b.group.visible = false; });
          impactBlast.visible = true;
          impactArt.visible = true;
          spawnMicroSpark(targetPos.x, 1.0, targetPos.z, 0xef4444, isEnhanced ? 8 : 6, 4.0, 0.44);
          spawnMicroSpark(targetPos.x, 1.15, targetPos.z, 0xfde047, isEnhanced ? 7 : 5, 3.6, 0.40);
        }
        const impP = (p - 0.42) / 0.58;
        const rMult = isEnhanced ? 1.25 : 1.0;
        const easeImp = 1 - Math.pow(1 - impP, 2.0);
        const fFade = Math.max(0, 1 - Math.pow(impP, 1.2));

        const blastScale = (0.55 + easeImp * 1.45) * rMult;
        impactBlast.scale.setScalar(blastScale);
        impactBlastMat.opacity = fFade * 0.62;

        const artScale = (isEnhanced ? 3.2 : 2.5) * (0.72 + easeImp * 0.72);
        impactArt.scale.set(artScale, artScale, 1);
        impactArt.material.opacity = fFade * 0.96;
        impactArt.material.rotation -= dt * 3.8;

        const rNow = 0.55 + impP * Math.max(1.6, radius * 0.46) * rMult;
        impactRing.scale.set(rNow, rNow, 1);
        impactRing.material.opacity = (1 - impP) * 0.92;

        const gr = 0.4 + impP * Math.max(2.0, radius * 0.58) * rMult;
        goldRing.scale.set(gr, gr, 1);
        goldRing.material.opacity = (1 - impP) * 0.85;
      }
    });
    if (!fx) return;

    for (let i = 0; i < ballCount; i++) {
      const tMat = acquirePlasmaMat(i === 1 ? 0xfacc15 : 0xf97316, 0xfef08a, fx);
      const b = createFireball(tMat, isEnhanced ? 2.1 : 1.75);
      b.group.position.set(sx, sy, sz);
      balls.push(b);
      fx.root.add(b.group);
    }
    fx.root.add(castCircle, impactBlast, impactArt, impactRing, goldRing);
  }

  function buildBoltSegmentMesh(pA, pB, thickness, mat) {
    const dir = new THREE.Vector3().subVectors(pB, pA);
    const dist = Math.max(0.05, dir.length());
    const geo = cachedGeo("vfx_bolt_unit_cyl", () => new THREE.CylinderGeometry(1, 1, 1, 6, 1, false));
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(pA).addScaledVector(dir, 0.5);
    mesh.scale.set(thickness, dist, thickness);
    if (UP_VEC) {
      mesh.quaternion.setFromUnitVectors(UP_VEC, dir.normalize());
    }
    return mesh;
  }

  // ---------------------------------------------------------------------------
  // Stage 2: 질풍의 나선 (Gale Spiral - Pure 3D Spinning Wind Sphere & Ribbons)
  // ---------------------------------------------------------------------------
  function playStage2(heroPos, targetPos, radius, isEnhanced = false) {
    const castCircle = makeCirclePlane("elem_circle", 0x22d3ee, isEnhanced ? 1.75 : 1.45, 0.85);
    castCircle.position.set(heroPos.x, 0.09, heroPos.z);

    const rasenganGroup = new THREE.Group();
    const startX = heroPos.x + (targetPos.x - heroPos.x) * 0.30;
    const startZ = heroPos.z + (targetPos.z - heroPos.z) * 0.30;
    rasenganGroup.position.set(startX, 1.15, startZ);

    const coreMat = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const coreSphere = new THREE.Mesh(
      cachedGeo("vfx_s2_core", () => new THREE.SphereGeometry(0.46, 14, 12)),
      coreMat
    );
    rasenganGroup.add(coreSphere);

    const ringCount = isEnhanced ? 5 : 3;
    const windRings = [];
    for (let i = 0; i < ringCount; i++) {
      const r = 0.72 + i * 0.14;
      const col = isEnhanced && i === ringCount - 1 ? 0xfef08a : i % 2 === 0 ? 0x22d3ee : 0xa5f3fc;
      const rMat = new THREE.MeshBasicMaterial({
        color: col,
        transparent: true,
        opacity: 0.88,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const rMesh = new THREE.Mesh(
        cachedGeo(`vfx_s2_wring_${i}`, () => new THREE.TorusGeometry(r, 0.045, 7, 26)),
        rMat
      );
      rMesh.rotation.set((i * Math.PI) / ringCount, (i * Math.PI * 0.4), 0);
      rasenganGroup.add(rMesh);
      windRings.push({ mesh: rMesh, mat: rMat, sx: (i % 2 === 0 ? 1 : -1) * (8 + i * 2), sy: 7 + i * 1.5 });
    }

    const windOrbs = isEnhanced
      ? Array.from({ length: 4 }, (_, idx) => {
          const o = makeOrb(idx % 2 === 0 ? 0x67e8f9 : 0xfef08a, 0.18);
          rasenganGroup.add(o);
          return o;
        })
      : [];

    const impactRing1 = new THREE.Mesh(
      cachedGeo("vfx_ring_geo", () => new THREE.RingGeometry(0.75, 0.96, 28)),
      new THREE.MeshBasicMaterial({
        color: 0x22d3ee,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    impactRing1.rotation.x = -Math.PI * 0.5;
    impactRing1.position.set(targetPos.x, 0.13, targetPos.z);

    const impactRing2 = new THREE.Mesh(
      cachedGeo("vfx_ring_geo", () => new THREE.RingGeometry(0.75, 0.96, 28)),
      new THREE.MeshBasicMaterial({
        color: 0xecfeff,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    impactRing2.rotation.x = -Math.PI * 0.5;
    impactRing2.position.set(targetPos.x, 0.22, targetPos.z);

    const impactRing3 = isEnhanced
      ? new THREE.Mesh(
          cachedGeo("vfx_ring_geo", () => new THREE.RingGeometry(0.75, 0.96, 28)),
          new THREE.MeshBasicMaterial({
            color: 0xfde047,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        )
      : null;
    if (impactRing3) {
      impactRing3.rotation.x = -Math.PI * 0.5;
      impactRing3.position.set(targetPos.x, 0.28, targetPos.z);
    }

    let sparked = false;
    let burstTriggered = false;
    const fx = registerEffect(1.04, (p, dt) => {
      shellMat.uniforms.uTime.value = _elapsed * 1.4;
      castCircle.rotation.z += dt * 4.2;
      castCircle.material.opacity = Math.max(0, 1 - p * 2.5) * 0.85;

      const moveT = Math.min(1, p / 0.32);
      const easeMove = 1 - Math.pow(1 - moveT, 2);
      rasenganGroup.position.set(
        startX + (targetPos.x - startX) * easeMove,
        1.15 + Math.sin(moveT * Math.PI) * 0.35,
        startZ + (targetPos.z - startZ) * easeMove
      );

      const enhBoost = isEnhanced ? 1.25 : 1.0;
      const popScale = (p < 0.32
        ? 0.68 + (p / 0.32) * 0.40
        : p < 0.72
          ? 1.08 + Math.sin(_elapsed * 18) * 0.08
          : 1.08 + ((p - 0.72) / 0.28) * 0.65) * enhBoost;
      rasenganGroup.scale.setScalar(Math.max(0.4, popScale));

      shellMesh.rotation.y += dt * 8.0;
      windRings.forEach((wr) => {
        wr.mesh.rotation.x += dt * wr.sx;
        wr.mesh.rotation.y += dt * wr.sy;
      });
      windOrbs.forEach((o, idx) => {
        const a = p * 16 + (idx / 4) * Math.PI * 2;
        o.position.set(Math.cos(a) * 1.15, Math.sin(a * 2) * 0.45, Math.sin(a) * 1.15);
      });

      const gFade = p < 0.65 ? 1.0 : Math.max(0, 1 - (p - 0.65) / 0.35);
      coreMat.opacity = gFade * 0.92;
      shellMat.uniforms.uOpacity.value = gFade * 0.85;
      windRings.forEach((wr) => { wr.mat.opacity = gFade * 0.88; });
      windOrbs.forEach((o) => { o.material.opacity = gFade * 0.92; });

      if (p >= 0.32 && !sparked) {
        sparked = true;
        spawnMicroSpark(targetPos.x, 1.0, targetPos.z, 0x22d3ee, isEnhanced ? 8 : 6, 3.8, 0.42);
        spawnMicroSpark(targetPos.x, 1.15, targetPos.z, 0xffffff, isEnhanced ? 6 : 5, 3.4, 0.36);
      }
      if (p >= 0.70 && !burstTriggered) {
        burstTriggered = true;
        spawnMicroSpark(targetPos.x, 1.05, targetPos.z, isEnhanced ? 0xfde047 : 0x67e8f9, 7, 4.4, 0.42);
      }

      const shockP = Math.max(0, (p - 0.26) / 0.74);
      const rMult = isEnhanced ? 1.25 : 1.0;
      const r1 = 0.5 + shockP * Math.max(1.9, radius * 0.52) * rMult;
      impactRing1.scale.set(r1, r1, 1);
      impactRing1.material.opacity = (1 - shockP) * 0.95;
      const r2 = 0.4 + shockP * Math.max(1.5, radius * 0.40) * rMult;
      impactRing2.scale.set(r2, r2, 1);
      impactRing2.material.opacity = (1 - shockP) * 0.85;
      if (impactRing3) {
        const r3 = 0.3 + shockP * Math.max(2.3, radius * 0.65);
        impactRing3.scale.set(r3, r3, 1);
        impactRing3.material.opacity = (1 - shockP) * 0.85;
      }
    });
    if (!fx) return;

    const shellMat = acquirePlasmaMat(0x22d3ee, 0xecfeff, fx);
    const shellMesh = new THREE.Mesh(
      cachedGeo("vfx_s2_shell", () => new THREE.SphereGeometry(0.68, 16, 12)),
      shellMat
    );
    rasenganGroup.add(shellMesh);

    fx.root.add(castCircle, rasenganGroup, impactRing1, impactRing2);
    if (impactRing3) fx.root.add(impactRing3);
  }

  // ---------------------------------------------------------------------------
  // Stage 3: 심연의 수룡 (Clockwise Head-First Emergence - Enhanced: Single Larger Dragon + Tidal Impact)
  // ---------------------------------------------------------------------------
  function playStage3(heroPos, targetPos, radius, isEnhanced = false) {
    const heroCircle = makeCirclePlane("elem_circle", 0x38bdf8, 0.85, 0.56);
    heroCircle.position.set(heroPos.x, 0.08, heroPos.z);

    const tx = targetPos.x;
    const tz = targetPos.z;
    const hitP = 0.54;
    const totalDur = 1.18;

    // Shared materials (low draw overhead & clean disposal via fx.root)
    const deepWaterMat = new THREE.MeshBasicMaterial({
      color: 0x0369a1,
      transparent: true,
      opacity: 0.84,
      blending: THREE.NormalBlending,
      depthWrite: false,
    });
    const cyanWaterMat = new THREE.MeshBasicMaterial({
      color: 0x0ea5e9,
      transparent: true,
      opacity: 0.88,
      blending: THREE.NormalBlending,
      depthWrite: false,
    });
    const crestMat = new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.86,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const foamMat = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.94,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const flashMat = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const segGeo = cachedGeo("vfx_s3_body_seg", () => new THREE.SphereGeometry(1, 10, 8));
    const finGeo = cachedGeo("vfx_s3_dorsal_fin", () => new THREE.ConeGeometry(0.45, 1.15, 6));
    const beadGeo = cachedGeo("vfx_s3_drop_bead", () => new THREE.SphereGeometry(0.24, 7, 6));
    const plumeGeo = cachedGeo("vfx_s3_crown_plume", () => new THREE.ConeGeometry(0.32, 1.85, 7));
    const flashGeo = cachedGeo("vfx_s3_flash_sphere", () => new THREE.SphereGeometry(0.9, 14, 12));
    const ringGeo = cachedGeo("vfx_ring_geo", () => new THREE.RingGeometry(0.75, 0.96, 32));

    // Clockwise path emerging from monster floor -> Left -> Top -> Right -> Inward strike
    // Screen coordinates for CAM_OFFSET(0, 31, 20.5): +X = Right, -Z = Up, +Y = Up
    function evalDragonPath(u, loopR, peakY, out) {
      const cu = Math.max(0, Math.min(1, u));
      const theta = -Math.PI * 0.5 - cu * Math.PI * 2.0; // Decreasing theta = CLOCKWISE on screen
      let r = loopR;
      if (cu < 0.16) {
        r = loopR * Math.sin((cu / 0.16) * Math.PI * 0.5);
      } else if (cu > 0.80) {
        r = loopR * Math.cos(((cu - 0.80) / 0.20) * Math.PI * 0.5);
      }
      out.x = tx + r * Math.cos(theta);
      out.z = tz - r * Math.sin(theta);
      if (cu <= 0.80) {
        out.y = 0.06 + peakY * Math.pow(Math.sin((cu / 0.80) * Math.PI), 0.85);
      } else {
        out.y = 0.06 + 0.89 * ((cu - 0.80) / 0.20);
      }
      return out;
    }

    const SEG_COUNT = 18;
    const SEG_STEP = 0.029;

    function buildWaterDragon(scaleMult, loopR, peakY) {
      const group = new THREE.Group();
      const headBaseSize = 2.15 * (isEnhanced ? 1.28 : 1.0);
      const headSprite = makeSkillArtSprite("vfx_s3_dragon_head", headBaseSize, 0, false);
      headSprite.renderOrder = 67;
      headSprite.visible = false;
      group.add(headSprite);

      const segments = [];
      for (let i = 1; i <= SEG_COUNT; i++) {
        const frac = i / SEG_COUNT;
        const baseR = (0.42 - frac * 0.32) * scaleMult;
        const mesh = new THREE.Mesh(segGeo, i % 3 === 0 ? deepWaterMat : cyanWaterMat);
        mesh.visible = false;
        mesh.renderOrder = 65;
        group.add(mesh);

        let fin = null;
        if (i % 2 === 0) {
          fin = new THREE.Mesh(finGeo, i % 4 === 0 ? foamMat : crestMat);
          fin.visible = false;
          fin.renderOrder = 66;
          group.add(fin);
        }
        segments.push({ idx: i, baseR, mesh, fin });
      }

      return {
        group,
        headSprite,
        headBaseSize,
        segments,
        loopR,
        peakY,
        scaleMult,
        erupted: false,
        struck: false,
        curPos: { x: tx, y: 0.06, z: tz },
        nextPos: { x: tx, y: 0.06, z: tz },
        segPos: { x: tx, y: 0.06, z: tz },
      };
    }

    const dr = buildWaterDragon(
      isEnhanced ? 1.24 : 1.0,
      isEnhanced ? 2.15 : 1.90,
      isEnhanced ? 2.75 : 2.45
    );

    // Impact water splash burst assembly (revealed when dragon head slams into monster)
    const splashGroup = new THREE.Group();
    splashGroup.visible = false;

    const splashMaxSize = isEnhanced ? 5.5 : 4.3;
    const splashSprite = makeSkillArtSprite("vfx_s3_water_splash", splashMaxSize, 0, false);
    splashSprite.position.set(tx, 1.15, tz);
    splashSprite.renderOrder = 68;
    splashGroup.add(splashSprite);

    let splashSprite2 = null;
    let impactFlare = null;
    let impactHalo = null;
    if (isEnhanced) {
      splashSprite2 = makeSkillArtSprite("vfx_s3_water_splash", 6.1, 0, true);
      if (splashSprite2.material && splashSprite2.material.color) {
        splashSprite2.material.color.setHex(0x7dd3fc);
      }
      splashSprite2.position.set(tx, 1.30, tz);
      splashSprite2.renderOrder = 69;
      splashGroup.add(splashSprite2);

      impactFlare = makeFlareSprite(0x7dd3fc, 2.8, 0);
      impactFlare.position.set(tx, 1.15, tz);
      impactFlare.renderOrder = 70;
      splashGroup.add(impactFlare);

      impactHalo = new THREE.Mesh(
        ringGeo,
        new THREE.MeshBasicMaterial({
          color: 0x7dd3fc,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      impactHalo.rotation.x = -Math.PI * 0.5;
      impactHalo.position.set(tx, 1.05, tz);
      splashGroup.add(impactHalo);
    }

    const flashSphere = new THREE.Mesh(flashGeo, flashMat);
    flashSphere.position.set(tx, 0.95, tz);
    flashSphere.renderOrder = 67;
    splashGroup.add(flashSphere);

    const plumeCount = isEnhanced ? 12 : 8;
    const plumes = [];
    for (let i = 0; i < plumeCount; i++) {
      const ang = (i / plumeCount) * Math.PI * 2 + (i % 2) * 0.18;
      const pm = new THREE.Mesh(plumeGeo, i % 2 === 0 ? cyanWaterMat : foamMat);
      pm.position.set(tx, 0.35, tz);
      pm.renderOrder = 64;
      splashGroup.add(pm);
      plumes.push({
        mesh: pm,
        ang,
        dx: Math.cos(ang),
        dz: Math.sin(ang),
        baseH: (0.85 + (i % 3) * 0.22) * (isEnhanced ? 1.26 : 1.0),
      });
    }

    const dropCount = isEnhanced ? 20 : 14;
    const droplets = [];
    for (let i = 0; i < dropCount; i++) {
      const ang = (i / dropCount) * Math.PI * 2 + Math.random() * 0.28;
      const hSpd = (2.4 + Math.random() * 3.0) * (isEnhanced ? 1.22 : 1.0);
      const dm = new THREE.Mesh(beadGeo, i % 2 === 0 ? foamMat : crestMat);
      dm.position.set(tx, 0.9, tz);
      dm.renderOrder = 67;
      splashGroup.add(dm);
      droplets.push({
        mesh: dm,
        vx: Math.cos(ang) * hSpd,
        vy: 3.4 + Math.random() * 3.6,
        vz: Math.sin(ang) * hSpd,
        size: (0.65 + Math.random() * 0.55) * (isEnhanced ? 1.18 : 1.0),
      });
    }

    const waveRing1 = new THREE.Mesh(
      ringGeo,
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    waveRing1.rotation.x = -Math.PI * 0.5;
    waveRing1.position.set(tx, 0.14, tz);

    const waveRing2 = new THREE.Mesh(
      ringGeo,
      new THREE.MeshBasicMaterial({
        color: 0xe0f2fe,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    waveRing2.rotation.x = -Math.PI * 0.5;
    waveRing2.position.set(tx, 0.18, tz);

    const waveRing3 = isEnhanced
      ? new THREE.Mesh(
          ringGeo,
          new THREE.MeshBasicMaterial({
            color: 0x0ea5e9,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        )
      : null;
    if (waveRing3) {
      waveRing3.rotation.x = -Math.PI * 0.5;
      waveRing3.position.set(tx, 0.22, tz);
    }

    let impactStarted = false;
    let impactT = 0;
    const impactDur = Math.max(0.28, (1.0 - hitP) * totalDur);
    let trailSparkTimer = 0;

    let abyssMat = null;
    let geyserMat = null;
    let geyserMesh = null;
    const fx = registerEffect(totalDur, (p, dt) => {
      if (abyssMat) {
        abyssMat.uniforms.uTime.value = _elapsed * 1.95;
        const portalFade = p < 0.72 ? Math.min(1, p * 6.0) : Math.max(0, 1 - (p - 0.72) / 0.28);
        abyssMat.uniforms.uOpacity.value = portalFade * 0.92;
      }
      heroCircle.rotation.z += dt * 2.4;
      heroCircle.material.opacity = Math.max(0, 1 - p * 3.8) * 0.56;

      trailSparkTimer += dt;
      let anyDragonVisible = false;
      const uHead = p / hitP;

      if (!dr.erupted && uHead >= 0.03) {
        dr.erupted = true;
        spawnMicroSpark(tx, 0.35, tz, 0x38bdf8, isEnhanced ? 7 : 5, 3.2, 0.38);
        spawnMicroSpark(tx, 0.45, tz, 0xe0f2fe, 4, 2.8, 0.32);
      }

      if (uHead <= 1.04) {
        anyDragonVisible = true;
        const clampedU = Math.min(1.0, uHead);
        evalDragonPath(clampedU, dr.loopR, dr.peakY, dr.curPos);
        evalDragonPath(Math.min(1.0, clampedU + 0.02), dr.loopR, dr.peakY, dr.nextPos);

        const emergeSc = uHead < 0.08 ? 0.35 + 0.65 * (uHead / 0.08) : 1.0;
        const hitFade = uHead > 0.96 ? Math.max(0, 1 - (uHead - 0.96) / 0.08) : 1.0;
        dr.headSprite.visible = hitFade > 0.01;
        dr.headSprite.position.set(dr.curPos.x, dr.curPos.y, dr.curPos.z);
        dr.headSprite.scale.setScalar(dr.headBaseSize * emergeSc * (uHead > 0.96 ? 1.18 : 1.0));
        dr.headSprite.material.opacity = hitFade * 0.98;

        const screenDx = dr.nextPos.x - dr.curPos.x;
        const screenDy = 0.5515 * (dr.nextPos.y - dr.curPos.y) - 0.8342 * (dr.nextPos.z - dr.curPos.z);
        if (Math.abs(screenDx) > 1e-4 || Math.abs(screenDy) > 1e-4) {
          dr.headSprite.material.rotation = Math.atan2(screenDy, screenDx);
        }

        if (trailSparkTimer >= 0.06 && uHead < 0.98) {
          trailSparkTimer = 0;
          spawnMicroSpark(dr.curPos.x, dr.curPos.y, dr.curPos.z, 0x7dd3fc, 2, 1.9, 0.28);
        }
      } else {
        dr.headSprite.visible = false;
      }

      // Update trailing serpentine water body segments
      for (let s = 0; s < dr.segments.length; s++) {
        const seg = dr.segments[s];
        const uSeg = uHead - seg.idx * SEG_STEP;
        if (uSeg < 0 || uSeg > 1.0) {
          seg.mesh.visible = false;
          if (seg.fin) seg.fin.visible = false;
          continue;
        }
        anyDragonVisible = true;
        evalDragonPath(uSeg, dr.loopR, dr.peakY, dr.segPos);
        const waveRipple = Math.sin(p * 18.0 - seg.idx * 0.55) * 0.07 * dr.scaleMult;
        const emergeFactor = Math.min(1, uSeg / 0.06);
        const sc = seg.baseR * emergeFactor;
        seg.mesh.visible = true;
        seg.mesh.position.set(dr.segPos.x, dr.segPos.y + waveRipple, dr.segPos.z);
        seg.mesh.scale.set(sc * 1.12, sc * 0.96, sc * 1.12);

        if (seg.fin) {
          seg.fin.visible = true;
          seg.fin.position.set(dr.segPos.x, dr.segPos.y + waveRipple + sc * 0.95, dr.segPos.z);
          seg.fin.scale.set(sc * 0.72, sc * 1.15, sc * 0.72);
          seg.fin.rotation.set(0.25, -uSeg * Math.PI * 2, 0.35 * Math.sin(p * 12 + seg.idx));
        }
      }

      // Impact trigger when dragon head strikes monster
      if (!dr.struck && uHead >= 1.0) {
        dr.struck = true;
        if (window.Engine && window.Engine.addShake) {
          window.Engine.addShake(isEnhanced ? 0.16 : 0.11);
        }
        spawnMicroSpark(tx, 0.95, tz, 0x38bdf8, isEnhanced ? 9 : 6, 5.0, 0.48);
        spawnMicroSpark(tx, 1.15, tz, 0xe0f2fe, isEnhanced ? 8 : 5, 4.5, 0.44);
        if (isEnhanced) {
          spawnMicroSpark(tx, 1.55, tz, 0x7dd3fc, 6, 4.0, 0.46);
        }
        if (!impactStarted) {
          impactStarted = true;
          impactT = 0;
          splashGroup.visible = true;
        }
      }

      if (!anyDragonVisible) {
        deepWaterMat.opacity = 0;
      }

      // Animate explosive water splash burst after impact
      if (impactStarted) {
        impactT += dt;
        const ip = Math.min(1, impactT / Math.max(0.05, impactDur));
        const easeOut = 1 - Math.pow(1 - ip, 2.4);
        const splashFade = ip < 0.42 ? 1.0 : Math.max(0, 1 - (ip - 0.42) / 0.58);

        splashSprite.scale.setScalar(0.5 + easeOut * (splashMaxSize - 0.5));
        splashSprite.material.opacity = splashFade * 0.98;
        splashSprite.material.rotation = ip * 0.18;

        if (splashSprite2) {
          const s2Scale = 0.6 + easeOut * 5.5;
          splashSprite2.scale.setScalar(s2Scale);
          splashSprite2.material.opacity = splashFade * 0.72;
          splashSprite2.material.rotation = -ip * 0.35;
        }

        if (impactFlare) {
          const flFade = Math.max(0, 1 - ip / 0.55);
          const flScale = (1.2 + easeOut * 3.0) * 1.32;
          impactFlare.scale.set(flScale, flScale, 1);
          impactFlare.material.opacity = flFade * 0.95;
        }

        if (impactHalo) {
          const hScale = 0.5 + easeOut * 2.6;
          impactHalo.scale.set(hScale, hScale, 1);
          impactHalo.material.opacity = splashFade * 0.82;
          impactHalo.position.y = 1.05 + easeOut * 0.45;
        }

        if (geyserMesh && geyserMat) {
          geyserMat.uniforms.uTime.value = _elapsed * 2.2;
          const gRise = Math.min(1, ip * 4.0);
          const gFade = ip < 0.30 ? gRise : Math.max(0, 1 - (ip - 0.30) / 0.70);
          const gH = 0.25 + gRise * 1.15;
          geyserMesh.visible = gFade > 0.01;
          geyserMesh.scale.set(0.75 + easeOut * 0.65, gH, 0.75 + easeOut * 0.65);
          geyserMesh.position.set(tx, 1.8 * gH, tz);
          geyserMat.uniforms.uOpacity.value = gFade * 0.88;
        }

        const flashFade = Math.max(0, 1 - ip * 3.4);
        flashMat.opacity = flashFade * 0.85;
        flashSphere.scale.setScalar(0.38 + easeOut * (isEnhanced ? 2.15 : 1.6));

        if (!anyDragonVisible) {
          cyanWaterMat.opacity = splashFade * 0.86;
          crestMat.opacity = splashFade * 0.88;
          foamMat.opacity = splashFade * 0.95;
        } else {
          cyanWaterMat.opacity = 0.88;
          crestMat.opacity = 0.88;
          foamMat.opacity = 0.94;
        }

        // 3D water crown plumes flaring outward and dipping downward
        for (let i = 0; i < plumes.length; i++) {
          const pl = plumes[i];
          const outDist = easeOut * (isEnhanced ? 1.95 : 1.45);
          const heightScale = pl.baseH * Math.max(0.15, Math.sin(Math.min(1, ip * 1.15) * Math.PI * 0.88));
          pl.mesh.position.set(tx + pl.dx * outDist, 0.35 + heightScale * 0.55, tz + pl.dz * outDist);
          pl.mesh.scale.set(0.75 + easeOut * 0.45, heightScale, 0.75 + easeOut * 0.45);
          pl.mesh.rotation.set(pl.dz * (0.45 + easeOut * 0.75), 0, -pl.dx * (0.45 + easeOut * 0.75));
        }

        // Arcing 3D ballistic water droplets
        for (let i = 0; i < droplets.length; i++) {
          const d = droplets[i];
          d.vy -= 13.5 * dt;
          d.mesh.position.x += d.vx * dt;
          d.mesh.position.y = Math.max(0.08, d.mesh.position.y + d.vy * dt);
          d.mesh.position.z += d.vz * dt;
          d.mesh.scale.setScalar(d.size * (1 - ip * 0.45));
        }

        // Expanding ground water ripple rings
        const rMult = isEnhanced ? 1.32 : 1.0;
        const r1 = 0.45 + easeOut * Math.max(2.35, radius * 0.70) * rMult;
        waveRing1.scale.set(r1, r1, 1);
        waveRing1.material.opacity = splashFade * 0.92;
        const r2 = 0.30 + easeOut * Math.max(1.85, radius * 0.54) * rMult;
        waveRing2.scale.set(r2, r2, 1);
        waveRing2.material.opacity = splashFade * 0.85;
        if (waveRing3) {
          const ip3 = Math.max(0, ip - 0.10) / 0.90;
          const ease3 = 1 - Math.pow(1 - ip3, 2.2);
          const fade3 = ip < 0.10 ? 0 : Math.max(0, 1 - Math.max(0, ip3 - 0.32) / 0.68);
          const r3 = 0.40 + ease3 * Math.max(3.1, radius * 0.92);
          waveRing3.scale.set(r3, r3, 1);
          waveRing3.material.opacity = fade3 * 0.82;
        }
      }
    });
    if (!fx) {
      disposeGroupMaterials(heroCircle);
      disposeGroupMaterials(waveRing1);
      disposeGroupMaterials(waveRing2);
      if (waveRing3) disposeGroupMaterials(waveRing3);
      disposeGroupMaterials(dr.group);
      disposeGroupMaterials(splashGroup);
      deepWaterMat.dispose();
      cyanWaterMat.dispose();
      crestMat.dispose();
      foamMat.dispose();
      flashMat.dispose();
      return;
    }

    abyssMat = acquireVortexMat(0x0369a1, 0x38bdf8, fx);
    const abyssDisk = new THREE.Mesh(
      cachedGeo(isEnhanced ? "vfx_s3_portal_enh" : "vfx_s3_portal_std", () => new THREE.CircleGeometry(isEnhanced ? 2.15 : 1.75, 32)),
      abyssMat
    );
    abyssDisk.rotation.x = -Math.PI * 0.5;
    abyssDisk.position.set(tx, 0.08, tz);

    fx.root.add(heroCircle, abyssDisk, splashGroup, dr.group, waveRing1, waveRing2);
    if (waveRing3) fx.root.add(waveRing3);
    if (isEnhanced) {
      geyserMat = acquirePlasmaMat(0x0ea5e9, 0xe0f2fe, fx);
      geyserMesh = new THREE.Mesh(
        cachedGeo("vfx_s3_geyser_col", () => new THREE.CylinderGeometry(0.45, 1.18, 3.6, 14, 1, true)),
        geyserMat
      );
      geyserMesh.position.set(tx, 0, tz);
      geyserMesh.visible = false;
      geyserMesh.renderOrder = 66;
      fx.root.add(geyserMesh);
    }
  }

  // ---------------------------------------------------------------------------
  // Stage 4: 천공의 벼락 (Heavenly Thunderbolt - Enhanced: Single Thick Colorful Bolt)
  // ---------------------------------------------------------------------------
  function playStage4(heroPos, targetPos, radius, isEnhanced = false) {
    const heroCircle = makeCirclePlane("elem_circle", 0x38bdf8, (isEnhanced ? 2.05 : 1.65) * 0.25, 0.85);
    heroCircle.position.set(heroPos.x, 0.08, heroPos.z);

    const groundReticle = makeCirclePlane("elem_circle", isEnhanced ? 0xe879f9 : 0xfde047, Math.max(2.1, radius * (isEnhanced ? 1.0 : 0.78)) * 0.2, 0.78);
    groundReticle.position.set(targetPos.x, 0.10, targetPos.z);

    // Single central strike for both normal & enhanced (enhanced is thicker & vividly colorful)
    const strikeSpecs = isEnhanced
      ? [{ delay: 0.04, ox: 0.0, oz: 0.0, scale: 1.0 }]
      : [{ delay: 0.06, ox: 0.0, oz: 0.0, scale: 1.0 }];

    const boltMatWhite = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.98,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const boltMatGold = !isEnhanced
      ? new THREE.MeshBasicMaterial({
          color: 0xfde047,
          transparent: true,
          opacity: 0.88,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      : null;
    const boltMatCyan = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.86,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const boltMatMagenta = isEnhanced
      ? new THREE.MeshBasicMaterial({
          color: 0xe879f9,
          transparent: true,
          opacity: 0.90,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      : null;
    const rainbowPaletteHex = [0xfde047, 0x22d3ee, 0xe879f9, 0xa855f7, 0x34d399];
    const rainbowBoltMats = isEnhanced
      ? rainbowPaletteHex.map(
          (hex) =>
            new THREE.MeshBasicMaterial({
              color: hex,
              transparent: true,
              opacity: 0.82,
              blending: THREE.AdditiveBlending,
              depthWrite: false,
            })
        )
      : [];

    function buildThunderbolt(group, ox, oz, sc) {
      while (group.children.length > 0) group.remove(group.children[0]);
      const steps = 8;
      let prev = new THREE.Vector3(ox + (Math.random() - 0.5) * 0.4, 6.8, oz + (Math.random() - 0.5) * 0.4);
      let coilPrev = null;
      for (let s = 1; s <= steps; s++) {
        const frac = s / steps;
        const jitter = s === steps ? 0.06 : (1 - frac * 0.45) * 0.75;
        const next = new THREE.Vector3(
          ox + (Math.random() - 0.5) * jitter * 1.4,
          6.8 * (1 - frac) + 0.05,
          oz + (Math.random() - 0.5) * jitter * 1.4
        );

        if (isEnhanced) {
          // Single thick blazing colorful lightning trunk
          group.add(buildBoltSegmentMesh(prev, next, 0.22 * sc, boltMatWhite));
          group.add(buildBoltSegmentMesh(prev, next, 0.36 * sc, boltMatMagenta));
          group.add(buildBoltSegmentMesh(prev, next, 0.50 * sc, boltMatCyan));
          const rMat = rainbowBoltMats[(s - 1) % rainbowBoltMats.length];
          group.add(buildBoltSegmentMesh(prev, next, 0.62 * sc, rMat));

          // Spiraling colorful secondary filament coiling down the main trunk
          const coilAngle = s * 1.45 + _elapsed * 8.0;
          const coilR = s === steps ? 0.12 : 0.58 * (1 - frac * 0.25);
          const coilNext = new THREE.Vector3(
            next.x + Math.cos(coilAngle) * coilR,
            next.y,
            next.z + Math.sin(coilAngle) * coilR
          );
          if (coilPrev) {
            const cMat = rainbowBoltMats[(s + 1) % rainbowBoltMats.length];
            group.add(buildBoltSegmentMesh(coilPrev, coilNext, 0.14 * sc, cMat));
            group.add(buildBoltSegmentMesh(coilPrev, coilNext, 0.075 * sc, boltMatWhite));
          }
          coilPrev = coilNext;
        } else {
          group.add(buildBoltSegmentMesh(prev, next, 0.12 * sc, boltMatWhite));
          group.add(buildBoltSegmentMesh(prev, next, 0.25 * sc, boltMatGold));
        }

        // Jagged forked side branches
        if (s >= 2 && s <= steps - 2 && s % 2 === 0) {
          let bPrev = next.clone();
          const bDirX = (Math.random() > 0.5 ? 1 : -1) * (0.55 + Math.random() * 0.65);
          const bDirZ = (Math.random() - 0.5) * 1.1;
          for (let bs = 1; bs <= 3; bs++) {
            const bNext = new THREE.Vector3(
              bPrev.x + bDirX * 0.55 + (Math.random() - 0.5) * 0.35,
              Math.max(0.2, bPrev.y - 0.85),
              bPrev.z + bDirZ * 0.55 + (Math.random() - 0.5) * 0.35
            );
            if (isEnhanced) {
              const bMat = rainbowBoltMats[(s + bs) % rainbowBoltMats.length];
              group.add(buildBoltSegmentMesh(bPrev, bNext, 0.095 * sc, bMat));
              group.add(buildBoltSegmentMesh(bPrev, bNext, 0.045 * sc, boltMatWhite));
            } else {
              group.add(buildBoltSegmentMesh(bPrev, bNext, 0.055 * sc, bs === 1 ? boltMatGold : boltMatCyan));
            }
            bPrev = bNext;
          }
        }
        prev = next;
      }
    }

    const strikes = strikeSpecs.map((sp) => {
      const boltGroup = new THREE.Group();
      boltGroup.visible = false;
      const flare = makeFlareSprite(isEnhanced ? 0xe879f9 : 0xfef08a, (isEnhanced ? 1.05 : 0.6) * sp.scale, 0.98);
      flare.position.set(targetPos.x + sp.ox, 0.65, targetPos.z + sp.oz);
      flare.visible = false;
      const ring = new THREE.Mesh(
        cachedGeo("vfx_ring_geo", () => new THREE.RingGeometry(0.75, 0.96, 32)),
        new THREE.MeshBasicMaterial({
          color: isEnhanced ? 0xe879f9 : 0xfde047,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      ring.rotation.x = -Math.PI * 0.5;
      ring.position.set(targetPos.x + sp.ox, 0.16, targetPos.z + sp.oz);
      return { ...sp, boltGroup, flare, ring, hit: false, flickerCd: 0 };
    });

    const cyanSurge = new THREE.Mesh(
      cachedGeo("vfx_ring_geo", () => new THREE.RingGeometry(0.75, 0.96, 32)),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    cyanSurge.rotation.x = -Math.PI * 0.5;
    cyanSurge.position.set(targetPos.x, 0.22, targetPos.z);

    const goldSurge = isEnhanced
      ? new THREE.Mesh(
          cachedGeo("vfx_ring_geo", () => new THREE.RingGeometry(0.75, 0.96, 32)),
          new THREE.MeshBasicMaterial({ color: 0xfde047, side: THREE.DoubleSide, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })
        )
      : null;
    if (goldSurge) {
      goldSurge.rotation.x = -Math.PI * 0.5;
      goldSurge.position.set(targetPos.x, 0.28, targetPos.z);
    }

    const fx = registerEffect(1.42, (p, dt) => {
      skyVortexMat.uniforms.uTime.value = _elapsed * 1.4;
      heroCircle.rotation.z += dt * 2.6;
      heroCircle.material.opacity = Math.max(0, 1 - p * 2.4) * 0.85;

      const fade = p < 0.72 ? Math.min(1, p * 5.0) : Math.max(0, 1 - (p - 0.72) / 0.28);
      skyVortexMat.uniforms.uOpacity.value = fade * 0.92;
      groundReticle.rotation.z -= dt * 3.0;
      groundReticle.material.opacity = fade * 0.78;

      strikes.forEach((st) => {
        const localP = p - st.delay;
        if (localP < 0 || localP > 0.64) {
          st.boltGroup.visible = false;
          st.flare.visible = false;
        } else {
          st.boltGroup.visible = true;
          st.flare.visible = true;
          st.flickerCd -= dt;
          if (st.flickerCd <= 0) {
            st.flickerCd = 0.075;
            buildThunderbolt(st.boltGroup, targetPos.x + st.ox, targetPos.z + st.oz, st.scale);
          }
          const bFade = localP < 0.36 ? 1.0 : Math.max(0, 1 - (localP - 0.36) / 0.28);
          const strobe = Math.sin(_elapsed * 65) > -0.35 ? 1.0 : 0.72;
          boltMatWhite.opacity = bFade * strobe;
          if (boltMatGold) boltMatGold.opacity = bFade * 0.88 * strobe;
          boltMatCyan.opacity = bFade * 0.86;
          if (boltMatMagenta) boltMatMagenta.opacity = bFade * 0.90 * strobe;
          rainbowBoltMats.forEach((m, idx) => {
            m.opacity = bFade * (0.72 + Math.sin(_elapsed * 22 + idx * 1.3) * 0.16);
          });
          st.flare.material.opacity = bFade;
          st.flare.scale.setScalar(((isEnhanced ? 1.05 : 0.6) + Math.sin(_elapsed * 50) * 0.12) * st.scale);

          if (!st.hit) {
            st.hit = true;
            if (isEnhanced) {
              spawnMicroSpark(targetPos.x, 0.7, targetPos.z, 0xfde047, 7, 4.6, 0.54);
              spawnMicroSpark(targetPos.x, 1.0, targetPos.z, 0x22d3ee, 7, 4.3, 0.50);
              spawnMicroSpark(targetPos.x, 1.15, targetPos.z, 0xe879f9, 7, 4.5, 0.52);
              spawnMicroSpark(targetPos.x, 1.3, targetPos.z, 0xa855f7, 6, 4.1, 0.48);
            } else {
              spawnMicroSpark(targetPos.x + st.ox, 0.7, targetPos.z + st.oz, 0xfde047, 7, 4.4, 0.52);
              spawnMicroSpark(targetPos.x + st.ox, 1.0, targetPos.z + st.oz, 0x7dd3fc, 5, 4.0, 0.46);
            }
          }
        }

        const rp = Math.max(0, Math.min(1, localP / 0.65));
        if (localP > 0 && rp < 1) {
          const rSc = (0.6 + rp * Math.max(2.4, radius * (isEnhanced ? 1.02 : 0.75))) * 0.2;
          st.ring.scale.set(rSc, rSc, 1);
          st.ring.material.opacity = (1 - rp) * 0.95;
        } else {
          st.ring.material.opacity = 0;
        }
      });

      const sp = Math.max(0, (p - 0.12) / 0.88);
      const cSc = (0.5 + sp * Math.max(2.6, radius * (isEnhanced ? 1.08 : 0.78))) * 0.2;
      cyanSurge.scale.set(cSc, cSc, 1);
      cyanSurge.material.opacity = p > 0.12 ? (1 - sp) * 0.85 : 0;
      if (goldSurge) {
        const gSc = (0.4 + sp * Math.max(3.1, radius * 1.22)) * 0.2;
        goldSurge.scale.set(gSc, gSc, 1);
        goldSurge.material.opacity = p > 0.12 ? (1 - sp) * 0.88 : 0;
      }
    });
    if (!fx) return;

    const skyVortexMat = acquireVortexMat(isEnhanced ? 0x4c1d95 : 0x1e1b4b, isEnhanced ? 0xe879f9 : 0x38bdf8, fx);
    const skyVortex = new THREE.Mesh(
      cachedGeo("vfx_s4_sky_cloud", () => new THREE.CircleGeometry(isEnhanced ? 3.5 : 2.9, 28)),
      skyVortexMat
    );
    skyVortex.rotation.x = Math.PI * 0.5;
    skyVortex.position.set(targetPos.x, 6.8, targetPos.z);

    fx.root.add(heroCircle, skyVortex, groundReticle, cyanSurge);
    if (goldSurge) fx.root.add(goldSurge);
    strikes.forEach((st) => fx.root.add(st.boltGroup, st.flare, st.ring));
  }

  // ---------------------------------------------------------------------------
  // Stage 5: 성운의 붕괴 (Classic Fiery Meteor - Enhanced: Single Larger Meteor + Cataclysmic Impact)
  // ---------------------------------------------------------------------------
  function getClassicMeteorRockGeo() {
    return cachedGeo("vfx_s5_classic_rock", () => {
      const geo = new THREE.DodecahedronGeometry(0.95, 1);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i);
        const vy = pos.getY(i);
        const vz = pos.getZ(i);
        const n = Math.sin(vx * 3.7 + vy * 2.3) * 0.12 + Math.cos(vy * 4.1 + vz * 3.1) * 0.10;
        const s = 1.0 + n;
        pos.setXYZ(i, vx * s, vy * s * 0.94, vz * s);
      }
      geo.computeVertexNormals();
      return geo;
    });
  }

  function playStage5(heroPos, targetPos, radius, isEnhanced = false) {
    const heroCircle = makeCirclePlane("elem_circle", 0xf97316, isEnhanced ? 1.15 : 0.95, 0.72);
    heroCircle.position.set(heroPos.x, 0.08, heroPos.z);

    const rockGeo = getClassicMeteorRockGeo();
    const debrisGeo = cachedGeo("vfx_s5_debris_rock", () => new THREE.DodecahedronGeometry(0.24, 0));

    function createMeteorUnit(scaleFactor, debrisCount) {
      const meteorGroup = new THREE.Group();
      const rockMat = new THREE.MeshStandardMaterial({
        color: 0x2b1810,
        emissive: 0xdc2626,
        emissiveIntensity: 0.85,
        roughness: 0.75,
        metalness: 0.15,
        flatShading: true,
        transparent: true,
        opacity: 1,
      });
      const coreMat = new THREE.MeshBasicMaterial({
        color: 0xfef08a,
        transparent: true,
        opacity: 0.82,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const rockCluster = new THREE.Group();
      const rockMesh = new THREE.Mesh(rockGeo, rockMat);
      const coreMesh = new THREE.Mesh(
        cachedGeo("vfx_s5_molten_core", () => new THREE.SphereGeometry(0.70, 12, 10)),
        coreMat
      );
      rockCluster.add(rockMesh, coreMesh);

      // meteorGroup.scale already applies scaleFactor (no double-scaling)
      const artSprite = makeSkillArtSprite("vfx_s5_classic_meteor", 3.6, 0.98, false);
      artSprite.renderOrder = 66;
      meteorGroup.add(rockCluster, artSprite);

      const sPos = new THREE.Vector3(targetPos.x - 4.8, 8.0, targetPos.z - 2.0);
      const ePos = new THREE.Vector3(targetPos.x, 0.9, targetPos.z);
      const backDir = new THREE.Vector3().subVectors(sPos, ePos).normalize();

      const tailPivot = new THREE.Group();
      if (UP_VEC) tailPivot.quaternion.setFromUnitVectors(UP_VEC, backDir);
      meteorGroup.add(tailPivot);

      const outVel = isEnhanced ? 4.6 : 3.8;
      const chunkScale = isEnhanced ? 1.22 : 1.0;
      const debris = [];
      for (let i = 0; i < debrisCount; i++) {
        const ang = (i / debrisCount) * Math.PI * 2 + (i % 2) * 0.25;
        const ox = Math.cos(ang);
        const oz = Math.sin(ang);
        const oy = 0.35 + (i % 3) * 0.24;
        const ch = new THREE.Mesh(debrisGeo, rockMat);
        ch.position.set(ePos.x + ox * 0.4, ePos.y + 0.3, ePos.z + oz * 0.4);
        ch.scale.setScalar(chunkScale);
        ch.userData._vx = ox * outVel;
        ch.userData._vy = 2.6 + oy * 3.5;
        ch.userData._vz = oz * outVel;
        ch.visible = false;
        debris.push(ch);
      }

      return {
        meteorGroup,
        rockCluster,
        rockMat,
        coreMat,
        artSprite,
        tailPivot,
        startPos: sPos,
        endPos: ePos,
        scaleFactor,
        debris,
        impacted: false,
        innerTailMat: null,
        outerTailMat: null,
      };
    }

    // Single meteor (enhanced is larger with stronger detonation impact, never multiple meteors)
    const m = createMeteorUnit(isEnhanced ? 1.30 : 1.0, isEnhanced ? 9 : 5);

    const groundCrater = makeCirclePlane("elem_circle", 0xea580c, Math.max(1.8, radius * (isEnhanced ? 0.80 : 0.58)), 0);
    groundCrater.position.set(targetPos.x, 0.10, targetPos.z);

    const shockColors = isEnhanced ? [0xf97316, 0xef4444, 0xfacc15, 0xfef08a] : [0xf97316, 0xef4444, 0xfacc15];
    const shocks = shockColors.map((c, idx) => {
      const sh = new THREE.Mesh(
        cachedGeo("vfx_ring_geo", () => new THREE.RingGeometry(0.75, 0.96, 32)),
        new THREE.MeshBasicMaterial({
          color: c,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      sh.rotation.x = -Math.PI * 0.5;
      sh.position.set(targetPos.x, 0.14 + idx * 0.06, targetPos.z);
      return sh;
    });

    const impactFlash = makeSkillArtSprite("vfx_s1_fireball", isEnhanced ? 4.8 : 3.5, 0, false);
    impactFlash.position.set(targetPos.x, 1.3, targetPos.z);
    impactFlash.renderOrder = 67;
    impactFlash.visible = false;

    let blastDome = null;
    let coreBurst = null;
    let impactFlare = null;
    if (isEnhanced) {
      blastDome = new THREE.Mesh(
        cachedGeo("vfx_s5_blast_dome", () => new THREE.SphereGeometry(1.0, 16, 12)),
        new THREE.MeshBasicMaterial({
          color: 0xf97316,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      blastDome.position.set(targetPos.x, 0.95, targetPos.z);
      blastDome.visible = false;
      blastDome.renderOrder = 66;

      coreBurst = new THREE.Mesh(
        cachedGeo("vfx_s5_core_burst", () => new THREE.SphereGeometry(0.65, 14, 10)),
        new THREE.MeshBasicMaterial({
          color: 0xfef08a,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      coreBurst.position.set(targetPos.x, 1.05, targetPos.z);
      coreBurst.visible = false;
      coreBurst.renderOrder = 68;

      impactFlare = makeFlareSprite(0xfef08a, 3.6, 0);
      impactFlare.position.set(targetPos.x, 1.35, targetPos.z);
      impactFlare.visible = false;
      impactFlare.renderOrder = 69;
    }

    let eruptionMat = null;
    let eruptionCol = null;
    let trailCd = 0;
    const fallSpan = 0.52;
    const fx = registerEffect(2.05, (p, dt) => {
      heroCircle.rotation.z += dt * 1.8;
      heroCircle.material.opacity = Math.max(0, 1 - p * 2.4) * 0.72;

      trailCd -= dt;
      const emitTrail = trailCd <= 0;
      if (emitTrail) trailCd = 0.055;

      if (m.innerTailMat) m.innerTailMat.uniforms.uTime.value = _elapsed * 1.5;
      if (m.outerTailMat) m.outerTailMat.uniforms.uTime.value = _elapsed * 1.2;

      m.meteorGroup.visible = true;
      const fallP = Math.min(1, p / fallSpan);
      if (fallP < 1) {
        const ease = Math.pow(fallP, 1.4);
        m.meteorGroup.position.lerpVectors(m.startPos, m.endPos, ease);
        const emergeScale = (fallP < 0.14 ? 0.3 + (fallP / 0.14) * 0.7 : 1.0 + (fallP - 0.14) * 0.14) * m.scaleFactor;
        m.meteorGroup.scale.setScalar(emergeScale);
        m.rockCluster.rotation.x += dt * 2.4;
        m.rockCluster.rotation.y += dt * 1.9;
        if (m.innerTailMat) m.innerTailMat.uniforms.uOpacity.value = 0.92;
        if (m.outerTailMat) m.outerTailMat.uniforms.uOpacity.value = 0.72;
        if (emitTrail) {
          spawnMicroSpark(m.meteorGroup.position.x, m.meteorGroup.position.y + 0.25, m.meteorGroup.position.z, 0xf97316, 2, 1.8, 0.34);
          spawnMicroSpark(m.meteorGroup.position.x, m.meteorGroup.position.y + 0.25, m.meteorGroup.position.z, 0xfef08a, 1, 1.6, 0.30);
        }
      } else {
        const impP = Math.min(1, (p - fallSpan) / Math.max(0.1, 1 - fallSpan));
        if (!m.impacted) {
          m.impacted = true;
          m.meteorGroup.position.copy(m.endPos);
          m.debris.forEach((d) => { d.visible = true; });
          if (window.Engine && window.Engine.addShake) {
            window.Engine.addShake(isEnhanced ? 0.22 : 0.12);
          }
          spawnMicroSpark(m.endPos.x, 1.0, m.endPos.z, 0xf97316, isEnhanced ? 10 : 7, 4.8, 0.56);
          spawnMicroSpark(m.endPos.x, 1.2, m.endPos.z, 0xef4444, isEnhanced ? 8 : 5, 4.5, 0.52);
          spawnMicroSpark(m.endPos.x, 1.4, m.endPos.z, 0xfef08a, isEnhanced ? 8 : 5, 4.9, 0.48);
        }
        const impFade = 1 - Math.pow(impP, 1.4);
        const easeImp = 1 - Math.pow(1 - impP, 2.2);
        m.rockCluster.scale.setScalar(Math.max(0.05, 1.0 - impP * 0.9));
        m.rockMat.opacity = impFade;
        m.coreMat.opacity = impFade * 0.82;
        m.artSprite.material.opacity = Math.max(0, 1 - impP * 2.1) * 0.98;
        if (m.innerTailMat) m.innerTailMat.uniforms.uOpacity.value = Math.max(0, 1 - impP * 2.8) * 0.92;
        if (m.outerTailMat) m.outerTailMat.uniforms.uOpacity.value = Math.max(0, 1 - impP * 2.8) * 0.72;
        m.debris.forEach((ch) => {
          ch.position.x += ch.userData._vx * dt;
          ch.position.y = Math.max(0.12, ch.position.y + ch.userData._vy * dt);
          ch.position.z += ch.userData._vz * dt;
          ch.userData._vy -= 9.5 * dt;
          ch.rotation.x += dt * 5.0;
          ch.rotation.y += dt * 4.2;
        });

        const groundFade = 1 - Math.pow(impP, 1.35);
        impactFlash.visible = impP < 0.72;
        const flashScale = (isEnhanced ? 4.8 : 3.5) * (0.65 + impP * 0.65);
        impactFlash.scale.set(flashScale, flashScale, 1);
        impactFlash.material.opacity = Math.max(0, 1 - impP / 0.72) * 0.88;

        if (blastDome) {
          blastDome.visible = impP < 0.78;
          blastDome.scale.setScalar(0.45 + easeImp * 2.40);
          blastDome.material.opacity = Math.max(0, 1 - impP / 0.78) * 0.58;
        }
        if (coreBurst) {
          coreBurst.visible = impP < 0.45;
          coreBurst.scale.setScalar(0.55 + (impP / 0.45) * 1.75);
          coreBurst.material.opacity = Math.max(0, 1 - impP / 0.45) * 0.88;
        }
        if (impactFlare) {
          impactFlare.visible = impP < 0.58;
          const fFade = Math.max(0, 1 - impP / 0.58);
          const flSc = (1.6 + easeImp * 2.8) * 1.32;
          impactFlare.scale.set(flSc, flSc, 1);
          impactFlare.material.opacity = fFade * 0.96;
        }
        if (eruptionCol && eruptionMat) {
          eruptionMat.uniforms.uTime.value = _elapsed * 2.1;
          const eRise = Math.min(1, impP * 4.5);
          const eFade = impP < 0.28 ? eRise : Math.max(0, 1 - (impP - 0.28) / 0.72);
          const eH = 0.25 + eRise * 1.10;
          eruptionCol.visible = eFade > 0.01;
          eruptionCol.scale.set(0.75 + easeImp * 0.75, eH, 0.75 + easeImp * 0.75);
          eruptionCol.position.set(targetPos.x, 2.1 * eH, targetPos.z);
          eruptionMat.uniforms.uOpacity.value = eFade * 0.90;
        }

        groundCrater.rotation.z -= dt * 0.8;
        groundCrater.material.opacity = groundFade * 0.85;
        const gcR = (0.75 + Math.min(1, impP * 2.2) * 0.45) * Math.max(1.8, radius * (isEnhanced ? 0.80 : 0.58));
        groundCrater.scale.set(gcR, gcR, 1);

        const rMult = isEnhanced ? 1.24 : 1.0;
        shocks.forEach((sh, idx) => {
          const sp = Math.max(0, impP - idx * 0.08) / (1 - idx * 0.08);
          const s = 0.5 + sp * (radius * (0.68 + idx * 0.16) * rMult);
          sh.scale.set(s, s, 1);
          sh.material.opacity = impP > idx * 0.08 ? (1 - sp) * 0.88 : 0;
        });
      }
    });
    if (!fx) {
      disposeGroupMaterials(heroCircle);
      disposeGroupMaterials(groundCrater);
      disposeGroupMaterials(impactFlash);
      shocks.forEach((sh) => disposeGroupMaterials(sh));
      disposeGroupMaterials(m.meteorGroup);
      if (blastDome) disposeGroupMaterials(blastDome);
      if (coreBurst) disposeGroupMaterials(coreBurst);
      if (impactFlare) disposeGroupMaterials(impactFlare);
      m.rockMat.dispose();
      m.coreMat.dispose();
      return;
    }

    m.innerTailMat = acquirePlasmaMat(0xfef08a, 0xffffff, fx);
    m.outerTailMat = acquirePlasmaMat(0xea580c, 0xfef08a, fx);
    const innerTail = new THREE.Mesh(
      cachedGeo("vfx_s5_classic_inner_tail", () => new THREE.ConeGeometry(0.72, 4.4, 14, 1, true)),
      m.innerTailMat
    );
    innerTail.position.y = 2.55;
    const outerTail = new THREE.Mesh(
      cachedGeo("vfx_s5_classic_outer_tail", () => new THREE.ConeGeometry(1.06, 5.6, 14, 1, true)),
      m.outerTailMat
    );
    outerTail.position.y = 3.1;
    m.tailPivot.add(outerTail, innerTail);
    fx.root.add(m.meteorGroup);
    m.debris.forEach((d) => fx.root.add(d));

    fx.root.add(heroCircle, groundCrater, impactFlash);
    shocks.forEach((sh) => fx.root.add(sh));
    if (isEnhanced) {
      eruptionMat = acquirePlasmaMat(0xef4444, 0xfef08a, fx);
      eruptionCol = new THREE.Mesh(
        cachedGeo("vfx_s5_eruption_col", () => new THREE.CylinderGeometry(0.55, 1.35, 4.2, 14, 1, true)),
        eruptionMat
      );
      eruptionCol.position.set(targetPos.x, 0, targetPos.z);
      eruptionCol.visible = false;
      eruptionCol.renderOrder = 65;
      fx.root.add(blastDome, coreBurst, impactFlare, eruptionCol);
    }
  }

  // ---------------------------------------------------------------------------
  // Stage 6: 성좌의 심판 (Fantasy Celestial Starlight Cross - Enhanced: Single Larger Cross + Starburst Impact)
  // ---------------------------------------------------------------------------
  function buildStarCrossShape(outerR, innerR) {
    const shape = new THREE.Shape();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const r = i % 2 === 0 ? outerR : innerR;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      if (i === 0) shape.moveTo(x, y);
      else shape.lineTo(x, y);
    }
    shape.closePath();
    return shape;
  }

  function playStage6(heroPos, targetPos, radius, isEnhanced = false) {
    const crossScale = isEnhanced ? 1.22 : 1.0;
    const groundMult = isEnhanced ? 1.28 : 1.0;

    // Compact celestial seals anchoring caster, sky portal, and impact zone
    const heroCircle = makeCirclePlane("holy_cross_seal", 0xfacc15, 0.45, 0.48);
    heroCircle.position.set(heroPos.x, 0.08, heroPos.z);

    const skySeal = makeCirclePlane("holy_cross_seal", 0xfef08a, 0.90 * crossScale, 0.56);
    skySeal.position.set(targetPos.x, 7.2, targetPos.z);

    const groundSeal = makeCirclePlane("holy_cross_seal", 0xfacc15, 1.05 * groundMult, 0);
    groundSeal.position.set(targetPos.x, 0.11, targetPos.z);

    // Pure additive luminous materials (no heavy opaque metallic blocks)
    const bladeGoldMat = new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0.58,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const bladeCoreMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const haloRingMat = new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const haloRing2Mat = new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.64,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const groundOuterMat = new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0.82,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const groundInnerMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    function buildHolyCrossGroup(scaleFactor) {
      const g = new THREE.Group();
      const bladeGeo = cachedGeo("vfx_s6_star_blade", () => new THREE.OctahedronGeometry(1, 0));

      // Luminous tapered starlight energy blades (soft glowing cross silhouette)
      const vBladeGold = new THREE.Mesh(bladeGeo, bladeGoldMat);
      vBladeGold.scale.set(0.44, 2.55, 0.28);
      const hBladeGold = new THREE.Mesh(bladeGeo, bladeGoldMat);
      hBladeGold.position.y = 0.72;
      hBladeGold.scale.set(1.75, 0.38, 0.28);

      const vBladeCore = new THREE.Mesh(bladeGeo, bladeCoreMat);
      vBladeCore.scale.set(0.20, 2.25, 0.16);
      const hBladeCore = new THREE.Mesh(bladeGeo, bladeCoreMat);
      hBladeCore.position.y = 0.72;
      hBladeCore.scale.set(1.48, 0.18, 0.16);

      // Dual counter-rotating celestial astrolabe rings behind the center prism
      const haloRing = new THREE.Mesh(
        cachedGeo("vfx_s6_halo_ring_v2", () => new THREE.TorusGeometry(1.18, 0.06, 8, 32)),
        haloRingMat
      );
      haloRing.position.set(0, 0.72, -0.18);

      const haloRing2 = new THREE.Mesh(
        cachedGeo("vfx_s6_halo_ring2", () => new THREE.TorusGeometry(1.48, 0.045, 8, 32)),
        haloRing2Mat
      );
      haloRing2.position.set(0, 0.72, -0.24);
      haloRing2.rotation.x = 0.35;

      // Stylized fantasy celestial cross art sprite (visual hero, linear scale via g.scale)
      const crossArt = makeSkillArtSprite("vfx_s6_holy_cross", 4.6, 0.98, false);
      crossArt.position.y = 0.18;
      crossArt.renderOrder = 68;

      // Radiant starlight flare at prism intersection
      const centerFlare = makeFlareSprite(0xfef08a, 2.1, 0.92);
      centerFlare.position.y = 0.72;
      centerFlare.renderOrder = 69;

      // Orbiting constellation star orbs
      const orbCount = isEnhanced ? 6 : 4;
      const starOrbs = [];
      for (let i = 0; i < orbCount; i++) {
        const orb = makeOrb(i % 2 === 0 ? 0xfef08a : 0x7dd3fc, isEnhanced ? 0.17 : 0.14);
        orb.renderOrder = 69;
        g.add(orb);
        starOrbs.push({ mesh: orb, angle: (i / orbCount) * Math.PI * 2, r: 1.55 + (i % 2) * 0.25, yOff: 0.72 + (i % 2 === 0 ? 0.22 : -0.22) });
      }

      g.add(haloRing2, haloRing, vBladeGold, hBladeGold, vBladeCore, hBladeCore, crossArt, centerFlare);
      g.scale.setScalar(scaleFactor);
      return { group: g, flare: centerFlare, art: crossArt, haloRing, haloRing2, starOrbs };
    }

    // Single Celestial Cross (enhanced is larger with starburst impact, never multiple crosses)
    const mainCross = buildHolyCrossGroup(crossScale);
    mainCross.group.position.set(targetPos.x, 6.2, targetPos.z);

    // Ethereal flat 4-pointed tapered star-cross rune etched on the ground at touchdown
    const groundCrossGroup = new THREE.Group();
    groundCrossGroup.position.set(targetPos.x, 0.14, targetPos.z);
    const outerStarMesh = new THREE.Mesh(
      cachedGeo("vfx_s6_ground_star_outer", () => {
        const geo = new THREE.ShapeGeometry(buildStarCrossShape(2.35, 0.28));
        geo.rotateX(-Math.PI * 0.5);
        return geo;
      }),
      groundOuterMat
    );
    const innerStarMesh = new THREE.Mesh(
      cachedGeo("vfx_s6_ground_star_inner", () => {
        const geo = new THREE.ShapeGeometry(buildStarCrossShape(1.95, 0.14));
        geo.rotateX(-Math.PI * 0.5);
        return geo;
      }),
      groundInnerMat
    );
    innerStarMesh.position.y = 0.02;
    groundCrossGroup.add(outerStarMesh, innerStarMesh);
    groundCrossGroup.visible = false;

    const ringGeo = cachedGeo("vfx_ring_geo", () => new THREE.RingGeometry(0.75, 0.96, 32));
    const ringA = new THREE.Mesh(
      ringGeo,
      new THREE.MeshBasicMaterial({ color: 0xfef08a, side: THREE.DoubleSide, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    ringA.rotation.x = -Math.PI * 0.5;
    ringA.position.set(targetPos.x, 0.18, targetPos.z);

    let ringB = null;
    let impactFlare = null;
    if (isEnhanced) {
      ringB = new THREE.Mesh(
        ringGeo,
        new THREE.MeshBasicMaterial({ color: 0x7dd3fc, side: THREE.DoubleSide, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })
      );
      ringB.rotation.x = -Math.PI * 0.5;
      ringB.position.set(targetPos.x, 0.22, targetPos.z);

      impactFlare = makeFlareSprite(0xfef08a, 3.0, 0);
      impactFlare.position.set(targetPos.x, 1.15, targetPos.z);
      impactFlare.visible = false;
      impactFlare.renderOrder = 70;
    }

    let beamMat = null;
    let lightBeam = null;
    let planted = false;
    const fx = registerEffect(1.65, (p, dt) => {
      heroCircle.rotation.z += dt * 1.6;
      heroCircle.material.opacity = Math.max(0, 1 - p * 2.5) * 0.48;

      const sealFade = p < 0.72 ? Math.min(1, p * 4.5) : Math.max(0, (1 - p) / 0.28);
      skySeal.rotation.z += dt * 1.1;
      skySeal.material.opacity = sealFade * 0.56;

      const descP = Math.min(1, p / 0.34);
      const easeDesc = 1 - Math.pow(1 - descP, 2.2);
      mainCross.group.position.y = 6.2 - easeDesc * 3.85;
      mainCross.group.rotation.y = Math.sin(p * 3.0) * 0.08;
      mainCross.haloRing.rotation.z += dt * 1.8;
      mainCross.haloRing2.rotation.z -= dt * 1.3;
      mainCross.haloRing2.rotation.y += dt * 0.9;

      const shinePulse = 0.85 + Math.sin(_elapsed * 14.0) * 0.18;
      const crossFade = p < 0.72 ? Math.min(1, p * 5.0) : Math.max(0, (1 - p) / 0.28);
      bladeGoldMat.opacity = crossFade * Math.min(0.85, 0.58 * shinePulse);
      bladeCoreMat.opacity = crossFade * Math.min(1, 0.85 * shinePulse);
      haloRingMat.opacity = crossFade * Math.min(1, 0.72 * shinePulse);
      haloRing2Mat.opacity = crossFade * Math.min(1, 0.64 * shinePulse);
      groundOuterMat.opacity = crossFade * 0.82;
      groundInnerMat.opacity = crossFade * 0.92;

      if (beamMat) {
        beamMat.uniforms.uTime.value = _elapsed * 1.4;
        beamMat.uniforms.uOpacity.value = crossFade * Math.min(0.55, 0.38 * shinePulse);
      }

      for (let i = 0; i < mainCross.starOrbs.length; i++) {
        const so = mainCross.starOrbs[i];
        const a = so.angle + p * Math.PI * 3.6;
        so.mesh.position.set(
          Math.cos(a) * so.r,
          so.yOff + Math.sin(a * 2.0 + i) * 0.18,
          Math.sin(a) * so.r * 0.45
        );
        so.mesh.material.opacity = crossFade * 0.92;
      }

      const fSize = 2.1 * (0.94 + Math.sin(_elapsed * 16.0) * 0.14);
      mainCross.flare.scale.set(fSize * 1.32, fSize * 1.32, 1);
      mainCross.flare.material.opacity = crossFade * 0.92;
      if (mainCross.art) mainCross.art.material.opacity = crossFade * 0.98;

      if (descP >= 0.88 && !planted) {
        planted = true;
        groundCrossGroup.visible = true;
        if (impactFlare) impactFlare.visible = true;
        if (window.Engine && window.Engine.addShake) {
          window.Engine.addShake(isEnhanced ? 0.15 : 0.10);
        }
        spawnMicroSpark(targetPos.x, 1.0, targetPos.z, 0xfacc15, isEnhanced ? 9 : 6, 4.0, 0.56);
        spawnMicroSpark(targetPos.x, 1.5, targetPos.z, 0xfef08a, isEnhanced ? 8 : 5, 3.4, 0.54);
        spawnMicroSpark(targetPos.x, 1.8, targetPos.z, 0x7dd3fc, isEnhanced ? 7 : 4, 3.6, 0.52);
      }

      if (planted) {
        const gp = Math.max(0, Math.min(1, (p - 0.30) / 0.70));
        const gFade = 1 - Math.pow(gp, 1.5);
        const gEase = 1 - Math.pow(1 - gp, 2.2);
        groundSeal.rotation.z -= dt * 1.1;
        groundSeal.material.opacity = gFade * 0.82;
        groundCrossGroup.scale.setScalar((0.82 + gEase * 0.28) * groundMult);
        groundCrossGroup.rotation.y += dt * 0.18;
        const rSc = (0.55 + gEase * Math.max(1.35, radius * 0.34)) * groundMult;
        ringA.scale.set(rSc, rSc, 1);
        ringA.material.opacity = gFade * 0.68;

        if (ringB) {
          const bp = Math.max(0, gp - 0.10) / 0.90;
          const bEase = 1 - Math.pow(1 - bp, 2.0);
          const bFade = gp < 0.10 ? 0 : Math.max(0, 1 - Math.pow(bp, 1.5));
          const rBSc = (0.45 + bEase * Math.max(1.85, radius * 0.44)) * groundMult;
          ringB.scale.set(rBSc, rBSc, 1);
          ringB.material.opacity = bFade * 0.74;
        }
        if (impactFlare) {
          const fFade = Math.max(0, 1 - gp / 0.52);
          const impFSc = (1.6 + gEase * 2.8) * 1.32;
          impactFlare.scale.set(impFSc, impFSc, 1);
          impactFlare.material.opacity = fFade * 0.95;
          impactFlare.visible = fFade > 0.01;
        }
      } else {
        groundSeal.material.opacity = 0;
      }
    });
    if (!fx) {
      disposeGroupMaterials(heroCircle);
      disposeGroupMaterials(skySeal);
      disposeGroupMaterials(groundSeal);
      disposeGroupMaterials(groundCrossGroup);
      disposeGroupMaterials(mainCross.group);
      disposeGroupMaterials(ringA);
      if (ringB) disposeGroupMaterials(ringB);
      if (impactFlare) disposeGroupMaterials(impactFlare);
      bladeGoldMat.dispose();
      bladeCoreMat.dispose();
      haloRingMat.dispose();
      haloRing2Mat.dispose();
      groundOuterMat.dispose();
      groundInnerMat.dispose();
      return;
    }

    // Flowing celestial plasma light pillar acquired strictly after !fx guard
    beamMat = acquirePlasmaMat(0xfacc15, 0xe0f2fe, fx);
    lightBeam = new THREE.Mesh(
      cachedGeo("vfx_s6_light_beam_v2", () => new THREE.CylinderGeometry(0.82, 1.42, 7.6, 16, 1, true)),
      beamMat
    );
    lightBeam.position.set(targetPos.x, 3.8, targetPos.z);

    fx.root.add(heroCircle, skySeal, lightBeam, groundSeal, groundCrossGroup, mainCross.group, ringA);
    if (ringB) fx.root.add(ringB);
    if (impactFlare) fx.root.add(impactFlare);
  }

  // ---------------------------------------------------------------------------
  // Stage 7: 은하의 소용돌이 (Galaxy Vortex - Cosmic Swirl & Orbiting Star Orbs)
  // ---------------------------------------------------------------------------
  function playStage7(heroPos, targetPos, radius, isEnhanced = false) {
    const heroCircle = makeCirclePlane("arcane_circle", 0xc084fc, isEnhanced ? 2.6 : 2.2, 0.9);
    heroCircle.position.set(heroPos.x, 0.08, heroPos.z);

    const groundArcane = makeCirclePlane("arcane_circle", 0x38bdf8, Math.max(2.6, radius * (isEnhanced ? 1.05 : 0.88)), 0.85);
    groundArcane.position.set(targetPos.x, 0.11, targetPos.z);

    const ringGeo = cachedGeo("vfx_s7_orbit_ring", () => new THREE.TorusGeometry(2.1, 0.055, 8, 40));
    const ringMatA = new THREE.MeshBasicMaterial({ color: 0xc084fc, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
    const ringMatB = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
    const orbitRingA = new THREE.Mesh(ringGeo, ringMatA);
    orbitRingA.position.set(targetPos.x, 2.0, targetPos.z);
    orbitRingA.rotation.set(Math.PI * 0.35, 0.25, 0);
    const orbitRingB = new THREE.Mesh(ringGeo, ringMatB);
    orbitRingB.position.set(targetPos.x, 2.0, targetPos.z);
    orbitRingB.rotation.set(-Math.PI * 0.35, -0.25, 0);

    const ringMatC = isEnhanced
      ? new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false })
      : null;
    const orbitRingC = isEnhanced
      ? new THREE.Mesh(cachedGeo("vfx_s7_orbit_ring_gold", () => new THREE.TorusGeometry(2.5, 0.06, 8, 44)), ringMatC)
      : null;
    if (orbitRingC) {
      orbitRingC.position.set(targetPos.x, 2.0, targetPos.z);
      orbitRingC.rotation.set(Math.PI * 0.5, 0, 0);
    }

    const orbColors = isEnhanced
      ? [0xc084fc, 0x38bdf8, 0xfef08a, 0xe879f9, 0x67e8f9, 0xa855f7, 0xfacc15, 0x7dd3fc, 0xf472b6, 0x34d399]
      : [0xc084fc, 0x38bdf8, 0xfef08a, 0xe879f9, 0x67e8f9, 0xa855f7];
    const starOrbs = orbColors.map((col, idx) => {
      const orb = makeOrb(col, isEnhanced ? 0.30 : 0.26);
      const ang = (idx / orbColors.length) * Math.PI * 2;
      orb.userData._ang = ang;
      return orb;
    });

    const waveRing2 = isEnhanced
      ? new THREE.Mesh(
          cachedGeo("vfx_ring_geo", () => new THREE.RingGeometry(0.75, 0.96, 32)),
          new THREE.MeshBasicMaterial({
            color: 0xfacc15,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        )
      : null;
    if (waveRing2) {
      waveRing2.rotation.x = -Math.PI * 0.5;
      waveRing2.position.set(targetPos.x, 0.22, targetPos.z);
    }

    let waveTriggered = false;
    const fx = registerEffect(1.85, (p, dt) => {
      vortexMat.uniforms.uTime.value = _elapsed;
      heroCircle.rotation.z += dt * 1.8;
      heroCircle.material.opacity = Math.max(0, 1 - p * 2.1) * 0.88;

      const fade = p < 0.72 ? Math.min(1, p * 4.0) : Math.max(0, (1 - p) / 0.28);
      vortexMat.uniforms.uOpacity.value = fade * 0.92;
      groundArcane.rotation.z -= dt * 1.8;
      groundArcane.material.opacity = fade * 0.85;

      orbitRingA.rotation.z += dt * 2.2;
      orbitRingA.rotation.y += dt * 1.1;
      orbitRingB.rotation.z -= dt * 2.0;
      orbitRingB.rotation.x += dt * 1.0;
      ringMatA.opacity = fade * 0.85;
      ringMatB.opacity = fade * 0.85;
      if (orbitRingC && ringMatC) {
        orbitRingC.rotation.z += dt * 2.8;
        orbitRingC.rotation.x += dt * 0.8;
        ringMatC.opacity = fade * 0.88;
      }

      const orbitR = (isEnhanced ? 2.3 : 1.9) * (1 - p * 0.35);
      starOrbs.forEach((orb, idx) => {
        const a = orb.userData._ang + p * Math.PI * 4.5;
        orb.position.set(
          targetPos.x + Math.cos(a) * orbitR,
          1.4 + Math.sin(a * 2 + idx) * 0.65,
          targetPos.z + Math.sin(a) * orbitR
        );
        orb.material.opacity = fade * 0.95;
      });

      if (p >= 0.45 && !waveTriggered) {
        waveTriggered = true;
        spawnMicroSpark(targetPos.x, 1.4, targetPos.z, 0xc084fc, isEnhanced ? 8 : 6, 4.2, 0.55);
        spawnMicroSpark(targetPos.x, 1.5, targetPos.z, 0x38bdf8, isEnhanced ? 7 : 5, 3.8, 0.50);
      }
      const wp = Math.max(0, Math.min(1, (p - 0.40) / 0.60));
      const wScale = 0.6 + wp * Math.max(2.6, radius * (isEnhanced ? 1.05 : 0.85));
      waveRing.scale.set(wScale, wScale, 1);
      waveRing.material.opacity = p > 0.40 ? (1 - wp) * 0.92 : 0;
      if (waveRing2) {
        const w2Scale = 0.4 + wp * Math.max(3.2, radius * 1.25);
        waveRing2.scale.set(w2Scale, w2Scale, 1);
        waveRing2.material.opacity = p > 0.40 ? (1 - wp) * 0.85 : 0;
      }
    });
    if (!fx) return;

    const vortexMat = acquireVortexMat(0x6d28d9, 0x38bdf8, fx);
    const vortexDisk = new THREE.Mesh(
      cachedGeo("vfx_s7_galaxy", () => new THREE.CircleGeometry(isEnhanced ? 3.3 : 2.8, 32)),
      vortexMat
    );
    vortexDisk.rotation.x = -Math.PI * 0.5;
    vortexDisk.position.set(targetPos.x, 0.14, targetPos.z);

    const waveRing = new THREE.Mesh(
      cachedGeo("vfx_ring_geo", () => new THREE.RingGeometry(0.75, 0.96, 32)),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    waveRing.rotation.x = -Math.PI * 0.5;
    waveRing.position.set(targetPos.x, 0.16, targetPos.z);

    fx.root.add(heroCircle, vortexDisk, groundArcane, orbitRingA, orbitRingB, waveRing);
    if (orbitRingC) fx.root.add(orbitRingC);
    if (waveRing2) fx.root.add(waveRing2);
    starOrbs.forEach((o) => fx.root.add(o));
  }

  // ---------------------------------------------------------------------------
  // Stage 8: 창세 연성술 (Grand Ultimate Genesis Alchemy - Stars, Rainbows & NB3 Star Crest)
  // ---------------------------------------------------------------------------
  function playStage8(heroPos, targetPos, radius, isEnhanced = false) {
    // Cap concurrent Stage 8 effects at 3 so rapid casts never pile up
    const Engine = window.Engine;
    let s8Count = 0;
    for (let i = 0; i < activeEffects.length; i++) {
      if (activeEffects[i].tag === "stage8") s8Count++;
    }
    while (s8Count >= 3) {
      const oldestIdx = activeEffects.findIndex((e) => e.tag === "stage8");
      if (oldestIdx < 0) break;
      const oldest = activeEffects.splice(oldestIdx, 1)[0];
      if (Engine && Engine.vfxGroup && oldest.root) Engine.vfxGroup.remove(oldest.root);
      releaseEffectResources(oldest);
      s8Count--;
    }

    const rainbowColors = [0xff3b5c, 0xff8c24, 0xffd93d, 0x22c55e, 0x0ea5e9, 0x6366f1, 0xd946ef];
    const baseRotY = (Math.random() - 0.5) * 0.9;

    // 1. Grand Prismatic Ground Seal (NormalBlending -> vivid 7-color rainbow & stars)
    const groundSeal = makeCirclePlane("rainbow_star_seal", 0xffffff, isEnhanced ? 3.8 : 3.2, 0.90, false);
    groundSeal.position.set(targetPos.x, 0.11, targetPos.z);

    // 2. Elevated Sky Genesis Star Crest + Twin Rotating Golden Astrolabe Rings
    const skyCrestSize = isEnhanced ? 5.6 : 4.6;
    const skyStarCrest = makeSkillArtSprite("vfx_s8_genesis_star", skyCrestSize, 0, false);
    skyStarCrest.position.set(targetPos.x, 3.6, targetPos.z);
    skyStarCrest.renderOrder = 69;

    const skyCrestFlare = isEnhanced ? makeFlareSprite(0xfffbeb, 6.2, 0.78) : null;
    if (skyCrestFlare) {
      skyCrestFlare.position.set(targetPos.x, 3.6, targetPos.z);
      skyCrestFlare.renderOrder = 67;
    }

    const astroMatA = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0,
      blending: THREE.NormalBlending,
      depthWrite: false,
    });
    const astroMatB = new THREE.MeshBasicMaterial({
      color: 0xd946ef,
      transparent: true,
      opacity: 0,
      blending: THREE.NormalBlending,
      depthWrite: false,
    });
    const astroRingA = new THREE.Mesh(
      cachedGeo("vfx_s8_astro_a", () => new THREE.TorusGeometry(2.6, 0.075, 10, 48)),
      astroMatA
    );
    astroRingA.position.set(targetPos.x, 3.3, targetPos.z);
    astroRingA.rotation.set(Math.PI * 0.34, 0.25, 0);
    const astroRingB = new THREE.Mesh(
      cachedGeo("vfx_s8_astro_b", () => new THREE.TorusGeometry(3.1, 0.065, 10, 48)),
      astroMatB
    );
    astroRingB.position.set(targetPos.x, 3.3, targetPos.z);
    astroRingB.rotation.set(-Math.PI * 0.32, -0.35, 0.2);

    // 3. Towering 7-Color Rainbow Prism Arches (NormalBlending -> crisp vivid bands)
    function buildRainbowArc(rotY, tiltX, baseR) {
      const archGroup = new THREE.Group();
      archGroup.position.set(targetPos.x, 0.12, targetPos.z);
      archGroup.rotation.set(tiltX, rotY, 0);
      const bands = rainbowColors.map((col, idx) => {
        const r = baseR + idx * 0.18;
        const mat = new THREE.MeshBasicMaterial({
          color: col,
          transparent: true,
          opacity: 0.90,
          blending: THREE.NormalBlending,
          depthWrite: false,
        });
        const mesh = new THREE.Mesh(
          cachedGeo(`vfx_s8_grand_rb_${baseR}_${idx}`, () => new THREE.TorusGeometry(r, 0.075, 8, 42, Math.PI)),
          mat
        );
        archGroup.add(mesh);
        return { mesh, mat };
      });
      return { archGroup, bands };
    }

    const arch1 = buildRainbowArc(baseRotY, 0, isEnhanced ? 2.6 : 2.3);
    const arch2 = buildRainbowArc(baseRotY + Math.PI * 0.5, (28 * Math.PI) / 180, isEnhanced ? 2.45 : 2.15);
    const enhancedHalo = isEnhanced
      ? new THREE.Mesh(
          cachedGeo("vfx_s8_enh_halo", () => new THREE.TorusGeometry(3.6, 0.085, 8, 48)),
          new THREE.MeshBasicMaterial({
            color: 0xfde047,
            transparent: true,
            opacity: 0,
            blending: THREE.NormalBlending,
            depthWrite: false,
          })
        )
      : null;
    if (enhancedHalo) {
      enhancedHalo.rotation.x = Math.PI * 0.5;
      enhancedHalo.position.set(targetPos.x, 2.5, targetPos.z);
    }

    // 4. Grand Starfall Shower (Normal: 5 Shooting Stars / Enhanced: 1 Thick Glowing Rainbow Star)
    const starfallCount = isEnhanced ? 1 : 5;
    const fallStarGeo = isEnhanced
      ? getStarGeometry(0.95, 0.48, 0.34)
      : getStarGeometry(0.46, 0.21, 0.10);
    const streakSpecs = isEnhanced
      ? [
          { col: 0xff3b5c, ox: -0.48, len: 4.3, rTop: 0.036, rBot: 0.15 },
          { col: 0xff8c24, ox: -0.32, len: 4.6, rTop: 0.040, rBot: 0.17 },
          { col: 0xffd93d, ox: -0.16, len: 4.9, rTop: 0.044, rBot: 0.19 },
          { col: 0x22c55e, ox: 0.0, len: 5.2, rTop: 0.052, rBot: 0.22 },
          { col: 0x0ea5e9, ox: 0.16, len: 4.9, rTop: 0.044, rBot: 0.19 },
          { col: 0x6366f1, ox: 0.32, len: 4.6, rTop: 0.040, rBot: 0.17 },
          { col: 0xd946ef, ox: 0.48, len: 4.3, rTop: 0.036, rBot: 0.15 },
        ]
      : [
          { col: 0xff4d6d, ox: -0.16, len: 3.1, rTop: 0.018, rBot: 0.085 },
          { col: 0xffe047, ox: 0.0, len: 3.8, rTop: 0.022, rBot: 0.105 },
          { col: 0x38bdf8, ox: 0.16, len: 2.9, rTop: 0.018, rBot: 0.085 },
        ];
    const starfall = Array.from({ length: starfallCount }, (_, idx) => {
      const ang = (idx / starfallCount) * Math.PI * 2 + baseRotY;
      const spread = isEnhanced || idx === 0 ? 0.0 : 1.45;
      const ePos = new THREE.Vector3(targetPos.x + Math.cos(ang) * spread, isEnhanced ? 1.15 : 0.85, targetPos.z + Math.sin(ang) * spread);
      const sPos = new THREE.Vector3(ePos.x - 3.4, 7.6 + (idx % 2) * 0.9, ePos.z - 1.6);
      const backDir = new THREE.Vector3().subVectors(sPos, ePos).normalize();

      const sg = new THREE.Group();
      const sMat = new THREE.MeshBasicMaterial({
        color: isEnhanced ? 0xfffbeb : idx % 2 === 0 ? 0xffe047 : rainbowColors[idx % rainbowColors.length],
        transparent: true,
        opacity: 1.0,
        blending: THREE.NormalBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const starMesh = new THREE.Mesh(fallStarGeo, sMat);
      sg.add(starMesh);

      let outerStarShell = null;
      let outerStarMat = null;
      let innerFlare = null;
      let outerFlare = null;
      let auraRing = null;
      let auraRingMat = null;
      let auraSphere = null;
      let auraSphereMat = null;

      if (isEnhanced) {
        outerStarMat = new THREE.MeshBasicMaterial({
          color: 0xd946ef,
          transparent: true,
          opacity: 0.88,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        });
        outerStarShell = new THREE.Mesh(fallStarGeo, outerStarMat);
        outerStarShell.scale.setScalar(1.25);
        starMesh.add(outerStarShell);

        innerFlare = makeFlareSprite(0xfffbeb, 3.2, 0.95);
        innerFlare.renderOrder = 70;
        outerFlare = makeFlareSprite(0xd946ef, 4.4, 0.68);
        outerFlare.renderOrder = 68;
        sg.add(outerFlare, innerFlare);

        auraRingMat = new THREE.MeshBasicMaterial({
          color: 0xfde047,
          transparent: true,
          opacity: 0.80,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        });
        auraRing = new THREE.Mesh(
          cachedGeo("vfx_s8_single_star_aura_ring", () => new THREE.TorusGeometry(1.38, 0.085, 8, 36)),
          auraRingMat
        );
        sg.add(auraRing);

        auraSphereMat = new THREE.MeshBasicMaterial({
          color: 0x38bdf8,
          transparent: true,
          opacity: 0.28,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        auraSphere = new THREE.Mesh(
          cachedGeo("vfx_s8_single_star_aura_sphere", () => new THREE.SphereGeometry(1.28, 16, 12)),
          auraSphereMat
        );
        sg.add(auraSphere);
      }

      const sPivot = new THREE.Group();
      if (UP_VEC) sPivot.quaternion.setFromUnitVectors(UP_VEC, backDir);
      const rMats = streakSpecs.map((ss, si) => {
        const rm = new THREE.MeshBasicMaterial({
          color: ss.col,
          transparent: true,
          opacity: 0.90,
          blending: isEnhanced ? THREE.AdditiveBlending : THREE.NormalBlending,
          depthWrite: false,
        });
        const cylGeoKey = isEnhanced ? `vfx_s8_enh_streak_${si}` : `vfx_s8_grand_streak_${si}`;
        const cyl = new THREE.Mesh(
          cachedGeo(cylGeoKey, () => new THREE.CylinderGeometry(ss.rTop, ss.rBot, ss.len, 7, 1, true)),
          rm
        );
        cyl.position.set(ss.ox, ss.len * 0.5 + (isEnhanced ? 0.35 : 0.2), 0);
        sPivot.add(cyl);
        return rm;
      });
      sg.add(sPivot);
      sg.position.copy(sPos);
      sg.visible = false;

      return {
        group: sg,
        starMesh,
        sMat,
        outerStarMat,
        innerFlare,
        outerFlare,
        auraRing,
        auraRingMat,
        auraSphere,
        auraSphereMat,
        rMats,
        sPos,
        ePos,
        delay: idx * 0.055,
        hit: false,
      };
    });

    // 5. Grand Genesis Starburst Fountain (Normal: 14 Spinning 3D Stars / Enhanced: 0 - Single Star Only)
    const burstGeo = getStarGeometry(0.34, 0.15, 0.08);
    const burstCount = isEnhanced ? 0 : 14;
    const burstStars = Array.from({ length: burstCount }, (_, idx) => {
      const col = idx % 2 === 0 ? 0xffe047 : rainbowColors[idx % rainbowColors.length];
      const mat = new THREE.MeshBasicMaterial({
        color: col,
        transparent: true,
        opacity: 0,
        blending: THREE.NormalBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(burstGeo, mat);
      mesh.visible = false;
      const ang = (idx / burstCount) * Math.PI * 2 + baseRotY;
      const horizDist = 2.35 + (idx % 3) * 0.35;
      const peakY = 2.4 + (idx % 4) * 0.42;
      return { mesh, mat, ang, horizDist, peakY };
    });

    // 6. Three Crisp Expanding Shockwave Rings (NormalBlending -> vivid colors)
    const ringColors = [0xfacc15, 0xd946ef, 0x38bdf8];
    const shockRings = ringColors.map((col, idx) => {
      const rm = new THREE.MeshBasicMaterial({
        color: col,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0,
        blending: THREE.NormalBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(
        cachedGeo("vfx_s8_impact_ring", () => new THREE.RingGeometry(0.75, 0.92, 36)),
        rm
      );
      mesh.rotation.x = -Math.PI * 0.5;
      mesh.position.set(targetPos.x, 0.15 + idx * 0.05, targetPos.z);
      return { mesh, mat: rm };
    });

    let burstTriggered = false;
    const fx = registerEffect(1.95, (p, dt) => {
      const fadeIn = Math.min(1, p * 5.0);
      const fadeOut = p < 0.72 ? 1.0 : Math.max(0, 1 - (p - 0.72) / 0.28);
      const env = fadeIn * fadeOut;

      // Ground rainbow star seal
      groundSeal.rotation.z += dt * 0.85;
      groundSeal.material.opacity = env * 0.90;
      const sealScale = (0.35 + Math.min(1, p * 3.6) * 0.65) * (isEnhanced ? 3.8 : 3.2) * 1.28;
      groundSeal.scale.set(sealScale, sealScale, 1);

      // Sky Genesis Star Crest + Astrolabe Rings
      const crestScale = skyCrestSize * (0.30 + (1 - Math.pow(1 - Math.min(1, p / 0.25), 2.2)) * 0.75);
      skyStarCrest.scale.set(crestScale, crestScale, 1);
      skyStarCrest.material.opacity = env * 0.96;
      skyStarCrest.material.rotation += dt * 0.45;
      skyStarCrest.position.y = 3.2 + Math.sin(p * Math.PI) * 1.0;
      if (skyCrestFlare) {
        const cfScale = crestScale * (1.32 + Math.sin(_elapsed * 12) * 0.10);
        skyCrestFlare.scale.set(cfScale, cfScale, 1);
        skyCrestFlare.material.opacity = env * 0.78;
        skyCrestFlare.position.y = skyStarCrest.position.y;
      }

      astroRingA.rotation.z += dt * 1.9;
      astroRingA.rotation.y += dt * 0.9;
      astroMatA.opacity = env * 0.90;
      astroRingB.rotation.z -= dt * 1.6;
      astroRingB.rotation.x += dt * 0.8;
      astroMatB.opacity = env * 0.85;

      // Cosmic supernova dome (controlled soft rim so it never whites out)
      if (domeMat) {
        domeMat.uniforms.uTime.value = _elapsed;
        domeMat.uniforms.uProgress.value = Math.min(1, Math.max(0, (p - 0.10) / 0.88));
        const dScale = (isEnhanced ? 4.4 : 3.6) * (0.35 + Math.min(1, p * 1.4) * 0.75);
        domeMesh.scale.setScalar(dScale);
      }

      // Towering rainbow prism arches
      const archIn = Math.min(1, Math.max(0, (p - 0.08) / 0.24));
      const archOut = p < 0.70 ? 1.0 : Math.max(0, 1 - (p - 0.70) / 0.30);
      const archScale = 0.28 + (1 - Math.pow(1 - archIn, 2.2)) * 0.78;
      arch1.archGroup.scale.setScalar(archScale);
      arch1.archGroup.rotation.y += dt * 0.42;
      arch1.bands.forEach((b) => { b.mat.opacity = archIn * archOut * 0.90; });
      arch2.archGroup.scale.setScalar(archScale * 0.96);
      arch2.archGroup.rotation.y -= dt * 0.38;
      arch2.bands.forEach((b) => { b.mat.opacity = archIn * archOut * 0.86; });
      if (enhancedHalo) {
        enhancedHalo.rotation.z += dt * 1.5;
        enhancedHalo.scale.setScalar(0.5 + archIn * 0.65);
        enhancedHalo.material.opacity = archIn * archOut * 0.88;
      }

      // Starfall shower descending onto targetPos
      starfall.forEach((sf) => {
        const lp = p - sf.delay;
        if (lp < 0) {
          sf.group.visible = false;
          return;
        }
        const dropP = Math.min(1, lp / 0.28);
        const hue = (_elapsed * 0.9) % 1;
        const pulse = 1.0 + Math.sin(_elapsed * 15.0) * 0.12;
        if (sf.outerStarMat) {
          sf.outerStarMat.color.setHSL(hue, 0.95, 0.65);
        }
        if (sf.auraRingMat) {
          sf.auraRingMat.color.setHSL((hue + 0.18) % 1, 0.95, 0.68);
        }
        if (sf.auraSphereMat) {
          sf.auraSphereMat.color.setHSL((hue + 0.5) % 1, 0.92, 0.65);
        }
        if (dropP < 1) {
          sf.group.visible = true;
          sf.group.position.lerpVectors(sf.sPos, sf.ePos, Math.pow(dropP, 1.25));
          sf.starMesh.rotation.z += dt * (isEnhanced ? 6.5 : 10.0);
          sf.starMesh.rotation.y += dt * (isEnhanced ? 4.5 : 6.0);
          sf.sMat.opacity = 1.0;
          if (sf.outerStarMat) sf.outerStarMat.opacity = 0.88;
          if (sf.innerFlare) {
            sf.innerFlare.material.opacity = 0.95;
            sf.innerFlare.scale.setScalar(3.2 * 1.32 * pulse);
          }
          if (sf.outerFlare) {
            sf.outerFlare.material.opacity = 0.68;
            sf.outerFlare.scale.setScalar(4.4 * 1.32 * pulse);
          }
          if (sf.auraRing) {
            sf.auraRing.rotation.x += dt * 4.5;
            sf.auraRing.rotation.y += dt * 3.8;
            sf.auraRing.scale.setScalar(pulse);
            sf.auraRingMat.opacity = 0.80;
          }
          if (sf.auraSphere) {
            sf.auraSphere.scale.setScalar(pulse);
            sf.auraSphereMat.opacity = 0.28;
          }
          sf.rMats.forEach((m) => { m.opacity = 0.90; });
        } else {
          if (!sf.hit) {
            sf.hit = true;
            if (isEnhanced) {
              spawnMicroSpark(sf.ePos.x, 1.1, sf.ePos.z, 0xffe047, 7, 4.4, 0.58);
              spawnMicroSpark(sf.ePos.x, 1.2, sf.ePos.z, 0xd946ef, 6, 4.0, 0.56);
              spawnMicroSpark(sf.ePos.x, 1.3, sf.ePos.z, 0x38bdf8, 6, 4.2, 0.54);
              spawnMicroSpark(sf.ePos.x, 1.4, sf.ePos.z, 0xffffff, 5, 3.6, 0.52);
            } else {
              spawnMicroSpark(sf.ePos.x, 0.9, sf.ePos.z, 0xffe047, 3, 3.4, 0.38);
            }
          }
          const lingerSpan = isEnhanced ? 0.58 : 0.14;
          const fOut = Math.max(0, 1 - (lp - 0.28) / lingerSpan);
          sf.sMat.opacity = fOut;
          if (isEnhanced) {
            const grow = 1.0 + Math.min(1, (lp - 0.28) / lingerSpan) * 0.45;
            sf.starMesh.rotation.z += dt * 4.0;
            sf.starMesh.rotation.y += dt * 3.0;
            sf.starMesh.scale.setScalar(grow * 0.98);
            if (sf.outerStarMat) sf.outerStarMat.opacity = fOut * 0.88;
            if (sf.innerFlare) {
              sf.innerFlare.material.opacity = fOut * 0.95;
              sf.innerFlare.scale.setScalar(3.2 * 1.32 * grow * pulse);
            }
            if (sf.outerFlare) {
              sf.outerFlare.material.opacity = fOut * 0.68;
              sf.outerFlare.scale.setScalar(4.4 * 1.32 * grow * pulse);
            }
            if (sf.auraRing) {
              sf.auraRing.rotation.x += dt * 4.0;
              sf.auraRing.rotation.y += dt * 3.5;
              sf.auraRing.scale.setScalar(grow * 1.15);
              sf.auraRingMat.opacity = fOut * 0.78;
            }
            if (sf.auraSphere) {
              sf.auraSphere.scale.setScalar(grow * 1.25);
              sf.auraSphereMat.opacity = fOut * 0.30;
            }
            const trailFade = Math.max(0, 1 - (lp - 0.28) / 0.22);
            sf.rMats.forEach((m) => { m.opacity = trailFade * 0.82; });
          } else {
            sf.rMats.forEach((m) => { m.opacity = fOut * 0.82; });
          }
          sf.group.visible = fOut > 0.02;
        }
      });

      // Trigger grand starburst finale
      if (p >= 0.26 && !burstTriggered) {
        burstTriggered = true;
        spawnMicroSpark(targetPos.x, 1.2, targetPos.z, 0xffe047, 8, 4.8, 0.55);
        spawnMicroSpark(targetPos.x, 1.3, targetPos.z, 0xd946ef, 6, 4.2, 0.50);
        spawnMicroSpark(targetPos.x, 1.4, targetPos.z, 0x38bdf8, 6, 4.2, 0.50);
      }

      if (p >= 0.26) {
        const bp = Math.min(1, (p - 0.26) / 0.74);
        const bEase = 1 - Math.pow(1 - bp, 2.0);
        const bFade = 1 - Math.pow(bp, 1.45);
        burstStars.forEach((bs) => {
          bs.mesh.visible = true;
          const r = bEase * bs.horizDist;
          const y = 0.85 + Math.sin(bp * Math.PI) * (bs.peakY - 0.85);
          bs.mesh.position.set(targetPos.x + Math.cos(bs.ang) * r, y, targetPos.z + Math.sin(bs.ang) * r);
          bs.mesh.rotation.y += dt * 7.2;
          bs.mesh.rotation.z += dt * 5.2;
          bs.mesh.scale.setScalar(Math.max(0.2, 1.25 - bp * 0.80));
          bs.mat.opacity = bFade * 0.96;
        });

        shockRings.forEach((sr, idx) => {
          const sp = Math.max(0, bp - idx * 0.09) / (1 - idx * 0.09);
          const sc = 0.55 + sp * (isEnhanced ? 3.8 : 3.2) * (1 + idx * 0.14);
          sr.mesh.scale.set(sc, sc, 1);
          sr.mat.opacity = bp > idx * 0.09 ? (1 - sp) * 0.78 : 0;
        });
      }
    });
    if (!fx) return;
    fx.tag = "stage8";

    const domeMat = acquireDomeMat(fx);
    const domeMesh = new THREE.Mesh(
      cachedGeo("vfx_s8_grand_dome", () => new THREE.SphereGeometry(1, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.5)),
      domeMat
    );
    domeMesh.position.set(targetPos.x, 0.05, targetPos.z);

    fx.root.add(groundSeal, domeMesh, arch1.archGroup, arch2.archGroup, astroRingA, astroRingB, skyStarCrest);
    if (skyCrestFlare) fx.root.add(skyCrestFlare);
    if (enhancedHalo) fx.root.add(enhancedHalo);
    starfall.forEach((sf) => fx.root.add(sf.group));
    burstStars.forEach((bs) => fx.root.add(bs.mesh));
    shockRings.forEach((sr) => fx.root.add(sr.mesh));
  }

  // ---------------------------------------------------------------------------
  // Public API
  // ---------------------------------------------------------------------------
  function castStageSkill(stage, heroPos, targetPos, radius = 2.0, extraTargets = [], skillLv = 1) {
    init();
    const s = Math.max(1, Math.min(8, Math.floor(Number(stage) || 1)));
    const isEnhanced = Number(skillLv) >= 2;
    const hp = { x: heroPos ? heroPos.x : 0, z: heroPos ? heroPos.z : 0 };
    const tp = { x: targetPos ? targetPos.x : hp.x + 4, z: targetPos ? targetPos.z : hp.z };

    if (s === 1) playStage1(hp, tp, radius, isEnhanced);
    else if (s === 2) playStage2(hp, tp, radius, isEnhanced);
    else if (s === 3) playStage3(hp, tp, radius, isEnhanced);
    else if (s === 4) playStage4(hp, tp, radius, isEnhanced);
    else if (s === 5) playStage5(hp, tp, radius, isEnhanced);
    else if (s === 6) playStage6(hp, tp, radius, isEnhanced);
    else if (s === 7) playStage7(hp, tp, radius, isEnhanced);
    else playStage8(hp, tp, radius, isEnhanced);
  }

  function update(dt) {
    const step = Math.min(0.05, dt || 0.016);
    _elapsed += step;
    const Engine = window.Engine;
    for (let i = activeEffects.length - 1; i >= 0; i--) {
      const fx = activeEffects[i];
      fx.t += step;
      const p = Math.min(1, fx.t / Math.max(0.001, fx.dur));
      if (fx.onUpdate) fx.onUpdate(p, step);
      if (fx.t >= fx.dur) {
        if (Engine && Engine.vfxGroup && fx.root) {
          Engine.vfxGroup.remove(fx.root);
        }
        releaseEffectResources(fx);
        activeEffects.splice(i, 1);
      }
    }
  }

  function clearAll() {
    const Engine = window.Engine;
    while (activeEffects.length > 0) {
      const fx = activeEffects.pop();
      if (Engine && Engine.vfxGroup && fx.root) {
        Engine.vfxGroup.remove(fx.root);
      }
      releaseEffectResources(fx);
    }
  }

  window.SkillVFX = {
    init,
    castStageSkill,
    update,
    clearAll,
  };
})();

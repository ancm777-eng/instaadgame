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
  function makeCirclePlane(texKey, colorHex, radius, opacity = 0.96) {
    const tex = loadBundledTexture(texKey, false);
    const mat = new THREE.MeshBasicMaterial({
      color: tex ? 0xffffff : colorHex,
      map: tex || null,
      transparent: true,
      opacity,
      blending: THREE.AdditiveBlending,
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
  // Stage 1: 홍련의 불씨 (Crimson Ember Seed - Pure 3D Flame Teardrop & Flickering Tongues)
  // ---------------------------------------------------------------------------
  function playStage1(heroPos, targetPos, radius, isEnhanced = false) {
    const castCircle = makeCirclePlane("elem_circle", 0xef4444, isEnhanced ? 1.65 : 1.35, 0.85);
    castCircle.position.set(heroPos.x, 0.08, heroPos.z);

    const sx = heroPos.x;
    const sy = 1.05;
    const sz = heroPos.z;
    const mx = (sx + targetPos.x) * 0.5;
    const mz = (sz + targetPos.z) * 0.5;
    const my = isEnhanced ? 2.15 : 1.85;
    const dx = targetPos.x - sx;
    const dz = targetPos.z - sz;
    const len = Math.max(0.01, Math.hypot(dx, dz));
    const perpX = -dz / len;
    const perpZ = dx / len;

    const dropGeo = getFlameDropGeometry();
    const tongueGeo = cachedGeo("vfx_s1_tongue", () => new THREE.ConeGeometry(0.15, 0.68, 7));
    const tailGeo = cachedGeo("vfx_s1_tail", () => new THREE.ConeGeometry(0.26, 1.35, 10, 1, true));

    const coreMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const flameMat = new THREE.MeshBasicMaterial({
      color: 0xf97316,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const crimsonMat = new THREE.MeshBasicMaterial({
      color: 0xdc2626,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    function createFlameSeed(tailMat) {
      const g = new THREE.Group();
      const drop = new THREE.Mesh(dropGeo, flameMat);
      const innerDrop = new THREE.Mesh(dropGeo, coreMat);
      innerDrop.scale.setScalar(0.62);

      const t1 = new THREE.Mesh(tongueGeo, coreMat);
      t1.position.set(0.14, 0.12, 0.08);
      t1.rotation.z = -0.35;
      const t2 = new THREE.Mesh(tongueGeo, crimsonMat);
      t2.position.set(-0.14, 0.05, -0.09);
      t2.rotation.z = 0.38;
      const t3 = new THREE.Mesh(tongueGeo, flameMat);
      t3.position.set(0.0, 0.16, -0.14);
      t3.rotation.x = -0.34;

      const tail = new THREE.Mesh(tailGeo, tailMat);
      tail.position.y = -0.78;
      tail.rotation.z = Math.PI;
      g.add(tail, drop, innerDrop, t1, t2, t3);
      return { group: g, tongues: [t1, t2, t3], tailMat };
    }

    const seedCount = isEnhanced ? 2 : 1;
    const seeds = [];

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

    const goldRing = isEnhanced
      ? new THREE.Mesh(
          cachedGeo("vfx_ring_geo", () => new THREE.RingGeometry(0.75, 0.96, 28)),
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
    if (goldRing) {
      goldRing.rotation.x = -Math.PI * 0.5;
      goldRing.position.set(targetPos.x, 0.18, targetPos.z);
    }

    // Rising flickering 3D flame tongues on impact (NOT a round sphere)
    const impTongueCount = isEnhanced ? 8 : 5;
    const impTongueGeo = cachedGeo("vfx_s1_imp_tongue", () => new THREE.ConeGeometry(0.22, 1.35, 7));
    const impFlames = Array.from({ length: impTongueCount }, (_, idx) => {
      const ang = (idx / impTongueCount) * Math.PI * 2;
      const rad = idx === 0 ? 0.0 : (isEnhanced ? 0.65 : 0.45);
      const mat = idx % 3 === 0 ? coreMat : idx % 3 === 1 ? flameMat : crimsonMat;
      const m = new THREE.Mesh(impTongueGeo, mat);
      m.position.set(targetPos.x + Math.cos(ang) * rad, 0.65, targetPos.z + Math.sin(ang) * rad);
      m.rotation.set((Math.random() - 0.5) * 0.35, ang, (Math.random() - 0.5) * 0.35);
      m.visible = false;
      return { mesh: m, ang, baseH: isEnhanced ? 1.35 : 1.0 };
    });

    const fwdDir = new THREE.Vector3();
    const curPos = new THREE.Vector3();
    let impacted = false;
    let trailCd = 0;

    const fx = registerEffect(1.08, (p, dt) => {
      castCircle.rotation.z += dt * 2.2;
      castCircle.material.opacity = Math.max(0, 1 - p * 2.4) * 0.85;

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

        seeds.forEach((sd, idx) => {
          sd.tailMat.uniforms.uTime.value = _elapsed;
          const phase = flyP * Math.PI * 5 + idx * Math.PI;
          const helixR = isEnhanced ? Math.sin(flyP * Math.PI) * 0.48 : 0;
          const ox = Math.cos(phase) * helixR * perpX;
          const oz = Math.cos(phase) * helixR * perpZ;
          const oy = isEnhanced ? Math.sin(phase) * helixR * 0.75 : 0;
          curPos.set(bx + ox, by + oy, bz + oz);
          sd.group.position.copy(curPos);
          if (UP_VEC && fwdDir.lengthSq() > 0.001) {
            sd.group.quaternion.setFromUnitVectors(UP_VEC, fwdDir);
          }
          sd.tongues.forEach((tg, ti) => {
            tg.scale.y = 0.8 + Math.sin(_elapsed * 24 + ti * 2.1) * 0.35;
          });
          const pulse = (isEnhanced ? 1.15 : 1.0) * (1 + Math.sin(flyP * Math.PI * 5) * 0.12);
          sd.group.scale.setScalar(pulse);
        });

        trailCd -= dt;
        if (trailCd <= 0) {
          trailCd = isEnhanced ? 0.045 : 0.06;
          seeds.forEach((sd, idx) => {
            spawnMicroSpark(sd.group.position.x, sd.group.position.y, sd.group.position.z, idx === 1 ? 0xfde047 : 0xf97316, 1, 1.1, 0.28);
          });
        }
      } else {
        if (!impacted) {
          impacted = true;
          seeds.forEach((sd) => { sd.group.visible = false; });
          impFlames.forEach((im) => { im.mesh.visible = true; });
          spawnMicroSpark(targetPos.x, 1.0, targetPos.z, 0xef4444, isEnhanced ? 7 : 5, 3.8, 0.44);
          spawnMicroSpark(targetPos.x, 1.1, targetPos.z, 0xfde047, isEnhanced ? 6 : 4, 3.3, 0.38);
        }
        const impP = (p - 0.42) / 0.58;
        const rMult = isEnhanced ? 1.25 : 1.0;
        const rNow = 0.55 + impP * Math.max(1.5, radius * 0.42) * rMult;
        impactRing.scale.set(rNow, rNow, 1);
        impactRing.material.opacity = (1 - impP) * 0.95;
        if (goldRing) {
          const gr = 0.4 + impP * Math.max(1.9, radius * 0.56);
          goldRing.scale.set(gr, gr, 1);
          goldRing.material.opacity = (1 - impP) * 0.88;
        }
        const fFade = Math.max(0, 1 - Math.pow(impP, 1.15));
        coreMat.opacity = fFade * 0.96;
        flameMat.opacity = fFade * 0.92;
        crimsonMat.opacity = fFade * 0.88;
        impFlames.forEach((im, idx) => {
          const flick = 0.75 + Math.sin(_elapsed * 22 + idx * 1.7) * 0.3;
          const scY = im.baseH * (0.65 + impP * 0.9) * flick;
          const scXZ = Math.max(0.25, 1 - impP * 0.55);
          im.mesh.scale.set(scXZ, scY, scXZ);
          im.mesh.position.y = 0.45 + impP * 0.75;
        });
      }
    });
    if (!fx) return;

    for (let i = 0; i < seedCount; i++) {
      const tMat = acquirePlasmaMat(i === 1 ? 0xfacc15 : 0xf97316, 0xfef08a, fx);
      const sd = createFlameSeed(tMat);
      sd.group.position.set(sx, sy, sz);
      seeds.push(sd);
      fx.root.add(sd.group);
    }
    fx.root.add(castCircle, impactRing);
    impFlames.forEach((im) => fx.root.add(im.mesh));
    if (goldRing) fx.root.add(goldRing);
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
  // Stage 3: 심연의 수룡 (Abyssal Water Dragon - Fluid 3D Serpentine Water Dragon)
  // ---------------------------------------------------------------------------
  function playStage3(heroPos, targetPos, radius, isEnhanced = false) {
    const heroCircle = makeCirclePlane("elem_circle", 0x38bdf8, isEnhanced ? 1.8 : 1.5, 0.82);
    heroCircle.position.set(heroPos.x, 0.08, heroPos.z);

    const startX = heroPos.x + (targetPos.x - heroPos.x) * 0.14;
    const startZ = heroPos.z + (targetPos.z - heroPos.z) * 0.14;
    const dirX = targetPos.x - startX;
    const dirZ = targetPos.z - startZ;
    const len = Math.max(0.01, Math.hypot(dirX, dirZ));
    const perpX = -dirZ / len;
    const perpZ = dirX / len;

    function evalCurve(t, out, phaseSign = 1) {
      const clamped = Math.max(0, Math.min(1.15, t));
      const x = startX + dirX * Math.min(1, clamped) + Math.sin(clamped * Math.PI * 2.0) * 0.85 * phaseSign * perpX;
      const z = startZ + dirZ * Math.min(1, clamped) + Math.sin(clamped * Math.PI * 2.0) * 0.85 * phaseSign * perpZ;
      const y = clamped <= 1.0
        ? 0.9 + Math.sin(clamped * Math.PI) * 2.55 - clamped * 0.65
        : 0.25 - (clamped - 1.0) * 3.0;
      out.set(x, y, z);
      return out;
    }

    const bodyMat = new THREE.MeshLambertMaterial({
      color: 0x0ea5e9,
      emissive: 0x0284c7,
      emissiveIntensity: 0.65,
      transparent: true,
      opacity: 0.88,
    });
    const coreMat = new THREE.MeshBasicMaterial({
      color: 0xbae6fd,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const eyeMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.98,
    });

    function buildDragonInstance(bMat, cMat) {
      const hg = new THREE.Group();
      const cranium = new THREE.Mesh(
        cachedGeo("vfx_s3_head_sphere", () => new THREE.SphereGeometry(0.46, 12, 10)),
        bMat
      );
      const snoutGeo = cachedGeo("vfx_s3_snout", () => {
        const g = new THREE.ConeGeometry(0.32, 0.78, 8);
        g.rotateX(Math.PI * 0.5);
        return g;
      });
      const snout = new THREE.Mesh(snoutGeo, bMat);
      snout.position.set(0, -0.04, 0.44);
      const headGlow = new THREE.Mesh(
        cachedGeo("vfx_s3_head_glow", () => new THREE.SphereGeometry(0.34, 10, 8)),
        cMat
      );
      const hornGeo = cachedGeo("vfx_s3_horn", () => {
        const g = new THREE.ConeGeometry(0.10, 0.58, 6);
        g.rotateX(-Math.PI * 0.35);
        return g;
      });
      const hornL = new THREE.Mesh(hornGeo, cMat);
      hornL.position.set(-0.24, 0.28, -0.25);
      hornL.rotation.z = 0.28;
      const hornR = new THREE.Mesh(hornGeo, cMat);
      hornR.position.set(0.24, 0.28, -0.25);
      hornR.rotation.z = -0.28;
      const eyeGeo = cachedGeo("vfx_s3_eye", () => new THREE.SphereGeometry(0.08, 6, 6));
      const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
      eyeL.position.set(-0.22, 0.12, 0.30);
      const eyeR = new THREE.Mesh(eyeGeo, eyeMat);
      eyeR.position.set(0.22, 0.12, 0.30);
      hg.add(cranium, snout, headGlow, hornL, hornR, eyeL, eyeR);

      const segGeo = cachedGeo("vfx_s3_seg", () => new THREE.SphereGeometry(1, 10, 8));
      const segs = [];
      for (let i = 0; i < 10; i++) {
        const r = 0.54 - i * 0.042;
        const outer = new THREE.Mesh(segGeo, bMat);
        outer.scale.setScalar(r);
        const inner = new THREE.Mesh(segGeo, cMat);
        inner.scale.setScalar(0.62);
        outer.add(inner);
        segs.push({ mesh: outer, baseR: r, lag: (i + 1) * 0.052 });
      }
      return { headGroup: hg, segs };
    }

    const dragon1 = buildDragonInstance(bodyMat, coreMat);
    const bodyMat2 = isEnhanced
      ? new THREE.MeshLambertMaterial({
          color: 0x67e8f9,
          emissive: 0x38bdf8,
          emissiveIntensity: 0.75,
          transparent: true,
          opacity: 0.85,
        })
      : null;
    const dragon2 = isEnhanced ? buildDragonInstance(bodyMat2, coreMat) : null;

    const waveRing1 = new THREE.Mesh(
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
    waveRing1.rotation.x = -Math.PI * 0.5;
    waveRing1.position.set(targetPos.x, 0.14, targetPos.z);

    const waveRing2 = new THREE.Mesh(
      cachedGeo("vfx_ring_geo", () => new THREE.RingGeometry(0.75, 0.96, 32)),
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
    waveRing2.position.set(targetPos.x, 0.20, targetPos.z);

    const waveRing3 = isEnhanced
      ? new THREE.Mesh(
          cachedGeo("vfx_ring_geo", () => new THREE.RingGeometry(0.75, 0.96, 32)),
          new THREE.MeshBasicMaterial({
            color: 0x7dd3fc,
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
      waveRing3.position.set(targetPos.x, 0.26, targetPos.z);
    }

    const tmpCur = new THREE.Vector3();
    const tmpNext = new THREE.Vector3();
    let splashed = false;
    let dropletTimer = 0;

    function updateDragon(dr, headT, phaseSign, p) {
      if (headT > 0.01 && headT < 1.08) {
        dr.headGroup.visible = true;
        evalCurve(headT, tmpCur, phaseSign);
        evalCurve(headT + 0.03, tmpNext, phaseSign);
        dr.headGroup.position.copy(tmpCur);
        dr.headGroup.lookAt(tmpNext);
      } else {
        dr.headGroup.visible = false;
      }
      dr.segs.forEach((s, idx) => {
        const st = headT - s.lag;
        if (st <= 0 || st >= 1.06) {
          s.mesh.visible = false;
          return;
        }
        s.mesh.visible = true;
        evalCurve(st, tmpCur, phaseSign);
        const ripple = 1 + Math.sin(p * 18 - idx * 0.8) * 0.08;
        s.mesh.position.copy(tmpCur);
        s.mesh.scale.setScalar(s.baseR * ripple);
      });
    }

    const fx = registerEffect(1.48, (p, dt) => {
      abyssMat.uniforms.uTime.value = _elapsed;
      heroCircle.rotation.z += dt * 1.8;
      heroCircle.material.opacity = Math.max(0, 1 - p * 2.4) * 0.8;

      const abyssFade = p < 0.72 ? Math.min(1, p * 4.2) : Math.max(0, 1 - (p - 0.72) / 0.28);
      abyssMat.uniforms.uOpacity.value = abyssFade * 0.90;

      const headT = (p / 0.74) * 1.25;
      const bodyFade = p < 0.68 ? 1.0 : Math.max(0, 1 - (p - 0.68) / 0.32);
      bodyMat.opacity = 0.88 * bodyFade;
      if (bodyMat2) bodyMat2.opacity = 0.85 * bodyFade;
      coreMat.opacity = 0.65 * bodyFade;
      eyeMat.opacity = 0.98 * bodyFade;

      updateDragon(dragon1, headT, 1, p);
      if (dragon2) updateDragon(dragon2, headT - 0.08, -1, p);

      dropletTimer += dt;
      if (dropletTimer >= 0.10 && dragon1.headGroup.visible) {
        dropletTimer = 0;
        spawnMicroSpark(dragon1.headGroup.position.x, dragon1.headGroup.position.y, dragon1.headGroup.position.z, 0x38bdf8, 2, 2.2, 0.34);
      }

      if (headT >= 0.94 && !splashed) {
        splashed = true;
        spawnMicroSpark(targetPos.x, 0.8, targetPos.z, 0x38bdf8, isEnhanced ? 10 : 7, 4.0, 0.56);
        spawnMicroSpark(targetPos.x, 1.2, targetPos.z, 0xe0f2fe, isEnhanced ? 8 : 6, 4.4, 0.50);
      }
      if (splashed) {
        const gp = Math.min(1, Math.max(0, (p - 0.52) / 0.48));
        const gFade = 1 - Math.pow(gp, 1.4);
        const rMult = isEnhanced ? 1.25 : 1.0;
        const r1 = 0.6 + gp * Math.max(2.3, radius * 0.68) * rMult;
        waveRing1.scale.set(r1, r1, 1);
        waveRing1.material.opacity = gFade * 0.95;
        const r2 = 0.4 + gp * Math.max(1.8, radius * 0.52) * rMult;
        waveRing2.scale.set(r2, r2, 1);
        waveRing2.material.opacity = gFade * 0.85;
        if (waveRing3) {
          const r3 = 0.5 + gp * Math.max(2.9, radius * 0.88);
          waveRing3.scale.set(r3, r3, 1);
          waveRing3.material.opacity = gFade * 0.85;
        }
      }
    });
    if (!fx) return;

    const abyssMat = acquireVortexMat(0x0369a1, 0x38bdf8, fx);
    const abyssDisk = new THREE.Mesh(
      cachedGeo("vfx_s3_abyss", () => new THREE.CircleGeometry(isEnhanced ? 2.85 : 2.35, 32)),
      abyssMat
    );
    abyssDisk.rotation.x = -Math.PI * 0.5;
    abyssDisk.position.set(targetPos.x, 0.09, targetPos.z);

    fx.root.add(heroCircle, abyssDisk, dragon1.headGroup, waveRing1, waveRing2);
    dragon1.segs.forEach((s) => fx.root.add(s.mesh));
    if (dragon2) {
      fx.root.add(dragon2.headGroup);
      dragon2.segs.forEach((s) => fx.root.add(s.mesh));
    }
    if (waveRing3) fx.root.add(waveRing3);
  }

  // ---------------------------------------------------------------------------
  // Stage 4: 천공의 벼락 (Heavenly Thunderbolt - Multi-Branched Sky-to-Ground Lightning Strike)
  // ---------------------------------------------------------------------------
  function playStage4(heroPos, targetPos, radius, isEnhanced = false) {
    const heroCircle = makeCirclePlane("elem_circle", 0x38bdf8, (isEnhanced ? 1.95 : 1.65) * 0.25, 0.85);
    heroCircle.position.set(heroPos.x, 0.08, heroPos.z);

    const groundReticle = makeCirclePlane("elem_circle", 0xfde047, Math.max(2.1, radius * (isEnhanced ? 0.95 : 0.78)) * 0.2, 0.78);
    groundReticle.position.set(targetPos.x, 0.10, targetPos.z);

    const strikeSpecs = isEnhanced
      ? [
          { delay: 0.0, ox: 0.0, oz: 0.0, scale: 1.12 },
          { delay: 0.22, ox: -1.05, oz: 0.65, scale: 0.92 },
          { delay: 0.44, ox: 1.05, oz: -0.65, scale: 0.92 },
        ]
      : [{ delay: 0.06, ox: 0.0, oz: 0.0, scale: 1.0 }];

    const boltMatWhite = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.98,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const boltMatGold = new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const boltMatCyan = new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    function buildThunderbolt(group, ox, oz, sc) {
      while (group.children.length > 0) group.remove(group.children[0]);
      const steps = 8;
      let prev = new THREE.Vector3(ox + (Math.random() - 0.5) * 0.4, 6.8, oz + (Math.random() - 0.5) * 0.4);
      for (let s = 1; s <= steps; s++) {
        const frac = s / steps;
        const jitter = s === steps ? 0.06 : (1 - frac * 0.45) * 0.75;
        const next = new THREE.Vector3(
          ox + (Math.random() - 0.5) * jitter * 1.4,
          6.8 * (1 - frac) + 0.05,
          oz + (Math.random() - 0.5) * jitter * 1.4
        );
        group.add(buildBoltSegmentMesh(prev, next, 0.12 * sc, boltMatWhite));
        group.add(buildBoltSegmentMesh(prev, next, 0.25 * sc, boltMatGold));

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
            group.add(buildBoltSegmentMesh(bPrev, bNext, 0.055 * sc, bs === 1 ? boltMatGold : boltMatCyan));
            bPrev = bNext;
          }
        }
        prev = next;
      }
    }

    const strikes = strikeSpecs.map((sp) => {
      const boltGroup = new THREE.Group();
      boltGroup.visible = false;
      const flare = makeFlareSprite(0xfef08a, 0.6 * sp.scale, 0.98);
      flare.position.set(targetPos.x + sp.ox, 0.55, targetPos.z + sp.oz);
      flare.visible = false;
      const ring = new THREE.Mesh(
        cachedGeo("vfx_ring_geo", () => new THREE.RingGeometry(0.75, 0.96, 32)),
        new THREE.MeshBasicMaterial({
          color: 0xfde047,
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

    const fx = registerEffect(1.40, (p, dt) => {
      skyVortexMat.uniforms.uTime.value = _elapsed * 1.4;
      heroCircle.rotation.z += dt * 2.6;
      heroCircle.material.opacity = Math.max(0, 1 - p * 2.4) * 0.85;

      const fade = p < 0.72 ? Math.min(1, p * 5.0) : Math.max(0, 1 - (p - 0.72) / 0.28);
      skyVortexMat.uniforms.uOpacity.value = fade * 0.92;
      groundReticle.rotation.z -= dt * 3.0;
      groundReticle.material.opacity = fade * 0.78;

      strikes.forEach((st) => {
        const localP = p - st.delay;
        if (localP < 0 || localP > 0.62) {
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
          const bFade = localP < 0.35 ? 1.0 : Math.max(0, 1 - (localP - 0.35) / 0.27);
          const strobe = Math.sin(_elapsed * 65) > -0.35 ? 1.0 : 0.72;
          boltMatWhite.opacity = bFade * strobe;
          boltMatGold.opacity = bFade * 0.88 * strobe;
          boltMatCyan.opacity = bFade * 0.85;
          st.flare.material.opacity = bFade;
          st.flare.scale.setScalar((0.6 + Math.sin(_elapsed * 50) * 0.1) * st.scale);

          if (!st.hit) {
            st.hit = true;
            spawnMicroSpark(targetPos.x + st.ox, 0.7, targetPos.z + st.oz, 0xfde047, isEnhanced ? 8 : 7, 4.4, 0.52);
            spawnMicroSpark(targetPos.x + st.ox, 1.0, targetPos.z + st.oz, 0x7dd3fc, isEnhanced ? 6 : 5, 4.0, 0.46);
          }
        }

        const rp = Math.max(0, Math.min(1, localP / 0.65));
        if (localP > 0 && rp < 1) {
          const rSc = (0.6 + rp * Math.max(2.4, radius * (isEnhanced ? 0.90 : 0.75))) * 0.2;
          st.ring.scale.set(rSc, rSc, 1);
          st.ring.material.opacity = (1 - rp) * 0.95;
        } else {
          st.ring.material.opacity = 0;
        }
      });

      const sp = Math.max(0, (p - 0.12) / 0.88);
      const cSc = (0.5 + sp * Math.max(2.6, radius * (isEnhanced ? 0.95 : 0.78))) * 0.2;
      cyanSurge.scale.set(cSc, cSc, 1);
      cyanSurge.material.opacity = p > 0.12 ? (1 - sp) * 0.85 : 0;
    });
    if (!fx) return;

    const skyVortexMat = acquireVortexMat(0x1e1b4b, 0x38bdf8, fx);
    const skyVortex = new THREE.Mesh(
      cachedGeo("vfx_s4_sky_cloud", () => new THREE.CircleGeometry(isEnhanced ? 3.5 : 2.9, 28)),
      skyVortexMat
    );
    skyVortex.rotation.x = Math.PI * 0.5;
    skyVortex.position.set(targetPos.x, 6.8, targetPos.z);

    fx.root.add(heroCircle, skyVortex, groundReticle, cyanSurge);
    strikes.forEach((st) => fx.root.add(st.boltGroup, st.flare, st.ring));
  }

  // ---------------------------------------------------------------------------
  // Stage 5: 성운의 붕괴 (Nebula Collapse - Single Faceted Alchemy Meteor + Arcane Rings)
  // ---------------------------------------------------------------------------
  function playStage5(heroPos, targetPos, radius, isEnhanced = false) {
    const heroCircle = makeCirclePlane("arcane_circle", 0xc084fc, (isEnhanced ? 2.2 : 1.9) * 0.5, 0.82);
    heroCircle.position.set(heroPos.x, 0.08, heroPos.z);

    const meteorGroup = new THREE.Group();
    const rockMat = new THREE.MeshStandardMaterial({
      color: 0x221030,
      emissive: 0x9333ea,
      emissiveIntensity: 0.75,
      roughness: 0.45,
      metalness: 0.35,
      flatShading: true,
      transparent: true,
      opacity: 1,
    });
    const outlineMat = new THREE.MeshBasicMaterial({
      color: 0x12061e,
      side: THREE.BackSide,
      transparent: true,
      opacity: 1,
    });
    const coreMat = new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0.82,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const goldSpikeMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.9,
      roughness: 0.25,
      metalness: 0.65,
      flatShading: true,
      transparent: true,
      opacity: 1,
    });
    const violetSpikeMat = new THREE.MeshStandardMaterial({
      color: 0xe879f9,
      emissive: 0xc084fc,
      emissiveIntensity: 0.9,
      roughness: 0.25,
      metalness: 0.55,
      flatShading: true,
      transparent: true,
      opacity: 1,
    });
    const goldRingMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });
    const violetRingMat = new THREE.MeshBasicMaterial({
      color: 0xe879f9,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    });

    // Angular faceted obsidian-amethyst core
    const meteorGeo = cachedGeo("vfx_s5_alchemy_core_v3", () => new THREE.OctahedronGeometry(0.95, 0));
    const meteorRock = new THREE.Mesh(meteorGeo, rockMat);
    meteorRock.scale.set(0.95, 1.25, 0.95);
    const meteorOutline = new THREE.Mesh(meteorGeo, outlineMat);
    meteorOutline.scale.set(1.04, 1.36, 1.04);
    const meteorCore = new THREE.Mesh(
      cachedGeo("vfx_s5_alchemy_inner_v3", () => new THREE.OctahedronGeometry(0.58, 0)),
      coreMat
    );
    meteorCore.scale.set(0.95, 1.2, 0.95);

    const rockCluster = new THREE.Group();
    rockCluster.add(meteorRock, meteorOutline, meteorCore);

    // Enhanced: extra glowing golden core flare inside the single meteor
    const enhCoreFlare = isEnhanced ? makeFlareSprite(0xfef08a, 2.2, 0.92) : null;
    if (enhCoreFlare) rockCluster.add(enhCoreFlare);

    // 6 protruding glowing alchemy crystal spikes
    const spikeGeo = cachedGeo("vfx_s5_crystal_spike_v3", () => new THREE.ConeGeometry(0.24, 0.95, 5));
    const spikeDirs = [
      [1, 0.25, 0],
      [-1, -0.25, 0],
      [0, 0.3, 1],
      [0, -0.3, -1],
      [0.65, 0.72, -0.55],
      [-0.65, -0.72, 0.55],
    ];
    spikeDirs.forEach(([dx, dy, dz], idx) => {
      const dir = new THREE.Vector3(dx, dy, dz).normalize();
      const sp = new THREE.Mesh(spikeGeo, idx % 2 === 0 ? goldSpikeMat : violetSpikeMat);
      sp.position.copy(dir).multiplyScalar(0.96);
      if (UP_VEC) sp.quaternion.setFromUnitVectors(UP_VEC, dir);
      rockCluster.add(sp);
    });

    // 2 intersecting tilted golden-arcane alchemy rings
    const alchemyRing1 = new THREE.Mesh(
      cachedGeo("vfx_s5_alc_ring1_v3", () => new THREE.TorusGeometry(1.38, 0.055, 8, 32)),
      goldRingMat
    );
    alchemyRing1.rotation.set(Math.PI * 0.32, 0.2, 0);
    const alchemyRing2 = new THREE.Mesh(
      cachedGeo("vfx_s5_alc_ring2_v3", () => new THREE.TorusGeometry(1.58, 0.045, 8, 32)),
      violetRingMat
    );
    alchemyRing2.rotation.set(-Math.PI * 0.28, 0, Math.PI * 0.36);

    const ringGroup = new THREE.Group();
    ringGroup.add(alchemyRing1, alchemyRing2);

    // Faceted glowing gold/amethyst crystal shards orbiting and shattering on impact
    const chunkGeo = cachedGeo("vfx_s5_crystal_shard_v3", () => new THREE.OctahedronGeometry(0.22, 0));
    const chunkOffsets = [
      [1.25, 0.35, 0.25],
      [-1.15, 0.45, -0.35],
      [0.35, 1.15, -0.85],
      [-0.45, -0.75, 1.05],
    ];
    const chunks = chunkOffsets.map(([ox, oy, oz], idx) => {
      const ch = new THREE.Mesh(chunkGeo, idx % 2 === 0 ? goldSpikeMat : violetSpikeMat);
      ch.position.set(ox, oy, oz);
      rockCluster.add(ch);
      return ch;
    });

    const startPos = new THREE.Vector3(targetPos.x - 4.8, 7.8, targetPos.z - 2.2);
    const endPos = new THREE.Vector3(targetPos.x, 0.9, targetPos.z);
    const flightBackDir = new THREE.Vector3().subVectors(startPos, endPos).normalize();

    const tailPivot = new THREE.Group();
    if (UP_VEC) tailPivot.quaternion.setFromUnitVectors(UP_VEC, flightBackDir);

    // Mid-air rotating alchemy rune circle riding down perpendicular to flight direction
    const riderRune = makeCirclePlane("arcane_circle", 0xfacc15, 1.35, 0.82);
    riderRune.position.set(0, 0.65, 0);
    tailPivot.add(riderRune);

    meteorGroup.add(tailPivot, rockCluster, ringGroup);

    const groundCircleSize = Math.max(1.5, radius * 0.52);
    const groundCircle = makeCirclePlane("arcane_circle", 0xe879f9, groundCircleSize, 0);
    groundCircle.position.set(targetPos.x, 0.10, targetPos.z);

    const shockColors = isEnhanced ? [0xe879f9, 0xf43f5e, 0xfacc15, 0xc084fc] : [0xe879f9, 0xf43f5e, 0xfacc15];
    const shocks = shockColors.map((c, idx) => {
      const m = new THREE.Mesh(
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
      m.rotation.x = -Math.PI * 0.5;
      m.position.set(targetPos.x, 0.14 + idx * 0.07, targetPos.z);
      return m;
    });

    let impacted = false;
    let trailCd = 0;
    const fallRatio = 0.58;
    const fx = registerEffect(2.15, (p, dt) => {
      riftMat.uniforms.uTime.value = _elapsed;
      innerTailMat.uniforms.uTime.value = _elapsed * 1.4;
      outerTailMat.uniforms.uTime.value = _elapsed * 1.1;
      heroCircle.rotation.z += dt * 1.6;
      heroCircle.material.opacity = Math.max(0, 1 - p * 2.2) * 0.82;

      const riftFade = 1 - Math.pow(p, 2.0);
      riftMat.uniforms.uOpacity.value = riftFade * 0.90;

      // Counter-rotate alchemy rings around the meteor
      alchemyRing1.rotation.z += dt * 3.8;
      alchemyRing1.rotation.x += dt * 1.2;
      alchemyRing2.rotation.z -= dt * 3.2;
      alchemyRing2.rotation.y += dt * 1.8;
      riderRune.rotation.z += dt * 3.4;

      const fallP = Math.min(1, p / fallRatio);
      if (fallP < 1) {
        const ease = Math.pow(fallP, 1.35);
        meteorGroup.position.lerpVectors(startPos, endPos, ease);
        const emergeScale = (fallP < 0.15 ? 0.18 + (fallP / 0.15) * 0.82 : 1.0 + (fallP - 0.15) * 0.15) * (isEnhanced ? 1.22 : 1.0);
        meteorGroup.scale.setScalar(emergeScale);
        rockCluster.rotation.x += dt * 2.2;
        rockCluster.rotation.y += dt * 1.8;
        innerTailMat.uniforms.uOpacity.value = 0.92;
        outerTailMat.uniforms.uOpacity.value = 0.60;
        riderRune.material.opacity = 0.82;
        trailCd -= dt;
        if (trailCd <= 0) {
          trailCd = 0.06;
          spawnMicroSpark(meteorGroup.position.x, meteorGroup.position.y + 0.3, meteorGroup.position.z, 0xfacc15, isEnhanced ? 3 : 2, 1.9, 0.36);
          spawnMicroSpark(meteorGroup.position.x, meteorGroup.position.y + 0.3, meteorGroup.position.z, 0xe879f9, isEnhanced ? 2 : 1, 1.7, 0.34);
        }
      } else {
        const impP = (p - fallRatio) / (1 - fallRatio);
        if (!impacted) {
          impacted = true;
          meteorGroup.position.copy(endPos);
          spawnMicroSpark(targetPos.x, 1.0, targetPos.z, 0xe879f9, isEnhanced ? 10 : 7, 4.8, 0.58);
          spawnMicroSpark(targetPos.x, 1.2, targetPos.z, 0xfacc15, isEnhanced ? 10 : 6, 4.6, 0.54);
          spawnMicroSpark(targetPos.x, 1.4, targetPos.z, 0xfef08a, isEnhanced ? 8 : 5, 5.0, 0.50);
        }
        const impFade = 1 - Math.pow(impP, 1.4);
        rockCluster.scale.setScalar(Math.max(0.05, 1.0 - impP * 0.85));
        rockCluster.rotation.x += dt * 3.0;
        ringGroup.scale.setScalar(1.0 + impP * 0.65);
        rockMat.opacity = impFade;
        outlineMat.opacity = impFade;
        goldSpikeMat.opacity = impFade;
        violetSpikeMat.opacity = impFade;
        goldRingMat.opacity = impFade * 0.92;
        violetRingMat.opacity = impFade * 0.88;
        coreMat.opacity = impFade * 0.82;
        if (enhCoreFlare) enhCoreFlare.material.opacity = impFade * 0.92;
        riderRune.material.opacity = Math.max(0, 1 - impP * 2.2) * 0.82;
        innerTailMat.uniforms.uOpacity.value = Math.max(0, 1 - impP * 2.4) * 0.92;
        outerTailMat.uniforms.uOpacity.value = Math.max(0, 1 - impP * 2.4) * 0.60;
        chunks.forEach((ch) => {
          ch.position.multiplyScalar(1 + dt * 1.6);
          ch.rotation.x += dt * 5.0;
          ch.rotation.y += dt * 4.0;
        });

        groundCircle.rotation.z -= dt * 1.4;
        groundCircle.material.opacity = impFade * 0.90;
        const gcScale = (0.75 + Math.min(1, impP * 2.2) * 0.45) * groundCircleSize;
        groundCircle.scale.set(gcScale, gcScale, 1);

        shocks.forEach((sh, idx) => {
          const sp = Math.max(0, impP - idx * 0.08) / (1 - idx * 0.08);
          const s = (0.5 + sp * (radius * (0.65 + idx * 0.16)));
          sh.scale.set(s, s, 1);
          sh.material.opacity = impP > idx * 0.08 ? (1 - sp) * 0.88 : 0;
        });
      }
    });
    if (!fx) return;

    const innerTailMat = acquirePlasmaMat(0xfacc15, 0xfef08a, fx);
    const outerTailMat = acquirePlasmaMat(0x9333ea, 0xe879f9, fx);
    const innerTail = new THREE.Mesh(
      cachedGeo("vfx_s5_inner_tail_v2", () => new THREE.ConeGeometry(0.76, 4.2, 14, 1, true)),
      innerTailMat
    );
    innerTail.position.y = 2.45;
    const outerTail = new THREE.Mesh(
      cachedGeo("vfx_s5_outer_tail_v2", () => new THREE.ConeGeometry(1.02, 5.2, 14, 1, true)),
      outerTailMat
    );
    outerTail.position.y = 2.95;
    tailPivot.add(outerTail, innerTail);

    const riftMat = acquireVortexMat(0x4c1d95, 0xfacc15, fx);
    const riftDisk = new THREE.Mesh(
      cachedGeo("vfx_s5_rift", () => new THREE.CircleGeometry(isEnhanced ? 3.5 : 2.9, 32)),
      riftMat
    );
    riftDisk.rotation.x = Math.PI * 0.5;
    riftDisk.position.copy(startPos).add(new THREE.Vector3(0, 0.4, 0));

    fx.root.add(heroCircle, riftDisk, meteorGroup, groundCircle);
    shocks.forEach((sh) => fx.root.add(sh));
  }

  // ---------------------------------------------------------------------------
  // Stage 6: 성좌의 심판 (Constellation Judgment - Radiant 3D Holy Cross & Sacred Seal)
  // ---------------------------------------------------------------------------
  function playStage6(heroPos, targetPos, radius, isEnhanced = false) {
    const heroCircle = makeCirclePlane("holy_cross_seal", 0xfacc15, (isEnhanced ? 2.4 : 2.0) * 0.25, 0.88);
    heroCircle.position.set(heroPos.x, 0.08, heroPos.z);

    const skySeal = makeCirclePlane("holy_cross_seal", 0xfef08a, isEnhanced ? 4.0 : 3.2, 0.92);
    skySeal.position.set(targetPos.x, 6.8, targetPos.z);

    const groundSeal = makeCirclePlane("holy_cross_seal", 0xfacc15, Math.max(2.6, radius * (isEnhanced ? 1.12 : 0.92)) * 0.2, 0);
    groundSeal.position.set(targetPos.x, 0.11, targetPos.z);

    const coreCrossMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.98,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const goldCrossMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.82,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const wingMat = new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    function buildHolyCrossGroup(scaleFactor) {
      const g = new THREE.Group();
      const vCore = new THREE.Mesh(cachedGeo("vfx_s6_vc", () => new THREE.BoxGeometry(0.28, 4.4, 0.28)), coreCrossMat);
      const hCore = new THREE.Mesh(cachedGeo("vfx_s6_hc", () => new THREE.BoxGeometry(2.9, 0.28, 0.28)), coreCrossMat);
      hCore.position.y = 0.85;
      const vAura = new THREE.Mesh(cachedGeo("vfx_s6_va", () => new THREE.BoxGeometry(0.56, 4.7, 0.56)), goldCrossMat);
      const hAura = new THREE.Mesh(cachedGeo("vfx_s6_ha", () => new THREE.BoxGeometry(3.2, 0.56, 0.56)), goldCrossMat);
      hAura.position.y = 0.85;
      const centerFlare = makeFlareSprite(0xfef08a, 2.8 * scaleFactor, 0.98);
      centerFlare.position.y = 0.85;
      g.add(vAura, hAura, vCore, hCore, centerFlare);
      g.scale.setScalar(scaleFactor);
      return { group: g, flare: centerFlare };
    }

    const mainCross = buildHolyCrossGroup(isEnhanced ? 1.22 : 1.0);
    mainCross.group.position.set(targetPos.x, 6.2, targetPos.z);

    // Enhanced: Twin sweeping angelic wing arcs + 2 flanking golden mini crosses
    const wingArcGeo = cachedGeo("vfx_s6_wing", () => new THREE.TorusGeometry(1.75, 0.11, 8, 22, Math.PI * 0.72));
    const wingL = isEnhanced ? new THREE.Mesh(wingArcGeo, wingMat) : null;
    const wingR = isEnhanced ? new THREE.Mesh(wingArcGeo, wingMat) : null;
    if (wingL && wingR) {
      wingL.position.set(-1.1, 0.85, 0);
      wingL.rotation.z = Math.PI * 0.62;
      wingR.position.set(1.1, 0.85, 0);
      wingR.rotation.z = -Math.PI * 0.34;
      mainCross.group.add(wingL, wingR);
    }

    const sideCrosses = isEnhanced
      ? [-1.6, 1.6].map((ox) => {
          const sc = buildHolyCrossGroup(0.55);
          sc.group.position.set(targetPos.x + ox, 6.5, targetPos.z + (ox < 0 ? 0.55 : -0.55));
          sc.group.visible = false;
          return sc;
        })
      : [];

    // Ground crossed light bars igniting on impact
    const groundCrossGroup = new THREE.Group();
    groundCrossGroup.position.set(targetPos.x, 0.15, targetPos.z);
    const barGeoX = cachedGeo("vfx_s6_gbar_x", () => new THREE.BoxGeometry(4.6, 0.08, 0.42));
    const barGeoZ = cachedGeo("vfx_s6_gbar_z", () => new THREE.BoxGeometry(0.42, 0.08, 4.6));
    const gBarX = new THREE.Mesh(barGeoX, goldCrossMat);
    const gBarZ = new THREE.Mesh(barGeoZ, goldCrossMat);
    groundCrossGroup.add(gBarX, gBarZ);
    groundCrossGroup.visible = false;

    const ringA = new THREE.Mesh(
      cachedGeo("vfx_ring_geo", () => new THREE.RingGeometry(0.75, 0.96, 32)),
      new THREE.MeshBasicMaterial({ color: 0xfef08a, side: THREE.DoubleSide, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    ringA.rotation.x = -Math.PI * 0.5;
    ringA.position.set(targetPos.x, 0.18, targetPos.z);

    const ringB = isEnhanced
      ? new THREE.Mesh(
          cachedGeo("vfx_ring_geo", () => new THREE.RingGeometry(0.75, 0.96, 32)),
          new THREE.MeshBasicMaterial({ color: 0x7dd3fc, side: THREE.DoubleSide, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })
        )
      : null;
    if (ringB) {
      ringB.rotation.x = -Math.PI * 0.5;
      ringB.position.set(targetPos.x, 0.24, targetPos.z);
    }

    let planted = false;
    const fx = registerEffect(1.65, (p, dt) => {
      heroCircle.rotation.z += dt * 1.6;
      heroCircle.material.opacity = Math.max(0, 1 - p * 2.1) * 0.88;

      const sealFade = p < 0.75 ? Math.min(1, p * 4.5) : Math.max(0, (1 - p) / 0.25);
      skySeal.rotation.z += dt * 1.0;
      skySeal.material.opacity = sealFade * 0.92;

      const descP = Math.min(1, p / 0.34);
      const easeDesc = 1 - Math.pow(1 - descP, 2.2);
      mainCross.group.position.y = 6.2 - easeDesc * 3.95;
      mainCross.group.rotation.y = Math.sin(p * 3.0) * 0.12;

      sideCrosses.forEach((sc, idx) => {
        const sp = Math.max(0, Math.min(1, (p - 0.12 - idx * 0.08) / 0.30));
        sc.group.visible = sp > 0;
        if (sp > 0) {
          sc.group.position.y = 6.5 - (1 - Math.pow(1 - sp, 2)) * 4.6;
        }
      });

      const crossFade = p < 0.70 ? Math.min(1, p * 5.0) : Math.max(0, (1 - p) / 0.30);
      coreCrossMat.opacity = crossFade * 0.98;
      goldCrossMat.opacity = crossFade * 0.82;
      wingMat.opacity = crossFade * 0.85;
      mainCross.flare.material.opacity = crossFade;

      if (descP >= 0.88 && !planted) {
        planted = true;
        groundCrossGroup.visible = true;
        spawnMicroSpark(targetPos.x, 1.0, targetPos.z, 0xfacc15, isEnhanced ? 9 : 6, 4.0, 0.55);
        spawnMicroSpark(targetPos.x, 1.4, targetPos.z, 0xfef08a, isEnhanced ? 7 : 5, 3.6, 0.48);
      }

      if (planted) {
        const gp = Math.max(0, Math.min(1, (p - 0.30) / 0.70));
        const gFade = 1 - Math.pow(gp, 1.5);
        groundSeal.rotation.z -= dt * 1.1;
        groundSeal.material.opacity = gFade * 0.92;
        groundCrossGroup.scale.setScalar((0.75 + gp * (isEnhanced ? 0.55 : 0.38)) * 0.2);
        const rSc = (0.6 + gp * Math.max(2.4, radius * (isEnhanced ? 1.0 : 0.82))) * 0.2;
        ringA.scale.set(rSc, rSc, 1);
        ringA.material.opacity = gFade * 0.95;
        if (ringB) {
          const rbSc = (0.4 + gp * Math.max(3.0, radius * 1.18)) * 0.2;
          ringB.scale.set(rbSc, rbSc, 1);
          ringB.material.opacity = gFade * 0.85;
        }
      } else {
        groundSeal.material.opacity = 0;
      }
    });
    if (!fx) return;

    fx.root.add(heroCircle, skySeal, groundSeal, groundCrossGroup, mainCross.group, ringA);
    sideCrosses.forEach((sc) => fx.root.add(sc.group));
    if (ringB) fx.root.add(ringB);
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
  // Stage 8: 창세 연성술 (Genesis Alchemy - Crisp Shooting Star & 7-Color Rainbow Burst, Zero Whiteout)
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

    // 1. Sleek 7-color rainbow prism arc (NormalBlending -> vivid colors, never clips white)
    function buildRainbowArc(rotY, tiltX) {
      const archGroup = new THREE.Group();
      archGroup.position.set(targetPos.x, 0.12, targetPos.z);
      archGroup.rotation.set(tiltX, rotY, 0);
      const bands = rainbowColors.map((col, idx) => {
        const r = 1.45 + idx * 0.14;
        const mat = new THREE.MeshBasicMaterial({
          color: col,
          transparent: true,
          opacity: 0.92,
          blending: THREE.NormalBlending,
          depthWrite: false,
        });
        const mesh = new THREE.Mesh(
          cachedGeo(`vfx_s8_crisp_rb_${idx}`, () => new THREE.TorusGeometry(r, 0.055, 8, 36, Math.PI)),
          mat
        );
        archGroup.add(mesh);
        return { mesh, mat };
      });
      return { archGroup, bands };
    }

    const arch1 = buildRainbowArc(baseRotY, 0);
    const arch2 = isEnhanced ? buildRainbowArc(baseRotY + Math.PI * 0.5, (42 * Math.PI) / 180) : null;

    // 2. Falling Golden Shooting Star + 3 tapered rainbow streak ribbons
    const starStart = new THREE.Vector3(targetPos.x - 2.6, 5.2, targetPos.z - 1.2);
    const starEnd = new THREE.Vector3(targetPos.x, 0.85, targetPos.z);
    const backDir = new THREE.Vector3().subVectors(starStart, starEnd).normalize();

    const shootingStarGroup = new THREE.Group();
    const leadStarMat = new THREE.MeshBasicMaterial({
      color: 0xffe047,
      transparent: true,
      opacity: 1.0,
      blending: THREE.NormalBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const leadStar = new THREE.Mesh(getStarGeometry(0.46, 0.21, 0.10), leadStarMat);
    shootingStarGroup.add(leadStar);

    const streakPivot = new THREE.Group();
    if (UP_VEC) streakPivot.quaternion.setFromUnitVectors(UP_VEC, backDir);
    const streakSpecs = [
      { col: 0xff4d6d, ox: -0.14, oz: 0.0, len: 2.8, rTop: 0.015, rBot: 0.08 },
      { col: 0xffe047, ox: 0.0, oz: 0.0, len: 3.4, rTop: 0.018, rBot: 0.10 },
      { col: 0x38bdf8, ox: 0.14, oz: 0.0, len: 2.6, rTop: 0.015, rBot: 0.08 },
    ];
    const streakMats = [];
    streakSpecs.forEach((ss, idx) => {
      const sm = new THREE.MeshBasicMaterial({
        color: ss.col,
        transparent: true,
        opacity: 0.88,
        blending: THREE.NormalBlending,
        depthWrite: false,
      });
      streakMats.push(sm);
      const cyl = new THREE.Mesh(
        cachedGeo(`vfx_s8_streak_${idx}`, () => new THREE.CylinderGeometry(ss.rTop, ss.rBot, ss.len, 6, 1, true)),
        sm
      );
      cyl.position.set(ss.ox, ss.len * 0.5 + 0.18, ss.oz);
      streakPivot.add(cyl);
    });
    shootingStarGroup.add(streakPivot);
    shootingStarGroup.position.copy(starStart);

    // 3. Crisp Radial 3D Starburst on impact
    const burstGeo = getStarGeometry(0.28, 0.12, 0.06);
    const burstCount = isEnhanced ? 11 : 7;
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
      const horizDist = (isEnhanced ? 2.1 : 1.7) + (idx % 3) * 0.35;
      const peakY = 1.65 + (idx % 4) * 0.42;
      return { mesh, mat, ang, horizDist, peakY, idx };
    });

    // 4. Small crisp target impact ring (NormalBlending, compact)
    const impactRingMat = new THREE.MeshBasicMaterial({
      color: isEnhanced ? 0xd946ef : 0x38bdf8,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0,
      blending: THREE.NormalBlending,
      depthWrite: false,
    });
    const impactRing = new THREE.Mesh(
      cachedGeo("vfx_s8_impact_ring", () => new THREE.RingGeometry(0.75, 0.92, 32)),
      impactRingMat
    );
    impactRing.rotation.x = -Math.PI * 0.5;
    impactRing.position.set(targetPos.x, 0.14, targetPos.z);

    let burstTriggered = false;
    const fx = registerEffect(0.72, (p, dt) => {
      // Shooting star descends over first 32%
      const dropP = Math.min(1, p / 0.32);
      if (dropP < 1) {
        const easeDrop = Math.pow(dropP, 1.15);
        shootingStarGroup.position.lerpVectors(starStart, starEnd, easeDrop);
        leadStar.rotation.z += dt * 10.0;
        leadStar.rotation.y += dt * 6.0;
        leadStarMat.opacity = 1.0;
        streakMats.forEach((m) => { m.opacity = 0.88; });
      } else {
        const postP = Math.min(1, (p - 0.32) / 0.18);
        const fOut = Math.max(0, 1 - postP);
        leadStarMat.opacity = fOut;
        streakMats.forEach((m) => { m.opacity = fOut * 0.85; });
        shootingStarGroup.visible = fOut > 0.02;
      }

      // Rainbow arch blooms cleanly from impact and fades crisply
      const archIn = Math.min(1, Math.max(0, (p - 0.10) / 0.24));
      const archOut = p < 0.58 ? 1.0 : Math.max(0, 1 - (p - 0.58) / 0.42);
      const archScale = 0.25 + (1 - Math.pow(1 - archIn, 2.2)) * 0.75;
      arch1.archGroup.scale.setScalar(archScale);
      arch1.archGroup.rotation.y += dt * 0.45;
      arch1.bands.forEach((b) => { b.mat.opacity = archIn * archOut * 0.92; });
      if (arch2) {
        arch2.archGroup.scale.setScalar(archScale * 0.95);
        arch2.archGroup.rotation.y -= dt * 0.45;
        arch2.bands.forEach((b) => { b.mat.opacity = archIn * archOut * 0.86; });
      }

      // Trigger starburst & micro sparks at p >= 0.28
      if (p >= 0.28 && !burstTriggered) {
        burstTriggered = true;
        spawnMicroSpark(targetPos.x, 0.9, targetPos.z, 0xffe047, 4, 3.6, 0.36);
        spawnMicroSpark(targetPos.x, 0.9, targetPos.z, isEnhanced ? 0xd946ef : 0x38bdf8, 4, 3.2, 0.34);
      }

      if (p >= 0.28) {
        const bp = Math.min(1, (p - 0.28) / 0.72);
        const bEase = 1 - Math.pow(1 - bp, 2.0);
        const bFade = 1 - Math.pow(bp, 1.5);
        burstStars.forEach((bs) => {
          bs.mesh.visible = true;
          const r = bEase * bs.horizDist;
          const y = 0.8 + Math.sin(bp * Math.PI) * (bs.peakY - 0.8);
          bs.mesh.position.set(targetPos.x + Math.cos(bs.ang) * r, y, targetPos.z + Math.sin(bs.ang) * r);
          bs.mesh.rotation.y += dt * 7.0;
          bs.mesh.rotation.z += dt * 5.0;
          bs.mesh.scale.setScalar(Math.max(0.15, (1.15 - bp * 0.85)));
          bs.mat.opacity = bFade * 0.96;
        });

        const ringScale = 0.4 + bEase * 1.4;
        impactRing.scale.set(ringScale, ringScale, 1);
        impactRingMat.opacity = (1 - bp) * 0.65;
      }
    });
    if (!fx) return;
    fx.tag = "stage8";

    fx.root.add(arch1.archGroup, shootingStarGroup, impactRing);
    if (arch2) fx.root.add(arch2.archGroup);
    burstStars.forEach((bs) => fx.root.add(bs.mesh));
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

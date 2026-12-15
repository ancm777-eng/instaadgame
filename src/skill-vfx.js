// =============================================================================
// src/skill-vfx.js - 1~6 Stage Evolved Skill VFX & Custom GLSL Shaders
// WebGL1 / Three.js r128 compatible, geometry & texture cached.
// =============================================================================

(function () {
  "use strict";

  const textures = {};
  const geoCache = new Map();
  const activeEffects = [];
  const MAX_ACTIVE_VFX = 6;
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
  // Stage 1: 홍련의 불씨 (Crimson Ember Seed - High-Density Pure Flame Shot)
  // ---------------------------------------------------------------------------
  function playStage1(heroPos, targetPos, radius) {
    const castCircle = makeCirclePlane("elem_circle", 0xef4444, 1.35, 0.85);
    castCircle.position.set(heroPos.x, 0.08, heroPos.z);

    // High-density condensed crimson flame seed
    const seedGroup = new THREE.Group();
    const coreOrb = makeOrb(0xfffbeb, 0.14);
    const outerOrb = makeOrb(0xef4444, 0.25);
    outerOrb.material.opacity = 0.82;
    const seedFlare = makeFlareSprite(0xf97316, 1.25, 0.96);
    const haloRing = new THREE.Mesh(
      cachedGeo("vfx_s1_halo", () => new THREE.TorusGeometry(0.28, 0.035, 6, 18)),
      new THREE.MeshBasicMaterial({
        color: 0xfb923c,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    seedGroup.add(coreOrb, outerOrb, seedFlare, haloRing);

    const sx = heroPos.x;
    const sy = 1.05;
    const sz = heroPos.z;
    const mx = (sx + targetPos.x) * 0.5;
    const mz = (sz + targetPos.z) * 0.5;
    const my = 1.85;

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

    const impactFlare = makeFlareSprite(0xf97316, 0.4, 0);
    impactFlare.position.set(targetPos.x, 1.0, targetPos.z);

    let impacted = false;
    let trailCd = 0;
    const fx = registerEffect(0.52, (p, dt) => {
      castCircle.rotation.z += dt * 4.2;
      castCircle.material.opacity = Math.max(0, 1 - p * 2.4) * 0.85;

      const flyP = Math.min(1, p / 0.36);
      if (flyP < 1) {
        const u = 1 - flyP;
        seedGroup.position.set(
          u * u * sx + 2 * u * flyP * mx + flyP * flyP * targetPos.x,
          u * u * sy + 2 * u * flyP * my + flyP * flyP * 1.0,
          u * u * sz + 2 * u * flyP * mz + flyP * flyP * targetPos.z
        );
        haloRing.rotation.x += dt * 14.0;
        haloRing.rotation.y += dt * 10.0;
        const pulse = 1 + Math.sin(flyP * Math.PI * 6) * 0.16;
        seedGroup.scale.setScalar(pulse);
        trailCd -= dt;
        if (trailCd <= 0) {
          trailCd = 0.032;
          spawnMicroSpark(seedGroup.position.x, seedGroup.position.y, seedGroup.position.z, 0xf97316, 1, 1.3, 0.22);
        }
      } else {
        if (!impacted) {
          impacted = true;
          seedGroup.visible = false;
          spawnMicroSpark(targetPos.x, 1.0, targetPos.z, 0xef4444, 5, 4.2, 0.34);
          spawnMicroSpark(targetPos.x, 1.1, targetPos.z, 0xfde047, 4, 3.5, 0.28);
        }
        const impP = (p - 0.36) / 0.64;
        const rNow = 0.55 + impP * Math.max(1.5, radius * 0.42);
        impactRing.scale.set(rNow, rNow, 1);
        impactRing.material.opacity = (1 - impP) * 0.95;
        const flScale = 2.8 * (1 - impP * 0.45);
        impactFlare.scale.set(flScale, flScale, 1);
        impactFlare.material.opacity = (1 - impP) * 0.98;
      }
    });
    if (!fx) return;
    fx.root.add(castCircle, seedGroup, impactRing, impactFlare);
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
  // ---------------------------------------------------------------------------
  // Stage 2: 질풍의 나선 (Rasengan - High-Density Multi-Axis Spinning Chakra Sphere)
  // ---------------------------------------------------------------------------
  function playStage2(heroPos, targetPos, radius) {
    const castCircle = makeCirclePlane("elem_circle", 0x22d3ee, 1.45, 0.85);
    castCircle.position.set(heroPos.x, 0.09, heroPos.z);

    // Multi-layered Rasengan sphere surging from caster into the target
    const rasenganGroup = new THREE.Group();
    const startX = heroPos.x + (targetPos.x - heroPos.x) * 0.35;
    const startZ = heroPos.z + (targetPos.z - heroPos.z) * 0.35;
    rasenganGroup.position.set(startX, 1.05, startZ);

    const coreOrb = makeOrb(0xffffff, 0.26);
    const outerPressureOrb = makeOrb(0x67e8f9, 0.72);
    outerPressureOrb.material.opacity = 0.30;
    const coreFlare = makeFlareSprite(0xecfeff, 1.65, 0.95);

    const ringSpecs = [
      { r: 0.56, tube: 0.032, white: true, rx: 0.35, ry: 0.2, rz: 0.15, sx: 26, sy: 34, sz: 18 },
      { r: 0.62, tube: 0.028, white: false, rx: -0.95, ry: 0.4, rz: 0.7, sx: -30, sy: 24, sz: -22 },
      { r: 0.68, tube: 0.026, white: false, rx: 1.25, ry: -0.6, rz: -0.55, sx: 22, sy: -36, sz: 28 },
      { r: 0.75, tube: 0.024, white: false, rx: -0.45, ry: 1.1, rz: -1.1, sx: -38, sy: -26, sz: 24 },
      { r: 0.82, tube: 0.022, white: true, rx: 0.8, ry: -1.2, rz: 0.9, sx: 32, sy: 28, sz: -34 },
    ];
    const ringMatWhite = new THREE.MeshBasicMaterial({
      color: 0xecfeff,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const ringMatCyan = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const chakraRings = ringSpecs.map((rs, i) => {
      const m = new THREE.Mesh(
        cachedGeo(`vfx_s2_cring_${i}`, () => new THREE.TorusGeometry(rs.r, rs.tube, 6, 24)),
        rs.white ? ringMatWhite : ringMatCyan
      );
      m.rotation.set(rs.rx, rs.ry, rs.rz);
      return { mesh: m, sx: rs.sx, sy: rs.sy, sz: rs.sz };
    });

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

    let sparked = false;
    let burstTriggered = false;
    const fx = registerEffect(0.50, (p, dt) => {
      shellMat.uniforms.uTime.value = _elapsed;
      castCircle.rotation.z += dt * 8.0;
      castCircle.material.opacity = Math.max(0, 1 - p * 2.5) * 0.85;

      // Surge forward quickly (0..0.15), then grind on target
      const moveT = Math.min(1, p / 0.15);
      const easeMove = 1 - Math.pow(1 - moveT, 2);
      rasenganGroup.position.set(
        startX + (targetPos.x - startX) * easeMove,
        1.05 + Math.sin(moveT * Math.PI) * 0.25,
        startZ + (targetPos.z - startZ) * easeMove
      );

      // Build compression then expand violently on burst
      const popScale = p < 0.15
        ? 0.65 + (p / 0.15) * 0.45
        : p < 0.72
          ? 1.10 + Math.sin(_elapsed * 32) * 0.08
          : 1.10 + ((p - 0.72) / 0.28) * 0.75;
      rasenganGroup.scale.setScalar(Math.max(0.4, popScale));

      const spinBoost = 1.0 + p * 0.85;
      for (const cr of chakraRings) {
        cr.mesh.rotation.x += dt * cr.sx * spinBoost;
        cr.mesh.rotation.y += dt * cr.sy * spinBoost;
        cr.mesh.rotation.z += dt * cr.sz * spinBoost;
      }
      shellMesh.rotation.y += dt * 24.0 * spinBoost;
      shellMesh.rotation.x += dt * 15.0 * spinBoost;

      const gFade = p < 0.65 ? 1.0 : Math.max(0, 1 - (p - 0.65) / 0.35);
      shellMat.uniforms.uOpacity.value = gFade * 0.92;
      outerPressureOrb.material.opacity = gFade * 0.30;
      coreOrb.material.opacity = gFade;
      coreFlare.material.opacity = gFade * 0.95;
      ringMatWhite.opacity = gFade * 0.92;
      ringMatCyan.opacity = gFade * 0.92;

      if (p >= 0.15 && !sparked) {
        sparked = true;
        spawnMicroSpark(targetPos.x, 1.0, targetPos.z, 0x22d3ee, 6, 4.8, 0.30);
        spawnMicroSpark(targetPos.x, 1.15, targetPos.z, 0xffffff, 5, 4.2, 0.26);
      }
      if (p >= 0.68 && !burstTriggered) {
        burstTriggered = true;
        spawnMicroSpark(targetPos.x, 1.05, targetPos.z, 0x67e8f9, 7, 5.8, 0.30);
      }

      const shockP = Math.max(0, (p - 0.12) / 0.88);
      const r1 = 0.5 + shockP * Math.max(1.9, radius * 0.52);
      impactRing1.scale.set(r1, r1, 1);
      impactRing1.material.opacity = (1 - shockP) * 0.95;
      const r2 = 0.4 + shockP * Math.max(1.5, radius * 0.40);
      impactRing2.scale.set(r2, r2, 1);
      impactRing2.material.opacity = (1 - shockP) * 0.85;
    });
    if (!fx) return;

    const shellMat = acquirePlasmaMat(0x06b6d4, 0xecfeff, fx);
    const shellMesh = new THREE.Mesh(
      cachedGeo("vfx_s2_rasengan_shell", () => new THREE.SphereGeometry(0.54, 20, 16)),
      shellMat
    );

    rasenganGroup.add(coreOrb, shellMesh, outerPressureOrb, coreFlare);
    chakraRings.forEach((cr) => rasenganGroup.add(cr.mesh));
    fx.root.add(castCircle, rasenganGroup, impactRing1, impactRing2);
  }

  // ---------------------------------------------------------------------------
  // Stage 3: 심연의 수룡 (Abyssal Water Dragon - Surging Sea Torrent Dragon)
  // ---------------------------------------------------------------------------
  function playStage3(heroPos, targetPos, radius) {
    const heroCircle = makeCirclePlane("elem_circle", 0x38bdf8, 1.5, 0.82);
    heroCircle.position.set(heroPos.x, 0.08, heroPos.z);

    // 16-segment sinuous 3D Water Dragon with distinct dragon head, dorsal fins, and foam collars
    const segCount = 16;
    const dragonSegs = [];
    const orbGeo = cachedGeo("vfx_orb_geo", () => new THREE.SphereGeometry(1, 14, 12));
    const bodyMatHead = new THREE.MeshBasicMaterial({ color: 0x0ea5e9, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false });
    const bodyMatDeep = new THREE.MeshBasicMaterial({ color: 0x0284c7, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false });
    const bodyMatBright = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false });
    const dorsalGeo = cachedGeo("vfx_s3_dorsal", () => new THREE.ConeGeometry(0.11, 0.42, 4));
    const dorsalMat = new THREE.MeshBasicMaterial({
      color: 0xbae6fd,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const finRingMat = new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    for (let i = 0; i < segCount; i++) {
      const segGroup = new THREE.Group();
      const t = i / (segCount - 1);
      const r = i === 0 ? 0.50 : Math.max(0.12, 0.44 * (1 - t * 0.76));
      const bodyMat = i === 0 ? bodyMatHead : i % 2 === 0 ? bodyMatDeep : bodyMatBright;
      const body = new THREE.Mesh(orbGeo, bodyMat);
      body.scale.setScalar(r);
      segGroup.add(body);

      if (i === 0) {
        // Recognizable Dragon Head oriented along +Z (for lookAt alignment)
        const headFlare = makeFlareSprite(0xe0f2fe, 1.95, 0.98);
        const snoutMat = new THREE.MeshBasicMaterial({
          color: 0x38bdf8,
          transparent: true,
          opacity: 0.95,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const snout = new THREE.Mesh(
          cachedGeo("vfx_s3_snout", () => new THREE.ConeGeometry(0.32, 0.78, 8)),
          snoutMat
        );
        snout.rotation.x = Math.PI * 0.5;
        snout.position.set(0, 0.06, 0.52);

        const jaw = new THREE.Mesh(
          cachedGeo("vfx_s3_jaw", () => new THREE.ConeGeometry(0.24, 0.62, 7)),
          snoutMat
        );
        jaw.rotation.x = Math.PI * 0.5 + 0.28;
        jaw.position.set(0, -0.18, 0.44);

        const eyeGeo = cachedGeo("vfx_s3_eye", () => new THREE.SphereGeometry(0.085, 8, 8));
        const eyeMat = new THREE.MeshBasicMaterial({
          color: 0xffffff,
          transparent: true,
          opacity: 1.0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
        eyeL.position.set(-0.24, 0.18, 0.24);
        const eyeR = new THREE.Mesh(eyeGeo, eyeMat);
        eyeR.position.set(0.24, 0.18, 0.24);

        const hornGeo = cachedGeo("vfx_s3_horn", () => new THREE.ConeGeometry(0.095, 0.68, 6));
        const hornMat = new THREE.MeshBasicMaterial({
          color: 0xbae6fd,
          transparent: true,
          opacity: 0.95,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const hornL = new THREE.Mesh(hornGeo, hornMat);
        hornL.position.set(-0.24, 0.36, -0.18);
        hornL.rotation.set(-0.55, 0, 0.38);
        const hornR = new THREE.Mesh(hornGeo, hornMat);
        hornR.position.set(0.24, 0.36, -0.18);
        hornR.rotation.set(-0.55, 0, -0.38);

        const whiskerGeo = cachedGeo("vfx_s3_whisker", () => new THREE.CylinderGeometry(0.018, 0.008, 0.72, 5));
        const whiskerL = new THREE.Mesh(whiskerGeo, hornMat);
        whiskerL.position.set(-0.32, -0.04, 0.38);
        whiskerL.rotation.set(0.4, 0, 0.95);
        const whiskerR = new THREE.Mesh(whiskerGeo, hornMat);
        whiskerR.position.set(0.32, -0.04, 0.38);
        whiskerR.rotation.set(0.4, 0, -0.95);

        segGroup.add(headFlare, snout, jaw, eyeL, eyeR, hornL, hornR, whiskerL, whiskerR);
      } else {
        if (i % 2 === 0) {
          const dorsalFin = new THREE.Mesh(dorsalGeo, dorsalMat);
          dorsalFin.scale.setScalar(Math.max(0.4, 1 - t * 0.55));
          dorsalFin.position.set(0, r * 1.12, 0);
          dorsalFin.rotation.x = -0.35;
          segGroup.add(dorsalFin);
        }
        if (i % 3 === 0) {
          const finRing = new THREE.Mesh(
            cachedGeo(`vfx_s3_fin_${i}`, () => new THREE.TorusGeometry(r * 1.28, 0.038, 6, 16)),
            finRingMat
          );
          segGroup.add(finRing);
        }
      }
      dragonSegs.push({ group: segGroup, idx: i, baseR: r });
    }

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

    const waveRing3 = new THREE.Mesh(
      cachedGeo("vfx_ring_geo", () => new THREE.RingGeometry(0.75, 0.96, 32)),
      new THREE.MeshBasicMaterial({
        color: 0x0ea5e9,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    waveRing3.rotation.x = -Math.PI * 0.5;
    waveRing3.position.set(targetPos.x, 0.28, targetPos.z);

    const splashFlare = makeFlareSprite(0x7dd3fc, 2.4, 0);
    splashFlare.position.set(targetPos.x, 1.3, targetPos.z);

    // Parametric dragon path: rises in a tight spiral from abyss vortex, arcs high, then dives to devour target
    function evalDragonPos(s) {
      const clamped = Math.max(0, Math.min(1, s));
      const angle = clamped * Math.PI * 2.65;
      const spiralR = (1 - clamped) * 2.35 * Math.sin(clamped * Math.PI * 0.85 + 0.15);
      const y = clamped < 0.62
        ? Math.sin((clamped / 0.62) * Math.PI * 0.5) * 4.4
        : 4.4 * Math.cos(((clamped - 0.62) / 0.38) * Math.PI * 0.5) + 0.35;
      return {
        x: targetPos.x + Math.cos(angle) * spiralR,
        y,
        z: targetPos.z + Math.sin(angle) * spiralR,
      };
    }

    let devoured = false;
    let dropletTimer = 0;
    const fx = registerEffect(0.78, (p, dt) => {
      abyssMat.uniforms.uTime.value = _elapsed;
      geyserMat.uniforms.uTime.value = _elapsed;
      heroCircle.rotation.z += dt * 3.5;
      heroCircle.material.opacity = Math.max(0, 1 - p * 2.4) * 0.8;

      const abyssFade = p < 0.72 ? Math.min(1, p * 4.5) : Math.max(0, 1 - (p - 0.72) / 0.28);
      abyssMat.uniforms.uOpacity.value = abyssFade * 0.95;

      const headS = Math.min(1.18, p * 1.65);
      const segFade = p < 0.65 ? 1.0 : Math.max(0, 1 - (p - 0.65) / 0.35);
      for (const seg of dragonSegs) {
        const s = headS - seg.idx * 0.042;
        if (s < 0 || s > 1.08) {
          seg.group.visible = false;
          continue;
        }
        seg.group.visible = true;
        const pos = evalDragonPos(s);
        const nextPos = evalDragonPos(Math.min(1.08, s + 0.03));
        seg.group.position.set(pos.x, pos.y, pos.z);
        if (Math.hypot(nextPos.x - pos.x, nextPos.y - pos.y, nextPos.z - pos.z) > 0.001) {
          seg.group.lookAt(nextPos.x, nextPos.y, nextPos.z);
        }
        seg.group.scale.setScalar(segFade * (0.88 + Math.sin(_elapsed * 12 + seg.idx) * 0.10));

        if (seg.idx === 0 && !devoured) {
          dropletTimer += dt;
          if (dropletTimer >= 0.07) {
            dropletTimer = 0;
            spawnMicroSpark(pos.x, pos.y, pos.z, 0x38bdf8, 2, 3.0, 0.26);
            spawnMicroSpark(pos.x, pos.y, pos.z, 0xe0f2fe, 1, 2.4, 0.22);
          }
        }
      }

      if (headS >= 0.92 && !devoured) {
        devoured = true;
        geyserMesh.visible = true;
        spawnMicroSpark(targetPos.x, 1.0, targetPos.z, 0x38bdf8, 8, 5.2, 0.44);
        spawnMicroSpark(targetPos.x, 1.4, targetPos.z, 0xe0f2fe, 7, 5.6, 0.40);
      }
      if (devoured) {
        const gp = Math.min(1, Math.max(0, (p - 0.55) / 0.45));
        const gFade = 1 - Math.pow(gp, 1.5);
        geyserMat.uniforms.uOpacity.value = gFade * 0.95;
        const gs = 0.85 + Math.sin(gp * Math.PI) * 0.5;
        geyserMesh.scale.set(gs, 0.65 + gp * 0.65, gs);

        const r1 = 0.6 + gp * Math.max(2.3, radius * 0.68);
        waveRing1.scale.set(r1, r1, 1);
        waveRing1.material.opacity = gFade * 0.95;
        const r2 = 0.4 + gp * Math.max(1.8, radius * 0.52);
        waveRing2.scale.set(r2, r2, 1);
        waveRing2.material.opacity = gFade * 0.85;
        const r3 = 0.3 + gp * Math.max(1.3, radius * 0.38);
        waveRing3.scale.set(r3, r3, 1);
        waveRing3.material.opacity = gFade * 0.78;

        splashFlare.scale.setScalar(2.7 + gp * 1.5);
        splashFlare.material.opacity = gFade;
      }
    });
    if (!fx) return;

    const abyssMat = acquireVortexMat(0x0369a1, 0x38bdf8, fx);
    const abyssDisk = new THREE.Mesh(
      cachedGeo("vfx_s3_abyss", () => new THREE.CircleGeometry(2.35, 32)),
      abyssMat
    );
    abyssDisk.rotation.x = -Math.PI * 0.5;
    abyssDisk.position.set(targetPos.x, 0.09, targetPos.z);

    const geyserMat = acquirePlasmaMat(0x0284c7, 0xe0f2fe, fx);
    const geyserMesh = new THREE.Mesh(
      cachedGeo("vfx_s3_geyser", () => new THREE.CylinderGeometry(0.95, 0.55, 5.4, 16, 1, true)),
      geyserMat
    );
    geyserMesh.position.set(targetPos.x, 2.7, targetPos.z);
    geyserMesh.visible = false;

    fx.root.add(heroCircle, abyssDisk, geyserMesh, waveRing1, waveRing2, waveRing3, splashFlare);
    dragonSegs.forEach((s) => fx.root.add(s.group));
  }

  // ---------------------------------------------------------------------------
  // Stage 4: 천공의 뇌전선풍 (Heavenly Thunder Cyclone - Storm Tornado + 3 Lightning Bolts)
  // ---------------------------------------------------------------------------
  function playStage4(heroPos, targetPos, radius) {
    const heroCircle = makeCirclePlane("elem_circle", 0x38bdf8, 1.65, 0.85);
    heroCircle.position.set(heroPos.x, 0.08, heroPos.z);

    // 5-tier stacked funnel tornado rings (evolution of Stage 2 Gale Spiral)
    const tornadoRings = [];
    for (let i = 0; i < 5; i++) {
      const ratio = i / 4;
      const ringR = 0.68 + ratio * 1.45;
      const col = i % 2 === 0 ? 0x34d399 : 0x38bdf8;
      const mesh = new THREE.Mesh(
        cachedGeo(`vfx_s4_tr_${i}`, () => new THREE.TorusGeometry(ringR, 0.075 + ratio * 0.03, 7, 26)),
        new THREE.MeshBasicMaterial({
          color: col,
          transparent: true,
          opacity: 0.9,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      mesh.rotation.x = Math.PI * 0.5 + (i % 2 === 0 ? 0.14 : -0.14);
      mesh.position.set(targetPos.x, 0.45 + i * 1.45, targetPos.z);
      tornadoRings.push({ mesh, baseY: 0.45 + i * 1.45, spd: (i % 2 === 0 ? 1 : -1) * (11 + i * 2.5) });
    }

    // 3 jagged sky lightning bolts coiling around the cyclone funnel
    const coreMat = new THREE.MeshBasicMaterial({
      color: 0xfef9c3,
      transparent: true,
      opacity: 1.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const auraMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const boltGroup = new THREE.Group();
    const ySteps = [8.2, 6.6, 5.0, 3.4, 1.8, 0.25];
    for (let b = 0; b < 3; b++) {
      const baseAng = (b / 3) * Math.PI * 2;
      const pts = ySteps.map((yy, idx) => {
        if (idx === ySteps.length - 1) return new THREE.Vector3(targetPos.x, yy, targetPos.z);
        const swirlR = (idx === 0 ? 1.5 : 0.45 + (1 - idx / ySteps.length) * 1.35);
        const ang = baseAng + idx * 0.95;
        return new THREE.Vector3(
          targetPos.x + Math.cos(ang) * swirlR + (Math.random() - 0.5) * 0.45,
          yy,
          targetPos.z + Math.sin(ang) * swirlR + (Math.random() - 0.5) * 0.45
        );
      });
      for (let i = 0; i < pts.length - 1; i++) {
        boltGroup.add(buildBoltSegmentMesh(pts[i], pts[i + 1], b === 0 ? 0.095 : 0.065, coreMat));
        boltGroup.add(buildBoltSegmentMesh(pts[i], pts[i + 1], b === 0 ? 0.22 : 0.15, auraMat));
      }
    }

    const impactFlash = makeFlareSprite(0xfef08a, 3.0, 1.0);
    impactFlash.position.set(targetPos.x, 1.1, targetPos.z);

    const shock1 = new THREE.Mesh(
      cachedGeo("vfx_ring_geo", () => new THREE.RingGeometry(0.75, 0.96, 32)),
      new THREE.MeshBasicMaterial({ color: 0xfde047, side: THREE.DoubleSide, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    shock1.rotation.x = -Math.PI * 0.5;
    shock1.position.set(targetPos.x, 0.14, targetPos.z);

    const shock2 = new THREE.Mesh(
      cachedGeo("vfx_ring_geo", () => new THREE.RingGeometry(0.75, 0.96, 32)),
      new THREE.MeshBasicMaterial({ color: 0x34d399, side: THREE.DoubleSide, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    shock2.rotation.x = -Math.PI * 0.5;
    shock2.position.set(targetPos.x, 0.22, targetPos.z);

    spawnMicroSpark(targetPos.x, 0.9, targetPos.z, 0xfde047, 6, 5.2, 0.42);
    spawnMicroSpark(targetPos.x, 1.2, targetPos.z, 0x34d399, 5, 4.8, 0.38);

    const fx = registerEffect(0.70, (p, dt) => {
      cycloneMat.uniforms.uTime.value = _elapsed;
      skyVortexMat.uniforms.uTime.value = _elapsed;
      heroCircle.rotation.z += dt * 5.0;
      heroCircle.material.opacity = Math.max(0, 1 - p * 2.5) * 0.85;

      const fade = 1 - Math.pow(p, 1.7);
      const strobe = p < 0.45 ? (Math.sin(p * 82) > -0.25 ? 1.0 : 0.4) : Math.max(0, 1 - (p - 0.45) / 0.55);

      cycloneMat.uniforms.uOpacity.value = fade * 0.88;
      cycloneMesh.rotation.y += dt * 9.0;
      const cScale = 0.85 + Math.sin(p * Math.PI) * 0.35;
      cycloneMesh.scale.set(cScale, 1, cScale);

      skyVortexMat.uniforms.uOpacity.value = fade * 0.92;

      for (const tr of tornadoRings) {
        tr.mesh.rotation.z += dt * tr.spd;
        tr.mesh.position.y = tr.baseY + Math.sin(_elapsed * 14 + tr.baseY) * 0.15;
        tr.mesh.material.opacity = fade * 0.9;
      }

      coreMat.opacity = strobe;
      auraMat.opacity = strobe * 0.78;
      boltGroup.rotation.y += dt * 4.0;
      impactFlash.material.opacity = strobe;
      impactFlash.scale.setScalar(2.6 + Math.sin(p * Math.PI) * 1.4);

      const s1 = 0.6 + p * Math.max(2.4, radius * 0.75);
      shock1.scale.set(s1, s1, 1);
      shock1.material.opacity = fade * 0.95;
      const s2 = 0.4 + p * Math.max(2.0, radius * 0.6);
      shock2.scale.set(s2, s2, 1);
      shock2.material.opacity = fade * 0.85;
    });
    if (!fx) {
      coreMat.dispose();
      auraMat.dispose();
      return;
    }

    const cycloneMat = acquirePlasmaMat(0x38bdf8, 0xfef9c3, fx);
    const cycloneMesh = new THREE.Mesh(
      cachedGeo("vfx_s4_cyclone", () => new THREE.CylinderGeometry(1.75, 0.42, 7.6, 18, 1, true)),
      cycloneMat
    );
    cycloneMesh.position.set(targetPos.x, 3.85, targetPos.z);

    const skyVortexMat = acquireVortexMat(0x1d4ed8, 0x38bdf8, fx);
    const skyVortex = new THREE.Mesh(
      cachedGeo("vfx_s4_sky", () => new THREE.CircleGeometry(2.6, 28)),
      skyVortexMat
    );
    skyVortex.rotation.x = Math.PI * 0.5;
    skyVortex.position.set(targetPos.x, 8.0, targetPos.z);

    fx.root.add(heroCircle, skyVortex, cycloneMesh, boltGroup, impactFlash, shock1, shock2);
    tornadoRings.forEach((tr) => fx.root.add(tr.mesh));
  }

  // ---------------------------------------------------------------------------
  // Stage 5: 성운의 붕괴 (Nebula Collapse - Cosmic Meteor Strike from Space Rift)
  // ---------------------------------------------------------------------------
  function playStage5(heroPos, targetPos, radius) {
    const heroCircle = makeCirclePlane("arcane_circle", 0xc084fc, 1.9, 0.85);
    heroCircle.position.set(heroPos.x, 0.08, heroPos.z);

    // Main Cosmic Meteor + Glowing Nebula Crust + 2 Companion Shards
    const meteorGroup = new THREE.Group();
    const rockMat = new THREE.MeshStandardMaterial({
      color: 0x3b0764,
      emissive: 0xe11d48,
      emissiveIntensity: 0.9,
      roughness: 0.55,
      metalness: 0.25,
      transparent: true,
      opacity: 1.0,
    });
    const rockMesh = new THREE.Mesh(
      cachedGeo("vfx_s5_meteor_rock", () => new THREE.DodecahedronGeometry(0.95, 1)),
      rockMat
    );
    const crustMesh = new THREE.Mesh(
      cachedGeo("vfx_s5_meteor_crust", () => new THREE.DodecahedronGeometry(1.12, 1)),
      new THREE.MeshBasicMaterial({
        color: 0xe879f9,
        transparent: true,
        opacity: 0.48,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const meteorFlare = makeFlareSprite(0xf43f5e, 3.0, 0.95);
    meteorGroup.add(rockMesh, crustMesh, meteorFlare);

    // Start high & offset diagonally from a space nebula rift
    const startPos = new THREE.Vector3(targetPos.x - 4.8, 12.5, targetPos.z - 2.6);
    const endPos = new THREE.Vector3(targetPos.x, 0.35, targetPos.z);
    const fallDir = new THREE.Vector3().subVectors(endPos, startPos).normalize();

    const groundCircle = makeCirclePlane("arcane_circle", 0xe879f9, Math.max(2.4, radius * 0.85), 0);
    groundCircle.position.set(targetPos.x, 0.10, targetPos.z);

    const impactFlare = makeFlareSprite(0xfef08a, 4.4, 0);
    impactFlare.position.set(targetPos.x, 1.2, targetPos.z);

    const shockColors = [0xe879f9, 0xf43f5e, 0xfacc15];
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
    const fallRatio = 0.56;
    const fx = registerEffect(1.28, (p, dt) => {
      riftMat.uniforms.uTime.value = _elapsed;
      tailMat.uniforms.uTime.value = _elapsed;
      heroCircle.rotation.z += dt * 3.0;
      heroCircle.material.opacity = Math.max(0, 1 - p * 2.2) * 0.85;

      const riftFade = 1 - Math.pow(p, 2.0);
      riftMat.uniforms.uOpacity.value = riftFade * 0.95;

      const fallP = Math.min(1, p / fallRatio);
      if (fallP < 1) {
        // Smooth, visible gravitational meteor drop all the way down to target
        const ease = Math.pow(fallP, 1.55);
        meteorGroup.position.lerpVectors(startPos, endPos, ease);
        rockMesh.rotation.x += dt * 6.5;
        rockMesh.rotation.y += dt * 5.0;
        crustMesh.rotation.y -= dt * 5.5;
        tailMat.uniforms.uOpacity.value = 0.92;
        trailCd -= dt;
        if (trailCd <= 0) {
          trailCd = 0.032;
          spawnMicroSpark(meteorGroup.position.x, meteorGroup.position.y, meteorGroup.position.z, 0xe879f9, 2, 2.4, 0.28);
          spawnMicroSpark(meteorGroup.position.x, meteorGroup.position.y, meteorGroup.position.z, 0xf97316, 1, 2.0, 0.24);
        }
      } else {
        const impP = (p - fallRatio) / (1 - fallRatio);
        if (!impacted) {
          impacted = true;
          meteorGroup.position.copy(endPos);
          spawnMicroSpark(targetPos.x, 1.0, targetPos.z, 0xe879f9, 8, 6.2, 0.50);
          spawnMicroSpark(targetPos.x, 1.2, targetPos.z, 0xf43f5e, 6, 5.8, 0.45);
          spawnMicroSpark(targetPos.x, 1.4, targetPos.z, 0xfef08a, 6, 6.6, 0.42);
        }
        if (impP < 0.14) {
          const shrinkP = impP / 0.14;
          meteorGroup.visible = true;
          meteorGroup.position.set(endPos.x, endPos.y - shrinkP * 0.20, endPos.z);
          meteorGroup.scale.setScalar(1.0 - shrinkP * 0.85);
          tailMat.uniforms.uOpacity.value = 0.92 * (1 - shrinkP);
        } else {
          meteorGroup.visible = false;
        }
        const impFade = 1 - Math.pow(impP, 1.55);

        groundCircle.rotation.z -= dt * 2.6;
        groundCircle.material.opacity = impFade * 0.95;
        const gcScale = (0.75 + Math.min(1, impP * 2.2) * 0.45) * Math.max(2.4, radius * 0.85);
        groundCircle.scale.set(gcScale, gcScale, 1);

        impactFlare.scale.setScalar(3.6 + impP * 3.0);
        impactFlare.material.opacity = impFade;

        shocks.forEach((sh, idx) => {
          const sp = Math.max(0, impP - idx * 0.08) / (1 - idx * 0.08);
          const s = 0.6 + sp * (radius * (0.95 + idx * 0.22));
          sh.scale.set(s, s, 1);
          sh.material.opacity = impP > idx * 0.08 ? (1 - sp) * 0.95 : 0;
        });
      }
    });
    if (!fx) return;

    // Sky Nebula Rift Portal where the meteor emerges
    const riftMat = acquireVortexMat(0x4c1d95, 0xf43f5e, fx);
    const riftDisk = new THREE.Mesh(
      cachedGeo("vfx_s5_rift", () => new THREE.CircleGeometry(2.9, 32)),
      riftMat
    );
    riftDisk.rotation.x = Math.PI * 0.5;
    riftDisk.position.copy(startPos).add(new THREE.Vector3(0, 0.4, 0));

    // Fiery Nebula Plasma Meteor Tail pointing opposite the fall vector
    const tailMat = acquirePlasmaMat(0xc026d3, 0xfef08a, fx);
    const tailCone = new THREE.Mesh(
      cachedGeo("vfx_s5_tail", () => new THREE.ConeGeometry(1.15, 4.2, 14, 1, true)),
      tailMat
    );
    const oppDir = fallDir.clone().negate();
    tailCone.position.copy(oppDir).multiplyScalar(1.85);
    if (UP_VEC) {
      tailCone.quaternion.setFromUnitVectors(UP_VEC, oppDir);
    }
    meteorGroup.add(tailCone);

    fx.root.add(heroCircle, riftDisk, meteorGroup, groundCircle, impactFlare);
    shocks.forEach((sh) => fx.root.add(sh));
  }

  // ---------------------------------------------------------------------------
  // Stage 6: Genesis Alchemy (3-Axis Astrolabe + Mini Planet + Supernova Dome)
  // ---------------------------------------------------------------------------
  function playStage6(heroPos, targetPos, radius) {
    const heroCircle = makeCirclePlane("arcane_circle", 0xfacc15, 2.5, 0.95);
    heroCircle.position.set(heroPos.x, 0.08, heroPos.z);
    const heroFlare = makeFlareSprite(0xfef08a, 2.6, 0.95);
    heroFlare.position.set(heroPos.x, 1.8, heroPos.z);

    // 3-Axis Intersecting Astrolabe Rings at (targetPos.x, 3.8, targetPos.z)
    const astroGroup = new THREE.Group();
    astroGroup.position.set(targetPos.x, 3.8, targetPos.z);
    const axisPlanes = [
      { rot: [0, 0, 0], color: 0xfacc15, spd: [0, 2.8, 0] },
      { rot: [Math.PI * 0.5, 0, 0], color: 0xc084fc, spd: [2.6, 0, 1.2] },
      { rot: [0, 0, Math.PI * 0.5], color: 0x38bdf8, spd: [1.4, 2.2, 2.8] },
    ].map((cfg) => {
      const m = makeCirclePlane("arcane_circle", cfg.color, 4.5, 0.9);
      m.rotation.set(cfg.rot[0], cfg.rot[1], cfg.rot[2]);
      astroGroup.add(m);
      return { mesh: m, spd: cfg.spd };
    });

    // Mini Genesis Planet + Saturn Ring + 6 Orbiting Satellites
    const planetGroup = new THREE.Group();
    planetGroup.position.set(targetPos.x, 3.8, targetPos.z);
    const corePlanet = makeOrb(0xfef08a, 0.65);
    const saturnRing = new THREE.Mesh(
      cachedGeo("vfx_s6_saturn", () => new THREE.TorusGeometry(1.25, 0.08, 8, 28)),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.9, roughness: 0.18, emissive: 0xf59e0b, emissiveIntensity: 0.65, transparent: true, opacity: 0.95 })
    );
    saturnRing.rotation.set(Math.PI * 0.38, 0.4, 0.2);
    planetGroup.add(corePlanet, saturnRing);

    const satellites = [];
    const satColors = [0xfef08a, 0x38bdf8, 0xe879f9, 0xfb7185, 0x4ade80, 0xfacc15];
    for (let i = 0; i < 6; i++) {
      const sp = makeFlareSprite(satColors[i], 0.85, 0.95);
      const ang = (i / 6) * Math.PI * 2;
      sp.position.set(Math.cos(ang) * 1.75, Math.sin(ang * 2) * 0.35, Math.sin(ang) * 1.75);
      planetGroup.add(sp);
      satellites.push({ sp, ang });
    }

    let exploded = false;
    const fx = registerEffect(1.05, (p, dt) => {
      const elapsed = p * 1.05;
      domeMat.uniforms.uTime.value = _elapsed;

      heroCircle.rotation.z += dt * 3.5;
      heroCircle.material.opacity = Math.max(0, 1 - p * 2.0) * 0.9;
      heroFlare.material.opacity = Math.max(0, 1 - p * 2.4);

      const fade = 1 - Math.pow(p, 2.2);
      for (const ap of axisPlanes) {
        ap.mesh.rotation.x += dt * ap.spd[0];
        ap.mesh.rotation.y += dt * ap.spd[1];
        ap.mesh.rotation.z += dt * ap.spd[2];
        ap.mesh.material.opacity = fade * 0.9;
      }

      groundCircle.rotation.z -= dt * 2.0;
      groundCircle.material.opacity = fade * 0.85;

      if (elapsed < 0.25) {
        const cp = elapsed / 0.25;
        planetGroup.scale.setScalar(0.15 + cp * 1.05);
        planetGroup.rotation.y += dt * 5.0;
      } else {
        if (!exploded) {
          exploded = true;
          domeMesh.visible = true;
          for (const c of satColors) {
            spawnMicroSpark(targetPos.x, 3.4, targetPos.z, c, 3, 8.5, 0.65);
          }
        }
        const dp = (elapsed - 0.25) / 0.80;
        domeMat.uniforms.uProgress.value = dp;
        const domeR = 1.5 + dp * Math.max(18.0, radius);
        domeMesh.scale.setScalar(domeR);
        planetGroup.rotation.y += dt * 6.5;
        planetGroup.scale.setScalar(Math.max(0.01, (1 - dp) * 1.2));
        corePlanet.material.opacity = 1 - dp;
        saturnRing.material.opacity = 1 - dp;
        satellites.forEach((s) => { s.sp.material.opacity = 1 - dp; });
      }
    });
    if (!fx) return;

    // Supernova Shockwave Dome
    const domeMat = acquireDomeMat(fx);
    const domeMesh = new THREE.Mesh(
      cachedGeo("vfx_s6_dome", () => new THREE.SphereGeometry(1, 24, 18)),
      domeMat
    );
    domeMesh.position.set(targetPos.x, 3.0, targetPos.z);
    domeMesh.visible = false;

    const groundCircle = makeCirclePlane("arcane_circle", 0xfacc15, 10.0, 0.85);
    groundCircle.position.set(targetPos.x, 0.11, targetPos.z);

    fx.root.add(heroCircle, heroFlare, astroGroup, planetGroup, domeMesh, groundCircle);
  }

  // ---------------------------------------------------------------------------
  // Public API
  // ---------------------------------------------------------------------------
  function castStageSkill(stage, heroPos, targetPos, radius = 2.0, extraTargets = []) {
    init();
    const s = Math.max(1, Math.min(6, Math.floor(Number(stage) || 1)));
    const hp = { x: heroPos ? heroPos.x : 0, z: heroPos ? heroPos.z : 0 };
    const tp = { x: targetPos ? targetPos.x : hp.x + 4, z: targetPos ? targetPos.z : hp.z };

    if (s === 1) playStage1(hp, tp, radius);
    else if (s === 2) playStage2(hp, tp, radius);
    else if (s === 3) playStage3(hp, tp, radius);
    else if (s === 4) playStage4(hp, tp, radius, extraTargets);
    else if (s === 5) playStage5(hp, tp, radius);
    else playStage6(hp, tp, radius);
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

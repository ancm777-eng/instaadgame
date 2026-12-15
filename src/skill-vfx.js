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
  // Stage 1: Basic Elemental Combination (4-Element Circle + Bezier Guided Orbs)
  // ---------------------------------------------------------------------------
  function playStage1(heroPos, targetPos, radius) {
    const elemColors = [0xef4444, 0x3b82f6, 0x22c55e, 0xfacc15];
    const castCircle = makeCirclePlane("elem_circle", 0x67e8f9, 1.5, 0.85);
    castCircle.position.set(heroPos.x, 0.08, heroPos.z);

    const orbs = elemColors.map((c, idx) => {
      const g = new THREE.Group();
      const sphere = makeOrb(c, 0.19);
      const flare = makeFlareSprite(c, 0.95, 0.9);
      g.add(sphere);
      g.add(flare);
      const sideAngle = ((idx - 1.5) * 0.65);
      const midX = (heroPos.x + targetPos.x) * 0.5 + Math.sin(sideAngle) * 2.4;
      const midZ = (heroPos.z + targetPos.z) * 0.5 + Math.cos(sideAngle) * 2.1 * (idx % 2 === 0 ? 1 : -1);
      const midY = 2.0 + (idx % 2) * 0.9;
      return {
        group: g,
        color: c,
        sx: heroPos.x + Math.cos(idx * 1.57) * 0.7,
        sy: 0.9,
        sz: heroPos.z + Math.sin(idx * 1.57) * 0.7,
        cx: midX,
        cy: midY,
        cz: midZ,
        trailCd: 0,
      };
    });

    const impactRing = makeCirclePlane("elem_circle", 0xfde047, 0.4, 0);
    impactRing.position.set(targetPos.x, 0.09, targetPos.z);
    const impactFlare = makeFlareSprite(0xfef08a, 0.2, 0);
    impactFlare.position.set(targetPos.x, 1.1, targetPos.z);

    let impacted = false;
    const fx = registerEffect(0.55, (p, dt) => {
      // Cast circle (0..0.45s)
      const castP = Math.min(1, (p * 0.55) / 0.45);
      castCircle.rotation.z += dt * 3.5;
      castCircle.material.opacity = (1 - castP) * 0.85;

      // Bezier flight (0..0.22s -> p in 0..0.40)
      const flyP = Math.min(1, p / 0.40);
      if (flyP < 1) {
        const u = 1 - flyP;
        for (const o of orbs) {
          o.group.position.set(
            u * u * o.sx + 2 * u * flyP * o.cx + flyP * flyP * targetPos.x,
            u * u * o.sy + 2 * u * flyP * o.cy + flyP * flyP * 1.0,
            u * u * o.sz + 2 * u * flyP * o.cz + flyP * flyP * targetPos.z
          );
          o.trailCd -= dt;
          if (o.trailCd <= 0) {
            o.trailCd = 0.045;
            spawnMicroSpark(o.group.position.x, o.group.position.y, o.group.position.z, o.color, 1, 0.9, 0.20);
          }
        }
      } else {
        if (!impacted) {
          impacted = true;
          for (const o of orbs) o.group.visible = false;
          elemColors.forEach((c) => spawnMicroSpark(targetPos.x, 1.0, targetPos.z, c, 3, 3.6, 0.34));
        }
        const impP = (p - 0.40) / 0.60;
        const rNow = Math.max(0.55, radius * (0.65 + impP * 0.85));
        impactRing.scale.set(rNow, rNow, 1);
        impactRing.rotation.z -= dt * 4.5;
        impactRing.material.opacity = (1 - impP) * 0.98;
        const flScale = 3.4 * (1 - impP * 0.45);
        impactFlare.scale.set(flScale, flScale, 1);
        impactFlare.material.opacity = (1 - impP) * 0.98;
      }
    });
    if (!fx) return;
    fx.root.add(castCircle);
    orbs.forEach((o) => fx.root.add(o.group));
    fx.root.add(impactRing);
    fx.root.add(impactFlare);
  }

  // ---------------------------------------------------------------------------
  // Stage 2: Multi-Element Amplification (Double Helix + Tornado + Stardust)
  // ---------------------------------------------------------------------------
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
  // Stage 2: Thunderbolt Alchemy (⚡ Zigzag Lightning Strike + Forked Branches)
  // ---------------------------------------------------------------------------
  function playStage2(heroPos, targetPos, radius) {
    const castCircle = makeCirclePlane("elem_circle", 0x38bdf8, 1.55, 0.88);
    castCircle.position.set(heroPos.x, 0.09, heroPos.z);

    const wandFlare = makeFlareSprite(0xfef08a, 1.6, 0.95);
    wandFlare.position.set(heroPos.x, 1.25, heroPos.z);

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
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const boltGroup = new THREE.Group();
    const ySteps = [9.2, 7.6, 6.0, 4.4, 2.8, 1.4, 0.25];
    const pts = ySteps.map((yy, idx) => {
      if (idx === ySteps.length - 1) return new THREE.Vector3(targetPos.x, yy, targetPos.z);
      const jitter = idx === 0 ? 0.25 : 0.78;
      return new THREE.Vector3(
        targetPos.x + (Math.random() - 0.5) * 2 * jitter,
        yy,
        targetPos.z + (Math.random() - 0.5) * 2 * jitter
      );
    });
    for (let i = 0; i < pts.length - 1; i++) {
      boltGroup.add(buildBoltSegmentMesh(pts[i], pts[i + 1], 0.095, coreMat));
      boltGroup.add(buildBoltSegmentMesh(pts[i], pts[i + 1], 0.22, auraMat));
    }
    // 2 jagged lightning forks branching from middle joints
    [2, 3].forEach((jointIdx, bi) => {
      const origin = pts[jointIdx];
      const sideSign = bi === 0 ? -1 : 1;
      const mid = new THREE.Vector3(
        origin.x + sideSign * (0.75 + Math.random() * 0.45),
        origin.y - 1.0,
        origin.z + (Math.random() - 0.5) * 0.8
      );
      const tip = new THREE.Vector3(
        mid.x + sideSign * (0.55 + Math.random() * 0.45),
        mid.y - 1.15,
        mid.z + (Math.random() - 0.5) * 0.7
      );
      boltGroup.add(buildBoltSegmentMesh(origin, mid, 0.055, coreMat));
      boltGroup.add(buildBoltSegmentMesh(mid, tip, 0.04, coreMat));
      boltGroup.add(buildBoltSegmentMesh(origin, mid, 0.13, auraMat));
    });

    const impactFlash = makeFlareSprite(0x7dd3fc, 2.6, 1.0);
    impactFlash.position.set(targetPos.x, 0.85, targetPos.z);

    const impactRing = makeCirclePlane("elem_circle", 0x38bdf8, Math.max(1.4, radius * 0.7), 0.95);
    impactRing.position.set(targetPos.x, 0.11, targetPos.z);

    const shockMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const shockRing = new THREE.Mesh(cachedGeo("vfx_ring_geo", () => new THREE.RingGeometry(0.75, 0.96, 28)), shockMat);
    shockRing.rotation.x = -Math.PI * 0.5;
    shockRing.position.set(targetPos.x, 0.14, targetPos.z);

    spawnMicroSpark(targetPos.x, 0.65, targetPos.z, 0x38bdf8, 6, 4.4, 0.32);
    spawnMicroSpark(targetPos.x, 0.85, targetPos.z, 0xfef08a, 5, 4.8, 0.30);

    const fx = registerEffect(0.46, (p, dt) => {
      castCircle.rotation.z += dt * 4.5;
      castCircle.material.opacity = Math.max(0, 1 - p * 2.5) * 0.85;
      wandFlare.material.opacity = Math.max(0, 1 - p * 3.0);

      // Authentic electric flicker strobe before fade
      const strobe = p < 0.35 ? (Math.sin(p * 75) > -0.2 ? 1.0 : 0.45) : Math.max(0, 1 - (p - 0.35) / 0.65);
      coreMat.opacity = strobe;
      auraMat.opacity = strobe * 0.72;
      impactFlash.material.opacity = strobe;
      impactFlash.scale.setScalar(2.4 + Math.sin(p * Math.PI) * 1.1);
      impactRing.rotation.z -= dt * 6.0;
      impactRing.material.opacity = Math.max(0, 1 - p) * 0.88;

      const rs = 0.55 + p * 1.9;
      shockRing.scale.set(rs, rs, 1);
      shockMat.opacity = Math.max(0, 1 - p * 1.25) * 0.9;
    });
    if (!fx) {
      coreMat.dispose();
      auraMat.dispose();
      shockMat.dispose();
      return;
    }
    fx.root.add(castCircle, wandFlare, boltGroup, impactFlash, impactRing, shockRing);
  }

  // ---------------------------------------------------------------------------
  // Stage 3: Golden Alchemy (Golden Circle + 5 Interlocking PBR 3D Gold Gears)
  // ---------------------------------------------------------------------------
  function playStage3(heroPos, targetPos, radius) {
    const heroCircle = makeCirclePlane("gold_circle", 0xfacc15, 1.8, 0.9);
    heroCircle.position.set(heroPos.x, 0.08, heroPos.z);

    // Ground Energy Line connecting hero -> target
    const dx = targetPos.x - heroPos.x;
    const dz = targetPos.z - heroPos.z;
    const dist = Math.hypot(dx, dz) || 1;

    const goldCircle = makeCirclePlane("gold_circle", 0xfacc15, radius, 0.95);
    goldCircle.position.set(targetPos.x, 0.10, targetPos.z);

    // 5 Interlocking PBR Gold Gears
    const gearSpecs = [
      { ox: 0, oz: 0, r: 1.05, spd: 4.5 },
      { ox: -1.4, oz: 0.7, r: 0.72, spd: -5.8 },
      { ox: 1.4, oz: -0.7, r: 0.72, spd: -5.8 },
      { ox: -0.9, oz: -1.35, r: 0.62, spd: 6.4 },
      { ox: 0.9, oz: 1.35, r: 0.62, spd: 6.4 },
    ];
    const gears = gearSpecs.map((gs) => {
      const mat = new THREE.MeshStandardMaterial({
        color: 0xfbbf24,
        metalness: 0.90,
        roughness: 0.20,
        emissive: 0xd97706,
        emissiveIntensity: 0.38,
        transparent: true,
        opacity: 0.95,
      });
      const mesh = new THREE.Mesh(getGearGeometry(gs.r, gs.r * 0.36, 10, 0.10), mat);
      mesh.position.set(targetPos.x + gs.ox, 0.18, targetPos.z + gs.oz);
      return { mesh, spd: gs.spd, baseOx: gs.ox, baseOz: gs.oz };
    });

    // Double Shockwave Rings
    const shock1 = new THREE.Mesh(
      cachedGeo("vfx_ring_geo", () => new THREE.RingGeometry(0.75, 0.96, 32)),
      new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    shock1.rotation.x = -Math.PI * 0.5;
    shock1.position.set(targetPos.x, 0.14, targetPos.z);

    const shock2 = new THREE.Mesh(
      cachedGeo("vfx_ring_geo", () => new THREE.RingGeometry(0.75, 0.96, 32)),
      new THREE.MeshBasicMaterial({ color: 0xfef08a, side: THREE.DoubleSide, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    shock2.rotation.x = -Math.PI * 0.5;
    shock2.position.set(targetPos.x, 0.18, targetPos.z);

    spawnMicroSpark(targetPos.x, 0.9, targetPos.z, 0xfacc15, 6, 4.5, 0.5);

    const fx = registerEffect(0.72, (p, dt) => {
      lineMat.uniforms.uTime.value = _elapsed;
      lineMat.uniforms.uOpacity.value = Math.max(0, 1 - p * 3.0);
      heroCircle.rotation.z += dt * 3.0;
      heroCircle.material.opacity = Math.max(0, 1 - p * 2.4) * 0.85;

      const fade = 1 - Math.pow(p, 1.7);
      const expand = 0.55 + Math.min(1, p * 2.8) * 0.45;
      goldCircle.scale.set(radius * expand, radius * expand, 1);
      goldCircle.rotation.z -= dt * 3.2;
      goldCircle.material.opacity = fade * 0.95;

      for (const g of gears) {
        g.mesh.rotation.y += dt * g.spd;
        g.mesh.position.y = 0.22 + p * 1.45;
        g.mesh.position.x = targetPos.x + g.baseOx * (1 + p * 0.55);
        g.mesh.position.z = targetPos.z + g.baseOz * (1 + p * 0.55);
        g.mesh.material.opacity = fade;
      }

      const s1 = 0.5 + p * radius * 1.05;
      shock1.scale.set(s1, s1, 1);
      shock1.material.opacity = (1 - p) * 0.9;
      const p2 = Math.max(0, p - 0.15) / 0.85;
      const s2 = 0.4 + p2 * radius * 0.95;
      shock2.scale.set(s2, s2, 1);
      shock2.material.opacity = p > 0.15 ? (1 - p2) * 0.85 : 0;
    });
    if (!fx) return;

    const lineMat = acquirePlasmaMat(0xf59e0b, 0xfef08a, fx);
    const lineMesh = new THREE.Mesh(
      cachedGeo("vfx_s3_line", () => new THREE.CylinderGeometry(0.16, 0.16, 1, 8, 1, true)),
      lineMat
    );
    lineMesh.position.set((heroPos.x + targetPos.x) * 0.5, 0.22, (heroPos.z + targetPos.z) * 0.5);
    lineMesh.scale.set(1, dist, 1);
    lineMesh.rotation.order = "YXZ";
    lineMesh.rotation.y = Math.atan2(dx, dz);
    lineMesh.rotation.x = Math.PI * 0.5;

    fx.root.add(heroCircle, lineMesh, goldCircle, shock1, shock2);
    gears.forEach((g) => fx.root.add(g.mesh));
  }

  // ---------------------------------------------------------------------------
  // Stage 4: Sage's Alchemy (Single-Target Crimson Signal + 3 Focused Prism Beams)
  // ---------------------------------------------------------------------------
  function playStage4(heroPos, targetPos, radius) {
    const heroFlare = makeFlareSprite(0xff1e56, 2.2, 1.0);
    heroFlare.position.set(heroPos.x, 2.4, heroPos.z);

    const skyCircle = makeCirclePlane("arcane_circle", 0xf43f5e, 3.2, 0.9);
    skyCircle.position.set(targetPos.x, 8.0, targetPos.z);

    const groundCircle = makeCirclePlane("arcane_circle", 0xf43f5e, Math.max(1.5, radius * 0.72), 0.85);
    groundCircle.position.set(targetPos.x, 0.09, targetPos.z);

    const beamSpecs = [
      { dx: 0, dz: 0, color: 0xff2e63, delay: 0.0, rTop: 0.32, rBot: 0.48 },
      { dx: -0.55, dz: 0.32, color: 0x38bdf8, delay: 0.05, rTop: 0.18, rBot: 0.28 },
      { dx: 0.55, dz: -0.32, color: 0xfacc15, delay: 0.10, rTop: 0.18, rBot: 0.28 },
    ];

    const fx = registerEffect(0.68, (p, dt) => {
      const elapsed = p * 0.68;
      signalMat.uniforms.uTime.value = _elapsed;
      signalMat.uniforms.uOpacity.value = Math.max(0, 1 - p * 2.6);
      heroFlare.material.opacity = Math.max(0, 1 - p * 2.8);
      heroFlare.scale.setScalar(2.2 + p * 1.2);

      skyCircle.rotation.z += dt * 2.6;
      skyCircle.material.opacity = (1 - Math.pow(p, 1.8)) * 0.9;
      groundCircle.rotation.z -= dt * 2.2;
      groundCircle.material.opacity = (1 - Math.pow(p, 1.8)) * 0.85;

      for (const b of beams) {
        b.bMat.uniforms.uTime.value = _elapsed;
        const localT = elapsed - b.delay;
        if (localT >= 0) {
          if (!b.fired) {
            b.fired = true;
            b.mesh.visible = true;
            if (b.isMain) spawnMicroSpark(b.pt.x, 0.8, b.pt.z, b.color, 5, 4.0, 0.34);
          }
          const bp = Math.min(1, localT / 0.42);
          const fade = 1 - Math.pow(bp, 1.5);
          b.bMat.uniforms.uOpacity.value = fade;
          const wScale = 0.75 + Math.sin(bp * Math.PI) * 0.55;
          b.mesh.scale.set(wScale, 1, wScale);
          b.flare.material.opacity = fade;
          b.flare.scale.setScalar(2.1 * (0.7 + bp * 0.5));
        }
      }
    });
    if (!fx) return;

    const signalMat = acquirePlasmaMat(0xff1e56, 0xffe4e6, fx);
    const signalBeam = new THREE.Mesh(
      cachedGeo("vfx_s4_sig", () => new THREE.CylinderGeometry(0.18, 0.32, 7.6, 10, 1, true)),
      signalMat
    );
    signalBeam.position.set(heroPos.x, 6.2, heroPos.z);

    const beams = beamSpecs.map((spec, idx) => {
      const bMat = acquirePlasmaMat(spec.color, 0xffffff, fx);
      bMat.uniforms.uOpacity.value = 0;
      const mesh = new THREE.Mesh(
        cachedGeo(`vfx_s4_beam_${idx === 0 ? "main" : "side"}`, () => new THREE.CylinderGeometry(spec.rTop, spec.rBot, 8.2, 10, 1, true)),
        bMat
      );
      const px = targetPos.x + spec.dx;
      const pz = targetPos.z + spec.dz;
      mesh.position.set(px, 4.1, pz);
      mesh.visible = false;
      const flare = makeFlareSprite(spec.color, idx === 0 ? 2.2 : 1.5, 0);
      flare.position.set(px, 0.7, pz);
      return { mesh, bMat, flare, color: spec.color, pt: { x: px, z: pz }, delay: spec.delay, fired: false, isMain: idx === 0 };
    });

    fx.root.add(heroFlare, signalBeam, skyCircle, groundCircle);
    beams.forEach((b) => fx.root.add(b.mesh, b.flare));
  }

  // ---------------------------------------------------------------------------
  // Stage 5: Dimensional Transcendence (Vortex Portal + Mega Dual Plasma Pillar)
  // ---------------------------------------------------------------------------
  function playStage5(heroPos, targetPos, radius) {
    const heroCircle = makeCirclePlane("arcane_circle", 0x38bdf8, 2.0, 0.85);
    heroCircle.position.set(heroPos.x, 0.08, heroPos.z);

    let fired = false;
    const fx = registerEffect(0.90, (p, dt) => {
      const elapsed = p * 0.90;
      portalMat.uniforms.uTime.value = _elapsed;
      outerMat.uniforms.uTime.value = _elapsed;
      innerMat.uniforms.uTime.value = _elapsed;

      heroCircle.rotation.z += dt * 3.0;
      heroCircle.material.opacity = Math.max(0, 1 - p * 2.2) * 0.85;

      const fade = 1 - Math.pow(p, 2.0);
      portalMat.uniforms.uOpacity.value = fade;
      portalRim.material.opacity = fade;
      portalRim.rotation.z += dt * 3.0;

      if (elapsed < 0.18) {
        const cp = elapsed / 0.18;
        const u = 1 - cp;
        for (const o of pullOrbs) {
          const spinAng = o.ang + cp * 2.5;
          const rNow = 4.5 * u;
          o.mesh.position.set(
            targetPos.x + Math.cos(spinAng) * rNow,
            o.sy * u + 7.0 * cp,
            targetPos.z + Math.sin(spinAng) * rNow
          );
          o.mesh.scale.setScalar(0.26 * (1 - cp * 0.4));
        }
      } else {
        if (!fired) {
          fired = true;
          pullOrbs.forEach((o) => { o.mesh.visible = false; });
          outerPillar.visible = true;
          innerPillar.visible = true;
          spawnMicroSpark(targetPos.x, 1.2, targetPos.z, 0x38bdf8, 8, 5.5, 0.5);
          spawnMicroSpark(targetPos.x, 1.5, targetPos.z, 0xfef08a, 6, 6.0, 0.5);
        }
        const bp = (elapsed - 0.18) / 0.72;
        const bFade = 1 - Math.pow(bp, 1.6);
        outerMat.uniforms.uOpacity.value = bFade;
        innerMat.uniforms.uOpacity.value = bFade;
        const pulse = 1 + Math.sin(bp * Math.PI) * 0.3;
        outerPillar.scale.set(pulse, 1, pulse);
        innerPillar.scale.set(pulse, 1, pulse);

        groundCircle.rotation.z -= dt * 2.8;
        groundCircle.material.opacity = bFade * 0.92;
        const rs = 0.8 + bp * radius * 1.1;
        riftRing.scale.set(rs, rs, 1);
        riftRing.material.opacity = bFade * 0.9;
      }
    });
    if (!fx) return;

    // Sky Dimensional Vortex Portal at y = 7.0
    const portalMat = acquireVortexMat(0x7e22ce, 0x38bdf8, fx);
    const portalDisk = new THREE.Mesh(
      cachedGeo("vfx_s5_portal", () => new THREE.CircleGeometry(2.8, 32)),
      portalMat
    );
    portalDisk.rotation.x = Math.PI * 0.5;
    portalDisk.position.set(targetPos.x, 7.0, targetPos.z);

    const portalRim = new THREE.Mesh(
      cachedGeo("vfx_s5_portal_rim", () => new THREE.TorusGeometry(2.8, 0.11, 8, 32)),
      new THREE.MeshStandardMaterial({
        color: 0xfacc15,
        metalness: 0.90,
        roughness: 0.20,
        emissive: 0xd97706,
        emissiveIntensity: 0.45,
        transparent: true,
        opacity: 0.95,
      })
    );
    portalRim.rotation.x = Math.PI * 0.5;
    portalRim.position.set(targetPos.x, 7.0, targetPos.z);

    // 6 Elemental/Gold/Star Orbs pulled into the portal (0..0.18s)
    const pullColors = [0xef4444, 0x3b82f6, 0x22c55e, 0xfacc15, 0xd8b4fe, 0x38bdf8];
    const pullOrbs = pullColors.map((c, idx) => {
      const orb = makeOrb(c, 0.26);
      const ang = (idx / 6) * Math.PI * 2;
      return { mesh: orb, ang, sx: targetPos.x + Math.cos(ang) * 4.5, sy: 4.5 + (idx % 2) * 1.2, sz: targetPos.z + Math.sin(ang) * 4.5 };
    });

    // Dual-Core Mega Dimensional Light Pillar (0.18s..0.90s)
    const outerMat = acquirePlasmaMat(0xc084fc, 0x38bdf8, fx);
    const innerMat = acquirePlasmaMat(0xfef08a, 0xffffff, fx);
    const outerPillar = new THREE.Mesh(
      cachedGeo("vfx_s5_outer", () => new THREE.CylinderGeometry(1.05, 1.15, 7.0, 20, 1, true)),
      outerMat
    );
    outerPillar.position.set(targetPos.x, 3.5, targetPos.z);
    outerPillar.visible = false;

    const innerPillar = new THREE.Mesh(
      cachedGeo("vfx_s5_inner", () => new THREE.CylinderGeometry(0.48, 0.52, 7.0, 16, 1, true)),
      innerMat
    );
    innerPillar.position.set(targetPos.x, 3.5, targetPos.z);
    innerPillar.visible = false;

    const groundCircle = makeCirclePlane("arcane_circle", 0x38bdf8, radius, 0);
    groundCircle.position.set(targetPos.x, 0.10, targetPos.z);

    const riftRing = new THREE.Mesh(
      cachedGeo("vfx_ring_geo", () => new THREE.RingGeometry(0.75, 0.96, 32)),
      new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    riftRing.rotation.x = -Math.PI * 0.5;
    riftRing.position.set(targetPos.x, 0.15, targetPos.z);

    fx.root.add(heroCircle, portalDisk, portalRim, outerPillar, innerPillar, groundCircle, riftRing);
    pullOrbs.forEach((o) => fx.root.add(o.mesh));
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

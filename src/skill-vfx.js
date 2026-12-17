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
  // Stage 1: 홍련의 불씨 (Crimson Ember Seed - Pure 3D Flame Projectile)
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

    const coreGeo = cachedGeo("vfx_s1_core", () => new THREE.SphereGeometry(0.24, 10, 8));
    const shellGeo = cachedGeo("vfx_s1_shell", () => new THREE.DodecahedronGeometry(0.38, 1));
    const tailGeo = cachedGeo("vfx_s1_tail", () => new THREE.ConeGeometry(0.30, 1.25, 10, 1, true));

    const coreMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const shellMat = new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      emissive: 0xf97316,
      emissiveIntensity: 0.85,
      roughness: 0.4,
      flatShading: true,
      transparent: true,
      opacity: 0.92,
    });

    function createEmberSeed(tailMat) {
      const g = new THREE.Group();
      const core = new THREE.Mesh(coreGeo, coreMat);
      const shell = new THREE.Mesh(shellGeo, shellMat);
      const tail = new THREE.Mesh(tailGeo, tailMat);
      tail.position.y = 0.65;
      const tailPivot = new THREE.Group();
      tailPivot.add(tail);
      g.add(tailPivot, shell, core);
      return { group: g, shell, tailPivot, tailMat };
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

    const impactOrb = makeOrb(0xf97316, isEnhanced ? 0.85 : 0.65);
    impactOrb.position.set(targetPos.x, 1.0, targetPos.z);
    impactOrb.material.opacity = 0;

    const backDir = new THREE.Vector3();
    const prevPos = new THREE.Vector3();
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
        backDir.set(-tx, -ty, -tz).normalize();

        seeds.forEach((sd, idx) => {
          sd.tailMat.uniforms.uTime.value = _elapsed;
          const phase = flyP * Math.PI * 5 + idx * Math.PI;
          const helixR = isEnhanced ? Math.sin(flyP * Math.PI) * 0.48 : 0;
          const ox = Math.cos(phase) * helixR * perpX;
          const oz = Math.cos(phase) * helixR * perpZ;
          const oy = isEnhanced ? Math.sin(phase) * helixR * 0.75 : 0;
          curPos.set(bx + ox, by + oy, bz + oz);
          sd.group.position.copy(curPos);
          if (UP_VEC && backDir.lengthSq() > 0.001) {
            sd.tailPivot.quaternion.setFromUnitVectors(UP_VEC, backDir);
          }
          sd.shell.rotation.x += dt * 7.5;
          sd.shell.rotation.y += dt * 6.0;
          const pulse = (isEnhanced ? 1.15 : 1.0) * (1 + Math.sin(flyP * Math.PI * 5) * 0.14);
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
        const orbSc = (isEnhanced ? 0.9 : 0.65) + impP * (isEnhanced ? 1.65 : 1.15);
        impactOrb.scale.setScalar(orbSc);
        impactOrb.material.opacity = Math.max(0, 1 - Math.pow(impP, 0.9)) * 0.72;
      }
    });
    if (!fx) return;

    for (let i = 0; i < seedCount; i++) {
      const tMat = acquirePlasmaMat(i === 1 ? 0xfacc15 : 0xf97316, 0xfef08a, fx);
      const sd = createEmberSeed(tMat);
      sd.group.position.set(sx, sy, sz);
      seeds.push(sd);
      fx.root.add(sd.group);
    }
    fx.root.add(castCircle, impactRing, impactOrb);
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
  // Stage 4: 천공의 뇌전선풍 (Heavenly Thunder Cyclone - 3D Volumetric Funnel & Lightning Bolts)
  // ---------------------------------------------------------------------------
  function playStage4(heroPos, targetPos, radius, isEnhanced = false) {
    const heroCircle = makeCirclePlane("elem_circle", 0x38bdf8, isEnhanced ? 1.95 : 1.65, 0.85);
    heroCircle.position.set(heroPos.x, 0.08, heroPos.z);

    const startX = heroPos.x + (targetPos.x - heroPos.x) * 0.45;
    const startZ = heroPos.z + (targetPos.z - heroPos.z) * 0.45;
    const cycloneRoot = new THREE.Group();
    cycloneRoot.position.set(startX, 0, startZ);

    const ringSpecs = isEnhanced
      ? [
          { y: 0.40, r: 0.62, tube: 0.070, col: 0x38bdf8, spd: 9.5 },
          { y: 1.05, r: 0.90, tube: 0.072, col: 0xfde047, spd: -8.0 },
          { y: 1.75, r: 1.18, tube: 0.075, col: 0x7dd3fc, spd: 7.2 },
          { y: 2.50, r: 1.46, tube: 0.075, col: 0x38bdf8, spd: -6.5 },
          { y: 3.25, r: 1.74, tube: 0.072, col: 0xfef08a, spd: 6.0 },
          { y: 4.00, r: 2.02, tube: 0.070, col: 0xe0f2fe, spd: -5.4 },
          { y: 4.75, r: 2.28, tube: 0.075, col: 0xfacc15, spd: 4.8 },
        ]
      : [
          { y: 0.45, r: 0.55, tube: 0.065, col: 0x38bdf8, spd: 9.0 },
          { y: 1.25, r: 0.82, tube: 0.070, col: 0x7dd3fc, spd: -7.5 },
          { y: 2.15, r: 1.12, tube: 0.075, col: 0x38bdf8, spd: 6.5 },
          { y: 3.15, r: 1.42, tube: 0.070, col: 0xfde047, spd: -5.8 },
          { y: 4.15, r: 1.70, tube: 0.065, col: 0xe0f2fe, spd: 5.0 },
        ];
    const windRings = ringSpecs.map((rs, idx) => {
      const geo = cachedGeo(`vfx_s4_ring_${isEnhanced ? "e" : "n"}_${idx}`, () => new THREE.TorusGeometry(rs.r, rs.tube, 7, 28));
      const mat = new THREE.MeshBasicMaterial({
        color: rs.col,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const m = new THREE.Mesh(geo, mat);
      m.position.y = rs.y;
      m.rotation.set(Math.PI * 0.5 + (idx % 2 === 0 ? 0.14 : -0.14), 0, idx * 0.9);
      cycloneRoot.add(m);
      return { mesh: m, mat, spec: rs };
    });

    const orbCount = isEnhanced ? 10 : 6;
    const electricOrbs = Array.from({ length: orbCount }, (_, idx) => {
      const o = makeOrb(idx % 2 === 0 ? 0xfef08a : 0x7dd3fc, isEnhanced ? 0.22 : 0.19);
      o.userData._idx = idx;
      cycloneRoot.add(o);
      return o;
    });

    const boltGroup = new THREE.Group();
    cycloneRoot.add(boltGroup);
    const boltMatYellow = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const boltMatCyan = new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.90,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const boltCount = isEnhanced ? 5 : 3;
    function rebuildBolts() {
      while (boltGroup.children.length > 0) boltGroup.remove(boltGroup.children[0]);
      for (let b = 0; b < boltCount; b++) {
        const mat = b % 2 === 0 ? boltMatYellow : boltMatCyan;
        const thick = b === 0 ? 0.068 : 0.044;
        const ang0 = (b / boltCount) * Math.PI * 2 + Math.random() * 0.8;
        let prev = new THREE.Vector3(Math.cos(ang0) * 1.15, 5.1, Math.sin(ang0) * 1.15);
        const steps = 6;
        for (let s = 1; s <= steps; s++) {
          const frac = s / steps;
          const rad = (1 - frac * 0.72) * (isEnhanced ? 1.12 : 0.95);
          const jitter = s === steps ? 0.15 : rad;
          const next = new THREE.Vector3(
            (Math.random() - 0.5) * jitter * 1.8,
            5.1 * (1 - frac) + 0.15,
            (Math.random() - 0.5) * jitter * 1.8
          );
          boltGroup.add(buildBoltSegmentMesh(prev, next, thick, mat));
          prev = next;
        }
      }
    }

    const shock1 = new THREE.Mesh(
      cachedGeo("vfx_ring_geo", () => new THREE.RingGeometry(0.75, 0.96, 32)),
      new THREE.MeshBasicMaterial({ color: 0xfde047, side: THREE.DoubleSide, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    shock1.rotation.x = -Math.PI * 0.5;
    shock1.position.set(targetPos.x, 0.14, targetPos.z);

    const shock2 = new THREE.Mesh(
      cachedGeo("vfx_ring_geo", () => new THREE.RingGeometry(0.75, 0.96, 32)),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    shock2.rotation.x = -Math.PI * 0.5;
    shock2.position.set(targetPos.x, 0.22, targetPos.z);

    let boltTimer = 0;
    let impacted = false;
    const fx = registerEffect(1.40, (p, dt) => {
      skyVortexMat.uniforms.uTime.value = _elapsed;
      funnelMat.uniforms.uTime.value = _elapsed * 1.3;
      heroCircle.rotation.z += dt * 2.6;
      heroCircle.material.opacity = Math.max(0, 1 - p * 2.5) * 0.85;

      const fade = p < 0.72 ? Math.min(1, p * 4.5) : Math.max(0, 1 - (p - 0.72) / 0.28);
      skyVortexMat.uniforms.uOpacity.value = fade * 0.88;
      funnelMat.uniforms.uOpacity.value = fade * 0.72;
      boltMatYellow.opacity = fade * 0.95;
      boltMatCyan.opacity = fade * 0.85;

      const sweepT = Math.min(1, p / 0.24);
      const easeSweep = 1 - Math.pow(1 - sweepT, 2);
      const curX = startX + (targetPos.x - startX) * easeSweep + Math.sin(p * 14) * 0.14;
      const curZ = startZ + (targetPos.z - startZ) * easeSweep + Math.cos(p * 12) * 0.12;
      cycloneRoot.position.set(curX, 0, curZ);
      skyVortex.position.set(curX, 5.2, curZ);
      funnelMesh.rotation.y += dt * 6.5;

      windRings.forEach((wr, idx) => {
        wr.mesh.rotation.z += dt * wr.spec.spd;
        wr.mesh.position.y = wr.spec.y + Math.sin(p * 10 + idx) * 0.14;
        wr.mat.opacity = fade * 0.82;
      });

      electricOrbs.forEach((o, idx) => {
        const a = p * 12 + (idx / orbCount) * Math.PI * 2;
        const hFrac = ((p * 1.5 + idx / orbCount) % 1);
        const r = (isEnhanced ? 0.65 : 0.55) + hFrac * (isEnhanced ? 1.4 : 1.15);
        o.position.set(Math.cos(a) * r, 0.4 + hFrac * 4.0, Math.sin(a) * r);
        o.material.opacity = fade * 0.92;
      });

      boltTimer -= dt;
      if (boltTimer <= 0) {
        boltTimer = 0.11;
        rebuildBolts();
      }

      if (sweepT >= 0.95 && !impacted) {
        impacted = true;
        spawnMicroSpark(targetPos.x, 0.9, targetPos.z, 0xfde047, isEnhanced ? 9 : 6, 4.0, 0.56);
        spawnMicroSpark(targetPos.x, 1.2, targetPos.z, 0x38bdf8, isEnhanced ? 7 : 5, 3.8, 0.50);
      }

      const sp = Math.max(0, (p - 0.18) / 0.82);
      const sFade = 1 - Math.pow(sp, 1.5);
      const rMult = isEnhanced ? 1.22 : 1.0;
      const s1 = 0.6 + sp * Math.max(2.4, radius * 0.75) * rMult;
      shock1.scale.set(s1, s1, 1);
      shock1.material.opacity = p > 0.18 ? sFade * 0.95 : 0;
      const s2 = 0.4 + sp * Math.max(2.0, radius * 0.6) * rMult;
      shock2.scale.set(s2, s2, 1);
      shock2.material.opacity = p > 0.18 ? sFade * 0.85 : 0;
    });
    if (!fx) return;

    const funnelMat = acquirePlasmaMat(0x38bdf8, 0xe0f2fe, fx);
    const funnelMesh = new THREE.Mesh(
      cachedGeo(`vfx_s4_funnel_${isEnhanced ? "e" : "n"}`, () => new THREE.CylinderGeometry(isEnhanced ? 2.15 : 1.75, 0.42, 4.8, 20, 1, true)),
      funnelMat
    );
    funnelMesh.position.y = 2.4;
    cycloneRoot.add(funnelMesh);
    rebuildBolts();

    const skyVortexMat = acquireVortexMat(0x1d4ed8, 0x38bdf8, fx);
    const skyVortex = new THREE.Mesh(
      cachedGeo("vfx_s4_sky", () => new THREE.CircleGeometry(2.6, 28)),
      skyVortexMat
    );
    skyVortex.rotation.x = Math.PI * 0.5;
    skyVortex.position.set(startX, 5.2, startZ);

    fx.root.add(heroCircle, skyVortex, cycloneRoot, shock1, shock2);
  }

  // ---------------------------------------------------------------------------
  // Stage 5: 성운의 붕괴 (Nebula Collapse - Pure 3D Tumbling Meteor + Plasma Tail)
  // ---------------------------------------------------------------------------
  function playStage5(heroPos, targetPos, radius, isEnhanced = false) {
    const heroCircle = makeCirclePlane("arcane_circle", 0xc084fc, isEnhanced ? 2.2 : 1.9, 0.85);
    heroCircle.position.set(heroPos.x, 0.08, heroPos.z);

    const meteorGroup = new THREE.Group();
    const rockMat = new THREE.MeshStandardMaterial({
      color: 0x2a1814,
      emissive: 0xc2410c,
      emissiveIntensity: 0.42,
      roughness: 0.85,
      flatShading: true,
      transparent: true,
      opacity: 1,
    });
    const outlineMat = new THREE.MeshBasicMaterial({
      color: 0x120806,
      side: THREE.BackSide,
      transparent: true,
      opacity: 1,
    });
    const coreMat = new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0.75,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const chunkMat = new THREE.MeshStandardMaterial({
      color: 0x5c3426,
      emissive: 0xf97316,
      emissiveIntensity: 0.75,
      roughness: 0.65,
      flatShading: true,
      transparent: true,
      opacity: 1,
    });

    const meteorRock = new THREE.Mesh(
      cachedGeo("vfx_s5_meteor_rock", () => new THREE.DodecahedronGeometry(0.95, 1)),
      rockMat
    );
    const meteorOutline = new THREE.Mesh(
      cachedGeo("vfx_s5_meteor_rock", () => new THREE.DodecahedronGeometry(0.95, 1)),
      outlineMat
    );
    meteorOutline.scale.setScalar(1.09);
    const meteorCore = new THREE.Mesh(
      cachedGeo("vfx_s5_meteor_core", () => new THREE.IcosahedronGeometry(0.62, 0)),
      coreMat
    );
    const rockCluster = new THREE.Group();
    rockCluster.add(meteorRock, meteorOutline, meteorCore);

    const chunkGeo = cachedGeo("vfx_s5_meteor_chunk", () => new THREE.DodecahedronGeometry(0.24, 0));
    const chunkOffsets = [
      [1.25, 0.35, 0.25],
      [-1.15, 0.45, -0.35],
      [0.35, 1.15, -0.85],
      [-0.45, -0.75, 1.05],
    ];
    const chunks = chunkOffsets.map(([ox, oy, oz]) => {
      const ch = new THREE.Mesh(chunkGeo, chunkMat);
      ch.position.set(ox, oy, oz);
      rockCluster.add(ch);
      return ch;
    });

    const startPos = new THREE.Vector3(targetPos.x - 4.8, 7.8, targetPos.z - 2.2);
    const endPos = new THREE.Vector3(targetPos.x, 0.9, targetPos.z);
    const flightBackDir = new THREE.Vector3().subVectors(startPos, endPos).normalize();

    const tailPivot = new THREE.Group();
    if (UP_VEC) tailPivot.quaternion.setFromUnitVectors(UP_VEC, flightBackDir);
    meteorGroup.add(tailPivot, rockCluster);

    // Enhanced: 2 flanking smaller flaming satellite meteors
    const satOffsets = isEnhanced
      ? [
          { ox: -1.65, oy: 0.95, oz: 1.35, delay: 0.08 },
          { ox: 1.55, oy: 1.15, oz: -1.40, delay: 0.16 },
        ]
      : [];
    const satMeteors = satOffsets.map((so) => {
      const sg = new THREE.Group();
      const sRock = new THREE.Mesh(
        cachedGeo("vfx_s5_sat_rock", () => new THREE.DodecahedronGeometry(0.46, 1)),
        rockMat
      );
      const sOut = new THREE.Mesh(
        cachedGeo("vfx_s5_sat_rock", () => new THREE.DodecahedronGeometry(0.46, 1)),
        outlineMat
      );
      sOut.scale.setScalar(1.10);
      const sTailPivot = new THREE.Group();
      if (UP_VEC) sTailPivot.quaternion.setFromUnitVectors(UP_VEC, flightBackDir);
      sg.add(sTailPivot, sRock, sOut);
      return {
        group: sg,
        rock: sRock,
        tailPivot: sTailPivot,
        start: startPos.clone().add(new THREE.Vector3(so.ox, so.oy, so.oz)),
        end: endPos.clone().add(new THREE.Vector3(so.ox * 0.72, 0, so.oz * 0.72)),
        delay: so.delay,
      };
    });

    const groundCircle = makeCirclePlane("arcane_circle", 0xe879f9, Math.max(2.4, radius * (isEnhanced ? 1.02 : 0.85)), 0);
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
    const fx = registerEffect(2.36, (p, dt) => {
      riftMat.uniforms.uTime.value = _elapsed;
      innerTailMat.uniforms.uTime.value = _elapsed * 1.4;
      outerTailMat.uniforms.uTime.value = _elapsed * 1.1;
      heroCircle.rotation.z += dt * 1.6;
      heroCircle.material.opacity = Math.max(0, 1 - p * 2.2) * 0.85;

      const riftFade = 1 - Math.pow(p, 2.0);
      riftMat.uniforms.uOpacity.value = riftFade * 0.90;

      const fallP = Math.min(1, p / fallRatio);
      if (fallP < 1) {
        const ease = Math.pow(fallP, 1.35);
        meteorGroup.position.lerpVectors(startPos, endPos, ease);
        const emergeScale = (fallP < 0.15 ? 0.15 + (fallP / 0.15) * 0.85 : 1.0 + (fallP - 0.15) * 0.15) * (isEnhanced ? 1.12 : 1.0);
        meteorGroup.scale.setScalar(emergeScale);
        rockCluster.rotation.x += dt * 2.2;
        rockCluster.rotation.y += dt * 1.8;
        innerTailMat.uniforms.uOpacity.value = 0.95;
        outerTailMat.uniforms.uOpacity.value = 0.65;
        satMeteors.forEach((sm) => {
          const sp = Math.max(0, Math.min(1, (fallP - sm.delay) / (1 - sm.delay)));
          sm.group.visible = sp > 0;
          if (sp > 0) {
            sm.group.position.lerpVectors(sm.start, sm.end, Math.pow(sp, 1.3));
            sm.group.scale.setScalar(sp < 0.18 ? 0.2 + (sp / 0.18) * 0.8 : 1.0);
            sm.rock.rotation.x += dt * 3.0;
            sm.rock.rotation.y += dt * 2.4;
          }
        });
        trailCd -= dt;
        if (trailCd <= 0) {
          trailCd = 0.065;
          spawnMicroSpark(meteorGroup.position.x, meteorGroup.position.y + 0.3, meteorGroup.position.z, 0xe879f9, 2, 1.8, 0.36);
          spawnMicroSpark(meteorGroup.position.x, meteorGroup.position.y + 0.3, meteorGroup.position.z, 0xf97316, 1, 1.6, 0.32);
        }
      } else {
        const impP = (p - fallRatio) / (1 - fallRatio);
        if (!impacted) {
          impacted = true;
          meteorGroup.position.copy(endPos);
          spawnMicroSpark(targetPos.x, 1.0, targetPos.z, 0xe879f9, isEnhanced ? 9 : 7, 4.8, 0.60);
          spawnMicroSpark(targetPos.x, 1.2, targetPos.z, 0xf43f5e, isEnhanced ? 8 : 6, 4.4, 0.55);
          spawnMicroSpark(targetPos.x, 1.4, targetPos.z, 0xfef08a, isEnhanced ? 8 : 6, 5.0, 0.50);
        }
        const impFade = 1 - Math.pow(impP, 1.4);
        rockCluster.scale.setScalar(Math.max(0.05, 1.0 - impP * 0.85));
        rockCluster.rotation.x += dt * 3.0;
        satMeteors.forEach((sm) => {
          sm.group.scale.setScalar(Math.max(0.05, 1.0 - impP * 0.9));
        });
        rockMat.opacity = impFade;
        outlineMat.opacity = impFade;
        chunkMat.opacity = impFade;
        coreMat.opacity = impFade * 0.75;
        innerTailMat.uniforms.uOpacity.value = Math.max(0, 1 - impP * 2.4) * 0.95;
        outerTailMat.uniforms.uOpacity.value = Math.max(0, 1 - impP * 2.4) * 0.65;
        chunks.forEach((ch) => {
          ch.position.multiplyScalar(1 + dt * 1.4);
        });

        groundCircle.rotation.z -= dt * 1.4;
        groundCircle.material.opacity = impFade * 0.95;
        const gcScale = (0.75 + Math.min(1, impP * 2.2) * 0.45) * Math.max(2.4, radius * (isEnhanced ? 1.02 : 0.85));
        groundCircle.scale.set(gcScale, gcScale, 1);

        shocks.forEach((sh, idx) => {
          const sp = Math.max(0, impP - idx * 0.08) / (1 - idx * 0.08);
          const s = 0.6 + sp * (radius * (0.95 + idx * 0.22));
          sh.scale.set(s, s, 1);
          sh.material.opacity = impP > idx * 0.08 ? (1 - sp) * 0.95 : 0;
        });
      }
    });
    if (!fx) return;

    const innerTailMat = acquirePlasmaMat(0xf97316, 0xfef08a, fx);
    const outerTailMat = acquirePlasmaMat(0xc084fc, 0xe879f9, fx);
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

    satMeteors.forEach((sm) => {
      const sTail = new THREE.Mesh(
        cachedGeo("vfx_s5_sat_tail", () => new THREE.ConeGeometry(0.42, 2.4, 10, 1, true)),
        innerTailMat
      );
      sTail.position.y = 1.45;
      sm.tailPivot.add(sTail);
      fx.root.add(sm.group);
    });

    const riftMat = acquireVortexMat(0x4c1d95, 0xf43f5e, fx);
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
  // Stage 6: 성좌의 심판 (Constellation Judgment - Golden Starlight Lances)
  // ---------------------------------------------------------------------------
  function playStage6(heroPos, targetPos, radius, isEnhanced = false) {
    const heroCircle = makeCirclePlane("gold_circle", 0xfacc15, isEnhanced ? 2.4 : 2.0, 0.88);
    heroCircle.position.set(heroPos.x, 0.08, heroPos.z);

    const skySeal = makeCirclePlane("gold_circle", 0xfef08a, isEnhanced ? 3.8 : 3.1, 0.92);
    skySeal.position.set(targetPos.x, 6.2, targetPos.z);

    const groundSeal = makeCirclePlane("gold_circle", 0xfacc15, Math.max(2.3, radius * (isEnhanced ? 0.96 : 0.78)), 0);
    groundSeal.position.set(targetPos.x, 0.11, targetPos.z);

    const lanceSpecs = isEnhanced
      ? [
          { delay: 0.0, ox: 0.0, oz: 0.0 },
          { delay: 0.12, ox: -1.15, oz: 0.70 },
          { delay: 0.24, ox: 1.15, oz: -0.70 },
          { delay: 0.34, ox: -0.85, oz: -1.05 },
          { delay: 0.44, ox: 0.85, oz: 1.05 },
        ]
      : [
          { delay: 0.0, ox: 0.0, oz: 0.0 },
          { delay: 0.18, ox: -0.95, oz: 0.65 },
          { delay: 0.36, ox: 0.95, oz: -0.65 },
        ];
    const lanceGeo = cachedGeo("vfx_s6_lance", () => new THREE.CylinderGeometry(0.10, 0.03, 2.8, 10, 1, true));
    const impactRings = [];
    const lances = [];

    const fx = registerEffect(1.65, (p, dt) => {
      heroCircle.rotation.z += dt * 1.8;
      heroCircle.material.opacity = Math.max(0, 1 - p * 2.1) * 0.88;

      const sealFade = p < 0.75 ? Math.min(1, p * 4.5) : Math.max(0, (1 - p) / 0.25);
      skySeal.rotation.z += dt * 1.2;
      skySeal.material.opacity = sealFade * 0.92;

      groundSeal.rotation.z -= dt * 1.4;
      groundSeal.material.opacity = sealFade * 0.75;

      lances.forEach((l) => {
        l.mat.uniforms.uTime.value = _elapsed;
        const lp = Math.max(0, Math.min(1, (p - l.delay) / 0.42));
        if (lp <= 0) {
          l.group.visible = false;
          return;
        }
        l.group.visible = true;
        const yNow = 6.2 - Math.pow(lp, 1.35) * 5.0;
        l.group.position.set(targetPos.x + l.ox, yNow, targetPos.z + l.oz);
        const lFade = lp < 0.82 ? 1.0 : Math.max(0, (1 - lp) / 0.18);
        l.mat.uniforms.uOpacity.value = lFade;
        l.flare.material.opacity = lFade;
        if (lp >= 0.82 && !l.hit) {
          l.hit = true;
          spawnMicroSpark(targetPos.x + l.ox, 1.0, targetPos.z + l.oz, 0xfacc15, isEnhanced ? 5 : 4, 3.6, 0.45);
        }
        const rp = Math.max(0, Math.min(1, (p - (l.delay + 0.34)) / 0.42));
        if (rp > 0 && rp < 1) {
          const sc = 0.5 + rp * Math.max(2.0, radius * (isEnhanced ? 0.78 : 0.65));
          l.ring.scale.set(sc, sc, 1);
          l.ring.material.opacity = (1 - rp) * 0.9;
        } else {
          l.ring.material.opacity = 0;
        }
      });
    });
    if (!fx) return;

    lanceSpecs.forEach((sp, idx) => {
      const mat = acquirePlasmaMat(isEnhanced && idx % 2 === 1 ? 0x38bdf8 : 0xfacc15, 0xffffff, fx);
      const beam = new THREE.Mesh(lanceGeo, mat);
      const flare = makeFlareSprite(0xfef08a, isEnhanced ? 1.75 : 1.35, 0.95);
      flare.position.y = -1.25;
      const group = new THREE.Group();
      group.add(beam, flare);
      group.visible = false;

      const ring = new THREE.Mesh(
        cachedGeo("vfx_ring_geo", () => new THREE.RingGeometry(0.75, 0.96, 32)),
        new THREE.MeshBasicMaterial({
          color: isEnhanced && idx % 2 === 1 ? 0x7dd3fc : 0xfef08a,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      ring.rotation.x = -Math.PI * 0.5;
      ring.position.set(targetPos.x + sp.ox, 0.14, targetPos.z + sp.oz);
      impactRings.push(ring);
      lances.push({ ...sp, group, mat, flare, ring, hit: false });
    });

    fx.root.add(heroCircle, skySeal, groundSeal);
    lances.forEach((l) => fx.root.add(l.group, l.ring));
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
  // Stage 8: 창세 연성술 (Genesis Alchemy - Pure 3D Golden Armillary Sphere & Tranquil Sanctum Beam, No Explosion)
  // ---------------------------------------------------------------------------
  function playStage8(heroPos, targetPos, radius, isEnhanced = false) {
    const heroCircle = makeCirclePlane("arcane_circle", 0xfacc15, isEnhanced ? 2.8 : 2.5, 0.95);
    heroCircle.position.set(heroPos.x, 0.08, heroPos.z);
    const heroFlare = makeFlareSprite(0xfef08a, isEnhanced ? 3.0 : 2.6, 0.95);
    heroFlare.position.set(heroPos.x, 1.8, heroPos.z);

    const genesisGroup = new THREE.Group();
    genesisGroup.position.set(targetPos.x, 3.0, targetPos.z);

    const crystalMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const centralCrystal = new THREE.Mesh(
      cachedGeo("vfx_s8_crystal", () => new THREE.OctahedronGeometry(0.52, 0)),
      crystalMat
    );
    genesisGroup.add(centralCrystal);

    const gimbalConfigs = isEnhanced
      ? [
          { r: 1.35, tube: 0.055, col: 0xfacc15, rx: 1.6, ry: 1.2, rz: 0.8 },
          { r: 1.75, tube: 0.055, col: 0x7dd3fc, rx: -1.3, ry: 1.8, rz: -1.0 },
          { r: 2.15, tube: 0.055, col: 0xfef08a, rx: 0.9, ry: -1.5, rz: 1.4 },
          { r: 2.55, tube: 0.060, col: 0xe879f9, rx: -1.1, ry: -1.2, rz: 1.7 },
        ]
      : [
          { r: 1.35, tube: 0.050, col: 0xfacc15, rx: 1.5, ry: 1.1, rz: 0.7 },
          { r: 1.75, tube: 0.050, col: 0x7dd3fc, rx: -1.2, ry: 1.6, rz: -0.9 },
          { r: 2.15, tube: 0.050, col: 0xfef08a, rx: 0.8, ry: -1.4, rz: 1.2 },
        ];
    const gimbals = gimbalConfigs.map((gc, idx) => {
      const mat = new THREE.MeshBasicMaterial({
        color: gc.col,
        transparent: true,
        opacity: 0.90,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(
        cachedGeo(`vfx_s8_gimbal_${idx}`, () => new THREE.TorusGeometry(gc.r, gc.tube, 8, 44)),
        mat
      );
      mesh.rotation.set(idx * 0.6, idx * 0.9, idx * 0.4);
      genesisGroup.add(mesh);
      return { mesh, mat, cfg: gc };
    });

    const satCrystals = isEnhanced
      ? Array.from({ length: 6 }, (_, idx) => {
          const mat = new THREE.MeshBasicMaterial({
            color: idx % 2 === 0 ? 0xfef08a : 0x7dd3fc,
            transparent: true,
            opacity: 0.92,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          });
          const m = new THREE.Mesh(
            cachedGeo("vfx_s8_sat_crystal", () => new THREE.OctahedronGeometry(0.18, 0)),
            mat
          );
          genesisGroup.add(m);
          return { mesh: m, mat, idx };
        })
      : [];

    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const sanctumBeam = new THREE.Mesh(
      cachedGeo("vfx_s8_sanctum_beam", () => new THREE.CylinderGeometry(1.1, 1.5, 6.5, 20, 1, true)),
      beamMat
    );
    sanctumBeam.position.set(targetPos.x, 3.3, targetPos.z);

    const outerBeamMat = isEnhanced
      ? new THREE.MeshBasicMaterial({
          color: 0x7dd3fc,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      : null;
    const outerSanctumBeam = isEnhanced
      ? new THREE.Mesh(
          cachedGeo("vfx_s8_outer_beam", () => new THREE.CylinderGeometry(1.85, 2.35, 6.8, 22, 1, true)),
          outerBeamMat
        )
      : null;
    if (outerSanctumBeam) outerSanctumBeam.position.set(targetPos.x, 3.4, targetPos.z);

    const haloColors = isEnhanced ? [0xfef08a, 0x7dd3fc, 0xe879f9] : [0xfef08a, 0x7dd3fc];
    const halos = haloColors.map((col, idx) => {
      const m = new THREE.Mesh(
        cachedGeo("vfx_ring_geo", () => new THREE.RingGeometry(0.75, 0.96, 36)),
        new THREE.MeshBasicMaterial({
          color: col,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      m.rotation.x = -Math.PI * 0.5;
      m.position.set(targetPos.x, 0.14 + idx * 0.06, targetPos.z);
      return m;
    });

    const groundCircle = makeCirclePlane("arcane_circle", 0xfacc15, Math.max(3.6, radius * (isEnhanced ? 1.28 : 1.1)), 0.85);
    groundCircle.position.set(targetPos.x, 0.11, targetPos.z);

    const fx = registerEffect(2.10, (p, dt) => {
      heroCircle.rotation.z += dt * 1.8;
      heroCircle.material.opacity = Math.max(0, 1 - p * 2.0) * 0.9;
      heroFlare.material.opacity = Math.max(0, 1 - p * 2.2);

      const fade = p < 0.72 ? Math.min(1, p * 4.0) : Math.max(0, 1 - Math.pow((p - 0.72) / 0.28, 1.6));
      groundCircle.rotation.z -= dt * 1.0;
      groundCircle.material.opacity = fade * 0.85;

      const growP = Math.min(1, p / 0.35);
      const easeGrow = 1 - Math.pow(1 - growP, 2);
      genesisGroup.scale.setScalar(0.35 + easeGrow * (isEnhanced ? 0.78 : 0.65));
      centralCrystal.rotation.y += dt * 1.8;
      centralCrystal.rotation.x += dt * 0.9;
      crystalMat.opacity = fade * 0.95;

      gimbals.forEach((gb) => {
        gb.mesh.rotation.x += dt * gb.cfg.rx;
        gb.mesh.rotation.y += dt * gb.cfg.ry;
        gb.mesh.rotation.z += dt * gb.cfg.rz;
        gb.mat.opacity = fade * 0.90;
      });

      satCrystals.forEach((sc) => {
        const a = p * Math.PI * 3.5 + (sc.idx / 6) * Math.PI * 2;
        sc.mesh.position.set(Math.cos(a) * 2.65, Math.sin(a * 2) * 0.55, Math.sin(a) * 2.65);
        sc.mesh.rotation.y += dt * 3.0;
        sc.mat.opacity = fade * 0.92;
      });

      beamMat.opacity = fade * 0.38;
      sanctumBeam.rotation.y += dt * 0.6;
      if (outerBeamMat && outerSanctumBeam) {
        outerBeamMat.opacity = fade * 0.24;
        outerSanctumBeam.rotation.y -= dt * 0.45;
      }

      halos.forEach((h, idx) => {
        const hp = Math.max(0, Math.min(1, (p - idx * 0.14) / (1 - idx * 0.14)));
        const hScale = 0.7 + hp * Math.max(3.2, radius * (isEnhanced ? 1.15 : 0.95));
        h.scale.set(hScale, hScale, 1);
        h.material.opacity = p > idx * 0.14 ? (1 - hp) * 0.72 : 0;
      });
    });
    if (!fx) return;

    fx.root.add(heroCircle, heroFlare, sanctumBeam, genesisGroup, groundCircle);
    if (outerSanctumBeam) fx.root.add(outerSanctumBeam);
    halos.forEach((h) => fx.root.add(h));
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

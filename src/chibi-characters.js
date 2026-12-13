// =============================================================================
// src/chibi-characters.js - Cel-Shaded 2-Head-Tall Storybook 3D Character &
// Wide-Crate / Conveyor-Machine / Mega-Harvester Procedural Builder
// =============================================================================
// No gray robots, no mint sphere skewers.
// Every mesh uses warm MeshToonMaterial (4-step cel-shading gradient map) and
// crisp inverted-hull dark plum-brown outlines (THREE.BackSide) with shared
// geometries & materials for high frame rates even with 200+ stacked crates.
// =============================================================================

(function () {
  "use strict";

  const OUTLINE_COLOR = 0x2b182e;

  let _toonGradient = null;
  const _matCache = new Map();
  const _geoCache = new Map();

  function getToonGradientMap() {
    if (_toonGradient) return _toonGradient;
    if (typeof THREE.DataTexture !== "function" || typeof Uint8Array === "undefined") {
      return null;
    }
    const steps = [104, 164, 218, 255];
    const data = new Uint8Array(steps.length * 4);
    for (let i = 0; i < steps.length; i++) {
      const v = steps[i];
      data[i * 4] = v;
      data[i * 4 + 1] = v;
      data[i * 4 + 2] = v;
      data[i * 4 + 3] = 255;
    }
    const tex = new THREE.DataTexture(data, steps.length, 1, THREE.RGBAFormat);
    tex.minFilter = THREE.NearestFilter;
    tex.magFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.needsUpdate = true;
    _toonGradient = tex;
    return _toonGradient;
  }

  function makeToonMat(color, opts = {}) {
    const emissive = opts.emissive || 0x000000;
    const emissiveIntensity = opts.emissiveIntensity || 0;
    const transparent = !!opts.transparent;
    const opacity = opts.opacity != null ? opts.opacity : 1;
    const doubleSide = !!opts.doubleSide;
    const uncached = !!opts.uncached;
    const mapKey = opts.mapKey || "";
    const key = `${color}|${emissive}|${emissiveIntensity}|${transparent}|${opacity}|${doubleSide}|${mapKey}`;
    if (!uncached && _matCache.has(key)) return _matCache.get(key);

    const MatClass = THREE.MeshToonMaterial || THREE.MeshLambertMaterial || THREE.MeshBasicMaterial;
    const params = {
      color,
      transparent,
      opacity,
    };
    if (opts.map) params.map = opts.map;
    if (MatClass === THREE.MeshToonMaterial) {
      const gm = getToonGradientMap();
      if (gm) params.gradientMap = gm;
    }
    if (emissive && MatClass !== THREE.MeshBasicMaterial) {
      params.emissive = emissive;
      params.emissiveIntensity = emissiveIntensity;
    }
    if (doubleSide && THREE.DoubleSide !== undefined) {
      params.side = THREE.DoubleSide;
    }
    const mat = new MatClass(params);
    if (!uncached) _matCache.set(key, mat);
    return mat;
  }

  function getCocMap(name, rx = 1, ry = 1) {
    if (typeof window !== "undefined" && window.Engine && typeof window.Engine.getCocTexture === "function") {
      return window.Engine.getCocTexture(name, rx, ry);
    }
    return null;
  }

  function applyCocAO(group, radius = 2.0, yOffset = 0.025) {
    if (typeof window !== "undefined" && window.Engine && typeof window.Engine.addContactAO === "function") {
      window.Engine.addContactAO(group, radius, yOffset);
    }
  }

  function makePbrMat(color, opts = {}) {
    const metalness = opts.metalness != null ? opts.metalness : 0.75;
    const roughness = opts.roughness != null ? opts.roughness : 0.25;
    const envMapIntensity = opts.envMapIntensity != null ? opts.envMapIntensity : 1.35;
    const emissive = opts.emissive || 0x000000;
    const emissiveIntensity = opts.emissiveIntensity || 0;
    const transparent = !!opts.transparent;
    const opacity = opts.opacity != null ? opts.opacity : 1;
    const doubleSide = !!opts.doubleSide;
    const uncached = !!opts.uncached;
    const key = `pbr|${color}|${metalness}|${roughness}|${emissive}|${emissiveIntensity}|${transparent}|${opacity}|${doubleSide}`;
    if (!uncached && _matCache.has(key)) return _matCache.get(key);

    const MatClass = THREE.MeshStandardMaterial || THREE.MeshToonMaterial || THREE.MeshLambertMaterial;
    if (MatClass !== THREE.MeshStandardMaterial) {
      return makeToonMat(color, opts);
    }
    const params = {
      color,
      metalness,
      roughness,
      envMapIntensity,
      transparent,
      opacity,
    };
    if (emissive) {
      params.emissive = emissive;
      params.emissiveIntensity = emissiveIntensity;
    }
    if (doubleSide && THREE.DoubleSide !== undefined) {
      params.side = THREE.DoubleSide;
    }
    const mat = new MatClass(params);
    if (!uncached) _matCache.set(key, mat);
    return mat;
  }

  function getOutlineMat(color = OUTLINE_COLOR) {
    const key = `outline|${color}`;
    if (_matCache.has(key)) return _matCache.get(key);
    const mat = new THREE.MeshBasicMaterial({
      color,
      side: THREE.BackSide !== undefined ? THREE.BackSide : 1,
    });
    _matCache.set(key, mat);
    return mat;
  }

  function cachedGeo(key, builder) {
    if (_geoCache.has(key)) return _geoCache.get(key);
    const g = builder();
    _geoCache.set(key, g);
    return g;
  }

  function addOutlinedMesh(parent, geometry, material, opts = {}) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = opts.castShadow !== false;
    mesh.receiveShadow = opts.receiveShadow !== false;
    if (opts.pos) mesh.position.set(opts.pos[0], opts.pos[1], opts.pos[2]);
    if (opts.rot) mesh.rotation.set(opts.rot[0], opts.rot[1], opts.rot[2]);
    if (opts.scale) mesh.scale.set(opts.scale[0], opts.scale[1], opts.scale[2]);
    parent.add(mesh);

    if (opts.outline !== false && THREE.BackSide !== undefined) {
      const s = opts.outlineScale || 1.07;
      const out = new THREE.Mesh(geometry, getOutlineMat(opts.outlineColor || OUTLINE_COLOR));
      out.scale.set(s, s, s);
      out.castShadow = false;
      out.receiveShadow = false;
      mesh.add(out);
    }
    return mesh;
  }

  function makeShadowCircle(radius = 0.65, opacity = 0.24) {
    const geo = cachedGeo(`shadow_${radius}`, () => new THREE.CircleGeometry(radius, 20));
    const mat = new THREE.MeshBasicMaterial({
      color: 0x20152e,
      transparent: true,
      opacity,
      depthWrite: false,
    });
    const m = new THREE.Mesh(geo, mat);
    m.rotation.x = -Math.PI * 0.5;
    m.position.y = 0.025;
    return m;
  }

  function buildCuteEyesAndCheeks(headGroup, zFace = 0.41, eyeSpread = 0.145, eyeY = -0.02) {
    const eyeGeo = cachedGeo("chibi_eye", () => new THREE.SphereGeometry(0.068, 12, 10));
    const glintGeo = cachedGeo("chibi_glint", () => new THREE.SphereGeometry(0.024, 8, 8));
    const cheekGeo = cachedGeo("chibi_cheek", () => new THREE.SphereGeometry(0.072, 10, 8));

    const eyeMat = makeToonMat(0x1e1326);
    const glintMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const cheekMat = makeToonMat(0xff8ea8);

    [-1, 1].forEach((side) => {
      const eye = new THREE.Mesh(eyeGeo, eyeMat);
      eye.scale.set(0.95, 1.28, 0.55);
      eye.position.set(side * eyeSpread, eyeY, zFace);
      headGroup.add(eye);

      const glint = new THREE.Mesh(glintGeo, glintMat);
      glint.position.set(side * eyeSpread + 0.018, eyeY + 0.032, zFace + 0.036);
      headGroup.add(glint);

      const cheek = new THREE.Mesh(cheekGeo, cheekMat);
      cheek.scale.set(1.25, 0.72, 0.45);
      cheek.position.set(side * (eyeSpread + 0.095), eyeY - 0.088, zFace - 0.045);
      headGroup.add(cheek);
    });
  }

  function makeStarGeometry(outerR = 0.15, innerR = 0.065, depth = 0.03) {
    return cachedGeo(`star_${outerR}`, () => {
      if (typeof THREE.Shape !== "function" || typeof THREE.ExtrudeGeometry !== "function") {
        return new THREE.OctahedronGeometry(outerR * 0.75, 0);
      }
      const shape = new THREE.Shape();
      for (let i = 0; i < 10; i++) {
        const a = (i * Math.PI) / 5 - Math.PI / 2;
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

  function makeArrowShapeGeometry(headW = 1.18, headL = 0.95, shaftW = 0.52, shaftL = 1.05, depth = 0.12) {
    return cachedGeo(`arrow_${headW}_${headL}_${shaftW}_${shaftL}_${depth}`, () => {
      if (typeof THREE.Shape !== "function" || typeof THREE.ExtrudeGeometry !== "function") {
        const g = new THREE.ConeGeometry(headW * 0.5, headL + shaftL, 6);
        g.rotateX(Math.PI * 0.5);
        return g;
      }
      const hw = headW * 0.5;
      const sw = shaftW * 0.5;
      const tipY = shaftL * 0.5 + headL;
      const neckY = shaftL * 0.5;
      const tailY = -shaftL * 0.5;

      const shape = new THREE.Shape();
      shape.moveTo(0, tipY);
      shape.lineTo(hw, neckY);
      shape.lineTo(sw, neckY);
      shape.lineTo(sw, tailY);
      shape.lineTo(-sw, tailY);
      shape.lineTo(-sw, neckY);
      shape.lineTo(-hw, neckY);
      shape.closePath();

      const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
      geo.center();
      geo.rotateX(Math.PI * 0.5);
      return geo;
    });
  }

  // ===========================================================================
  // 1. 2-Head-Tall Chibi Monkey D. Luffy Hero (원피스 몽키 D. 루피 주인공)
  // ===========================================================================
  const HERO_TIERS = [
    { robe: 0xdc2626, hat: 0xf4c842, trim: 0xfacc15, cape: 0xfacc15, aura: 0x62ebff },
    { robe: 0xdc2626, hat: 0xf4c842, trim: 0xffe066, cape: 0xfacc15, aura: 0xa47cff },
    { robe: 0xdc2626, hat: 0xf4c842, trim: 0xffe575, cape: 0xfacc15, aura: 0x5effb8 },
    { robe: 0xdc2626, hat: 0xf4c842, trim: 0xffe97d, cape: 0xfacc15, aura: 0xff7fb2 },
    { robe: 0xdc2626, hat: 0xf4c842, trim: 0xfff3a8, cape: 0xfacc15, aura: 0xffe86b },
  ];

  function createAlchemistHero() {
    const root = new THREE.Group();
    const shadowMesh = makeShadowCircle(0.76, 0.25);
    root.add(shadowMesh);

    const auraMat = new THREE.MeshBasicMaterial({
      color: 0x62ebff,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
    });
    const auraMesh = new THREE.Mesh(
      cachedGeo("hero_aura_ring", () => new THREE.RingGeometry(0.68, 0.86, 28)),
      auraMat
    );
    auraMesh.rotation.x = -Math.PI * 0.5;
    auraMesh.position.y = 0.032;
    root.add(auraMesh);

    // Single Large Clean 3D Guide Arrow in front of Hero feet
    const guideArrowGroup = new THREE.Group();
    guideArrowGroup.position.y = 0.12;
    const guideArrowMat = makeToonMat(0xffe629, {
      emissive: 0xffb800,
      emissiveIntensity: 0.32,
      uncached: true,
    });
    const arrowGeo = makeArrowShapeGeometry(1.10, 0.88, 0.44, 0.90, 0.14);
    const arrowMesh = addOutlinedMesh(
      guideArrowGroup,
      arrowGeo,
      guideArrowMat,
      { pos: [0, 0.08, 1.85], castShadow: false, receiveShadow: false, outlineScale: 1.07 }
    );
    guideArrowGroup.userData.arrowMesh = arrowMesh;
    root.add(guideArrowGroup);

    const bodyPivot = new THREE.Group();
    root.add(bodyPivot);

    const palette = HERO_TIERS[0];
    const matVest = makeToonMat(palette.robe, { uncached: true }); // Red open vest
    const matStraw = makeToonMat(palette.hat, { uncached: true }); // Iconic golden straw hat
    const matTrim = makeToonMat(palette.trim, { uncached: true }); // Gold buttons & sash
    const matCape = makeToonMat(palette.cape, { uncached: true }); // Yellow waist sash tail
    const matHatBand = makeToonMat(0xd92626); // Crimson ribbon around straw hat
    const matShorts = makeToonMat(0x2563eb); // Blue denim shorts
    const matCuff = makeToonMat(0xf8fafc); // Fluffy white shorts cuff
    const matSkin = makeToonMat(0xffd3b0); // Warm peach skin
    const matHair = makeToonMat(0x18181b); // Spiky black hair
    const matSandal = makeToonMat(0xa16207); // Brown straw sandals
    const matScar = makeToonMat(0x7c2d12); // Scar under eye & chest
    const matWood = makeToonMat(0x9a6439);
    const matDarkWood = makeToonMat(0x6b4122);

    // Legs: Blue denim shorts + white fluffy cuff + bare shins + straw sandals
    const shortLegGeo = cachedGeo("luffy_short_leg", () => new THREE.CylinderGeometry(0.125, 0.145, 0.20, 10));
    const cuffGeo = cachedGeo("luffy_short_cuff", () => new THREE.TorusGeometry(0.132, 0.036, 7, 14));
    const shinGeo = cachedGeo("luffy_shin", () => new THREE.CylinderGeometry(0.082, 0.088, 0.15, 10));
    const sandalGeo = cachedGeo("luffy_sandal", () => new THREE.SphereGeometry(0.14, 10, 8));

    const leftLeg = new THREE.Group();
    leftLeg.position.set(-0.17, 0.34, 0);
    addOutlinedMesh(leftLeg, shortLegGeo, matShorts, { pos: [0, -0.02, 0] });
    addOutlinedMesh(leftLeg, cuffGeo, matCuff, { pos: [0, -0.12, 0], rot: [Math.PI * 0.5, 0, 0], outlineScale: 1.07 });
    addOutlinedMesh(leftLeg, shinGeo, matSkin, { pos: [0, -0.20, 0] });
    addOutlinedMesh(leftLeg, sandalGeo, matSandal, { pos: [0, -0.28, 0.04], scale: [0.95, 0.45, 1.38] });
    bodyPivot.add(leftLeg);

    const rightLeg = new THREE.Group();
    rightLeg.position.set(0.17, 0.34, 0);
    addOutlinedMesh(rightLeg, shortLegGeo, matShorts, { pos: [0, -0.02, 0] });
    addOutlinedMesh(rightLeg, cuffGeo, matCuff, { pos: [0, -0.12, 0], rot: [Math.PI * 0.5, 0, 0], outlineScale: 1.07 });
    addOutlinedMesh(rightLeg, shinGeo, matSkin, { pos: [0, -0.20, 0] });
    addOutlinedMesh(rightLeg, sandalGeo, matSandal, { pos: [0, -0.28, 0.04], scale: [0.95, 0.45, 1.38] });
    bodyPivot.add(rightLeg);

    // Blue shorts hip base
    addOutlinedMesh(
      bodyPivot,
      cachedGeo("luffy_hips", () => new THREE.CylinderGeometry(0.35, 0.36, 0.16, 16)),
      matShorts,
      { pos: [0, 0.34, 0], outlineScale: 1.06 }
    );

    // Core bare torso (visible through open red vest) + iconic X-shaped chest scar
    addOutlinedMesh(
      bodyPivot,
      cachedGeo("luffy_chest", () => new THREE.CylinderGeometry(0.285, 0.335, 0.58, 16)),
      matSkin,
      { pos: [0, 0.65, 0.01], outlineScale: 1.05 }
    );
    const chestScarGeo = cachedGeo("luffy_chest_scar", () => new THREE.BoxGeometry(0.20, 0.038, 0.03));
    addOutlinedMesh(bodyPivot, chestScarGeo, matScar, { pos: [0, 0.72, 0.305], rot: [0, 0, 0.68], outline: false });
    addOutlinedMesh(bodyPivot, chestScarGeo, matScar, { pos: [0, 0.72, 0.305], rot: [0, 0, -0.68], outline: false });

    // Open Red Vest (Back shell + Left & Right front lapels + Gold buttons)
    addOutlinedMesh(
      bodyPivot,
      cachedGeo("luffy_vest_back", () => new THREE.CylinderGeometry(0.31, 0.36, 0.56, 14)),
      matVest,
      { pos: [0, 0.64, -0.06], scale: [1.06, 1.0, 0.88], outlineScale: 1.06 }
    );
    const lapelGeo = cachedGeo("luffy_vest_lapel", () => new THREE.BoxGeometry(0.18, 0.54, 0.24));
    addOutlinedMesh(bodyPivot, lapelGeo, matVest, { pos: [-0.21, 0.64, 0.14], rot: [0, 0.22, 0], outlineScale: 1.06 });
    addOutlinedMesh(bodyPivot, lapelGeo, matVest, { pos: [0.21, 0.64, 0.14], rot: [0, -0.22, 0], outlineScale: 1.06 });
    const btnGeo = cachedGeo("luffy_vest_btn", () => new THREE.SphereGeometry(0.042, 8, 8));
    [0.54, 0.67, 0.80].forEach((by) => {
      addOutlinedMesh(bodyPivot, btnGeo, matTrim, { pos: [-0.145, by, 0.265], scale: [1, 1, 0.6], outline: false });
    });

    // Yellow Waist Sash + Knot
    addOutlinedMesh(
      bodyPivot,
      cachedGeo("luffy_sash", () => new THREE.CylinderGeometry(0.355, 0.365, 0.125, 16)),
      matTrim,
      { pos: [0, 0.43, 0], outlineScale: 1.06 }
    );
    addOutlinedMesh(
      bodyPivot,
      cachedGeo("luffy_sash_knot", () => new THREE.SphereGeometry(0.095, 8, 8)),
      matTrim,
      { pos: [-0.10, 0.43, 0.34], scale: [1.1, 0.9, 0.7], outlineScale: 1.08 }
    );

    // Flowing Yellow Sash Tail on back (keeps capeMesh slot for smooth walk animation)
    const capeMesh = new THREE.Group();
    capeMesh.position.set(0, 0.43, -0.32);
    addOutlinedMesh(
      capeMesh,
      cachedGeo("luffy_sash_tail", () => new THREE.ConeGeometry(0.16, 0.38, 8)),
      matCape,
      { pos: [-0.07, -0.14, -0.05], rot: [0.45, 0, -0.22], scale: [0.9, 1.0, 0.45], outlineScale: 1.07 }
    );
    addOutlinedMesh(
      capeMesh,
      cachedGeo("luffy_sash_tail", () => new THREE.ConeGeometry(0.16, 0.38, 8)),
      matCape,
      { pos: [0.08, -0.16, -0.06], rot: [0.52, 0, 0.24], scale: [0.85, 1.0, 0.45], outlineScale: 1.07 }
    );
    bodyPivot.add(capeMesh);

    // Sturdy Wooden Backpack Carrier ("지게" frame) widened for dual Ore & Stardust crate stacks
    const backpack = new THREE.Group();
    backpack.position.set(0, 0.62, -0.34);
    const postGeo = cachedGeo("pack_post", () => new THREE.BoxGeometry(0.08, 0.72, 0.08));
    addOutlinedMesh(backpack, postGeo, matWood, { pos: [-0.26, 0.14, 0] });
    addOutlinedMesh(backpack, postGeo, matWood, { pos: [0.26, 0.14, 0] });
    const barGeo = cachedGeo("pack_bar", () => new THREE.BoxGeometry(0.64, 0.075, 0.08));
    addOutlinedMesh(backpack, barGeo, matDarkWood, { pos: [0, 0.32, -0.02] });
    addOutlinedMesh(backpack, barGeo, matDarkWood, { pos: [0, -0.04, -0.02] });
    addOutlinedMesh(
      backpack,
      cachedGeo("pack_ledge_dual", () => new THREE.BoxGeometry(0.92, 0.08, 0.44)),
      matWood,
      { pos: [0, -0.14, -0.21] }
    );
    bodyPivot.add(backpack);

    // Dual-column crate stack anchor behind Luffy
    const backStackAnchor = new THREE.Group();
    backStackAnchor.position.set(0, 0.58, -0.58);
    bodyPivot.add(backStackAnchor);

    // Arms: Red short sleeves + bare peach forearms + clenched fists (Gomu Gomu punch!)
    const sleeveGeo = cachedGeo("luffy_sleeve", () => new THREE.CylinderGeometry(0.105, 0.135, 0.20, 10));
    const forearmGeo = cachedGeo("luffy_forearm", () => new THREE.CylinderGeometry(0.078, 0.088, 0.21, 10));
    const handGeo = cachedGeo("hero_hand", () => new THREE.SphereGeometry(0.108, 10, 8));

    const leftArm = new THREE.Group();
    leftArm.position.set(-0.37, 0.85, 0.02);
    addOutlinedMesh(leftArm, sleeveGeo, matVest, { pos: [0, -0.08, 0], rot: [0, 0, -0.18] });
    addOutlinedMesh(leftArm, forearmGeo, matSkin, { pos: [-0.03, -0.25, 0.01], rot: [0, 0, -0.12] });
    addOutlinedMesh(leftArm, handGeo, matSkin, { pos: [-0.04, -0.37, 0.03] });
    bodyPivot.add(leftArm);

    const rightArm = new THREE.Group();
    rightArm.position.set(0.37, 0.85, 0.02);
    addOutlinedMesh(rightArm, sleeveGeo, matVest, { pos: [0, -0.08, 0], rot: [0, 0, 0.18] });
    addOutlinedMesh(rightArm, forearmGeo, matSkin, { pos: [0.03, -0.25, 0.01], rot: [0, 0, 0.12] });
    addOutlinedMesh(rightArm, handGeo, matSkin, { pos: [0.04, -0.37, 0.03] });
    addOutlinedMesh(
      rightArm,
      cachedGeo("luffy_wrist_cuff", () => new THREE.TorusGeometry(0.085, 0.022, 6, 12)),
      matTrim,
      { pos: [0.04, -0.31, 0.02], rot: [Math.PI * 0.5, 0, 0], outline: false }
    );
    bodyPivot.add(rightArm);

    // Big 2등신 Chibi Monkey D. Luffy Head + Scar + Wide Grin + Spiky Black Hair
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 1.30, 0.02);
    addOutlinedMesh(
      headGroup,
      cachedGeo("hero_head", () => new THREE.SphereGeometry(0.46, 20, 16)),
      matSkin,
      { scale: [1.06, 0.96, 1.02], outlineScale: 1.05 }
    );

    // Human ears
    [-1, 1].forEach((side) => {
      addOutlinedMesh(
        headGroup,
        cachedGeo("luffy_ear", () => new THREE.SphereGeometry(0.105, 10, 8)),
        matSkin,
        { pos: [side * 0.45, -0.02, 0.0], scale: [0.55, 0.95, 0.72], outlineScale: 1.08 }
      );
    });

    buildCuteEyesAndCheeks(headGroup, 0.44, 0.16, 0.02);

    // Signature Scar with 2 stitches under Luffy's left eye (+X side)
    addOutlinedMesh(
      headGroup,
      cachedGeo("luffy_eye_scar", () => new THREE.BoxGeometry(0.13, 0.022, 0.02)),
      matScar,
      { pos: [0.165, -0.092, 0.445], rot: [0, 0, -0.18], outline: false }
    );
    const stitchGeo = cachedGeo("luffy_scar_stitch", () => new THREE.BoxGeometry(0.018, 0.048, 0.02));
    addOutlinedMesh(headGroup, stitchGeo, matScar, { pos: [0.135, -0.087, 0.448], rot: [0, 0, -0.18], outline: false });
    addOutlinedMesh(headGroup, stitchGeo, matScar, { pos: [0.195, -0.097, 0.448], rot: [0, 0, -0.18], outline: false });

    // Wide energetic Luffy grin
    addOutlinedMesh(
      headGroup,
      cachedGeo("luffy_mouth_bg", () => new THREE.BoxGeometry(0.25, 0.095, 0.04)),
      makeToonMat(0x3b1818),
      { pos: [0, -0.175, 0.42], outline: false }
    );
    addOutlinedMesh(
      headGroup,
      cachedGeo("luffy_grin", () => new THREE.BoxGeometry(0.21, 0.068, 0.045)),
      makeToonMat(0xffffff),
      { pos: [0, -0.172, 0.425], outline: false }
    );

    // Messy Spiky Jet-Black Hair Cap & Bangs
    addOutlinedMesh(
      headGroup,
      cachedGeo("luffy_hair_cap", () => new THREE.SphereGeometry(0.475, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.56)),
      matHair,
      { pos: [0, 0.04, -0.03], scale: [1.06, 0.96, 1.04], outlineScale: 1.04 }
    );
    const spikeGeo = cachedGeo("luffy_hair_spike", () => new THREE.ConeGeometry(0.088, 0.23, 6));
    [
      { pos: [-0.28, 0.19, 0.36], rot: [2.25, 0, 0.42] },
      { pos: [-0.14, 0.22, 0.41], rot: [2.35, 0, 0.18] },
      { pos: [0.00, 0.23, 0.43], rot: [2.40, 0, 0.00] },
      { pos: [0.14, 0.22, 0.41], rot: [2.35, 0, -0.18] },
      { pos: [0.28, 0.19, 0.36], rot: [2.25, 0, -0.42] },
      { pos: [-0.41, 0.10, 0.16], rot: [1.85, 0, 0.85] },
      { pos: [0.41, 0.10, 0.16], rot: [1.85, 0, -0.85] },
      { pos: [-0.24, 0.06, -0.42], rot: [-2.15, 0, 0.35] },
      { pos: [0.00, 0.05, -0.45], rot: [-2.25, 0, 0.00] },
      { pos: [0.24, 0.06, -0.42], rot: [-2.15, 0, -0.35] },
    ].forEach((sp) => {
      addOutlinedMesh(headGroup, spikeGeo, matHair, { pos: sp.pos, rot: sp.rot, outline: false });
    });

    // Iconic Golden Straw Hat with Crimson Red Ribbon Band (tilted slightly back)
    const hatGroup = new THREE.Group();
    hatGroup.position.set(0, 0.28, -0.05);
    hatGroup.rotation.x = -0.16;
    addOutlinedMesh(
      hatGroup,
      cachedGeo("luffy_hat_brim", () => new THREE.CylinderGeometry(0.74, 0.78, 0.055, 24)),
      matStraw,
      { pos: [0, 0, 0], outlineScale: 1.04 }
    );
    addOutlinedMesh(
      hatGroup,
      cachedGeo("luffy_hat_band", () => new THREE.CylinderGeometry(0.45, 0.465, 0.13, 20)),
      matHatBand,
      { pos: [0, 0.08, 0], outlineScale: 1.05 }
    );
    addOutlinedMesh(
      hatGroup,
      cachedGeo("luffy_hat_crown", () => new THREE.SphereGeometry(0.455, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.56)),
      matStraw,
      { pos: [0, 0.11, 0], scale: [1.0, 0.72, 1.0], outlineScale: 1.05 }
    );
    addOutlinedMesh(
      hatGroup,
      cachedGeo("luffy_hat_ring", () => new THREE.TorusGeometry(0.24, 0.024, 6, 16)),
      makeToonMat(0xd9a826),
      { pos: [0, 0.40, 0], rot: [Math.PI * 0.5, 0, 0], outline: false }
    );
    headGroup.add(hatGroup);
    bodyPivot.add(headGroup);

    return {
      root,
      bodyPivot,
      headGroup,
      leftArm,
      rightArm,
      leftLeg,
      rightLeg,
      capeMesh,
      auraMesh,
      auraMat,
      shadowMesh,
      guideArrowGroup,
      guideArrowMat,
      backStackAnchor,
      materials: { robe: matVest, hat: matStraw, trim: matTrim, cape: matCape },
      tierScale: 1.0,
    };
  }

  function updateHeroTier(hero, tier) {
    if (!hero) return;
    const idx = Math.max(0, Math.min(HERO_TIERS.length - 1, tier | 0));
    const p = HERO_TIERS[idx];
    hero.tierScale = 1 + Math.min(tier, 5) * 0.045;
    if (hero.materials) {
      if (hero.materials.robe && hero.materials.robe.color) hero.materials.robe.color.setHex(p.robe);
      if (hero.materials.hat && hero.materials.hat.color) hero.materials.hat.color.setHex(p.hat);
      if (hero.materials.trim && hero.materials.trim.color) hero.materials.trim.color.setHex(p.trim);
      if (hero.materials.cape && hero.materials.cape.color) hero.materials.cape.color.setHex(p.cape);
    }
    if (hero.auraMat && hero.auraMat.color) {
      hero.auraMat.color.setHex(p.aura);
      hero.auraMat.opacity = 0.22 + Math.min(tier, 5) * 0.045;
    }
  }

  function animateHero(hero, state, dt) {
    if (!hero || !hero.bodyPivot) return;
    const speed = state.speed || 0;
    const walkPhase = state.walkPhase || 0;
    const swingTimer = state.swingTimer || 0;
    const swingDuration = state.swingDuration || 0.28;
    const time = state.time || 0;

    const moveFactor = Math.min(1, speed / 7.5);
    const stepSin = Math.sin(walkPhase);
    const bounce = Math.abs(stepSin) * 0.095 * moveFactor + Math.sin(time * 3.0) * 0.018 * (1 - moveFactor);

    const sc = hero.tierScale || 1.0;
    hero.bodyPivot.scale.set(sc, sc, sc);
    hero.bodyPivot.position.y = bounce;

    const legSwing = stepSin * 0.68 * moveFactor;
    if (hero.leftLeg) hero.leftLeg.rotation.x = legSwing;
    if (hero.rightLeg) hero.rightLeg.rotation.x = -legSwing;
    if (hero.leftArm) hero.leftArm.rotation.x = -legSwing * 0.85 - 0.12 * moveFactor;

    let swingArmAngle = legSwing * 0.85;
    let torsoTwist = stepSin * 0.06 * moveFactor;
    if (swingTimer > 0) {
      const p = 1 - Math.max(0, Math.min(1, swingTimer / swingDuration));
      const arc = Math.sin(p * Math.PI);
      swingArmAngle = -1.65 * arc + 0.35;
      torsoTwist = -0.36 * arc;
    }
    if (hero.rightArm) {
      hero.rightArm.rotation.x = swingArmAngle;
      hero.rightArm.rotation.z = swingTimer > 0 ? -0.32 : 0;
    }
    hero.bodyPivot.rotation.y = torsoTwist;
    hero.bodyPivot.rotation.x = 0.08 * moveFactor;
    if (hero.headGroup) {
      hero.headGroup.rotation.z = Math.cos(walkPhase * 0.5) * 0.05 * moveFactor;
      hero.headGroup.rotation.x = -0.05 * moveFactor + Math.sin(time * 2.2) * 0.025;
    }
    if (hero.capeMesh) {
      hero.capeMesh.rotation.x = 0.18 * moveFactor + Math.abs(Math.sin(walkPhase)) * 0.16 * moveFactor + Math.sin(time * 4) * 0.03;
    }
    if (hero.auraMesh) {
      hero.auraMesh.rotation.z += (dt || 0.016) * 0.9;
    }
  }

  // ===========================================================================
  // 2. Cute Pastel Fairy Worker (나비 날개 요정 일꾼)
  // ===========================================================================
  const FAIRY_COLORS = [0xff82b2, 0x62dfb2, 0x73c4ff, 0xc38cff, 0xffae66, 0xffd15c];

  function createFairyWorker(idx = 0) {
    const root = new THREE.Group();
    root.add(makeShadowCircle(0.42, 0.18));

    const bodyPivot = new THREE.Group();
    root.add(bodyPivot);

    const dressColor = FAIRY_COLORS[idx % FAIRY_COLORS.length];
    const matDress = makeToonMat(dressColor);
    const matHair = makeToonMat(idx % 2 === 0 ? 0xffdd78 : 0xff9ec4);
    const matSkin = makeToonMat(0xffd7bc);
    const matWing = new THREE.MeshBasicMaterial({
      color: 0xdffbff,
      transparent: true,
      opacity: 0.68,
      side: THREE.DoubleSide !== undefined ? THREE.DoubleSide : 2,
    });

    // Petal skirt dress
    addOutlinedMesh(
      bodyPivot,
      cachedGeo("fairy_dress", () => new THREE.ConeGeometry(0.30, 0.52, 12)),
      matDress,
      { pos: [0, 0.44, 0], outlineScale: 1.07 }
    );
    // Tiny legs
    const fLegGeo = cachedGeo("fairy_leg", () => new THREE.CylinderGeometry(0.055, 0.06, 0.22, 8));
    addOutlinedMesh(bodyPivot, fLegGeo, matSkin, { pos: [-0.09, 0.14, 0] });
    addOutlinedMesh(bodyPivot, fLegGeo, matSkin, { pos: [0.09, 0.14, 0] });

    // Big cute head + twin hair buns + flower clip
    const head = new THREE.Group();
    head.position.set(0, 0.88, 0.01);
    addOutlinedMesh(
      head,
      cachedGeo("fairy_head", () => new THREE.SphereGeometry(0.30, 16, 14)),
      matSkin,
      { outlineScale: 1.06 }
    );
    buildCuteEyesAndCheeks(head, 0.27, 0.10, -0.02);
    addOutlinedMesh(
      head,
      cachedGeo("fairy_hair", () => new THREE.SphereGeometry(0.315, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.54)),
      matHair,
      { pos: [0, 0.04, -0.02], rot: [-0.18, 0, 0], outlineScale: 1.06 }
    );
    addOutlinedMesh(
      head,
      cachedGeo("fairy_bun", () => new THREE.SphereGeometry(0.11, 10, 8)),
      matHair,
      { pos: [0, 0.30, -0.08], outlineScale: 1.08 }
    );
    addOutlinedMesh(
      head,
      cachedGeo("fairy_flower", () => new THREE.OctahedronGeometry(0.085, 0)),
      makeToonMat(0xfff07a, { emissive: 0xffd74a, emissiveIntensity: 0.25 }),
      { pos: [0.16, 0.24, 0.14] }
    );
    bodyPivot.add(head);

    // Iridescent double butterfly wings
    const upperWingGeo = cachedGeo("wing_up", () => new THREE.BoxGeometry(0.42, 0.34, 0.03));
    const lowerWingGeo = cachedGeo("wing_lo", () => new THREE.BoxGeometry(0.28, 0.24, 0.03));
    const wingRimMat = makeToonMat(dressColor, { transparent: true, opacity: 0.82 });

    function makeWing(side) {
      const w = new THREE.Group();
      w.position.set(side * 0.10, 0.58, -0.18);
      const u = new THREE.Mesh(upperWingGeo, matWing);
      u.position.set(side * 0.24, 0.14, -0.04);
      u.rotation.z = side * 0.35;
      u.rotation.y = side * -0.25;
      w.add(u);
      const l = new THREE.Mesh(lowerWingGeo, wingRimMat);
      l.position.set(side * 0.18, -0.12, -0.04);
      l.rotation.z = side * -0.22;
      l.rotation.y = side * -0.25;
      w.add(l);
      return w;
    }

    const leftWing = makeWing(-1);
    const rightWing = makeWing(1);
    bodyPivot.add(leftWing);
    bodyPivot.add(rightWing);

    const bagAnchor = new THREE.Group();
    bagAnchor.position.set(0, 0.56, -0.32);
    bagAnchor.scale.set(0.68, 0.68, 0.68);
    bodyPivot.add(bagAnchor);

    return {
      root,
      bodyPivot,
      leftWing,
      rightWing,
      bagAnchor,
      materials: { dress: matDress, wing: matWing },
      _phase: (idx * 1.37) % (Math.PI * 2),
    };
  }

  function animateFairy(fairy, dt) {
    if (!fairy) return;
    fairy._phase = (fairy._phase || 0) + (dt || 0.016);
    const t = fairy._phase;
    if (fairy.bodyPivot) {
      fairy.bodyPivot.position.y = 0.14 + Math.sin(t * 5.2) * 0.075;
    }
    const flap = Math.sin(t * 24) * 0.55;
    if (fairy.leftWing) fairy.leftWing.rotation.y = -0.25 + flap;
    if (fairy.rightWing) fairy.rightWing.rotation.y = 0.25 - flap;
  }

  // ===========================================================================
  // 3. Animal-Hood Storybook Customer Villagers (여우/토끼/곰/고양이 후드 손님)
  // ===========================================================================
  const CUSTOMER_VARIANTS = [
    { name: "fox", hood: 0xf27e3d, earInner: 0xfff0d4, tunic: 0x5c82d6, kind: "fox" },
    { name: "bunny", hood: 0xf7cddb, earInner: 0xff8ea6, tunic: 0x73b87a, kind: "bunny" },
    { name: "bear", hood: 0xa46b47, earInner: 0xe6be9a, tunic: 0xe8a838, kind: "bear" },
    { name: "cat", hood: 0x6ac2ac, earInner: 0xffc6d4, tunic: 0x8e67c9, kind: "cat" },
  ];

  function createAnimalCustomer(variantIdx = 0, roleType = "villager") {
    const v = CUSTOMER_VARIANTS[variantIdx % CUSTOMER_VARIANTS.length];
    const root = new THREE.Group();
    root.add(makeShadowCircle(0.56, 0.22));

    const bodyPivot = new THREE.Group();
    root.add(bodyPivot);

    const tunicHex = roleType === "vip" ? 0x6b2256 : roleType === "wizard" ? 0x3b48a8 : v.tunic;
    const matHood = makeToonMat(roleType === "vip" ? 0xf6c959 : roleType === "wizard" ? 0x5c6fe0 : v.hood);
    const matInner = makeToonMat(v.earInner);
    const matTunic = makeToonMat(tunicHex);
    const matSkin = makeToonMat(0xffd7bc);
    const matBoot = makeToonMat(0x523426);

    const legGeo = cachedGeo("cust_leg", () => new THREE.CylinderGeometry(0.09, 0.10, 0.30, 8));
    const leftLeg = new THREE.Group();
    leftLeg.position.set(-0.14, 0.28, 0);
    addOutlinedMesh(leftLeg, legGeo, matBoot, { pos: [0, -0.10, 0] });
    bodyPivot.add(leftLeg);

    const rightLeg = new THREE.Group();
    rightLeg.position.set(0.14, 0.28, 0);
    addOutlinedMesh(rightLeg, legGeo, matBoot, { pos: [0, -0.10, 0] });
    bodyPivot.add(rightLeg);

    // Cozy villager tunic + white apron
    addOutlinedMesh(
      bodyPivot,
      cachedGeo("cust_tunic", () => new THREE.CylinderGeometry(0.25, 0.38, 0.56, 14)),
      matTunic,
      { pos: [0, 0.52, 0] }
    );
    addOutlinedMesh(
      bodyPivot,
      cachedGeo("cust_apron", () => new THREE.BoxGeometry(0.32, 0.36, 0.08)),
      makeToonMat(0xfff5e4),
      { pos: [0, 0.45, 0.30], outlineScale: 1.07 }
    );

    const armGeo = cachedGeo("cust_arm", () => new THREE.CylinderGeometry(0.085, 0.10, 0.32, 8));
    const handGeo = cachedGeo("cust_hand", () => new THREE.SphereGeometry(0.09, 8, 8));
    const leftArm = new THREE.Group();
    leftArm.position.set(-0.31, 0.72, 0);
    addOutlinedMesh(leftArm, armGeo, matTunic, { pos: [0, -0.13, 0] });
    addOutlinedMesh(leftArm, handGeo, matSkin, { pos: [0, -0.30, 0] });
    bodyPivot.add(leftArm);

    const rightArm = new THREE.Group();
    rightArm.position.set(0.31, 0.72, 0);
    addOutlinedMesh(rightArm, armGeo, matTunic, { pos: [0, -0.13, 0] });
    addOutlinedMesh(rightArm, handGeo, matSkin, { pos: [0, -0.30, 0] });
    bodyPivot.add(rightArm);

    // Cute 2등신 Face + Animal Hood
    const head = new THREE.Group();
    head.position.set(0, 1.08, 0.02);
    addOutlinedMesh(
      head,
      cachedGeo("cust_hood_shell", () => new THREE.SphereGeometry(0.40, 18, 14)),
      matHood,
      { outlineScale: 1.05 }
    );
    addOutlinedMesh(
      head,
      cachedGeo("cust_face", () => new THREE.SphereGeometry(0.33, 16, 12)),
      matSkin,
      { pos: [0, -0.02, 0.12], outline: false }
    );
    buildCuteEyesAndCheeks(head, 0.43, 0.12, -0.03);

    // Ears by animal kind
    [-1, 1].forEach((side) => {
      if (v.kind === "bunny") {
        addOutlinedMesh(
          head,
          cachedGeo("ear_bunny", () => new THREE.CylinderGeometry(0.075, 0.095, 0.40, 8)),
          matHood,
          { pos: [side * 0.16, 0.48, -0.02], rot: [-0.08, 0, side * -0.14] }
        );
        addOutlinedMesh(
          head,
          cachedGeo("ear_bunny_in", () => new THREE.BoxGeometry(0.07, 0.24, 0.05)),
          matInner,
          { pos: [side * 0.16, 0.46, 0.04], rot: [-0.08, 0, side * -0.14], outline: false }
        );
      } else if (v.kind === "bear") {
        addOutlinedMesh(
          head,
          cachedGeo("ear_bear", () => new THREE.SphereGeometry(0.145, 10, 8)),
          matHood,
          { pos: [side * 0.28, 0.30, 0] }
        );
        addOutlinedMesh(
          head,
          cachedGeo("ear_bear_in", () => new THREE.SphereGeometry(0.08, 8, 8)),
          matInner,
          { pos: [side * 0.28, 0.30, 0.08], outline: false }
        );
      } else {
        // fox & cat pointed ears
        addOutlinedMesh(
          head,
          cachedGeo("ear_point", () => new THREE.ConeGeometry(0.14, 0.30, 6)),
          matHood,
          { pos: [side * 0.24, 0.36, 0.02], rot: [0.05, 0, side * -0.26] }
        );
        addOutlinedMesh(
          head,
          cachedGeo("ear_point_in", () => new THREE.ConeGeometry(0.08, 0.18, 6)),
          matInner,
          { pos: [side * 0.24, 0.34, 0.08], rot: [0.05, 0, side * -0.26], outline: false }
        );
      }
    });
    bodyPivot.add(head);

    if (roleType === "vip") {
      // Golden Noble Crown + Scarlet Silk Collar for 1호기 Rich VIP Customers
      const matCrown = makeToonMat(0xffd84d, { emissive: 0xd99b00, emissiveIntensity: 0.22 });
      addOutlinedMesh(
        head,
        cachedGeo("vip_crown_band", () => new THREE.CylinderGeometry(0.24, 0.22, 0.14, 8)),
        matCrown,
        { pos: [0, 0.44, 0], outlineScale: 1.06 }
      );
      addOutlinedMesh(
        head,
        cachedGeo("vip_crown_gem", () => new THREE.OctahedronGeometry(0.08, 0)),
        makeToonMat(0xff4277, { emissive: 0xff1e56, emissiveIntensity: 0.3 }),
        { pos: [0, 0.50, 0.20], outline: false }
      );
    } else if (roleType === "wizard") {
      // Miniature Azure Starlight Wizard Hat for 2호기 Wizard Customers
      const matWizHat = makeToonMat(0x4a38a8);
      const matWizBrim = makeToonMat(0xffcf52);
      addOutlinedMesh(
        head,
        cachedGeo("cust_wiz_brim", () => new THREE.CylinderGeometry(0.46, 0.48, 0.05, 16)),
        matWizBrim,
        { pos: [0, 0.36, 0], outlineScale: 1.05 }
      );
      addOutlinedMesh(
        head,
        cachedGeo("cust_wiz_cone", () => new THREE.ConeGeometry(0.30, 0.56, 14)),
        matWizHat,
        { pos: [0, 0.64, -0.02], rot: [-0.08, 0, 0.04], outlineScale: 1.05 }
      );
    }

    return {
      root,
      bodyPivot,
      leftArm,
      rightArm,
      leftLeg,
      rightLeg,
      materials: { hood: matHood, tunic: matTunic },
      _phase: (variantIdx * 1.1) % (Math.PI * 2),
    };
  }

  function animateCustomer(cust, walking, dt) {
    if (!cust || !cust.bodyPivot) return;
    cust._phase = (cust._phase || 0) + (dt || 0.016) * (walking ? 11.5 : 2.6);
    const p = cust._phase;
    if (walking) {
      const s = Math.sin(p);
      cust.bodyPivot.position.y = Math.abs(s) * 0.07;
      if (cust.leftLeg) cust.leftLeg.rotation.x = s * 0.58;
      if (cust.rightLeg) cust.rightLeg.rotation.x = -s * 0.58;
      if (cust.leftArm) cust.leftArm.rotation.x = -s * 0.52;
      if (cust.rightArm) cust.rightArm.rotation.x = s * 0.52;
    } else {
      cust.bodyPivot.position.y = Math.sin(p) * 0.022;
      if (cust.leftLeg) cust.leftLeg.rotation.x *= 0.85;
      if (cust.rightLeg) cust.rightLeg.rotation.x *= 0.85;
      if (cust.leftArm) cust.leftArm.rotation.x *= 0.85;
      if (cust.rightArm) cust.rightArm.rotation.x *= 0.85;
    }
  }

  // ===========================================================================
  // 4. Wide Chunky 3D Wooden Crate Blocks (0.95m x 0.20m x 0.62m) & Gem Brick
  // ===========================================================================
  const CRATE_W = 0.95;
  const CRATE_H = 0.20;
  const CRATE_D = 0.62;

  function createResourceCrate(type = "blue_ore") {
    const g = new THREE.Group();
    g.userData.itemType = type;

    if (type === "mana_gem" || type === "cash_bundle") {
      // Crisp 100% Green Cash Bill Bundle (초록 지폐 다발)
      addOutlinedMesh(
        g,
        cachedGeo("cash_bundle_body", () => new THREE.BoxGeometry(0.48, 0.13, 0.28)),
        makeToonMat(0x2ecc71, { emissive: 0x1e9e53, emissiveIntensity: 0.26 }),
        { pos: [0, 0.065, 0], castShadow: false, receiveShadow: false, outlineScale: 1.07 }
      );
      addOutlinedMesh(
        g,
        cachedGeo("cash_bundle_top", () => new THREE.BoxGeometry(0.42, 0.025, 0.22)),
        makeToonMat(0x7af5a8, { emissive: 0x3ad97b, emissiveIntensity: 0.2 }),
        { pos: [0, 0.132, 0], castShadow: false, receiveShadow: false, outline: false }
      );
      addOutlinedMesh(
        g,
        cachedGeo("cash_bundle_band", () => new THREE.BoxGeometry(0.12, 0.145, 0.30)),
        makeToonMat(0xfff1a8, { emissive: 0xf7d046, emissiveIntensity: 0.2 }),
        { pos: [0, 0.068, 0], castShadow: false, receiveShadow: false, outline: false }
      );
      return g;
    }

    if (type === "dim1" || type === "dim2" || type === "dim3") {
      if (type === "dim1") {
        // Tier 1: Violet Arcane Energy Orb + Single Golden Orbital Ring
        const matCore = makePbrMat(0xa855f7, { metalness: 0.25, roughness: 0.12, emissive: 0x9333ea, emissiveIntensity: 0.65, transparent: true, opacity: 0.92 });
        const matRing = makePbrMat(0xe6c27a, { metalness: 0.90, roughness: 0.18, emissive: 0xa855f7, emissiveIntensity: 0.24 });
        addOutlinedMesh(
          g,
          cachedGeo("dim_orb_dim1", () => new THREE.OctahedronGeometry(0.23, 0)),
          matCore,
          { pos: [0, 0.24, 0], scale: [0.95, 1.30, 0.95], castShadow: false, outlineScale: 1.06 }
        );
        addOutlinedMesh(
          g,
          cachedGeo("dim_orb_ring", () => new THREE.TorusGeometry(0.28, 0.04, 6, 14)),
          matRing,
          { pos: [0, 0.24, 0], rot: [Math.PI * 0.45, 0.3, 0], castShadow: false, outline: false }
        );
      } else if (type === "dim2") {
        // Tier 2: Dual-Axis Red Star Core + X-Crossed Orbital Rings
        const matCore = makePbrMat(0xef4444, { metalness: 0.28, roughness: 0.08, emissive: 0xdc2626, emissiveIntensity: 0.72, transparent: true, opacity: 0.92 });
        const matRing = makePbrMat(0xfecaca, { metalness: 0.85, roughness: 0.15, emissive: 0xf87171, emissiveIntensity: 0.35 });
        addOutlinedMesh(
          g,
          cachedGeo("dim_orb_dim2", () => new THREE.SphereGeometry(0.18, 10, 10)),
          matCore,
          { pos: [0, 0.25, 0], castShadow: false, outlineScale: 1.06 }
        );
        addOutlinedMesh(
          g,
          cachedGeo("dim_orb_ring2", () => new THREE.TorusGeometry(0.28, 0.035, 6, 16)),
          matRing,
          { pos: [0, 0.25, 0], rot: [0.75, 0.5, 0], castShadow: false, outline: false }
        );
        addOutlinedMesh(
          g,
          cachedGeo("dim_orb_ring2", () => new THREE.TorusGeometry(0.28, 0.035, 6, 16)),
          matRing,
          { pos: [0, 0.25, 0], rot: [-0.75, -0.5, 0], castShadow: false, outline: false }
        );
      } else {
        // Tier 3: Celestial Gold Sun Core + 4 Radiant Solar Spikes + Halo Ring
        const matCore = makePbrMat(0xfacc15, { metalness: 0.35, roughness: 0.08, emissive: 0xf59e0b, emissiveIntensity: 0.8 });
        const matRay = makePbrMat(0xfef08a, { metalness: 0.85, roughness: 0.12, emissive: 0xfbbf24, emissiveIntensity: 0.55 });
        addOutlinedMesh(
          g,
          cachedGeo("dim_orb_dim3_sun", () => new THREE.IcosahedronGeometry(0.19, 0)),
          matCore,
          { pos: [0, 0.26, 0], castShadow: false, outlineScale: 1.06 }
        );
        const spikeGeo = cachedGeo("dim_orb_dim3_spike", () => new THREE.ConeGeometry(0.06, 0.24, 4));
        for (let i = 0; i < 4; i++) {
          const ang = (i * Math.PI) / 2;
          addOutlinedMesh(
            g,
            spikeGeo,
            matRay,
            { pos: [Math.cos(ang) * 0.22, 0.26, Math.sin(ang) * 0.22], rot: [0, -ang, -Math.PI * 0.5], castShadow: false, outline: false }
          );
        }
        addOutlinedMesh(
          g,
          cachedGeo("dim_orb_ring3", () => new THREE.TorusGeometry(0.30, 0.038, 6, 18)),
          matRay,
          { pos: [0, 0.26, 0], rot: [Math.PI * 0.5, 0, 0], castShadow: false, outline: false }
        );
      }
      return g;
    }

    const isElixir = type === "royal_elixir" || type === "elixir_5x";
    const isCutGem = type === "cut_gem" || type === "cut_gem_3x";
    const isOre = type === "blue_ore" || type === "starlight_crystal";
    const isHerb = type === "rainbow_herb" || type === "rainbow_berry";
    const isPotion = type === "magic_potion" || type === "potion_2x";

    // Wide wooden crate base + raised edge trim (0.95 x 0.20 x 0.62)
    const matWoodBase = makeToonMat(isElixir ? 0xc28a49 : isCutGem ? 0x624a78 : isOre ? 0x6a5547 : 0xb87e48);
    const matWoodTrim = makeToonMat(isElixir ? 0xf5ca52 : isOre ? 0x4b3c33 : 0x7b4c28);

    addOutlinedMesh(
      g,
      cachedGeo("crate_plank_base", () => new THREE.BoxGeometry(CRATE_W, 0.09, CRATE_D)),
      matWoodBase,
      { pos: [0, 0.045, 0], castShadow: true, receiveShadow: true, outlineScale: 1.045 }
    );
    // Two long side slats + end caps creating a distinct wooden crate tray
    addOutlinedMesh(
      g,
      cachedGeo("crate_rail_fb", () => new THREE.BoxGeometry(CRATE_W + 0.02, 0.09, 0.06)),
      matWoodTrim,
      { pos: [0, 0.115, CRATE_D * 0.5 - 0.03], castShadow: false, outlineScale: 1.04 }
    );
    addOutlinedMesh(
      g,
      cachedGeo("crate_rail_fb", () => new THREE.BoxGeometry(CRATE_W + 0.02, 0.09, 0.06)),
      matWoodTrim,
      { pos: [0, 0.115, -CRATE_D * 0.5 + 0.03], castShadow: false, outlineScale: 1.04 }
    );
    addOutlinedMesh(
      g,
      cachedGeo("crate_rail_lr", () => new THREE.BoxGeometry(0.06, 0.09, CRATE_D - 0.08)),
      matWoodTrim,
      { pos: [-CRATE_W * 0.5 + 0.03, 0.115, 0], castShadow: false, outline: false }
    );
    addOutlinedMesh(
      g,
      cachedGeo("crate_rail_lr", () => new THREE.BoxGeometry(0.06, 0.09, CRATE_D - 0.08)),
      matWoodTrim,
      { pos: [CRATE_W * 0.5 - 0.03, 0.115, 0], castShadow: false, outline: false }
    );

    // Packed 3D cargo inside the crate by itemType
    if (populateV10CrateContents(g, type)) {
      g.userData.crateType = type;
    } else if (isOre) {
      // Cobalt/Sapphire Blue Raw Ore Chunks (푸른 원석)
      const matOre1 = makeToonMat(0x2c8dff, { emissive: 0x1565d8, emissiveIntensity: 0.28 });
      const matOre2 = makeToonMat(0x74d2ff, { emissive: 0x35a7ff, emissiveIntensity: 0.34 });
      const shardGeo = cachedGeo("crate_ore_chunk", () => new THREE.DodecahedronGeometry(0.115, 0));
      for (let i = 0; i < 6; i++) {
        const col = i % 3;
        const row = (i / 3) | 0;
        const m = new THREE.Mesh(shardGeo, i % 2 === 0 ? matOre1 : matOre2);
        m.position.set(-0.27 + col * 0.27, 0.135, -0.12 + row * 0.24);
        m.scale.set(1.08, 0.78, 1.05);
        m.rotation.set(0.2 * (row - 0.5), col * 0.6, 0.18 * (col - 1));
        g.add(m);
      }
    } else if (isHerb) {
      // Vibrant Rainbow Herbs & Mystical Blossoms (무지개 약초)
      const herbColors = [0x3be36d, 0xff62b8, 0xffcc42, 0x56d8ff, 0xa86bff, 0x62f284];
      const stemGeo = cachedGeo("crate_herb_stem", () => new THREE.CylinderGeometry(0.04, 0.055, 0.14, 6));
      const bloomGeo = cachedGeo("crate_herb_bloom", () => new THREE.DodecahedronGeometry(0.075, 0));
      const matStem = makeToonMat(0x36b554);
      for (let i = 0; i < 6; i++) {
        const col = i % 3;
        const row = (i / 3) | 0;
        const x = -0.26 + col * 0.26;
        const z = -0.11 + row * 0.22;
        const st = new THREE.Mesh(stemGeo, matStem);
        st.position.set(x, 0.13, z);
        st.rotation.z = (col - 1) * 0.22;
        g.add(st);
        const bl = new THREE.Mesh(
          bloomGeo,
          makeToonMat(herbColors[i % herbColors.length], { emissive: herbColors[i % herbColors.length], emissiveIntensity: 0.25 })
        );
        bl.position.set(x, 0.20, z);
        g.add(bl);
      }
    } else if (isPotion) {
      const matBottle = makeToonMat(0x3be898, { emissive: 0x16b56d, emissiveIntensity: 0.28 });
      const matCork = makeToonMat(0xffd252);
      const potGeo = cachedGeo("crate_potion_body", () => new THREE.CylinderGeometry(0.075, 0.095, 0.12, 8));
      const corkGeo = cachedGeo("crate_potion_cork", () => new THREE.CylinderGeometry(0.045, 0.045, 0.045, 6));
      for (let i = 0; i < 4; i++) {
        const x = -0.30 + i * 0.20;
        const body = new THREE.Mesh(potGeo, matBottle);
        body.position.set(x, 0.135, 0);
        g.add(body);
        const cork = new THREE.Mesh(corkGeo, matCork);
        cork.position.set(x, 0.195, 0);
        g.add(cork);
      }
    } else if (isCutGem) {
      const matGem1 = makeToonMat(0xc56bff, { emissive: 0x9b36ff, emissiveIntensity: 0.35 });
      const matGem2 = makeToonMat(0x52f2ff, { emissive: 0x1ac7ff, emissiveIntensity: 0.35 });
      const gemGeo = cachedGeo("crate_cut_gem", () => new THREE.ConeGeometry(0.11, 0.13, 6));
      for (let i = 0; i < 4; i++) {
        const x = -0.29 + i * 0.195;
        const m = new THREE.Mesh(gemGeo, i % 2 === 0 ? matGem1 : matGem2);
        m.position.set(x, 0.14, (i % 2 - 0.5) * 0.07);
        g.add(m);
      }
    } else {
      // royal_elixir / elixir_5x: golden-rainbow elixir ampoules
      const colors = [0xff5eb8, 0xffd245, 0x52efff, 0xb875ff];
      const ampGeo = cachedGeo("crate_elixir_amp", () => new THREE.CylinderGeometry(0.07, 0.085, 0.135, 8));
      const capGeo = cachedGeo("crate_elixir_cap", () => new THREE.OctahedronGeometry(0.05, 0));
      const matCap = makeToonMat(0xffe670, { emissive: 0xffb824, emissiveIntensity: 0.35 });
      for (let i = 0; i < 4; i++) {
        const x = -0.30 + i * 0.20;
        const amp = new THREE.Mesh(ampGeo, makeToonMat(colors[i % colors.length], { emissive: colors[i % colors.length], emissiveIntensity: 0.28 }));
        amp.position.set(x, 0.14, 0);
        g.add(amp);
        const cap = new THREE.Mesh(capGeo, matCap);
        cap.position.set(x, 0.21, 0);
        g.add(cap);
      }
    }

    return g;
  }

  // ===========================================================================
  // 5. North 3-Bay Production Line Machines + Animated 3D Conveyor Belts
  // ===========================================================================
  function createProductionMachine(kind = "cauldron") {
    const root = new THREE.Group();
    applyCocAO(root, 2.0, 0.025);
    const visualRoot = new THREE.Group();
    root.add(visualRoot);

    const cobbleMap = getCocMap("coc_cobble", 1, 1);
    const matIron = makeToonMat(0x525073);
    const matGold = makePbrMat(0xe6c27a, { metalness: 0.86, roughness: 0.24, emissive: 0xb87a10, emissiveIntensity: 0.14 });
    const matStone = makeToonMat(cobbleMap ? 0xdad4c6 : 0x7c7b96, { map: cobbleMap, mapKey: "coc_cobble" });
    const matBeltFrame = makeToonMat(0x524c63);
    const matSlat = makeToonMat(0x9d99b8);

    // Base plinth + Horizontal 3D Conveyor Belt Bridge running left -> right
    addOutlinedMesh(
      visualRoot,
      cachedGeo("mach_base", () => new THREE.BoxGeometry(2.7, 0.28, 2.2)),
      matStone,
      { pos: [0, 0.14, 0], outlineScale: 1.04 }
    );

    const conveyorGroup = new THREE.Group();
    conveyorGroup.position.set(0, 0.48, 0.72);
    addOutlinedMesh(
      conveyorGroup,
      cachedGeo("conv_rail", () => new THREE.BoxGeometry(3.2, 0.22, 0.92)),
      matBeltFrame,
      { pos: [0, 0, 0], outlineScale: 1.04 }
    );
    const conveyorSlats = [];
    const slatGeo = cachedGeo("conv_slat", () => new THREE.BoxGeometry(0.14, 0.05, 0.80));
    for (let i = 0; i < 8; i++) {
      const slat = new THREE.Mesh(slatGeo, matSlat);
      slat.position.set(-1.4 + i * 0.40, 0.12, 0);
      conveyorGroup.add(slat);
      conveyorSlats.push(slat);
    }
    visualRoot.add(conveyorGroup);

    let stirGroup = null;
    let sawWheel = null;
    let turbineMesh = null;
    const bubbles = [];
    let activeGlow = null;

    if (kind === "cauldron") {
      // Stage 2A: Golden Alchemist Cauldron (황금 가마솥 2x)
      addOutlinedMesh(
        visualRoot,
        cachedGeo("caul_hearth", () => new THREE.CylinderGeometry(1.02, 1.16, 0.62, 16)),
        matIron,
        { pos: [0, 0.56, -0.22], outlineScale: 1.04 }
      );
      addOutlinedMesh(
        visualRoot,
        cachedGeo("caul_bowl", () => new THREE.SphereGeometry(1.06, 18, 12, 0, Math.PI * 2, 0.42, Math.PI * 0.6)),
        makeToonMat(0x3a6e5b),
        { pos: [0, 1.18, -0.22], outlineScale: 1.04 }
      );
      addOutlinedMesh(
        visualRoot,
        cachedGeo("caul_rim", () => new THREE.TorusGeometry(0.94, 0.11, 10, 22)),
        matGold,
        { pos: [0, 1.62, -0.22], rot: [Math.PI * 0.5, 0, 0], outlineScale: 1.06 }
      );
      activeGlow = makeToonMat(0x52ff9b, { emissive: 0x26e676, emissiveIntensity: 0.45 });
      const brew = new THREE.Mesh(
        cachedGeo("caul_brew", () => new THREE.CircleGeometry(0.84, 18)),
        activeGlow
      );
      brew.rotation.x = -Math.PI * 0.5;
      brew.position.set(0, 1.56, -0.22);
      visualRoot.add(brew);

      // Motorized wooden/gold stirring ladle
      stirGroup = new THREE.Group();
      stirGroup.position.set(0, 1.58, -0.22);
      addOutlinedMesh(
        stirGroup,
        cachedGeo("caul_ladle", () => new THREE.CylinderGeometry(0.06, 0.06, 1.15, 8)),
        makeToonMat(0xa66e3a),
        { pos: [0.32, 0.35, 0], rot: [0, 0, -0.35] }
      );
      visualRoot.add(stirGroup);

      const bubGeo = cachedGeo("caul_bub", () => new THREE.SphereGeometry(0.11, 8, 8));
      for (let i = 0; i < 4; i++) {
        const b = new THREE.Mesh(bubGeo, activeGlow);
        b.position.set(Math.cos(i * 1.6) * 0.38, 1.66 + (i % 2) * 0.18, -0.22 + Math.sin(i * 1.6) * 0.38);
        b.userData.baseX = b.position.x;
        b.userData.baseZ = b.position.z;
        b.userData.offset = i * 1.3;
        visualRoot.add(b);
        bubbles.push(b);
      }
    } else if (kind === "cutter") {
      // Stage 2B: Arcane Crystal Cutter (크리스탈 커팅기 3x)
      addOutlinedMesh(
        visualRoot,
        cachedGeo("cut_body", () => new THREE.BoxGeometry(2.1, 1.18, 1.35)),
        makeToonMat(0x6d52a8),
        { pos: [0, 0.85, -0.24], outlineScale: 1.04 }
      );
      addOutlinedMesh(
        visualRoot,
        cachedGeo("cut_hood", () => new THREE.CylinderGeometry(0.75, 0.92, 0.52, 8)),
        matGold,
        { pos: [0, 1.65, -0.24], outlineScale: 1.05 }
      );
      activeGlow = makeToonMat(0xd67aff, { emissive: 0xa63aff, emissiveIntensity: 0.42 });
      addOutlinedMesh(
        visualRoot,
        cachedGeo("cut_gem_core", () => new THREE.OctahedronGeometry(0.36, 0)),
        activeGlow,
        { pos: [0, 2.15, -0.24], scale: [0.85, 1.35, 0.85] }
      );

      // Spinning diamond saw wheel
      sawWheel = new THREE.Group();
      sawWheel.position.set(0, 1.25, 0.52);
      addOutlinedMesh(
        sawWheel,
        cachedGeo("cut_wheel", () => new THREE.CylinderGeometry(0.56, 0.56, 0.09, 12)),
        makeToonMat(0x7beeff, { emissive: 0x3ac8ff, emissiveIntensity: 0.35 }),
        { rot: [Math.PI * 0.5, 0, 0] }
      );
      addOutlinedMesh(
        sawWheel,
        cachedGeo("cut_hub", () => new THREE.CylinderGeometry(0.18, 0.18, 0.16, 10)),
        matGold,
        { rot: [Math.PI * 0.5, 0, 0] }
      );
      visualRoot.add(sawWheel);
    } else if (kind === "rune_press" || kind === "music_box_assembler" || kind === "core_charger" || kind === "perfume_still" || kind === "stone_reactor" || kind === "airship_dock") {
      activeGlow = makeToonMat(0xff9f43, { emissive: 0xff6b2b, emissiveIntensity: 0.45 });
      const v10 = {};
      if (kind === "rune_press") {
        addOutlinedMesh(visualRoot, new THREE.BoxGeometry(2.3, 0.72, 1.5), makeToonMat(0x4b4453), { pos: [0, 0.56, -0.22], outlineScale: 1.04 });
        addOutlinedMesh(visualRoot, new THREE.BoxGeometry(0.32, 1.65, 0.34), makeToonMat(0xb93829), { pos: [-0.82, 1.45, -0.22], outlineScale: 1.04 });
        addOutlinedMesh(visualRoot, new THREE.BoxGeometry(0.32, 1.65, 0.34), makeToonMat(0xb93829), { pos: [0.82, 1.45, -0.22], outlineScale: 1.04 });
        addOutlinedMesh(visualRoot, new THREE.BoxGeometry(2.05, 0.35, 0.52), matGold, { pos: [0, 2.25, -0.22], outlineScale: 1.04 });
        const pressHammer = new THREE.Group();
        pressHammer.position.set(0, 1.75, -0.22);
        addOutlinedMesh(pressHammer, new THREE.CylinderGeometry(0.45, 0.52, 0.48, 8), matGold, { pos: [0, -0.15, 0] });
        addOutlinedMesh(pressHammer, new THREE.CylinderGeometry(0.28, 0.28, 0.16, 8), activeGlow, { pos: [0, -0.44, 0] });
        visualRoot.add(pressHammer);
        v10.pressHammer = pressHammer;
      } else if (kind === "music_box_assembler") {
        addOutlinedMesh(visualRoot, new THREE.CylinderGeometry(1.15, 1.25, 0.85, 8), makeToonMat(0x16a085), { pos: [0, 0.65, -0.22], outlineScale: 1.04 });
        addOutlinedMesh(visualRoot, new THREE.TorusGeometry(1.08, 0.09, 8, 20), matGold, { pos: [0, 1.08, -0.22], rot: [Math.PI * 0.5, 0, 0] });
        const drum = new THREE.Group();
        drum.position.set(0, 1.55, -0.22);
        addOutlinedMesh(drum, new THREE.CylinderGeometry(0.42, 0.42, 0.95, 12), matGold, { rot: [0, 0, Math.PI * 0.5] });
        addOutlinedMesh(drum, new THREE.OctahedronGeometry(0.32, 0), makeToonMat(0x7ef9ff, { emissive: 0x22d3ee, emissiveIntensity: 0.45 }), { pos: [0, 0.55, 0] });
        visualRoot.add(drum);
        const auraRing = new THREE.Mesh(new THREE.RingGeometry(1.9, 2.22, 32), new THREE.MeshBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.45, side: THREE.DoubleSide }));
        auraRing.rotation.x = -Math.PI * 0.5;
        auraRing.position.set(0, 0.08, -0.15);
        visualRoot.add(auraRing);
        v10.drumCylinder = drum;
        v10.auraRing = auraRing;
      } else if (kind === "core_charger") {
        activeGlow = makeToonMat(0x38bdf8, { emissive: 0x0ea5e9, emissiveIntensity: 0.55 });
        addOutlinedMesh(visualRoot, new THREE.BoxGeometry(2.35, 0.72, 1.55), makeToonMat(0x2d3a6b), { pos: [0, 0.56, -0.22], outlineScale: 1.04 });
        for (const sx of [-0.85, 0.85]) {
          addOutlinedMesh(visualRoot, new THREE.CylinderGeometry(0.22, 0.28, 1.55, 10), makeToonMat(0xd97706), { pos: [sx, 1.48, -0.22] });
          addOutlinedMesh(visualRoot, new THREE.SphereGeometry(0.26, 10, 10), activeGlow, { pos: [sx, 2.32, -0.22] });
        }
        const rings = new THREE.Group();
        rings.position.set(0, 1.68, -0.22);
        addOutlinedMesh(rings, new THREE.SphereGeometry(0.32, 12, 12), makeToonMat(0xfacc15, { emissive: 0xf59e0b, emissiveIntensity: 0.55 }));
        addOutlinedMesh(rings, new THREE.TorusGeometry(0.62, 0.06, 8, 18), activeGlow, { rot: [0.5, 0.3, 0] });
        addOutlinedMesh(rings, new THREE.TorusGeometry(0.76, 0.06, 8, 18), matGold, { rot: [-0.4, 0.8, 0.4] });
        visualRoot.add(rings);
        v10.teslaRings = rings;
      } else if (kind === "perfume_still") {
        activeGlow = makeToonMat(0xe879f9, { emissive: 0xc026d3, emissiveIntensity: 0.45 });
        addOutlinedMesh(visualRoot, new THREE.CylinderGeometry(1.0, 1.25, 0.82, 12), makeToonMat(0x6d4c8c), { pos: [0, 0.62, -0.22], outlineScale: 1.04 });
        addOutlinedMesh(visualRoot, new THREE.SphereGeometry(0.62, 14, 12), activeGlow, { pos: [0, 1.55, -0.22], outlineScale: 1.04 });
        addOutlinedMesh(visualRoot, new THREE.CylinderGeometry(0.24, 0.36, 0.72, 10), matGold, { pos: [0, 2.28, -0.22] });
        turbineMesh = new THREE.Group();
        turbineMesh.position.set(0, 2.76, -0.22);
        addOutlinedMesh(turbineMesh, new THREE.TorusGeometry(0.38, 0.09, 8, 14, Math.PI * 1.35), matGold, { rot: [0, 0, 0.4] });
        visualRoot.add(turbineMesh);
      } else if (kind === "stone_reactor") {
        activeGlow = makeToonMat(0xff3b5c, { emissive: 0xe11d48, emissiveIntensity: 0.55 });
        addOutlinedMesh(visualRoot, new THREE.CylinderGeometry(1.25, 1.45, 0.85, 8), makeToonMat(0x272038), { pos: [0, 0.65, -0.22], outlineScale: 1.04 });
        addOutlinedMesh(visualRoot, new THREE.TorusGeometry(1.18, 0.12, 8, 18), matGold, { pos: [0, 1.12, -0.22], rot: [Math.PI * 0.5, 0, 0] });
        const rings = new THREE.Group();
        rings.position.set(0, 1.95, -0.22);
        addOutlinedMesh(rings, new THREE.OctahedronGeometry(0.46, 0), activeGlow, { scale: [0.85, 1.25, 0.85] });
        addOutlinedMesh(rings, new THREE.TorusGeometry(0.78, 0.07, 8, 18), matGold, { rot: [0.7, 0.2, 0] });
        addOutlinedMesh(rings, new THREE.TorusGeometry(0.95, 0.06, 8, 18), makeToonMat(0xfde047), { rot: [-0.6, 0.7, 0.2] });
        visualRoot.add(rings);
        v10.reactorRings = rings;
      } else {
        // airship_dock (9호기 하늘 비공정 무역 부두)
        activeGlow = makeToonMat(0xfbbf24, { emissive: 0xd97706, emissiveIntensity: 0.45 });
        addOutlinedMesh(visualRoot, new THREE.BoxGeometry(2.6, 0.45, 2.0), makeToonMat(0x8d5b34), { pos: [0, 0.42, -0.15], outlineScale: 1.04 });
        addOutlinedMesh(visualRoot, new THREE.CylinderGeometry(0.24, 0.34, 2.25, 8), matGold, { pos: [-0.95, 1.45, -0.65] });
        addOutlinedMesh(visualRoot, new THREE.CylinderGeometry(0.24, 0.34, 2.25, 8), matGold, { pos: [0.95, 1.45, -0.65] });
        addOutlinedMesh(visualRoot, new THREE.BoxGeometry(2.15, 0.22, 0.32), makeToonMat(0xb45309), { pos: [0, 2.45, -0.65] });
        addOutlinedMesh(visualRoot, new THREE.SphereGeometry(0.28, 10, 10), activeGlow, { pos: [0, 2.78, -0.65] });
      }
      visualRoot.userData.v10Refs = v10;
    } else {
      // Stage 2C: Rainbow Elixir Distillery (무지개 엘릭서 증류기 5x)
      addOutlinedMesh(
        visualRoot,
        cachedGeo("dist_base", () => new THREE.BoxGeometry(2.2, 0.95, 1.45)),
        makeToonMat(0x47528a),
        { pos: [0, 0.72, -0.24], outlineScale: 1.04 }
      );
      addOutlinedMesh(
        visualRoot,
        cachedGeo("dist_copper", () => new THREE.CylinderGeometry(0.68, 0.82, 1.15, 16)),
        makeToonMat(0xe08245),
        { pos: [-0.36, 1.65, -0.24], outlineScale: 1.05 }
      );
      activeGlow = makeToonMat(0xff84d8, { emissive: 0xff45b8, emissiveIntensity: 0.45 });
      addOutlinedMesh(
        visualRoot,
        cachedGeo("dist_flask", () => new THREE.SphereGeometry(0.52, 14, 12)),
        activeGlow,
        { pos: [0.48, 1.62, -0.20], outlineScale: 1.05 }
      );
      addOutlinedMesh(
        visualRoot,
        cachedGeo("dist_pipe", () => new THREE.TorusGeometry(0.45, 0.10, 8, 16, Math.PI)),
        matGold,
        { pos: [0.06, 2.22, -0.22], outlineScale: 1.07 }
      );

      turbineMesh = new THREE.Group();
      turbineMesh.position.set(-0.36, 2.38, -0.24);
      const bladeGeo = cachedGeo("dist_blade", () => new THREE.BoxGeometry(0.95, 0.08, 0.22));
      addOutlinedMesh(turbineMesh, bladeGeo, matGold, { rot: [0, 0, 0] });
      addOutlinedMesh(turbineMesh, bladeGeo, matGold, { rot: [0, Math.PI * 0.5, 0] });
      visualRoot.add(turbineMesh);

      const sparkGeo = cachedGeo("dist_spark", () => new THREE.SphereGeometry(0.095, 8, 8));
      for (let i = 0; i < 4; i++) {
        const b = new THREE.Mesh(sparkGeo, activeGlow);
        b.position.set(0.48 + (i % 2 - 0.5) * 0.25, 2.05 + i * 0.14, -0.20);
        b.userData.baseX = b.position.x;
        b.userData.baseZ = b.position.z;
        b.userData.offset = i * 1.4;
        visualRoot.add(b);
        bubbles.push(b);
      }
    }

    return {
      root,
      visualRoot,
      conveyorGroup,
      conveyorSlats,
      stirGroup,
      sawWheel,
      turbineMesh,
      bubbles,
      activeGlow,
      v10Refs: visualRoot.userData.v10Refs || null,
      _beltPhase: 0,
    };
  }

  function animateProductionMachine(machine, processing, dt) {
    if (!machine) return;
    const step = dt || 0.016;
    const speed = processing ? 1.85 : 0.35;
    machine._beltPhase = (machine._beltPhase || 0) + step * speed;

    if (machine.v10Refs) {
      const refs = machine.v10Refs;
      if (refs.pressHammer) {
        const beat = Math.abs(Math.sin(machine._beltPhase * (processing ? 3.2 : 0.9)));
        refs.pressHammer.position.y = 1.48 + beat * 0.42;
      }
      if (refs.drumCylinder) {
        refs.drumCylinder.rotation.y += step * (processing ? 3.8 : 0.9);
      }
      if (refs.auraRing) {
        const sc = 0.96 + Math.sin(machine._beltPhase * 2.4) * 0.06;
        refs.auraRing.scale.set(sc, sc, 1);
      }
      if (refs.teslaRings) {
        refs.teslaRings.rotation.y += step * (processing ? 4.4 : 1.1);
        refs.teslaRings.rotation.x += step * (processing ? 1.8 : 0.4);
      }
      if (refs.reactorRings) {
        refs.reactorRings.rotation.y -= step * (processing ? 3.9 : 1.0);
        refs.reactorRings.rotation.z += step * (processing ? 1.4 : 0.35);
      }
    }

    if (machine.conveyorSlats && machine.conveyorSlats.length) {
      for (let i = 0; i < machine.conveyorSlats.length; i++) {
        const s = machine.conveyorSlats[i];
        const raw = ((i * 0.40 + machine._beltPhase) % 3.2) - 1.6;
        s.position.x = raw;
      }
    }
    if (machine.stirGroup) {
      machine.stirGroup.rotation.y += step * (processing ? 4.8 : 1.0);
    }
    if (machine.sawWheel) {
      machine.sawWheel.rotation.z -= step * (processing ? 8.5 : 1.4);
    }
    if (machine.turbineMesh) {
      machine.turbineMesh.rotation.y += step * (processing ? 6.5 : 1.2);
    }
    if (machine.bubbles && machine.bubbles.length) {
      for (let i = 0; i < machine.bubbles.length; i++) {
        const b = machine.bubbles[i];
        const t = machine._beltPhase * 2.2 + (b.userData.offset || 0);
        const loop = (t % 1.0);
        b.position.y = 1.65 + loop * 0.65;
        const sc = Math.sin(loop * Math.PI) * (processing ? 1.15 : 0.72);
        b.scale.set(sc, sc, sc);
      }
    }
    if (machine.activeGlow && machine.activeGlow.emissiveIntensity !== undefined) {
      machine.activeGlow.emissiveIntensity = processing ? 0.55 + Math.sin(machine._beltPhase * 5) * 0.15 : 0.25;
    }
  }

  // ===========================================================================
  // 6. Mega Harvester Truck (자동 대량 수확 트럭)
  // ===========================================================================
  function createHarvesterTruck() {
    const root = new THREE.Group();
    root.add(makeShadowCircle(1.35, 0.26));

    const bodyPivot = new THREE.Group();
    root.add(bodyPivot);

    const matTeal = makeToonMat(0x3ba69a);
    const matWood = makeToonMat(0xb57a43);
    const matGold = makeToonMat(0xf4be3c);
    const matWheel = makeToonMat(0x3b3545);
    const matCab = makeToonMat(0x6adfff, { emissive: 0x26b2ff, emissiveIntensity: 0.2 });

    // Wooden cargo bed + teal tractor cabin
    addOutlinedMesh(
      bodyPivot,
      cachedGeo("truck_bed", () => new THREE.BoxGeometry(1.52, 0.36, 1.95)),
      matWood,
      { pos: [0, 0.52, -0.35], outlineScale: 1.04 }
    );
    addOutlinedMesh(
      bodyPivot,
      cachedGeo("truck_cab", () => new THREE.BoxGeometry(1.26, 0.92, 0.96)),
      matTeal,
      { pos: [0, 0.95, 0.62], outlineScale: 1.04 }
    );
    addOutlinedMesh(
      bodyPivot,
      cachedGeo("truck_roof", () => new THREE.BoxGeometry(1.38, 0.14, 1.08)),
      matGold,
      { pos: [0, 1.46, 0.62], outlineScale: 1.05 }
    );
    addOutlinedMesh(
      bodyPivot,
      cachedGeo("truck_wind", () => new THREE.BoxGeometry(0.98, 0.42, 0.12)),
      matCab,
      { pos: [0, 1.05, 1.08], outline: false }
    );
    addOutlinedMesh(
      bodyPivot,
      cachedGeo("truck_pipe", () => new THREE.CylinderGeometry(0.08, 0.10, 0.72, 8)),
      matGold,
      { pos: [0.48, 1.52, 0.36] }
    );

    // 4 chunky wheels
    const wheelGeo = cachedGeo("truck_wheel", () => new THREE.CylinderGeometry(0.34, 0.34, 0.26, 12));
    const hubGeo = cachedGeo("truck_hub", () => new THREE.CylinderGeometry(0.16, 0.16, 0.29, 8));
    const wheels = [];
    const wheelOffsets = [
      [-0.82, 0.34, 0.78],
      [0.82, 0.34, 0.78],
      [-0.82, 0.34, -0.82],
      [0.82, 0.34, -0.82],
    ];
    for (const [wx, wy, wz] of wheelOffsets) {
      const wg = new THREE.Group();
      wg.position.set(wx, wy, wz);
      addOutlinedMesh(wg, wheelGeo, matWheel, { rot: [0, 0, Math.PI * 0.5] });
      addOutlinedMesh(wg, hubGeo, matGold, { rot: [0, 0, Math.PI * 0.5], outline: false });
      bodyPivot.add(wg);
      wheels.push(wg);
    }

    // Spinning Front Harvester Drum Roller
    const rollerGroup = new THREE.Group();
    rollerGroup.position.set(0, 0.44, 1.48);
    addOutlinedMesh(
      rollerGroup,
      cachedGeo("truck_drum", () => new THREE.CylinderGeometry(0.28, 0.28, 1.72, 10)),
      matGold,
      { rot: [0, 0, Math.PI * 0.5], outlineScale: 1.05 }
    );
    const tineGeo = cachedGeo("truck_tine", () => new THREE.BoxGeometry(1.56, 0.12, 0.68));
    addOutlinedMesh(rollerGroup, tineGeo, matTeal, { outline: false });
    addOutlinedMesh(rollerGroup, tineGeo, matTeal, { rot: [Math.PI * 0.5, 0, 0], outline: false });
    bodyPivot.add(rollerGroup);

    const cargoAnchor = new THREE.Group();
    cargoAnchor.position.set(0, 0.74, -0.45);
    bodyPivot.add(cargoAnchor);

    return {
      root,
      bodyPivot,
      rollerGroup,
      wheels,
      cargoAnchor,
      _phase: 0,
    };
  }

  function animateHarvesterTruck(truck, speed, dt) {
    if (!truck) return;
    const step = dt || 0.016;
    const v = speed || 0;
    truck._phase = (truck._phase || 0) + step * (1 + v);

    if (truck.rollerGroup) {
      truck.rollerGroup.rotation.x += step * (5.5 + v * 2.0);
    }
    if (truck.wheels) {
      for (const w of truck.wheels) {
        w.rotation.x += step * v * 2.8;
      }
    }
    if (truck.bodyPivot) {
      truck.bodyPivot.position.y = Math.abs(Math.sin(truck._phase * 6.5)) * 0.032;
    }
  }

  // ===========================================================================
  // 7. 3호기 VIP Royal Trade Wagon (황실 무역 마차)
  // ===========================================================================
  function createRoyalTradeWagon() {
    const root = new THREE.Group();
    root.add(makeShadowCircle(2.0, 0.26));

    const bodyPivot = new THREE.Group();
    root.add(bodyPivot);

    const matGold = makeToonMat(0xf4c43a, { emissive: 0xb88212, emissiveIntensity: 0.18 });
    const matBurgundy = makeToonMat(0x8c234b);
    const matCream = makeToonMat(0xfff4d6);
    const matWood = makeToonMat(0x784a28);
    const matTire = makeToonMat(0x2d243b);

    // Ornate golden-trimmed carriage chassis
    addOutlinedMesh(
      bodyPivot,
      cachedGeo("wagon_bed", () => new THREE.BoxGeometry(2.6, 0.28, 1.55)),
      matWood,
      { pos: [0, 0.56, 0], outlineScale: 1.04 }
    );
    addOutlinedMesh(
      bodyPivot,
      cachedGeo("wagon_canopy_arch", () => new THREE.BoxGeometry(1.75, 1.02, 1.46)),
      matBurgundy,
      { pos: [-0.28, 1.20, 0], outlineScale: 1.04 }
    );
    addOutlinedMesh(
      bodyPivot,
      cachedGeo("wagon_gold_roof", () => new THREE.CylinderGeometry(0.76, 0.80, 1.82, 12, 1, false, 0, Math.PI)),
      matGold,
      { pos: [-0.28, 1.70, 0], rot: [0, 0, Math.PI * 0.5], outlineScale: 1.04 }
    );
    // Front driver box & lanterns
    addOutlinedMesh(
      bodyPivot,
      cachedGeo("wagon_front_cab", () => new THREE.BoxGeometry(0.76, 0.72, 1.32)),
      matCream,
      { pos: [0.95, 1.02, 0], outlineScale: 1.04 }
    );
    addOutlinedMesh(
      bodyPivot,
      cachedGeo("wagon_crown_crest", () => new THREE.OctahedronGeometry(0.24, 0)),
      makeToonMat(0xffea61, { emissive: 0xffc41a, emissiveIntensity: 0.4 }),
      { pos: [-0.28, 2.55, 0], outlineScale: 1.06 }
    );

    const cargoMount = new THREE.Group();
    cargoMount.position.set(-0.28, 0.74, 0);
    bodyPivot.add(cargoMount);

    const wheels = [];
    const wheelGeo = cachedGeo("wagon_wheel", () => new THREE.CylinderGeometry(0.36, 0.36, 0.18, 12));
    const hubGeo = cachedGeo("wagon_hub", () => new THREE.CylinderGeometry(0.14, 0.14, 0.22, 8));
    [
      [-0.86, 0.36, -0.84],
      [-0.86, 0.36, 0.84],
      [0.86, 0.36, -0.84],
      [0.86, 0.36, 0.84],
    ].forEach(([wx, wy, wz]) => {
      const wg = new THREE.Group();
      wg.position.set(wx, wy, wz);
      const wMesh = new THREE.Mesh(wheelGeo, matTire);
      wMesh.rotation.x = Math.PI * 0.5;
      wg.add(wMesh);
      const hMesh = new THREE.Mesh(hubGeo, matGold);
      hMesh.rotation.x = Math.PI * 0.5;
      wg.add(hMesh);
      root.add(wg);
      wheels.push(wg);
    });

    return { root, bodyPivot, cargoMount, wheels, _phase: 0 };
  }

  function animateRoyalTradeWagon(wagon, speed, dt) {
    if (!wagon) return;
    const d = dt || 0.016;
    wagon._phase = (wagon._phase || 0) + d * Math.max(0.5, speed || 0);
    for (const w of wagon.wheels || []) {
      w.rotation.z -= (speed || 0) * d * 2.2;
    }
    if (wagon.bodyPivot) {
      wagon.bodyPivot.position.y = Math.abs(Math.sin(wagon._phase * 6.0)) * ((speed || 0) > 0.2 ? 0.036 : 0.008);
    }
  }

  // ===========================================================================
  // 8. Non-Creepy Cute 3D Defense Trio Monsters (Slime, Shroom, Clockwork Golem)
  // ===========================================================================
  // ===========================================================================
  // 8. 5-Tier Recognizable Fantasy Theme Monsters (Tier 1..5)
  // 1단계: 숲속 동물들(forest) / 2단계: 좀비(zombie) / 3단계: 뱀파이어(vampire)
  // 4단계: 늑대인간(werewolf) / 5단계: 악마(demon)
  // ===========================================================================
  const MONSTER_THEMES = {
    1: { key: "forest", name: "숲속 동물", primary: 0x9c6638, secondary: 0x6b4226, eye: 0x1e1320 },
    2: { key: "zombie", name: "좀비", primary: 0x7bc490, secondary: 0x583c6e, eye: 0xfef08a },
    3: { key: "vampire", name: "뱀파이어", primary: 0xe6e0f8, secondary: 0x991b1b, eye: 0xef4444 },
    4: { key: "werewolf", name: "늑대인간", primary: 0x64748b, secondary: 0x334155, eye: 0xf59e0b },
    5: { key: "demon", name: "악마", primary: 0xdc2626, secondary: 0x1f1224, eye: 0xfacc15 },
    6: { key: "orc", name: "오크", primary: 0x4d7c3f, secondary: 0x78350f, eye: 0xf97316 },
  };

  function resolveMonsterTheme(species, waveTier = 1) {
    if (species === "forest") return 1;
    if (species === "zombie") return 2;
    if (species === "vampire") return 3;
    if (species === "werewolf") return 4;
    if (species === "demon") return 5;
    if (species === "orc") return 6;
    return Math.min(5, Math.max(1, Math.ceil((Number(waveTier) || 1) / 2)));
  }

  function buildMonsterHpBar(yHeight = 1.65) {
    const barRoot = new THREE.Group();
    barRoot.position.set(0, yHeight, 0);

    const bgMat = new THREE.MeshBasicMaterial({ color: 0x1e132e });
    const fgMat = new THREE.MeshBasicMaterial({ color: 0xff5277 });
    const bg = new THREE.Mesh(
      cachedGeo("mon_hp_bg", () => new THREE.BoxGeometry(1.18, 0.14, 0.08)),
      bgMat
    );
    barRoot.add(bg);

    const fillPivot = new THREE.Group();
    fillPivot.position.set(-0.55, 0, 0.02);
    const fill = new THREE.Mesh(
      cachedGeo("mon_hp_fg", () => new THREE.BoxGeometry(1.10, 0.09, 0.07)),
      fgMat
    );
    fill.position.set(0.55, 0, 0);
    fillPivot.add(fill);
    barRoot.add(fillPivot);

    return { barRoot, fillPivot };
  }

  function addMonsterEyes(faceGroup, zOffset = 0.34, eyeColor = 0x111118) {
    const matEye = new THREE.MeshBasicMaterial({ color: eyeColor });
    const matWhite = new THREE.MeshBasicMaterial({ color: 0xffffff });
    [-0.14, 0.14].forEach((ex) => {
      const eye = new THREE.Mesh(cachedGeo("mon_eye", () => new THREE.SphereGeometry(0.065, 8, 8)), matEye);
      eye.position.set(ex, 0.04, zOffset);
      faceGroup.add(eye);
      const spec = new THREE.Mesh(cachedGeo("mon_eye_hi", () => new THREE.SphereGeometry(0.024, 6, 6)), matWhite);
      spec.position.set(ex + 0.02, 0.065, zOffset + 0.045);
      faceGroup.add(spec);
    });
  }

  function createCuteMonster(species = "slime", waveTier = 1) {
    const root = new THREE.Group();
    const themeTier = resolveMonsterTheme(species, waveTier);
    const theme = MONSTER_THEMES[themeTier] || MONSTER_THEMES[1];
    const roleScale = species === "golem" ? 1.18 : species === "shroom" ? 0.96 : 0.92;

    root.add(makeShadowCircle(species === "golem" ? 0.85 : 0.62, 0.24));

    const bodyPivot = new THREE.Group();
    bodyPivot.scale.set(roleScale, roleScale, roleScale);
    root.add(bodyPivot);

    let armL = null;
    let armR = null;
    let legL = null;
    let legR = null;
    let wingL = null;
    let wingR = null;
    let tail = null;
    let hpHeight = 1.62;

    if (themeTier === 1) {
      // 1단계: 숲속 동물들 (귀여운 멧돼지/늑대/곰 실루엣)
      const furHex = species === "shroom" ? 0x8d99ae : species === "golem" ? 0x6b4226 : 0x9c6638;
      const matFur = makeToonMat(furHex);
      const matBelly = makeToonMat(0xeed2b2);
      const matDark = makeToonMat(0x3a2416);

      // Rounded Chibi Animal Body (horizontal quadruped stance)
      addOutlinedMesh(
        bodyPivot,
        cachedGeo("mon_animal_body", () => new THREE.SphereGeometry(0.48, 14, 10)),
        matFur,
        { pos: [0, 0.50, -0.05], scale: [1.02, 0.88, 1.25], outlineScale: 1.05 }
      );
      addOutlinedMesh(
        bodyPivot,
        cachedGeo("mon_animal_belly", () => new THREE.SphereGeometry(0.32, 10, 8)),
        matBelly,
        { pos: [0, 0.42, 0.16], scale: [0.9, 0.85, 0.7], outline: false }
      );
      // Animal Head + Snout
      const head = new THREE.Group();
      head.position.set(0, 0.72, 0.38);
      addOutlinedMesh(head, cachedGeo("mon_animal_head", () => new THREE.SphereGeometry(0.36, 14, 10)), matFur, { outlineScale: 1.05 });
      addOutlinedMesh(head, cachedGeo("mon_animal_snout", () => new THREE.CylinderGeometry(0.14, 0.18, 0.24, 10)), matBelly, {
        pos: [0, -0.06, 0.30],
        rot: [Math.PI * 0.5, 0, 0],
        outlineScale: 1.05,
      });
      addOutlinedMesh(head, cachedGeo("mon_animal_nose", () => new THREE.SphereGeometry(0.08, 8, 8)), matDark, {
        pos: [0, -0.02, 0.43],
        outline: false,
      });
      // Perked Animal Ears
      [-1, 1].forEach((s) => {
        const isWolf = species === "shroom";
        addOutlinedMesh(
          head,
          isWolf ? cachedGeo("mon_ear_cone", () => new THREE.ConeGeometry(0.12, 0.28, 6)) : cachedGeo("mon_ear_round", () => new THREE.SphereGeometry(0.13, 8, 8)),
          matFur,
          { pos: [s * 0.24, 0.30, -0.02], rot: [0, 0, s * -0.25], outlineScale: 1.05 }
        );
      });
      addMonsterEyes(head, 0.32, 0x1a1216);
      bodyPivot.add(head);

      // 4 Little Paws
      legL = addOutlinedMesh(bodyPivot, cachedGeo("mon_paw", () => new THREE.CylinderGeometry(0.11, 0.11, 0.32, 8)), matDark, { pos: [-0.24, 0.16, 0.24] });
      legR = addOutlinedMesh(bodyPivot, cachedGeo("mon_paw", () => new THREE.CylinderGeometry(0.11, 0.11, 0.32, 8)), matDark, { pos: [0.24, 0.16, 0.24] });
      armL = addOutlinedMesh(bodyPivot, cachedGeo("mon_paw", () => new THREE.CylinderGeometry(0.11, 0.11, 0.32, 8)), matDark, { pos: [-0.24, 0.16, -0.28] });
      armR = addOutlinedMesh(bodyPivot, cachedGeo("mon_paw", () => new THREE.CylinderGeometry(0.11, 0.11, 0.32, 8)), matDark, { pos: [0.24, 0.16, -0.28] });

      tail = addOutlinedMesh(bodyPivot, cachedGeo("mon_tail_puff", () => new THREE.SphereGeometry(0.15, 8, 8)), matFur, { pos: [0, 0.56, -0.62] });
      hpHeight = 1.48 * roleScale;
    } else if (themeTier === 2) {
      // 2단계: 좀비 (민트색 피부, 해진 보라색 외투, 앞으로 나란히 뻗은 팔)
      const matSkin = makeToonMat(0x7bc490);
      const matCoat = makeToonMat(0x5b3f73);
      const matPants = makeToonMat(0x3a324d);
      const matHair = makeToonMat(0x28362c);

      addOutlinedMesh(bodyPivot, cachedGeo("mon_z_torso", () => new THREE.BoxGeometry(0.58, 0.62, 0.38)), matCoat, { pos: [0, 0.66, 0], outlineScale: 1.05 });
      const head = new THREE.Group();
      head.position.set(0, 1.24, 0.04);
      addOutlinedMesh(head, cachedGeo("mon_z_head", () => new THREE.BoxGeometry(0.62, 0.56, 0.56)), matSkin, { outlineScale: 1.05 });
      addOutlinedMesh(head, cachedGeo("mon_z_hair", () => new THREE.BoxGeometry(0.66, 0.16, 0.60)), matHair, { pos: [0, 0.26, -0.02], outline: false });
      // Cute X bandage on forehead
      addOutlinedMesh(head, cachedGeo("mon_z_patch", () => new THREE.BoxGeometry(0.22, 0.09, 0.04)), makeToonMat(0xfef3c7), { pos: [0.14, 0.14, 0.29], rot: [0, 0, 0.25], outline: false });
      addMonsterEyes(head, 0.28, 0xfef08a);
      bodyPivot.add(head);

      // Outstretched zombie arms pointing forward (+Z)!
      armL = new THREE.Group();
      armL.position.set(-0.38, 0.86, 0);
      addOutlinedMesh(armL, cachedGeo("mon_z_arm", () => new THREE.BoxGeometry(0.18, 0.52, 0.18)), matSkin, { pos: [0, -0.20, 0], outlineScale: 1.05 });
      armL.rotation.x = -1.38;
      bodyPivot.add(armL);

      armR = new THREE.Group();
      armR.position.set(0.38, 0.86, 0);
      addOutlinedMesh(armR, cachedGeo("mon_z_arm", () => new THREE.BoxGeometry(0.18, 0.52, 0.18)), matSkin, { pos: [0, -0.20, 0], outlineScale: 1.05 });
      armR.rotation.x = -1.38;
      bodyPivot.add(armR);

      legL = addOutlinedMesh(bodyPivot, cachedGeo("mon_z_leg", () => new THREE.BoxGeometry(0.22, 0.36, 0.24)), matPants, { pos: [-0.15, 0.18, 0] });
      legR = addOutlinedMesh(bodyPivot, cachedGeo("mon_z_leg", () => new THREE.BoxGeometry(0.22, 0.36, 0.24)), matPants, { pos: [0.15, 0.18, 0] });
      hpHeight = 1.82 * roleScale;
    } else if (themeTier === 3) {
      // 3단계: 뱀파이어 (창백한 얼굴, 검붉은 하이칼라 망토, 박쥐 날개, 송곳니)
      const matPale = makeToonMat(0xede9f8);
      const matCape = makeToonMat(0x991b1b);
      const matSuit = makeToonMat(0x1f1833);
      const matRuby = makeToonMat(0xf43f5e, { emissive: 0xe11d48, emissiveIntensity: 0.4 });
      const matFang = makeToonMat(0xffffff);

      addOutlinedMesh(bodyPivot, cachedGeo("mon_v_body", () => new THREE.CylinderGeometry(0.26, 0.42, 0.72, 10)), matSuit, { pos: [0, 0.56, 0], outlineScale: 1.05 });
      // Crimson high-collar cape
      addOutlinedMesh(bodyPivot, cachedGeo("mon_v_cape", () => new THREE.BoxGeometry(0.84, 0.78, 0.12)), matCape, { pos: [0, 0.72, -0.26], outlineScale: 1.04 });
      addOutlinedMesh(bodyPivot, cachedGeo("mon_v_ruby", () => new THREE.OctahedronGeometry(0.11, 0)), matRuby, { pos: [0, 0.80, 0.28], outline: false });

      const head = new THREE.Group();
      head.position.set(0, 1.18, 0.02);
      addOutlinedMesh(head, cachedGeo("mon_v_head", () => new THREE.SphereGeometry(0.36, 14, 10)), matPale, { outlineScale: 1.05 });
      addOutlinedMesh(head, cachedGeo("mon_v_hair", () => new THREE.SphereGeometry(0.38, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.52)), matSuit, { pos: [0, 0.04, -0.02], outline: false });
      // Twin little white fangs
      [-0.08, 0.08].forEach((fx) => {
        addOutlinedMesh(head, cachedGeo("mon_v_fang", () => new THREE.ConeGeometry(0.036, 0.10, 5)), matFang, {
          pos: [fx, -0.16, 0.34],
          rot: [Math.PI, 0, 0],
          outline: false,
        });
      });
      addMonsterEyes(head, 0.33, 0xef4444);
      bodyPivot.add(head);

      // Vampire Bat Wings
      [-1, 1].forEach((s) => {
        const w = new THREE.Group();
        w.position.set(s * 0.28, 0.86, -0.32);
        addOutlinedMesh(w, cachedGeo("mon_bat_wing", () => new THREE.BoxGeometry(0.56, 0.34, 0.06)), matSuit, {
          pos: [s * 0.28, 0.06, 0],
          rot: [0, 0, s * 0.28],
          outlineScale: 1.05,
        });
        bodyPivot.add(w);
        if (s < 0) wingL = w;
        else wingR = w;
      });
      legL = addOutlinedMesh(bodyPivot, cachedGeo("mon_v_boot", () => new THREE.BoxGeometry(0.18, 0.24, 0.24)), matSuit, { pos: [-0.14, 0.12, 0] });
      legR = addOutlinedMesh(bodyPivot, cachedGeo("mon_v_boot", () => new THREE.BoxGeometry(0.18, 0.24, 0.24)), matSuit, { pos: [0.14, 0.12, 0] });
      hpHeight = 1.84 * roleScale;
    } else if (themeTier === 4) {
      // 4단계: 늑대인간 (은회색 털, 뾰족한 늑대 귀, 갈기, 발톱, 늑대 꼬리)
      const matWolf = makeToonMat(0x64748b);
      const matMane = makeToonMat(0x334155);
      const matClaw = makeToonMat(0xe2e8f0);

      addOutlinedMesh(bodyPivot, cachedGeo("mon_w_torso", () => new THREE.BoxGeometry(0.72, 0.78, 0.48)), matWolf, { pos: [0, 0.72, 0], outlineScale: 1.05 });
      addOutlinedMesh(bodyPivot, cachedGeo("mon_w_mane", () => new THREE.SphereGeometry(0.46, 10, 8)), matMane, { pos: [0, 1.02, -0.06], scale: [1.15, 0.72, 1.0], outlineScale: 1.04 });

      const head = new THREE.Group();
      head.position.set(0, 1.34, 0.08);
      addOutlinedMesh(head, cachedGeo("mon_w_head", () => new THREE.SphereGeometry(0.38, 12, 10)), matWolf, { outlineScale: 1.05 });
      addOutlinedMesh(head, cachedGeo("mon_w_snout", () => new THREE.ConeGeometry(0.18, 0.36, 8)), matMane, {
        pos: [0, -0.06, 0.34],
        rot: [Math.PI * 0.5, 0, 0],
        outlineScale: 1.05,
      });
      [-1, 1].forEach((s) => {
        addOutlinedMesh(head, cachedGeo("mon_w_ear", () => new THREE.ConeGeometry(0.12, 0.36, 5)), matMane, {
          pos: [s * 0.24, 0.36, -0.02],
          rot: [0, 0, s * -0.22],
          outlineScale: 1.05,
        });
      });
      addMonsterEyes(head, 0.34, 0xf59e0b);
      bodyPivot.add(head);

      // Clawed werewolf arms
      armL = new THREE.Group();
      armL.position.set(-0.46, 0.92, 0.05);
      addOutlinedMesh(armL, cachedGeo("mon_w_arm", () => new THREE.BoxGeometry(0.22, 0.56, 0.22)), matWolf, { pos: [0, -0.22, 0.08], rot: [-0.6, 0, 0] });
      addOutlinedMesh(armL, cachedGeo("mon_w_claw", () => new THREE.ConeGeometry(0.08, 0.22, 4)), matClaw, { pos: [0, -0.46, 0.24], rot: [-1.1, 0, 0], outline: false });
      bodyPivot.add(armL);

      armR = new THREE.Group();
      armR.position.set(0.46, 0.92, 0.05);
      addOutlinedMesh(armR, cachedGeo("mon_w_arm", () => new THREE.BoxGeometry(0.22, 0.56, 0.22)), matWolf, { pos: [0, -0.22, 0.08], rot: [-0.6, 0, 0] });
      addOutlinedMesh(armR, cachedGeo("mon_w_claw", () => new THREE.ConeGeometry(0.08, 0.22, 4)), matClaw, { pos: [0, -0.46, 0.24], rot: [-1.1, 0, 0], outline: false });
      bodyPivot.add(armR);

      legL = addOutlinedMesh(bodyPivot, cachedGeo("mon_w_leg", () => new THREE.BoxGeometry(0.24, 0.38, 0.26)), matMane, { pos: [-0.18, 0.19, 0] });
      legR = addOutlinedMesh(bodyPivot, cachedGeo("mon_w_leg", () => new THREE.BoxGeometry(0.24, 0.38, 0.26)), matMane, { pos: [0.18, 0.19, 0] });
      tail = addOutlinedMesh(bodyPivot, cachedGeo("mon_w_tail", () => new THREE.ConeGeometry(0.16, 0.54, 7)), matWolf, {
        pos: [0, 0.54, -0.42],
        rot: [-1.15, 0, 0],
      });
      hpHeight = 1.98 * roleScale;
    } else if (themeTier === 6) {
      // 오크 (녹색 피부, 단단한 가죽 갑옷, 송곳니, 몽둥이)
      const matOrc = makeToonMat(0x4d7c3f);
      const matArmor = makeToonMat(0x78350f);
      const matTusk = makeToonMat(0xfef3c7);

      addOutlinedMesh(bodyPivot, cachedGeo("mon_o_torso", () => new THREE.BoxGeometry(0.74, 0.74, 0.48)), matArmor, { pos: [0, 0.70, 0], outlineScale: 1.05 });
      const head = new THREE.Group();
      head.position.set(0, 1.28, 0.05);
      addOutlinedMesh(head, cachedGeo("mon_o_head", () => new THREE.BoxGeometry(0.58, 0.52, 0.52)), matOrc, { outlineScale: 1.05 });
      [-0.14, 0.14].forEach((tx) => {
        addOutlinedMesh(head, cachedGeo("mon_o_tusk", () => new THREE.ConeGeometry(0.055, 0.16, 5)), matTusk, {
          pos: [tx, -0.14, 0.28],
          rot: [-0.25, 0, 0],
          outline: false,
        });
      });
      addMonsterEyes(head, 0.27, 0xf97316);
      bodyPivot.add(head);

      armL = new THREE.Group();
      armL.position.set(-0.46, 0.90, 0);
      addOutlinedMesh(armL, cachedGeo("mon_o_arm", () => new THREE.BoxGeometry(0.22, 0.52, 0.22)), matOrc, { pos: [0, -0.20, 0] });
      bodyPivot.add(armL);

      armR = new THREE.Group();
      armR.position.set(0.46, 0.90, 0);
      addOutlinedMesh(armR, cachedGeo("mon_o_arm", () => new THREE.BoxGeometry(0.22, 0.52, 0.22)), matOrc, { pos: [0, -0.20, 0] });
      addOutlinedMesh(armR, cachedGeo("mon_o_club", () => new THREE.CylinderGeometry(0.11, 0.06, 0.52, 7)), matArmor, { pos: [0, -0.34, 0.20], rot: [Math.PI * 0.4, 0, 0] });
      bodyPivot.add(armR);

      legL = addOutlinedMesh(bodyPivot, cachedGeo("mon_o_leg", () => new THREE.BoxGeometry(0.24, 0.36, 0.26)), matArmor, { pos: [-0.18, 0.18, 0] });
      legR = addOutlinedMesh(bodyPivot, cachedGeo("mon_o_leg", () => new THREE.BoxGeometry(0.24, 0.36, 0.26)), matArmor, { pos: [0.18, 0.18, 0] });
      hpHeight = 1.85 * roleScale;
    } else {
      // 5단계: 악마 (진홍/흑요석 피부, 굽은 뿔, 큰 박쥐 날개, 지옥불 코어, 화살촉 꼬리)
      const matDemon = makeToonMat(0xdc2626);
      const matObsidian = makeToonMat(0x1f1224);
      const matHellfire = makeToonMat(0xff9b1a, { emissive: 0xff5500, emissiveIntensity: 0.65 });

      addOutlinedMesh(bodyPivot, cachedGeo("mon_d_torso", () => new THREE.CylinderGeometry(0.36, 0.32, 0.82, 10)), matDemon, { pos: [0, 0.72, 0], outlineScale: 1.05 });
      addOutlinedMesh(bodyPivot, cachedGeo("mon_d_core", () => new THREE.OctahedronGeometry(0.18, 0)), matHellfire, { pos: [0, 0.78, 0.34], outline: false });

      const head = new THREE.Group();
      head.position.set(0, 1.36, 0.04);
      addOutlinedMesh(head, cachedGeo("mon_d_head", () => new THREE.SphereGeometry(0.38, 14, 10)), matDemon, { outlineScale: 1.05 });
      // Curved Obsidian Demon Horns
      [-1, 1].forEach((s) => {
        addOutlinedMesh(head, cachedGeo("mon_d_horn", () => new THREE.ConeGeometry(0.10, 0.48, 7)), matObsidian, {
          pos: [s * 0.26, 0.38, 0.02],
          rot: [0.18, 0, s * -0.42],
          outlineScale: 1.05,
        });
      });
      addMonsterEyes(head, 0.34, 0xfacc15);
      bodyPivot.add(head);

      // Large Demon Wings
      [-1, 1].forEach((s) => {
        const w = new THREE.Group();
        w.position.set(s * 0.30, 0.96, -0.26);
        addOutlinedMesh(w, cachedGeo("mon_d_wing", () => new THREE.BoxGeometry(0.76, 0.44, 0.07)), matObsidian, {
          pos: [s * 0.36, 0.14, -0.04],
          rot: [0, s * -0.22, s * 0.36],
          outlineScale: 1.05,
        });
        bodyPivot.add(w);
        if (s < 0) wingL = w;
        else wingR = w;
      });

      armL = addOutlinedMesh(bodyPivot, cachedGeo("mon_d_arm", () => new THREE.BoxGeometry(0.20, 0.50, 0.20)), matDemon, { pos: [-0.42, 0.76, 0.10], rot: [-0.55, 0, 0.2] });
      armR = addOutlinedMesh(bodyPivot, cachedGeo("mon_d_arm", () => new THREE.BoxGeometry(0.20, 0.50, 0.20)), matDemon, { pos: [0.42, 0.76, 0.10], rot: [-0.55, 0, -0.2] });
      legL = addOutlinedMesh(bodyPivot, cachedGeo("mon_d_leg", () => new THREE.BoxGeometry(0.22, 0.36, 0.24)), matObsidian, { pos: [-0.16, 0.18, 0] });
      legR = addOutlinedMesh(bodyPivot, cachedGeo("mon_d_leg", () => new THREE.BoxGeometry(0.22, 0.36, 0.24)), matObsidian, { pos: [0.16, 0.18, 0] });
      tail = addOutlinedMesh(bodyPivot, cachedGeo("mon_d_tail", () => new THREE.ConeGeometry(0.10, 0.55, 4)), matObsidian, {
        pos: [0, 0.44, -0.44],
        rot: [-1.05, 0, 0],
      });
      hpHeight = 2.04 * roleScale;
    }

    const hpBar = buildMonsterHpBar(hpHeight);
    root.add(hpBar.barRoot);

    return {
      root,
      bodyPivot,
      armL,
      armR,
      legL,
      legR,
      wingL,
      wingR,
      tail,
      hpFillPivot: hpBar.fillPivot,
      species,
      themeTier,
      themeName: theme.name,
      _phase: Math.random() * 6.28,
    };
  }

  function animateCuteMonster(monster, dt, slowed = false) {
    if (!monster || !monster.bodyPivot) return;
    const rate = slowed ? 3.8 : 9.2;
    monster._phase = (monster._phase || 0) + (dt || 0.016) * rate;
    const p = monster._phase;
    const s = Math.sin(p);

    if (monster.themeTier === 1) {
      monster.bodyPivot.position.y = Math.abs(s) * 0.14;
      monster.bodyPivot.rotation.x = Math.cos(p) * 0.06;
      if (monster.tail) monster.tail.rotation.y = Math.sin(p * 1.4) * 0.45;
    } else if (monster.themeTier === 2) {
      // Zombie shamble wobble
      monster.bodyPivot.position.y = Math.abs(s) * 0.09;
      monster.bodyPivot.rotation.z = s * 0.16;
      if (monster.armL) monster.armL.rotation.x = -1.38 + Math.sin(p * 0.7) * 0.14;
      if (monster.armR) monster.armR.rotation.x = -1.38 - Math.sin(p * 0.7) * 0.14;
    } else {
      monster.bodyPivot.position.y = Math.abs(s) * 0.11;
      monster.bodyPivot.rotation.z = s * 0.07;
      if (monster.wingL) monster.wingL.rotation.y = 0.35 + Math.sin(p * 1.3) * 0.42;
      if (monster.wingR) monster.wingR.rotation.y = -0.35 - Math.sin(p * 1.3) * 0.42;
    }

    if (monster.legL) monster.legL.rotation.x = s * 0.52;
    if (monster.legR) monster.legR.rotation.x = -s * 0.52;
  }

  // ===========================================================================
  // 9. Stylized Defense R&D Turrets (Flame, Frost, Thunder, Aegis Shrine)
  // ===========================================================================
  function createDefenseTurret(kind = "flame") {
    const root = new THREE.Group();
    const matStone = makeToonMat(0x52527a);
    const matGold = makeToonMat(0xf4c43a);

    addOutlinedMesh(
      root,
      cachedGeo("tur_pedestal", () => new THREE.CylinderGeometry(0.82, 1.05, 0.65, 10)),
      matStone,
      { pos: [0, 0.32, 0], outlineScale: 1.04 }
    );

    const headPivot = new THREE.Group();
    headPivot.position.set(0, 0.72, 0);
    root.add(headPivot);

    if (kind === "flame") {
      const matFire = makeToonMat(0xff5e3a, { emissive: 0xd93814, emissiveIntensity: 0.35 });
      addOutlinedMesh(headPivot, cachedGeo("tur_fire_bowl", () => new THREE.CylinderGeometry(0.55, 0.42, 0.52, 10)), matFire, { pos: [0, 0.34, 0] });
      addOutlinedMesh(headPivot, cachedGeo("tur_fire_orb", () => new THREE.SphereGeometry(0.30, 12, 10)), makeToonMat(0xffe15a, { emissive: 0xff9b1a, emissiveIntensity: 0.45 }), { pos: [0, 0.72, 0] });
    } else if (kind === "frost") {
      const matIce = makeToonMat(0x5ae8ff, { emissive: 0x1cb4ff, emissiveIntensity: 0.38 });
      addOutlinedMesh(headPivot, cachedGeo("tur_ice_spire", () => new THREE.OctahedronGeometry(0.42, 0)), matIce, { pos: [0, 0.68, 0], scale: [0.85, 1.65, 0.85] });
    } else if (kind === "thunder") {
      const matVolt = makeToonMat(0xb678ff, { emissive: 0x8b3aff, emissiveIntensity: 0.4 });
      addOutlinedMesh(headPivot, cachedGeo("tur_volt_coil", () => new THREE.ConeGeometry(0.38, 1.05, 8)), matGold, { pos: [0, 0.54, 0] });
      addOutlinedMesh(headPivot, cachedGeo("tur_volt_ring", () => new THREE.TorusGeometry(0.52, 0.08, 8, 16)), matVolt, { pos: [0, 0.88, 0], rot: [Math.PI * 0.5, 0, 0] });
    } else {
      // aegis shrine
      const matAegis = makeToonMat(0x3ce88a, { emissive: 0x1eb862, emissiveIntensity: 0.36 });
      addOutlinedMesh(headPivot, cachedGeo("tur_aegis_gem", () => new THREE.OctahedronGeometry(0.48, 0)), matAegis, { pos: [0, 0.72, 0], scale: [1.0, 1.35, 0.7] });
      addOutlinedMesh(headPivot, cachedGeo("tur_aegis_halo", () => new THREE.TorusGeometry(0.68, 0.07, 8, 20)), matGold, { pos: [0, 0.68, 0], rot: [Math.PI * 0.5, 0, 0] });
    }

    return { root, headPivot, kind, _phase: 0 };
  }

  function animateDefenseTurret(turret, active, dt) {
    if (!turret || !turret.headPivot) return;
    const d = dt || 0.016;
    turret._phase = (turret._phase || 0) + d * (active ? 4.2 : 1.5);
    turret.headPivot.rotation.y += d * (active ? 2.8 : 0.9);
    turret.headPivot.position.y = 0.72 + Math.sin(turret._phase) * 0.08;
  }

  // ===========================================================================
  // 10. Single East Monster Siege Gate (🏰 동쪽 수호 성문 + 3단계 요새 증축 비주얼)
  // ===========================================================================
  function createVillageGate() {
    const root = new THREE.Group();
    const gateCobble = getCocMap("coc_cobble", 2, 2);
    const gateRoof = getCocMap("coc_roof_tile", 2, 1);
    const matStone = makeToonMat(gateCobble ? 0xd2d6e4 : 0x7680a1, { map: gateCobble, mapKey: "coc_cobble_gate", uncached: true });
    const matTrim = makePbrMat(0xb8863b, { metalness: 0.78, roughness: 0.28 });
    const matGold = makePbrMat(0xf5c542, { metalness: 0.88, roughness: 0.20, emissive: 0xd99b00, emissiveIntensity: 0.20 });
    const matMarble = makeToonMat(0xe8ecf7);
    const matRoof = makeToonMat(0x3b82f6, { map: gateRoof, mapKey: "coc_roof_gate", uncached: true });
    const matEmblem = makeToonMat(0x60efff, { emissive: 0x0ea5e9, emissiveIntensity: 0.55 });
    const matShield = new THREE.MeshToonMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.45,
      transparent: true,
      opacity: 0.34,
    });

    // Twin Stepped Octagonal Citadel Bastion Towers at z = -4.2 and z = +4.2
    const sideSign = [-1, 1];
    sideSign.forEach((sz) => {
      const tower = new THREE.Group();
      tower.position.set(0, 0, sz * 4.2);
      applyCocAO(tower, 2.2, 0.025);

      // Stepped octagonal foundation plinths
      addOutlinedMesh(
        tower,
        cachedGeo("gate_plinth_outer", () => new THREE.CylinderGeometry(1.42, 1.56, 0.36, 8)),
        matStone,
        { pos: [0, 0.18, 0], outlineScale: 1.03 }
      );
      addOutlinedMesh(
        tower,
        cachedGeo("gate_plinth_mid", () => new THREE.CylinderGeometry(1.22, 1.32, 0.32, 8)),
        matMarble,
        { pos: [0, 0.52, 0], outlineScale: 1.03 }
      );
      // Tall octagonal tower shaft
      addOutlinedMesh(
        tower,
        cachedGeo("gate_tower_shaft", () => new THREE.CylinderGeometry(1.04, 1.18, 2.05, 8)),
        matStone,
        { pos: [0, 1.65, 0], outlineScale: 1.04 }
      );
      // Corbelled stone ring + golden belt trim
      addOutlinedMesh(
        tower,
        cachedGeo("gate_corbel_ring", () => new THREE.CylinderGeometry(1.22, 1.06, 0.34, 8)),
        matStone,
        { pos: [0, 2.75, 0], outlineScale: 1.04 }
      );
      addOutlinedMesh(
        tower,
        cachedGeo("gate_gold_belt", () => new THREE.CylinderGeometry(1.13, 1.13, 0.14, 8)),
        matGold,
        { pos: [0, 1.65, 0], outline: false }
      );
      // Crenellated battlements around the corbel top
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2;
        addOutlinedMesh(
          tower,
          cachedGeo("gate_merlon", () => new THREE.BoxGeometry(0.30, 0.28, 0.30)),
          matStone,
          { pos: [Math.cos(ang) * 0.96, 3.04, Math.sin(ang) * 0.96], rot: [0, -ang, 0], outlineScale: 1.04 }
        );
      }
      // Faceted royal spire roof + crown finial
      addOutlinedMesh(
        tower,
        cachedGeo("gate_spire_roof", () => new THREE.ConeGeometry(1.28, 1.35, 8)),
        matRoof,
        { pos: [0, 3.60, 0], outlineScale: 1.04 }
      );
      addOutlinedMesh(
        tower,
        cachedGeo("gate_finial_orb", () => new THREE.SphereGeometry(0.18, 8, 8)),
        matGold,
        { pos: [0, 4.30, 0], outlineScale: 1.06 }
      );
      addOutlinedMesh(
        tower,
        cachedGeo("gate_finial_tip", () => new THREE.ConeGeometry(0.10, 0.42, 6)),
        matGold,
        { pos: [0, 4.58, 0], outline: false }
      );
      // Twin front & rear crystal sconces
      [-0.98, 0.98].forEach((sx) => {
        addOutlinedMesh(
          tower,
          cachedGeo("gate_lantern", () => new THREE.OctahedronGeometry(0.22, 0)),
          matEmblem,
          { pos: [sx, 2.05, 0], outlineScale: 1.06 }
        );
      });
      root.add(tower);
    });

    // Fluted Marble Inner Gate Columns (z = -3.15, +3.15)
    [-3.15, 3.15].forEach((cz) => {
      addOutlinedMesh(
        root,
        cachedGeo("gate_inner_col", () => new THREE.CylinderGeometry(0.30, 0.36, 2.55, 8)),
        matMarble,
        { pos: [0, 1.28, cz], outlineScale: 1.04 }
      );
      addOutlinedMesh(
        root,
        cachedGeo("gate_inner_cap", () => new THREE.BoxGeometry(0.76, 0.24, 0.76)),
        matGold,
        { pos: [0, 2.60, cz], outlineScale: 1.04 }
      );
    });

    // Reinforced Stone & Golden Rune Threshold across z in [-3.8, +3.8]
    addOutlinedMesh(
      root,
      cachedGeo("gate_sill", () => new THREE.BoxGeometry(1.45, 0.14, 7.6)),
      matTrim,
      { pos: [0, 0.07, 0], outlineScale: 1.03 }
    );
    addOutlinedMesh(
      root,
      cachedGeo("gate_rune_bar", () => new THREE.BoxGeometry(0.36, 0.18, 6.8)),
      matGold,
      { pos: [0.35, 0.10, 0], outline: false }
    );

    // Arched Crenelated Royal Bridge & Heraldic Crest across Top
    addOutlinedMesh(
      root,
      cachedGeo("gate_arch_beam", () => new THREE.BoxGeometry(1.02, 0.48, 8.2)),
      matStone,
      { pos: [0, 2.86, 0], outlineScale: 1.03 }
    );
    addOutlinedMesh(
      root,
      cachedGeo("gate_arch_cornice", () => new THREE.BoxGeometry(1.16, 0.16, 8.4)),
      matMarble,
      { pos: [0, 3.15, 0], outlineScale: 1.03 }
    );
    [-2.8, -1.7, -0.7, 0.7, 1.7, 2.8].forEach((mz) => {
      addOutlinedMesh(
        root,
        cachedGeo("gate_bridge_merlon", () => new THREE.BoxGeometry(0.36, 0.26, 0.44)),
        matStone,
        { pos: [0, 3.34, mz], outlineScale: 1.04 }
      );
    });
    // Central Heraldic Shield Medallion (visible from both village and battlefield sides)
    addOutlinedMesh(
      root,
      cachedGeo("gate_crest_frame", () => new THREE.BoxGeometry(1.32, 0.76, 1.15)),
      matGold,
      { pos: [0, 2.96, 0], outlineScale: 1.04 }
    );
    [-0.68, 0.68].forEach((cx) => {
      addOutlinedMesh(
        root,
        cachedGeo("gate_crest_gem", () => new THREE.OctahedronGeometry(0.28, 0)),
        matEmblem,
        { pos: [cx, 2.96, 0], outlineScale: 1.06 }
      );
    });

    // Translucent Arcane Barrier Bars (Blocks monsters outside while letting hero pass freely)
    const barrierMesh = new THREE.Mesh(
      cachedGeo("gate_barrier", () => new THREE.BoxGeometry(0.18, 2.25, 6.4)),
      matShield
    );
    barrierMesh.position.set(0.2, 1.24, 0);
    root.add(barrierMesh);

    // -----------------------------------------------------------------------
    // 3-Stage Upgrade Subgroups (Lv.1 -> Lv.2 -> Lv.3 Visual Evolution)
    // -----------------------------------------------------------------------
    const tier1Group = new THREE.Group();
    tier1Group.visible = false;
    const matIronRune = makeToonMat(0x38bdf8, { emissive: 0x0ea5e9, emissiveIntensity: 0.6 });
    const matBronzeArmor = makeToonMat(0xd99b26);
    [-4.2, 4.2].forEach((tz) => {
      addOutlinedMesh(
        tier1Group,
        cachedGeo("gate_t1_armor_collar", () => new THREE.CylinderGeometry(1.34, 1.46, 0.48, 8)),
        matBronzeArmor,
        { pos: [0, 0.96, tz], outlineScale: 1.04 }
      );
      addOutlinedMesh(
        tier1Group,
        cachedGeo("gate_t1_rune_ring", () => new THREE.CylinderGeometry(1.26, 1.26, 0.14, 8)),
        matIronRune,
        { pos: [0, 2.45, tz], outline: false }
      );
    });
    [-3.15, 3.15].forEach((cz) => {
      addOutlinedMesh(
        tier1Group,
        cachedGeo("gate_t1_col_rune", () => new THREE.BoxGeometry(0.70, 1.85, 0.14)),
        matIronRune,
        { pos: [0, 1.35, cz], outline: false }
      );
    });
    root.add(tier1Group);

    const tier2Group = new THREE.Group();
    tier2Group.visible = false;
    const matEmerald = makeToonMat(0x10b981, { emissive: 0x059669, emissiveIntensity: 0.65 });
    const tier2Crystals = [];
    [-4.2, 4.2].forEach((tz) => {
      const crys = addOutlinedMesh(
        tier2Group,
        cachedGeo("gate_t2_crystal", () => new THREE.OctahedronGeometry(0.42, 0)),
        matEmerald,
        { pos: [0, 5.15, tz], outlineScale: 1.06 }
      );
      tier2Crystals.push(crys);
      // Flanking emerald buttress fins
      addOutlinedMesh(
        tier2Group,
        cachedGeo("gate_t2_buttress", () => new THREE.BoxGeometry(1.85, 1.55, 0.34)),
        matBronzeArmor,
        { pos: [0, 0.85, tz + (tz < 0 ? -1.18 : 1.18)], outlineScale: 1.04 }
      );
    });
    // Upper golden crown truss over central arch
    addOutlinedMesh(
      tier2Group,
      cachedGeo("gate_t2_arch_truss", () => new THREE.BoxGeometry(0.68, 0.32, 4.8)),
      matGold,
      { pos: [0, 3.60, 0], outlineScale: 1.04 }
    );
    root.add(tier2Group);

    const tier3Group = new THREE.Group();
    tier3Group.visible = false;
    const matHolySun = makeToonMat(0xfde047, { emissive: 0xf59e0b, emissiveIntensity: 0.85 });
    const haloPivot = new THREE.Group();
    haloPivot.position.set(0, 4.55, 0);
    // Radiant sacred royal sigil above central bridge
    addOutlinedMesh(
      haloPivot,
      cachedGeo("gate_t3_halo_core", () => new THREE.OctahedronGeometry(0.48, 0)),
      matHolySun,
      { pos: [0, 0, 0], outlineScale: 1.07 }
    );
    [0, Math.PI * 0.25, Math.PI * 0.5, Math.PI * 0.75].forEach((ang) => {
      addOutlinedMesh(
        haloPivot,
        cachedGeo("gate_t3_ray", () => new THREE.BoxGeometry(0.14, 1.35, 0.14)),
        matGold,
        { pos: [0, 0, 0], rot: [ang, 0, 0], outline: false }
      );
    });
    tier3Group.add(haloPivot);
    // Imperial side guardian spires at z = -5.6 and +5.6
    [-5.6, 5.6].forEach((sz) => {
      addOutlinedMesh(
        tier3Group,
        cachedGeo("gate_t3_pillar", () => new THREE.CylinderGeometry(0.42, 0.58, 2.35, 6)),
        matMarble,
        { pos: [0, 1.18, sz], outlineScale: 1.04 }
      );
      addOutlinedMesh(
        tier3Group,
        cachedGeo("gate_t3_spire", () => new THREE.ConeGeometry(0.56, 0.95, 6)),
        matGold,
        { pos: [0, 2.80, sz], outlineScale: 1.05 }
      );
      addOutlinedMesh(
        tier3Group,
        cachedGeo("gate_t3_orb", () => new THREE.OctahedronGeometry(0.28, 0)),
        matHolySun,
        { pos: [0, 3.55, sz], outlineScale: 1.06 }
      );
    });
    root.add(tier3Group);

    // Large High-Contrast 3D Gate Durability Bar perched high & clear of crowns
    const hpBarGroup = new THREE.Group();
    hpBarGroup.position.set(0, 5.45, 0);
    hpBarGroup.rotation.y = Math.PI * 0.5;
    const barBg = new THREE.Mesh(
      cachedGeo("gate_hp_bg", () => new THREE.BoxGeometry(5.4, 0.24, 0.36)),
      new THREE.MeshBasicMaterial({ color: 0x1e132e })
    );
    hpBarGroup.add(barBg);

    const hpFillPivot = new THREE.Group();
    hpFillPivot.position.set(-2.6, 0.08, 0);
    const barFg = new THREE.Mesh(
      cachedGeo("gate_hp_fg", () => new THREE.BoxGeometry(5.2, 0.24, 0.44)),
      new THREE.MeshBasicMaterial({ color: 0x4ade80 })
    );
    barFg.position.set(2.6, 0, 0);
    hpFillPivot.add(barFg);
    hpBarGroup.add(hpFillPivot);
    root.add(hpBarGroup);

    return {
      root,
      barrierMesh,
      barrierMat: matShield,
      hpFillPivot,
      hpFgMesh: barFg,
      matStone,
      matRoof,
      matTrim,
      matEmblem,
      tier1Group,
      tier2Group,
      tier3Group,
      tier2Crystals,
      haloPivot,
      tier: 0,
      _phase: 0,
    };
  }

  function updateVillageGateTier(gate, tier = 0) {
    if (!gate) return;
    const t = Math.max(0, Math.min(3, Math.floor(Number(tier) || 0)));
    gate.tier = t;
    if (gate.tier1Group) gate.tier1Group.visible = t >= 1;
    if (gate.tier2Group) gate.tier2Group.visible = t >= 2;
    if (gate.tier3Group) gate.tier3Group.visible = t >= 3;

    if (gate.matStone && gate.matRoof && gate.matEmblem && gate.barrierMat) {
      if (t === 0) {
        gate.matStone.color.setHex(0x7680a1);
        gate.matRoof.color.setHex(0x2563eb);
        gate.matEmblem.color.setHex(0x60efff);
        gate.barrierMat.color.setHex(0x38bdf8);
      } else if (t === 1) {
        gate.matStone.color.setHex(0x647096);
        gate.matRoof.color.setHex(0x1d4ed8);
        gate.matEmblem.color.setHex(0x38bdf8);
        gate.barrierMat.color.setHex(0x22d3ee);
      } else if (t === 2) {
        gate.matStone.color.setHex(0x95a4c8);
        gate.matRoof.color.setHex(0x059669);
        gate.matEmblem.color.setHex(0x34d399);
        gate.barrierMat.color.setHex(0x34d399);
      } else {
        gate.matStone.color.setHex(0xe2e8f6);
        gate.matRoof.color.setHex(0xd97706);
        gate.matEmblem.color.setHex(0xfde047);
        gate.barrierMat.color.setHex(0xfacc15);
      }
    }
  }

  function animateVillageGate(gate, underAttack, dt) {
    if (!gate) return;
    const d = dt || 0.016;
    gate._phase = (gate._phase || 0) + d * (underAttack ? 7.0 : 2.5);
    if (gate.barrierMat) {
      gate.barrierMat.opacity = (underAttack ? 0.42 : 0.24) + Math.sin(gate._phase) * 0.08;
    }
    if (gate.tier >= 2 && gate.tier2Crystals) {
      gate.tier2Crystals.forEach((crys, idx) => {
        crys.rotation.y += d * 1.8;
        crys.position.y = 5.15 + Math.sin(gate._phase + idx * 1.5) * 0.14;
      });
    }
    if (gate.tier >= 3 && gate.haloPivot) {
      gate.haloPivot.rotation.y += d * 1.4;
      gate.haloPivot.rotation.x = Math.sin(gate._phase * 0.6) * 0.18;
      gate.haloPivot.position.y = 4.55 + Math.sin(gate._phase) * 0.12;
    }
  }

  // ===========================================================================
  // 11. District Hub 3D Buildings (⚒️ 대장간, 🧚 길드, 🛡️ 디펜스 연구소)
  // Low-profile <= 2.2m hubs with 4-way directional stone spokes
  // ===========================================================================
  function createCategoryBuilding(kind = "forge") {
    const root = new THREE.Group();
    applyCocAO(root, 2.6, 0.025);
    const hubCobble = getCocMap("coc_cobble", 1, 1);
    const hubTimber = getCocMap("coc_timber", 1, 1);
    const matStone = makeToonMat(hubCobble ? 0xd9d4c4 : 0x767a99, { map: hubCobble, mapKey: "coc_cobble_hub" });
    const matTimber = makeToonMat(hubTimber ? 0xd29c68 : 0x9b6236, { map: hubTimber, mapKey: "coc_timber_hub" });
    const matGold = makePbrMat(0xe6c27a, { metalness: 0.86, roughness: 0.24, emissive: 0xb87a10, emissiveIntensity: 0.14 });
    let accentRotor = null;

    // Central Octagonal Plinth + 4 Directional Stone Spokes (N / S / E / W)
    addOutlinedMesh(
      root,
      cachedGeo("hub_plinth", () => new THREE.CylinderGeometry(1.95, 2.15, 0.24, 8)),
      matStone,
      { pos: [0, 0.12, 0], outlineScale: 1.03 }
    );
    const spokeX = cachedGeo("hub_spoke_x", () => new THREE.BoxGeometry(8.4, 0.05, 0.85));
    const spokeZ = cachedGeo("hub_spoke_z", () => new THREE.BoxGeometry(0.85, 0.05, 8.4));
    const matPath = makeToonMat(0xe5d3b3);
    const meshSpokeX = new THREE.Mesh(spokeX, matPath);
    meshSpokeX.position.set(0, 0.03, 0);
    root.add(meshSpokeX);
    const meshSpokeZ = new THREE.Mesh(spokeZ, matPath);
    meshSpokeZ.position.set(0, 0.03, 0);
    root.add(meshSpokeZ);

    if (kind === "forge") {
      // ⚒️ Equipment Enhancement Forge (곡괭이·배낭·부츠 대장간)
      addOutlinedMesh(
        root,
        cachedGeo("forge_hearth", () => new THREE.BoxGeometry(2.1, 1.35, 1.45)),
        makeToonMat(0xb85242),
        { pos: [0, 0.88, -0.35], outlineScale: 1.04 }
      );
      addOutlinedMesh(
        root,
        cachedGeo("forge_chimney", () => new THREE.BoxGeometry(0.75, 0.72, 0.75)),
        matStone,
        { pos: [-0.45, 1.82, -0.45], outlineScale: 1.05 }
      );
      addOutlinedMesh(
        root,
        cachedGeo("forge_fire", () => new THREE.SphereGeometry(0.32, 10, 8)),
        makeToonMat(0xff7728, { emissive: 0xff4500, emissiveIntensity: 0.55 }),
        { pos: [0, 0.65, 0.35], outline: false }
      );
      // Golden Anvil + Spinning Forge Crest
      addOutlinedMesh(
        root,
        cachedGeo("forge_anvil", () => new THREE.BoxGeometry(0.95, 0.42, 0.55)),
        makeToonMat(0x4c4a6b),
        { pos: [0.55, 0.48, 0.58], outlineScale: 1.05 }
      );
      accentRotor = new THREE.Group();
      accentRotor.position.set(0.55, 1.65, -0.15);
      addOutlinedMesh(
        accentRotor,
        cachedGeo("forge_emblem", () => new THREE.OctahedronGeometry(0.34, 0)),
        matGold,
        { outlineScale: 1.06 }
      );
      root.add(accentRotor);
    } else if (kind === "guild") {
      // 🧚 Automation & Harvest Guild Hall (요정 일꾼·트럭·광산/약초 확장 길드)
      addOutlinedMesh(
        root,
        cachedGeo("guild_hall", () => new THREE.BoxGeometry(2.35, 1.18, 1.55)),
        makeToonMat(0x3ba682),
        { pos: [0, 0.80, -0.25], outlineScale: 1.04 }
      );
      addOutlinedMesh(
        root,
        cachedGeo("guild_trim", () => new THREE.BoxGeometry(2.55, 0.22, 1.72)),
        matTimber,
        { pos: [0, 1.48, -0.25], outlineScale: 1.04 }
      );
      // Twin Crystal Spirelets + Floating Guild Star
      [-0.78, 0.78].forEach((gx) => {
        addOutlinedMesh(
          root,
          cachedGeo("guild_spire", () => new THREE.ConeGeometry(0.38, 0.72, 6)),
          makeToonMat(0x5eead4),
          { pos: [gx, 1.92, -0.25], outlineScale: 1.05 }
        );
      });
      accentRotor = new THREE.Group();
      accentRotor.position.set(0, 1.85, 0.25);
      addOutlinedMesh(
        accentRotor,
        cachedGeo("guild_star", () => new THREE.OctahedronGeometry(0.30, 0)),
        matGold,
        { outlineScale: 1.06 }
      );
      root.add(accentRotor);
    } else if (kind === "alchemy_lab") {
      // 🔮 3-Stage Royal Alchemy Research Lab (연금술 연구소 Lv.0~3)
      const matViolet = makeToonMat(0x6d28d9, { emissive: 0x4c1d95, emissiveIntensity: 0.28 });
      const matCyan = makePbrMat(0x0ea5e9, { metalness: 0.20, roughness: 0.12, emissive: 0x0284c7, emissiveIntensity: 0.45 });
      const matAstralGold = makePbrMat(0xfde047, { metalness: 0.90, roughness: 0.18, emissive: 0xf59e0b, emissiveIntensity: 0.45 });

      // Base arcane chamber dome (low profile <= 2.2m so hero stays clearly visible)
      addOutlinedMesh(
        root,
        cachedGeo("alab_base", () => new THREE.CylinderGeometry(1.32, 1.52, 0.72, 8)),
        matStone,
        { pos: [0, 0.52, 0], outlineScale: 1.04 }
      );

      // Lv.0 blueprint orb (shown dimly until built)
      const blueprintOrb = addOutlinedMesh(
        root,
        cachedGeo("alab_bp", () => new THREE.OctahedronGeometry(0.32, 0)),
        new THREE.MeshToonMaterial({ color: 0xc4b5fd, transparent: true, opacity: 0.55 }),
        { pos: [0, 1.24, 0], outline: false }
      );

      // Lv.1 Group: Violet Reactor Core + Primary Rune Ring (🔮 1차 에너지)
      const tier1Group = new THREE.Group();
      tier1Group.visible = false;
      addOutlinedMesh(
        tier1Group,
        cachedGeo("alab_t1_chamber", () => new THREE.CylinderGeometry(0.86, 1.04, 0.65, 8)),
        matViolet,
        { pos: [0, 1.15, 0], outlineScale: 1.04 }
      );
      addOutlinedMesh(
        tier1Group,
        cachedGeo("alab_t1_ring", () => new THREE.TorusGeometry(1.08, 0.09, 8, 20)),
        matGold,
        { pos: [0, 1.52, 0], rot: [Math.PI * 0.5, 0, 0], outlineScale: 1.05 }
      );
      root.add(tier1Group);

      // Lv.2 Group: Twin Red Aether Spires + Counter Ring (🔴 2차 에너지)
      const matRedGem = makePbrMat(0xef4444, { metalness: 0.20, roughness: 0.12, emissive: 0xdc2626, emissiveIntensity: 0.45 });
      const tier2Group = new THREE.Group();
      tier2Group.visible = false;
      [-1.08, 1.08].forEach((sx) => {
        addOutlinedMesh(
          tier2Group,
          cachedGeo("alab_t2_spire", () => new THREE.CylinderGeometry(0.18, 0.28, 1.22, 6)),
          matStone,
          { pos: [sx, 0.92, -0.35], outlineScale: 1.04 }
        );
        addOutlinedMesh(
          tier2Group,
          cachedGeo("alab_t2_gem", () => new THREE.OctahedronGeometry(0.24, 0)),
          matRedGem,
          { pos: [sx, 1.72, -0.35], outlineScale: 1.06 }
        );
      });
      root.add(tier2Group);

      // Lv.3 Group: Golden Celestial Crown Arch + Solar Prisms (🌟 3차 에너지)
      const tier3Group = new THREE.Group();
      tier3Group.visible = false;
      addOutlinedMesh(
        tier3Group,
        cachedGeo("alab_t3_halo", () => new THREE.TorusGeometry(1.24, 0.08, 8, 24)),
        matAstralGold,
        { pos: [0, 2.02, 0], rot: [Math.PI * 0.42, 0.3, 0], outline: false }
      );
      [0, (Math.PI * 2) / 3, (Math.PI * 4) / 3].forEach((ang) => {
        addOutlinedMesh(
          tier3Group,
          cachedGeo("alab_t3_prism", () => new THREE.OctahedronGeometry(0.19, 0)),
          matAstralGold,
          { pos: [Math.cos(ang) * 1.18, 2.08, Math.sin(ang) * 1.18], outlineScale: 1.06 }
        );
      });
      root.add(tier3Group);

      accentRotor = new THREE.Group();
      accentRotor.position.set(0, 1.98, 0);
      const rotorCrystal = addOutlinedMesh(
        accentRotor,
        cachedGeo("alab_core", () => new THREE.OctahedronGeometry(0.42, 0)),
        matViolet,
        { scale: [0.88, 1.38, 0.88], outlineScale: 1.06 }
      );
      root.add(accentRotor);

      return {
        root,
        accentRotor,
        kind,
        blueprintOrb,
        tier1Group,
        tier2Group,
        tier3Group,
        rotorCrystal,
        labTier: 0,
        _phase: 0,
      };
    } else if (kind === "alchemy_lab_2" || kind === "alchemy_lab_3" || kind === "alchemy_lab_4") {
      return buildExtendedAlchemyLab(root, kind, matGold);
    } else {
      // 🛡️ Defense Tech Research Lab (디펜스 기술 연구소)
      addOutlinedMesh(
        root,
        cachedGeo("lab_body", () => new THREE.CylinderGeometry(1.15, 1.38, 1.15, 8)),
        makeToonMat(0x524c9e),
        { pos: [0, 0.78, 0], outlineScale: 1.04 }
      );
      addOutlinedMesh(
        root,
        cachedGeo("lab_ring", () => new THREE.TorusGeometry(0.95, 0.11, 8, 18)),
        matGold,
        { pos: [0, 1.42, 0], rot: [Math.PI * 0.5, 0, 0], outlineScale: 1.05 }
      );
      accentRotor = new THREE.Group();
      accentRotor.position.set(0, 1.75, 0);
      addOutlinedMesh(
        accentRotor,
        cachedGeo("lab_crystal", () => new THREE.OctahedronGeometry(0.45, 0)),
        makeToonMat(0x52efff, { emissive: 0x0ea5e9, emissiveIntensity: 0.45 }),
        { scale: [0.85, 1.35, 0.85], outlineScale: 1.06 }
      );
      root.add(accentRotor);
    }

    return { root, accentRotor, kind, _phase: 0 };
  }

  function updateAlchemyLabTier(lab, tier = 0) {
    if (!lab || !String(lab.kind || "").startsWith("alchemy_lab")) return;
    const t = Math.max(0, Math.min(3, Math.floor(Number(tier) || 0)));
    lab.labTier = t;
    if (lab.blueprintOrb) lab.blueprintOrb.visible = t === 0;
    if (lab.tier1Group) lab.tier1Group.visible = t >= 1;
    if (lab.tier2Group) lab.tier2Group.visible = t >= 2;
    if (lab.tier3Group) lab.tier3Group.visible = t >= 3;
    if (lab.accentRotor) lab.accentRotor.visible = t >= 1;
    if (lab.rotorCrystal && lab.rotorCrystal.material) {
      const col = t === 3 ? 0xfacc15 : t === 2 ? 0x38bdf8 : 0xa855f7;
      lab.rotorCrystal.material.color.setHex(col);
      lab.rotorCrystal.material.emissive.setHex(col);
    }
  }

  function animateCategoryBuilding(building, dt) {
    if (!building || !building.accentRotor) return;
    const d = dt || 0.016;
    building._phase = (building._phase || 0) + d * 2.2;
    building.accentRotor.rotation.y += d * (building.labTier ? 1.4 + building.labTier * 0.7 : 1.4);
    building.accentRotor.position.y += Math.sin(building._phase) * 0.002;
    if (building.tier3Group && building.tier3Group.visible) {
      building.tier3Group.rotation.y -= d * 0.9;
    }
  }

  function populateV10CrateContents(group, type) {
    const matGold = makePbrMat(0xfbbf24, { metalness: 0.90, roughness: 0.18, emissive: 0xb45309, emissiveIntensity: 0.15 });
    const crates = {
      ore: () => {
        const rockMat = makeToonMat(0x475569);
        const veinMat = makeToonMat(0x38bdf8, { emissive: 0x0284c7, emissiveIntensity: 0.35 });
        const rockGeo = cachedGeo("crate_ore_rock", () => new THREE.DodecahedronGeometry(0.115, 0));
        const veinGeo = cachedGeo("crate_ore_vein", () => new THREE.BoxGeometry(0.11, 0.06, 0.07));
        for (let i = 0; i < 6; i++) {
          const col = i % 3;
          const row = (i / 3) | 0;
          const px = -0.26 + col * 0.26;
          const pz = -0.11 + row * 0.22;
          addOutlinedMesh(group, rockGeo, rockMat, {
            pos: [px, 0.14, pz],
            scale: [1.08, 0.82, 1.05],
          });
          addOutlinedMesh(group, veinGeo, veinMat, {
            pos: [px + 0.02, 0.185, pz],
            rot: [0.3 * i, 0.7 * i, 0.2],
            outline: false,
          });
        }
      },
      stardust: () => {
        const m1 = makeToonMat(0xd8b4fe, { emissive: 0xa855f7, emissiveIntensity: 0.45 });
        const m2 = makeToonMat(0xfef08a, { emissive: 0xfacc15, emissiveIntensity: 0.38 });
        for (let i = 0; i < 5; i++) {
          addOutlinedMesh(group, new THREE.OctahedronGeometry(0.105, 0), i % 2 === 0 ? m1 : m2, {
            pos: [-0.26 + i * 0.13, 0.155, (i % 2 - 0.5) * 0.16],
          });
        }
      },
      gold: () => {
        for (let i = 0; i < 4; i++) {
          const col = i % 2;
          const row = (i / 2) | 0;
          addOutlinedMesh(group, new THREE.BoxGeometry(0.26, 0.11, 0.15), matGold, {
            pos: [-0.15 + col * 0.30, 0.14, -0.10 + row * 0.20],
          });
        }
      },
      star_crystal: () => {
        const m = makePbrMat(0x22d3ee, { metalness: 0.18, roughness: 0.08, emissive: 0x06b6d4, emissiveIntensity: 0.55, transparent: true, opacity: 0.88 });
        const baseRock = makeToonMat(0x334155);
        const pillarGeo = cachedGeo("crate_star_pillar", () => new THREE.CylinderGeometry(0.045, 0.075, 0.30, 6));
        addOutlinedMesh(group, cachedGeo("crate_star_base", () => new THREE.CylinderGeometry(0.32, 0.36, 0.06, 7)), baseRock, { pos: [0, 0.11, 0] });
        const pillars = [
          { pos: [0, 0.27, 0], scale: [1.1, 1.15, 1.1], rot: [0, 0, 0] },
          { pos: [-0.15, 0.22, 0.05], scale: [0.85, 0.82, 0.85], rot: [0.1, 0.3, 0.38] },
          { pos: [0.15, 0.23, -0.04], scale: [0.9, 0.88, 0.9], rot: [-0.1, -0.2, -0.34] },
        ];
        for (const p of pillars) {
          addOutlinedMesh(group, pillarGeo, m, p);
        }
      },
      fire_mana_stone: () => {
        const m = makeToonMat(0xff6b35, { emissive: 0xe63946, emissiveIntensity: 0.42 });
        for (let i = 0; i < 4; i++) addOutlinedMesh(group, new THREE.DodecahedronGeometry(0.14, 0), m, { pos: [-0.26 + i * 0.17, 0.16, (i % 2 - 0.5) * 0.18], rot: [0.3 * i, 0.5 * i, 0] });
      },
      spirit_dew: () => {
        const m = makeToonMat(0x5eead4, { emissive: 0x06b6d4, emissiveIntensity: 0.38 });
        for (let i = 0; i < 3; i++) addOutlinedMesh(group, new THREE.SphereGeometry(0.13, 10, 10), m, { pos: [-0.22 + i * 0.22, 0.15, (i % 2 - 0.5) * 0.14], scale: [1, 1.25, 1] });
      },
      lightning_crystal: () => {
        const m = makeToonMat(0xfef08a, { emissive: 0xfacc15, emissiveIntensity: 0.5 });
        for (let i = 0; i < 4; i++) addOutlinedMesh(group, new THREE.OctahedronGeometry(0.13, 0), m, { pos: [-0.26 + i * 0.17, 0.17, (i % 2 - 0.5) * 0.16], scale: [0.65, 1.45, 0.65] });
      },
      moon_mushroom: () => {
        const capM = makeToonMat(0x8b5cf6, { emissive: 0x6d28d9, emissiveIntensity: 0.35 });
        const stemM = makeToonMat(0xfef3c7);
        for (let i = 0; i < 3; i++) {
          const x = -0.22 + i * 0.22;
          addOutlinedMesh(group, new THREE.CylinderGeometry(0.05, 0.06, 0.12, 8), stemM, { pos: [x, 0.12, 0] });
          addOutlinedMesh(group, new THREE.SphereGeometry(0.13, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), capM, { pos: [x, 0.17, 0] });
        }
      },
      star_meteorite: () => {
        const m = makeToonMat(0x312e81, { emissive: 0xfbbf24, emissiveIntensity: 0.35 });
        for (let i = 0; i < 3; i++) addOutlinedMesh(group, new THREE.IcosahedronGeometry(0.15, 0), i === 1 ? matGold : m, { pos: [-0.22 + i * 0.22, 0.16, 0] });
      },
      dragon_scale_flower: () => {
        const m = makeToonMat(0xf43f5e, { emissive: 0xe11d48, emissiveIntensity: 0.35 });
        for (let i = 0; i < 3; i++) addOutlinedMesh(group, new THREE.ConeGeometry(0.14, 0.2, 6), m, { pos: [-0.22 + i * 0.22, 0.15, 0], rot: [Math.PI, i * 0.4, 0] });
      },
      fire_runestone: () => {
        const m = makeToonMat(0x2c2538);
        const seal = makeToonMat(0xff6b2b, { emissive: 0xff4500, emissiveIntensity: 0.55 });
        addOutlinedMesh(group, new THREE.BoxGeometry(0.62, 0.12, 0.42), m, { pos: [0, 0.14, 0] });
        addOutlinedMesh(group, new THREE.OctahedronGeometry(0.11, 0), seal, { pos: [0, 0.22, 0], scale: [1.3, 0.4, 1.3] });
      },
      spirit_music_box: () => {
        addOutlinedMesh(group, new THREE.BoxGeometry(0.48, 0.16, 0.34), makeToonMat(0x0d9488), { pos: [0, 0.16, 0] });
        addOutlinedMesh(group, new THREE.SphereGeometry(0.11, 10, 10), matGold, { pos: [0, 0.28, 0] });
      },
      arcane_core: () => {
        const m = makeToonMat(0x38bdf8, { emissive: 0x0284c7, emissiveIntensity: 0.5 });
        addOutlinedMesh(group, new THREE.SphereGeometry(0.16, 12, 12), m, { pos: [0, 0.2, 0] });
        addOutlinedMesh(group, new THREE.TorusGeometry(0.24, 0.04, 6, 14), matGold, { pos: [0, 0.2, 0], rot: [Math.PI * 0.45, 0.3, 0] });
      },
      moon_perfume: () => {
        const m = makeToonMat(0xe879f9, { emissive: 0xc026d3, emissiveIntensity: 0.4 });
        for (const sx of [-0.18, 0.18]) {
          addOutlinedMesh(group, new THREE.CylinderGeometry(0.11, 0.13, 0.18, 10), m, { pos: [sx, 0.17, 0] });
          addOutlinedMesh(group, new THREE.SphereGeometry(0.06, 8, 8), matGold, { pos: [sx, 0.29, 0] });
        }
      },
      philosopher_stone: () => {
        const ruby = makePbrMat(0xf43f5e, { metalness: 0.22, roughness: 0.06, emissive: 0xe11d48, emissiveIntensity: 0.72 });
        const ringMat = makePbrMat(0xfacc15, { metalness: 0.92, roughness: 0.18, emissive: 0xb45309, emissiveIntensity: 0.22 });
        addOutlinedMesh(group, cachedGeo("pstone_pedestal", () => new THREE.CylinderGeometry(0.30, 0.36, 0.08, 10)), matGold, { pos: [0, 0.12, 0] });
        addOutlinedMesh(group, cachedGeo("pstone_elixir_orb", () => new THREE.SphereGeometry(0.16, 12, 10)), ruby, { pos: [0, 0.28, 0] });
        addOutlinedMesh(group, cachedGeo("pstone_ouroboros", () => new THREE.TorusGeometry(0.24, 0.042, 8, 18)), ringMat, { pos: [0, 0.28, 0], rot: [Math.PI * 0.36, 0.25, 0], outline: false });
        addOutlinedMesh(group, cachedGeo("pstone_crown", () => new THREE.OctahedronGeometry(0.065, 0)), ringMat, { pos: [0, 0.46, 0], outline: false });
      },
    };
    const fn = crates[type];
    if (!fn) return false;
    fn();
    return true;
  }

  function buildExtendedAlchemyLab(root, kind, matGold) {
    const colorMap = {
      alchemy_lab_2: { body: 0x0f766e, trim: 0x38bdf8, orb: 0x22d3ee },
      alchemy_lab_3: { body: 0x5b21b6, trim: 0xe879f9, orb: 0xd946ef },
      alchemy_lab_4: { body: 0xf8fafc, trim: 0xff4d6d, orb: 0xfacc15 },
    };
    const pal = colorMap[kind] || colorMap.alchemy_lab_2;
    const matTrim = makeToonMat(pal.trim, { emissive: pal.trim, emissiveIntensity: 0.3 });
    const blueprintOrb = addOutlinedMesh(root, new THREE.SphereGeometry(0.45, 12, 10), makeToonMat(pal.orb, { transparent: true, opacity: 0.65 }), { pos: [0, 1.25, 0] });

    const tier1Group = new THREE.Group();
    addOutlinedMesh(tier1Group, new THREE.CylinderGeometry(1.18, 1.42, 1.15, 8), makeToonMat(pal.body), { pos: [0, 0.78, 0], outlineScale: 1.04 });
    addOutlinedMesh(tier1Group, new THREE.TorusGeometry(1.06, 0.1, 8, 18), matGold, { pos: [0, 1.38, 0], rot: [Math.PI * 0.5, 0, 0] });
    tier1Group.visible = false;
    root.add(tier1Group);

    const tier2Group = new THREE.Group();
    const roofH = kind === "alchemy_lab_4" ? 1.65 : 1.05;
    addOutlinedMesh(tier2Group, new THREE.ConeGeometry(1.12, roofH, 8), matTrim, { pos: [0, 1.45 + roofH * 0.45, 0], outlineScale: 1.04 });
    for (const sx of [-1.25, 1.25]) addOutlinedMesh(tier2Group, new THREE.CylinderGeometry(0.18, 0.24, 1.45, 8), matGold, { pos: [sx, 0.92, 0] });
    tier2Group.visible = false;
    root.add(tier2Group);

    const tier3Group = new THREE.Group();
    tier3Group.position.set(0, kind === "alchemy_lab_4" ? 3.05 : 2.35, 0);
    addOutlinedMesh(tier3Group, new THREE.TorusGeometry(0.86, 0.08, 8, 22), matGold, { rot: [Math.PI * 0.35, 0, 0] });
    addOutlinedMesh(tier3Group, new THREE.TorusGeometry(0.68, 0.06, 8, 20), matTrim, { rot: [-Math.PI * 0.35, 0.5, 0] });
    tier3Group.visible = false;
    root.add(tier3Group);

    const accentRotor = new THREE.Group();
    accentRotor.position.set(0, kind === "alchemy_lab_4" ? 3.25 : 2.55, 0);
    const rotorCrystal = addOutlinedMesh(accentRotor, new THREE.OctahedronGeometry(0.46, 0), makeToonMat(pal.orb, { emissive: pal.orb, emissiveIntensity: 0.5 }), { scale: [0.85, 1.4, 0.85] });
    accentRotor.visible = false;
    root.add(accentRotor);

    return { root, blueprintOrb, tier1Group, tier2Group, tier3Group, accentRotor, rotorCrystal, kind, labTier: 0, _phase: 0 };
  }

  function createHotAirBalloon() {
    const root = new THREE.Group();
    const gondola = new THREE.Group();
    addOutlinedMesh(gondola, new THREE.BoxGeometry(1.45, 0.72, 1.15), makeToonMat(0x9c6644), { pos: [0, 0.42, 0] });
    const burner = addOutlinedMesh(gondola, new THREE.SphereGeometry(0.24, 10, 10), makeToonMat(0xff7b00, { emissive: 0xff5400, emissiveIntensity: 0.7 }), { pos: [0, 1.35, 0] });
    const balloon = new THREE.Group();
    balloon.position.set(0, 3.05, 0);
    addOutlinedMesh(balloon, new THREE.SphereGeometry(1.55, 14, 12), makeToonMat(0xff6b6b), { scale: [1, 1.2, 1] });
    addOutlinedMesh(balloon, new THREE.TorusGeometry(1.54, 0.14, 8, 20), makeToonMat(0xfacc15), { rot: [Math.PI * 0.5, 0, 0] });
    for (const [rx, rz] of [[-0.55, -0.45], [0.55, -0.45], [-0.55, 0.45], [0.55, 0.45]]) {
      addOutlinedMesh(gondola, new THREE.CylinderGeometry(0.03, 0.03, 1.65, 6), makeToonMat(0xd4a373), { pos: [rx, 1.5, rz] });
    }
    const cargoGroup = new THREE.Group();
    cargoGroup.position.set(0, 0.85, 0);
    gondola.add(cargoGroup);
    root.add(gondola);
    root.add(balloon);
    return { root, gondola, balloon, burner, cargoGroup, _phase: 0 };
  }

  function animateHotAirBalloon(b, dt, moving) {
    if (!b) return;
    b._phase = (b._phase || 0) + (dt || 0.016) * (moving ? 3.2 : 1.6);
    b.root.rotation.z = Math.sin(b._phase * 0.7) * 0.04;
    if (b.burner) {
      const s = 0.88 + Math.sin(b._phase * 3.5) * 0.18;
      b.burner.scale.set(s, s, s);
    }
  }

  function createArmoredTrain() {
    const root = new THREE.Group();
    const iron = makeToonMat(0x475569);
    const brass = makeToonMat(0xf59e0b);
    const engine = new THREE.Group();
    addOutlinedMesh(engine, new THREE.BoxGeometry(2.4, 1.15, 1.35), iron, { pos: [0.85, 0.85, 0] });
    addOutlinedMesh(engine, new THREE.CylinderGeometry(0.48, 0.48, 1.45, 12), makeToonMat(0x334155), { pos: [0.65, 1.45, 0], rot: [0, 0, Math.PI * 0.5] });
    addOutlinedMesh(engine, new THREE.CylinderGeometry(0.22, 0.16, 0.75, 10), brass, { pos: [1.15, 2.05, 0] });
    addOutlinedMesh(engine, new THREE.ConeGeometry(0.65, 0.85, 4), makeToonMat(0xb91c1c), { pos: [2.25, 0.65, 0], rot: [0, Math.PI * 0.25, -Math.PI * 0.5] });
    root.add(engine);

    const flatcar = new THREE.Group();
    flatcar.position.set(-1.9, 0, 0);
    addOutlinedMesh(flatcar, new THREE.BoxGeometry(2.35, 0.42, 1.38), makeToonMat(0x78350f), { pos: [0, 0.55, 0] });
    const cargoGroup = new THREE.Group();
    cargoGroup.position.set(0, 0.8, 0);
    flatcar.add(cargoGroup);
    root.add(flatcar);

    const wheels = [];
    const wGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.16, 12);
    for (const wx of [-2.55, -1.25, 0.15, 1.45]) {
      for (const wz of [-0.72, 0.72]) {
        const w = addOutlinedMesh(root, wGeo, brass, { pos: [wx, 0.32, wz], rot: [Math.PI * 0.5, 0, 0] });
        wheels.push(w);
      }
    }
    return { root, wheels, cargoGroup, _phase: 0 };
  }

  function animateArmoredTrain(tr, speed, dt) {
    if (!tr) return;
    const s = speed || 0;
    const d = dt || 0.016;
    tr._phase = (tr._phase || 0) + d * 4;
    if (tr.wheels) {
      for (const w of tr.wheels) w.rotation.z -= d * s * 2.4;
    }
    tr.root.position.y = Math.abs(Math.sin(tr._phase)) * (s > 0.2 ? 0.03 : 0.005);
  }

  function createGoldenAirship() {
    const root = new THREE.Group();
    const gold = makeToonMat(0xfbbf24);
    const royal = makeToonMat(0x312e81);
    const ivory = makeToonMat(0xfef3c7);

    addOutlinedMesh(root, new THREE.BoxGeometry(2.6, 0.75, 1.55), makeToonMat(0x92400e), { pos: [0, 0.65, 0] });
    addOutlinedMesh(root, new THREE.ConeGeometry(0.95, 1.35, 6), gold, { pos: [0, 0.65, 1.8], rot: [Math.PI * 0.5, 0, 0] });
    addOutlinedMesh(root, new THREE.BoxGeometry(2.8, 0.28, 1.75), gold, { pos: [0, 1.05, 0] });

    const gasbag = addOutlinedMesh(root, new THREE.SphereGeometry(1.65, 16, 12), ivory, { pos: [0, 3.35, 0], scale: [0.95, 0.9, 1.9] });
    addOutlinedMesh(root, new THREE.TorusGeometry(1.52, 0.14, 8, 22), royal, { pos: [0, 3.35, 0] });
    addOutlinedMesh(root, new THREE.BoxGeometry(0.18, 1.45, 0.95), makeToonMat(0xdc2626), { pos: [0, 3.35, -2.5] });

    const propellers = [];
    for (const sx of [-1.65, 1.65]) {
      const p = new THREE.Group();
      p.position.set(sx, 0.95, -0.35);
      addOutlinedMesh(p, new THREE.BoxGeometry(0.92, 0.14, 0.12), gold);
      addOutlinedMesh(p, new THREE.BoxGeometry(0.14, 0.92, 0.12), gold);
      root.add(p);
      propellers.push(p);
    }
    const cargoGroup = new THREE.Group();
    cargoGroup.position.set(0, 1.24, 0);
    root.add(cargoGroup);
    return { root, gasbag, propellers, cargoGroup, _phase: 0 };
  }

  function animateGoldenAirship(ship, dt) {
    if (!ship) return;
    const d = dt || 0.016;
    ship._phase = (ship._phase || 0) + d * 2.1;
    if (ship.propellers) {
      for (const p of ship.propellers) p.rotation.z += d * 11.0;
    }
    ship.root.rotation.z = Math.sin(ship._phase * 0.8) * 0.035;
  }

  window.ChibiCharacters = {
    CRATE_W,
    CRATE_H,
    CRATE_D,
    makeToonMat,
    makePbrMat,
    addOutlinedMesh,
    createAlchemistHero,
    updateHeroTier,
    animateHero,
    createFairyWorker,
    animateFairy,
    createAnimalCustomer,
    animateCustomer,
    createResourceCrate,
    createProductionMachine,
    animateProductionMachine,
    createHarvesterTruck,
    animateHarvesterTruck,
    createRoyalTradeWagon,
    animateRoyalTradeWagon,
    createHotAirBalloon,
    animateHotAirBalloon,
    createArmoredTrain,
    animateArmoredTrain,
    createGoldenAirship,
    animateGoldenAirship,
    createCuteMonster,
    animateCuteMonster,
    createDefenseTurret,
    animateDefenseTurret,
    createVillageGate,
    updateVillageGateTier,
    animateVillageGate,
    createCategoryBuilding,
    updateAlchemyLabTier,
    animateCategoryBuilding,
  };
})();

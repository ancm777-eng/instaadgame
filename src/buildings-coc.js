// =============================================================================
// src/buildings-coc.js - Clash of Clans Diorama Stylized 3D Buildings
// Zero black toon outlines on buildings; relies on PBR bevels, rivets, pipes,
// stepped plinths, glass liquid tanks, rotating cogwheels & Contact AO.
// =============================================================================

(function () {
  "use strict";

  const _geoCache = new Map();
  const _matCache = new Map();

  function cachedGeo(key, builder) {
    if (_geoCache.has(key)) return _geoCache.get(key);
    const g = builder();
    _geoCache.set(key, g);
    return g;
  }

  function getCocMap(name, rx = 1, ry = 1) {
    if (typeof window !== "undefined" && window.Engine && typeof window.Engine.getCocTexture === "function") {
      return window.Engine.getCocTexture(name, rx, ry);
    }
    return null;
  }

  function applyRectAO(group, w = 3.2, d = 2.8, yOffset = 0.024) {
    if (typeof window !== "undefined" && window.Engine && typeof window.Engine.addContactAO === "function") {
      window.Engine.addContactAO(group, { w, d, yOffset });
    }
  }

  function addMesh(parent, geo, mat, opts = {}) {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = opts.castShadow !== false;
    m.receiveShadow = opts.receiveShadow !== false;
    if (opts.pos) m.position.set(opts.pos[0], opts.pos[1], opts.pos[2]);
    if (opts.rot) m.rotation.set(opts.rot[0], opts.rot[1], opts.rot[2]);
    if (opts.scale) m.scale.set(opts.scale[0], opts.scale[1], opts.scale[2]);
    parent.add(m);
    return m;
  }

  function getMat(kind) {
    if (_matCache.has(kind)) return _matCache.get(kind);
    let mat = null;

    if (kind === "stone") {
      const map = getCocMap("coc_stone_albedo", 1, 1);
      const bump = getCocMap("coc_stone_bump", 1, 1);
      mat = new THREE.MeshStandardMaterial({
        color: map ? 0xddd8ce : 0x8a847a,
        map: map || null,
        bumpMap: bump || null,
        bumpScale: 0.04,
        roughness: 0.84,
        metalness: 0.05,
      });
    } else if (kind === "darkStone") {
      const map = getCocMap("coc_stone_albedo", 1, 1);
      const bump = getCocMap("coc_stone_bump", 1, 1);
      mat = new THREE.MeshStandardMaterial({
        color: 0x575664,
        map: map || null,
        bumpMap: bump || null,
        bumpScale: 0.04,
        roughness: 0.80,
        metalness: 0.08,
      });
    } else if (kind === "slateBlue") {
      const map = getCocMap("coc_stone_albedo", 1, 1);
      const bump = getCocMap("coc_stone_bump", 1, 1);
      mat = new THREE.MeshStandardMaterial({
        color: 0x5b82b8,
        map: map || null,
        bumpMap: bump || null,
        bumpScale: 0.035,
        roughness: 0.72,
        metalness: 0.12,
      });
    } else if (kind === "wood") {
      const map = getCocMap("coc_wood_plank", 1, 1);
      const bump = getCocMap("coc_wood_bump", 1, 1);
      mat = new THREE.MeshStandardMaterial({
        color: map ? 0xffffff : 0xb6793b,
        map: map || null,
        bumpMap: bump || null,
        bumpScale: 0.035,
        roughness: 0.72,
        metalness: 0.04,
      });
    } else if (kind === "darkWood") {
      const map = getCocMap("coc_wood_plank", 1, 1);
      mat = new THREE.MeshStandardMaterial({
        color: 0x8b6b52,
        map: map || null,
        roughness: 0.78,
        metalness: 0.04,
      });
    } else if (kind === "iron") {
      const map = getCocMap("coc_forged_iron", 1, 1);
      mat = new THREE.MeshStandardMaterial({
        color: map ? 0xffffff : 0x525868,
        map: map || null,
        roughness: 0.42,
        metalness: 0.74,
      });
    } else if (kind === "blueSteel") {
      const map = getCocMap("coc_forged_iron", 1, 1);
      mat = new THREE.MeshStandardMaterial({
        color: 0x6b84b4,
        map: map || null,
        roughness: 0.36,
        metalness: 0.78,
      });
    } else if (kind === "gold") {
      const map = getCocMap("coc_brushed_gold", 1, 1);
      mat = new THREE.MeshStandardMaterial({
        color: map ? 0xffffff : 0xe5b952,
        map: map || null,
        roughness: 0.28,
        metalness: 0.86,
      });
    } else if (kind === "copper") {
      const map = getCocMap("coc_brushed_gold", 1, 1);
      mat = new THREE.MeshStandardMaterial({
        color: 0xd98a5b,
        map: map || null,
        roughness: 0.34,
        metalness: 0.82,
      });
    } else if (kind === "rope") {
      mat = new THREE.MeshStandardMaterial({
        color: 0xc9a36a,
        roughness: 0.90,
        metalness: 0.0,
      });
    } else if (kind === "glass") {
      mat = new THREE.MeshStandardMaterial({
        color: 0xe6f7ff,
        transparent: true,
        opacity: 0.34,
        roughness: 0.08,
        metalness: 0.15,
        depthWrite: false,
      });
    } else if (kind === "lava") {
      const map = getCocMap("coc_lava_magma", 1, 1);
      mat = new THREE.MeshStandardMaterial({
        color: 0xff8c1a,
        map: map || null,
        emissive: 0xff5500,
        emissiveMap: map || null,
        emissiveIntensity: 1.45,
        roughness: 0.42,
      });
    } else if (kind === "obsidian") {
      mat = new THREE.MeshStandardMaterial({
        color: 0x35254d,
        roughness: 0.72,
        metalness: 0.18,
      });
    } else if (kind === "hearthInner") {
      mat = new THREE.MeshStandardMaterial({
        color: 0x1e1620,
        roughness: 0.92,
      });
    }

    if (mat) _matCache.set(kind, mat);
    return mat;
  }

  // ---------------------------------------------------------------------------
  // 6 Reusable CoC Architectural Primitives
  // ---------------------------------------------------------------------------
  function buildSteppedPlinth(w, d, h = 0.28, accentMat = null) {
    const g = new THREE.Group();
    const matStone = getMat("stone");
    const matDark = getMat("darkStone");
    const matTrim = accentMat || getMat("gold");

    addMesh(g, cachedGeo(`pl_bot_${w}_${d}_${h}`, () => new THREE.BoxGeometry(w, h * 0.55, d)), matDark, {
      pos: [0, h * 0.275, 0],
    });
    addMesh(g, cachedGeo(`pl_top_${w}_${d}_${h}`, () => new THREE.BoxGeometry(w * 0.90, h * 0.50, d * 0.90)), matStone, {
      pos: [0, h * 0.75, 0],
    });
    const studGeo = cachedGeo("coc_corner_stud", () => new THREE.BoxGeometry(0.20, 0.22, 0.20));
    const hw = w * 0.45;
    const hd = d * 0.45;
    for (const [sx, sz] of [[-hw, -hd], [hw, -hd], [-hw, hd], [hw, hd]]) {
      addMesh(g, studGeo, matTrim, { pos: [sx, h * 0.56, sz] });
    }
    return g;
  }

  function buildCogwheel(outerR = 0.48, thickness = 0.14, teethCount = 8, mat = null) {
    const key = `cog_${outerR}_${thickness}_${teethCount}`;
    const geo = cachedGeo(key, () => {
      if (typeof THREE.Shape !== "function" || typeof THREE.ExtrudeGeometry !== "function") {
        return new THREE.CylinderGeometry(outerR, outerR, thickness, teethCount * 2);
      }
      const shape = new THREE.Shape();
      const innerR = outerR * 0.76;
      const steps = teethCount * 4;
      for (let i = 0; i <= steps; i++) {
        const a = (i / steps) * Math.PI * 2;
        const phase = i % 4;
        const r = phase === 1 || phase === 2 ? outerR : innerR;
        const x = Math.cos(a) * r;
        const y = Math.sin(a) * r;
        if (i === 0) shape.moveTo(x, y);
        else shape.lineTo(x, y);
      }
      shape.closePath();
      const g = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 1 });
      g.center();
      return g;
    });
    const cog = new THREE.Group();
    const wheel = addMesh(cog, geo, mat || getMat("iron"));
    const hub = addMesh(
      cog,
      cachedGeo(`cog_hub_${outerR}`, () => new THREE.CylinderGeometry(outerR * 0.30, outerR * 0.30, thickness + 0.08, 10)),
      getMat("gold"),
      { rot: [Math.PI * 0.5, 0, 0] }
    );
    cog.userData.wheel = wheel;
    cog.userData.hub = hub;
    return cog;
  }

  function buildGlassLiquidTank(r = 0.68, h = 1.15, liquidHex = 0xc084fc, emissiveHex = 0x9333ea) {
    const tank = new THREE.Group();
    const matGold = getMat("gold");
    const matGlass = getMat("glass");

    // Bottom & top gold collar rings
    addMesh(tank, cachedGeo(`tk_ring_${r}`, () => new THREE.CylinderGeometry(r + 0.08, r + 0.10, 0.14, 18)), matGold, {
      pos: [0, 0.07, 0],
    });
    addMesh(tank, cachedGeo(`tk_ring_top_${r}`, () => new THREE.CylinderGeometry(r + 0.06, r + 0.08, 0.14, 18)), matGold, {
      pos: [0, h - 0.07, 0],
    });

    // 4 Vertical gold reinforcement struts
    const strutGeo = cachedGeo(`tk_strut_${h}`, () => new THREE.CylinderGeometry(0.045, 0.045, h - 0.08, 6));
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + Math.PI / 4;
      addMesh(tank, strutGeo, matGold, { pos: [Math.cos(a) * (r + 0.03), h * 0.5, Math.sin(a) * (r + 0.03)] });
    }

    // Glowing liquid volume inside
    const liqMat = new THREE.MeshStandardMaterial({
      color: liquidHex,
      emissive: emissiveHex,
      emissiveIntensity: 1.15,
      roughness: 0.18,
      metalness: 0.08,
    });
    const liquid = addMesh(
      tank,
      cachedGeo(`tk_liq_${r}_${h}`, () => new THREE.CylinderGeometry(r * 0.86, r * 0.86, h * 0.66, 16)),
      liqMat,
      { pos: [0, h * 0.42, 0], castShadow: false }
    );

    // Outer transparent glass cylinder
    addMesh(
      tank,
      cachedGeo(`tk_glass_${r}_${h}`, () => new THREE.CylinderGeometry(r, r, h - 0.14, 18, 1, true)),
      matGlass,
      { pos: [0, h * 0.5, 0], castShadow: false, receiveShadow: false }
    );

    // 4 floating bubbles inside glass tank
    const bubbles = [];
    const bubGeo = cachedGeo("tk_bub", () => new THREE.SphereGeometry(0.08, 8, 8));
    for (let i = 0; i < 4; i++) {
      const b = addMesh(tank, bubGeo, liqMat, {
        pos: [Math.cos(i * 1.6) * r * 0.45, 0.25 + (i % 2) * 0.25, Math.sin(i * 1.6) * r * 0.45],
        castShadow: false,
      });
      b.userData.offset = i * 0.4;
      b.userData.minY = 0.22;
      b.userData.span = h * 0.58;
      bubbles.push(b);
    }

    return { group: tank, liquid, liquidMat: liqMat, bubbles };
  }

  function buildBentPipe(points, radius = 0.12, mat = null) {
    const g = new THREE.Group();
    const m = mat || getMat("iron");
    const vecs = points.map((p) => new THREE.Vector3(p[0], p[1], p[2]));
    const curve = new THREE.CatmullRomCurve3(vecs);
    const tubeGeo = new THREE.TubeGeometry(curve, 16, radius, 8, false);
    addMesh(g, tubeGeo, m);

    const flangeGeo = cachedGeo(`pipe_fl_${radius}`, () => new THREE.TorusGeometry(radius * 1.25, radius * 0.34, 6, 12));
    const matGold = getMat("gold");
    const startP = vecs[0];
    const endP = vecs[vecs.length - 1];
    addMesh(g, flangeGeo, matGold, { pos: [startP.x, startP.y, startP.z], rot: [Math.PI * 0.5, 0, 0] });
    addMesh(g, flangeGeo, matGold, { pos: [endP.x, endP.y, endP.z], rot: [Math.PI * 0.5, 0, 0] });
    return g;
  }

  function buildPlankRoof(w, d, pitchAngle = 0.42, matWood = null, matTrim = null) {
    const roof = new THREE.Group();
    const mw = matWood || getMat("wood");
    const mt = matTrim || getMat("iron");
    const plankCount = 5;
    const slopeLen = d * 0.56;
    const plankD = slopeLen / plankCount;
    const plankGeo = cachedGeo(`roof_pl_${w}_${plankD.toFixed(2)}`, () => new THREE.BoxGeometry(w, 0.08, plankD * 1.12));

    [-1, 1].forEach((side) => {
      const wing = new THREE.Group();
      wing.rotation.x = side * pitchAngle;
      for (let i = 0; i < plankCount; i++) {
        const dist = (i + 0.5) * plankD;
        addMesh(wing, plankGeo, mw, {
          pos: [0, 0.02 * (plankCount - i), side * dist],
        });
      }
      roof.add(wing);
    });

    // Iron/Gold ridge beam along roof peak
    addMesh(roof, cachedGeo(`roof_ridge_${w}`, () => new THREE.BoxGeometry(w + 0.14, 0.16, 0.22)), mt, {
      pos: [0, 0.12, 0],
    });
    return roof;
  }

  function buildRivetBand(radius, y, count = 8, mat = null) {
    const g = new THREE.Group();
    const m = mat || getMat("gold");
    const rGeo = cachedGeo("coc_rivet", () => new THREE.SphereGeometry(0.055, 6, 6));
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      addMesh(g, rGeo, m, { pos: [Math.cos(a) * radius, y, Math.sin(a) * radius], castShadow: false });
    }
    return g;
  }

  // ---------------------------------------------------------------------------
  // 1. Ore Market -> Screenshot #2 Builder's Workshop (장인 목공소)
  // ---------------------------------------------------------------------------
  function createOreMarketBuilding() {
    const root = new THREE.Group();
    applyRectAO(root, 3.6, 2.8);
    const visualRoot = new THREE.Group();
    root.add(visualRoot);

    const matStone = getMat("stone");
    const matDarkStone = getMat("darkStone");
    const matWood = getMat("wood");
    const matBlueSteel = getMat("blueSteel");
    const matGold = getMat("gold");
    const matIron = getMat("iron");
    const matGlow = new THREE.MeshStandardMaterial({
      color: 0xffaa33,
      emissive: 0xff6600,
      emissiveIntensity: 1.3,
      roughness: 0.4,
    });

    visualRoot.add(buildSteppedPlinth(3.0, 2.2, 0.30, matIron));

    // Main Stone & Forge Body
    addMesh(visualRoot, cachedGeo("om_body", () => new THREE.BoxGeometry(2.45, 1.15, 1.75)), matStone, {
      pos: [0, 0.86, -0.10],
    });
    // Dark recessed forge opening + warm orange glow inside
    addMesh(visualRoot, cachedGeo("om_arch", () => new THREE.BoxGeometry(1.15, 0.72, 0.24)), getMat("hearthInner"), {
      pos: [0, 0.68, 0.72],
    });
    addMesh(visualRoot, cachedGeo("om_ember", () => new THREE.BoxGeometry(0.88, 0.16, 0.28)), matGlow, {
      pos: [0, 0.38, 0.76],
      castShadow: false,
    });

    // Twin Rear Stone Chimneys
    [-0.55, 0.42].forEach((cx, idx) => {
      addMesh(visualRoot, cachedGeo("om_chim", () => new THREE.BoxGeometry(0.46, 0.85, 0.46)), matDarkStone, {
        pos: [cx, 2.02 + idx * 0.10, -0.58],
      });
      addMesh(visualRoot, cachedGeo("om_chim_lip", () => new THREE.BoxGeometry(0.56, 0.12, 0.56)), matStone, {
        pos: [cx, 2.46 + idx * 0.10, -0.58],
      });
    });

    // Slanted Overlapping Honey-Oak Plank Roof + Crossed Pickaxe & Hammer Sign
    const roof = buildPlankRoof(2.78, 2.15, 0.42, matWood, matIron);
    roof.position.set(0, 1.78, -0.05);
    visualRoot.add(roof);

    // Crossed Tools Plaque on front roof slope
    const plaque = new THREE.Group();
    plaque.position.set(0, 1.82, 0.42);
    plaque.rotation.x = 0.42;
    addMesh(plaque, cachedGeo("om_plaque", () => new THREE.BoxGeometry(1.15, 0.08, 0.72)), getMat("darkWood"), { pos: [0, 0, 0] });
    addMesh(plaque, cachedGeo("om_tool_h", () => new THREE.BoxGeometry(0.10, 0.08, 0.62)), matGold, { pos: [0, 0.07, 0], rot: [0, 0.55, 0] });
    addMesh(plaque, cachedGeo("om_tool_head", () => new THREE.BoxGeometry(0.38, 0.09, 0.16)), matBlueSteel, { pos: [-0.14, 0.08, -0.18], rot: [0, 0.55, 0] });
    addMesh(plaque, cachedGeo("om_pick_h", () => new THREE.BoxGeometry(0.10, 0.08, 0.60)), matWood, { pos: [0, 0.07, 0], rot: [0, -0.55, 0] });
    addMesh(plaque, cachedGeo("om_pick_b", () => new THREE.BoxGeometry(0.42, 0.08, 0.12)), matBlueSteel, { pos: [0.14, 0.08, -0.16], rot: [0, -0.55, 0] });
    visualRoot.add(plaque);

    // 3 Interlocking Blue-Steel Cogwheels on Left Wall (visible to 3/4 camera!)
    const cogs = [];
    const cogSpecs = [
      { pos: [-1.32, 0.72, 0.25], r: 0.36, teeth: 8, dir: 1 },
      { pos: [-1.32, 1.24, -0.02], r: 0.28, teeth: 7, dir: -1.25 },
      { pos: [-1.32, 0.84, -0.45], r: 0.32, teeth: 8, dir: 1.1 },
    ];
    for (const cs of cogSpecs) {
      const cog = buildCogwheel(cs.r, 0.12, cs.teeth, matBlueSteel);
      cog.position.set(cs.pos[0], cs.pos[1], cs.pos[2]);
      cog.rotation.y = Math.PI * 0.5;
      cog.userData.dir = cs.dir;
      visualRoot.add(cog);
      cogs.push(cog);
    }

    const stockAnchor = new THREE.Group();
    stockAnchor.position.set(0.35, 1.05, 0.85);
    root.add(stockAnchor);

    return { root, visualRoot, stockAnchor, cogs, activeGlow: matGlow, _phase: 0 };
  }

  // ---------------------------------------------------------------------------
  // 2. Gold Kiln -> Screenshot #2 Center Lava Forge (용암 용광로)
  // ---------------------------------------------------------------------------
  function createGoldKilnBuilding() {
    const root = new THREE.Group();
    applyRectAO(root, 3.3, 2.9);
    const visualRoot = new THREE.Group();
    root.add(visualRoot);

    const matStone = getMat("stone");
    const matDarkStone = getMat("darkStone");
    const matIron = getMat("iron");
    const matGold = getMat("gold");
    const matLava = getMat("lava").clone();

    // Cogwheel-Shaped Stone Plinth + Glowing Magma Pool Underneath
    const gearPlinth = buildCogwheel(1.36, 0.28, 10, matDarkStone);
    gearPlinth.rotation.x = Math.PI * 0.5;
    gearPlinth.position.set(0, 0.16, -0.05);
    visualRoot.add(gearPlinth);

    addMesh(visualRoot, cachedGeo("gk_lava_pool", () => new THREE.CylinderGeometry(1.12, 1.16, 0.18, 16)), matLava, {
      pos: [0, 0.24, -0.05],
      castShadow: false,
    });

    // Octagonal Sloping Forged-Iron Furnace Body + Rivet Band
    addMesh(visualRoot, cachedGeo("gk_furnace", () => new THREE.CylinderGeometry(0.64, 1.04, 1.42, 8)), matIron, {
      pos: [0, 1.02, -0.05],
    });
    addMesh(visualRoot, cachedGeo("gk_collar", () => new THREE.TorusGeometry(0.66, 0.09, 8, 16)), matStone, {
      pos: [0, 1.72, -0.05],
      rot: [Math.PI * 0.5, 0, 0],
    });
    visualRoot.add(buildRivetBand(0.92, 0.62, 8, matGold));

    // Molten Gold-Lava Crater Core at Top
    addMesh(visualRoot, cachedGeo("gk_crater", () => new THREE.CylinderGeometry(0.50, 0.42, 0.12, 12)), matLava, {
      pos: [0, 1.74, -0.05],
      castShadow: false,
    });

    // Side Blast-Furnace Pipe + Rotating Side Gear
    const pipe = buildBentPipe([[-0.76, 1.15, -0.05], [-1.25, 0.95, 0.15], [-1.18, 0.26, 0.35]], 0.13, matIron);
    visualRoot.add(pipe);

    const sideGear = buildCogwheel(0.42, 0.12, 8, matGold);
    sideGear.position.set(-0.98, 0.85, 0.52);
    sideGear.rotation.y = Math.PI * 0.28;
    sideGear.userData.dir = 1.2;
    visualRoot.add(sideGear);

    // Rising Ember Sparks
    const embers = [];
    const emberGeo = cachedGeo("gk_ember", () => new THREE.OctahedronGeometry(0.09, 0));
    for (let i = 0; i < 4; i++) {
      const e = addMesh(visualRoot, emberGeo, matLava, {
        pos: [Math.cos(i * 1.6) * 0.24, 1.82 + i * 0.18, -0.05 + Math.sin(i * 1.6) * 0.24],
        castShadow: false,
      });
      e.userData.offset = i * 0.35;
      e.userData.minY = 1.76;
      e.userData.span = 0.85;
      embers.push(e);
    }

    return { root, visualRoot, cogs: [sideGear], bubbles: embers, activeGlow: matLava, _beltPhase: 0 };
  }

  // ---------------------------------------------------------------------------
  // 3. Star Crystal Workshop -> Screenshot #2 Bottom-Right Elixir Collector
  // ---------------------------------------------------------------------------
  function createStarWorkshopBuilding() {
    const root = new THREE.Group();
    applyRectAO(root, 3.2, 2.8);
    const visualRoot = new THREE.Group();
    root.add(visualRoot);

    const matWood = getMat("wood");
    const matGold = getMat("gold");
    const matIron = getMat("iron");
    const matCopper = getMat("copper");

    // Octagonal Wood & Gold Stepped Base
    addMesh(visualRoot, cachedGeo("sw_base_out", () => new THREE.CylinderGeometry(1.18, 1.32, 0.26, 8)), getMat("darkWood"), {
      pos: [0, 0.13, 0],
    });
    addMesh(visualRoot, cachedGeo("sw_base_in", () => new THREE.CylinderGeometry(0.96, 1.06, 0.18, 8)), matWood, {
      pos: [0, 0.34, 0],
    });

    // Central Transparent Glass Tank with Swirling Violet-Cyan Starlight Liquid
    const tank = buildGlassLiquidTank(0.68, 1.22, 0x9d4edd, 0x7c3aed);
    tank.group.position.set(0.10, 0.42, -0.08);
    visualRoot.add(tank.group);

    // Golden Top Valve Cap + Small Copper Exhaust Chimney
    addMesh(visualRoot, cachedGeo("sw_cap", () => new THREE.CylinderGeometry(0.32, 0.48, 0.24, 10)), matGold, {
      pos: [0.10, 1.72, -0.08],
    });
    addMesh(visualRoot, cachedGeo("sw_chim", () => new THREE.CylinderGeometry(0.11, 0.13, 0.56, 8)), matCopper, {
      pos: [0.58, 1.88, -0.32],
    });

    // Large Curved Steel Pump Pipe Sweeping Left to Ground
    const pumpPipe = buildBentPipe(
      [[0.10, 1.84, -0.08], [-0.45, 2.28, 0.0], [-1.05, 1.68, 0.12], [-1.15, 0.25, 0.28]],
      0.11,
      matIron
    );
    visualRoot.add(pumpPipe);

    const pumpGear = buildCogwheel(0.32, 0.10, 8, matGold);
    pumpGear.position.set(-0.96, 0.62, 0.52);
    pumpGear.rotation.y = Math.PI * 0.4;
    pumpGear.userData.dir = -1.3;
    visualRoot.add(pumpGear);

    return {
      root,
      visualRoot,
      cogs: [pumpGear],
      bubbles: tank.bubbles,
      liquid: tank.liquid,
      activeGlow: tank.liquidMat,
      _beltPhase: 0,
    };
  }

  // ---------------------------------------------------------------------------
  // 4. Star Gold Mixer -> Screenshot #1 Left Dark Elixir Refinery (금별 믹서기)
  // ---------------------------------------------------------------------------
  function createStarGoldMixerBuilding() {
    const root = new THREE.Group();
    applyRectAO(root, 3.4, 3.0);
    const visualRoot = new THREE.Group();
    root.add(visualRoot);

    const matStone = getMat("darkStone");
    const matIron = getMat("iron");
    const matGold = getMat("gold");
    const matGoldLiq = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xd97706,
      emissiveIntensity: 0.95,
      roughness: 0.2,
    });
    const matCyanLiq = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 1.05,
      roughness: 0.2,
    });
    const matCrimsonCore = new THREE.MeshStandardMaterial({
      color: 0xf43f5e,
      emissive: 0xe11d48,
      emissiveIntensity: 1.45,
      roughness: 0.15,
      metalness: 0.25,
    });

    // Heavy Dark-Slate Plinth
    visualRoot.add(buildSteppedPlinth(2.9, 2.4, 0.34, matGold));

    // Brushed Gold Armored Reactor Drum + Dark Iron Bands
    addMesh(visualRoot, cachedGeo("mx_drum", () => new THREE.CylinderGeometry(0.84, 0.94, 1.32, 12)), matGold, {
      pos: [0, 1.00, -0.10],
    });
    addMesh(visualRoot, cachedGeo("mx_mid_band", () => new THREE.CylinderGeometry(0.92, 0.92, 0.22, 12)), matIron, {
      pos: [0, 1.02, -0.10],
    });
    addMesh(visualRoot, cachedGeo("mx_dome", () => new THREE.SphereGeometry(0.82, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5)), matStone, {
      pos: [0, 1.64, -0.10],
    });

    // Dual Sight-Windows (Left Gold / Right Starlight Cyan)
    addMesh(visualRoot, cachedGeo("mx_win", () => new THREE.CylinderGeometry(0.24, 0.24, 0.62, 10)), matGoldLiq, {
      pos: [-0.62, 1.02, 0.52],
      castShadow: false,
    });
    addMesh(visualRoot, cachedGeo("mx_win", () => new THREE.CylinderGeometry(0.24, 0.24, 0.62, 10)), matCyanLiq, {
      pos: [0.62, 1.02, 0.52],
      castShadow: false,
    });

    // Heavy Arching Steel Steam Pipe Over Top
    const archPipe = buildBentPipe(
      [[-0.78, 1.38, -0.10], [-0.52, 2.42, -0.18], [0.42, 2.38, -0.18], [0.84, 1.35, -0.10]],
      0.16,
      matIron
    );
    visualRoot.add(archPipe);

    // Front Crimson Philosopher's Stone Core Rotor
    const turbineMesh = new THREE.Group();
    turbineMesh.position.set(0, 1.02, 0.88);
    addMesh(turbineMesh, cachedGeo("mx_ring", () => new THREE.TorusGeometry(0.36, 0.07, 8, 18)), matGold, {
      castShadow: false,
    });
    addMesh(turbineMesh, cachedGeo("mx_core", () => new THREE.OctahedronGeometry(0.24, 0)), matCrimsonCore, {
      castShadow: false,
    });
    visualRoot.add(turbineMesh);

    // Twin Rotating Side Gears
    const g1 = buildCogwheel(0.38, 0.12, 8, matIron);
    g1.position.set(-1.02, 0.78, 0.24);
    g1.rotation.y = Math.PI * 0.5;
    g1.userData.dir = 1.1;
    const g2 = buildCogwheel(0.38, 0.12, 8, matIron);
    g2.position.set(1.02, 0.78, 0.24);
    g2.rotation.y = Math.PI * 0.5;
    g2.userData.dir = -1.1;
    visualRoot.add(g1, g2);

    return {
      root,
      visualRoot,
      turbineMesh,
      cogs: [g1, g2],
      activeGlow: matCrimsonCore,
      _beltPhase: 0,
    };
  }

  // ---------------------------------------------------------------------------
  // 5. Energy Lab -> Screenshot #1 Right Wizard Tower + Elixir Dome (연구실)
  // ---------------------------------------------------------------------------
  function createEnergyLabBuilding() {
    const root = new THREE.Group();
    applyRectAO(root, 3.6, 3.2);

    const matObsidian = getMat("obsidian");
    const matSlateBlue = getMat("slateBlue");
    const matGold = getMat("gold");
    const matGlass = getMat("glass");

    // Obsidian Crystal Base Rock
    addMesh(root, cachedGeo("elab_rock", () => new THREE.CylinderGeometry(1.48, 1.72, 0.44, 7)), matObsidian, {
      pos: [0, 0.22, 0],
    });
    // Hexagonal Blue-Slate Rune Tower + Golden Pillar Trim
    addMesh(root, cachedGeo("elab_shaft", () => new THREE.CylinderGeometry(1.02, 1.24, 1.18, 6)), matSlateBlue, {
      pos: [0, 0.98, 0],
    });
    const cornerGeo = cachedGeo("elab_pillar", () => new THREE.BoxGeometry(0.18, 1.26, 0.18));
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      addMesh(root, cornerGeo, matGold, { pos: [Math.cos(a) * 1.12, 0.98, Math.sin(a) * 1.12], rot: [0, -a, 0] });
    }
    addMesh(root, cachedGeo("elab_crown_lip", () => new THREE.CylinderGeometry(1.18, 1.06, 0.22, 6)), matGold, {
      pos: [0, 1.66, 0],
    });

    // Blueprint dim orb (Lv.0)
    const blueprintOrb = addMesh(
      root,
      cachedGeo("elab_bp", () => new THREE.OctahedronGeometry(0.32, 0)),
      new THREE.MeshStandardMaterial({ color: 0xc4b5fd, transparent: true, opacity: 0.55 }),
      { pos: [0, 2.15, 0], castShadow: false }
    );

    // Glass Dome housing the Dimensional Core
    addMesh(root, cachedGeo("elab_dome", () => new THREE.SphereGeometry(0.86, 16, 12)), matGlass, {
      pos: [0, 2.25, 0],
      castShadow: false,
      receiveShadow: false,
    });

    // Tier 1, 2, 3 Evolutionary Groups
    const matPurple = new THREE.MeshStandardMaterial({ color: 0xa855f7, emissive: 0x9333ea, emissiveIntensity: 1.25 });
    const matCyan = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 1.30 });
    const matAstral = new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xd97706, emissiveIntensity: 1.35 });

    const tier1Group = new THREE.Group();
    tier1Group.visible = false;
    addMesh(tier1Group, cachedGeo("elab_t1_r", () => new THREE.TorusGeometry(0.96, 0.07, 8, 22)), matGold, {
      pos: [0, 2.25, 0],
      rot: [Math.PI * 0.42, 0.2, 0],
      castShadow: false,
    });
    root.add(tier1Group);

    const tier2Group = new THREE.Group();
    tier2Group.visible = false;
    [-1.16, 1.16].forEach((sx) => {
      addMesh(tier2Group, cachedGeo("elab_t2_sp", () => new THREE.CylinderGeometry(0.14, 0.22, 1.05, 6)), matSlateBlue, {
        pos: [sx, 1.15, -0.25],
      });
      addMesh(tier2Group, cachedGeo("elab_t2_gem", () => new THREE.OctahedronGeometry(0.22, 0)), matCyan, {
        pos: [sx, 1.82, -0.25],
        castShadow: false,
      });
    });
    root.add(tier2Group);

    const tier3Group = new THREE.Group();
    tier3Group.visible = false;
    addMesh(tier3Group, cachedGeo("elab_t3_astrolabe", () => new THREE.TorusGeometry(1.16, 0.08, 8, 24)), matAstral, {
      pos: [0, 2.25, 0],
      rot: [-Math.PI * 0.38, 0.4, 0],
      castShadow: false,
    });
    root.add(tier3Group);

    const accentRotor = new THREE.Group();
    accentRotor.position.set(0, 2.25, 0);
    const rotorCrystal = addMesh(accentRotor, cachedGeo("elab_core", () => new THREE.OctahedronGeometry(0.42, 0)), matPurple, {
      scale: [0.88, 1.35, 0.88],
      castShadow: false,
    });
    root.add(accentRotor);

    return {
      root,
      accentRotor,
      kind: "alchemy_lab",
      blueprintOrb,
      tier1Group,
      tier2Group,
      tier3Group,
      rotorCrystal,
      labTier: 0,
      _phase: 0,
    };
  }

  // ---------------------------------------------------------------------------
  // 6. Fairy Shrine -> Screenshot #2 Bottom-Left Tesla Timber Tower (요정 소환소)
  // ---------------------------------------------------------------------------
  function createFairyShrineBuilding() {
    const root = new THREE.Group();
    applyRectAO(root, 3.2, 3.0);

    const matStone = getMat("stone");
    const matWood = getMat("wood");
    const matRope = getMat("rope");
    const matGold = getMat("gold");
    const matPrism = new THREE.MeshStandardMaterial({
      color: 0x7dd3fc,
      emissive: 0x38bdf8,
      emissiveIntensity: 1.35,
      roughness: 0.15,
    });

    root.add(buildSteppedPlinth(2.5, 2.5, 0.28, matStone));

    // Twin Golden Wire Coils inside base
    const coilGeo = cachedGeo("fs_coil", () => new THREE.CylinderGeometry(0.28, 0.28, 0.56, 12));
    [-0.45, 0.45].forEach((cx) => {
      addMesh(root, coilGeo, matGold, { pos: [cx, 0.56, 0.05] });
      addMesh(root, cachedGeo("fs_coil_cap", () => new THREE.BoxGeometry(0.64, 0.10, 0.64)), getMat("darkStone"), {
        pos: [cx, 0.88, 0.05],
      });
    });

    // 4 Sloped Timber A-Frame Posts + Rope Lashings
    const postGeo = cachedGeo("fs_post", () => new THREE.CylinderGeometry(0.11, 0.15, 2.05, 6));
    const ropeGeo = cachedGeo("fs_rope", () => new THREE.TorusGeometry(0.16, 0.04, 5, 10));
    [[-0.82, -0.82], [0.82, -0.82], [-0.82, 0.82], [0.82, 0.82]].forEach(([px, pz]) => {
      const tx = -px * 0.24;
      const tz = -pz * 0.24;
      addMesh(root, postGeo, matWood, {
        pos: [px * 0.68, 1.18, pz * 0.68],
        rot: [tz * 0.42, 0, -tx * 0.42],
      });
      addMesh(root, ropeGeo, matRope, {
        pos: [px * 0.86, 0.48, pz * 0.86],
        rot: [Math.PI * 0.5, 0, 0],
      });
    });

    // Upper Timber Collar + Golden Spire
    addMesh(root, cachedGeo("fs_collar", () => new THREE.BoxGeometry(1.08, 0.18, 1.08)), matWood, {
      pos: [0, 1.98, 0],
    });
    addMesh(root, cachedGeo("fs_spire", () => new THREE.ConeGeometry(0.26, 0.62, 8)), matGold, {
      pos: [0, 2.38, 0],
    });

    // Floating Rotating Pastel Fairy Crystal Prism at Spire Tip
    const accentRotor = new THREE.Group();
    accentRotor.position.set(0, 2.86, 0);
    addMesh(accentRotor, cachedGeo("fs_prism", () => new THREE.OctahedronGeometry(0.28, 0)), matPrism, {
      scale: [0.85, 1.35, 0.85],
      castShadow: false,
    });
    root.add(accentRotor);

    return { root, accentRotor, kind: "automation_guild", _phase: 0 };
  }

  // ---------------------------------------------------------------------------
  // Unified Animation Helper for All CoC Diorama Buildings
  // ---------------------------------------------------------------------------
  function animateProductionMachine(machine, processing, dt) {
    if (!machine) return;
    const step = dt || 0.016;
    const speed = processing ? 2.2 : 0.45;
    machine._beltPhase = (machine._beltPhase || 0) + step * speed;

    if (machine.cogs && machine.cogs.length) {
      for (const c of machine.cogs) {
        const dir = (c.userData && c.userData.dir) || 1;
        c.rotation.z += step * speed * 1.4 * dir;
      }
    }
    if (machine.turbineMesh) {
      machine.turbineMesh.rotation.z -= step * (processing ? 4.2 : 0.85);
    }
    if (machine.liquid) {
      machine.liquid.scale.y = (processing ? 0.92 : 0.72) + Math.sin(machine._beltPhase * 3.0) * 0.06;
    }
    if (machine.bubbles && machine.bubbles.length) {
      for (const b of machine.bubbles) {
        const minY = (b.userData && b.userData.minY) || 0.25;
        const span = (b.userData && b.userData.span) || 0.70;
        const loop = (machine._beltPhase * 1.2 + (b.userData.offset || 0)) % 1.0;
        b.position.y = minY + loop * span;
        const sc = Math.sin(loop * Math.PI) * (processing ? 1.2 : 0.65);
        b.scale.set(sc, sc, sc);
      }
    }
    if (machine.activeGlow && machine.activeGlow.emissiveIntensity !== undefined) {
      machine.activeGlow.emissiveIntensity = processing
        ? 1.25 + Math.sin(machine._beltPhase * 5.0) * 0.25
        : 0.75 + Math.sin(machine._beltPhase * 2.0) * 0.12;
    }
  }

  function createProductionMachine(kind = "cauldron") {
    if (kind === "cutter" || kind === "gold_kiln") return createGoldKilnBuilding();
    if (kind === "distillery" || kind === "star_gold_mixer") return createStarGoldMixerBuilding();
    return createStarWorkshopBuilding();
  }

  function createCategoryBuilding(kind = "alchemy_lab") {
    if (kind === "alchemy_lab") return createEnergyLabBuilding();
    if (kind === "automation_guild" || kind === "guild") return createFairyShrineBuilding();
    return null;
  }

  window.CocBuildings = {
    createOreMarketBuilding,
    createGoldKilnBuilding,
    createStarWorkshopBuilding,
    createStarGoldMixerBuilding,
    createEnergyLabBuilding,
    createFairyShrineBuilding,
    createProductionMachine,
    createCategoryBuilding,
    animateProductionMachine,
    getMat,
  };
})();

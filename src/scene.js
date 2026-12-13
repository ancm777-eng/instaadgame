// =============================================================================
// src/scene.js - Three.js r128 Quarter-View 2.5D/3D Fairy Alchemy Village
// =============================================================================
(function (root) {
  "use strict";

  const CONFIG = root.AlchemyConfig;
  const SPRITES = root.AlchemySprites;

  function createSceneManager(containerEl) {
    const CAM_FOV = 38;
    const CAM_OFFSET = new THREE.Vector3(0, 17.5, 16.5);
    const lookTarget = new THREE.Vector3(0, 0.8, 0);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: "high-performance",
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(
      containerEl.clientWidth || window.innerWidth,
      containerEl.clientHeight || window.innerHeight
    );
    if (THREE.SRGBColorSpace) {
      renderer.outputColorSpace = THREE.SRGBColorSpace;
    } else if (THREE.sRGBEncoding) {
      renderer.outputEncoding = THREE.sRGBEncoding;
    }
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    containerEl.innerHTML = "";
    containerEl.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xd7f0ff);
    scene.fog = new THREE.Fog(0xd7f0ff, 34, 62);

    const aspect =
      (containerEl.clientWidth || window.innerWidth) /
      Math.max(1, containerEl.clientHeight || window.innerHeight);
    const camera = new THREE.PerspectiveCamera(CAM_FOV, aspect, 0.5, 120);
    camera.position.copy(CAM_OFFSET);
    camera.lookAt(lookTarget);

    // Warm sunlit village lighting
    const hemiLight = new THREE.HemisphereLight(0xfffbeb, 0x86efac, 0.85);
    scene.add(hemiLight);

    const ambientLight = new THREE.AmbientLight(0xfff7ed, 0.45);
    scene.add(ambientLight);

    const dirLight = new THREE.DirectionalLight(0xfff4d6, 0.95);
    dirLight.position.set(12, 22, 14);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.set(1024, 1024);
    dirLight.shadow.camera.near = 2;
    dirLight.shadow.camera.far = 55;
    dirLight.shadow.camera.left = -20;
    dirLight.shadow.camera.right = 20;
    dirLight.shadow.camera.top = 18;
    dirLight.shadow.camera.bottom = -18;
    scene.add(dirLight);

    const envGroup = new THREE.Group();
    const worldGroup = new THREE.Group();
    const fxGroup = new THREE.Group();
    scene.add(envGroup);
    scene.add(worldGroup);
    scene.add(fxGroup);

    const billboards = [];

    function registerBillboard(bb) {
      billboards.push(bb);
      return bb;
    }

    // -------------------------------------------------------------------------
    // Build Static Fairy Alchemy Village Environment
    // -------------------------------------------------------------------------
    function buildEnvironment() {
      // Base lush meadow ground
      const grassTex = SPRITES.getCocTexture("coc_grass", 11, 9);
      const groundMat = new THREE.MeshLambertMaterial({ map: grassTex });
      const ground = new THREE.Mesh(new THREE.PlaneGeometry(46, 38), groundMat);
      ground.rotation.x = -Math.PI / 2;
      ground.receiveShadow = true;
      envGroup.add(ground);

      // West hunting meadow patch
      const checkerTex = SPRITES.getCocTexture("coc_grass_checker", 3, 3);
      const huntPatch = new THREE.Mesh(
        new THREE.PlaneGeometry(9.6, 11.5),
        new THREE.MeshLambertMaterial({ map: checkerTex })
      );
      huntPatch.rotation.x = -Math.PI / 2;
      huntPatch.position.set(-9.2, 0.008, 0.6);
      huntPatch.receiveShadow = true;
      envGroup.add(huntPatch);

      // Central Cobblestone Village Plaza
      const cobbleTex = SPRITES.getCocTexture("coc_cobble", 6, 4);
      const plaza = new THREE.Mesh(
        new THREE.PlaneGeometry(18.5, 14.5),
        new THREE.MeshLambertMaterial({ map: cobbleTex })
      );
      plaza.rotation.x = -Math.PI / 2;
      plaza.position.set(2.4, 0.012, -0.2);
      plaza.receiveShadow = true;
      envGroup.add(plaza);

      // Customer stone lane on the East
      const eastLaneTex = SPRITES.getCocTexture("coc_cobble", 2, 3);
      const eastLane = new THREE.Mesh(
        new THREE.PlaneGeometry(5.2, 9.6),
        new THREE.MeshLambertMaterial({ map: eastLaneTex })
      );
      eastLane.rotation.x = -Math.PI / 2;
      eastLane.position.set(10.6, 0.014, -3.5);
      envGroup.add(eastLane);

      // Cozy oak wood deck under Cauldrons & Sales Stall
      const woodTex = SPRITES.getCocTexture("coc_wood_plank", 3, 4);
      const workshopDeck = new THREE.Mesh(
        new THREE.PlaneGeometry(7.2, 10.2),
        new THREE.MeshLambertMaterial({ map: woodTex })
      );
      workshopDeck.rotation.x = -Math.PI / 2;
      workshopDeck.position.set(-0.4, 0.018, 0.1);
      envGroup.add(workshopDeck);

      const stallDeckTex = SPRITES.getCocTexture("coc_wood_plank", 2, 2);
      const stallDeck = new THREE.Mesh(
        new THREE.PlaneGeometry(4.6, 6.2),
        new THREE.MeshLambertMaterial({ map: stallDeckTex })
      );
      stallDeck.rotation.x = -Math.PI / 2;
      stallDeck.position.set(6.9, 0.018, 0.8);
      envGroup.add(stallDeck);

      // Decorative village props & trees around perimeter
      const props = [
        { id: "arch_gate", x: 11.4, z: -8.3, scale: 3.9 },
        { id: "harvester_cart", x: -4.2, z: 7.4, scale: 2.3 },
        { id: "fairy_tree_1", x: -12.6, z: -8.4, scale: 3.7 },
        { id: "fairy_tree_2", x: -13.0, z: 6.4, scale: 3.7 },
        { id: "fairy_tree_3", x: 13.0, z: 6.6, scale: 3.7 },
        { id: "fairy_tree_1", x: 6.8, z: -9.4, scale: 3.4 },
        { id: "fairy_tree_2", x: 0.4, z: -9.8, scale: 3.5 },
        { id: "fairy_tree_3", x: -6.8, z: -9.5, scale: 3.5 },
        { id: "fairy_tree_1", x: 13.2, z: 1.4, scale: 3.3 },
        { id: "crystal_node", x: -12.4, z: -3.2, scale: 2.1 },
        { id: "berry_node", x: -12.2, z: 2.4, scale: 2.0 },
        { id: "glow_mushroom_1", x: -6.2, z: -5.4, scale: 1.25 },
        { id: "glow_mushroom_2", x: -5.6, z: 6.6, scale: 1.25 },
        { id: "glow_mushroom_1", x: -11.8, z: -6.0, scale: 1.15 },
      ];

      // Perimeter wooden fences
      for (let fx = -10.5; fx <= 7.5; fx += 3.0) {
        props.push({ id: "fence_segment", x: fx, z: -10.4, scale: 2.1 });
        props.push({ id: "fence_segment", x: fx, z: 10.2, scale: 2.1 });
      }
      for (let fz = -7.5; fz <= 8.5; fz += 3.2) {
        props.push({ id: "fence_segment", x: -13.6, z: fz, scale: 2.0 });
      }

      for (let i = 0; i < props.length; i++) {
        const p = props[i];
        const holder = new THREE.Group();
        holder.position.set(p.x, 0, p.z);
        holder.add(SPRITES.createContactShadow(p.scale * 0.34, 0.55));
        const bb = SPRITES.createBillboard(p.id, { scale: p.scale });
        registerBillboard(bb);
        holder.add(bb.group);
        envGroup.add(holder);
      }

      // Floor interaction rings for Stations & Cash Zone
      const c1 = CONFIG.CAULDRONS[0];
      const rIn1 = SPRITES.createZoneRing("젤리 투입", "#38bdf8", c1.zoneRadius * 0.86);
      rIn1.position.set(c1.inputPos.x, 0.032, c1.inputPos.z);
      envGroup.add(rIn1);

      const rOut1 = SPRITES.createZoneRing("포션 수령", "#c084fc", c1.zoneRadius * 0.86);
      rOut1.position.set(c1.outputPos.x, 0.032, c1.outputPos.z);
      envGroup.add(rOut1);

      const stallRing = SPRITES.createZoneRing("포션 진열", "#fb7185", CONFIG.STALL.depositRadius * 0.86);
      stallRing.position.set(CONFIG.STALL.depositPos.x, 0.032, CONFIG.STALL.depositPos.z);
      envGroup.add(stallRing);

      const cashRing = SPRITES.createZoneRing("보석 수금", "#facc15", CONFIG.CASH_ZONE.pickupRadius * 0.82);
      cashRing.position.set(CONFIG.CASH_ZONE.pickupPos.x, 0.032, CONFIG.CASH_ZONE.pickupPos.z);
      envGroup.add(cashRing);
    }

    buildEnvironment();

    // -------------------------------------------------------------------------
    // Dynamic Entity Containers & Visual Helpers
    // -------------------------------------------------------------------------

    // 1) Player & Back Stack (with inertia trail)
    const playerHolder = new THREE.Group();
    const playerShadow = SPRITES.createContactShadow(0.72, 0.7);
    playerHolder.add(playerShadow);

    const playerBB = SPRITES.createBillboard("wizard_idle", { scale: 2.05 });
    registerBillboard(playerBB);
    playerHolder.add(playerBB.group);

    const maxBadgeMesh = SPRITES.createMaxBadge();
    maxBadgeMesh.position.set(0, 2.38, 0.08);
    maxBadgeMesh.visible = false;
    playerHolder.add(maxBadgeMesh);

    const slashRingMat = new THREE.MeshBasicMaterial({
      map: SPRITES.getSpriteTexture("slash_arc"),
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const slashMesh = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 2.4), slashRingMat);
    slashMesh.position.set(0.7, 1.0, 0.25);
    slashMesh.renderOrder = 22;
    playerHolder.add(slashMesh);

    // Orbiting objective guide arrow at player feet
    const guideHolder = new THREE.Group();
    const guideArrowBB = SPRITES.createBillboard("guide_arrow", {
      scale: 0.85,
      anchorY: 0.5,
      depthWrite: false,
    });
    guideArrowBB.mesh.renderOrder = 15;
    registerBillboard(guideArrowBB);
    guideHolder.add(guideArrowBB.group);
    worldGroup.add(guideHolder);

    worldGroup.add(playerHolder);

    const MAX_PLAYER_STACK = CONFIG.PLAYER.upgradedCapacity;
    const playerStackPool = [];
    const stackTrail = [];
    for (let i = 0; i < MAX_PLAYER_STACK; i++) {
      const itemBB = SPRITES.createBillboard("brick_jelly", {
        scale: 0.62,
        anchorY: 0.5,
      });
      itemBB.mesh.renderOrder = 12 + i;
      itemBB.group.visible = false;
      registerBillboard(itemBB);
      worldGroup.add(itemBB.group);
      playerStackPool.push(itemBB);
      stackTrail.push({ x: CONFIG.PLAYER.spawn.x, z: CONFIG.PLAYER.spawn.z });
    }

    // 2) Slimes (3 spawns)
    const slimeVisuals = CONFIG.SLIMES.map((cfg) => {
      const holder = new THREE.Group();
      holder.position.set(cfg.x, 0, cfg.z);
      holder.add(SPRITES.createContactShadow(cfg.worldScale * 0.44, 0.65));
      const bb = SPRITES.createBillboard(cfg.spriteId, { scale: cfg.worldScale });
      registerBillboard(bb);
      holder.add(bb.group);

      const hpBar = SPRITES.createCanvasBar(cfg.kind === "king" ? 1.8 : 1.35, 0.24);
      hpBar.mesh.position.set(0, cfg.worldScale * 0.92 + 0.15, 0.08);
      holder.add(hpBar.mesh);

      worldGroup.add(holder);
      return { id: cfg.id, holder, bb, hpBar };
    });

    // 3) Ground Drops Pool
    const groundItemVisuals = new Map();

    // 4) Cauldrons (2 stations) + Input/Output Pile Visuals
    const cauldronVisuals = CONFIG.CAULDRONS.map((cfg, idx) => {
      const holder = new THREE.Group();
      holder.position.set(cfg.pos.x, 0, cfg.pos.z);
      holder.add(SPRITES.createContactShadow(1.45, 0.68));

      const bb = SPRITES.createBillboard("cauldron_station", { scale: 3.1 });
      registerBillboard(bb);
      holder.add(bb.group);

      const vfxTex = SPRITES.getVfxTexture(idx === 0 ? "elem_circle" : "arcane_circle");
      const magicRing = new THREE.Mesh(
        new THREE.PlaneGeometry(3.4, 3.4),
        new THREE.MeshBasicMaterial({
          map: vfxTex,
          transparent: true,
          opacity: 0.85,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      );
      magicRing.rotation.x = -Math.PI / 2;
      magicRing.position.y = 0.04;
      magicRing.visible = false;
      holder.add(magicRing);

      const bar = SPRITES.createCanvasBar(1.85, 0.28);
      bar.mesh.position.set(0, 2.9, 0.1);
      bar.mesh.visible = false;
      holder.add(bar.mesh);

      worldGroup.add(holder);

      // Cauldron 2 zone floor rings (shown once unlocked)
      let extraRings = null;
      if (idx === 1) {
        const rIn2 = SPRITES.createZoneRing("젤리 투입", "#38bdf8", cfg.zoneRadius * 0.86);
        rIn2.position.set(cfg.inputPos.x, 0.032, cfg.inputPos.z);
        rIn2.visible = false;
        envGroup.add(rIn2);

        const rOut2 = SPRITES.createZoneRing("포션 수령", "#c084fc", cfg.zoneRadius * 0.86);
        rOut2.position.set(cfg.outputPos.x, 0.032, cfg.outputPos.z);
        rOut2.visible = false;
        envGroup.add(rOut2);
        extraRings = [rIn2, rOut2];
      }

      // Input pile slots (raw jelly)
      const inPile = [];
      for (let k = 0; k < cfg.maxInput; k++) {
        const b = SPRITES.createBillboard("brick_jelly", { scale: 0.54, anchorY: 0.5 });
        b.group.position.set(
          cfg.inputPos.x + ((k % 2) - 0.5) * 0.36,
          0.22 + Math.floor(k / 2) * 0.22,
          cfg.inputPos.z + ((k % 2) * 0.14)
        );
        b.group.visible = false;
        b.mesh.renderOrder = 8 + k;
        registerBillboard(b);
        worldGroup.add(b.group);
        inPile.push(b);
      }

      // Output pile slots (cooked potion)
      const outPile = [];
      for (let k = 0; k < cfg.maxOutput; k++) {
        const b = SPRITES.createBillboard("brick_potion", { scale: 0.58, anchorY: 0.5 });
        b.group.position.set(
          cfg.outputPos.x + ((k % 2) - 0.5) * 0.38,
          0.24 + Math.floor(k / 2) * 0.24,
          cfg.outputPos.z + ((k % 2) * 0.14)
        );
        b.group.visible = false;
        b.mesh.renderOrder = 8 + k;
        registerBillboard(b);
        worldGroup.add(b.group);
        outPile.push(b);
      }

      return { holder, bb, magicRing, bar, extraRings, inPile, outPile };
    });

    // 5) Sales Stall, Display Potions & Gem Pedestal
    const stallHolder = new THREE.Group();
    stallHolder.position.set(CONFIG.STALL.pos.x, 0, CONFIG.STALL.pos.z);
    stallHolder.add(SPRITES.createContactShadow(1.6, 0.7));
    const stallBB = SPRITES.createBillboard("sales_stall", { scale: 3.35 });
    registerBillboard(stallBB);
    stallHolder.add(stallBB.group);
    worldGroup.add(stallHolder);

    const stallDisplayPool = [];
    for (let k = 0; k < CONFIG.STALL.maxDisplay; k++) {
      const b = SPRITES.createBillboard("brick_potion", { scale: 0.54, anchorY: 0.5 });
      const col = k % 3;
      const layer = Math.floor(k / 3);
      b.group.position.set(
        CONFIG.STALL.pos.x - 0.72 + col * 0.42,
        0.78 + layer * 0.24,
        CONFIG.STALL.pos.z + 0.55
      );
      b.group.visible = false;
      b.mesh.renderOrder = 14 + k;
      registerBillboard(b);
      worldGroup.add(b.group);
      stallDisplayPool.push(b);
    }

    const pedestalHolder = new THREE.Group();
    pedestalHolder.position.set(CONFIG.CASH_ZONE.pedestalPos.x, 0, CONFIG.CASH_ZONE.pedestalPos.z);
    pedestalHolder.add(SPRITES.createContactShadow(1.0, 0.65));
    const pedestalBB = SPRITES.createBillboard("gem_pedestal", { scale: 1.95 });
    registerBillboard(pedestalBB);
    pedestalHolder.add(pedestalBB.group);
    worldGroup.add(pedestalHolder);

    const cashPileVisuals = new Map();

    // 6) Customers Pool
    const customerVisuals = new Map();

    // 7) Fairy Worker NPC + Carried Stack
    const workerHolder = new THREE.Group();
    workerHolder.add(SPRITES.createContactShadow(0.6, 0.55));
    const workerBB = SPRITES.createBillboard("fairy_worker", { scale: 1.55 });
    registerBillboard(workerBB);
    workerHolder.add(workerBB.group);
    workerHolder.visible = false;
    worldGroup.add(workerHolder);

    const workerStackPool = [];
    const workerTrail = [];
    for (let i = 0; i < CONFIG.WORKER.capacity; i++) {
      const b = SPRITES.createBillboard("brick_potion", { scale: 0.52, anchorY: 0.5 });
      b.group.visible = false;
      b.mesh.renderOrder = 12 + i;
      registerBillboard(b);
      worldGroup.add(b.group);
      workerStackPool.push(b);
      workerTrail.push({ x: CONFIG.WORKER.homePos.x, z: CONFIG.WORKER.homePos.z });
    }

    // 8) 3 Floor Unlock Pads
    const unlockPadVisuals = {};
    Object.keys(CONFIG.UNLOCKS).forEach((key) => {
      const cfg = CONFIG.UNLOCKS[key];
      const pad = SPRITES.createUnlockPadVisual(cfg);
      envGroup.add(pad.mesh);
      unlockPadVisuals[key] = pad;
    });

    // 9) Transient Parabolic Arcs & Unlock Magic Bursts
    const activeArcs = [];
    const activeBursts = [];

    function spawnParabolicArc(spriteId, fromX, fromZ, toX, toZ, height = 1.6, duration = 0.28) {
      const bb = SPRITES.createBillboard(spriteId, { scale: 0.58, anchorY: 0.5 });
      bb.mesh.renderOrder = 24;
      bb.group.position.set(fromX, 0.5, fromZ);
      registerBillboard(bb);
      fxGroup.add(bb.group);
      activeArcs.push({
        bb,
        fromX,
        fromZ,
        toX,
        toZ,
        height,
        duration,
        age: 0,
      });
    }

    function spawnUnlockBurst(x, z) {
      const ring = new THREE.Mesh(
        new THREE.PlaneGeometry(4.2, 4.2),
        new THREE.MeshBasicMaterial({
          map: SPRITES.getVfxTexture("gold_circle"),
          transparent: true,
          opacity: 1,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(x, 0.08, z);
      fxGroup.add(ring);

      const flare = SPRITES.createBillboard("star_flare", {
        scale: 2.8,
        anchorY: 0.5,
        depthWrite: false,
      });
      flare.material.blending = THREE.AdditiveBlending;
      flare.group.position.set(x, 1.3, z);
      registerBillboard(flare);
      fxGroup.add(flare.group);

      activeBursts.push({ ring, flare, age: 0, duration: 0.9 });
    }

    // -------------------------------------------------------------------------
    // Sync & Render Every Frame
    // -------------------------------------------------------------------------
    let simTime = 0;

    function sync(dt, state, guideTarget) {
      simTime += dt;
      const p = state.player;

      // 1) Camera smooth follow
      const targetCamX = p.x * 0.72 + CAM_OFFSET.x;
      const targetCamY = CAM_OFFSET.y;
      const targetCamZ = p.z * 0.72 + CAM_OFFSET.z;
      const lerpAlpha = Math.min(1, dt * 6.5);
      camera.position.x += (targetCamX - camera.position.x) * lerpAlpha;
      camera.position.y += (targetCamY - camera.position.y) * lerpAlpha;
      camera.position.z += (targetCamZ - camera.position.z) * lerpAlpha;

      lookTarget.x += (p.x * 0.72 - lookTarget.x) * lerpAlpha;
      lookTarget.z += (p.z * 0.72 - lookTarget.z) * lerpAlpha;
      camera.lookAt(lookTarget);

      // 2) Player sprite & attack slash
      playerHolder.position.set(p.x, 0, p.z);
      playerBB.setFacing(p.facingX);
      if (p.attackAnimTimer > 0) {
        playerBB.setTexture("wizard_swing");
        const swingProg = 1 - p.attackAnimTimer / 0.28;
        playerBB.setSquash(1 + Math.sin(swingProg * Math.PI) * 0.1, 1 - Math.sin(swingProg * Math.PI) * 0.06);
        slashMesh.position.set(p.facingX * 0.95, 1.05, 0.25);
        slashMesh.scale.set(p.facingX * (0.85 + swingProg * 0.45), 0.85 + swingProg * 0.45, 1);
        slashRingMat.opacity = (1 - swingProg) * 0.9;
      } else if (p.moving) {
        playerBB.setTexture("wizard_run");
        const bob = Math.abs(Math.sin(simTime * 13));
        playerBB.setSquash(1 - bob * 0.06, 1 + bob * 0.06);
        playerBB.group.position.y = bob * 0.1;
        slashRingMat.opacity = 0;
      } else {
        playerBB.setTexture("wizard_idle");
        const breathe = Math.sin(simTime * 3.2) * 0.025;
        playerBB.setSquash(1 - breathe * 0.5, 1 + breathe);
        playerBB.group.position.y = 0;
        slashRingMat.opacity = 0;
      }

      // MAX badge
      const isFull =
        p.stack.length >=
        (state.unlocks.upgrade && state.unlocks.upgrade.unlocked
          ? CONFIG.PLAYER.upgradedCapacity
          : CONFIG.PLAYER.baseCapacity);
      maxBadgeMesh.visible = isFull || p.maxFlashTimer > 0;
      if (maxBadgeMesh.visible) {
        maxBadgeMesh.position.y = 2.42 + Math.sin(simTime * 8) * 0.06;
      }

      // Objective arrow orbiting player
      if (guideTarget) {
        const dx = guideTarget.x - p.x;
        const dz = guideTarget.z - p.z;
        const d = Math.hypot(dx, dz);
        if (d > 1.8) {
          guideHolder.visible = true;
          const nx = dx / d;
          const nz = dz / d;
          guideHolder.position.set(
            p.x + nx * 1.45,
            0.35 + Math.sin(simTime * 5) * 0.08,
            p.z + nz * 1.45
          );
        } else {
          guideHolder.visible = false;
        }
      }

      // 3) Player vertical back stack with inertia sway/lag
      const backX = p.x - p.facingX * 0.46;
      const backZ = p.z - 0.12;
      for (let i = 0; i < playerStackPool.length; i++) {
        const bb = playerStackPool[i];
        if (i < p.stack.length) {
          bb.group.visible = true;
          bb.setTexture(CONFIG.ITEM_SPRITES[p.stack[i]]);
          const targetX = i === 0 ? backX : stackTrail[i - 1].x;
          const targetZ = i === 0 ? backZ : stackTrail[i - 1].z;
          const followRate = Math.min(1, dt * Math.max(9, 22 - i * 1.5));
          stackTrail[i].x += (targetX - stackTrail[i].x) * followRate;
          stackTrail[i].z += (targetZ - stackTrail[i].z) * followRate;
          const sway = p.moving ? Math.sin(simTime * 11 - i * 0.45) * 0.03 * (i + 1) * 0.25 : 0;
          bb.group.position.set(
            stackTrail[i].x + sway,
            0.92 + i * 0.23,
            stackTrail[i].z
          );
        } else {
          bb.group.visible = false;
          stackTrail[i].x = backX;
          stackTrail[i].z = backZ;
        }
      }

      // 4) Slimes & HP bars
      for (let i = 0; i < state.slimes.length; i++) {
        const s = state.slimes[i];
        const vis = slimeVisuals[i];
        vis.holder.visible = s.alive;
        if (!s.alive) continue;
        const hop = Math.abs(Math.sin(simTime * 3.4 + i * 1.7));
        vis.bb.group.position.y = hop * 0.14;
        vis.bb.setSquash(1 + (1 - hop) * 0.06, 1 - (1 - hop) * 0.05);
        vis.bb.setTint(s.hitFlashTimer > 0 ? 0xff7788 : 0xffffff);
        const ratio = s.hp / s.maxHp;
        vis.hpBar.update(ratio, ratio > 0.5 ? "#4ade80" : ratio > 0.25 ? "#facc15" : "#fb7185", `${s.hp}/${s.maxHp}`);
      }

      // 5) Ground drop items
      const activeDropIds = new Set();
      for (let i = 0; i < state.groundItems.length; i++) {
        const item = state.groundItems[i];
        activeDropIds.add(item.id);
        let vis = groundItemVisuals.get(item.id);
        if (!vis) {
          const holder = new THREE.Group();
          holder.add(SPRITES.createContactShadow(0.35, 0.5));
          const bb = SPRITES.createBillboard(CONFIG.ITEM_SPRITES[item.type], {
            scale: 0.65,
            anchorY: 0.5,
          });
          bb.mesh.renderOrder = 10;
          registerBillboard(bb);
          holder.add(bb.group);
          worldGroup.add(holder);
          vis = { holder, bb };
          groundItemVisuals.set(item.id, vis);
        }
        const dropT = Math.min(1, item.spawnAge / 0.22);
        const curX = item.startX + (item.x - item.startX) * dropT;
        const curZ = item.startZ + (item.z - item.startZ) * dropT;
        const arcY = dropT < 1 ? Math.sin(dropT * Math.PI) * 0.8 : 0;
        vis.holder.position.set(curX, 0, curZ);
        vis.bb.group.position.y = 0.28 + arcY + Math.sin(simTime * 4 + item.id) * 0.05;
      }
      for (const [id, vis] of groundItemVisuals.entries()) {
        if (!activeDropIds.has(id)) {
          worldGroup.remove(vis.holder);
          groundItemVisuals.delete(id);
        }
      }

      // 6) Cauldrons & Input/Output piles
      for (let i = 0; i < state.cauldrons.length; i++) {
        const c = state.cauldrons[i];
        const vis = cauldronVisuals[i];
        if (c.unlocked) {
          vis.bb.setOpacity(1.0);
          vis.bb.setTint(0xffffff);
          if (vis.extraRings) {
            vis.extraRings.forEach((r) => {
              r.visible = true;
            });
          }
          if (c.cooking) {
            vis.magicRing.visible = true;
            vis.magicRing.rotation.z += dt * 1.4;
            vis.bar.mesh.visible = true;
            vis.bar.update(c.progress, "#38bdf8", "연성 중...");
            const pulse = 1 + Math.sin(simTime * 10) * 0.035;
            vis.bb.setSquash(pulse, 2 - pulse);
          } else {
            vis.magicRing.visible = false;
            vis.bar.mesh.visible = false;
            vis.bb.setSquash(1, 1);
          }
        } else {
          vis.bb.setOpacity(0.32);
          vis.bb.setTint(0x94a3b8);
          vis.magicRing.visible = false;
          vis.bar.mesh.visible = false;
        }

        for (let k = 0; k < vis.inPile.length; k++) {
          vis.inPile[k].group.visible = c.unlocked && k < c.inputCount;
        }
        for (let k = 0; k < vis.outPile.length; k++) {
          vis.outPile[k].group.visible = c.unlocked && k < c.outputCount;
        }
      }

      // 7) Sales Stall display potions & Cash piles
      for (let k = 0; k < stallDisplayPool.length; k++) {
        stallDisplayPool[k].group.visible = k < state.stall.displayCount;
      }

      const activePileIds = new Set();
      for (let i = 0; i < state.cashPiles.length; i++) {
        const pile = state.cashPiles[i];
        activePileIds.add(pile.id);
        let vis = cashPileVisuals.get(pile.id);
        if (!vis) {
          const holder = new THREE.Group();
          const bb = SPRITES.createBillboard("hex_mana_gem", {
            scale: 0.62,
            anchorY: 0.5,
          });
          bb.mesh.renderOrder = 11;
          registerBillboard(bb);
          holder.add(bb.group);
          worldGroup.add(holder);
          vis = { holder, bb };
          cashPileVisuals.set(pile.id, vis);
        }
        const stackLayer = Math.floor(pile.slotIdx / 6);
        vis.holder.position.set(pile.x, 0.22 + stackLayer * 0.22, pile.z);
        vis.bb.group.position.y = Math.sin(simTime * 4 + pile.id) * 0.03;
      }
      for (const [id, vis] of cashPileVisuals.entries()) {
        if (!activePileIds.has(id)) {
          worldGroup.remove(vis.holder);
          cashPileVisuals.delete(id);
        }
      }

      // 8) Customers
      const activeCustIds = new Set();
      for (let i = 0; i < state.customers.length; i++) {
        const c = state.customers[i];
        activeCustIds.add(c.id);
        let vis = customerVisuals.get(c.id);
        if (!vis) {
          const holder = new THREE.Group();
          holder.add(SPRITES.createContactShadow(0.55, 0.55));
          const bb = SPRITES.createBillboard(`customer_${c.variant}`, { scale: 1.72 });
          registerBillboard(bb);
          holder.add(bb.group);
          const bubble = SPRITES.createThoughtBubble();
          bubble.position.set(0.35, 2.05, 0.08);
          holder.add(bubble);
          worldGroup.add(holder);
          vis = { holder, bb, bubble };
          customerVisuals.set(c.id, vis);
        }
        vis.holder.position.set(c.x, 0, c.z);
        vis.bb.setFacing(c.facingX);
        if (c.state === "to_queue" || c.state === "leaving") {
          vis.bb.group.position.y = Math.abs(Math.sin(simTime * 9 + c.id)) * 0.09;
        } else {
          vis.bb.group.position.y = 0;
        }
        vis.bubble.visible = c.state === "waiting" && c.queueIdx === 0;
        if (vis.bubble.visible) {
          vis.bubble.position.y = 2.05 + Math.sin(simTime * 4) * 0.05;
        }
      }
      for (const [id, vis] of customerVisuals.entries()) {
        if (!activeCustIds.has(id)) {
          worldGroup.remove(vis.holder);
          customerVisuals.delete(id);
        }
      }

      // 9) Fairy Worker NPC & Stack
      const w = state.worker;
      workerHolder.visible = w.active;
      if (w.active) {
        workerHolder.position.set(w.x, 0, w.z);
        workerBB.setFacing(w.facingX);
        workerBB.group.position.y = 0.16 + Math.sin(simTime * 6) * 0.08;
        const wBackX = w.x - w.facingX * 0.35;
        const wBackZ = w.z - 0.1;
        for (let i = 0; i < workerStackPool.length; i++) {
          const b = workerStackPool[i];
          if (i < w.stack.length) {
            b.group.visible = true;
            const tx = i === 0 ? wBackX : workerTrail[i - 1].x;
            const tz = i === 0 ? wBackZ : workerTrail[i - 1].z;
            workerTrail[i].x += (tx - workerTrail[i].x) * Math.min(1, dt * 16);
            workerTrail[i].z += (tz - workerTrail[i].z) * Math.min(1, dt * 16);
            b.group.position.set(workerTrail[i].x, 0.85 + i * 0.22, workerTrail[i].z);
          } else {
            b.group.visible = false;
            workerTrail[i].x = wBackX;
            workerTrail[i].z = wBackZ;
          }
        }
      } else {
        for (let i = 0; i < workerStackPool.length; i++) {
          workerStackPool[i].group.visible = false;
        }
      }

      // 10) Unlock Pads
      Object.keys(unlockPadVisuals).forEach((key) => {
        const u = state.unlocks[key];
        if (u) {
          unlockPadVisuals[key].update(u.paid, u.cost, u.unlocked);
        }
      });

      // 11) Update Parabolic Arcs & Unlock Bursts
      for (let i = activeArcs.length - 1; i >= 0; i--) {
        const arc = activeArcs[i];
        arc.age += dt;
        const t = Math.min(1, arc.age / arc.duration);
        const x = arc.fromX + (arc.toX - arc.fromX) * t;
        const z = arc.fromZ + (arc.toZ - arc.fromZ) * t;
        const y = 0.45 + Math.sin(t * Math.PI) * arc.height;
        arc.bb.group.position.set(x, y, z);
        if (t >= 1) {
          fxGroup.remove(arc.bb.group);
          activeArcs.splice(i, 1);
        }
      }

      for (let i = activeBursts.length - 1; i >= 0; i--) {
        const b = activeBursts[i];
        b.age += dt;
        const t = Math.min(1, b.age / b.duration);
        const sc = 0.6 + t * 1.4;
        b.ring.scale.set(sc, sc, 1);
        b.ring.rotation.z += dt * 2.5;
        b.ring.material.opacity = 1 - t;
        b.flare.setSquash(sc * 0.9, sc * 0.9);
        b.flare.setOpacity(1 - t);
        if (t >= 1) {
          fxGroup.remove(b.ring);
          fxGroup.remove(b.flare.group);
          activeBursts.splice(i, 1);
        }
      }

      // 12) Align all registered billboards + bars + badges to camera
      const q = camera.quaternion;
      for (let i = 0; i < billboards.length; i++) {
        billboards[i].group.quaternion.copy(q);
      }
      maxBadgeMesh.quaternion.copy(q);
      slashMesh.quaternion.copy(q);
      for (let i = 0; i < slimeVisuals.length; i++) {
        slimeVisuals[i].hpBar.mesh.quaternion.copy(q);
      }
      for (let i = 0; i < cauldronVisuals.length; i++) {
        cauldronVisuals[i].bar.mesh.quaternion.copy(q);
      }
      for (const vis of customerVisuals.values()) {
        vis.bubble.quaternion.copy(q);
      }

      renderer.render(scene, camera);
    }

    function projectToScreen(x, y, z) {
      const v = new THREE.Vector3(x, y, z);
      v.project(camera);
      const w = containerEl.clientWidth || window.innerWidth;
      const h = containerEl.clientHeight || window.innerHeight;
      return {
        x: (v.x * 0.5 + 0.5) * w,
        y: (-v.y * 0.5 + 0.5) * h,
        visible: v.z <= 1,
      };
    }

    function resize() {
      const w = containerEl.clientWidth || window.innerWidth;
      const h = Math.max(1, containerEl.clientHeight || window.innerHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    }

    return {
      sync,
      spawnParabolicArc,
      spawnUnlockBurst,
      projectToScreen,
      resize,
    };
  }

  root.AlchemyScene = { createSceneManager };
})(typeof window !== "undefined" ? window : globalThis);

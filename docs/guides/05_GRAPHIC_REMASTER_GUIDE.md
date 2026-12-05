# Guide 05 — 아케인 아틀리에 그래픽 리마스터 구현 명세서 (Graphic Remaster Guide)

> **문서 목적**: 본 문서는 구현 모델이 해석의 여지 없이 **기존 게임플레이 로직을 100% 보존**하면서 전체 3D 월드·재질·조명·간판·UI 아이콘·마이크로 연출을 정교하고 고급스러운 **"Luxury Arcane Starlight Atelier"** 퀄리티로 업그레이드하기 위한 단계별 실행 명세서이다.

---

## 0. 구현 절대 원칙 & 회귀 방지 가드레일 (필독!)

코드 수정 전 아래 5대 제약 사항을 반드시 준수한다.

1. **Three.js r128 호환성 엄수**:
   - 현재 `index.html`은 **Three.js `r128`**을 로드한다.
   - `THREE.CapsuleGeometry`(r142+ 전용) 등 r128에 없는 클래스는 **절대 사용 금지**한다.
   - 오직 `BoxGeometry`, `CylinderGeometry`, `SphereGeometry`, `ConeGeometry`, `OctahedronGeometry`, `DodecahedronGeometry`, `IcosahedronGeometry`, `TorusGeometry`, `RingGeometry`, `PlaneGeometry`, `ExtrudeGeometry`만 사용한다.
   - `THREE.MeshStandardMaterial` 사용 시 r128에서 지원하지 않는 최신 속성(`iridescence`, `sheenColor` 등)은 쓰지 않고 `color`, `metalness`, `roughness`, `emissive`, `emissiveIntensity`, `envMapIntensity`, `bumpMap`, `bumpScale`, `transparent`, `opacity`만 사용한다.
2. **게임플레이 로직 및 상태 무결성 유지**:
   - `src/gameplay.js`의 `state` 스키마, 건물/성문/스폰 좌표(`BUILDING_POS`, `GATE_POS`, `HERO_SPAWN`), 전투/경제 수치, 요정 교역소 직행·수금 루프, 스텝 패드 메뉴 오픈 & 하이라이트, 패배 시 이전 스테이지 종료 시점 복귀, 오버레이 일시정지(`isGamePaused`), 상위 자원 생산 건물 안내 팝업(`#req-building-modal`) 로직을 **절대 변경하거나 삭제하지 않는다**.
3. **DOM ID 보존**:
   - `index.html`의 모든 기존 `id` (`#ui-gems`, `#ui-dim1~3`, `#ui-bag-ore`, `#ui-bag-star`, `#ui-res-ore`, `#ui-res-stardust`, `#ui-res-gold`, `#ui-res-crystal`, `#shop-modal`, `#req-building-modal` 등)를 그대로 유지하여 `syncHUD()` 바인딩이 깨지지 않게 한다.
4. **모바일 60fps 성능 가드레일**:
   - 새로운 `THREE.PointLight` 또는 `THREE.SpotLight`를 추가하지 않는다 (기존 가로등 `PointLight` 6개만 유지).
   - 새로 추가하는 원경 실루엣·난간 소품·청사진·파티클 메쉬는 `castShadow = false`로 설정해 그림자 드로우콜을 아낀다.
   - 반복 사용되는 지오메트리와 재질은 반드시 `chibi-characters.js`의 `cachedGeo()` 및 `_matCache`에 캐싱한다.
5. **순차 구현 및 구문 검증**:
   - 아래 **Step 1 → Step 6** 순서대로 구현하며, 완료 후 모든 수정된 JS 파일에 대해 `node --check` 구문 검사를 통과해야 한다.

---

## Step 1. 하이브리드 PBR 재질 시스템 구축 (`src/chibi-characters.js`)

`engine.js`에서 이미 생성해 둔 `RoomEnvironment` IBL 반사광이 실제 금속·보석 파츠에 맺히도록, 캐릭터/나무는 기존 셀셰이딩(`makeToonMat`)을 유지하고 **금속·보석·유리 파츠에만 선택적으로 PBR 재질을 적용**한다.

### 1.1 `makePbrMat(color, opts)` 헬퍼 추가 및 export
- 위치: `src/chibi-characters.js`의 `makeToonMat` 바로 아래.
- 동작 명세:
  - 캐시 키: `pbr|${color}|${metalness}|${roughness}|${emissive}|${emissiveIntensity}|${transparent}|${opacity}|${doubleSide}` (`opts.uncached`가 아닐 때 `_matCache` 재사용).
  - `THREE.MeshStandardMaterial` 우선 사용 (폴백: `makeToonMat`).
  - 기본 파라미터:
    - `color`
    - `metalness: opts.metalness != null ? opts.metalness : 0.75`
    - `roughness: opts.roughness != null ? opts.roughness : 0.25`
    - `envMapIntensity: opts.envMapIntensity != null ? opts.envMapIntensity : 1.35`
    - `emissive: opts.emissive || 0x000000`
    - `emissiveIntensity: opts.emissiveIntensity || 0`
    - `transparent: !!opts.transparent`, `opacity: opts.opacity != null ? opts.opacity : 1`
- 파일 하단 `window.ChibiCharacters` 반환 객체에 `makePbrMat`를 반드시 추가 export한다.

### 1.2 자원 크레이트 & 보석/금속 파츠 PBR 교체
1. **`createResourceCrate(type)` 및 `populateV10CrateContents(g, type)`**:
   - `gold` (금괴): 황금 주괴 메쉬에 `makePbrMat(0xfbbf24, { metalness: 0.90, roughness: 0.18, emissive: 0xb45309, emissiveIntensity: 0.15 })` 적용.
   - `star_crystal` (별빛 결정): 외곽 크리스탈은 반투명 PBR(`makePbrMat(0x38bdf8, { metalness: 0.15, roughness: 0.08, emissive: 0x0284c7, emissiveIntensity: 0.45, transparent: true, opacity: 0.86 })`) + 내부에 작은 백청색 발광 코어(`OctahedronGeometry`, `MeshBasicMaterial({ color: 0xe0f2fe })`) 이중 배치.
   - `philosopher_stone` (현자의 돌): 진홍 루비 PBR 코어(`0xf43f5e`, `metalness: 0.2, roughness: 0.06, emissive: 0xe11d48, emissiveIntensity: 0.65`) + 둘레에 황금 PBR 링(`TorusGeometry`, `0xfacc15`, `metalness: 0.92, roughness: 0.18`) 결합.
   - `dim1`, `dim2`, `dim3` 차원 오브: 크리스탈 본체를 `makePbrMat` 보석 재질(`roughness: 0.10, metalness: 0.20, emissiveIntensity: 0.60`)로 업그레이드하고 궤도 링은 황금/백금 PBR 재질 적용.
2. **건물·기계·성문 금속 트림 고급화**:
   - `createProductionMachine`, `createCategoryBuilding`, `createVillageGate` 내부의 **황금/황동 테두리, 기어(톱니), 굴뚝 림, 성문 금장 장식, 연구실 마법 고리** 재질을 `makeToonMat` 대신 `makePbrMat(0xe6c27a, { metalness: 0.86, roughness: 0.24 })` 계열로 교체해 따뜻한 가로등 불빛과 환경광 반사가 살아나게 한다.

---

## Step 2. 그림자 선명화, 달빛 림라이트 & 공방 환경 건축 디테일 (`src/engine.js`, `style.css`)

### 2.1 그림자 프러스텀 집중 & 달빛 역광(Rim Light) 추가 (`src/engine.js`)
1. **그림자 선명도 3.5배 개선**:
   - 상단 상수 `SHADOW_FRUSTUM_HALF`를 기존 `36`에서 **`19`**로 축소한다 (모바일 세로 화면 가시 영역에 밀착).
   - `dirLight.shadow.bias = -0.0003`으로 미세 조정한다.
2. **달빛 라벤더 역광(Rim DirectionalLight) 추가**:
   - `init()`의 `dirLight` 생성 직후, 그림자를 생성하지 않는 보조 역광을 추가한다:
     ```js
     const rimLight = new THREE.DirectionalLight(0x818cf8, 0.48);
     rimLight.position.set(16, 22, -20);
     rimLight.castShadow = false;
     scene.add(rimLight);
     ```

### 2.2 공방 돌바닥 PBR 범프 질감 적용 (`src/engine.js`)
- `makeCompoundFloorTexture()`에서 돌타일마다 미세한 명암 스펙클(점묘 텍스처)과 타일 상단 베벨 하이라이트(`rgba(226, 232, 240, 0.09)`), 하단 틈새 그림자(`rgba(8, 10, 22, 0.45)`)를 보강한다.
- `buildEnvironmentFloor()`의 `deckMat`을 `MeshLambertMaterial`에서 아래 `MeshStandardMaterial`로 교체해 가로등 불빛(`PointLight`)의 스펙큘러 하이라이트가 돌바닥 위에 은은하게 퍼지도록 한다:
  ```js
  const deckMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: compTex,
    bumpMap: compTex,
    bumpScale: 0.028,
    roughness: 0.68,
    metalness: 0.14,
  });
  ```

### 2.3 공방 테라스 석조 난간(Balustrade) & 채집장·원경 디테일 (`src/engine.js`)
`buildEnvironmentFloor()` 하단에 아래 3가지 환경 조형을 추가한다 (모두 `envGroup`에 추가):
1. **공방 외곽 테라스 난간 & 코너 오벨리스크**:
   - `TOWN_BOUNDS` (`minX: -18, maxX: 18, minZ: -16, maxZ: 12`) 외곽 테두리를 따라 높이 `0.55m`의 다크 슬레이트 석조 연석(`0x242c4c`)과 일정 간격(`4.5m`)의 소형 석조 기둥 + 황동 캡(`0xd9ae5e`, `MeshStandardMaterial`)을 배치한다.
   - **통로 개방 필수**:
     - 남쪽 채집 출입구 구간: `z = 12` 변에서 **`x ∈ [-3.4, 3.4]` 구간은 비워** 영웅과 요정이 막힘 없이 통행하게 하고, 양옆(`x = -3.4`, `x = 3.4`)에 아케인 등불 기둥 2개를 세운다.
     - 동쪽 성문 전투 구간: `x = 18` 변에서 **`z ∈ [-5.5, 5.5]` 구간은 비워** 동쪽 수호 성문과 겹치지 않게 한다.
   - 네 모서리(`(-18,-16)`, `(18,-16)`, `(-18,12)`, `(18,12)`)에는 높이 `2.2m`의 황동 테두리 마법 오벨리스크 + 상단 부유 크리스탈(`0xc084fc`, `emissiveIntensity: 0.5`)을 세운다.
2. **남쪽 채집장 자연물 경계석**:
   - 남서쪽 광석 채집장(`cx: -7.2, cz: 14.2`) 외곽 모서리에 크고 작은 로우폴리 암석 더미(`DodecahedronGeometry`, `0x334155`)와 푸른 광맥 결정을 비대칭 배치한다 (`castShadow: false`).
   - 남동쪽 별가루 채집장(`cx: 6.7, cz: 14.2`) 외곽 모서리에 보랏빛 발광 수정 기둥과 작은 별빛 버섯 군락을 배치한다 (`castShadow: false`).
3. **원경 실루엣(Distant Arcane Horizon)**:
   - 카메라 안개 너머 북쪽·서쪽·남쪽 원경(거리 `36~52m`, 예: `[-28, -32]`, `[0, -38]`, `[26, -30]`, `[-32, 10]`, `[-26, 32]`, `[26, 30]`)에 부유하는 암석 섬(`ConeGeometry` 역원뿔 하단 + 상단 고대 첨탑 실루엣, 어두운 인디고 `0x161d38`) 6개를 배치해 맵 경계가 허공으로 끊기지 않고 깊이감 있는 세계관을 형성한다.

### 2.4 화면 소프트 비네팅 오버레이 (`style.css`)
- `#webgl-container::after` 의사 요소를 추가해 렌더링 부하 `0`으로 화면 가장자리를 깊이감 있게 눌러준다:
  ```css
  #webgl-container::after {
    content: "";
    position: absolute;
    inset: 0;
    pointer-events: none;
    box-shadow: inset 0 0 84px rgba(4, 7, 18, 0.72);
  }
  ```

---

## Step 3. 3D 주얼리 간판·팔레트 리디자인 & 미건설 청사진 빌더 (`src/entities.js`)

### 3.1 `drawOverheadBannerCanvas` — 주얼리 아케인 명패 리디자인
기존의 단색 사각형 + 굵은 단색 테두리를 아래 세공 명패 디자인으로 교체한다:
1. **배경 그라데이션**: 상단 `rgba(28, 24, 56, 0.95)` → 하단 `rgba(11, 13, 28, 0.97)` 수직 리니어 그라데이션.
2. **이중 금속 베벨 보더**:
   - 외곽 보더: `opts.borderColor` (기본 `#e6c27a`), `lineWidth = 4.5`.
   - 내측 헤어라인 보더: 패딩 `+7px` 안쪽에 `rgba(255, 244, 214, 0.28)`, `lineWidth = 1.5` 라운드 사각형.
3. **좌우 마름모(◆) 오너먼트**: 좌우 끝 중앙(`x = pad + 18`, `x = w - pad - 18`, `y = h * 0.5`)에 반지름 `6px`의 골드 마름모 다이아몬드 도형을 그려 넣는다.
4. **하단 중앙 포인터**: 명패 하단 중앙에 작은 역삼각형(`▼`, 폭 `18px`, 높이 `8px`)을 그려 아래 건물을 가리키는 고급 간판 형태를 완성한다 (캔버스 하단 여백 `pad`를 `14px`로 확보).
5. **타이포그래피**: 텍스트 뒤에 은은한 골드/다크 드롭섀도(`ctx.shadowColor = "rgba(0,0,0,0.85)"`, `ctx.shadowBlur = 6`)를 적용해 가독성과 고급감을 동시에 확보한다.

### 3.2 `makePalletMatTexture` & `drawStepPadCanvas` — 샴페인 골드 룬 브라켓 정돈
1. **`makePalletMatTexture` (`src/entities.js`)**:
   - 기존의 튀는 순백색 외곽선(`#ffffff`, `lineWidth = 10`)을 제거한다.
   - 대신 배경은 `rgba(14, 20, 40, 0.58)`로 차분하게 깔고, 네 모서리에 **샴페인 골드(`#f7dca1`, `lineWidth = 7`) 코너 브라켓(`┌ ┐ └ ┘`, 길이 `36px`)**을 그리고 안쪽에 `accentColor` 점선(`ctx.setLineDash([10, 8])`, `lineWidth = 3`) 테두리와 중앙 미세 마법진 원형을 그려 공방 돌바닥과 일체화한다.
2. **`drawStepPadCanvas` (`src/entities.js`)**:
   - 카드 배경을 다크 옵시디언 그라데이션(`#17203d → #0c1226`)으로 채우고, 외곽 코너 브라켓 색상을 흰색 대신 `canAfford ? "#fde047" : "rgba(230, 194, 122, 0.55)"` 골드 톤으로 통일한다.
   - 가격 배지 배경에 메탈릭 골드 필(구매 가능 시) 또는 다크 슬레이트 필을 적용해 바닥에서도 고급 카드처럼 보이게 한다.

### 3.3 미건설 건물용 `createBlueprintGhost(opts)` 빌더 추가 (`src/entities.js`)
미건설 건물이 빈 땅으로 방치되지 않도록 홀로그램 청사진 엔티티 생성 함수를 추가하고 `window.Entities`에 export한다:
- 시그니처: `createBlueprintGhost({ x = 0, z = 0, w = 2.8, d = 2.4, h = 2.2, accentHex = "#38bdf8", label = "건설 예정지" })`
- 구성 (`castShadow: false`):
  1. 바닥 낮은 석조 기초 연단(`BoxGeometry(w + 0.3, 0.12, d + 0.3)`, 다크 슬레이트 `0x1e293b` + 골드 코너 스터드 4개).
  2. 반투명 아케인 홀로그램 와이어 박스(`BoxGeometry(w * 0.82, h, d * 0.82)`의 `EdgesGeometry` + `LineSegments`, 색상 `accentHex`, `transparent: true, opacity: 0.55`) 및 반투명 코어 볼륨(`MeshBasicMaterial`, `opacity: 0.10`, `blending: THREE.AdditiveBlending`, `depthWrite: false`).
  3. 바닥 회전 룬 링(`RingGeometry(w * 0.32, w * 0.38, 24)`, `accentHex`, `opacity: 0.45`).
  4. 반환 객체: `{ root, holoMesh, runeRing }`.

---

## Step 4. 2D UI 커스텀 아케인 SVG 아이콘 통일 & 세공 마감 (`index.html`, `style.css`, `src/gameplay.js`)

OS마다 다르게 보이고 캐주얼한 기본 컬러 이모지를 커스텀 인라인 SVG 아이콘으로 교체해 상단 HUD 1~2행과 완벽한 시각적 통일성을 맞춘다.

### 4.1 커스텀 SVG 아이콘 레지스트리 (`src/gameplay.js`)
`src/gameplay.js` 상단에 `ARCANE_SVGS` 맵과 `getArcaneIconHtml(key, extraClass = "")` 헬퍼를 정의한다. 각 SVG는 `viewBox="0 0 24 24"` 규격에 리니어 그라데이션 또는 투톤 하이라이트 폴리곤/패스를 사용한다:
- 필수 키 12종:
  - `ore`: 각진 코발트 사파이어 광석 결정 (`#60a5fa` / `#1d4ed8` / 하이라이트 `#dbeafe`)
  - `stardust`: 4각 반짝이 별빛 결정체 + 작은 위성 별 2개 (`#e9d5ff` / `#a855f7` / `#fef08a`)
  - `gold`: 사다리꼴 입체 황금 골드바 (`#fef08a` / `#f59e0b` / `#b45309`)
  - `star_crystal`: 육각 프리즘 시안 보석 (`#bae6fd` / `#0284c7` / `#e0f2fe`)
  - `philosopher_stone`: 황금 테두리 링에 감싸인 진홍 팔면체 현자의 돌 (`#fb7185` / `#e11d48` / 링 `#facc15`)
  - `bag`: 골드 버클이 달린 가죽 연금술 배낭 (`#d97706` / `#92400e` / 버클 `#fde047`)
  - `kiln`: 아치형 황금 화로와 불꽃 코어 (`#fb923c` / `#ea580c` / 테두리 `#facc15`)
  - `workshop`: 별빛 연성 가마솥/공방 크리스탈 모루 (`#38bdf8` / `#818cf8` / `#e0f2fe`)
  - `mixer`: 이중 회전 황금·보석 연성 플라스크 (`#f43f5e` / `#facc15` / `#38bdf8`)
  - `lab`: 아스트롤라베 고리가 감싼 보랏빛 차원 오브 (`#c084fc` / `#7e22ce` / 링 `#f7dca1`)
  - `fairy`: 빛나는 나비 날개 한 쌍과 별 왕관 (`#f472b6` / `#fbcfe8` / `#fef08a`)
  - `wall`: 금장 방패와 성벽 흉벽 엠블럼 (`#94a3b8` / `#475569` / 테두리 `#f7dca1`)
  - `repair`: 교차된 황금 수리 망치와 렌치 (`#fde047` / `#cbd5e1`)

### 4.2 `index.html` HUD 아이콘 교체 (DOM ID 100% 유지!)
- `index.html`의 `.bag-pill-hud`(`#ui-bag`) 및 `.hud-row-3`의 `.res-pill` 4곳에서 텍스트 이모지(`⛏️`, `✨`, `🪙`, `💠`)만 인라인 `<svg class="svg-cur">...</svg>`로 교체하고, 내부 `<b id="ui-bag-ore">`, `<b id="ui-bag-star">`, `<b id="ui-res-ore">`, `<b id="ui-res-stardust">`, `<b id="ui-res-gold">`, `<b id="ui-res-crystal">` 태그는 **단 하나의 ID 변경도 없이 그대로 유지**한다.

### 4.3 바텀 시트 카드 & 버튼 럭셔리 세공 마감 (`src/gameplay.js`, `style.css`)
1. **`renderShop()` 아이콘 적용**:
   - `addCard`의 `ico` 인자에 `getArcaneIconHtml("bag")` 등 SVG HTML이 전달되면 `.uc-ico` 내부에 벡터 아이콘이 렌더링되도록 `innerHTML`을 구성한다 (스킬 단계 아이콘이나 폴백 텍스트도 호환).
2. **`style.css` 카드·버튼 디테일 강화**:
   - `.upgrade-card`: 상단 스펙큘러 하이라이트(`box-shadow: inset 0 1px 0 rgba(255, 248, 225, 0.14), 0 6px 16px rgba(0, 0, 0, 0.35)`) 및 미세 대각선 그라데이션 배경(`linear-gradient(145deg, rgba(26, 34, 64, 0.92), rgba(14, 19, 38, 0.94))`) 적용.
   - `.uc-ico`: 내부 SVG 크기를 `22px × 22px`로 맞추고 은은한 드롭섀도(`filter: drop-shadow(0 2px 5px rgba(0,0,0,0.5))`) 및 메탈릭 보더 적용.
   - `.uc-btn:not(:disabled):not(.locked-hint)`: 하단 입체 베벨(`box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.45), 0 3px 0 #7c5318, 0 5px 12px rgba(0, 0, 0, 0.4)`)과 `:active` 시 눌림 효과(`transform: translateY(2px)`) 추가.

---

## Step 5. 미건설 청사진 연동, 요정 운반 꾸러미 & 시설 가동 생동감 (`src/gameplay.js`)

### 5.1 미건설 건물 청사진(Blueprint Ghost) 표시 연동
1. `buildWorld()`에서 건설형 건물 4종(`gold_kiln`, `star_crystal_workshop`, `star_gold_mixer`, `energy_lab`)을 생성할 때 각각 `Entities.createBlueprintGhost(...)`를 함께 생성해 `Engine.stationGroup`에 추가하고 각 건물 런타임 객체의 `blueprint` 프로퍼티에 저장한다.
2. `syncBuildingVisibility()`에서:
   - `gold_kiln`: 본체·수금대·출고 타일은 `state.goldKilnBuilt`, `blueprint.root.visible = !state.goldKilnBuilt`.
   - `star_crystal_workshop`: 본체·투입대·출고 타일은 `state.starWorkshopBuilt`, `blueprint.root.visible = !state.starWorkshopBuilt`.
   - `star_gold_mixer`: 본체·수금대는 `state.mixerBuilt`, `blueprint.root.visible = !state.mixerBuilt`.
   - `energy_lab`: 본체·투입대는 `state.labLv > 0`, `blueprint.root.visible = state.labLv === 0`.
3. `updateHarvestAndLogistics(dt)` 말미에서 `blueprint.root.visible`인 청사진들의 `runeRing.rotation.z += dt * 0.6` 및 `holoMesh` 미세 부유(`Math.sin(runtime.time * 2.2)`) 애니메이션을 돌린다.

### 5.2 요정 등짐(운반 꾸러미) & 날개 별빛 파티클 연동
1. `syncFairiesCount()`에서 요정 객체 생성 시 `backVisuals: []`, `sparkleCd: 0` 속성을 추가한다.
2. `updateFairies(dt)` 내부에서:
   - 이미 `f.entity.bagAnchor`가 존재하므로 매 프레임 `syncCrateStack(f.entity.bagAnchor, f.bag, f.backVisuals, 5, 1, 0)`을 호출해 요정이 채굴한 광석/별가루 상자가 등 뒤에 실제로 쌓인 채 교역소·연구실로 날아가게 한다!
   - 요정이 자원을 들고 이동 중(`f.bag.length > 0`)일 때 `f.sparkleCd -= dt` (주기 `0.35초`)마다 요정 위치에 경량 반짝이 파티클 1개(`spawnBurstVfx(f.x, 0.7, f.z, d.role === "ore" ? 0x60a5fa : 0xd8b4fe, 1)`)를 남겨 이동 궤적을 아름답게 연출한다.

### 5.3 생산 기계 & 연구실 가동 마이크로 애니메이션 호출
`updateHarvestAndLogistics(dt)`에서 기존에 누락되어 있던 엔티티 가동 애니메이션 함수를 매 프레임 호출한다:
- `gold_kiln` (`state.goldKilnBuilt`): `Entities.animateProductionMachine(gk.entity, gk.progress > 0, dt)`
- `star_crystal_workshop` (`state.starWorkshopBuilt`): `Entities.animateProductionMachine(sw.entity, sw.progress > 0, dt)`
- `star_gold_mixer` (`state.mixerBuilt`): `Entities.animateProductionMachine(mx.entity, mx.progress > 0, dt)`
- `energy_lab` (`state.labLv > 0`): `Entities.animateCategoryBuilding(lab.entity, dt)`
- `bag_station`, `fairy_shrine`: `Entities.animateCategoryBuilding(b.entity, dt)`

---

## Step 6. 최종 검증 체크리스트 (구현 완료 후 필수 실행)

구현 모델은 모든 코드 수정 후 반드시 아래 검증을 수행하고 결과를 보고한다:

1. **JS 문법 검증 (4개 파일 전수)**:
   - `node --check "src\chibi-characters.js"`
   - `node --check "src\engine.js"`
   - `node --check "src\entities.js"`
   - `node --check "src\gameplay.js"`
2. **r128 금지 API 검사**:
   - `src\` 폴더 전체에서 `CapsuleGeometry` 검색 결과가 `0건`인지 확인.
3. **핵심 DOM ID 및 기존 기능 보존 확인**:
   - `index.html`에 `ui-gems`, `ui-dim1`, `ui-dim2`, `ui-dim3`, `ui-bag-ore`, `ui-bag-star`, `ui-res-ore`, `ui-res-stardust`, `ui-res-gold`, `ui-res-crystal`, `req-building-modal`, `btn-retry-wave`가 모두 존재하는지 확인.
   - `index.html`의 스크립트/스타일 캐시 쿼리(`?v=...`) 버전을 최신값(예: `?v=20261205r1`)으로 갱신해 브라우저 캐시 충돌을 방지한다.

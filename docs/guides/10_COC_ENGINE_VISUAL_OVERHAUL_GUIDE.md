# Guide 10 — Clash of Clans 디오라마급 3D 비주얼 엔진 개편 코드 기획서 (Hydrogen 실행용)

> **목적**: 본 문서는 레퍼런스 스크린샷(Clash of Clans 본진 & 장인기지) 수준의 **입체감·재질감·조명·조형 디테일·시인성**을 현재 Three.js r128 WebGL1 엔진에서 **모바일 60fps(ANR 제로)** 를 유지하며 구현하기 위한 **완전 상세 코드 기획서**이다.
> **실행 모델 안내**: 코드 수정은 Phase 1 → Phase 6 순서대로 순차 구현하며, 각 Phase 완료 시 `node --check` 및 오프라인 베이커 실행으로 검증한다.

---

## 0. 레퍼런스 분석 & 현재 엔진의 6대 시각적 격차 (Gap Diagnosis)

| 시각 요소 | 현재 엔진의 한계 | 레퍼런스(CoC) 퀄리티 핵심 원리 | 개선 해법 (Phase) |
|---|---|---|---|
| **1. 재질 & 금속감** | 건물 대부분이 단색 `MeshToonMaterial` + 두꺼운 검은 외곽선(`addOutlinedMesh scale 1.07`)으로 장난감처럼 평면적. 모바일에서는 `scene.environment`가 꺼져 금속이 검게 죽음 | **핸드페인팅 알베도 + 범프/러프니스 PBR**, 검은 외곽선 대신 **물리적 모따기(Bevel)·리벳·볼트·밧줄 매듭**, 모든 기기에서 은은한 스튜디오 환경 반사(IBL) | **Phase 1 & 2** (512px PBR 텍스처 베이커 v2 + 경량 64px 모바일 IBL + `makeStylizedPbrMat`) |
| **2. 바닥 & 그리드** | 단순 단색 벽돌/격자, 외곽과 마을 경계에 3D 입체 성벽/울타리 부재 | **미세한 체크무늬 2톤 잔디 타일 + 대각선 풀잎 브러시 스트로크** + 구역을 감싸는 **두툼한 모따기 석재 성벽(금색 하단 트림) & 밧줄 묶인 통나무 목책** | **Phase 1 & 3** (체크무늬 세이지 잔디 + `THREE.InstancedMesh` 성벽/목책) |
| **3. 조명 & 그림자** | 그림자 영역(`SHADOW_FRUSTUM_HALF = 36`)이 너무 넓어 그림자가 뭉개짐. `FOV 44°`로 원근 왜곡이 큼 | **망원 디오라마 카메라(`FOV 30°`)** 로 수직선이 곧게 서는 미니어처 감성 + 카메라 추적 **타이트 그림자(`±22m`, 텍셀 스냅)** + 진한 **Contact AO** | **Phase 2** (`src/engine.js` 카메라·그림자·조명·블룸 리마스터) |
| **4. 건물 조형 밀도** | `gold_kiln`이 보라색 `cutter` 박스, `star_crystal_workshop`이 일반 `cauldron`, `star_gold_mixer`가 단순 실린더 | **부품 밀도 5배 상승**: 톱니바퀴 3연동, 겹쳐진 원목 판자 지붕, 아치형 화덕 내부 발광, 투명 유리 탱크 속 일렁이는 액체 + 휘어진 강철 파이프, 용암이 스며 나오는 팔각 용광로 | **Phase 4** (`src/buildings-coc.js` 신설, 6대 건물 전면 리모델링) |
| **5. UI 배지 & 피드백** | 직사각 다크 배너 위주, 수거 가능 상태를 직관적으로 알리는 말풍선 핀 부재 | **말풍선 자원 핀(Icon Bubble Pin)** (수거 가능 시 통통 튀는 글로시 핀) + **방패형 레벨 배지 `[Lv.2]`** + **타일 내 초대형 자원 아이콘·숫자** | **Phase 5** (`src/entities.js`, `src/gameplay.js` UI 리마스터) |
| **6. 모바일 성능** | 조형 부품이 늘어나면 드로우콜 급증 위험 | 성벽·목책·풀숲·기둥은 **`THREE.InstancedMesh`** 로 3~4 드로우콜 처리, 건물 공용 부품은 `cachedGeo` + 공유 PBR 재질, `PointLight` 0개 유지 | **전 Phase 공통** (드로우콜 목표 `< 140`, 모바일 60fps 유지) |

---

## 1. Phase 1 — 오프라인 512px PBR 텍스처 아틀라스 베이커 v2 (`scripts/bake_coc_textures.js`)

기존 `scripts/bake_coc_textures.js` (256px 5종)를 **512×512 (또는 256×256 경량 최적화) 9종 PBR 맵 세트**로 업그레이드하고 `node scripts/bake_coc_textures.js`를 실행해 `src/coc-textures-bundle.js`를 재생성한다.

### 1.1 신규 생성 텍스처 목록 (`window.COC_TEXTURES_BUNDLE`)

| 키 이름 | 해상도 | 용도 및 생성 알고리즘 (Pure Node.js) |
|---|---|---|
| `coc_grass_checker` | `512×512` | **레퍼런스 핵심!** 4×4 서브타일 체크무늬 명도차(±5%, 저채도 눈 편한 세이지-올리브 톤 `#4f6b48` / `#597551`) + 방향성 있는 미세 대각선 잔디 붓터치(Anisotropic FBM) + 미세 클로버/들꽃 점 |
| `coc_stone_albedo` | `512×512` | 따뜻한 그레이-샌드스톤 엇갈린 석재 블록(`#7c776e`~`#8b857b`), 각 블록마다 4px 어두운 줄눈(AO) + 상단 좌측 따뜻한 베벨 하이라이트 + 미세 석재 크랙 |
| `coc_stone_bump` | `256×256` | `coc_stone_albedo`와 UV 100% 일치하는 높이맵(줄눈=0, 블록 상면=220~255, 모서리 경사 그라데이션). `MeshStandardMaterial.bumpMap` 연결 |
| `coc_wood_plank` | `256×256` | 장인기지 지붕/목책용 따뜻한 허니-오크 판자(`#b6793b`~`#8d5724`), 판자 이음새(dark seam) + 가로 나뭇결 FBM + 양 끝 어두운 철제 못(nail head) 도트 |
| `coc_wood_bump` | `256×256` | 판자 이음새와 나뭇결 요철 높이맵 (`bumpScale: 0.035`) |
| `coc_forged_iron` | `256×256` | 용광로·톱니바퀴·파이프용 단조 건메탈(`#474c5c`~`#5d6375`), 미세 해머드(hammered) 노이즈 + 테두리 밝은 마모 하이라이트(Edge Wear) |
| `coc_brushed_gold` | `256×256` | CoC 특유의 따스한 새틴 골드(`#dba33a`~`#f5cf6b`), 미세 브러시드 스트로크 + 리벳 디테일 |
| `coc_lava_magma` | `256×256` | 금 가마 하부 용암용 균열 마그마(어두운 현무암 크러스트 `#2a1818` 사이로 `#ff4500` → `#ffae00` → `#fff3a0` 발광 균열) |
| `coc_contact_ao` | `256×256` | 기존 원형 Radial Contact AO 유지 + 신규 `coc_contact_ao_rect` (`256×256`, 둥근 사각 건물/성벽 바닥용 부드러운 접지 그림자) |

### 1.2 눈 편안한 저채도 조율 원칙 (Guide 09 계승)
- 레퍼런스 1번의 선명한 디테일과 레퍼런스 2번의 **눈이 편안한 차분한 황혼/세이지 톤**을 결합한다.
- 잔디 채도(Saturation)는 32~42% 이하로 억제하고, 석재 명도는 50~60% 구간에 맞춰 장시간 플레이 시 눈부심이 없게 한다.

---

## 2. Phase 2 — 엔진 렌더링 파이프라인 리마스터 (`src/engine.js` & `src/vendor/ArcaneBloomComposer.js`)

### 2.1 모든 기기(모바일 포함)용 초경량 프로시저럴 스튜디오 IBL (`createProceduralEnvMap`)
현재 `src/engine.js` L789의 `if (!IS_MOBILE && THREE.RoomEnvironment ...)` 때문에 모바일에서 `MeshStandardMaterial` 금속이 어둡게 죽는 치명적 문제를 해결한다.

- **구현 위치**: `src/engine.js` `init()` 내부
- **구현 방식**:
  1. `128 × 64` 2D `<canvas>`에 스튜디오 Equirectangular 환경맵을 1회 그린다:
     - 상단 천정(0~35%): 부드러운 미스트 스카이 `#b8d0e0`
     - 좌상단 키 라이트 핫스팟(방사형 그라데이션): 따뜻한 크림 화이트 `#fff6dc` (금속에 CoC 특유의 선명한 하이라이트 생성!)
     - 지평선(45~55%): 차분한 라벤더-그레이 `#7b8999`
     - 하단 지면 반사(55~100%): 세이지 모스 `#4a5e48`
  2. `tex.mapping = THREE.EquirectangularReflectionMapping;` 설정 후 `PMREMGenerator.fromEquirectangular(tex).texture`를 `scene.environment`에 할당하고 즉시 `pmrem.dispose()` / `tex.dispose()` 실행.
  3. **소요 시간**: 모바일 기준 `< 4ms`, 이후 매 프레임 비용 **0ms**로 모든 금속·유리·석재에 입체적 반사광 부여!

### 2.2 망원 디오라마 카메라 & 카메라 기준 입력 투영 (`src/engine.js`, `src/gameplay.js`)
- **카메라 설정 (`src/engine.js`)**:
  - `CAM_FOV = 30` (기존 `44` → `30`으로 축소해 원근 왜곡을 제거하고 Clash of Clans의 깔끔한 미니어처/아이소메트릭 느낌 확보)
  - `CAM_OFFSET = new THREE.Vector3(-4.5, 29.5, 26.5)` — 살짝 좌측(`x: -4.5`)에서 대각선 3/4 각도로 내려다보게 설정!
    - **효과**: 정면만 보이던 건물들의 **좌측 측면(톱니바퀴, 굴뚝, 파이프, 베벨 두께)이 함께 노출**되어 레퍼런스 스크린샷과 같은 3D 입체감이 즉시 살아난다!
    - **시야 폭 유지**: `FOV 30°`, 거리 `~40m`에서 가로/세로 가시 범위가 기존 `FOV 44°`, 거리 `~28m`와 거의 동일(`tan(15°)×40 ≈ 10.7m` vs `tan(22°)×28 ≈ 11.3m`)하므로 기존 맵 배치와 100% 호환!
    - `x = -4.5`는 수평 각도 약 `9.6°`의 완만한 3/4 틸트이므로, 기존 WASD/조이스틱 조작감에 이질감이 없다.

### 2.3 카메라 추적 텍셀-스냅 고선명 그림자 (`src/engine.js`)
- 현재 `SHADOW_FRUSTUM_HALF = 36` (`72m × 72m`에 `1024px` → 픽셀당 `7cm`로 흐릿함)을 **`SHADOW_FRUSTUM_HALF = 20`** (`40m × 40m` → 픽셀당 `3.9cm`, **선명도 3.2배 향상!**)으로 좁힌다.
- `update()`에서 `dirLight`가 `camTarget`을 따라가되, 그림자 떨림(Shadow Swimming)을 방지하기 위해 텍셀 크기(`worldUnitsPerTexel = 40 / shadowRes`) 단위로 좌표를 스냅한다:
  ```js
  const texel = (SHADOW_FRUSTUM_HALF * 2) / (IS_MOBILE ? 1024 : 2048);
  const sx = Math.round(camTarget.x / texel) * texel;
  const sz = Math.round(camTarget.z / texel) * texel;
  dirLight.position.set(sx - 15, 30, sz + 14);
  dirLight.target.position.set(sx, 0, sz);
  dirLight.target.updateMatrixWorld();
  ```
- **조명 밸런스**:
  - `HemisphereLight(0xeaf0f5, 0x4b5e47, 0.78)` — 부드러운 하늘광 + 세이지 바닥 바운스
  - `DirectionalLight(0xfff1d6, 1.28)` — 좌상단에서 떨어지는 따뜻한 주광 (건물 우하단으로 선명한 CoC 그림자 생성)
  - `rimLight`: `DirectionalLight(0x93b7d8, 0.36)` — 우후방 차가운 림라이트 (건물 실루엣 분리)
  - `dirLight.shadow.bias = -0.0005`, `dirLight.shadow.normalBias = 0.03` (Three.js r128 지원 시)으로 셀프 섀도잉 아티팩트 제거.

### 2.4 Selective Bloom 정밀 튜닝 (`src/vendor/ArcaneBloomComposer.js` & `src/engine.js`)
- `threshold: 0.84`, `strength: 0.38`, `radius: 0.45`로 조정.
- 일반 잔디·석재·목재·UI에는 블룸이 번지지 않고, **용광로 마그마(`emissiveIntensity: 1.4`), 별가루 유리 탱크 액체(`1.2`), 연구실 차원 오브(`1.3`), 가로등 유리(`1.1`), 현자의 돌 코어(`1.4`)** 만 은은하게 발광한다.

---

## 3. Phase 3 — 바닥 타일 & Instanced CoC 성벽 · 목책 조경 (`src/engine.js`)

### 3.1 바닥 텍스처 업그레이드 (`buildEnvironmentFloor`)
1. **외곽 초원 (`meadow`)**:
   - `getCocTexture("coc_grass_checker", 22, 22)` 적용 (`PlaneGeometry(180, 180)`).
   - 2톤 체크무늬 잔디 타일이 맵 전체에 깔끔한 그리드 감각을 제공한다.
2. **마을 석재 마당 (`topMesh`)**:
   - `makeCompoundFloorTexture()` 위에 `coc_stone_albedo` + `coc_stone_bump`(`bumpScale: 0.035`)를 타일링 적용하고, 그 위에 십자 사암 도로·구역 룬 문양만 반투명 오버레이로 그려 석재 입체 질감을 극대화한다.
   - `deckMat`: `MeshStandardMaterial({ map: compTex, bumpMap: stoneBump, bumpScale: 0.03, roughness: 0.82, metalness: 0.05 })`.

### 3.2 `THREE.InstancedMesh` 기반 CoC 스타일 성벽 & 통나무 목책 (`populateGlbScenery`)
레퍼런스 1번(모따기 석재 성벽 + 금색 하단 트림)과 레퍼런스 2번(밧줄 묶인 통나무 목책 + 뾰족한 기둥)을 **단 4개의 `InstancedMesh` 드로우콜**로 마을 외곽과 채집장 경계에 둘러싼다!

1. **마을 외곽 북·서·동쪽 CoC 석재 성벽 (`InstancedMesh` 2개: 석재 블록 + 금색 하단 띠)**:
   - 배치 경로(입구 제외):
     - 북쪽 벽 (`z = -16.2`, `x = -17.5 ~ +17.5`, 1.4m 간격)
     - 서쪽 벽 (`x = -18.2`, `z = -15.5 ~ +11.5`, 1.4m 간격)
     - 동쪽 벽 (`x = +18.2`, `z = -15.5 ~ -5.2` 및 `z = +5.2 ~ +11.5` — 동쪽 성문 통로 `|z| < 5.2` 완전 개방!)
     - 남쪽 벽 (`z = +12.2`, `x = -17.5 ~ -3.2` 및 `x = +3.2 ~ +17.5` — 남쪽 채집 통로 `|x| < 3.2` 완전 개방!)
   - **블록 조형**: 하단 금색 모따기 베이스(`BoxGeometry(1.38, 0.28, 0.86)`, `coc_brushed_gold`) + 상단 회백색 베벨 성벽 블록(`BoxGeometry(1.26, 0.92, 0.72)`, `coc_stone_albedo` + `bumpMap`) + 코너마다 높이를 1.25배 키운 **코너 요새 기둥(Corner Pillar)** + 바닥 Contact AO 스트립!
2. **남쪽 채집장(광석/별가루) 외곽 장인기지 통나무 목책 (`InstancedMesh` 2개: 통나무 기둥 + 가로 밧줄/레일)**:
   - 배치 경로: 남서쪽 광석 채집장(`x = -13.1`, `z = 10.6..18.2` 및 남단 `z = 18.4`) & 남동쪽 별가루 채집장(`x = +12.6`, `z = 10.6..18.2` 및 남단 `z = 18.4`). 북쪽 진입면(`z = 10.4`)은 완전 개방해 이동을 전혀 막지 않는다!
   - **조형**: 끝이 뾰족하게 깎인 통나무 기둥(`CylinderGeometry(0.18, 0.22, 0.95, 6)` + 상단 원뿔 캡 `ConeGeometry(0.19, 0.28, 6)`, `coc_wood_plank`) + 기둥을 잇는 가로 목재 빔 & 황갈색 밧줄 매듭!
3. **기존 연금술사 마을 소품 고도화**:
   - 8개 랜턴 가로등·8개 약초 화단·4개 오크통 코너에 `coc_wood_plank`, `coc_forged_iron`, `coc_stone_albedo` PBR 재질 + `addContactAO` 적용.

---

## 4. Phase 4 — 6대 건물 CoC 디오라마 리모델링 (`src/buildings-coc.js` 신설)

> **모듈 분리 원칙**: `src/chibi-characters.js`가 이미 3,000줄 이상으로 비대하므로, 건물 전용 디오라마 빌더 모듈 **`src/buildings-coc.js`** (`window.CocBuildings`)를 새로 만들고 `index.html`에서 `entities.js` 직전에 로드한다. `entities.js`와 `gameplay.js`는 기존 API 시그니처를 그대로 유지하면서 내부 구현을 `window.CocBuildings`로 위임한다.

### 4.1 공용 스타일라이즈드 PBR 재질 & 건축 부품 헬퍼 (`src/buildings-coc.js`)
- **건물에는 `addOutlinedMesh` 검은 외곽선을 사용하지 않는다!** 대신 실제 3D 베벨·단차·리벳·어두운 틈새·Contact AO로 선명한 실루엣을 만든다. (캐릭터·요정·몬스터에만 기존 툰 외곽선 유지 → **CoC 특유의 배경-유닛 분리감 극대화!**)
- **공용 재질 팩토리 `getMat(kind)`** (전부 캐시 공유):
  - `stone`: `MeshStandardMaterial({ color: 0xddd8ce, map: coc_stone_albedo, bumpMap: coc_stone_bump, bumpScale: 0.04, roughness: 0.84, metalness: 0.05 })`
  - `darkStone`: `color: 0x4b4a58`, `coc_stone_albedo` + `bumpMap`, `roughness: 0.80`
  - `wood`: `color: 0xffffff, map: coc_wood_plank, bumpMap: coc_wood_bump, bumpScale: 0.035, roughness: 0.72, metalness: 0.04`
  - `darkWood`: `color: 0x8b6b52, map: coc_wood_plank, roughness: 0.78`
  - `iron`: `color: 0xffffff, map: coc_forged_iron, roughness: 0.42, metalness: 0.72`
  - `gold`: `color: 0xffffff, map: coc_brushed_gold, roughness: 0.28, metalness: 0.86`
  - `rope`: `color: 0xc9a36a, roughness: 0.90, metalness: 0.0`
  - `glass`: `MeshStandardMaterial({ color: 0xe6f7ff, transparent: true, opacity: 0.34, roughness: 0.08, metalness: 0.15, depthWrite: false })`
  - `lava`: `MeshStandardMaterial({ color: 0xff7b00, map: coc_lava_magma, emissive: 0xff5500, emissiveMap: coc_lava_magma, emissiveIntensity: 1.45, roughness: 0.4 })`
- **공용 건축 프리미티브 빌더 6종** (전부 `cachedGeo` 공유):
  1. `buildSteppedPlinth(w, d, h, accentMat)`: 2단 계단형 석재 기단 + 4코너 쇠장식 볼트 + 바닥 사각 Contact AO (`addContactAO`).
  2. `buildCogwheel(outerR, thickness, teethCount, mat)`: `THREE.Shape` + `THREE.ExtrudeGeometry`로 실제 톱니가 깎인 3D 기어(애니메이션 회전 지원!).
  3. `buildGlassLiquidTank(r, h, liquidHex, emissiveHex)`: 상하 황금 링 칼라 + 4개 수직 황금 지지대 + 투명 유리 실린더 + 내부 발광 액체 실린더 + 떠오르는 기포 4개.
  4. `buildBentPipe(points, radius, mat)`: `THREE.CatmullRomCurve3` + `THREE.TubeGeometry`로 휘어진 강철/구리 파이프 + 연결부 플랜지 링(`TorusGeometry`).
  5. `buildPlankRoof(w, d, pitchAngle, matWood, matTrim)`: 5~7장의 겹쳐진 원목 판자가 입체 단차를 이루는 박공지붕 + 용마루 철제 보강대.
  6. `buildRivetBand(radius, y, count, mat)`: 실린더/기계 몸체 둘레에 8~12개 작은 3D 구형 리벳 배치.

### 4.2 6대 핵심 건물 1:1 레퍼런스 설계 명세

| 건물 ID | 게임 내 역할 | 레퍼런스 모델 | 핵심 3D 조형 & 가동 애니메이션 명세 |
|---|---|---|---|
| **`ore_market`** | 원석 교역소 | **스크린샷 #2 좌상단 장인 목공소** | ① 2단 석재 기단 + 어두운 아치형 화덕 입구(안쪽 따뜻한 주황빛 발광 바닥) ② 겹쳐진 허니-오크 원목 판자 경사 지붕 + 지붕 위 **교차된 곡괭이 & 망치 목재 문양** ③ 뒤쪽 석재 **쌍굴뚝 2개** ④ 우측 외벽에 **3연동 블루-스틸 톱니바퀴(`buildCogwheel`)** 천천히 맞물려 회전 ⑤ 앞쪽 원석 진열대 (`stockAnchor`) |
| **`gold_kiln`** | 금 나와라 뚝딱 가마 | **스크린샷 #2 중앙 용암 용광로** | ① 거대한 **톱니바퀴형 석재 기단** + 기단 틈새와 하부에서 새어 나오는 **균열 용암 풀(`lava` 재질)** ② 중앙의 **팔각 경사 단조 철제 용광로(`CylinderGeometry(0.62, 1.05, 1.45, 8)`)** + 볼트/리벳 링 ③ 꼭대기 분화구 속 **이글거리는 황금-용암 코어** + 측면 송풍 파이프(`buildBentPipe`) ④ 가동 시 용암 밝기 맥동 + 주황 불티(ember) 상승 + 측면 풀무/기어 회전 |
| **`star_crystal_workshop`** | 별가루 뭉치기 공방 | **스크린샷 #2 우하단 엘릭서 정제기** | ① 팔각 목재·황금 단차 받침대 + 4코너 황금 볼트 ② 중앙 **대형 투명 유리 탱크(`buildGlassLiquidTank`)** 안에 보라-시안 별빛 액체 출렁임 + 내부 기포 상승 ③ 상단 황금 압력 밸브 + 좌측으로 크게 휘어 바닥으로 꽂히는 **강철 펌프 파이프(`buildBentPipe`)** ④ 측면 소형 구리 굴뚝 + 회전 톱니바퀴(가동 시 액체 수위/기포 속도 증가) |
| **`star_gold_mixer`** | 우주최강 금별 믹서기 | **스크린샷 #1 좌측 다크엘릭서 정제기 + 드릴** | ① 중후한 다크-슬레이트 석재 기단 + 전면 기어/볼트 프레임 ② **브러시드 골드 아머 프레임**으로 감싼 대형 원통 반응로 + **이중 유리창**(좌 황금 용액 / 우 별빛 결정 용액) ③ 상단에서 아치형으로 굽어지는 **굵은 강철 증기 파이프** + 측면 회전 기어 2개 ④ 정면/상단 중앙에 **진홍빛 현자의 돌 코어**가 가동 시 고속 회전·발광 |
| **`energy_lab`** | 몽글몽글 차원 에너지 연구실 (Lv.1~5) | **스크린샷 #1 우측 마법사 타워 + 엘릭서 탱크** | ① 어두운 보라-흑요석 암반 기단 + **6각 블루-슬레이트 룬 석탑** + 금빛 모서리 기둥 ② 탑 꼭대기를 감싸는 **대형 투명 유리 구체(Dome)** 속 회전하는 차원 에너지 코어 (Lv.1~2 보라 오브 → Lv.3~4 시안 볼텍스 → Lv.5 황금 성운 태양) ③ 주변을 공전하는 **브러시드 골드 혼천의(Astrolabe) 링 2겹** (레벨업 시 링 개수·발광·석탑 황금 장식 단계별 진화!) |
| **`fairy_shrine`** | 요정 소환소 | **스크린샷 #2 좌하단 테슬라 목조 타워** | ① 석재 기단 위 **4주식 경사 목조 A-프레임 타워** + 기둥 교차부 **황갈색 밧줄 매듭(`TorusGeometry` 3겹)** ② 내부 하단 **금실 감긴 마법 코일 2개** ③ 상단 **황금 첨탑(Spire)** 끝에 떠서 회전하는 **파스텔 크리스탈 프리즘**(요정 소환 수에 따라 주변 미니 반딧불 궤도 증가) |

- **동쪽 수호 성벽 (`createVillageGate`)도 CoC 성문 스타일로 보강**:
  - 2개의 두툼한 모따기 석재 망루 + 금색 띠 + 철제 격자 성문(Portcullis) + 양쪽 화로(Brazier) 불꽃.

---

## 5. Phase 5 — CoC 스타일 글로시 UI 핀 · 방패 배지 · 타일 정돈 (`src/entities.js`, `src/gameplay.js`)

### 5.1 수거 가능 상태 "통통 튀는 글로시 말풍선 핀" (`createCollectPinSprite`)
레퍼런스 1번 중앙의 **다크 엘릭서 물방울 말풍선 핀**처럼, 생산 완료된 자원이 쌓여 있을 때 플레이어가 즉시 눈치채도록 출력 타일 위에 띄운다.

- **디자인 규격 (`drawCollectPinCanvas`, `160 × 180` 캔버스)**:
  - 둥근 정사각 말풍선 + 하단 뾰족 꼬리(`▼`)
  - 두꺼운 다크 아웃라인(`#1a1423`, `lineWidth: 10`) + 상단 유리 광택 하이라이트(Glossy Top Band)
  - 배경색: 캐시(`#22c55e`), 금(`#f59e0b`), 별빛 결정(`#0ea5e9`), 현자의 돌(`#f43f5e`), 차원 에너지(`#a855f7`/`#38bdf8`/`#eab308`)
  - 중앙에 큼직한 자원 아이콘 + 우하단 굵은 숫자 뱃지(예: `×3`, `💵150`)
- **애니메이션**: `outCount > 0` (또는 `labStored > 0`, `cash > 0`)일 때 `visible = true`로 켜지고 `y = baseY + Math.abs(Math.sin(time * 4.2)) * 0.24`로 통통 튀며 시선을 끈다!

### 5.2 건물 위 아기자기한 CoC 리본·방패 명패 (`drawOverheadBannerCanvas` v2)
- 레퍼런스 2번의 **`[8]` 방패 레벨 칩** 스타일을 적용한다:
  - 건물 상단 표지판 좌측에 **작은 성채/방패 모양 레벨 칩**(`Lv.1`, `미건설` 등)을 붙이고, 우측에 따뜻한 목재/슬레이트 리본으로 짧은 건물명을 표기.
  - 기존보다 크기를 살짝 컴팩트하게(`w: 3.1~3.8`, `h: 0.74`) 다듬어 3D 건물 조형 디테일(지붕, 톱니바퀴, 유리 탱크)을 가리지 않도록 높이(`y = 3.5~4.2m`)를 미세 조정한다.

### 5.3 바닥 스텝 타일 (`drawStepPadCanvas`) — 석재 상감(Inlaid Stone) 룩
- 기존 평면 다크 사각형 대신, **석재 테두리 + 안쪽 움푹 파인 슬레이트 홈 + 초대형 자원 아이콘·숫자(`52~68px`)** 만 깔끔하게 표시해 새로 바뀐 CoC 석재/잔디 바닥 위에 자연스럽게 녹아들게 한다.

---

## 6. Phase 6 — 구현 순서, 파일 변경 목록 & 검증 체크리스트 (Hydrogen 실행 플로우)

### 6.1 변경/신규 파일 맵

| 순서 | 파일 경로 | 작업 유형 | 핵심 내용 |
|---|---|---|---|
| **1** | `scripts/bake_coc_textures.js` | 수정 후 실행 | 9종 PBR 텍스처(`coc_grass_checker`, `coc_stone_albedo/bump`, `coc_wood_plank/bump`, `coc_forged_iron`, `coc_brushed_gold`, `coc_lava_magma`, `coc_contact_ao_rect`) 베이킹 → `src/coc-textures-bundle.js` 갱신 |
| **2** | `src/engine.js` | 수정 | `createProceduralEnvMap` (모바일 포함 IBL), `CAM_FOV = 30` & 3/4 `CAM_OFFSET (-4.5, 29.5, 26.5)`, 텍셀 스냅 그림자(`SHADOW_FRUSTUM_HALF = 20`), 체크무늬 잔디·범프 석재 바닥, `InstancedMesh` CoC 석재 성벽 & 통나무 목책 + PBR 마을 소품 |
| **3** | `src/vendor/ArcaneBloomComposer.js` | 미세 조정 | `threshold: 0.84`, `strength: 0.38` 기본값 보정 (발광부만 선명하게 블룸) |
| **4** | `src/buildings-coc.js` | **신규 작성** | `window.CocBuildings`: 공용 PBR 재질, 6종 건축 프리미티브(`buildCogwheel`, `buildGlassLiquidTank`, `buildBentPipe`, `buildPlankRoof` 등), 6대 건물 디오라마 빌더 + 가동 애니메이션 |
| **5** | `src/entities.js` | 수정 | `createSalesStall`/`createProductionMachine`/`createCategoryBuilding`을 `window.CocBuildings`로 위임, `createCollectPinSprite` 추가, CoC 방패형 명패 및 석재 상감 스텝 패드 디자인 반영 |
| **6** | `src/gameplay.js` | 수정 | 6대 건물 전용 타입 매핑(`ore_market`, `gold_kiln`, `star_crystal_workshop`, `star_gold_mixer`, `energy_lab`, `fairy_shrine`), 수거 가능 출력 타일에 통통 튀는 `collectPin` 연동 |
| **7** | `index.html` | 수정 | `src/buildings-coc.js` 스크립트 태그 추가(`chibi-characters.js` 뒤, `entities.js` 앞) 및 전체 `?v=20261206c` 캐시 무효화 |

### 6.2 모바일 60fps & 무결성 검증 체크리스트
1. **베이커 실행**: `node scripts/bake_coc_textures.js` → exit code 0 및 `src/coc-textures-bundle.js`에 9개 키 모두 존재 확인.
2. **문법 검증**: `node --check src/engine.js src/buildings-coc.js src/entities.js src/gameplay.js src/vendor/ArcaneBloomComposer.js` → 전부 exit code 0.
3. **성능 가드레일 확인**:
   - `PointLight` 신규 추가 **0개** 확인 (`Select-String PointLight`).
   - 외곽 성벽·목책이 개별 `Mesh` 루프가 아닌 **`THREE.InstancedMesh`** 로 생성되는지 확인.
   - `scene.environment`가 모바일 분기(`!IS_MOBILE`) 없이 모든 기기에서 1회 `PMREMGenerator`로 생성 후 즉시 `dispose()` 되는지 확인.
4. **동선 충돌 확인**:
   - 동쪽 성문 통로(`x = 18.2, |z| < 5.2`)와 남쪽 채집장 진입로(`z = 12.2, |x| < 3.2`)가 성벽/목책에 막히지 않는지 좌표 검증.
   - 기존 `gameplay.js`의 `syncBuildingVisibility()`, `animateProductionMachine()`, `updateAlchemyLabTier()`, `triggerBuildingPopIn()`, `pedestal`, `outTile`, `inPallet`, `banner` 참조 프로퍼티가 모두 호환 반환되는지 확인.
5. **실제 브라우저 시각 확인**: 로컬 서버로 열어 데스크톱(모바일 프레임 `390×844`)에서 체크무늬 잔디, 3/4 입체 건물, 회전 톱니바퀴·용암·유리 탱크 액체, 말풍선 수거 핀, 타일 초대형 숫자 가독성을 최종 검수한다.

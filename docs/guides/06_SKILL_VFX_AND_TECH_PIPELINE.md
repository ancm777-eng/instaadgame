# Guide 06 — 1~6단계 스킬 공격 VFX & Node.js·GLSL·HDR Bloom 그래픽 파이프라인 명세서

> **문서 목적**: 본 문서는 현재 게임에서 몬스터 공격 시 단순 링·점 몇 개만 나와 각 스킬의 개성과 타격감이 느껴지지 않는 문제를 근본 해결하고, **Node.js 오프라인 SDF·노이즈 베이킹 파이프라인 + Custom GLSL 셰이더 + HDR Selective Bloom 포스트프로세싱**을 도입해 전체 그래픽과 1~6단계 스킬 연출을 압도적으로 업그레이드하기 위한 구현 명세서이다.

---

## 0. 원인 진단 & 도입 기술 스택 요약

### 0.1 기존 코드에서 스킬 공격 이펙트가 안 보였던 이유
1. **영웅→몬스터 발사 궤적 부재**: 영웅은 성문 안쪽(`x ≈ 5~17`)에서 공격하고 몬스터는 성문 바깥(`x ≈ 19~35`)에 있는데, 영웅에서 몬스터로 날아가는 투사체·회오리·레이저가 없어 허공에 팔만 휘두르고 몬스터 HP만 줄어듦 (`runtime.projectiles` 미사용).
2. **단계별 조형 미구현**: `castEvolvedSkill()`이 1~6단계 모두 똑같은 `RingGeometry` 도넛과 작은 구체 파편(`spawnBurstVfx`)만 호출해 마법진 문양, 3D 황금 기어, 프리즘 레이저 폭격, 차원의 문·빛기둥, 3축 입체 마법진·미니 우주가 전혀 나타나지 않음.
3. **몬스터 피격 피드백 부재**: 몬스터가 데미지를 입어도 데미지 숫자 플로팅이나 피격 바운스 연출이 없음.
4. **발광(Bloom) 및 셰이더 부재**: 단순 `MeshBasicMaterial` 단색 도형만 사용해 마법 에너지 특유의 백열 코어와 네온 빛 번짐(HDR Bloom)이 없음.

### 0.2 도입할 핵심 그래픽 기술 4종 (GitHub Pages 정적 배포 100% 호환)
1. **Node.js 오프라인 SDF & FBM 텍스처 베이커 (`scripts/bake_vfx_assets.js`)**:
   - 외부 무거운 네이티브 패키지 없이 순수 Node.js(`node:fs`, `node:zlib`) 수학 연산(2D Signed Distance Field + Subpixel Anti-aliasing + Tileable Fractal Brownian Motion Noise)으로 고해상도 마법진 3종·심리스 플라즈마 노이즈·스타 플레어 PNG와 번들(`src/vfx-bundle.js`)을 사전 생성한다.
2. **Half-Res HDR Threshold Bloom 컴포저 (`src/vendor/ArcaneBloomComposer.js`)**:
   - Three.js `r128`의 `WebGLRenderTarget` 핑퐁 버퍼 + High-Pass Luminance 추출 GLSL + Separable 9-Tap Kawase/Gaussian Blur GLSL + Additive Composite 패스를 단일 경량 모듈로 구현해, 어두운 배경은 선명하게 유지하면서 **마법진·스킬 빔·크리스탈·가로등만 영롱하게 빛 번짐(Bloom)** 이 일어나게 한다.
3. **Custom GLSL `THREE.ShaderMaterial` 3종 (`src/skill-vfx.js`)**:
   - `PlasmaBeamShader`: 프레넬(Fresnel) 백열 코어 + FBM 노이즈 상하 고속 스크롤링 레이저/빛기둥.
   - `DimensionalVortexShader`: 극좌표 스파이럴 왜곡 차원의 문(Portal) 소용돌이.
   - `SupernovaDomeShader`: 6단계 창세 초신성 구형 충격파 & 은하 프리즘 파동.
4. **전담 스킬 VFX 시스템 & 타격 피드백 (`src/skill-vfx.js` + `src/gameplay.js`)**:
   - 1~6단계 각기 완전히 다른 3D 조형·발사 궤적·착탄 연출과 몬스터 피격 바운스 + 데미지 플로팅 숫자를 구현한다.

---

## 0.3 구현 절대 가드레일 (필독!)

1. **Three.js `r128` 호환성 엄수**:
   - `THREE.CapsuleGeometry` 등 r128 미지원 API 절대 사용 금지.
   - GLSL 셰이더 작성 시 WebGL1/GLSL ES 1.00 기본 문법(`varying`, `attribute`, `texture2D`, `gl_FragColor`)을 사용해 모든 모바일/데스크톱 브라우저의 Three.js `r128` `ShaderMaterial`에서 100% 컴파일되도록 한다 (`#version 300 es` 금지).
2. **외부 npm 패키지 추가 설치 금지**:
   - Node.js 스크립트(`scripts/bake_vfx_assets.js`)는 반드시 Node 기본 내장 모듈(`node:fs`, `node:path`, `node:zlib`)만 사용해 의존성 문제 없이 즉시 실행(`node scripts/bake_vfx_assets.js`)되게 한다 (기존 `scripts/generate_3d_assets.js`의 순수 PNG 인코더 방식 참조).
3. **기존 게임플레이·UI·일시정지 로직 보존**:
   - `state` 구조, 건물 위치(`star_gold_mixer: { x: 7.2, z: -3.8 }` 포함), 요정 교역소 직행·수금, 스텝 패드 메뉴 하이라이트, 패배 복귀, 일시정지(`isGamePaused`), 상위 자원 생산 건물 팝업(`#req-building-modal`), 모든 기존 DOM `id`를 절대 변경·훼손하지 않는다.
   - 일시정지 중에는 `SkillVFX.update(dt)`도 함께 정지되어야 한다(`step(dt)` 내부에서 호출).
4. **모바일 프레임 & 메모리 보호**:
   - Bloom용 `WebGLRenderTarget`은 화면 절반 해상도(`Math.max(1, Math.floor(w * 0.5))`)로 생성하며, 초기화 실패 시 자동으로 기본 `renderer.render(scene, camera)`로 폴백한다.
   - 스킬 이펙트 메쉬의 지오메트리/텍스처는 모듈 초기화 시 캐싱해 재사용하며, 수명이 끝난 그룹은 부모(`Engine.vfxGroup`)에서 즉시 제거하고 동적 생성한 uncached Material만 안전하게 정리한다.

---

## Step 1. Node.js 고해상도 SDF 마법진 & 노이즈 베이커 작성 및 실행 (`scripts/bake_vfx_assets.js`)

`scripts/bake_vfx_assets.js`를 작성하고 **반드시 `node scripts/bake_vfx_assets.js`를 직접 실행**하여 아래 파일들을 생성한다.

### 1.1 생성 대상 에셋 (PNG + JS 번들 동시 출력)
스크립트 실행 시 `assets/vfx/` 폴더에 PNG를 저장하고, 동시에 CORS/로컬 실행 호환 및 즉시 로딩을 위해 Base64 Data URL 맵을 담은 **`src/vfx-bundle.js`** (`window.VFX_BUNDLE = { ... }`)를 자동 생성한다.

1. **`elem_circle` (`512×512` RGBA)**:
   - 1·2단계 원소 마법진: 외곽 이중 링 + 내부 정사각형/마름모 교차 성진 + 동서남북 4방위 원소 심볼 원형 문양 + 반지름 방향 24개 룬 눈금 (화이트~연하늘 밝기 알파 마스크로 제작하여 런타임에 원하는 `color` 곱셈 착색 가능하게 설계).
2. **`gold_circle` (`512×512` RGBA)**:
   - 3단계 황금 연성진: 외곽 3중 동심원 + 36개 정밀 시계/기어 톱니 눈금(Gear Teeth Rim) + 내부 육망성(Hexagram: 정삼각형 2개 교차) + 연성 코어 기하학 링.
3. **`arcane_circle` (`512×512` RGBA)**:
   - 4·5·6단계 차원/창세 마법진: 팔각 성진(Octagram) + 천구 아스트롤라베 편심 궤도원 3개 + 48개 고대 아케인 룬 대시(dash) 링 + 중심 태양성(8각 별) 문양.
4. **`plasma_noise` (`256×256` RGBA, Seamless Tileable!)**:
   - 주기적 경계 조건(Periodic Boundary: `x % P, y % P`)을 적용한 4-옥타브 FBM Value/Perlin 노이즈 맵.
   - R 채널: 부드러운 저주파 플라즈마 흐름, G 채널: 고주파 에너지 줄무늬(Streaks), B 채널: 보로노이/셀룰러 스파크 패턴, A 채널: `255`. (`THREE.RepeatWrapping` 시 이음매가 전혀 없어야 함!)
5. **`star_flare` (`256×256` RGBA)**:
   - 중심 가우시안 코어 글로우 + 가로·세로 긴 아나모픽 광선(Anamorphic Cross Spike) + 대각선 45° 보조 별빛 광선.

---

## Step 2. HDR Selective Bloom 포스트프로세싱 모듈 구현 (`src/vendor/ArcaneBloomComposer.js` & `src/engine.js`)

### 2.1 `src/vendor/ArcaneBloomComposer.js` 신규 작성
`window.ArcaneBloomComposer` 클래스를 구현한다 (외부 의존성 없이 `THREE` 전역 객체만 사용):
- **생성자 `new ArcaneBloomComposer(renderer, scene, camera, opts)`**:
  - `opts`: `{ threshold: 0.72, strength: 0.62, radius: 0.5 }`
  - 풀스크린 해상도 `rtScene` (`THREE.WebGLRenderTarget`, `LinearFilter`, `RGBAFormat`, `depthBuffer: true`) 1개와 절반 해상도(`w/2, h/2`) 핑퐁 타겟 `rtPing`, `rtPong` (`depthBuffer: false`) 2개 생성.
  - 풀스크린 쿼드(`PlaneGeometry(2, 2)`) + `OrthographicCamera(-1, 1, 1, -1, 0, 1)` 구성.
  - **Pass 1 (Scene Render)**: `scene`을 `rtScene`에 렌더링.
  - **Pass 2 (Bright Pass)**: `rtScene.texture`에서 휘도(`dot(col.rgb, vec3(0.2126, 0.7152, 0.0722))`)가 `uThreshold`를 넘는 밝은 마법 이펙트·크리스탈 픽셀만 소프트 무릎(soft knee) 곡선으로 추출해 `rtPing`에 기록.
  - **Pass 3 & 4 (Separable 9-Tap Blur H & V)**: 가로 블러(`rtPing → rtPong`) 후 세로 블러(`rtPong → rtPing`)를 수행해 부드럽고 넓은 아케인 빛 번짐 생성.
  - **Pass 5 (Final Composite to Screen)**: `renderer.setRenderTarget(null)` 상태에서 원본 `rtScene.texture` + `rtPing.texture * uStrength`를 합성하고, sRGB 감마/톤 밸런스가 무너지지 않도록 원본 색감을 선명하게 유지해 화면에 출력!
- **메서드**:
  - `setSize(width, height, pixelRatio)`: 리사이즈 시 렌더 타겟 크기 안전 갱신.
  - `render()`: 예외 발생 시 자동으로 `renderer.render(scene, camera)` 호출 폴백.

### 2.2 `src/engine.js` 연동
- `init()`에서 `window.ArcaneBloomComposer`가 존재하면 `bloomComposer = new window.ArcaneBloomComposer(renderer, scene, camera, { threshold: 0.74, strength: 0.58 })`를 초기화한다.
- `resize()`에서 `if (bloomComposer) bloomComposer.setSize(w, h, renderer.getPixelRatio())` 호출.
- `render()`에서 `bloomComposer`가 정상이면 `bloomComposer.render()`를 호출하고, 없으면 기존 `renderer.render(scene, camera)`를 호출한다.

---

## Step 3. 1~6단계 전담 3D 스킬 VFX & GLSL 셰이더 모듈 구현 (`src/skill-vfx.js`)

`window.SkillVFX` 싱글톤 모듈(`init()`, `castStageSkill(stage, heroPos, targetPos, radius)`, `update(dt)`, `clearAll()`)을 작성한다.

### 3.1 내장 Custom GLSL `ShaderMaterial` 3종 (WebGL1 호환 문법 필수)
모두 `transparent: true`, `depthWrite: false`, `blending: THREE.AdditiveBlending`, `side: THREE.DoubleSide`를 기본으로 한다.
1. **`createPlasmaBeamMaterial(colorHex, coreHex)`**:
   - Uniforms: `uTime`, `uOpacity`, `uColor`, `uCoreColor`, `uNoiseTex` (`plasma_noise`, `RepeatWrapping`).
   - Fragment: `plasma_noise`를 `vec2(vUv.x * 2.0, vUv.y * 2.5 - uTime * 3.8)`로 샘플링하고, 수직 양끝(`smoothstep(0.0, 0.12, vUv.y) * smoothstep(1.0, 0.85, vUv.y)`)과 가장자리 프레넬을 곱해 중심은 눈부신 백열색(`uCoreColor`), 외곽은 원소색(`uColor`)으로 일렁이는 고에너지 광선 구현.
2. **`createVortexPortalMaterial(colorA, colorB)`**:
   - Uniforms: `uTime`, `uOpacity`, `uColorA`, `uColorB`, `uNoiseTex`.
   - Fragment: 중심으로부터의 반경 `r = length(vUv - 0.5) * 2.0`과 각도 `a = atan(uv.y, uv.x)`를 이용해 `a + r * 5.0 - uTime * 4.5` 나선 좌표로 노이즈를 샘플링, `r > 1.0`은 알파 `0`으로 마스킹하여 회전하는 차원의 균열 포털 구현.
3. **`createSupernovaDomeMaterial()`**:
   - Uniforms: `uTime`, `uProgress`, `uNoiseTex`.
   - Fragment: 카메라 시선 벡터와 법선의 내적 기반 **3D 프레넬 림(`pow(1.0 - abs(dot(vNormal, vViewDir)), 2.2)`)** + 노이즈 파동 + 골드·바이올렛·시안 코스믹 그라데이션 결합.

### 3.2 프로시저럴 3D 기어(톱니바퀴) 지오메트리 캐시
- 3단계 황금 연성술용 `getGearGeometry(outerR, innerR, teeth = 10, depth = 0.08)`:
  - `THREE.Shape`로 `teeth`개의 각진 기어 이빨 외곽선과 중앙 원형 구멍(`shape.holes.push(holePath)`)을 뚫어 `THREE.ExtrudeGeometry`로 생성 후 캐싱한다.

### 3.3 1~6단계별 몬스터 공격 연출 상세 시퀀스 (`castStageSkill`)
모든 단계는 **① 영웅 시전 연출(Cast) → ② 영웅에서 타겟 몬스터까지의 발사/전달 궤적(Delivery) → ③ 타겟 지점 몬스터 타격 폭발(Impact)** 3박자를 명확히 보여준다!

| 단계 | 시전 연출 (영웅 위치 `heroPos`) | 발사 / 전달 궤적 (`heroPos → targetPos`) | 타겟 착탄 & 범위 연출 (`targetPos`) |
|---|---|---|---|
| **1단계<br>기초 원소 조합** | 영웅 발밑에 4원소 마법진(`elem_circle`, 반경 `1.5m`, 청록·골드) 0.45초 회전 전개 | 불(`#ef4444`)·물(`#3b82f6`)·바람(`#22c55e`)·땅(`#facc15`) **4개의 발광 원소 오브 + 스타 플레어 헤일로**가 영웅 주변에서 솟구쳐 각기 다른 좌우 아치형 **베지어 유도 궤적(0.22초 비행)** 으로 타겟 몬스터에게 날아감 (비행 중 꼬리 파티클 생성) | 착탄 시 4색 원소 융합 플래시 + `elem_circle` 소형 타격진(`r = 1.8m`) + 4원소 스파크 파편 확산 |
| **2단계<br>다중 원소 증폭** | 영웅 전방 지팡이 끝에 밝은 `star_flare` 섬광 + 보랏빛 마법진(`elem_circle`) | 4원소 구체와 라벤더 별빛 구체가 **이중 나선(Double-Helix)으로 빙글빙글 꼬이며** 영웅에서 타겟까지 고속 돌진(0.24초) | 타겟 위치에 높이 `3.2m`의 **반투명 나선 회오리 기둥(Tornado Cone + 회전 링 3개)** 이 0.5초간 솟구치며 별빛 가루(`#e9d5ff`, `#fef08a`) 16개가 분수처럼 흩날림 |
| **3단계<br>황금 연성술** | 영웅 발밑 골드 마법진 점등 + 영웅→타겟 바닥을 잇는 황금 에너지 라인 번쩍임 | 영웅에서 타겟으로 금빛 연성 충격선이 즉시 전파 | 타겟 바닥에 **대형 황금 기하학 연성진(`gold_circle`, 반경 `4.8m`)** 이 강렬하게 회전 전개되고, **3D 입체 황금 톱니바퀴(PBR Gold Gear) 5개**가 맞물려 회전하며 공중으로 떠오른 뒤 금빛 이중 충격파와 함께 확산 소멸 |
| **4단계<br>현자의 연성술** | 영웅 머리 위 루비 현자의 돌(`philosopherHalo`)에서 진홍색 `star_flare` 광채 폭발 | 영웅 머리 위에서 하늘로 붉은 신호 광선이 솟구침과 동시에 타겟 상공(`y = 8.5m`)에 붉은 아케인 마법진(`arcane_circle`) 생성 | 상공 마법진에서 타겟 반경(`6.2m`) 내 몬스터 위치들로 **7색 프리즘 GLSL 플라즈마 레이저 기둥(`PlasmaBeamShader`, 높이 `8.5m`) 7줄기**가 `0.04초` 시차로 수직 낙하 폭격! 각 착탄점마다 무지개 스타 플레어 폭발 |
| **5단계<br>차원 초월 연성** | 영웅 발밑 보라·청록 마법진 전개 | 타겟 상공(`y = 7.0m`)에 **`DimensionalVortexShader` 차원의 문(반경 `2.8m` 소용돌이 포털 + 황금 회전 링)** 이 열리고, 주변에서 4원소·황금·별빛 구체 6개가 포털 중심으로 빨려 들어감(0.18초 응축) | 포털 중심에서 지면까지 관통하는 **초거대 이중 GLSL 차원 빛기둥(`PlasmaBeamShader`, 외경 `2.1m` 보라/시안 + 내경 `0.95m` 백열 골드, 높이 `7.0m`)** 작렬! 지면에 반경 `8.0m` 거대 `arcane_circle`과 차원 균열 링 확산 |
| **6단계<br>창세 연성술** | 화면 은하수 글로우(`genesisTimer`) + 영웅 주변 황금 아우라 증폭 | 전장 중앙(`targetPos`, `y = 3.8m`) 허공에 **X·Y·Z 3축으로 교차 회전하는 거대 3D 입체 아스트롤라베 마법진(`arcane_circle` 3중 링, 반경 `4.5m`)** 전개 | 입체 마법진 정중앙에서 **미니 창세 행성(발광 코어 구체 + 기울어진 황금 토성 고리 + 공전 위성 별 6개)** 이 응축 탄생한 뒤, **`SupernovaDomeShader` 구형 초신성 충격파 돔**이 반경 `18m`로 팽창하며 전장 전체에 은하 프리즘 별무리 대폭발! |

---

## Step 4. 몬스터 피격 타격감(Hit Bounce & 데미지 숫자) 및 `gameplay.js` 연동

### 4.1 `damageMonster(m, rawDmg)` 타격감 보강 (`src/gameplay.js`)
1. **피격 스케일 바운스(Hit Squash & Stretch)**:
   - 몬스터 객체에 `m.hitFlashTimer = 0.14`를 설정한다.
   - `updateCombatAndStages(dt)`의 몬스터 루프에서 `m.hitFlashTimer > 0`이면 `m.hitFlashTimer -= dt`를 수행하고, 기본 스케일(`m.baseScale`)에 `1 + Math.sin((m.hitFlashTimer / 0.14) * Math.PI) * 0.18` 탄성 펄스를 곱해 타격 시 몬스터가 움찔하며 튀어 오르는 직관적 피드백을 준다 (`spawnMonster`에서 `baseScale: spec.scale || 1.0` 저장).
2. **단계별 컬러 데미지 플로팅 텍스트**:
   - 광역 공격 시 DOM 과부하를 막기 위해 `runtime._dmgFloatCountThisCast` 카운터를 두어 **스킬 1회 발동당 최대 6마리**까지만 몬스터 머리 위(`y = 2.1`)에 데미지 숫자(`-${rawDmg.toLocaleString()}`)를 띄운다.
   - 단계별 텍스트 색상: 1단계 `#93c5fd`, 2단계 `#e9d5ff`, 3단계 `#fde047`, 4단계 `#fda4af`, 5단계 `#67e8f9`, 6단계 `#fef08a`.

### 4.2 `castEvolvedSkill(target)` 및 루프 연동 (`src/gameplay.js`)
1. `castEvolvedSkill(target)` 상단에서 `runtime._dmgFloatCountThisCast = 0;` 초기화 후 데미지 판정을 수행하고(1단계는 투사체 비행 느낌과 맞물리도록 즉시 또는 짧은 타격 이펙트와 함께 동작하되 기존 승패/DPS 밸런스가 변하지 않도록 데미지 총량과 반경은 100% 동일 유지!), 기존 단순 링/점 코드를 **`window.SkillVFX.castStageSkill(st, { x: player.x, z: player.z }, { x: tx, z: tz }, def.radius)`** 호출로 교체한다 (사운드 `playTone` 및 카메라 쉐이크 `Engine.addShake`는 단계별로 더욱 묵직하게 유지).
2. `step(dt)` 내부(`updateVfx(dt)` 직후)에서 `if (window.SkillVFX) window.SkillVFX.update(dt);`를 호출한다 (일시정지 시 `step(dt)` 상단 가드에 의해 자동으로 함께 일시정지됨!).
3. 패배 후 복귀(`#btn-retry-wave` 클릭 핸들러) 시 `if (window.SkillVFX) window.SkillVFX.clearAll();`도 함께 호출해 잔여 스킬 이펙트를 깔끔하게 정리한다.

### 4.3 `index.html` 스크립트 로드 추가
`index.html` 하단 모듈 로드 순서에 신규 파일 3개를 정확한 의존성 순서로 추가하고 캐시 버전을 갱신한다(`?v=20261205r2`):
```html
  <script src="src/vendor/GLTFLoader.js"></script>
  <script src="src/vendor/SkeletonUtils.js"></script>
  <script src="src/vendor/RoomEnvironment.js"></script>
  <script src="src/vendor/ArcaneBloomComposer.js?v=20261205r2"></script>
  <script src="src/vfx-bundle.js?v=20261205r2"></script>
  <script src="src/asset-loader.js"></script>
  <script src="src/chibi-characters.js?v=20261205r2"></script>
  <script src="src/engine.js?v=20261205r2"></script>
  <script src="src/entities.js?v=20261205r2"></script>
  <script src="src/skill-vfx.js?v=20261205r2"></script>
  <script src="src/bgm-classical.js?v=20261205r2"></script>
  <script src="src/gameplay.js?v=20261205r2"></script>
```

---

## Step 5. 최종 검증 체크리스트 (구현 완료 후 필수 실행)

1. **Node.js 에셋 베이킹 실행 확인**:
   - `node "scripts\bake_vfx_assets.js"` 실행 성공(`exit code 0`) 및 `assets/vfx/*.png` 5종 + `src/vfx-bundle.js` 파일 생성·용량 확인.
2. **전 모듈 JS 구문 검사 (`node --check`)**:
   - `node --check "scripts\bake_vfx_assets.js"`
   - `node --check "src\vendor\ArcaneBloomComposer.js"`
   - `node --check "src\vfx-bundle.js"`
   - `node --check "src\skill-vfx.js"`
   - `node --check "src\engine.js"`
   - `node --check "src\gameplay.js"`
3. **r128 & WebGL1 호환성 검사**:
   - `src\` 내 `CapsuleGeometry` 및 `#version 300 es` 검색 결과 `0건` 확인.
4. **기존 핵심 기능 무결성 확인**:
   - `star_gold_mixer` 우측 위치(`x: 7.2, z: -3.8`) 및 아래쪽 스텝 패드(`z + 2.4`), 요정 교역소 수금, 일시정지, 패배 복귀, 상위 자원 건물 안내 모달 및 필수 DOM ID 12종 보존 확인.

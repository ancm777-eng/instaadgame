# Guide 08 — v3.0 PPTX 배치 · 전투 개편 · 모바일 ANR 최적화 · Clash of Clans 스타일 비주얼 업그레이드 구현 명세서

> **문서 목적**: 본 문서는 유저가 수정한 `docs/건물_타일_배치도.pptx` 및 12대 피드백(실기기 삼성 브라우저 Stage 15 멈춤 포함)을 빠짐없이 코드에 반영하기 위한 **Hydrogen 구현용 단일 진실 공급원(SSOT)** 이다.
> 구현 시 반드시 **0장 가드레일**을 준수하여 **Step 1부터 Step 7 검증까지 순서대로** 적용한다.

---

## 0. 구현 절대 가드레일 (필독!)

1. **WebGL1 / Three.js `r128` 100% 호환 + 무의존성 원칙**:
   - `THREE.CapsuleGeometry`, `#version 300 es` 등 `r128` 미지원 API 절대 금지.
   - Node.js 오프라인 텍스처 베이킹 스크립트(`scripts/bake_coc_textures.js`)는 반드시 Node 기본 내장 모듈(`node:fs`, `node:path`, `node:zlib`)만 사용하며, 작성 후 **반드시 `node scripts/bake_coc_textures.js`를 직접 실행**해 `src/coc-textures-bundle.js`를 생성한다.
2. **모바일 ANR(응답 없음) 재발 원천 차단**:
   - 전투/파티클/스킬 루프 내부(`step`, `castEvolvedSkill`, `spawnBurstVfx`, `spawnShockwaveRing`, `SkillVFX.castStageSkill`)에서 매 프레임 또는 매 시전마다 `new THREE.Geometry` / `new THREE.ShaderMaterial`을 무제한 생성·누수시키는 코드를 **전면 금지**하고, 모든 지오메트리·셰이더 머티리얼·파티클·플로팅 DOM을 **사전 캐싱 + Object Pool 상한**으로 관리한다.
   - 실시간 `THREE.PointLight` 6개를 제거하고 베이크드 라이트 풀 데칼 + 글로우 스프라이트로 대체한다.
3. **기존 핵심 UX·일시정지·세이브 호환성 보존**:
   - `isGamePaused()` 오버레이 일시정지(신규 `#fairy-info-modal`도 포함), `SAVE_KEY` 구 세이브 호환성(`state.resources.philosopher_stone = 0` 자동 기본값, `state.obtained.philosopher_stone = false`), `btn-retry-wave` 패배 복귀, `startNextStageNow()` 즉시 정산 로직을 반드시 보존·연동한다.
   - 바텀 시트 메뉴는 `성벽·보수(wall)`와 `스킬 진화(skills)` 2개 탭을 유지하되, PPTX에서 `가방 강화소`가 필드에서 제거되었으므로 **`🎒 가방 최대 용량 강화` 카드는 `성벽·보수` 탭으로 안전하게 편입**한다.

---

## Step 1. 수정된 `건물_타일_배치도.pptx` 좌표 반영 & 믹서기 현자의 돌 수거 구조 (`src/gameplay.js`)

### 1.1 PPTX 추출 확정 좌표 (`BUILDING_POS` & 하위 타일)
유저가 직접 수정한 `docs/건물_타일_배치도.pptx` 슬라이드 1 도형 중심 좌표를 그대로 반영한다:

| 대상 | 코드 키 | 확정 좌표 `(x, z)` | 비고 |
|---|---|---|---|
| **가방 강화소** | *(필드 삭제)* | — | PPTX에서 제거됨 → `buildWorld()`의 `bag_station` 건물·스텝 패드·충돌체 제거, `renderShop()` `wall` 탭에 **가방 강화 카드** 추가 |
| **요정 소환소** | `fairy_shrine` / `fairy_pad` | `(-12.2, -12.6)` / `(-12.2, -10.2)` | 북서쪽 이동 |
| **몽글몽글 연구실** | `energy_lab` / `lab_pad` | `(0.0, -12.6)` / `(0.0, -10.2)` | 북쪽 중앙 유지 |
| └ 연구 재료 투입구 | `energy_lab.pallet` | **`(-4.5, -12.6)`** | 연구실 좌측 수평 배치 (`labInX = -4.5, labInZ = -12.6`) |
| └ **단일 통합 에너지 타일** | `labTiles[1,2,3]` 공통 위치 | **`(3.8, -12.6)`** | 연구실 우측 1곳으로 통합! `state.labLv`에 해당하는 활성 티어 1개만 `visible = true` |
| **원석 교역소** | `ore_market` | **`(-14.0, 5.6)`** | 서쪽 하단 |
| └ 광석 놓는 곳 | `sellPallet` (`sellX, sellZ`) | **`(-10.8, 6.1)`** | 우측 하단 |
| └ 교역소 수금대 | `pedestal` (`cashX, cashZ`) | **`(-10.8, 3.9)`** | 우측 상단 |
| **금 나와라 뚝딱 가마** | `gold_kiln` | **`(-14.6, -2.7)`** | 서쪽 중단 |
| └ 가마 건설 타일 | `gold_kiln` pad | **`(-14.6, -0.3)`** | 건물 바로 아래 |
| └ 금 판매대 | `pedestal` (`cashX, cashZ`) | **`(-11.8, -3.9)`** | 우측 상단 |
| └ 금 회수 타일 | `outTile` (`outX, outZ`) | **`(-11.6, -0.4)`** | 우측 하단 |
| **별가루 뭉치기 공방** | `star_crystal_workshop` | **`(12.0, 5.8)`** | 동쪽 하단 |
| └ 건설·별가루 투입 공용 타일 | pad & `inPallet` (`inX, inZ`) | **`(8.9, 6.8)`** | 좌측 하단 (미건설 시 건설 패드, 완공 후 투입 팔레트 표시) |
| └ 별빛 결정 회수 타일 | `outTile` (`outX, outZ`) | **`(8.9, 4.8)`** | 좌측 상단 |
| **우주최강 금별 믹서기** | `star_gold_mixer` | **`(14.6, -7.9)`** | 동쪽 상단 이동! |
| └ 건설 타일 → **현자의 돌 회수 타일** | pad & `outTile` (`outX, outZ`) | **`(11.6, -7.0)`** | 좌측 하단 (미건설 시 건설 패드, 완공 후 `💎 현자의 돌` 회수 타일 표시!) |
| └ 현자의 돌 판매/수금대 | `pedestal` (`cashX, cashZ`) | **`(11.5, -9.0)`** | 좌측 상단 (현자의 돌 판매 `8,000💵` 및 수금) |

- `updatePlayer()`의 건물 충돌 박스(`blockers`), `getMissingProducerForItem()`/`getMissingProducerForEnergyTier()`의 `guidePos`, `updateFairies()`의 `labInX/labInZ`, `updateTutorial()`의 모든 좌표도 위 새 좌표로 동기화한다. (특히 튜토리얼 1단계 가방 업그레이드는 `[🛡️ 성벽·보수] 메뉴에서 가방 강화` 안내로 갱신!)

### 1.2 `star_gold_mixer` 현자의 돌 보관·판매 양용 구조 (`state.resources.philosopher_stone`)
- `createDefaultState()`의 `resources`와 `obtained`에 `philosopher_stone: 0` / `philosopher_stone: false`를 추가한다 (`loadGame()` 구 세이브 폴백 포함).
- `star_gold_mixer` 제작 완료 시(금 5 + 별빛 결정 5 → 2초):
  - 기존 `mx.cash += 8000` 대신 **`mx.outCount += 1`** 로 `outTile (11.6, -7.0)`에 보관한다.
  - 영웅이 `outTile`에 접근(`dist < 2.0`)하면 `state.resources.philosopher_stone += amt`, `markObtained("philosopher_stone")`로 전역 수거한다.
  - 영웅이 좌상단 판매대 `mx.cashX, mx.cashZ (11.5, -9.0)`에 접근하면 `consumeFromHero("philosopher_stone")` 시 `mx.cash += 8000` 적립 후 즉시 수금 가능(금 가마의 금 판매대 로직과 동일!).
  - 이로써 유저가 수거한 현자의 돌을 **판매(`8,000💵`)** 하거나 **연구실 Lv.5 투입 연료**로 자유롭게 선택 활용할 수 있다.

---

## Step 2. 연구실 Lv.3~5 시스템 개편 & 자동 전환 (`src/gameplay.js`)

### 2.1 `LAB_LEVELS` 교체 (난이도 기반 검증 완료 수치)
```js
const LAB_LEVELS = [
  null,
  { lv: 1, cost: 400,   reqGold: 0, reqCrystal: 0, reqStone: 0, reqSkillStage: 1, reqSkillLv: 1, reqFairies: 0, inputType: "stardust",          inputAmt: 5, out: { 1: 20 }, desc: "별가루 5 → 🔮 1차 20 (10초)" },
  { lv: 2, cost: 1600,  reqGold: 0, reqCrystal: 0, reqStone: 0, reqSkillStage: 1, reqSkillLv: 1, reqFairies: 0, inputType: "stardust",          inputAmt: 5, out: { 1: 35 }, desc: "별가루 5 → 🔮 1차 35 (10초)" },
  { lv: 3, cost: 4500,  reqGold: 2, reqCrystal: 0, reqStone: 0, reqSkillStage: 2, reqSkillLv: 3, reqFairies: 2, inputType: "star_crystal",      inputAmt: 2, out: { 2: 30 }, desc: "별빛 결정 2 → 💠 2차 30 (10초) · 스킬 2단계 MAX + 요정 2기 필요" },
  { lv: 4, cost: 14000, reqGold: 6, reqCrystal: 3, reqStone: 0, reqSkillStage: 2, reqSkillLv: 3, reqFairies: 2, inputType: "star_crystal",      inputAmt: 2, out: { 2: 50 }, desc: "별빛 결정 2 → 💠 2차 50 (10초)" },
  { lv: 5, cost: 30000, reqGold: 6, reqCrystal: 5, reqStone: 1, reqSkillStage: 4, reqSkillLv: 3, reqFairies: 4, inputType: "philosopher_stone", inputAmt: 1, out: { 3: 50 }, desc: "현자의 돌 1 → 🌟 3차 50 (10초) · 스킬 4단계 MAX + 요정 4기 필요" },
];
```

### 2.2 해금 조건(`canUpgradeLab`) & 승급 시 이전 차원 에너지 자동 전환
1. `canUpgradeLab()`에 아래 조건을 추가한다:
   - `state.fairyCount < next.reqFairies` → `{ ok: false, reason: \`요정 ${next.reqFairies}기 필요\`, missingType: "fairy" }` (부족 시 `#req-building-modal`로 북서쪽 `fairy_shrine` 위치 안내!)
   - `next.reqStone > 0 && getTotalItemCount("philosopher_stone") < next.reqStone` → `{ ok: false, reason: \`💎 돌 ${next.reqStone} 필요\`, missingType: "philosopher_stone" }` (부족 시 `star_gold_mixer` 안내!)
2. **승급 시 잔여 이전 차원 에너지 자동 전환 투입 (`energy_lab` `onBuy`)**:
   - **Lv.2 → Lv.3 승급 시**:
     - 기존 투입구 잔여 `stardust`는 `state.resources.stardust`로 전량 환불 & 큐 초기화.
     - 남은 1차 에너지 `leftover = state.dim1 + (state.labStored[1] || 0)`가 0보다 크면 `state.dim1 = 0`, `state.labStored[1] = 0`, **`const converted = Math.max(10, Math.floor(leftover * 0.5))`** 를 **`state.labStored[2] += converted`** 로 자동 전환 투입하고 토스트(`🔄 남은 🔮 1차 에너지 ${leftover} → 💠 2차 에너지 +${converted} 자동 전환!`) 출력!
   - **Lv.4 → Lv.5 승급 시**:
     - 기존 투입구 잔여 `star_crystal`은 `state.resources.star_crystal`로 전량 환불 & 큐 초기화.
     - 남은 2차 에너지 `leftover = state.dim2 + (state.labStored[2] || 0)`가 0보다 크면 `state.dim2 = 0`, `state.labStored[2] = 0`, **`const converted = Math.max(10, Math.floor(leftover * 0.5))`** 를 **`state.labStored[3] += converted`** 로 자동 전환 투입하고 토스트 출력!
3. **단일 통합 에너지 타일 가시성 (`syncBuildingVisibility`)**:
   - `labTiles[1]`, `labTiles[2]`, `labTiles[3]` 모두 위치 `(3.8, -12.6)`에 두고, 현재 활성 티어 1개만 표시:
     - `labTiles[1].root.visible = state.labLv >= 1 && state.labLv <= 2;`
     - `labTiles[2].root.visible = state.labLv >= 3 && state.labLv <= 4;`
     - `labTiles[3].root.visible = state.labLv >= 5;`
4. **4번 고급 요정(별가루 ×2) 연동 (`updateFairies` & `settleSkippedBreak`)**:
   - `state.labLv >= 3 && state.starWorkshopBuilt` 조건일 때 4번 요정이 `star_crystal_workshop`에 별가루를 우선 투입하도록 변경한다(기존 `state.labLv >= 5` → `state.labLv >= 3`).

---

## Step 3. 전투 개편 (성문 밖 이동 · 3×3 사정거리 · 단일 잡몹 우선 · 연사 속도 · 60초 휴식 · 1.5× HP) (`src/gameplay.js`)

1. **준비 시간 1분 & 몬스터 HP 1.5배**:
   - `STAGE_BREAK_INTERVAL = 60;` (기존 45 → 60초, 클리어/복귀 토스트 문구 `"1분(60초) 휴식"` / `(01:00)` 동기화).
   - `PHASE_THEMES` 모든 일반 몬스터 및 보스 HP를 [03_MONSTER_GUIDE.md](03_MONSTER_GUIDE.md) 3장 표대로 **1.5배** 교체 (`p1_m1: 60` ~ `p5_boss: 3,600,000`).
2. **성문 밖 전진 이동 & 3×3 사정거리 (`HERO_ATTACK_RANGE = 3.5`)**:
   - `updatePlayer()`: `const maxX = Math.abs(player.z) <= 4.6 ? 33.5 : 17.2;` 로 동쪽 성문 통로를 통해 전장으로 출격 가능하게 변경.
   - 영웅 발밑에 전투 중(`runtime.stageActive`)에만 보이는 **반투명 사정거리 가이드 링 (`RingGeometry(3.38, 3.52, 32)`, `opacity: 0.32`)** 을 추가해 3×3 공격 반경을 직관적으로 시각화한다.
3. **단일 타격 · 잡몹 우선 타겟팅 · 레벨당 연사 속도 증가**:
   - `SKILL_EVOLUTIONS`에 단계별 고정 `cooldown` 대신 **`cooldowns` 배열**과 검증된 단일 타격 데미지를 적용한다([04_SKILL_GUIDE.md](04_SKILL_GUIDE.md) 4장 표):
     - Stage 1: `cooldowns: [0, 0.70, 0.54, 0.40]`, `damages: [0, 48, 72, 108]`
     - Stage 2 (⚡ 천둥 번개 연성): `name: "천둥 번개 연성"`, `icon: "⚡"`, `cooldowns: [0, 0.65, 0.49, 0.36]`, `damages: [0, 260, 380, 540]`
     - Stage 3: `cooldowns: [0, 0.60, 0.45, 0.33]`, `damages: [0, 1300, 1900, 2700]`
     - Stage 4: `cooldowns: [0, 0.55, 0.42, 0.30]`, `damages: [0, 6200, 9000, 13000]`
     - Stage 5: `cooldowns: [0, 0.50, 0.38, 0.27]`, `damages: [0, 28000, 41000, 60000]`
     - Stage 6: `cooldowns: [0, 0.24]`, `damages: [0, 125000]`
   - **타겟 선정 (`updateCombatAndStages`)**:
     - `HERO_COMBAT_X_MIN` 제한 대신 **사거리 `HERO_ATTACK_RANGE (3.5m)` 내 생존 몬스터**를 탐색한다.
     - **`!m.isBoss`(일반 잡몹) 중 가장 가까운 1마리를 최우선 선택**하고, 사거리 내 잡몹이 0마리일 때만 `m.isBoss`를 선택한다.
   - **단일 타격 (`castEvolvedSkill(target)`)**:
     - 기존 반경 내 전체 루프(`for (const m of runtime.monsters)`)를 제거하고 **오직 선정된 `target` 1마리에게만 `damageMonster(target, dmg)`를 호출**한다.
     - 쿨타임은 `def.cooldowns[Math.min(def.cooldowns.length - 1, state.skillLv)]` 적용 (`syncHUD`의 쿨타임 바 계산도 동일 함수 `getCurrentSkillCooldown()` 참조).

---

## Step 4. UX 개선 (요정 소환 기능 팝업 · 상단 자원 클릭 팝업 · 2단계 번개 스킬 · 자원 디자인 차별화)

### 4.1 요정 소환 시 기능 안내 팝업 (`index.html` & `src/gameplay.js`)
- `index.html`에 `#fairy-info-modal` (기존 `.modal-backdrop` + `.modal-confirm.glass-panel` 스타일 재사용)을 추가하고 `isGamePaused()`에 `#fairy-info-modal.open` 체크를 추가한다.
- `fairy_shrine` 패드에서 요정 소환 완료 시 `showFairyInfoModal(f)`를 호출해 요정 아이콘, 이름, 배율(`1.0×` / `2.0×`), 자동 채굴·투입·수금 기능을 상세히 안내한다.

### 4.2 상단 HUD 자원 클릭 팝업 (`index.html`, `style.css`, `src/gameplay.js`)
- `index.html` HUD Row 3에 **현자의 돌 필(`.res-pill.res-stone`, `#ui-res-stone`)** 을 추가하고, Row 2·Row 3의 모든 자원 필(총 9종: `cash`, `dim1`, `dim2`, `dim3`, `ore`, `stardust`, `gold`, `star_crystal`, `philosopher_stone`)에 `data-res-info="..."` 및 `cursor: pointer`를 부여한다.
- 클릭 시 상단 HUD 바로 아래에 컴팩트 글래스 팝오버(`#res-info-popover`)를 표시해 **이름 · 습득처 · 주요 활용처**를 2줄로 보여준다 (다른 영역 터치 또는 3.5초 후 자동 닫힘).

### 4.3 2단계 스킬 — 천둥 번개 낙뢰(`playStage2`) 리워크 (`src/skill-vfx.js`)
- 기존 회오리/이중 나선 대신 **1단계 원소탄과 완전히 구별되는 수직 천둥 번개 낙뢰**로 교체한다:
  - 영웅 발밑 청백색 번개 마법진 + 지팡이 끝 전기 아크 플레어.
  - 타겟 상공(`y = 9.2m`) → 타겟 중심(`y = 0.8m`)으로 꺾이는 **지그재그 3D 번개 줄기(메인 굵은 백열 볼트 1개 + 가지 방전 아크 2개)** 를 `THREE.Line` 또는 얇은 세그먼트 빌보드(공유 지오메트리/머티리얼 풀!)로 생성하고 0.05초 간격으로 지터 갱신해 0.28초간 강렬히 번쩍임.
  - 착탄점 청백색 감전 충격파 링 + 전기 스파크 + `playTone` 고전압 찌릿 사운드(`sawtooth` 1200Hz→220Hz).

### 4.4 차원 에너지 vs 별빛 결정 vs 현자의 돌 아이콘·3D 완전 차별화 (`index.html`, `src/gameplay.js`, `src/chibi-characters.js`)
모든 자원이 비슷한 다이아몬드 보석처럼 보이지 않도록 **HUD SVG + 3D 메쉬**를 아래 실루엣으로 전면 분리한다:

| 자원 | 기존 문제 | 신규 차별화 디자인 (HUD SVG + 3D 모델) |
|---|---|---|
| **1차 차원 에너지 (`dim1`)** | 보라 다이아몬드 | **보라 플라즈마 오브 + 대각선 공전 궤도 고리 1개** (원자/오브 실루엣) |
| **2차 차원 에너지 (`dim2`)** | 파랑 다이아몬드 | **청록 볼텍스 에너지 코어 + X자 교차 2중 궤도 링** (소용돌이/핵 실루엣) |
| **3차 차원 에너지 (`dim3`)** | 노랑 별 | **황금 초신성 태양 코어 + 방사형 플레어 코로나** (태양/우주 실루엣) |
| **광석 (`ore`)** | 파랑 오각형 보석 | **회색 거친 암석 덩어리 속에 박힌 파란 원석 맥** (바위 덩어리 실루엣) |
| **별빛 결정 (`star_crystal`)** | 파랑 육각 보석 | **길이 다른 3개 육각 수정 기둥이 뭉친 수정 클러스터(송이)** (삼지창 수정 실루엣) |
| **현자의 돌 (`philosopher_stone`)** | 붉은 마름모 | **황금 연금술 고리(우로보로스 원형 프레임) 안에 담긴 둥근 진홍빛 영약/심장 구슬** |

---

## Step 5. 모바일 삼성 브라우저 ANR 멈춤 근본 최적화 (`src/gameplay.js`, `src/skill-vfx.js`, `src/engine.js`, `src/vendor/ArcaneBloomComposer.js`)

실기기 Stage 15 ANR 원인으로 규명된 5대 병목을 모두 제거한다:

1. **VRAM 무한 누수 차단 (`src/gameplay.js`)**:
   - `spawnBurstVfx()`와 `spawnShockwaveRing()`에서 매번 `new THREE.OctahedronGeometry` / `new THREE.RingGeometry` / `new THREE.MeshBasicMaterial`을 생성·미폐기하던 누수를 완전 제거한다.
   - 모듈 스코프에 공유 지오메트리 2개(`SHARED_BURST_GEO`, `SHARED_RING_GEO`) + 색상별 공유 머티리얼 캐시(`Map`)를 두고, **`runtime.fxMeshes` 최대 상한 48개** 초과 시 가장 오래된 파티클을 즉시 재활용한다.
   - 발걸음 먼지(`dustTimer`) 간격을 `0.16s → 0.28s`, 요정 반짝임(`sparkleCd`)을 `0.35s → 0.70s`로 완화한다.
2. **스킬 VFX 셰이더 사전 컴파일 & 풀링 (`src/skill-vfx.js`)**:
   - `init()` 시 `PlasmaBeamShader`, `VortexPortalShader`, `SupernovaDomeShader` 및 공통 `MeshBasicMaterial`/`SpriteMaterial`을 **사전 생성·풀링**하여, 시전 시 `new THREE.ShaderMaterial`을 매번 컴파일하지 않게 한다!
   - **동시 활성 이펙트 상한 `MAX_ACTIVE_VFX = 6`** 을 두고, 초과 시 가장 오래된 이펙트를 즉시 정리한다.
   - **Stage 4(`playStage4`) 경량화**: 단일 타격 전환에 맞춰 기존 8개 `ShaderMaterial` 동시 생성을 **공유 풀링 셰이더 1~2개(타겟 집중 프리즘 레이저 1줄기 + 보조 2줄기)** 로 교체하고, `spawnMicroSpark`도 공유 머티리얼 풀(상한 32개)을 사용한다.
3. **모바일 GPU 부하 70% 절감 (`src/engine.js` & `src/vendor/ArcaneBloomComposer.js`)**:
   - **6개 실시간 `THREE.PointLight` 완전 제거** (`lanternSpots`): 가로등은 발광 램프 + Glow Sprite + 바닥 따뜻한 원형 Light Pool 평면 데칼로 대체한다.
   - 모바일 판별 상수 `const IS_MOBILE = (typeof window !== "undefined") && (window.innerWidth <= 600 || /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent || ""));` 도입:
     - `pixelRatio`: 모바일 `Math.min(dpr, 1.35)` / 데스크톱 `Math.min(dpr, 2.0)`.
     - `dirLight.shadow.mapSize`: 모바일 `1024×1024` / 데스크톱 `2048×2048`.
     - `fireflies`: 모바일 `14개` (공유 `SpriteMaterial` 3종) / 데스크톱 `32개`.
     - `ArcaneBloomComposer`: 모바일에서는 블룸 핑퐁 버퍼를 **`0.25×` (1/4 해상도)** 로 생성하며, **연속 10프레임 평균 프레임 시간이 `42ms`(<24fps)를 초과하면 자동으로 `bloomComposer.enabled = false` 저부하 직결 모드로 전환**해 ANR을 원천 방지한다!
4. **DOM 플로팅 텍스트 풀링 (`src/gameplay.js` `spawnFloatingText`)**:
   - 매 타격마다 `createElement`/`remove` 하지 않고, 초기화 시 `#fx-overlay`에 **24개의 `.float-txt` DOM 풀**을 미리 만들어 라운드 로빈으로 `textContent`와 `style.transform = translate3d(...)`만 갱신한다.

---

## Step 6. 카메라 시야 1칸 확장 & Clash of Clans 스타일라이즈드 3D 비주얼 업그레이드

### 6.1 카메라 시야 상하좌우 +1칸 확장 (`src/engine.js`)
- `CAM_OFFSET`: `new THREE.Vector3(0, 17, 16)` → **`new THREE.Vector3(0, 20.5, 19.2)`** *(거리 약 1.20배 확장 → 세로 모바일 화면 기준 좌우·상하 정확히 +1.1칸 이상 추가 확보!)*
- `SHADOW_FRUSTUM_HALF`: `19` → **`23`** (확장된 시야 가장자리 그림자 잘림 방지).

### 6.2 Clash of Clans 수준 그래픽 전략 — 엔진 비교 & 최적 파이프라인
| 선택지 | 장점 | 모바일 웹 / 현재 프로젝트 적합성 | 결론 |
|---|---|---|---|
| **Unity WebGL / Unreal** | 네이티브 PBR·라이트맵 강력 | 초기 번들 30~80MB+, 삼성 브라우저 메모리 크래시 위험 높음, 전체 재개발 | 비권장 |
| **Babylon.js / PlayCanvas** | 강력한 웹 3D 엔진·에디터 | 기존 4,500줄+ Three.js 코드 전면 재작성 필요, 코어 런타임 용량 증가 | 중장기 검토 |
| **Three.js + Node.js CoC 핸드페인팅 아틀라스 베이커 + GLB 에셋 파이프라인 (채택!)** | **기존 코드 100% 재사용**, 초기 로딩 <2MB, **삼성 브라우저 60fps 유지하면서 CoC 특유의 쫀득한 핸드페인팅·베벨·Contact AO 퀄리티 달성** | **최적 (즉시 적용 가능)** | **채택!** |

### 6.3 Clash of Clans 스타일라이즈드 업그레이드 구현 명세 (`scripts/bake_coc_textures.js`, `src/engine.js`, `src/entities.js`, `src/chibi-characters.js`)
1. **Node.js 오프라인 스타일라이즈드 텍스처 베이커 (`scripts/bake_coc_textures.js` → `src/coc-textures-bundle.js`)**:
   - 순수 Node.js(`node:fs`, `node:zlib`)로 Clash of Clans 특유의 **채도 높은 핸드페인팅 텍스처 5종(256×256 PNG + Base64 번들)** 을 오프라인 생성·실행한다:
     1. `coc_grass`: 생동감 있는 에메랄드·라임 초원 잔디 브러시 터치 + 햇빛 얼룩 + 작은 들꽃 클러스터.
     2. `coc_cobble`: 따뜻한 크림·샌드스톤 베벨 석재 보도블록 + 틈새 이끼/소프트 AO.
     3. `coc_roof_tile`: 겹쳐진 반원형 테라코타/로열 블루 기와(Shingled Roof Tiles) + 하이라이트 그라데이션.
     4. `coc_timber`: 굵고 따뜻한 오크 목재 판자 결 + 철제 리벳 장식.
     5. `coc_contact_ao`: 건물·나무·성벽 바닥에 깔아 입체감을 극대화하는 부드러운 라디얼 Contact Ambient Occlusion 데칼.
2. **CoC 화사한 주간/황금 노을 판타지 조명 & 팔레트 전환 (`src/engine.js`)**:
   - 기존의 어두운 심야 남색(`#0c1020`, `#142636`) 대신 **Clash of Clans 특유의 밝고 선명한 선샤인 판타지 톤**으로 전환:
     - 배경/안개: 맑은 하늘·따뜻한 연청색 지평선(`0x5aa9e6` / Fog `0x7ec8e3`, density `0.0045`).
     - `HemisphereLight(0xfff8e7, 0x3f8f4e, 0.95)` (따뜻한 태양광 + 푸른 잔디 바운스 라이트!).
     - `DirectionalLight(0xfff1cc, 1.35)` (선명하고 따뜻한 주간 태양 키 라이트) + `rimLight(0x93c5fd, 0.45)`.
     - 바닥 초원(`coc_grass`) + 마을 중앙 광장(`coc_cobble`) + 동쪽 전투로(따뜻한 흙길/돌길) 교체.
3. **건물·성벽 덩어리감(Chunky Bevel) & Contact AO 적용 (`src/entities.js`, `src/chibi-characters.js`)**:
   - 모든 건물·성벽 바닥에 `coc_contact_ao` 데칼을 1장 추가(실시간 그림자보다 가볍고 CoC 특유의 묵직한 접지감 형성!).
   - 건물 지붕/목재 파츠에 `coc_roof_tile`·`coc_timber` 텍스처 매핑 적용 및 두꺼운 처마·황금 장식 강조.

---

## Step 7. 검증 체크리스트 (구현 완료 후 필수 수행)

1. **베이커 실행 & 구문 검사**:
   - `node scripts/bake_coc_textures.js` 실행 → `src/coc-textures-bundle.js` 생성 확인.
   - `node --check src/gameplay.js`, `node --check src/skill-vfx.js`, `node --check src/engine.js`, `node --check src/entities.js`, `node --check src/chibi-characters.js`, `node --check src/vendor/ArcaneBloomComposer.js` 전부 종료 코드 `0` 확인.
2. **12대 요구사항 회귀 검증**:
   - [ ] **(#1)** `BUILDING_POS` 및 모든 하위 타일 좌표가 PPTX 확정표와 일치하며 `bag_station`이 필드에서 제거되고 `성벽·보수` 메뉴에서 가방 강화가 정상 동작하는지 확인.
   - [ ] **(#2)** 영웅이 동쪽 성문 밖(`x = 33.5`)까지 이동 가능하고, 사정거리 링(`r = 3.5m`) 내 적만 공격하는지 확인.
   - [ ] **(#3)** 요정 1~4기 소환 시 `#fairy-info-modal`이 열리고 게임이 일시정지되는지 확인.
   - [ ] **(#4)** 2단계 스킬 시전 시 1단계 원소탄과 완전히 다른 **수직 지그재그 번개 낙뢰 VFX**가 출력되는지 확인.
   - [ ] **(#5)** 상단 HUD 9종 자원(현자의 돌 포함) 클릭 시 `#res-info-popover`가 정상 표시되는지 확인.
   - [ ] **(#6)** 연구실 Lv.3(`S2L3 + 요정 2기`, 별빛 결정 2 → 2차 30만), Lv.5(`S4L3 + 요정 4기`, 현자의 돌 1 → 3차 50만), 승급 시 이전 차원 에너지 `2:1` 자동 전환, 믹서기 현자의 돌 수거→판매/연구 양용 동작 확인.
   - [ ] **(#7)** 휴식 타이머 `01:00`(60초) 및 모든 몬스터 HP 1.5배 반영 확인.
   - [ ] **(#8)** 사거리 내 보스+잡몹 공존 시 잡몹만 1마리씩 우선 타격하고, 스킬 Lv.1→2→3 승급 시 쿨타임이 단축되는지 확인.
   - [ ] **(#9)** 1~3차 에너지(오브/볼텍스/태양) vs 별빛 결정(3기둥 수정 송이) vs 현자의 돌(황금 링 진홍 구슬) vs 광석(암석 맥)의 SVG/3D 실루엣이 명확히 구별되는지 확인.
   - [ ] **(#10)** `spawnBurstVfx`/`spawnShockwaveRing` 지오메트리·머티리얼 생성 수 고정(풀링), `PointLight` 0개, `SkillVFX` 동시 이펙트 상한(`<= 6`) 및 Stage 4 연속 시전 시 메모리/객체 누수 0건 확인.
   - [ ] **(#11)** `coc_grass`·`coc_cobble`·`coc_roof_tile`·`coc_timber`·`coc_contact_ao` 적용 및 주간 CoC 스타일 팔레트·조명 렌더링 확인.
   - [ ] **(#12)** `CAM_OFFSET (0, 20.5, 19.2)`로 상하좌우 +1칸 확장 시야 확인.

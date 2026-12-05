# Guide 07 — 20판 시뮬레이션 검증 기반 밸런스 리마스터 & 치명적 버그 수정 패치 명세서

> **문서 목적**: 본 문서는 20판(일반 8판 + 숙련 12판) 풀 플레이 시뮬레이션 및 코드 감사에서 발견된 **치명적 버그 4종**과 **초반 Stage 5 절벽·가공 건물 무용화·과도한 플레이 타임·즉시 시작 페널티·후반 난이도 역전** 문제를 근본 해결하기 위한 단일 구현 명세서이다.
> 모든 수치는 별도 20판 재시뮬레이션으로 검증 완료되었으며([GDD_v2.md](../GDD_v2.md) 및 Guide 01~04 동기화 완료), 코드 구현 시 본 문서의 Step 1~Step 5를 순서대로 빠짐없이 적용한다.

---

## 0. 패치 목표 & 구현 절대 가드레일

### 0.1 20판 검증 전후 비교 (목표 지표)

| 핵심 지표 | 패치 전 (v2.2) | 패치 후 검증 (v2.3) |
|---|---|---|
| 전체 클리어율 (정상 플레이 기준) | 14/20 (70%) | **16/20 (80%, 성벽 무시·무계획 속공 제외 100%)** |
| 평균 클리어 시간 (노데스 이론 최소) | 88.6분 (최소 66.0분) | **45.2분 (속공 40.5분 / 최소 35.3분)** |
| Stage 5 사망 / 면역 충돌 | 79회 (20/20판 전원 충돌) | **22회 (숙련 플레이어 0데스 통과 가능)** |
| 연구실 Lv.4→Lv.5 재료 오염 버그 | 14/14 클리어판 100% 발생 | **0건 (완전 근절)** |
| 요정 소환 영구 소프트락 | Lv.3/Lv.5 선행 업그레이드 시 발생 | **0건 (전 레벨 하위 에너지 동시 생산)** |
| 가공 건물 경제 비중 (믹서기 + 금 가마) | 7.6% (몬스터 드랍 46.4%에 압도) | **48.9% (믹서기 45.3% + 금 가마 3.6%)** |
| `"⚡ 지금 시작"` 속공 클리어율 | 0/3 (0%, 자살 함정) | **보상형 즉시 정산 도입 → 40분대 최단 클리어** |
| Stage 25 최종 보스전 긴장감 | 성벽 HP 63~70% 잔존 (싱거움) | **성벽 HP ~37% 잔존 / 성벽 미강화 시 확정 패배** |

### 0.2 구현 절대 가드레일 (필독!)

1. **수정 범위 최소화**:
   - 본 패치는 **`src/gameplay.js`** 중심으로 구현한다. 필요한 경우에만 `index.html`의 초기 정적 텍스트(예: 오프닝 모달 설명의 `5분` → `2분 20초`, `1분 30초` → `45초` 등)를 동기화한다.
   - `src/engine.js`, `src/entities.js`, `src/skill-vfx.js`, `src/vendor/ArcaneBloomComposer.js`, `src/vfx-bundle.js`, `src/sound.js`의 3D 그래픽·Bloom·GLSL·VFX·사운드 파이프라인은 **절대 훼손·변경하지 않는다**.
2. **기존 좌표·UX·일시정지 로직 보존**:
   - 현재 확정된 건물 배치 좌표(`ore_market: {x:-12.5, z:3.5}`, `gold_kiln: {x:-7.2, z:-4.8}`, `star_crystal_workshop: {x:6.8, z:3.5}`, `star_gold_mixer: {x:13.8, z:5.8}`, 북쪽 3개 건물 `z: -12.6`)를 **그대로 유지**한다.
   - 바텀 시트 메뉴는 `성벽·보수(wall)`와 `스킬 진화(skills)` 2개 탭만 유지하며, 공방/가방/연구실/요정은 **타일 전용 건설·강화·소환** 규칙과 미보유/미획득 자원 팝업(`#missing-resource-popup`, `#req-building-modal`)을 그대로 유지·확장한다.
   - `isGamePaused()` 오버레이 일시정지, `localStorage` 세이브 호환성(`SAVE_KEY` 유지 + 구 세이브 로드 시 NaN/undefined 방어), 모든 DOM `id`를 절대 깨뜨리지 않는다.
3. **Three.js `r128` 및 무의존성 유지**:
   - 신규 npm 패키지 추가 금지. 순수 ES6 브라우저 JS 문법만 사용한다.

---

## Step 1. 치명적 버그 4종 수정 (`src/gameplay.js`)

### 1.1 연구실 Lv.4 → Lv.5 투입구 재료 오염 버그 수정 & 자동 환불
- **대상**: `updateStepPads()`의 `energy_lab` 구매 콜백(`onBuy`) 및 `updateHarvestAndLogistics()`의 `4. Monggle Energy Lab` 블록.
- **구현 규칙**:
  1. `energy_lab` 업그레이드 직전, 현재 `oldSpec = state.labLv > 0 ? LAB_LEVELS[state.labLv] : null`과 다음 `nextSpec = LAB_LEVELS[state.labLv + 1]`의 `inputType`을 비교한다.
  2. `oldSpec && oldSpec.inputType !== nextSpec.inputType && runtime.labInputQueue.length > 0`이면:
     - 큐에 남아 있는 모든 항목 `item`을 `state.resources[item] = (state.resources[item] || 0) + 1`로 전량 환불한다.
     - `runtime.labInputQueue.length = 0`, `runtime.labProgress = 0`으로 초기화하고, 토스트(`🔄 연구실 재료 변경으로 기존 별가루 N개가 보관함으로 반환되었습니다.`)를 띄운다.
  3. 연구실 생산 루프(`updateHarvestAndLogistics` 섹션 4)에서 단순 `runtime.labInputQueue.length >= spec.inputAmt` 대신 **반드시 `spec.inputType`과 일치하는 항목만 카운트**한다:
     ```js
     const validCount = runtime.labInputQueue.filter((item) => item === spec.inputType).length;
     const hasMat = validCount >= spec.inputAmt;
     ```
     사이클 완료 시에도 `spec.inputType`과 일치하는 항목을 `spec.inputAmt`개만 정확히 제거(역순 루프 `splice`)하고, 타일 상단 빌보드의 투입량 표시도 `${validCount}/${spec.inputAmt}`를 사용한다.

### 1.2 요정 소환 영구 소프트락 원천 차단 (연구실 하위 에너지 동시 생산)
- **대상**: `LAB_LEVELS` 정의 및 `updateHarvestAndLogistics()` 연구실 타일 빌보드 갱신.
- **구현 규칙**:
  - `LAB_LEVELS`의 `out` 맵을 아래 Step 3.1 테이블대로 개편해 `Lv.3~4`는 `{ 1: 12, 2: ... }`, `Lv.5`는 `{ 1: 12, 2: 20, 3: 30 }`을 동시 생산한다.
  - 기존 타일 빌보드 루프(`for (const t of [1, 2, 3])`)는 이미 `spec.out[t]` 존재 여부로 타이머를 표시하므로, `Lv.3` 이상에서 `[🔮 1차 타일]`·`[💠 2차 타일]`이 동시에 활성 타이머를, `Lv.5`에서는 3개 타일 모두 활성 타이머와 보관량을 정상 표시하는지 확인한다.
  - `updateStepPads()`의 `fairy_shrine` 부족 안내 `missingSrc` 문구를 `f.tier === 1 ? "🔮 몽글몽글 연구실 (Lv.1~5)" : "🔮 몽글몽글 연구실 (Lv.3~5)"`로 유지한다.

### 1.3 별가루 요정(2·4번) 연구실 직행 투입 & 고급 요정(3·4번) 가공 건물 자동 보조
- **대상**: `updateFairies(dt)` (`src/gameplay.js`).
- **구현 규칙**:
  1. 요정이 `seek` 상태에서 `f.bag.length >= carryCap`가 되어 배송 목적지를 결정할 때:
     - **1번 요정 (`idx === 0`, 광석 일반)**: 기존대로 `f.state = "deliver_market"` (원석 교역소 투입 → 수금).
     - **2번 요정 (`idx === 1`, 별가루 일반)**: `f.state = "deliver_lab"`.
     - **3번 고급 요정 (`idx === 2`, 광석 ×2)**: `state.goldKilnBuilt && gk && gk.inQueue.length < 30`이면 **`f.state = "deliver_kiln"`**, 그 외에는 `"deliver_market"`.
     - **4번 고급 요정 (`idx === 3`, 별가루 ×2)**: `state.labLv >= 5 && state.starWorkshopBuilt && sw && sw.inQueue.length < 30`이면 **`f.state = "deliver_workshop"`**, 그 외에는 `"deliver_lab"`.
  2. **`deliver_lab` 도착 처리 수정 (핵심 버그 수정)**:
     - 기존: 무조건 `state.resources.stardust += count`만 수행 (연구실이 멈춤).
     - 수정: `state.labLv > 0 && LAB_LEVELS[state.labLv].inputType === "stardust"`이면 `const space = Math.max(0, 60 - runtime.labInputQueue.length)`, `put = Math.min(space, count)`만큼 **`runtime.labInputQueue.push("stardust")`**로 직접 투입하고, 남은 `count - put`만 `state.resources.stardust`에 적재한다.
     - 플로팅 텍스트: 직접 투입이 있으면 `+✨ ${put} → 연구실 투입!`, 초과 보관분은 `+✨ ${rem}` 표시. `markObtained("stardust")` 유지.
  3. **`deliver_kiln` (3번 요정 신규 상태)**:
     - 목표 좌표 `(gk.x, gk.z)`까지 이동(`dist <= 1.8` 도착) → `space = Math.max(0, 30 - gk.inQueue.length)`, `put = Math.min(space, count)`만큼 `gk.inQueue.push("ore")` 투입, 남은 광석은 `state.resources.ore += (count - put)` 적재, `markObtained("ore")`, 플로팅 텍스트 `+⛏️ ${put} → 금 가마!` 출력 후 `f.state = "seek"`.
  4. **`deliver_workshop` (4번 요정 신규 상태)**:
     - 목표 좌표 `(sw.inX, sw.inZ)`까지 이동(`dist <= 1.4` 도착) → `space = Math.max(0, 30 - sw.inQueue.length)`, `put = Math.min(space, count)`만큼 `sw.inQueue.push("stardust")` 투입, 남은 별가루는 `state.resources.stardust += (count - put)` 적재, `markObtained("stardust")`, 플로팅 텍스트 `+✨ ${put} → 별가루 공방!` 출력 후 `f.state = "seek"`.

### 1.4 영웅 동쪽 성문 밖 무적 전진 수비 차단
- **대상**: `updatePlayer(dt)` (`src/gameplay.js` line 1149 부근).
- **수정**:
  - 기존: `const maxX = Math.abs(player.z) <= 4.6 ? 28.0 : 17.2;`
  - 변경: `const maxX = 17.2;` (동쪽 성문 `GATE_POS.x = 18.0` 안쪽에서만 이동·방어 가능).
  - 영웅 스킬 자동 사거리(`bestD = 12.0`)는 유지하여, 성문 안쪽 `x = 17.2`에서 원거리 몬스터(`x ≈ 24.0`) 및 접근 몬스터(`x ≤ 29.2`)를 쾌적하게 타격할 수 있도록 보장한다.

---

## Step 2. 플레이 템포 압축 & `"⚡ 지금 시작"` 즉시 정산 구현 (`src/gameplay.js`)

### 2.1 스테이지 및 연구실 타이밍 상수 변경

| 상수명 | 기존 값 | 변경 값 | 비고 |
|---|---|---|---|
| `FIRST_STAGE_DELAY` | `300` (5분) | **`140`** (2분 20초) | Stage 1 시작 전 준비 |
| `STAGE_BREAK_INTERVAL` | `90` (1분 30초) | **`45`** (45초) | Stage 간 휴식 |
| `STAGE_BATTLE_DURATION` | `60` (1분) | **`36`** (36초) | 스폰 지속 시간 |
| `SPAWN_TICK_INTERVAL` | `10` (10초) | **`9`** (9초) | 36초간 총 5회 스폰(시작+4회) |
| `LAB_CYCLE_SEC` *(신규 상수)* | `18.0` (하드코딩) | **`10.0`** (10초) | 연구실 생산·빌보드 타이머·즉시 정산 공통 사용 |

- `updateCombatAndStages()`의 스테이지 클리어 토스트 문구도 `"45초 휴식 후 STAGE N 시작"`으로, `btn-retry-wave`의 복귀 토스트 문구도 `(02:20)` / `(00:45)`로 동기화한다.
- 스테이지 클리어 보너스 공식 변경 (`updateCombatAndStages`):
  - 기존: `const bonus = cleared * 150 * (cleared % 5 === 0 ? 3 : 1);`
  - 변경: `const bonus = cleared * 80 * (cleared % 5 === 0 ? 2 : 1);`

### 2.2 `"⚡ 지금 시작"` (`startStage(stageNum, isEarlyBonus)`) 즉시 정산 시스템
`startNextStageNow()`로 휴식 시간을 스킵할 때(`isEarlyBonus === true && runtime.stageTimer > 0`), 스킵된 시간 `const skipped = Math.max(0, runtime.stageTimer);`에 대해 아래 **4가지 즉시 정산**을 순서대로 실행한다:

1. **조기 시작 캐시 보너스 상향**:
   - `const bonus = s * 50;` (기존 `s * 30` → `s * 50`).
2. **요정 활동 즉시 정산**:
   - 현재 소환된 각 요정 `f` (`runtime.fairies`)에 대해 `tripSec = f.def.yieldPerHit >= 2 ? 12 : 22`, `trips = Math.floor(skipped / tripSec)`를 계산하고 `totalItems = trips * getHeroBagCap()`을 정산한다:
     - `ore` 요정: `idx === 2 && state.goldKilnBuilt`이면 `gk.inQueue` 여유분(최대 30)까지 투입 + 나머지는 `state.resources.ore` 적재; 그 외에는 `state.gems += totalItems * ITEM_META.ore.sellValue` 즉시 지급.
     - `stardust` 요정: `idx === 3 && state.labLv >= 5 && state.starWorkshopBuilt`이면 `sw.inQueue` 여유분(최대 30) 투입 + 나머지 `state.resources.stardust`; 아니면 `state.labLv > 0 && LAB_LEVELS[state.labLv].inputType === "stardust"`일 때 `runtime.labInputQueue` 여유분(최대 60) 투입 + 나머지 `state.resources.stardust`; 그 외에는 `state.resources.stardust += totalItems`.
3. **몽글몽글 연구실 에너지 즉시 정산**:
   - `state.labLv > 0`일 때 `spec = LAB_LEVELS[state.labLv]`, `totalT = runtime.labProgress + skipped`, `maxCycles = Math.floor(totalT / LAB_CYCLE_SEC)`만큼 반복:
     - `runtime.labInputQueue` 내 `spec.inputType` 일치 항목을 우선 사용하고, 부족하면 `state.resources[spec.inputType]`에서 보충하여 `spec.inputAmt` 충족 시 차감 → `spec.out`의 모든 차원 에너지를 `state.labStored[tier]`에 즉시 적재.
     - 재료 부족으로 중단되면 `runtime.labProgress = 0`, 전부 완료되면 `runtime.labProgress = totalT - maxCycles * LAB_CYCLE_SEC`.
4. **가공 건물(가마·공방·믹서기) 대기 큐 즉시 정산**:
   - `gold_kiln`: `c = Math.min(Math.floor(gk.inQueue.length / 10), Math.floor(skipped))` → `gk.inQueue.splice(0, c * 10); gk.outCount += c;`
   - `star_crystal_workshop`: `c = Math.min(Math.floor(sw.inQueue.length / 10), Math.floor(skipped))` → `sw.inQueue.splice(0, c * 10); sw.outCount += c;`
   - `star_gold_mixer`: `c = Math.min(Math.floor(mx.inGold.length / 5), Math.floor(mx.inCrystal.length / 5), Math.floor(skipped / 2))` → `mx.inGold.splice(0, c * 5); mx.inCrystal.splice(0, c * 5); mx.cash += c * ITEM_META.philosopher_stone.sellValue;`
5. **피드백 출력**:
   - 정산된 에너지/캐시가 있으면 플로팅 텍스트 및 토스트에 요약 표시 (예: `⚡ 조기 시작 +💵 ${bonus} · 휴식 ${Math.ceil(skipped)}초분 연구·요정 즉시 정산!`).

---

## Step 3. 경제·전투 수치 리밸런싱 & 가공품 필수 재료 연동 (`src/gameplay.js`)

### 3.1 데이터 테이블 교체 명세 (Single Source of Truth)

1. **`ITEM_META` 판매가 상향**:
   - `gold.sellValue`: `200` → **`300`** (`gold_kiln` 판매 로직 `gk.cash += 300`, 플로팅 `+💵 300`, 안내 배너 `금 1개 → 💵 300` 및 믹서기 미보유 안내 텍스트의 `200💵` → `300💵`도 함께 갱신).
   - `philosopher_stone.sellValue`: `5000` → **`8000`** (`star_gold_mixer` 완성 로직 `mx.cash += 8000`, 플로팅 `+💎 현자의 돌 8,000💵!` 갱신).

2. **`LAB_LEVELS` 교체 (비용·가공 재료·10초 주기·하위 에너지 동시 생산)**:
```js
const LAB_LEVELS = [
  null,
  { lv: 1, cost: 400,   reqGold: 0,  reqCrystal: 0, reqSkillStage: 1, reqSkillLv: 1, inputType: "stardust",     inputAmt: 5, out: { 1: 20 },             desc: "별가루 5 → 🔮 1차 20 (10초)" },
  { lv: 2, cost: 1600,  reqGold: 0,  reqCrystal: 0, reqSkillStage: 1, reqSkillLv: 1, inputType: "stardust",     inputAmt: 5, out: { 1: 35 },             desc: "별가루 5 → 🔮 1차 35 (10초)" },
  { lv: 3, cost: 4500,  reqGold: 2,  reqCrystal: 0, reqSkillStage: 2, reqSkillLv: 3, inputType: "stardust",     inputAmt: 8, out: { 1: 12, 2: 25 },      desc: "별가루 8 → 🔮 12 + 💠 25 (10초) · 스킬 2단계 Lv.3 필요" },
  { lv: 4, cost: 16000, reqGold: 6,  reqCrystal: 3, reqSkillStage: 2, reqSkillLv: 3, inputType: "stardust",     inputAmt: 8, out: { 1: 12, 2: 40 },      desc: "별가루 8 → 🔮 12 + 💠 40 (10초)" },
  { lv: 5, cost: 45000, reqGold: 10, reqCrystal: 8, reqSkillStage: 4, reqSkillLv: 3, inputType: "star_crystal", inputAmt: 2, out: { 1: 12, 2: 20, 3: 30 }, desc: "별빛 결정 2 → 🔮 12 + 💠 20 + 🌟 30 (10초) · 스킬 4단계 Lv.3 필요" },
];
```

3. **`FAIRY_DEFS` 소환 비용 & 설명 갱신**:
```js
const FAIRY_DEFS = [
  { idx: 0, role: "ore",      tier: 1, cost: 50,  speed: 5.2,  yieldPerHit: 1, title: "1번째 요정 (광석)",         desc: "캐릭터 가방만큼 채굴 후 교역소에 투입·수금까지 자동 수행" },
  { idx: 1, role: "stardust", tier: 1, cost: 80,  speed: 5.2,  yieldPerHit: 1, title: "2번째 요정 (별가루)",       desc: "캐릭터 가방만큼 채굴 후 연구실 투입구로 직행 투입" },
  { idx: 2, role: "ore",      tier: 2, cost: 50,  speed: 10.4, yieldPerHit: 2, title: "3번째 고급 요정 (광석 ×2)", desc: "이속·채집량 2배! 금 가마 건설 시 가마에 우선 투입 (미건설 시 교역소)" },
  { idx: 3, role: "stardust", tier: 2, cost: 120, speed: 10.4, yieldPerHit: 2, title: "4번째 고급 요정 (별가루 ×2)", desc: "이속·채집량 2배! 연구실 직행 투입 (Lv.5+공방 시 공방 우선 투입)" },
];
```

4. **`WALL_SPECS` 도입 (`WALL_HP_BY_TIER` 대체/확장)**:
```js
const WALL_SPECS = [
  null,
  { lv: 1, hp: 1000, cost: 0,     reqGold: 0,  reqCrystal: 0 },
  { lv: 2, hp: 2000, cost: 2000,  reqGold: 0,  reqCrystal: 0 },
  { lv: 3, hp: 3000, cost: 4000,  reqGold: 4,  reqCrystal: 0 },
  { lv: 4, hp: 4000, cost: 10000, reqGold: 8,  reqCrystal: 4 },
  { lv: 5, hp: 5000, cost: 20000, reqGold: 12, reqCrystal: 10 },
];
```
*(기존 `getWallMaxHp()`는 `WALL_SPECS[state.wallLv]?.hp || 1000`을 반환하도록 유지.)*

5. **`SKILL_EVOLUTIONS` 데미지 & 비용 갱신**:
   - 1단계: `damages: [0, 22, 36, 56]`, `costs: [null, {tier:0,amt:0}, {tier:1,amt:40}, {tier:1,amt:60}]`
   - 2단계: `damages: [0, 120, 180, 260]`, `costs: [null, {tier:1,amt:80}, {tier:1,amt:90}, {tier:1,amt:140}]`
   - 3단계: `damages: [0, 480, 720, 1050]`, `costs: [null, {tier:2,amt:50}, {tier:2,amt:60}, {tier:2,amt:100}]`
   - 4단계: `damages: [0, 2000, 3000, 4400]`, `costs: [null, {tier:2,amt:100}, {tier:2,amt:110}, {tier:2,amt:160}]`
   - 5단계: `damages: [0, 8200, 12500, 18500]`, `costs: [null, {tier:3,amt:50}, {tier:3,amt:60}, {tier:3,amt:100}]`
   - 6단계: `damages: [0, 65000]`, `costs: [null, {tier:3,amt:160}]`

6. **`PHASE_THEMES` 몬스터 스펙 & 처치 캐시 갱신**:
   - [03_MONSTER_GUIDE.md](03_MONSTER_GUIDE.md) 3장의 확정 표와 100% 일치시킨다:
     - Phase 1: 일반 HP `40/75/90/140`, ATK `3/4/5/6`, Cash `8/11/14/18` · 보스 HP `3,200`, ATK `15`, Cash `250`
     - Phase 2: 일반 HP `320/500/720/1100`, ATK `8/10/12/14`, Cash `20/26/34/42` · 보스 HP `18,000`, ATK `32`, Cash `800`
     - Phase 3: 일반 HP `1650/2500/3600/5400`, ATK `16/19/22/26`, Cash `55/70/90/110` · 보스 HP `125,000`, ATK `75`, Cash `2,000`
     - Phase 4: 일반 HP `7800/12000/17500/26000`, ATK `27/32/37/42`, Cash `80/105/130/160` · 보스 HP `460,000`, ATK `115`, Cash `3,500`
     - Phase 5: 일반 HP `38000/58000/82000/125000`, ATK `44/52/60/70`, Cash `150/185/220/260` · 보스 HP `2,400,000`, ATK `210`, Cash `10,000`

### 3.2 금(`gold`) & 별빛 결정(`star_crystal`) 소비 헬퍼 및 UI/팝업 연동
- **공통 헬퍼 추가**:
  - `getTotalItemCount(type)`: `countInBags(type) + ((state.resources && state.resources[type]) || 0)`
  - `consumeMultipleResources(type, amt)`: `getTotalItemCount(type) < amt`이면 `false`, 충족하면 `amt`회 `consumeResource(type)` 호출 후 `true`.
- **`canUpgradeLab()` 확장**:
  1. 스킬 조건 미달 → `{ ok: false, reason: "스킬 N단계 Lv.M", missingType: "skill" }`
  2. 캐시 부족 → `{ ok: false, reason: "💵 부족", missingType: "cash" }`
  3. 금 부족 (`next.reqGold > 0 && getTotalItemCount("gold") < next.reqGold`) → `{ ok: false, reason: "🪙 금 " + next.reqGold + " 필요", missingType: "gold" }`
  4. 별빛 결정 부족 (`next.reqCrystal > 0 && getTotalItemCount("star_crystal") < next.reqCrystal`) → `{ ok: false, reason: "💠 결정 " + next.reqCrystal + " 필요", missingType: "star_crystal" }`
- **`updateStepPads()`의 `energy_lab` 패드 연동**:
  - 구매 시 `state.gems -= next.cost`, `reqGold > 0`이면 `consumeMultipleResources("gold", next.reqGold)`, `reqCrystal > 0`이면 `consumeMultipleResources("star_crystal", next.reqCrystal)` 차감.
  - 패드 `subtitleTxt` / `priceTxt`에 금·결정 요구량 병기 (예: `💵 4,500 · 🪙2`).
  - 부족 시: `chk.missingType === "gold"`이고 `!hasObtained("gold") || !state.goldKilnBuilt`이면 `neverObtainedSpec = getMissingProducerForItem("gold")` 연결, `chk.missingType === "star_crystal"`이고 `!hasObtained("star_crystal") || !state.starWorkshopBuilt`이면 `neverObtainedSpec = getMissingProducerForItem("star_crystal")` 연결! (타일 진입 시 기존 `#req-building-modal` + 3D 위치 안내 화살표가 자동으로 작동한다.)
- **`renderShop()`의 `wall` 탭 연동**:
  - `WALL_SPECS[nextWall]` 기준으로 비용(`💵`, `🪙`, `💠`)을 카드 설명과 버튼에 명확히 표시.
  - 구매 조건: `canPhase && state.gems >= spec.cost && getTotalItemCount("gold") >= spec.reqGold && getTotalItemCount("star_crystal") >= spec.reqCrystal`.
  - 구매 시 캐시·금·결정을 모두 차감.
  - 만약 `canPhase`는 충족했는데 `gold` 또는 `star_crystal`이 부족하고 해당 생산 건물이 미건설(`!state.goldKilnBuilt` 또는 `!state.starWorkshopBuilt`)이라면, 스킬 탭과 동일하게 **`lockedHint = true`**로 버튼을 활성화해 클릭 시 `showReqBuildingModal(getMissingProducerForItem(...))`로 안내 모달을 띄운다!

---

## Step 4. 튜토리얼 개편 & 보스 사전 경고 HUD 추가 (`src/gameplay.js`)

### 4.1 초보자 튜토리얼 1~6단계 개편 (Stage 5 절벽 해소 & 가마 체험 유도)
기존 5~6단계(`별가루 공방 → 별빛 결정`)는 초반 Stage 5 이전에 쓸 곳이 없어 초보 유저의 자금·시간을 낭비시켰으므로 아래와 같이 개편한다:

| 단계 | 제목 (`TUTORIAL_STEPS`) | 완료 조건 (`updateTutorial`) | 3D 화살표 목표 |
|---|---|---|---|
| 1 | `1. 광석 캐서 가방 업그레이드` | `state.bagLv >= 1` | 광석 채집장 → 원석 교역소 → 가방 강화소 타일 |
| 2 | `2. 연구실 Lv.1 지어보기` | `state.labLv >= 1` | 광석 채집장/교역소(`💵 400`) → 북쪽 `energy_lab` 타일 |
| 3 | `3. 별가루 캐서 1차 에너지 만들기` | `state.dim1 >= 10` | 별가루 채집장 → 연구실 투입구 → `🔮 1차 타일` |
| 4 | `4. 스킬 레벨업 해보기` | `state.skillStage > 1 \|\| state.skillLv >= 2` | (비용 `🔮 40`) `[✨ 스킬 진화]` 버튼 유도 |
| 5 | **`5. 1번째 요정(광석) 소환하기`** | **`state.fairyCount >= 1`** | (비용 `🔮 50`) 북동쪽 **`fairy_shrine` 건설 타일** |
| 6 | **`6. 금 나와라 뚝딱 가마 지어보기`** | **`state.goldKilnBuilt`** | (비용 `💵 1,000`) 서쪽 **`gold_kiln` 건설 타일** |

*(1~4단계 안내 텍스트의 연구실 Lv.1 비용 `500원 → 400원`, 스킬 Lv.2 비용 `50개 → 40개`, 연구실 투입량 `10개 → 5개`도 함께 동기화한다.)*

### 4.2 보스 Stage 사전 경고 배너 (`updateTutorial` 휴식 안내 확장)
- 튜토리얼 완료 여부와 무관하게(또는 `stepNum > 6` 및 휴식 중 `ui-guide-text` 갱신 시), **휴식 중(`!runtime.stageActive && !state.allCleared`)** 이면서 **현재 예정된 Stage가 보스 Stage(`state.stage % 5 === 0`)** 이고 **스킬 단계가 보스 면역 돌파 조건(`reqStage = getCurrentPhase() + 1`) 미만**일 때:
  - 필요 누적 에너지(현재 단계·레벨에서 `reqStage Lv.1`까지 남은 총 에너지량 및 해당 차원 티어 아이콘)를 계산한다.
  - 상단 가이드 텍스트(`#ui-guide-text`)에 눈에 띄는 경고 문구를 표시한다:
    `⚠️ 다음 STAGE ${state.stage} 보스 [${PHASE_THEMES[phase].boss.name}] — 스킬 ${reqStage}단계 필수! (${eMeta.icon} ${needAmt} 더 필요)`
  - 가이드 배지(`#ui-guide-step`)는 `👑 BOSS`로 표시해 보스전 직전임을 직관적으로 인지시킨다.

---

## Step 5. 검증 체크리스트 (구현 완료 후 필수 수행)

1. **구문 검사**:
   - `node --check src/gameplay.js` → 종료 코드 `0` 확인.
2. **치명적 버그 4종 회귀 테스트**:
   - [ ] 연구실 Lv.4 투입구에 `stardust`를 20개 남긴 채 Lv.5 업그레이드 → 별가루 20개가 `state.resources.stardust`로 전량 환불되고 `labInputQueue`가 비워지며, `star_crystal` 없이는 `dim3`가 절대 생산되지 않는지 확인.
   - [ ] 연구실 Lv.3 / Lv.5에서 `1차(🔮)` 및 `2차(💠)` 에너지가 계속 생산되어 요정 1~4호기 소환이 영구히 막히지 않는지 확인.
   - [ ] 2번 요정 소환 후 별가루가 `runtime.labInputQueue`에 직접 투입되어 영웅이 북쪽에 가지 않아도 연구실 타이머가 돌아가는지 확인.
   - [ ] 3번 요정(가마 건설 시)이 금 가마에 광석을, 4번 요정(Lv.5 + 공방 건설 시)이 별가루 공방에 별가루를 투입하는지 확인.
   - [ ] 영웅을 동쪽 성문(`x = 18.0`) 방향으로 끝까지 이동해도 `x = 17.2`에서 멈추고 성문 밖으로 나가지 않는지 확인.
3. **템포·즉시 시작·가공품 연동 테스트**:
   - [ ] 첫 대기 `02:20`, 휴식 `00:45`, 전투 `00:36`, 연구실 타이머 `10s` 표시 확인.
   - [ ] 휴식 시간 `30s+` 남은 상태에서 `⚡ 지금 시작` 클릭 시 연구실 에너지·요정 수금·가공 큐가 즉시 정산되는지 확인.
   - [ ] 연구실 Lv.3(`💵 4,500 + 🪙 금 2`) 및 성벽 3단계(`💵 4,000 + 🪙 금 4`)에서 금 미보유 + 가마 미건설 상태로 접근/클릭 시 `#req-building-modal` 안내 모달과 3D 화살표가 정상 작동하는지 확인.
   - [ ] Stage 5 진입 전 휴식 시간(`skillStage === 1`)에 상단 가이드에 `👑 BOSS` + 필요 스킬/부족 에너지 경고가 정상 표시되는지 확인.
   - [ ] 기존 그래픽 파이프라인(HDR Bloom, 1~6단계 Skill VFX, 건물 위치, 오버레이 일시정지)에 콘솔 에러나 회귀가 없는지 확인.

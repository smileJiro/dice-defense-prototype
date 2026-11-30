# 6. 기술 구조 (프로토타입)

## 6.1 원칙
- 기능 하나 = 스크립트 하나. 모듈끼리는 서로 직접 부르지 않고 **이벤트**로만 주고받음
- `index.html`에서 `<script>` 한 줄을 빼면 그 기능만 빠지고 나머지는 동작
- 서버 없이 `index.html`을 브라우저로 열어 실행 (일반 `<script>`, ES 모듈 안 씀 — 클래스는 `App.board.Cell` 처럼 공용 이름 아래에 둠)
- **게임 규칙(도메인)은 클래스**, 화면·연출은 이벤트로 연결하는 혼합 구조. Unity로 옮길 때 클래스를 C# 클래스로 거의 그대로 옮길 수 있게

## 6.1.1 핵심 클래스와 확장 지점
| 클래스 / 장치 | 위치 | 역할 |
|---|---|---|
| `Cell` | board.js | 칸 하나: 직군 + 칸 속성 목록. 값 객체(바꿀 땐 `with()`로 새 칸) |
| `Board` | board.js | 6×6 칸: 읽기·쓰기·이웃·개수·스냅숏/되돌리기 · `group(r,c,link,ok)` 체인 묶음 (화면·덱 순환·봇이 같이 씀) |
| `App.board.setCell` / `transform` | board.js | 칸 단위 변경 → `board:cell` 이벤트 (그 칸만 다시 그림, 굴림 회차 유지). 보드 통째 교체는 `board:changed` |
| `App.board.defineMod` | board.js · cell-mods.js | 칸 속성 등록 (아이콘·이름·색). 효과는 훅으로 구현 |
| `App.hooks` | core.js | 계산 중간에 끼어드는 자리: `chain:link`(체인 연결) · `chain:node`(체인에 낄 수 있는 칸 — 소진 노드 제외) · `dice:target`(주사위 칸 옮기기 — 미끄러짐·유물) · `chain:worth`(소환 가치) · `chain:enh`(소환 유닛 강화) · `chain:combo`(피니시 문구) · `deck:spend`(소진할 노드) · `deck:keep`(순환 때 제자리) · `unit:stats`(능력치, ctx.team = 진형) · `gold:gain`(얻는 골드) · `sell:price`(판매 가격) · `summon:spawn`(소환 유닛·가치·복제 수) |
| `App.gate` / `request` / `can` | core.js · game.js | 비용이 드는 행동 허가 (소환·강화·전투 시작) |
| `Stage` · `Run` | game.js | 스테이지(라운드·순번·종류·레벨) · 한 판(스테이지 목록·골드·기지 체력) |
| `App.game.after(fn)` | game.js | 전투 뒤 단계 등록 (async — 보상 고르기). 차례로 기다린 뒤 다음 스테이지 |
| `Item` · `NodeItem` · `RelicItem` | items.js | 아이템 공통(가격·희귀도·`acquire()`) · 노드 아이템(얻는 즉시 노드를 골라 `apply(r,c)`) · 유물(얻으면 `App.relics.add`). 보상과 상점이 같은 풀을 씀 |
| `App.nodeTarget.pick()` | node-target.js | 마우스로 노드 하나 고르기 (Promise) |
| `Job` · `EnemyDef` · `Unit` | units.js | 직업 정의 · 적 정의 (데이터 읽기 전용 보기) · 진형 유닛 하나(`def`·`name`·`stats()`) |
| `Fighter` | combat.js | 전투원 하나: 기본 능력치 × 버프 × 비례 증가 · 기본 공격 · 마나 · 어빌리티 시스템 |
| `Ability` · `AbilitySpec` · `AbilitySystem` | abilities.js | GAS 구조: 어빌리티 정의(GA) · 부여된 어빌리티 하나의 상태(Spec) · 전투원 한 명의 어빌리티 관리자(ASC — 부여·회수·시점 전달·마나 사용). 특수 어빌리티는 `Ability`를 상속해 `App.abilities.register` |
| `App.units.grant` / `revoke` | units.js | 유닛에 어빌리티 부여·회수 (아이템이 쓰는 자리) |

## 6.2 파일 위치
| 경로 | 내용 |
|---|---|
| `index.html` | 게임 화면 (배치·스타일, 모듈 불러오기) |
| `js/` | 기능 모듈 |
| `js/data/` | 데이터 (기획·밸런스 수치) — `balance-targets.js`: 밸런싱 판정 기준 / `units.js`: 직업·적·소환수의 트리·기본 공격·어빌리티 목록·강화 효과 / `abilities.js`: 어빌리티 정의 / `attributes.js`: 능력치(단계 기초·직군·직업·소환수)·방어 상수 (**엑셀에서 자동 생성**, 직접 고치지 않음) |
| `data/` | 기획 원본 파일 — `CharacterAttributeSet.xlsx`: 캐릭터 초기 능력치 엑셀 |
| `tools/` | 작업 도구 — `sync-attributes.cmd`: 엑셀 → `js/data/attributes.js` 변환 |
| `art/` | 게임에서 쓰는 그림 (초상화, 몬스터, 전장) |
| `assets/` | 그림 원본 (아틀라스) |
| `lib/` | Three.js r149, Rapier 0.12 (3D 물리 주사위) |
| `docs/` | 기획 문서, 외부 요청서 |

## 6.3 모듈
| 분류 | 모듈 | 역할 |
|---|---|---|
| 기반 | `core.js` | 이벤트, 설정 등록, 부팅, 연출 공통(색·흔들림·타이밍) |
| | `settings.js` · `drawer.js` | 설정 항목(묶음·설명·값 입력) · 설정 패널(탭·열기·닫기) |
| | `uiscale.js` | 화면 전체 배율 (창 크기에 맞춰 자동) |
| 소환 | `board.js` · `board-edit.js` | 소환 보드(칸 모델 Cell·Board) · 보드 편집(개발용, 칸 속성 붓) |
| | `cell-mods.js` · `deck-nodes.js` | 각인 (조커·골드·쌍둥이·무장·수호·고정·재생·증폭 — 체인 안에서 칸마다 발동) · 덱압축 각인(동화·전파)과 변환 아이템 |
| | `node-cards.js` | 덱 변형 카드 (집중·대집중·각인 — 보상·상점 공용 아이템) |
| | `items.js` · `node-target.js` | 아이템 구조(Item·NodeItem) · 노드 고르기 |
| | `dice3d.js` · `round.js` · `cursor.js` | 3D 주사위 · 굴리기 순서 · 커서 |
| | `chain.js` · `chain-view.js` · `enhance.js` | 체이닝 연출 · 체인 묶음 표시 · 강화 주사위 |
| 덱빌딩 | `deck.js` | 덱 순환 (노드 소진 · 미끄러짐 · 절반 아래면 순환 — 08장) |
| | `chain-worth.js` · `chain-preview.js` | 체인 = 소환 가치 (계산·가치 표시·단계 문턱) · 행 주사위 뒤 체인 예고 배지 |
| | `relics.js` · `draft.js` · `synergy.js` | 유물 10종 · 전투 보상(덱 변형 3장 중 1장, 보스는 유물) · 직군 결속(2·4·6기) |
| 캐릭터 | `data/attributes.js` · `data/units.js` · `units.js` | 능력치(엑셀에서 생성) · 캐릭터 정의 · 둘을 합쳐 읽는 클래스(Job·EnemyDef·Unit)와 편집 변경분 저장 |
| | `data/abilities.js` · `abilities.js` | 어빌리티 정의 · 어빌리티 시스템(Ability · AbilitySpec · AbilitySystem) |
| | `balance-editor.js` | 밸런스 편집기(설정 → 밸런스, Shift+E) |
| 진형 | `battle.js` · `promote.js` · `portraits.js` | 진형·대기석(출전 인원 상한 — 09장)·합성(3차 다음 각성, 대기석 포함) · 승급 창(직업 트리는 데이터) · 초상화 |
| | `awaken.js` | 각성 능력치 배율 · 불꽃 테두리 · 각성 순간 연출 |
| | `enemies.js` · `stats.js` · `tooltip.js` | 레벨·웨이브 표 · 능력치 계산 · 툴팁(전투 중에도 — 지금 체력·마나) |
| 전투 | `combat.js` | 자동 전투 엔진 (계산만, 화면 없음) · 웨이브(수 제한 없음, 빈칸 어디든 배치) · 전투원(Fighter) · 엔진 팩토리(`create`) — 게임용 인스턴스 + 헤드리스 시뮬레이션 인스턴스 |
| | `rng.js` · `sim.js` · `sim-bot.js` | 시드 난수(재현성) · 밸런싱 시뮬레이션(헤드리스 실행·지표 수집·보존 법칙 검사·통계 — docs/balance) · 덱빌딩 봇(한 판을 덱 규칙 그대로 흉내 — 보상 전략 none·imprint·focus, 레벨 배율 맞춤) |
| | `combat-view.js` | 전투 장면 표시, 시작·결과·진형 복귀 |
| | `vfx-temp.js` | 임시 이펙트 (스프라이트를 받으면 교체) |
| 진행 | `game.js` | 라운드·스테이지 흐름(Run·Stage) · 골드 · 기지 체력 · 결과·게임 오버 (빼면 무료·무한 모드) |
| | `shop.js` | 상점 스테이지 (덱 변형 카드 3장 + 유물 1개 · 다시 진열 2G · 품절 · 취소 시 환불) |
| | `sell.js` | 유닛 판매 (끌어서 판매 칸에) |
| | `dps-meter.js` | 유닛 딜량 지표 (가한·받은 피해, 회복량) |
| | `battle-bar.js` | 전투 현황 바 (아군·적군 체력 합 비율) |
| 사운드 | `audio.js` | 사운드 매니저 (레이어, 겹침 처리) |
| | `sfx.js` · `combat-sfx.js` · `bgm.js` | 주사위·보드 효과음 · 전투 효과음 · 배경음 |
| | `sound-toggle.js` | 소리 켜기·끄기 버튼 |
| 테스트 | `dev-spawn.js` | 치트 유닛 소환 (Z+빈칸 클릭 → 직업 목록 → 그 칸에 소환, `App.battle.spawn`) |
| | `devtools.js` | 개발 도구 매니저(DevTools): 테스트 명령 모음 — ` 키 패널 · Shift+글자 단축키 · Shift+노드 클릭 소환 · 콘솔 `App.dev.run(id)`. 다른 모듈도 `App.dev.register()`로 명령 추가 |

각 모듈 첫머리 주석에 받는 이벤트·보내는 이벤트·제공하는 API가 적혀 있고, 이벤트 전체 목록은 `core.js` 첫머리에 있음.

## 6.4 데이터 주도 구조 · 밸런스 편집
코드에는 캐릭터 수치가 없음. 두 곳의 데이터를 `units.js`가 불러올 때 합침.

| 무엇 | 원본 | 게임이 읽는 파일 |
|---|---|---|
| **초기 능력치**(체력·공격력·방어·공속·사거리·회복량) = **단계 기초(Tier) + 직군 추가(Class) + 직업 추가(Ally)** · 최대 마나(Ally, 그대로) · 방어 상수 · 마나 획득량 · 소환수 능력치 | 엑셀 `data/CharacterAttributeSet.xlsx` | `js/data/attributes.js` (변환 도구가 만듦) |
| 직업 트리 · 이름·그림·설명 · 기본 공격 · 어빌리티 목록 · 강화 효과 · 소환수 | `js/data/units.js` | 같은 파일 |
| 어빌리티 정의 | `js/data/abilities.js` | 같은 파일 |

### 엑셀 → 게임
1. 엑셀의 **Ally**(아군 직업) · **Enemy**(적군) · **Summon**(소환수) · **Rules**(방어 상수·마나) 시트에서 연노랑 칸을 고치고 저장
2. `tools/sync-attributes.cmd` 더블클릭 → `js/data/attributes.js`를 다시 만듦 (엑셀 프로그램 없이 xlsx를 직접 읽음, 엑셀을 열어 둔 채로 돌려도 됨)
3. 게임을 새로 고치면 반영

- 시트 형식: 1행 = 프로그램이 읽는 키, 2행 = 한글 머리글, 3행부터 데이터. **Tier**: tier1~3 (tier = 단계) · **Class**: 직군 × 단계(tier 1·2·3) · **Ally**: 직업마다 한 줄(class · tier는 참고, + 칸은 더하는 값 — 음수 가능, 최대 마나는 그대로, 회색 = 칸은 최종 값 미리보기) · **Summon**: 1·2·3차 세 줄 · Enemy: 단계 없음
- 검사: 숫자가 아님 · 빈칸 · (더하는 칸이 아닌데) 음수 · **합산한 최종 스탯**(체력·공속 > 0, 사거리 1 이상 정수, 그 밖 ≥ 0 — 전직 전 상태 포함) · 체력/공속 0 · 사거리가 정수 아님 · 최대 마나가 정수 아님 · 단계가 1·2·3이 아님 · 단계 줄 빠짐·중복 · ID 중복 · 시트·키 없음 → **변환하지 않고** 문제 행을 알려 줌
- 엑셀에 없는 ID / 엑셀에만 있는 ID는 게임이 경고(콘솔 · 밸런스 편집기 위쪽). 새 직업은 `units.js`에 먼저 정의하고 엑셀에 행을 추가

### 능력치 계산
단계 기초 + 직군 추가 + 직업 추가 (단계 = 전직 차수, 합성·소환·치트 소환 모두 같음 — 성급 개념 없음) → 강화 효과 → 훅(`unit:stats`, 유물 등)

### 밸런스 편집기 (설정 → ⚖ 밸런스, `Shift+E`)
- 탭: **기초·직군**(단계 기초 · 직군 추가 — 고치면 그 단계·직군 직업 전부 바뀜) · **아군 직업**(직업 추가치 · 최대 마나, 오른쪽에 최종 체력·공격·초당) · 적군·소환수(소환수는 단계 골라 편집) · 어빌리티 · 공통 규칙
- 행의 상세(▾)에서 이름·역할·설명, 기본 공격 JSON, 어빌리티 목록(고르기로 추가)을 고침. 어빌리티 탭에서 정의 JSON 편집·새 어빌리티 (적용 전에 형식 검사)
- 원본과 다른 칸은 노란색, 더블클릭하면 원본으로. 고친 값은 **원본과 다른 부분(변경분)만** 브라우저에 임시 저장 (엑셀 값 위에 덮어씀)
- **📋 엑셀용 복사**: 지금 탭의 능력치 표를 엑셀 시트와 같은 열 순서로 복사(Ally = 직업 추가치 · Tier · Class · Summon은 단계별 세 줄) → 엑셀의 같은 이름 시트 A3 칸에 붙여넣으면 확정
- **내보내기**: 변경분 / 전체 데이터 JSON (공격·어빌리티 목록은 `data/units.js`, 어빌리티 정의는 `data/abilities.js`에 옮기면 확정) · **가져오기**: JSON 붙여넣기

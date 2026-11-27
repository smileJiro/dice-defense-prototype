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
| `Board` | board.js | 6×6 칸: 읽기·쓰기·이웃·개수·스냅숏/되돌리기 |
| `App.board.setCell` / `transform` | board.js | 칸 단위 변경 → `board:cell` 이벤트 (그 칸만 다시 그림, 굴림 회차 유지). 보드 통째 교체는 `board:changed` |
| `App.board.defineMod` | board.js · cell-mods.js | 칸 속성 등록 (아이콘·이름·색). 효과는 훅으로 구현 |
| `App.hooks` | core.js | 계산 중간에 끼어드는 자리: `chain:link`(체인 연결) · `unit:stats`(능력치) · `gold:gain`(얻는 골드) · `summon:spawn`(소환 유닛·복제 수) |
| `App.gate` / `request` / `can` | core.js · game.js | 비용이 드는 행동 허가 (소환·강화·전투 시작) |
| `Stage` · `Run` | game.js | 스테이지(라운드·순번·종류·레벨) · 한 판(스테이지 목록·골드·기지 체력) |
| `Item` · `NodeItem` | items.js | 아이템 공통(가격·구매 가능 여부·`acquire()`) · 노드 아이템(얻는 즉시 노드를 골라 `apply(r,c)`). 유물·액티브는 같은 방식으로 상속해 추가 |
| `App.nodeTarget.pick()` | node-target.js | 마우스로 노드 하나 고르기 (Promise) |

## 6.2 파일 위치
| 경로 | 내용 |
|---|---|
| `index.html` | 게임 화면 (배치·스타일, 모듈 불러오기) |
| `js/` | 기능 모듈 |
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
| | `cell-mods.js` · `deck-nodes.js` | 노드 속성 (조커·골드·쌍둥이) · 덱압축 노드(동화·전파)와 노드 변환 아이템 |
| | `items.js` · `node-target.js` | 아이템 구조(Item·NodeItem) · 노드 고르기 |
| | `dice3d.js` · `round.js` · `cursor.js` | 3D 주사위 · 굴리기 순서 · 커서 |
| | `chain.js` · `chain-view.js` · `enhance.js` | 체이닝 · 체인 묶음 표시 · 강화 주사위 |
| 진형 | `battle.js` · `promote.js` · `portraits.js` | 진형·합성 · 승급 창·직업 트리 · 초상화 |
| | `enemies.js` · `stats.js` · `tooltip.js` | 적 배치 · 능력치 계산 · 툴팁 |
| 전투 | `attacks.js` | 직업·적별 기본 공격 정의 (데이터) |
| | `combat.js` | 자동 전투 엔진 (계산만, 화면 없음) |
| | `combat-view.js` | 전투 장면 표시, 시작·결과·진형 복귀 |
| | `vfx-temp.js` | 임시 이펙트 (스프라이트를 받으면 교체) |
| 진행 | `game.js` | 라운드·스테이지 흐름(Run·Stage) · 골드 · 기지 체력 · 결과·게임 오버 (빼면 무료·무한 모드) |
| | `shop.js` | 상점 스테이지 (진열 3개 · 구매 · 품절 · 취소 시 환불) |
| | `sell.js` | 유닛 판매 (끌어서 판매 칸에) |
| | `dps-meter.js` | 유닛 딜량 지표 (가한·받은 피해, 회복량) |
| | `battle-bar.js` | 전투 현황 바 (아군·적군 체력 합 비율) |
| 사운드 | `audio.js` | 사운드 매니저 (레이어, 겹침 처리) |
| | `sfx.js` · `combat-sfx.js` · `bgm.js` | 주사위·보드 효과음 · 전투 효과음 · 배경음 |
| | `sound-toggle.js` | 소리 켜기·끄기 버튼 |
| 테스트 | `devtools.js` | 개발 도구 매니저(DevTools): 테스트 명령 모음 — ` 키 패널 · Shift+글자 단축키 · Shift+노드 클릭 소환 · 콘솔 `App.dev.run(id)`. 다른 모듈도 `App.dev.register()`로 명령 추가 |

각 모듈 첫머리 주석에 받는 이벤트·보내는 이벤트·제공하는 API가 적혀 있고, 이벤트 전체 목록은 `core.js` 첫머리에 있음.

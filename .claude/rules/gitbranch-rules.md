## 브랜치 구조

```
main                           ← 항상 플레이 가능한 기준 버전. 플레이테스트 태그(v0.x)도 여기서
├── balance                    ← 밸런스 수치·데이터 전용 (오래 유지 — 다른 브랜치가 merge로 받아 감)
├── feature/coordinate-dice    ← 새 기능
├── fix/drop-needs-click       ← 버그 수정
├── refactor/summon-state      ← 동작 변경 없는 구조 개선
└── exp/five-dice              ← 결과가 불확실한 기획 실험 (채택 or 폐기)
```

1인 프로젝트라 `develop` 통합 브랜치는 두지 않습니다. 작업 브랜치는 main에서 따서 main으로 돌아옵니다.
이슈 트래킹을 하지 않으므로 브랜치 이름에 이슈 번호는 넣지 않습니다.

| 브랜치 | 설명 |
| --- | --- |
| `main` | 항상 브라우저에서 열어 플레이 가능한 상태. 깨진 상태로 push 금지 |
| `balance` | 밸런스 수치·데이터만 고치는 오래 유지하는 브랜치. 실험 브랜치들은 여기서 merge로 받아 감 (아래 '밸런스 브랜치') |
| `feature/*` | 새 기능, 새 규칙 |
| `fix/*` | 버그 수정 |
| `refactor/*` | 동작 변경 없는 코드 정리 |
| `exp/*` | 기획 실험 (예: 5주사위, 좌표 주사위). 채택하면 main에 머지, 폐기하면 브랜치 삭제 |

### main에 직접 커밋해도 되는 경우
아래처럼 작고 위험이 낮은 변경은 브랜치 없이 main에 바로 커밋합니다.
- 문서 수정 (README, 규칙, 기획 메모)
- 밸런스 수치 1~2개 조정
- 오타, 문구 수정

그 밖의 변경은 작업 브랜치에서 합니다.

---

## 밸런스 브랜치 (`balance`)

실험 브랜치가 여러 개 동시에 돌아가도 **밸런스 수치는 한 곳에서만** 고치고, 나머지는 받아 가기만 한다.

### 밸런스 파일 — `balance`에서만 고침
| 파일 | 내용 |
| --- | --- |
| `data/CharacterAttributeSet.xlsx` | 캐릭터 능력치 원본 (**바이너리 — Git이 합치지 못함. 두 브랜치가 각자 고치면 반드시 충돌**) |
| `js/data/attributes.js` | 엑셀에서 생성 (`tools/sync-attributes.cmd`) — 직접 고치지 않음 |
| `js/data/abilities.js` 의 수치 | 배율 · 지속 시간 · 범위 · 마나 같은 숫자 |
| `js/data/units.js` 의 수치 | 공격 옵션(치명타 확률 · 광역 · 둔화 등) 숫자 |
| `js/enemies.js` 의 `LEVELS` | 레벨 구성 · 배율 |
| `js/game.js` · 경제 수치 | 골드 · 비용 · 기지 체력 등 |
| `docs/balance/` | 측정 기록 |

- 다른 브랜치에서 이 파일들의 **숫자를 고치지 않는다**. 고칠 일이 생기면 `balance`에서 고치고 받아 간다.
- 새 스킬 · 새 효과처럼 **엔진 코드가 필요한 변경은 기능 변경**이다 — 기능 브랜치(또는 실험 브랜치)에서 만든다. 수치만 `balance`에서.
  - 예외: 모든 브랜치에 똑같이 필요한 스킬 교체(예: 검성 회오리바람)는 `balance`에 먼저 넣고 다른 브랜치가 받아 간다.

### 받아 가기 — merge (cherry-pick 아님)
```bash
git checkout exp/bench-cap
git merge balance
```
- merge로 받아야 이력이 이어져서 다음 갱신도 충돌 없이 된다.
- 엑셀 · `attributes.js`가 충돌하면 **`balance` 쪽을 고른다** (`git checkout --theirs <파일>`).
- 받는 브랜치: 지금 진행 중인 실험 브랜치 (`exp/bench-cap` · `exp/free-field`). 실험이 끝나 main에 합치면 `balance`도 main에 합치고, 그 뒤로는 main 기준으로 받는다.

---

## 브랜치 네이밍 규칙

```
feature/coordinate-dice      # 새 기능
fix/drop-needs-click         # 버그 수정
refactor/summon-state        # 구조 개선
exp/five-dice                # 기획 실험
```

- 영어 소문자와 하이픈(`-`)만 씁니다.
- 무엇을 하는 브랜치인지 이름만 보고 알 수 있게 짓습니다.

---

## ⚠️ 핵심 원칙

- `feature/*`, `fix/*`, `refactor/*`는 **짧게 유지**합니다. 하루 이틀 안에 main에 머지하는 것이 목표이고, 길어지면 더 작은 단위로 나눕니다.
- `exp/*`는 기획 판단이 날 때까지 유지해도 됩니다. 결론이 나면 바로 머지하거나 삭제합니다.
- **복사본 파일로 버전을 관리하지 않습니다.** (`index_5dice.html`, `index.backup-*.html` 같은 파일 대신 브랜치를 씁니다)
- 머지한 브랜치는 **바로 삭제**합니다.

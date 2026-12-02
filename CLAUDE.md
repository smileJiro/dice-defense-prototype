# 프로젝트 안내 (Claude용)

좌표 주사위(행·열)로 소환하고 자동 진형 전투로 싸우는 디펜스 **프로토타입**입니다.
본 프로젝트는 이후 Unity로 새로 만들 예정이며, 이 프로토타입은 재미·밸런스 검증용입니다.

- 사용자에게는 한국어로 설명합니다.
- 게임은 서버 없이 `index.html`을 브라우저로 열어 확인합니다.
- 구조: `index.html`(화면) + `js/`(기능 모듈, 이벤트 버스로 연결) + `js/data/`(캐릭터 데이터 — `units.js` 캐릭터 정의·어빌리티 목록, `abilities.js` 어빌리티 정의) + `data/CharacterAttributeSet.xlsx`(캐릭터 능력치 엑셀 원본 → `tools/sync-attributes.cmd`로 `js/data/attributes.js` 생성 — 이 생성 파일은 직접 고치지 않음) + `art/`(게임용 그림) + `assets/`(그림 원본) + `lib/`(Three.js·Rapier)
- 기능은 한 모듈 = 한 기능으로 나누고, 모듈끼리는 `core.js`의 이벤트로만 주고받게 만듭니다.
- 기획은 [docs/design/](docs/design/README.md)에 **확정된 내용만** 적습니다. 규칙이 확정되거나 바뀌면 해당 문서도 같이 고칩니다.
- 밸런싱은 [docs/balance/](docs/balance/README.md)의 테스트 전략(시뮬레이션 → 지표 → 해석 → 수정)을 따릅니다.

## Git 규칙 (반드시 지킬 것)
전체 규칙은 `.claude/rules/`에 있습니다.
- [gitbranch-rules.md](.claude/rules/gitbranch-rules.md): 브랜치 구조와 이름
- [gitcommit-rules.md](.claude/rules/gitcommit-rules.md): 커밋 메시지 형식과 주의 사항
- [GitWorkflow.md](.claude/rules/GitWorkflow.md): 작업 흐름, 머지 전 체크리스트, 배포, Claude 작업 규칙

핵심 요약:
- 커밋 메시지와 PR 설명에 **Claude나 AI 관련 문구, `Co-Authored-By` 트레일러를 절대 넣지 않습니다.**
- 커밋·push·브랜치 작업은 **사용자가 요청하거나 승인했을 때만** 합니다.
- 메시지 형식: `<타입>(<범위>): <한국어 설명>`
- 강제 push와 이미 올린 커밋 수정은 하지 않습니다.
- **밸런스 수치(엑셀 · attributes.js · 레벨표 · 어빌리티 숫자)는 `balance` 브랜치에서만 고치고**, 다른 브랜치는 `git merge balance`로 받아 갑니다.

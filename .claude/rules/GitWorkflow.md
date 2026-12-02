## 1. 작업 흐름

### 새 작업 시작 시

```bash
# 1. main 최신화
git checkout main
git pull origin main

# 2. 작업 브랜치 생성 및 이동
git checkout -b feature/coordinate-dice

# 3. (선택) 원격에도 등록 — 다른 PC에서 이어서 하거나 백업하고 싶을 때
git push -u origin feature/coordinate-dice
```

### 작업 완료 후 main에 합치기

1인 프로젝트라 PR과 리뷰어 지정은 필수가 아닙니다. 아래 체크리스트를 확인한 뒤 로컬에서 바로 머지합니다.

```bash
# 1. main 최신화
git checkout main
git pull origin main

# 2. 작업 브랜치를 main에 머지
git merge feature/coordinate-dice

# 3. 충돌이 있으면 해결 후 커밋, 없으면 그대로 push
git push origin main

# 4. 머지한 브랜치 삭제
git branch -d feature/coordinate-dice
git push origin --delete feature/coordinate-dice   # 원격에 올렸던 경우만
```

변경을 따로 기록해 두고 싶을 때(큰 기능, 기획 실험 채택 등)는 GitHub에서 PR을 만들어 머지해도 됩니다.

### 밸런스 수치 바꾸기 (`balance` 브랜치)

```bash
# 1. 밸런스 브랜치에서 수치만 고치고 커밋 (balance(...) 타입)
git checkout balance
#    엑셀 수정 → tools\sync-attributes.cmd → 확인
git commit -m "balance(war): 검성 최대 마나 50"

# 2. 진행 중인 실험 브랜치마다 받아 가기 (merge)
git checkout exp/bench-cap && git merge balance
git checkout exp/free-field && git merge balance
#    엑셀 · attributes.js 충돌은 balance 쪽: git checkout --theirs <파일>
```
자세한 규칙(어떤 파일이 밸런스 파일인지)은 `gitbranch-rules.md`의 '밸런스 브랜치'.

### 실험 브랜치(exp/*) 정리

```bash
# 채택: main에 머지 (위와 동일)
# 폐기: 브랜치만 삭제
git branch -D exp/five-dice
git push origin --delete exp/five-dice   # 원격에 올렸던 경우만
```

---

## 2. 머지 전 체크리스트

main에 합치기 전에 아래 항목을 확인합니다.

```markdown
- [ ] index.html을 브라우저로 열었을 때 콘솔 에러 없음
- [ ] 핵심 흐름 1회 확인: 굴리기(행→열) → 보드 연출 → 소환 → 드래그 배치·합성 → 전투
- [ ] 3D 주사위 동작 확인 (멈춘 윗면과 보드 커서 좌표가 일치)
- [ ] 바꾼 규칙이 `docs/design/` 기획 문서와 일치
- [ ] 바꾼 규칙·수치가 화면 안내 문구와 일치
- [ ] 백업 복사본, zip 같은 생성물 미포함
- [ ] 커밋 메시지에 AI 관련 문구 없음
```

---

## 3. 플레이테스트 배포

다른 사람에게 플레이를 부탁할 버전은 main에 태그를 붙입니다.

```bash
git tag -a v0.1 -m "플레이테스트 1차: 주사위 I + 더하기/빼기 II"
git push origin v0.1
```

- 보내기용 zip은 태그를 붙인 커밋에서 만듭니다. (`index.html` + `js/` + `art/` + `lib/`)
- 버전 번호는 플레이테스트할 때마다 0.1씩 올립니다.

---

## 4. 본 프로젝트(Unity)로 옮길 때 바꿀 점

이 규칙은 Unity 본 프로젝트에 그대로 가져가는 것을 전제로 썼습니다. 옮길 때는 아래만 바꿉니다.

- **`.gitignore`**: Unity 표준 템플릿 사용 (`Library/`, `Temp/`, `Obj/`, `Build/`, `Logs/`, `UserSettings/`, `*.csproj`, `*.sln` 제외)
- **Git LFS**: 텍스처, 모델, 오디오 등 큰 바이너리는 LFS로 관리하고, 혼자 작업하더라도 큰 씬·프리팹은 LFS 잠금을 고려
- **Unity 설정**: Editor Settings에서 Asset Serialization = Force Text, Version Control = Visible Meta Files
- **머지 전 체크리스트**: "index.html을 브라우저로 열기" → "에디터 Play 모드에서 콘솔 에러 없음 + 빌드 성공"으로 교체
- **커밋 타입**: 필요하면 `anim`(애니메이션), `level`(씬·레벨 편집), `config`(ProjectSettings) 추가
- **범위 목록**: 실제 폴더·시스템 구조에 맞게 다시 정함

---

## 5. Claude 작업 규칙

- 커밋과 push는 **사용자가 요청하거나 승인했을 때만** 합니다. 작업이 끝났다고 임의로 커밋하지 않습니다.
- 브랜치를 만들거나 머지·삭제할 때도 먼저 사용자에게 알리고 진행합니다.
- **강제 push(`--force`), 이미 올린 커밋 수정(rebase, amend)은 하지 않습니다.** 꼭 필요하면 먼저 묻습니다.
- 커밋 메시지는 `gitcommit-rules.md`를 따릅니다.

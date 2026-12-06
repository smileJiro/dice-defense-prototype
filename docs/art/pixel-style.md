# 픽셀아트 스타일 기준 (exp/pixel-full)

캐릭터와 이펙트는 모두 **[pixelfx](https://github.com/patch-gg/pixelfx)(MIT) 방식으로 코드가 그린다.**
- 3D 뼈대(IK)에 옷과 무기를 입힌 뒤, 깊이 버퍼에서 픽셀로 칠한다. Dead Cells처럼 "3D를 저해상도 픽셀로 굽는" 방식이다.
- 손으로 점을 찍지 않는다. 그래서 직업이 늘어나도 명암·외곽선·비율이 흔들리지 않는다.

도구는 `pixel-art/pxfx/`에 있다.
- `vendor/`: pixelfx 원본 (`LICENSE`, `NOTICE.md` 포함).
- `hero-rig.mjs`: 옷을 입히는 리그. 원본 `rig.js`를 고친 사본이다.
- `build.mjs`: 직업·적 시트를 만든다.
- `fxpack.py`: 이펙트 시트를 묶는다.

## 1. 해상도와 밀도
| 대상 | 프레임 | 발바닥 | 리그 배율 | 비고 |
| --- | --- | --- | --- | --- |
| 아군 · 일반 적 | 128×128 | (58, 118) | 2 × 0.62 (키 약 50px) | 고블린·주술사 1.6 · 늑대 2.5 · 악마 2.2 (모두 × 0.62) |
| 보스 (오크 대장 · 골렘 · 리치) | 256×256 | (128, 236) | 3.1~4.3 × 0.72 | 확대하지 않는다. 리그를 크게 그릴 뿐이다 |

- 표의 배율 뒤 곱(× 0.62 · × 0.72)은 `build.mjs`의 `SIZE` · `SIZE_BIG`이다. 전장 칸(44px)보다 살짝 크게 맞춘 값이다.
- 초상화는 줄이기 전 시트에서 잘라 둔 것을 그대로 쓴다 (`portraits.py`를 다시 돌리면 작은 그림에서 잘림).
| 초상화 | 64×64 · 보스 128×128 | — | — | 대기 동작 첫 프레임에서 머리·상반신을 잘라 낸다 |

- 화면에는 **정수배로만** 확대한다(`image-rendering: pixelated`). 좌우 반전만 허용한다.
- 무기는 몸보다 짧게 그린다(`wscale` 0.7). 칼·지팡이가 프레임 밖으로 나가면 안 된다. `build.mjs`가 가장자리 닿음을 검사한다.

## 2. 칠하기 (pixelfx 규칙)
- 재질마다 4단 톤(밝음 → 어둠)을 쓴다. 표는 `hero-rig.mjs`의 `MATS`.
- 빛은 왼쪽 위 앞에서 온다. 바깥 외곽선은 잉크 `#1a1424` 1px이다.
- 파츠가 앞뒤로 겹치면 잉크로, 맞닿기만 하면 재질의 가장 어두운 톤으로 이음새를 그린다.
- 발광 재질(`emit`: fire · ice · holy · dark · life · time)은 그늘 없이 밝은 쪽 톤만 쓴다.

## 3. 캐릭터
- **시점:** 모두 같은 골격, 같은 3/4 시점(`yaw` 0.5)이다. 오른쪽을 보고, 적은 반전한다.
- **머리:** 1.7배로 키운 머리다. 비율은 가분수에 가깝다. 작은 화면에서 얼굴이 읽히게 하려는 것이다.
- **얼굴:** 밝은 톤 하나로 평평하게 칠한다. 이음새와 그늘이 얼굴을 가르지 않게 한다.
- **눈:** 짙은 세로 눈(1×3px) 두 개를 3~4px 간격으로 둔다. 흰자는 없다. 몬스터는 눈 색으로 성격을 준다 (고블린 노랑, 해골 빨강, 리치 초록).
- **로브:** 로브를 입으면 다리를 그리지 않는다(발끝만). 걸음 폭도 좁힌다.
- **동작:** 4동작 × 4프레임이다. 행 순서는 idle · walk · attack · skill이다. pixelfx 효과의 act 자세에서 가져왔다.

  | 스타일 | 출처 | 쓰는 직업 |
  | --- | --- | --- |
  | sword | sword-slash | 전사 · 기사 · 성기사 · 수호기사 · 검성 · 성전사 |
  | heavy | heavy-cleave (기술 = 회전 베기) | 광전사 · 전쟁군주 |
  | hammer | hammer-smash | 오크 대장 · 골렘 |
  | bow / xbow | arrow-shot | 궁수 계열 · 해골 / 석궁장인 |
  | caster | fireball-throw + 지팡이 | 마법사 계열 · 광신도 · 주술사 · 리치 |
  | holy | holy-smite · heal | 성직자 계열 |
  | book · dagger · claw | — | 퇴마사 · 고블린 · 악마 |
  | beast | 전용 골격 (종종걸음 · 뛰어 물기 · 하울링) | 늑대 |
  | golem | 전용 골격 (두 주먹 내려찍기 · 팔 막기 후 포효) | 골렘 |

- **단계별 꾸밈:**
  - 1차: 수수한 천·가죽.
  - 2차: 직업 색과 상징 장비 (투구·두건·모자·방패·지팡이 머리).
  - 3차: 금 장식(어깨·허리띠), 긴 망토, 왕관·주교관 같은 표식.
- **직군 색:** 전사 빨강·강철, 마법사 파랑·보라, 궁수 초록·가죽, 성직자 흰색·금.

- **사람 골격이 아닌 몬스터:** 같은 도형(구 · 타원체 · 쓸기)과 같은 칠하기 규칙으로 전용 골격을 따로 짠다 (`hero-rig.mjs`의 `drawBeast` · `drawGolem`, 의상의 `beast` 값으로 고름).
  - **늑대:** 네 발. 대각선 두 다리가 번갈아 걷는다. 등에 짙은 털, 목 위에 삐죽한 갈기가 있다. 같은 털끼리는 이음선을 그리지 않아 한 덩어리로 보인다.
  - **골렘:** 바위 덩이를 쌓은 몸이다. 어깨 사이에 파묻힌 작은 머리와 튀어나온 이마 아래 빛나는 눈이 있다. 굵은 팔과 바위 주먹을 단다. 어깨·머리엔 이끼, 가슴엔 빛나는 룬 균열, 등엔 수정이 붙는다. 바위끼리는 이음선을 남겨 돌을 쌓은 느낌을 낸다.

## 4. 이펙트
pixelfx 라이브러리의 효과를 시트로 구워서(`render.mjs --sheet --no-actor`) 쓴다. 15fps로 솎는다.
게임은 목록을 `art/px/fx/fx.js`(`window.PX_FX`)로 읽는다. `index.html`을 파일로 바로 열면 브라우저가 `fetch`를 막기 때문이다. 속성은 같은 효과를 팔레트만 바꿔 쓴다 (fire · ice · holy · dark · time · life).

| 게임 이름 | pixelfx 효과 |
| --- | --- |
| hit_* · crit | impacts/hit-spark (속성 팔레트) · impacts/crit-hit |
| slash · slash_heavy | melee/sword-slash · melee/heavy-cleave |
| heal · buff · shield | holy/heal-aoe · holy/blessing · holy/divine-shield |
| death · spawn | spawn/poof · spawn/spawn-portal |
| stun · burn · freeze | status/stunned · status/burning · ice/snowflake-burst |
| p_arrow · p_fire · p_frost (투사체) | projectiles/arrow · fire/fireball · ice/ice-lance — 날아가는 중 반복, 기준점 = 머리 |
| p_dark · p_holy · p_bolt · p_time · p_life | fire/fireball 팔레트만 바꿈 (`fxsrc/pals.json`) |
| sk_blast · sk_dark · sk_meteor · sk_frost · sk_smite | explosions/small-explosion · shadow/dark-explosion · fire/meteor · ice/frost-nova · holy/smite |
| sk_zap · sk_time · sk_spin | lightning/zap-hit · arcane/time-stop · melee/spin-slash |

## 5. UI
UI 틀은 9-slice 픽셀 틀(`pixel-art/pipeline/ui.py`)이다. 아이콘은 16×16(`ui_icons.py`), 글꼴은 Galmuri다.

게임 화면 그림은 `ui_game.py`가 같은 폴더(`art/px/ui/`)에 더한다.
- 나무 틀(`frame_wood`)과 돌 타일(`tile_*`).
- 판 버튼(`plq_*`): 보통 · 마우스 · 눌림 · 잠김.
- 주사위 눈(`die_w1~6` · `die_b1~6`)과 리본, 쇠판, 던전 벽돌 바탕.
- 9-slice로 늘어나는 가장자리에는 점 무늬를 넣지 않는다. 무늬는 늘어나지 않는 모서리 조각에만 둔다.

## 다시 만들기
```
cd pixel-art/pxfx
node build.mjs            # 전 직업·적 시트 → art/px/units · art/px/enemies (특정 id만: node build.mjs knight lich)
node lineup.mjs           # 대표 의상 비교 그림 → out/lineup.png
python fxpack.py          # 이펙트 → art/px/fx (+ 목록 fx.json · fx.js) (먼저 vendor에서 render.mjs --sheet로 fxsrc/ 를 만든다)
python portraits.py        # 초상화 → art/px/portraits (시트를 다시 만든 뒤)
cd ../pipeline && python ui.py && python ui_game.py   # UI 틀 → art/px/ui
```

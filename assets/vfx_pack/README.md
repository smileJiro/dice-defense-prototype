# 전투 VFX 팩

바랜 쇠와 황토색 잉크를 공통 바탕으로 삼았습니다. 화염술사의 불은 호박색, 광신도의 불은 진홍색입니다. 서리는 파란 결정, 신성 피해는 금빛 광선, 회복은 녹금빛 입자, 해제는 보라색 봉인으로 구분합니다.

## 재생

manifest.json은 에셋 객체의 배열입니다. PNG는 일반 알파 혼합으로 합성합니다. 가로 시트에서 i번째 프레임의 시작 x는 i × frameW이며, 모든 프레임의 기준점은 중앙입니다. 투사체의 화면 이동은 게임에서 처리합니다. facing이 right인 이미지는 적군 공격에 사용할 때 좌우 반전합니다. loop가 참인 시트는 첫 프레임부터 순환하고, 나머지 애니메이션은 마지막 프레임을 표시한 뒤 제거합니다. 상태 아이콘의 fps는 0입니다.

## 연출 목록

- `hit_small` — 짧고 단단한 금속 불티
- `hit_crit` — 굵은 금빛 섬광과 적갈색 파편
- `death` — 옅은 재가 갈라져 위로 흩어짐
- `spawn` — 착지점에서 낮게 퍼지는 먼지 고리
- `slash` — 오른쪽을 가르는 은빛 검흔
- `slash_heavy` — 묵직한 호를 따라 내려찍고 튀는 돌가루
- `arrow` — 오른쪽으로 비행하는 나무 화살
- `arrow_impact` — 명중점에서 부러져 튀는 나무 파편
- `pierce_bolt` — 청록색 궤적을 끌고 가는 강철 볼트
- `arrow_volley` — 푸른 돌풍에 실린 부채꼴 일제 사격
- `block` — 방패 가장자리에서 튀는 방어 불꽃
- `guard_shield` — 얼굴이 보이도록 속을 비운 강철빛 방벽
- `fireball` — 주황빛 심지에서 뒤로 흐르는 화염
- `fire_explosion` — 짧게 솟구친 뒤 넓게 번지는 화염
- `frost_shard` — 예리한 오른쪽 끝과 파란 결정 꼬리
- `frost_impact` — 명중과 함께 갈라지는 얼음 파편
- `ice_burst` — 중심을 둘러싸며 돋아나는 얼음 결정
- `burn` — 초상 양옆에서 타오르는 불길
- `holy_orb` — 금빛 핵 뒤로 이어지는 짧은 꼬리
- `holy_impact` — 상앗빛 중심에서 뻗는 태양 광선
- `heal` — 아래에서 위로 올라오는 녹금빛 입자
- `heal_aoe` — 금빛과 생명색의 고리가 넓어지는 회복
- `holy_pillar` — 위에서 아래로 내리꽂히는 신성한 빛
- `revive` — 두 잎이 위로 펼쳐지는 부활의 빛
- `warcry_aura` — 주변을 두르는 붉은색과 금색의 전투 함성
- `time_warp` — 모래시계 주위를 맴도는 시간의 고리
- `dispel` — 보랏빛 봉인이 갈라지며 사라짐
- `frozen` — 초상 가장자리를 붙잡은 서리 결정
- `slow` — 차갑게 맺히는 시간 지연의 문양
- `stun` — 금빛 별이 맴도는 기절 표시
- `enrage` — 안쪽을 감싸며 치솟는 붉은 분노
- `boss_slam` — 오른쪽으로 갈라지며 퍼지는 망치 충격파
- `boss_enrage_aura` — 체력 절반 이하에서 맥동하는 붉은 뿔 고리
- `icon_atk_up` — 공격력 증가
- `icon_def_up` — 방어력 증가
- `icon_spd_up` — 공격 속도 증가
- `icon_heal_over_time` — 지속 회복
- `icon_shield` — 보호막
- `icon_burn` — 화상
- `icon_frozen` — 빙결
- `icon_slow` — 둔화
- `icon_stun` — 기절
- `icon_enrage` — 분노
- `fireball_red` — 광신도가 쏘는 진홍색 불덩이
- `fire_explosion_red` — 광신도의 붉은 화염 폭발
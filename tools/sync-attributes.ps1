# sync-attributes.ps1 — 캐릭터 능력치 엑셀(data/CharacterAttributeSet.xlsx) → 게임 데이터(js/data/attributes.js)
#  사용: tools\sync-attributes.cmd 더블클릭 (또는 powershell -File tools\sync-attributes.ps1)
#  · Excel이 없어도 됨 (xlsx = zip 안의 XML을 직접 읽음). 엑셀을 열어 둔 채로 돌려도 됨 (저장된 내용 기준)
#  · 시트: Ally(아군 직업) · Enemy(적군) · Summon(소환수) · Rules(공통 규칙). 1행 = 읽는 키, 2행 = 한글 머리글, 3행부터 데이터
#  · 스탯 구조: 최종 = Tier(단계 기초) + Class(직군 × 단계 추가) + Ally(직업 추가, 최대 마나는 그대로)
#  · Class·Summon은 tier 열(1·2·3) — 셋 다 있어야 함 · Tier는 tier1·tier2·tier3 한 줄씩
#  · 읽는 키: id + 능력치(hp atk def aspd range heal mana). '_'로 시작하는 키와 그 밖의 열(이름·메모 등)은 무시
#  · 문제가 있으면 attributes.js를 바꾸지 않고 오류를 알려 줌
param(
  [string]$Xlsx = (Join-Path $PSScriptRoot '..\data\CharacterAttributeSet.xlsx'),
  [string]$Out  = (Join-Path $PSScriptRoot '..\js\data\attributes.js')
)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression
$inv = [Globalization.CultureInfo]::InvariantCulture
$errors = New-Object System.Collections.Generic.List[string]

function Read-Entry($zip, $path) {
  $e = $zip.GetEntry($path); if (-not $e) { return $null }
  $sr = New-Object IO.StreamReader($e.Open(), [Text.Encoding]::UTF8); try { return $sr.ReadToEnd() } finally { $sr.Close() }
}
function Col-Index([string]$ref) { $n = 0; foreach ($ch in ($ref -replace '\d', '').ToCharArray()) { $n = $n * 26 + ([int][char]$ch - 64) }; return $n }

# ---- xlsx 열기 (엑셀이 열어 둔 파일도 읽을 수 있게 공유 모드) ----
$Xlsx = [IO.Path]::GetFullPath($Xlsx); $Out = [IO.Path]::GetFullPath($Out)
if (-not (Test-Path $Xlsx)) { Write-Host "엑셀 파일이 없어요: $Xlsx" -ForegroundColor Red; exit 1 }
$fs = New-Object IO.FileStream($Xlsx, [IO.FileMode]::Open, [IO.FileAccess]::Read, [IO.FileShare]::ReadWrite)
$zip = New-Object IO.Compression.ZipArchive($fs, [IO.Compression.ZipArchiveMode]::Read)
try {
  $ns = @{ m = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'; r = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'; p = 'http://schemas.openxmlformats.org/package/2006/relationships' }
  # 공유 문자열
  $shared = @()
  $ssx = Read-Entry $zip 'xl/sharedStrings.xml'
  if ($ssx) { $sx = [xml]$ssx; foreach ($si in (Select-Xml -Xml $sx -XPath '//m:si' -Namespace $ns)) { $shared += (($si.Node.SelectNodes('.//*[local-name()="t"]') | ForEach-Object { $_.InnerText }) -join '') } }
  # 시트 이름 → 파일 경로
  $wbx = [xml](Read-Entry $zip 'xl/workbook.xml'); $relx = [xml](Read-Entry $zip 'xl/_rels/workbook.xml.rels')
  $rels = @{}; foreach ($r in (Select-Xml -Xml $relx -XPath '//p:Relationship' -Namespace $ns)) { $rels[$r.Node.Id] = $r.Node.Target }
  $sheets = @{}
  foreach ($s in (Select-Xml -Xml $wbx -XPath '//m:sheet' -Namespace $ns)) {
    $rid = $s.Node.GetAttribute('id', $ns.r); $t = $rels[$rid] -replace '^/xl/', '' -replace '^/', ''
    $sheets[$s.Node.name] = 'xl/' + ($t -replace '^xl/', '')
  }
  # 시트 하나 → 행 목록 (행 = @{열번호 = 값})
  function Read-Sheet($name) {
    if (-not $sheets.ContainsKey($name)) { $errors.Add("시트 '$name'가 없어요"); return @() }
    $x = [xml](Read-Entry $zip $sheets[$name]); $rows = @()
    foreach ($row in (Select-Xml -Xml $x -XPath '//m:sheetData/m:row' -Namespace $ns)) {
      $cells = @{ _r = [int]$row.Node.r }
      foreach ($c in $row.Node.ChildNodes) {
        if ($c.LocalName -ne 'c') { continue }
        $t = $c.GetAttribute('t'); $v = $c.SelectSingleNode('*[local-name()="v"]'); $val = $null
        if ($t -eq 's') { $val = $shared[[int]$v.InnerText] }
        elseif ($t -eq 'inlineStr') { $val = (($c.SelectNodes('.//*[local-name()="t"]') | ForEach-Object { $_.InnerText }) -join '') }
        elseif ($v) { $val = $v.InnerText }
        if ($val -ne $null) { $cells[(Col-Index $c.r)] = $val }
      }
      $rows += ,$cells
    }
    return ,$rows
  }

  $STATS = @('hp', 'atk', 'def', 'aspd', 'range', 'heal', 'mana')
  # 표 시트(Ally·Enemy) → @{ id = @{hp=..} } — 1행 키로 열을 찾음
  # additive = 더하는 값(직군·직업 추가) → 음수 허용, 범위 검사는 합산한 최종 값으로 따로 · meta = 숫자 말고 같이 읽을 참고 열 (예: class·tier)
  function Read-Table($name, $want, $allTiers = $true, $additive = $false, $meta = @()) {
    $rows = Read-Sheet $name; $out = [ordered]@{}
    $keyRow = $rows | Where-Object { $_[1] -eq 'id' } | Select-Object -First 1
    if (-not $keyRow) { $errors.Add("[$name] 1행에 'id' 키가 없어요"); return $out }
    $cols = @{}; foreach ($k in $keyRow.Keys) { if ($k -ne '_r' -and $want -contains $keyRow[$k]) { $cols[$keyRow[$k]] = $k } }
    $metaCols = @{}; foreach ($k in $keyRow.Keys) { if ($k -ne "_r" -and $meta -contains $keyRow[$k]) { $metaCols[$keyRow[$k]] = $k } }
    foreach ($w in $want) { if (-not $cols.ContainsKey($w)) { $errors.Add("[$name] '$w' 열이 없어요 (1행 키)") } }
    $idCol = ($keyRow.Keys | Where-Object { $_ -ne '_r' -and $keyRow[$_] -eq 'id' } | Select-Object -First 1)
    # tier 열이 있으면(참고 열이 아닐 때) 단계별 행 (1·2·3차) → @{ id = @{ '1'=@{..}; '2'=..; '3'=.. } }
    $tierCol = ($keyRow.Keys | Where-Object { $_ -ne '_r' -and $keyRow[$_] -eq 'tier' -and $meta -notcontains 'tier' } | Select-Object -First 1)
    foreach ($row in $rows) {
      if ($row._r -le $keyRow._r + 1) { continue }  # 키 행 + 한글 머리글 행
      $id = "$($row[$idCol])".Trim(); if (-not $id -or $id -notmatch '^[a-z][a-z0-9_]*$') { continue }  # 빈 행·설명 줄은 건너뜀
      $tierV = $null
      if ($tierCol) { $tierV = "$($row[$tierCol])".Trim(); if ($tierV -notin '1','2','3') { $errors.Add("[$name] $id ($($row._r)행): 단계(tier)는 1·2·3 중 하나 ('$tierV')"); continue }
        if (-not $out.Contains($id)) { $out[$id] = [ordered]@{} }
        if ($out[$id].Contains($tierV)) { $errors.Add("[$name] $id $($tierV)차 중복 ($($row._r)행)"); continue } }
      elseif ($out.Contains($id)) { $errors.Add("[$name] ID 중복: $id ($($row._r)행)"); continue }
      $st = [ordered]@{}
      foreach ($w in $want) {
        if (-not $cols.ContainsKey($w)) { continue }
        $raw = $row[$cols[$w]]; $num = 0.0
        if ($raw -eq $null -or "$raw".Trim() -eq '') { $errors.Add("[$name] $id ($($row._r)행): $w 값이 비었어요"); continue }
        if (-not [double]::TryParse("$raw", [Globalization.NumberStyles]::Float, $inv, [ref]$num)) { $errors.Add("[$name] $id ($($row._r)행): $w '$raw'는 숫자가 아니에요"); continue }
        $num = [math]::Round($num, 6)
        if ($additive -and $w -ne 'mana') { $st[$w] = $num; continue }   # 더하는 값: 범위 검사는 합산한 최종 값에서
        if ($num -lt 0) { $errors.Add("[$name] $id ($($row._r)행): $w 는 0 이상이어야 해요 ($num)") }
        if (($w -eq 'hp' -or $w -eq 'aspd') -and $num -le 0) { $errors.Add("[$name] $id ($($row._r)행): $w 는 0보다 커야 해요") }
        if ($w -eq 'mana' -and $num -ne [math]::Floor($num)) { $errors.Add("[$name] $id ($($row._r)행): 최대 마나는 정수여야 해요 ($num)") }
        if ($w -eq 'range' -and ($num -lt 1 -or $num -ne [math]::Floor($num))) { $errors.Add("[$name] $id ($($row._r)행): 사거리는 1 이상 정수여야 해요 ($num)") }
        $st[$w] = $num
      }
      foreach ($m in $metaCols.Keys) { $st["_$m"] = "$($row[$metaCols[$m]])".Trim() }
      if ($tierCol) { $out[$id][$tierV] = $st } else { $out[$id] = $st }
    }
    if ($tierCol -and $allTiers) { foreach ($id in $out.Keys) { foreach ($s in '1','2','3') { if (-not $out[$id].Contains($s)) { $errors.Add("[$name] $id $($s)차 줄이 없어요 (1·2·3차 모두 필요)") } } } }
    return $out
  }
  $BASE6 = @('hp', 'atk', 'def', 'aspd', 'range', 'heal')
  $tierRows = Read-Table 'Tier' $BASE6 $false         # 단계 기초 (id tier1·tier2·tier3, tier 열 = 단계)
  $classes = Read-Table 'Class' $BASE6 $true $true      # 직군 추가 (직군 × 단계, 음수 가능)
  $jobs = Read-Table 'Ally' $STATS $true $true @('class','tier')   # 직업 추가 (음수 가능, 최대 마나는 더하지 않고 그대로)
  foreach ($cl in 'war','mage','arch','cler') { if (-not $classes.Contains($cl)) { $errors.Add("[Class] 직군 $cl 이 없어요") } }
  foreach ($s in '1','2','3') { if (-not ($tierRows.Values | Where-Object { $_.Contains($s) })) { $errors.Add("[Tier] 단계 $s 줄이 없어요") } }
  # 합산한 최종 스탯 검사: 직업 = Tier[단계] + Class[직군][단계] + 직업 / 전직 전 상태 = Tier + Class
  $T = @{}; foreach ($id in $tierRows.Keys) { foreach ($s in $tierRows[$id].Keys) { $T[$s] = $tierRows[$id][$s] } }
  function Check-Final($what, $parts) {
    foreach ($k in $BASE6) { $v = 0.0; foreach ($p in $parts) { if ($p -and $p.Contains($k)) { $v += [double]$p[$k] } }
      if (($k -eq 'hp' -or $k -eq 'aspd') -and $v -le 0) { $errors.Add("[최종] ${what}: $k 합이 0 이하 ($v)") }
      elseif ($v -lt 0) { $errors.Add("[최종] ${what}: $k 합이 음수 ($v)") }
      if ($k -eq 'range' -and ($v -lt 1 -or $v -ne [math]::Floor($v))) { $errors.Add("[최종] ${what}: 사거리 합은 1 이상 정수여야 해요 ($v)") } }
  }
  foreach ($cl in $classes.Keys) { foreach ($s in '1','2','3') { if ($T.ContainsKey($s)) { Check-Final "$cl $($s)차 (전직 전)" @($T[$s], $classes[$cl][$s]) } } }
  foreach ($id in $jobs.Keys) { $j = $jobs[$id]; $cl = $j['_class']; $s = $j['_tier']
    if (-not $classes.Contains($cl)) { $errors.Add("[Ally] ${id}: 직군 '$cl'이 Class 시트에 없어요"); continue }
    if ($s -notin '1','2','3') { $errors.Add("[Ally] ${id}: 단계(tier)는 1·2·3 ('$s')"); continue }
    Check-Final "$id ($($s)차)" @($T[$s], $classes[$cl][$s], $j) }
  $enemies = Read-Table 'Enemy' @('hp', 'atk', 'def', 'aspd', 'range', 'mana')
  $summons = Read-Table 'Summon' $STATS
  # Rules: key | value
  $rules = [ordered]@{}
  foreach ($row in (Read-Sheet 'Rules')) {
    $k = "$($row[1])".Trim(); $raw = $row[2]; $num = 0.0
    if ($k -notmatch '^(armorK|manaPerHit|manaPerSec)$') { continue }   # (단계 배율은 없음 — 단계마다 스탯을 직접 적음)
    if (-not [double]::TryParse("$raw", [Globalization.NumberStyles]::Float, $inv, [ref]$num) -or $num -lt 0 -or ($k -notlike 'mana*' -and $num -le 0)) { $errors.Add("[Rules] $k 값 '$raw'가 올바른 숫자가 아니에요 (armorK는 0보다 커야 함)"); continue }
    $rules[$k] = [math]::Round($num, 6)
  }
  foreach ($rk in 'armorK', 'manaPerHit', 'manaPerSec') { if (-not $rules.Contains($rk)) { $errors.Add("[Rules] $rk 가 없어요") } }
} finally { $zip.Dispose(); $fs.Dispose() }

if ($errors.Count) {
  Write-Host "변환하지 않았어요 — 엑셀을 고친 뒤 다시 실행하세요 (문제 $($errors.Count)개):" -ForegroundColor Red
  $errors | ForEach-Object { Write-Host "  · $_" -ForegroundColor Yellow }
  exit 1
}

# ---- JS 파일 쓰기 (숫자는 소수점 '.' 고정) ----
function Num($v) { return ([double]$v).ToString('R', $inv) }
function Obj($h) { return '{' + (($h.Keys | Where-Object { "$_" -notlike '_*' } | ForEach-Object { "${_}:$(Num $h[$_])" }) -join ', ') + '}' }  # '_'로 시작하는 참고 값은 빼고
function TierMap($h) { return '{ ' + (($h.Keys | ForEach-Object { "${_}:$(Obj $h[$_])" }) -join ', ') + ' }' }  # 단계별 { 1:{..}, 2:{..}, 3:{..} }
$sb = New-Object Text.StringBuilder
[void]$sb.AppendLine("'use strict';")
[void]$sb.AppendLine('/* data/attributes.js — 캐릭터 초기 능력치 (Init Attribute Set)  ※ 자동 생성 파일: 직접 고치지 마세요')
[void]$sb.AppendLine(' *  원본: data/CharacterAttributeSet.xlsx → tools/sync-attributes.cmd 로 다시 만듦')
[void]$sb.AppendLine(' *  units.js가 읽어서 data/units.js의 직업·소환수(단계별 1·2·3차)·적 정의에 능력치(stats)와 공통 규칙(방어 상수·마나)을 채움 */')
[void]$sb.AppendLine('App.data=App.data||{};')
[void]$sb.AppendLine('App.data.attributes={')
[void]$sb.AppendLine("  source:'data/CharacterAttributeSet.xlsx', generated:'$((Get-Item $Xlsx).LastWriteTime.ToString('yyyy-MM-dd HH:mm'))',")
[void]$sb.AppendLine("  rules:{ armorK:$(Num $rules.armorK), manaPerHit:$(Num $rules.manaPerHit), manaPerSec:$(Num $rules.manaPerSec) },")
[void]$sb.AppendLine('  // 최종 스탯 = tiers[단계] + classes[직군][단계] + jobs[직업] (최대 마나는 jobs 값 그대로)')
[void]$sb.AppendLine('  tiers:{')
foreach ($id in $tierRows.Keys) { $st = $tierRows[$id]; foreach ($s in $st.Keys) { [void]$sb.AppendLine("    ${s}: $(Obj $st[$s]),") } }
[void]$sb.AppendLine('  },')
[void]$sb.AppendLine('  classes:{')
foreach ($id in $classes.Keys) { [void]$sb.AppendLine("    ${id}: $(TierMap $classes[$id]),") }
[void]$sb.AppendLine('  },')
[void]$sb.AppendLine('  jobs:{')
foreach ($id in $jobs.Keys) { [void]$sb.AppendLine("    ${id}: $(Obj $jobs[$id]),") }
[void]$sb.AppendLine('  },')
[void]$sb.AppendLine('  summons:{')
foreach ($id in $summons.Keys) { [void]$sb.AppendLine("    ${id}: $(TierMap $summons[$id]),") }
[void]$sb.AppendLine('  },')
[void]$sb.AppendLine('  enemies:{')
foreach ($id in $enemies.Keys) { [void]$sb.AppendLine("    ${id}: $(Obj $enemies[$id]),") }
[void]$sb.AppendLine('  },')
[void]$sb.AppendLine('};')
$text = $sb.ToString() -replace "`r`n", "`n"
$old = if (Test-Path $Out) { [IO.File]::ReadAllText($Out) } else { '' }
$strip = { param($t) ($t -split "`n" | Where-Object { $_ -notmatch "generated:" }) -join "`n" }
if ((& $strip $old) -eq (& $strip $text)) { Write-Host "바뀐 능력치가 없어요 (아군 $($jobs.Count) · 적 $($enemies.Count))" -ForegroundColor Cyan; exit 0 }
[IO.File]::WriteAllText($Out, $text, (New-Object Text.UTF8Encoding($false)))
Write-Host "완료: 아군 직업 $($jobs.Count)개 · 적 $($enemies.Count)종 · 소환수 $($summons.Count)종 · 규칙 → $Out" -ForegroundColor Green
Write-Host '게임(index.html)을 새로 고치면 반영돼요'
exit 0

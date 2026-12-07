# 把 Drive「植物照片」裡資料夾名稱的直引號 'HYB' 改成彎引號 ‘HYB’(品種名一律用彎引號 ‘ ’)。
#   * 會檢查「植物照片」底下所有資料夾(分類、屬名夾、植物夾、個體夾…),只改資料夾名稱,不動照片檔
#   * 'HYB'、`HYB`、‘HYB'、'HYB’ 這些寫法都會改成 ‘HYB’;其他用直引號包起來的品種名(例 'Namo')也一起改
#   * 先列出要改的清單,輸入 Y 才真的改名;同名資料夾已存在時跳過並列出
#   * 素材、文案、季節底圖等不屬於網站的資料夾不檢查
# 由 Claude 產生。可以重複執行,沒有要改的就什麼都不做。改名會由 Google 雲端硬碟同步上去;
# 網站同步時用資料夾 ID 對應植物,引號樣式不同不算改名,不會重複建株。
$ErrorActionPreference = 'Continue'
$root = 'C:\Users\MyUser\Google 雲端硬碟檔案串流\我的雲端硬碟\植物照片'
if (-not (Test-Path -LiteralPath $root)) { Write-Host ("找不到植物照片資料夾: {0}" -f $root); Read-Host '按 Enter 關閉'; exit }

$L = [string][char]0x2018   # ‘
$R = [string][char]0x2019   # ’
$skipRoot = @('素材', '文案', 'StagwithyourFerns_Seasonal_TimeSet')
# 一對引號:開頭是 ' ` ‘ 其中之一,結尾是 ' ` ’ 其中之一,中間不含引號
$pair = "['``" + $L + "]([^'``" + $L + $R + "]+)['``" + $R + "]"

function Fix([string]$name) {
  if ($name -notmatch "['``]") { return $name }                     # 沒有直引號 / 反引號 → 不用改
  return [regex]::Replace($name, $pair, { param($m) $L + $m.Groups[1].Value.Trim() + $R })
}

Write-Host '正在檢查資料夾,請稍候…'
$all = New-Object System.Collections.Generic.List[object]
foreach ($top in @(Get-ChildItem -LiteralPath $root -Directory)) {
  if ($skipRoot -contains $top.Name) { continue }
  $all.Add($top)
  foreach ($d in @(Get-ChildItem -LiteralPath $top.FullName -Directory -Recurse -ErrorAction SilentlyContinue)) { $all.Add($d) }
}

$todo = @()
foreach ($d in $all) {
  $new = Fix $d.Name
  if ($new -ne $d.Name) { $todo += [pscustomobject]@{ Dir = $d; New = $new; Depth = ($d.FullName.Split('\').Count) } }
}
$left = @($all | Where-Object { $_.Name -match "['``]" -and (Fix $_.Name) -eq $_.Name })

Write-Host ("檢查了 {0} 個資料夾,需要改的有 {1} 個。" -f $all.Count, $todo.Count)
if ($left.Count -gt 0) {
  Write-Host ''
  Write-Host '下面這些有直引號,但不是成對的(例如只有一邊),沒辦法自動判斷,請自己看一下:'
  $left | ForEach-Object { Write-Host ("  {0}" -f $_.FullName.Substring($root.Length)) }
}
if ($todo.Count -eq 0) { Write-Host ''; Write-Host '沒有需要改名的資料夾。'; Read-Host '按 Enter 關閉'; exit }
Write-Host ''
foreach ($t in $todo) {
  $parent = $t.Dir.Parent.FullName.Substring($root.Length)
  Write-Host ("  {0}\{1}" -f $parent, $t.Dir.Name)
  Write-Host ("    → {0}" -f $t.New) -ForegroundColor Green
}
Write-Host ''
$ans = Read-Host ('要把這 {0} 個資料夾改名嗎?輸入 Y 後按 Enter' -f $todo.Count)
if ($ans -ne 'Y' -and $ans -ne 'y') { Write-Host '已取消,沒有改任何資料夾。'; Read-Host '按 Enter 關閉'; exit }

# 由深到淺改名(先改裡面的,外層路徑才不會先變掉)
$ok = 0; $skip = 0; $fail = 0
foreach ($t in ($todo | Sort-Object Depth -Descending)) {
  $target = Join-Path $t.Dir.Parent.FullName $t.New
  if (Test-Path -LiteralPath $target) { $skip++; Write-Host ("跳過(已經有同名資料夾):{0}" -f $target.Substring($root.Length)); continue }
  try { Rename-Item -LiteralPath $t.Dir.FullName -NewName $t.New -ErrorAction Stop; $ok++ }
  catch { $fail++; Write-Host ("失敗 {0} : {1}" -f $t.Dir.FullName.Substring($root.Length), $_.Exception.Message) }
}
Write-Host ''
Write-Host ("完成:改名 {0} 個,跳過 {1} 個,失敗 {2} 個。" -f $ok, $skip, $fail)
Write-Host '改好的名稱會由 Google 雲端硬碟同步上去;網站下次同步時會照常對應(用資料夾 ID,不會重複建株)。'
Read-Host '按 Enter 關閉'

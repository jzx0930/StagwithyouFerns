# 在每一株植物的資料夾裡建立「母株」子資料夾,讓你放母株 / 來源照片(以及來源文字 .txt)。
#   * 有個體夾(#01、#02…)的植物:在每個個體夾裡建「母株」
#   * 沒有個體夾的植物:在植物資料夾裡建「母株」
#   * 混屬分類(仙人掌 / 大戟 / 塊根 / 多肉 / 觀葉)會多走一層屬名夾(純英文名稱的資料夾);鹿角蕨、棒槌、龍舌蘭底下直接就是植物夾
#   * 日記、知識庫素材、介質、素材、文案等不是分類的資料夾一律跳過
# 由 Claude 產生。冪等:已存在就跳過,可以重複執行。建好的資料夾會由 Google 雲端硬碟同步上去。
# 空的「母株」資料夾不會影響網站;放進照片後,隔天的自動同步就會抓到。
$ErrorActionPreference = 'Continue'
$root = 'C:\Users\MyUser\Google 雲端硬碟檔案串流\我的雲端硬碟\植物照片'
if (-not (Test-Path -LiteralPath $root)) { Write-Host ("找不到植物照片資料夾: {0}" -f $root); Read-Host '按 Enter 關閉'; exit }

$cjk = '[\u4e00-\u9fff]'
$skipCats = @('日記', '知識庫素材', '介質', '素材', '文案')

function IsCategory($name) {
  if ($name -notmatch ('^' + $cjk + '+-[A-Za-z]')) { return $false }
  foreach ($s in $skipCats) { if ($name.StartsWith($s)) { return $false } }
  return $true
}

# 找出要建「母株」的位置(只列出、還不建立)
$targets = New-Object System.Collections.Generic.List[string]
function AddPlant($plantDir) {
  $indivs = @(Get-ChildItem -LiteralPath $plantDir -Directory -ErrorAction SilentlyContinue | Where-Object { $_.Name -like '#*' })
  if ($indivs.Count -gt 0) { foreach ($iv in $indivs) { $targets.Add($iv.FullName) } }
  else { $targets.Add($plantDir) }
}
$genusCats = @('仙人掌', '大戟', '塊根', '多肉', '觀葉')                       # 這幾個分類底下多一層屬名夾
$cats = @(Get-ChildItem -LiteralPath $root -Directory | Where-Object { IsCategory $_.Name })
foreach ($cat in $cats) {
  $hasGenus = @($genusCats | Where-Object { $cat.Name.StartsWith($_) }).Count -gt 0
  foreach ($c in @(Get-ChildItem -LiteralPath $cat.FullName -Directory)) {
    if ($c.Name -eq '母株') { continue }
    if ($hasGenus -and $c.Name -notmatch $cjk) {                              # 屬名夾(純英文)→ 底下每個資料夾都是植物夾
      foreach ($p in @(Get-ChildItem -LiteralPath $c.FullName -Directory)) {
        if ($p.Name -ne '母株') { AddPlant $p.FullName }
      }
    } else { AddPlant $c.FullName }                                           # 植物夾
  }
}

$todo = @($targets | Where-Object { -not (Test-Path -LiteralPath (Join-Path $_ '母株')) })
Write-Host ("找到 {0} 個分類、{1} 個位置;其中 {2} 個已經有「母株」,要新建 {3} 個。" -f $cats.Count, $targets.Count, ($targets.Count - $todo.Count), $todo.Count)
Write-Host ("分類:{0}" -f (($cats | ForEach-Object { $_.Name }) -join '、'))
if ($todo.Count -eq 0) { Write-Host '不用建立任何資料夾。'; Read-Host '按 Enter 關閉'; exit }
Write-Host ''
$todo | Select-Object -First 8 | ForEach-Object { Write-Host ("  例:{0}" -f (Join-Path $_ '母株').Substring($root.Length)) }
Write-Host ''
$ans = Read-Host '要建立這些「母株」資料夾嗎?輸入 Y 後按 Enter'
if ($ans -ne 'Y' -and $ans -ne 'y') { Write-Host '已取消,沒有建立任何資料夾。'; Read-Host '按 Enter 關閉'; exit }

$made = 0; $fail = 0
foreach ($dir in $todo) {
  $m = Join-Path $dir '母株'
  try { New-Item -ItemType Directory -Path $m -ErrorAction Stop | Out-Null; $made++ }
  catch { $fail++; Write-Host ("失敗 {0} : {1}" -f $m, $_.Exception.Message) }
}
Write-Host ''
Write-Host ("完成:新建 {0} 個「母株」資料夾,失敗 {1} 個。" -f $made, $fail)
Read-Host '按 Enter 關閉'

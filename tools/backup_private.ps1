# 私人資料備份:把只存在資料庫(Supabase)裡的資料下載一份到你自己的 Google 雲端硬碟私人資料夾
#   * 來源 · 母株文字(賣家、價格、日期)、私人知識庫文章、日記、留言、詢問單、競標與出價、收藏、瀏覽數、網站設定
#   * 這些資料不在 GitHub 上(來源文字也絕不放上去),資料庫出問題時就靠這份備份
#   * 存到:我的雲端硬碟\私人資料\SWF私人備份\swf_backup_年月日_時分.json(這個資料夾預設只有你看得到;不要放進「植物照片」,那個是公開的)
#   * 只保留最近 20 份
#   * 金鑰讀你電腦上的 Docs\private\sync_config.json(SERVICE_ROLE_KEY、SUPABASE_URL),不會印出來、不會上傳(舊位置 ..\plantdex\tools 也還認得)
# 由 Claude 產生。加 -Quiet 參數時不等按 Enter(給每週自動排程用)。
param([switch]$Quiet)
$ErrorActionPreference = 'Stop'
function Done($msg) { Write-Host $msg; if (-not $Quiet) { Read-Host '按 Enter 關閉' | Out-Null }; exit }

$cfg = Join-Path $PSScriptRoot '..\Docs\private\sync_config.json'
if (-not (Test-Path -LiteralPath $cfg)) { $cfg = Join-Path $PSScriptRoot '..\..\plantdex\tools\sync_config.json' }
if (-not (Test-Path -LiteralPath $cfg)) { Done ("找不到金鑰設定檔:{0}" -f $cfg) }
$j = Get-Content -LiteralPath $cfg -Raw -Encoding UTF8 | ConvertFrom-Json
$key = $j.SERVICE_ROLE_KEY; $url = ($j.SUPABASE_URL).TrimEnd('/')
if (-not $key -or -not $url) { Done '設定檔裡沒有 SERVICE_ROLE_KEY / SUPABASE_URL' }

$drive = 'C:\Users\MyUser\Google 雲端硬碟檔案串流\我的雲端硬碟'
if (-not (Test-Path -LiteralPath $drive)) { $drive = Join-Path $env:USERPROFILE 'Documents' }   # 沒有雲端硬碟就先放「文件」
# 2026-12-17 起放在「私人資料」裡(我的雲端硬碟\私人資料\SWF私人備份);還沒搬的話沿用舊位置
$dest = Join-Path $drive '私人資料\SWF私人備份'
if (-not (Test-Path -LiteralPath $dest) -and (Test-Path -LiteralPath (Join-Path $drive 'SWF私人備份'))) { $dest = Join-Path $drive 'SWF私人備份' }
New-Item -ItemType Directory -Path $dest -Force | Out-Null

# 新版金鑰(sb_secret_…)放在 apikey 標頭即可;舊版 JWT 金鑰兩個都放。
$H = @{ apikey = $key; 'Accept-Profile' = 'swf' }
if (-not $key.StartsWith('sb_')) { $H['Authorization'] = "Bearer $key" }
$tables = [ordered]@{
  sources       = 'select=*'
  articles      = 'select=*&admin_only=eq.true'
  article_cats  = 'select=*&admin_only=eq.true'
  comments      = 'select=*'
  inquiries     = 'select=*'
  auctions      = 'select=*'
  bids          = 'select=*'
  favorites     = 'select=*'
  views         = 'select=*'
  photos        = 'select=*&individual_id=eq.DIARY-000'   # 日記(2026-12-09 起只存在資料庫)
  settings      = 'select=*'                               # 網站設定(日記公開 / 私人)
}
$out = [ordered]@{ backup_at = (Get-Date).ToString('yyyy-MM-dd HH:mm:ss'); tables = [ordered]@{} }
$total = 0; $fail = 0
foreach ($t in $tables.Keys) {
  $rows = @(); $off = 0; $page = 1000
  try {
    while ($true) {
      # PowerShell 預設的 User-Agent 以「Mozilla/5.0」開頭,Supabase 會當成瀏覽器而拒絕新版 secret 金鑰(401),所以自訂一個
      $r = Invoke-RestMethod -Uri ("{0}/rest/v1/{1}?{2}&limit={3}&offset={4}" -f $url, $t, $tables[$t], $page, $off) -Headers $H -Method Get -UserAgent 'backup-tool/1.0'
      $r = @($r); $rows += $r
      if ($r.Count -lt $page) { break }
      $off += $page
    }
    $out.tables[$t] = $rows; $total += $rows.Count
    Write-Host ("  {0,-14} {1} 筆" -f $t, $rows.Count)
  } catch {
    $detail = ''
    try { $detail = (New-Object IO.StreamReader($_.Exception.Response.GetResponseStream())).ReadToEnd() } catch {}
    Write-Host ("  {0,-14} 讀取失敗,略過:{1} {2}" -f $t, $_.Exception.Message, $detail)
    $fail++
  }
}
$fn = Join-Path $dest ('swf_backup_' + (Get-Date).ToString('yyyyMMdd_HHmm') + '.json')
($out | ConvertTo-Json -Depth 20) | Out-File -LiteralPath $fn -Encoding utf8
Get-ChildItem -LiteralPath $dest -Filter 'swf_backup_*.json' | Sort-Object Name -Descending | Select-Object -Skip 20 | Remove-Item -Force
if ($fail -eq $tables.Count) { Remove-Item -LiteralPath $fn -Force; Done '全部讀取失敗,沒有存檔。請把上面的訊息截圖給 Claude。' }
Done ("完成:共 {0} 筆,存到 {1}" -f $total, $fn)

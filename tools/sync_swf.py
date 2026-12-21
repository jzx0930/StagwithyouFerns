# -*- coding: utf-8 -*-
"""
StagwithyouFerns 每日自動同步:Google Drive(公開資料夾)-> data.json
=====================================================================
把原本要請 Claude「開始更新」的流程寫成程式(規則同 SKILL 附錄 A):
  * 以 data.json 的 fid(Drive 資料夾 ID)對應植物,不靠名稱
  * 以「照片 ID 集合」比對找新照片(不看日期)
  * #NN[-暱稱] 夾 = 個體(空夾也會建立個體並發號,照片之後再補);「母株」夾 = 母株照 + .txt(來源/母株文字,只寫進資料庫、只有管理者看得到)
  * 日記-diary/YYYY.MM.DD/ = 日記(.txt = 當日文字)
  * 介質/<名稱>/ = 知識庫「介質介紹」的照片
  * 新個體、新植物依規則自動發 ID(發出後不改、不重用)
  * Drive 上刪掉(或丟到垃圾桶、搬出植物資料夾)的照片,網站也跟著移除;只有這株資料夾完整讀到才動,整株資料夾不見則只回報
規則明確的自動套用;有疑問的(改名、照片不見、散落照片、命名不合規…)不動資料,
只列進「收件匣」(寫到執行摘要,並在有金鑰時寫進 Supabase swf.sync_inbox)。

用法:
  python tools/sync_swf.py            讀 Drive、更新 data.json(與 knowledge.js 的介質圖)
  python tools/sync_swf.py --dry-run  只報告,不寫檔
  python tools/sync_swf.py --force    略過「一次變動過多」的安全中止
  python tools/sync_swf.py --publish-all  每張照片 / 影片都檢查一次「知道連結的人可檢視」(改成私人資料夾前跑一次)
環境變數:GOOGLE_SA_JSON(服務帳號金鑰 JSON,建議)或 GOOGLE_API_KEY(舊方式,資料夾必須公開)、
          SUPABASE_URL / SUPABASE_SERVICE_KEY(選用,寫收件匣與紀錄)
服務帳號模式(2026-12-10 起):「植物照片」「爬蟲」資料夾不公開,只分享給服務帳號(編輯者);
  照片 / 影片由同步程式逐張設成「知道連結的人可檢視」(網站才顯示得出來),資料夾與 .txt 保持私人,
  別人就算知道資料夾 ID 也打不開,日記文字、來源文字都看不到。
"""
import hashlib, json, os, re, sys, time
from datetime import datetime, timedelta, timezone

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
DRY = '--dry-run' in sys.argv or '-n' in sys.argv
FORCE = '--force' in sys.argv
PUBLISH_ALL = '--publish-all' in sys.argv

DRIVE_ROOT = '1B_lSq655LqMXjyR0iCDWXkZPw15udEqH'       # 植物照片
REPTILE_ROOT = '1b5-8vOAUIFtk-169z_6Kbh1TGAU-a5g9'     # 爬蟲(我的雲端硬碟/爬蟲):「名字-品種」= 已擁有;只有品種 = 目標
GREENHOUSE_ROOT = '1UniZjr_rvex6pg1sfqpjwR2TdAo41JTf'  # 設計圖(我的雲端硬碟/設計圖,原名「溫室」):溫室電路圖、架構圖、網站架構…只進後台,照片絕不公開
KB_BACKUP_ROOT = '1415TOvXz30dljh3t5z0gOl53pKYl0zNt'   # 私人資料/知識庫備份:知識庫文章.md(好讀)、知識庫文章.json(可還原);內容有變才覆寫
BACKUP_ROOT = '11RuCyRWNzwJFv48fGF2nbKSTPKr1VD7y'      # 私人資料/SWF私人備份/同步備份(用資料夾 ID 找,搬位置不影響):7 個檔案(同步備份-1-週一.json … -7-週日.json),每次同步覆寫當天那份
REPTILE = '爬蟲'                                         # data.json 的 category;ID 前綴 RP
CAT_GENUS = {'鹿角蕨': 'Platycerium', '棒槌': 'Pachypodium', '龍舌蘭': 'Agave'}   # 單屬分類(無屬名夾)
MIXED = {'仙人掌', '大戟', '塊根', '多肉', '觀葉', '食蟲植物'}                                  # 有屬名夾的分類
IGNORE_ROOT = {'素材', '文案', '知識庫素材', 'StagwithyourFerns_Seasonal_TimeSet', '網站圖片', '設計圖'}
IGNORE_IDS = {'1plnqDq3O0lHjEaphs1vKZsr8Q8NVb1Zk'}   # 植物照片/網站圖片(使用者 2026-12-14 改名為「設計圖」):網站背景素材,不同步、不公開;用 ID 判斷,之後再改名也一樣略過
SPECIES_18 = ['alcicorne', 'andinum', 'bifurcatum', 'coronarium', 'elephantotis', 'ellisii', 'grande', 'hillii',
              'holttumii', 'quadridichotomum', 'stemaria', 'superbum', 'veitchii', 'wallichii', 'wandae',
              'madagascariense', 'ridleyi', 'willinckii']
FOLDER = 'application/vnd.google-apps.folder'
TPE = timezone(timedelta(hours=8))
CJK = re.compile(r'[一-鿿]')


# ---------------------------------------------------------------- Drive 讀取層
class Drive:
    """讀 Drive:服務帳號(sa_json,資料夾可以不公開)或 API 金鑰(key,資料夾必須「知道連結的任何人可檢視」)。"""
    def __init__(self, key=None, sa_json=None):
        import requests, threading
        self.s = requests.Session(); self.key = key; self.calls = 0
        self.basic = False; self.denied = {}; self.creds = None; self._lock = threading.Lock()
        if sa_json:
            from google.oauth2 import service_account
            info = json.loads(sa_json)
            self.creds = service_account.Credentials.from_service_account_info(info, scopes=['https://www.googleapis.com/auth/drive'])
            self.email = info.get('client_email', '')

    def _auth(self):
        """服務帳號:回傳 Authorization 標頭(token 過期自動換);API 金鑰:回傳 None"""
        if not self.creds: return None
        with self._lock:
            if not self.creds.valid:
                from google.auth.transport.requests import Request
                self.creds.refresh(Request())
            return {'Authorization': 'Bearer ' + self.creds.token}

    def _req(self, method, url, params=None, body=None, raw=None, ctype=None):
        params = dict(params or {})
        h = self._auth()
        if not h: params['key'] = self.key
        hd = dict(h or {}, **({'Content-Type': ctype} if ctype else {}))
        for i in range(5):
            if raw is not None: r = self.s.request(method, url, params=params, data=raw, headers=hd, timeout=60)
            else: r = self.s.request(method, url, params=params, json=body, headers=hd, timeout=60)
            self.calls += 1
            if r.status_code in (429, 500, 502, 503) or (r.status_code == 403 and 'ateLimit' in r.text):
                time.sleep(2 ** i); continue
            if r.status_code >= 300:
                raise RuntimeError('Drive API %s:%s' % (r.status_code, r.text[:300]))
            return r
        raise RuntimeError('Drive API 重試多次仍失敗')

    def publish_media(self, force=False, only=None):
        """服務帳號模式:每張照片 / 影片都要「知道連結的人可檢視」(網站用圖片連結顯示);資料夾與文字檔不動(保持私人)。
        only = 允許公開的檔案 ID(「植物照片」「爬蟲」底下的照片 / 影片);其他分享給服務帳號的資料夾(例如「設計圖」)的照片絕不公開。
        force=False:只補還沒有的;force=True:每張都設一次(第一次改成私人資料夾前用)。回傳 (檢查張數, 新設張數)"""
        if not self.creds: return 0, 0
        from concurrent.futures import ThreadPoolExecutor
        q = "(mimeType contains 'image/' or mimeType contains 'video/') and trashed = false"
        todo, seen, tok = [], 0, None
        while True:
            p = {'q': q, 'pageSize': 1000, 'fields': 'nextPageToken,files(id,permissionIds)'}
            if tok: p['pageToken'] = tok
            j = self._req('GET', 'https://www.googleapis.com/drive/v3/files', p).json()
            for f in j.get('files', []):
                if only is not None and f['id'] not in only: continue
                seen += 1
                if force or 'anyoneWithLink' not in (f.get('permissionIds') or []): todo.append(f['id'])
            tok = j.get('nextPageToken')
            if not tok: break
        def one(fid):
            try:
                self._req('POST', 'https://www.googleapis.com/drive/v3/files/%s/permissions' % fid,
                          {'fields': 'id'}, {'type': 'anyone', 'role': 'reader', 'allowFileDiscovery': False})
                return 1
            except RuntimeError as e:
                print('  (照片 %s 設定公開連結失敗:%s)' % (fid, str(e)[:160])); return 0
        with ThreadPoolExecutor(max_workers=6) as ex:
            done = sum(ex.map(one, todo))
        return seen, done

    def restrict_private(self, roots):
        """服務帳號模式:資料夾與非照片檔(.txt 等)拿掉「知道連結的任何人」→ 別人拿到資料夾 ID 也打不開,文字檔讀不到。
        先處理兩個根資料夾(底下繼承的公開連結會一起消失),再把子資料夾 / 檔案上自己另外設的公開連結拿掉。回傳拿掉的數量"""
        if not self.creds: return 0
        n = 0
        def drop(fid):
            try:
                self._req('DELETE', 'https://www.googleapis.com/drive/v3/files/%s/permissions/anyoneWithLink' % fid); return 1
            except RuntimeError as e:
                if ' 404' in str(e)[:16]: return 0                      # 本來就沒有
                print('  (資料夾 / 檔案 %s 拿掉公開連結失敗:%s)' % (fid, str(e)[:160])); return 0
        for r in roots: n += drop(r)
        if n: time.sleep(20)                                            # 等 Drive 把繼承的公開連結收回
        q = "not (mimeType contains 'image/' or mimeType contains 'video/') and trashed = false"
        tok, todo = None, []
        while True:
            p = {'q': q, 'pageSize': 1000, 'fields': 'nextPageToken,files(id,permissionIds)'}
            if tok: p['pageToken'] = tok
            j = self._req('GET', 'https://www.googleapis.com/drive/v3/files', p).json()
            todo += [f['id'] for f in j.get('files', []) if 'anyoneWithLink' in (f.get('permissionIds') or []) and f['id'] not in roots]
            tok = j.get('nextPageToken')
            if not tok: break
        for fid in todo: n += drop(fid)
        return n

    def set_meta(self, fid, description=None, props=None, name=None):
        """改檔案 / 資料夾的「說明」(description)、appProperties(只有同步程式看得到的標記)、檔名"""
        b = {}
        if description is not None: b['description'] = description
        if name: b['name'] = name
        if props: b['appProperties'] = props
        self._req('PATCH', 'https://www.googleapis.com/drive/v3/files/' + fid, {'fields': 'id'}, b)

    def write_text(self, fid, text):
        """覆寫一個已經存在的 .txt 內容(檔案仍是你的;服務帳號不能新建檔案,只能改既有的)。Drive 會保留舊版本可還原"""
        self.write_raw(fid, (text.rstrip('\n') + '\n').replace('\n', '\r\n').encode('utf-8'), 'text/plain; charset=utf-8')

    def write_raw(self, fid, data, ctype):
        self._req('PATCH', 'https://www.googleapis.com/upload/drive/v3/files/' + fid, {'uploadType': 'media', 'fields': 'id'}, raw=data, ctype=ctype)

    def unpublish(self, ids):
        """拿掉這些檔案的「知道連結的任何人」(設計圖資料夾的檔案、不公開的母株照片);本來就沒有的不算。回傳拿掉的數量"""
        n = 0
        for fid in ids:
            try:
                self._req('DELETE', 'https://www.googleapis.com/drive/v3/files/%s/permissions/anyoneWithLink' % fid); n += 1
            except RuntimeError as e:
                if ' 404' not in str(e)[:16]: print('  (檔案 %s 拿掉公開連結失敗:%s)' % (fid, str(e)[:160]))
        return n

    def list_tree(self, root):
        """整個資料夾樹(含修改時間、是否公開)-> [(資料夾路徑, item)…];讀不到就丟 RuntimeError"""
        out, level = [], [(root, '')]
        while level:
            nxt = []
            for fid, path in level:
                tok = None
                while True:
                    p = {'q': "'%s' in parents and trashed = false" % fid, 'pageSize': 1000,
                         'fields': 'nextPageToken,files(id,name,mimeType,size,modifiedTime,permissionIds,thumbnailLink)'}
                    if tok: p['pageToken'] = tok
                    j = self._req('GET', 'https://www.googleapis.com/drive/v3/files', p).json()
                    for f in j.get('files', []):
                        if f['mimeType'] == FOLDER: nxt.append((f['id'], (path + '/' if path else '') + f['name'].strip()))
                        out.append((path, f))
                    tok = j.get('nextPageToken')
                    if not tok: break
            level = nxt
        return out

    def _get(self, url, params):
        return self._req('GET', url, params)

    FULL = 'nextPageToken,files(id,name,mimeType,parents,createdTime,size,trashed,description,appProperties,imageMediaMetadata(time))'
    BASIC = 'nextPageToken,files(id,name,mimeType,parents,createdTime,size,trashed,description,appProperties)'

    def _list_one(self, parent):
        """列一個資料夾的子項。用 API 金鑰時不能把多個資料夾用 or 串在一起查(會 403),所以一夾一查。"""
        out, tok, basic = [], None, self.basic
        while True:
            p = {'q': "'%s' in parents" % parent, 'pageSize': 1000, 'fields': self.BASIC if basic else self.FULL}
            if tok: p['pageToken'] = tok
            try:
                j = self._get('https://www.googleapis.com/drive/v3/files', p).json()
            except RuntimeError as e:
                if ' 403' in str(e)[:16] and not basic and not out:
                    basic = True; continue             # 這一夾改用精簡欄位再試一次
                raise
            if basic and not self.basic: self.basic = True   # 精簡欄位才讀得到 → 之後都用精簡欄位
            out += [f for f in j.get('files', []) if not f.get('trashed')]
            tok = j.get('nextPageToken')
            if not tok: break
        return sorted(out, key=lambda f: f['name'])

    def children(self, parent_ids):
        """查多個資料夾的子項 -> {parent_id: [item…]};讀不到的資料夾記在 self.denied。"""
        from concurrent.futures import ThreadPoolExecutor
        def one(pid):
            try: return pid, self._list_one(pid), None
            except RuntimeError as e: return pid, [], str(e)
        out = {}
        with ThreadPoolExecutor(max_workers=6) as ex:
            for pid, items, err in ex.map(one, list(parent_ids)):
                out[pid] = items
                if err: self.denied[pid] = err
        return out

    def read_text(self, fid):
        r = self._get('https://www.googleapis.com/drive/v3/files/' + fid, {'alt': 'media'})
        return r.content.decode('utf-8-sig', 'replace').replace('\r\n', '\n').strip()


def walk(drive, root, root_name='植物照片'):
    """整棵樹走一遍(逐層查)-> tree[folder_id] = [item…](含子資料夾與檔案)"""
    tree, level, names = {}, [root], {root: root_name}
    while level:
        res = drive.children(level)
        tree.update(res)
        level = []
        for items in res.values():
            for f in items:
                if f['mimeType'] == FOLDER and f['name'].strip() not in IGNORE_ROOT and f['id'] not in IGNORE_IDS:
                    level.append(f['id']); names[f['id']] = f['name']
    drive.denied_ids = getattr(drive, 'denied_ids', set()) | {k for k in drive.denied if k in names}   # 讀不到的資料夾 ID(判斷「照片真的被刪了」時要排除)
    drive.denied = {names.get(k, k): v for k, v in drive.denied.items()}
    return tree


# ---------------------------------------------------------------- 小工具
def plant_key(p):
    """和 import_to_supabase.py 相同:植物在資料庫的主鍵 = fid 的 sha1 前 10 碼;日記 = 'diary'"""
    if p.get('category') == '日記': return 'diary'
    return hashlib.sha1((p.get('fid') or p['name']).encode('utf-8')).hexdigest()[:10]


def is_img(f): return (f.get('mimeType') or '').startswith('image/')
def is_video(f): return (f.get('mimeType') or '').startswith('video/')
def is_media(f): return is_img(f) or is_video(f)        # 時間軸收照片與影片(母株夾只收照片)
def is_txt(f): return f.get('mimeType') == 'text/plain' or f['name'].lower().endswith('.txt')
def labnum(l):
    m = re.search(r'\d+', l or ''); return int(m.group()) if m else -1


# 個體編號:#03、#03-1(子編號:同一批分出來的幾株,例 #03-1、#03-2 …)
# 子編號後面可以直接接暱稱:#07-1錦 = #07-1、暱稱「錦」(暱稱要用數字開頭請用空格:#02 3頭)
FOLDER_LAB = re.compile(r'^#\s*(\d+)(?:-(\d+))?[-\s]*(.*)$')
def iv_order(iv):
    """個體排序鍵:#03 → (0,3,0);#03-1 → (0,3,1);沒編號 → (1,0,0)"""
    m = re.match(r'^#\s*(\d+)(?:-(\d+))?', (iv.get('label') or '').strip())
    return (0, int(m.group(1)), int(m.group(2) or 0)) if m else (1, 0, 0)


def labkey(l):
    """個體 label → 比對用的鍵:'#3' / '#03' → '#03';'#03-1' → '#03-1';沒有編號 → None"""
    m = re.match(r'^#\s*(\d+)(?:-(\d+))?', (l or '').strip())
    if not m: return None
    return '#%02d' % int(m.group(1)) + ('-%d' % int(m.group(2)) if m.group(2) else '')
def labsort(l):
    m = re.match(r'^#\s*(\d+)(?:-(\d+))?', (l or '').strip())
    return (int(m.group(1)), int(m.group(2) or 0)) if m else (-1, 0)


def name_date(n):
    """只看檔名裡寫的日期(2026.5.23 / 2026年12月7日 / 20260523),沒有回 ''"""
    for pat in (r'(20\d\d)年(\d{1,2})月(\d{1,2})日', r'(20\d\d)[:\-._ /](\d{1,2})[:\-._ /](\d{1,2})(?!\d)',
                r'(?<!\d)(20\d\d)(\d\d)(\d\d)(?!\d)'):
        m = re.search(pat, n)
        if m:
            y, mo, d = int(m.group(1)), int(m.group(2)), int(m.group(3))
            if 1 <= mo <= 12 and 1 <= d <= 31: return '%04d.%02d.%02d' % (y, mo, d)
    return ''


def exif_time(f):
    """照片裡記錄的拍攝時間(Drive 讀出的 EXIF)-> (年, 月, 日, 時, 分, 秒) 字串;沒有回 None"""
    t = (f.get('imageMediaMetadata') or {}).get('time') or ''
    m = re.match(r'(20\d\d)[:\-](\d\d)[:\-](\d\d)(?:[ T](\d\d):(\d\d):(\d\d))?', t)
    if not m or not (1 <= int(m.group(2)) <= 12 and 1 <= int(m.group(3)) <= 31): return None
    return tuple(x or '00' for x in m.groups())


def exif_date(f):
    t = exif_time(f)
    return '%s.%s.%s' % t[:3] if t else ''




NAME_DATE_PATS = (r'(20\d\d)年(\d{1,2})月(\d{1,2})日', r'(20\d\d)[:\-._ /](\d{1,2})[:\-._ /](\d{1,2})(?!\d)', r'(?<!\d)(20\d\d)(\d\d)(\d\d)(?!\d)')
EXT_NORM = {'jpeg': 'jpg', 'jpe': 'jpg', 'heif': 'heic', 'tif': 'tiff', 'mpeg': 'mpg'}


def unified_name(f):
    """統一檔名(2026-12-15 起所有照片 / 影片):「2026.11.02_20.34.11.jpg」(只有日期時間)。
    日期時間:拍攝時間(EXIF)→ 檔名裡的日期(後面有時間就一起用;沒有時間時,同一天上傳的用上傳時間,否則 00 00 00);
    副檔名一律小寫(jpeg → jpg)。沒拍攝時間、檔名也沒日期 → 回 ''(不改名)"""
    name = f.get('name') or ''
    base, dot, ext = name.rpartition('.')
    if not dot: base, ext = name, ''
    ext = EXT_NORM.get(ext.lower(), ext.lower())
    up = None
    try: up = datetime.fromisoformat((f.get('createdTime') or '').replace('Z', '+00:00')).astimezone(TPE)
    except Exception: pass
    t = exif_time(f)
    if t:
        y, mo, d, hh, mm, ss = (int(x) for x in t)
    else:
        m = None
        for pat in NAME_DATE_PATS:
            m = re.search(pat, base)
            if m and 1 <= int(m.group(2)) <= 12 and 1 <= int(m.group(3)) <= 31: break
            m = None
        if m:
            y, mo, d = int(m.group(1)), int(m.group(2)), int(m.group(3))
            tm = re.match(r'^[ _\-T]*(\d{1,2})[ :.\-_]?(\d{2})[ :.\-_]?(\d{2})(?!\d)', base[m.end():])
            if tm and int(tm.group(1)) < 24 and int(tm.group(2)) < 60 and int(tm.group(3)) < 60:
                hh, mm, ss = int(tm.group(1)), int(tm.group(2)), int(tm.group(3))
            elif up and (up.year, up.month, up.day) == (y, mo, d):
                hh, mm, ss = up.hour, up.minute, up.second
            else:
                hh = mm = ss = 0
        else:
            return ''      # 沒拍攝時間、檔名也沒日期 → 不改名(留給收件匣「沒有拍攝時間」提醒你補日期;補了下次同步就統一)
    stem = '%04d.%02d.%02d_%02d.%02d.%02d' % (y, mo, d, hh, mm, ss)   # 2026-12-15 使用者選:純數字 + 符號
    return stem + ('.' + ext if ext else '')      # 體重 / 背甲長改寫在照片說明(2026-12-15),檔名只留日期時間


def photo_date(f):
    """拍攝時間(EXIF)-> 檔名日期 -> 上傳時間(台灣時區),回 YYYY.MM.DD"""
    ed = exif_date(f)
    if ed: return ed
    nd = name_date(f['name'])
    if nd: return nd
    try:
        dt = datetime.fromisoformat(f['createdTime'].replace('Z', '+00:00')).astimezone(TPE)
        return dt.strftime('%Y.%m.%d')
    except Exception:
        return ''


def fern_species(latin):
    l = latin or ''
    if re.search(r'[×x]\s', l, re.I) or 'Hybrid' in l or '×' in l: return ''
    for w in re.split(r'[^A-Za-z]+', re.sub(r'^Platycerium', '', l, flags=re.I)):
        if w.lower() in SPECIES_18: return w.lower()
    return ''


def norm_date(y, m, d):
    y, m, d = int(y), int(m), int(d)
    return '%04d.%02d.%02d' % (y, m, d) if 1 <= m <= 12 and 1 <= d <= 31 else ''

DATE_ANY = r'(20\d\d)[./\-年 ](\d{1,2})[./\-月 ](\d{1,2})'
def parse_measure(text):
    """一段文字裡的體重 / 背甲長(或體長):'120g'、'0.5kg'、'8.5cm'、'85mm'、'體重 120'、'背甲 8.5' → {'w': 公克, 'l': 公分}"""
    out, t = {}, text or ''
    m = re.search(r'(\d+(?:\.\d+)?)\s*(kg|公斤|g|公克|克)(?![a-z])', t, re.I) or re.search(r'體重\s*[:：]?\s*(\d+(?:\.\d+)?)()', t)
    if m: out['w'] = round(float(m.group(1)) * (1000 if m.group(2).lower() in ('kg', '公斤') else 1), 1)
    m = re.search(r'(\d+(?:\.\d+)?)\s*(cm|mm|公分|釐米)(?![a-z])', t, re.I) or re.search(r'(?:背甲|甲長|體長|全長)\s*[:：]?\s*(\d+(?:\.\d+)?)()', t)
    if m: out['l'] = round(float(m.group(1)) / (10 if m.group(2).lower() == 'mm' else 1), 2)
    return out

def caption_measures(iv):
    """爬蟲:照片說明裡寫的體重 / 背甲長(例「120g 8.5cm」「體重 120 背甲 8.5」)→ [{'w','l','d'}],日期 = 那張照片的日期"""
    out = []
    for t in iv.get('timeline') or []:
        ms = parse_measure(t.get('note') or '')
        if ms and t.get('date'): out.append(dict(ms, d=t['date']))
    return out


def measure_line(m):
    """一筆成長紀錄 → .txt 的一行:2026.12.15 120g 8.5cm"""
    fmt = lambda v: ('%g' % v)
    return ' '.join([m['d']] + (['%sg' % fmt(m['w'])] if m.get('w') is not None else []) + (['%scm' % fmt(m['l'])] if m.get('l') is not None else []))


def merge_measure_lines(txt, caps):
    """把照片說明裡的紀錄寫進爬蟲 .txt:同一天已經有一樣的就不動、數字不同就換掉那一行、沒有就加在最後。回傳新內容(沒變回 None)"""
    lines = (txt or '').replace('\r\n', '\n').split('\n')
    by_day = {}
    for i, ln in enumerate(lines):
        m = re.match(r'^\s*' + DATE_ANY + r'(.*)$', ln)
        if m:
            d = norm_date(*m.groups()[:3])
            if d and parse_measure(m.group(4)): by_day[d] = i
    changed = False
    for c in sorted(caps, key=lambda x: x['d']):
        new = measure_line(c)
        if c['d'] in by_day:
            i = by_day[c['d']]
            old = parse_measure(re.match(r'^\s*' + DATE_ANY + r'(.*)$', lines[i]).group(4))
            if old.get('w') == c.get('w') and old.get('l') == c.get('l'): continue
            lines[i] = new; changed = True
        else:
            while lines and not lines[-1].strip(): lines.pop()
            lines.append(new); by_day[c['d']] = len(lines) - 1; changed = True
    return '\n'.join(lines) if changed else None


DATE_IN_TEXT = re.compile(r'(20\d\d)\s*[./\-年]\s*(\d{1,2})\s*[./\-月]\s*(\d{1,2})')
def text_date(t):
    """來源 · 母株文字裡第一個日期(例「某賣家 2026/05/26」→ 2026.05.26)"""
    for m in DATE_IN_TEXT.finditer(t or ''):
        d = norm_date(*m.groups())
        if d: return d
    return ''


def parse_reptile_txt(text):
    """爬蟲資料夾的 .txt:
       入手:2026.05.29            → 入手日期(公開)
       來源:XX 爬蟲店 NT$1200      → 來源(只有管理者看得到,寫進資料庫)
       2026.12.07 120g 8.5cm      → 一筆體重 / 背甲長紀錄(畫成長曲線)"""
    info = {'acquired': '', 'source': [], 'measures': []}
    for ln in (text or '').split('\n'):
        s_ = ln.strip()
        if not s_: continue
        m = re.match(r'^(?:入手|入手日期|入手日|到家)\s*[:：]?\s*' + DATE_ANY, s_)
        if m: info['acquired'] = norm_date(*m.groups()); continue
        m = re.match(r'^(?:來源|購買|賣家)\s*[:：]\s*(.*)$', s_)
        if m: info['source'].append(m.group(1).strip()); continue
        m = re.match(r'^' + DATE_ANY + r'(.*)$', s_)
        if m:
            d, ms = norm_date(*m.groups()[:3]), parse_measure(m.group(4))
            if d and ms: info['measures'].append(dict(ms, d=d))
    info['source'] = '\n'.join(info['source'])
    return info


def parse_mother_txt(text):
    src, mot, cur, plain = [], [], None, []
    for ln in text.split('\n'):
        m = re.match(r'^\s*(來源|母株)\s*[:：]\s*(.*)$', ln)
        if m:
            cur = 's' if m.group(1) == '來源' else 'm'
            (src if cur == 's' else mot).append(m.group(2).strip()); continue
        (src if cur == 's' else mot if cur == 'm' else plain).append(ln.rstrip())
    if not src and not mot: return {'source': '', 'mother': '\n'.join(plain).strip()}
    return {'source': '\n'.join(src).strip(), 'mother': '\n'.join(mot).strip()}


def parse_plant_title(title, cat, genus):
    """新植物夾名 -> (顯示名稱, 全屬名學名);不合規回 (None, 原因)
    * 「中文名-學名」:例 奧銀-P. veitchii ‘Auburn River’
    * 只有中文:例 黃花古城
    * 只有學名、而且有品種名(引號):例 P. ‘WTO’ → 名稱用品種名 WTO(和 Namo、OMG 這類英文名的株一樣)"""
    t = re.sub(r'\s+', ' ', title.strip())
    if '-' in t and CJK.search(t.split('-', 1)[0]):
        name, sci = [x.strip() for x in t.split('-', 1)]
        if re.fullmatch(r'[(（][^)）]*[)）]', name):      # 「(深綠類)-P. ‘Namo’」:括號裡是標記不是名稱 → 名稱用品種名
            q = re.search(r"[‘'’]([^‘’']+)[’']", sci)
            if not q: return None, '夾名「-」前面只有括號標記,沒有名稱'
            name = q.group(1).strip()
    elif CJK.search(t) and not re.search(r'[A-Za-z]{3,}', t):
        name, sci = t, ''
    else:
        q = re.search(r"[‘'’]([^‘’']+)[’']", t)
        if CJK.search(t) or not q or not re.match(r'^[A-Z]', t):
            return None, '夾名不是「中文-學名」格式(只有英文時要有品種名引號,例:P. ‘WTO’)'
        name, sci = q.group(1).strip(), t
    full = genus or CAT_GENUS.get(cat) or ''
    m = re.match(r'^([A-Z])\.\s*(.*)$', sci)
    if m:
        if not full or full[0] != m.group(1): return None, '學名用了屬縮寫,但找不到對應的屬名夾'
        sci = full + ' ' + m.group(2)
    return name, sci


# ---------------------------------------------------------------- 主流程
class Sync:
    def __init__(self, data, tree, read_text, knowledge_src=None, denied=None, sources=None):
        self.d, self.tree, self.read_text = data, tree, read_text
        self.db_sources = sources             # 資料庫的來源 · 母株文字 {(plant key, label): row};None = 這次沒讀到(只用 Drive .txt)
        self.denied = set(denied or ())       # 這次讀不到的資料夾 ID
        self.kb = knowledge_src
        self.inbox, self.log, self.n = [], [], {'photos': 0, 'mother': 0, 'diary': 0, 'individuals': 0, 'plants': 0,
                                                'notes': 0, 'media': 0, 'moved': 0, 'removed': 0, 'deleted': 0, 'renamed': 0, 'redated': 0}
        self.ids = data['_ids']
        self.by_fid = {p['fid']: p for p in data['plants'] if p.get('fid')}
        self.known = {}
        for p in data['plants']:
            for iv in p.get('individuals', []):
                for t in iv.get('timeline', []): self.known[t['photo']] = (p, iv, 'timeline')
                for m in iv.get('mother') or []: self.known[m] = (p, iv, 'mother')
            for m in p.get('mother') or []: self.known[m] = (p, p, 'mother')   # 植物層的共用母株(個體自己沒有母株夾時用它)
        self.seen = {}        # photo id -> (plant, individual or None, kind, file) 這次在 Drive 看到的位置
        self.folders = set()  # (plant fid, 個體編號鍵 labkey):Drive 上存在的 #NN / #NN-N 夾
        self.touched = set()  # 有照片被搬動的個體 id()
        self.relabels = []      # [(plant key, 舊編號, 新編號)]:個體資料夾改編號(含互換)→ 資料庫的來源 · 母株文字跟著搬
        self.meta = False       # 只有資料夾 ID 之類的資訊變了,也要寫檔
        self.renames = []       # [(舊名, 新名)]:Drive 植物資料夾改名 → 網站跟著改(main 會一起改 plant-notes.js 的 key)
        self.ivfolder = {}      # (plant fid, 個體編號) -> Drive 上 #NN 資料夾的 ID(收件匣「前往處理」用)
        self.reptile_caps = {}                                  # 爬蟲 fid -> 照片說明裡的體重 / 背甲長(要寫進 .txt)
        self.diary_writes, self.diary_ok = [], set()   # 日記文字要寫回 Drive 的 [((txt|desc, id), 文字, 日期)];不用寫的網站修改日期
        self.mother_texts = {}  # (plant key, 個體 label) -> {'source','mother'}:Drive 母株夾 .txt 的文字(只寫進資料庫,不進公開的 data.json)

    def kids(self, fid): return self.tree.get(fid, [])
    def flag(self, kind, key, title, **payload):
        self.inbox.append({'kind': kind, 'title': title, 'payload': dict(payload, key=kind + ':' + key)})

    # ---- ID 發號(規則同 SKILL §10b)
    def used_ids(self):
        return {iv['id'] for p in self.d['plants'] for iv in p.get('individuals', []) if iv.get('id')} | \
               set(self.ids.get('retired', {}))

    def new_individual_id(self, pid):
        slots = set(self.ids.get('speciesSlots', {}).values())
        used = self.used_ids()
        if pid in slots:
            n = self.ids['speciesNext'].get(pid, 0) + 1
            while '%s-%03d' % (pid, n) in used: n += 1
            self.ids['speciesNext'][pid] = n
        else:
            n = max([int(i.rsplit('-', 1)[1]) for i in used if i.startswith(pid + '-') and i.count('-') == 2] or [0]) + 1
        return '%s-%03d' % (pid, n)

    def new_pid(self, cat, latin):
        code = self.ids['codes'].get(cat)
        if not code: return None
        if cat == '鹿角蕨':
            sp = fern_species(latin)
            if sp and sp in self.ids.get('speciesSlots', {}): return self.ids['speciesSlots'][sp]
        used = {p.get('pid') for p in self.d['plants']} | {k for k in self.ids.get('retired', {}) if k.count('-') == 1}
        n = self.ids['counters'].get(code, 0) + 1
        while '%s-%03d' % (code, n) in used: n += 1
        self.ids['counters'][code] = n
        return '%s-%03d' % (code, n)

    # ---- 照片
    def dedupe(self, imgs):
        """同夾、同大小、一分鐘內上傳的重複:留檔名是日期的那張(另一張若已在網站上就不動)。"""
        def ts(f):
            try: return datetime.fromisoformat(f['createdTime'].replace('Z', '+00:00')).timestamp()
            except Exception: return None
        drop = set()
        for i, a in enumerate(imgs):
            for b in imgs[i + 1:]:
                if a['id'] in drop or b['id'] in drop: continue
                if not a.get('size') or a.get('size') != b.get('size'): continue
                ta, tb = ts(a), ts(b)
                if ta is None or tb is None or abs(ta - tb) > 60: continue
                ia, ib = bool(re.match(r'^IMG_', a['name'], re.I)), bool(re.match(r'^IMG_', b['name'], re.I))
                loser = a if (ia and not ib) else b if (ib and not ia) else (a if ta > tb else b)
                if loser['id'] in self.known: continue
                drop.add(loser['id']); self.seen[loser['id']] = (None, None, None, loser)
                self.flag('duplicate', loser['id'], '重複上傳,已略過一張:' + loser['name'], photo=loser['id'])
        return [f for f in imgs if f['id'] not in drop]

    def add_timeline(self, p, iv, imgs):
        for f in self.dedupe(imgs):
            self.seen[f['id']] = (p, iv, 'timeline', f)
            if f['id'] in self.known: continue
            node = {'date': photo_date(f), 'tag': iv.get('label') or '', 'note': '', 'photo': f['id']}
            if is_video(f): node['video'] = True                 # 影片:網站顯示縮圖 + ▶,點了用 Drive 播放器播放
            iv['timeline'].append(node)
            self.known[f['id']] = (p, iv, 'timeline'); self.n['photos'] += 1
            self.log.append('+ %s %s %s %s' % ('影片' if is_video(f) else '照片', p['name'], iv.get('label') or '', photo_date(f)))

    def add_mother(self, p, iv, folder_id):
        items = self.kids(folder_id)
        for f in [x for x in items if is_img(x)]:
            self.seen[f['id']] = (p, iv, 'mother', f)
            if f['id'] in self.known: continue
            iv.setdefault('mother', []).append(f['id'])
            self.known[f['id']] = (p, iv, 'mother'); self.n['mother'] += 1
            self.log.append('+ 母株照 %s %s' % (p['name'], '共用' if iv is p else (iv.get('label') or '')))
        txts = [x for x in items if is_txt(x)]
        if txts:                                   # 來源 · 母株文字只有管理者看得到 → 收集起來寫進資料庫,不放進公開的 data.json
            self.mother_texts[(plant_key(p), iv.get('label') or '')] = parse_mother_txt(self.read_text(txts[0]['id']))

    def default_indiv(self, p, create):
        ivs = p['individuals']
        for iv in ivs:
            if not (iv.get('label') or ''): return iv
        if len(ivs) == 1: return ivs[0]
        if not ivs and create:
            iv = {'label': '', 'name': '', 'cover': '', 'timeline': [], 'id': self.new_individual_id(p['pid'])}
            ivs.append(iv); self.n['individuals'] += 1
            self.log.append('+ 個體 %s %s' % (p['name'], iv['id'])); return iv
        return None

    def relabel(self, p, iv, key):
        """個體改編號:ID、照片、說明、封面、競標都跟著個體走;來源 · 母株文字由 push_label_moves 在資料庫搬過去"""
        old = iv.get('label') or ''
        if old == key: return
        iv['label'] = key
        for t in iv['timeline']:
            if (t.get('tag') or '') == old: t['tag'] = key
        self.relabels.append((plant_key(p), old, key)); self.n['moved'] += 1
        self.log.append('~ 個體改編號 %s %s → %s(ID %s 不變,照片與資料跟著走)' % (p['name'], old or '(無編號)', key, iv.get('id', '')))

    def sole_owner(self, p, sub_items):
        """資料夾裡(含母株夾)已知的照片全部屬於同一個個體 → 回傳那個個體;沒有照片或混在一起 → None"""
        imgs = [f for f in sub_items if is_media(f)]
        for s_ in [f for f in sub_items if f['mimeType'] == FOLDER and f['name'].strip() == '母株']:
            imgs += [f for f in self.kids(s_['id']) if is_img(f)]
        owners = {id(k[1]): k[1] for k in (self.known.get(f['id']) for f in imgs) if k and k[0] is p and k[1] is not p}
        return next(iter(owners.values())) if len(owners) == 1 else None

    def assign_folders(self, p, items, present):
        """這株每個 #NN 資料夾 → 哪個個體。個體跟著資料夾走(改編號、互換編號,ID 與資料都不變):
        A. 記過的 Drive 資料夾 ID;B. 資料夾裡的照片全都屬於同一個個體(第一次記 ID 前就換過編號);C. 編號一樣"""
        ivs, assign, used, cand, seen_k = p['individuals'], {}, set(), [], set()
        for f in items:
            k = labkey(f['name']) if f['mimeType'] == FOLDER and FOLDER_LAB.match(f['name'].strip()) else None
            if k and k not in seen_k: seen_k.add(k); cand.append((f, k))
        for f, k in cand:
            iv = next((x for x in ivs if x.get('folder') == f['id']), None)
            if iv is not None and id(iv) not in used: assign[f['id']] = iv; used.add(id(iv))
        free = lambda x: id(x) not in used and (not x.get('folder') or x['folder'] not in present)
        claims = {}
        for f, k in cand:
            if f['id'] in assign: continue
            o = self.sole_owner(p, self.kids(f['id']))
            if o is not None and free(o): claims.setdefault(id(o), []).append((f, o))
        for lst in claims.values():
            if len(lst) == 1: assign[lst[0][0]['id']] = lst[0][1]; used.add(id(lst[0][1]))
        for f, k in cand:
            if f['id'] in assign: continue
            iv = next((x for x in ivs if labkey(x.get('label')) == k and free(x)), None)
            if iv is not None: assign[f['id']] = iv; used.add(id(iv))
        self._used = used
        return assign

    def relabel_into(self, p, key, nick, sub_items, keys, loose_ids):
        """新的 #NN 夾裡如果全是「同一個既有個體」的舊照片,而那個個體自己已沒有位置
        (無編號且植物夾已無它的散照,或它原本的 #夾 不在了)→ 視為改編號:沿用原 ID,不另發新號。"""
        imgs = [f for f in sub_items if is_media(f)]
        for s_ in [f for f in sub_items if f['mimeType'] == FOLDER and f['name'].strip() == '母株']:
            imgs += [f for f in self.kids(s_['id']) if is_img(f)]
        owners = {}
        for f in imgs:
            k = self.known.get(f['id'])
            if k and k[0] is p: owners[id(k[1])] = k[1]
        src = None
        if len(owners) == 1:
            src = next(iter(owners.values()))
            k0 = labkey(src.get('label'))
            own_place = (k0 in keys) if k0 else any(t['photo'] in loose_ids for t in src['timeline'])
            if own_place: return None
        elif not owners and not imgs:
            # 空的 #07-1 夾:原本有個沒照片的 #07(資料夾已改名成 #07-1…)→ 子編號最小的那個沿用原 ID
            m = re.match(r'^(#\d+)-(\d+)$', key)
            if not m or m.group(1) in keys: return None
            subs = [int(k.split('-')[1]) for k in keys if re.match(r'^%s-\d+$' % re.escape(m.group(1)), k)]
            if int(m.group(2)) != min(subs): return None
            src = next((x for x in p['individuals'] if labkey(x.get('label')) == m.group(1)
                        and not x['timeline'] and not x.get('mother')), None)
        if src is None or id(src) in getattr(self, '_used', set()): return None   # 已經被別的資料夾認走
        self.relabel(p, src, key)
        if nick: src['name'] = nick                                     # 暱稱跟著資料夾
        elif re.fullmatch(r'\d+', src.get('name') or ''): src['name'] = ''   # 舊版把「#03-1」的 1 當成暱稱,清掉
        return src

    def do_plant(self, p, folder):
        items = self.kids(folder['id'])
        loose = [f for f in items if is_media(f)]
        keys = {labkey(f['name']) for f in items if f['mimeType'] == FOLDER and labkey(f['name'])}
        present = {f['id'] for f in items if f['mimeType'] == FOLDER}
        assign = self.assign_folders(p, items, present)
        loose_ids = {f['id'] for f in loose}
        if loose:
            iv = self.default_indiv(p, True)
            if iv is not None: self.add_timeline(p, iv, loose)
            else:
                for f in loose: self.seen[f['id']] = (p, None, 'timeline', f)
                new = [f for f in loose if f['id'] not in self.known]
                if new: self.flag('loose', p['fid'], '%s:有 %d 張照片直接放在植物夾,但這株有多個編號個體,不知道屬於誰' % (p['name'], len(new)),
                                  plant=p['name'], photos=[f['id'] for f in new])
        for sub in [f for f in items if f['mimeType'] == FOLDER]:
            if sub['name'].strip() == '母株':
                has = any(is_img(x) or is_txt(x) for x in self.kids(sub['id']))
                if keys:                                 # 有 #NN 個體夾 → 植物這一層的母株 = 共用母株(個體夾裡沒有自己的母株時顯示它)
                    self.add_mother(p, p, sub['id'])
                    continue
                iv = self.default_indiv(p, has)
                if iv is not None and has: self.add_mother(p, iv, sub['id'])
                continue
            m = FOLDER_LAB.match(sub['name'].strip())
            if not m:
                if self.kids(sub['id']):
                    self.flag('folder', sub['id'], '%s:不認得的子資料夾「%s」(不是 #編號 也不是 母株)' % (p['name'], sub['name']), plant=p['name'])
                continue
            key, nick = labkey(sub['name']), m.group(3).strip()
            if (p['fid'], key) in self.folders:            # 同一個編號有兩個資料夾(例 #03-甲、#03-乙)→ 提醒,第二個先不處理
                for f in self.kids(sub['id']):
                    if is_media(f): self.seen[f['id']] = (p, None, 'timeline', f)
                self.flag('naming', sub['id'], '%s:有兩個資料夾都是 %s(%s),請改成不同編號,例如 %s-1、%s-2' % (p['name'], key, sub['name'], key, key),
                          plant=p['name'], pid=p.get('pid', ''), drive=sub['id'])
                continue
            self.folders.add((p['fid'], key)); self.ivfolder[(p['fid'], key)] = sub['id']
            sub_items = self.kids(sub['id'])
            iv = assign.get(sub['id'])
            if iv is not None: self.relabel(p, iv, key)    # 資料夾改了編號 → 個體跟著改,ID 與資料不變
            if iv is None:                                 # 空的 #NN 夾也建立個體並發號(網站先顯示,照片之後再補)
                iv = self.relabel_into(p, key, nick, sub_items, keys, loose_ids)
            if iv is None:
                iv = {'label': key, 'name': nick, 'cover': '', 'timeline': [], 'id': self.new_individual_id(p['pid'])}
                p['individuals'].append(iv); self.n['individuals'] += 1
                self.log.append('+ 個體 %s %s %s' % (p['name'], iv['label'], iv['id']))
            elif not nick and re.fullmatch(r'\d+', iv.get('name') or ''):   # 舊版把「#03-6」的 6 當成暱稱,清掉
                iv['name'] = ''; self.n['renamed'] += 1
            elif nick and nick != (iv.get('name') or ''):   # 個體夾的暱稱改了 → 跟著改
                if iv.get('name'): self.log.append('~ 個體暱稱 %s %s:%s → %s' % (p['name'], iv.get('label') or '', iv['name'], nick)); self.n['renamed'] += 1
                iv['name'] = nick
            if iv.get('folder') != sub['id']: iv['folder'] = sub['id']; self.meta = True   # 記住個體的 Drive 資料夾 ID
            self.add_timeline(p, iv, [f for f in sub_items if is_media(f)])
            for s in [f for f in sub_items if f['mimeType'] == FOLDER and f['name'].strip() == '母株']:
                self.add_mother(p, iv, s['id'])

    def do_category(self, cat, folder):
        for f in [x for x in self.kids(folder['id']) if x['mimeType'] == FOLDER]:
            if f['id'] in self.by_fid:
                self.plant_folder(cat, '', f)
            elif cat in MIXED and re.match(r'^[A-Z][A-Za-z]+$', f['name'].strip()):
                for g in [x for x in self.kids(f['id']) if x['mimeType'] == FOLDER]:
                    self.plant_folder(cat, f['name'].strip(), g)
            else:
                self.plant_folder(cat, '', f)

    def plant_folder(self, cat, genus, f):
        p = self.by_fid.get(f['id'])
        if p is None:
            name, latin = parse_plant_title(f['name'], cat, genus)
            if name is None:
                self.flag('naming', f['id'], '新資料夾「%s」(%s)沒有建立植物:%s' % (f['name'], cat, latin), folder=f['name']); return
            uniq = self.free_name(name, cat, latin)         # 中文名一樣、但是不同種(例 鹿角蕨「巨獸」和龍舌蘭「巨獸」)→ 網站內部名稱加分類區分
            if uniq is None:
                self.flag('naming', f['id'], '新資料夾「%s」的中文名「%s」已經有另一株在用,沒有建立' % (f['name'], name), folder=f['name']); return
            if uniq != name: self.log.append('~ 中文名「%s」已經有別株在用,這株在網站內部記成「%s」(顯示仍是「%s」)' % (name, uniq, name))
            name = uniq
            pid = self.new_pid(cat, latin)
            if not pid:
                self.flag('naming', f['id'], '新資料夾「%s」在不認得的分類「%s」' % (f['name'], cat), folder=f['name']); return
            p = {'name': name, 'latin': latin, 'category': cat, 'date': '', 'note': '', 'cover': '',
                 'individuals': [], 'pid': pid, 'fid': f['id']}
            self.d['plants'].append(p); self.by_fid[f['id']] = p; self.n['plants'] += 1
            self.log.append('+ 植物 %s %s %s' % (name, pid, latin))
            self.flag('new_plant', f['id'], '新植物「%s」(%s %s)已建立,還沒有植物介紹' % (name, pid, latin), plant=name, pid=pid, drive=f['id'])
        else:
            if p['category'] != cat:
                self.log.append('~ 分類 %s:%s → %s(ID 不變)' % (p['name'], p['category'], cat))
                p['category'] = cat; self.n['moved'] += 1
            # Drive 是唯一真相:植物資料夾的名稱改了 → 網站的名稱跟著改(ID、照片、介紹、留言都不變)
            nm, _lat = parse_plant_title(f['name'], cat, genus)
            if not nm or not CJK.search(nm): nm = _lat = None   # 名稱不合規(_lat 是原因文字)或只有英文:不拿來改名 / 改學名(只有英文的只在建立時用)
            # 學名也跟著資料夾(網站原本的學名比較完整、以資料夾學名開頭的,就不動)
            if _lat and not same_latin(_lat, p.get('latin')) and p['category'] != '日記':
                if len(self.renames) >= 15 and not FORCE:
                    self.flag('rename', p['fid'] + ':latin', '%s:資料夾學名改成「%s」(這次改動太多,先不自動改)' % (p['name'], _lat),
                              plant=p['name'], to=_lat, pid=p.get('pid', ''), drive=p['fid'])
                else:
                    self.renames.append((None, None)); self.log.append('~ 學名 %s:%s → %s' % (p['name'], p.get('latin') or '(空白)', _lat))
                    p['latin'] = _lat; self.n['renamed'] += 1
            if nm and nm != p['name'] and not p['name'].startswith(nm + '(') and p['category'] != '日記':
                if any(x is not p and x['name'] == nm for x in self.d['plants']):
                    nm = self.free_name(nm, p['category'], p.get('latin') or '', me=p) or nm   # 同名不同種 → 加分類區分
                if any(x is not p and x['name'] == nm for x in self.d['plants']):
                    self.flag('rename', p['fid'], '%s:資料夾名稱改成「%s」,但這個名稱已經有另一株在用,網站沒有跟著改' % (p['name'], nm),
                              plant=p['name'], to=nm, pid=p.get('pid', ''), drive=p['fid'])
                elif len(self.renames) >= 15 and not FORCE:   # 一次改名太多(可能是誤操作)→ 先不改,只提醒
                    self.flag('rename', p['fid'], '%s:資料夾名稱改成「%s」(這次改名的株數太多,先不自動改;確認無誤請用 --force 同步)' % (p['name'], nm),
                              plant=p['name'], to=nm, pid=p.get('pid', ''), drive=p['fid'])
                else:
                    self.renames.append((p['name'], nm)); self.log.append('~ 改名 %s → %s(%s,ID 不變)' % (p['name'], nm, p.get('pid', '')))
                    p['name'] = nm; self.n['renamed'] += 1
        self.do_plant(p, f)

    def free_name(self, name, cat, latin, me=None):
        """網站內部的植物名稱要唯一(介紹、來源都用它對應)。中文名已經有別株在用 → 依序試「名稱(分類)」、「名稱(品種)」、「名稱(學名)」;
        網站顯示時會把結尾的「(分類)」拿掉。都不行回傳 None。"""
        taken = lambda n: any(x is not me and x['name'] == n for x in self.d['plants'])
        if not taken(name): return name
        same = [x for x in self.d['plants'] if x is not me and x['name'] == name]
        if any(same_latin(latin, x.get('latin')) or same_latin(x.get('latin'), latin) for x in same): return None   # 同名又同種 = 真的重複,交給人確認
        cv = re.search(r"[‘'](.+?)[’']", latin or '')
        for c in (name + '(' + cat + ')', name + '(' + cv.group(1) + ')' if cv else '', name + '(' + latin + ')' if latin else ''):
            if c and not taken(c): return c
        return None

    def do_diary(self, folder):
        dp = next((p for p in self.d['plants'] if p['category'] == '日記'), None)
        if dp is None: return
        iv = dp['individuals'][0]
        items = self.kids(folder['id'])
        loose = [f for f in items if is_media(f) and f['id'] not in self.known]
        if loose: self.flag('diary_loose', folder['id'], '日記:有 %d 張照片沒放進日期資料夾' % len(loose), photos=[f['id'] for f in loose])
        for f in [x for x in items if is_media(x)]: self.seen[f['id']] = (dp, iv, 'timeline', f)
        for sub in [f for f in items if f['mimeType'] == FOLDER]:
            date = sub['name'].strip()
            if not re.match(r'^20\d\d\.\d\d\.\d\d$', date): continue
            sub_items = self.kids(sub['id'])
            txts = [x for x in sub_items if is_txt(x)]
            desc = (sub.get('description') or '').replace('\r\n', '\n').strip()
            note = self.read_text(txts[0]['id']) if txts else (desc or None)       # 沒有 .txt → 日期資料夾的「說明」
            old = next((t['note'] for t in iv['timeline'] if t['date'] == date and t.get('note')), '')
            target = ('txt', txts[0]['id']) if txts else ('desc', sub['id'])
            we = [t for t in iv['timeline'] if t['date'] == date and t.get('_we')]
            if we:                                         # 網站上改過這天的日記 → 以網站為準,同步時寫回 Drive
                web = we[0].get('note') or ''
                if (note or '') != web: self.diary_writes.append((target, web, date))
                else: self.diary_ok.add(date)
                note = web
            elif note is None and old:                     # 只存在資料庫的日記文字(例:從 PlantDex 搬來的)→ 寫進日期資料夾的「說明」
                self.diary_writes.append((target, old, date))
            for f in [x for x in sub_items if is_media(x)]:
                self.seen[f['id']] = (dp, iv, 'timeline', f)
                if f['id'] in self.known:
                    if self.known[f['id']][1] is iv:           # 日記照片被搬到別的日期夾 → 跟著改日期
                        for t in iv['timeline']:
                            if t['photo'] == f['id'] and t['date'] != date:
                                t['date'] = date; t['note'] = note if note is not None else old
                                self.n['moved'] += 1; self.log.append('~ 日記照片改日期 → %s' % date)
                    continue
                iv['timeline'].append(dict({'date': date, 'tag': '', 'note': note if note is not None else old, 'photo': f['id']}, **({'video': True} if is_video(f) else {})))
                self.known[f['id']] = (dp, iv, 'timeline'); self.n['diary'] += 1
                self.log.append('+ 日記 %s' % date)
            if note is not None and note != old and any(t['date'] == date for t in iv['timeline']):   # 只剩文字、沒有照片的日期不算
                for t in iv['timeline']:
                    if t['date'] == date: t['note'] = note
                self.n['notes'] += 1; self.log.append('~ 日記文字 %s' % date)

    def do_media(self, folder):
        """介質/<名稱>/ 最新一張照片 -> knowledge.js 該篇(short 相同)的 img"""
        if self.kb is None: return
        for sub in [f for f in self.kids(folder['id']) if f['mimeType'] == FOLDER]:
            imgs = sorted([f for f in self.kids(sub['id']) if is_img(f)], key=lambda f: f.get('createdTime') or '')
            if not imgs: continue
            m = re.search(r"short:'%s', title:[^\n]*?( body:\[)" % re.escape(sub['name'].strip()), self.kb)
            if not m:
                self.flag('media', sub['id'], '介質夾「%s」找不到對應的介質文章' % sub['name']); continue
            a = self.kb.rfind('{ id:', 0, m.start()); seg = self.kb[a:m.start(1)]
            cur = re.search(r"img:'([^']*)'", seg)
            if cur and cur.group(1) in {f['id'] for f in imgs}: continue
            new = re.sub(r"img:'[^']*'(, imgCredit:'[^']*')?", "img:'%s'" % imgs[-1]['id'], seg, count=1)
            if new != seg:
                self.kb = self.kb[:a] + new + self.kb[m.start(1):]; self.n['media'] += 1
                self.log.append('~ 介質照片 %s' % sub['name'])

    def apply_moves(self):
        """Drive 是唯一真相:照片被搬到別的個體夾 / 母株夾 → 網站跟著搬;搬空且沒有資料夾的個體移除並退役。"""
        lab = lambda iv: '共用' if iv.get('individuals') is not None else (iv.get('label') or '(無編號)')
        groups, affected = {}, set()
        for ph, (p0, iv0, k0) in list(self.known.items()):
            s = self.seen.get(ph)
            if not s or s[1] is None: continue
            p1, iv1, k1, f = s
            if iv1 is iv0 and k1 == k0: continue
            node = None
            if k0 == 'timeline':
                node = next((t for t in iv0['timeline'] if t['photo'] == ph), None)
                iv0['timeline'] = [t for t in iv0['timeline'] if t['photo'] != ph]
            else:
                iv0['mother'] = [m for m in iv0.get('mother') or [] if m != ph]
                if not iv0['mother']: del iv0['mother']
            if k1 == 'timeline':
                d = (node or {}).get('date') or photo_date(f)
                note = (node or {}).get('note', '') if p1['category'] != '日記' else ''
                nn = {'date': d, 'tag': iv1.get('label') or '', 'note': note, 'photo': ph}
                if (node or {}).get('video') or is_video(f): nn['video'] = True
                iv1['timeline'].append(nn)
            else:
                iv1.setdefault('mother', []).append(ph)
            self.known[ph] = (p1, iv1, k1); self.n['moved'] += 1
            self.touched.add(id(iv0)); affected.update([id(p0), id(p1)])
            key = (p0['name'], lab(iv0), k0, p1['name'], lab(iv1), k1)
            groups[key] = groups.get(key, 0) + 1
        zh = {'timeline': '', 'mother': '母株照'}
        for (n0, l0, k0, n1, l1, k1), c in groups.items():
            self.log.append('→ 搬移 %d 張:%s %s%s → %s%s%s' % (c, n0, l0, zh[k0], (n1 + ' ') if n1 != n0 else '', l1, zh[k1]))
        for p in self.d['plants']:
            if id(p) not in affected: continue
            for iv in list(p.get('individuals', [])):
                photos = {t['photo'] for t in iv['timeline']} | set(iv.get('mother') or [])
                if iv.get('cover') and iv['cover'] not in photos: iv['cover'] = ''
                if (id(iv) in self.touched and not photos and p['category'] != '日記'
                        and (p.get('fid'), labkey(iv.get('label'))) not in self.folders
                        and (iv.get('label') or len(p['individuals']) > 1)):
                    p['individuals'].remove(iv); self.n['removed'] += 1
                    if iv.get('id'):
                        self.ids.setdefault('retired', {})[iv['id']] = '%s %s:照片在 Drive 已全部搬到別的個體,此號不再使用' % (p['name'], lab(iv))
                    self.log.append('- 個體 %s %s %s 已無照片也沒有資料夾,移除並退役' % (p['name'], lab(iv), iv.get('id', '')))
            if not p.get('coverLocked'):
                allp = {t['photo'] for iv in p['individuals'] for t in iv['timeline']} | \
                       {m for iv in p['individuals'] for m in (iv.get('mother') or [])} | set(p.get('mother') or [])
                if p.get('cover') and p['cover'] not in allp: p['cover'] = ''

    def reachable(self):
        """從「植物照片」根目錄走得到的所有資料夾 ID(只算一次)"""
        if getattr(self, '_reach', None) is None:
            seen, stack = set(), [DRIVE_ROOT, REPTILE_ROOT]
            while stack:
                f = stack.pop()
                if f in seen: continue
                seen.add(f); stack += [x['id'] for x in self.kids(f) if x['mimeType'] == FOLDER]
            self._reach = seen
        return self._reach

    def readable(self, p):
        """這株的 Drive 資料夾(含所有子資料夾)這次有沒有完整讀到。讀不完整就不能斷定照片被刪了。"""
        fid = p.get('fid')
        if not fid or fid not in self.reachable(): return False   # 植物資料夾本身不見了(整株刪除 / 搬走)→ 交給人決定
        stack = [fid]
        while stack:
            f = stack.pop()
            if f in self.denied: return False
            stack += [x['id'] for x in self.kids(f) if x['mimeType'] == FOLDER]
        return True

    def remove_deleted(self):
        """網站在用、但 Drive 已經找不到的照片(刪除、丟到垃圾桶、搬出植物資料夾)→ 從網站移除。
        只在這株的資料夾完整讀到時才移除;整個植物資料夾不見、或有子資料夾讀不到時,只回報、不動。"""
        gone, keep = [], {}
        for ph, (p, iv, kind) in self.known.items():
            if re.match(r'^https?:', ph) or ph in self.seen: continue
            if self.readable(p): gone.append((ph, p, iv, kind))
            else: keep.setdefault(p['name'], []).append(ph)
        for name, lst in keep.items():
            self.flag('missing', name, '%s:%d 張網站在用的照片在 Drive 找不到,但這株的資料夾沒有完整讀到(整株被刪除或搬走?),先不動' % (name, len(lst)),
                      plant=name, photos=lst)
        hit = {}
        for ph, p, iv, kind in gone:
            if kind == 'mother':
                iv['mother'] = [m for m in iv.get('mother') or [] if m != ph]
                if not iv['mother']: del iv['mother']
            else:
                old = next((t for t in iv['timeline'] if t['photo'] == ph), None)
                iv['timeline'] = [t for t in iv['timeline'] if t['photo'] != ph]
                if old and old.get('note') and p['category'] == '日記':      # 日記當天的文字跟著留在同一天的其他照片上
                    for t in iv['timeline']:
                        if t.get('date') == old.get('date') and not t.get('note'): t['note'] = old['note']
            if iv.get('cover') == ph: iv['cover'] = ''
            if p.get('cover') == ph: p['cover'] = ''; p.pop('coverLocked', None)   # 鎖定的封面被刪了 → 解鎖、重新挑
            self.n['deleted'] += 1
            k = (p['name'], '共用' if iv is p else (iv.get('label') or ''), kind); hit[k] = hit.get(k, 0) + 1
            self.touched.add(id(iv))
        for (name, lab_, kind), c in hit.items():
            self.log.append('- 刪除 %d 張%s:%s %s(Drive 上已經沒有)' % (c, '母株照' if kind == 'mother' else '照片', name, lab_))
        # 照片刪光、Drive 上也沒有自己資料夾的編號個體 → 移除並退役(和搬移後的規則一樣)
        for p in {id(x[1]): x[1] for x in gone}.values():
            if p['category'] == '日記': continue
            for iv in list(p.get('individuals', [])):
                if id(iv) not in self.touched: continue
                if iv['timeline'] or iv.get('mother'): continue
                if (p.get('fid'), labkey(iv.get('label'))) in self.folders: continue
                if not (iv.get('label') or len(p['individuals']) > 1): continue
                p['individuals'].remove(iv); self.n['removed'] += 1
                if iv.get('id'):
                    self.ids.setdefault('retired', {})[iv['id']] = '%s %s:照片在 Drive 已全部刪除,此號不再使用' % (p['name'], iv.get('label') or '')
                self.log.append('- 個體 %s %s %s 照片已全部刪除、也沒有資料夾,移除並退役' % (p['name'], iv.get('label') or '', iv.get('id', '')))

    def flag_empty(self):
        """每次同步都檢查:還沒有任何照片的個體(空的 #NN 夾)與空的植物夾 → 收件匣提醒。
        放進照片後,下一次同步會自動把這則提醒標成已處理(push_supabase)。"""
        for p in self.d['plants']:
            if p['category'] in ('日記', REPTILE) or not p.get('fid') or not self.readable(p): continue
            ivs = p.get('individuals', [])
            empty = [iv for iv in ivs if iv.get('label') and not iv['timeline'] and not iv.get('mother')]
            if empty:
                labs = sorted((iv['label'] for iv in empty), key=labsort)
                one = self.ivfolder.get((p['fid'], labkey(labs[0]))) if len(labs) == 1 else None
                self.flag('empty', '%s:%s' % (p['fid'], ','.join(labs)),
                          '%s:%s 還沒有照片(資料夾是空的)' % (p['name'], '、'.join(labs)),
                          plant=p['name'], pid=p.get('pid', ''), drive=one or p['fid'])
            elif not any(iv['timeline'] or iv.get('mother') for iv in ivs):
                self.flag('empty', p['fid'], '%s:植物資料夾裡還沒有照片' % p['name'], plant=p['name'], pid=p.get('pid', ''), drive=p['fid'])

    def cell_texts(self, p, lab):
        """這株某一格(個體編號)的來源 · 母株文字:Drive .txt(這次同步讀到的)優先,再來是網站上填的"""
        pk, out = plant_key(p), []
        mt = self.mother_texts.get((pk, lab)) or {}
        row = (self.db_sources or {}).get((pk, lab)) or {}
        out += [mt.get('source') or row.get('drive_source') or '', row.get('source') or '',
                mt.get('mother') or row.get('drive_mother') or '', row.get('mother') or '']
        return [x for x in out if x]

    def set_acquired(self, p):
        """個體的入手日 = 來源 · 母株文字裡寫的日期;自己沒寫 → 同組子編號(#03-1)→ 植物層共用那格;都沒有就不設(網站用最早的照片)"""
        ivs = p.get('individuals', [])
        def date_of(lab): return next((d for d in (text_date(t) for t in self.cell_texts(p, lab)) if d), '')
        own = {iv.get('label') or '': date_of(iv.get('label') or '') for iv in ivs}
        shared = date_of('') if len(ivs) > 1 or any(iv.get('label') for iv in ivs) else ''
        for iv in ivs:
            lab = iv.get('label') or ''
            d = own.get(lab, '')
            if not d:
                m = re.match(r'^(#\d+)-(\d+)$', labkey(lab) or '')
                if m:
                    sib = sorted((int(re.match(r'^#\d+-(\d+)$', labkey(x.get('label')) or '#0-0').group(1)), own.get(x.get('label') or ''))
                                 for x in ivs if x is not iv and re.match(r'^%s-\d+$' % re.escape(m.group(1)), labkey(x.get('label')) or '') and own.get(x.get('label') or ''))
                    d = sib[0][1] if sib else ''
            d = d or shared
            if not d and self.db_sources is None: continue        # 資料庫沒讀到:網站上填的日期不知道,保留原本的
            if (iv.get('acquired') or '') != d:
                if d: iv['acquired'] = d
                else: iv.pop('acquired', None)
                self.meta = True

    def flag_no_date(self):
        """收件匣「來源 · 入手時間」(2026-12-14 起兩項合成一則):還沒有來源文字、或來源沒寫日期的個體(網站先用最早的照片日期);
        補上後下次同步自動消失。舊的 no_date / no_source 提醒不再產生,會自動標成已處理"""
        if self.db_sources is None: return                  # 資料庫沒讀到時不判斷(不知道網站上填了什麼)
        for p in self.d['plants']:
            if p['category'] == '日記' or not p.get('fid'): continue
            if p['category'] == REPTILE:
                if not p.get('wish') and not p.get('acquired'):
                    self.flag('src_date', p['fid'], '%s:還沒有來源 · 入手時間(在「來源 · 母株」寫店家與日期,例:店家 2026/12/07;或在「爬蟲」資料夾的 .txt 寫「入手:日期」)' % p['name'], plant=p['name'], pid=p.get('pid', ''), drive=p['fid'])
                continue
            ivs = p.get('individuals', [])
            def has_text(iv):                                # 自己、同組子編號、植物層共用那格,任何一格有來源 · 母株文字
                lab = iv.get('label') or ''
                if self.cell_texts(p, lab) or ((len(ivs) > 1 or lab) and self.cell_texts(p, '')): return True
                m = re.match(r'^(#\d+)-\d+$', labkey(lab) or '')
                return bool(m) and any(self.cell_texts(p, x.get('label') or '') for x in ivs
                                       if x is not iv and re.match(r'^%s-\d+$' % re.escape(m.group(1)), labkey(x.get('label')) or ''))
            nos = [iv.get('label') or '' for iv in ivs if not has_text(iv)]                       # 完全沒有來源文字
            nod = [iv.get('label') or '' for iv in ivs if has_text(iv) and not iv.get('acquired')]  # 有來源但沒寫日期
            if not nos and not nod: continue
            def labs_txt(ls): return '、'.join(sorted((l for l in ls if l), key=labsort))
            parts = []
            if nos: parts.append(('%s 還沒有來源 · 入手時間' % labs_txt(nos)) if any(nos) else '還沒有來源 · 入手時間')
            if nod: parts.append(('%s 的來源沒寫日期' % labs_txt(nod)) if any(nod) else '來源沒寫日期')
            self.flag('src_date', '%s:%s' % (p['fid'], ','.join(sorted(nos + nod))),
                      '%s:%s(在「來源 · 母株」寫跟誰買、在哪買、日期,例:賣家 2026/05/30)' % (p['name'], ';'.join(parts)),
                      plant=p['name'], pid=p.get('pid', ''), drive=p['fid'])

    def remove_gone_plants(self):
        """整個資料夾在 Drive 已經不見(刪除 / 丟到垃圾桶)、網站上這筆也沒有任何照片 → 移除並退役 ID。
        有照片的照舊只提醒(remove_deleted 的 missing),交給人決定。這次有資料夾讀不到、或根目錄沒讀到時不動。"""
        if self.denied: return
        reach = self.reachable()
        for p in list(self.d['plants']):
            if p['category'] == '日記' or not p.get('fid') or p['fid'] in reach: continue
            if p['category'] == REPTILE and REPTILE_ROOT not in self.tree: continue
            if p['category'] != REPTILE and DRIVE_ROOT not in self.tree: continue
            if any(iv['timeline'] or iv.get('mother') for iv in p.get('individuals', [])) or p.get('mother'): continue
            self.d['plants'].remove(p); self.by_fid.pop(p['fid'], None); self.n['removed'] += 1
            why = '%s:資料夾已不在 Drive 上(沒有照片),此號不再使用' % p['name']
            if p.get('pid') and not any(x.get('pid') == p['pid'] for x in self.d['plants']): self.ids.setdefault('retired', {})[p['pid']] = why
            for iv in p.get('individuals', []):
                if iv.get('id'): self.ids.setdefault('retired', {})[iv['id']] = why
            self.log.append('- 移除 %s %s(資料夾已不在 Drive 上,沒有照片)' % (p['name'], p.get('pid', '')))

    def remove_empty_ghosts(self):
        """沒有任何照片、Drive 上也已經沒有自己 #NN 夾的編號個體(例:空夾被改名或刪掉)→ 移除並退役。
        只看資料夾完整讀到的植物;有照片的個體不在這裡處理。"""
        for p in self.d['plants']:
            if p['category'] == '日記' or not self.readable(p): continue
            for iv in list(p.get('individuals', [])):
                if not iv.get('label') or iv['timeline'] or iv.get('mother'): continue
                if (p.get('fid'), labkey(iv.get('label'))) in self.folders: continue
                p['individuals'].remove(iv); self.n['removed'] += 1
                if iv.get('id'):
                    self.ids.setdefault('retired', {})[iv['id']] = '%s %s:空的個體資料夾已不在 Drive 上,此號不再使用' % (p['name'], iv['label'])
                self.log.append('- 個體 %s %s %s 沒有照片、資料夾也不在了,移除並退役' % (p['name'], iv['label'], iv.get('id', '')))

    # ---- 爬蟲世界(Drive「爬蟲」資料夾,和植物照片分開)
    def do_reptiles(self):
        if REPTILE_ROOT not in self.tree: return
        self.ids.setdefault('codes', {}).setdefault(REPTILE, 'RP')
        self.ids['codes'].setdefault('食蟲植物', 'CR')
        for f in [x for x in self.kids(REPTILE_ROOT) if x['mimeType'] == FOLDER]:
            title = re.sub(r'\s+', ' ', f['name']).strip()
            if '-' in title:                                   # 名字-品種 → 已經養的
                name, species = [x.strip() for x in title.split('-', 1)]
                wish = False
            else:                                              # 只有品種 → 目標(還沒擁有)
                name = species = title; wish = True
            if not name or not species:
                self.flag('naming', f['id'], '爬蟲資料夾「%s」看不懂:請用「名字-品種」(已擁有)或只寫品種(目標)' % title, folder=title); continue
            p = self.by_fid.get(f['id'])
            if p is None:
                uniq = self.free_name(name, REPTILE, species)
                if uniq is None:
                    self.flag('naming', f['id'], '爬蟲資料夾「%s」的名字「%s」已經有別的在用(植物或爬蟲),沒有建立' % (title, name), folder=title); continue
                name = uniq
                pid = self.new_pid(REPTILE, species)
                p = {'name': name, 'latin': species, 'category': REPTILE, 'date': '', 'note': '', 'cover': '',
                     'individuals': [], 'pid': pid, 'fid': f['id']}
                if wish: p['wish'] = True
                self.d['plants'].append(p); self.by_fid[f['id']] = p; self.n['plants'] += 1
                self.log.append('+ 爬蟲%s %s %s %s' % ('目標' if wish else '', name, pid, species))
            else:
                if p['name'] != name and not p['name'].startswith(name + '('):
                    if any(x is not p and x['name'] == name for x in self.d['plants']):
                        name = self.free_name(name, REPTILE, species, me=p) or name
                    if any(x is not p and x['name'] == name for x in self.d['plants']):
                        self.flag('rename', f['id'], '%s:資料夾改成「%s」,但「%s」已經有別的在用,網站沒有跟著改' % (p['name'], title, name),
                                  plant=p['name'], to=name, pid=p.get('pid', ''), drive=f['id'])
                    else:
                        self.renames.append((p['name'], name)); self.log.append('~ 改名 %s → %s(%s,ID 不變)' % (p['name'], name, p.get('pid', '')))
                        p['name'] = name; self.n['renamed'] += 1
                if (p.get('latin') or '') != species:
                    self.log.append('~ 品種 %s:%s → %s' % (p['name'], p.get('latin') or '(空白)', species)); p['latin'] = species; self.n['renamed'] += 1
                if bool(p.get('wish')) != wish:
                    if wish: p['wish'] = True
                    else: p.pop('wish', None); self.log.append('🎉 入手 %s(%s)' % (p['name'], species))
                    self.n['moved'] += 1
            items = self.kids(f['id'])
            iv = p['individuals'][0] if p['individuals'] else None
            imgs = [x for x in items if is_media(x)]
            if iv is None:
                iv = {'label': '', 'name': '', 'cover': '', 'timeline': [], 'id': self.new_individual_id(p['pid'])}
                p['individuals'].append(iv); self.n['individuals'] += 1
            self.add_timeline(p, iv, imgs)
            # .txt:入手日期、來源(私人)、體重 / 背甲長;照片說明裡寫的「120g 8.5cm」也算一筆(2026-12-15 起,取代檔名)
            info = {'acquired': '', 'source': '', 'measures': []}
            for t in [x for x in items if is_txt(x)]:
                one = parse_reptile_txt(self.read_text(t['id']))
                info['acquired'] = one['acquired'] or info['acquired']
                info['source'] = '\n'.join(x for x in (info['source'], one['source']) if x)
                info['measures'] += one['measures']
            cap = caption_measures(iv)
            info['measures'] += cap
            self.reptile_caps[p['fid']] = cap                   # 同步最後寫進這隻的 .txt(write_reptile_measures)
            if info['source']: self.mother_texts[(plant_key(p), '')] = {'source': info['source'], 'mother': ''}
            by = {}
            for m in info['measures']:
                if m.get('d'): by.setdefault(m['d'], {}).update({k: v for k, v in m.items() if k != 'd'})
            meas = [dict(v, d=k) for k, v in sorted(by.items())]
            if meas != (p.get('measures') or []):
                if meas: p['measures'] = meas
                else: p.pop('measures', None)
                self.n['notes'] += 1; self.log.append('~ 成長紀錄 %s:%d 筆' % (p['name'], len(meas)))
            # 入手日期:.txt 的「入手:」> 來源文字裡寫的日期(Drive .txt 的「來源:」或網站上填的來源 · 母株)
            acq = info['acquired'] or next((d for d in (text_date(t) for t in self.cell_texts(p, '')) if d), '')
            if not acq and self.db_sources is None: acq = p.get('acquired') or ''    # 資料庫沒讀到:網站上填的不知道,保留原本的
            info['acquired'] = acq
            if (info['acquired'] or '') != (p.get('acquired') or ''):
                if info['acquired']: p['acquired'] = info['acquired']
                else: p.pop('acquired', None)
                self.n['notes'] += 1
            for sub in [x for x in items if x['mimeType'] == FOLDER]:
                if self.kids(sub['id']):
                    self.flag('folder', sub['id'], '%s:爬蟲資料夾裡的子資料夾「%s」不會顯示,照片請直接放在「%s」裡' % (p['name'], sub['name'], title), plant=p['name'])

    def run(self):
        cats = {re.sub(r'[A-Za-z]+$', '', c['name']) for c in self.d.get('categories', [])}
        for f in [x for x in self.kids(DRIVE_ROOT) if x['mimeType'] == FOLDER]:
            title = f['name'].strip(); zh = title.split('-', 1)[0].strip()
            if title in IGNORE_ROOT or f['id'] in IGNORE_IDS: continue
            if zh == '日記': self.do_diary(f)
            elif title == '介質': self.do_media(f)
            elif zh in cats: self.do_category(zh, f)
            else: self.flag('folder', f['id'], '植物照片 根目錄有不認得的資料夾「%s」' % title)
        self.do_reptiles()
        self.apply_moves()
        self.redate()
        self.remove_deleted()
        self.remove_gone_plants()
        self.remove_empty_ghosts()
        self.flag_empty()
        # 2026-12-03 前存在 data.json 的來源 · 母株文字(公開)→ 拿掉;文字改由 push_mother_texts 寫進資料庫
        for p in self.d['plants']:
            for iv in p.get('individuals', []):
                if 'motherInfo' in iv:
                    del iv['motherInfo']; self.n['notes'] += 1
                    self.log.append('~ 來源·母株文字移出公開檔案 %s %s' % (p['name'], iv.get('label') or ''))
        # 排序 / 封面 / 入手日
        for p in self.d['plants']:
            if p.get('category') != '日記':   # 個體依編號排:#01、#02、#03、#03-1、#03-2…;沒編號的放最後
                srt = sorted(p.get('individuals', []), key=iv_order)
                if srt != p.get('individuals', []):
                    p['individuals'] = srt; self.reordered = True
            for iv in p.get('individuals', []):
                iv['timeline'].sort(key=lambda t: t.get('date', ''))
                # 個體封面不再自動填:空白 = 預設,網站顯示這個個體最新的照片(自己選過的才存在 cover)
            if not p.get('coverLocked'):              # 植物封面預設 = 最新的照片(在後台「還原預設」也是回到這個)
                tl = [t for iv in p.get('individuals', []) for t in iv['timeline'] if t.get('photo') and not t.get('video')]   # 影片不當封面
                newest = max(tl, key=lambda t: t.get('date', '')) ['photo'] if tl else ''
                if not newest and not p.get('cover'):
                    newest = next((m for iv in p.get('individuals', []) for m in (iv.get('mother') or [])), '')
                if newest and p.get('cover') != newest: p['cover'] = newest; self.meta = True
            if p.get('category') not in ('日記', REPTILE): self.set_acquired(p)
            if p.get('category') == REPTILE:                 # 爬蟲:入手日期 = .txt 寫的;沒寫就用最早的照片;目標(還沒擁有)沒有入手日
                ds = [t['date'] for iv in p.get('individuals', []) for t in iv['timeline'] if t.get('date')]
                want = '' if p.get('wish') else (p.get('acquired') or (min(ds) if ds else ''))
                if p.get('date') != want: p['date'] = want
            elif p.get('category') != '日記':              # 植物入手日 = 各個體(來源 · 母株寫的日期,沒寫就用最早的照片)裡最早的
                eff = [iv.get('acquired') or min([t['date'] for t in iv['timeline'] if t.get('date')] or ['']) for iv in p.get('individuals', [])]
                eff = [x for x in eff if x]
                if eff and p.get('date') != min(eff): p['date'] = min(eff); self.meta = True
            elif not p.get('date'):
                ds = [t['date'] for iv in p.get('individuals', []) for t in iv['timeline'] if t.get('date')]
                p['date'] = min(ds) if ds else ''
        self.flag_no_date()
        self.flag_no_time()
        self.validate()
        return self

    def validate(self):
        ids = [iv['id'] for p in self.d['plants'] for iv in p.get('individuals', []) if iv.get('id')]
        assert len(ids) == len(set(ids)), '個體 ID 重複'
        assert not (set(ids) & set(self.ids.get('retired', {}))), '用到了退役號'
        ph = [t['photo'] for p in self.d['plants'] for iv in p.get('individuals', []) for t in iv['timeline']]
        assert len(ph) == len(set(ph)), '時間軸照片重複'
        fids = [p['fid'] for p in self.d['plants'] if p.get('fid')]
        assert len(fids) == len(set(fids)), 'fid 重複'
        json.loads(json.dumps(self.d, ensure_ascii=False))

    def redate(self):
        """已經在網站上的照片 / 影片:日期以拍攝時間(EXIF)為準,沒有就看檔名日期;和網站上不同 → 時間軸日期跟著改(日記用日期夾,不在此列)"""
        todo = []
        for ph, (p, iv, kind, f) in list(self.seen.items()):
            if kind != 'timeline' or p is None or iv is None or p.get('category') == '日記': continue
            nd = exif_date(f) or name_date(f.get('name') or '')
            if not nd: continue
            for t in iv['timeline']:
                if t.get('photo') == ph and t.get('date') != nd: todo.append((p, iv, t, nd, f))
        if len(todo) > 80 and not FORCE:      # 一次要改太多張(可能是誤操作)→ 這次先不改,收件匣提醒
            self.flag('redate', 'many', '有 %d 張照片的拍攝時間 / 檔名日期和網站上的日期不同,數量太多先不自動改;確認無誤請用 --force 同步' % len(todo))
            return
        for p, iv, t, nd, f in todo:
            self.log.append('~ 改日期 %s %s %s → %s(%s)' % (p['name'], iv.get('label') or '', t.get('date') or '?', nd, f.get('name')))
            t['date'] = nd; self.n['redated'] += 1
    def flag_no_time(self):
        """收件匣「沒有拍攝時間」:時間軸的照片 / 影片沒有拍攝時間(EXIF),檔名也沒有日期 → 網站暫用上傳日期。
        把檔名改成日期(例 2026.11.02.jpg)後,下次同步自動消失"""
        for ph, (p, iv, kind, f) in list(self.seen.items()):
            if kind != 'timeline' or p is None or iv is None or p.get('category') == '日記': continue
            if exif_date(f) or name_date(f.get('name') or ''): continue
            lab = ' ' + iv['label'] if iv.get('label') else ''
            self.flag('no_time', ph, '%s%s:「%s」沒有拍攝時間,檔名也沒有日期(網站暫用上傳日期 %s)→ 把檔名改成拍攝日期,例 2026.11.02.jpg'
                      % (p['name'], lab, f.get('name') or '', photo_date(f)), plant=p['name'], pid=p.get('pid', ''), photo=ph,
                      drive=(f.get('parents') or [''])[0])

    def changed(self): return sum(self.n.values()) > 0 or getattr(self, 'reordered', False) or self.meta
    def summary(self):
        zh = {'photos': '時間軸照片', 'mother': '母株照', 'diary': '日記照片', 'individuals': '新個體', 'plants': '新植物',
              'notes': '文字更新', 'media': '介質照片', 'moved': '搬移/改分類', 'removed': '移除個體', 'deleted': '刪除照片', 'renamed': '改名', 'redated': '照片改日期'}
        s = '、'.join('%s %d' % (zh[k], v) for k, v in self.n.items() if v) or '沒有變動'
        return s + ';待確認 %d 項' % len(self.inbox)


# ---------------------------------------------------------------- Supabase 紀錄(選用)
def same_latin(folder_lat, data_lat):
    """資料夾學名和網站學名算不算一樣:忽略引號樣式、空白、大小寫;網站學名以資料夾學名開頭(網站寫得更完整)也算一樣"""
    def norm(x): return re.sub(r'\s+', ' ', re.sub(r"[‘’'`\"]", "'", x or '')).strip().lower()
    a, b = norm(folder_lat), norm(data_lat)
    return bool(a) and (a == b or b.startswith(a))


def rename_note_keys(src, renames):
    """plant-notes.js 一行一株:  "植物名": "介紹",  → 把舊名的 key 換成新名(新名已經有介紹就不動)"""
    for old, new in renames:
        if not old or not new: continue
        ko, kn = json.dumps(old, ensure_ascii=False), json.dumps(new, ensure_ascii=False)
        if re.search(r'^  ' + re.escape(kn) + r': ', src, re.M): continue
        src = re.sub(r'^  ' + re.escape(ko) + r': ', lambda m: '  ' + kn + ': ', src, count=1, flags=re.M)
    return src


def push_mother_texts(sync):
    """Drive 母株夾 .txt 的文字 → swf.sources 的 drive_source / drive_mother(只有管理者讀得到)。
    有變才寫;.txt 被刪掉(而且這株資料夾完整讀到)→ 清空。資料庫還沒執行 swf_008 就略過。"""
    url, key = os.environ.get('SUPABASE_URL'), os.environ.get('SUPABASE_SERVICE_KEY')
    if not url or not key or DRY: return
    import requests
    H = {'apikey': key, 'Authorization': 'Bearer ' + key, 'Content-Type': 'application/json',
         'Content-Profile': 'swf', 'Accept-Profile': 'swf'}
    base = url.rstrip('/') + '/rest/v1/'
    try:
        r = requests.get(base + 'sources?select=plant_key,label,drive_source,drive_mother&limit=10000', headers=H, timeout=60)
        if r.status_code != 200:
            print('(資料庫還沒有 drive_source 欄位,來源·母株文字這次沒有寫入;請執行 swf_008_private_sources.sql)'); return
        have = {(x['plant_key'], x['label']): x for x in r.json()}
        readable = {plant_key(p) for p in sync.d['plants'] if sync.readable(p)}
        n_set = n_clear = n_fail = 0
        for (pk, lab), info in sync.mother_texts.items():
            old = have.get((pk, lab)) or {}
            if (old.get('drive_source') or '') == info['source'] and (old.get('drive_mother') or '') == info['mother']: continue
            w = requests.post(base + 'sources?on_conflict=plant_key,label', timeout=60,
                              headers=dict(H, Prefer='resolution=merge-duplicates,return=minimal'),
                              data=json.dumps([{'plant_key': pk, 'label': lab, 'drive_source': info['source'], 'drive_mother': info['mother']}],
                                              ensure_ascii=False).encode('utf-8'))
            if w.status_code < 300: n_set += 1
            else: n_fail += 1                      # 例:新植物還沒匯入資料庫(下次同步會補上)
        for (pk, lab), old in have.items():
            if (pk, lab) in sync.mother_texts or pk not in readable: continue
            if not ((old.get('drive_source') or '') or (old.get('drive_mother') or '')): continue
            q = 'plant_key=eq.%s&label=eq.%s' % (requests.utils.quote(pk, safe=''), requests.utils.quote(lab, safe=''))
            w = requests.patch(base + 'sources?' + q, headers=dict(H, Prefer='return=minimal'), timeout=60,
                               data=json.dumps({'drive_source': '', 'drive_mother': ''}).encode('utf-8'))
            if w.status_code < 300: n_clear += 1
        if n_set or n_clear or n_fail:
            print('來源·母株文字(只有管理者看得到):更新 %d 筆、清除 %d 筆%s' % (n_set, n_clear, (',%d 筆稍後再試' % n_fail) if n_fail else ''))
    except Exception as e:
        print('(寫入來源·母株文字失敗,不影響同步:%s)' % e)


def fetch_sources():
    """讀資料庫的來源 · 母株文字(算入手日期用;只在同步程式裡用,不寫進公開檔案)。讀不到回 None"""
    url, key = os.environ.get('SUPABASE_URL'), os.environ.get('SUPABASE_SERVICE_KEY')
    if not url or not key: return None
    try:
        import requests
        H = {'apikey': key, 'Authorization': 'Bearer ' + key, 'Accept-Profile': 'swf'}
        r = requests.get(url.rstrip('/') + '/rest/v1/sources?select=*&limit=10000', headers=H, timeout=60)
        if r.status_code != 200: return None
        return {(x['plant_key'], x.get('label') or ''): x for x in r.json()}
    except Exception as e:
        print('(讀資料庫的來源文字失敗,入手日期這次只看 Drive .txt:%s)' % e); return None


# ---- 日記:2026-12-09 起只存在資料庫(私人 / 公開由網站上的開關決定),不寫進公開的 data.json ----
DIARY_KEY, DIARY_IID = 'diary', 'DIARY-000'


def diary_from_rows(plant, folder, indiv, photos):
    """資料庫的日記列 → data.json 形狀的日記植物(同步程式在記憶體裡照舊處理)"""
    tl = []
    for x in sorted(photos, key=lambda x: (x.get('sort') or 0, x.get('drive_id') or '')):
        if x.get('kind') == 'mother': continue
        t = {'date': x.get('date') or '', 'tag': x.get('tag') or '', 'note': x.get('note') or '', 'photo': x['drive_id']}
        if x.get('is_video'): t['video'] = True
        if x.get('web_edited'): t['_we'] = True            # 網站上改過的日記文字(寫回 Drive 成功後清掉)
        tl.append(t)
    dp = {'name': plant.get('name') or '日記', 'latin': '', 'category': '日記', 'date': plant.get('date') or '',
          'note': plant.get('note') or '', 'cover': plant.get('cover') or ''}
    if plant.get('cover_locked'): dp['coverLocked'] = True
    if folder: dp['fid'] = folder
    dp['individuals'] = [{'label': (indiv or {}).get('label') or '', 'cover': (indiv or {}).get('cover') or '', 'timeline': tl}]
    return dp


def diary_rows(dp):
    """日記植物 → 資料庫列(plants / plant_folders / individuals / photos)"""
    iv = (dp.get('individuals') or [{}])[0]
    rows = {'plants': [{'key': DIARY_KEY, 'pid': '', 'name': dp.get('name') or '日記', 'latin': '', 'category': '日記',
                        'date': dp.get('date') or '', 'note': dp.get('note') or '', 'cover': dp.get('cover') or '',
                        'cover_locked': bool(dp.get('coverLocked')), 'is_public': True, 'sort': 9999}],
            'plant_folders': [{'plant_key': DIARY_KEY, 'fid': dp['fid']}] if dp.get('fid') else [],
            'individuals': [{'id': DIARY_IID, 'plant_key': DIARY_KEY, 'label': iv.get('label') or '', 'name': '',
                             'cover': iv.get('cover') or '', 'mother_info': None, 'is_public': True, 'sort': 0}],
            'photos': []}
    seen = set()
    for k, t in enumerate(iv.get('timeline') or []):
        if not t.get('photo') or t['photo'] in seen: continue
        seen.add(t['photo'])
        rows['photos'].append({'drive_id': t['photo'], 'individual_id': DIARY_IID, 'kind': 'timeline', 'date': t.get('date') or '',
                               'tag': t.get('tag') or '', 'note': t.get('note') or '', 'sort': k, 'trashed': False,
                               'is_video': bool(t.get('video')), 'web_edited': bool(t.get('_we'))})
    return rows


def split_diary(data):
    """把日記從 data(會寫進公開 data.json 的內容)拿出來;回傳日記植物(沒有就 None)"""
    ds = [p for p in data['plants'] if p.get('category') == '日記']
    data['plants'] = [p for p in data['plants'] if p.get('category') != '日記']
    return ds[0] if ds else None


def private_mothers(d):
    """沒打開「母株照片公開」(motherPublic)的母株照片 ID:個體自己的 mother 看個體的開關,植物層共用母株看植物的開關"""
    out = set()
    for p in d.get('plants', []):
        if not p.get('motherPublic'): out.update(p.get('mother') or [])
        for iv in p.get('individuals') or []:
            if not iv.get('motherPublic'): out.update(iv.get('mother') or [])
    pub = set()
    for p in d.get('plants', []):                     # 同一張照片若也被某個公開的個體 / 時間軸用到,就保留公開
        if p.get('motherPublic'): pub.update(p.get('mother') or [])
        for iv in p.get('individuals') or []:
            if iv.get('motherPublic'): pub.update(iv.get('mother') or [])
            pub.update(t.get('photo') for t in iv.get('timeline') or [])
    return out - pub


def fetch_diary():
    """從資料庫讀日記(服務金鑰,私人也讀得到)。讀不到回 None(這次就不處理日記,不會遺失)"""
    url, key = os.environ.get('SUPABASE_URL'), os.environ.get('SUPABASE_SERVICE_KEY')
    if not url or not key: return None
    try:
        import requests
        H = {'apikey': key, 'Authorization': 'Bearer ' + key, 'Accept-Profile': 'swf'}
        b = url.rstrip('/') + '/rest/v1/'
        pl = requests.get(b + 'plants?select=*&key=eq.' + DIARY_KEY, headers=H, timeout=60)
        if pl.status_code != 200 or not pl.json(): return None
        fo = requests.get(b + 'plant_folders?select=fid&plant_key=eq.' + DIARY_KEY, headers=H, timeout=60)
        iv = requests.get(b + 'individuals?select=*&id=eq.' + DIARY_IID, headers=H, timeout=60)
        ph = requests.get(b + 'photos?select=*&individual_id=eq.%s&limit=10000' % DIARY_IID, headers=H, timeout=60)
        if ph.status_code != 200: return None
        fid = (fo.json() or [{}])[0].get('fid') if fo.status_code == 200 and fo.json() else ''
        return diary_from_rows(pl.json()[0], fid, (iv.json() or [None])[0] if iv.status_code == 200 else None, ph.json())
    except Exception as e:
        print('(讀資料庫的日記失敗,這次不處理日記:%s)' % e); return None


def push_diary(dp):
    """日記寫進資料庫(upsert),並刪掉資料庫裡 Drive 已經沒有的日記照片。回傳是否成功"""
    url, key = os.environ.get('SUPABASE_URL'), os.environ.get('SUPABASE_SERVICE_KEY')
    if not url or not key or DRY or not dp: return False
    try:
        import requests
        H = {'apikey': key, 'Authorization': 'Bearer ' + key, 'Content-Type': 'application/json',
             'Content-Profile': 'swf', 'Accept-Profile': 'swf', 'Prefer': 'resolution=merge-duplicates,return=minimal'}
        b = url.rstrip('/') + '/rest/v1/'
        rows = diary_rows(dp)
        for t in ('plants', 'plant_folders', 'individuals', 'photos'):
            for i in range(0, len(rows[t]), 500):
                r = requests.post(b + t, headers=H, timeout=60, data=json.dumps(rows[t][i:i + 500], ensure_ascii=False).encode('utf-8'))
                if r.status_code >= 300:
                    print('(日記寫入資料庫失敗 %s:%s %s)' % (t, r.status_code, r.text[:300])); return False
        have = requests.get(b + 'photos?select=drive_id&individual_id=eq.%s&limit=10000' % DIARY_IID, headers=H, timeout=60)
        keep = {x['drive_id'] for x in rows['photos']}
        gone = [x['drive_id'] for x in (have.json() if have.status_code == 200 else []) if x['drive_id'] not in keep]
        if len(gone) > 60 and not FORCE:
            print('(日記要刪 %d 張照片,太多先不刪;確認無誤請用 --force)' % len(gone)); gone = []
        for g in gone:
            requests.delete(b + 'photos?drive_id=eq.' + requests.utils.quote(g, safe=''), headers=H, timeout=60)
        print('日記:已寫入資料庫(%d 張%s)' % (len(rows['photos']), ',刪除 %d 張' % len(gone) if gone else ''))
        return True
    except Exception as e:
        print('(日記寫入資料庫失敗:%s)' % e); return False


# ---- 網站上改的東西寫回 Drive(2026-12-14):來源 · 母株、照片說明、日記文字 ----
# 服務帳號不能在你的雲端硬碟「新建」檔案(Google 的限制),只能改既有的檔案與資料夾:
#   * 來源 · 母株:有 .txt(母株夾 / 爬蟲夾)→ 改寫那份 .txt;沒有 → 寫進資料夾的「說明」(母株夾,沒有母株夾就寫個體 / 植物資料夾)
#   * 照片說明:寫進那張照片的「說明」;你在 Drive 改照片說明,下次同步也會帶回網站
#   * 日記文字:有 .txt → 改寫;沒有 → 寫進日期資料夾的「說明」
MOTHER_MARK = re.compile(r'^\s*(來源|母株)\s*[:：]', re.M)


def wb_hash(t): return hashlib.sha1((t or '').encode('utf-8')).hexdigest()[:16]


def compose_mother(src, mot):
    return '來源:%s\n母株:%s' % ((src or '').strip(), (mot or '').strip())


def merge_desc(old, block):
    """資料夾說明:原本就是同步寫的(有「來源:」「母株:」)或空的 → 整段換掉;原本是你寫的其他文字 → 保留,接在後面"""
    old = (old or '').replace('\r\n', '\n').strip()
    if not old or MOTHER_MARK.search(old):
        keep = old[:MOTHER_MARK.search(old).start()].rstrip() if old and MOTHER_MARK.search(old) else ''
        return (keep + '\n\n' if keep else '') + block
    return old + '\n\n' + block


def reptile_txt_with_source(txt, src):
    """爬蟲 .txt:把「來源:」那幾行換成新的(其他行 = 入手日、體重紀錄不動);原本沒有就加在最後"""
    src = ' / '.join(x.strip() for x in (src or '').split('\n') if x.strip())
    lines = (txt or '').replace('\r\n', '\n').split('\n')
    out, done = [], False
    for ln in lines:
        if re.match(r'^\s*(?:來源|購買|賣家)\s*[:：]', ln):
            if not done and src: out.append('來源:' + src)
            done = True; continue
        out.append(ln)
    while out and not out[-1].strip(): out.pop()
    if not done and src: out.append('來源:' + src)
    return '\n'.join(out)


def mother_targets(p, tree, meta):
    """這株每一格(個體編號)的來源 · 母株文字放在 Drive 的哪裡 -> {label: ('txt'|'desc', 檔案或資料夾 ID, 目前的說明)}"""
    out = {}
    if p.get('category') == REPTILE:
        items = tree.get(p.get('fid'), [])
        txts = [x['id'] for x in items if is_txt(x)]
        out[''] = ('txts', txts, '') if txts else ('desc', p['fid'], (meta.get(p['fid']) or {}).get('description') or '')
        return out
    cells = [('', p.get('fid'))] + [(iv.get('label') or '', iv.get('folder')) for iv in p.get('individuals', []) if iv.get('label') and iv.get('folder')]
    for lab, fid in cells:
        if not fid: continue
        mf = next((x for x in tree.get(fid, []) if x['mimeType'] == FOLDER and x['name'].strip() == '母株'), None)
        if mf:
            txts = [x for x in tree.get(mf['id'], []) if is_txt(x)]
            out[lab] = ('txt', txts[0]['id'], '') if txts else ('desc', mf['id'], mf.get('description') or '')
        else:
            out[lab] = ('desc', fid, (meta.get(fid) or {}).get('description') or '')
    return out


def desc_mother_texts(data, tree):
    """資料夾「說明」裡的來源 · 母株文字(同步寫回的,或你自己在 Drive 寫的)-> {(plant key, label): {'source','mother'}}。
    .txt 一律優先(.txt 的文字在同步過程中讀,會蓋過這裡)"""
    meta = {f['id']: f for v in tree.values() for f in v}
    out = {}
    for p in data.get('plants', []):
        if p.get('category') == '日記' or not p.get('fid'): continue
        for lab, (kind, fid, desc) in mother_targets(p, tree, meta).items():
            if kind == 'desc' and MOTHER_MARK.search(desc or ''):
                one = parse_mother_txt(desc[MOTHER_MARK.search(desc).start():].replace('\r\n', '\n'))
                if p.get('category') == REPTILE: one = {'source': one['source'], 'mother': ''}
                if one['source'] or one['mother']: out[(plant_key(p), lab)] = one
    return out


def writeback_sources(sync, drive, tree):
    """網站上填 / 改的來源 · 母株文字 → 寫回 Drive;成功後資料庫的 web_edited 清掉、drive_source / drive_mother 跟著更新"""
    url, key = os.environ.get('SUPABASE_URL'), os.environ.get('SUPABASE_SERVICE_KEY')
    if not url or not key or DRY or not drive.creds: return
    import requests
    H = {'apikey': key, 'Authorization': 'Bearer ' + key, 'Content-Type': 'application/json',
         'Content-Profile': 'swf', 'Accept-Profile': 'swf', 'Prefer': 'return=minimal'}
    base = url.rstrip('/') + '/rest/v1/sources'
    r = requests.get(base + '?select=*&limit=10000', headers=H, timeout=60)
    if r.status_code != 200: print('(讀來源 · 母株文字失敗,這次不寫回 Drive)'); return
    meta = {f['id']: f for v in tree.values() for f in v}
    plants = {plant_key(p): p for p in sync.d['plants'] if p.get('category') != '日記' and p.get('fid')}
    n, fail = 0, 0
    for row in r.json():
        pk, lab = row['plant_key'], row.get('label') or ''
        p = plants.get(pk)
        if not p: continue
        web = ((row.get('source') or '').strip(), (row.get('mother') or '').strip())
        mt = sync.mother_texts.get((pk, lab))
        drv = ((mt or {}).get('source') or '', (mt or {}).get('mother') or '') if mt else ((row.get('drive_source') or '').strip(), (row.get('drive_mother') or '').strip())
        if row.get('web_edited'): final = web
        elif not any(drv) and any(web): final = web          # 只填在網站上、Drive 還沒有的 → 補寫進 Drive
        else: continue
        if p.get('category') == REPTILE: final = (final[0], '')
        tg = mother_targets(p, tree, meta).get(lab)
        if not tg: continue
        try:
            if final != drv:
                kind, fid, desc = tg
                if kind == 'txts':                      # 爬蟲:改有「來源:」那份 .txt(都沒有就改第一份),其他行不動
                    texts = [(i, drive.read_text(i)) for i in fid]
                    i, old = next((x for x in texts if re.search(r'^\s*(?:來源|購買|賣家)\s*[:：]', x[1], re.M)), texts[0])
                    drive.write_text(i, reptile_txt_with_source(old, final[0]))
                elif kind == 'txt':
                    drive.write_text(fid, compose_mother(*final))
                else:
                    block = '來源:' + final[0] if p.get('category') == REPTILE else compose_mother(*final)
                    drive.set_meta(fid, description=merge_desc(desc, block) if any(final) else
                                   (desc[:MOTHER_MARK.search(desc).start()].rstrip() if MOTHER_MARK.search(desc or '') else desc))
                n += 1
                sync.log.append('→ Drive 來源 · 母株 %s %s' % (p['name'], lab))
            sync.mother_texts[(pk, lab)] = {'source': final[0], 'mother': final[1]}
            if row.get('web_edited'):
                q = 'plant_key=eq.%s&label=eq.%s' % (requests.utils.quote(pk, safe=''), requests.utils.quote(lab, safe=''))
                requests.patch(base + '?' + q, headers=H, timeout=60, data=json.dumps({'web_edited': False}).encode('utf-8'))
        except Exception as e:
            fail += 1; print('(來源 · 母株 %s %s 寫回 Drive 失敗,下次再試:%s)' % (p['name'], lab, str(e)[:160]))
    if n or fail: print('來源 · 母株文字寫回 Drive:%d 筆%s' % (n, ',失敗 %d 筆' % fail if fail else ''))


def writeback_notes(sync, drive, tree, limit=800):
    """照片說明 ↔ 照片在 Drive 的「說明」(三方比對:appProperties 記著上次同步寫的內容)
       * 網站改了 → 寫進 Drive;Drive 改了(網站沒改)→ 帶回網站;兩邊都改了 → 以網站為準"""
    if DRY or not drive.creds: return
    meta = {f['id']: f for v in tree.values() for f in v if is_media(f)}
    wrote = took = fail = 0
    for p in sync.d['plants']:
        if p.get('category') == '日記': continue          # 日記的文字是一整天的,另外處理
        for iv in p.get('individuals', []):
            for t in iv.get('timeline', []):
                f = meta.get(t.get('photo'))
                if not f: continue
                N = (t.get('note') or '').replace('\r\n', '\n').strip()
                D = (f.get('description') or '').replace('\r\n', '\n').strip()
                H = (f.get('appProperties') or {}).get('swfNote')
                if N == D: continue
                d_ours, n_same = H is not None and H == wb_hash(D), H is not None and H == wb_hash(N)
                try:
                    if D and not d_ours and (not N or n_same):      # 你在 Drive 寫 / 改了照片說明 → 帶回網站
                        t['note'] = D; took += 1
                        drive.set_meta(f['id'], props={'swfNote': wb_hash(D)})
                        sync.log.append('← Drive 照片說明 %s %s' % (p['name'], iv.get('label') or ''))
                    else:
                        if wrote >= limit: continue
                        drive.set_meta(f['id'], description=N, props={'swfNote': wb_hash(N)}); wrote += 1
                except Exception as e:
                    fail += 1; print('(照片 %s 說明寫回 Drive 失敗:%s)' % (f['id'], str(e)[:160]))
    if wrote or took or fail:
        print('照片說明:寫進 Drive %d 張、從 Drive 帶回 %d 張%s' % (wrote, took, ',失敗 %d 張' % fail if fail else ''))
    sync.n['notes'] += took


def rename_media(sync, drive, tree, limit=3000):
    """「植物照片」「爬蟲」底下所有照片 / 影片的檔名統一成 unified_name(2026.11.02_20.34.11.jpg);同資料夾撞名加 (2)。
    已經是這個格式(或後面多了 (2) 之類)的不動。略過的資料夾(素材、網站圖片…)不會被讀到,所以不會改"""
    if DRY or not drive.creds: return
    names = {pid: {x['name'] for x in items} for pid, items in tree.items()}
    done = fail = 0
    for items in list(tree.values()):
        for f in items:
            if not is_media(f): continue
            new = unified_name(f)
            if not new: continue
            stem, dot, ext = new.rpartition('.')
            if not dot: stem, ext = new, ''
            if re.fullmatch(re.escape(stem) + r'( \(\d+\))?' + (re.escape('.' + ext) if ext else ''), f.get('name') or ''): continue
            sib = names.setdefault((f.get('parents') or [''])[0], set())
            cand, k = new, 2
            while cand in sib:
                cand = '%s (%d)%s' % (stem, k, '.' + ext if ext else ''); k += 1
            if done >= limit: break
            try:
                drive.set_meta(f['id'], name=cand); sib.discard(f.get('name')); sib.add(cand); done += 1
                sync.log.append('✎ Drive 改檔名 %s → %s' % (f.get('name'), cand)); f['name'] = cand
            except Exception as e:
                fail += 1; print('(檔案 %s 改檔名失敗:%s)' % (f.get('name'), str(e)[:160]))
    if done or fail: print('照片 / 影片檔名統一:%d 個%s' % (done, ',失敗 %d 個' % fail if fail else ''))


def write_reptile_measures(sync, drive, tree):
    """爬蟲:照片說明裡的體重 / 背甲長 → 寫進那隻資料夾裡的 .txt(優先改有成長紀錄或「入手:」的那份)"""
    if DRY or not drive.creds: return
    n = 0
    for fid, caps in sync.reptile_caps.items():
        if not caps: continue
        txts = [x['id'] for x in tree.get(fid, []) if is_txt(x)]
        if not txts: continue
        try:
            texts = [(i, drive.read_text(i)) for i in txts]
            i, old = next((x for x in texts if re.search(r'^\s*(?:入手|' + DATE_ANY + ')', x[1], re.M)), texts[0])
            new = merge_measure_lines(old, caps)
            if new is not None: drive.write_text(i, new); n += 1
        except Exception as e:
            print('(爬蟲成長紀錄寫回 .txt 失敗:%s)' % str(e)[:160])
    if n: print('爬蟲成長紀錄(照片說明)寫進 .txt:%d 隻' % n)


def writeback_diary(sync, drive):
    """日記文字寫回 Drive(.txt 或日期資料夾的說明);成功的日期清掉「網站改過」的標記"""
    if DRY or not drive.creds: return
    dp = next((p for p in sync.d['plants'] if p.get('category') == '日記'), None)
    if not dp: return
    ok, fail = set(sync.diary_ok), 0
    for (kind, fid), text, date in sync.diary_writes:
        try:
            if kind == 'txt': drive.write_text(fid, text)
            else: drive.set_meta(fid, description=text)
            ok.add(date); sync.log.append('→ Drive 日記文字 %s' % date)
        except Exception as e:
            fail += 1; print('(日記 %s 寫回 Drive 失敗,下次再試:%s)' % (date, str(e)[:160]))
    for t in dp['individuals'][0]['timeline']:
        if t.get('_we') and t['date'] in ok: t.pop('_we', None)
    if sync.diary_writes: print('日記文字寫回 Drive:%d 天%s' % (len(sync.diary_writes) - fail, ',失敗 %d 天' % fail if fail else ''))


def greenhouse_rows(items, read_text=None):
    """設計圖資料夾的檔案 -> swf.greenhouse_files 的列(資料夾本身不列;.txt 連內容,最多 20000 字)"""
    rows = []
    for path, f in items:
        if f['mimeType'] == FOLDER: continue
        body = None
        is_html = f.get('mimeType') == 'text/html' or re.search(r'\.html?$', f['name'], re.I)
        if read_text and (is_txt(f) or (is_html and int(f.get('size') or 0) < 3e6)):   # .txt 內容直接顯示;.html 在後台用檢視器打開
            try: body = read_text(f['id'])[:20000 if not is_html else 3000000]
            except Exception as e: body = '(讀不到內容:%s)' % str(e)[:100]
        rows.append({'drive_id': f['id'], 'name': f['name'], 'mime': f.get('mimeType'), 'section': path.split('/')[0] if path else '',
                     'path': path, 'size': int(f['size']) if f.get('size') else None, 'modified': f.get('modifiedTime'), 'body': body})
    return rows


BACKUP_TABLES = [            # 和 tools/backup_private.ps1 相同:只存在資料庫的私人資料
    ('sources', 'select=*'), ('articles', 'select=*&admin_only=eq.true'), ('article_cats', 'select=*&admin_only=eq.true'),
    ('comments', 'select=*'), ('inquiries', 'select=*'), ('auctions', 'select=*'), ('bids', 'select=*'), ('favorites', 'select=*'),
    ('views', 'select=*'), ('photos', 'select=*&individual_id=eq.DIARY-000'), ('settings', 'select=*')]
WEEK_ZH = '一二三四五六日'


def backup_private(drive):
    """每次同步(手動或自動)開始前,把資料庫的私人資料存一份到雲端硬碟「SWF私人備份/同步備份」。
    服務帳號不能新建檔案 → 7 個檔案輪流覆寫(依星期幾);舊版本 Drive 會保留(檔案資訊 → 版本,約 30 天)。
    只在 log 印筆數,內容不印。失敗不影響同步"""
    url, key = os.environ.get('SUPABASE_URL'), os.environ.get('SUPABASE_SERVICE_KEY')
    if not url or not key or DRY or not drive.creds: return
    try:
        import requests
        H = {'apikey': key, 'Authorization': 'Bearer ' + key, 'Accept-Profile': 'swf'}
        b = url.rstrip('/') + '/rest/v1/'
        now = datetime.now(TPE)
        out = {'backup_at': now.strftime('%Y-%m-%d %H:%M:%S'), 'by': 'sync_swf.py(%s)' % ('手動' if os.environ.get('GITHUB_EVENT_NAME') == 'workflow_dispatch' else '自動'),
               'tables': {}}
        counts = []
        for t, q in BACKUP_TABLES:
            rows, off = [], 0
            while True:
                r = requests.get(b + '%s?%s&limit=1000&offset=%d' % (t, q, off), headers=H, timeout=60)
                if r.status_code != 200: rows = None; break
                page = r.json(); rows += page
                if len(page) < 1000: break
                off += 1000
            if rows is None: counts.append('%s 讀取失敗' % t); continue
            out['tables'][t] = rows; counts.append('%s %d' % (t, len(rows)))
        if not out['tables']: print('(私人備份:資料庫全部讀不到,這次沒有寫)'); return
        slot = '同步備份-%d-週%s' % (now.isoweekday(), WEEK_ZH[now.isoweekday() - 1])
        files = [f for f in drive._list_one(BACKUP_ROOT) if f['name'].startswith(slot)]
        if not files: print('(私人備份:「同步備份」資料夾裡找不到 %s.json,這次沒有寫)' % slot); return
        drive.write_raw(files[0]['id'], json.dumps(out, ensure_ascii=False, indent=1).encode('utf-8'), 'application/json; charset=utf-8')
        print('私人備份:已寫入 SWF私人備份/同步備份/%s(%s)' % (files[0]['name'], '、'.join(counts)))
    except Exception as e:
        print('(私人備份失敗,不影響同步:%s)' % str(e)[:200])


def kb_markdown(cats, arts):
    """知識庫全部文章 → 好讀的 Markdown(依分類;🔒 = 私人,(已刪除) = 網站上隱藏)。不含時間戳,內容沒變就一模一樣"""
    order = [c['name'] for c in sorted(cats, key=lambda c: (c.get('sort') or 0, c['name']))]
    for a in arts:
        if a.get('cat') not in order: order.append(a.get('cat'))
    lock = {c['name'] for c in cats if c.get('admin_only')}
    out = ['# StagwithyouFerns 知識庫文章備份', '',
           '每次同步時從網站的資料庫產生(含 🔒 私人文章);同一個檔案覆寫,舊版本在 Drive「檔案資訊 → 版本」。', '',
           '共 %d 篇(私人 %d 篇)' % (len(arts), sum(1 for a in arts if a.get('admin_only'))), '']
    for c in order:
        xs = sorted([a for a in arts if a.get('cat') == c], key=lambda a: (a.get('sort') or 0, a['id']))
        if not xs: continue
        out += ['', '---', '', '## %s%s' % ('🔒 ' if c in lock else '', c), '']
        for a in xs:
            tag = ('🔒 ' if a.get('admin_only') else '') + ('(已刪除)' if a.get('is_public') is False and not a.get('admin_only') else '')
            out += ['### %s%s' % (tag, a.get('title') or a['id']), '']
            meta = '・'.join(x for x in ['id:' + a['id'], a.get('grp') and '類別:' + a['grp'], a.get('short') and '介質名稱:' + a['short']] if x)
            out += ['_%s_' % meta, '']
            if a.get('lead'): out += ['> ' + a['lead'], '']
            for ln in a.get('body') or []:
                ln = str(ln)
                if ln.startswith('!img '):
                    src, _, cap = ln[5:].partition('|')
                    out.append('[圖:%s] %s' % (cap.strip() or '插圖', src.strip()))
                elif ln.startswith('# '): out += ['', '#### ' + ln[2:]]
                elif ln.startswith('|'): out.append(ln)                        # 表格行照原樣(Markdown 表格)
                elif re.match(r'!(note|good|bad)\s', ln): out += ['> ' + ln.split(None, 1)[1], '']
                elif ln.startswith('• ') or ln.startswith('- '): out.append('- ' + ln[2:])
                elif ln == '': out.append('')
                else: out += [ln, '']
            out.append('')
    return '\n'.join(out).rstrip() + '\n'


def backup_knowledge(drive):
    """每次同步把網站知識庫的全部文章(公開 + 私人,從資料庫讀)備份到「私人資料/知識庫備份」。
    服務帳號不能新建檔案 → 覆寫裡面已經有的 知識庫文章.md / 知識庫文章.json;內容沒變就不寫(不會多出一堆版本)。失敗不影響同步"""
    url, key = os.environ.get('SUPABASE_URL'), os.environ.get('SUPABASE_SERVICE_KEY')
    if not url or not key or DRY or not drive.creds: return
    try:
        import requests, hashlib
        H = {'apikey': key, 'Authorization': 'Bearer ' + key, 'Accept-Profile': 'swf'}
        b = url.rstrip('/') + '/rest/v1/'
        arts = requests.get(b + 'articles?select=*&limit=5000', headers=H, timeout=60)
        cats = requests.get(b + 'article_cats?select=*&limit=500', headers=H, timeout=60)
        if arts.status_code != 200 or cats.status_code != 200: print('(知識庫備份:資料庫讀不到,這次沒有寫)'); return
        arts, cats = arts.json(), cats.json()
        if not arts: print('(知識庫備份:資料庫沒有文章,這次沒有寫)'); return
        arts.sort(key=lambda a: (a.get('cat') or '', a.get('sort') or 0, a['id']))
        data = {'md': kb_markdown(cats, arts).encode('utf-8'),
                'json': json.dumps({'article_cats': cats, 'articles': arts}, ensure_ascii=False, indent=1, sort_keys=True).encode('utf-8')}
        j = drive._req('GET', 'https://www.googleapis.com/drive/v3/files',
                       {'q': "'%s' in parents and trashed = false" % KB_BACKUP_ROOT, 'fields': 'files(id,name,md5Checksum)', 'pageSize': 100}).json()
        done = []
        for ext, ctype in (('md', 'text/markdown; charset=utf-8'), ('json', 'application/json; charset=utf-8')):
            f = next((x for x in j.get('files', []) if x['name'] == '知識庫文章.' + ext), None)
            if not f: print('(知識庫備份:找不到 知識庫文章.%s,這個沒有寫)' % ext); continue
            if f.get('md5Checksum') == hashlib.md5(data[ext]).hexdigest(): continue
            drive.write_raw(f['id'], data[ext], ctype); done.append(f['name'])
        print('知識庫備份:%d 篇(私人 %d)%s' % (len(arts), sum(1 for a in arts if a.get('admin_only')),
              ',已更新 ' + '、'.join(done) if done else ',內容沒變'))
    except Exception as e:
        print('(知識庫備份失敗,不影響同步:%s)' % str(e)[:200])


def make_thumb(drive, f, size=480):
    """設計圖檔案的小縮圖(data:image/jpeg;base64,…,存進資料庫;檔案本身保持私人,後台不用登入 Google 也看得到)。
    先用 Drive 的縮圖連結(PDF、HEIC 也有),不行再下載圖片自己縮。做不出來回 None"""
    import io, base64
    try:
        from PIL import Image
    except ImportError:
        return None
    raw = None
    link = f.get('thumbnailLink')
    if link:
        try:
            r = drive._req('GET', re.sub(r'=s\d+$', '=s%d' % size, link))
            if (r.headers.get('Content-Type') or '').startswith('image/'): raw = r.content
        except Exception:
            raw = None
    if raw is None and (f.get('mimeType') or '').split('/')[-1] in ('jpeg', 'png', 'webp', 'gif', 'bmp') and int(f.get('size') or 0) < 40e6:
        try: raw = drive._req('GET', 'https://www.googleapis.com/drive/v3/files/' + f['id'], {'alt': 'media'}).content
        except Exception: raw = None
    if not raw: return None
    try:
        im = Image.open(io.BytesIO(raw)); im.thumbnail((size, size))
        if im.mode not in ('RGB', 'L'):
            bg = Image.new('RGB', im.size, 'white'); bg.paste(im.convert('RGBA'), mask=im.convert('RGBA').split()[-1]); im = bg
        out = io.BytesIO(); im.convert('RGB').save(out, 'JPEG', quality=78, optimize=True)
        return 'data:image/jpeg;base64,' + base64.b64encode(out.getvalue()).decode()
    except Exception:
        return None


# 設計圖資料夾裡的檔名整理(使用者 2026-12-14 要求;Claude 的 Drive 連接器改不了使用者上傳的檔案,所以交給同步用服務帳號改名)。
# 已經是這個名字就不動;之後使用者自己改名,只要名字和這裡不同就會被改回 → 整理完成後可以把這些清掉
DESIGN_RENAMES = {
    '1rcdnKs9C61C2RkJ24PKbQZeWS_fJ3f5Z': '桃園溫室',                          # 溫室架構圖/桃園 → 桃園溫室
    '1Pp2dUJZbwD_6YcwQLUM2zB0y6j-ynr58': '桃園溫室-1-骨架設計圖.png',
    '1O99knxxJJnBzJgHBqO3PxviYKOhXuqSv': '桃園溫室-1-骨架設計圖.pdf',
    '1H8CpA9KzeQGS7IMg_Dc_JSDqa3wQJoD1': '桃園溫室-2-圍網門燈設計圖.png',
    '1Dw2VDlXmjudyrHDtJZaaPrHfoCJw06St': '桃園溫室-2-圍網門燈設計圖.pdf',
    '1g62zsF6ykCAC-uy7y_ixcZ33Miix9xct': '桃園溫室-2-圍網門燈設計圖.svg',
    '1omS9eDbPv2BmgPRSAfphAQo4f4Tu9Mzt': '桃園植物架-五層架設計圖.png',
    '1WJRGYMXri84Ewfx_HwjgzmeaEAUJk5In': '桃園植物架-五層架設計圖.pdf',
    '16oveKj5nQsyYIbw-UDgepRkctzb67Gwy': '桃園植物架-五層架設計圖.svg',
    '1oveilGjn9cJpjyETeooERF84tLmL76Bv': '苗栗植物架-四層架7座設計圖.png',
    '1ZYv9xdUq76KGtPvI--Nvf5f4Y13477aa': '苗栗植物架-四層架7座設計圖.pdf',
    '1-rzj6AlgzKJKYHNIaQwRFXpbt03YOR9l': '苗栗植物架-四層架7座設計圖.svg',
}


def sync_greenhouse(drive):
    """設計圖:讀 Drive「設計圖」(原名「溫室」)整個資料夾 → 確保全部私人(連照片也不公開)→ 清單寫進 swf.greenhouse_files(只有管理者讀得到)"""
    if not drive.creds: return
    try:
        items = drive.list_tree(GREENHOUSE_ROOT)
    except RuntimeError as e:
        print('(讀不到「設計圖」資料夾,略過:請確認已分享給服務帳號 %s)' % drive.email); return
    todo = [(f, DESIGN_RENAMES[f['id']]) for _, f in items if f['id'] in DESIGN_RENAMES and f['name'] != DESIGN_RENAMES[f['id']]]
    if todo and not DRY:                                 # 檔名整理(見 DESIGN_RENAMES)
        for f, new in todo:
            try: drive.set_meta(f['id'], name=new); print('設計圖改名:%s → %s' % (f['name'], new))
            except Exception as e: print('(設計圖改名失敗 %s:%s)' % (f['name'], str(e)[:120]))
        items = drive.list_tree(GREENHOUSE_ROOT)         # 資料夾改名後路徑也要重讀
    pub = [f['id'] for _, f in items if 'anyoneWithLink' in (f.get('permissionIds') or [])]
    if not DRY:
        k = drive.unpublish(pub + [GREENHOUSE_ROOT])
        if k: print('設計圖:收回 %d 個公開連結' % k)
    rows = greenhouse_rows(items, drive.read_text)
    print('設計圖:%d 個檔案' % len(rows))
    url, key = os.environ.get('SUPABASE_URL'), os.environ.get('SUPABASE_SERVICE_KEY')
    if not url or not key or DRY: return
    try:
        import requests
        H = {'apikey': key, 'Authorization': 'Bearer ' + key, 'Content-Type': 'application/json',
             'Content-Profile': 'swf', 'Accept-Profile': 'swf', 'Prefer': 'resolution=merge-duplicates,return=minimal'}
        b = url.rstrip('/') + '/rest/v1/greenhouse_files'
        now = datetime.now(timezone.utc).isoformat()
        for r in rows: r['synced_at'] = now
        old = requests.get(b + '?select=drive_id,modified,thumb&limit=10000', headers=H, timeout=60)   # 縮圖:檔案沒改過就沿用(thumb 欄位是 swf_015 加的)
        has_thumb = old.status_code == 200
        if has_thumb:
            prev = {x['drive_id']: x for x in old.json()}
            meta = {f['id']: f for _, f in items}; made = 0
            for r in rows:
                o = prev.get(r['drive_id'])
                if o and o.get('thumb') and (o.get('modified') or '')[:19] == (r.get('modified') or '')[:19]: r['thumb'] = o['thumb']
                else:
                    r['thumb'] = make_thumb(drive, meta[r['drive_id']]) if r.get('body') is None else None
                    made += bool(r['thumb'])
            if made: print('設計圖:新做 %d 張縮圖' % made)
        if rows:
            r = requests.post(b, headers=H, timeout=60, data=json.dumps(rows, ensure_ascii=False).encode('utf-8'))
            if r.status_code >= 300:
                print('(設計圖寫入資料庫失敗:%s %s;還沒執行 swf_014_greenhouse.sql?)' % (r.status_code, r.text[:200])); return
        have = requests.get(b + '?select=drive_id&limit=10000', headers=H, timeout=60)
        keep = {x['drive_id'] for x in rows}
        for x in (have.json() if have.status_code == 200 else []):
            if x['drive_id'] not in keep:
                requests.delete(b + '?drive_id=eq.' + requests.utils.quote(x['drive_id'], safe=''), headers=H, timeout=60)
    except Exception as e:
        print('(設計圖寫入資料庫失敗,不影響同步:%s)' % e)


def push_label_moves(sync):
    """個體改編號 / 互換編號 → swf.sources(來源 · 母株文字,以 植物+編號 為鍵)跟著搬。
    先全部搬到暫時的編號,再搬到新編號,互換(#01 ↔ #03)也不會撞在一起。"""
    url, key = os.environ.get('SUPABASE_URL'), os.environ.get('SUPABASE_SERVICE_KEY')
    if not url or not key or DRY or not sync.relabels: return
    import requests
    H = {'apikey': key, 'Authorization': 'Bearer ' + key, 'Content-Type': 'application/json',
         'Content-Profile': 'swf', 'Accept-Profile': 'swf', 'Prefer': 'return=representation'}
    base = url.rstrip('/') + '/rest/v1/sources?'
    q = lambda pk, lab: 'plant_key=eq.%s&label=eq.%s' % (requests.utils.quote(pk, safe=''), requests.utils.quote(lab, safe=''))
    moved, tmp = 0, []
    try:
        for pk, old, new in sync.relabels:
            t = '~move~%s' % new
            r = requests.patch(base + q(pk, old), headers=H, timeout=60, data=json.dumps({'label': t}).encode('utf-8'))
            if r.status_code < 300 and r.json(): tmp.append((pk, t, new))
        for pk, t, new in tmp:
            r = requests.patch(base + q(pk, t), headers=H, timeout=60, data=json.dumps({'label': new}).encode('utf-8'))
            if r.status_code < 300: moved += 1
            else: print('(來源 · 母株文字搬到 %s 失敗:%s)' % (new, r.text[:200]))
        if moved: print('來源 · 母株文字跟著改編號的個體搬了 %d 筆' % moved)
    except Exception as e:
        print('(搬移來源 · 母株文字失敗,不影響同步:%s)' % e)


def push_supabase(sync, status, err=''):
    url, key = os.environ.get('SUPABASE_URL'), os.environ.get('SUPABASE_SERVICE_KEY')
    if not url or not key or DRY: return
    import requests
    H = {'apikey': key, 'Authorization': 'Bearer ' + key, 'Content-Type': 'application/json',
         'Content-Profile': 'swf', 'Accept-Profile': 'swf', 'Prefer': 'return=minimal'}
    base = url.rstrip('/') + '/rest/v1/'
    try:
        requests.post(base + 'sync_runs', headers=H, timeout=30, data=json.dumps({
            'finished_at': datetime.now(timezone.utc).isoformat(), 'status': status,
            'summary': dict(sync.n, inbox=len(sync.inbox)) if sync else None,
            'log': ('\n'.join(sync.log)[:20000] if sync else '') + err}, ensure_ascii=False).encode('utf-8'))
        if not sync: return
        # 還開著的、以及你按過「忽略」的提醒都不再新增(2026-12-15:忽略 = 同一件事永遠不再提醒;按「已處理」但問題還在,才會再出現)
        r = requests.get(base + 'sync_inbox?select=payload&status=in.(open,ignored)&limit=20000', headers=H, timeout=30)
        have = {(x.get('payload') or {}).get('key') for x in (r.json() if r.ok else [])}
        new = [i for i in sync.inbox if i['payload']['key'] not in have]
        if new:
            requests.post(base + 'sync_inbox', headers=H, timeout=30, data=json.dumps(new, ensure_ascii=False).encode('utf-8'))
        if status == 'ok':                     # 每次同步都會重新檢查的提醒(還沒有照片、命名不合規、不認得的資料夾、改名衝突…):這次沒再出現 = 已經解決 → 自動標成已處理
            now_keys = {i['payload']['key'] for i in sync.inbox}
            r = requests.get(base + 'sync_inbox?select=id,payload&status=eq.open&kind=in.(empty,mother_place,naming,folder,rename,missing,denied,loose,no_date,no_source,src_date,redate,no_time,media)&limit=1000', headers=H, timeout=30)
            done = [x['id'] for x in (r.json() if r.ok else []) if (x.get('payload') or {}).get('key') not in now_keys]
            for i in range(0, len(done), 100):
                requests.patch(base + 'sync_inbox?id=in.(%s)' % ','.join(str(x) for x in done[i:i + 100]), headers=H, timeout=30,
                               data=json.dumps({'status': 'applied', 'resolved_at': datetime.now(timezone.utc).isoformat()}).encode('utf-8'))
    except Exception as e:
        print('(寫入 Supabase 紀錄失敗,不影響同步:%s)' % e)


def main():
    key, sa = os.environ.get('GOOGLE_API_KEY'), os.environ.get('GOOGLE_SA_JSON')
    if not key and not sa: print('缺少環境變數 GOOGLE_SA_JSON(服務帳號)或 GOOGLE_API_KEY'); sys.exit(1)
    dj, kj = os.path.join(ROOT, 'data.json'), os.path.join(ROOT, 'content', 'knowledge.js')
    raw = open(dj, encoding='utf-8').read()
    data = json.loads(raw)
    if not any(p.get('category') == '日記' for p in data['plants']):    # 日記只存在資料庫 → 讀回來照舊處理
        dd = fetch_diary()
        if dd: data['plants'].append(dd)
        else: print('(這次沒有讀到資料庫的日記,略過日記)')
    kb = open(kj, encoding='utf-8').read()
    drive = Drive(key, sa)
    print('Drive 讀取方式:' + ('服務帳號 ' + drive.email if drive.creds else 'API 金鑰(資料夾必須公開)'))
    backup_private(drive)                       # 每次同步前先把資料庫的私人資料備份到雲端硬碟(SWF私人備份/同步備份)
    backup_knowledge(drive)                     # 知識庫全部文章(含私人)→ 私人資料/知識庫備份(內容有變才寫)
    tree = walk(drive, DRIVE_ROOT)
    try:
        rt = walk(drive, REPTILE_ROOT, '爬蟲')               # 爬蟲世界(讀不到就略過,不影響植物)
        if REPTILE_ROOT in rt and '爬蟲' not in drive.denied: tree.update(rt)
        else: print('(讀不到「爬蟲」資料夾:' + ('請把它分享給服務帳號 %s(編輯者))' % drive.email if drive.creds else '請把它的分享設定改成「知道連結的任何人」可檢視)'))
    except Exception as e:
        print('(讀取「爬蟲」資料夾失敗,這次略過:%s)' % e)
    files = sum(len(v) for v in tree.values())
    print('Drive:%d 個資料夾、%d 個項目(API 呼叫 %d 次)' % (len(tree), files, drive.calls))
    if drive.denied:
        print('讀不到的資料夾(%d 個):' % len(drive.denied))
        for k, v in list(drive.denied.items())[:20]: print('  - %s:%s' % (k, v.replace('\n', ' ')[:160]))
        if '植物照片' in drive.denied:
            print('連根資料夾都讀不到:' + ('請確認「植物照片」「爬蟲」資料夾已分享給服務帳號 %s(編輯者)。' % drive.email if drive.creds else
                  '請確認 Drive 的「植物照片」分享設定是「知道連結的任何人」可檢視,且 API 金鑰允許 Google Drive API。')); sys.exit(1)
    if len(tree) < 50 or files < 500:
        print('讀到的內容異常地少(可能是金鑰或分享權限問題),為安全起見不做任何變更。'); sys.exit(1)
    try:
        sy = Sync(data, tree, drive.read_text, kb, denied=getattr(drive, 'denied_ids', set()), sources=fetch_sources())
        sy.mother_texts.update(desc_mother_texts(data, tree))     # 資料夾「說明」裡的來源 · 母株文字(.txt 會再蓋過)
        s = sy.run()
    except Exception as e:
        push_supabase(None, 'error', str(e)); raise
    print('結果:' + s.summary())
    for l in s.log[:200]: print('  ' + l)
    for i in s.inbox: print('  ? ' + i['title'])
    for k in drive.denied: s.inbox.append({'kind': 'denied', 'title': '資料夾「%s」讀不到(分享權限不是公開?),裡面的照片這次沒有檢查' % k, 'payload': {'key': 'denied:' + k}})
    if (s.n['photos'] + s.n['diary'] > 300 or s.n['plants'] > 15 or s.n['individuals'] > 40
            or s.n['moved'] > 150 or s.n['removed'] > 20 or s.n['deleted'] > 60) and not FORCE:
        print('一次變動太多,為安全起見不寫入;確認無誤請用 --force 重跑。'); push_supabase(s, 'error', '\n變動過多,未寫入'); sys.exit(1)
    gs = os.environ.get('GITHUB_STEP_SUMMARY')
    if gs:
        with open(gs, 'a', encoding='utf-8') as f:
            f.write('### Drive 同步\n\n%s\n\n' % s.summary())
            if s.log: f.write('<details><summary>變動明細</summary>\n\n' + '\n'.join('- ' + l for l in s.log[:300]) + '\n\n</details>\n\n')
            if s.inbox: f.write('**待確認**\n\n' + '\n'.join('- ' + i['title'] for i in s.inbox) + '\n')
    if DRY: print('(預演,未寫檔)'); return
    if drive.creds:                             # 服務帳號模式:資料夾與文字檔收回公開連結;照片 / 影片逐張設「知道連結的人可檢視」
        try:
            k = drive.restrict_private([DRIVE_ROOT, REPTILE_ROOT])
            if k: print('收回公開連結:%d 個資料夾 / 文字檔(現在只有照片本身能用連結看)' % k)
        except Exception as e:
            print('(收回資料夾公開連結失敗,下次同步再試:%s)' % e)
        try:
            site_media = {f['id'] for v in tree.values() for f in v if is_media(f)}
            hidden = private_mothers(s.d)        # 母株照片預設不公開:沒打開 motherPublic 的不給公開連結(已經有的收回)
            seen, done = drive.publish_media(force=PUBLISH_ALL, only=site_media - hidden)
            print('照片公開連結:檢查 %d 張,新設 %d 張%s' % (seen, done, '(全部重設)' if PUBLISH_ALL else ''))
            shared = {f['id'] for v in tree.values() for f in v if f['id'] in hidden and 'anyoneWithLink' in (f.get('permissionIds') or [])}
            k = drive.unpublish(sorted(shared))
            if k: print('不公開的母株照片收回公開連結:%d 張' % k)
        except Exception as e:
            print('(設定照片公開連結失敗,下次同步再補:%s)' % e)
        sync_greenhouse(drive)                  # 設計圖資料夾(只進後台)
        for fn, args in ((writeback_notes, (s, drive, tree)), (writeback_diary, (s, drive)), (writeback_sources, (s, drive, tree)),
                         (rename_media, (s, drive, tree)), (write_reptile_measures, (s, drive, tree))):
            try: fn(*args)                      # 網站上改的照片說明 / 日記文字 / 來源 · 母株 → 寫回 Drive
            except Exception as e: print('(%s 失敗,下次同步再試:%s)' % (fn.__name__, e))
    dp = split_diary(s.d)                       # 日記不寫進公開的 data.json,改寫進資料庫
    if dp: push_diary(dp)                       # 每次都對齊一次(私人 / 公開只影響誰讀得到,不影響這裡)
    new = json.dumps(s.d, ensure_ascii=False, indent=2)
    if new != raw.rstrip('\n'):
        open(dj, 'w', encoding='utf-8').write(new)
    if s.changed():
        push_label_moves(s)                     # 個體改編號 → 資料庫裡的來源 · 母株文字跟著搬
        if s.kb != kb: open(kj, 'w', encoding='utf-8').write(s.kb)
        if s.renames:                           # 植物改名 → plant-notes.js 的介紹跟著換 key(不然介紹會對不到)
            nj = os.path.join(ROOT, 'content', 'plant-notes.js')
            src = open(nj, encoding='utf-8', newline='').read(); out = rename_note_keys(src, s.renames)
            if out != src: open(nj, 'w', encoding='utf-8', newline='').write(out)
    push_supabase(s, 'ok')
    push_mother_texts(s)


if __name__ == '__main__':
    main()

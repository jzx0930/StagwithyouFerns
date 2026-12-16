# -*- coding: utf-8 -*-
"""
StagwithyouFerns:把「網頁上改過的內容」寫回 repo 的檔案(資料庫 -> 檔案)
========================================================================
管理者在網站/後台改的東西先存在 Supabase(該列 web_edited = true)。
這支腳本把這些列寫回檔案,讓 GitHub 上的檔案保持是完整備份,然後把 web_edited 設回 false:

  植物介紹      swf.plant_notes  -> plant-notes.js(該株那一行)
  (來源·母株文字 2026-12-03 起只存在資料庫,不寫回任何公開檔案)
  封面          swf.plants / swf.individuals 的 cover -> data.json(植物封面同時設 coverLocked)
  知識庫文章    swf.articles     -> knowledge.js(整檔由資料庫重新產生;隱藏的文章會從檔案移除並刪除)
                                    私人文章 / 私人分類(admin_only = true)永遠不寫進檔案
  照片說明      swf.photos.note  -> data.json 該張照片的 timeline note
  關於頁        swf.about        -> about.js(保留檔頭註解,重寫字型網址與內文陣列)

由 .github/workflows/sync.yml 每天在 Drive 同步之前執行;也可以手動跑。
  python tools/export_from_supabase.py            實際寫檔並清旗標
  python tools/export_from_supabase.py --dry-run  只報告
  python tools/export_from_supabase.py --defer-clear m.json   寫檔但先不清旗標,把清單存到 m.json
  python tools/export_from_supabase.py --clear m.json         檔案確定推上 GitHub 後,再依清單清旗標
(分兩步是為了安全:萬一 push 失敗,旗標還在,網頁上的修改不會被下一次匯入蓋掉。)
環境變數:SUPABASE_URL / SUPABASE_SERVICE_KEY(本機沒有時讀 Docs\\private\\sync_config.json)
"""
import hashlib, json, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
DRY = '--dry-run' in sys.argv or '-n' in sys.argv
def _arg(flag): return sys.argv[sys.argv.index(flag) + 1] if flag in sys.argv else None
DEFER, CLEAR = _arg('--defer-clear'), _arg('--clear')


def q(s):
    """JS 單引號字串"""
    return "'" + str(s).replace('\\', '\\\\').replace("'", "\\'").replace('\n', '\\n').replace('\r', '') + "'"


def read(name):
    return open(os.path.join(ROOT, name), encoding='utf-8', newline='').read()


def write(name, text):
    if DRY: return
    open(os.path.join(ROOT, name), 'w', encoding='utf-8', newline='').write(text)


def plant_key(p):
    if p.get('category') == '日記': return 'diary'
    return hashlib.sha1((p.get('fid') or p['name']).encode('utf-8')).hexdigest()[:10]


# ---------------------------------------------------------------- 各檔的寫回(純函式,方便測試)
def apply_notes(src, notes):
    """notes: {植物名: 介紹文字} -> 新的 plant-notes.js 內容"""
    nl = '\r\n' if '\r\n' in src else '\n'
    for name, body in notes.items():
        line = '  ' + json.dumps(name, ensure_ascii=False) + ': ' + json.dumps(body, ensure_ascii=False) + ','
        pat = re.compile(r'^  ' + re.escape(json.dumps(name, ensure_ascii=False)) + r': ".*",?[ \t]*\r?$', re.M)
        if pat.search(src):
            src = pat.sub(lambda m: line + ('\r' if m.group(0).endswith('\r') else ''), src, count=1)
        else:
            t = src.rindex('};')
            src = src[:t] + line + nl + src[t:]
    return src


def build_sources(src, rows, name_of):
    """整檔重產 sources.js:保留檔頭註解,內容 = 資料庫裡所有非空的來源·母株文字"""
    head = src[:src.index('window.PLANT_SOURCES')]
    nl = '\r\n' if '\r\n' in src else '\n'
    by = {}
    for r in rows:
        nm = name_of.get(r['plant_key'])
        if not nm or not ((r.get('source') or '') or (r.get('mother') or '')): continue
        by.setdefault(nm, {})[r.get('label') or ''] = {'source': r.get('source') or '', 'mother': r.get('mother') or ''}
    out = ['window.PLANT_SOURCES = {']
    for nm in sorted(by):
        out.append('  ' + json.dumps(nm, ensure_ascii=False) + ': {')
        labs = sorted(by[nm])
        for i, lab in enumerate(labs):
            v = by[nm][lab]
            out.append('    %s: { source: %s, mother: %s }%s' % (json.dumps(lab, ensure_ascii=False),
                       json.dumps(v['source'], ensure_ascii=False), json.dumps(v['mother'], ensure_ascii=False),
                       ',' if i < len(labs) - 1 else ''))
        out.append('  },')
    out.append('};')
    return head.replace('\r\n', '\n').replace('\n', nl) + nl.join(out) + nl


def build_knowledge(src, articles, cats):
    """整檔重產 knowledge.js:保留檔頭註解;articles 依 sort 排,cats = 分類順序"""
    head = src[:src.index('window.SF_KNOWLEDGE_CATS')]
    nl = '\r\n' if '\r\n' in src else '\n'
    out = ['window.SF_KNOWLEDGE_CATS = [' + ', '.join(q(c) for c in cats) + '];', '', 'window.SF_KNOWLEDGE = [', '']
    last = None
    for a in sorted(articles, key=lambda x: (x.get('sort') or 0, x['id'])):
        if a['cat'] != last:
            out.append('/* ---------- %s ---------- */' % a['cat']); last = a['cat']
        parts = ['id:' + q(a['id']), 'cat:' + q(a['cat']), 'group:' + q(a.get('grp') or '')]
        if a.get('short'): parts.append('short:' + q(a['short']))
        parts += ['title:' + q(a['title']), 'lead:' + q(a.get('lead') or '')]
        if a.get('img') or a['cat'] == '介質介紹': parts.append('img:' + q(a.get('img') or ''))
        if a.get('img_credit'): parts.append('imgCredit:' + q(a['img_credit']))
        body = a.get('body') or []
        out.append('{ ' + ', '.join(parts) + ', body:[')
        out.append(',\n'.join('  ' + q(l) for l in body))
        out.append(']},'); out.append('')
    out.append('];')
    return head.replace('\r\n', '\n').replace('\n', nl) + '\n'.join(out).replace('\n', nl) + nl


def build_about(src, lines, font):
    """about.js:保留檔頭註解與字型那行後面的註解,重寫字型網址與 SF_ABOUT 陣列"""
    nl = '\r\n' if '\r\n' in src else '\n'
    s = src.replace('\r\n', '\n')
    head = s[:s.index('window.SF_ABOUT_FONT')] if 'window.SF_ABOUT_FONT' in s else s[:s.index('window.SF_ABOUT')]
    m = re.search(r"^window\.SF_ABOUT_FONT\s*=\s*'[^'\n]*';(.*)$", s, re.M)
    tail = m.group(1) if m else ''
    out = (head + 'window.SF_ABOUT_FONT = ' + q(font) + ';' + tail + '\n' +
           'window.SF_ABOUT = [\n' + ',\n'.join('  ' + q(l) for l in lines) + '\n];\n')
    return out.replace('\n', nl)


def apply_photo_notes(data, rows):
    """data.json:每張照片下方的說明(timeline 的 note)。回傳套用的筆數;找不到的照片(已從 Drive 移除)略過"""
    by_photo = {}
    for p in data['plants']:
        if p.get('category') == '日記': continue      # 日記的 note 是當天的文字,不歸這裡管
        for iv in p.get('individuals', []):
            for t in iv.get('timeline', []):
                if t.get('photo'): by_photo[t['photo']] = t
    n = 0
    for r in rows:
        t = by_photo.get(r['drive_id'])
        if t is None: continue
        t['note'] = r.get('note') or ''; n += 1
    return n


def apply_covers(data, plant_rows, indiv_rows):
    """data.json:植物封面(並鎖定)、個體封面。回傳套用的筆數"""
    n = 0
    by_key = {plant_key(p): p for p in data['plants']}
    by_id = {iv['id']: iv for p in data['plants'] for iv in p.get('individuals', []) if iv.get('id')}
    for r in plant_rows:
        p = by_key.get(r['key'])
        if p is None: continue
        p['cover'] = r.get('cover') or ''
        if r.get('cover_locked'): p['coverLocked'] = True
        else: p.pop('coverLocked', None)
        n += 1
    for r in indiv_rows:
        if str(r.get('id') or '').startswith('M-'):      # 植物層共用母株的公開開關 → data.json 植物的 motherPublic
            p = by_key.get(r.get('plant_key'))
            if p is not None and 'mother_public' in r:
                if r['mother_public']: p['motherPublic'] = True
                else: p.pop('motherPublic', None)
                n += 1
            continue
        iv = by_id.get(r['id'])
        if iv is None: continue
        iv['cover'] = r.get('cover') or ''; n += 1
        if 'mother_public' in r:                    # 母株照片公開開關(swf_007)
            if r['mother_public']: iv['motherPublic'] = True
            else: iv.pop('motherPublic', None)
    return n


def apply_plant_order(data, sort_of):
    """data.json:植物的順序照資料庫 plants.sort(後台拖動排序)。資料庫沒有的植物(剛建、還沒匯入)用原本的位置。回傳有沒有變"""
    before = [plant_key(p) for p in data['plants']]
    pos = {k: (sort_of[k] if k in sort_of else i) for i, k in enumerate(before)}
    data['plants'] = sorted(data['plants'], key=lambda p: pos[plant_key(p)])     # sorted 是穩定排序:同值維持原順序
    return [plant_key(p) for p in data['plants']] != before


# ---------------------------------------------------------------- 主流程
def get_key():
    k, url = os.environ.get('SUPABASE_SERVICE_KEY'), os.environ.get('SUPABASE_URL')
    cfg = os.path.join(ROOT, 'Docs', 'private', 'sync_config.json')          # 金鑰設定檔(本機、不上庫);舊位置 ..\\plantdex\\tools 也還認得
    if not os.path.exists(cfg): cfg = os.path.join(os.path.dirname(ROOT), 'plantdex', 'tools', 'sync_config.json')
    if (not k or not url) and os.path.exists(cfg):
        j = json.load(open(cfg, encoding='utf-8'))
        k = k or j.get('SERVICE_ROLE_KEY'); url = url or j.get('SUPABASE_URL')
    if not k or not url:
        print('找不到金鑰(SUPABASE_URL / SUPABASE_SERVICE_KEY)。'); sys.exit(1)
    return url.rstrip('/'), k


def main():
    import requests
    url, key = get_key()
    H = {'apikey': key, 'Authorization': 'Bearer ' + key, 'Content-Type': 'application/json',
         'Content-Profile': 'swf', 'Accept-Profile': 'swf'}
    base = url + '/rest/v1/'

    def get(path):
        out, off = [], 0
        while True:
            r = requests.get(base + path + ('&' if '?' in path else '?') + 'limit=1000&offset=%d' % off, headers=H, timeout=60)
            if r.status_code == 400 and 'web_edited' in r.text:
                print('資料庫還沒有 web_edited 欄位(尚未執行 swf_002_web_edit.sql),沒有可匯出的內容。'); sys.exit(0)
            r.raise_for_status(); page = r.json(); out += page
            if len(page) < 1000: return out
            off += 1000

    import urllib.parse
    PK = {'photos': ('drive_id',), 'plant_notes': ('plant_key',), 'sources': ('plant_key', 'label'), 'plants': ('key',),
          'individuals': ('id',), 'articles': ('id',), 'about': ('id',)}
    manifest = {}

    def do_clear(table, rows, delete_hidden=False):
        for r in rows:
            flt = '&'.join('%s=eq.%s' % (k, urllib.parse.quote(str(r[k]), safe='')) for k in PK[table])
            if delete_hidden and r.get('_hidden'):
                requests.delete(base + table + '?' + flt + '&is_public=eq.false', headers=H, timeout=60)
            else:
                requests.patch(base + table + '?' + flt, headers=dict(H, Prefer='return=minimal'),
                               data=json.dumps({'web_edited': False}), timeout=60).raise_for_status()

    def clear(table, rows):
        """rows = 這次寫回檔案的列(只含主鍵);延後模式先記下來"""
        rows = [dict({k: r[k] for k in PK[table]}, **({'_hidden': True} if r.get('_hidden') else {})) for r in rows]
        if DRY: return
        if DEFER: manifest[table] = rows
        else: do_clear(table, rows, table == 'articles')

    if CLEAR:
        if not os.path.exists(CLEAR): print('沒有清單檔,略過。'); return
        m = json.load(open(CLEAR, encoding='utf-8'))
        for t, rows in m.items(): do_clear(t, rows, t == 'articles')
        print('已清除旗標:' + ('、'.join('%s %d' % (t, len(r)) for t, r in m.items()) or '無')); return

    done = []
    name_of = {p['key']: p['name'] for p in get('plants?select=key,name')}

    notes = get('plant_notes?select=plant_key,body&web_edited=eq.true')
    if notes:
        m = {name_of[n['plant_key']]: n['body'] for n in notes if n['plant_key'] in name_of}
        write('content/plant-notes.js', apply_notes(read('content/plant-notes.js'), m))
        clear('plant_notes', notes); done.append('植物介紹 %d 則' % len(m))

    pl = get('plants?select=key,cover,cover_locked,sort&web_edited=eq.true')
    iv = get('individuals?select=*&web_edited=eq.true')      # * :含 mother_public(swf_007 之前沒有這個欄位也讀得到)
    # 照片說明:photos 的 web_edited 欄位是 swf_006 才加的,還沒執行時當作沒有
    r = requests.get(base + 'photos?select=drive_id,note&web_edited=eq.true&individual_id=neq.DIARY-000&limit=10000', headers=H, timeout=60)   # 日記的「網站改過」標記留給同步(寫回 Drive 後才清)
    ph = r.json() if r.status_code == 200 else []
    if pl or iv or ph:
        raw = read('data.json'); data = json.loads(raw)
        if pl or iv:
            n = apply_covers(data, pl, iv); done.append('封面 / 母株公開設定 %d 筆' % n)
        if pl and apply_plant_order(data, {r['key']: r['sort'] for r in get('plants?select=key,sort') if r.get('sort') is not None}):
            done.append('植物順序(後台拖動排序)')
        if ph:
            n = apply_photo_notes(data, ph); done.append('照片說明 %d 筆' % n)
        nl = '\r\n' if '\r\n' in raw else '\n'
        write('data.json', json.dumps(data, ensure_ascii=False, indent=2).replace('\n', nl))
        if pl: clear('plants', pl)
        if iv: clear('individuals', iv)
        if ph: clear('photos', ph)

    ae = get('articles?select=id,is_public&web_edited=eq.true')
    if ae:
        # select=* :admin_only 欄位在執行 swf_003 之前不存在,用 * 兩種情況都讀得到
        arts = get('articles?select=*')
        allc = sorted(get('article_cats?select=*'), key=lambda c: c['sort'])
        cats = [c['name'] for c in allc if not c.get('admin_only')]
        # 私人文章、放在私人分類裡的文章:一律不寫進公開的 knowledge.js
        shown = [a for a in arts if a.get('is_public') and not a.get('admin_only') and a['cat'] in cats]
        if len(shown) < 5:
            print('知識庫文章數異常地少(%d),為安全起見不重產 knowledge.js。' % len(shown)); sys.exit(1)
        write('content/knowledge.js', build_knowledge(read('content/knowledge.js'), shown, cats))
        hidden = [a['id'] for a in ae if not a.get('is_public')]
        clear('articles', [dict(a, _hidden=not a.get('is_public')) for a in ae])
        done.append('知識庫(整檔重產,%d 篇%s)' % (len(shown), (',移除 %d 篇' % len(hidden)) if hidden else ''))

    ab = get('about?select=id,lines,font&web_edited=eq.true')
    if ab:
        lines = [str(l) for l in (ab[0].get('lines') or [])]
        if not any(l.strip() for l in lines):
            print('關於頁內容是空的,為安全起見不寫回 about.js。')
        else:
            write('content/about.js', build_about(read('content/about.js'), lines, ab[0].get('font') or ''))
            clear('about', ab); done.append('關於頁')

    if DEFER and not DRY:
        json.dump(manifest, open(DEFER, 'w', encoding='utf-8'), ensure_ascii=False)
    print('網頁修改寫回檔案:' + ('、'.join(done) if done else '沒有需要寫回的內容') + ('(預演,未寫檔)' if DRY and done else ''))
    gs = os.environ.get('GITHUB_STEP_SUMMARY')
    if gs and done:
        with open(gs, 'a', encoding='utf-8') as f: f.write('### 網頁修改寫回檔案\n\n' + '、'.join(done) + '\n\n')


if __name__ == '__main__':
    main()

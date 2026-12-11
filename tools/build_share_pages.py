# -*- coding: utf-8 -*-
"""
分享頁 + sitemap:讓 LINE / Facebook / IG / Google 看得到每一株的標題、介紹與照片
==================================================================================
網站本身是單頁程式(內容由 JavaScript 畫出來),社群平台抓連結預覽時不執行 JavaScript,
所以分享出去永遠只看到首頁的通用卡片。這支程式替每一個個體產生一頁很小的靜態 HTML:
  p/<個體 ID>.html  → 有自己的 og:title / og:description / og:image,打開後立刻轉到 index.html?id=<個體 ID>
另外產生 sitemap.xml(給 Google)。

用法:python tools/build_share_pages.py       (GitHub Actions 每日同步後自動執行)
只用公開資料:data.json 的名稱 / 學名 / 時間軸照片(不公開的母株照不會拿來當預覽圖)、plant-notes.js 的介紹。
"""
import html, json, os, re, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
SITE = 'https://jzx0930.github.io/StagwithyouFerns/'
OUT = os.path.join(ROOT, 'p')
FALLBACK_IMG = 'https://lh3.googleusercontent.com/d/1fgb-BT8G4-nd_HuItDWEFv0w51fgmjHE=w1200'


def load_notes():
    try:
        out = subprocess.run(['node', '-e', "global.window={};require('./content/plant-notes.js');process.stdout.write(JSON.stringify(window.PLANT_NOTES||{}))"],
                             cwd=ROOT, capture_output=True, check=True).stdout
        return json.loads(out.decode('utf-8'))
    except Exception as e:
        print('(讀不到 plant-notes.js,分享頁不放介紹:%s)' % e); return {}


def disp_name(p):
    """和網站一樣:內部名稱結尾的「(分類)」不顯示"""
    n, c = p.get('name') or '', p.get('category') or ''
    return n[:-(len(c) + 2)] if c and n.endswith('(' + c + ')') else n


def summary(note, limit=110):
    """介紹 → 一段純文字摘要:略過學名行與標題行,取第一段內文"""
    paras = [x.strip() for x in re.split(r'\n\s*\n', note or '') if x.strip()]
    body = next((x for x in paras if not x.startswith('*') and '˚°' not in x), '')
    body = re.sub(r'\*+', '', body).replace('\n', ' ').strip()
    return body[:limit] + ('…' if len(body) > limit else '')


def newest_photo(ivs):
    tl = [t for iv in ivs for t in iv.get('timeline') or [] if t.get('photo') and not t.get('video')]   # 影片不當預覽圖
    return max(tl, key=lambda t: t.get('date') or '')['photo'] if tl else ''


def page(iv_id, title, desc, img, alt):
    e = lambda s: html.escape(s or '', quote=True)
    target = 'index.html?id=' + iv_id
    return f'''<!DOCTYPE html>
<html lang="zh-Hant"><head><meta charset="utf-8">
<title>{e(title)}</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="description" content="{e(desc)}">
<link rel="canonical" href="{e(SITE + target)}">
<meta property="og:type" content="article">
<meta property="og:site_name" content="StagwithyouFerns">
<meta property="og:title" content="{e(title)}">
<meta property="og:description" content="{e(desc)}">
<meta property="og:image" content="{e(img)}">
<meta property="og:image:alt" content="{e(alt)}">
<meta property="og:url" content="{e(SITE + 'p/' + iv_id + '.html')}">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#06090a">
<meta http-equiv="refresh" content="0; url=../{e(target)}">
<script>location.replace('../{target}' + location.hash);</script>
</head><body style="background:#06090a;color:#eef2ef;font-family:system-ui,sans-serif">
<p><a style="color:#9ad8ab" href="../{e(target)}">{e(title)} →</a></p>
</body></html>
'''


def main():
    d = json.load(open(os.path.join(ROOT, 'data.json'), encoding='utf-8'))
    notes = load_notes()
    os.makedirs(OUT, exist_ok=True)
    keep, urls = set(), [SITE]
    for p in d['plants']:
        if p.get('category') == '日記': continue
        ivs = p.get('individuals') or []
        name, latin, cat = disp_name(p), p.get('latin') or '', p.get('category') or ''
        desc = summary(notes.get(p['name'], '')) or ('%s · %s|StagwithyouFerns 成長紀錄' % (name, latin or cat))
        for iv in ivs:
            iid = iv.get('id')
            if not iid or not re.fullmatch(r'[A-Za-z0-9-]+', iid): continue
            lab = ((iv.get('label') or '') + (' ' + iv['name'] if iv.get('name') else '')).strip()
            title = '%s%s|%s · StagwithyouFerns' % (name, (' ' + lab) if lab and len(ivs) > 1 else '', latin or cat)
            photo = (iv.get('cover') if iv.get('cover') in {t.get('photo') for t in iv.get('timeline') or []} else '') \
                or newest_photo([iv]) or newest_photo(ivs)                     # 只用時間軸照片(不公開的母株照不會外流)
            img = 'https://lh3.googleusercontent.com/d/%s=w1200' % photo if photo else FALLBACK_IMG
            fn = os.path.join(OUT, iid + '.html')
            txt = page(iid, title, desc, img, name)
            if not os.path.exists(fn) or open(fn, encoding='utf-8').read() != txt:
                open(fn, 'w', encoding='utf-8', newline='\n').write(txt)
            keep.add(iid + '.html'); urls.append(SITE + 'index.html?id=' + iid)
    gone = [f for f in os.listdir(OUT) if f.endswith('.html') and f not in keep]
    for f in gone: os.remove(os.path.join(OUT, f))                            # 個體不在了 → 分享頁也拿掉
    sm = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + \
         ''.join('  <url><loc>%s</loc></url>\n' % html.escape(u) for u in urls) + '</urlset>\n'
    smf = os.path.join(ROOT, 'sitemap.xml')
    if not os.path.exists(smf) or open(smf, encoding='utf-8').read() != sm:
        open(smf, 'w', encoding='utf-8', newline='\n').write(sm)
    print('分享頁 %d 頁(移除 %d 頁),sitemap %d 個網址' % (len(keep), len(gone), len(urls)))


if __name__ == '__main__':
    sys.exit(main())

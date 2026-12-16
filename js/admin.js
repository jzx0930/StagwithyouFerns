/* ===== admin.js — 後台頁面(admin.html)=====
   分頁:植物(介紹 / 來源·母株 / 封面)、知識庫(新增 / 編輯 / 刪除 / 排序)、關於頁、競標(開標 / 修改 / 取消 / 出價名單)、母株照片(公開 / 不公開)、留言(隱藏 / 顯示 / 刪除)、詢問單、同步(收件匣、紀錄、立即同步、待寫回的修改)
   編輯視窗與寫入邏輯都在 edit.js(和網站內編輯共用);這裡只負責清單與版面。
*/
(function () {
  'use strict';
  var A = window.SWFAuth, E = window.SWFEdit, CFG = window.SWF_BACKEND || {};
  var root = document.getElementById('root');
  var st = { tab: 'plants', q: '', qs: '', inKind: 'all', only: 'all', plants: [], inbox: [], runs: [], pending: null, err: '', inq: [], inqOnly: 'new', busy: false, cm: [], cmOnly: 'all', views: {}, auc: [], aucOk: true, mOnly: 'all', mOk: true, gh: [], ghOk: true, ghSec: null };

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }
  function when(iso) { if (!iso) return ''; var d = new Date(iso); return d.getFullYear() + '.' + ('0' + (d.getMonth() + 1)).slice(-2) + '.' + ('0' + d.getDate()).slice(-2) + ' ' + ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); }
  function hasNote(p) { return !!(window.PLANT_NOTES && window.PLANT_NOTES[p.name]); }
  // 收件匣「缺介紹」(new_plant):那株已經有介紹了,或那株已經不存在(Drive 刪掉 / 併株)→ 自動標成已處理(不用一筆一筆按)
  function closeWrittenIntros() {
    if (!st.plants || !st.plants.length) return;          // 植物還沒載入 → 先不判斷,免得全部被當成「不存在」
    var byPid = {}, byName = {};
    st.plants.forEach(function (p) { if (p.pid) (byPid[p.pid] = byPid[p.pid] || []).push(p); byName[p.name] = p; });
    var done = st.inbox.filter(function (x) {
      if (x.kind !== 'new_plant') return false;
      var pl = x.payload || {}, cand = byName[pl.plant] ? [byName[pl.plant]] : (byPid[pl.pid] || []);
      return cand.length === 0 || (cand.length === 1 && hasNote(cand[0]));
    }).map(function (x) { return x.id; });
    if (!done.length) return;
    st.inbox = st.inbox.filter(function (x) { return done.indexOf(x.id) < 0; });
    for (var i = 0; i < done.length; i += 100)
      A.api('PATCH', 'sync_inbox?id=in.(' + done.slice(i, i + 100).join(',') + ')', { status: 'applied', resolved_at: new Date().toISOString() }).then(null, function () {});
  }
  function photos(p) { return (p.individuals || []).reduce(function (n, iv) { return n + (iv.timeline || []).length; }, 0); }

  // ---------- 登入 ----------
  function loginView(msg) {
    root.innerHTML = '<div class="login card"><h2>StagwithyouFerns 後台</h2>' +
      '<p class="mute">用 Google 帳號登入。</p>' +
      '<button class="btn pri" id="gg" style="width:100%">用 Google 登入</button>' +
      '<div class="err" id="lerr">' + esc(msg || '') + '</div>' +
      '<a class="btn" href="index.html">回網站</a></div>';
    document.getElementById('gg').onclick = function () { A.signInWithGoogle(); };
  }

  // ---------- 資料 ----------
  function loadAll() {
    return window.SWF.loadAll().then(function (d) {
      st.plants = d.plants.filter(function (p) { return p.category !== '日記'; });
      st.cats = (d.categories || []).map(function (c) { return c.name; });
      return Promise.all([E.loadPrivate(), E.loadMothers(st.plants), E.loadSources(st.plants)]);      // 私人知識庫、不公開的母株照片(只有管理者讀得到)
    }).then(function () {
      return Promise.all([
        A.api('GET', 'sync_inbox?select=id,created_at,kind,title,status,payload&status=eq.open&order=created_at.desc&limit=1000'),
        A.api('GET', 'sync_runs?select=id,started_at,finished_at,status,summary&order=id.desc&limit=8'),
        Promise.all(['plant_notes', 'sources', 'plants', 'individuals', 'articles', 'about'].map(function (t) {
          return A.api('GET', t + '?select=web_edited&web_edited=eq.true&limit=1000').then(function (r) { return [t, (r || []).length]; }, function () { return [t, null]; });
        })),
        A.api('GET', 'inquiries?select=id,created_at,name,contact,items,message,status&order=created_at.desc&limit=300').then(null, function () { return []; }),
        A.api('GET', 'comments?select=id,plant_key,body,created_at,user_id,is_hidden&order=created_at.desc&limit=300').then(null, function () { return []; }),
        A.api('GET', 'comments_public?select=id,display_name&order=created_at.desc&limit=300').then(null, function () { return []; }),
        A.api('GET', 'views?select=plant_key,count&limit=5000').then(null, function () { return []; }),
        loadAuctions(),
        A.api('GET', 'individuals?select=mother_public&limit=1').then(function () { return true; }, function () { return false; }),
        A.api('GET', 'greenhouse_files?select=*&order=path.asc,name.asc&limit=3000').then(null, function () { return null; }),
        A.api('GET', 'plants?select=key,sort&limit=3000').then(null, function () { return []; })
      ]);
    }).then(function (r) {
      st.inbox = r[0] || []; st.runs = r[1] || []; st.pending = r[2]; st.inq = r[3] || [];
      closeWrittenIntros();
      var names = {}; (r[5] || []).forEach(function (x) { names[x.id] = x.display_name; });
      st.cm = (r[4] || []).map(function (c) { c.display_name = names[c.id] || ''; return c; });
      st.views = {}; (r[6] || []).forEach(function (v) { st.views[v.plant_key] = v.count; });
      st.mOk = r[8] !== false;
      st.ghOk = r[9] !== null; st.gh = r[9] || [];
      st.sortOf = {}; (r[10] || []).forEach(function (x) { st.sortOf[x.key] = x.sort; });
    });
  }

  // 競標:先把時間到了的標成結束,再讀全部(資料庫還沒有競標的表 → aucOk = false)
  function loadAuctions() {
    return A.api('POST', 'rpc/settle_expired', {}).then(null, function () {}).then(function () {
      return A.api('GET', 'auctions?select=*&order=id.desc&limit=300');
    }).then(function (r) { st.auc = r || []; st.aucOk = true; }, function () { st.auc = []; st.aucOk = false; });
  }

  // ---------- 畫面 ----------
  // 賣家 / 來源·母株文字搜尋:比對每個個體的來源、母株(網站填的 + Drive 母株夾 .txt),回傳符合的格子
  function srcHits(p, qs) {
    var S = (window.PLANT_SOURCES || {})[p.name] || {}, out = [];
    Object.keys(S).forEach(function (lab) {
      var c = S[lab] || {}, txt = [c.driveSource, c.source, c.driveMother, c.mother].filter(Boolean).join('\n');
      if (txt && txt.toLowerCase().indexOf(qs) >= 0) {
        var iv = (p.individuals || []).filter(function (x) { return (x.label || '') === lab; })[0];
        var line = txt.split('\n').filter(function (l) { return l.toLowerCase().indexOf(qs) >= 0; })[0] || txt;
        out.push({ lab: lab, iv: iv, line: line });
      }
    });
    return out.sort(function (a, b) { return (a.lab || '~').localeCompare(b.lab || '~', 'en', { numeric: true }); });
  }
  // 植物分頁:依分類分組(可展開 / 收合),卡片和網站分類頁一樣有封面;拖動卡片 = 調整網站分類頁「預設」排序
  var openCats = (function () { try { return JSON.parse(localStorage.getItem('swf_admin_open') || '{}') || {}; } catch (e) { return {}; } })();
  function saveOpen() { try { localStorage.setItem('swf_admin_open', JSON.stringify(openCats)); } catch (e) {} }
  function catLabel(c) { var full = (st.cats || []).filter(function (n) { return n.indexOf(c) === 0; })[0]; return full ? full.replace(/^([^A-Za-z]+)(.+)$/, '$1 · $2') : c; }
  function catOrder() {
    var seen = {}, out = [];
    (st.cats || []).forEach(function (n) { st.plants.forEach(function (p) { if (!seen[p.category] && n.indexOf(p.category) === 0) { seen[p.category] = 1; out.push(p.category); } }); });
    st.plants.forEach(function (p) { if (!seen[p.category]) { seen[p.category] = 1; out.push(p.category); } });
    return out;
  }
  function newest(p) {
    var best = null;
    (p.individuals || []).forEach(function (x) { (x.timeline || []).forEach(function (t) { if (t.photo && !t.video && (!best || String(t.date) >= String(best.date))) best = t; }); });
    return best ? best.photo : '';
  }
  function excerpt(p) {                       // 介紹的開頭(和網站卡片一樣),去掉 *** 等標記
    var n = (window.PLANT_NOTES || {})[p.name]; if (!n) return '';
    return String(n).replace(/[*#]/g, '').split('\n').map(function (l) { return l.trim(); }).filter(Boolean).slice(0, 2).join(' — ').slice(0, 90);
  }
  function plantCover(p) { return (p.coverLocked && p.cover) || newest(p) || p.cover || ''; }
  function plantCard(p, hits, canDrag) {
    var i = st.plants.indexOf(p), c = plantCover(p), h = hits[p.key || p.name];
    return '<div class="pcard"' + (canDrag ? ' draggable="true"' : '') + ' data-key="' + esc(p.key || '') + '" data-cat="' + esc(p.category) + '">' +
      '<div class="pc-img">' + (c ? '<img loading="lazy" alt="" draggable="false" src="https://lh3.googleusercontent.com/d/' + encodeURIComponent(c) + '=w480">' : '<span class="mute">還沒有照片</span>') +
        (p.pid ? '<span class="pc-tag l">' + esc(p.pid) + '</span>' : '') + '<span class="pc-tag r">' + photos(p) + ' 張</span>' +
        (canDrag ? '<span class="pc-grip" title="拖動調整順序">⠿</span>' : '') + '</div>' +
      '<div class="pc-b"><div class="pc-nm">' + esc(p.name) + (hasNote(p) ? '' : ' <span class="badge">缺介紹</span>') + (p.coverLocked ? ' <span class="badge g">封面已鎖定</span>' : '') + '</div>' +
        (p.latin ? '<div class="pc-lat">' + esc(p.latin) + '</div>' : '') +
        '<div class="pc-meta"><span>' + (p.date ? '入手 ' + esc(p.date) : '') + '</span><span>' + (p.individuals || []).length + ' 個體' + (st.views[p.key] ? ' · 👁 ' + st.views[p.key] : '') + '</span></div>' +
        (excerpt(p) ? '<div class="pc-ex">' + esc(excerpt(p)) + '</div>' : '') +
        (h ? '<div class="src-hits">' + h.map(function (x) {
          var nm = x.lab ? x.lab + (x.iv && x.iv.name ? ' ' + x.iv.name : '') : ((p.individuals || []).length ? '共用' : '');
          return '<div>' + (x.iv && x.iv.id ? '<a target="_blank" href="index.html?id=' + encodeURIComponent(x.iv.id) + '">' + esc(nm) + '</a>' : esc(nm)) +
            (nm ? ':' : '') + esc(x.line.length > 80 ? x.line.slice(0, 80) + '…' : x.line) + '</div>';
        }).join('') + '</div>' : '') +
        '<div class="pc-btns"><button class="btn sm" data-a="note" data-i="' + i + '">介紹</button>' +
        '<button class="btn sm" data-a="src" data-i="' + i + '">來源·母株</button>' +
        '<button class="btn sm" data-a="cover" data-i="' + i + '">封面</button>' +
        (p.pid ? '<a class="btn sm" target="_blank" href="index.html?id=' + encodeURIComponent(p.pid) + '">開啟</a>' : '') +
        (canDrag ? '<span class="sp"></span><button class="btn sm mv" title="往前移" data-a="pmv" data-d="-1" data-key="' + esc(p.key || '') + '">◀</button>' +
                   '<button class="btn sm mv" title="往後移" data-a="pmv" data-d="1" data-key="' + esc(p.key || '') + '">▶</button>' : '') + '</div></div></div>';
  }
  function plantsTab() {
    var q = st.q.toLowerCase(), qs = st.qs.trim().toLowerCase(), hits = {};
    var list = st.plants.filter(function (p) {
      if (st.only === 'nonote' && hasNote(p)) return false;
      if (qs) { var h = srcHits(p, qs); if (!h.length) return false; hits[p.key || p.name] = h; }
      if (!q) return true;
      return (p.name + ' ' + (p.latin || '') + ' ' + (p.pid || '') + ' ' + p.category).toLowerCase().indexOf(q) >= 0;
    });
    var nHit = 0; Object.keys(hits).forEach(function (k) { nHit += hits[k].length; });
    if (st.only === 'hot') list = list.slice().sort(function (a, b) { return (st.views[b.key] || 0) - (st.views[a.key] || 0); });
    var missing = st.plants.filter(function (p) { return !hasNote(p); }).length;
    var filtering = !!(q || qs || st.only !== 'all'), canDrag = !filtering && !st.busy && !!st.sortOf;
    var groups = catOrder().map(function (c) { return { c: c, ps: list.filter(function (p) { return p.category === c; }) }; }).filter(function (g) { return g.ps.length; });
    return '<div class="tools"><input type="text" id="q" placeholder="搜尋名稱 / 學名 / ID" value="' + esc(st.q) + '">' +
      '<input type="text" id="qs" placeholder="🔒 搜尋賣家 / 來源 · 母株" value="' + esc(st.qs) + '">' +
      '<span class="chip' + (st.only === 'all' ? ' on' : '') + '" data-only="all">全部 ' + st.plants.length + '</span>' +
      '<span class="chip' + (st.only === 'nonote' ? ' on' : '') + '" data-only="nonote">缺介紹 ' + missing + '</span>' +
      '<span class="chip' + (st.only === 'hot' ? ' on' : '') + '" data-only="hot">依瀏覽數排序</span>' +
      '<span class="sp"></span><button class="btn sm" data-a="pg-all" data-on="1">全部展開</button><button class="btn sm" data-a="pg-all" data-on="0">全部收合</button></div>' +
      (qs ? '<div class="tools"><span class="mute">「' + esc(st.qs.trim()) + '」:' + list.length + ' 株、' + nHit + ' 個個體符合(來源 · 母株文字只有你看得到)</span></div>' : '') +
      '<div class="tools"><span class="mute">' + (filtering ? '搜尋 / 篩選中,先不能調整順序;清掉搜尋、選「全部」就能拖動。'
        : '拖動卡片(或按 ◀ ▶)調整順序 = 網站分類頁「預設」排序,存好馬上生效;只能在同一個分類裡移動。') + (st.busy ? ' 儲存中…' : '') + '</span></div>' +
      (groups.length ? groups.map(function (g) {
        var open = filtering || !!openCats[g.c];
        return '<div class="card pgroup' + (open ? ' open' : '') + '"><div class="pg-h" data-a="pg-tog" data-c="' + esc(g.c) + '"><span class="pg-ar">' + (open ? '▾' : '▸') + '</span>' +
          '<h2>' + esc(catLabel(g.c)) + '</h2><span class="mute">' + g.ps.length + ' 株' + (filtering ? '' : '') + '</span></div>' +
          (open ? '<div class="pgrid" data-cat="' + esc(g.c) + '">' + g.ps.map(function (p) { return plantCard(p, hits, canDrag); }).join('') + '</div>' : '') + '</div>';
      }).join('') : '<div class="card"><p class="mute">沒有符合的植物。</p></div>');
  }

  // 拖動排序:把同分類的植物換成新順序。沿用它們原本的 sort 值(只在這一組之間重新分配),其他分類不受影響;
  // 寫進資料庫 plants.sort(web_edited),網站馬上照新順序;每日同步再把順序寫回 data.json
  function savePlantOrder(cat, keys) {
    var cur = st.plants.filter(function (p) { return p.category === cat; });
    var base = {}; st.plants.forEach(function (p, i) { base[p.key] = (st.sortOf && st.sortOf[p.key] != null) ? st.sortOf[p.key] : i; });
    var slots = cur.map(function (p) { return base[p.key]; }).sort(function (a, b) { return a - b; });
    var changed = [];
    keys.forEach(function (k, i) { if (base[k] !== slots[i]) changed.push([k, slots[i]]); base[k] = slots[i]; });
    if (!changed.length) return;
    changed.forEach(function (c) { st.sortOf[c[0]] = c[1]; });
    st.plants.sort(function (a, b) { return base[a.key] - base[b.key]; });
    st.busy = true; st.err = ''; view();
    var todo = changed.slice(), fails = 0;
    function next() {
      var batch = todo.splice(0, 6);
      if (!batch.length) return Promise.resolve();
      return Promise.all(batch.map(function (c) {
        return A.api('PATCH', 'plants?key=eq.' + encodeURIComponent(c[0]), { sort: c[1], web_edited: true }).then(null, function () { fails++; });
      })).then(next);
    }
    next().then(function () {
      st.busy = false;
      if (fails) st.err = '有 ' + fails + ' 株的順序沒存成功,請按「重新整理」再試一次。';
      view();
    });
  }
  function movePlant(key, d) {
    var p = st.plants.filter(function (x) { return x.key === key; })[0]; if (!p) return;
    var keys = st.plants.filter(function (x) { return x.category === p.category; }).map(function (x) { return x.key; });
    var i = keys.indexOf(key), j = i + d; if (j < 0 || j >= keys.length) return;
    keys.splice(i, 1); keys.splice(j, 0, key);
    savePlantOrder(p.category, keys);
  }
  var drag = null;
  root.addEventListener('dragstart', function (e) {
    var c = e.target.closest && e.target.closest('.pcard[draggable]'); if (!c) return;
    drag = { key: c.getAttribute('data-key'), cat: c.getAttribute('data-cat') };
    c.classList.add('dragging'); try { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', drag.key); } catch (x) {}
  });
  root.addEventListener('dragover', function (e) {
    if (!drag) return;
    var c = e.target.closest && e.target.closest('.pcard'); if (!c || c.getAttribute('data-cat') !== drag.cat) return;
    e.preventDefault();
    var src = root.querySelector('.pcard.dragging'); if (!src || src === c) return;
    var after = !!(src.compareDocumentPosition(c) & Node.DOCUMENT_POSITION_FOLLOWING);   // 往後拖 → 放到它後面;往前拖 → 放到它前面
    c.parentNode.insertBefore(src, after ? c.nextSibling : c);
  });
  root.addEventListener('drop', function (e) { if (drag) e.preventDefault(); });
  root.addEventListener('dragend', function () {
    if (!drag) return;
    var d0 = drag; drag = null;
    var grid = root.querySelector('.pgrid[data-cat="' + (window.CSS && CSS.escape ? CSS.escape(d0.cat) : d0.cat) + '"]');
    var el = root.querySelector('.pcard.dragging'); if (el) el.classList.remove('dragging');
    if (!grid) return;
    var keys = [].map.call(grid.querySelectorAll('.pcard'), function (x) { return x.getAttribute('data-key'); });
    savePlantOrder(d0.cat, keys);
  });

  function kbTab() {
    var K = window.SF_KNOWLEDGE || [], cats = window.SF_KNOWLEDGE_CATS || [];
    var pc = window.SF_KNOWLEDGE_PRIVATE_CATS || [], np = K.filter(function (a) { return a.adminOnly; }).length;
    return '<div class="tools"><button class="btn pri" data-a="art-new">+ 新增文章</button><span class="mute">共 ' + K.length + ' 篇' +
      (np ? '(其中 🔒 私人 ' + np + ' 篇,只有你登入後看得到)' : '') + '</span></div>' +
      cats.map(function (c) {
        var items = K.filter(function (a) { return a.cat === c; });
        return '<div class="card"><h2>' + (pc.indexOf(c) >= 0 ? '🔒 ' : '') + esc(c) + ' <span class="mute">' + items.length + '</span></h2>' + (items.length ? items.map(function (a, n) {
          var dis = st.busy ? ' disabled' : '';
          return '<div class="row"><div class="nm">' + (a.adminOnly ? '🔒 ' : '') + esc(a.title) + '<small>' + esc(a.group || '') + '</small></div>' +
            '<button class="btn sm" title="上移" aria-label="上移" data-a="art-up" data-id="' + esc(a.id) + '"' + (n === 0 ? ' disabled' : dis) + '>↑</button>' +
            '<button class="btn sm" title="下移" aria-label="下移" data-a="art-dn" data-id="' + esc(a.id) + '"' + (n === items.length - 1 ? ' disabled' : dis) + '>↓</button>' +
            '<button class="btn sm" data-a="art" data-id="' + esc(a.id) + '">編輯</button>' +
            '<button class="btn sm" data-a="art-del" data-id="' + esc(a.id) + '">刪除</button></div>';
        }).join('') : '<p class="mute">這個分類還沒有文章。</p>') + '</div>';
      }).join('');
  }

  // 關於頁:預覽 + 編輯
  function aboutTab() {
    var lines = window.SF_ABOUT || [];
    return '<div class="card"><h2>關於頁</h2><div class="tools"><button class="btn pri" data-a="about">✎ 編輯關於頁</button>' +
      '<a class="btn" target="_blank" href="index.html">到網站看(大廳 →「關於」)</a></div>' +
      '<div class="about-pre">' + (lines.length ? lines.map(function (l) { return l === '' ? '<br>' : '<div>' + esc(l) + '</div>'; }).join('') : '<p class="mute">還沒有內容。</p>') + '</div></div>';
  }

  // 母株照片:每個有母株照片的個體一列,可以切換公開 / 不公開(預設不公開)
  function motherRows() {
    var out = [];
    st.plants.forEach(function (p) {
      (p.individuals || []).forEach(function (iv) { if (iv.id && (iv.mother || []).length) out.push({ p: p, iv: iv }); });
      var sm = p.sharedMother; if (sm && sm.id && (sm.mother || []).length) out.push({ p: p, iv: sm });   // 植物層共用母株
    });
    return out;
  }
  function thumb(id) { return 'https://lh3.googleusercontent.com/d/' + encodeURIComponent(id) + '=w160'; }
  function motherTab() {
    if (!st.mOk) return '<div class="card"><h2>母株照片</h2><p class="bad">資料庫還沒升級。請到 Supabase → SQL Editor 執行 <b>Docs/migrations/swf_007_mother_visibility.sql</b>,再回來按「重新整理」。</p>' +
      '<p class="mute">在那之前,網站上的母株照片一律不顯示給訪客(你登入時看得到)。</p></div>';
    var all = motherRows(), pubN = all.filter(function (x) { return x.iv.motherPublic; }).length;
    var list = all.filter(function (x) { return st.mOnly === 'all' || (st.mOnly === 'pub') === !!x.iv.motherPublic; });
    var q = st.q.toLowerCase();
    if (q) list = list.filter(function (x) { return (x.p.name + ' ' + (x.p.latin || '') + ' ' + x.iv.id + ' ' + (x.iv.label || '')).toLowerCase().indexOf(q) >= 0; });
    var dis = st.busy ? ' disabled' : '';
    return '<div class="tools"><input type="text" id="q" placeholder="搜尋名稱 / 學名 / ID" value="' + esc(st.q) + '">' +
        [['all', '全部 ' + all.length], ['pub', '公開 ' + pubN], ['hid', '不公開 ' + (all.length - pubN)]].map(function (k) {
          return '<span class="chip' + (st.mOnly === k[0] ? ' on' : '') + '" data-m="' + k[0] + '">' + k[1] + '</span>'; }).join('') + '</div>' +
      '<div class="tools"><span class="mute">母株照片預設不給訪客看,可以在這裡逐一公開;「來源 · 母株」的文字一律只有你登入後看得到。照片放進 Drive 各個體的「母株」資料夾,隔天同步後會出現在這裡。</span></div>' +
      (list.length ? '<div class="tools"><button class="btn sm" data-a="m-bulk" data-on="1"' + dis + '>下面這 ' + list.length + ' 個全部公開</button>' +
        '<button class="btn sm" data-a="m-bulk" data-on="0"' + dis + '>全部不公開</button></div>' : '') +
      '<div class="card cols2">' + (list.length ? list.map(function (x) {
        var pub = !!x.iv.motherPublic, i = st.plants.indexOf(x.p);
        var sh = x.iv === x.p.sharedMother;
        return '<div class="row"><div class="nm">' + esc(x.p.name) + ' ' + esc(x.iv.label || '') + '<small>' + (sh ? '沒有自己母株夾的個體都顯示這組' : esc(x.iv.id)) + ' · 母株照 ' + x.iv.mother.length + ' 張</small>' +
            '<div class="m-thumbs">' + x.iv.mother.slice(0, 4).map(function (id) { return '<img src="' + thumb(id) + '" alt="" loading="lazy">'; }).join('') + '</div></div>' +
          '<span class="badge' + (pub ? ' g' : '') + '">' + (pub ? '公開' : '不公開') + '</span>' +
          '<button class="btn sm' + (pub ? '' : ' pri') + '" data-a="m-one" data-i="' + i + '" data-id="' + esc(x.iv.id) + '" data-on="' + (pub ? '0' : '1') + '"' + dis + '>' + (pub ? '改成不公開' : '公開') + '</button>' +
          (x.iv.id ? '<a class="btn sm" target="_blank" href="index.html?id=' + encodeURIComponent(sh ? (x.p.pid || '') : x.iv.id) + '">開啟</a>' : '') + '</div>';
      }).join('') : '<p class="mute">' + (all.length ? '沒有符合的個體。' : '目前還沒有任何母株照片。') + '</p>') + '</div>';
  }
  function setMothers(ivs, on) {
    if (st.busy) return;
    st.busy = true; st.err = ''; view();
    E.setMotherPublic(ivs, on).then(function () { st.busy = false; view(); }, function (er) { st.busy = false; st.err = '沒有更新:' + er.message; view(); });
  }

  // 設計圖:Drive「設計圖」資料夾(私人,原名「溫室」)的溫室電路圖、架構圖、網站架構…;只有管理者讀得到 swf.greenhouse_files
  var GH_FOLDER = 'https://drive.google.com/drive/folders/1UniZjr_rvex6pg1sfqpjwR2TdAo41JTf';
  function ghIcon(m, n) {
    m = m || ''; n = (n || '').toLowerCase();
    return m.indexOf('image/') === 0 ? '🖼' : m === 'application/pdf' ? '📄' : m.indexOf('video/') === 0 ? '🎞' : m.indexOf('text/') === 0 || /\.txt$/.test(n) ? '📝'
      : /spreadsheet|excel|\.xlsx?$|\.csv$/.test(m + n) ? '📊' : /document|word|\.docx?$/.test(m + n) ? '📃' : /drawing|presentation/.test(m) ? '📐' : '📦';
  }
  function ghTab() {
    var head = '<div class="card"><h2>設計圖</h2><p class="mute">溫室電路圖、溫室架構圖、網站架構圖等檔案放在雲端硬碟「我的雲端硬碟 / 設計圖」(私人資料夾,只有你和同步機器人看得到),' +
      '照用途開子資料夾,子資料夾名稱就是這裡的分類。每天同步後出現在這裡;點檔案會在 Google 雲端硬碟開啟(可放大看細節)。.txt 的內容會直接顯示。</p>' +
      '<a class="btn sm pri" target="_blank" rel="noopener" href="' + GH_FOLDER + '">開啟雲端硬碟「設計圖」資料夾</a></div>';
    if (!st.ghOk) return head + '<div class="card"><p class="bad">資料庫還沒升級。請到 Supabase → SQL Editor 執行 <b>Docs/migrations/swf_014_greenhouse.sql</b>,再回來按「重新整理」。</p></div>';
    if (!st.gh.length) return head + '<div class="card"><p class="mute">還沒有檔案。把檔案放進雲端硬碟的「設計圖」資料夾,等下次同步(或到「同步」分頁手動執行)就會出現。</p></div>';
    var secs = []; st.gh.forEach(function (f) { if (secs.indexOf(f.section) < 0) secs.push(f.section); });
    secs.sort(function (a, b) { return !a ? -1 : !b ? 1 : a.localeCompare(b, 'zh-Hant'); });
    var cur = st.ghSec !== null && secs.indexOf(st.ghSec) >= 0 ? st.ghSec : null;
    var list = st.gh.filter(function (f) { return cur === null || f.section === cur; });
    var groups = {}, order = [];
    list.forEach(function (f) { if (!groups[f.path]) { groups[f.path] = []; order.push(f.path); } groups[f.path].push(f); });
    order.sort(function (a, b) { return !a ? -1 : !b ? 1 : a.localeCompare(b, 'zh-Hant'); });
    var chips = '<div class="tools"><span class="chip' + (cur === null ? ' on' : '') + '" data-gh="*">全部 ' + st.gh.length + '</span>' + secs.map(function (x) {
      var n = st.gh.filter(function (f) { return f.section === x; }).length;
      return '<span class="chip' + (cur === x ? ' on' : '') + '" data-gh="' + esc(x || '~') + '">' + esc(x || '(最上層)') + ' ' + n + '</span>'; }).join('') + '</div>';
    return head + chips + order.map(function (path) {
      return '<div class="card"><h2>' + esc(path ? path.replace(/\//g, ' / ') : '(最上層)') + '</h2><div class="gh-grid">' + groups[path].map(function (f) {
        var url = 'https://drive.google.com/file/d/' + encodeURIComponent(f.drive_id) + '/view';
        var isHtml = /html/.test(f.mime || '') || /\.html?$/i.test(f.name || '');
        var isTxt = !isHtml && f.body != null && f.body !== '';
        if (isHtml && f.body) return '<div class="gh-item"><a class="gh-thumb gh-open" data-a="gh-html" data-id="' + esc(f.drive_id) + '" href="#"><span class="gh-ic">🌐</span><span class="gh-hint">點這裡在後台打開</span></a>' +
          '<a class="gh-name" data-a="gh-html" data-id="' + esc(f.drive_id) + '" href="#">' + esc(f.name) + '</a>' +
          '<small class="mute">' + (f.modified ? when(f.modified) : '') + ' · 網頁說明(在這裡直接看)</small></div>';
        var pic = /^(image\/|application\/pdf|video\/)|google-apps\.(drawing|presentation|document|spreadsheet)/.test(f.mime || '');
        return '<div class="gh-item' + (isTxt ? ' txt' : '') + '">' +
          (isTxt ? '<pre class="gh-body">' + esc(f.body) + '</pre>'
            : '<a class="gh-thumb" target="_blank" rel="noopener" href="' + url + '"><span class="gh-ic">' + ghIcon(f.mime, f.name) + '</span>' +
              (f.thumb && /^data:image\/jpeg;base64,[A-Za-z0-9+\/=]+$/.test(f.thumb) ? '<img src="' + f.thumb + '" alt="" loading="lazy">'      // 同步時做好的縮圖(swf_015)
              : pic ? '<img src="https://drive.google.com/thumbnail?id=' + encodeURIComponent(f.drive_id) + '&sz=w480" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">' : '') + '</a>') +
          '<a class="gh-name" target="_blank" rel="noopener" href="' + url + '">' + esc(f.name) + '</a>' +
          '<small class="mute">' + (f.modified ? when(f.modified) : '') + (f.size ? ' · ' + (f.size > 1048576 ? (f.size / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(f.size / 1024)) + ' KB') : '') + '</small></div>';
      }).join('') + '</div></div>';
    }).join('');
  }

  // 競標
  function aucPhase(a) {
    if (a.status === 'cancelled') return 'cancelled';
    if (a.status === 'ended' || Date.now() >= +new Date(a.ends_at)) return 'ended';
    return Date.now() < +new Date(a.starts_at) ? 'soon' : 'live';
  }
  function aucTodo() { return st.auc.filter(function (a) { return aucPhase(a) === 'ended' && !a.handled && a.bid_count > 0; }).length; }
  function nt(n) { return 'NT$ ' + Number(n).toLocaleString(); }
  function aucRow(a) {
    var ph = aucPhase(a), p = plantOf(a.plant_key);
    var tag = ph === 'live' ? '<span class="badge g">進行中</span>' : ph === 'soon' ? '<span class="badge">即將開始</span>'
            : ph === 'cancelled' ? '<span class="badge">已取消</span>' : (a.bid_count ? (a.handled ? '<span class="badge g">已處理</span>' : '<span class="badge">待聯絡得標者</span>') : '<span class="badge">流標</span>');
    var price = a.current_price == null ? '起標 ' + nt(a.start_price) + ' · 還沒有人出價' : (ph === 'ended' ? '得標 ' : '目前 ') + nt(a.current_price) + ' · ' + a.bid_count + ' 次出價';
    var b = '';
    if (ph === 'live' || ph === 'soon') b += '<button class="btn sm" data-a="auc-edit" data-id="' + a.id + '">修改</button><button class="btn sm" data-a="auc-cancel" data-id="' + a.id + '">取消競標</button>';
    if (a.bid_count) b += '<button class="btn sm' + (ph === 'ended' && !a.handled ? ' pri' : '') + '" data-a="auc-bidders" data-id="' + a.id + '">' + (ph === 'ended' ? '得標者 / 出價名單' : '出價名單') + '</button>';
    if (ph === 'ended' && a.bid_count) b += '<button class="btn sm" data-a="auc-handled" data-id="' + a.id + '" data-h="' + (a.handled ? '0' : '1') + '">' + (a.handled ? '改回未處理' : '標為已處理') + '</button>';
    if (a.individual_id) b += '<a class="btn sm" target="_blank" href="index.html?id=' + encodeURIComponent(a.individual_id) + '">開啟</a>';
    return '<div class="row inq"><div class="nm">' + tag + ' ' + esc(a.plant_name) + ' ' + esc(a.indiv_label || '') + '<small>' + esc(a.individual_id || (p ? '' : '(個體已不存在)')) + '</small>' +
      '<div class="inq-b">' + price + (a.buy_now_price ? ' · 直購 ' + nt(a.buy_now_price) : '') + ' · 每次加 ' + nt(a.min_increment) + '</div>' +
      '<div class="inq-b">' + (ph === 'soon' ? '開始 ' + when(a.starts_at) + ' · ' : '') + (ph === 'ended' ? '已結標 ' : '結標 ') + when(a.ends_at) + (a.ended_reason === 'buy_now' ? '(直購成交)' : '') + '</div>' +
      (a.note ? '<div class="inq-b inq-msg">' + esc(a.note) + '</div>' : '') + '</div>' + b + '</div>';
  }
  function aucTab() {
    if (!st.aucOk) return '<div class="card"><h2>競標</h2><p class="bad">資料庫還沒有競標功能。請到 Supabase → SQL Editor 執行 <b>Docs/migrations/swf_005_auctions.sql</b>,再回來按「重新整理」。</p></div>';
    var act = st.auc.filter(function (a) { var p = aucPhase(a); return p === 'live' || p === 'soon'; });
    var todo = st.auc.filter(function (a) { return aucPhase(a) === 'ended' && !a.handled && a.bid_count > 0; });
    var rest = st.auc.filter(function (a) { return act.indexOf(a) < 0 && todo.indexOf(a) < 0; });
    function sec(title, list, empty) { return '<div class="card"><h2>' + title + ' <span class="mute">' + list.length + '</span></h2>' + (list.length ? list.map(aucRow).join('') : '<p class="mute">' + empty + '</p>') + '</div>'; }
    return '<div class="tools"><button class="btn pri" data-a="auc-new">+ 開始新的競標</button>' +
        '<span class="mute">也可以在網站的植物頁按「🔨 開始競標這個個體」。結標後這裡會出現得標者的 Email,由你自己聯絡(網站不收款)。</span></div>' +
      sec('已結標,待聯絡得標者', todo, '沒有待處理的。') + sec('進行中 / 即將開始', act, '目前沒有進行中的競標。') + sec('已處理 / 流標 / 已取消', rest, '還沒有紀錄。');
  }
  function aucById(id) { for (var i = 0; i < st.auc.length; i++) if (String(st.auc[i].id) === String(id)) return st.auc[i]; return null; }
  function reloadAuc() { return loadAuctions().then(view); }

  // 留言:全部留言(含已隱藏),可隱藏 / 重新顯示 / 刪除
  function plantOf(key) { for (var i = 0; i < st.plants.length; i++) if (st.plants[i].key === key) return st.plants[i]; return null; }
  function cmSeen() { try { return +localStorage.getItem('swf_admin_cm_seen') || 0; } catch (e) { return 0; } }
  function cmNew() { var s = cmSeen(); return st.cm.filter(function (c) { return c.id > s; }).length; }
  function cmTab() {
    var hid = st.cm.filter(function (c) { return c.is_hidden; }).length;
    var list = st.cm.filter(function (c) { return st.cmOnly === 'all' || c.is_hidden; });
    var seen = cmSeen();
    var html = '<div class="tools"><span class="chip' + (st.cmOnly === 'all' ? ' on' : '') + '" data-cm="all">全部 ' + st.cm.length + '</span>' +
        '<span class="chip' + (st.cmOnly === 'hidden' ? ' on' : '') + '" data-cm="hidden">已隱藏 ' + hid + '</span>' +
        '<span class="mute">留言一送出就會公開;不適合的可以隱藏(訪客看不到,可再顯示)或刪除(無法復原)。</span></div>' +
      '<div class="card">' + (list.length ? list.map(function (c) {
        var p = plantOf(c.plant_key);
        return '<div class="row inq"><div class="nm">' + (c.id > seen ? '<span class="badge">新</span> ' : '') + (c.is_hidden ? '<span class="badge">已隱藏</span> ' : '') +
            esc(c.display_name || (!c.user_id ? '訪客' : c.is_hidden ? '(已隱藏的留言)' : '植友')) + '<small>' + when(c.created_at) + ' · ' +
            (p ? (p.pid ? '<a target="_blank" href="index.html?id=' + encodeURIComponent(p.pid) + '">' + esc(p.name) + '</a>' : esc(p.name)) : '(植物已不存在)') + '</small>' +
            '<div class="inq-b inq-msg">' + esc(c.body) + '</div></div>' +
          '<button class="btn sm" data-a="cm-hide" data-id="' + c.id + '" data-h="' + (c.is_hidden ? '0' : '1') + '">' + (c.is_hidden ? '重新顯示' : '隱藏') + '</button>' +
          '<button class="btn sm" data-a="cm-del" data-id="' + c.id + '">刪除</button></div>';
      }).join('') : '<p class="mute">' + (st.cm.length ? '沒有已隱藏的留言。' : '目前還沒有留言。') + '</p>') + '</div>';
    var top = st.cm.reduce(function (m, c) { return Math.max(m, c.id); }, 0);      // 看過這一頁 → 「新」的數量歸零
    if (top > seen) { try { localStorage.setItem('swf_admin_cm_seen', String(top)); } catch (e) {} }
    return html;
  }

  // 詢問單:訪客按「購買 / 詢問」送出的聯絡資料(只有管理者讀得到)
  var INQ = { 'new': '未處理', replied: '已回覆', done: '完成' };
  function itemText(it) {
    if (it == null) return '';
    if (typeof it !== 'object') return String(it);
    var nm = it.name || it.title || it.plant || '', id = it.id || it.pid || '', extra = [];
    if (it.label) extra.push(it.label);
    if (it.price != null && it.price !== '') extra.push('NT$ ' + it.price);
    return (nm || JSON.stringify(it)) + (id ? '(' + id + ')' : '') + (it.qty > 1 ? ' ×' + it.qty : '') + (extra.length ? ' · ' + extra.join(' · ') : '');
  }
  function inqTab() {
    var n = { all: st.inq.length }; ['new', 'replied', 'done'].forEach(function (k) { n[k] = st.inq.filter(function (x) { return x.status === k; }).length; });
    var list = st.inq.filter(function (x) { return st.inqOnly === 'all' || x.status === st.inqOnly; });
    return '<div class="tools">' + [['new', '未處理'], ['replied', '已回覆'], ['done', '完成'], ['all', '全部']].map(function (k) {
        return '<span class="chip' + (st.inqOnly === k[0] ? ' on' : '') + '" data-inq="' + k[0] + '">' + k[1] + ' ' + n[k[0]] + '</span>'; }).join('') + '</div>' +
      '<div class="card">' + (list.length ? list.map(function (x) {
        var items = Array.isArray(x.items) ? x.items : (x.items ? [x.items] : []);
        var mail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x.contact || '');
        return '<div class="row inq"><div class="nm"><span class="badge' + (x.status === 'new' ? '' : ' g') + '">' + INQ[x.status] + '</span> ' + esc(x.name) +
            '<small>' + when(x.created_at) + '</small>' +
            '<div class="inq-b">聯絡方式:' + (mail ? '<a href="mailto:' + esc(x.contact) + '">' + esc(x.contact) + '</a>' : esc(x.contact)) + '</div>' +
            (items.length ? '<div class="inq-b">想要的植物:' + items.map(function (it) { return esc(itemText(it)); }).join('、') + '</div>' : '') +
            (x.message ? '<div class="inq-b inq-msg">' + esc(x.message) + '</div>' : '') + '</div>' +
          [['replied', '標為已回覆'], ['done', '完成'], ['new', '改回未處理']].filter(function (k) { return k[0] !== x.status; }).map(function (k) {
            return '<button class="btn sm" data-a="inq" data-id="' + x.id + '" data-s="' + k[0] + '">' + k[1] + '</button>'; }).join('') + '</div>';
      }).join('') : '<p class="mute">' + (st.inq.length ? '這個狀態沒有詢問單。' : '目前沒有詢問單。訪客在網站上按「購買 / 詢問」送出後會出現在這裡(商店功能目前是關閉的,要等互動功能上線才會有資料)。') + '</p>') + '</div>';
  }

  var KIND = { new_plant: '缺介紹', rename: '改名', missing: '照片不見', duplicate: '重複上傳', loose: '散落照片', diary_loose: '日記散照',
               naming: '命名不合規', folder: '不認得的資料夾', media: '介質', denied: '讀不到', mother_place: '母株位置', empty: '還沒有照片',
               no_date: '沒有入手時間', no_source: '沒有來源資訊', src_date: '來源 · 入手時間', redate: '照片日期', no_time: '沒有拍攝時間' };
  // 收件匣「前往處理」:跟某一株有關的 → 開網站上那一株的頁面(在網頁上直接編輯);另外附「開 Drive」給要在 Drive 補照片 / 搬資料夾的情況。
  // 回傳 { href: 網站頁面或 Drive, drive: 另附的 Drive 連結 }
  function isDriveId(v) { return /^[A-Za-z0-9_-]{20,}$/.test(v || ''); }
  function inboxTarget(x) {
    var pl = x.payload || {}, key = String(pl.key || ''), id = key.slice(key.indexOf(':') + 1).split(':')[0];
    var plant = pl.plant ? st.plants.filter(function (p) { return p.name === pl.plant; })[0] : null;
    var site = plant && plant.pid ? 'index.html?id=' + encodeURIComponent(plant.pid) : (pl.pid ? 'index.html?id=' + encodeURIComponent(pl.pid) : '');
    var folder = isDriveId(pl.drive) ? pl.drive : (isDriveId(id) ? id : '');
    var drive = folder ? 'https://drive.google.com/drive/folders/' + folder : '';
    if (x.kind === 'duplicate') return isDriveId(pl.photo) ? { href: 'https://drive.google.com/file/d/' + pl.photo + '/view' } : null;
    if (x.kind === 'no_time') return isDriveId(pl.photo) ? { href: 'https://drive.google.com/file/d/' + pl.photo + '/view', drive: drive } : null;   // 開那張照片(在 Drive 改檔名)
    var needDrive = ['empty', 'mother_place', 'loose', 'folder', 'naming', 'rename', 'diary_loose', 'media'].indexOf(x.kind) >= 0;
    if (site) return { href: site, drive: needDrive ? drive : '' };   // 有對應的植物:開網站頁面
    return drive ? { href: drive } : null;                            // 還沒建立成植物(命名不合規、不認得的資料夾…):只能開 Drive
  }
  // 收件匣:依種類分頁(還沒有照片 / 新植物 / 命名不合規…),可以一次把這一類全部標成已處理
  function inboxCard() {
    var cnt = {}; st.inbox.forEach(function (x) { cnt[x.kind] = (cnt[x.kind] || 0) + 1; });
    var kinds = Object.keys(cnt).sort(function (a, b) { return cnt[b] - cnt[a]; });
    if (st.inKind !== 'all' && !cnt[st.inKind]) st.inKind = 'all';
    var list = st.inKind === 'all' ? st.inbox : st.inbox.filter(function (x) { return x.kind === st.inKind; });
    var dis = st.busy ? ' disabled' : '';
    return '<div class="card"><h2>收件匣 <span class="mute">' + st.inbox.length + ' 項待確認</span></h2>' +
      (st.inbox.length ? '<div class="tools">' +
        '<span class="chip' + (st.inKind === 'all' ? ' on' : '') + '" data-ik="all">全部 ' + st.inbox.length + '</span>' +
        kinds.map(function (k) { return '<span class="chip' + (st.inKind === k ? ' on' : '') + '" data-ik="' + esc(k) + '">' + esc(KIND[k] || k) + ' ' + cnt[k] + '</span>'; }).join('') + '</div>' : '') +
      (st.inKind !== 'all' && list.length ? '<div class="tools"><button class="btn sm" data-a="inbox-bulk" data-s="applied"' + dis + '>這 ' + list.length + ' 項全部標成已處理</button>' +
        '<button class="btn sm" data-a="inbox-bulk" data-s="ignored"' + dis + '>全部忽略</button>' +
        '<span class="mute">(忽略 = 同一件事以後都不再提醒;已處理 = 你處理好了,問題還在的話隔天會再提醒)</span></div>' : '') +
      (list.length ? list.map(function (x) {
        return '<div class="row"><div class="nm"><span class="badge">' + esc(KIND[x.kind] || x.kind) + '</span> ' + esc(x.title) + '<small>' + when(x.created_at) + '</small></div>' +
          (x.kind === 'no_date' || x.kind === 'no_source' || x.kind === 'src_date' ? '<button class="btn sm pri" data-a="inbox-src" data-id="' + x.id + '">✎ 填來源 · 入手日</button>' : '') +
          '<button class="btn sm" data-a="inbox" data-id="' + x.id + '" data-s="applied">已處理</button>' +
          '<button class="btn sm" data-a="inbox" data-id="' + x.id + '" data-s="ignored">忽略</button>' +
          (function () {
            if (x.kind === 'no_date' || x.kind === 'no_source' || x.kind === 'src_date') return '';     // 直接在這裡填,不用跳到網站
            var g = inboxTarget(x);
            if (!g) return '';
            return (g.drive ? '<a class="btn sm" target="_blank" rel="noopener" href="' + esc(g.drive) + '">開 Drive</a>' : '') +
              '<a class="btn sm pri" target="_blank" rel="noopener" href="' + esc(g.href) + '">前往處理</a>';
          })() + '</div>';
      }).join('') : '<p class="mute">沒有待確認的事項。</p>') +
      '<p class="mute" style="margin-top:10px">每天同步都會重新檢查:問題解決了會自動消失。按「忽略」= 這件事以後都不再提醒(就算問題還在);按「已處理」但問題還在,隔天會再提醒</p></div>';
  }

  // ---------- 統計:分類、個體、照片、賣家的圓環百分比圖 ----------
  var PAL = ['#7fd4a2', '#f1c376', '#8ab4ff', '#ff9a9a', '#c59bff', '#6fd6d6', '#ffb37a', '#b6e36b', '#f28ac9', '#9aa7b8', '#e3d36b', '#4fa3a5',
             '#d98b5f', '#a3c4f3', '#e07a9e', '#8fbf6a', '#b08ee0', '#5fb3e0', '#e6a8d7', '#c9b28a', '#6c8fd9', '#d4e09b'];
  // 圓環百分比圖。items: [{k 名稱, v 數量, list: [{t 文字, n 數量, href 連結}]}];每一列可以點開看細項(哪幾株),超過 8 類的其餘收在「顯示其餘」
  function donut(title, items, unit, note, extra) {
    items = items.filter(function (x) { return x.v > 0; }).sort(function (a, b) { return b.v - a.v; });
    var total = items.reduce(function (n, x) { return n + x.v; }, 0);
    if (!total) return '<div class="card st-card"><h2>' + esc(title) + '</h2>' + (extra || '') + '<p class="mute">還沒有資料。</p></div>';
    var R = 70, C = 2 * Math.PI * R, off = 0;
    var arcs = items.map(function (x, i) {
      var len = x.v / total * C, a = '<circle r="' + R + '" cx="90" cy="90" fill="none" stroke="' + PAL[i % PAL.length] + '" stroke-width="30" stroke-dasharray="' +
        len.toFixed(2) + ' ' + (C - len).toFixed(2) + '" stroke-dashoffset="' + (-off).toFixed(2) + '" transform="rotate(-90 90 90)"><title>' +
        esc(x.k + ' ' + x.v + ' ' + unit + '(' + (x.v / total * 100).toFixed(1) + '%)') + '</title></circle>';
      off += len; return a;
    }).join('');
    function row(x, i) {
      var pct = x.v / total * 100;
      var head = '<i style="background:' + PAL[i % PAL.length] + '"></i><span class="st-k">' + esc(x.k) +
        '<span class="st-bar"><span style="width:' + pct.toFixed(1) + '%;background:' + PAL[i % PAL.length] + '"></span></span></span>' +
        '<span class="st-v">' + x.v + ' ' + unit + '</span><span class="st-p">' + (x.v / total * 100).toFixed(1) + '%</span>';
      var list = (x.list || []).slice().sort(function (a, b) { return (b.n || 0) - (a.n || 0) || String(a.t).localeCompare(String(b.t), 'zh-Hant'); });
      if (!list.length) return '<div class="st-li"><div class="st-sum">' + head + '<span class="st-c"></span></div></div>';
      return '<details class="st-li"><summary class="st-sum">' + head + '<span class="st-c">▸</span></summary><div class="st-det">' +
        list.map(function (y) {
          var t = esc(y.t) + (y.n != null ? ' <b>' + y.n + '</b>' : '');
          return y.href ? '<a class="st-it" target="_blank" href="' + esc(y.href) + '">' + t + '</a>' : '<span class="st-it">' + t + '</span>';
        }).join('') + '</div></details>';
    }
    var shown = items.slice(0, 8).map(row).join(''), more = items.slice(8);
    return '<div class="card st-card"><h2>' + esc(title) + '<span class="mute st-n">' + items.length + ' 類</span></h2>' + (extra || '') + '<div class="st-body">' +
      '<svg viewBox="0 0 180 180" class="st-svg" role="img" aria-label="' + esc(title) + '">' + arcs +
        '<text x="90" y="86" text-anchor="middle" class="st-tot">' + total + '</text><text x="90" y="108" text-anchor="middle" class="st-unit">' + esc(unit) + '</text></svg>' +
      '<div class="st-legend"><div class="st-hd"><span></span><span>類別</span><span class="st-v">數量</span><span class="st-p">占比</span><span></span></div>' + shown +
        (more.length ? '<details class="st-more"><summary>顯示其餘 ' + more.length + ' 類 ▾</summary>' + more.map(function (x, k) { return row(x, k + 8); }).join('') + '</details>' : '') +
      '</div></div>' + (note ? '<p class="mute st-note">' + note + '</p>' : '') + '</div>';
  }
  // 來源文字 → 賣家名稱:取第一行,拿掉日期、價格、數字,剩下的當賣家(例「某賣家 2026/05/26」→「某賣家」)
  function sellerOf(txt) {
    var ln = String(txt || '').split('\n').map(function (x) { return x.trim(); }).filter(Boolean)[0] || '';
    ln = ln.replace(/(20\d\d|\d{2})\s*[\/.\-年]\s*\d{1,2}\s*[\/.\-月]\s*\d{1,2}\s*日?/g, ' ')
           .replace(/(NT\$|NTD|\$|＄)\s*[\d,]+(\.\d+)?/gi, ' ').replace(/[\d,]+(\.\d+)?\s*(元|塊)/g, ' ')
           .replace(/(價格|價錢|售價|日期|購買|購入|入手)\s*[:：]?/g, ' ').replace(/\s+/g, ' ').trim()
           .replace(/^[,，、:：;；\-–—·\s]+|[,，、:：;；\-–—·\s]+$/g, '');
    return ln || null;
  }
  // 鹿角蕨:依原生種分(學名裡的種小名;有 × / x 的雜交種另成一類)
  var FERN18 = { alcicorne: '圓盾', andinum: '安地斯', bifurcatum: '二叉', coronarium: '皇冠', elephantotis: '象耳', ellisii: '愛麗絲', grande: '巨獸',
    hillii: '深綠', holttumii: '何其美', quadridichotomum: '四叉', stemaria: '三角', superbum: '巨大', veitchii: '銀鹿', wallichii: '蝴蝶', wandae: '女王',
    madagascariense: '非洲猴腦', ridleyi: '亞洲猴腦', willinckii: '爪哇' };
  function fernGroup(latin) {
    var l = String(latin || '');
    if (/[×⨯]/.test(l) || /\s[xX]\s/.test(l) || /\bHybrid\b/i.test(l)) return '雜交種';
    var toks = l.replace(/^Platycerium/i, '').split(/[^A-Za-z]+/);
    for (var i = 0; i < toks.length; i++) { var w = toks[i].toLowerCase(); if (FERN18[w]) return FERN18[w] + ' ' + w; }
    return '園藝種(未標原種)';
  }
  function catsOf() {                                            // 每個分類(資料夾)都有一張組成圖;鹿角蕨用原生種圖,爬蟲放最後
    var cnt = {};
    st.plants.forEach(function (p) { var c = p.category; if (c && c !== '鹿角蕨' && c !== '日記') cnt[c] = (cnt[c] || 0) + 1; });
    return Object.keys(cnt).sort(function (a, b) { return (a === '爬蟲') - (b === '爬蟲') || cnt[b] - cnt[a]; });
  }
  function statsTab() {
    var G = {};                                                  // 圖名 → { 類別: {v, list} }
    function add(chart, k, v, item) {
      var c = G[chart] = G[chart] || {}, g = c[k] = c[k] || { k: k, v: 0, list: [] };
      g.v += v; if (item) g.list.push(item);
    }
    var link = function (p) { return p.pid ? 'index.html?id=' + encodeURIComponent(p.pid) : ''; };
    st.plants.forEach(function (p) {
      var c = p.category || '未分類', n = (p.individuals || []).length, ph = photos(p);
      add('cat', c, 1, { t: p.name, href: link(p) });
      add('ind', c, n, n ? { t: p.name, n: n, href: link(p) } : null);
      add('ph', c, ph, ph ? { t: p.name, n: ph, href: link(p) } : null);
      if (c === '爬蟲') {                                         // 爬蟲:依品種(目標另外標)
        add('g:' + c, (p.latin || p.name) + (p.wish ? '(目標)' : ''), 1, { t: p.name, href: link(p) });
      } else if (c !== '鹿角蕨') {                                 // 其他每個分類:「屬」的組成(學名第一個字)
        var gm = String(p.latin || '').trim().match(/^[×x]?\s*([A-Z][a-z]{2,})/), gn = gm ? gm[1] : '未標屬名';
        add('g:' + c, gn, 1, { t: p.name + ' · ' + (p.latin || ''), href: link(p) });
      }
      if (c === '鹿角蕨') {
        var g = fernGroup(p.latin), m = Math.max(1, n);
        add('fsp', g, 1, { t: p.name + ' · ' + (p.latin || ''), href: link(p) });
        add('find', g, m, { t: p.name, n: m, href: link(p) });
      }
    });
    // 賣家:每一個填了來源的個體算一筆(Drive .txt 的文字優先);同名不分大小寫合併,前 11 名以外併成「其他」
    var S = window.PLANT_SOURCES || {}, sel = {}, filled = 0, empty = 0;
    st.plants.forEach(function (p) {
      var cells = S[p.name] || {};
      var ivs = (p.individuals || []).length ? p.individuals : [{ label: '' }];
      ivs.forEach(function (iv) {
        var lab = iv.label || '', c = cells[lab] || (cells[''] && ivs.length > 1 ? cells[''] : null) || {};
        var who = sellerOf(c.driveSource || c.source);
        if (!who) { empty++; return; }
        filled++;
        var key = who.toLowerCase(), g = sel[key] = sel[key] || { k: who, v: 0, list: [] };
        g.v++; g.list.push({ t: p.name + (lab ? ' ' + lab : ''), href: iv.id ? 'index.html?id=' + encodeURIComponent(iv.id) : link(p) });
      });
    });
    var sItems = Object.keys(sel).map(function (k) { return sel[k]; }).sort(function (a, b) { return b.v - a.v; });
    if (sItems.length > 12) {
      var rest = sItems.slice(11);
      sItems = sItems.slice(0, 11).concat([{ k: '其他(' + rest.length + ' 家)', v: rest.reduce(function (n, x) { return n + x.v; }, 0),
        list: rest.map(function (x) { return { t: x.k, n: x.v }; }) }]);
    }
    var items = function (k) { var o = G[k] || {}; return Object.keys(o).map(function (x) { return o[x]; }); };
    return '<p class="mute" style="margin:0 0 12px">點每一列可以展開,看是哪幾株(點名稱會開啟那株的頁面)。</p><div class="st-grid">' +
      donut('植物種類(依分類)', items('cat'), '種') +
      donut('個體數(依分類)', items('ind'), '株') +
      donut('鹿角蕨:原生種組成(依品種數)', items('fsp'), '種', '依學名判斷屬於哪個原生種(含它的選拔品種);學名有 × / x 的算雜交種。') +
      donut('鹿角蕨:原生種組成(依個體數)', items('find'), '株') +
      donut('照片數(依分類)', items('ph'), '張') +
      donut('🔒 賣家 / 來源', sItems, '株', '依「來源 · 母株」的來源文字第一行算(拿掉日期、價格);' + filled + ' 株有填、' + empty + ' 株還沒填。只有你看得到。') +
      '</div><h2 class="st-sec">各分類的組成</h2><div class="st-grid">' +
      catsOf().map(function (c) {
        return c === '爬蟲' ? donut('爬蟲:品種', items('g:' + c), '隻', '「(目標)」= 還沒擁有。')
                            : donut(c + ':屬的組成', items('g:' + c), '種', '依學名的第一個字(屬名)分。');
      }).join('') + '</div>';
  }

  function syncTab() {
    var repo = CFG.repo || '';
    var pend = (st.pending || []).filter(function (x) { return x[1]; });
    var zh = { plant_notes: '介紹', sources: '來源·母株', plants: '植物封面', individuals: '個體封面', articles: '文章', about: '關於頁' };
    return '<div class="card"><h2>立即同步</h2>' +
      '<p class="mute">每天凌晨 3:10 會自動:把網頁上的修改寫回 GitHub 的檔案 → 讀 Drive 新照片 → 更新網站。<br>' +
      '想現在就跑:按下面的按鈕到 GitHub,點「Run workflow」,再按綠色的 Run workflow(「只預演」不要勾)。大約 2 分鐘完成,完成後網站重新整理就看得到。在 Drive 刪掉的照片,同步後網站也會跟著移除。</p>' +
      (repo ? '<a class="btn pri" target="_blank" href="https://github.com/' + esc(repo) + '/actions/workflows/sync.yml">到 GitHub 執行同步</a>' : '') +
      '<p class="mute" style="margin-top:12px">尚未寫回檔案的網頁修改:' + (st.pending === null ? '—'
        : (st.pending || []).some(function (x) { return x[1] === null; }) ? '<span class="bad">資料庫還沒升級,請先在 Supabase 執行 swf_002_web_edit.sql,否則無法儲存。</span>'
        : pend.length ? pend.map(function (x) { return zh[x[0]] + ' ' + x[1] + ' 筆'; }).join('、') : '沒有') + '</p></div>' +
      inboxCard() +
      '<div class="card"><h2>最近的同步紀錄</h2>' + (st.runs.length ? st.runs.map(function (r) {
        var s = r.summary || {}, parts = [];
        [['photos', '照片'], ['mother', '母株照'], ['diary', '日記'], ['individuals', '新個體'], ['plants', '新植物'], ['moved', '搬移'], ['renamed', '改名'], ['removed', '移除個體'], ['deleted', '刪除照片'], ['notes', '文字'], ['media', '介質圖']]
          .forEach(function (k) { if (s[k[0]]) parts.push(k[1] + ' ' + s[k[0]]); });
        return '<div class="row"><div class="nm">' + when(r.finished_at || r.started_at) + ' <span class="' + (r.status === 'ok' ? 'ok' : 'bad') + '">' + (r.status === 'ok' ? '成功' : esc(r.status)) + '</span>' +
          '<small>' + (parts.join('、') || '沒有變動') + (s.inbox ? ';待確認 ' + s.inbox : '') + '</small></div></div>';
      }).join('') : '<p class="mute">還沒有紀錄。</p>') + '</div>';
  }

  function view() {
    var s = A.session() || { user: {} };
    var newInq = st.inq.filter(function (x) { return x.status === 'new'; }).length;
    var nCm = st.tab === 'cm' ? 0 : cmNew();
    var nAuc = aucTodo();
    var tabs = [['plants', '植物'], ['stats', '統計'], ['mother', '母株照片'], ['kb', '知識庫'], ['about', '關於頁'], ['auc', '競標' + (nAuc ? '<span class="badge">' + nAuc + '</span>' : '')], ['cm', '留言' + (nCm ? '<span class="badge">' + nCm + '</span>' : '')], ['inq', '詢問單' + (newInq ? '<span class="badge">' + newInq + '</span>' : '')], ['gh', '設計圖'], ['sync', '同步' + (st.inbox.length ? '<span class="badge">' + st.inbox.length + '</span>' : '')]];
    root.innerHTML = '<header><h1>StagwithyouFerns 後台</h1><span class="sp"></span><span class="mute">' + esc(s.user.email || '') + '</span>' +
      '<a class="btn sm" href="index.html">回網站</a><button class="btn sm" data-a="reload">重新整理</button><button class="btn sm" data-a="out">登出</button></header>' +
      (st.err ? '<p class="err">' + esc(st.err) + '</p>' : '') +
      '<div class="tabs">' + tabs.map(function (t) { return '<div class="tab' + (st.tab === t[0] ? ' on' : '') + '" data-tab="' + t[0] + '">' + t[1] + '</div>'; }).join('') + '</div>' +
      (st.tab === 'plants' ? plantsTab() : st.tab === 'stats' ? statsTab() : st.tab === 'mother' ? motherTab() : st.tab === 'kb' ? kbTab() : st.tab === 'about' ? aboutTab() : st.tab === 'auc' ? aucTab() : st.tab === 'cm' ? cmTab() : st.tab === 'inq' ? inqTab() : st.tab === 'gh' ? ghTab() : syncTab());
    // 搜尋框:每打一個字就重畫清單。注音 / 拼音輸入法「選字中」不能重畫(會把正在組字的框整個換掉,打不出中文),
    // 所以組字期間先不動,選好字(compositionend)才更新
    [['q', 'q'], ['qs', 'qs']].forEach(function (k) {
      var q = document.getElementById(k[0]);
      if (!q) return;
      var composing = false;
      var apply = function () { st[k[1]] = q.value; var pos = q.selectionStart; view(); var n = document.getElementById(k[0]); if (n) { n.focus(); n.setSelectionRange(pos, pos); } };
      q.addEventListener('compositionstart', function () { composing = true; });
      q.addEventListener('compositionend', function () { composing = false; apply(); });
      q.addEventListener('input', function (e) { if (composing || e.isComposing) return; apply(); });
    });
  }

  function artById(id) { var K = window.SF_KNOWLEDGE || []; for (var i = 0; i < K.length; i++) if (K[i].id === id) return K[i]; return null; }

  root.addEventListener('click', function (e) {
    var t = e.target.closest('[data-a],[data-tab],[data-only],[data-inq],[data-cm],[data-m],[data-ik],[data-gh]'); if (!t) return;
    if (t.getAttribute('data-a') === 'gh-html') {          // 設計圖裡的 .html:在後台的檢視器打開(內容來自資料庫,只有管理者讀得到)
      e.preventDefault();
      var hf = st.gh.filter(function (x) { return x.drive_id === t.getAttribute('data-id'); })[0];
      if (hf && hf.body) {
        var ov = document.createElement('div'); ov.className = 'gh-view';
        ov.innerHTML = '<div class="gh-bar"><b>' + esc(hf.name) + '</b><span class="sp"></span><button class="btn sm" data-x="1">關閉(Esc)</button></div>';
        var fr = document.createElement('iframe'); fr.setAttribute('sandbox', 'allow-scripts'); // 檢視器裡的 #段落 連結:直接捲動(不然會被當成 admin.html#… 而跳到登入頁)
        var fix = '<script>document.addEventListener("click",function(e){var a=e.target.closest&&e.target.closest("a[href^=\'#\']");if(!a)return;e.preventDefault();var el=document.getElementById(a.getAttribute("href").slice(1));if(el)el.scrollIntoView({behavior:"smooth",block:"start"});},true);<\/script>';
        fr.srcdoc = /<\/body>/i.test(hf.body) ? hf.body.replace(/<\/body>/i, fix + '</body>') : hf.body + fix; ov.appendChild(fr);
        var close = function () { ov.remove(); document.removeEventListener('keydown', onk); };
        var onk = function (ev) { if (ev.key === 'Escape') close(); };
        ov.querySelector('[data-x]').onclick = close; document.addEventListener('keydown', onk);
        document.body.appendChild(ov);
      }
      return;
    }
    if (t.getAttribute('data-gh')) { var g = t.getAttribute('data-gh'); st.ghSec = g === '*' ? null : g === '~' ? '' : g; return view(); }
    if (t.getAttribute('data-m')) { st.mOnly = t.getAttribute('data-m'); return view(); }
    if (t.getAttribute('data-ik')) { st.inKind = t.getAttribute('data-ik'); return view(); }
    if (t.getAttribute('data-cm')) { st.cmOnly = t.getAttribute('data-cm'); return view(); }
    if (t.getAttribute('data-inq')) { st.inqOnly = t.getAttribute('data-inq'); return view(); }
    if (t.getAttribute('data-tab')) { st.tab = t.getAttribute('data-tab'); return view(); }
    if (t.getAttribute('data-only')) { st.only = t.getAttribute('data-only'); return view(); }
    var a = t.getAttribute('data-a'), p = st.plants[+t.getAttribute('data-i')];
    if (a === 'pg-tog') { var cc = t.getAttribute('data-c'); if (openCats[cc]) delete openCats[cc]; else openCats[cc] = 1; saveOpen(); return view(); }
    if (a === 'pg-all') { var on = t.getAttribute('data-on') === '1'; openCats = {}; if (on) catOrder().forEach(function (c) { openCats[c] = 1; }); saveOpen(); return view(); }
    if (a === 'pmv') { if (!st.busy) movePlant(t.getAttribute('data-key'), +t.getAttribute('data-d')); return; }
    if (a === 'note') E.note(p, view);
    else if (a === 'src') E.sources(p, null, view);
    else if (a === 'cover') E.coverPicker(p, view);
    else if (a === 'art-new') E.article(null, view);
    else if (a === 'art') E.article(artById(t.getAttribute('data-id')), view);
    else if (a === 'art-del') E.removeArticle(artById(t.getAttribute('data-id')), view);
    else if (a === 'art-up' || a === 'art-dn') {
      if (st.busy) return;
      st.busy = true; st.err = ''; view();
      E.moveArticle(artById(t.getAttribute('data-id')), a === 'art-up' ? -1 : 1)
        .then(function () { st.busy = false; view(); }, function (er) { st.busy = false; st.err = '排序沒有成功:' + er.message; view(); });
    }
    else if (a === 'about') E.about(view);
    else if (a === 'm-one') {
      var mp = st.plants[+t.getAttribute('data-i')], mid = t.getAttribute('data-id');
      var miv = mp && ((mp.individuals || []).concat(mp.sharedMother ? [mp.sharedMother] : [])).filter(function (x) { return x.id === mid; })[0];
      if (miv) setMothers([miv], t.getAttribute('data-on') === '1');
    }
    else if (a === 'm-bulk') {
      var on = t.getAttribute('data-on') === '1', ql = st.q.toLowerCase();
      var ivs = motherRows().filter(function (x) { return st.mOnly === 'all' || (st.mOnly === 'pub') === !!x.iv.motherPublic; })
        .filter(function (x) { return !ql || (x.p.name + ' ' + (x.p.latin || '') + ' ' + x.iv.id + ' ' + (x.iv.label || '')).toLowerCase().indexOf(ql) >= 0; })
        .map(function (x) { return x.iv; }).filter(function (iv) { return !!iv.motherPublic !== on; });
      if (!ivs.length) return;
      E.modal({ title: on ? '全部公開?' : '全部不公開?', hint: '會把 ' + ivs.length + ' 個個體的母株照片改成' + (on ? '公開(所有訪客都看得到)' : '不公開') + '。',
        extra: [{ label: '確定', cls: 'pri', onClick: function (close) { close(); setMothers(ivs, on); } }] });
    }
    else if (a === 'auc-new') E.auction({ plants: st.plants }, reloadAuc);
    else if (a === 'auc-edit') E.auction({ row: aucById(t.getAttribute('data-id')) }, reloadAuc);
    else if (a === 'auc-cancel') E.cancelAuction(aucById(t.getAttribute('data-id')), reloadAuc);
    else if (a === 'auc-bidders') E.auctionBidders(aucById(t.getAttribute('data-id')));
    else if (a === 'auc-handled') {
      t.disabled = true;
      var hv = t.getAttribute('data-h') === '1', hid = t.getAttribute('data-id');
      A.api('PATCH', 'auctions?id=eq.' + hid, { handled: hv }, 'return=representation').then(function (rows) {
        if (!rows || !rows.length) throw new Error('沒有改到資料');
        var x = aucById(hid); if (x) x.handled = hv;
        st.err = ''; view();
      }).then(null, function (er) { st.err = '沒有更新:' + er.message; view(); });
    }
    else if (a === 'cm-hide') {
      t.disabled = true;
      var hide = t.getAttribute('data-h') === '1';
      A.api('PATCH', 'comments?id=eq.' + t.getAttribute('data-id'), { is_hidden: hide }, 'return=representation').then(function (rows) {
        if (!rows || !rows.length) throw new Error('沒有改到資料');
        st.cm.forEach(function (c) { if (String(c.id) === t.getAttribute('data-id')) c.is_hidden = hide; });
        st.err = ''; view();
      }).then(null, function (er) { st.err = '留言沒有更新:' + er.message; view(); });
    }
    else if (a === 'cm-del') {
      var cid = t.getAttribute('data-id');
      E.modal({ title: '刪除留言?', hint: '刪除後無法復原。只是不想讓訪客看到的話,用「隱藏」就好。',
        extra: [{ label: '確定刪除', cls: 'danger', onClick: function (close) {
          return A.api('DELETE', 'comments?id=eq.' + cid, null, 'return=representation').then(function (rows) {
            if (!rows || !rows.length) throw new Error('沒有刪到資料');
            st.cm = st.cm.filter(function (c) { return String(c.id) !== cid; });
            close(); view();
          });
        } }] });
    }
    else if (a === 'inq') {
      t.disabled = true;
      A.api('PATCH', 'inquiries?id=eq.' + t.getAttribute('data-id'), { status: t.getAttribute('data-s') }, 'return=representation')
        .then(function (rows) {
          if (!rows || !rows.length) throw new Error('沒有改到資料');
          st.inq.forEach(function (x) { if (String(x.id) === t.getAttribute('data-id')) x.status = t.getAttribute('data-s'); });
          st.err = ''; view();
        }).then(null, function (er) { st.err = '狀態沒有更新:' + er.message; view(); });
    }
    else if (a === 'inbox') {
      t.disabled = true;
      A.api('PATCH', 'sync_inbox?id=eq.' + t.getAttribute('data-id'), { status: t.getAttribute('data-s'), resolved_at: new Date().toISOString() }, 'return=representation')
        .then(function () { st.inbox = st.inbox.filter(function (x) { return String(x.id) !== t.getAttribute('data-id'); }); view(); },
              function (er) { st.err = er.message; view(); });
    }
    else if (a === 'inbox-src') {                         // 收件匣「沒有入手時間 / 沒有來源資訊」→ 直接打開來源 · 母株編輯視窗
      var it = st.inbox.filter(function (x) { return String(x.id) === t.getAttribute('data-id'); })[0];
      var pl = it && it.payload || {}, cand = st.plants.filter(function (p) { return p.name === pl.plant; });
      if (!cand.length && pl.pid) cand = st.plants.filter(function (p) { return p.pid === pl.pid; });
      if (cand.length !== 1) { st.err = '找不到「' + (pl.plant || '') + '」這株(可能改名了),請到「植物」分頁搜尋後編輯。'; return view(); }
      var first = (String(it.title).match(/#\d+(?:-\d+)?/) || [''])[0];
      try { E.sources(cand[0], null, view, first); } catch (er) { st.err = er.message; view(); }
    }
    else if (a === 'inbox-bulk') {                       // 這一類全部標成已處理 / 忽略(每批 100 筆)
      var ids = st.inbox.filter(function (x) { return x.kind === st.inKind; }).map(function (x) { return x.id; });
      if (!ids.length || st.busy) return;
      var stt = t.getAttribute('data-s'), chunks = [];
      for (var ci = 0; ci < ids.length; ci += 100) chunks.push(ids.slice(ci, ci + 100));
      st.busy = true; st.err = ''; view();
      Promise.all(chunks.map(function (c) {
        return A.api('PATCH', 'sync_inbox?id=in.(' + c.join(',') + ')', { status: stt, resolved_at: new Date().toISOString() }, 'return=representation');
      })).then(function (res) {
        var done = {}; res.forEach(function (r) { (r || []).forEach(function (x) { done[x.id] = 1; }); });
        st.inbox = st.inbox.filter(function (x) { return !done[x.id]; }); st.busy = false; st.inKind = 'all'; view();
      }, function (er) { st.busy = false; st.err = '沒有更新:' + er.message; view(); });
    }
    else if (a === 'reload') boot();
    else if (a === 'out') A.signOut().then(function () { loginView(''); });
  });

  function boot() {
    if (!window.SWF || !window.SWF.enabled()) { root.innerHTML = '<p class="err">動態後端沒有啟用(config/supabase.js 的 enabled 是 false),後台無法使用。</p>'; return; }
    if (!A.session()) return loginView('');
    root.innerHTML = '<p class="mute">載入中…</p>';
    A.isAdmin().then(function (ok) {
      if (!ok) { var em = (A.session() || { user: {} }).user.email; return A.signOut().then(function () { loginView((em || '這個帳號') + ' 不是管理者。'); }); }
      st.err = '';
      return loadAll().then(view, function (e) { st.err = '讀取資料失敗:' + e.message; view(); });
    });
  }
  A.handleRedirect().then(function (err) { if (err) { loginView('Google 登入失敗:' + err); } else boot(); });
})();

/* ===== edit.js — 管理者的編輯視窗(網站內編輯與後台頁面共用)=====
   window.SWFEdit
     .ready()                              Promise<boolean> 目前是否為已登入的管理者
     .note(plant, done)                    編輯植物介紹
     .sources(plant, indiv|null, done)     編輯來源 · 母株文字(indiv 為 null 時在視窗裡選個體)
     .setCover(plant, indiv, photo, scope, done)   scope = 'plant'(並鎖定)或 'indiv'
     .coverPicker(plant, done)             從這株所有照片裡挑封面
     .loadSources(plants)                  Promise<boolean> 管理者:讀來源 · 母株文字(只有管理者讀得到),填進 window.PLANT_SOURCES
     .loadMothers(plants)                  Promise<boolean> 管理者:補讀不公開的母株照片(訪客的資料裡沒有),填回各個體的 mother
     .setMotherPublic(indivs, on)          Promise 母株照片公開 / 不公開(indivs = 個體物件陣列,會直接更新它們的 motherPublic)
     .photoNote(entry, done)               寫 / 改某張照片下方的說明(entry = timeline 裡那一筆,會直接更新它的 note)
     .article(article|null, done)          編輯 / 新增知識庫文章
     .removeArticle(article, done)         刪除文章(先隱藏,隔天寫回檔案時真正移除)
     .moveArticle(article, dir, done)      同分類內上移(-1)/ 下移(+1):和相鄰那篇交換排序
     .about(done)                          編輯關於頁(內文 + 字型)
     .auction(ctx, done)                   競標:開標({plant, indiv} 或 {plants} 讓管理者挑)/ 修改({row})
     .cancelAuction(row, done)             取消競標
     .auctionBidders(row)                  出價名單(含 Email,只有管理者讀得到)
     .loadPrivate()                        Promise<boolean> 讀「只有管理者看得到」的私人分類與文章,併進知識庫(有變動回傳 true)
     .mergePrivate() / .clearPrivate()     重新併入(資料重讀後)/ 移除(登出後)私人內容
     .loadDiary(plants)                    Promise<boolean> 管理者:從資料庫讀日記(私人時訪客讀不到)併進 plants;window.SWF_DIARY_PUBLIC = 目前設定
     .dropDiary(plants)                    登出後:日記是私人的就從 plants 拿掉
     .setDiaryPublic(on)                   Promise 日記 公開 / 私人(swf.settings diary_public)
   私人文章(admin_only = true)只存在資料庫,不會寫進 knowledge.js,訪客讀不到(資料庫 RLS 把關)。
   每次儲存都會把該列標成 web_edited = true:匯入不會蓋掉它,每日排程會把它寫回 GitHub 的檔案。
   plant 物件要有 key(由 backend.js 從資料庫讀出來時帶上)。
*/
(function () {
  'use strict';
  var A = window.SWFAuth;

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }
  function thumb(id, w) { return /^https?:|[\/.]/.test(id) ? id : 'https://lh3.googleusercontent.com/d/' + id + '=w' + (w || 300); }
  function enc(v) { return encodeURIComponent(v); }
  function labelOf(iv) { return (iv.label || '無編號') + (iv.name ? ' ' + iv.name : '') + (iv.id ? '(' + iv.id + ')' : ''); }

  var CSS = '.sfe-back{position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.62);display:flex;align-items:flex-start;justify-content:center;overflow:auto;padding:5vh 14px}' +
    '.sfe-box{width:min(720px,100%);background:#141a1b;color:#e9efe9;border:1px solid rgba(255,255,255,.14);border-radius:14px;padding:20px 22px;font:15px/1.6 system-ui,"Noto Sans TC",sans-serif}@media(min-width:1200px){.sfe-box{width:min(960px,100%);font-size:16px}}' +
    '.sfe-box h3{margin:0 0 4px;font-size:18px;font-weight:600}.sfe-hint{font-size:13px;opacity:.65;margin:0 0 12px;white-space:pre-line}' +
    '.sfe-f{margin:0 0 12px}.sfe-f label{display:block;font-size:13px;opacity:.75;margin-bottom:4px}' +
    '.sfe-f input,.sfe-f textarea,.sfe-f select{width:100%;box-sizing:border-box;background:#0c1011;color:inherit;border:1px solid rgba(255,255,255,.18);border-radius:8px;padding:8px 10px;font:inherit}' +
    '.sfe-f textarea{min-height:120px;resize:vertical;line-height:1.55}.sfe-f input:focus,.sfe-f textarea:focus,.sfe-f select:focus{outline:2px solid #7fd4a2;outline-offset:1px}' +
    '.sfe-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:6px}' +
    '.sfe-btn{cursor:pointer;border:1px solid rgba(255,255,255,.25);background:transparent;color:inherit;border-radius:999px;padding:7px 16px;font:inherit;font-size:14px}' +
    '.sfe-btn:hover{border-color:#7fd4a2}.sfe-btn.pri{background:#7fd4a2;color:#0b1410;border-color:#7fd4a2;font-weight:600}.sfe-btn.danger{color:#ff9a9a;border-color:rgba(255,120,120,.5)}' +
    '.sfe-btn[disabled]{opacity:.5;cursor:default}.sfe-err{color:#ff9a9a;font-size:13px;min-height:1.2em;margin-top:8px}.sfe-err.sfe-ok{color:#8fd9a8}' +
    '.sfe-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:10px;margin:8px 0 14px}' +
    '.sfe-ph{border:1px solid rgba(255,255,255,.12);border-radius:10px;overflow:hidden;font-size:12px}.sfe-ph img{width:100%;aspect-ratio:1/1;object-fit:cover;display:block;background:#0c1011}' +
    '.sfe-ph div{padding:6px;display:flex;flex-direction:column;gap:4px}.sfe-ph .cur{color:#7fd4a2}.sfe-ph button{font-size:12px;padding:3px 8px}' +
    '.sfe-sub{font-size:13px;opacity:.75;margin:10px 0 0}' +
    '.sfe-box.sfe-has-side{width:min(1080px,100%)}.sfe-cols{display:flex;gap:20px;align-items:flex-start}.sfe-main{flex:1;min-width:0}' +
    '.sfe-side{flex:0 0 300px;position:sticky;top:0;background:#0c1011;border:1px solid rgba(255,255,255,.12);border-radius:12px;padding:12px}' +
    '.sfe-side h4{margin:0 0 8px;font-size:14px;font-weight:600}.sfe-side .big{width:100%;aspect-ratio:3/4;object-fit:cover;border-radius:8px;display:block;background:#141a1b;cursor:zoom-in}' +
    '.sfe-side .th{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin-top:8px}.sfe-side .th img{width:100%;aspect-ratio:1/1;object-fit:cover;border-radius:6px;cursor:pointer;border:2px solid transparent;display:block}' +
    '.sfe-side .th img.on{border-color:#7fd4a2}.sfe-side .lab{font-size:12px;opacity:.7;margin:10px 0 2px}.sfe-side .none{font-size:13px;opacity:.6;padding:30px 0;text-align:center}' +
    '@media(max-width:760px){.sfe-cols{flex-direction:column-reverse}.sfe-side{position:static;flex:none;width:100%;box-sizing:border-box}.sfe-side .big{aspect-ratio:4/3}}';
  function ensureCss() {
    if (document.getElementById('sfe-css')) return;
    var st = document.createElement('style'); st.id = 'sfe-css'; st.textContent = CSS; document.head.appendChild(st);
  }

  // 通用編輯視窗。opts: {title, hint, fields:[{key,label,type,value,options,rows,placeholder,onChange}], html, saveLabel, onSave(values), extra:[{label,cls,onClick(close)}]}
  function modal(opts) {
    ensureCss();
    var back = document.createElement('div'); back.className = 'sfe-back';
    var fields = (opts.fields || []).map(function (f) {
      var id = 'sfe-' + f.key, ctl;
      if (f.type === 'area') ctl = '<textarea id="' + id + '" rows="' + (f.rows || 8) + '" placeholder="' + esc(f.placeholder || '') + '">' + esc(f.value || '') + '</textarea>';
      else if (f.type === 'select') ctl = '<select id="' + id + '">' + f.options.map(function (o) {
        var v = typeof o === 'string' ? o : o.value, t = typeof o === 'string' ? o : o.text;
        return '<option value="' + esc(v) + '"' + (v === f.value ? ' selected' : '') + '>' + esc(t) + '</option>'; }).join('') + '</select>';
      else ctl = '<input id="' + id + '" type="' + (['password', 'email', 'number', 'datetime-local'].indexOf(f.type) >= 0 ? f.type : 'text') + '"' + (f.type === 'number' ? ' min="0" step="1" inputmode="numeric"' : '') + ' value="' + esc(f.value || '') + '" placeholder="' + esc(f.placeholder || '') + '">';
      return '<div class="sfe-f"><label for="' + id + '">' + esc(f.label) + '</label>' + ctl + '</div>';
    }).join('');
    back.innerHTML = '<div class="sfe-box' + (opts.side != null ? ' sfe-has-side' : '') + '" role="dialog" aria-modal="true">' + (opts.side != null ? '<div class="sfe-cols"><div class="sfe-main">' : '') + '<h3>' + esc(opts.title) + '</h3>' +
      (opts.hint ? '<p class="sfe-hint">' + esc(opts.hint) + '</p>' : '') + fields + (opts.html || '') +
      '<div class="sfe-row">' + (opts.onSave ? '<button class="sfe-btn pri" data-k="save">' + esc(opts.saveLabel || '儲存') + '</button>' : '') +
      '<button class="sfe-btn" data-k="cancel">' + (opts.onSave && !opts.keepOpen ? '取消' : '關閉') + '</button>' +
      (opts.extra || []).map(function (x, i) { return '<button class="sfe-btn ' + (x.cls || '') + '" data-x="' + i + '">' + esc(x.label) + '</button>'; }).join('') +
      '</div><div class="sfe-err" role="alert"></div>' + (opts.side != null ? '</div><aside class="sfe-side">' + opts.side + '</aside></div>' : '') + '</div>';   // side:右邊的窗格(例:來源 · 母株的照片預覽)
    document.body.appendChild(back);
    var err = back.querySelector('.sfe-err');
    function close() { document.removeEventListener('keydown', onKey); if (back.parentNode) back.parentNode.removeChild(back); }
    function tryClose() { if (!opts.beforeClose || opts.beforeClose() !== false) close(); }   // 有沒存的內容時先問
    function onKey(e) { if (e.key === 'Escape') tryClose(); }
    document.addEventListener('keydown', onKey);
    function values() { var v = {}; (opts.fields || []).forEach(function (f) { v[f.key] = back.querySelector('#sfe-' + f.key).value; }); return v; }
    function busy(on) { [].forEach.call(back.querySelectorAll('button'), function (b) { b.disabled = on; }); }
    function fail(e) { busy(false); err.textContent = (e && e.message) || '儲存失敗'; }
    (opts.fields || []).forEach(function (f) {
      if (f.onChange) back.querySelector('#sfe-' + f.key).addEventListener('change', function (ev) { f.onChange(ev.target.value, back); });
    });
    back.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('button') : null;
      if (!b) return;
      if (b.getAttribute('data-k') === 'cancel') return tryClose();
      if (b.getAttribute('data-k') === 'save') {
        err.textContent = ''; busy(true);
        Promise.resolve().then(function () { return opts.onSave(values()); }).then(function () {
          if (!opts.keepOpen) return close();
          busy(false); err.className = 'sfe-err sfe-ok'; err.textContent = '已儲存 ✓';   // 儲存後視窗留著,選項停在原本那一格
          clearTimeout(back._okT); back._okT = setTimeout(function () { if (err.textContent === '已儲存 ✓') err.textContent = ''; }, 2500);
        }, function (e) { err.className = 'sfe-err'; fail(e); });
        return;
      }
      var xi = b.getAttribute('data-x');
      if (xi !== null && opts.extra && opts.extra[xi]) {
        err.textContent = ''; busy(true);
        Promise.resolve().then(function () { return opts.extra[xi].onClick(close); }).then(function () { busy(false); }, fail);
        return;
      }
      if (opts.onClick) { err.textContent = ''; Promise.resolve().then(function () { return opts.onClick(b, close); }).catch(fail); }
    });
    var first = back.querySelector('textarea,input,select'); if (first) first.focus();
    return { el: back, close: close };
  }

  function needKey(plant) { if (!plant || !plant.key) throw new Error('目前是離線備援資料(讀不到資料庫),暫時不能編輯。'); }
  // 寫入後確認真的有改到(RLS 擋下時 PATCH 會回空陣列而不是錯誤)
  function mustHit(rows) { if (!rows || !rows.length) throw new Error('沒有改到任何資料(可能不是管理者帳號,或這筆資料已不存在)。'); return rows; }
  var UPSERT = 'resolution=merge-duplicates,return=representation';

  function note(plant, done) {
    needKey(plant);
    var cur = (window.PLANT_NOTES && window.PLANT_NOTES[plant.name]) || '';
    modal({
      title: '編輯介紹:' + plant.name,
      hint: '語法:**粗體**、***斜體(通常放學名)***;直接按 Enter 換行。',
      fields: [{ key: 'body', label: '植物介紹', type: 'area', rows: 16, value: cur }],
      onSave: function (v) {
        return A.api('POST', 'plant_notes?on_conflict=plant_key', [{ plant_key: plant.key, body: v.body, web_edited: true }], UPSERT)
          .then(mustHit).then(function () {
            window.PLANT_NOTES = window.PLANT_NOTES || {}; window.PLANT_NOTES[plant.name] = v.body;
            if (done) done();
          });
      }
    });
  }

  // startLabel:從後台收件匣打開時,先停在缺資料的那個個體(例 '#02')
  function sources(plant, indiv, done, startLabel) {
    needKey(plant);
    var ivs = (plant.individuals || []).length ? (window.SWF && window.SWF.sortIndivs ? window.SWF.sortIndivs([{ individuals: plant.individuals.slice() }])[0].individuals : plant.individuals) : [{ label: '' }];   // 還沒有個體(空資料夾)也能先填,存在「無編號」這一格
    if (indiv && ivs.indexOf(indiv) < 0) ivs = [indiv];          // 從植物頁開(指定個體)時只編這一個
    var cur = indiv || ivs.filter(function (iv) { return startLabel && (iv.label || '') === startLabel; })[0] || ivs[0];
    function cell(iv) { return (window.PLANT_SOURCES && window.PLANT_SOURCES[plant.name] && window.PLANT_SOURCES[plant.name][iv.label || '']) || {}; }
    function val(iv) { var s = cell(iv); return { source: s.driveSource || s.source || '', mother: s.driveMother || s.mother || '' }; }   // 顯示目前生效的文字(Drive 的優先),改了就整段換掉
    // 多個個體一起填:切換個體時先把目前這格的內容暫存(drafts),最後按一次「儲存」全部一起存
    var drafts = {}, M = null;
    function box() { return M && M.el; }
    function shown(i) { return drafts[i] || val(ivs[i]); }
    function stash() {
      var b = box(); if (!b) return;
      var i = ivs.indexOf(cur), x = { source: b.querySelector('#sfe-source').value, mother: b.querySelector('#sfe-mother').value }, base = val(cur);
      if (x.source !== base.source || x.mother !== base.mother) drafts[i] = x; else delete drafts[i];
      mark();
    }
    function nDirty() { return Object.keys(drafts).length; }
    function focusSource() {                                      // 游標放到「來源」欄最後面
      var b = box(), t = b && b.querySelector('#sfe-source');
      if (!t || !t.focus) return;
      t.focus(); if (t.setSelectionRange) { var n = (t.value || '').length; t.setSelectionRange(n, n); }
    }
    function mark() {
      var b = box(); if (!b) return;
      var sel = b.querySelector('#sfe-iv');
      if (sel && sel.options) [].forEach.call(sel.options, function (o) { o.textContent = labelOf(ivs[+o.value]) + (drafts[o.value] ? '  ●未儲存' : ''); });
      var btn = b.querySelector('[data-k="save"]'), n = nDirty();
      if (btn) btn.textContent = n > 1 ? '儲存(' + n + ' 個個體)' : '儲存';
    }
    // 右邊窗格:目前這個個體的照片(大圖 + 最近的時間軸照片 + 母株照),點小圖換大圖、點大圖開原圖
    function sideHtml(iv) {
      var tl = (iv.timeline || []).filter(function (t) { return t.photo; }).slice().sort(function (a, b) { return (b.date || '').localeCompare(a.date || ''); });
      var main = iv.cover || (tl[0] && tl[0].photo) || (plant.cover && !(plant.individuals || []).length ? plant.cover : '');
      var mom = (iv.mother || []).slice(0, 4);
      var h = '<h4>' + esc(labelOf(iv)) + '</h4>';
      if (!main && !mom.length) return h + '<div class="none">這個個體還沒有照片</div>';
      if (main) h += '<img class="big" data-full="' + esc(main) + '" src="' + thumb(main, 600) + '" alt="" loading="lazy">';
      if (tl.length > 1) h += '<div class="lab">時間軸(最新在前,共 ' + tl.length + ' 張)</div><div class="th">' + tl.slice(0, 8).map(function (t) {
        return '<img src="' + thumb(t.photo, 200) + '" data-big="' + esc(t.photo) + '" title="' + esc(t.date || '') + '" alt="" loading="lazy"' + (t.photo === main ? ' class="on"' : '') + '>'; }).join('') + '</div>';
      if (mom.length) h += '<div class="lab">母株照(只有你看得到,除非設成公開)</div><div class="th">' + mom.map(function (m) {
        return '<img src="' + thumb(m, 200) + '" data-big="' + esc(m) + '" alt="" loading="lazy">'; }).join('') + '</div>';
      return h;
    }
    function renderSide() { var b = box(), sd = b && b.querySelector('.sfe-side'); if (sd) sd.innerHTML = sideHtml(cur); }
    var v0 = shown(ivs.indexOf(cur)), fields = [];
    if (!indiv && ivs.length > 1) fields.push({ key: 'iv', label: '個體(可以一個一個切換填寫,最後按一次「儲存」全部一起存)', type: 'select', value: String(ivs.indexOf(cur)),
      options: ivs.map(function (iv, i) { return { value: String(i), text: labelOf(iv) }; }),
      onChange: function (i, b) {
        stash();                                                  // 先記住剛剛那格(還沒存)
        cur = ivs[+i]; var x = shown(+i), m = b.querySelector('.sfe-err'); if (m) m.textContent = '';
        b.querySelector('#sfe-source').value = x.source; b.querySelector('#sfe-mother').value = x.mother;
        renderSide();                                             // 右邊換成這個個體的照片
        focusSource();                                            // 選好個體 → 游標直接在「來源」欄,不用再點
      } });
    fields.push({ key: 'source', label: '來源 / 購買資訊(跟誰買、在哪買、價格、日期…)', type: 'area', rows: 4, value: v0.source });
    fields.push({ key: 'mother', label: '母株(母本資訊)', type: 'area', rows: 4, value: v0.mother });
    M = modal({
      keepOpen: true,   // 儲存後不關視窗,方便接著改
      side: sideHtml(cur),
      title: '來源 · 母株:' + plant.name + (indiv ? ' ' + (indiv.label || '') : ''),
      hint: '🔒 這些文字只有你登入後看得到,訪客看不到。\n存檔後,下次同步會一起寫回雲端硬碟:有「母株」資料夾的 .txt 就改寫那份 .txt,沒有就寫進資料夾的「說明」(爬蟲寫進資料夾裡的 .txt「來源:」那行)。',
      fields: fields,
      beforeClose: function () { stash(); return !nDirty() || window.confirm('還有 ' + nDirty() + ' 個個體改了沒有儲存,確定要關閉嗎?'); },
      onSave: function () {
        stash();
        var idx = Object.keys(drafts);
        if (!idx.length) return Promise.resolve();
        // 只存在資料庫(只有管理者讀得到),不寫回任何公開檔案;改過的個體一次送出
        var rows = idx.map(function (i) { return { plant_key: plant.key, label: ivs[+i].label || '', source: drafts[i].source.trim(), mother: drafts[i].mother.trim(), web_edited: true }; });
        return A.api('POST', 'sources?on_conflict=plant_key,label', rows, UPSERT).then(mustHit).then(function () {
          var S = window.PLANT_SOURCES = window.PLANT_SOURCES || {};
          rows.forEach(function (row, k) {
            var o = (S[plant.name] = S[plant.name] || {})[row.label] = Object.assign({}, cell(ivs[+idx[k]]));
            o.source = row.source; o.mother = row.mother; o.driveSource = row.source; o.driveMother = row.mother;   // 同步寫回 Drive 前先顯示新的
          });
          drafts = {}; mark();
          var x = val(cur), b = box();                             // 存的時候前後空白會被拿掉,畫面跟著更新
          if (b) { b.querySelector('#sfe-source').value = x.source; b.querySelector('#sfe-mother').value = x.mother; }
          if (done) done();
        });
      }
    });
    if (M && M.el) ['#sfe-source', '#sfe-mother'].forEach(function (q) {
      var t = M.el.querySelector(q); if (t && t.addEventListener) t.addEventListener('input', function () { stash(); });
    });
    var sideEl = M && M.el && M.el.querySelector('.sfe-side');
    if (sideEl && sideEl.addEventListener) sideEl.addEventListener('click', function (e) {   // 右邊照片:點小圖換大圖,點大圖開原圖
      var t = e.target; if (!t || !t.getAttribute) return;
      var big = t.getAttribute('data-big'), full = t.getAttribute('data-full');
      if (big) { var sd = sideEl, im = sd.querySelector('.big');
        if (im) { im.src = thumb(big, 600); im.setAttribute('data-full', big); }
        [].forEach.call(sd.querySelectorAll('.th img'), function (x) { x.className = x === t ? 'on' : ''; }); }
      else if (full) window.open(thumb(full, 2000), '_blank', 'noopener');
    });
    focusSource();                                                // 一打開就可以直接打字
  }

  // ---------- 來源 · 母株文字(只有管理者讀得到)----------
  function loadSources(plants) {
    if (!A || !A.session()) return Promise.resolve(false);
    return A.api('GET', 'sources?select=*&order=plant_key.asc,label.asc&limit=5000').then(function (rows) {
      var name = {}; (plants || []).forEach(function (p) { if (p.key) name[p.key] = p.name; });
      var S = {};
      (rows || []).forEach(function (r) {
        var nm = name[r.plant_key]; if (!nm) return;
        (S[nm] = S[nm] || {})[r.label || ''] = { source: r.source || '', mother: r.mother || '',   // 網站改過、還沒同步寫回 Drive → 先顯示網站的
          driveSource: r.web_edited ? r.source || '' : r.drive_source || '', driveMother: r.web_edited ? r.mother || '' : r.drive_mother || '' };
      });
      var changed = JSON.stringify(S) !== JSON.stringify(window.PLANT_SOURCES || {});
      window.PLANT_SOURCES = S;
      return changed;
    }, function () { return false; });
  }

  // ---------- 母株照片公開開關 ----------
  function loadMothers(plants) {
    if (!A || !A.session()) return Promise.resolve(false);
    return A.api('GET', 'photos?select=drive_id,individual_id,sort&kind=eq.mother&order=individual_id.asc,sort.asc,drive_id.asc&limit=5000').then(function (rows) {
      var by = {}; (rows || []).forEach(function (r) { (by[r.individual_id] = by[r.individual_id] || []).push(r.drive_id); });
      var changed = false;
      (plants || []).forEach(function (p) {
        (p.individuals || []).forEach(function (iv) {
          if (!iv.id) return;
          var want = by[iv.id] || [], have = iv.mother || [];
          if (want.join() !== have.join()) { changed = true; if (want.length) iv.mother = want; else delete iv.mother; }
        });
        if (p.key && p.category !== '日記') {                     // 植物層共用母株(隱藏個體 M-<代碼>)
          var sw = by['M-' + p.key] || [], sm = p.sharedMother;
          if (sw.length && !sm) { p.sharedMother = { id: 'M-' + p.key, label: '共用母株', mother: sw, motherPublic: false }; changed = true; }
          else if (sm && sw.join() !== (sm.mother || []).join()) { sm.mother = sw; changed = true; }
        }
      });
      return changed;
    }, function () { return false; });
  }
  function setMotherPublic(indivs, on) {
    var ids = (indivs || []).filter(function (iv) { return iv && iv.id; }).map(function (iv) { return iv.id; });
    if (!ids.length) return Promise.resolve([]);
    var chunks = [];
    for (var i = 0; i < ids.length; i += 80) chunks.push(ids.slice(i, i + 80));
    return Promise.all(chunks.map(function (c) {
      return A.api('PATCH', 'individuals?id=in.(' + c.map(function (v) { return enc('"' + v + '"'); }).join(',') + ')',
        { mother_public: !!on, web_edited: true }, 'return=representation');
    })).then(function (res) {
      var n = res.reduce(function (s, r) { return s + ((r && r.length) || 0); }, 0);
      if (n !== ids.length) throw new Error('只改到 ' + n + ' / ' + ids.length + ' 個個體(可能不是管理者帳號)。');
      indivs.forEach(function (iv) { if (on) iv.motherPublic = true; else delete iv.motherPublic; });
      return ids;
    }, function (e) {
      if (/mother_public/.test((e && e.message) || '')) throw new Error('資料庫還沒升級,請先在 Supabase 執行 swf_007_mother_visibility.sql。');
      throw e;
    });
  }

  function photoNote(entry, done) {
    if (!entry || !entry.photo) throw new Error('找不到這張照片。');
    modal({
      title: '照片說明', hint: '會顯示在這張照片下方。語法:**粗體**;直接按 Enter 換行。留空 = 不顯示。',
      fields: [{ key: 'note', label: '說明(拍攝當下的狀況、尺寸、換盆、開花、用了什麼介質…)', type: 'area', rows: 6, value: entry.note || '' }],
      onSave: function (v) {
        var note = v.note.replace(/\r/g, '').replace(/\s+$/, '').replace(/^\s*\n/, '');
        if (note.length > 2000) throw new Error('說明太長了(最多 2000 字)。');
        return A.api('PATCH', 'photos?drive_id=eq.' + enc(entry.photo), { note: note, web_edited: true }, 'return=representation').then(mustHit).then(function () {
          entry.note = note;
          if (done) done();
        }, function (e) {
          if (/web_edited/.test((e && e.message) || '')) throw new Error('資料庫還沒升級,請先在 Supabase 執行 swf_006_photo_notes.sql。');
          throw e;
        });
      }
    });
  }

  // 日記:某一天的文字(那天每張照片的 note 都是這段文字);存在資料庫並標 web_edited,同步時寫回 Drive 的 .txt / 日期資料夾說明
  function diaryNote(date, entries, done) {
    if (!date || !entries || !entries.length) throw new Error('這一天沒有照片,沒辦法存日記文字。');
    var cur = ''; entries.forEach(function (e) { if (!cur && e.note) cur = e.note; });
    modal({
      title: '日記:' + date, hint: '🔒 日記設成私人時只有你看得到。存檔後,下次同步會寫回雲端硬碟:那天的資料夾有 .txt 就改寫它,沒有就寫進日期資料夾的「說明」。',
      fields: [{ key: 'note', label: '這一天的日記', type: 'area', rows: 10, value: cur }],
      onSave: function (v) {
        var note = v.note.replace(/\r/g, '').replace(/\s+$/, '').replace(/^\s*\n/, '');
        if (note.length > 5000) throw new Error('日記太長了(最多 5000 字)。');
        return A.api('PATCH', 'photos?individual_id=eq.DIARY-000&date=eq.' + enc(date), { note: note, web_edited: true }, 'return=representation').then(mustHit).then(function () {
          entries.forEach(function (e) { e.note = note; });
          if (done) done();
        });
      }
    });
  }

  // photo = '' → 還原預設(不鎖定、顯示最新的照片)
  function setCover(plant, indiv, photo, scope, done) {
    needKey(plant);
    var p = scope === 'plant' && !photo
      ? A.api('PATCH', 'plants?key=eq.' + enc(plant.key), { cover: '', cover_locked: false, web_edited: true }, 'return=representation')
          .then(mustHit).then(function () { plant.cover = ''; delete plant.coverLocked; })
      : scope === 'plant'
      ? A.api('PATCH', 'plants?key=eq.' + enc(plant.key), { cover: photo, cover_locked: true, web_edited: true }, 'return=representation')
          .then(mustHit).then(function () { plant.cover = photo; plant.coverLocked = true; })
      : A.api('PATCH', 'individuals?id=eq.' + enc(indiv.id), { cover: photo, web_edited: true }, 'return=representation')
          .then(mustHit).then(function () { indiv.cover = photo; });
    return p.then(function () { if (done) done(); });
  }

  function coverPicker(plant, done) {
    needKey(plant);
    function newest(ivs) { var b = null; ivs.forEach(function (x) { (x.timeline || []).forEach(function (t) { if (t.photo && !t.video && (!b || String(t.date) >= String(b.date))) b = t; }); }); return b ? b.photo : ''; }
    function html() {
      var pc = plant.coverLocked ? plant.cover : newest(plant.individuals || []);      // 目前實際顯示的植物封面
      return (plant.individuals || []).map(function (iv, i) {
        var ph = (iv.timeline || []).filter(function (t) { return !t.video; }).slice().sort(function (a, b) { return (b.date || '').localeCompare(a.date || ''); });   // 影片不能當封面
        if (!ph.length) return '';
        return '<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:14px 0 6px"><p class="sfe-sub" style="margin:0">' + esc(labelOf(iv)) + '</p>' +
          (iv.id && iv.cover ? '<button class="sfe-btn" data-reset="indiv" data-iv="' + i + '">個體封面還原預設</button>' : '') + '</div>' +
          '<div class="sfe-grid">' + ph.map(function (t) {
          return '<div class="sfe-ph"><img loading="lazy" src="' + esc(thumb(t.photo)) + '" alt=""><div><span>' + esc(t.date || '') +
            (pc === t.photo ? ' <span class="cur">植物封面' + (plant.coverLocked ? '' : '(預設)') + '</span>' : '') +
            ((iv.cover || newest([iv])) === t.photo ? ' <span class="cur">個體封面' + (iv.cover ? '' : '(預設)') + '</span>' : '') + '</span>' +
            '<button class="sfe-btn" data-ph="' + esc(t.photo) + '" data-iv="' + i + '" data-scope="plant">設為植物封面</button>' +
            (iv.id ? '<button class="sfe-btn" data-ph="' + esc(t.photo) + '" data-iv="' + i + '" data-scope="indiv">設為個體封面</button>' : '') +
            '</div></div>';
        }).join('') + '</div>';
      }).join('') || '<p class="sfe-hint">這株還沒有照片。</p>';
    }
    function resetBar() {
      return '<div class="sfe-row" style="margin:0 0 14px">' +
        '<button class="sfe-btn" data-reset="plant"' + (plant.coverLocked ? '' : ' disabled') + '>植物封面還原預設(最新照片)</button>' +
        '</div><p class="sfe-hint" style="margin-top:-6px">' + (plant.coverLocked ? '植物封面:你選的(已鎖定)' : '植物封面:預設 · 自動顯示最新的照片') + '</p>';
    }
    var m = modal({
      title: '選封面:' + plant.name, hint: '選了之後會鎖定;按「還原預設」就回到自動顯示最新的照片。', html: '<div id="sfe-cov">' + resetBar() + html() + '</div>',
      onClick: function (b) {
        var rs = b.getAttribute('data-reset');
        if (rs) return setCover(plant, rs === 'indiv' ? plant.individuals[+b.getAttribute('data-iv')] : null, '', rs, function () {
          m.el.querySelector('#sfe-cov').innerHTML = resetBar() + html(); if (done) done();
        });
        var ph = b.getAttribute('data-ph'); if (!ph) return;
        return setCover(plant, plant.individuals[+b.getAttribute('data-iv')], ph, b.getAttribute('data-scope'), function () {
          m.el.querySelector('#sfe-cov').innerHTML = resetBar() + html(); if (done) done();
        });
      }
    });
  }

  // ---------- 私人知識庫(admin_only):只存在資料庫,只有管理者讀得到 ----------
  var priv = { ok: false, cats: [], arts: [] };
  function privCats() { return priv.cats.slice(); }
  function mergePrivate() {
    if (!window.SF_KNOWLEDGE && !window.SF_KNOWLEDGE_CATS && !priv.arts.length && !priv.cats.length) return;   // 知識庫還沒載入、也沒有私人內容 → 不要先放空陣列(會讓 app.js 以為已經載過)
    var K = (window.SF_KNOWLEDGE || []).filter(function (x) { return !x.adminOnly; });
    var ids = {}; priv.arts.forEach(function (a) { ids[a.id] = 1; });
    K = K.filter(function (x) { return !ids[x.id]; }).concat(priv.arts);
    var old = window.SF_KNOWLEDGE_PRIVATE_CATS || [];
    var C = (window.SF_KNOWLEDGE_CATS || []).filter(function (c) { return old.indexOf(c) < 0 && priv.cats.indexOf(c) < 0; }).concat(priv.cats);
    window.SF_KNOWLEDGE = K; window.SF_KNOWLEDGE_CATS = C; window.SF_KNOWLEDGE_PRIVATE_CATS = priv.cats.slice();
  }
  function clearPrivate() {
    var had = priv.arts.length || priv.cats.length;
    priv = { ok: false, cats: [], arts: [] }; mergePrivate();
    return !!had;
  }
  function privArt(r) {
    var o = { id: r.id, cat: r.cat, group: r.grp || '', title: r.title, lead: r.lead || '', body: r.body || [], adminOnly: true };
    if (r.short) o.short = r.short; if (r.img) o.img = r.img; if (r.img_credit) o.imgCredit = r.img_credit;
    return o;
  }
  function loadPrivate() {
    if (!A || !A.session()) return Promise.resolve(clearPrivate());
    return Promise.all([
      A.api('GET', 'article_cats?select=name,sort&admin_only=eq.true&order=sort.asc,name.asc'),
      A.api('GET', 'articles?select=id,cat,grp,title,lead,body,img,img_credit,short,sort&admin_only=eq.true&is_public=eq.true&order=sort.asc,id.asc&limit=1000')
    ]).then(function (r) {
      var sig = JSON.stringify([priv.cats, priv.arts]);
      priv = { ok: true, cats: (r[0] || []).map(function (c) { return c.name; }), arts: (r[1] || []).map(privArt) };
      mergePrivate();
      return sig !== JSON.stringify([priv.cats, priv.arts]);
    }, function () { return false; });   // 資料庫還沒有 admin_only 欄位(尚未執行 swf_003)→ 當作沒有私人內容
  }

  function article(a, done) {
    var isNew = !a, cats = window.SF_KNOWLEDGE_CATS || [], pc = privCats();
    a = a || { id: '', cat: cats[0] || '', group: '鹿角蕨', title: '', lead: '', body: [], img: '', short: '' };
    modal({
      title: isNew ? '新增文章' : '編輯文章',
      hint: '內文一行一段。「# 小標」是小標題,「• 文字」是條列,空一行是段落留白,\n「!img 圖片路徑或 Drive 檔案 ID|圖說」是插圖(連續兩行會並排)。\n表格:每行寫「| 欄 | 欄 | 欄 |」,第一行是表頭。提示框:「!note 文字」「!good 文字」「!bad 文字」。\n**粗體**、[[標籤]]。',
      fields: [
        { key: 'title', label: '標題', value: a.title },
        { key: 'lead', label: '導言(列表上顯示的一兩句話)', type: 'area', rows: 2, value: a.lead },
        { key: 'cat', label: '分類', type: 'select', value: a.cat, options: cats.map(function (c) { return { value: c, text: pc.indexOf(c) >= 0 ? '🔒 ' + c + '(私人分類)' : c }; }) }
      ].concat(priv.ok ? [{ key: 'vis', label: '誰看得到(私人分類裡的文章一律是私人)', type: 'select', value: a.adminOnly ? 'private' : 'public',
          options: [{ value: 'public', text: '公開:所有訪客' }, { value: 'private', text: '🔒 私人:只有我登入後看得到(不會寫進公開檔案)' }] }] : []).concat([
        { key: 'group', label: '植物類別(知識庫上方的篩選,例:鹿角蕨、仙人掌、塊根、介質)', value: a.group || '' },
        { key: 'body', label: '內文', type: 'area', rows: 18, value: (a.body || []).join('\n') },
        { key: 'img', label: '封面圖(Drive 檔案 ID 或網址;可留空)', value: a.img || '' }
      ]).concat(a.cat === '介質介紹' || isNew ? [{ key: 'short', label: '介質名稱(只有「介質介紹」需要;要和 Drive 介質子資料夾同名)', value: a.short || '' }] : []),
      onSave: function (v) {
        if (!v.title.trim()) throw new Error('請輸入標題');
        var isPriv = priv.ok && (v.vis === 'private' || pc.indexOf(v.cat) >= 0);
        // 私人文章不寫回檔案 → 不用標 web_edited;但「公開改私人」要標,讓每日匯出把它從 knowledge.js 拿掉
        var row = { id: a.id || ('w' + Date.now().toString(36)), cat: v.cat, grp: v.group.trim(), title: v.title.trim(), lead: v.lead.trim(),
          body: v.body.replace(/\r/g, '').split('\n'), img: v.img.trim(), short: (v.short || a.short || '').trim(), is_public: true,
          web_edited: !(isPriv && (isNew || a.adminOnly)) };
        if (priv.ok) row.admin_only = isPriv;
        if (row.img !== (a.img || '')) row.img_credit = '';
        var pre = isNew
          ? A.api('GET', 'articles?select=sort&order=sort.desc&limit=1' + (priv.ok ? '&admin_only=eq.' + isPriv : '')).then(function (r) {
              row.sort = ((r && r[0] && r[0].sort) || (isPriv ? 9000 : 0)) + 1; })
          : Promise.resolve();
        return pre.then(function () { return A.api('POST', 'articles?on_conflict=id', [row], UPSERT); }).then(mustHit).then(function () {
          var o = { id: row.id, cat: row.cat, group: row.grp, title: row.title, lead: row.lead, body: row.body };
          if (row.short) o.short = row.short; if (row.img) o.img = row.img;
          if (a.imgCredit && row.img === (a.img || '')) o.imgCredit = a.imgCredit;
          if (isPriv) o.adminOnly = true;
          priv.arts = priv.arts.filter(function (x) { return x.id !== row.id; });
          if (isPriv) priv.arts.push(o);
          var K = window.SF_KNOWLEDGE = window.SF_KNOWLEDGE || [];
          var i = K.map(function (x) { return x.id; }).indexOf(row.id);
          if (i >= 0) K[i] = o; else K.push(o);
          if (done) done(o);
        });
      }
    });
  }

  function removeArticle(a, done) {
    var isPriv = !!a.adminOnly;
    modal({
      title: '刪除文章?',
      hint: isPriv ? '「' + a.title + '」是私人文章,只存在資料庫:按下後會直接刪除,無法復原。'
                   : '「' + a.title + '」會立刻從網站隱藏;明天凌晨自動整理時會從檔案正式移除。',
      extra: [{ label: '確定刪除', cls: 'danger', onClick: function (close) {
        var req = isPriv
          ? A.api('DELETE', 'articles?id=eq.' + enc(a.id) + '&admin_only=eq.true', null, 'return=representation')
          : A.api('PATCH', 'articles?id=eq.' + enc(a.id), { is_public: false, web_edited: true }, 'return=representation');
        return req.then(mustHit).then(function () {
          priv.arts = priv.arts.filter(function (x) { return x.id !== a.id; });
          window.SF_KNOWLEDGE = (window.SF_KNOWLEDGE || []).filter(function (x) { return x.id !== a.id; });
          close(); if (done) done();
        });
      } }]
    });
  }

  // 同分類內上移 / 下移:和相鄰那篇交換 sort。回傳 Promise<boolean>(到頂 / 到底時 false)
  function moveArticle(a, dir, done) {
    var K = window.SF_KNOWLEDGE || [];
    var same = K.filter(function (x) { return x.cat === a.cat; });
    var b = same[same.map(function (x) { return x.id; }).indexOf(a.id) + dir];
    if (!b || !a.id) return Promise.resolve(false);
    return A.api('GET', 'articles?select=id,sort&id=in.(' + [a.id, b.id].map(function (v) { return enc('"' + v + '"'); }).join(',') + ')').then(function (rows) {
      var s = {}; (rows || []).forEach(function (r) { s[r.id] = r.sort; });
      if (!(a.id in s) || !(b.id in s)) throw new Error('找不到這篇文章(可能剛被刪除),請重新整理。');
      var sa = s[b.id], sb = s[a.id];
      if (sa === sb) sa = sb + dir;          // 兩篇排序值剛好一樣:直接往要去的方向挪一格
      // 私人文章不寫回檔案,不用標 web_edited;公開文章要標,每日匯出才會把新順序寫回 knowledge.js
      return A.api('PATCH', 'articles?id=eq.' + enc(a.id), { sort: sa, web_edited: !a.adminOnly }, 'return=representation').then(mustHit).then(function () {
        return A.api('PATCH', 'articles?id=eq.' + enc(b.id), { sort: sb, web_edited: !b.adminOnly }, 'return=representation').then(mustHit).then(null, function (e) {
          // 第二筆沒寫成:把第一筆改回去,避免兩篇卡在同一個排序值
          return A.api('PATCH', 'articles?id=eq.' + enc(a.id), { sort: sb }, 'return=minimal').then(function () { throw e; }, function () { throw e; });
        });
      });
    }).then(function () {
      var ia = K.indexOf(a), ib = K.indexOf(b);
      if (ia >= 0 && ib >= 0) { K[ia] = b; K[ib] = a; }
      if (done) done();
      return true;
    });
  }

  function about(done) {
    modal({
      title: '編輯關於頁',
      hint: '一行文字 = 頁面上一行;空一行 = 段落留白;開頭是「—」的那行會當成署名。',
      fields: [
        { key: 'lines', label: '內文', type: 'area', rows: 22, value: (window.SF_ABOUT || []).join('\n') },
        { key: 'font', label: '字型樣式表網址(留空 = 用網站預設字型;不確定就不要動)', value: window.SF_ABOUT_FONT || '' }
      ],
      onSave: function (v) {
        var arr = v.lines.replace(/\r/g, '').split('\n').map(function (l) { return l.replace(/\s+$/, ''); });
        while (arr.length && arr[arr.length - 1] === '') arr.pop();
        while (arr.length && arr[0] === '') arr.shift();
        if (!arr.length) throw new Error('內文不能是空的');
        var f = v.font.trim();
        if (f && !/^https:\/\//.test(f)) throw new Error('字型網址要以 https:// 開頭');
        return A.api('POST', 'about?on_conflict=id', [{ id: 1, lines: arr, font: f, web_edited: true }], UPSERT).then(mustHit).then(function () {
          window.SF_ABOUT = arr; window.SF_ABOUT_FONT = f;
          if (done) done();
        });
      }
    });
  }

  // ---------- 競標(管理者)----------
  function localInput(d) { function z(n) { return ('0' + n).slice(-2); } return d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate()) + 'T' + z(d.getHours()) + ':' + z(d.getMinutes()); }
  function ivText(iv) { return (iv.label || '無編號') + (iv.name ? ' ' + iv.name : '') + '(' + iv.id + ')'; }
  function withIds(p) { return (p.individuals || []).filter(function (iv) { return iv.id; }); }
  function aucError(e) {
    var m = (e && e.message) || '';
    if (/uq_swf_auction_open/.test(m)) return new Error('這個個體已經有一場還沒結束的競標。');
    if (/Could not find the (table|function)|does not exist/i.test(m)) return new Error('資料庫還沒有競標功能,請先在 Supabase 執行 swf_005_auctions.sql。');
    return e;
  }
  function auction(ctx, done) {
    ctx = ctx || {};
    var row = ctx.row || null, plant = ctx.plant || null, indiv = ctx.indiv || null, fields = [];
    var pick = (!row && !plant) ? (ctx.plants || []).filter(function (p) { return p.key && withIds(p).length; }) : null;
    if (!row) {
      if (pick) {
        if (!pick.length) throw new Error('沒有可以競標的個體。');
        plant = pick[0];
        fields.push({ key: 'plant', label: '植物', type: 'select', value: '0',
          options: pick.map(function (p, i) { return { value: String(i), text: p.name + (p.pid ? '(' + p.pid + ')' : '') + ' · ' + p.category }; }),
          onChange: function (i, box) {
            plant = pick[+i];
            box.querySelector('#sfe-iv').innerHTML = withIds(plant).map(function (iv) { return '<option value="' + esc(iv.id) + '">' + esc(ivText(iv)) + '</option>'; }).join('');
          } });
      } else needKey(plant);
      var ivs0 = withIds(plant);
      if (!ivs0.length) throw new Error('這株還沒有個體編號,無法競標。');
      if (!indiv || !indiv.id) indiv = ivs0[0];
      if (pick || ivs0.length > 1) fields.push({ key: 'iv', label: '個體', type: 'select', value: indiv.id, options: ivs0.map(function (iv) { return { value: iv.id, text: ivText(iv) }; }) });
    }
    var locked = !!(row && row.bid_count > 0);      // 已經有人出價:起標價不能再改
    if (!locked) fields.push({ key: 'start', label: '起標價(NT$)', type: 'number', value: row ? String(row.start_price) : '' });
    fields.push({ key: 'inc', label: '每次最低加價(NT$)', type: 'number', value: String(row ? row.min_increment : 50) });
    fields.push({ key: 'buy', label: '直購價(NT$;留空 = 不設直購。有人出到這個價就直接結標)', type: 'number', value: row && row.buy_now_price ? String(row.buy_now_price) : '' });
    if (!row) fields.push({ key: 'starts', label: '開始時間(留空 = 立刻開始)', type: 'datetime-local', value: '' });
    var d0 = new Date(Date.now() + 7 * 86400000); d0.setHours(21, 0, 0, 0);
    fields.push({ key: 'ends', label: '結標時間(結標前 5 分鐘內有人出價會自動延長 5 分鐘)', type: 'datetime-local', value: localInput(row ? new Date(row.ends_at) : d0) });
    fields.push({ key: 'note', label: '說明(尺寸、運送 / 面交、付款方式…;可留空,最多 1000 字)', type: 'area', rows: 4, value: row ? row.note || '' : '' });
    modal({
      title: row ? '修改競標:' + row.plant_name + ' ' + (row.indiv_label || '') : '開始競標' + (pick ? '' : ':' + plant.name),
      hint: row ? (locked ? '已經有 ' + row.bid_count + ' 次出價(目前 NT$ ' + row.current_price + '),起標價不能再改。' : '還沒有人出價,所有欄位都可以改。')
                : '以個體為單位。出價者要用 Google 登入;結標後到後台「競標」看得標者的 Email,自己聯絡對方(網站不收款)。',
      fields: fields, saveLabel: row ? '儲存' : '開始競標',
      onSave: function (v) {
        var start = locked ? row.start_price : (String(v.start).trim() === '' ? NaN : Math.floor(+v.start));
        var inc = Math.floor(+v.inc), buy = String(v.buy).trim() === '' ? null : Math.floor(+v.buy);
        if (isNaN(start) || start < 0) throw new Error('請輸入起標價(0 以上的整數)。');
        if (isNaN(inc) || inc < 1) throw new Error('每次最低加價至少要 1。');
        if (buy !== null && (isNaN(buy) || buy <= start)) throw new Error('直購價要高於起標價。');
        if (row && buy !== null && row.current_price != null && buy <= row.current_price) throw new Error('直購價要高於目前的出價。');
        var ends = new Date(v.ends), starts = (!row && v.starts) ? new Date(v.starts) : null;
        if (isNaN(ends)) throw new Error('請選擇結標時間。');
        if (starts && isNaN(starts)) throw new Error('開始時間的格式不對。');
        if (+ends <= Math.max(Date.now(), starts ? +starts : 0)) throw new Error('結標時間要是未來的時間,而且要在開始時間之後。');
        var note = String(v.note || '').replace(/\r/g, '').trim();
        if (note.length > 1000) throw new Error('說明太長了(最多 1000 字)。');
        var body = { note: note, min_increment: inc, buy_now_price: buy, ends_at: ends.toISOString() };
        if (!locked) body.start_price = start;
        var req;
        if (row) {
          req = A.api('PATCH', 'auctions?id=eq.' + enc(row.id), body, 'return=representation');
        } else {
          if (fields.some(function (f) { return f.key === 'iv'; })) indiv = withIds(plant).filter(function (iv) { return iv.id === v.iv; })[0] || indiv;
          body.individual_id = indiv.id; body.plant_key = plant.key; body.plant_name = plant.name;
          body.indiv_label = (indiv.label || '') + (indiv.name ? ' ' + indiv.name : '');
          if (starts) body.starts_at = starts.toISOString();
          // 先把時間已到的舊競標標成結束,同一個個體才開得了新的一場
          req = A.api('POST', 'rpc/settle_expired', {}).then(null, function () {}).then(function () { return A.api('POST', 'auctions', [body], 'return=representation'); });
        }
        return req.then(mustHit).then(function (rows) { if (done) done(rows[0]); }, function (e) { throw aucError(e); });
      }
    });
  }
  function cancelAuction(row, done) {
    modal({
      title: '取消競標?', hint: '「' + row.plant_name + ' ' + (row.indiv_label || '') + '」' + (row.bid_count ? '已經有 ' + row.bid_count + ' 次出價。' : '還沒有人出價。') + '取消後訪客就看不到這一場,出價紀錄也不再顯示。',
      extra: [{ label: '確定取消競標', cls: 'danger', onClick: function (close) {
        return A.api('PATCH', 'auctions?id=eq.' + enc(row.id), { status: 'cancelled' }, 'return=representation').then(mustHit).then(function () { close(); if (done) done(); });
      } }]
    });
  }
  function auctionBidders(row) {
    return A.api('POST', 'rpc/auction_bidders', { a_id: row.id }).then(function (list) {
      list = list || [];
      var ended = row.status === 'ended' || Date.now() >= +new Date(row.ends_at);
      modal({
        title: '出價名單:' + row.plant_name + ' ' + (row.indiv_label || ''),
        hint: list.length ? (ended ? '第一列是得標者。請用 Email 聯絡對方確認付款與取貨方式。' : '競標還在進行中,第一列是目前最高出價。') : '還沒有人出價。',
        html: list.map(function (b, i) {
          return '<div class="sfe-f" style="margin:0;padding:8px 0;border-top:1px solid rgba(255,255,255,.1)">' + (i === 0 ? '<b>' + (ended ? '得標 ' : '最高 ') + '</b>' : '') +
            'NT$ ' + Number(b.amount).toLocaleString() + ' · ' + esc(b.display_name || '(沒有設定名稱)') + ' · ' +
            (b.email ? '<a href="mailto:' + esc(b.email) + '" style="color:#7fd4a2">' + esc(b.email) + '</a>' : '(沒有 Email)') +
            '<div style="font-size:12px;opacity:.6">' + esc(new Date(b.created_at).toLocaleString()) + '</div></div>';
        }).join('')
      });
    }, function (e) { modal({ title: '讀不到出價名單', hint: (e && e.message) || '' }); });
  }

  // 登入視窗(訪客與管理者共用)。只提供 Google 登入:第一次登入會自動建立帳號,等於註冊
  function login(done, returnQuery) {
    modal({
      title: '登入', hint: '用 Google 帳號登入。第一次登入會自動建立帳號。',
      html: '<div class="sfe-row" style="margin:4px 0 6px"><button class="sfe-btn pri" data-g="1" style="width:100%">用 Google 登入</button></div>',
      onClick: function (b) { if (b.getAttribute('data-g')) A.signInWithGoogle(returnQuery); }
    });
  }
  function account(isAdmin, done) {
    var s = A.session() || { user: {} };
    modal({
      title: '帳號', hint: '已登入:' + (s.user.email || '') + (isAdmin ? '\n你是這個網站的管理者。' : ''),
      extra: (isAdmin ? [{ label: '進入後台', cls: 'pri', onClick: function () { location.href = 'admin.html'; } }] : [])
        .concat([{ label: '登出', onClick: function (close) { return A.signOut().then(function () { close(); if (done) done(); }); } }])
    });
  }

  // ---------- 日記(只存在資料庫;私人時只有管理者讀得到)----------
  function diaryIdx(plants) { for (var i = 0; i < (plants || []).length; i++) if (plants[i].category === '日記') return i; return -1; }
  function loadDiary(plants) {
    if (!A || !A.session() || !plants || !window.SWF || !window.SWF._assemble) return Promise.resolve(false);
    return Promise.all([
      A.api('GET', 'plants?select=*&key=eq.diary'),
      A.api('GET', 'individuals?select=*&plant_key=eq.diary'),
      A.api('GET', 'photos?select=*&individual_id=eq.DIARY-000&order=sort.asc,drive_id.asc&limit=10000'),
      A.api('GET', 'settings?select=key,value&key=eq.diary_public').then(null, function () { return null; })
    ]).then(function (r) {
      var was = window.SWF_DIARY_PUBLIC;
      window.SWF_DIARY_PUBLIC = (r[3] && r[3][0]) ? r[3][0].value === true : (r[3] ? false : true);   // 還沒執行 swf_011 → 當作公開
      if (!r[0] || !r[0].length) return was !== window.SWF_DIARY_PUBLIC;
      var dp = window.SWF._assemble({ plants: r[0], individuals: r[1] || [], photos: r[2] || [], categories: [] }).plants[0];
      var i = diaryIdx(plants), old = i >= 0 ? JSON.stringify(plants[i]) : '';
      if (i >= 0) plants[i] = dp; else plants.push(dp);
      return old !== JSON.stringify(dp) || was !== window.SWF_DIARY_PUBLIC;
    }, function () { return false; });
  }
  function dropDiary(plants) {
    if (window.SWF_DIARY_PUBLIC === true) return false;
    var i = diaryIdx(plants); if (i < 0) return false;
    plants.splice(i, 1); return true;
  }
  function setDiaryPublic(on) {
    return A.api('POST', 'settings', { key: 'diary_public', value: !!on, updated_at: new Date().toISOString() }, 'resolution=merge-duplicates,return=representation')
      .then(function () { window.SWF_DIARY_PUBLIC = !!on; return !!on; }, function (e) {
        if (/settings/.test((e && e.message) || '')) throw new Error('資料庫還沒升級,請先在 Supabase 執行 swf_011_diary_private.sql。');
        throw e;
      });
  }

  function ready() { return (A && window.SWF && window.SWF.enabled()) ? A.isAdmin() : Promise.resolve(false); }
  // 包一層:同步丟出的錯誤(例如離線備援)改用視窗顯示
  function safe(fn) { return function () { try { return fn.apply(null, arguments); } catch (e) { modal({ title: '無法編輯', hint: e.message }); } }; }

  window.SWFEdit = { ready: ready, modal: modal, login: login, account: account, note: safe(note), sources: safe(sources), setCover: setCover,
    coverPicker: safe(coverPicker), photoNote: safe(photoNote), diaryNote: safe(diaryNote), loadMothers: loadMothers, loadSources: loadSources, setMotherPublic: setMotherPublic, article: safe(article), removeArticle: safe(removeArticle),
    loadPrivate: loadPrivate, mergePrivate: mergePrivate, clearPrivate: clearPrivate,
    loadDiary: loadDiary, dropDiary: dropDiary, setDiaryPublic: setDiaryPublic,
    about: safe(about), moveArticle: moveArticle,
    auction: safe(auction), cancelAuction: safe(cancelAuction), auctionBidders: auctionBidders };
})();

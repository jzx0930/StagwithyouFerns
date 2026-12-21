/* ===== 植物照片牆 / 成長紀錄站 — 邏輯 ===== */
(function () {
  'use strict';

  var DEFAULT_CATS = ['鹿角蕨', '棒槌', '日記'];
  // 模型 CDN 開關:留空=用同源(GitHub Pages,本身就是 Fastly CDN)。
  // 要改用 jsDelivr:設成 'https://cdn.jsdelivr.net/gh/jzx0930/StagwithyouFerns@main/'
  // 注意:jsDelivr @main 會快取最久 7 天,還在改模型時先別開,免得看到舊檔。
  var MODEL_CDN = '';
  // 別人做的 3D 模型(CC 姓名標示授權):分類頁上方的模型下面標註作者與授權
  var MODEL_CREDITS = {
    Carnivorous: { by: 'fatimasattar', title: 'carnivorous plant', url: 'https://sketchfab.com/3d-models/carnivorous-plant-6851168e291d493fb61746245875a5f1', lic: 'CC BY 4.0', licUrl: 'https://creativecommons.org/licenses/by/4.0/' }
  };
  function modelCredit(latin) {
    var c = MODEL_CREDITS[latin]; if (!c) return '';
    return '<div class="mv-credit">3D 模型:<a href="' + c.url + '" target="_blank" rel="noopener">' + c.title + '</a> by ' + c.by +
      '(<a href="' + c.licUrl + '" target="_blank" rel="noopener">' + c.lic + '</a>)</div>';
  }

  // 社群連結(大廳底部)。要改網址/增減平台改這裡即可。
  var SOCIAL = [
    { name: 'Instagram', url: 'https://www.instagram.com/stagwithyou.ferns/',
      icon: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="3" y="3" width="18" height="18" rx="5.2"/><circle cx="12" cy="12" r="4"/><circle cx="17.4" cy="6.6" r="1.1" fill="currentColor" stroke="none"/></svg>' },
    { name: 'Threads', url: 'https://www.threads.com/@stagwithyou.ferns',
      icon: '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M17.1 11.2c-.1 0-.2-.1-.3-.1-.2-3-1.8-4.8-4.6-4.8-1.7 0-3.1.7-3.9 2.1l1.5 1c.6-.9 1.5-1.2 2.4-1.2 1.4 0 2.5 1 2.7 2.5-.6-.1-1.2-.2-1.9-.2-2.5 0-4.1 1.4-4 3.4.1 1.7 1.5 2.7 3.2 2.7 1.5 0 3-.8 3.5-2.7.3.6.5 1.3.5 1.9 0 2-1.6 4-5 4-3.1 0-5-2-5-5.7 0-3.7 1.9-5.8 5-5.8 2.2 0 4 1 4.9 3l1.6-.6C16.9 5.4 14.6 4 11.6 4 7.3 4 4.5 6.9 4.5 12s2.8 7.9 7.1 7.9c4.5 0 6.8-2.9 6.8-5.7 0-1.6-.7-2.8-1.3-3zm-4.7 3.3c-.9 0-1.5-.4-1.5-1.1 0-.7.7-1.2 2-1.2.5 0 1 .1 1.5.2-.2 1.4-1.1 2.1-2 2.1z"/></svg>' },
    { name: 'Facebook', url: 'https://www.facebook.com/profile.php?id=61562676299178',
      icon: '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M13.6 21v-7.1h2.4l.4-2.9h-2.8V9.1c0-.8.3-1.4 1.5-1.4h1.4V5.1c-.7-.1-1.5-.2-2.4-.2-2.4 0-3.9 1.4-3.9 4v2.1H7.7v2.9h2.5V21h3.4z"/></svg>' }
  ];
  var SOC = window.SWFSocial || null;   // 互動功能(瀏覽數 / 收藏 / 留言);沒有載入就是 null
  var AUC = window.SWFAuction || null;  // 競標;沒有載入就是 null
  function socialBar() {
    var about = '<span class="social-link about-link" data-act="about" role="button" tabindex="0" aria-label="關於" title="關於">關於</span>';
    var kb = '<span class="social-link about-link" data-act="knowledge" role="button" tabindex="0" aria-label="知識庫" title="知識庫">知識庫</span>' +
      '<span class="social-link about-link" data-act="care" role="button" tabindex="0" aria-label="養護提醒" title="養護提醒">養護</span>';
    var logged = !!(window.SWFAuth && window.SWFAuth.session());
    var acct = (window.SWFEdit && window.SWF && window.SWF.enabled())
      ? '<span class="social-link about-link" data-act="account" role="button" tabindex="0" aria-label="' + (logged ? '帳號' : '登入') + '" title="' + (logged ? '帳號' : '登入 / 註冊') + '">' + (logged ? '帳號' : '登入') + '</span>' : '';
    var favs = (logged && SOC && SOC.on())
      ? '<span class="social-link about-link" data-act="favs" role="button" tabindex="0" aria-label="我的收藏" title="我的收藏">收藏</span>' : '';
    var nAuc = (AUC && AUC.any()) ? AUC.attention() : 0;
    var auc = (AUC && AUC.any())
      ? '<span class="social-link about-link" data-act="auctions" role="button" tabindex="0" aria-label="競標" title="競標">競標' + (nAuc ? '<i class="nav-badge">' + nAuc + '</i>' : '') + '</span>' : '';
    var nav = '<span class="nav-links">' + about + kb + auc + favs + acct + '</span>';
    return '<div class="social-bar" data-lay="lobby.social">' + nav + SOCIAL.map(function (s) {
      return '<a class="social-link" href="' + s.url + '" target="_blank" rel="noopener noreferrer" aria-label="' + s.name + '" title="' + s.name + '">' + s.icon + '<span>' + s.name + '</span></a>';
    }).join('') + '</div>';
  }

  var state = {
    admin: false, logged: false,
    view: 'lobby',
    tab: 0,
    selected: 0,
    indiv: 0,
    data: null,
    cats: null,
    lbUrl: null,
    species: null,
    pokedexOpen: false,
    diaryDate: null
  };

  var WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六'];
  function weekdayOf(dateStr) {
    var p = String(dateStr || '').split('.');
    if (p.length < 3) return '';
    var dt = new Date(+p[0], +p[1] - 1, +p[2]);
    return isNaN(dt) ? '' : '星期' + WEEKDAYS[dt.getDay()];
  }
  // 日記分類:把該類所有時間軸照片依日期分組 → 每個日期一篇
  function diaryEntriesOf(indexed) {
    var byDate = {};
    indexed.forEach(function (x) {
      normIndiv(x.p).forEach(function (iv) {
        (iv.timeline || []).forEach(function (t) {
          if (!t.date) return;
          if (!byDate[t.date]) byDate[t.date] = { date: t.date, photos: [], note: '', i: x.i };
          if (t.photo) byDate[t.date].photos.push(t.photo);
          if (t.note && !byDate[t.date].note) byDate[t.date].note = t.note;
        });
      });
    });
    return Object.keys(byDate).sort().reverse().map(function (k) { return byDate[k]; });
  }

  // 18 原生種(圖鑑用);順序依使用者指定
  var SPECIES_18 = [
    { epi: 'alcicorne', zh: '圓盾' },
    { epi: 'andinum', zh: '安地斯' },
    { epi: 'bifurcatum', zh: '二叉' },
    { epi: 'coronarium', zh: '皇冠' },
    { epi: 'elephantotis', zh: '象耳' },
    { epi: 'ellisii', zh: '愛麗絲' },
    { epi: 'grande', zh: '巨獸' },
    { epi: 'hillii', zh: '深綠' },
    { epi: 'holttumii', zh: '何其美' },
    { epi: 'quadridichotomum', zh: '四叉' },
    { epi: 'stemaria', zh: '三角' },
    { epi: 'superbum', zh: '巨大' },
    { epi: 'veitchii', zh: '銀鹿' },
    { epi: 'wallichii', zh: '蝴蝶' },
    { epi: 'wandae', zh: '女王' },
    { epi: 'madagascariense', zh: '非洲猴腦' },
    { epi: 'ridleyi', zh: '亞洲猴腦' },
    { epi: 'willinckii', zh: '爪哇' }
  ];
  var SP_SET = SPECIES_18.reduce(function (m, s) { m[s.epi] = 1; return m; }, {});
  // 從 latin 取原生種小名(交種 × 排除);回傳 epithet 或 ''
  function fernSpeciesOf(latin) {
    var l = String(latin || '');
    if (/[×x]\s/i.test(l) || /\bHybrid\b/i.test(l) || l.indexOf('×') >= 0) return '';
    var toks = l.replace(/^Platycerium/i, '').split(/[^A-Za-z]+/);
    for (var i = 0; i < toks.length; i++) {
      var w = toks[i].toLowerCase();
      if (SP_SET[w]) return w;
    }
    return '';
  }

  // 鹿角蕨標籤:學名(資料夾名)裡有出現這個種小名就算,交種也算(例 elephantotis → 象耳、象爪、三角象…)
  // 拼法稍有差異也算:資料夾寫成 madagascariens(少一個字母)一樣歸到 madagascariense
  function fernTagHit(p, epi) {
    var toks = String((p && p.latin) || '').toLowerCase().split(/[^a-z]+/);
    for (var i = 0; i < toks.length; i++) {
      var w = toks[i];
      if (w === epi || (w.length >= epi.length - 2 && w.length >= 6 && epi.indexOf(w) === 0) || (w.length > epi.length && w.indexOf(epi) === 0)) return true;   // 少打 1–2 個字母也算;madagascar(產地)不算
    }
    return false;
  }

  var app = document.getElementById('app');
  var lightbox = document.getElementById('lightbox');

  // ---- 工具 ----
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  // 筆記格式:先轉義,再套用 ***斜體***(學名)、**粗體** 與換行。
  // ---- 爬蟲世界:和植物共用資料結構(category = '爬蟲';wish = 目標,還沒擁有)----
  var REP = '爬蟲';
  function isRep(p) { return !!p && p.category === REP; }
  function reps() { return (state.data || []).map(function (p, i) { return { p: p, i: i }; }).filter(function (x) { return isRep(x.p); }); }
  // 入手日:這個個體在「來源 · 母株」寫的日期 → 這個個體最早的照片 → 植物的入手日
  function acqDate(p, iv) {
    if (isRep(p) || !iv) return (p && p.date) || '';
    if (iv.acquired) return iv.acquired;
    var ds = (iv.timeline || []).map(function (t) { return t.date; }).filter(Boolean).sort();
    return ds[0] || (p && p.date) || '';
  }
  // ---- 新功能:大廳「最近更新」、詳情頁「成長對比」、分類牆排序 ----
  function dayDiff(a, b) {
    var pa = String(a).split('.'), pb = String(b).split('.');
    return Math.round((new Date(+pb[0], +pb[1] - 1, +pb[2]) - new Date(+pa[0], +pa[1] - 1, +pa[2])) / 864e5);
  }
  function spanText(days) {
    return days >= 365 ? (days / 365.25).toFixed(1) + ' 年' : days >= 30 ? Math.round(days / 30.44) + ' 個月' : days + ' 天';
  }
  // 最近更新:每株取最新的一張時間軸照片,依日期排,前 14 株(日記、目標清單不算)
  function recentItems(n) {
    var out = [];
    (state.data || []).forEach(function (p, i) {
      if (p.category === '日記' || p.wish) return;
      var best = null, bi = -1;
      (p.individuals || []).forEach(function (iv, k) {
        (iv.timeline || []).forEach(function (t) { if (t.photo && t.date && !t.video && (!best || t.date > best.date)) { best = t; bi = k; } });
      });
      if (best) out.push({ p: p, i: i, k: bi, t: best });
    });
    return out.sort(function (a, b) { return b.t.date.localeCompare(a.t.date); }).slice(0, n || 14);
  }
  function recentStrip() {
    var list = recentItems(14); if (!list.length) return '';
    var today = new Date(), td = today.getFullYear() + '.' + String(today.getMonth() + 1).padStart(2, '0') + '.' + String(today.getDate()).padStart(2, '0');
    return '<div class="recent" data-lay="lobby.recent"><div class="tl-head"><h2>最近更新</h2><div class="tl-order">最新 → 較早</div></div>' +
      '<div class="rc-row">' + list.map(function (x) {
        var fresh = dayDiff(x.t.date, td) <= 7;
        return '<div class="rc-card" data-act="search-open" data-i="' + x.i + '" data-iv="' + x.k + '" role="button" tabindex="0">' +
          '<div class="rc-ph">' + coverImg(x.t.photo, 360, dispName(x.p)) + (fresh ? '<span class="rc-new">NEW</span>' : '') + '</div>' +
          '<div class="rc-nm">' + esc(dispName(x.p)) + '</div><div class="rc-d">' + esc(x.t.date) + '</div></div>';
      }).join('') + '</div></div>';
  }
  // 成長對比:同一個體最早與最新的照片,左右拖曳比較
  function compareHTML(cur) {
    var tl = (cur && cur.timeline || []).filter(function (t) { return t.photo && t.date && !t.video; }).slice().sort(function (a, b) { return a.date.localeCompare(b.date); });
    if (tl.length < 2 || tl[0].date === tl[tl.length - 1].date) return '';
    var a = tl[0], b = tl[tl.length - 1], days = dayDiff(a.date, b.date);
    return '<div class="tl-head" data-lay="detail.compareHead"><h2>成長對比</h2><div class="tl-order">' + esc(a.date) + ' → ' + esc(b.date) + ' · 相隔 ' + spanText(days) + '</div></div>' +
      '<div class="cmp" style="--x:50%" data-lay="detail.compare">' +
        '<img class="cmp-a" src="' + esc(driveImg(a.photo, 1200)) + '" alt="' + esc(a.date) + '" draggable="false">' +
        '<div class="cmp-b"><img src="' + esc(driveImg(b.photo, 1200)) + '" alt="' + esc(b.date) + '" draggable="false"></div>' +
        '<div class="cmp-line"><span class="cmp-knob">⇆</span></div>' +
        '<span class="cmp-tag cmp-tl">' + esc(a.date) + '</span><span class="cmp-tag cmp-tr">' + esc(b.date) + '</span>' +
      '</div>' +
      '<input class="cmp-range" type="range" min="0" max="100" value="50" aria-label="左右拖曳比較最早和最新的照片">';
  }
  function wireCompare() {
    var box = app.querySelector('.cmp'), rg = app.querySelector('.cmp-range');
    if (!box || !rg) return;
    var set = function (v) { v = Math.max(0, Math.min(100, v)); box.style.setProperty('--x', v + '%'); rg.value = v; };
    rg.addEventListener('input', function () { set(+rg.value); });
    var down = false;
    var at = function (ev) { var r = box.getBoundingClientRect(); set((ev.clientX - r.left) / r.width * 100); };
    box.addEventListener('pointerdown', function (ev) { down = true; at(ev); if (box.setPointerCapture) try { box.setPointerCapture(ev.pointerId); } catch (e) {} });
    box.addEventListener('pointermove', function (ev) { if (down) at(ev); });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (k) { box.addEventListener(k, function () { down = false; }); });
  }
  // ---- 成長時間軸 3D 捲動:畫面正中間那張最大、浮在最前面,往上 / 往下漸漸變小、往後傾、變淡 ----
  var _tlCards = [], _tlRaf = 0, _tlOn = false;
  var _reduce3d = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function tl3dFrame() {
    _tlRaf = 0;
    if (state.view !== 'detail' || !_tlCards.length) return;
    var vh = window.innerHeight || 800, mid = vh / 2, mobile = (window.innerWidth || 1200) < 640;
    var maxRot = mobile ? 16 : 22, minScale = mobile ? 0.82 : 0.76;
    for (var k = 0; k < _tlCards.length; k++) {
      var c = _tlCards[k], r = c.getBoundingClientRect();
      if (r.bottom < -vh * 0.5 || r.top > vh * 1.5) { if (c._f !== 2) { c.style.transform = 'perspective(1100px) scale(' + minScale + ')'; c.style.opacity = '.55'; c._f = 2; } continue; }
      var d = ((r.top + r.height / 2) - mid) / (vh * 0.6);          // -1(上)~ 0(正中)~ 1(下)
      d = Math.max(-1.2, Math.min(1.2, d));
      var a = Math.min(1, Math.abs(d)), e = a * a * (3 - 2 * a);    // 平滑曲線
      var sc = 1 - (1 - minScale) * e, rot = -d * maxRot * e;       // 上面的往後仰、下面的往前傾
      c.style.transform = 'perspective(1100px) translateZ(' + ((1 - e) * 40).toFixed(1) + 'px) rotateX(' + rot.toFixed(2) + 'deg) scale(' + sc.toFixed(3) + ')';
      c.style.opacity = (1 - 0.45 * e).toFixed(3);
      c.style.zIndex = String(100 - Math.round(e * 50));
      c._f = 1;
    }
  }
  function tl3dKick() { if (!_tlRaf) _tlRaf = requestAnimationFrame(tl3dFrame); }
  function tl3d() {
    _tlCards = [];
    if (_reduce3d) return;
    var box = app.querySelector('[data-lay="detail.timeline"]');
    if (!box) return;
    _tlCards = [].slice.call(box.querySelectorAll('.tl-row .tl-card'));
    _tlCards.forEach(function (c) { c.classList.add('tl3d'); });
    if (!_tlOn) { _tlOn = true; window.addEventListener('scroll', tl3dKick, { passive: true }); window.addEventListener('resize', tl3dKick); }
    tl3dKick();
  }

  // ---- 養護提醒:依生長型 × 月份(台灣氣候)----
  // 生長型:鹿角蕨、觀葉 = 熱帶附生 / 觀葉;其他看介紹寫的「冬型 / 春秋型」,沒寫就當夏型
  var CARE = {
    summer: { zh: '夏型種', sub: '仙人掌、龍舌蘭、棒槌、多數大戟與塊根', icon: '☀', m: {
      1: ['休眠', '大致斷水或每月少量給水;寒流低於 10°C 移到避風處,棒槌落葉是正常的'], 2: ['休眠', '維持乾燥;月底回暖可以先整理介質、準備換盆'],
      3: ['甦醒', '氣溫穩定在 15°C 以上後少量給水喚醒;換盆、修根的好時機'], 4: ['生長', '澆透乾透、開始施薄肥;給足日照,株型才緊實'],
      5: ['生長', '旺盛生長,乾了就澆透;每 2–4 週一次薄肥'], 6: ['生長', '梅雨季避免長時間淋雨積水,加強通風;雨後檢查有沒有爛根'],
      7: ['生長', '盛夏正午適度遮光(新換盆、剛買的更要);清晨或傍晚澆水;颱風前收進室內或綁牢'], 8: ['生長', '同 7 月;高溫悶熱時寧乾勿濕,注意介殼蟲、紅蜘蛛'],
      9: ['生長', '生長尾聲,照常澆透;可以施最後一次肥'], 10: ['轉換', '月底開始拉長澆水間隔,停止施肥'],
      11: ['轉換', '逐步減水準備休眠;落葉的棒槌、塊根開始斷水'], 12: ['休眠', '斷水或極少量給水,放在明亮通風、避寒的地方'] } },
    winter: { zh: '冬型種', sub: '南非龜甲龍、部分冬型塊根、大戟與多肉', icon: '❄', m: {
      1: ['生長', '生長期,澆透乾透、施薄肥;寒流低於 5°C 要防凍'], 2: ['生長', '持續生長,給足日照'], 3: ['生長', '生長季後段,照常給水'],
      4: ['轉換', '天氣變熱後逐步減水,葉子變黃是準備休眠'], 5: ['轉換', '持續減水,藤蔓或葉片枯了就準備斷水'],
      6: ['休眠', '斷水,移到陰涼通風、避雨的地方'], 7: ['休眠', '維持乾燥,避免塊莖悶熱腐爛'], 8: ['休眠', '同 7 月,不要因為看起來乾就澆水'],
      9: ['甦醒', '早晚轉涼(低於 28°C)、冒新芽後再開始少量給水'], 10: ['生長', '進入生長季,澆透乾透、開始施薄肥'],
      11: ['生長', '旺盛生長,全日照'], 12: ['生長', '持續生長;寒流注意保暖'] } },
    spring: { zh: '春秋型種', sub: '介紹標明春秋型的植物', icon: '🍃', m: {
      1: ['休眠', '減水防寒'], 2: ['休眠', '減水,回暖可準備換盆'], 3: ['生長', '春季生長期,澆透乾透、施薄肥'], 4: ['生長', '生長旺盛'], 5: ['生長', '月底天熱開始減水'],
      6: ['休眠', '夏季半休眠,減水、遮陰通風'], 7: ['休眠', '維持偏乾,避免悶熱'], 8: ['休眠', '同 7 月'], 9: ['生長', '轉涼後恢復給水'],
      10: ['生長', '秋季生長期,澆透乾透、施薄肥'], 11: ['生長', '生長期後段'], 12: ['轉換', '入冬減水'] } },
    tropic: { zh: '熱帶附生 · 觀葉', sub: '鹿角蕨與觀葉植物', icon: '🌿', m: {
      1: ['保暖', '低於 15°C 移到室內或避風處,拉長澆水間隔、停肥;寒流低於 10°C 加強保暖'], 2: ['保暖', '同 1 月,月底回暖再慢慢恢復給水'],
      3: ['甦醒', '回溫後生長恢復;換板、分株、上板的好時機'], 4: ['生長', '開始施薄肥,水苔快乾再澆透'],
      5: ['生長', '旺盛生長,通風要好;營養葉長新盾時不要一直淋濕'], 6: ['生長', '梅雨季防悶濕爛心,加強通風'],
      7: ['生長', '午後強光適度遮陰,早晚澆水;颱風前收進室內或固定'], 8: ['生長', '同 7 月;高溫時增加噴霧與通風'],
      9: ['生長', '持續生長,可施最後幾次薄肥'], 10: ['轉換', '轉涼後拉長澆水間隔'], 11: ['轉換', '停肥,準備過冬'], 12: ['保暖', '同 1 月'] } },
    carniv: { zh: '食蟲植物', sub: '捕蠅草、毛氈苔、豬籠草等', icon: '🪰', m: {
      1: ['休眠', '捕蠅草需要冬眠:介質保持微濕、放在戶外冷涼明亮處,不要搬進溫暖室內;毛氈苔低於 5°C 防凍'], 2: ['休眠', '同 1 月;月底剪掉枯黑的舊葉'],
      3: ['甦醒', '回暖冒新葉;換盆(純水苔,或泥炭土 + 珍珠石)的好時機'], 4: ['生長', '全日照、盆底留淺淺的腰水;只用純水、雨水或 RO 水,不施一般肥料'],
      5: ['生長', '旺盛生長;捕蠅草不留種的話,花莖抽出就剪掉,把體力留給捕蟲葉'], 6: ['生長', '梅雨季加強通風,避免長時間悶熱積水'],
      7: ['生長', '盛夏腰水勤換、別讓水溫過熱,午後稍微遮陰'], 8: ['生長', '同 7 月;不要餵肉或人類食物,牠們會自己抓蟲'],
      9: ['生長', '持續生長,日照越足顏色越漂亮'], 10: ['轉換', '日照變短、生長變慢'],
      11: ['轉換', '捕蠅草準備休眠,葉子變短變矮是正常的;腰水調低'], 12: ['休眠', '同 1 月'] } }
  };
  function careType(p) {
    if (p.category === '鹿角蕨' || p.category === '觀葉') return 'tropic';
    if (p.category === '食蟲植物') return 'carniv';
    var n = noteOf(p);
    return /春秋型/.test(n) ? 'spring' : /冬型/.test(n) ? 'winter' : 'summer';
  }
  // ---- 依實際氣溫的養護判斷(2026-12-14:月份不夠準,像暖冬時 12 月還很熱)----
  // 地點:使用者的植物放在桃園與苗栗;氣溫來自 Open-Meteo(免金鑰),取「未來 3 天」白天最高溫 / 晚上最低溫的平均來判斷
  var CARE_LOC = { taoyuan: { zh: '桃園', lat: 24.99, lon: 121.30 }, miaoli: { zh: '苗栗', lat: 24.56, lon: 120.82 } };
  var wx = {};
  function careLoc() {
    if (!state.careLoc) { try { state.careLoc = localStorage.getItem('swf_care_loc') || ''; } catch (e) {} }
    if (!CARE_LOC[state.careLoc]) state.careLoc = 'taoyuan';
    return state.careLoc;
  }
  function loadWx(k) {
    if (wx[k]) return;
    var L = CARE_LOC[k]; wx[k] = { status: 'loading' };
    fetch('https://api.open-meteo.com/v1/forecast?latitude=' + L.lat + '&longitude=' + L.lon +
          '&daily=temperature_2m_max,temperature_2m_min&current=temperature_2m&timezone=Asia%2FTaipei&forecast_days=7')
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (j) {
        var dd = j.daily || {};
        var days = (dd.time || []).map(function (t, i) { return { d: t, max: dd.temperature_2m_max[i], min: dd.temperature_2m_min[i] }; })
          .filter(function (x) { return x.max != null && x.min != null; });
        if (!days.length) throw new Error('no data');
        var n3 = days.slice(0, 3);
        wx[k] = { status: 'ok', days: days, now: j.current ? j.current.temperature_2m : null,
                  day: Math.round(n3.reduce(function (a, x) { return a + x.max; }, 0) / n3.length),
                  night: Math.round(n3.reduce(function (a, x) { return a + x.min; }, 0) / n3.length) };
      })
      .catch(function () { wx[k] = { status: 'err' }; })
      .then(function () { if (state.view === 'care') render(); });
  }
  // 每組的適合溫度與判斷(一般參考值;d = 白天最高溫,n = 晚上最低溫)
  var CARE_T = {
    summer: { ideal: '白天 25–35°C / 晚上 15°C 以上', judge: function (d, n) {
      if (n < 5) return ['保暖', '晚上低於 5°C:斷水、移到避風處防寒'];
      if (n < 10) return ['休眠', '晚上低於 10°C:大致斷水或極少量給水,棒槌落葉是正常的'];
      if (n < 15) return ['轉換', '晚上 10–15°C:拉長澆水間隔、停肥;剛甦醒的少量給水'];
      if (d > 35) return ['遮陰', '白天超過 35°C:正午遮光、加強通風,清晨或傍晚澆水'];
      return ['生長', '溫度剛好:澆透乾透、每 2–4 週薄肥,給足日照']; } },
    tropic: { ideal: '白天 22–32°C / 晚上 18°C 以上', judge: function (d, n) {
      if (n < 10) return ['保暖', '晚上低於 10°C:移到室內或避風處,減水、停肥'];
      if (n < 15) return ['轉換', '晚上 10–15°C:生長變慢,拉長澆水間隔、停肥'];
      if (d > 35) return ['遮陰', '白天超過 35°C:午後遮陰、增加噴霧與通風'];
      if (n < 18) return ['生長', '偏涼:生長稍慢,水苔快乾再澆透,可施薄肥'];
      return ['生長', '溫度剛好:旺盛生長,水苔快乾再澆透、施薄肥,注意通風']; } },
    carniv: { ideal: '生長:白天 22–35°C / 晚上 15°C 以上;捕蠅草冬眠:白天 20°C 以下、晚上 2–10°C', judge: function (d, n) {
      if (n < 2) return ['保暖', '晚上低於 2°C:防凍;捕蠅草短暫 0°C 可以,毛氈苔要移到避寒處'];
      if (d < 20 && n < 12) return ['休眠', '冷涼:捕蠅草進入冬眠——介質保持微濕、放在戶外冷涼明亮處,不要搬進溫暖室內'];
      if (n < 15) return ['轉換', '轉涼:生長變慢,腰水調低'];
      if (d > 35) return ['遮陰', '白天超過 35°C:腰水勤換、別讓水溫過熱,午後稍微遮陰'];
      return ['生長', '溫度剛好:全日照、盆底腰水,只用純水 / 雨水 / RO 水']; } },
    winter: { ideal: '白天 15–25°C / 晚上 5–15°C', judge: function (d, n) {
      if (n < 3) return ['保暖', '晚上低於 3°C:防凍'];
      if (d > 30 || n > 22) return ['休眠', '太熱:夏眠——斷水,移到陰涼通風、避雨的地方'];
      if (d > 27 || n > 18) return ['轉換', '偏熱:逐步減水,葉子變黃是在準備休眠'];
      return ['生長', '溫度剛好:生長期,澆透乾透、施薄肥,全日照']; } },
    spring: { ideal: '白天 18–28°C / 晚上 10–20°C', judge: function (d, n) {
      if (n < 5) return ['休眠', '太冷:減水防寒'];
      if (d > 32 || n > 24) return ['休眠', '太熱:夏季半休眠,減水、遮陰通風'];
      if (d > 29 || n < 10) return ['轉換', '轉換期:控制水量、停肥'];
      return ['生長', '溫度剛好:澆透乾透、施薄肥']; } }
  };
  var WEEK = ['日', '一', '二', '三', '四', '五', '六'];
  function renderCare() {
    var now = new Date().getMonth() + 1, m = state.careMonth || now;
    var loc = careLoc(); loadWx(loc);
    var w = wx[loc] || { status: 'loading' }, ok = w.status === 'ok';
    var groups = {};
    (state.data || []).forEach(function (p, i) {
      if (p.category === '日記' || p.category === REP || p.wish) return;
      (groups[careType(p)] = groups[careType(p)] || []).push({ p: p, i: i });
    });
    var ST = { '生長': 'grow', '休眠': 'rest', '轉換': 'shift', '甦醒': 'wake', '保暖': 'rest', '遮陰': 'shift' };
    var stOf = function (k) { return ok ? CARE_T[k].judge(w.day, w.night) : CARE[k].m[m]; };
    var order = ['summer', 'tropic', 'carniv', 'winter', 'spring'].filter(function (k) { return groups[k]; });
    order.sort(function (a, b) { var sa = stOf(a)[0] === '生長' ? 1 : 0, sb = stOf(b)[0] === '生長' ? 1 : 0; return sa - sb; });   // 要改變照顧方式的排前面
    var cards = order.map(function (k) {
      var c = CARE[k], mm = c.m[m], list = groups[k], st = stOf(k);
      return '<div class="care-card"><div class="care-top"><span class="care-ic">' + c.icon + '</span><div><div class="care-h">' + esc(c.zh) + '</div><div class="care-sub">' + esc(c.sub) + '</div></div>' +
          '<span class="care-st st-' + ST[st[0]] + '">' + esc(st[0]) + '</span></div>' +
        '<div class="care-range">🌡 適合:' + esc(CARE_T[k].ideal) + '</div>' +
        '<p class="care-tip">' + esc(st[1]) + '</p>' +
        (ok ? '<p class="care-next">' + m + ' 月參考:' + esc(mm[0]) + ' — ' + esc(mm[1]) + '</p>' : '') +
        '<details class="care-list"><summary>我的植物 · ' + list.length + ' 種</summary><div class="care-chips">' +
          list.map(function (x) { return '<span class="care-chip" data-act="open" data-i="' + x.i + '">' + esc(dispName(x.p)) + '</span>'; }).join('') + '</div></details></div>';
    }).join('');
    var locs = '<div class="care-locs">' + Object.keys(CARE_LOC).map(function (k) {
      return '<span class="chip-s' + (k === loc ? ' on' : '') + '" data-act="care-loc" data-k="' + k + '" role="button" tabindex="0">📍 ' + CARE_LOC[k].zh + '</span>';
    }).join('') + '</div>';
    var wxBox = ok ?
      '<div class="care-wx"><div class="cw-main"><div class="cw-col"><div class="cw-k">白天(最高溫)</div><div class="cw-v">' + w.day + '°C</div></div>' +
        '<div class="cw-col"><div class="cw-k">晚上(最低溫)</div><div class="cw-v night">' + w.night + '°C</div></div>' +
        (w.now != null ? '<div class="cw-col"><div class="cw-k">現在</div><div class="cw-v now">' + Math.round(w.now) + '°C</div></div>' : '') +
        '<div class="cw-note">' + CARE_LOC[loc].zh + '未來 3 天平均,下面每一組依這個溫度判斷</div></div>' +
        '<div class="cw-days">' + w.days.map(function (x) {
          var dt = new Date(x.d + 'T00:00:00');
          return '<div class="cw-day"><div class="cw-dd">' + (dt.getMonth() + 1) + '/' + dt.getDate() + ' 週' + WEEK[dt.getDay()] + '</div>' +
            '<div class="cw-hi">' + Math.round(x.max) + '°</div><div class="cw-lo">' + Math.round(x.min) + '°</div></div>';
        }).join('') + '</div></div>'
      : '<div class="care-wx muted">' + (w.status === 'err' ? '暫時抓不到氣溫,先用 ' + m + ' 月的一般建議。' : '讀取' + CARE_LOC[loc].zh + '的氣溫中…') + '</div>';
    var months = '<div class="care-months"><span class="sort-k">月份參考</span>' + [1,2,3,4,5,6,7,8,9,10,11,12].map(function (k) {
      return '<span class="chip-s' + (k === m ? ' on' : '') + (k === now ? ' now' : '') + '" data-act="care-m" data-m="' + k + '" role="button" tabindex="0">' + k + ' 月</span>';
    }).join('') + '</div>';
    app.innerHTML = '<div class="wrap narrow care-wrap">' +
      '<div class="back-row"><span class="pill-btn" data-act="lobby">← 回到分類大廳</span></div>' +
      headerHTML('Care Calendar · 養護提醒', '依氣溫的養護提醒', '用白天最高溫 / 晚上最低溫判斷每一組現在該生長、減水還是休眠;月份建議留在每張卡片下方當參考。溫度範圍是一般參考值,實際以植株狀況為準。', false) +
      locs + wxBox + '<div class="care-grid">' + cards + '</div>' + months + '</div>';
    animCards('#app .care-card', 18);
  }

  // 分類牆排序
  var SORTS = [['default', '預設'], ['recent', '最近更新'], ['acq', '入手日'], ['photos', '照片最多'], ['name', '名稱']];
  function sortIndexed(list) {
    var k = state.gridSort || 'default';
    if (k === 'default') return list;
    var newest = function (p) { var d = ''; (p.individuals || []).forEach(function (iv) { (iv.timeline || []).forEach(function (t) { if (t.date > d) d = t.date; }); }); return d; };
    var key = { recent: function (x) { return newest(x.p); }, acq: function (x) { return x.p.date || ''; }, photos: function (x) { return photoCount(x.p); } }[k];
    return list.slice().sort(function (a, b) {
      if (k === 'name') return dispName(a.p).localeCompare(dispName(b.p), 'zh-Hant');
      var va = key(a), vb = key(b);
      return (va < vb ? 1 : va > vb ? -1 : 0);
    });
  }
  // 距今多久:「1.2 年」(滿 1 年以上用年,未滿 1 年用月、未滿 1 個月用天)
  function agoHTML(d) {
    var m = String(d || '').match(/^(\d{4})\.(\d{2})\.(\d{2})$/); if (!m) return '';
    var days = (Date.now() - new Date(+m[1], +m[2] - 1, +m[3]).getTime()) / 864e5;
    if (!(days >= 0)) return '';
    var t = days >= 365 ? (days / 365.25).toFixed(1) + ' 年' : days >= 30 ? Math.floor(days / 30.44) + ' 個月' : Math.floor(days) + ' 天';
    return '<span class="ago">' + t + '</span>';
  }
  function fmtNum(v) { return (Math.round(v * 10) / 10).toString(); }
  // 成長曲線(體重 / 背甲長):純 SVG,一張圖一條線
  function growthChart(list, key, unit, label) {
    var pts = list.filter(function (m) { return m[key] != null; });
    if (!pts.length) return '';
    var W = 640, H = 220, L = 48, R = 18, T = 18, B = 34;
    var t0 = Date.parse(pts[0].d.replace(/\./g, '-')), t1 = Date.parse(pts[pts.length - 1].d.replace(/\./g, '-'));
    var vs = pts.map(function (m) { return m[key]; }), lo = Math.min.apply(null, vs), hi = Math.max.apply(null, vs);
    if (hi === lo) { lo = lo * 0.9; hi = hi * 1.1 || 1; }
    var pad = (hi - lo) * 0.12; lo = Math.max(0, lo - pad); hi += pad;
    var x = function (d) { var t = Date.parse(d.replace(/\./g, '-')); return t1 > t0 ? L + (t - t0) / (t1 - t0) * (W - L - R) : (L + W - R) / 2; };
    var y = function (v) { return T + (hi - v) / (hi - lo) * (H - T - B); };
    var path = pts.map(function (m, k) { return (k ? 'L' : 'M') + x(m.d).toFixed(1) + ' ' + y(m[key]).toFixed(1); }).join(' ');
    var grid = [0, 0.5, 1].map(function (f) { var v = lo + (hi - lo) * f, yy = y(v).toFixed(1);
      return '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + yy + '" y2="' + yy + '" class="gc-grid"/><text x="' + (L - 8) + '" y="' + yy + '" class="gc-ax" text-anchor="end" dominant-baseline="middle">' + fmtNum(v) + '</text>'; }).join('');
    var dots = pts.map(function (m) { return '<circle cx="' + x(m.d).toFixed(1) + '" cy="' + y(m[key]).toFixed(1) + '" r="4" class="gc-dot"><title>' + esc(m.d + ' · ' + fmtNum(m[key]) + ' ' + unit) + '</title></circle>'; }).join('');
    var ends = '<text x="' + L + '" y="' + (H - 10) + '" class="gc-ax">' + esc(pts[0].d) + '</text>' +
      (pts.length > 1 ? '<text x="' + (W - R) + '" y="' + (H - 10) + '" class="gc-ax" text-anchor="end">' + esc(pts[pts.length - 1].d) + '</text>' : '');
    var last = pts[pts.length - 1], first = pts[0], diff = last[key] - first[key];
    return '<div class="gc-card"><div class="gc-top"><span class="gc-k">' + esc(label) + '</span><span class="gc-v">' + fmtNum(last[key]) + ' <small>' + unit + '</small></span>' +
      (pts.length > 1 ? '<span class="gc-d">' + (diff >= 0 ? '+' : '') + fmtNum(diff) + ' ' + unit + ' · ' + pts.length + ' 筆</span>' : '') + '</div>' +
      '<svg viewBox="0 0 ' + W + ' ' + H + '" class="gc-svg" role="img" aria-label="' + esc(label) + '成長曲線">' + grid + '<path d="' + path + '" class="gc-line"/>' + dots + ends + '</svg></div>';
  }
  function growthHTML(p) {
    var ms = (p && p.measures) || [];
    if (!ms.length) return '';
    return '<div class="tl-head" data-lay="detail.growthHead"><h2>成長紀錄</h2><div class="tl-order">體重 / 背甲長</div></div>' +
      '<div class="gc-wrap" data-lay="detail.growth">' + growthChart(ms, 'w', 'g', '體重') + growthChart(ms, 'l', 'cm', '背甲長') + '</div>';
  }
  // 顯示用的名稱:同名不同種時,同步會在內部名稱後面加「(分類)」區分(例 巨獸(龍舌蘭)),顯示時拿掉
  function dispName(p) {
    var n = String((p && p.name) || ''), c = (p && p.category) || '';
    return c && n.slice(-(c.length + 2)) === '(' + c + ')' ? n.slice(0, -(c.length + 2)) : n;
  }
  function fmtNote(s) {
    var e = esc(s || '');
    e = e.replace(/\*\*\*([^*\n]+)\*\*\*/g, '<em>$1</em>');
    e = e.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
    return e.replace(/\n/g, '<br>');
  }
  // 植物筆記:優先取獨立筆記檔 plant-notes.js(不受 Drive 重建影響),沒有才用 data.json 的 note。
  function noteOf(p) {
    return (window.PLANT_NOTES && p && window.PLANT_NOTES[p.name]) || (p && p.note) || '';
  }
  function driveImg(v, w) {
    if (!v) return null;
    if (/^https?:/i.test(v)) return v;
    if (/[\/.]/.test(v)) return v;   // 站內相對路徑(例 kb-img/xxx.jpg)
    w = w || 1000;
    // 手機不用抓比螢幕還大的圖(省流量、載得快);2000 以上是燈箱放大用,照原尺寸
    if (w < 2000) {
      var cap = Math.ceil(Math.min(window.innerWidth || 1200, (window.screen && screen.width) || 9999) * Math.min(window.devicePixelRatio || 1, 3) / 100) * 100;
      if (cap >= 300 && w > cap) w = cap;
    }
    return 'https://lh3.googleusercontent.com/d/' + v + '=w' + w;
  }
  // 封面不能是「不公開」的母株照片:訪客看到的封面若是母株照,改用這株最新的時間軸照片
  // (swf_007 之後訪客的資料裡根本沒有不公開的母株照,所以「不在任何時間軸、也不是公開母株照」就視為不能用)
  // 預設封面 = 最新的照片(時間軸日期最新的那張);自己選過的封面(植物 coverLocked / 個體 cover)優先
  function newestPhoto(p, iv) {
    var best = null;
    ((iv ? [iv] : (p && p.individuals) || [])).forEach(function (x) {
      (x.timeline || []).forEach(function (t) { if (t.photo && !t.video && (!best || String(t.date) >= String(best.date))) best = t; });
    });
    return best ? best.photo : '';
  }
  function visCover(p, iv) {
    var c = iv ? (iv.cover || newestPhoto(p, iv) || newestPhoto(p) || (p && p.cover) || '')
               : ((p && p.coverLocked && p.cover) || newestPhoto(p) || (p && p.cover) || '');
    if (!c || state.admin || !p) return c;
    var ok = false, latest = null;
    (p.individuals || []).forEach(function (x) {
      (x.timeline || []).forEach(function (t) {
        if (t.photo === c) ok = true;
        if (t.photo && (!iv || x === iv) && (!latest || String(t.date) > String(latest.date))) latest = t;
      });
      if (x.motherPublic && (x.mother || []).indexOf(c) >= 0) ok = true;
    });
    var sm = p.sharedMother;
    if (sm && sm.motherPublic && (sm.mother || []).indexOf(c) >= 0) ok = true;
    if (ok) return c;
    return latest ? latest.photo : '';
  }
  function coverImg(v, w, alt) {
    var url = driveImg(v, w);
    if (!url) return '';
    return '<img class="cover-img" src="' + esc(url) + '" alt="' + esc(alt || '') +
      '" loading="lazy" decoding="async" onerror="this.style.display=\'none\'">';
  }
  function parseCat(nm) {
    var s = String(nm || '');
    var m = s.match(/[A-Za-z][A-Za-z .\-]*$/);
    var latin = m ? m[0].trim() : '';
    var zh = latin ? s.slice(0, s.length - m[0].length).trim() : s.trim();
    if (!zh) zh = s.trim();
    return { zh: zh, latin: latin };
  }
  function normCats() {
    var raw = state.cats || DEFAULT_CATS;
    return raw.map(function (c) {
      var o = (typeof c === 'string') ? { name: c, cover: '' } : c;
      var pc = parseCat(o.name);
      var mpath = '';
      if (o.model === true || o.model === 'auto') { if (pc.latin) mpath = MODEL_CDN + 'models/' + pc.latin + '/' + pc.latin + '.glb'; }
      else if (typeof o.model === 'string' && o.model) { mpath = o.model; }
      return { name: o.name, zh: pc.zh, latin: pc.latin, cover: o.cover || '', fx: o.fx, model: mpath };
    });
  }
  function catOf(p, cats) { return p.category || cats[0].zh; }
  function normIndiv(p) {
    if (Array.isArray(p.individuals) && p.individuals.length) return p.individuals;
    return [{ label: '', cover: p.cover || '', timeline: p.timeline || [] }];
  }
  // 個體顯示:有暱稱→「暱稱（#NN）」;只有編號→「#NN」;只有暱稱→「暱稱」;都沒有→「未編號」
  // 個體編號排序用:從 label 取出數字(#08→8);無編號→-1(排最前)
  // #03 → 3;#03-1 → 3.001(子編號排在主編號後面);沒有編號 → -1
  function indivNum(lb) { var m = String(lb == null ? '' : lb).match(/(\d+)(?:-(\d+))?/); return m ? parseInt(m[1], 10) + (m[2] ? parseInt(m[2], 10) / 1000 : 0) : -1; }
  // 預設選最小編號的個體(#01 優先);無編號者排最後
  function firstIndivIndex(indivs) {
    var best = 0, bestn = Infinity;
    for (var k = 0; k < (indivs || []).length; k++) {
      var n = indivNum(indivs[k].label); if (n < 0) n = Infinity;
      if (n < bestn) { bestn = n; best = k; }
    }
    return best;
  }
  function indivLabel(iv) {
    var nm = iv && iv.name, lb = iv && iv.label;
    if (nm && lb) return nm + '（' + lb + '）';
    return nm || lb || '未編號';
  }
  function photoCount(p) {
    return normIndiv(p).reduce(function (s, iv) { return s + ((iv.timeline || []).length); }, 0);
  }

  // ---- 資料載入 ----
  // 動態後端(Supabase)啟用時先讀資料庫;失敗/逾時/沒資料 → 退回靜態 data.json
  // 介紹(plant-notes.js)與知識庫(knowledge.js)兩個大檔改成「需要才載」:資料庫讀得到時內容直接來自資料庫,
  // 讀不到(退回 data.json)或資料庫沒有這份內容時才載入檔案。版本號在 index.html 的 window.SWF_LAZY。
  function loadScript(src) {
    return new Promise(function (res) {
      var s = document.createElement('script'); s.src = src; s.async = true;
      s.onload = s.onerror = function () { res(); };
      document.head.appendChild(s);
    });
  }
  function ensureStatic() {
    var L = window.SWF_LAZY || {}, jobs = [];
    if (!window.PLANT_NOTES && L.notes) jobs.push(loadScript(L.notes));
    // 知識庫:看「有沒有公開文章」而不是「變數在不在」——登入狀態比資料先確認時,SWFEdit.clearPrivate() 會先放一個空陣列,
    // 資料庫又剛好逾時的話,原本就不會載 knowledge.js,訪客看到的知識庫是空的(2026-12-21 修)
    var K = window.SF_KNOWLEDGE || [], C = window.SF_KNOWLEDGE_CATS || [];
    if ((!C.length || !K.some(function (x) { return !x.adminOnly; })) && L.kb)
      jobs.push(loadScript(L.kb).then(function () { if (window.SWFEdit && window.SWFEdit.mergePrivate) window.SWFEdit.mergePrivate(); }));
    return Promise.all(jobs);
  }
  function fetchStatic() {
    return Promise.all([fetch('./data.json', { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }), ensureStatic()])
      .then(function (r) { return r[0]; });
  }
  function fetchData() {
    if (window.SWF && window.SWF.enabled()) {
      return window.SWF.loadAll().then(function (d) { return ensureStatic().then(function () { return d; }); }, function (e) {
        if (window.console) console.warn('[SWF] 後端讀取失敗,改用 data.json:', e && e.message);
        return fetchStatic();
      });
    }
    return fetchStatic();
  }
  function load() {
    fetchData()
      .then(function (d) {
        if (d && Array.isArray(d.plants)) {
          state.data = d.plants;
          if (window.SWF && window.SWF.sortIndivs) window.SWF.sortIndivs(state.data);   // 個體依編號排(#01、#02、#03-1…),data.json 退回時也一樣
          state.cats = Array.isArray(d.categories) ? d.categories : null;
        } else { state.data = []; }
        if (window.SWFEdit && window.SWFEdit.mergePrivate) window.SWFEdit.mergePrivate();   // 資料重讀後把私人知識庫併回來(管理者才有)
        if (state.admin && window.SWFEdit && window.SWFEdit.loadMothers) {                   // 資料重讀後補回不公開的母株照片(管理者才有)
          Promise.all([window.SWFEdit.loadMothers(state.data), window.SWFEdit.loadSources(state.data), window.SWFEdit.loadDiary(state.data)])   // 私人日記:訪客讀不到,管理者補讀
            .then(function (r) { if (r[0] || r[1] || r[2]) render(); });
        }
        if (openFromUrlId()) {   // ?id=… 深連結:跳過開場、直接開該株/個體
          var sk = document.getElementById('sf-skip'); if (sk) sk.click();
          return;
        }
        render();
      })
      .catch(function () { state.data = []; render(); });
  }

  // ---- 頁面切換 + 瀏覽紀錄:手機 / 瀏覽器的「返回」回到上一頁 ----
  // 每次換頁(go)新增一筆瀏覽紀錄;同一頁裡的變化(換個體、換分頁)只更新目前這一筆。
  var navRestoring = false;
  function navSnap() {
    var p = (state.data || [])[state.selected];
    return { view: state.view, tab: state.tab, selected: state.selected, pid: (p && (p.pid || p.name)) || '', indiv: state.indiv,
             diaryDate: state.diaryDate || null, species: state.species || null, fernTag: state.fernTag || null, article: state.article || null, kbGroup: state.kbGroup || null, kbQ: state.kbQ || '',
             y: window.scrollY || 0 };
  }
  function navUrl() {
    var base = location.pathname, p = (state.data || [])[state.selected];
    if (state.view === 'detail' && p && !state.diaryDate) {
      var iv = normIndiv(p)[state.indiv || 0];
      var id = (iv && iv.id) || p.pid;
      if (id) return base + '?id=' + encodeURIComponent(id);
    }
    return base;
  }
  function navSave() {                                    // 更新目前這一筆紀錄(不新增)
    if (!window.history || !history.replaceState) return;
    try { history.replaceState({ sf: navSnap(), lb: !!state.lbUrl }, '', navUrl()); } catch (e) {}
  }
  function go(view) {
    if (!navRestoring && window.history && history.pushState && state.data) {
      navSave();                                          // 先記下離開前的捲動位置
      state.view = view;
      try { history.pushState({ sf: navSnap() }, '', navUrl()); } catch (e) {}
    } else state.view = view;
    window.scrollTo(0, 0); render();
  }
  window.addEventListener('popstate', function (ev) {
    if (state.lbUrl) { closeLightbox(true); }             // 燈箱開著:返回 = 關掉燈箱
    var sn = ev.state && ev.state.sf;
    if (!sn || !state.data) return;
    if (sn.view === state.view && sn.selected === state.selected && sn.indiv === state.indiv && sn.article === state.article &&
        sn.tab === state.tab && sn.diaryDate === (state.diaryDate || null)) return;        // 只是關燈箱,頁面不用重畫
    var data = state.data, i = sn.selected;
    if (sn.pid && !(data[i] && (data[i].pid || data[i].name) === sn.pid)) {             // 資料順序變了 → 用植物 ID 找回來
      i = data.map(function (p) { return p.pid || p.name; }).indexOf(sn.pid);
      if (i < 0) { i = 0; if (sn.view === 'detail') sn.view = 'lobby'; }
    }
    state.view = sn.view; state.tab = sn.tab || 0; state.selected = i || 0; state.indiv = sn.indiv || 0;
    state.diaryDate = sn.diaryDate; state.species = sn.species; state.fernTag = sn.fernTag || null; state.article = sn.article; state.kbGroup = sn.kbGroup; state.kbQ = sn.kbQ || '';
    state.indivOpen = false;
    navRestoring = true; render(); navRestoring = false;
    var y = sn.y || 0; setTimeout(function () { window.scrollTo(0, y); }, 60);
  });

  // ---- 畫面 ----
  function headerHTML(eyebrow, title, subtitle, withStats, totalPlants, totalPhotos, mid) {
    var stats = withStats ?
      '<div class="stats">' +
        '<div class="stat"><div class="num">' + totalPlants + '</div><div class="lbl">種植物</div></div>' +
        '<div class="stat"><div class="num">' + totalPhotos + '</div><div class="lbl">張照片</div></div>' +
      '</div>' : '';
    return '<div class="head' + (mid ? ' has-mid' : '') + '"><div>' +
      '<div class="eyebrow">' + esc(eyebrow) + '</div>' +
      (title ? '<h1 class="title">' + esc(title) + '</h1>' : '') +
      '<p class="subtitle">' + esc(subtitle) + '</p>' +
      '</div>' + (mid || '') + stats + '</div>';
  }

  // GSAP 交錯進場(有載 GSAP 才跑;沒有就靜態顯示,不影響功能)。
  function animCards(sel, y) {
    if (!window.gsap) return;
    if (window.SITE_CONFIG && SITE_CONFIG.effects && SITE_CONFIG.effects.cardEntrance === false) return;
    try {
      window.gsap.from(sel, {
        opacity: 0, y: (y || 24), duration: 0.5, stagger: 0.05,
        ease: 'power2.out', clearProps: 'opacity,transform', overwrite: true
      });
    } catch (e) {}
  }
  window.__animLobby = function () { animCards('#app .cat-card', 26); };

  // 購物:價格 + 加入購物車(只有 SHOP.enabled 才出現)。
  function shopRow(p, idx, big) {
    if (!(window.SHOP && window.SHOP.enabled)) return '';
    var price = window.SHOP.fmt(p.name) || '價格洽詢';
    return '<div class="pc-shop' + (big ? ' big' : '') + '">' +
      '<span class="pc-price">' + esc(price) + '</span>' +
      '<button class="cart-btn" data-act="add-cart" data-i="' + idx + '">＋ 加入購物車</button>' +
    '</div>';
  }

  // 進階微互動:植物卡跟隨滑鼠 3D 傾斜 + 按鈕磁吸(需 GSAP;觸控/減少動態自動跳過)。
  var _reduceMotion = false;
  try { _reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}

  function wireTilt() {
    document.querySelectorAll('#app .plant-card').forEach(function (card) {
      card.addEventListener('pointermove', function (e) {
        if (e.pointerType === 'touch') return;
        var r = card.getBoundingClientRect();
        var px = (e.clientX - r.left) / r.width - 0.5;
        var py = (e.clientY - r.top) / r.height - 0.5;
        window.gsap.to(card, { rotateY: px * 8, rotateX: -py * 8, y: -8, scale: 1.02, transformPerspective: 800, transformOrigin: 'center', duration: 0.4, ease: 'power2.out', overwrite: 'auto' });
      });
      card.addEventListener('pointerleave', function () {
        window.gsap.to(card, { rotateY: 0, rotateX: 0, y: 0, scale: 1, duration: 0.6, ease: 'power3.out', overwrite: 'auto' });
      });
    });
  }

  function wireMagnetic() {
    document.querySelectorAll('#app .pill-btn, #app .tab').forEach(function (btn) {
      btn.addEventListener('pointermove', function (e) {
        if (e.pointerType === 'touch') return;
        var r = btn.getBoundingClientRect();
        window.gsap.to(btn, { x: (e.clientX - r.left - r.width / 2) * 0.3, y: (e.clientY - r.top - r.height / 2) * 0.4, duration: 0.3, ease: 'power2.out', overwrite: 'auto' });
      });
      btn.addEventListener('pointerleave', function () {
        window.gsap.to(btn, { x: 0, y: 0, duration: 0.5, ease: 'elastic.out(1,0.4)', overwrite: 'auto' });
      });
    });
  }

  function wireInteractions() {
    if (!window.gsap || _reduceMotion) return;
    var fx = (window.SITE_CONFIG && SITE_CONFIG.effects) || {};
    if (fx.cardTilt !== false) wireTilt();
    if (fx.magneticButtons !== false) wireMagnetic();
  }

  // 進入植物詳情時,名稱「一筆一畫」手寫出來(中文走 Hanzi Writer 筆順;英數淡入),寫完淡入 latin。
  var _lastTyped = -1;
  function _hwFallback(el, ch, size) {
    el.textContent = ch;
    el.style.font = '400 ' + size + 'px var(--serif)';
    el.style.color = 'var(--ink-strong)';
    el.style.lineHeight = size + 'px';
  }
  function runDetailIntro() {
    var t = document.getElementById('sf-dtitle'), la = document.getElementById('sf-dlatin');
    if (!t) return;
    var full = t.textContent;
    var showAll = function () { t.textContent = full; if (la) la.style.opacity = '1'; };
    if (_reduceMotion || !window.HanziWriter) { showAll(); return; }        // 降級:直接顯示
    if (state.selected === _lastTyped) { showAll(); return; }               // 切換個體不重寫
    _lastTyped = state.selected;

    var HW = (window.SITE_CONFIG && SITE_CONFIG.handwriting) || {};
    var spd = HW.cjkSpeed || 3.5;
    var dly = (typeof HW.cjkStrokeDelay === 'number') ? HW.cjkStrokeDelay : 10;
    var ld = HW.latinDuration || 0.42;
    var size = Math.round(parseFloat(getComputedStyle(t).fontSize) || 50);
    var isCJK = function (c) { return /[㐀-鿿豈-﫿]/.test(c); };
    var chars = Array.from(full);
    t.textContent = '';
    t.style.display = 'flex'; t.style.alignItems = 'center'; t.style.flexWrap = 'wrap'; t.style.minHeight = size + 'px';
    if (la) la.style.opacity = '0';

    // 全部字「同時」開寫(平行、快):中文照筆順、英數用手寫體由左到右書寫揭示;全部寫完淡入 latin。
    var pending = 0;
    function done() {
      if (--pending > 0) return;
      if (la) { if (window.gsap) window.gsap.to(la, { opacity: 1, duration: 0.4, ease: 'power2.out' }); else la.style.opacity = '1'; }
    }
    chars.forEach(function (ch) {
      if (ch === ' ') { var sp = document.createElement('span'); sp.style.width = '0.35em'; t.appendChild(sp); return; }
      pending++;
      if (isCJK(ch)) {
        var d = document.createElement('div'); d.style.cssText = 'width:' + size + 'px;height:' + size + 'px;flex:0 0 auto;'; t.appendChild(d);
        var moved = false, go = function () { if (moved) return; moved = true; done(); };
        setTimeout(go, 3500);
        try {
          var w = window.HanziWriter.create(d, ch, {
            width: size, height: size, padding: 1, showOutline: false, showCharacter: false,
            strokeColor: '#f4f8f4', strokeAnimationSpeed: spd, delayBetweenStrokes: dly,
            onLoadCharDataError: function () { _hwFallback(d, ch, size); go(); }
          });
          w.animateCharacter({ onComplete: go });
        } catch (e) { _hwFallback(d, ch, size); go(); }
      } else {
        var s = document.createElement('span');
        s.textContent = ch;
        s.style.cssText = "font-family:'Caveat',cursive;font-weight:600;font-size:" + Math.round(size * 1.12) + "px;line-height:" + size + "px;color:#f4f8f4;white-space:pre;clip-path:inset(0 100% 0 0);-webkit-clip-path:inset(0 100% 0 0);transition:clip-path " + ld + "s ease,-webkit-clip-path " + ld + "s ease;";
        t.appendChild(s);
        var moved2 = false, go2 = function () { if (moved2) return; moved2 = true; done(); };
        s.addEventListener('transitionend', go2, { once: true });
        setTimeout(go2, 1000);
        requestAnimationFrame(function () { s.style.clipPath = 'inset(0 0 0 0)'; s.style.webkitClipPath = 'inset(0 0 0 0)'; });
      }
    });
    if (pending === 0 && la) la.style.opacity = '1';
  }

  // ---- 知識庫(文章在 knowledge.js)----
  // 內文語法(一個字串 = 一行):'' 留白、'# 小標'、'• 條列'、'!img 圖|圖說'(連續兩張會並排)、
  // '| 欄 | 欄 |' 表格(連續的 | 行是同一張表,第一行是表頭;'|---|' 分隔行可有可無)、
  // '!note 文字' / '!good 文字' / '!bad 文字' 提示框;行內 **粗體**、[[標籤]](玩家 / 賣家 / 二手 會上色)
  function kbInline(s) {
    return esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\[\[(.+?)\]\]/g, function (m, t) {
      var c = /賣家/.test(t) ? ' s' : /二手|未證實/.test(t) ? ' u' : /玩家|科普|已證實/.test(t) ? ' g' : '';
      return '<span class="kb-tag' + c + '">' + t + '</span>';
    });
  }
  function kbFig(ln) {
    var parts = ln.replace(/^!img\s+/, '').split('|'), src = driveImg(parts[0].trim(), 1200);
    if (!src) return '';
    return '<figure class="kb-fig"><img src="' + esc(src) + '" alt="' + esc(parts[1] || '') +
      '" loading="lazy" decoding="async" data-act="zoom" data-url="' + esc(src) + '" onerror="this.parentNode.style.display=\'none\'">' +
      (parts[1] ? '<figcaption>' + esc(parts.slice(1).join('|').trim()) + '</figcaption>' : '') + '</figure>';
  }
  function kbTable(rows) {
    var cells = function (ln) { return ln.replace(/^\|/, '').replace(/\|\s*$/, '').split('|').map(function (c) { return c.trim(); }); };
    rows = rows.filter(function (ln) { return !/^\|[\s:\-|]+$/.test(ln); });
    if (!rows.length) return '';
    var head = cells(rows[0]), n = head.length;
    return '<div class="kb-tbl"><table class="kb-table"><thead><tr>' + head.map(function (c) { return '<th>' + kbInline(c) + '</th>'; }).join('') + '</tr></thead><tbody>' +
      rows.slice(1).map(function (ln) {
        var c = cells(ln); while (c.length < n) c.push('');
        return '<tr>' + c.map(function (x) { return '<td>' + kbInline(x) + '</td>'; }).join('') + '</tr>';
      }).join('') + '</tbody></table></div>';
  }
  function kbBodyHTML(body) {
    var html = '', inUl = false, L = body || [];
    function closeUl() { if (inUl) { html += '</ul>'; inUl = false; } }
    for (var i = 0; i < L.length; i++) {
      var ln = L[i];
      if (ln == null || ln === '') { closeUl(); html += '<div class="kb-gap"></div>'; continue; }
      ln = String(ln);
      if (/^!img\s/.test(ln)) {   // '!img 路徑或DriveID|圖說';連續的圖並排
        closeUl();
        var figs = [kbFig(ln)];
        while (i + 1 < L.length && /^!img\s/.test(String(L[i + 1] || ''))) figs.push(kbFig(String(L[++i])));
        figs = figs.filter(Boolean);
        html += figs.length > 1 ? '<div class="kb-figs">' + figs.join('') + '</div>' : figs.join('');
        continue;
      }
      if (/^\|/.test(ln)) {
        closeUl();
        var rows = [ln];
        while (i + 1 < L.length && /^\|/.test(String(L[i + 1] || ''))) rows.push(String(L[++i]));
        html += kbTable(rows); continue;
      }
      var box = ln.match(/^!(note|good|bad)\s+(.*)$/);
      if (box) { closeUl(); html += '<div class="kb-box kb-' + box[1] + '">' + kbInline(box[2]) + '</div>'; continue; }
      if (/^#\s/.test(ln)) { closeUl(); html += '<h3 class="kb-h">' + esc(ln.replace(/^#\s/, '')) + '</h3>'; continue; }
      if (/^[•\-]\s/.test(ln)) { if (!inUl) { html += '<ul class="kb-ul">'; inUl = true; } html += '<li>' + kbInline(ln.replace(/^[•\-]\s/, '')) + '</li>'; continue; }
      closeUl(); html += '<p class="kb-p">' + kbInline(ln) + '</p>';
    }
    closeUl();
    return html;
  }
  // 知識庫搜尋:關鍵字(空白分開 = 都要有)+ 關聯字(同一組的詞互相帶出,例 發黑 ↔ 黑腐、介質 ↔ 水苔)
  var KB_SYN = [
    ['發黑', '黑化', '變黑', '黑斑', '黑腐', '黑腐病'], ['爛根', '根腐', '爛芽', '爛心', '黑腐'],
    ['澆水', '給水', '水分', '缺水', '泡水', '腰水', '控水', '乾透'], ['濕度', '加濕', '噴霧', '保濕', '潮濕'],
    ['光照', '日照', '光線', '遮光', '曬傷', '日灼', '強光', '弱光', '補光', '植物燈', 'led', 'lux'],
    ['溫度', '低溫', '高溫', '寒流', '耐寒', '耐熱', '保暖'], ['冬天', '冬季', '入冬', '寒流', '休眠', '低溫', '冬眠'],
    ['夏天', '夏季', '酷暑', '高溫', '秋老虎', '悶熱'], ['休眠', '冬眠', '停水', '減水'],
    ['介質', '用土', '土壤', '水苔', '顆粒', '赤玉土', '鹿沼土', '泥炭', '椰塊', '椰纖', '輕石', '日向土', '石灰石', '樹皮', '碳化稻殼', '矽藻土', '硅藻土'],
    ['肥料', '施肥', '追肥', '液肥', '緩效肥', '開花肥', '氮', '磷鉀'],
    ['病蟲害', '蟲', '介殼蟲', '粉介殼蟲', '紅蜘蛛', '薊馬', '蚜蟲', '黴菌', '真菌', '細菌', '殺菌'],
    ['通風', '悶', '風扇', '空氣', '抽風'], ['繁殖', '分株', '側芽', '孢子', '播種', '扦插', '嫁接', '小苗'],
    ['上板', '板植', '換盆', '換板', '綁', '盆植'], ['冠', '冠羽', '鬍鬚冠', '細尖冠', '綿密冠'],
    ['鹿角蕨', 'platycerium', '孢子葉', '營養葉'], ['仙人掌', 'cactus', 'cactaceae'], ['塊根', 'caudex'], ['龍舌蘭', 'agave'], ['大戟', 'euphorbia']
  ];
  function kbTerms(q) {
    return String(q || '').toLowerCase().split(/[\s,，、]+/).filter(Boolean).map(function (w) {
      var rel = [];
      KB_SYN.forEach(function (g) { if (g.some(function (x) { return x === w || (w.length >= 2 && x.indexOf(w) >= 0); })) g.forEach(function (x) { if (x !== w && rel.indexOf(x) < 0) rel.push(x); }); });
      return { w: w, rel: rel };
    });
  }
  function kbPlain(ln) { return String(ln || '').replace(/^!img\s.*$/, '').replace(/^\|[\s:\-|]+$/, '').replace(/^!(note|good|bad)\s+/, '').replace(/^#\s|^[•\-]\s/, '').replace(/^\||\|\s*$/g, '').replace(/\s*\|\s*/g, ' / ').replace(/\*\*|\[\[|\]\]/g, '').trim(); }
  function kbSearch(arts, q) {
    var terms = kbTerms(q); if (!terms.length) return null;
    var out = [];
    arts.forEach(function (a) {
      var head = [a.title, a.lead, a.short, a.group, a.cat].join(' ').toLowerCase();
      var lines = (a.body || []).map(kbPlain).filter(Boolean), body = lines.join('\n').toLowerCase();
      var score = 0, all = true, hitWords = [];
      terms.forEach(function (t) {
        var s1 = 0;
        if (a.title && a.title.toLowerCase().indexOf(t.w) >= 0) s1 += 8;
        if (head.indexOf(t.w) >= 0) s1 += 4;
        if (body.indexOf(t.w) >= 0) s1 += 2 + Math.min(4, body.split(t.w).length - 2);
        if (s1) hitWords.push(t.w);
        else t.rel.forEach(function (r) { if (head.indexOf(r) >= 0 || body.indexOf(r) >= 0) { s1 = Math.max(s1, 1); if (hitWords.indexOf(r) < 0) hitWords.push(r); } });
        if (!s1) all = false; score += s1;
      });
      if (!all) return;
      var line = '';
      for (var i = 0; i < lines.length && !line; i++) { var l = lines[i].toLowerCase(); if (hitWords.some(function (w) { return l.indexOf(w) >= 0; })) line = lines[i]; }
      if (line.length > 90) {
        var lw = line.toLowerCase(), k = Math.min.apply(null, hitWords.map(function (w) { var j = lw.indexOf(w); return j < 0 ? 1e9 : j; }));
        var st0 = Math.max(0, Math.min(k - 25, line.length - 90));
        line = (st0 ? '…' : '') + line.slice(st0, st0 + 90) + (st0 + 90 < line.length ? '…' : '');
      }
      out.push({ a: a, score: score, line: line, words: hitWords, related: terms.some(function (t) { return hitWords.indexOf(t.w) < 0; }) });
    });
    return out.sort(function (x, y) { return y.score - x.score; });
  }
  function kbMark(text, words) {
    var h = esc(text);
    words.slice().sort(function (a, b) { return b.length - a.length; }).forEach(function (w) {
      var ew = esc(w).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      h = h.replace(new RegExp('(' + ew + ')(?![^<]*>)', 'gi'), '<mark>$1</mark>');
    });
    return h;
  }
  var KB_PRIV = '__private';
  function kbResultsHTML() {
    var cats = (window.SF_KNOWLEDGE_CATS || []), arts = (window.SF_KNOWLEDGE || []);
    var cur = state.kbGroup || '全部';
    var shown = arts.filter(function (a) { return cur === '全部' || (cur === KB_PRIV ? !!a.adminOnly : (a.group || '其他') === cur); });
    var hits = kbSearch(arts, state.kbQ);          // 有輸入搜尋 → 一律搜全部文章,不看上面選了哪個標籤
    if (hits) {
      var rel = kbTerms(state.kbQ).reduce(function (o, t) { return o.concat(t.rel.slice(0, 6)); }, []);
      var direct = hits.filter(function (h) { return !h.related; }).length;
      return '<div class="kb-sinfo">找到 ' + direct + ' 篇' + (hits.length > direct ? '<span class="mute2">,另有 ' + (hits.length - direct) + ' 篇用關聯字找到(排在後面)</span>' : '') + 
        (rel.length ? '<span class="kb-rel">關聯字:' + rel.slice(0, 10).map(function (r) { return '<span class="kb-relw" data-act="kb-q" data-id="' + esc(r) + '">' + esc(r) + '</span>'; }).join('') + '</span>' : '') + '</div>' +
        (hits.length ? '<div class="kb-grid">' + hits.map(function (h) {
          var a = h.a;
          return '<div class="kb-card" data-act="article" data-id="' + esc(a.id) + '">' +
            '<div class="kb-ccat">' + esc(a.cat) + (a.group ? ' · ' + esc(a.group) : '') + '</div>' +
            '<div class="kb-ctitle">' + (a.adminOnly ? '🔒 ' : '') + kbMark(a.title, h.words) + '</div>' +
            (h.line ? '<div class="kb-clead">' + kbMark(h.line, h.words) + '</div>' : (a.lead ? '<div class="kb-clead">' + kbMark(a.lead, h.words) + '</div>' : '')) +
            '<div class="kb-more">閱讀 →</div></div>';
        }).join('') + '</div>' : '<p class="kb-none">沒有找到相關文章,換個說法試試(例:發黑、介質、冬天、澆水)。</p>');
    }
    return cats.map(function (c) {
      var items = shown.filter(function (a) { return a.cat === c; });
      if (!items.length) return '';
      var lockCat = (window.SF_KNOWLEDGE_PRIVATE_CATS || []).indexOf(c) >= 0;
      return '<div class="kb-sec"><div class="kb-cat">' + esc(c) + (lockCat ? '<span class="kb-lock">🔒 只有你看得到</span>' : '') + '</div><div class="kb-grid">' +
        items.map(function (a) {
          var sq = a.cat === '介質介紹';
          return '<div class="kb-card' + (sq ? ' kb-card-sq' : '') + '" data-act="article" data-id="' + esc(a.id) + '">' +
            (sq ? kbSquare(a) : '') +
            '<div class="kb-ctitle">' + (a.adminOnly ? '🔒 ' : '') + esc(a.title) + '</div>' +
            (a.lead ? '<div class="kb-clead">' + esc(a.lead) + '</div>' : '') +
            '<div class="kb-more">閱讀 →</div></div>';
        }).join('') + '</div></div>';
    }).join('');
  }
  function kbRefresh() { var r = document.getElementById('kb-results'); if (r) { r.innerHTML = kbResultsHTML(); animCards('#kb-results .kb-card', 12); } }
  function renderKnowledge() {
    var cats = (window.SF_KNOWLEDGE_CATS || []), arts = (window.SF_KNOWLEDGE || []);
    var cur = state.kbGroup || '全部';
    // 依文章出現順序收集不重複的「植物類別」
    var groups = [];
    arts.forEach(function (a) { var g = a.group || '其他'; if (groups.indexOf(g) < 0) groups.push(g); });
    // 私人文章(🔒,例「肥料」那幾篇)合成一顆「🔒 私人」標籤,排在「全部」後面第一個;全是私人文章的類別不另外列。
    // 只有管理者讀得到私人文章,所以訪客本來就看不到這顆
    var hasPriv = arts.some(function (a) { return a.adminOnly; });
    groups = groups.filter(function (g) { var xs = arts.filter(function (a) { return (a.group || '其他') === g; }); return !(xs.length && xs.every(function (a) { return a.adminOnly; })); });
    var chips = '<div class="kb-filter" data-lay="kb.filter">' +
      ['全部'].concat(hasPriv ? [KB_PRIV] : [], groups).map(function (g) {
        var lock = g === KB_PRIV;
        return '<span class="kb-chip' + (g === cur ? ' on' : '') + (lock ? ' lock' : '') + '" data-act="kb-group" data-id="' + esc(g) + '"' + (lock ? ' title="私人:只有你看得到"' : '') + '>' + (lock ? '🔒 私人' : esc(g)) + '</span>';
      }).join('') + '</div>';
    app.innerHTML = '<div class="wrap kb-wrap">' +
      '<div class="back-row" data-lay="kb.back"><span class="pill-btn" data-act="lobby">← 回到分類大廳</span></div>' +
      '<div data-lay="kb.header">' + headerHTML('Knowledge · 植物知識庫', '知識庫', '照護、病蟲害、繁殖與科普——把經驗整理成一篇篇。', false) + '</div>' +
      '<div class="kb-sbox" data-lay="kb.search"><input id="kbq" type="search" autocomplete="off" placeholder="搜尋文章:例 發黑、介質、冬天、澆水…" value="' + esc(state.kbQ || '') + '">' +
        (state.kbQ ? '<span class="kb-sx" data-act="kb-q" data-id="" title="清除">✕</span>' : '') + '</div>' +
      chips +
      (state.admin ? '<div class="ed-bar">' + edBtn('ed-art-new', '+ 新增文章') + '</div>' : '') +
      '<div id="kb-results">' + kbResultsHTML() + '</div></div>';
    animCards('#app .kb-card', 18);
    var qi = document.getElementById('kbq');
    if (qi) {                                  // 打字時只更新結果(不重畫整頁,注音選字中先不動)
      var composing = false;
      var upd = function () {
        state.kbQ = qi.value;
        if (state.kbQ && state.kbGroup && state.kbGroup !== '全部') {        // 開始搜尋 → 標籤回到「全部」
          state.kbGroup = null;
          [].forEach.call(document.querySelectorAll('.kb-chip'), function (c) { c.classList.toggle('on', c.getAttribute('data-id') === '全部'); });
        }
        kbRefresh();
        var x = document.querySelector('.kb-sx');
        if (state.kbQ && !x) qi.insertAdjacentHTML('afterend', '<span class="kb-sx" data-act="kb-q" data-id="" title="清除">✕</span>');
        if (!state.kbQ && x) x.remove();
      };
      qi.addEventListener('compositionstart', function () { composing = true; });
      qi.addEventListener('compositionend', function () { composing = false; upd(); });
      qi.addEventListener('input', function (e) { if (composing || e.isComposing) return; upd(); });
    }
  }
  // 介質介紹:固定正方形圖框(沒圖時顯示名稱佔位)
  function kbSquare(a, big) {
    var src = a.img ? driveImg(a.img, big ? 900 : 500) : null;
    return '<div class="kb-sq' + (big ? ' kb-sq-big' : '') + '">' +
      (src ? '<img src="' + esc(src) + '" alt="' + esc(a.title) + '" loading="lazy" decoding="async"' +
        (big ? ' data-act="zoom" data-url="' + esc(src) + '"' : '') + ' onerror="this.remove()">' : '') +
      '<span class="kb-sq-ph">' + esc(a.short || a.title) + '</span></div>' +
      (big && src && a.imgCredit ? '<div class="kb-sq-credit">' + esc(a.imgCredit) + '</div>' : '');
  }
  function renderArticle() {
    var arts = (window.SF_KNOWLEDGE || []), a = null;
    for (var i = 0; i < arts.length; i++) { if (arts[i].id === state.article) { a = arts[i]; break; } }
    if (!a) { go('knowledge'); return; }
    var cover = a.cat === '介質介紹' ? kbSquare(a, true) :
      (a.img ? '<div class="kb-cover">' + coverImg(a.img, 1400, a.title) + '</div>' : '');
    app.innerHTML = '<div class="wrap narrow kb-article">' +
      '<div class="back-row" data-lay="kb.abk"><span class="pill-btn" data-act="knowledge">← 回到知識庫</span></div>' +
      '<div class="eyebrow">' + esc(a.cat) + (a.adminOnly ? ' · 🔒 私人(只有你看得到)' : '') + '</div>' +
      '<h1 class="title kb-arttitle">' + esc(a.title) + '</h1>' +
      (state.admin ? '<div class="ed-bar">' + edBtn('ed-art', '✎ 編輯文章') + edBtn('ed-art-del', '刪除') + '</div>' : '') +
      (a.lead ? '<div class="kb-artlead">' + esc(a.lead) + '</div>' : '') +
      cover +
      '<div class="kb-body">' + kbBodyHTML(a.body) + '</div>' +
      '<div class="detail-footer"><span class="pill-btn" data-act="knowledge">↑ 回到知識庫</span></div>' +
    '</div>';
  }

  // ---- 搜尋:打中文/學名/分類,點結果直接跳到該株成長頁 ----
  function plantCatIndex(p) {
    var cats = normCats(), zh = catOf(p, cats);
    for (var i = 0; i < cats.length; i++) { if (cats[i].zh === zh) return i; }
    return 0;
  }
  // 引號正規化:彎引號 ‘ ’ 與直引號 ' 視為相同(資料夾/學名用彎引號,使用者搜尋可能打直的)
  function normQuotes(s) { return String(s == null ? '' : s).replace(/[‘’ʼ]/g, "'").replace(/[“”]/g, '"'); }
  // 搜尋:先找完全符合的;找不到再容錯(中文打錯 / 少打一個字、學名拼錯一兩個字母、簡體字也找得到)
  var S2T = { '奥': '奧', '龙': '龍', '兰': '蘭', '银': '銀', '叶': '葉', '树': '樹', '宝': '寶', '凤': '鳳', '锦': '錦', '龟': '龜', '丝': '絲', '带': '帶', '缀': '綴',
    '华': '華', '绿': '綠', '黄': '黃', '红': '紅', '蓝': '藍', '万': '萬', '狮': '獅', '头': '頭', '鲸': '鯨', '飞': '飛', '翁': '翁', '灵': '靈', '鸟': '鳥',
    '鳞': '鱗', '猫': '貓', '岩': '岩', '雾': '霧', '云': '雲', '凤': '鳳', '桃': '桃', '圣': '聖', '帝': '帝', '冠': '冠', '剑': '劍', '东': '東', '亚': '亞',
    '马': '馬', '达': '達', '罗': '羅', '尔': '爾', '兽': '獸', '虫': '蟲', '仙': '仙', '人': '人', '掌': '掌', '块': '塊', '肉': '肉', '观': '觀', '杰': '傑',
    '圆': '圓', '爱': '愛', '丽': '麗', '雪': '雪', '晶': '晶', '纹': '紋', '斗': '鬥', '戟': '戟', '麟': '麟', '鹰': '鷹', '恋': '戀', '梦': '夢', '贝': '貝', '龟甲': '龜甲' };
  function s2t(q) { return String(q).replace(/[\u4e00-\u9fff]/g, function (c) { return S2T[c] || c; }); }
  function lev(a, b, max) {                                  // 編輯距離(超過 max 就提早放棄)
    if (Math.abs(a.length - b.length) > max) return max + 1;
    var prev = [], cur, i, j;
    for (j = 0; j <= b.length; j++) prev[j] = j;
    for (i = 1; i <= a.length; i++) {
      cur = [i]; var best = i;
      for (j = 1; j <= b.length; j++) { cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); if (cur[j] < best) best = cur[j]; }
      if (best > max) return max + 1;
      prev = cur;
    }
    return prev[b.length];
  }
  function searchMatches(q) {
    q = s2t(normQuotes(q || '').trim().toLowerCase());
    if (!q) return [];
    var data = state.data || [], out = [], cjk = /[\u3400-\u9fff]/.test(q);
    var qz = q.replace(/\s+/g, ''), toks = q.split(/[^a-z0-9]+/).filter(function (x) { return x.length >= 4; });
    for (var i = 0; i < data.length; i++) {
      var p = data[i];
      var ivs = normIndiv(p), ivHit = -1, idHit = '', score = 0;
      for (var k = 0; k < ivs.length; k++) {                  // 個體 ID(PL-015-008)或個體暱稱命中 → 直接開到該個體
        var iid = String(ivs[k].id || '').toLowerCase(), inm = String(ivs[k].name || '').toLowerCase();
        if ((iid && iid.indexOf(q) >= 0) || (inm && inm.indexOf(q) >= 0)) { ivHit = k; idHit = ivs[k].id; score = 95; break; }
      }
      var name = dispName(p).toLowerCase();
      var hay = normQuotes(name + ' ' + (p.latin || '') + ' ' + (p.category || '') + ' ' + (p.pid || '')).toLowerCase();
      if (hay.indexOf(q) >= 0) { var ns = name.indexOf(q) === 0 ? 100 : 90; if (ns > score) { score = ns; ivHit = -1; idHit = ''; } }   // 名稱本身符合比個體暱稱優先
      if (!score && cjk && qz.length >= 2) {                  // 中文:照順序對到的字 ≥ 字數 − 1(少打 / 打錯一個字)
        var pos = 0, hit = 0;
        for (var c = 0; c < qz.length; c++) { var at = name.indexOf(qz[c], pos); if (at >= 0) { hit++; pos = at + 1; } }
        if (hit >= qz.length - 1 && hit >= 2) score = 40 + hit - Math.abs(name.length - qz.length) * 0.5;
        else if (qz.length === 2 && hit === 1 && name[0] === qz[0]) score = 35;      // 兩個字打錯一個:第一個字對就算
      }
      if (!score && toks.length) {                            // 學名:拼錯 1~2 個字母也找得到
        var words = normQuotes(p.latin || '').toLowerCase().split(/[^a-z]+/).filter(function (w) { return w.length >= 3; });
        var okAll = toks.every(function (tk) {
          var max = tk.length >= 7 ? 2 : 1;
          return words.some(function (w) { return lev(tk, w, max) <= max || (w.length > tk.length && lev(tk, w.slice(0, tk.length), max) <= max); });
        });
        if (okAll) score = 30;
      }
      if (score) out.push({ i: i, p: p, iv: ivHit, id: idHit || p.pid || '', sc: score - name.length * 0.01 });   // 同分時名字短的(最接近的)在前
    }
    out.sort(function (a, b) { return b.sc - a.sc; });
    return out.slice(0, 16);
  }
  function renderSearchResults(q) {
    var box = document.getElementById('sf-results');
    if (!box) return;
    if (!q || !q.trim()) { box.innerHTML = ''; box.classList.remove('open'); return; }
    var ms = searchMatches(q), cats = normCats();
    if (!ms.length) { box.innerHTML = '<div class="search-empty">找不到「' + esc(q) + '」</div>'; box.classList.add('open'); return; }
    box.innerHTML = ms.map(function (m) {
      var zh = catOf(m.p, cats);
      return '<div class="search-item" data-act="search-open" data-i="' + m.i + '" data-iv="' + (m.iv >= 0 ? m.iv : '') + '">' +
        '<span class="si-name">' + esc(dispName(m.p)) + (m.id ? ' <span class="si-id">' + esc(m.id) + '</span>' : '') + '</span>' +
        (m.p.latin ? '<span class="si-latin">' + esc(m.p.latin) + '</span>' : '<span class="si-latin"></span>') +
        '<span class="si-cat">' + esc(zh) + '</span></div>';
    }).join('');
    box.classList.add('open');
  }
  function openFromSearch(i, ivIdx) {
    var p = (state.data || [])[i];
    if (!p) return;
    var ivs = normIndiv(p);
    state.selected = i; state.diaryDate = null;
    state.indiv = (typeof ivIdx === 'number' && ivIdx >= 0 && ivIdx < ivs.length) ? ivIdx : firstIndivIndex(ivs);
    state.indivOpen = false; state.tab = plantCatIndex(p);
    go('detail');
  }
  // 深連結:?id=PL-015-008(個體)或 ?id=PL-015(植物)→ 直接開該頁;找不到就照常進大廳
  function openFromUrlId() {
    var q;
    try { q = new URLSearchParams(location.search).get('id'); } catch (e) { q = null; }
    if (!q) return false;
    q = String(q).trim().toUpperCase();
    var data = state.data || [];
    for (var i = 0; i < data.length; i++) {
      var ivs = normIndiv(data[i]);
      for (var k = 0; k < ivs.length; k++) if (String(ivs[k].id || '').toUpperCase() === q) { openFromSearch(i, k); return true; }
      if (String(data[i].pid || '').toUpperCase() === q) { openFromSearch(i); return true; }
    }
    return false;
  }
  function wireSearch() {
    var inp = document.getElementById('sf-search');
    if (!inp) return;
    inp.addEventListener('input', function () { renderSearchResults(inp.value); });
    inp.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { var ms = searchMatches(inp.value); if (ms.length) openFromSearch(ms[0].i); }
      else if (e.key === 'Escape') { inp.value = ''; renderSearchResults(''); }
    });
  }

  function renderLobby() {
    var cats = normCats();
    var data = state.data || [];
    var plantsOnly = data.filter(function (p) { return !isRep(p); });
    var totalPlants = plantsOnly.length;
    var totalPhotos = plantsOnly.reduce(function (s, p) { return s + photoCount(p); }, 0);

    var diaryI = -1;
    var cards = cats.map(function (c, i) {
      if (c.zh === '日記') { diaryI = i; return ''; }       // 日記不在分類格裡:下方的小入口(私人時只有管理者看得到)
      var count = data.filter(function (p) { return catOf(p, cats) === c.zh; }).length;
      var useModel = !!c.model;
      var useFern = !useModel && ((c.fx === 'staghorn-fern') || (c.zh === '鹿角蕨'));
      var visual;
      if (useModel) {
        // 真實 3D 模型(.glb)當互動封面,可拖曳旋轉檢視
        visual = '<model-viewer src="' + esc(c.model) + '" poster="' + esc(c.model.replace(/\.glb$/i, '-poster.webp')) + '" camera-controls auto-rotate autoplay auto-rotate-delay="0" rotation-per-second="24deg" disable-zoom interaction-prompt="none" exposure="1.05" shadow-intensity="0.9" environment-image="neutral" touch-action="pan-y" alt="' + esc(c.name) + ' 3D"><div slot="poster" class="mv-orb"></div></model-viewer>';
      } else if (useFern) {
        // 互動式程序生成 3D 鹿角蕨元件(滑鼠視差)
        visual = '<staghorn-fern accent="#9ccb6f" frond-color="#7c9a56" basal-color="#45502a" fronds="9"></staghorn-fern>';
      } else {
        var cover = c.cover;
        if (!cover) { var fp = data.find(function (p) { return catOf(p, cats) === c.zh && visCover(p); }); if (fp) cover = visCover(fp); }
        visual = '<div class="placeholder"><span>＋ 分類封面</span></div>' + coverImg(cover, 1000, c.name);
      }
      return '<div class="cat-card' + ((useModel || useFern) ? ' fern-card' : '') + '" data-act="enter" data-i="' + i + '">' +
        visual +
        '<div class="cat-shade"></div>' +
        '<div class="cat-meta"><div class="cat-nameblock"><div class="cat-name">' + esc(c.zh) + '</div>' +
        (c.latin ? '<div class="cat-latin">' + esc(c.latin) + '</div>' : '') + '</div>' +
        '<div class="chip">' + count + ' 種</div></div>' +
      '</div>';
    }).join('');

    app.innerHTML = '<div class="wrap lobby">' +
      '<div data-lay="lobby.header">' + headerHTML('Herbarium · 分類選單', '', ((window.SITE_CONFIG && SITE_CONFIG.site && SITE_CONFIG.site.lobbySubtitle) || '選一個分類,進入觀看。'), true, totalPlants, totalPhotos, socialBar()) + '</div>' +
      '<div class="lobby-search" data-lay="lobby.search">' +
        '<input id="sf-search" type="search" placeholder="🔍 搜尋植物(中文 / 學名 / 分類)…" autocomplete="off" aria-label="搜尋植物">' +
        '<div id="sf-results" class="search-results"></div>' +
      '</div>' +
      '<div class="card-grid" data-lay="lobby.cards">' + cards + '</div>' + reptileDoor() + diaryDoor(diaryI) + recentStrip() + '</div>';
    animCards('#app .cat-card', 26);
    wireSearch();
  }

  // 大廳的「日記」入口:有讀到日記才出現(私人時只有登入的管理者讀得到);管理者可以在這裡切換公開 / 私人
  function diaryDoor(ci) {
    var dp = (state.data || []).filter(function (p) { return p.category === '日記'; })[0];
    if (!dp || ci < 0) return '';
    var tl = normIndiv(dp)[0].timeline || [];
    var days = {}; tl.forEach(function (t) { if (t.date) days[t.date] = 1; });
    var pics = tl.filter(function (t) { return t.photo && !t.video; }).sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); })
      .map(function (t) { return t.photo; }).slice(0, 4);
    var pub = window.SWF_DIARY_PUBLIC !== false;
    var sw = state.admin ? '<span class="dd-switch' + (pub ? ' on' : '') + '" data-act="diary-pub" role="switch" aria-checked="' + pub + '" tabindex="0" title="切換日記公開 / 私人">' +
      '<span class="dd-knob"></span><span class="dd-lab">' + (pub ? '🌐 公開' : '🔒 私人') + '</span></span>' : '';
    return '<div class="rep-door diary-door" data-act="enter" data-i="' + ci + '" role="button" tabindex="0" data-lay="lobby.diary">' +
      '<div class="rd-pics">' + (pics.length ? pics.map(function (c) { return '<div class="rd-pic">' + coverImg(c, 500, '') + '</div>'; }).join('') : '<div class="rd-pic rd-empty">📔</div>') + '</div>' +
      '<div class="rd-text"><div class="eyebrow">Diary · 日記</div><div class="rd-title">我的植物日記</div>' +
        '<div class="rd-sub">' + Object.keys(days).length + ' 篇日記' + (state.admin && !pub ? ' · 只有你看得到' : '') + '</div></div>' +
      sw + '<span class="rd-go">進入 →</span></div>';
  }

  // 大廳的「爬蟲世界」入口
  function reptileDoor() {
    var all = reps(); if (!all.length) return '';
    var own = all.filter(function (x) { return !x.p.wish; }), wish = all.length - own.length;
    var pics = own.concat(all.filter(function (x) { return x.p.wish; })).map(function (x) { return visCover(x.p); }).filter(Boolean).slice(0, 4);
    return '<div class="rep-door" data-act="reptiles" role="button" tabindex="0" data-lay="lobby.reptiles">' +
      '<div class="rd-pics">' + (pics.length ? pics.map(function (c) { return '<div class="rd-pic">' + coverImg(c, 500, '') + '</div>'; }).join('') : '<div class="rd-pic rd-empty">🦎</div>') + '</div>' +
      '<div class="rd-text"><div class="eyebrow">Reptile World · 爬蟲世界</div><div class="rd-title">進入我的爬蟲世界</div>' +
        '<div class="rd-sub">' + own.length + ' 隻寵物' + (wish ? ' · ' + wish + ' 個目標' : '') + '</div></div>' +
      '<span class="rd-go">進入 →</span></div>';
  }
  function renderReptiles() {
    var all = reps(), own = all.filter(function (x) { return !x.p.wish; }), wish = all.filter(function (x) { return x.p.wish; });
    var photos = own.reduce(function (n, x) { return n + photoCount(x.p); }, 0);
    app.innerHTML = '<div class="wrap reptile-world">' +
      '<div class="back-row"><span class="pill-btn" data-act="lobby">← 回到分類大廳</span></div>' +
      headerHTML('Reptile World · 爬蟲世界', '我的爬蟲世界', own.length + ' 隻寵物 · ' + photos + ' 張照片' + (wish.length ? ' · ' + wish.length + ' 個目標' : ''), false) +
      '<div class="tl-head"><h2>我的爬蟲</h2><div class="tl-order">' + own.length + ' 隻</div></div>' +
      (own.length ? '<div class="card-grid">' + own.map(function (x) { return plantCardHTML(x.p, x.i); }).join('') + '</div>'
                  : '<p class="subtitle">還沒有寵物。在 Drive「爬蟲」資料夾建立「名字-品種」的資料夾就會出現。</p>') +
      (wish.length ? '<div class="tl-head"><h2>目標清單</h2><div class="tl-order">還沒擁有 · ' + wish.length + '</div></div>' +
        '<div class="card-grid wish-grid">' + wish.map(function (x) { return plantCardHTML(x.p, x.i); }).join('') + '</div>' : '') +
      '</div>';
    animCards('#app .plant-card', 20);
  }

  // ---- 關於頁(獨立整頁;文案在 about.js,字型延遲載入)----
  var _wenkaiLoaded = false;
  function loadAboutFont() {
    if (_wenkaiLoaded) return;
    _wenkaiLoaded = true;
    var url = window.SF_ABOUT_FONT;
    if (!url) return;                       // 留空=用網站預設襯線
    var l = document.createElement('link');
    l.rel = 'stylesheet'; l.href = url;
    document.head.appendChild(l);
  }
  function renderAbout() {
    loadAboutFont();
    var lines = (window.SF_ABOUT && window.SF_ABOUT.length) ? window.SF_ABOUT : ['（關於文案待補:編輯 about.js）'];
    var body = lines.map(function (ln) {
      if (ln === '' || ln == null) return '<div class="ab-gap"></div>';
      if (/^—/.test(ln)) return '<div class="ab-sig">' + esc(ln) + '</div>';
      return '<div class="ab-line">' + esc(ln) + '</div>';
    }).join('');
    app.innerHTML = '<div class="wrap about-wrap">' +
      '<div class="about-scrim"></div>' +
      '<div class="back-row" data-lay="about.back"><span class="pill-btn" data-act="lobby">← 回到分類大廳</span></div>' +
      (state.admin ? '<div class="ed-bar ed-center">' + edBtn('ed-about', '✎ 編輯關於頁') + '</div>' : '') +
      '<div class="about-doc" data-lay="about.doc">' + body + '</div>' +
    '</div>';
    animCards('#app .ab-line', 14);
  }

  // 一張植物卡(分類牆與「我的收藏」共用);i = 這株在 state.data 的位置
  function plantCardHTML(p, i) {
    var cover = coverImg(visCover(p), (window.innerWidth || 1200) < 640 ? 420 : 900, p.name);   // 手機一排三張,卡片小
    var ph = cover ? '' : '<div class="placeholder"><span>' + (p.wish ? '還沒有照片' : state.admin ? '＋ 封面照片' : '照片準備中') + '</span></div>';
    return '<div class="plant-card" data-act="open" data-i="' + i + '">' +
      '<div class="pc-cover">' + ph + cover +
        (p.pid ? '<span class="pc-pid">' + esc(p.pid) + '</span>' : '') +
        (p.wish ? '<span class="pc-wish">目標</span>' : '') +
        '<span class="pc-count">' + photoCount(p) + ' 張</span>' +
        (AUC && AUC.liveFor(p.key) ? '<span class="pc-auc">競標中</span>' : '') +
        (SOC && SOC.isFav(p.key) ? '<span class="pc-fav" title="已收藏" aria-label="已收藏">♥</span>' : '') + '</div>' +
      '<div class="pc-body">' +
        '<div class="pc-name">' + esc(dispName(p)) + '</div>' +
        '<div class="pc-latin">' + esc(p.latin || '') + '</div>' +
        '<div class="rule"></div>' +
        '<div class="pc-foot"><span class="pc-date">' + (p.wish ? '還沒擁有' : '入手 ' + esc(p.date || '')) + '</span>' +
          '<span class="pc-go">' + (p.wish ? '看看 →' : '看成長 →') + '</span></div>' +
        (noteOf(p) ? '<div class="pc-note">— ' + esc(noteOf(p).replace(/\*/g, '').replace(/\s+/g, ' ').trim().slice(0, 48)) + (noteOf(p).length > 48 ? '…' : '') + '</div>' : '') +
        shopRow(p, i, false) +
      '</div></div>';
  }
  // 我的收藏(登入後才有)
  function renderFavs() {
    var keys = SOC ? SOC.favKeys() : [], data = state.data || [];
    var cards = data.map(function (p, i) { return (p.key && keys.indexOf(p.key) >= 0) ? plantCardHTML(p, i) : ''; }).join('');
    app.innerHTML = '<div class="wrap">' +
      '<div class="back-row"><span class="pill-btn" data-act="lobby">← 回到分類大廳</span></div>' +
      headerHTML('Favorites · 我的收藏', '我的收藏', '在植物頁按「♡ 收藏」,就會出現在這裡。', false) +
      (cards ? '<div class="card-grid">' + cards + '</div>'
             : '<p class="soc-mute" style="margin-top:30px">' + (state.logged ? '還沒有收藏任何植物。' : '登入後才能收藏植物。') + '</p>') +
      '</div>';
    animCards('#app .plant-card', 20);
  }

  // 競標列表(進行中 / 即將開始 / 我的出價 / 最近結標)
  function findIndiv(id) {
    var data = state.data || [];
    for (var i = 0; i < data.length; i++) {
      var ivs = normIndiv(data[i]);
      for (var k = 0; k < ivs.length; k++) if (ivs[k].id === id) return { p: data[i], iv: ivs[k], i: i, k: k };
    }
    return null;
  }
  function renderAuctions() {
    app.innerHTML = '<div class="wrap">' +
      '<div class="back-row"><span class="pill-btn" data-act="lobby">← 回到分類大廳</span></div>' +
      headerHTML('Auctions · 競標', '競標', '用 Google 登入就能出價。結標後由站主聯絡得標者,網站不收款。', false) +
      (AUC ? AUC.pageHTML({ find: findIndiv, img: driveImg, cover: function (f) { return visCover(f.p, f.iv); } }) : '') +
      '</div>';
    animCards('#app .auc-card', 20);
  }

  function renderGrid() {
    var cats = normCats();
    var tabIdx = Math.min(state.tab, cats.length - 1);
    var activeCat = cats[tabIdx].zh;
    var data = state.data || [];

    var tabs = cats.map(function (c, i) {
      var n = data.filter(function (p) { return catOf(p, cats) === c.zh; }).length;
      if (c.zh === '日記' && !n && i !== tabIdx) return '';           // 日記是私人的(訪客讀不到)→ 不顯示這個分頁
      return '<div class="tab' + (i === tabIdx ? ' active' : '') + '" data-act="tab" data-i="' + i + '">' +
        esc(c.zh) + '<span class="c">' + n + '</span></div>';
    }).join('');

    var indexed = data.map(function (p, i) { return { p: p, i: i }; })
      .filter(function (x) { return catOf(x.p, cats) === activeCat; });

    // 「預設」排序 = 資料的順序(後台「植物」分頁拖動卡片調整;2026-12-16 起取代原本「奧銀第一、原生種在前」的固定排法)

    // 18 原種收藏圖鑑(僅鹿角蕨);點某種 → 篩選下方植物牆
    var pokedex = '', fernTags = '';
    if (activeCat === '鹿角蕨') {
      var bySp = {};
      indexed.forEach(function (x) {
        var sp = fernSpeciesOf(x.p.latin);
        if (sp) { (bySp[sp] = bySp[sp] || []).push(x); }
      });
      var ownedCnt = SPECIES_18.filter(function (s) { return bySp[s.epi]; }).length;
      var cells = SPECIES_18.map(function (s) {
        var arr = bySp[s.epi] || [];
        if (!arr.length) {
          return '<div class="pk-cell miss">' +
            '<div class="pk-thumb"><span class="pk-miss">未收藏</span></div>' +
            '<div class="pk-nm">' + esc(s.zh) + '<span class="pk-latin">P. ' + s.epi + '</span></div></div>';
        }
        // 代表株:優先純原生種(無品種引號),其次依原順序
        var pure = function (l) { l = String(l || ''); return /^(Platycerium|P\.)\s+[a-z]+(\s*\([A-Za-z ]+\))*$/.test(l) ? 0 : 1; };
        var rep = arr.slice().sort(function (a, b) { return pure(a.p.latin) - pure(b.p.latin); })[0];
        var cover = coverImg(visCover(rep.p), 400, rep.p.name);
        var active = state.species === s.epi;
        return '<div class="pk-cell' + (active ? ' active' : '') + '" data-act="fern-sp" data-sp="' + s.epi + '">' +
          '<div class="pk-thumb">' + (cover || '<span class="pk-miss">—</span>') + '</div>' +
          '<div class="pk-nm">' + esc(s.zh) + '<span class="pk-latin">P. ' + s.epi + '</span></div>' +
          '<div class="pk-ct">' + arr.length + ' 株</div></div>';
      }).join('');
      var pkOpen = !!state.pokedexOpen;
      pokedex = '<div class="pokedex' + (pkOpen ? ' open' : '') + '" data-lay="grid.pokedex">' +
        '<div class="pk-head" data-act="pk-toggle">' +
          '<h2>18 原種圖鑑 <span class="pk-caret">▾</span></h2>' +
          '<div class="pk-prog">已收藏 ' + ownedCnt + ' / 18</div></div>' +
        (state.species ? '<div class="pk-allbar"><span class="pk-clear" data-act="fern-sp" data-sp="">顯示全部 ✕</span></div>' : '') +
        '<div class="pk-grid">' + cells + '</div></div>';
      // 標籤列:每個原生種一顆(只列有植物的),數字 = 資料夾學名裡有這個種小名的株數(交種也算)
      var tagged = SPECIES_18.map(function (s) {
        return { s: s, n: indexed.filter(function (x) { return fernTagHit(x.p, s.epi); }).length };
      }).filter(function (o) { return o.n; });
      if (state.fernTag && !tagged.some(function (o) { return o.s.epi === state.fernTag; })) state.fernTag = null;
      fernTags = '<div class="fern-tags" data-lay="grid.tags"><span class="sort-k">標籤</span>' +
        '<span class="chip-s' + (state.fernTag ? '' : ' on') + '" data-act="fern-tag" data-t="" role="button" tabindex="0">全部</span>' +
        tagged.map(function (o) {
          return '<span class="chip-s ft' + (state.fernTag === o.s.epi ? ' on' : '') + '" data-act="fern-tag" data-t="' + o.s.epi + '" role="button" tabindex="0" title="' + esc(o.s.zh) + '">' +
            o.s.epi + '<span class="ft-zh">' + esc(o.s.zh) + '</span><span class="ft-n">' + o.n + '</span></span>';
        }).join('') + '</div>';
      if (state.species) {
        indexed = indexed.filter(function (x) { return fernSpeciesOf(x.p.latin) === state.species; });
      }
      if (state.fernTag) {
        indexed = indexed.filter(function (x) { return fernTagHit(x.p, state.fernTag); });
      }
    }

    var isDiary = activeCat === '日記';
    var diary = isDiary ? diaryEntriesOf(indexed) : [];
    if (!isDiary) indexed = sortIndexed(indexed);
    var sortBar = isDiary ? '' : '<div class="sort-bar" data-lay="grid.sort"><span class="sort-k">排序</span>' + SORTS.map(function (s) {
      return '<span class="chip-s' + ((state.gridSort || 'default') === s[0] ? ' on' : '') + '" data-act="grid-sort" data-k="' + s[0] + '" role="button" tabindex="0">' + s[1] + '</span>';
    }).join('') + '</div>';

    var cards = isDiary ? diary.map(function (e) {
      var cover = coverImg(e.photos[0], 900, e.date);
      var ph = cover ? '' : '<div class="placeholder"><span>' + (state.admin ? '＋ 封面照片' : '照片準備中') + '</span></div>';
      var note = String(e.note || '').replace(/\*/g, '').replace(/\s+/g, ' ').trim();
      return '<div class="plant-card diary-card" data-act="open-diary" data-i="' + e.i + '" data-date="' + esc(e.date) + '">' +
        '<div class="pc-cover">' + ph + cover +
          '<span class="pc-count">' + e.photos.length + ' 張</span></div>' +
        '<div class="pc-body">' +
          '<div class="pc-name">' + esc(e.date) + '</div>' +
          '<div class="pc-latin">' + esc(weekdayOf(e.date)) + '</div>' +
          '<div class="rule"></div>' +
          '<div class="pc-foot"><span class="pc-date">' + e.photos.length + ' 張照片</span>' +
            '<span class="pc-go">看日記 →</span></div>' +
          (note ? '<div class="pc-note">— ' + esc(note.slice(0, 48)) + (note.length > 48 ? '…' : '') + '</div>' : '') +
        '</div></div>';
    }).join('') : indexed.map(function (x) { return plantCardHTML(x.p, x.i); }).join('');

    var totalPhotos = indexed.reduce(function (s, x) { return s + photoCount(x.p); }, 0);
    var cat = cats[tabIdx];
    var hero = cat.model ?
      '<div class="cat-hero"><model-viewer src="' + esc(cat.model) + '" poster="' + esc(cat.model.replace(/\.glb$/i, '-poster.webp')) + '" camera-controls auto-rotate autoplay auto-rotate-delay="0" rotation-per-second="24deg" disable-zoom interaction-prompt="none" exposure="1.05" shadow-intensity="0.9" environment-image="neutral" touch-action="pan-y" alt="' + esc(activeCat) + ' 3D"><div slot="poster" class="mv-orb"></div></model-viewer>' + modelCredit(cat.latin) + '</div>' : '';
    var empty = indexed.length ? '' :
      '<p class="subtitle" style="margin-top:8px;">這個分類還沒有植物。</p>';

    var titleBlock = '<div class="grid-title">' +
      '<div class="eyebrow">Herbarium · 成長紀錄</div>' +
      '<h1 class="title">' + esc(activeCat) + '</h1>' +
      '<p class="subtitle">' + (isDiary ? '點任一篇,看當天的紀錄。' : '點任一株,進入牠的成長時間軸。') + '</p>' +
    '</div>';
    var statsBlock = '<div class="stats">' +
      '<div class="stat"><div class="num">' + (isDiary ? diary.length : indexed.length) + '</div><div class="lbl">' + (isDiary ? '篇日記' : '種植物') + '</div></div>' +
      '<div class="stat"><div class="num">' + totalPhotos + '</div><div class="lbl">張照片</div></div>' +
    '</div>';
    app.innerHTML = '<div class="wrap">' +
      '<div class="back-row" data-lay="grid.back"><span class="pill-btn" data-act="lobby">← 回到分類大廳</span></div>' +
      '<div class="grid-head3" data-lay="grid.header">' +
        titleBlock +
        hero +
        '<div class="tabs grid-tabs" data-lay="grid.tabs">' + tabs + '</div>' +
      '</div>' +
      pokedex +
      '<div class="grid-bottom">' +
        '<div class="lobby-search grid-searchbar" data-lay="grid.search">' +
          '<input id="sf-search" type="search" placeholder="🔍 搜尋植物(中文 / 學名 / 分類)…" autocomplete="off" aria-label="搜尋植物">' +
          '<div id="sf-results" class="search-results"></div>' +
        '</div>' +
        statsBlock +
      '</div>' +
      fernTags + sortBar +
      '<div class="card-grid" data-lay="grid.cards">' + cards + '</div>' + empty +
      '</div>';
    animCards('#app .plant-card', 20);
    wireSearch();
  }

  // 來源 · 母株:文字只有管理者看得到(資料庫 swf.sources,管理者登入後由 SWFEdit.loadSources 讀進 PLANT_SOURCES);
  // 照片取自個體的 mother(由 Drive「母株」夾同步),公開與否看 motherPublic
  // 這個個體要顯示哪一組母株照片:自己的「母株」夾有照片就用自己的;沒有就用植物層的共用母株
  // 優先序:自己的母株照 → 同一組子編號裡有母株照的那個(#03-2 ~ #03-6 用 #03-1 的,子編號小的優先)→ 植物層共用母株
  function motherSib(sel, cur) {
    var m = String((cur && cur.label) || '').match(/^#\s*(\d+)-\d+/);
    if (!m || !sel) return null;
    var best = null, bn = Infinity;
    (sel.individuals || []).forEach(function (x) {
      var k = String(x.label || '').match(/^#\s*(\d+)-(\d+)/);
      if (x === cur || !k || +k[1] !== +m[1] || !(x.mother || []).length) return;
      if (+k[2] < bn) { bn = +k[2]; best = x; }
    });
    return best;
  }
  function motherBox(sel, cur) {
    if (cur && (cur.mother || []).length) return cur;
    var sib = motherSib(sel, cur); if (sib) return sib;
    var sm = sel && sel.sharedMother;
    return (sm && (sm.mother || []).length) ? sm : cur;
  }
  function motherSection(sel, cur) {
    if (!sel || sel.category === '日記') return '';
    // 文字優先序:Drive「母株」夾的 .txt(driveSource / driveMother)> 網站上填的(source / mother)
    var SP = (window.PLANT_SOURCES && PLANT_SOURCES[sel.name]) || {};
    var S = SP[(cur && cur.label) || ''] || {};
    var filled = function (c) { return !!(c && (c.driveSource || c.driveMother || c.source || c.mother)); };
    var sib0 = filled(S) ? null : motherSib(sel, cur);
    if (!filled(S) && sib0 && filled(SP[sib0.label])) S = SP[sib0.label];          // 個體沒填 → 同組子編號(#03-1)的文字
    if (!filled(S) && sel.sharedMother) S = SP[''] || {};                            // 再沒有 → 植物層共用母株夾的文字
    var md = (cur && cur.motherInfo) || {};                     // 舊資料(2026-12-03 前)
    var src = state.admin
      ? { source: S.driveSource || md.source || S.source || '', mother: S.driveMother || md.mother || S.mother || '' }
      : { source: '', mother: '' };                              // 訪客一律看不到來源 · 母株文字
    var box = motherBox(sel, cur), shared = !!box && box === sel.sharedMother, fromSib = !!box && box !== cur && !shared;
    var allPhotos = (box && box.mother) || [];
    var pub = !!(box && box.motherPublic);
    var photos = (state.admin || pub) ? allPhotos : [];          // 母株照片預設不公開,後台「母株照片」分頁可以打開
    var hasText = src.source || src.mother;
    if (!hasText && !photos.length && !(state.admin && cur)) return '';      // 管理者:還沒有個體 / 照片的植物也能填
    var rows = '';
    if (src && src.source) rows += '<div class="mother-row"><span class="mk">來源</span><span class="mv">' + fmtNote(src.source) + '</span></div>';
    if (src && src.mother) rows += '<div class="mother-row"><span class="mk">母株</span><span class="mv">' + fmtNote(src.mother) + '</span></div>';
    var pics = photos.length ? '<div class="mother-photos">' + photos.map(function (id) {
      var url = driveImg(id, 1200), big = driveImg(id, 2400);
      return '<div class="m-photo" data-act="zoom" data-url="' + esc(big) + '" title="點擊放大">' +
        '<img src="' + esc(url) + '" alt="母株" loading="lazy" decoding="async" onerror="this.style.display=\'none\'"></div>';
    }).join('') + '</div>' : '';
    return '<div class="mother-sec" data-lay="detail.mother">' +
      '<div class="tl-head"><h2>' + (isRep(sel) ? '來源' : '來源 · 母株') + '</h2>' + (state.admin && cur ? edBtn('ed-src', '✎ 編輯') : '') + '</div>' +
      '<div class="mother-body">' + rows +
        (state.admin && hasText ? '<div class="m-private">🔒 來源 · 母株文字只有你登入後看得到</div>' : '') +
        (state.admin && photos.length ? '<div class="ed-bar"><span class="ed-on">' + (pub ? '👁 母株照片:公開中' : '🔒 母株照片:不公開(訪客看不到)') +
          (shared ? '(共用母株:沒有自己母株夾的個體都顯示這組)' : fromSib ? '(和 ' + esc(box.label) + ' 共用)' : '') + '</span>' +
          edBtn('ed-mpub', pub ? '改成不公開' : '改成公開', ' data-on="' + (pub ? '0' : '1') + '"') + '</div>' : '') +
        pics + (!hasText && !photos.length ? '<div class="ed-empty">尚未填寫來源 · 母株</div>' : '') + '</div></div>';
  }

  function renderDetail() {
    var data = state.data || [];
    var sel = data[state.selected] || data[0] || { name: '', latin: '', date: '', individuals: [] };
    var indivs = normIndiv(sel);
    var ii = Math.min(state.indiv || 0, indivs.length - 1);
    if (ii < 0) ii = 0;
    var cur = indivs[ii] || { label: '', timeline: [] };

    var diaryMode = !!state.diaryDate && catOf(sel, normCats()) === '日記';
    var rep = isRep(sel);
    var entries = [];
    if (diaryMode) {
      // 日記:該日期、跨所有個體的照片
      indivs.forEach(function (iv) { (iv.timeline || []).forEach(function (t) { if (t.date === state.diaryDate) entries.push(t); }); });
    } else {
      entries = (cur.timeline || []).slice().sort(function (a, b) { return a.date.localeCompare(b.date); });
      entries.reverse();
    }
    var total = entries.length;

    var rows = entries.map(function (e, i) {
      var parts = String(e.date || '').split('.');
      var y = parts[0] || '', md = (parts[1] || '') + '.' + (parts[2] || '');
      var num = String(i + 1).padStart(2, '0');
      var tot = String(total).padStart(2, '0');
      var photo;
      if (e.photo && e.video) {                              // 影片:縮圖 + ▶,點了用 Google Drive 播放器播放
        photo = '<div class="tl-photo tl-video" data-lay="detail.photo" data-act="video" data-id="' + esc(e.photo) + '" title="播放影片">' +
          '<img src="' + esc(driveImg(e.photo, 1200)) + '" alt="影片" loading="lazy" decoding="async" onload="this.parentNode.classList.add(\'ld\')" onerror="this.style.visibility=\'hidden\';this.parentNode.classList.add(\'ld\',\'noth\')">' +
          '<span class="vplay" aria-hidden="true">▶</span><span class="vbadge">影片</span>' +
          '<span class="tag">' + esc(e.tag || '') + '</span>' +
        '</div>';
      } else if (e.photo) {
        var url = driveImg(e.photo, 1600);
        var big = driveImg(e.photo, 2600);
        photo = '<div class="tl-photo" data-lay="detail.photo" data-act="zoom" data-url="' + esc(big) + '">' +
          '<img src="' + esc(url) + '" alt="' + esc(e.tag || '') + '" loading="' + (i < 2 ? 'eager' : 'lazy') + '" decoding="async" onload="this.parentNode.classList.add(\'ld\')" onerror="this.style.display=\'none\'">' +
          '<span class="tag">' + esc(e.tag || '') + '</span>' +
        '</div>';
      } else {
        photo = '<div class="tl-empty" data-lay="detail.photo"><span>尚未加入照片</span><span class="tag">' + esc(e.tag || '') + '</span></div>';
      }
      var inner = 
          (state.admin && !diaryMode && e.photo ? '<div class="ed-bar ed-cardbar">' +
            ((sel.coverLocked ? sel.cover : newestPhoto(sel)) === e.photo
              ? '<span class="ed-on">★ 植物封面' + (sel.coverLocked ? '' : '(預設)') + '</span>' + (sel.coverLocked ? edBtn('ed-cover', '還原預設', ' data-photo="" data-scope="plant"') : '')
              : edBtn('ed-cover', '設為植物封面', ' data-photo="' + esc(e.photo) + '" data-scope="plant"')) +
            (cur.id ? ((cur.cover || newestPhoto(sel, cur)) === e.photo
              ? '<span class="ed-on">★ 個體封面' + (cur.cover ? '' : '(預設)') + '</span>' + (cur.cover ? edBtn('ed-cover', '還原預設', ' data-photo="" data-scope="indiv"') : '')
              : edBtn('ed-cover', '設為此個體封面', ' data-photo="' + esc(e.photo) + '" data-scope="indiv"')) : '') +
          '</div>' : '') + photo +
          (!diaryMode && e.photo && state.admin
            ? (e.note ? '<div class="tl-note">' + fmtNote(e.note) + '<div class="ed-bar ed-notebar">' + edBtn('ed-pnote', '✎ 編輯說明', ' data-photo="' + esc(e.photo) + '"') + '</div></div>'
                      : '<div class="tl-note ed-empty">' + edBtn('ed-pnote', '＋ 寫照片說明', ' data-photo="' + esc(e.photo) + '"') + '</div>')
            : (e.note && !diaryMode ? '<div class="tl-note">' + fmtNote(e.note) + '</div>' : ''));
      return '<div class="tl-row">' +
        '<div class="tl-when"><div class="y">' + esc(y) + '</div><div class="md">' + esc(md) + '</div></div>' +
        '<div class="tl-axis"><div class="line"></div><div class="dot"></div></div>' +
        '<div class="tl-main"><div class="tl-card">' + inner +
        '</div></div>' +
      '</div>';
    }).join('');

    if (!total) rows = '<p class="subtitle" style="margin-left:108px;">這個個體的照片還在準備中,之後會補上。</p>';

    var showIndiv = !diaryMode && (indivs.length > 1 || (indivs.length === 1 && (!!cur.label || !!cur.name)));
    var picker = '';
    if (showIndiv) {
      // 依個體編號(#NN)排序;保留原始 index 給 data-i
      var order = indivs.map(function (iv, i) { return { iv: iv, i: i }; }).sort(function (a, b) {
        return indivNum(a.iv.label) - indivNum(b.iv.label) || a.i - b.i;
      });
      var open = !!state.indivOpen;
      var options = order.map(function (o) {
        return '<div class="iv-opt' + (o.i === ii ? ' sel' : '') + '" data-act="indiv" data-i="' + o.i + '">' +
          '<span class="iv-nm">' + esc(indivLabel(o.iv)) + (o.iv.id ? '<span class="iv-id">' + esc(o.iv.id) + '</span>' : '') + '</span>' +
          '<span class="iv-c">' + ((o.iv.timeline || []).length) + '</span></div>';
      }).join('');
      picker = '<div class="tl-head"><h2>選擇個體</h2><div class="tl-order">共 ' + indivs.length + ' 株</div></div>' +
        '<div class="iv-dd' + (open ? ' open' : '') + '">' +
          '<button class="iv-current" data-act="indiv-toggle" aria-expanded="' + (open ? 'true' : 'false') + '">' +
            '<span class="iv-nm">' + esc(indivLabel(cur)) + (cur.id ? '<span class="iv-id">' + esc(cur.id) + '</span>' : '') + '</span>' +
            '<span class="iv-c">' + ((cur.timeline || []).length) + ' 張</span>' +
            '<span class="iv-caret">▾</span></button>' +
          '<div class="iv-list">' + options + '</div>' +
        '</div>';
    }

    var no = String(state.selected + 1).padStart(3, '0');
    var indivMetric = showIndiv
      ? '<div class="metric"><div class="k">目前個體</div><div class="v">' + esc(indivLabel(cur)) + '</div></div>'
      : '';

    var curId = cur.id || sel.pid || '';
    var idMetric = curId ? '<div class="metric metric-id" title="點擊複製"><div class="k">ID</div><div class="v mono" data-act="copy-id" data-id="' + esc(curId) + '">' + esc(curId) + '</div></div>' : '';
    var metricsHtml = diaryMode
      ? '<div class="metric"><div class="k">日期</div><div class="v">' + esc(state.diaryDate) + '</div></div>' +
        '<div class="metric"><div class="k">本篇照片</div><div class="v">' + total + ' 張</div></div>'
      : idMetric +
        (rep && sel.wish ? '<div class="metric"><div class="k">狀態</div><div class="v">目標 · 還沒擁有</div></div>'
                         : '<div class="metric"><div class="k">' + (rep ? '入手' : '入手 / 種植') + '</div><div class="v">' + esc(acqDate(sel, cur)) + agoHTML(acqDate(sel, cur)) + '</div></div>') +
        (rep && (sel.measures || []).length ? (function () { var m = sel.measures[sel.measures.length - 1];
          return '<div class="metric"><div class="k">最新紀錄 · ' + esc(m.d) + '</div><div class="v">' + [m.w != null ? fmtNum(m.w) + ' g' : '', m.l != null ? fmtNum(m.l) + ' cm' : ''].filter(Boolean).join(' · ') + '</div></div>'; })() : '') +
        '<div class="metric"><div class="k">累積照片</div><div class="v">' + photoCount(sel) + ' 張</div></div>' +
        indivMetric;

    app.innerHTML = '<div class="wrap narrow">' +
      '<span class="pill-btn" data-act="' + (diaryMode ? 'back-grid' : 'lobby-from-detail') + '" data-lay="detail.back">' + (diaryMode ? '← 回到日記列表' : rep ? '← 回到爬蟲世界' : '← 回到照片牆') + '</span>' +
      '<div style="margin:34px 0 12px;" data-lay="detail.title">' +
        '<div class="eyebrow">' + (diaryMode ? 'Diary · ' + esc(state.diaryDate) : rep ? (sel.wish ? 'Wishlist · 目標' : 'Reptile · ' + esc(sel.pid || '') + ' · Growth Log') : 'No. ' + no + ' · Growth Log') + '</div>' +
        '<h1 class="title" id="sf-dtitle">' + esc(dispName(sel)) + '</h1>' +
        '<div class="detail-latin" id="sf-dlatin">' + esc(diaryMode ? (state.diaryDate + ' · ' + weekdayOf(state.diaryDate)) : (sel.latin || '')) + '</div>' +
      '</div>' +
      '<div class="metrics" data-lay="detail.metrics">' + metricsHtml + '</div>' +
      (SOC && !diaryMode ? SOC.barHTML(sel) : '') +
      (!diaryMode && cur.id ? '<div class="share-row"><span class="pill-btn share-btn" data-act="share" data-id="' + esc(cur.id) + '" role="button" tabindex="0">' + (rep ? '↗ 分享這個寵物' : '↗ 分享這株') + '</span>' +
        ((cur.timeline || []).filter(function (x) { return x.photo && !x.video; }).length > 1 ? '<span class="pill-btn share-btn" data-act="slides" role="button" tabindex="0">▶ 幻燈片</span>' : '') + '</div>' : '') +
      (AUC && !diaryMode ? AUC.blockHTML(cur.id) : '') +
      shopRow(sel, state.selected, true) +
      (state.admin && !diaryMode ? '<div class="ed-bar ed-center">' + edBtn('ed-note', '✎ 編輯介紹') +
        (AUC && AUC.on() && cur.id && !(AUC.forIndiv(cur.id) && AUC._phase(AUC.forIndiv(cur.id)) !== 'ended') ? edBtn('ed-auc', '🔨 開始競標這個個體') : '') + '</div>' : '') +
      (noteOf(sel) ? '<div class="plant-intro" data-lay="detail.intro">' + fmtNote(noteOf(sel)) + '</div>'
        : (state.admin && !diaryMode ? '<div class="plant-intro ed-empty">' + (rep ? '還沒有介紹' : '這株還沒有介紹') + '</div>' : '')) +
      (rep ? growthHTML(sel) : '') +
      (function () {
        var m = motherSection(sel, cur);
        if (!picker && !m) return '';
        return '<div class="detail-cols">' +
          (picker ? '<div class="dc-left" data-lay="detail.picker">' + picker + '</div>' : '') +
          (m ? '<div class="dc-right">' + m + '</div>' : '') +
        '</div>';
      })() +
      (function () {
        if (!diaryMode) return '';
        var txt = '';
        for (var k = 0; k < entries.length; k++) { if (entries[k].note) { txt = entries[k].note; break; } }
        var eb = state.admin && entries.length ? '<div class="ed-bar ed-center">' + edBtn('ed-dnote', txt ? '✎ 編輯日記' : '＋ 寫日記') + '</div>' : '';
        return (txt ? '<div class="plant-intro diary-text" data-lay="detail.diaryText">' + fmtNote(txt) + '</div>' : '') + eb;
      })() +
      (!diaryMode ? compareHTML(cur) : '') +
      '<div class="tl-head" data-lay="detail.timelineHead"><h2>' + (diaryMode ? '當日紀錄' : rep && sel.wish ? '參考照片' : '成長時間軸') + '</h2>' +
        '<div class="tl-order">' + (diaryMode ? total + ' 張' : '最新 → 最早') + '</div></div>' +
      '<div data-lay="detail.timeline">' + rows + '</div>' +
      (SOC && !diaryMode ? SOC.commentsHTML(sel) : '') +
      '<div class="detail-footer"><span class="pill-btn" data-act="back-grid">' + (rep ? '↑ 回到爬蟲世界' : '↑ 回到照片牆') + '</span></div>' +
    '</div>';
    wireCompare();
    tl3d();                                                   // 時間軸 3D:中間那張最大、上下漸小
    if (SOC && !diaryMode) SOC.mount(sel, { admin: state.admin, id: curId });   // 計瀏覽、填收藏狀態與留言
    if (AUC) { if (!diaryMode) AUC.mount({ indivId: cur.id, admin: state.admin, id: curId }); else AUC.stop(); }
  }

  function edBtn(act, label, extra) { return '<span class="ed-btn" data-act="' + act + '"' + (extra || '') + '>' + label + '</span>'; }
  function adminBar() {
    if (document.getElementById('sf-adminbar')) return;
    var d = document.createElement('div'); d.id = 'sf-adminbar';
    d.innerHTML = '管理模式 · <a href="admin.html">後台</a>';
    document.body.appendChild(d);
  }
  function curPlant() { return (state.data || [])[state.selected]; }
  function curIndiv() { var p = curPlant(); if (!p) return null; var ivs = normIndiv(p); return ivs[Math.min(state.indiv || 0, ivs.length - 1)] || null; }

  function render() {
    if (state.view !== 'detail') _lastTyped = -1;   // 離開詳情後,下次再進同一株會重打
    if (AUC && state.view !== 'detail') AUC.stop(); // 離開詳情頁就停掉競標的倒數與定時更新
    if (state.view === 'lobby') renderLobby();
    else if (state.view === 'grid') renderGrid();
    else if (state.view === 'about') renderAbout();
    else if (state.view === 'knowledge') renderKnowledge();
    else if (state.view === 'article') renderArticle();
    else if (state.view === 'favs') renderFavs();
    else if (state.view === 'auctions') renderAuctions();
    else if (state.view === 'reptiles') renderReptiles();
    else if (state.view === 'care') renderCare();
    else renderDetail();
    if (window.__fxMode) window.__fxMode(state.view);
    wireInteractions();   // 掛上滑鼠傾斜 / 磁吸(每次重繪後重掛)
    if (window.__loadMV && app.querySelector('model-viewer')) window.__loadMV();   // 有 3D 模型的頁面才載 model-viewer
    mountModelOrbs();     // 3D 模型 poster 放點陣光球,載入後停掉
    if (state.view === 'detail') runDetailIntro();
    if (state.data && !navRestoring) navSave();          // 目前頁面的狀態(換個體等)寫進這一筆瀏覽紀錄
    [].forEach.call(app.querySelectorAll('[data-act]:not([tabindex]):not(a):not(button):not(input)'), function (el) {   // 讓卡片、按鈕都能用 Tab 選到
      el.setAttribute('tabindex', '0'); if (!el.getAttribute('role')) el.setAttribute('role', 'button');
    });
    if (window.SWFUX) window.SWFUX.afterRender(app);     // 英文介面:把介面文字換成英文
  }
  window.__swfRender = function () { render(); };

  // 在每個 <model-viewer> 的 poster 插槽放一顆點陣光球,模型載好(load 事件)或逾時就停掉
  function mountModelOrbs() {
    if (!window.SFOrb) return;
    var mvs = app.querySelectorAll('model-viewer');
    for (var i = 0; i < mvs.length; i++) {
      (function (mv) {
        var host = mv.querySelector('.mv-orb');
        if (!host || host.__orbed) return;
        host.__orbed = 1;
        var orb = SFOrb.mount(host, { size: 108, count: 150 });
        var done = function () { if (orb) { orb.stop(); orb = null; } };
        mv.addEventListener('load', done, { once: true });
        setTimeout(done, 20000);
      })(mvs[i]);
    }
  }

  // ---- 事件委派 ----
  app.addEventListener('click', function (ev) {
    var t = ev.target.closest('[data-act]');
    if (!t) return;
    var act = t.getAttribute('data-act');
    var i = parseInt(t.getAttribute('data-i'), 10);
    if (act === 'grid-sort') { state.gridSort = t.getAttribute('data-k'); render(); return; }
    if (act === 'care') { go('care'); return; }
    if (act === 'care-m') { state.careMonth = +t.getAttribute('data-m'); render(); return; }
    if (act === 'care-loc') { state.careLoc = t.getAttribute('data-k'); try { localStorage.setItem('swf_care_loc', state.careLoc); } catch (e) {} render(); return; }
    if (act === 'about') { go('about'); }
    else if (act === 'knowledge') { go('knowledge'); }
    else if (act === 'favs') { go('favs'); }
    else if (act === 'auctions') {
      go('auctions');
      if (AUC) AUC.load().then(function (ch) { if (ch && state.view === 'auctions') render(); });   // 進頁面時再讀一次最新出價
    }
    else if (act === 'open-auc') { var fa = findIndiv(t.getAttribute('data-iv')); if (fa) openFromSearch(fa.i, fa.k); }
    else if (act === 'ed-auc') {
      window.SWFEdit.auction({ plant: curPlant(), indiv: curIndiv() }, function () { AUC.load().then(render); });
    }
    else if (act === 'account') {
      if (window.SWFAuth.session()) window.SWFEdit.account(!!state.admin, refreshAuth);
      else window.SWFEdit.login(refreshAuth);
    }
    else if (act === 'kb-group') { state.kbGroup = t.getAttribute('data-id'); state.kbQ = ''; render(); }   // 點標籤 = 清掉搜尋、只看那一類
    else if (act === 'kb-q') { state.kbQ = t.getAttribute('data-id') || ''; render(); var kq = document.getElementById('kbq'); if (kq && state.kbQ) { kq.focus(); kq.setSelectionRange(kq.value.length, kq.value.length); } }
    else if (act === 'ed-note') { window.SWFEdit.note(curPlant(), render); }
    else if (act === 'ed-about') { window.SWFEdit.about(render); }
    else if (act === 'ed-mpub') {
      t.textContent = '儲存中…';
      window.SWFEdit.setMotherPublic([motherBox(curPlant(), curIndiv())], t.getAttribute('data-on') === '1').then(render, function (e) { t.textContent = (e && e.message) || '失敗'; });
    }
    else if (act === 'ed-pnote') {
      var pv = curIndiv(), ph0 = t.getAttribute('data-photo'), ent = null;
      (pv && pv.timeline || []).forEach(function (x) { if (x.photo === ph0) ent = x; });
      window.SWFEdit.photoNote(ent, render);
    }
    else if (act === 'ed-src') { window.SWFEdit.sources(curPlant(), curIndiv(), render); }
    else if (act === 'ed-dnote') {
      var dents = []; normIndiv(curPlant()).forEach(function (iv) { (iv.timeline || []).forEach(function (x) { if (x.date === state.diaryDate) dents.push(x); }); });
      window.SWFEdit.diaryNote(state.diaryDate, dents, render);
    }
    else if (act === 'ed-cover') {
      t.textContent = '儲存中…';
      window.SWFEdit.setCover(curPlant(), curIndiv(), t.getAttribute('data-photo'), t.getAttribute('data-scope'), render)
        .catch(function (e) { t.textContent = (e && e.message) || '失敗'; });
    }
    else if (act === 'ed-art' || act === 'ed-art-del' || act === 'ed-art-new') {
      var arts0 = window.SF_KNOWLEDGE || [], art0 = null;
      for (var ai = 0; ai < arts0.length; ai++) { if (arts0[ai].id === state.article) art0 = arts0[ai]; }
      if (act === 'ed-art-new') window.SWFEdit.article(null, function (o) { state.article = o.id; go('article'); });
      else if (act === 'ed-art' && art0) window.SWFEdit.article(art0, render);
      else if (art0) window.SWFEdit.removeArticle(art0, function () { go('knowledge'); });
    }
    else if (act === 'article') { state.article = t.getAttribute('data-id'); go('article'); }
    else if (act === 'search-open') { var ivq = parseInt(t.getAttribute('data-iv'), 10); openFromSearch(i, isNaN(ivq) ? -1 : ivq); }
    else if (act === 'enter') { state.tab = i; state.species = null; state.fernTag = null; state.diaryDate = null; go('grid'); }
    else if (act === 'tab') { state.tab = i; state.species = null; state.fernTag = null; state.diaryDate = null; render(); }
    else if (act === 'pk-toggle') { state.pokedexOpen = !state.pokedexOpen; if (!state.pokedexOpen) state.species = null; render(); }
    else if (act === 'fern-sp') {
      var sp = t.getAttribute('data-sp') || '';
      state.species = (sp && state.species !== sp) ? sp : null;
      if (state.species) state.fernTag = null;
      render();
      requestAnimationFrame(function () {
        var el = document.querySelector('#app .grid-bottom') || document.querySelector('#app .card-grid');
        if (el && el.scrollIntoView) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }
    else if (act === 'fern-tag') {
      var tg = t.getAttribute('data-t') || '';
      state.fernTag = (tg && state.fernTag !== tg) ? tg : null;
      if (state.fernTag) state.species = null;                  // 標籤和圖鑑的篩選二選一
      render();
      requestAnimationFrame(function () {
        var el = document.querySelector('#app .fern-tags');
        if (el && el.scrollIntoView) el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      });
    }
    else if (act === 'open') { state.selected = i; state.diaryDate = null; state.indiv = firstIndivIndex(normIndiv((state.data || [])[i])); state.indivOpen = false; go('detail'); }
    else if (act === 'open-diary') { state.selected = i; state.diaryDate = t.getAttribute('data-date') || null; state.indiv = 0; state.indivOpen = false; go('detail'); }
    else if (act === 'indiv') { state.indiv = i; state.indivOpen = false; render(); }
    else if (act === 'indiv-toggle') { state.indivOpen = !state.indivOpen; render(); }
    else if ((act === 'lobby-from-detail' || act === 'back-grid') && state.view === 'detail' && isRep(curPlant())) { go('reptiles'); }
    else if (act === 'lobby' || act === 'lobby-from-detail') { state.species = null; state.diaryDate = null; go('lobby'); }
    else if (act === 'back-grid') { state.diaryDate = null; go('grid'); }
    else if (act === 'reptiles') { go('reptiles'); }
    else if (act === 'video') { openVideo(t.getAttribute('data-id')); }
    else if (act === 'diary-pub') {
      if (!state.admin || !window.SWFEdit) return;
      var turnOn = window.SWF_DIARY_PUBLIC === false;
      t.classList.add('busy');
      window.SWFEdit.setDiaryPublic(turnOn).then(function () { render(); }, function (err) { t.classList.remove('busy'); window.SWFEdit.modal({ title: '無法切換', hint: err.message }); });
    }
    else if (act === 'zoom') {                              // 燈箱:同一區(時間軸 / 母株照片)的照片可以左右換張
      var grp = t.closest('[data-lay="detail.timeline"], .mother-photos, .kb-body') || app;
      var zl = [].slice.call(grp.querySelectorAll('[data-act="zoom"]')).map(function (x) { return x.getAttribute('data-url'); }).filter(Boolean);
      openLightbox(t.getAttribute('data-url'), zl);
    }
    else if (act === 'share') {                              // 分享:用 p/<個體 ID>.html(LINE / FB / IG 會顯示這株的照片與介紹)
      var sid = t.getAttribute('data-id') || '', sp = curPlant();
      var surl = location.origin + location.pathname.replace(/[^\/]*$/, '') + 'p/' + encodeURIComponent(sid) + '.html';
      var stitle = (sp ? dispName(sp) : '') + ' · StagwithyouFerns';
      var label0 = t.textContent;                          // 植物「↗ 分享這株」、爬蟲「↗ 分享這個寵物」
      var copied = function () { t.textContent = '✓ 已複製連結'; setTimeout(function () { t.textContent = label0; }, 1600); };
      if (navigator.share) navigator.share({ title: stitle, url: surl }).catch(function () {});
      else if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(surl).then(copied, function () { window.prompt('複製這個連結:', surl); });
      else window.prompt('複製這個連結:', surl);
    }
    else if (act === 'slides') {                             // 幻燈片:這個個體的照片,最早 → 最新自動輪播
      var sv = curIndiv(), spl = curPlant();
      var sl = (sv && sv.timeline || []).filter(function (x) { return x.photo && !x.video; }).slice().sort(function (a, b) { return String(a.date).localeCompare(String(b.date)); })
        .map(function (x) { return { src: driveImg(x.photo, 1600), date: x.date, note: String(x.note || '').replace(/\*+/g, '').trim() }; });
      if (window.SWFUX) window.SWFUX.slideshow(sl, (spl ? dispName(spl) : '') + (sv && (sv.label || sv.name) ? ' ' + indivLabel(sv) : ''));
    }
    else if (act === 'copy-id') {
      var idv = t.getAttribute('data-id') || '';
      if (idv && navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(idv).then(function () {
          t.classList.add('copied'); setTimeout(function () { t.classList.remove('copied'); }, 900);
        });
      }
    }
    else if (act === 'add-cart') {
      ev.stopPropagation();
      var pp = (state.data || [])[i];
      if (pp && window.SHOP && window.SHOP.enabled) {
        window.SHOP.add({ name: pp.name, latin: pp.latin, price: window.SHOP.priceNum(pp.name) });
      }
    }
  });

  // ---- 燈箱(全螢幕看照片)----
  // 手機:兩指縮放、單指拖曳、點兩下放大 / 還原、點黑色背景關閉;電腦:點圖放大 / 還原、滾輪縮放、拖曳移動。
  // 縮放只作用在這張圖(transform),整個網頁不會被放大,所以版面不會亂掉。開啟時會新增一筆瀏覽紀錄,手機按返回就是關閉。
  var LB = { s: 1, x: 0, y: 0, img: null };
  var lbTouch = (function () { try { return window.matchMedia('(pointer: coarse)').matches; } catch (e) { return false; } })();
  // 影片:全螢幕用 Google Drive 播放器(網站不存影片檔;Drive 剛上傳的影片要等它處理完才能播)
  function openVideo(id) {
    if (!id) return;
    var box = document.createElement('div'); box.className = 'vbox'; box.setAttribute('role', 'dialog');
    box.innerHTML = '<div class="vbox-in"><iframe src="https://drive.google.com/file/d/' + encodeURIComponent(id) + '/preview" allow="autoplay; fullscreen" allowfullscreen title="影片"></iframe></div>' +
      '<div class="lb-close vbox-close" role="button" tabindex="0">✕ 關閉</div>' +
      '<a class="vbox-open" href="https://drive.google.com/file/d/' + encodeURIComponent(id) + '/view" target="_blank" rel="noopener">在 Google Drive 開啟 ↗</a>';
    var prevOv = document.body.style.overflow; document.body.style.overflow = 'hidden';
    function close() { document.removeEventListener('keydown', onKey); document.body.style.overflow = prevOv; if (box.parentNode) box.parentNode.removeChild(box); }
    function onKey(e) { if (e.key === 'Escape') close(); }
    box.addEventListener('click', function (e) { if (e.target === box || (e.target.closest && e.target.closest('.vbox-close'))) close(); });
    document.addEventListener('keydown', onKey);
    document.body.appendChild(box);
    if (window.SWFUX) window.SWFUX.afterRender(box);
  }
  function openLightbox(url, list) {
    if (!url) return;
    state.lbUrl = url; LB.s = 1; LB.x = 0; LB.y = 0;
    LB.list = (list && list.length > 1) ? list : null; LB.idx = LB.list ? Math.max(0, LB.list.indexOf(url)) : 0;
    lightbox.hidden = false;
    lightbox.classList.remove('zoomed');
    lightbox.innerHTML =
      '<img class="lb-img" src="' + esc(url) + '" alt="" draggable="false">' +
      '<div class="lb-close" data-lb="close">✕ 關閉</div>' +
      (LB.list ? '<div class="lb-nav prev" data-lb="prev" role="button" aria-label="上一張">‹</div><div class="lb-nav next" data-lb="next" role="button" aria-label="下一張">›</div>' +
        '<div class="lb-count">' + (LB.idx + 1) + ' / ' + LB.list.length + '</div>' : '') +
      '<div class="lb-label">' + (lbTouch ? (LB.list ? '左右滑換張 · ' : '') + '兩指縮放 · 點兩下放大' : (LB.list ? '← → 換張 · ' : '') + '點圖片放大 · 滾輪縮放 · 拖曳移動') + '</div>';
    LB.img = lightbox.querySelector('.lb-img');
    document.documentElement.classList.add('lb-open');
    if (window.history && history.pushState) { try { history.pushState({ sf: navSnap(), lb: true }, '', location.href); } catch (e) {} }
  }
  // 燈箱換張(d = 1 下一張、-1 上一張);預載再下一張
  function lbGo(d) {
    if (!LB.list || !LB.img) return;
    LB.idx = (LB.idx + d + LB.list.length) % LB.list.length;
    var u = LB.list[LB.idx];
    state.lbUrl = u; LB.s = 1; LB.x = 0; LB.y = 0; lbApply(false);
    LB.img.src = u;
    var cnt = lightbox.querySelector('.lb-count'); if (cnt) cnt.textContent = (LB.idx + 1) + ' / ' + LB.list.length;
    var nx = new Image(); nx.src = LB.list[(LB.idx + d + LB.list.length) % LB.list.length];
  }
  // fromPop = 由「返回」觸發(紀錄已經退回去了);其他方式關閉時順便退掉燈箱那一筆紀錄
  function closeLightbox(fromPop) {
    if (!state.lbUrl) return;
    state.lbUrl = null; LB.img = null;
    lightbox.hidden = true; lightbox.innerHTML = '';
    document.documentElement.classList.remove('lb-open');
    if (!fromPop && history.state && history.state.lb) { try { history.back(); } catch (e) {} }
  }
  function lbClamp() {
    var img = LB.img; if (!img) return;
    LB.s = Math.max(1, Math.min(6, LB.s));
    if (LB.s <= 1.001) { LB.s = 1; LB.x = 0; LB.y = 0; }
    else {                                                // 不讓圖片被拖出畫面
      var w = img.offsetWidth * LB.s, h = img.offsetHeight * LB.s, vw = window.innerWidth, vh = window.innerHeight;
      var mx = Math.max(0, (w - vw) / 2), my = Math.max(0, (h - vh) / 2);
      LB.x = Math.max(-mx, Math.min(mx, LB.x)); LB.y = Math.max(-my, Math.min(my, LB.y));
    }
  }
  function lbApply(anim) {
    var img = LB.img; if (!img) return;
    lbClamp();
    img.style.transition = anim ? 'transform .25s ease' : 'none';
    img.style.transform = 'translate(' + LB.x + 'px,' + LB.y + 'px) scale(' + LB.s + ')';
    lightbox.classList.toggle('zoomed', LB.s > 1);
  }
  // 以畫面上的某一點(cx, cy)為中心縮放到 ns
  function lbZoomAt(ns, cx, cy, anim) {
    var ox = cx - window.innerWidth / 2, oy = cy - window.innerHeight / 2;
    var k = ns / LB.s;
    LB.x = ox - (ox - LB.x) * k; LB.y = oy - (oy - LB.y) * k; LB.s = ns;
    lbApply(anim);
  }
  // 觸控
  var tg = null, lastTap = 0;
  function tdist(t) { var dx = t[0].clientX - t[1].clientX, dy = t[0].clientY - t[1].clientY; return Math.sqrt(dx * dx + dy * dy) || 1; }
  function tmid(t) { return { x: (t[0].clientX + t[1].clientX) / 2, y: (t[0].clientY + t[1].clientY) / 2 }; }
  lightbox.addEventListener('touchstart', function (ev) {
    if (!LB.img) return;
    if (ev.target.closest && ev.target.closest('[data-lb]')) return;       // 關閉鈕照常點
    var t = ev.touches;
    if (t.length === 2) { var m = tmid(t); tg = { mode: 'pinch', d: tdist(t), s: LB.s, x: LB.x, y: LB.y, mx: m.x, my: m.y }; }
    else if (t.length === 1) tg = { mode: 'pan', sx: t[0].clientX, sy: t[0].clientY, x: LB.x, y: LB.y, moved: false, onImg: ev.target === LB.img };
    ev.preventDefault();
  }, { passive: false });
  lightbox.addEventListener('touchmove', function (ev) {
    if (!LB.img || !tg) return;
    var t = ev.touches;
    if (t.length === 2) {
      if (tg.mode !== 'pinch') { var m0 = tmid(t); tg = { mode: 'pinch', d: tdist(t), s: LB.s, x: LB.x, y: LB.y, mx: m0.x, my: m0.y }; }
      var m = tmid(t), ns = Math.max(1, Math.min(6, tg.s * tdist(t) / tg.d));
      var ox = tg.mx - window.innerWidth / 2, oy = tg.my - window.innerHeight / 2, k = ns / tg.s;
      LB.s = ns; LB.x = ox - (ox - tg.x) * k + (m.x - tg.mx); LB.y = oy - (oy - tg.y) * k + (m.y - tg.my);
      lbApply(false);
    } else if (t.length === 1 && tg.mode === 'pan') {
      var dx = t[0].clientX - tg.sx, dy = t[0].clientY - tg.sy;
      tg.dx = dx; tg.dy = dy;
      if (Math.abs(dx) + Math.abs(dy) > 8) tg.moved = true;
      if (LB.s > 1) { LB.x = tg.x + dx; LB.y = tg.y + dy; lbApply(false); }
    }
    ev.preventDefault();
  }, { passive: false });
  lightbox.addEventListener('touchend', function (ev) {
    if (!LB.img || !tg) return;
    if (ev.touches.length) { if (ev.touches.length === 1) tg = { mode: 'pan', sx: ev.touches[0].clientX, sy: ev.touches[0].clientY, x: LB.x, y: LB.y, moved: true }; return; }
    var g = tg; tg = null;
    if (g.mode === 'pan' && g.moved && LB.s <= 1.001 && LB.list && Math.abs(g.dx || 0) > 50 && Math.abs(g.dx) > Math.abs(g.dy || 0) * 1.3) { lbGo(g.dx < 0 ? 1 : -1); return; }   // 沒放大時左右滑 = 換張
    if (g.mode !== 'pan' || g.moved) return;
    var now = Date.now(), cx = g.sx, cy = g.sy;
    if (now - lastTap < 300) {                            // 點兩下:放大 / 還原
      lastTap = 0;
      if (LB.s > 1) { LB.s = 1; LB.x = 0; LB.y = 0; lbApply(true); } else lbZoomAt(2.5, cx, cy, true);
      return;
    }
    lastTap = now;
    if (!g.onImg && LB.s === 1) setTimeout(function () { if (lastTap === now) closeLightbox(); }, 300);   // 點黑色背景(且不是點兩下)= 關閉
    ev.preventDefault();
  }, { passive: false });
  // iOS Safari 的整頁縮放手勢:燈箱開著時擋掉
  ['gesturestart', 'gesturechange'].forEach(function (n) {
    document.addEventListener(n, function (ev) { if (state.lbUrl) ev.preventDefault(); }, { passive: false });
  });
  // 滑鼠
  var md = null;
  lightbox.addEventListener('mousedown', function (ev) {
    if (!LB.img || ev.button !== 0) return;
    md = { sx: ev.clientX, sy: ev.clientY, x: LB.x, y: LB.y, moved: false };
    if (ev.target === LB.img) ev.preventDefault();
  });
  window.addEventListener('mousemove', function (ev) {
    if (!md || !LB.img) return;
    var dx = ev.clientX - md.sx, dy = ev.clientY - md.sy;
    if (Math.abs(dx) + Math.abs(dy) > 4) md.moved = true;
    if (md.moved && LB.s > 1) { LB.x = md.x + dx; LB.y = md.y + dy; lbApply(false); }
  });
  window.addEventListener('mouseup', function () { setTimeout(function () { md = null; }, 0); });
  lightbox.addEventListener('wheel', function (ev) {
    if (!LB.img) return;
    ev.preventDefault();
    lbZoomAt(LB.s * (ev.deltaY < 0 ? 1.2 : 1 / 1.2), ev.clientX, ev.clientY, false);
  }, { passive: false });
  lightbox.addEventListener('click', function (ev) {
    if (lbTouch && !(ev.target.closest && ev.target.closest('[data-lb]'))) return;   // 觸控由上面的 touch 事件處理
    if (md && md.moved) return;                            // 剛剛是拖曳,不算點擊
    var nb = ev.target.closest && ev.target.closest('[data-lb="prev"], [data-lb="next"]');
    if (nb) { ev.stopPropagation(); lbGo(nb.getAttribute('data-lb') === 'next' ? 1 : -1); return; }
    if (ev.target === LB.img) {
      ev.stopPropagation();
      if (LB.s > 1) { LB.s = 1; LB.x = 0; LB.y = 0; lbApply(true); } else lbZoomAt(2.5, ev.clientX, ev.clientY, true);
      return;
    }
    closeLightbox();
  });
  document.addEventListener('keydown', function (ev) {
    if (!state.lbUrl) return;
    if (ev.key === 'Escape') closeLightbox();
    else if (ev.key === 'ArrowRight') lbGo(1);
    else if (ev.key === 'ArrowLeft') lbGo(-1);
  });
  // 鍵盤操作:用 Tab 選到卡片 / 按鈕後,按 Enter 或空白鍵 = 點一下
  app.addEventListener('keydown', function (ev) {
    if (ev.key !== 'Enter' && ev.key !== ' ') return;
    var t = ev.target;
    if (!t || !t.getAttribute || !t.hasAttribute('data-act') || /^(INPUT|TEXTAREA|SELECT|BUTTON|A)$/.test(t.tagName)) return;
    ev.preventDefault(); t.click();
  });

  // ---- 3D 互動粒子背景(純 Canvas,滑鼠視差) ----
  function init3D() {
    var bg = document.getElementById('bg');
    if (!bg || !document.createElement('canvas').getContext) return;
    var canvas = document.createElement('canvas');
    canvas.id = 'fx3d';
    bg.appendChild(canvas);
    var ctx = canvas.getContext('2d');
    var W, H, DPR, cx, cy, R;

    function resize() {
      DPR = Math.min(window.devicePixelRatio || 1, 2);
      W = canvas.width = Math.floor(window.innerWidth * DPR);
      H = canvas.height = Math.floor(window.innerHeight * DPR);
      canvas.style.width = window.innerWidth + 'px';
      canvas.style.height = window.innerHeight + 'px';
      cx = W / 2; cy = H / 2; R = Math.min(W, H) * 0.62;
    }
    resize();
    window.addEventListener('resize', resize);

    var N = 130, focal = 3.0, pts = [];
    for (var k = 0; k < N; k++) {
      pts.push({
        x: Math.random() * 2 - 1, y: Math.random() * 2 - 1, z: Math.random() * 2 - 1,
        vx: (Math.random() - 0.5) * 0.0011, vy: (Math.random() - 0.5) * 0.0011, vz: (Math.random() - 0.5) * 0.0011,
        s: 0.5 + Math.random() * 1.6, ph: Math.random() * Math.PI * 2, sp: 0.3 + Math.random() * 0.7
      });
    }

    var tRotY = 0, tRotX = 0, rotY = 0, rotX = 0, autoYaw = 0, t = 0, fade = 1, targetFade = 1;
    window.addEventListener('pointermove', function (e) {
      var mx = (e.clientX / window.innerWidth) * 2 - 1;
      var my = (e.clientY / window.innerHeight) * 2 - 1;
      tRotY = mx * 0.5; tRotX = -my * 0.35;
    });
    window.addEventListener('deviceorientation', function (e) {
      if (e.gamma == null) return;
      tRotY = Math.max(-1, Math.min(1, e.gamma / 45)) * 0.5;
      tRotX = Math.max(-1, Math.min(1, e.beta / 90)) * 0.35;
    });
    window.__fxMode = function (view) { targetFade = (view === 'lobby') ? 1 : 0.2; };

    // 背景隨捲動視差移動(螢火蟲維持固定飄浮)
    var bgPhoto = document.querySelector && document.querySelector('.bg-photo');
    function parallax() {
      if (!bgPhoto) return;
      var sh = (document.documentElement || {}).scrollHeight || 0;
      var max = sh - window.innerHeight;
      var frac = max > 0 ? Math.min(1, Math.max(0, (window.scrollY || 0) / max)) : 0;
      var shift = (0.16 - frac * 0.32) * window.innerHeight;
      bgPhoto.style.transform = 'translateY(' + shift.toFixed(1) + 'px) scale(1.05)';
    }
    window.addEventListener('scroll', parallax, { passive: true });
    window.addEventListener('resize', parallax);
    parallax();

    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    function curPB() { return (window.SITE_CONFIG && SITE_CONFIG.effects && typeof SITE_CONFIG.effects.particleBrightness === 'number') ? SITE_CONFIG.effects.particleBrightness : 1; }  // 螢火蟲亮度倍率(每幀讀,調整器可即時改)

    function frame() {
      var pB = curPB();
      if (window.__introActive) { requestAnimationFrame(frame); return; }   // 開場飛越期間暫停(看不到,省效能)
      t += 0.006;
      if (!reduce) autoYaw += 0.0003;
      rotY += (tRotY - rotY) * 0.05;
      rotX += (tRotX - rotX) * 0.05;
      fade += (targetFade - fade) * 0.05;

      var ay = rotY + autoYaw, ax = rotX;
      var cosY = Math.cos(ay), sinY = Math.sin(ay), cosX = Math.cos(ax), sinX = Math.sin(ax);

      ctx.clearRect(0, 0, W, H);
      if (fade < 0.02) { requestAnimationFrame(frame); return; }
      ctx.globalCompositeOperation = 'lighter';

      var proj = new Array(N), i, p;
      for (i = 0; i < N; i++) {
        p = pts[i];
        if (!reduce) {
          p.x += p.vx; p.y += p.vy; p.z += p.vz;
          if (p.x > 1) p.x = -1; else if (p.x < -1) p.x = 1;
          if (p.y > 1) p.y = -1; else if (p.y < -1) p.y = 1;
          if (p.z > 1) p.z = -1; else if (p.z < -1) p.z = 1;
        }
        var x1 = p.x * cosY - p.z * sinY;
        var z1 = p.x * sinY + p.z * cosY;
        var y1 = p.y * cosX - z1 * sinX;
        var z2 = p.y * sinX + z1 * cosX;
        var depth = focal / (focal - z2);
        proj[i] = { sx: cx + x1 * R * depth, sy: cy + y1 * R * depth, sc: depth, p: p };
      }

      // 螢火蟲:不畫點與點之間的連線

      for (i = 0; i < N; i++) {
        var q = proj[i]; p = q.p;
        var tw = 0.45 + 0.55 * Math.sin(t * 6 * p.sp + p.ph);
        var r = Math.max(0.4, p.s * q.sc * 1.5 * DPR);
        var a1 = Math.max(0, Math.min(1, tw)) * Math.min(1, q.sc * 0.9) * fade * pB;
        if (a1 <= 0.004) continue;
        var g = ctx.createRadialGradient(q.sx, q.sy, 0, q.sx, q.sy, r * 5);
        g.addColorStop(0, 'rgba(226,255,170,' + (a1 * 0.95) + ')');
        g.addColorStop(0.3, 'rgba(172,240,112,' + (a1 * 0.5) + ')');
        g.addColorStop(1, 'rgba(110,200,70,0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(q.sx, q.sy, r * 5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(234,255,196,' + a1 + ')';
        ctx.beginPath(); ctx.arc(q.sx, q.sy, r, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
      requestAnimationFrame(frame);
    }
    frame();
  }

  // ---- 啟動 ----
  // 回到頂部浮動鈕:捲動超過一段距離才出現,點了平滑回到最上方
  function initToTop() {
    var btn = document.createElement('button');
    btn.id = 'to-top';
    btn.type = 'button';
    btn.setAttribute('aria-label', '回到最上方');
    btn.innerHTML = '↑';
    btn.addEventListener('click', function () {
      try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch (e) { window.scrollTo(0, 0); }
    });
    document.body.appendChild(btn);
    function onScroll() { btn.classList.toggle('show', (window.scrollY || window.pageYOffset || 0) > 360); }
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }

  if (!(window.SITE_CONFIG && SITE_CONFIG.effects && SITE_CONFIG.effects.particles === false)) init3D();
  initToTop();
  load();
  // 管理者(已登入且在名單內)才會看到編輯按鈕;寫入權限由資料庫把關
  function refreshAuth() {
    return window.SWFEdit.ready().then(function (ok) {
      var logged = !!window.SWFAuth.session();
      var changed = (state.admin !== !!ok) || (state.logged !== logged);
      state.admin = !!ok; state.logged = logged;
      var bar = document.getElementById('sf-adminbar');
      if (ok) adminBar(); else if (bar) bar.parentNode.removeChild(bar);
      // 私人知識庫:管理者才去讀;登出或不是管理者就移除
      var E = window.SWFEdit;
      var priv = ok ? E.loadPrivate() : Promise.resolve(E.clearPrivate());
      var moms = (ok && state.data) ? Promise.all([E.loadMothers(state.data), E.loadSources(state.data), E.loadDiary(state.data)]).then(function (r) { return r[0] || r[1] || r[2]; })
                                    : Promise.resolve((!ok && state.data && E.dropDiary(state.data)) | (!ok && Object.keys(window.PLANT_SOURCES || {}).length ? (window.PLANT_SOURCES = {}, true) : false));   // 管理者補讀不公開的母株照片、來源文字、私人日記;登出就清掉
      return Promise.all([priv, moms]).then(function (r) { return r[0] || r[1]; }).then(function (privChanged) {
        return (SOC ? SOC.sync() : Promise.resolve(false)).then(function (favChanged) {      // 登入者自己的收藏
          return (AUC ? AUC.load() : Promise.resolve(false)).then(function (aucChanged) {     // 競標(沒有任何競標時不會多畫一次)
            if (state.view === 'favs' && !logged) state.view = 'lobby';
            if ((changed || privChanged || favChanged || aucChanged) && state.data) render();     // 訪客(沒登入)不會多畫一次,不干擾開場動畫
          });
        });
      });
    });
  }
  if (window.SWFEdit && window.SWFAuth) {
    // 從 Google 登入轉回來時,網址後面會帶登入結果;先接住再判斷身分
    window.SWFAuth.handleRedirect().then(function (err) {
      if (err) window.SWFEdit.modal({ title: '登入沒有完成', hint: err });
      refreshAuth();
    });
  }
})();

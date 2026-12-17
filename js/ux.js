/* ===================================================================
   ux.js —— 介面偏好(中文 / English)+ 照片幻燈片
   ===================================================================
   * 語言:English 時把畫面上的「介面文字」換成英文(植物名稱、介紹、知識庫文章等內容維持中文);
     做法是畫完後掃一遍文字節點,完全符合字典或規則的才換,所以不會動到內容。記在 localStorage swf_lang
   * 幻燈片:SWFUX.slideshow(list, title) 全螢幕輪播,list = [{ src, date, note }]
   左下角的小圓鈕「EN / 中」切換。
   =================================================================== */
(function () {
  var LS = {
    get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  };
  var root = document.documentElement;

  // (淺色主題已依使用者要求移除,2026-12-09)
  root.removeAttribute('data-theme'); LS.set('swf_theme', 'dark');

  // ---------------- 語言 ----------------
  var lang = LS.get('swf_lang') === 'en' ? 'en' : 'zh';
  var CAT = { '鹿角蕨': 'Staghorn Ferns', '棒槌': 'Pachypodium', '仙人掌': 'Cacti', '龍舌蘭': 'Agaves', '塊根': 'Caudex', '多肉': 'Succulents',
    '大戟': 'Euphorbias', '觀葉': 'Foliage', '食蟲植物': 'Carnivorous Plants', '日記': 'Diary', '爬蟲': 'Reptiles' };
  var EN = {
    '依氣溫的養護提醒': 'Care by temperature', '白天(最高溫)': 'Day (high)', '晚上(最低溫)': 'Night (low)', '現在': 'Now', '月份參考': 'By month', '📍 桃園': '📍 Taoyuan', '📍 苗栗': '📍 Miaoli', '遮陰': 'Shade', '保暖': 'Keep warm',
    '我的植物日記': 'My plant diary', '🌐 公開': '🌐 Public', '🔒 私人': '🔒 Private', '食蟲植物': 'Carnivorous plants', '捕蠅草、毛氈苔、豬籠草等': 'Venus flytraps, sundews, pitcher plants…',
    '影片': 'Video', '在 Google Drive 開啟 ↗': 'Open in Google Drive ↗',
    '關於': 'About', '知識庫': 'Knowledge', '登入': 'Sign in', '帳號': 'Account', '收藏': 'Favorites', '競標': 'Auctions', '養護': 'Care',
    '登入 / 註冊': 'Sign in / Sign up', '後台': 'Admin',
    '選一個分類,進入觀看。': 'Pick a category to explore.', '種植物': 'plants', '張照片': 'photos', '篇日記': 'diary entries',
    '← 回到分類大廳': '← Back to lobby', '← 回到照片牆': '← Back to gallery', '↑ 回到照片牆': '↑ Back to gallery', '← 回到日記列表': '← Back to diary',
    '← 回到爬蟲世界': '← Back to Reptile World', '↑ 回到爬蟲世界': '↑ Back to Reptile World', '← 回到知識庫': '← Back to knowledge', '↑ 回到知識庫': '↑ Back to knowledge',
    '點任一株,進入牠的成長時間軸。': 'Tap a plant to see its growth timeline.', '點任一篇,看當天的紀錄。': 'Tap an entry to see that day.',
    '這個分類還沒有植物。': 'No plants in this category yet.', '18 原種圖鑑': '18 Species Collection', '顯示全部 ✕': 'Show all ✕',
    '未收藏': 'Not yet', '看成長 →': 'See growth →', '看日記 →': 'Read →', '看看 →': 'Look →', '照片準備中': 'Photos coming soon', '還沒有照片': 'No photos yet',
    '標籤': 'Tags', '全部': 'All', '排序': 'Sort', '預設': 'Default', '最近更新': 'Recently updated', '入手日': 'Acquired', '照片最多': 'Most photos', '名稱': 'Name',
    '最新 → 最早': 'Newest → oldest', '最早 → 最新': 'Oldest → newest', '最新 → 較早': 'Newest first',
    '成長時間軸': 'Growth timeline', '成長對比': 'Then & now', '成長紀錄': 'Growth records', '體重 / 背甲長': 'Weight / shell length',
    '體重': 'Weight', '背甲長': 'Shell length', '當日紀錄': 'That day', '參考照片': 'Reference photos',
    '選擇個體': 'Choose individual', '目前個體': 'Individual', '入手 / 種植': 'Acquired', '入手': 'Acquired', '累積照片': 'Photos', '日期': 'Date',
    '本篇照片': 'Photos', '狀態': 'Status', '目標 · 還沒擁有': 'Wishlist · not owned yet', '未編號': 'Unnumbered',
    '這個個體的照片還在準備中,之後會補上。': 'Photos of this individual are coming soon.', '尚未加入照片': 'No photo yet',
    '↗ 分享這株': '↗ Share', '↗ 分享這個寵物': '↗ Share', '✓ 已複製連結': '✓ Link copied', '▶ 幻燈片': '▶ Slideshow', '⇅ 直式': '⇅ Vertical', '⇆ 橫式': '⇆ Horizontal',
    '來源': 'Source', '來源 · 母株': 'Source · Mother plant', '母株': 'Mother plant',
    '我的爬蟲世界': 'My Reptile World', '我的爬蟲': 'My reptiles', '目標清單': 'Wishlist', '進入我的爬蟲世界': 'Enter my Reptile World', '進入 →': 'Enter →',
    '還沒擁有': 'Not owned yet', '目標': 'Goal',
    '我的收藏': 'My favorites', '在植物頁按「♡ 收藏」,就會出現在這裡。': 'Tap “♡ Favorite” on a plant page to add it here.',
    '還沒有收藏任何植物。': 'No favorites yet.', '登入後才能收藏植物。': 'Sign in to save favorites.',
    '用 Google 登入就能出價。結標後由站主聯絡得標者,網站不收款。': 'Sign in with Google to bid. The owner contacts the winner after closing; no payment on this site.',
    '照護、病蟲害、繁殖與科普——把經驗整理成一篇篇。': 'Care, pests, propagation and more (articles in Chinese).',
    '搜尋文章:例 發黑、介質、冬天、澆水…': 'Search articles: e.g. blackening, media, winter, watering…', '清除': 'Clear', '🔒 私人': '🔒 Private', '私人:只有你看得到': 'Private: only you can see this',
    '沒有找到相關文章,換個說法試試(例:發黑、介質、冬天、澆水)。': 'No matching articles. Try other words.',
    '閱讀 →': 'Read →', '回到最上方': 'Back to top', '價格洽詢': 'Price on request', '＋ 加入購物車': '＋ Add to cart', '競標中': 'On auction', '已收藏': 'Saved',
    '♡ 收藏': '♡ Favorite', '♥ 已收藏': '♥ Saved', '留言': 'Comments', '送出留言': 'Post', '以訪客身分送出': 'Post as guest', '或登入後留言': 'or sign in to comment',
    '還沒有留言,當第一個留言的人吧。': 'No comments yet — be the first.', '載入中…': 'Loading…', '送出中…': 'Sending…', '刪除': 'Delete', '隱藏': 'Hide', '植友': 'Friend', '你': 'You',
    '購物車': 'Cart', '前往結帳 →': 'Checkout →', '清空購物車': 'Empty cart', '購物車是空的': 'Your cart is empty', '✕ 關閉': '✕ Close', '← 返回': '← Back',
    '跳過開場 →': 'Skip intro →', '進入大廳 →': 'Enter →',
    '養護提醒': 'Care calendar', '這個月': 'This month', '我的植物': 'My plants',
    'Herbarium · 分類選單': 'Herbarium', 'Herbarium · 成長紀錄': 'Herbarium · Growth log', 'Reptile World · 爬蟲世界': 'Reptile World',
    'Knowledge · 植物知識庫': 'Knowledge', 'Favorites · 我的收藏': 'Favorites', 'Auctions · 競標': 'Auctions', 'Care Calendar · 養護提醒': 'Care Calendar',
    'Wishlist · 目標': 'Wishlist', '植物知識庫': 'Plant knowledge', '競標': 'Auctions',
    '夏型種': 'Summer growers', '冬型種': 'Winter growers', '春秋型種': 'Spring–autumn growers', '熱帶附生 · 觀葉': 'Tropical epiphytes · Foliage',
    '仙人掌、龍舌蘭、棒槌、多數大戟與塊根': 'Cacti, agaves, Pachypodium, most euphorbias & caudex', '南非龜甲龍、部分冬型塊根、大戟與多肉': 'Dioscorea and other winter-growing caudex & succulents',
    '介紹標明春秋型的植物': 'Plants noted as spring–autumn growers', '鹿角蕨與觀葉植物': 'Staghorn ferns & foliage plants',
    '生長': 'Growing', '休眠': 'Dormant', '轉換': 'Transition', '甦醒': 'Waking up', '保暖': 'Keep warm',
    '依生長型分組(依台灣氣候),點「我的植物」看是哪幾株;生長型取自植物介紹,沒寫的當夏型。': 'Grouped by growth type for Taiwan\'s climate (tips in Chinese). Open “My plants” to see which ones.'
  };
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var RULES = [
    [/^(\d+) 張$/, '$1 photos'], [/^(\d+) 種$/, '$1 species'], [/^(\d+) 株$/, '$1 plants'], [/^(\d+) 隻$/, '$1'], [/^(\d+) 篇$/, '$1 articles'],
    [/^共 (\d+) 株$/, '$1 individuals'], [/^入手 (\d{4}\.\d{2}\.\d{2})$/, 'Acquired $1'], [/^(\d+(?:\.\d+)?) 年$/, '$1 yrs'], [/^(\d+) 個月$/, '$1 mo'], [/^(\d+) 天$/, '$1 days'],
    [/^(\d+) 篇日記( · 只有你看得到)?$/, function (m, a, b) { return a + ' diary entries' + (b ? ' · only you can see this' : ''); }],
    [/^(\d+) 次瀏覽$/, '$1 views'], [/^還沒擁有 · (\d+)$/, 'not owned · $1'], [/^(\d+) 隻寵物(?: · (\d+) 個目標)?$/, function (m, a, b) { return a + ' pets' + (b ? ' · ' + b + ' goals' : ''); }],
    [/^(\d+) 隻寵物 · (\d+) 張照片(?: · (\d+) 個目標)?$/, function (m, a, b, c) { return a + ' pets · ' + b + ' photos' + (c ? ' · ' + c + ' goals' : ''); }],
    [/^(\d{4}\.\d{2}\.\d{2}) → (\d{4}\.\d{2}\.\d{2}) · 相隔 (.+)$/, function (m, a, b, c) { return a + ' → ' + b + ' · ' + tr(c) + ' apart'; }],
    [/^最新紀錄 · (.+)$/, 'Latest · $1'], [/^共 (\d+) 篇$/, '$1 articles'],
    [/^(\d{1,2}) 月$/, function (m, a) { return MON[+a - 1]; }], [/^(\d{1,2}) 月養護提醒$/, function (m, a) { return MON[+a - 1] + ' care'; }],
    [/^我的植物 · (\d+) 種$/, 'My plants · $1'], [/^下個月:(.+?) — /, function (m, a) { return 'Next month: ' + tr(a) + ' — '; }]
  ];
  function tr(s) {
    var t = String(s), k = t.trim();
    if (!k || !/[㐀-鿿]/.test(k)) return t;
    if (EN[k]) return t.replace(k, EN[k]);
    if (CAT[k]) return t.replace(k, CAT[k]);
    for (var i = 0; i < RULES.length; i++) if (RULES[i][0].test(k)) return t.replace(k, k.replace(RULES[i][0], RULES[i][1]));
    return t;
  }
  // 內容區塊不翻(植物名、介紹、照片說明、文章、留言內容)
  var SKIP = '.plant-intro,.tl-note,.pc-name,.pc-note,#sf-dtitle,.detail-latin,.kb-body,.about-doc,.si-name,.rc-nm,.cm-body,.soc-body,.iv-nm,.mother-body,.pk-nm,.gc-k,.sfe-box,textarea,input,script,style';
  var busy = false;
  function translate(el) {
    if (lang !== 'en' || !el || busy) return;
    busy = true;
    try {
      var w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, null), n, list = [];
      while ((n = w.nextNode())) list.push(n);
      list.forEach(function (node) {
        var p = node.parentElement; if (!p || p.closest(SKIP)) return;
        var v = node.nodeValue, nv = tr(v); if (nv !== v) node.nodeValue = nv;
      });
      [].forEach.call(el.querySelectorAll('[placeholder],[title],[aria-label]'), function (e) {
        if (e.closest('.sfe-box')) return;
        ['placeholder', 'title', 'aria-label'].forEach(function (a) { var v = e.getAttribute(a); if (v) { var nv = trAttr(v); if (nv !== v) e.setAttribute(a, nv); } });
      });
    } finally { busy = false; }
  }
  function trAttr(v) {
    if (/搜尋植物/.test(v)) return '🔍 Search plants (Chinese / Latin / category)…';
    if (/想說點什麼/.test(v)) return 'Say something… (max 1000 chars)';
    return tr(v);
  }
  var mo = null, moTimer = null;
  function watch() {
    if (mo) { mo.disconnect(); mo = null; }
    if (lang !== 'en' || !window.MutationObserver) return;
    mo = new MutationObserver(function () { if (busy) return; clearTimeout(moTimer); moTimer = setTimeout(function () { translate(document.body); }, 60); });
    mo.observe(document.body, { childList: true, subtree: true, characterData: true });
  }
  function setLang(l) {
    lang = l === 'en' ? 'en' : 'zh'; LS.set('swf_lang', lang);
    root.setAttribute('lang', lang === 'en' ? 'en' : 'zh-Hant');
    if (lang === 'en') { translate(document.body); watch(); }
    else { if (mo) mo.disconnect(); if (window.__swfRender) window.__swfRender(); }   // 換回中文:重畫一次
    paintPrefs();
  }

  // ---------------- 左下角偏好鈕 ----------------
  var prefs = null;
  function paintPrefs() {
    if (!prefs) return;
    prefs.innerHTML = '<button type="button" data-p="lang" title="' + (lang === 'en' ? '中文' : 'English') + '" aria-label="language">' + (lang === 'en' ? '中' : 'EN') + '</button>';
  }
  function mountPrefs() {
    prefs = document.createElement('div'); prefs.className = 'prefs'; document.body.appendChild(prefs); paintPrefs();
    prefs.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.getAttribute('data-p') === 'lang') setLang(lang === 'en' ? 'zh' : 'en');
    });
  }

  // ---------------- 幻燈片 ----------------
  var ss = null;
  function slideshow(list, title) {
    list = (list || []).filter(function (x) { return x && x.src; });
    if (!list.length) return;
    if (ss) ss.close();
    var i = 0, playing = true, timer = null, DUR = 4200, front = 0;
    var el = document.createElement('div'); el.className = 'ss'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', title || '幻燈片');
    el.innerHTML = '<div class="ss-stage"><img class="ss-img on" alt=""><img class="ss-img" alt=""></div>' +
      '<div class="ss-top"><span class="ss-title"></span><span class="ss-count"></span><button type="button" class="ss-btn" data-s="close" aria-label="關閉">✕</button></div>' +
      '<div class="ss-bottom"><div class="ss-bar"><span></span></div><div class="ss-meta"><span class="ss-date"></span><span class="ss-note"></span></div>' +
        '<div class="ss-ctl"><button type="button" class="ss-btn" data-s="prev" aria-label="上一張">‹</button>' +
        '<button type="button" class="ss-btn ss-play" data-s="play" aria-label="播放 / 暫停">❚❚</button>' +
        '<button type="button" class="ss-btn" data-s="next" aria-label="下一張">›</button></div></div>';
    document.body.appendChild(el);
    var imgs = el.querySelectorAll('.ss-img'), bar = el.querySelector('.ss-bar span');
    el.querySelector('.ss-title').textContent = title || '';
    var prevOverflow = document.body.style.overflow; document.body.style.overflow = 'hidden';
    function preload(k) { var x = list[(k + list.length) % list.length]; if (x) { var im = new Image(); im.src = x.src; } }
    var token = 0;
    function show(k) {
      i = (k + list.length) % list.length;
      var it = list[i], my = ++token, ni = 1 - front, next = imgs[ni], swapped = false;
      // 換圖只做一次(圖片已在快取時 onload 也可能再觸發;以前會切兩次 → 兩張都看不到 / 疊在一起)
      var swap = function () {
        if (swapped || my !== token) return; swapped = true;
        imgs[ni].classList.add('on'); imgs[1 - ni].classList.remove('on'); front = ni;
      };
      next.onload = swap; next.onerror = swap;
      if (next.getAttribute('src') !== it.src) next.src = it.src;
      if (next.complete && next.naturalWidth) swap();
      el.querySelector('.ss-count').textContent = (i + 1) + ' / ' + list.length;
      el.querySelector('.ss-date').textContent = it.date || '';
      el.querySelector('.ss-note').textContent = it.note || '';
      preload(i + 1);
      restart();
    }
    function restart() {
      clearTimeout(timer);
      bar.style.transition = 'none'; bar.style.width = '0%';
      if (!playing) return;
      void bar.offsetWidth; bar.style.transition = 'width ' + DUR + 'ms linear'; bar.style.width = '100%';
      timer = setTimeout(function () { show(i + 1); }, DUR);
    }
    function toggle() { playing = !playing; el.querySelector('.ss-play').textContent = playing ? '❚❚' : '▶'; restart(); }
    function close() {
      clearTimeout(timer); document.removeEventListener('keydown', onKey); document.body.style.overflow = prevOverflow;
      if (el.parentNode) el.parentNode.removeChild(el); ss = null;
    }
    function onKey(e) {
      if (e.key === 'Escape') close(); else if (e.key === 'ArrowRight') show(i + 1); else if (e.key === 'ArrowLeft') show(i - 1);
      else if (e.key === ' ') { e.preventDefault(); toggle(); }
    }
    document.addEventListener('keydown', onKey);
    el.addEventListener('click', function (e) {
      var b = e.target.closest('[data-s]'); if (!b) return;
      var s = b.getAttribute('data-s');
      if (s === 'close') close(); else if (s === 'prev') show(i - 1); else if (s === 'next') show(i + 1); else if (s === 'play') toggle();
    });
    var x0 = null;                                         // 手機左右滑
    el.addEventListener('touchstart', function (e) { x0 = e.touches[0].clientX; }, { passive: true });
    el.addEventListener('touchend', function (e) {
      if (x0 === null) return; var dx = e.changedTouches[0].clientX - x0; x0 = null;
      if (Math.abs(dx) > 40) show(i + (dx < 0 ? 1 : -1));
    });
    ss = { close: close };
    show(0);
    if (lang === 'en') translate(el);
  }

  // ---------------- 啟動 ----------------
  root.setAttribute('lang', lang === 'en' ? 'en' : 'zh-Hant');
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountPrefs); else mountPrefs();
  window.SWFUX = {
    slideshow: slideshow, translate: translate, lang: function () { return lang; }, _tr: tr,
    afterRender: function (el) { if (lang === 'en') { translate(el || document.body); watch(); } }
  };
})();

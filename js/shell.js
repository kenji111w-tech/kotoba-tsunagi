/* ゲームの「外まわり」（はじめる前の画面・お手本・結果画面・実績）。
 * ①②（のちに③④）で共通。ゲームの中身は各ゲームの js が持つ。
 * kioku-no-heya の shell.js をもとに、モード・チャレンジを外し、実績と「もう一回」を足した。 */
(function () {
  'use strict';
  var HM = window.HM;
  var $ = HM.$;

  HM.shell = function (cfg) {
    var G = {};
    var tutTimers = [];
    /* 記録の種類（モード）。ふつうは 1種類。③は むずかしさ別（cfg.modes・cfg.mode()） */
    var MODES = cfg.modes || [{ id: 'normal', label: cfg.title }];
    function curMode() {
      var m = cfg.mode ? cfg.mode() : MODES[0].id;
      return MODES.some(function (x) { return x.id === m; }) ? m : MODES[0].id;
    }
    function modeLabel(id) { for (var i = 0; i < MODES.length; i++) if (MODES[i].id === id) return MODES[i].label; return ''; }
    var multi = MODES.length > 1;
    G.curMode = curMode;

    /* ---------- はじめる前の画面 ---------- */
    var ready = $('#scr-ready');
    ready.innerHTML =
      '<div class="bar"><a class="iconbtn" id="home-btn" href="' + HM.esc(HM.homeURL()) + '" aria-label="トップへ">' + HM.icon.back + '</a>' +
      '<h1>' + cfg.no + ' ' + HM.esc(cfg.title) + '</h1>' +
      '<button class="iconbtn" id="open-settings" aria-label="せってい">' + HM.icon.gear + '</button></div>' +
      '<div class="hero" id="hero">' + (cfg.hero || '') + '<p>' + HM.esc(cfg.catch || '') + '</p></div>' +
      '<div class="info-line"><span id="best-label"></span><span id="last-label"></span></div>' +
      '<div class="ready-actions"><button class="btn primary wide" id="start">あそぶ</button></div>' +
      '<div class="sub-actions">' +
      '<button class="btn" id="show-tut">' + HM.icon.hand.replace('<svg ', '<svg class="ico" ') + 'あそびかた</button>' +
      '<button class="btn" id="open-records">' + HM.icon.graph + 'きろく</button>' +
      '<button class="btn" id="open-stamps">' + HM.icon.stamp + 'スタンプ</button>' +
      '<button class="btn" id="open-badges">' + HM.icon.medal + 'バッジ<small id="badge-mini"></small></button></div>' +
      '<a class="home-link" id="home-link" href="' + HM.esc(HM.homeURL()) + '">ほかの ゲームへ ›</a>';

    $('#modals').innerHTML = HM.settingsHTML() + HM.stampCardHTML() + HM.recordsHTML() + HM.badgesHTML();
    HM.bindSettings();
    var paintCal = HM.bindStampCard();
    G.openStamps = function () { HM.sound.play('tap'); paintCal(); HM.openModal('stampcard'); };
    G.openRecords = function () { HM.sound.play('tap'); HM.paintRecords(cfg.id, MODES.map(function (m) { return { id: m.id, label: m.label, unit: cfg.unit, fmt: G.fmt }; })); HM.openModal('records'); };
    G.openBadges = function () { HM.sound.play('tap'); HM.paintBadges([cfg.id]); HM.openModal('badges'); };
    $('#open-settings').addEventListener('click', function () { HM.sound.play('tap'); HM.openModal('settings'); });
    $('#open-stamps').addEventListener('click', G.openStamps);
    $('#open-records').addEventListener('click', G.openRecords);
    $('#open-badges').addEventListener('click', G.openBadges);

    G.fmt = cfg.fmt || function (v) { return String(v); };
    G.paintReady = function () {
      var st = HM.store.modeStats(cfg.id, curMode());
      $('#best-label').innerHTML = (multi ? '<small>' + HM.esc(modeLabel(curMode())) + '</small> ' : '') + 'ベスト <b>' + (st.best === null ? '—' : HM.esc(G.fmt(st.best)) + cfg.unit) + '</b>';
      $('#last-label').innerHTML = '前回 <b>' + (st.last ? HM.esc(G.fmt(st.last.score)) + cfg.unit : '—') + '</b>';
      $('#badge-mini').textContent = HM.badgeGot(cfg.id) + '/' + HM.badgeTotal(cfg.id);
      if (cfg.onPaintReady) cfg.onPaintReady(G);
    };

    G.show = function (id) {
      ['scr-ready', 'scr-play', 'scr-result'].forEach(function (s) { $('#' + s).hidden = s !== id; });
      document.body.setAttribute('data-screen', id);
      window.scrollTo(0, 0);
    };

    /* ---------- お手本（最初の1回は自動で出る） ---------- */
    var tut = document.createElement('div');
    tut.className = 'tut'; tut.id = 'tut'; tut.hidden = true;
    tut.setAttribute('role', 'dialog'); tut.setAttribute('aria-modal', 'true');
    tut.innerHTML = '<div class="tut-box"><div class="tut-head"><h2>あそびかた</h2><button class="btn small" id="tut-skip">とばす</button></div>' +
      '<p class="tut-cap" id="tut-cap"></p><div class="tut-stage" id="tut-stage"></div>' +
      '<div class="tut-actions" id="tut-actions" hidden><button class="btn" id="tut-again">もう一度 見る</button><button class="btn primary" id="tut-start">はじめる</button></div></div>';
    document.body.appendChild(tut);
    G.tutAt = function (ms, fn) { tutTimers.push(setTimeout(fn, ms)); };
    function tutClear() { tutTimers.forEach(clearTimeout); tutTimers = []; if (cfg.onTutorialStop) cfg.onTutorialStop(); }
    G.tutHand = function () {
      var h = document.createElement('div');
      h.className = 'tut-hand'; h.id = 'tut-hand'; h.innerHTML = HM.icon.hand;
      $('#tut-stage').appendChild(h);
      return h;
    };
    G.moveHand = function (hand, x, y) { hand.style.left = (x - 10) + 'px'; hand.style.top = (y - 8) + 'px'; };
    G.handTo = function (hand, el) {
      var sr = $('#tut-stage').getBoundingClientRect(), r = el.getBoundingClientRect();
      G.moveHand(hand, r.left - sr.left + r.width / 2, r.top - sr.top + r.height / 2);
    };
    G.tap = function (hand) { hand.classList.add('tap'); setTimeout(function () { hand.classList.remove('tap'); }, 180); };
    G.tutCap = function (html) { $('#tut-cap').innerHTML = html; };
    G.tutDone = function () { $('#tut-actions').hidden = false; };
    function runTut() {
      tutClear();
      $('#tut-actions').hidden = true;
      $('#tut-stage').innerHTML = '';
      cfg.tutorial(G, $('#tut-stage'));
    }
    G.openTutorial = function () { tut.hidden = false; runTut(); };
    function closeTut() { tutClear(); tut.hidden = true; HM.store.setTutorialSeen(cfg.id, true); }
    $('#tut-again').addEventListener('click', runTut);
    $('#tut-skip').addEventListener('click', closeTut);
    $('#tut-start').addEventListener('click', function () { closeTut(); G.start(); });
    $('#show-tut').addEventListener('click', function () { HM.sound.play('tap'); G.openTutorial(); });

    G.start = function () {
      HM.sound.play('tap');
      cfg.onStart();
    };
    $('#start').addEventListener('click', function () {
      if (!HM.store.tutorialSeen(cfg.id)) { G.openTutorial(); return; }
      G.start();
    });

    /* ---------- 結果 ---------- */
    function diffHTML(now, before) {
      if (before === null || before === undefined) return '<b>—</b><em>はじめて</em>';
      var d = now - before;
      var cls = d > 0 ? 'up' : d < 0 ? 'down' : '';
      var arrow = d > 0 ? '▲+' + G.fmt(d) : d < 0 ? '▼' + G.fmt(d) : '±0';
      return '<b>' + HM.esc(G.fmt(before)) + '</b><em class="' + cls + '">' + arrow + '</em>';
    }
    /* r = { rec:{score,…}, badgeCheck:{…}, stats:[[値HTML, 説明, id]], notes:[], shareLines:[], extraHTML, afterShow(el) } */
    G.finish = function (r) {
      var MODE = r.mode || curMode();
      var hadStamp = !!(HM.store.stamps()[HM.today()] || []).length;
      var cmp = HM.store.recordPlay(cfg.id, MODE, r.rec);
      var plays = HM.store.modeStats(cfg.id, MODE).plays;
      // 実績
      var fresh = [];
      (HM.BADGES[cfg.id] || []).forEach(function (b) {
        if (cfg.badgeOK && cfg.badgeOK(b.id, r.rec, plays, r) && HM.store.giveBadge(cfg.id, b.id)) fresh.push(b);
      });
      // 「やめる」で ぬけたときは 記録だけ（画面は かえない）
      if (r.silent) return { cmp: cmp, fresh: fresh };
      var el = $('#scr-result');
      var series = HM.store.dailySeries(cfg.id, MODE, 14);
      var h = '<div class="bar"><a class="iconbtn" href="' + HM.esc(HM.homeURL()) + '" aria-label="トップへ">' + HM.icon.back + '</a><h1>けっか</h1><button class="iconbtn" id="res-settings" aria-label="せってい">' + HM.icon.gear + '</button></div>';
      h += '<div class="res-score" id="res-score"><div class="modetag">' + cfg.no + ' ' + HM.esc(cfg.title) + '</div>' +
        '<div class="num" id="res-num">' + HM.esc(G.fmt(r.rec.score)) + '<small>' + cfg.unit + '</small></div>' +
        (r.subHTML || '') +
        (cmp.isBest ? '<span class="newbest">ベスト こうしん！</span>' : cmp.firstTime ? '<span class="newbest">はじめての きろく</span>' : '') + '</div>';
      if (r.extraHTML) h += r.extraHTML;
      if (r.stats && r.stats.length) {
        h += '<div class="stats">' + r.stats.map(function (s) {
          return '<div><b' + (s[2] ? ' id="' + s[2] + '"' : '') + '>' + s[0] + '</b><span>' + s[1] + '</span></div>';
        }).join('') + '</div>';
      }
      h += '<div class="cmp" id="res-cmp">' +
        '<div><span>これまでの ベスト</span>' + diffHTML(r.rec.score, cmp.prevBest) + '</div>' +
        '<div><span>前回</span>' + diffHTML(r.rec.score, cmp.prevLast ? cmp.prevLast.score : null) + '</div></div>';
      (r.notes || []).forEach(function (n) { h += '<div class="notice">' + HM.esc(n) + '</div>'; });
      if (fresh.length) {
        h += '<div class="panel new-badges" id="new-badges"><h3>あたらしい バッジ！</h3><ul class="badge-list">' +
          fresh.map(function (b) { return HM.badgeItemHTML(b, true, true); }).join('') + '</ul></div>';
      }
      h += '<div class="panel"><h3>この2週間（日ごとの いちばん いい きろく' + (multi ? '・' + HM.esc(modeLabel(MODE)) : '') + '）</h3><div id="res-graph">' + HM.sparkline(series, { label: '直近14日の記録' }) + '</div></div>';
      var newStamp = !hadStamp;
      h += '<div class="panel stamp-row"><span class="stamp-big' + (newStamp ? ' anim' : '') + '">' + HM.stampSVG(HM.parseDate(HM.today()).d) + '</span>' +
        '<div><p>' + (newStamp ? 'きょうの スタンプを おしました！' : 'きょうの スタンプは おしてあります') + '</p>' +
        '<p style="font-size:15px;color:var(--ink-2)">れんぞく ' + HM.store.streak() + '日・バッジ ' + HM.badgeGot(cfg.id) + '/' + HM.badgeTotal(cfg.id) + '</p>' +
        '<div class="row-btns"><button class="btn small" id="res-stamps">スタンプカード</button><button class="btn small" id="res-badges">バッジ</button></div></div></div>';
      var lines = [HM.TITLE + ' ' + cfg.no + ' ' + cfg.title].concat(r.shareLines || []);
      if (cmp.isBest) lines.push('🎉 じこベスト こうしん！' + (multi ? '（' + modeLabel(MODE) + '）' : ''));
      var u = HM.selfURL(); if (u) lines.push(u);
      var shareText = lines.join('\n');
      h += '<div class="panel"><h3>けっかを おくる</h3>' + HM.shareBlockHTML(shareText) + '</div>';
      h += '<div class="res-links"><button class="btn" id="res-ready">はじめの 画面</button>' +
        '<a class="btn" href="' + HM.esc(HM.homeURL()) + '">ほかの ゲーム</a></div>';
      h += '<div class="again-bar"><button class="btn primary wide" id="again">もう一回</button></div>';
      el.innerHTML = h;
      resAt = Date.now();
      HM.bindShare(shareText);
      $('#res-stamps').addEventListener('click', G.openStamps);
      $('#res-badges').addEventListener('click', G.openBadges);
      $('#res-settings').addEventListener('click', function () { HM.openModal('settings'); });
      $('#again').addEventListener('click', function () { G.start(); });
      $('#res-ready').addEventListener('click', function () { G.paintReady(); G.show('scr-ready'); });
      G.show('scr-result');
      if (r.afterShow) r.afterShow(el);
      if (fresh.length) setTimeout(function () { HM.sound.play('badge'); HM.vibrate([20, 40, 20]); }, 700);
      if (newStamp) setTimeout(function () { HM.sound.play('stamp'); }, 350);
      return { cmp: cmp, fresh: fresh };
    };

    /* 結果が 出た 直後の タップは むし（プレイ中の 連打で「もう一回」や LINE を おしてしまわないように） */
    var resAt = 0;
    G.RESULT_GUARD_MS = 500;
    $('#scr-result').addEventListener('click', function (e) {
      if (Date.now() - resAt < G.RESULT_GUARD_MS) { e.preventDefault(); e.stopPropagation(); }
    }, true);
    /* もどるボタンで もどってきたとき（ページの キャッシュ）・ほかの タブで 記録が かわったとき */
    window.addEventListener('pageshow', function (e) { if (e.persisted && !$('#scr-ready').hidden) G.paintReady(); });
    window.addEventListener('storage', function () { if (!$('#scr-ready').hidden) G.paintReady(); });

    G.paintReady();
    G.show('scr-ready');
    G.firstTutorial = function () { if (!HM.store.tutorialSeen(cfg.id)) G.openTutorial(); };
    return G;
  };
})();

/* ③ ことばつなぎ（しばりつき しりとり） */
(function () {
  'use strict';
  var HM = window.HM, $ = HM.$;

  /* ---------- 仮決めの数字（ここだけ変えれば 調整できる） ---------- */
  var C = {
    DIFFS: {
      easy: { label: 'かんたん', time: 20, n: 1, know: 0.45, need: 6, cpuNeed: 1 },   // know: CPU が 知っている ことばの わりあい
      normal: { label: 'ふつう', time: 15, n: 1, know: 0.7, need: 4, cpuNeed: 2 },  // need: しばりに あう ことばが リストに この数 ないと 出さない
      hard: { label: 'むずかしい', time: 10, n: 2, know: 0.9, need: 2, cpuNeed: 3 }   // cpuNeed: CPU の しばりも リストに この数は こたえが あるものに
    },
    POOL: {
      easy: ['free', 'free', 'free', 'len3p', 'nodaku', 'cat:tabemono', 'cat:doubutsu', 'cat:dougu', 'cat:kurashi'],
      normal: ['len2', 'len3', 'len4p', 'nodaku', 'daku', 'cat:tabemono', 'cat:doubutsu', 'cat:shokubutsu', 'cat:shizen', 'cat:dougu',
        'cat:basho', 'cat:shigoto', 'cat:asobi', 'cat:fuku', 'cat:kurashi', 'cat:hito', 'cat:gyouji'],
      hard: ['len2', 'len3', 'len4p', 'len5p', 'nodaku', 'daku', 'cat:tabemono', 'cat:doubutsu', 'cat:shokubutsu', 'cat:shizen', 'cat:dougu',
        'cat:basho', 'cat:shigoto', 'cat:asobi', 'cat:fuku', 'cat:kurashi']
    },
    CPU_THINK: 900,    // CPU が かんがえる ミリ秒
    CPU_SAFE: 3,       // さいしょの 3ターンは CPU は つまらない（すぐ おわらないように）
    LOW: 5             // のこり 5びょうで タイマーが 赤い しまに
  };

  /* ---------- 単語リスト ---------- */
  var CAT_NAME = {}, DICT = {}, ALL = [];
  (window.KT_CATS || []).forEach(function (c) { CAT_NAME[c[0]] = c[1]; });
  Object.keys(window.KT_WORDS || {}).forEach(function (cat) {
    window.KT_WORDS[cat].split(' ').forEach(function (w) {
      if (!w) return;
      if (!DICT[w]) { DICT[w] = []; ALL.push(w); }
      DICT[w].push(cat);
    });
  });
  var BY_HEAD = {};
  ALL.forEach(function (w) { var h = w.charAt(0); (BY_HEAD[h] = BY_HEAD[h] || []).push(w); });

  /* ---------- きまり（判定） ---------- */
  var SMALL = { 'ぁ': 'あ', 'ぃ': 'い', 'ぅ': 'う', 'ぇ': 'え', 'ぉ': 'お', 'っ': 'つ', 'ゃ': 'や', 'ゅ': 'ゆ', 'ょ': 'よ', 'ゎ': 'わ', 'ゕ': 'か', 'ゖ': 'け' };
  var SEION = {};
  ('がか ぎき ぐく げけ ごこ ざさ じし ずす ぜせ ぞそ だた ぢち づつ でて どと ばは びひ ぶふ べへ ぼほ ぱは ぴひ ぷふ ぺへ ぽほ ゔう').split(' ')
    .forEach(function (p) { SEION[p.charAt(0)] = p.charAt(1); });
  var DAKU_RE = /[がぎぐげござじずぜぞだぢづでどばびぶべぼぱぴぷぺぽゔ]/;

  /* カタカナ → ひらがな、のばし棒の ゆれを 「ー」に、空白を とる */
  function toHira(s) {
    s = String(s || '').normalize ? String(s || '').normalize('NFKC') : String(s || '');
    return s.replace(/[\s　]/g, '')
      .replace(/[ァ-ヶ]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0x60); })
      .replace(/[〜～~\-－ｰ−‐―]/g, 'ー');
  }
  function isHira(w) { return /^[ぁ-ゖ][ぁ-ゖー]*$/.test(w); }
  function big(c) { return SMALL[c] || c; }
  /* 次の人が はじめる字（「ー」は 前の字、小さい字は 大きく） */
  function tail(w) {
    var s = w.replace(/ー+$/, '');
    return big(s.charAt(s.length - 1));
  }
  function head(w) { return big(w.charAt(0)); }
  /* 前の ことば から はじめて いい字の一覧 */
  function starts(prev, dakuLoose) {
    var t = tail(prev), out = [t];
    if (dakuLoose && SEION[t]) out.push(SEION[t]);
    return out;
  }
  function len(w) { return w.length; }

  /* しばり：test は true / false。cat は リストに ない ことばだと null（わからない） */
  var SHIBARI = {
    free: { label: 'しばり なし', mark: '◯', test: function () { return true; } },
    len2: { label: '2文字だけ', mark: '2', test: function (w) { return len(w) === 2; } },
    len3: { label: '3文字だけ', mark: '3', test: function (w) { return len(w) === 3; } },
    len3p: { label: '3文字いじょう', mark: '3+', test: function (w) { return len(w) >= 3; } },
    len4p: { label: '4文字いじょう', mark: '4+', test: function (w) { return len(w) >= 4; } },
    len5p: { label: '5文字いじょう', mark: '5+', test: function (w) { return len(w) >= 5; } },
    nodaku: { label: 'てんてん・まる（゛゜）なし', mark: '×゛', test: function (w) { return !DAKU_RE.test(w); } },
    daku: { label: 'てんてん・まる（゛゜）が 入る', mark: '゛', test: function (w) { return DAKU_RE.test(w); } }
  };
  function shib(id) {
    if (SHIBARI[id]) return SHIBARI[id];
    var cat = id.slice(4);
    return { label: (CAT_NAME[cat] || cat) + 'の なかま', mark: '類', cat: cat, test: function (w) { return DICT[w] ? DICT[w].indexOf(cat) >= 0 : null; } };
  }
  function kindOf(id) { return id.indexOf('cat:') === 0 ? 'cat' : id.indexOf('len') === 0 ? 'len' : id.indexOf('daku') >= 0 ? 'daku' : id; }
  function fits(w, list) {
    for (var i = 0; i < list.length; i++) if (shib(list[i]).test(w) !== true) return false;
    return true;
  }
  /* リストの中で しばりに あう ことば（はじめの字・まだ出ていない・「ん」で おわらない） */
  function candidates(opts, list, used, pool) {
    var out = [];
    opts.forEach(function (h) {
      (BY_HEAD[h] || []).forEach(function (w) {
        if (used[w] || tail(w) === 'ん') return;
        if (pool && !pool(w)) return;
        if (fits(w, list)) out.push(w);
      });
    });
    return out;
  }
  /* 1つの こたえを しらべる。{ ok, lose, why, unknown } */
  function judge(w, st) {
    if (!w) return { ok: false, soft: 'ことばを 入れてね' };
    if (!isHira(w)) return { ok: false, soft: 'ひらがな（か カタカナ）で 入れてね' };
    if (st.opts.indexOf(head(w)) < 0) return { ok: false, soft: '「' + st.opts.join('」か「') + '」から はじめてね' };
    if (tail(w) === 'ん') return { ok: false, lose: 'n', why: '「ん」で おわった' };
    if (st.used[w]) return { ok: false, lose: 'used', why: '「' + w + '」は もう 出た ことば' };
    for (var i = 0; i < st.shibari.length; i++) {
      var s = shib(st.shibari[i]), r = s.test(w);
      if (r === false) return { ok: false, lose: 'shibari', why: 'しばり「' + s.label + '」に あっていない' };
    }
    if (!DICT[w]) {
      if (st.strict) return { ok: false, lose: 'notinlist', why: '「' + w + '」は リストに ない ことば（きびしいモード）' };
      return { ok: true, unknown: true };
    }
    return { ok: true };
  }

  /* ---------- 設定（はじめの画面で えらぶ） ---------- */
  function opt(k, def, allowed) { var v = HM.store.getExtra('kotoba', k, def); return allowed.indexOf(v) >= 0 ? v : def; }
  function opts() {
    return { diff: opt('diff', 'normal', ['easy', 'normal', 'hard']), rule: opt('rule', 'loose', ['loose', 'strict']), daku: opt('daku', 'loose', ['loose', 'exact']) };
  }

  var G = HM.shell({
    id: 'kotoba', no: '③', title: 'ことばつなぎ', unit: 'ターン',
    catch: 'しばりつき しりとりで CPUと しょうぶ！',
    hero: heroSVG(),
    tutorial: tutorial,
    onStart: start,
    onPaintReady: paintOptions,
    modes: [{ id: 'easy', label: 'かんたん' }, { id: 'normal', label: 'ふつう' }, { id: 'hard', label: 'むずかしい' }], // 記録は むずかしさ別
    mode: function () { return opts().diff; },
    badgeOK: function (id, rec) {
      switch (id) {
        case 'k5': return rec.score >= 5;
        case 'k10': return rec.score >= 10;
        case 'k20': return rec.score >= 20;
        case 'win': return rec.win === true;
        case 'hardwin': return rec.win === true && rec.diff === 'hard';
        case 'long6': return rec.longest >= 6;
        case 'cat5': return rec.cats >= 5;
      }
      return false;
    }
  });
  HM.sound.setBgm({ bpm: 104, vol: 0.02, chords: [[293.66, 369.99, 440.0], [246.94, 293.66, 369.99], [196.0, 246.94, 293.66], [220.0, 277.18, 329.63]], pattern: [0, 2, 1, 2, 0, 2, 1, 2] });

  function heroSVG() {
    var s = '<svg viewBox="0 0 300 150" aria-hidden="true">' +
      '<rect x="0" y="0" width="300" height="150" fill="#e7f3ec"/><circle cx="250" cy="34" r="16" fill="#ffc857"/>' +
      '<rect x="0" y="118" width="300" height="6" fill="#6b4a2b"/>';
    for (var i = 0; i < 15; i++) s += '<rect x="' + (i * 21 + 2) + '" y="124" width="12" height="6" fill="#a0643a"/>';
    var cars = [['りんご', '#fffdf6'], ['ごりら', '#d8efe3'], ['らっぱ', '#fffdf6']];
    s += '<path d="M14 116 V78 h32 v-14 h14 v14 h8 v38z" fill="#2e7d5b" stroke="#23263a" stroke-width="3"/><circle cx="26" cy="116" r="7" fill="#23263a"/><circle cx="56" cy="116" r="7" fill="#23263a"/>' +
      '<rect x="20" y="84" width="16" height="12" fill="#bfe3f5" stroke="#23263a" stroke-width="2"/>';
    cars.forEach(function (c, k) {
      var x = 74 + k * 74;
      s += '<rect x="' + x + '" y="80" width="68" height="34" rx="6" fill="' + c[1] + '" stroke="#23263a" stroke-width="3"/>' +
        '<text x="' + (x + 34) + '" y="104" font-size="17" font-weight="900" text-anchor="middle" fill="#23263a">' + c[0] + '</text>' +
        '<circle cx="' + (x + 14) + '" cy="116" r="6" fill="#23263a"/><circle cx="' + (x + 54) + '" cy="116" r="6" fill="#23263a"/>';
    });
    s += '<circle cx="40" cy="52" r="6" fill="#fff" opacity=".9"/><circle cx="30" cy="38" r="9" fill="#fff" opacity=".8"/>';
    return s + '</svg>';
  }

  function paintOptions() {
    var o = opts();
    var box = $('#kt-opts');
    if (!box) {
      box = document.createElement('div');
      box.className = 'kt-opts'; box.id = 'kt-opts';
      var ra = $('.ready-actions');
      ra.parentNode.insertBefore(box, ra.nextSibling); // 「あそぶ」は 上に のこす
      box.addEventListener('click', function (e) {
        var b = e.target.closest('[data-k]');
        if (!b) return;
        HM.sound.play('tap');
        HM.store.setExtra('kotoba', b.getAttribute('data-k'), b.getAttribute('data-v'));
        G.paintReady(); // ベスト・前回も えらんだ むずかしさの ものに
      });
    }
    function seg(k, title, items, note) {
      return '<div class="seg-row"><span class="seg-title">' + title + '</span><div class="seg" role="group" aria-label="' + title + '">' +
        items.map(function (it) {
          var on = o[k] === it[0];
          return '<button class="seg-btn' + (on ? ' on' : '') + '" data-k="' + k + '" data-v="' + it[0] + '" aria-pressed="' + on + '">' + (on ? '✓ ' : '') + it[1] + '</button>';
        }).join('') + '</div>' + (note ? '<small class="seg-note">' + note + '</small>' : '') + '</div>';
    }
    var d = C.DIFFS[o.diff];
    box.innerHTML =
      seg('diff', 'むずかしさ', [['easy', 'かんたん'], ['normal', 'ふつう'], ['hard', 'むずかしい']],
        '1ターン ' + d.time + 'びょう・しばり ' + d.n + 'つ' + (o.diff === 'easy' ? '（かるめ）' : '')) +
      seg('rule', 'リストに ない ことば', [['loose', 'ゆるい'], ['strict', 'きびしい']],
        o.rule === 'loose' ? '「しんぎちゅう…」→ つかうか えらべる' : 'リストに ない ことばは まけ') +
      seg('daku', 'てんてん・まる（゛゜）で おわったら', [['loose', 'ゆるい'], ['exact', 'きっちり']],
        o.daku === 'loose' ? '「ご」→「ご」でも「こ」でも OK' : '「ご」→「ご」だけ');
  }

  /* ---------- プレイ ---------- */
  var S = null, timer = null, lastT = 0, cpuT = null;

  function shuffled(a, rnd) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rnd() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }

  function start() {
    var o = opts();
    stopAll();
    var seed = (Date.now() ^ Math.floor(Math.random() * 1e9)) >>> 0;
    S = {
      o: o, d: C.DIFFS[o.diff], strict: o.rule === 'strict', dakuLoose: o.daku === 'loose',
      rnd: HM.rng(seed), seed: seed, chain: [], used: {}, turns: 0, over: false, phase: 'cpu',
      t: 0, opts: [], shibari: [], catsUsed: {}, forced: null, cpuAll: false
    };
    S.d = C.DIFFS[o.diff];
    $('#end').hidden = true; $('#judge').hidden = true;
    $('#rail').innerHTML = '<div class="car engine" aria-hidden="true">' + engineSVG() + '</div>';
    $('#turns').textContent = '0';
    $('#word').value = '';
    msg('');
    G.show('scr-play');
    HM.sound.bgmStart();
    // CPU の さいしょの ことば（しばり なし・つづけやすい字で おわる）
    var first = ALL.filter(function (w) { return tail(w) !== 'ん' && (BY_HEAD[tail(w)] || []).length >= 25 && w.length >= 3 && w.length <= 5; });
    cpuSay(first[Math.floor(S.rnd() * first.length)], []);
    playerTurn();
  }
  function stopAll() {
    if (timer) cancelAnimationFrame(timer);
    timer = null;
    clearTimeout(cpuT);
  }

  /* CPU が 知っている ことば（プレイごとに きまる） */
  function cpuKnows(w) { return S.cpuAll || (S.turns <= C.CPU_SAFE && !S.noSafe) || (HM.hash(w + S.seed) % 1000) / 1000 < S.d.know; }

  /* しばりを えらぶ（プレイヤー用は リストに need こ いじょう こたえが あるものだけ） */
  function pickShibari(o2, forPlayer) {
    var pool = C.POOL[S.o.diff];
    for (var tries = 0; tries < 40; tries++) {
      var list = [];
      var sh = shuffled(pool, S.rnd);
      for (var i = 0; i < sh.length && list.length < S.d.n; i++) {
        var id = sh[i];
        if (id === 'free' && S.d.n > 1) continue;
        if (list.some(function (x) { return kindOf(x) === kindOf(id); })) continue;
        list.push(id);
      }
      if (candidates(o2, list, S.used).length >= (forPlayer ? S.d.need : S.d.cpuNeed)) return list;
    }
    return ['free'];
  }

  function playerTurn() {
    if (S.over) return;
    var prev = S.chain[S.chain.length - 1].w;
    S.phase = 'you';
    S.opts = starts(prev, S.dakuLoose);
    S.shibari = S.forced || pickShibari(S.opts, true);
    S.forced = null;
    S.t = 0;
    paintAsk('you');
    $('#word').disabled = false; $('#send').disabled = false;
    $('#word').value = '';
    if (!S.noFocus) try { $('#word').focus({ preventScroll: true }); } catch (e) { /* noop */ }
    lastT = performance.now();
    timer = requestAnimationFrame(loop);
  }
  function loop(now) {
    if (!S || S.over || S.phase !== 'you') return;
    if (!S.paused) tick(Math.min(0.1, (now - lastT) / 1000));
    lastT = now;
    if (!S.over && S.phase === 'you') timer = requestAnimationFrame(loop);
  }
  function tick(dt) {
    S.t += dt;
    var left = Math.max(0, S.d.time - S.t);
    $('#sec').textContent = Math.ceil(left);
    $('#tfill').style.transform = 'scaleX(' + (left / S.d.time) + ')';
    $('#tbar').classList.toggle('low', left <= C.LOW);
    if (left <= 0) lose('time', S.d.time + 'びょうで こたえられなかった');
  }

  function paintAsk(who) {
    $('#who').textContent = who === 'you' ? 'あなたの ばん' : 'CPU の ばん';
    $('#ask').setAttribute('data-who', who);
    $('#next-ch').textContent = S.opts.join('・');
    $('#next-txt').textContent = 'から はじまる ことば';
    $('#shibari').innerHTML = S.shibari.map(function (id) {
      var s = shib(id);
      return '<span class="chip' + (id === 'free' ? ' free' : '') + '" data-id="' + id + '"><i>' + HM.esc(s.mark) + '</i>' + HM.esc(s.label) + '</span>';
    }).join('');
    $('#sec').textContent = S.d.time;
    $('#tfill').style.transform = 'scaleX(1)';
    $('#tbar').classList.remove('low');
  }

  function msg(t, cls) { var m = $('#msg'); m.textContent = t; m.className = 'msg' + (cls ? ' ' + cls : ''); }

  function engineSVG() {
    return '<svg viewBox="0 0 70 54" aria-hidden="true"><path d="M4 46 V20 h34 v-12 h12 v12 h6 v26z" fill="#2e7d5b" stroke="#23263a" stroke-width="3"/>' +
      '<rect x="10" y="25" width="14" height="10" fill="#bfe3f5" stroke="#23263a" stroke-width="2"/><path d="M56 30 l10 16 h-10z" fill="#f2b632" stroke="#23263a" stroke-width="2"/>' +
      '<circle cx="16" cy="48" r="5" fill="#23263a"/><circle cx="44" cy="48" r="5" fill="#23263a"/></svg>';
  }
  function carHTML(c, i) {
    return '<div class="car ' + c.by + (c.unknown ? ' unk' : '') + '" data-i="' + i + '"><small>' + (c.by === 'you' ? 'あなた' : 'CPU') + '</small>' +
      '<b>' + HM.esc(c.w) + '</b>' + (c.unknown ? '<em>リストに なし</em>' : '') + '<span class="wh l"></span><span class="wh r"></span></div>';
  }
  function addCar(c) {
    S.chain.push(c);
    S.used[c.w] = true;
    var rail = $('#rail');
    rail.insertAdjacentHTML('beforeend', carHTML(c, S.chain.length - 1));
    var wrap = $('#rail-wrap');
    wrap.scrollLeft = wrap.scrollWidth;
  }

  function cpuSay(w, sh) {
    addCar({ w: w, by: 'cpu', sh: sh });
    HM.sound.play('choo');
  }

  function submit() {
    if (!S || S.over || S.phase !== 'you' || S.paused) return;
    var w = toHira($('#word').value);
    var r = judge(w, S);
    if (r.soft) {
      msg(r.soft, 'warn');
      HM.sound.play('undo');
      var a = $('#answer'); a.classList.remove('shake'); void a.offsetWidth; a.classList.add('shake');
      return;
    }
    if (r.lose) { lose(r.lose, r.why, w); return; }
    if (r.unknown) { askJudge(w); return; }
    accept(w, false);
  }

  /* ゆるいモード：リストに ない ことば → しんぎちゅう… → つかうか えらぶ */
  function askJudge(w) {
    S.paused = true;
    $('#word').blur();
    var cats = S.shibari.filter(function (id) { return id.indexOf('cat:') === 0; }).map(function (id) { return shib(id).label; });
    $('#judge-title').textContent = 'しんぎちゅう…';
    $('#judge-text').innerHTML = '「<b>' + HM.esc(w) + '</b>」は リストに ない ことばです。' +
      (cats.length ? '<br>しばり「' + HM.esc(cats.join('・')) + '」に あっていますか？' : '') +
      '<br><small>あっている ことばなら「つかう」。じかんは とまっています。</small>';
    $('#judge').hidden = false;
    $('#judge').setAttribute('data-word', w);
    HM.sound.play('think');
  }
  $('#judge-ok').addEventListener('click', function () {
    var w = $('#judge').getAttribute('data-word');
    $('#judge').hidden = true;
    S.paused = false; lastT = performance.now();
    accept(w, true);
  });
  $('#judge-no').addEventListener('click', function () {
    $('#judge').hidden = true;
    S.paused = false; lastT = performance.now();
    msg('ほかの ことばを 入れてね');
    try { $('#word').focus({ preventScroll: true }); } catch (e) { /* noop */ }
  });

  function accept(w, unknown) {
    S.phase = 'cpu';
    if (timer) cancelAnimationFrame(timer);
    S.turns++;
    (DICT[w] || []).forEach(function (c) { S.catsUsed[c] = true; });
    addCar({ w: w, by: 'you', sh: S.shibari.slice(), unknown: unknown });
    $('#turns').textContent = S.turns;
    $('#word').value = '';
    msg('せいかい！「' + w + '」', 'ok');
    HM.sound.play('chime', S.turns);
    HM.vibrate(15);
    cpuTurn();
  }

  /* CPU の ばん：しばりに あう ことばを かえす。むずかしいでは つづけにくい字で おわる ことばを えらぶ */
  function cpuChoose(o2, sh, used) {
    var list = candidates(o2, sh, used, cpuKnows);
    if (!list.length) return null;
    var score = function (w) { return candidates(starts(w, S.dakuLoose), [], used).length; };
    var fair = list.filter(function (w) { return score(w) >= 3; }); // あいてが ぜったい こたえられない 字では おわらない
    if (fair.length) list = fair;
    if (S.o.diff === 'hard') {
      list.sort(function (a, b) { return score(a) - score(b) || (a < b ? -1 : 1); });
      return list[Math.floor(S.rnd() * Math.min(3, list.length))];
    }
    if (S.o.diff === 'easy') {
      var nice = list.filter(function (w) { return score(w) >= 20; });
      if (nice.length) list = nice;
    }
    return list[Math.floor(S.rnd() * list.length)];
  }
  function cpuTurn() {
    var prev = S.chain[S.chain.length - 1].w;
    S.opts = starts(prev, S.dakuLoose);
    S.shibari = S.cpuForced || pickShibari(S.opts, false);
    S.cpuForced = null;
    $('#word').disabled = true; $('#send').disabled = true;
    paintAsk('cpu');
    $('#who').textContent = 'CPU が かんがえちゅう…';
    var w = cpuChoose(S.opts, S.shibari, S.used);
    cpuT = setTimeout(function () {
      if (!S || S.over) return;
      if (!w) { win(); return; }
      cpuSay(w, S.shibari.slice());
      msg('CPU：「' + w + '」');
      playerTurn();
    }, S.fast ? 30 : C.CPU_THINK);
  }

  function longest() {
    var b = '';
    S.chain.forEach(function (c) { if (c.by === 'you' && c.w.length > b.length) b = c.w; });
    return b;
  }

  function endPanel(kind, title, why, hint) {
    S.over = true; S.phase = 'end';
    stopAll();
    HM.sound.bgmStop();
    $('#word').disabled = true; $('#send').disabled = true;
    $('#word').blur();
    $('#end').hidden = false;
    $('#end').setAttribute('data-kind', kind);
    $('#end-mark').innerHTML = kind === 'win' ? '<span>かち！</span>' : '<span>まけ</span>';
    $('#end-title').textContent = title;
    $('#end-why').textContent = why;
    $('#end-hint').innerHTML = hint || '';
  }
  function lose(code, why, w) {
    if (S.over) return;
    S.lose = code;
    var ex = candidates(S.opts, S.shibari, S.used).slice(0, 40);
    var hint = ex.length ? 'たとえば「<b>' + HM.esc(ex[Math.floor(S.rnd() * ex.length)]) + '</b>」なら OK だったよ' : '';
    endPanel('lose', code === 'time' ? 'じかん ぎれ…' : 'ざんねん…', why + (w && code !== 'used' && code !== 'time' ? '（' + w + '）' : ''), hint);
    HM.sound.play('lose');
    HM.vibrate([30, 40, 30]);
  }
  function win() {
    S.win = true;
    var sh = S.shibari.map(function (id) { return shib(id).label; }).join('・');
    endPanel('win', 'CPU が ことばに つまった！', '「' + S.opts.join('・') + '」から' + (sh && S.shibari[0] !== 'free' ? '（しばり「' + sh + '」）' : '') + ' ことばが 出てこなかった。あなたの かち！', '');
    HM.sound.play('win');
    HM.vibrate([20, 30, 20, 30, 60]);
  }

  $('#answer').addEventListener('submit', function (e) { e.preventDefault(); submit(); });
  $('#word').addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && (e.isComposing || e.keyCode === 229)) e.stopPropagation(); // 変換の 決定では 送らない
  });
  $('#quit').addEventListener('click', function () {
    stopAll();
    // おわった あとに「やめる」：記録・スタンプは のこす（けっかは 見せない）
    if (S && S.phase === 'end' && !S.recorded) finish(true);
    if (S) S.over = true;
    HM.sound.bgmStop();
    G.paintReady(); G.show('scr-ready');
  });
  $('#to-result').addEventListener('click', finish);

  /* ---------- 結果 ---------- */
  function finish(silent) {
    if (!S || S.recorded) return;
    S.recorded = true;
    var lw = longest();
    var rec = { score: S.turns, diff: S.o.diff, win: !!S.win, longest: lw.length, cats: Object.keys(S.catsUsed).length, rule: S.o.rule };
    var chainH = '<div class="panel chain-panel"><h3>つないだ ことば（' + S.chain.length + 'こ）</h3><ol class="chain" id="chain">' +
      S.chain.map(function (c, i) {
        return '<li class="car ' + c.by + (c.unknown ? ' unk' : '') + '"><small>' + (c.by === 'you' ? 'あなた' : 'CPU') + '</small><b>' + HM.esc(c.w) + '</b>' +
          (c.sh && c.sh.length && c.sh[0] !== 'free' ? '<em>' + HM.esc(c.sh.map(function (id) { return shib(id).label; }).join('・')) + '</em>' : '') + '</li>';
      }).join('') + '</ol>' +
      '<p class="chain-end">' + (S.win ? '🏁 CPU が つまって あなたの かち！' : '✖ ' + HM.esc($('#end-why').textContent)) + '</p></div>';
    var train = new Array(Math.min(S.turns, 12) + 1).join('🚃');
    G.finish({
      rec: rec, mode: S.o.diff, silent: silent === true,
      subHTML: '<div class="sub-m">' + C.DIFFS[S.o.diff].label + '・' + (S.strict ? 'きびしい' : 'ゆるい') + (S.win ? '・<b>CPUに かち！</b>' : '') + '</div>',
      extraHTML: chainH,
      stats: [['<span class="lw">' + (lw ? HM.esc(lw) : '—') + '</span>', 'ながい ことば', 'res-long'], [rec.cats + '<small>しゅ</small>', 'なかまの しゅるい', 'res-cats'], [(S.win ? 'かち' : 'まけ'), 'しょうぶ', 'res-win']],
      shareLines: ['🚂' + train + ' ' + S.turns + 'ターン つないだ（' + C.DIFFS[S.o.diff].label + '）', lw ? '📏 いちばん ながい ことば「' + lw + '」（' + lw.length + '文字）' : '', S.win ? '🏆 CPU を ことばに つまらせた！' : ''].filter(Boolean)
    });
  }

  /* ---------- お手本 ---------- */
  function tutorial(G2, stage) {
    stage.innerHTML = '<div class="tut-kt">' +
      '<div class="tk-rail"><div class="car cpu"><small>CPU</small><b>りんご</b></div><div class="car you" id="tk-car" hidden><small>あなた</small><b>ごりら</b></div></div>' +
      '<div class="tk-ask"><span class="next-ch">ご・こ</span> から はじまる<div class="shibari"><span class="chip"><i>類</i>どうぶつの なかま</span></div></div>' +
      '<div class="answer"><input id="tk-in" readonly tabindex="-1" value=""><button class="btn primary" id="tk-send" tabindex="-1">けってい</button></div>' +
      '<p class="tk-note" id="tk-note"></p></div>';
    var hand = G2.tutHand();
    var inp = $('#tk-in');
    G2.tutCap('CPU の ことばの <em>さいごの 字</em>から はじめる');
    G2.tutAt(1300, function () { G2.tutCap('<em>しばり</em>（ここでは どうぶつ）に あう ことばを 入れる'); G2.handTo(hand, inp); });
    G2.tutAt(2200, function () { G2.tap(hand); inp.value = 'ご'; });
    G2.tutAt(2500, function () { inp.value = 'ごり'; });
    G2.tutAt(2800, function () { inp.value = 'ごりら'; });
    G2.tutAt(3300, function () { G2.handTo(hand, $('#tk-send')); });
    G2.tutAt(4000, function () { G2.tap(hand); HM.sound.play('chime', 1); inp.value = ''; $('#tk-car').hidden = false; $('#tk-note').textContent = 'せいかい！ 電車が 1りょう のびた'; });
    G2.tutAt(5200, function () { G2.tutCap('「<em>ん</em>」で おわる・もう出た ことば・しばり ちがい・<em>じかん ぎれ</em>は まけ'); });
    G2.tutAt(7600, function () {
      G2.tutCap('小さい字は 大きく（しゃ→や）、「ー」は 前の字。CPU が つまったら <em>あなたの かち</em>！');
      G2.tutDone();
    });
  }

  /* ---------- テスト用の窓口（遊びには つかわない） ---------- */
  window.__kotoba = {
    C: C, DICT: DICT, ALL: ALL, CATS: CAT_NAME,
    toHira: toHira, isHira: isHira, tail: tail, head: head, starts: starts, fits: fits, judge: judge,
    shibariLabel: function (id) { return shib(id).label; },
    candidates: function (o2, list, used) { return candidates(o2, list, used || {}); },
    state: function () {
      if (!S) return null;
      return { phase: S.phase, turns: S.turns, opts: S.opts.slice(), shibari: S.shibari.slice(), chain: S.chain.map(function (c) { return c.w; }), over: S.over, win: !!S.win, lose: S.lose || null, t: S.t, time: S.d.time, paused: !!S.paused, diff: S.o.diff, strict: S.strict };
    },
    say: function (w) { $('#word').value = w; submit(); },
    answer: function () { var c = candidates(S.opts, S.shibari, S.used); return c[0] || null; },
    setTime: function (t) { if (S) S.t = t; },
    force: function (list) { if (S) S.forced = list; },          // つぎの プレイヤーの しばり
    forceNow: function (list) { if (S) { S.shibari = list; paintAsk('you'); } },
    cpuForce: function (list) { if (S) S.cpuForced = list; },     // つぎの CPU の しばり
    cpuAll: function (on) { if (S) S.cpuAll = on !== false; },
    fast: function (on) { if (S) S.fast = on !== false; },
    noFocus: function (on) { if (S) S.noFocus = on !== false; },
    setPrev: function (w) { if (S) { S.chain[S.chain.length - 1].w = w; S.used[w] = true; S.opts = starts(w, S.dakuLoose); paintAsk('you'); } },
    cpuChoose: function (o2, sh, used, diff) { var keep = S.o.diff; if (diff) S.o.diff = diff; var r = cpuChoose(o2, sh, used || {}); S.o.diff = keep; return r; },
    stuckCPU: function () { if (S) S.cpuForced = ['len5p', 'cat:iro']; S.cpuAll = false; S.noSafe = true; S.d = Object.assign({}, S.d, { know: 0 }); }
  };

  G.firstTutorial();
})();

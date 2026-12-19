/* 縛りしりとり（ことばつなぎ）：毎ターン「縛り」がつく、CPU との しりとり */
(function () {
  'use strict';
  var HM = window.HM, $ = HM.$;

  /* ---------- 仮決めの数字（ここだけ変えれば 調整できる） ---------- */
  var C = {
    DIFFS: {
      easy: { label: '初級', time: 20, n: 1, know: 0.45, need: 6, cpuNeed: 1, safe: 3 },   // know: CPU が 知っている ことばの わりあい
      normal: { label: '中級', time: 15, n: 1, know: 0.75, need: 4, cpuNeed: 2, safe: 3 }, // need: しばりに あう ことばが リストに この数 ないと 出さない
      hard: { label: '上級', time: 8, n: 2, know: 0.97, need: 2, cpuNeed: 4, safe: 1 }     // cpuNeed: CPU の しばりも リストに この数は こたえが あるものに。safe: CPU が つまらない 最初の ターン数
    },
    POOL: {
      easy: ['free', 'free', 'free', 'len3p', 'nodaku', 'cat:tabemono', 'cat:doubutsu', 'cat:dougu', 'cat:kurashi'],
      normal: ['len2', 'len3', 'len4p', 'nodaku', 'daku', 'cat:tabemono', 'cat:doubutsu', 'cat:shokubutsu', 'cat:shizen', 'cat:dougu',
        'cat:basho', 'cat:shigoto', 'cat:asobi', 'cat:fuku', 'cat:kurashi', 'cat:hito', 'cat:gyouji', 'cat:shakai', 'cat:kyouyou'],
      hard: ['len3', 'len4p', 'len5p', 'len5p', 'nodaku', 'daku', 'cat:tabemono', 'cat:doubutsu', 'cat:shokubutsu', 'cat:shizen', 'cat:dougu',
        'cat:basho', 'cat:shigoto', 'cat:kurashi', 'cat:shakai', 'cat:kyouyou', 'cat:shakai', 'cat:kyouyou']
    },
    CPU_THINK: 900,    // CPU が かんがえる ミリ秒
    CPU_SAFE: 3,       // さいしょの 3ターンは CPU は つまらない（すぐ おわらないように。上級は DIFFS.safe）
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
  var HY = window.KT_HYOUKI || {};
  /* 表記（漢字・カタカナ）。リストに ない語は 入力どおり */
  function disp(w) { return HY[w] || w; }
  function dispHTML(w) { var h = disp(w); return h === w ? '<b>' + HM.esc(w) + '</b>' : '<b>' + HM.esc(h) + '</b><span class="yomi">' + HM.esc(w) + '</span>'; }
  function dispText(w) { var h = disp(w); return h === w ? w : h + '（' + w + '）'; }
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
    free: { label: '縛りなし', mark: '◯', test: function () { return true; } },
    len2: { label: '読み2文字', mark: '2', test: function (w) { return len(w) === 2; } },
    len3: { label: '読み3文字', mark: '3', test: function (w) { return len(w) === 3; } },
    len3p: { label: '読み3文字以上', mark: '3+', test: function (w) { return len(w) >= 3; } },
    len4p: { label: '読み4文字以上', mark: '4+', test: function (w) { return len(w) >= 4; } },
    len5p: { label: '読み5文字以上', mark: '5+', test: function (w) { return len(w) >= 5; } },
    nodaku: { label: '濁点・半濁点なし', mark: '×゛', test: function (w) { return !DAKU_RE.test(w); } },
    daku: { label: '濁点・半濁点を含む', mark: '゛', test: function (w) { return DAKU_RE.test(w); } }
  };
  function shib(id) {
    if (SHIBARI[id]) return SHIBARI[id];
    var cat = id.slice(4);
    return { label: (CAT_NAME[cat] || cat) + 'の言葉', mark: '類', cat: cat, test: function (w) { return DICT[w] ? DICT[w].indexOf(cat) >= 0 : null; } };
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
    if (!w) return { ok: false, soft: '言葉を入力してください' };
    if (!isHira(w)) return { ok: false, soft: '読みを ひらがな か カタカナ で入力' };
    if (st.opts.indexOf(head(w)) < 0) return { ok: false, soft: '「' + st.opts.join('」か「') + '」で始まる言葉を' };
    if (tail(w) === 'ん') return { ok: false, lose: 'n', why: '「ん」で終わった' };
    if (st.used[w]) return { ok: false, lose: 'used', why: '「' + dispText(w) + '」は既出' };
    for (var i = 0; i < st.shibari.length; i++) {
      var s = shib(st.shibari[i]), r = s.test(w);
      if (r === false) return { ok: false, lose: 'shibari', why: '縛り「' + s.label + '」に合っていない' };
    }
    if (!DICT[w]) {
      if (st.strict) return { ok: false, lose: 'notinlist', why: '「' + w + '」は辞書にない（厳格ルール）' };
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
    id: 'kotoba', tag: 'SHIRITORI WITH RULES', title: '縛りしりとり', unit: 'ターン',
    catch: '毎ターン変わる縛りの中で、語彙と瞬発力を競う',
    kyuTut: '縛りを守って、最後の字からつなぎましょう',
    kyuResult: function (r) { return r.rec.win ? 'お見事な勝ちでした。語彙が光っていましたね' : 'いい勝負でした。次の一語が楽しみです'; },
    kyuBest: '自己ベスト更新。お見事です',
    recordsExtra: recordsExtra,
    hero: heroSVG(),
    tutorial: tutorial,
    onStart: start,
    daily: { key: 'kotoba-tsunagi.daily', seed: 'kotoba-tsunagi', desc: '中級・1日1回' },
    onPaintReady: paintOptions,
    modes: [{ id: 'easy', label: '初級' }, { id: 'normal', label: '中級' }, { id: 'hard', label: '上級' }], // 記録は むずかしさ別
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
        case 'hard10': return rec.diff === 'hard' && rec.score >= 10;
        case 'adult5': return rec.adult >= 5;
        case 'strictwin': return rec.win === true && rec.rule === 'strict' && rec.diff !== 'easy';
        case 'plays10': return HM.store.totalPlays('kotoba') >= 10;
      }
      return false;
    }
  });
  HM.sound.setBgm({ bpm: 96, vol: 0.018, chords: [[220.0, 261.63, 329.63], [196.0, 246.94, 293.66], [174.61, 220.0, 261.63], [207.65, 246.94, 329.63]], pattern: [0, 2, 1, 2, 0, 2, 1, 2] });

  function recordsExtra() {
    var st = function (k) { return HM.store.stat('kotoba', k); };
    var row = function (a, b, u) { return '<tr><th>' + a + '</th><td>' + b + (u ? '<small>' + u + '</small>' : '') + '</td></tr>'; };
    var rate = function (d) { var p = HM.store.modeStats('kotoba', d).plays, w = st('win_' + d); return p ? Math.round(w / p * 100) + '<small>%（' + w + '勝/' + p + '戦）</small>' : '—'; };
    var lw = HM.store.getExtra('kotoba', 'longestWord', '');
    return '<div class="panel" id="kt-stats"><h3>通算の統計</h3><table class="stat-table">' +
      row('通算プレイ', HM.store.totalPlays('kotoba'), '回') +
      row('通算でつないだ言葉', st('turns').toLocaleString('ja-JP'), '語') +
      row('勝率（初級）', rate('easy'), '') + row('勝率（中級）', rate('normal'), '') + row('勝率（上級）', rate('hard'), '') +
      row('使った大人の言葉（社会・教養）', st('adult'), '語') +
      row('最長の言葉', lw ? HM.esc(dispText(lw)) : '—', '') +
      '</table></div>';
  }

  function heroSVG() {
    var words = [['林檎', 'りんご'], ['胡麻', 'ごま'], ['真心', 'まごころ'], ['老舗', 'しにせ']];
    var s = '<svg viewBox="0 0 300 150" aria-hidden="true"><rect width="300" height="150" fill="#0f1420"/>';
    for (var k = 0; k < 12; k++) s += '<line x1="0" y1="' + (12 + k * 12) + '" x2="300" y2="' + (12 + k * 12) + '" stroke="#18202e" stroke-width="1"/>';
    words.forEach(function (w, i) {
      var x = 14 + i * 72, y = 28 + (i % 2) * 40;
      s += '<rect x="' + x + '" y="' + y + '" width="62" height="56" rx="6" fill="' + (i % 2 ? '#1c2a3d' : '#e9edf3') + '"/>' +
        '<text x="' + (x + 31) + '" y="' + (y + 30) + '" font-size="20" font-weight="700" text-anchor="middle" fill="' + (i % 2 ? '#e9edf3' : '#0f1420') + '" font-family="serif">' + w[0] + '</text>' +
        '<text x="' + (x + 31) + '" y="' + (y + 47) + '" font-size="10" text-anchor="middle" fill="' + (i % 2 ? '#7cc6ff' : '#4a5a70') + '" font-family="sans-serif">' + w[1] + '</text>';
      if (i < 3) s += '<path d="M' + (x + 62) + ' ' + (y + 28) + ' L' + (x + 72) + ' ' + (y + 28 + (i % 2 ? -40 : 40) * 0.5) + '" stroke="#7cc6ff" stroke-width="2" fill="none"/>';
    });
    s += '<rect x="14" y="116" width="120" height="22" rx="4" fill="none" stroke="#7cc6ff"/><text x="22" y="132" font-size="12" fill="#7cc6ff" font-family="sans-serif" font-weight="700">縛り：読み4文字以上</text>';
    return s + '</svg>';
  }

  function paintOptions() {
    var o = opts();
    var box = $('#kt-opts');
    if (!box) {
      box = document.createElement('div');
      box.className = 'kt-opts'; box.id = 'kt-opts';
      var ra = $('.ready-actions');
      ra.parentNode.insertBefore(box, ra.nextSibling); // 「プレイ」は 上に のこす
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
          return '<button class="seg-btn' + (on ? ' on' : '') + '" data-k="' + k + '" data-v="' + it[0] + '" aria-pressed="' + on + '">' + it[1] + '</button>';
        }).join('') + '</div>' + (note ? '<small class="seg-note">' + note + '</small>' : '') + '</div>';
    }
    var d = C.DIFFS[o.diff];
    box.innerHTML =
      seg('diff', '難易度', [['easy', '初級'], ['normal', '中級'], ['hard', '上級']],
        '1ターン ' + d.time + '秒・縛り ' + d.n + '個' + (o.diff === 'hard' ? '・CPU は続けにくい字で返す' : o.diff === 'easy' ? '・軽め' : '')) +
      seg('rule', '辞書にない言葉', [['loose', '審議'], ['strict', '厳格']],
        o.rule === 'loose' ? '「審議中」→ 使うかを自分で判断' : '辞書（' + ALL.length.toLocaleString('ja-JP') + '語）にない言葉は負け') +
      seg('daku', '濁点・半濁点で終わったら', [['loose', '寛容'], ['exact', '厳密']],
        o.daku === 'loose' ? '「ご」→「ご」「こ」どちらでも可' : '「ご」→「ご」のみ');
  }

  /* ---------- プレイ ---------- */
  var S = null, timer = null, lastT = 0, cpuT = null;

  function shuffled(a, rnd) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rnd() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }

  function start() {
    // 今日の1回は 中級・審議・濁点ゆるめ（みんな同じ条件）で、乱数（CPU の言葉・縛り）が 日本時間の日付で 決まる
    var o = G.daily ? { diff: 'normal', rule: 'loose', daku: 'loose' } : opts();
    stopAll();
    var seed = G.daily ? G.dailySeed(G.daily.date) : (Date.now() ^ Math.floor(Math.random() * 1e9)) >>> 0;
    S = {
      o: o, d: C.DIFFS[o.diff], strict: o.rule === 'strict', dakuLoose: o.daku === 'loose',
      rnd: HM.rng(seed), seed: seed, chain: [], used: {}, turns: 0, over: false, phase: 'cpu',
      t: 0, opts: [], shibari: [], catsUsed: {}, forced: null, cpuAll: false, streak: 0, praisedAt: 0
    };
    paintStreak(false);
    S.d = C.DIFFS[o.diff];
    $('#end').hidden = true; $('#judge').hidden = true;
    $('#rail').innerHTML = '<div class="car engine" aria-hidden="true">START</div>';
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
  function cpuKnows(w) { return S.cpuAll || (S.turns <= S.d.safe && !S.noSafe) || (HM.hash(w + S.seed) % 1000) / 1000 < S.d.know; }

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
    if (left <= 0) lose('time', S.d.time + '秒以内に答えられなかった');
  }

  function paintAsk(who) {
    $('#who').textContent = who === 'you' ? 'あなたの番' : 'CPU の番';
    $('#ask').setAttribute('data-who', who);
    $('#next-ch').textContent = S.opts.join('・');
    $('#next-txt').textContent = 'で始まる言葉';
    $('#shibari').innerHTML = S.shibari.map(function (id) {
      var s = shib(id);
      return '<span class="chip' + (id === 'free' ? ' free' : '') + '" data-id="' + id + '"><i>' + HM.esc(s.mark) + '</i>' + HM.esc(s.label) + '</span>';
    }).join('');
    $('#sec').textContent = S.d.time;
    $('#tfill').style.transform = 'scaleX(1)';
    $('#tbar').classList.remove('low');
  }

  function msg(t, cls) { var m = $('#msg'); m.textContent = t; m.className = 'msg' + (cls ? ' ' + cls : ''); }

  function carHTML(c, i) {
    return '<div class="car ' + c.by + (c.unknown ? ' unk' : '') + '" data-i="' + i + '"><small>' + (c.by === 'you' ? 'あなた' : 'CPU') + '</small>' +
      dispHTML(c.w) + (c.unknown ? '<em>辞書になし</em>' : '') + '</div>';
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
      feelMiss();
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
    $('#judge-title').textContent = '審議中';
    $('#judge-text').innerHTML = '「<b>' + HM.esc(w) + '</b>」は辞書にない言葉です。' +
      (cats.length ? '<br>縛り「' + HM.esc(cats.join('・')) + '」に合っていますか？' : '') +
      '<br><small>実在し、縛りに合う言葉なら「使う」。時間は止まっています。</small>';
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
    msg('別の言葉を入力');
    try { $('#word').focus({ preventScroll: true }); } catch (e) { /* noop */ }
  });

  /* ---------- 手ざわり：れんぞく（ミスなしで つないだ数）と キュッポの ほめ言葉。表示と音だけ（点・記録・ルールは そのまま） ----------
   * れんぞく：決定して 成立した数。「！」の 注意（はじめの字が ちがう など）が 出たら 0 に もどる。2から 表示、3・5・10（そのあと 10ごと）で 小さな お祝い。
   * いい言葉：読みが 5文字以上 か、めずらしい音（ぬ・ぴ・ぷ・ぺ・ぽ・ゔ）を ふくむ。乱数は 使わない（今日の1回の 並びを 変えない） */
  var FEEL = { MILES: [3, 5, 10], RARE: 'ぬぴぷぺぽゔ', LONG: 5 };
  function kyuSay(t) {
    try {
      var k = window.KyuppoBrand; if (!(k && k.say && t)) return;
      // 上に出る一言は 上の「残り N 秒」「N ターン」の すぐ下から（キットの 56px のままだと「ターン」に かかる）
      var hud = document.querySelector('#scr-play .hud');
      if (hud && hud.getClientRects().length) document.documentElement.style.setProperty('--kt-say-top', Math.round(hud.getBoundingClientRect().bottom + 6) + 'px');
      k.say(t, { pos: 'top', ms: 1900 });
    } catch (e) { /* noop */ }
  }
  function isMile(n) { return FEEL.MILES.indexOf(n) >= 0 || (n > 10 && n % 10 === 0); }
  function goodWord(w) {
    var rare = null;
    for (var i = 0; i < w.length; i++) if (FEEL.RARE.indexOf(w.charAt(i)) >= 0) { rare = w.charAt(i); break; }
    if (len(w) >= FEEL.LONG) return { kind: 'long' };
    if (rare) return { kind: 'rare', ch: rare };
    return null;
  }
  var PRAISE = {
    long: ['長い言葉、お見事です', '5文字以上とは、さすがです', '語彙の厚みを感じます'],
    rare: function (ch) { return ['「' + ch + '」を使うとは、渋いですね', 'めずらしい音、いい選択です']; },
    mile: { 3: '3連続、いい流れです', 5: '5連続。冴えていますね', 10: '10連続、見事な腕前です' }
  };
  function paintStreak(mile) {
    var el = $('#kt-streak');
    if (!S || S.streak < 2) { el.hidden = true; el.className = 'kt-streak'; return; }
    el.hidden = false;
    el.innerHTML = '<b>' + S.streak + '</b>連続';
    el.className = 'kt-streak';
    if (mile) { void el.offsetWidth; el.className = 'kt-streak mile' + (S.streak >= 10 ? ' gold' : ''); }
  }
  function feelAccept(w) {
    S.streak = (S.streak || 0) + 1;
    var mile = isMile(S.streak), g = goodWord(w), car = $('#rail').lastElementChild;
    paintStreak(mile);
    if (g && car) car.classList.add('good');
    if (mile) {
      HM.sound.play('streak', S.streak);
      kyuSay(PRAISE.mile[S.streak] || S.streak + '連続。すばらしい集中です');
      S.praisedAt = S.turns;
    } else if (g && !(S.praisedAt && S.turns - S.praisedAt < 2)) {
      var lines = g.kind === 'long' ? PRAISE.long : PRAISE.rare(g.ch);
      kyuSay(lines[S.turns % lines.length]);
      HM.sound.play('nice');
      S.praisedAt = S.turns;
    }
  }
  function feelMiss() { if (S.streak) { S.streak = 0; paintStreak(false); } }

  function accept(w, unknown) {
    S.phase = 'cpu';
    if (timer) cancelAnimationFrame(timer);
    S.turns++;
    (DICT[w] || []).forEach(function (c) { S.catsUsed[c] = true; });
    if ((DICT[w] || []).some(function (c) { return c === 'shakai' || c === 'kyouyou'; })) S.adult = (S.adult || 0) + 1;
    addCar({ w: w, by: 'you', sh: S.shibari.slice(), unknown: unknown });
    $('#turns').textContent = S.turns;
    $('#word').value = '';
    msg('「' + dispText(w) + '」', 'ok');
    HM.sound.play('chime', S.turns);
    HM.vibrate(15);
    feelAccept(w);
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
    $('#who').textContent = 'CPU 思考中…';
    var w = cpuChoose(S.opts, S.shibari, S.used);
    cpuT = setTimeout(function () {
      if (!S || S.over) return;
      if (!w) { win(); return; }
      cpuSay(w, S.shibari.slice());
      msg('CPU：「' + dispText(w) + '」');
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
    $('#end-mark').innerHTML = kind === 'win' ? '<span>勝ち</span>' : '<span>負け</span>';
    $('#end-title').textContent = title;
    $('#end-why').textContent = why;
    $('#end-hint').innerHTML = hint || '';
  }
  function lose(code, why, w) {
    if (S.over) return;
    S.lose = code;
    var ex = candidates(S.opts, S.shibari, S.used).slice(0, 40);
    var hint = ex.length ? '例えば「<b>' + HM.esc(dispText(ex[Math.floor(S.rnd() * ex.length)])) + '</b>」が使えた' : '';
    endPanel('lose', code === 'time' ? '時間切れ' : '終了', why + (w && code !== 'used' && code !== 'time' ? '（' + w + '）' : ''), hint);
    HM.sound.play('lose');
    HM.vibrate([30, 40, 30]);
  }
  function win() {
    S.win = true;
    var sh = S.shibari.map(function (id) { return shib(id).label; }).join('・');
    endPanel('win', 'CPU が詰まった', '「' + S.opts.join('・') + '」で始まる' + (sh && S.shibari[0] !== 'free' ? '（縛り「' + sh + '」）' : '') + '言葉を CPU が出せなかった。あなたの勝ち。', '');
    HM.sound.play('win');
    HM.vibrate([20, 30, 20, 30, 60]);
  }

  $('#answer').addEventListener('submit', function (e) { e.preventDefault(); submit(); });
  $('#word').addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && (e.isComposing || e.keyCode === 229)) e.stopPropagation(); // 変換の 決定では 送らない
  });
  $('#quit').addEventListener('click', function () {
    stopAll();
    // おわった あとに「中断」：記録・スタンプは のこす（結果は 見せない）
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
    var rec = { score: S.turns, diff: S.o.diff, win: !!S.win, longest: lw.length, cats: Object.keys(S.catsUsed).length, rule: S.o.rule, adult: S.adult || 0 };
    HM.store.addStat('kotoba', 'turns', S.turns);
    HM.store.addStat('kotoba', 'adult', S.adult || 0);
    if (S.win) HM.store.addStat('kotoba', 'win_' + S.o.diff, 1);
    if (lw && lw.length > (HM.store.getExtra('kotoba', 'longestWord', '') || '').length) HM.store.setExtra('kotoba', 'longestWord', lw);
    var chainH = '<div class="panel chain-panel"><h3>つないだ言葉（' + S.chain.length + '語）</h3><ol class="chain" id="chain">' +
      S.chain.map(function (c, i) {
        return '<li class="car ' + c.by + (c.unknown ? ' unk' : '') + '"><small>' + (c.by === 'you' ? 'あなた' : 'CPU') + '</small>' + dispHTML(c.w) +
          (c.sh && c.sh.length && c.sh[0] !== 'free' ? '<em>' + HM.esc(c.sh.map(function (id) { return shib(id).label; }).join('・')) + '</em>' : '') + '</li>';
      }).join('') + '</ol>' +
      '<p class="chain-end">' + (S.win ? '◆ CPU が詰まり、あなたの勝ち' : '✕ ' + HM.esc($('#end-why').textContent)) + '</p></div>';
    var wins = HM.store.stat('kotoba', 'win_' + S.o.diff), plays = HM.store.modeStats('kotoba', S.o.diff).plays + (silent === true ? 1 : 1);
    G.finish({
      rec: rec, mode: S.o.diff, silent: silent === true,
      subHTML: '<div class="sub-m">' + C.DIFFS[S.o.diff].label + '・' + (S.strict ? '厳格' : '審議') + (S.win ? '・<b>CPU に勝利</b>' : '') + '</div>',
      extraHTML: chainH,
      stats: [['<span class="lw">' + (lw ? HM.esc(disp(lw)) : '—') + '</span>', '最長の言葉', 'res-long'], [rec.cats + '<small>種</small>', '使った分野', 'res-cats'], [(S.win ? '勝ち' : '負け'), '勝敗', 'res-win'], [Math.round(wins / plays * 100) + '<small>%</small>', '勝率（' + C.DIFFS[S.o.diff].label + '）', 'res-rate']],
      shareLines: [S.turns + 'ターン つないだ（' + C.DIFFS[S.o.diff].label + '）' + (S.win ? '・CPU に勝利' : ''), lw ? '最長の言葉「' + dispText(lw) + '」（' + lw.length + '文字）' : ''].filter(Boolean)
    });
  }

  /* ---------- お手本 ---------- */
  function tutorial(G2, stage) {
    stage.innerHTML = '<div class="tut-kt">' +
      '<div class="tk-rail"><div class="car cpu"><small>CPU</small><b>林檎</b><span class="yomi">りんご</span></div><div class="car you" id="tk-car" hidden><small>あなた</small><b>ゴリラ</b><span class="yomi">ごりら</span></div></div>' +
      '<div class="tk-ask"><span class="next-ch">ご・こ</span> で始まる<div class="shibari"><span class="chip"><i>類</i>動物の言葉</span></div></div>' +
      '<div class="answer"><input id="tk-in" readonly tabindex="-1" value=""><button class="btn primary" id="tk-send" tabindex="-1">決定</button></div>' +
      '<p class="tk-note" id="tk-note"></p></div>';
    var hand = G2.tutHand();
    var inp = $('#tk-in');
    G2.tutCap('CPU の言葉の<em>最後の字</em>から始める');
    G2.tutAt(1300, function () { G2.tutCap('<em>縛り</em>（ここでは動物）に合う言葉を、読みで入力'); G2.handTo(hand, inp); });
    G2.tutAt(2200, function () { G2.tap(hand); inp.value = 'ご'; });
    G2.tutAt(2500, function () { inp.value = 'ごり'; });
    G2.tutAt(2800, function () { inp.value = 'ごりら'; });
    G2.tutAt(3300, function () { G2.handTo(hand, $('#tk-send')); });
    G2.tutAt(4000, function () { G2.tap(hand); HM.sound.play('chime', 1); inp.value = ''; $('#tk-car').hidden = false; $('#tk-note').textContent = '成立。列が1語のびた'; });
    G2.tutAt(5200, function () { G2.tutCap('「<em>ん</em>」で終わる・既出・縛り違い・<em>時間切れ</em>は負け'); });
    G2.tutAt(7600, function () {
      G2.tutCap('小さい字は大きく（しゃ→や）、「ー」は前の字。CPU が詰まれば<em>あなたの勝ち</em>');
      G2.tutDone();
    });
  }

  /* ---------- テスト用の窓口（遊びには つかわない） ---------- */
  window.__kotoba = {
    G: G, C: C, DICT: DICT, ALL: ALL, CATS: CAT_NAME, disp: disp,
    toHira: toHira, isHira: isHira, tail: tail, head: head, starts: starts, fits: fits, judge: judge,
    shibariLabel: function (id) { return shib(id).label; },
    candidates: function (o2, list, used) { return candidates(o2, list, used || {}); },
    state: function () {
      if (!S) return null;
      return { phase: S.phase, turns: S.turns, opts: S.opts.slice(), shibari: S.shibari.slice(), chain: S.chain.map(function (c) { return c.w; }), over: S.over, win: !!S.win, lose: S.lose || null, t: S.t, time: S.d.time, paused: !!S.paused, diff: S.o.diff, strict: S.strict };
    },
    say: function (w) { $('#word').value = w; submit(); },
    feel: function () { return S ? { streak: S.streak, praisedAt: S.praisedAt } : null; }, goodWord: goodWord,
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

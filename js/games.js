/* ゲームの一覧・実績（バッジ）の一覧・リンクのつなぎ。
 * 4本は別々のリポジトリ（同じ kenji111w-tech.github.io の下）にある。
 * ページは <script>HM_HERE={repo:'…',depth:n}</script> で自分の場所を知らせる。 */
(function () {
  'use strict';
  var HM = (window.HM = window.HM || {});

  HM.TITLE = 'ちょいあそび';
  HM.GAMES = [
    { id: 'tower', no: '①', title: '積み上げタワー', sub: 'タップで とめて たかく つむ', repo: 'tsumiage-tower', ready: true, unit: 'だん', color: '#2f6fb3' },
    { id: 'shop', no: '②', title: '1分ショップ', sub: 'ちゅうもんどおりに ふくろへ', repo: 'ippun-shop', ready: true, unit: '円', color: '#c45a1a' },
    { id: 'kotoba', no: '③', title: 'ことばつなぎ', sub: 'しばりつき しりとり', repo: 'kotoba-tsunagi', ready: true, unit: 'ターン', color: '#2e7d5b',
      modes: [{ id: 'easy', label: 'かんたん' }, { id: 'normal', label: 'ふつう' }, { id: 'hard', label: 'むずかしい' }], modeKey: 'diff' },
    { id: 'puchi', no: '④', title: 'ぷちぷち育成', sub: 'タップで そだてる', repo: 'puchi-ikusei', ready: true, unit: 'しゅ', idle: true, color: '#a0478a' }
  ];
  HM.HOME = { repo: 'choi-asobi' }; // トップのリポジトリ名（ローカルの フォルダ名は top）

  /* 実績（バッジ）。mark は色にたよらない しるし（文字） */
  HM.BADGES = {
    tower: [
      { id: 't10', mark: '10', name: '10だん', desc: '10だん つむ' },
      { id: 't30', mark: '30', name: '30だん', desc: '30だん つむ' },
      { id: 't50', mark: '50', name: '50だん', desc: '50だん つむ' },
      { id: 'p5', mark: '★5', name: 'パーフェクト5れん', desc: 'パーフェクトを 5かい つづける' },
      { id: 'p10', mark: '★10', name: 'パーフェクト10れん', desc: 'パーフェクトを 10かい つづける' },
      { id: 'space', mark: '☆', name: 'うちゅうへ', desc: 'うちゅうの 高さ（80だん）まで つむ' },
      { id: 'tokyo', mark: '塔', name: '東京タワーこえ', desc: '333m（111だん）を こえる' },
      { id: 'plays10', mark: '回', name: 'つみあげ名人', desc: '10かい あそぶ' }
    ],
    shop: [
      { id: 'first', mark: '1', name: 'はじめての おかいけい', desc: 'ただしく おかいけい する' },
      { id: 'shoten', mark: '商', name: '商店に なった', desc: '1かいで 3,000円 うる' },
      { id: 'super', mark: 'ス', name: 'スーパーに なった', desc: '1かいで 6,000円 うる' },
      { id: 'dept', mark: '万', name: '売上 1万円', desc: '1かいで 10,000円 うる（デパート）' },
      { id: 'streak10', mark: '連', name: 'はんじょう10れん', desc: '10人 つづけて ただしく おかいけい' },
      { id: 'nomiss', mark: '◎', name: 'まちがい ゼロ', desc: '8人いじょう、まちがいも かえられも なし' },
      { id: 'rush3', mark: '⚡', name: 'いそぎ上手', desc: 'いそぎの お客さんを 1かいで 3人' },
      { id: 'matome', mark: '袋', name: 'まとめ買い', desc: 'まとめ買いの お客さんに ただしく おかいけい' }
    ],
    kotoba: [
      { id: 'k5', mark: '5', name: '5ターン', desc: '5かい つなぐ' },
      { id: 'k10', mark: '10', name: '10ターン', desc: '10かい つなぐ' },
      { id: 'k20', mark: '20', name: '20ターン', desc: '20かい つなぐ' },
      { id: 'win', mark: '勝', name: 'CPUが こまった', desc: 'CPUを ことばに つまらせる' },
      { id: 'hardwin', mark: '難', name: 'むずかしいで かち', desc: 'むずかしいで CPUを つまらせる' },
      { id: 'long6', mark: '長', name: 'ながい ことば', desc: '6文字いじょうの ことばを つかう' },
      { id: 'cat5', mark: '色', name: 'いろいろ博士', desc: '1かいで 5つの なかまの ことばを つかう' }
    ],
    puchi: [
      { id: 'hatch', mark: '卵', name: 'うまれた！', desc: 'たまごを かえす' },
      { id: 'name', mark: '名', name: 'なまえを つけた', desc: 'ぷちに なまえを つける' },
      { id: 'adult1', mark: '大', name: 'おとなに なった', desc: '1ぴき おとなまで そだてる' },
      { id: 'food3', mark: '食', name: 'エサ 3しゅるい', desc: '3しゅるいの エサを ぜんぶ あげる' },
      { id: 'dex3', mark: '3', name: 'ずかん 3しゅ', desc: 'ずかんに 3しゅ のせる' },
      { id: 'dex5', mark: '5', name: 'ずかん 5しゅ', desc: 'ずかんに 5しゅ のせる' },
      { id: 'dex10', mark: '★', name: 'ずかん コンプ', desc: 'ずかんの 10しゅを ぜんぶ のせる' }
    ]
  };
  HM.badgeTotal = function (id) {
    var n = 0;
    for (var g in HM.BADGES) if (!id || g === id) n += HM.BADGES[g].length;
    return n;
  };
  /* 定義にあるバッジだけ数える（古い・こわれた記録があっても数がずれない） */
  HM.badgeGot = function (id) {
    var n = 0;
    for (var g in HM.BADGES) {
      if (id && g !== id) continue;
      var got = HM.store.badges(g);
      HM.BADGES[g].forEach(function (b) { if (got[b.id]) n++; });
    }
    return n;
  };

  var here = window.HM_HERE || { repo: 'choi-asobi', depth: 0 };
  function up(n) { var s = ''; for (var i = 0; i < n; i++) s += '../'; return s; }
  HM.urlFor = function (g, rest) {
    var u = g.repo === here.repo ? up(here.depth) : up(here.depth + 1) + g.repo + '/';
    if (u === '') u = './';
    return u + (rest || '');
  };
  HM.homeURL = function () { return HM.urlFor(HM.HOME); };
  /* 記録の種類（モード）。ふつうは normal だけ。③は むずかしさ別 */
  HM.modesOf = function (g) { return g.modes || [{ id: 'normal', label: '' }]; };
  /* いま えらんでいる モード（③は ゲームの 設定 diff） */
  HM.curModeOf = function (g) {
    var ms = HM.modesOf(g);
    if (!g.modeKey) return ms[0].id;
    var v = HM.store.getExtra(g.id, g.modeKey, 'normal');
    return ms.some(function (m) { return m.id === v; }) ? v : (ms[1] || ms[0]).id;
  };
  HM.gameById = function (id) {
    for (var i = 0; i < HM.GAMES.length; i++) if (HM.GAMES[i].id === id) return HM.GAMES[i];
    return null;
  };
})();

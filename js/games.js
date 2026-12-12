/* このゲームの情報・実績（バッジ）の一覧。このゲームだけで完結する。 */
(function () {
  'use strict';
  var HM = (window.HM = window.HM || {});

  HM.TITLE = '縛りしりとり';
  HM.GAMES = [{ id: 'kotoba', no: '', title: '縛りしりとり', repo: 'kotoba-tsunagi', unit: 'ターン',
    modes: [{ id: 'easy', label: '初級' }, { id: 'normal', label: '中級' }, { id: 'hard', label: '上級' }], modeKey: 'diff' }];

  /* 実績。mark は色にたよらない しるし（文字） */
  HM.BADGES = {
    kotoba: [
      { id: 'k5', mark: '5', name: '5ターン', desc: '1回で5回つなぐ' },
      { id: 'k10', mark: '10', name: '10ターン', desc: '1回で10回つなぐ' },
      { id: 'k20', mark: '20', name: '20ターン', desc: '1回で20回つなぐ' },
      { id: 'win', mark: '勝', name: '初勝利', desc: 'CPU を言葉に詰まらせる' },
      { id: 'hardwin', mark: '上', name: '上級で勝利', desc: '上級で CPU を詰まらせる' },
      { id: 'hard10', mark: '耐', name: '上級10ターン', desc: '上級で1回10回つなぐ' },
      { id: 'strictwin', mark: '厳', name: '厳格ルールで勝利', desc: '中級以上・厳格ルールで勝つ' },
      { id: 'long6', mark: '長', name: '長い言葉', desc: '読み6文字以上の言葉を使う' },
      { id: 'cat5', mark: '博', name: '博識', desc: '1回で5分野の言葉を使う' },
      { id: 'adult5', mark: '教', name: '教養人', desc: '1回で社会・教養の言葉を5語使う' },
      { id: 'plays10', mark: '回', name: '常連', desc: '通算10回プレイ' }
    ]
  };
  HM.badgeTotal = function (id) {
    var n = 0;
    for (var g in HM.BADGES) if (!id || g === id) n += HM.BADGES[g].length;
    return n;
  };
  /* 定義にある実績だけ数える（古い・壊れた記録があっても数がずれない） */
  HM.badgeGot = function (id) {
    var n = 0;
    for (var g in HM.BADGES) {
      if (id && g !== id) continue;
      var got = HM.store.badges(g);
      HM.BADGES[g].forEach(function (b) { if (got[b.id]) n++; });
    }
    return n;
  };
  HM.modesOf = function (g) { return g.modes || [{ id: 'normal', label: '' }]; };
  HM.gameById = function (id) {
    for (var i = 0; i < HM.GAMES.length; i++) if (HM.GAMES[i].id === id) return HM.GAMES[i];
    return null;
  };
})();

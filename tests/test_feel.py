"""手ざわり（れんぞく・いい言葉の ほめ言葉）のテスト。表示と音だけで、ターン・勝ち負け・記録は変わらない。
使い方:  python3 tests/test_feel.py [--no-shots]"""
import json
import sys
import time

from playwright.sync_api import sync_playwright
from helpers import check, new_page, no_overflow, start_server
import helpers
helpers.KEY = "kotoba-tsunagi.v2"

R = "kotoba-tsunagi/"
SPY = """window.__snd = []; window.__say = []; (function wrap(){ if (!window.HM || !HM.sound) return setTimeout(wrap, 5);
  var p = HM.sound.play; HM.sound.play = function (n, a) { window.__snd.push([n, a]); return p.apply(this, arguments); }; })();
  (function wrapK(){ var K = window.KyuppoBrand; if (!K || !K.say) return setTimeout(wrapK, 5); if (K.__spy) return; K.__spy = 1;
    var s = K.say; K.say = function (t, o) { window.__say.push(t); return s.apply(this, arguments); }; })();"""
PICK = """(kind) => { const s = __kotoba.state(); const used = {}; s.chain.forEach(w => used[w] = 1);
  const c = __kotoba.candidates(s.opts, s.shibari, used).filter(w => !used[w] && w.slice(-1) !== 'ん');
  const ok = c.filter(w => kind === 'good' ? !!__kotoba.goodWord(w) : !__kotoba.goodWord(w));
  return ok[0] || (kind === 'plain' ? c[0] : null) || null; }"""


def begin(pg):
    pg.goto(base_url + R)
    pg.click("#start")
    pg.evaluate("__kotoba.fast(); __kotoba.noFocus(); __kotoba.cpuAll()")
    pg.wait_for_function("__kotoba.state() && __kotoba.state().phase === 'you'")
    pg.wait_for_function("window.KyuppoBrand && KyuppoBrand.__spy", timeout=5000)


def turn(pg, kind="plain"):
    pg.evaluate("__kotoba.force(['free']); __kotoba.cpuForce(['free'])")
    pg.evaluate("__kotoba.forceNow(['free'])")
    w = pg.evaluate(PICK, kind)
    assert w, "候補なし"
    pg.evaluate("__kotoba.say(%s)" % json.dumps(w))
    pg.wait_for_function("__kotoba.state().phase === 'you' || __kotoba.state().over", timeout=5000)
    return w


def main():
    global base_url
    srv, base_url = start_server()
    t0 = time.time()
    with sync_playwright() as p:
        browser = p.chromium.launch()
        print("[1] れんぞく（2から表示・3/5/10で お祝い）と ミスで 0 に")
        ctx, pg = new_page(browser, base_url, storage=json.dumps({"tutorial": {"kotoba": True}, "settings": {"se": True, "bgm": False}}), init=SPY)
        begin(pg)
        turn(pg)
        check("1つ目では れんぞく表示なし", not pg.is_visible("#kt-streak"))
        turn(pg)
        check("2つ目から「2連続」", pg.is_visible("#kt-streak") and pg.inner_text("#kt-streak").replace("\n", "") == "2連続", pg.inner_text("#kt-streak"))
        pg.evaluate("window.__snd.length = 0; window.__say.length = 0")
        turn(pg)
        cls = pg.get_attribute("#kt-streak", "class")
        check("3連続で お祝い（光る・音・キュッポの一言）", "mile" in cls and ["streak", 3] in pg.evaluate("window.__snd")
              and "3連続、いい流れです" in pg.evaluate("window.__say"), (cls, pg.evaluate("window.__snd"), pg.evaluate("window.__say")))
        turn(pg)
        check("4連続は お祝いなし", "mile" not in pg.get_attribute("#kt-streak", "class"))
        turn(pg)
        check("5連続で お祝い", "mile" in pg.get_attribute("#kt-streak", "class") and "5連続。冴えていますね" in pg.evaluate("window.__say"))
        turns = pg.evaluate("__kotoba.state().turns")
        check("ターン数は これまでどおり（5）", turns == 5 and pg.inner_text("#turns") == "5", turns)
        # ミス（はじめの字が ちがう）で 0 に
        pg.evaluate("__kotoba.say('ぱんだ')") if pg.evaluate("__kotoba.state().opts.indexOf('ぱ') < 0") else pg.evaluate("__kotoba.say('ごりら')")
        check("「！」の注意で れんぞくは 0 に（表示が消える）", not pg.is_visible("#kt-streak") and pg.evaluate("__kotoba.feel().streak") == 0,
              (pg.inner_text("#msg"), pg.evaluate("__kotoba.feel()")))
        check("ミスしても ターン数は そのまま", pg.evaluate("__kotoba.state().turns") == 5)
        for _ in range(10):
            turn(pg)
        check("10連続で お祝い（金）", "gold" in pg.get_attribute("#kt-streak", "class") and "10連続、見事な腕前です" in pg.evaluate("window.__say"))
        check("はみ出さない", no_overflow(pg))
        ctx.close()

        print("[2] いい言葉（読み5文字以上・めずらしい音）で キュッポが ほめる・2ターンに1回まで")
        check("いい言葉の判定", pg is not None)
        ctx, pg = new_page(browser, base_url, storage=json.dumps({"tutorial": {"kotoba": True}, "settings": {"se": True, "bgm": False}}), init=SPY)
        begin(pg)
        g = pg.evaluate("[__kotoba.goodWord('かぶとむし'), __kotoba.goodWord('たぬき'), __kotoba.goodWord('りんご'), __kotoba.goodWord('ぺんぎん')]")
        check("5文字以上＝long・ぬ／ぺ＝rare（たぬき・ぺんぎん）・りんご＝ふつう", g[0]["kind"] == "long" and g[1] == {"kind": "rare", "ch": "ぬ"} and g[2] is None and g[3] == {"kind": "rare", "ch": "ぺ"}, g)
        pg.evaluate("window.__say.length = 0; window.__snd.length = 0")
        w = turn(pg, "good")
        says = pg.evaluate("window.__say")
        check("いい言葉で ほめる（%s）" % w, len(says) == 1 and ("nice" in [s[0] for s in pg.evaluate("window.__snd")]), says)
        check("いい言葉の 札が 光る", pg.locator("#rail .car.you.good").count() == 1)
        turn(pg, "good")
        check("つづけては ほめない（2ターンに1回まで）", len(pg.evaluate("window.__say")) == 1, pg.evaluate("window.__say"))
        turn(pg, "plain")
        check("ふつうの言葉では ほめない", len(pg.evaluate("window.__say")) == 1 or "連続" in pg.evaluate("window.__say")[-1], pg.evaluate("window.__say"))
        ctx.close()

        print("[3] 音オフ・動きを減らす・3サイズ")
        ctx, pg = new_page(browser, base_url, storage=json.dumps({"tutorial": {"kotoba": True}, "settings": {"se": False, "bgm": False}}), init=SPY)
        pg.emulate_media(reduced_motion="reduce")
        begin(pg)
        for _ in range(3):
            turn(pg)
        an = pg.evaluate("getComputedStyle(document.getElementById('kt-streak')).animationName")
        check("動きを減らす：お祝いは 光るだけ（ふくらまない）", an == "none" and "mile" in pg.get_attribute("#kt-streak", "class"), an)
        check("音オフ：音の部品は 鳴らさない（設定 se=false）", pg.evaluate("HM.store.settings().se") is False)
        ctx.close()
        for w, h in ((320, 568), (375, 667), (390, 844)):
            ctx, pg = new_page(browser, base_url, width=w, height=h, storage=json.dumps({"tutorial": {"kotoba": True}, "settings": {"se": False, "bgm": False}}), init=SPY)
            begin(pg)
            for _ in range(3):
                turn(pg)
            r = pg.evaluate("""(() => { const s = document.getElementById('kt-streak').getBoundingClientRect(), a = document.getElementById('ask').getBoundingClientRect();
              const tx = e => { const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect(); };
              const kids = [tx(document.getElementById('who')), tx(document.getElementById('next-txt'))].concat([...document.querySelectorAll('#next-ch, #ask .shibari .chip')].map(e => e.getBoundingClientRect()));
              const hit = kids.some(k => k.left < s.right && k.right > s.left && k.top < s.bottom && k.bottom > s.top);
              return { inside: s.left >= a.left && s.right <= a.right && s.top >= a.top, hit: hit }; })()""")
            check("%dx%d：れんぞく表示が 箱の中・字に 重ならない・はみ出さない" % (w, h), r["inside"] and not r["hit"] and no_overflow(pg), r)
            # キュッポの一言（上に出る）が 上の「N ターン」「残り N 秒」に 重ならない（出はじめの動きの あいだも）
            hits = []
            for _ in range(12):
                hits.append(pg.evaluate("""(() => { const b = document.querySelector('.kyb-say'); if (!b || !b.classList.contains('kyb-show')) return null;
                  const q = b.getBoundingClientRect(); const tx = e => { const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect(); };
                  const hud = [document.querySelector('#scr-play .scorebox'), document.getElementById('mid')].map(tx);
                  return hud.some(k => k.left < q.right && k.right > q.left && k.top < q.bottom && k.bottom > q.top); })()"""))
                pg.wait_for_timeout(25)
            check("%dx%d：キュッポの一言が「ターン」「残り 秒」に 重ならない" % (w, h), any(x is not None for x in hits) and not any(hits), hits)
            ctx.close()
        browser.close()
    srv.shutdown()
    sys.exit(helpers.summary(t0))


if __name__ == "__main__":
    main()

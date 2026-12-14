"""今日の1回・結果を画像で保存の確かめ（Playwright / python）
使い方:  python3 tests/test_daily.py
  D1 日本時間の日付・同じ日付なら どの端末でも 同じ乱数の並び（別のブラウザでも）・日付で かわる
  D2 タイトルに「今日の1回」→ 今日の乱数で遊ぶ（別のブラウザでも 同じ中身・Math.random は 使わない）
  D3 結果：「今日の1回」の印・画像の保存（ダウンロード）・ふつうの記録にも入る。保存キーは kotoba-tsunagi.daily
  D4 1日1回：開き直すと「今日の記録」・押しても始まらない・始めてやめた日も もう始まらない・次の日は また遊べる
  D5 結果の画像 720x960 PNG（キュッポのしるし入り）。ふつうのプレイの結果にも 保存ボタン
  D6 タイトルのボタンと 右下の刻印が 重ならない（320x568 / 375x667 / 390x844）
写真：/home/claude/ui-refresh/shots/daily-kotoba-tsunagi.png（390x844 のタイトル）・daily-kotoba-tsunagi-card.png（画像）"""
import base64
import json
import os
import pathlib
import sys
import time

from playwright.sync_api import sync_playwright
from helpers import check, new_page, start_server, stored
import helpers

# ---- ゲームごとの設定 ----
GAME = "kotoba-tsunagi"
helpers.KEY = "kotoba-tsunagi.v2"
R = GAME + "/"
GID = "kotoba"
API = "__kotoba"
DKEY = "kotoba-tsunagi.daily"
QUIET = {"tutorial": {GID: True}, "settings": {"se": False, "bgm": False}}


def my_turn(pg):
    pg.wait_for_function("__kotoba.state() && __kotoba.state().phase === 'you'", timeout=8000)


def end_play(pg):
    """1語 つないでから 時間切れで おわらせる"""
    my_turn(pg)
    pg.evaluate("__kotoba.say(__kotoba.answer())")
    my_turn(pg)
    pg.evaluate("__kotoba.setTime(99)")
    pg.wait_for_selector("#end:not([hidden])", timeout=4000)
    pg.wait_for_timeout(300)
    pg.click("#to-result")
    wait_result(pg)


def fingerprint(pg):
    """CPU の さいしょの 言葉と あなたへの 縛り・難易度"""
    my_turn(pg)
    s = pg.evaluate("__kotoba.state()")
    return json.dumps([s["chain"], s["shibari"], s["opts"], s["diff"], s["strict"]], ensure_ascii=False)
# --------------------------
OUT = pathlib.Path(os.environ.get("DAILY_SHOTS", "/home/claude/ui-refresh/shots"))
OUT.mkdir(parents=True, exist_ok=True)
MR_SPY = """window.__mr=0; const MR=Math.random; Math.random=function(){const st=String(new Error().stack); if(st.indexOf('UtilityScript')<0) window.__mr++; return MR();};"""


def wait_result(pg):
    pg.wait_for_selector("#scr-result:not([hidden])", timeout=8000)
    pg.wait_for_timeout(600)


def dget(pg):
    return pg.evaluate("JSON.parse(localStorage.getItem(%s)||'null')" % json.dumps(DKEY))


def page(browser, base, w=390, h=844):
    ctx, pg = new_page(browser, base, w, h, storage=json.dumps(QUIET))
    ctx.set_default_timeout(8000)
    pg.goto(base + R)
    pg.wait_for_timeout(400)
    return ctx, pg


def test_seed(browser, base):
    print("[D1・D2] 日付と 乱数の並び・同じ日は 同じ中身")
    seqs, prints = [], []
    for w, h in ((390, 844), (320, 568)):
        ctx, pg = page(browser, base, w, h)
        r = pg.evaluate("""(()=>{const K=KyuDaily,G=%s.G;const seq=d=>{const r=K.rng(G.dailySeed(d));return [0,1,2,3,4].map(()=>r().toFixed(8)).join(',')};
          return {a:K.jstDate(Date.UTC(2026,11,13,14,59)), b:K.jstDate(Date.UTC(2026,11,13,15,0)), s14:seq('2026-12-14'), s15:seq('2026-12-15')}})()""" % API)
        seqs.append(r)
        pg.evaluate(MR_SPY)
        pg.click("#daily-start")
        pg.wait_for_timeout(200)
        prints.append(fingerprint(pg))
        prints[-1] = (prints[-1], pg.evaluate("window.__mr"))
        ctx.close()
    check("D1 日本時間の日付（UTC 14:59→前の日・15:00→次の日）", seqs[0]["a"] == "2026-12-13" and seqs[0]["b"] == "2026-12-14", seqs[0])
    check("D1 同じ日付なら 別のブラウザでも 同じ並び", seqs[0]["s14"] == seqs[1]["s14"] and seqs[0]["s15"] == seqs[1]["s15"])
    check("D1 日付で かわる", seqs[0]["s14"] != seqs[0]["s15"])
    print("    中身:", str(prints[0][0])[:160])
    check("D2 今日の1回は 別のブラウザでも 同じ中身", prints[0][0] == prints[1][0] and prints[0][0], prints)
    check("D2 今日の1回は Math.random を 使わない", prints[0][1] == 0 and prints[1][1] == 0, prints)


def test_daily(browser, base):
    print("[D2〜D5] 今日の1回を 遊ぶ")
    ctx, pg = page(browser, base)
    check("D2 タイトルに 今日の1回（1日1回）", pg.is_visible("#daily-start") and "1日1回" in pg.inner_text("#daily-sub"), pg.inner_text("#daily-start"))
    pg.screenshot(path=str(OUT / ("daily-%s.png" % GAME)))
    today = pg.evaluate("KyuDaily.jstDate()")
    pg.click("#daily-start")
    pg.wait_for_timeout(200)
    check("D2 今日の1回が 始まる", pg.is_visible("#scr-play") and pg.evaluate("!!%s.G.daily" % API))
    d0 = dget(pg)
    check("D4 始めた時点で 今日の1回を使った印", d0 and d0["date"] == today and d0["started"] and not d0["done"], d0)
    end_play(pg)
    tag = pg.inner_text("#res-score .modetag")
    check("D3 結果に「今日の1回」", "今日の1回" in tag, tag)
    check("D3 もう一回は ふつうに", "ふつう" in pg.inner_text("#again"))
    d1 = dget(pg)
    sc = stored(pg)["games"][GID]["modes"]
    best = max((m.get("best") or 0) for m in sc.values())
    check("D3 今日の記録（done・点）・ふつうの記録にも入る", d1["done"] and d1["score"] == best, (d1, best))
    keys = pg.evaluate("Object.keys(localStorage)")
    check("D3 保存キーは %s. で始まる" % GAME, all(k.startswith(GAME + ".") or k == "hima.v1" for k in keys), keys)
    info = pg.evaluate("(()=>{const c=%s.G.makeCard();const g=c.getContext('2d');const px=g.getImageData(142,856,1,1).data;return {w:c.width,h:c.height,url:c.toDataURL('image/png'),mark:[px[0],px[1],px[2]]}})()" % API)
    open(OUT / ("daily-%s-card.png" % GAME), "wb").write(base64.b64decode(info["url"].split(",")[1]))
    check("D5 結果の画像 720x960 の PNG（キュッポのしるし入り）", info["w"] == 720 and info["h"] == 960 and len(info["url"]) > 20000 and info["mark"][0] > 200 and info["mark"][2] < 120,
          (info["w"], info["h"], len(info["url"]), info["mark"]))
    pg.locator("#res-card").scroll_into_view_if_needed()
    with pg.expect_download() as dl:
        pg.click("#res-card")
    check("D5 「結果を画像で保存」→ PNG（共有が使えないときは ダウンロード）", dl.value.suggested_filename == "%s-%s-%d.png" % (GAME, today, d1["score"]), dl.value.suggested_filename)
    pg.click("#res-ready")
    pg.wait_for_timeout(200)
    check("D4 タイトルに 今日の記録・うすく", "今日の記録" in pg.inner_text("#daily-sub") and pg.evaluate("document.getElementById('daily-start').classList.contains('done')"), pg.inner_text("#daily-sub"))
    pg.reload(); pg.wait_for_timeout(300)
    pg.click("#daily-start"); pg.wait_for_timeout(300)
    check("D4 開き直して 押しても 始まらない", pg.is_visible("#scr-ready") and not pg.is_visible("#scr-play") and dget(pg) == d1)
    pg.evaluate("localStorage.setItem(%s, JSON.stringify({date:KyuDaily.jstDate(),started:true,done:false,score:0}))" % json.dumps(DKEY))
    pg.reload(); pg.wait_for_timeout(300)
    pg.click("#daily-start"); pg.wait_for_timeout(300)
    check("D4 始めて やめた日も もう始まらない", pg.is_visible("#scr-ready") and "もう遊んだ" in pg.inner_text("#daily-sub"), pg.inner_text("#daily-sub"))
    pg.evaluate("localStorage.setItem(%s, JSON.stringify({date:'2000-01-01',started:true,done:true,score:5}))" % json.dumps(DKEY))
    pg.reload(); pg.wait_for_timeout(300)
    pg.click("#daily-start"); pg.wait_for_timeout(300)
    check("D4 前の日の記録なら 今日は また遊べる", pg.is_visible("#scr-play"))
    pg.reload(); pg.wait_for_timeout(300)
    pg.click("#start"); pg.wait_for_timeout(200)
    check("D5 ふつうのプレイは 今日の1回ではない", pg.is_visible("#scr-play") and not pg.evaluate("!!%s.G.daily" % API))
    end_play(pg)
    check("D5 ふつうの結果にも 画像の保存", pg.is_visible("#res-card") and "今日の1回" not in pg.inner_text("#res-score .modetag"))
    ctx.close()


def test_stamp(browser, base):
    print("[D6] 刻印と重ならない")
    for w, h in ((320, 568), (375, 667), (390, 844)):
        ctx, pg = page(browser, base, w, h)
        pg.wait_for_timeout(500)
        # 最初の画面：プレイと 今日の1回 ／ いちばん下まで スクロール：どのボタンも
        js = """(sel)=>{const R=e=>e&&e.getClientRects().length?e.getBoundingClientRect():null;
          const s=R(document.querySelector('.kyb-stamp'));const out=[];
          for(const e of document.querySelectorAll(sel)){const b=R(e);if(!b||b.bottom<0||b.top>innerHeight)continue;
            if(s&&!(s.right<=b.left||s.left>=b.right||s.bottom<=b.top||s.top>=b.bottom)) out.push(e.id||e.textContent.trim().slice(0,8));}
          const d=R(document.getElementById('daily-start'));
          return {out, stamp:!!s, dailyIn: !!d && d.bottom <= innerHeight}}"""
        r = pg.evaluate(js, "#start, #daily-start")
        pg.evaluate("window.scrollTo(0, document.documentElement.scrollHeight)")
        pg.wait_for_timeout(150)
        r2 = pg.evaluate(js, "#scr-ready button, #scr-ready a")
        pg.evaluate("window.scrollTo(0, 0)")
        check("D6 %dx%d：刻印と プレイ・今日の1回（最初の画面）／いちばん下の ボタンが 重ならない" % (w, h), not r["out"] and not r2["out"], (r, r2))
        check("D6 %dx%d：今日の1回が 最初の画面に入る" % (w, h), r["dailyIn"], r)
        ctx.close()


def main():
    srv, base = start_server()
    t0 = time.time()
    with sync_playwright() as p:
        browser = p.chromium.launch()
        for t in (test_seed, test_daily, test_stamp):
            t(browser, base)
        browser.close()
    srv.shutdown()
    sys.exit(helpers.summary(t0))


if __name__ == "__main__":
    main()

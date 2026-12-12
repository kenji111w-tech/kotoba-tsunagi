"""縛りしりとり（ことばつなぎ）の通しテスト（Playwright / python）
使い方:  python3 tests/test_kotoba.py [--no-shots] [名前の一部]"""
import json
import os
import subprocess
import sys
import time

from playwright.sync_api import sync_playwright
from helpers import (BROKEN, NO_STORAGE, check, new_page, no_overflow, pwa_checks,
                     shot, start_server, stored, common_checks)
import helpers
helpers.KEY = "kotoba-tsunagi.v2"

R = "kotoba-tsunagi/"
QUIET = {"tutorial": {"kotoba": True}, "settings": {"se": False, "bgm": False}}


def st(pg):
    return pg.evaluate("__kotoba.state()")


def begin(pg, diff=None, rule=None, daku=None):
    for k, v in (("diff", diff), ("rule", rule), ("daku", daku)):
        if v:
            pg.click('#kt-opts [data-k="%s"][data-v="%s"]' % (k, v))
    pg.click("#start")
    pg.evaluate("__kotoba.fast(); __kotoba.noFocus()")
    pg.wait_for_function("__kotoba.state() && __kotoba.state().phase === 'you'")


def my_turn(pg):
    pg.wait_for_function("__kotoba.state().phase === 'you' || __kotoba.state().over", timeout=5000)


def type_word(pg, w):
    pg.fill("#word", w)
    pg.click("#send")


def test_rules(browser, base):
    print("[1] きまりの判定（小さい字・ー・濁点・カタカナ・ん・既出・しばり）")
    ctx, pg = new_page(browser, base, storage=json.dumps(QUIET))
    pg.goto(base + R)
    ev = lambda js: pg.evaluate(js)
    check("カタカナ → ひらがな（リンゴ→りんご・空白とる・ｰ→ー）",
          ev("__kotoba.toHira('リンゴ')") == "りんご" and ev("__kotoba.toHira(' ゴ リラ ')") == "ごりら" and ev("__kotoba.toHira('ｽｷｰ')") == "すきー")
    check("ひらがな以外は はじく", ev("__kotoba.isHira('abc')") is False and ev("__kotoba.isHira('りんご1')") is False and ev("__kotoba.isHira('ーき')") is False)
    check("小さい字は 大きい字（きしゃ→や・ちゅうしゃ→や）", ev("__kotoba.tail('きしゃ')") == "や" and ev("__kotoba.tail('ちゅうしゃ')") == "や" and ev("__kotoba.tail('ぎゅう')") == "う" and ev("__kotoba.tail('ちゃわんむし')") == "し")
    check("「ー」で おわる → 前の字（すきー→き・こーひー→ひ）", ev("__kotoba.tail('すきー')") == "き" and ev("__kotoba.tail('こーひー')") == "ひ" and ev("__kotoba.tail('ぱーてぃー')") == "い")
    check("濁点で おわる：ゆるい＝清音でも（ご→ご・こ）／きっちり＝ごだけ",
          ev("__kotoba.starts('りんご', true)") == ["ご", "こ"] and ev("__kotoba.starts('りんご', false)") == ["ご"]
          and ev("__kotoba.starts('らっぱ', true)") == ["ぱ", "は"] and ev("__kotoba.starts('さくら', true)") == ["ら"])
    def j(w, opts, sh=None, used=None, strict=False):
        return ev("__kotoba.judge(%s, {opts:%s, shibari:%s, used:%s, strict:%s})" % (json.dumps(w), json.dumps(opts), json.dumps(sh or []), json.dumps(used or {}), "true" if strict else "false"))
    check("「ん」で おわると まけ", j("ごはん", ["ご"]).get("lose") == "n")
    check("もう出た ことばは まけ", j("ごりら", ["ご"], used={"ごりら": True}).get("lose") == "used")
    check("はじめの字が ちがうと やりなおし（まけではない）", "soft" in j("らっぱ", ["ご"]) and not j("らっぱ", ["ご"]).get("lose"))
    check("しばり：3文字だけ（ごりら OK・ごま まけ）", j("ごりら", ["ご"], ["len3"])["ok"] and j("ごま", ["ご"], ["len3"]).get("lose") == "shibari")
    check("しばり：4文字いじょう・5文字いじょう・2文字だけ", j("ごりら", ["ご"], ["len4p"]).get("lose") == "shibari" and j("こんぺいとう", ["こ"], ["len5p"])["ok"] and j("こま", ["こ"], ["len2"])["ok"])
    check("しばり：「゛」「゜」なし／あり", j("ごりら", ["ご"], ["nodaku"]).get("lose") == "shibari" and j("こあら", ["こ"], ["nodaku"])["ok"] and j("こあら", ["こ"], ["daku"]).get("lose") == "shibari")
    check("しばり：なかま（どうぶつ：ごりら OK・ごま まけ）", j("ごりら", ["ご"], ["cat:doubutsu"])["ok"] and j("ごま", ["ご"], ["cat:doubutsu"]).get("lose") == "shibari")
    check("しばり 2つ（むずかしい）：両方 みたす", j("こあら", ["こ"], ["len3", "cat:doubutsu"])["ok"] and j("こうま", ["こ"], ["len2", "cat:doubutsu"]).get("lose") == "shibari")
    check("リストに ない ことば：きびしい＝まけ／ゆるい＝しんぎ", j("ごろごろり", ["ご"], strict=True).get("lose") == "notinlist" and j("ごろごろり", ["ご"]).get("unknown") is True)
    check("2つの なかまに 入る ことば（もも＝たべもの・からだ・しょくぶつ）", sorted(ev("__kotoba.DICT['もも']")) == ["karada", "shokubutsu", "tabemono"])
    ctx.close()


def test_wordlist(browser, base):
    print("[2] 単語リストの検査（語数・ひらがなのみ・重複なし・カテゴリごと）")
    tool = os.path.join(helpers.REPO, "tools", "build_words.py")
    p = subprocess.run([sys.executable, tool, "--check"], capture_output=True, text=True)
    check("tools/build_words.py --check（ひらがな・はじめの字・重複・入れない ことば）が とおる", p.returncode == 0, p.stdout[-400:])
    ctx, pg = new_page(browser, base, storage=json.dumps(QUIET))
    pg.goto(base + R)
    info = pg.evaluate("""(function(){
      var W = window.KT_WORDS, out = {cats:{}, bad:[], dupIn:[], total: __kotoba.ALL.length, multi: 0};
      Object.keys(W).forEach(function(c){
        var a = W[c].split(' '), seen = {};
        out.cats[c] = a.length;
        a.forEach(function(w){ if(!/^[ぁ-ゖ][ぁ-ゖー]*$/.test(w)) out.bad.push(w); if(seen[w]) out.dupIn.push(c+':'+w); seen[w]=1; });
      });
      Object.keys(__kotoba.DICT).forEach(function(w){ if(__kotoba.DICT[w].length > 1) out.multi++; });
      return out; })()""")
    print("    語数 %d（2つの なかまの語 %d）" % (info["total"], info["multi"]))
    print("    " + "・".join("%s %d" % (pg.evaluate("__kotoba.CATS[%s]" % json.dumps(k)), v) for k, v in info["cats"].items()))
    check("3000語 いじょう（ちがう語）", info["total"] >= 3000, info["total"])
    check("ひらがな（と ー）だけ", not info["bad"], info["bad"][:10])
    check("同じ なかまの中で 重複なし", not info["dupIn"], info["dupIn"][:10])
    check("カテゴリ 17こ（社会・経済／教養・文化を追加）・どれも 40語 いじょう", len(info["cats"]) == 17 and min(info["cats"].values()) >= 40, info["cats"])
    check("おもな カテゴリは 100語 いじょう（たべもの・どうぶつ・どうぐ・ばしょ・しごと・あそび・ふく・くらし・しぜん・しょくぶつ）",
          all(info["cats"][k] >= 100 for k in ("tabemono", "doubutsu", "dougu", "basho", "shigoto", "asobi", "fuku", "kurashi", "shizen", "shokubutsu")))
    ng = pg.evaluate("['ばか','うんこ','おなら','しね','くそ','きちがい'].filter(function(w){ return __kotoba.DICT[w]; })")
    check("下品な語・さべつ語が ない（ぬきとり）", not ng, ng)
    gr = pg.evaluate("'いただきます ごちそうさま ありがとう ごめんなさい おはよう こんにちは こんばんは おやすみ さようなら ばいばい ただいま おかえり いってきます いってらっしゃい おめでとう よろしく すみません どういたしまして はじめまして'.split(' ').filter(function(w){ return __kotoba.DICT[w]; })")
    check("あいさつの19語は外した", not gr, gr)
    ad = pg.evaluate("['けいざい','けいやく','ばんしゃく','いちごいちえ','ねまわし','てつがく'].map(function(w){ return (__kotoba.DICT[w]||[]).join(',') + ':' + __kotoba.disp(w); })")
    check("大人の言葉（社会・教養）を追加・漢字表記", ad == ["shakai:経済", "shakai:契約", "kyouyou:晩酌", "kyouyou:一期一会", "kyouyou:根回し", "kyouyou:哲学"], ad)
    hy = pg.evaluate("['りんご','ごりら','でんしゃ','やぎ','こーひー','だいこん','すいか','みかん','あご','いちょう'].map(__kotoba.disp)")
    check("表記：漢字・カタカナ・ひらがな（大根・ゴリラ・電車・ヤギ・コーヒー・スイカ・みかん・顎・イチョウ）",
          hy == ["りんご", "ゴリラ", "電車", "ヤギ", "コーヒー", "大根", "スイカ", "みかん", "顎", "イチョウ"], hy)
    hr = pg.evaluate("['あめ','はし','きしゃ','もも','たこ','かき','さけ','ひ','おーい'].filter(function(w){ return __kotoba.disp(w) !== w; })")
    check("意味が分かれる語（あめ＝雨/飴・はし＝橋/箸・きしゃ・もも・たこ・かき・さけ…）は ひらがな表示", not hr, hr)
    # 表記の 機械検査そのものが まちがいを 見つけるか（build_words.py の check_hyouki を 取りだして 使う）
    import ast
    src = open(tool, encoding="utf-8").read()
    mod = ast.parse(src)
    keep = [n for n in mod.body if (isinstance(n, ast.FunctionDef) and n.name in ("kata", "hira", "check_hyouki"))
            or (isinstance(n, ast.Assign) and any(getattr(t, "id", "") in ("KANJI", "HY_OK") for t in n.targets)) or isinstance(n, ast.Import)]
    ns = {}
    exec(compile(ast.Module(body=keep, type_ignores=[]), tool, "exec"), ns)
    bad = {"だいこん": "大根x", "ごりら": "ゴリラー", "しょくぱん": "食パソ", "にんじん": "人蔘か", "たまねぎ": "玉ねぎ", "やぎ": "ヤギ", "あめ": "雨", "いぬ": "犬猫鼠"}
    found = ns["check_hyouki"](bad, {"あめ": ["tabemono", "shizen"]}, set())
    hit = sorted(set(w for e in found for w in bad if repr(w) in e))
    check("表記の 機械検査：読みと無関係な字・カタカナの不一致・2カテゴリで意味が分かれる語を 見つける", hit == sorted(["だいこん", "ごりら", "しょくぱん", "にんじん", "あめ", "いぬ"]), (hit, found))
    cov = pg.evaluate("(function(){ var n=0; __kotoba.ALL.forEach(function(w){ if(__kotoba.disp(w)!==w) n++; }); return [n, __kotoba.ALL.length]; })()")
    check("表記つきの語が 9割以上（%d / %d）" % tuple(cov), cov[0] >= cov[1] * 0.9, cov)
    # どの字からでも はじめられる（ふつうの字）
    heads = pg.evaluate("'あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわ'.split('').filter(function(h){ return __kotoba.candidates([h], [], {}).length < 5; })")
    check("清音の どの字からでも 5語 いじょう ある", not heads, heads)
    ctx.close()


def test_cpu(browser, base):
    print("[3] CPU は しばりに あう ことばを かえす・むずかしいは つづけにくい字で おわる")
    ctx, pg = new_page(browser, base, storage=json.dumps(QUIET))
    pg.goto(base + R)
    begin(pg)
    pg.evaluate("__kotoba.cpuAll(true)")
    res = pg.evaluate("""(function(){
      var K = __kotoba, bad = [], n = 0, heads = 'あかさたなはまやらわいきしちにひみりうくすつぬふむゆるえけせてねへめれおこそとのほもよろがざだば'.split('');
      var lists = [[], ['len3'], ['len4p'], ['len2'], ['nodaku'], ['daku'], ['cat:tabemono'], ['cat:doubutsu'], ['cat:dougu'], ['len3','cat:tabemono'], ['len4p','nodaku'], ['cat:basho','daku']];
      heads.forEach(function(h){ lists.forEach(function(l){
        var w = K.cpuChoose([h], l, {}, 'normal');
        if (w === null) { if (K.candidates([h], l, {}).length) bad.push('null:'+h+l); return; }
        n++;
        if (K.head(w) !== h || !K.fits(w, l) || K.tail(w) === 'ん') bad.push(h+':'+l.join('+')+':'+w);
      }); });
      return {bad: bad, n: n};
    })()""")
    check("CPU の ことばは 字・しばり・「ん」なしを みたす（%d とおり）" % res["n"], res["n"] > 300 and not res["bad"], res["bad"][:8])
    used = pg.evaluate("(function(){ var u={}; __kotoba.candidates(['ご'], [], {}).slice(0, 5).forEach(function(w){ u[w]=true; }); return u; })()")
    w = pg.evaluate("__kotoba.cpuChoose(['ご'], [], %s, 'normal')" % json.dumps(used))
    check("CPU は もう出た ことばを つかわない", w and w not in used, w)
    hard = pg.evaluate("""(function(){
      var K = __kotoba, sh = 0, sn = 0, k = 0;
      'かきくけこさしすせそたちつてとはひふへほまみむめも'.split('').forEach(function(h){
        for (var i = 0; i < 4; i++) {
          var a = K.cpuChoose([h], [], {}, 'hard'), b = K.cpuChoose([h], [], {}, 'normal');
          if (a && b) { sh += K.candidates([K.tail(a)], [], {}).length; sn += K.candidates([K.tail(b)], [], {}).length; k++; }
        }
      });
      return [sh / k, sn / k];
    })()""")
    check("むずかしい CPU は つづけにくい字で おわる（つぎの字の語数 平均 %.0f < ふつう %.0f）" % (hard[0], hard[1]), hard[0] < hard[1] * 0.5, hard)
    # CPU が つまったら かち
    pg.evaluate("__kotoba.stuckCPU()")
    pg.evaluate("__kotoba.say(__kotoba.answer())")
    pg.wait_for_selector("#end:not([hidden])")
    check("CPU が つまったら あなたの かち（演出）", pg.get_attribute("#end", "data-kind") == "win" and "勝ち" in pg.inner_text("#end") and st(pg)["win"])
    pg.click("#to-result")
    pg.wait_for_timeout(550)  # 結果が出た直後の タップは むし（連打よけ）
    pg.wait_for_selector("#scr-result:not([hidden])")
    pg.wait_for_timeout(550)  # 結果が出た直後の タップは むし（連打よけ）
    check("結果に「CPU に勝利」・実績「初勝利」", "勝利" in pg.inner_text("#res-score") and pg.locator('#new-badges [data-badge="win"]').count() == 1)
    ctx.close()


def test_play(browser, base):
    print("[4] プレイ：入力・電車が のびる・時間切れ・結果の 言葉の列")
    ctx, pg = new_page(browser, base)
    pg.goto(base + R)
    check("最初の1回は お手本が出る", pg.is_visible("#tut"))
    pg.wait_for_selector("#tut-actions:not([hidden])", timeout=15000)
    check("遊び方：列が のびる", pg.is_visible("#tk-car"))
    pg.click("#tut-skip")
    check("タイトル画面：難易度・審議/厳格・濁点の きまり（初期 中級・審議・寛容）",
          pg.get_attribute('[data-k="diff"][data-v="normal"]', "aria-pressed") == "true" and pg.get_attribute('[data-k="rule"][data-v="loose"]', "aria-pressed") == "true"
          and pg.get_attribute('[data-k="daku"][data-v="loose"]', "aria-pressed") == "true")
    begin(pg)
    s = st(pg)
    check("CPU から はじまる・ふつうは 15びょう・しばり 1つ", len(s["chain"]) == 1 and s["time"] == 15 and len(s["shibari"]) == 1 and pg.locator("#rail .car.cpu").count() == 1)
    box = pg.evaluate("[document.querySelector('#word').getBoundingClientRect().height, document.querySelector('#send').getBoundingClientRect().height, parseFloat(getComputedStyle(document.querySelector('#word')).fontSize)]")
    check("入力欄・決定ボタンが 大きい（高さ 60px いじょう・文字 24px いじょう）", box[0] >= 60 and box[1] >= 60 and box[2] >= 24, box)
    # カタカナで 入れても OK
    pg.evaluate("__kotoba.force(['free'])")
    pg.evaluate("__kotoba.forceNow(['free'])")
    ans = pg.evaluate("__kotoba.answer()")
    kata = pg.evaluate("%s.replace(/[ぁ-ゖ]/g, function(c){ return String.fromCharCode(c.charCodeAt(0)+0x60); })" % json.dumps(ans))
    type_word(pg, kata)
    my_turn(pg)
    s = st(pg)
    check("カタカナ入力 → ひらがなで 判定・電車が 1りょう のびる（あなた・CPU）", s["turns"] == 1 and ans in s["chain"] and pg.locator("#rail .car.you").count() == 1 and pg.locator("#rail .car.cpu").count() == 2, (kata, s))
    # はじめの字が ちがう → やりなおし
    pg.evaluate("__kotoba.forceNow(['free'])")
    type_word(pg, "ぬぬぬぬ" if "ぬ" not in s["opts"] else "ややや")
    check("はじめの字が ちがう → 負けずに メッセージ", not st(pg)["over"] and "で始まる言葉を" in pg.inner_text("#msg"))
    # 小さい字で おわる ことば
    pg.evaluate("__kotoba.setPrev('でんしゃ'); __kotoba.forceNow(['free'])")
    check("前の ことばが「でんしゃ」→「や」から", st(pg)["opts"] == ["や"] and pg.inner_text("#next-ch") == "や")
    type_word(pg, "やぎ")
    my_turn(pg)
    check("「やぎ」で つながる", st(pg)["turns"] == 2)
    for _ in range(3):
        my_turn(pg)
        pg.evaluate("__kotoba.say(__kotoba.answer())")
    my_turn(pg)
    t = st(pg)["turns"]
    check("つづけて つなげる（5ターン）", t == 5, t)
    shot(pg, "kotoba-play.png")
    # 時間切れ
    pg.evaluate("__kotoba.setTime(14.9)")
    pg.wait_for_selector("#end:not([hidden])", timeout=3000)
    check("時間切れで 負け（理由・使えた言葉の例）", st(pg)["lose"] == "time" and "時間切れ" in pg.inner_text("#end") and "が使えた" in pg.inner_text("#end-hint"))
    shot(pg, "kotoba-lose.png")
    pg.click("#to-result")
    pg.wait_for_timeout(550)  # 結果が出た直後の タップは むし（連打よけ）
    pg.wait_for_selector("#scr-result:not([hidden])")
    pg.wait_for_timeout(550)  # 結果が出た直後の タップは むし（連打よけ）
    chain = pg.locator("#chain .car")
    check("結果：つないだ 言葉の列（%d 語）を 表記＋読みで 見返せる" % chain.count(), chain.count() == len(st(pg)["chain"]) and "ヤギ" in pg.inner_text("#chain") and "やぎ" in pg.inner_text("#chain") and "電車" in pg.inner_text("#chain"))
    check("結果：5ターン・最長の言葉・共有文", pg.inner_text("#res-num").startswith("5") and "ターン つないだ" in pg.inner_text("#share-text") and "最長の言葉" in pg.inner_text("#share-text"))
    check("実績「5ターン」", pg.locator('#new-badges [data-badge="k5"]').count() == 1)
    pg.evaluate("document.querySelector('#chain').scrollIntoView({block:'start'}); window.scrollBy(0, -70)")
    pg.wait_for_timeout(200)
    shot(pg, "kotoba-result-chain.png")
    d = stored(pg)["games"]["kotoba"]["modes"]["normal"]
    check("記録の保存（ベスト・前回）", d["best"] == 5 and d["last"]["score"] == 5 and d["last"]["diff"] == "normal")
    pg.click("#again")
    check("もう一回で すぐ はじまる", pg.is_visible("#scr-play") and st(pg)["turns"] == 0 and not st(pg)["over"])
    pg.click("#quit")
    check("中断すると タイトル画面（ベスト 5ターン）", pg.is_visible("#scr-ready") and "5ターン" in pg.inner_text("#best-label"))
    ctx.close()


def test_lose_rules_in_play(browser, base):
    print("[5] プレイ中の まけ：ん・既出・しばり違反")
    for code, make in (("n", "__kotoba.state().opts[0] + 'かん'"), ("used", "null"), ("shibari", "null")):
        ctx, pg = new_page(browser, base, storage=json.dumps(QUIET))
        pg.goto(base + R)
        begin(pg)
        if code == "used":
            # 「こあら」が もう出た ことにして、まえを「たこ」に → 「こあら」
            pg.evaluate("__kotoba.setPrev('こあら'); __kotoba.setPrev('たこ'); __kotoba.forceNow(['free'])")
            type_word(pg, "こあら")
        elif code == "shibari":
            pg.evaluate("__kotoba.setPrev('たこ'); __kotoba.forceNow(['len2'])")
            type_word(pg, "こあら")
        else:
            pg.evaluate("__kotoba.setPrev('たこ'); __kotoba.forceNow(['free'])")
            type_word(pg, "こいん")
        pg.wait_for_selector("#end:not([hidden])", timeout=3000)
        check("まけ：%s" % {"n": "「ん」で おわる", "used": "もう出た ことば", "shibari": "しばり違反（2文字だけ に こあら）"}[code],
              st(pg)["lose"] == code and pg.get_attribute("#end", "data-kind") == "lose", (st(pg)["lose"], pg.inner_text("#end-why")))
        ctx.close()


def test_modes(browser, base):
    print("[6] ゆるい／きびしい・むずかしさ")
    ctx, pg = new_page(browser, base, storage=json.dumps(QUIET))
    pg.goto(base + R)
    begin(pg, diff="easy")
    s = st(pg)
    check("かんたん：20びょう・しばり 1つ（かるめ）", s["time"] == 20 and len(s["shibari"]) == 1 and s["shibari"][0] in ("free", "len3p", "nodaku", "cat:tabemono", "cat:doubutsu", "cat:dougu", "cat:kurashi"))
    # ゆるい：リストに ない ことば → しんぎちゅう
    pg.evaluate("__kotoba.setPrev('たこ'); __kotoba.forceNow(['free'])")
    type_word(pg, "こぴょぴょ")
    check("審議：辞書に ない → 「審議中」・時間が とまる", pg.is_visible("#judge") and "審議中" in pg.inner_text("#judge") and st(pg)["paused"])
    t0 = st(pg)["t"]
    pg.wait_for_timeout(400)
    check("しんぎ中は 時間が すすまない", abs(st(pg)["t"] - t0) < 0.01)
    shot(pg, "kotoba-judge.png")
    pg.click("#judge-no")
    check("「入力し直す」→ まだ あなたの番", not pg.is_visible("#judge") and st(pg)["phase"] == "you" and st(pg)["turns"] == 0)
    type_word(pg, "こぴょぴょ")
    pg.click("#judge-ok")
    my_turn(pg)
    check("「使う」→ 受け入れて つながる（点線の札）", st(pg)["turns"] == 1 and pg.locator("#rail .car.unk").count() == 1)
    pg.click("#quit")
    begin(pg, diff="hard", rule="strict")
    s = st(pg)
    check("上級：8秒・縛り 2つ（ちがう種類）", s["time"] == 8 and len(s["shibari"]) == 2 and len(set(x.split(":")[0][:3] for x in s["shibari"])) == 2, s["shibari"])
    pg.evaluate("__kotoba.setPrev('たこ'); __kotoba.forceNow(['free'])")
    type_word(pg, "こぴょぴょ")
    pg.wait_for_selector("#end:not([hidden])", timeout=3000)
    check("きびしい：リストに ない ことばは まけ", st(pg)["lose"] == "notinlist")
    pg.click("#to-result")
    pg.wait_for_timeout(550)  # 結果が出た直後の タップは むし（連打よけ）
    pg.click("#res-ready")
    pg.click('[data-k="daku"][data-v="exact"]')
    begin(pg)
    pg.evaluate("__kotoba.setPrev('りんご'); __kotoba.forceNow(['free'])")
    check("濁点 きっちり：「りんご」→「ご」だけ", st(pg)["opts"] == ["ご"])
    type_word(pg, "こあら")
    check("厳密：「こ」からは やりなおし", "で始まる言葉を" in pg.inner_text("#msg") and not st(pg)["over"])
    d = stored(pg)["games"]["kotoba"]["extra"]
    check("えらんだ 設定を 保存", d.get("diff") == "hard" and d.get("rule") == "strict" and d.get("daku") == "exact", d)
    ctx.close()


def test_broken_storage(browser, base):
    print("[7] localStorage が空・壊れている・使えない")
    cases = dict(BROKEN)
    cases["空"] = None
    cases["設定が へん"] = json.dumps({"games": {"kotoba": {"extra": {"diff": "zzz", "rule": 5, "daku": "?"}}}})
    for name, raw in cases.items():
        ctx, pg = new_page(browser, base, storage=raw)
        pg.goto(base + R)
        if pg.is_visible("#tut"):
            pg.click("#tut-skip")
        begin(pg)
        pg.evaluate("__kotoba.say(__kotoba.answer())")
        my_turn(pg)
        pg.evaluate("__kotoba.setTime(99)")
        pg.wait_for_selector("#end:not([hidden])", timeout=3000)
        pg.click("#to-result")
        pg.wait_for_timeout(550)  # 結果が出た直後の タップは むし（連打よけ）
        check("記録が %s でも 遊べて 保存できる" % name, stored(pg)["games"]["kotoba"]["modes"]["normal"]["best"] in (0, 1))
        ctx.close()
    ctx, pg = new_page(browser, base, init=NO_STORAGE)
    pg.goto(base + R)
    pg.click("#tut-skip")
    begin(pg)
    pg.evaluate("__kotoba.setTime(99)")
    pg.wait_for_selector("#end:not([hidden])", timeout=3000)
    pg.click("#to-result")
    pg.wait_for_timeout(550)  # 結果が出た直後の タップは むし（連打よけ）
    check("localStorage が使えなくても 遊べる", pg.is_visible("#chain"))
    ctx.close()


def test_widths(browser, base):
    print("[8] 幅 320 / 390 / 430：はみ出さない・入力が 画面に おさまる")
    for w, h in ((320, 568), (390, 844), (430, 932)):
        ctx, pg = new_page(browser, base, width=w, height=h, storage=json.dumps(QUIET))
        pg.goto(base + R)
        ok_ready = no_overflow(pg)
        begin(pg, diff="hard")
        for _ in range(4):
            pg.evaluate("__kotoba.say(__kotoba.answer())")
            my_turn(pg)
            if st(pg)["over"]:
                break
        boxes = pg.evaluate("""Array.from(document.querySelectorAll('#word, #send, #quit, #ask')).map(function(e){ var r=e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; })""")
        inside = all(b[0] >= 0 and b[2] <= w + 0.5 and b[3] <= min(h, 520) + 0.5 for b in boxes)  # キーボードが 出ても 見える 高さ
        ovf = pg.evaluate("""Array.from(document.querySelectorAll("#scr-play *")).filter(function(e){ return e.getBoundingClientRect().right > window.innerWidth + 0.5 && !e.closest("#rail-wrap"); }).map(function(e){ return e.tagName + "#" + e.id + "." + e.className; }).slice(0, 5)""")
        ok_play = no_overflow(pg) and inside
        if w == 320:
            shot(pg, "kotoba-play-320.png")
        pg.evaluate("__kotoba.setTime(99)")
        pg.wait_for_selector("#end:not([hidden])", timeout=3000)
        pg.click("#to-result")
        pg.wait_for_timeout(550)  # 結果が出た直後の タップは むし（連打よけ）
        ok_res = no_overflow(pg)
        check("幅 %d：はじめ・プレイ（入力・決定が 上の 520px に おさまる）・結果" % w, ok_ready and ok_play and ok_res, (ok_ready, ok_play, ok_res, boxes, ovf))
        ctx.close()


def test_settings_pwa(browser, base):
    print("[9] 設定・振動・ホーム画面用")
    ctx, pg = new_page(browser, base, storage=json.dumps({"tutorial": {"kotoba": True}}),
                      init="window.__vib=[]; navigator.vibrate=function(p){ window.__vib.push(p); return true; };")
    pg.goto(base + R)
    begin(pg)
    check("BGM が鳴る", pg.evaluate("HM.sound.isBgmPlaying()"))
    pg.evaluate("__kotoba.say(__kotoba.answer())")
    check("振動（対応端末）", pg.evaluate("window.__vib.length") >= 1)
    pg.click("#quit")
    pg.click("#open-settings")
    pg.click('[data-setting="cvd"]')
    check("色の見分けサポート：保存・html.cvd", stored(pg)["settings"]["cvd"] is True and pg.evaluate("document.documentElement.classList.contains('cvd')"))
    pg.click("#settings [data-close]")
    pwa_checks(pg, R)
    check("トップへのリンクがない", pg.locator("#home-link").count() == 0)
    common_checks(pg, "縛りしりとり")
    ctx.close()


def lose_now(pg):
    """いま すぐ まける（時間切れ）"""
    pg.evaluate("__kotoba.setTime(99)")
    pg.wait_for_selector("#end:not([hidden])", timeout=3000)


def test_records_by_diff(browser, base):
    print("[10] 記録は むずかしさ別（ベスト・前回・グラフ・共有文・トップ）・おわった後の「やめる」・入力の ゆれ")
    ctx, pg = new_page(browser, base, storage=json.dumps(QUIET))
    pg.goto(base + R)
    # かんたん：2ターン
    begin(pg, diff="easy")
    for _ in range(2):
        my_turn(pg)
        pg.evaluate("__kotoba.say(__kotoba.answer())")
    my_turn(pg)
    lose_now(pg)
    pg.click("#to-result")
    pg.wait_for_selector("#scr-result:not([hidden])")
    check("結果の グラフ見出しに 難易度", "初級" in pg.inner_text("#scr-result"))
    share = pg.inner_text("#share-text")
    check("共有文：難易度（初級）", "（初級）" in share, share)
    pg.wait_for_timeout(550)
    pg.click("#res-ready")
    check("タイトル画面：初級の ベスト 2ターン", "初級" in pg.inner_text("#best-label") and "2ターン" in pg.inner_text("#best-label"), pg.inner_text("#best-label"))
    # ふつうに かえると ふつうの 記録（まだ なし）
    pg.click('#kt-opts [data-k="diff"][data-v="normal"]')
    check("中級に かえると ベスト —", "中級" in pg.inner_text("#best-label") and "—" in pg.inner_text("#best-label"), pg.inner_text("#best-label"))
    # ふつう：0ターンで まけ → （おわりの まどの うらの）「やめる」でも 記録は のこす
    begin(pg)
    lose_now(pg)
    pg.evaluate("document.querySelector('#quit').click()")
    d = stored(pg)["games"]["kotoba"]["modes"]
    check("おわった後に「やめる」でも 記録・スタンプが のこる", d["normal"]["plays"] == 1 and d["normal"]["best"] == 0
          and "kotoba" in stored(pg)["stamps"][pg.evaluate("HM.today()")] and pg.is_visible("#scr-ready"))
    check("かんたん・ふつうが べつべつ", d["easy"]["best"] == 2 and d["easy"]["plays"] == 1 and ("hard" not in d or d["hard"]["plays"] == 0), d.keys())
    # もう一回 やめても 2回は 記録しない
    pg.click("#start"); pg.evaluate("__kotoba.fast(); __kotoba.noFocus()")
    pg.wait_for_function("__kotoba.state().phase === 'you'")
    pg.click("#quit")
    check("とちゅうで やめたら 記録しない", stored(pg)["games"]["kotoba"]["modes"]["normal"]["plays"] == 1)
    pg.click("#open-records")
    check("きろく：3つの むずかしさ（グラフ 3つ）", pg.locator("#records .rec-panel").count() == 3 and pg.locator("#records .spark").count() == 3)
    stt = pg.inner_text("#kt-stats").replace("\t", "").replace("\n", "")
    check("記録：通算の統計（勝率・つないだ言葉・最長の言葉）", "勝率（初級）" in stt and "通算でつないだ言葉2語" in stt and "最長の言葉" in stt, stt)
    pg.click("#records [data-close]")
    ctx.close()
    # 入力の ゆれ（全角の 波ダッシュは NFKC で ~ に なる）
    ctx, pg = new_page(browser, base, storage=json.dumps(QUIET))
    pg.goto(base + R)
    check("「すき～」「スキ〜」「すきｰ」→ すきー", all(pg.evaluate("__kotoba.toHira(%s)" % json.dumps(w)) == "すきー" for w in ["すき～", "スキ〜", "すきｰ", "すき~", " す き ー "]))
    ctx.close()


def test_migrate_old_records(browser, base):
    print("[11] hima.v1 からの引き継ぎ（むずかしさが まざった normal を わける）")
    hist = [{"score": 3, "d": "2026-12-10", "diff": "easy"}, {"score": 7, "d": "2026-12-11", "diff": "normal"},
            {"score": 1, "d": "2026-12-11", "diff": "hard"}, {"score": 5, "d": "2026-12-12", "diff": "easy"}]
    old = {"tutorial": {"kotoba": True}, "settings": {"se": False, "bgm": False},
           "games": {"kotoba": {"modes": {"normal": {"best": 9, "plays": 6, "last": hist[-1], "history": hist,
                                                     "daily": {"2026-12-01": 9, "2026-12-10": 3, "2026-12-11": 7, "2026-12-12": 5}}},
                                "extra": {"diff": "easy"}}, "tower": {"modes": {"normal": {"best": 3}}}},
           "stamps": {"2026-12-12": ["tower", "kotoba"], "2026-12-01": ["tower"]}, "badges": {"kotoba": {"k5": "2026-12-12"}, "tower": {"t10": "2026-12-01"}}}
    ctx, pg = new_page(browser, base, legacy=json.dumps(old), init="HM_FAKE=1")
    pg.goto(base + R)
    m = pg.evaluate("({e: HM.store.modeStats('kotoba','easy'), n: HM.store.modeStats('kotoba','normal'), h: HM.store.modeStats('kotoba','hard')})")
    d = stored(pg)
    check("引き継ぎ：このゲームの分だけ（記録・実績・スタンプ）", list(d["games"].keys()) == ["kotoba"] and d["badges"] == {"kotoba": {"k5": "2026-12-12"}}
          and d["stamps"] == {"2026-12-12": ["kotoba"]} and d["from"] == "hima.v1", d)
    check("hima.v1 は残す", stored(pg, "hima.v1")["games"]["tower"]["modes"]["normal"]["best"] == 3)
    check("初級：ベスト5・2回・前回5", m["e"]["best"] == 5 and m["e"]["plays"] == 2 and m["e"]["last"]["score"] == 5, m["e"])
    check("上級：ベスト1・1回", m["h"]["best"] == 1 and m["h"]["plays"] == 1)
    check("中級：ベスト9（履歴に ない 古い ベスト）・のこりの 回数", m["n"]["best"] == 9 and m["n"]["plays"] == 3 and m["n"]["daily"].get("2026-12-01") == 9, m["n"])
    check("日ごと：12/10 と 12/12 は 初級へ", m["e"]["daily"] == {"2026-12-10": 3, "2026-12-12": 5} and "2026-12-10" not in m["n"]["daily"], (m["e"]["daily"], m["n"]["daily"]))
    check("タイトル画面：初級の ベスト 5", "5ターン" in pg.inner_text("#best-label"))
    shot(pg, "kotoba-start.png")
    # 2回 読みこんでも かわらない
    pg.evaluate("HM.store.save(); HM.store.reload()")
    m2 = pg.evaluate("HM.store.modeStats('kotoba','easy').plays")
    check("もう一度 読んでも 同じ", m2 == 2)
    ctx.close()


def test_landscape(browser, base):
    print("[12] 横向き（844×390）・キーボードが出た高さ（844×250）でも 入力欄が はみ出さない")
    for w, h in ((844, 390), (844, 250), (667, 375)):
        ctx, pg = new_page(browser, base, width=w, height=h, storage=json.dumps(QUIET))
        pg.goto(base + R)
        begin(pg, diff="hard")
        boxes = pg.evaluate("""Array.from(document.querySelectorAll('#word, #send, #next-ch')).map(function(e){ var r=e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; })""")
        inside = all(b[0] >= 0 and b[2] <= w + 0.5 and b[1] >= 0 and b[3] <= h + 0.5 for b in boxes)
        vis = pg.evaluate("(function(){ var r=document.querySelector('#word').getBoundingClientRect(); var e=document.elementFromPoint(r.left+r.width/2, r.top+r.height/2); return e && e.id; })()")
        check("横 %d×%d：入力欄・決定・始まりの字が 画面内（入力欄が 押せる）" % (w, h), inside and vis == "word" and no_overflow(pg), (boxes, vis))
        if (w, h) == (844, 390):
            shot(pg, "kotoba-play-landscape.png")
        ctx.close()


def main():
    srv, base = start_server()
    t0 = time.time()
    only = [a for a in sys.argv[1:] if not a.startswith("--")]
    tests = [test_rules, test_wordlist, test_cpu, test_play, test_lose_rules_in_play, test_modes, test_broken_storage, test_widths, test_settings_pwa, test_records_by_diff, test_migrate_old_records, test_landscape]
    with sync_playwright() as p:
        browser = p.chromium.launch()
        for t in tests:
            if only and not any(o in t.__name__ for o in only):
                continue
            t(browser, base)
        browser.close()
    srv.shutdown()
    sys.exit(helpers.summary(t0))


if __name__ == "__main__":
    main()

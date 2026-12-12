"""単語リストを検査して js/words.js を作る: python3 tools/build_words.py
words/*.txt（1ファイル＝1カテゴリ。# の行はコメント、語は空白区切り）を読む。
検査：ひらがな（と のばし棒）だけ・はじめの字・重複なし・カテゴリごとの語数。問題があれば止まる。"""
import glob, json, os, re, sys, collections
HERE = os.path.dirname(os.path.abspath(__file__))
ORDER = ["tabemono", "doubutsu", "shokubutsu", "norimono", "shizen", "karada", "dougu", "basho", "iro", "shigoto", "asobi", "fuku", "hito", "gyouji", "kurashi"]
NAMES = {"tabemono": "たべもの", "doubutsu": "どうぶつ", "shokubutsu": "しょくぶつ", "norimono": "のりもの", "shizen": "しぜん", "karada": "からだ",
         "dougu": "どうぐ", "basho": "ばしょ", "iro": "いろ", "shigoto": "しごと", "asobi": "あそび", "fuku": "ふく", "hito": "ひと",
         "gyouji": "ぎょうじ", "kurashi": "くらし"}
OK = re.compile(r"^[ぁ-ゖ][ぁ-ゖー]*$")
# 入れては いけない ことば（下品・さべつ・こわい ことば など）。1つでも あれば 止まる
NG = set("""ばか あほ まぬけ くず しね ころす ころし うんこ うんち おなら くそ ちんちん ちんこ おっぱい きんたま おしり けつ
きちがい めくら つんぼ おし びっこ かたわ こじき どかた ひにん とさつ やくざ ぼうりょく さつじん しけい じさつ どろぼう
ぶす でぶ はげ ちび のろま ぐず へんたい えっち せっくす たばこ まやく かくせいざい ばくだん てっぽう けんじゅう""".split())
BAD_HEAD = set("ぁぃぅぇぉっゃゅょゎゕゖんをー")
errors = []
DOUON = set(w for l in open(os.path.join(HERE, "words", "_douon.txt"), encoding="utf-8") if not l.startswith("#") for w in l.split())
multi = collections.defaultdict(list)
seen = {}
cats = collections.OrderedDict()
for key in ORDER:
    path = os.path.join(HERE, "words", key + ".txt")
    words = []
    for ln, line in enumerate(open(path, encoding="utf-8"), 1):
        if line.lstrip().startswith("#"):
            continue
        for w in line.split():
            if not OK.match(w):
                errors.append("%s:%d ひらがな以外 %r" % (key, ln, w))
                continue
            if w[0] in BAD_HEAD:
                errors.append("%s:%d はじめの字が おかしい %r" % (key, ln, w))
            if w in NG:
                errors.append("%s:%d 入れない ことば %r" % (key, ln, w))
            if "ーー" in w:
                errors.append("%s:%d のばし棒が つづく %r" % (key, ln, w))
            if w in seen:
                if w not in DOUON or key in multi[w]:
                    errors.append("%s:%d 重複 %r（%s と）" % (key, ln, w, seen[w]))
                    continue
            else:
                seen[w] = key
            multi[w].append(key)
            words.append(w)
    cats[key] = words
total = len(seen)
for w in DOUON:
    if len(multi[w]) < 2: errors.append("同音リストの %r が 2つの カテゴリに ない" % w)
for k, v in cats.items():
    print("%-6s %4d" % (NAMES[k], len(v)))
print("合計（ちがう語）", total, "／ 2カテゴリの語", sum(1 for w in multi if len(multi[w]) > 1))
if errors:
    print("\n".join(errors))
    sys.exit(1)
if "--check" in sys.argv:
    sys.exit(0)
out = os.path.join(HERE, "..", "js", "words.js")
os.makedirs(os.path.dirname(out), exist_ok=True)
with open(out, "w", encoding="utf-8") as f:
    f.write("/* ③ ことばつなぎの 単語リスト（tools/build_words.py が tools/words/*.txt から作る。直接 書きかえない） */\n")
    f.write("window.KT_CATS = %s;\n" % json.dumps([[k, NAMES[k]] for k in ORDER], ensure_ascii=False))
    f.write("window.KT_WORDS = {\n")
    f.write(",\n".join('  %s: "%s"' % (k, " ".join(v)) for k, v in cats.items()))
    f.write("\n};\n")
print("wrote", os.path.relpath(out))

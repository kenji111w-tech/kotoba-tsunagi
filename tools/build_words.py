"""単語リストを検査して js/words.js を作る: python3 tools/build_words.py
words/*.txt（1ファイル＝1カテゴリ。# の行はコメント、語は空白区切り）を読む。
検査：ひらがな（と のばし棒）だけ・はじめの字・重複なし・カテゴリごとの語数。問題があれば止まる。"""
import glob, json, os, re, sys, collections
HERE = os.path.dirname(os.path.abspath(__file__))
ORDER = ["tabemono", "doubutsu", "shokubutsu", "norimono", "shizen", "karada", "dougu", "basho", "iro", "shigoto", "asobi", "fuku", "hito", "gyouji", "kurashi", "shakai", "kyouyou"]
NAMES = {"tabemono": "食べ物", "doubutsu": "動物", "shokubutsu": "植物", "norimono": "乗り物", "shizen": "自然", "karada": "体",
         "dougu": "道具", "basho": "場所", "iro": "色", "shigoto": "仕事", "asobi": "遊び", "fuku": "服", "hito": "人",
         "gyouji": "行事", "kurashi": "暮らし", "shakai": "社会・経済", "kyouyou": "教養・文化"}
# 表記（漢字・カタカナ）：words/hyouki/*.txt と、カテゴリの ファイルの「よみ:表記」。K はカタカナ。
# 書いていない語で「ー」や小さい母音（ぁぃぅぇぉ）・ゔ を含む語は 自動で カタカナ。それ以外は ひらがなのまま。
def kata(w):
    return "".join(chr(ord(c) + 0x60) if "ぁ" <= c <= "ゖ" else c for c in w)
HYOUKI = {}
hy_err = []
def add_hy(w, h, where):
    h = kata(w) if h == "K" else h
    if not h or h == w:
        return
    if w in HYOUKI and HYOUKI[w] != h:
        return  # 同じ よみで ちがう 表記（同音）は 先の ものを つかう
    HYOUKI[w] = h
for path in sorted(glob.glob(os.path.join(HERE, "words", "hyouki", "*.txt"))):
    for ln, line in enumerate(open(path, encoding="utf-8"), 1):
        if line.lstrip().startswith("#"):
            continue
        for tok in line.split():
            if ":" not in tok:
                hy_err.append("%s:%d 表記の形が おかしい %r" % (os.path.basename(path), ln, tok)); continue
            w, h = tok.split(":", 1)
            add_hy(w, h, path)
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
            if ":" in w:
                w, h = w.split(":", 1)
                add_hy(w, h, path)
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
AUTO = re.compile(r"[ーぁぃぅぇぉゔ]")
for w in list(HYOUKI):
    if w not in seen:
        hy_err.append("表記だけ あって リストに ない語 %r" % w)
for w in seen:
    if w not in HYOUKI and AUTO.search(w):
        HYOUKI[w] = kata(w)
errors += hy_err
print("表記つき", len(HYOUKI), "／ ひらがなのまま", total - len(HYOUKI))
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
    f.write("/* 縛りしりとりの 単語リスト（tools/build_words.py が tools/words/*.txt から作る。直接 書きかえない） */\n")
    f.write("window.KT_CATS = %s;\n" % json.dumps([[k, NAMES[k]] for k in ORDER], ensure_ascii=False))
    f.write("window.KT_WORDS = {\n")
    f.write(",\n".join('  %s: "%s"' % (k, " ".join(v)) for k, v in cats.items()))
    f.write("\n};\n")
    f.write("window.KT_HYOUKI = %s;\n" % json.dumps(dict(sorted(HYOUKI.items())), ensure_ascii=False, separators=(",", ":")))
print("wrote", os.path.relpath(out))

"""Build data/jmdict-common.js from a jmdict-simplified "eng-common" zip.

usage: python -I build_dict.py <jmdict-eng-common-*.json.zip> <output.js>
"""
import json
import sys
import zipfile

SKIP = {"sK", "sk", "rK", "rk", "oK", "ok", "iK", "ik"}

with zipfile.ZipFile(sys.argv[1]) as z:
    src = json.loads(z.read(z.namelist()[0]))


def forms(items):
    return [i["text"] for i in items if not SKIP & set(i["tags"])]


words = []
for w in src["words"]:
    senses = []
    for s in w["sense"][:4]:
        senses.append([
            s["partOfSpeech"],
            "; ".join(g["text"] for g in s["gloss"][:3]),
            1 if "uk" in s["misc"] else 0,
        ])
    words.append([forms(w["kanji"]), forms(w["kana"]), senses])

with open(sys.argv[2], "w", encoding="utf-8", newline="\n") as f:
    f.write("/* JMdict (c) EDRDG, CC BY-SA 4.0. Built from jmdict-simplified %s. */\n" % src["version"])
    f.write("window.JMDICT=")
    json.dump(words, f, ensure_ascii=False, separators=(",", ":"))
    f.write(";\n")
print(len(words), "words")

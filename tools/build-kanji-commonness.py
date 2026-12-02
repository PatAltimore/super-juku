"""Adds `common` to each kanji in data/n2-kanji.json: how common the kanji is,
used to sort the レッスン chart from most to least common.

The score counts the words of the JLPT vocabulary lists (data/jlpt-vocab.json)
that are written with the kanji, a word of an easier level counting for more
(N5 five points ... N1 one point), so a kanji in many everyday words scores high.

Usage:
  python tools/build-kanji-commonness.py
"""
import json
import os
import re

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
KANJI = os.path.join(ROOT, "data", "n2-kanji.json")
VOCAB = os.path.join(ROOT, "data", "jlpt-vocab.json")

score = {}
with open(VOCAB, encoding="utf-8") as handle:
    vocab = json.load(handle)
for level, keys in vocab.items():
    for key in keys:
        for ch in set(re.findall(r"[㐀-鿿]", key.split("|")[0])):
            score[ch] = score.get(ch, 0) + int(level)

with open(KANJI, encoding="utf-8", newline="") as handle:
    raw = handle.read()
items = json.loads(raw)
for item in items:
    item["common"] = score.get(item["kanji"], 0)

text = json.dumps(items, indent=2, ensure_ascii=False)
if raw.endswith("\n"):
    text += "\n"
if "\r\n" in raw:
    text = text.replace("\n", "\r\n")
with open(KANJI, "w", encoding="utf-8", newline="") as handle:
    handle.write(text)
print(len(items), "kanji scored")

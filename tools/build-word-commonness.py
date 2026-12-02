"""Builds data/word-commonness.json: a score for how common each word of the
JLPT vocabulary lists (data/jlpt-vocab.json) is, used to sort terms in レッスン
and 編集 from most to least common.

The score comes from how often the word occurs in a word-frequency list built
from Japanese drama, anime and film subtitles
(iveskins/japanese-subtitles-word-frequency-list, MIT, word_freq_report.txt):
100 + 100 * log10(count), taking the larger of the count of the written form
and half the count of its reading as a word (the list often writes words in
kana; readings that are particles or auxiliaries are not counted). A word the list does
not have is ranked after all of those, by an estimate: JLPT level (N5 = 50 ...
N1 = 10), plus 5 if JMdict marks it common (JMdict, CC BY-SA 4.0, EDRDG, in the
jmdict-simplified JSON form).

Usage:
  python tools/build-word-commonness.py jmdict-eng.json word_freq_report.txt
"""
import json
import math
import os
import re
import sys

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
KANJI = re.compile(r"[㐀-鿿]")


def main(dictionary, frequencies):
    with open(os.path.join(ROOT, "data", "jlpt-vocab.json"), encoding="utf-8") as handle:
        vocab = json.load(handle)
    with open(dictionary, encoding="utf-8") as handle:
        jm = json.load(handle)

    counts = {}
    kana_counts = {}  # counts of readings that are words in their own right
    tab, newline = chr(9), chr(10)
    with open(frequencies, encoding="utf-8-sig") as handle:
        for line in handle:
            fields = line.rstrip(newline).split(tab)
            if len(fields) >= 7 and fields[0].isdigit():
                count = int(fields[0])
                counts[fields[1]] = max(counts.get(fields[1], 0), count)
                # Not particles, auxiliaries and the like: they share a kana
                # spelling with many words.
                pos = fields[6].split(",")
                if not any(p in ("prt", "aux", "aux-v", "aux-adj", "conj", "int", "pn", "cop", "exp") for p in pos):
                    if any(p.startswith(("n", "v", "adj", "adv")) for p in pos):
                        kana_counts[fields[1]] = max(kana_counts.get(fields[1], 0), count)

    # (written, reading) pairs JMdict marks common.
    common = set()
    for entry in jm["words"]:
        for kana in entry["kana"]:
            if kana["common"]:
                common.add(f"{kana['text']}|{kana['text']}")
            for kanji in entry["kanji"]:
                if kanji["common"] or kana["common"]:
                    if kana["appliesToKanji"] == ["*"] or kanji["text"] in kana["appliesToKanji"]:
                        common.add(f"{kanji['text']}|{kana['text']}")

    def score(level, key):
        written, reading = key.split("|")
        count = counts.get(written, 0)
        # Subtitles often write a word in kana: half the count of its reading
        # counts too.
        if written != reading:
            count = max(count, kana_counts.get(reading, 0) // 2)
        if count:
            return round(100 + 100 * math.log10(count))
        return int(level) * 10 + (5 if key in common else 0)

    out = {}
    for level, keys in vocab.items():
        for key in keys:
            # A word on several lists counts at its easiest level.
            out[key] = max(out.get(key, 0), score(level, key))

    path = os.path.join(ROOT, "data", "word-commonness.json")
    with open(path, "w", encoding="utf-8", newline="") as handle:
        json.dump(out, handle, ensure_ascii=False, separators=(",", ":"))
        handle.write("\n")
    print(len(out), "words,", os.path.getsize(path), "bytes")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])

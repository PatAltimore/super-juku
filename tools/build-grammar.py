"""Builds data/grammar.json, the N3文法 and N2文法 decks, from the grammar lists of
hanabira.org (tristcoil/hanabira.org-japanese-content, CC BY 4.0):
grammar_json/grammar_ja_N3_full_alphabetical_0001.json and the N2 file.

Usage:
  python tools/build-grammar.py n3.json n2.json

Each pattern keeps its short meaning, how it attaches (formation), the longer
explanation and the example sentences with their translations. The romaji in
titles and examples is dropped.
"""
import json
import os
import re
import sys

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
# A closing bracket group written only in latin letters: the title's romaji.
ROMAJI = re.compile(r"\s*[(（][A-Za-z0-9ōūāēīŌŪ\s,.'’~～〜…\-/・+;:!?\[\]]*[)）]\s*$")


def clean(text):
    return re.sub(r"\s+", " ", str(text or "")).strip()


def front_of(title):
    title = clean(title)
    stripped = ROMAJI.sub("", title).strip()
    return stripped or title


def build(path):
    with open(path, encoding="utf-8") as handle:
        entries = json.load(handle)
    out, seen = [], set()
    for entry in entries:
        front = front_of(entry.get("title"))
        meaning = clean(entry.get("short_explanation"))
        if not front or not meaning:
            continue
        if front in seen:  # the same pattern in a second sense
            number = 2
            while f"{front} ({number})" in seen:
                number += 1
            front = f"{front} ({number})"
        seen.add(front)
        out.append(
            {
                "front": front,
                "meaning": meaning,
                "formation": clean(entry.get("formation")),
                "explanation": clean(entry.get("long_explanation")),
                "examples": [
                    {"jp": clean(x.get("jp")), "en": clean(x.get("en"))}
                    for x in entry.get("examples", [])
                    if clean(x.get("jp"))
                ],
            }
        )
    return out


def main(n3, n2):
    data = {"N3": build(n3), "N2": build(n2)}
    path = os.path.join(ROOT, "data", "grammar.json")
    with open(path, "w", encoding="utf-8", newline="") as handle:
        json.dump(data, handle, ensure_ascii=False, separators=(",", ":"))
        handle.write("\n")
    for level, items in data.items():
        print(level, len(items), "patterns")
    print(os.path.getsize(path), "bytes")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])

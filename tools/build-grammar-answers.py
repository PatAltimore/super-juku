"""Builds data/grammar-answers.json, the short everyday translations accepted when
a grammar pattern's meaning is typed, from tools/grammar-answers.txt.

Each line of that file is "<number> answer; answer; ...", where the number is the
pattern's position in data/grammar.json (N3 first, then N2, counting from 1).

Usage:
  python tools/build-grammar-answers.py
"""
import json
import os

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")


def main():
    with open(os.path.join(ROOT, "data", "grammar.json"), encoding="utf-8") as handle:
        grammar = json.load(handle)
    patterns = [(level, e["front"]) for level in ("N3", "N2") for e in grammar[level]]
    lines = {}
    with open(os.path.join(ROOT, "tools", "grammar-answers.txt"), encoding="utf-8") as handle:
        for line in handle:
            if line.strip():
                number, answers = line.strip().split(" ", 1)
                lines[int(number)] = [a.strip() for a in answers.split(";") if a.strip()]
    assert sorted(lines) == list(range(1, len(patterns) + 1)), "one line per pattern"
    out = {"N3": {}, "N2": {}}
    for number, (level, front) in enumerate(patterns, 1):
        out[level][front] = lines[number]
    with open(os.path.join(ROOT, "data", "grammar-answers.json"), "w", encoding="utf-8", newline="") as handle:
        json.dump(out, handle, ensure_ascii=False, separators=(",", ":"))
        handle.write("\n")
    print(len(patterns), "patterns")


if __name__ == "__main__":
    main()

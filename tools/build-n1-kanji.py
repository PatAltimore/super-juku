"""Builds data/n1-kanji.json, the built-in N1漢字 deck, in the same shape as the N2
deck: readings and meanings, a verb or adjective written with the kanji, a noun
that is the kanji alone, and how common the kanji is.

Sources:
  - the JLPT N1 kanji list (CC BY, Jonathan Waller / tanos.co.uk), as CSV with a
    "Kanji" header: Bluskyo/JLPT_Vocabulary data/kanji/parsedData/n1_kanji.csv
  - KANJIDIC2 (CC BY-SA 4.0, EDRDG) for readings and English meanings
  - JMdict (CC BY-SA 4.0, EDRDG), in the jmdict-simplified JSON form, for the
    words and nouns

Usage:
  python tools/build-n1-kanji.py n1_kanji.csv kanjidic2.xml.gz jmdict-eng.json

`num` is 1,000,000 plus the character's code point. The offset keeps N1 progress
apart from N2's (whose `num` is the bare code point), so each deck can be reset
on its own, here and when devices sync.
"""
import gzip
import json
import os
import re
import sys
import xml.etree.ElementTree as ET

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
N1_BASE = 1000000
MAX_MEANINGS = 5
MAX_SENSES = 2
MAX_GLOSSES = 3
MAX_GLOSS_LENGTH = 40

# Hiragana to romaji (Hepburn, long vowels written out), for typed readings.
ROMAJI = dict(
    zip(
        "あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわをんがぎぐげござじずぜぞだぢづでどばびぶべぼぱぴぷぺぽ",
        "a i u e o ka ki ku ke ko sa shi su se so ta chi tsu te to na ni nu ne no ha hi fu he ho ma mi mu me mo ya yu yo "
        "ra ri ru re ro wa wo n ga gi gu ge go za ji zu ze zo da ji zu de do ba bi bu be bo pa pi pu pe po".split(),
    )
)
SMALL_Y = {"ゃ": "a", "ゅ": "u", "ょ": "o"}
SMALL_VOWEL = {"ぁ": "a", "ぃ": "i", "ぅ": "u", "ぇ": "e", "ぉ": "o"}


def romaji(text):
    kana = "".join(chr(ord(c) - 0x60) if "ァ" <= c <= "ヶ" else c for c in text)
    out, double = [], False
    for ch in kana:
        if ch == "っ":
            double = True
            continue
        if ch in SMALL_Y and out and out[-1].endswith("i"):
            stem = out[-1][:-1]
            glide = "" if stem in ("sh", "ch", "j") else "y"
            out[-1] = stem + glide + SMALL_Y[ch]
            continue
        if ch in SMALL_VOWEL and out:
            out[-1] = out[-1][:-1] + SMALL_VOWEL[ch]
            continue
        if ch == "ー" and out:
            out[-1] += out[-1][-1]
            continue
        part = ROMAJI.get(ch, ch)
        if double and part[:1].isalpha():
            part = ("t" if part.startswith("ch") else part[0]) + part
        double = False
        out.append(part)
    return "".join(out)


def kanjidic(path):
    with gzip.open(path) as handle:
        root = ET.parse(handle).getroot()
    return {c.findtext("literal"): c for c in root.iter("character")}


def kun_display(text):
    # KANJIDIC2 marks okurigana with "." and affixes with "-": す.べる -> す(べる)
    return re.sub(r"^([^.]*)\.(.*)$", r"\1(\2)", text.replace("-", ""))


def meaning_of(entry, wanted):
    glosses = []
    for sense in [s for s in entry["sense"] if wanted(s["partOfSpeech"])][:MAX_SENSES]:
        for gloss in sense["gloss"]:
            if len(glosses) >= MAX_GLOSSES:
                break
            text = re.sub(r"\s*[;,]\s*", " / ", gloss["text"])
            if len(text) > MAX_GLOSS_LENGTH and glosses:
                continue
            if text not in glosses:
                glosses.append(text)
    return ", ".join(glosses)


def verb_or_adjective(pos):
    return any(p.startswith("v") or p == "adj-i" for p in pos) and not all(p in ("vs", "vt", "vi", "n") for p in pos)


def noun(pos):
    return "n" in pos


def index(dictionary, wanted):
    """"written|reading" -> the first JMdict entry with a sense of that kind."""
    pairs = {}
    for entry in dictionary["words"]:
        if not any(wanted(s["partOfSpeech"]) for s in entry["sense"]):
            continue
        for kanji in entry["kanji"]:
            for kana in entry["kana"]:
                if "*" in kana["appliesToKanji"] or kanji["text"] in kana["appliesToKanji"]:
                    pairs.setdefault(f'{kanji["text"]}|{kana["text"]}', entry)
    return pairs


def main(list_path, dic_path, jmdict_path):
    with open(list_path, encoding="utf-8-sig") as handle:
        wanted = [line.strip() for line in handle.read().splitlines()[1:] if line.strip()]
    with open(os.path.join(ROOT, "data", "n2-kanji.json"), encoding="utf-8") as handle:
        n2 = {item["kanji"] for item in json.load(handle)}
    with open(os.path.join(ROOT, "data", "jlpt-vocab.json"), encoding="utf-8") as handle:
        vocab = json.load(handle)
    with open(jmdict_path, encoding="utf-8") as handle:
        dictionary = json.load(handle)
    entries = kanjidic(dic_path)
    words, nouns = index(dictionary, verb_or_adjective), index(dictionary, noun)

    score = {}  # as tools/build-kanji-commonness.py
    for level, keys in vocab.items():
        for key in keys:
            for ch in set(re.findall(r"[㐀-鿿]", key.split("|")[0])):
                score[ch] = score.get(ch, 0) + int(level)

    out, missing = [], []
    for kanji in dict.fromkeys(wanted):
        if kanji in n2:
            continue
        body = entries.get(kanji)
        if body is None:
            missing.append(kanji)
            continue
        on = [r.text for r in body.iter("reading") if r.get("r_type") == "ja_on"]
        kun = [kun_display(r.text) for r in body.iter("reading") if r.get("r_type") == "ja_kun"]
        meanings = [m.text for m in body.iter("meaning") if m.get("m_lang") is None]
        item = {
            "num": N1_BASE + ord(kanji),
            "kanji": kanji,
            "onyomi": "、 ".join(on),
            "onyomiRomaji": ", ".join(romaji(r) for r in on),
            "kunyomi": "、 ".join(dict.fromkeys(kun)),
            "kunyomiRomaji": ", ".join(romaji(r) for r in dict.fromkeys(kun)),
            "meaning": ", ".join(meanings[:MAX_MEANINGS]),
        }
        # the verb or adjective: the kanji plus one of its kunyomi okurigana
        for reading in kun:
            match = re.match(r"^([^()]+)\(([^()]+)\)$", reading)
            if not match:
                continue
            stem, okurigana = match.groups()
            entry = words.get(f"{kanji}{okurigana}|{stem}{okurigana}")
            if entry and meaning_of(entry, verb_or_adjective):
                item.update(word=kanji + okurigana, wordReading=stem + okurigana, wordMeaning=meaning_of(entry, verb_or_adjective))
                break
        # the noun: the kanji alone, read as a kunyomi
        for reading in kun:
            if "(" in reading:
                continue
            entry = nouns.get(f"{kanji}|{reading}")
            if entry and meaning_of(entry, noun):
                item.update(noun=kanji, nounReading=reading, nounMeaning=meaning_of(entry, noun))
                break
        item["common"] = score.get(kanji, 0)
        out.append(item)

    with open(os.path.join(ROOT, "data", "n1-kanji.json"), "w", encoding="utf-8", newline="") as handle:
        json.dump(out, handle, ensure_ascii=False, separators=(",", ":"))
        handle.write("\n")
    print(len(wanted), "listed;", len(out), "kanji,", sum("word" in k for k in out), "words,", sum("noun" in k for k in out), "nouns")
    print("not in KANJIDIC2:", "".join(missing) or "none")


if __name__ == "__main__":
    main(*sys.argv[1:4])

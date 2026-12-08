# Data Sources and Licensing

The application code is licensed under the MIT License (see `LICENSE`).
The generated deck `data/n2-kanji.json` is a separate work derived from the
sources below and is licensed under
[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) because it
incorporates KANJIDIC2 and JMdict material.

## KANJIDIC2

Readings (on'yomi, kun'yomi) and English meanings come from the
[KANJIDIC2](https://www.edrdg.org/wiki/index.php/KANJIDIC_Project) file,
copyright the [Electronic Dictionary Research and Development Group](https://www.edrdg.org/),
used under the [Creative Commons Attribution-ShareAlike Licence (V4.0)](https://creativecommons.org/licenses/by-sa/4.0/).
See the EDRDG [licence statement](https://www.edrdg.org/edrdg/licence.html).
Romaji forms were generated from the kana readings. Kun'yomi okurigana were
reformatted from KANJIDIC2's `.` notation to parentheses, and at most five
meanings are kept per kanji.

## JMdict

The verb or adjective shown for many kanji (`word`, `wordReading`,
`wordMeaning`) comes from [JMdict](https://www.edrdg.org/wiki/index.php/JMdict-EDICT_Dictionary_Project),
copyright the [Electronic Dictionary Research and Development Group](https://www.edrdg.org/),
used under the same [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) licence
(see the EDRDG [licence statement](https://www.edrdg.org/edrdg/licence.html)). The data was
read from the [jmdict-simplified](https://github.com/scriptin/jmdict-simplified) JSON conversion.
Each word is the kanji plus one of its kun'yomi okurigana forms, kept only when JMdict
lists it as a verb or i-adjective with that written form and reading; up to three
English glosses are kept.

## JLPT N2 kanji list

Which kanji belong to N2 comes from the JLPT N2 kanji list published at
[tanos.co.uk/jlpt](https://www.tanos.co.uk/jlpt/) by Jonathan Waller, licensed
[Creative Commons Attribution](https://creativecommons.org/share-your-work/cclicenses/). The list was obtained
from the CSV conversion in
[Bluskyo/JLPT_Vocabulary](https://github.com/Bluskyo/JLPT_Vocabulary)
(`data/kanji/parsedData/n2_kanji.csv`). The JLPT has not published official
kanji lists since 2010, so this list is a community reconstruction.

## JLPT N1 deck

The N1漢字 deck (`data/n1-kanji.json`) is built the same way by
`tools/build-n1-kanji.py`: the kanji list is `n1_kanji.csv` from the same
Bluskyo/JLPT_Vocabulary conversion of the tanos.co.uk lists (CC BY, Jonathan
Waller), readings and meanings are from KANJIDIC2, and the verbs, adjectives and
nouns from JMdict (both CC BY-SA 4.0, EDRDG).

## Regenerating the deck

```text
npm i wanakana@5.3.1
node tools/build-kanji-data.mjs n2_kanji.csv kanjidic2.xml.gz > data/n2-kanji.json
node tools/build-kanji-words.mjs data/n2-kanji.json jmdict-eng.json > words.json && mv words.json data/n2-kanji.json
```

Words added to a custom deck with 用語を追加 are also JMdict entries, looked up live
through the [Jotoba](https://jotoba.de) search API; the same copyright and licence apply
to the readings and meanings saved to the deck.

## Verb and politeness labels

`data/word-forms.json` (する verb, transitive, intransitive, polite, humble and
honorific labels) is built from [JMdict](https://www.edrdg.org/jmdict/j_jmdict.html) by
the Electronic Dictionary Research and Development Group, through
[jmdict-simplified](https://github.com/scriptin/jmdict-simplified), and is used
under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Built by
`tools/build-word-forms.py`.

## Grammar decks

The patterns, meanings, formations, explanations and example sentences of the
N3文法 and N2文法 decks (`data/grammar.json`) come from
[hanabira.org](https://hanabira.org)
([tristcoil/hanabira.org-japanese-content](https://github.com/tristcoil/hanabira.org-japanese-content)),
licensed under [Creative Commons Attribution 4.0](https://creativecommons.org/licenses/by/4.0/).
Built by `tools/build-grammar.py`, which drops the romaji. The short translations
accepted as typed answers (`data/grammar-answers.json`) were written for this app
from those meanings. There is no official
JLPT grammar list, so the levels are the source's estimate.

## Word commonness

The order of terms in レッスン and 編集 (`data/word-commonness.json`) comes from
how often each word occurs in
[iveskins/japanese-subtitles-word-frequency-list](https://github.com/iveskins/japanese-subtitles-word-frequency-list)
(MIT licence, Copyright (c) 2019 Chris Kempson), a word frequency list built from 12,277 Japanese drama, anime and
film subtitle files ([Matchoo95/JP-Subtitles](https://github.com/Matchoo95/JP-Subtitles)),
and, for a word the list lacks, from its JLPT level and JMdict's common marking.
Built by `tools/build-word-commonness.py`. Subtitles lean towards spoken and
dramatic vocabulary, so this is a guide to commonness, not an exact ranking.

## JLPT N5-N3 kanji lists

The kanji counted as N5 to N2 (`data/jlpt-kanji.json`, used to write harder
terms of the N5-N3 vocabulary decks in kana) come from the N5, N4 and N3 lists
of [Bluskyo/JLPT_Vocabulary](https://github.com/Bluskyo/JLPT_Vocabulary)
(`data/kanji/parsedData/`), based on Jonathan Waller's lists at
[tanos.co.uk/jlpt](https://www.tanos.co.uk/jlpt/), plus the N2 list above.

## JLPT vocabulary levels

The JLPT level shown for words added with 用語を追加 (`data/jlpt-vocab.json`) comes from
[Jonathan Waller's JLPT Resources](http://www.tanos.co.uk/jlpt/) word lists, used under the
[Creative Commons BY](https://creativecommons.org/licenses/by/4.0/) licence, as prepared by
Stephen Kraus in [yomitan-jlpt-vocab](https://github.com/stephenmk/yomitan-jlpt-vocab)
(CC BY-SA 4.0; its `original_data/n1.csv` to `n5.csv`). Each entry is the written form and
reading of a word, grouped by level (a word on several lists keeps its easiest level). There
is no official JLPT vocabulary list, so these levels are an estimate, and words not on the
lists have no level.

The single-kanji nouns (`noun`, `nounReading`, `nounMeaning`) come from the same JMdict data, read
from the jmdict-simplified JSON conversion: for each N2 kanji, a noun entry written with only
that kanji whose reading is one of the kanji's kun'yomi, with up to three English glosses; only nouns that JMdict marks as common, or that are on the JLPT lists above, are kept.

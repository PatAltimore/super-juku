(function () {
  "use strict";

  const STORAGE_KEY = "kanjiFlashN2.v1";
  const STATS_KEY = "kanjiFlashN2.stats.v1";
  const SETTINGS_KEY = "kanjiFlashN2.settings.v1";
  const LESSONS_KEY = "kanjiFlashN2.lessons.v1";
  const CUSTOM_ANSWERS_KEY = "kanjiFlashN2.customAnswers.v1";
  const CUSTOM_DECKS_KEY = "kanjiFlashN2.customDecks.v1";
  // How long the "Correct!" confirmation shows before a right typed answer
  // moves on to the next card by itself.
  const AUTO_ADVANCE_MS = 150;
  // A browser's timers can stall after the computer has been in standby, which
  // left a right answer sitting there. So the pause is also counted off against
  // the clock frame by frame; whichever notices first moves on, once.
  function startAutoAdvance(run) {
    const due = Date.now() + AUTO_ADVANCE_MS;
    const pause = { done: false };
    const fire = () => {
      if (pause.done) return;
      stopAutoAdvance(pause);
      run();
    };
    const tick = () => {
      if (pause.done) return;
      if (Date.now() >= due) fire();
      else pause.frame = window.requestAnimationFrame(tick);
    };
    pause.timer = window.setTimeout(fire, AUTO_ADVANCE_MS);
    pause.frame = window.requestAnimationFrame(tick);
    return pause;
  }

  function stopAutoAdvance(pause) {
    if (!pause) return;
    pause.done = true;
    window.clearTimeout(pause.timer);
    window.cancelAnimationFrame(pause.frame);
  }
  // In lessons and reviews a question answered wrongly goes back into the
  // session this many places later (or to the end if fewer remain), and the
  // session only ends once every question has been answered correctly.
  // すべて復習 asks each question once and ends with a report card instead.
  const REQUEUE_GAP = 4;
  const EXPORT_APP_ID = "kanji-flash";
  const EXPORT_VERSION = 1;
  const SYNC_GROUP_KEY = "kanjiFlashN2.syncGroup.v1";
  const SYNC_COUNTS_KEY = "kanjiFlashN2.syncCounts.v1";
  // Written by the earlier two-device version; read once to migrate.
  const OLD_SYNC_PAIR_KEY = "kanjiFlashN2.sync.v1";
  const OLD_SYNC_BASE_KEY = "kanjiFlashN2.syncBase.v1";
  const DEVICE_ID_KEY = "kanjiFlashN2.deviceId.v1";
  const DECK_TOMBSTONES_KEY = "kanjiFlashN2.deckTombstones.v1";
  const PEERJS_SRC = "https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js";
  const PEERJS_SRI = "sha384-nlUQ8ZqCbvStErob+biJNzSgltf6urV3VGqhfIfzhmg9RXmpeRm76ELw0pYnKlTR";
  const MIN_MINUTES = 1;
  const MAX_MINUTES = 30;
  const DEFAULT_MINUTES = 3;
  const MIN_QUESTIONS = 5;
  const MAX_QUESTIONS = 30;
  const DEFAULT_QUESTIONS = 10;
  // Leitner-box spaced repetition: box index -> days until next due date.
  // A correct answer advances a card to the next box (longer interval); a
  // miss keeps it in its box and brings it back at 6:00 the next morning.
  const BOX_INTERVALS_DAYS = [0, 1, 3, 7, 14, 30, 90, 90];
  const MAX_BOX = BOX_INTERVALS_DAYS.length - 1;
  const KNOWN_BOX_THRESHOLD = 4;
  // Placement quiz: a never-reviewed card the player says they know starts in
  // this box (due in a few days) instead of box 1, so the quiz actually
  // shortens their review queue; "don't know" starts it at box 0, due today.
  const QUIZ_KNOWN_BOX = 2;

  const els = {
    // screens
    screenHome: document.getElementById("screen-home"),
    screenDailySetup: document.getElementById("screen-daily-setup"),
    screenPlay: document.getElementById("screen-play"),
    screenDailyResults: document.getElementById("screen-daily-results"),
    screenLessonResults: document.getElementById("screen-lesson-results"),
    screenLessonStudy: document.getElementById("screen-lesson-study"),
    studyBackBtn: document.getElementById("studyBackBtn"),
    studyProgress: document.getElementById("studyProgress"),
    studyDeleteBtn: document.getElementById("studyDeleteBtn"),
    studyDeleteSpacer: document.getElementById("studyDeleteSpacer"),
    studyTerm: document.getElementById("studyTerm"),
    studyGloss: document.getElementById("studyGloss"),
    studyTabs: document.getElementById("studyTabs"),
    studyPanel: document.getElementById("studyPanel"),
    studyPrevBtn: document.getElementById("studyPrevBtn"),
    studyNextBtn: document.getElementById("studyNextBtn"),
    studyStrip: document.getElementById("studyStrip"),
    studyContinueBtn: document.getElementById("studyContinueBtn"),
    screenStats: document.getElementById("screen-stats"),
    screenSettings: document.getElementById("screen-settings"),
    screenLessons: document.getElementById("screen-lessons"),
    // home
    modeMarathonBtn: document.getElementById("modeMarathonBtn"),
    screenDeckPick: document.getElementById("screen-deck-pick"),
    deckPickTitle: document.getElementById("deckPickTitle"),
    deckPickList: document.getElementById("deckPickList"),
    deckPickOptions: document.getElementById("deckPickOptions"),
    includeRemovedToggle: document.getElementById("includeRemovedToggle"),
    screenDeckEdit: document.getElementById("screen-deck-edit"),
    editDecksBtn: document.getElementById("editDecksBtn"),
    deckEditBackBtn: document.getElementById("deckEditBackBtn"),
    deckEditTitle: document.getElementById("deckEditTitle"),
    deckEditLegend: document.getElementById("deckEditLegend"),
    deckEditToolbar: document.getElementById("deckEditToolbar"),
    deckEditList: document.getElementById("deckEditList"),
    deckEditTagsBtn: document.getElementById("deckEditTagsBtn"),
    deckEditStatus: document.getElementById("deckEditStatus"),
    deckEditNewBtn: document.getElementById("deckEditNewBtn"),
    deckEditUndo: document.getElementById("deckEditUndo"),
    deckEditUndoText: document.getElementById("deckEditUndoText"),
    deckEditUndoBtn: document.getElementById("deckEditUndoBtn"),
    deckEditRestoreBtn: document.getElementById("deckEditRestoreBtn"),
    deckEditRestoreNounsBtn: document.getElementById("deckEditRestoreNounsBtn"),
    deckEditViewSeg: document.getElementById("deckEditViewSeg"),
    deckEditTypes: document.getElementById("deckEditTypes"),
    deckEditAllKanaBtn: document.getElementById("deckEditAllKanaBtn"),
    deckEditAllKanjiBtn: document.getElementById("deckEditAllKanjiBtn"),
    lessonDeckBtn: document.getElementById("lessonDeckBtn"),
    lessonFilterBar: document.getElementById("lessonFilterBar"),
    lessonFilterBtn: document.getElementById("lessonFilterBtn"),
    selectShownBtn: document.getElementById("selectShownBtn"),
    lessonFilterPanel: document.getElementById("lessonFilterPanel"),
    cardLegacyRows: document.getElementById("cardLegacyRows"),
    cardWordBlock: document.getElementById("cardWordBlock"),
    cardWord: document.getElementById("cardWord"),
    typeWordBlock: document.getElementById("typeWordBlock"),
    typeNounBlock: document.getElementById("typeNounBlock"),
    typeNoun: document.getElementById("typeNoun"),
    typeWord: document.getElementById("typeWord"),
    cardSections: document.getElementById("cardSections"),
    typeLegacyRows: document.getElementById("typeLegacyRows"),
    typeSections: document.getElementById("typeSections"),
    modeDailyBtn: document.getElementById("modeDailyBtn"),
    modeStatsBtn: document.getElementById("modeStatsBtn"),
    modeLessonsBtn: document.getElementById("modeLessonsBtn"),
    settingsBtn: document.getElementById("settingsBtn"),
    // daily setup
    timeValue: document.getElementById("timeValue"),
    timeUpBtn: document.getElementById("timeUpBtn"),
    timeDownBtn: document.getElementById("timeDownBtn"),
    startDailyBtn: document.getElementById("startDailyBtn"),
    // play
    card: document.getElementById("card"),
    kanji: document.getElementById("kanjiChar"),
    kanjiBack: document.getElementById("kanjiCharBack"),
    onyomi: document.getElementById("onyomi"),
    kunyomi: document.getElementById("kunyomi"),
    meaning: document.getElementById("meaning"),
    progress: document.getElementById("progress"),
    timerDisplay: document.getElementById("timerDisplay"),
    againBtn: document.getElementById("againBtn"),
    gotItBtn: document.getElementById("gotItBtn"),
    frontHint: document.getElementById("frontHint"),
    congratsMsg: document.getElementById("congratsMsg"),
    newDeckBtn: document.getElementById("newDeckBtn"),
    cardStats: document.getElementById("cardStats"),
    cardStatsRight: document.getElementById("cardStatsRight"),
    cardStatsWrong: document.getElementById("cardStatsWrong"),
    cardCustomAnswers: document.getElementById("cardCustomAnswers"),
    cardCustomAnswersList: document.getElementById("cardCustomAnswersList"),
    // daily results
    resultSeen: document.getElementById("resultSeen"),
    resultRight: document.getElementById("resultRight"),
    resultWrong: document.getElementById("resultWrong"),
    resultAccuracy: document.getElementById("resultAccuracy"),
    dailyAgainBtn: document.getElementById("dailyAgainBtn"),
    dailyHomeBtn: document.getElementById("dailyHomeBtn"),
    lessonResultTitle: document.getElementById("lessonResultTitle"),
    lessonResultSeen: document.getElementById("lessonResultSeen"),
    lessonResultRight: document.getElementById("lessonResultRight"),
    lessonResultWrong: document.getElementById("lessonResultWrong"),
    lessonResultAccuracy: document.getElementById("lessonResultAccuracy"),
    lessonResultsLessonsBtn: document.getElementById("lessonResultsLessonsBtn"),
    lessonResultsHomeBtn: document.getElementById("lessonResultsHomeBtn"),
    lessonResultReport: document.getElementById("lessonResultReport"),
    // stats
    statsBody: document.getElementById("statsBody"),
    resetStatsBtn: document.getElementById("resetStatsBtn"),
    // settings
    themeOptions: document.getElementById("themeOptions"),
    stylizedFontToggle: document.getElementById("stylizedFontToggle"),
    fontSizeSlider: document.getElementById("fontSizeSlider"),
    fontSizeValue: document.getElementById("fontSizeValue"),
    dataStatus: document.getElementById("dataStatus"),
    openSyncBtn: document.getElementById("openSyncBtn"),
    screenSync: document.getElementById("screen-sync"),
    syncUnpaired: document.getElementById("syncUnpaired"),
    syncPaired: document.getElementById("syncPaired"),
    syncNowBtn: document.getElementById("syncNowBtn"),
    syncSasTitle: document.getElementById("syncSasTitle"),
    syncGroupTitle: document.getElementById("syncGroupTitle"),
    syncSasHint: document.getElementById("syncSasHint"),
    syncStatus: document.getElementById("syncStatus"),
    syncTech: document.getElementById("syncTech"),
    syncRoomTech: document.getElementById("syncRoomTech"),
    syncNearbyStatus: document.getElementById("syncNearbyStatus"),
    syncSasBox: document.getElementById("syncSasBox"),
    syncSas: document.getElementById("syncSas"),
    syncSasYesBtn: document.getElementById("syncSasYesBtn"),
    syncSasNoBtn: document.getElementById("syncSasNoBtn"),
    customDecksDue: document.getElementById("customDecksDue"),
    streak: document.getElementById("streak"),
    rank: document.getElementById("rank"),
    termSearchModal: document.getElementById("termSearchModal"),
    termSearchForm: document.getElementById("termSearchForm"),
    termSearchInput: document.getElementById("termSearchInput"),
    termSearchResults: document.getElementById("termSearchResults"),
    termSearchClose: document.getElementById("termSearchClose"),
    answersModal: document.getElementById("answersModal"),
    answersModalTitle: document.getElementById("answersModalTitle"),
    answersBody: document.getElementById("answersBody"),
    answersModalClose: document.getElementById("answersModalClose"),
    noteModal: document.getElementById("noteModal"),
    noteModalTitle: document.getElementById("noteModalTitle"),
    noteFields: document.getElementById("noteFields"),
    noteModalClose: document.getElementById("noteModalClose"),
    rankModal: document.getElementById("rankModal"),
    rankModalTitle: document.getElementById("rankModalTitle"),
    rankModalBody: document.getElementById("rankModalBody"),
    rankModalClose: document.getElementById("rankModalClose"),
    rankName: document.getElementById("rankName"),
    rankLevel: document.getElementById("rankLevel"),
    streakNum: document.getElementById("streakNum"),
    customDecksDueNum: document.getElementById("customDecksDueNum"),
    exportDataBtn: document.getElementById("exportDataBtn"),
    importDataBtn: document.getElementById("importDataBtn"),
    importFileInput: document.getElementById("importFileInput"),
    screenImportChoice: document.getElementById("screen-import-choice"),
    importMergeBtn: document.getElementById("importMergeBtn"),
    importReplaceBtn: document.getElementById("importReplaceBtn"),
    importCancelBtn: document.getElementById("importCancelBtn"),
    quizQuestionsDownBtn: document.getElementById("quizQuestionsDownBtn"),
    quizQuestionsUpBtn: document.getElementById("quizQuestionsUpBtn"),
    quizQuestionsValue: document.getElementById("quizQuestionsValue"),
    lessonMonthLabel: document.getElementById("lessonMonthLabel"),
    lessonTitle: document.getElementById("lessonTitle"),
    lessonSubtitle: document.getElementById("lessonSubtitle"),
    lessonCalendar: document.getElementById("lessonCalendar"),
    startLessonBtn: document.getElementById("startLessonBtn"),
    termChart: document.getElementById("termChart"),
    clearSelectionBtn: document.getElementById("clearSelectionBtn"),
    lessonResultNote: document.getElementById("lessonResultNote"),
    startReviewBtn: document.getElementById("startReviewBtn"),
    // type answer
    screenType: document.getElementById("screen-type"),
    modeTypeBtn: document.getElementById("modeTypeBtn"),
    typeProgress: document.getElementById("typeProgress"),
    typeScore: document.getElementById("typeScore"),
    wrapUpBtn: document.getElementById("wrapUpBtn"),
    customWrapUpBtn: document.getElementById("customWrapUpBtn"),
    customTypeScore: document.getElementById("customTypeScore"),
    typeCard: document.getElementById("typeCard"),
    questionTypeBadge: document.getElementById("questionTypeBadge"),
    typeKanji: document.getElementById("typeKanji"),
    typeForm: document.getElementById("typeForm"),
    typeInput: document.getElementById("typeInput"),
    typeSubmitBtn: document.getElementById("typeSubmitBtn"),
    typeFeedback: document.getElementById("typeFeedback"),
    typeMnemonic: document.getElementById("typeMnemonic"),
    typeExamples: document.getElementById("typeExamples"),
    customTypeExamples: document.getElementById("customTypeExamples"),
    customTypeMnemonic: document.getElementById("customTypeMnemonic"),
    typeFeedbackResult: document.getElementById("typeFeedbackResult"),
    typeOnyomi: document.getElementById("typeOnyomi"),
    typeOnyomiBlock: document.getElementById("typeOnyomiBlock"),
    typeKunyomiBlock: document.getElementById("typeKunyomiBlock"),
    typeKunyomi: document.getElementById("typeKunyomi"),
    typeMeaning: document.getElementById("typeMeaning"),
    typeCongratsMsg: document.getElementById("typeCongratsMsg"),
    typeNewDeckBtn: document.getElementById("typeNewDeckBtn"),
    typeCardStats: document.getElementById("typeCardStats"),
    typeCardStatsRight: document.getElementById("typeCardStatsRight"),
    typeCardStatsWrong: document.getElementById("typeCardStatsWrong"),
    addAnswerRow: document.getElementById("addAnswerRow"),
    typoBtn: document.getElementById("typoBtn"),
    addAnswerBtn: document.getElementById("addAnswerBtn"),
    addAnswerBtnText: document.getElementById("addAnswerBtnText"),
    typeCustomAnswers: document.getElementById("typeCustomAnswers"),
    typeCustomAnswersList: document.getElementById("typeCustomAnswersList"),
    // custom decks
    screenCustomDecks: document.getElementById("screen-custom-decks"),
    screenCustomDeckSave: document.getElementById("screen-custom-deck-save"),
    screenCustomStudy: document.getElementById("screen-custom-study"),
    screenCustomType: document.getElementById("screen-custom-type"),
    screenCustomComplete: document.getElementById("screen-custom-complete"),
    modeCustomDecksBtn: document.getElementById("modeCustomDecksBtn"),
    uploadCsvBtn: document.getElementById("uploadCsvBtn"),
    csvFileInput: document.getElementById("csvFileInput"),
    customDecksList: document.getElementById("customDecksList"),
    customDecksEmpty: document.getElementById("customDecksEmpty"),
    downloadTemplateBtn: document.getElementById("downloadTemplateBtn"),
    customSaveTitle: document.getElementById("customSaveTitle"),
    customSaveCancelBtn: document.getElementById("customSaveCancelBtn"),
    customDeckNameInput: document.getElementById("customDeckNameInput"),
    customSaveInfo: document.getElementById("customSaveInfo"),
    customSaveWarning: document.getElementById("customSaveWarning"),
    customSaveConfirmBtn: document.getElementById("customSaveConfirmBtn"),
    customStudyCard: document.getElementById("customStudyCard"),
    customStudyProgress: document.getElementById("customStudyProgress"),
    customStudyFront: document.getElementById("customStudyFront"),
    customStudyBackSections: document.getElementById("customStudyBackSections"),
    customFlashAgainBtn: document.getElementById("customFlashAgainBtn"),
    customFlashGotItBtn: document.getElementById("customFlashGotItBtn"),
    customStudyBackBtn: document.getElementById("customStudyBackBtn"),
    customCompleteStat: document.getElementById("customCompleteStat"),
    customStudyAgainBtn: document.getElementById("customStudyAgainBtn"),
    customBackToListBtn: document.getElementById("customBackToListBtn"),
    customHomeBtn: document.getElementById("customHomeBtn"),
    customTypeCard: document.getElementById("customTypeCard"),
    customTypeProgress: document.getElementById("customTypeProgress"),
    customTypeBadge: document.getElementById("customTypeBadge"),
    customTypeFront: document.getElementById("customTypeFront"),
    customTypeForm: document.getElementById("customTypeForm"),
    customTypeInput: document.getElementById("customTypeInput"),
    customTypeSubmitBtn: document.getElementById("customTypeSubmitBtn"),
    customTypeFeedback: document.getElementById("customTypeFeedback"),
    customTypeFeedbackResult: document.getElementById("customTypeFeedbackResult"),
    customAddAnswerRow: document.getElementById("customAddAnswerRow"),
    customTypoBtn: document.getElementById("customTypoBtn"),
    customAddAnswerBtn: document.getElementById("customAddAnswerBtn"),
    customAddAnswerBtnText: document.getElementById("customAddAnswerBtnText"),
    customTypeSections: document.getElementById("customTypeSections"),
    customTypeBackBtn: document.getElementById("customTypeBackBtn"),
  };

  const screens = {
    home: els.screenHome,
    dailySetup: els.screenDailySetup,
    play: els.screenPlay,
    dailyResults: els.screenDailyResults,
    lessonResults: els.screenLessonResults,
    lessonStudy: els.screenLessonStudy,
    stats: els.screenStats,
    type: els.screenType,
    settings: els.screenSettings,
    lessons: els.screenLessons,
    deckPick: els.screenDeckPick,
    deckEdit: els.screenDeckEdit,
    importChoice: els.screenImportChoice,
    sync: els.screenSync,
    customDecks: els.screenCustomDecks,
    customDeckSave: els.screenCustomDeckSave,
    customStudy: els.screenCustomStudy,
    customType: els.screenCustomType,
    customComplete: els.screenCustomComplete,
    flash: document.getElementById("screen-flash"),
    flashPlay: document.getElementById("screen-flash-play"),
    flashResults: document.getElementById("screen-flash-results"),
  };

  let allKanji = [];
  let kanjiByNum = new Map();
  let queue = []; // working stack for the current session; queue[0] is the card on top
  let totalCount = 0;
  let masteredCount = 0;
  let flipped = false;
  let animating = false;
  let stats = { daily: {}, perCard: {} };
  const THEMES = ["dark", "hanafuda", "hyakunin"];
  const DEFAULT_THEME = "dark";

  let settings = { stylizedFont: true, fontScale: 1, defaultDailyMinutes: DEFAULT_MINUTES, quizQuestions: DEFAULT_QUESTIONS, theme: DEFAULT_THEME, lessonDeck: "n2-kanji", marathonDeck: "n2-kanji" };
  let lessonHistory = { completed: {}, placement: {}, today: null };
  let lessonSession = null;
  let lessonQuestionTypes = [];
  let lessonTermState = new Map();
  let savedMainSession = null;
  let customAnswers = {};
  let customDecks = [];
  let pendingReplaceId = null;
  let pendingCsvParse = null;
  let customStudyDeck = null;
  let customStudyCards = [];
  let customQuizKnown = 0;
  let customTypeCards = [];
  let customTypeAsked = [];
  let customTermState = new Map();
  let customTypeMode = "type"; // "type" | "quiz" | "review"
  let customStudyMode = "cards"; // flashcards only; typed review runs through the custom type screen
  let customStudyIndex = 0;
  let customStudyFlipped = false;
  let customTypeDeck = null;
  let customTypeIndex = 0;
  let customScore = { attempted: new Set(), missed: new Set(), right: 0, wrong: 0 };
  let customWrapping = false;
  let customTypeAnswering = true;
  let customTypeDone = 0;
  let customTypeTotal = 0;
  let customTypeCurrentSection = null;
  let pendingCustomTypeCorrect = false;
  let pendingCustomTypeRawAnswer = "";
  let customCompleteDeck = null;
  let customCompleteMode = "cards";
  let pendingImport = null;

  let mode = null; // "marathon" | "daily" | "type" | "lesson-type"
  let dailyMinutes = DEFAULT_MINUTES;
  let dailyTimeLeft = 0;
  let dailyIntervalId = null;
  let dailyTally = { seen: 0, right: 0, wrong: 0 };

  let typeAnswering = true;
  let typeAutoAdvanceTimer = null;
  let customTypeAutoAdvanceTimer = null;
  let pendingTypeCorrect = false;
  let pendingTypeRawAnswer = "";
  let currentQuestionType = "meaning";

  // Shuffles questions, then picks them one at a time, skipping any whose
  // group (the term it asks about) matches the previous pick, so a term's
  // questions don't come back to back unless only that term's are left.
  // Random order for a review, with all the questions of one term (its
  // reading and meaning, ...) kept within REVIEW_PAIR_SPAN questions of each
  // other: the terms are shuffled, packed into blocks of at most that many
  // questions, and each block is shuffled on its own.
  const REVIEW_PAIR_SPAN = 30;

  function clusterShuffle(questions, groupOf) {
    const groups = new Map();
    questions.forEach((q) => {
      const key = groupOf(q);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(q);
    });
    const ordered = [];
    let block = [];
    const flush = () => {
      ordered.push(...shuffle(block));
      block = [];
    };
    shuffle(Array.from(groups.values())).forEach((group) => {
      if (block.length && block.length + group.length > REVIEW_PAIR_SPAN) flush();
      block.push(...group);
    });
    flush();
    return ordered;
  }

  function spreadQuestions(questions, groupOf) {
    const pool = shuffle(questions);
    const ordered = [];
    while (pool.length) {
      const last = ordered.length ? groupOf(ordered[ordered.length - 1]) : null;
      let k = pool.findIndex((q) => groupOf(q) !== last);
      if (k === -1) k = 0;
      ordered.push(pool.splice(k, 1)[0]);
    }
    return ordered;
  }

  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, (c) => (
      { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]
    ));
  }

  function showScreen(name) {
    Object.keys(screens).forEach((key) => {
      screens[key].hidden = key !== name;
    });
    if (name === "home") {
      updateHomeInfo();
      fitBrand();
    }
    if (name !== "sync") stopSyncActivity();
  }

  // The Custom Decks tile on the home screen shows how many reviews are due
  // across all of the player's decks.
  // Consecutive days with at least one answered question, up to today. If
  // today has no answers yet the streak is still alive (it counts back from
  // yesterday) until the day ends.
  function currentStreak() {
    const daily = stats.daily || {};
    const studied = (d) => Boolean(daily[dateKey(d)] && daily[dateKey(d)].completed > 0);
    const day = new Date();
    const doneToday = studied(day);
    if (!doneToday) day.setDate(day.getDate() - 1);
    let days = 0;
    while (studied(day)) {
      days++;
      day.setDate(day.getDate() - 1);
    }
    return { days, doneToday };
  }

  function updateHomeInfo() {
    const streak = currentStreak();
    els.streakNum.textContent = String(streak.days);
    els.streak.classList.toggle("pending", !streak.doneToday);
    const rank = rankInfo(totalReviews());
    els.rank.style.setProperty("--tone", RANK_TONES[rank.index]);
    els.streak.style.setProperty("--tone", STREAK_TONES[Math.floor(streak.days / 10) % STREAK_TONES.length]);
    els.rankName.textContent = rank.name;
    els.rankLevel.textContent = `Lv.${rank.level}`;
    els.rank.title = rank.maxed ? "最高ランクです" : `次のレベルまであと${rank.toNext}回の復習`;
    els.streak.title = streak.doneToday ? "連続で学習した日数" : "今日はまだ学習していません。続けるには今日学習しましょう。";
    // Questions waiting across the decks (the リーチ deck has its own count).
    let due = KANJI_DECKS.reduce((n, { id }) => n + unitQuestionCount(getReviewUnits(visibleKanji(id))), 0);
    customDecks.forEach((deck) => {
      due += customQuestionCount(getDueCustomCards(deck));
    });
    els.customDecksDueNum.textContent = String(due);
    els.customDecksDue.classList.toggle("has-due", due > 0);
  }

  // ---------- decks (Lessons and Ultimate Challenge can use any of them) ----------
  // The built-in N2 kanji deck, or one of the player's custom decks (id
  // "custom:<deck id>"). The active deck's cards are `allKanji`; a custom
  // deck's cards are turned into items that carry their own `sections`.

  const KANJI_DECK_ID = "n2-kanji";
  const N1_DECK_ID = "n1-kanji";
  // The built-in kanji decks. Their progress shares one store, kept apart by
  // `num`: an N1 kanji's is offset by N1_BASE. `key` marks a deck's leeches.
  const KANJI_DECKS = [
    { id: KANJI_DECK_ID, name: "N2漢字", key: "n2" },
    { id: N1_DECK_ID, name: "N1漢字", key: "n1" },
  ];
  const N1_BASE = 1000000;
  const builtinDeck = (id) => KANJI_DECKS.find((deck) => deck.id === id) || null;
  const isBuiltinDeck = (id) => Boolean(builtinDeck(id));
  const deckOfKanji = (num) => builtinDeck(num >= N1_BASE ? N1_DECK_ID : KANJI_DECK_ID);
  const CUSTOM_ITEM_BASE = 2000000000;
  const DECK_STATES_KEY = "kanjiFlashN2.deckStates.v1";
  const KANJI_REMOVALS_KEY = "kanjiFlashN2.kanjiRemovals.v1";
  // Kanji removed from a built-in deck in the editor: { num: { at, removed } }.
  let kanjiRemovals = {};

  function saveKanjiRemovals() {
    saveJson(KANJI_REMOVALS_KEY, kanjiRemovals);
  }

  function setKanjiRemoved(num, removed) {
    kanjiRemovals[num] = { at: Date.now(), removed };
    saveKanjiRemovals();
  }

  // Single-kanji nouns deleted by hand (in a lesson's study screen):
  // { num: { at, removed } }. A removed noun is taken off its kanji
  // (kept as `removedNoun`) so every mode skips it, and put back on restore.
  const DECK_RESETS_KEY = "kanjiFlashN2.deckResets.v1";
  // When a built-in deck's progress was last reset: { n2: ms, n1: ms }. Synced, so other
  // devices drop their older progress too (custom decks keep `resetAt`).
  let deckResets = {};
  const NOUN_REMOVALS_KEY = "kanjiFlashN2.nounRemovals.v1";
  let nounRemovals = {};
  const NOUN_FIELDS = ["noun", "nounReading", "nounMeaning"];

  function saveNounRemovals() {
    saveJson(NOUN_REMOVALS_KEY, nounRemovals);
  }

  function applyNounRemovals() {
    everyKanji().forEach((item) => {
      const gone = Boolean(nounRemovals[item.num] && nounRemovals[item.num].removed);
      if (gone && item.noun) {
        item.removedNoun = Object.fromEntries(NOUN_FIELDS.map((f) => [f, item[f]]));
        NOUN_FIELDS.forEach((f) => delete item[f]);
      } else if (!gone && item.removedNoun) {
        Object.assign(item, item.removedNoun);
        delete item.removedNoun;
      }
    });
  }

  function setNounRemoved(num, removed) {
    nounRemovals[num] = { at: Date.now(), removed };
    saveNounRemovals();
    applyNounRemovals();
  }

  // ---------- leeches ----------
  // A term answered wrongly twice becomes a leech and is collected in its own
  // review (復習 > リーチ), which is optional and not part of the due count.
  // It leaves again once it has been answered correctly twice in an ordinary
  // review. Keyed by deck and term: { wrong, right, leech, at }.
  const LEECHES_KEY = "kanjiFlashN2.leeches.v1";
  const LEECH_AFTER_WRONG = 2;
  const LEECH_CLEARED_AFTER_RIGHT = 2;
  let leeches = {};

  function saveLeeches() {
    saveJson(LEECHES_KEY, leeches);
  }

  function leechKey(item) {
    return item.deckId ? `${item.deckId}|${item.front}` : `${deckOfKanji(item.num).key}|${item.num}`;
  }

  // `inReview`: the answer came in a normal review (復習 or すべて復習), the
  // only place a correct answer counts towards clearing a leech.
  function noteLeechAnswer(key, correct, inReview) {
    const entry = leeches[key] || { wrong: 0, right: 0, leech: false, at: 0 };
    if (!correct) {
      if (entry.leech) return;
      entry.wrong++;
      if (entry.wrong >= LEECH_AFTER_WRONG) {
        entry.leech = true;
        entry.right = 0;
      }
    } else {
      if (!entry.leech || !inReview) return;
      entry.right++;
      if (entry.right >= LEECH_CLEARED_AFTER_RIGHT) {
        entry.leech = false;
        entry.wrong = 0;
        entry.right = 0;
      }
    }
    entry.at = Date.now();
    leeches[key] = entry;
    saveLeeches();
  }

  // The current leeches that still exist in their decks, as lesson items.
  // One deck's leeches: a built-in deck's or a custom deck's.
  function getLeechItems(deckId) {
    const builtin = builtinDeck(deckId);
    const wanted = builtin ? builtin.key : deckId;
    const items = [];
    const customItems = new Map();
    Object.keys(leeches).forEach((key) => {
      if (!leeches[key].leech) return;
      const sep = key.indexOf("|");
      const owner = key.slice(0, sep);
      if (owner !== wanted) return;
      const id = key.slice(sep + 1);
      let item;
      if (builtin) {
        item = visibleKanji(deckId).find((k) => String(k.num) === id);
      } else {
        const deck = customDeckById(owner);
        if (deck && !customItems.has(owner)) customItems.set(owner, buildCustomItems(deck));
        item = deck && customItems.get(owner).find((i) => i.front === id);
      }
      if (item) items.push(item);
    });
    return items;
  }

  // ---------- mnemonics ----------
  // Text the player types under a term's meaning or readings on the study
  // screen: { "<term key>|<tab>": { text, at } }, kept per term and per tab.
  const MNEMONICS_KEY = "kanjiFlashN2.mnemonics.v1";
  let mnemonics = {};

  function saveMnemonics() {
    saveJson(MNEMONICS_KEY, mnemonics);
  }

  const isKanjiRemoved = (num) => Boolean(kanjiRemovals[num] && kanjiRemovals[num].removed);
  let n2Kanji = [];
  let n1Kanji = [];
  const kanjiList = (deckId) => (deckId === N1_DECK_ID ? n1Kanji : n2Kanji);
  const everyKanji = () => n2Kanji.concat(n1Kanji);
  const visibleKanji = (deckId = KANJI_DECK_ID) => kanjiList(deckId).filter((k) => !isKanjiRemoved(k.num));
  let activeDeckId = KANJI_DECK_ID;

  function hashString(text) {
    let h = 0x811c9dc5;
    for (const ch of text) {
      h ^= ch.codePointAt(0);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h;
  }

  function customDeckById(id) {
    return customDecks.find((deck) => deck.id === id) || null;
  }

  function buildCustomItems(deck) {
    return deck.cards
      .filter((card) => card.sections.length)
      .map((card) => ({
        num: CUSTOM_ITEM_BASE + hashString(`${deck.id}|${card.front}`),
        kanji: card.front,
        front: card.front,
        deckId: deck.id,
        sections: card.sections,
        grammar: Boolean(card.grammar),
        grammarRef: card.grammarRef,
        original: card.original,
        removedReading: card.removedReading,
        tags: card.tags || null,
        facets: tagFacets(card.tags),
      }));
  }

  function deckItems(deckId) {
    if (isBuiltinDeck(deckId)) return visibleKanji(deckId);
    const deck = customDeckById(deckId.replace(/^custom:/, ""));
    return deck ? buildCustomItems(deck) : [];
  }

  function resolveDeckId(deckId) {
    return deckItems(deckId).length ? deckId : KANJI_DECK_ID;
  }

  function deckName(deckId) {
    if (isBuiltinDeck(deckId)) return builtinDeck(deckId).name;
    const deck = customDeckById(deckId.replace(/^custom:/, ""));
    return deck ? deck.name : "N2漢字";
  }

  const isKanjiDeck = () => isBuiltinDeck(activeDeckId);
  const deckNoun = () => (isKanjiDeck() ? "漢字" : "カード");
  const deckUnit = () => (isKanjiDeck() ? "字" : "枚");

  // Switches the active deck. The marathon stack of the deck being left is
  // saved first, and the new deck's own saved stack (or a fresh shuffle) is
  // loaded, so each deck keeps its place.
  function activateDeck(deckId) {
    const next = resolveDeckId(deckId);
    if (next !== activeDeckId && allKanji.length) saveState();
    activeDeckId = next;
    allKanji = deckItems(next);
    kanjiByNum = new Map(allKanji.map((item) => [item.num, item]));
    applyDeckState();
  }

  function applyDeckState() {
    const saved = loadState();
    if (saved && saved.totalCount === allKanji.length && saved.queueNums.every((n) => kanjiByNum.has(n))) {
      queue = saved.queueNums.map((n) => kanjiByNum.get(n));
      totalCount = saved.totalCount;
      masteredCount = saved.masteredCount;
    } else {
      queue = shuffle(allKanji);
      totalCount = allKanji.length;
      masteredCount = 0;
      saveState();
    }
  }

  // ---------- shared deck persistence (all modes) ----------

  function saveState() {
    const state = {
      queueNums: queue.map((item) => item.num),
      masteredCount,
      totalCount,
    };
    try {
      if (activeDeckId === KANJI_DECK_ID) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      } else {
        const all = loadJson(DECK_STATES_KEY, {});
        all[activeDeckId] = state;
        saveJson(DECK_STATES_KEY, all);
      }
    } catch (err) {
      /* localStorage unavailable (private mode, quota, etc.) */
    }
  }

  function loadState() {
    try {
      const parsed =
        activeDeckId === KANJI_DECK_ID
          ? JSON.parse(localStorage.getItem(STORAGE_KEY) || "null")
          : (loadJson(DECK_STATES_KEY, {}) || {})[activeDeckId];
      if (!parsed || !Array.isArray(parsed.queueNums)) return null;
      return parsed;
    } catch (err) {
      return null;
    }
  }

  function reshuffleDeck() {
    queue = shuffle(allKanji);
    totalCount = allKanji.length;
    masteredCount = 0;
    flipped = false;
    saveState();
  }

  // ---------- stats ----------

  function dateKey(d) {
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    return `${d.getFullYear()}-${mm}-${dd}`;
  }

  function loadStats() {
    try {
      const raw = localStorage.getItem(STATS_KEY);
      if (!raw) return { daily: {}, perCard: {} };
      const parsed = JSON.parse(raw);
      return {
        daily: parsed.daily || {},
        perCard: parsed.perCard || {},
      };
    } catch (err) {
      return { daily: {}, perCard: {} };
    }
  }

  function saveStats() {
    try {
      localStorage.setItem(STATS_KEY, JSON.stringify(stats));
    } catch (err) {
      /* localStorage unavailable (private mode, quota, etc.) */
    }
  }

  // ---------- spaced repetition (Leitner boxes) ----------
  //
  // Shared by the built-in deck (stats.perCard, keyed by kanji num) and
  // custom decks (deck.srs, keyed by card front text) — both store the same
  // { box, due, lastSeen, streak } shape, so grading logic only needs to be
  // written once.

  // Every graded term has its own due time (`dueAt`, in ms). A right answer is
  // due one interval after it was given. A missed term is taken off the due
  // list for the rest of the day and comes back at 6:00 the next morning,
  // Pacific time.
  const MISS_RETURN_ZONE = "America/Los_Angeles";
  const MISS_RETURN_HOUR = 6;

  // How far the zone's clock is ahead of UTC at an instant, in ms.
  function zoneOffsetMs(ms, zone) {
    const parts = {};
    new Intl.DateTimeFormat("en-US", {
      timeZone: zone,
      hourCycle: "h23",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      second: "numeric",
    })
      .formatToParts(new Date(ms))
      .forEach((p) => {
        parts[p.type] = Number(p.value);
      });
    const asUtc = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second);
    return asUtc - Math.floor(ms / 1000) * 1000;
  }

  // The next 6:00 in the zone that falls on the zone's following calendar day.
  // The instant of 6:00 in the zone for a wall-clock time given as if UTC.
  function sixAmInstant(wall) {
    const first = wall - zoneOffsetMs(wall, MISS_RETURN_ZONE);
    return wall - zoneOffsetMs(first, MISS_RETURN_ZONE);
  }

  // 6:00 in the zone on the day `daysAhead` after the zone's day of `nowMs`
  // (0 = that same day). Every review is delivered at that time of day.
  function dueAtOnDay(nowMs, daysAhead) {
    const local = new Date(nowMs + zoneOffsetMs(nowMs, MISS_RETURN_ZONE));
    return sixAmInstant(
      Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() + daysAhead, MISS_RETURN_HOUR)
    );
  }

  const nextMissDueAt = (nowMs) => dueAtOnDay(nowMs, 1);

  // Terms already missed today, before misses had a return time, get one too
  // so they leave today's due list as well.
  // Every review is delivered at 6:00 (Pacific) on its day: schedules made
  // earlier, with another time of day or only a date, are moved to that time.
  function alignDueTimesTo6am() {
    const fix = (entry) => {
      if (!entry) return false;
      let dueAt = null;
      if (entry.dueAt) dueAt = dueAtOnDay(entry.dueAt, 0);
      else if (entry.due) {
        const [y, m, d] = String(entry.due).split("-").map(Number);
        if (y && m && d) dueAt = sixAmInstant(Date.UTC(y, m - 1, d, MISS_RETURN_HOUR));
      }
      if (dueAt === null || dueAt === entry.dueAt) return false;
      entry.dueAt = dueAt;
      return true;
    };
    let statsChanged = false;
    Object.values(stats.perCard || {}).forEach((entry) => {
      if (fix(entry)) statsChanged = true;
    });
    if (statsChanged) saveStats();
    let decksChanged = false;
    customDecks.forEach((deck) => {
      let changed = false;
      Object.values(deck.srs || {}).forEach((entry) => {
        if (fix(entry)) changed = true;
      });
      if (changed) {
        deck.updatedAt = new Date().toISOString();
        decksChanged = true;
      }
    });
    if (decksChanged) saveCustomDecks();
  }

  function migrateTodaysMisses() {
    const today = dateKey(new Date());
    const dueAt = nextMissDueAt(Date.now());
    const fix = (entry) => {
      if (!entry || entry.dueAt || entry.lastSeen !== today || entry.streak !== 0 || entry.due !== today) return false;
      entry.dueAt = dueAt;
      entry.due = dateKey(new Date(dueAt));
      return true;
    };
    let statsChanged = false;
    Object.values(stats.perCard || {}).forEach((entry) => {
      if (fix(entry)) statsChanged = true;
    });
    if (statsChanged) saveStats();
    let decksChanged = false;
    customDecks.forEach((deck) => {
      let changed = false;
      Object.values(deck.srs || {}).forEach((entry) => {
        if (fix(entry)) changed = true;
      });
      if (changed) {
        deck.updatedAt = new Date().toISOString();
        decksChanged = true;
      }
    });
    if (decksChanged) saveCustomDecks();
  }

  // Gives a graded term its next due time counted from `atMs`: a right answer
  // one interval later, a miss the next 6:00 AM Pacific. Reviews call this with
  // the time the session ended, so every term in a batch comes back together.
  function stampDue(entry, correct, atMs) {
    if (!entry) return;
    if (correct) {
      entry.dueAt = dueAtOnDay(atMs, BOX_INTERVALS_DAYS[Math.min(entry.box || 0, MAX_BOX)]);
    } else {
      entry.dueAt = nextMissDueAt(atMs);
    }
    entry.due = dateKey(new Date(entry.dueAt));
  }

  function isDue(entry, todayKeyStr) {
    if (!entry || !entry.due) return true;
    if (entry.dueAt) return Date.now() >= entry.dueAt;
    return entry.due <= todayKeyStr;
  }

  function applySrsResult(entry, correct, todayKeyStr) {
    const box = entry && typeof entry.box === "number" ? entry.box : 0;
    const streak = entry && typeof entry.streak === "number" ? entry.streak : 0;
    let nextBox;
    let due;
    let dueAt; // the moment the term is due again
    if (correct) {
      // Due again one interval later, at 6:00 that morning.
      nextBox = Math.min(box + 1, MAX_BOX);
      dueAt = dueAtOnDay(Date.now(), BOX_INTERVALS_DAYS[nextBox]);
      due = dateKey(new Date(dueAt));
    } else {
      nextBox = box; // a miss keeps the level; it only comes back sooner
      dueAt = nextMissDueAt(Date.now());
      due = dateKey(new Date(dueAt));
    }
    return {
      box: nextBox,
      due,
      dueAt,
      lastSeen: todayKeyStr,
      streak: correct ? streak + 1 : 0,
    };
  }

  function srsTier(entry) {
    if (!entry || (entry.right === 0 && entry.wrong === 0 && !entry.lastSeen)) return "new";
    const box = entry.box || 0;
    return box >= KNOWN_BOX_THRESHOLD ? "known" : "learning";
  }

  // Picks whichever of two SRS entries reflects the more recent review, for
  // merging local vs. imported state (box/due/streak are state, not
  // counters, so they can't just be summed the way right/wrong are).
  function pickNewerSrs(a, b) {
    const aSeen = (a && a.lastSeen) || "";
    const bSeen = (b && b.lastSeen) || "";
    const newer = bSeen > aSeen ? b : a;
    return {
      box: (newer && newer.box) || 0,
      due: (newer && newer.due) || null,
      dueAt: (newer && newer.dueAt) || undefined,
      lastSeen: (newer && newer.lastSeen) || null,
      streak: (newer && newer.streak) || 0,
    };
  }

  // Records one answer in the daily and per-card counters. The review schedule
  // is updated here too unless `gradeSrs` is false (lessons grade each kanji
  // once, however many questions it had; see gradeLessonTerm).
  // Each device counts its own answers separately (see sync.js): the totals the
  // app shows are the sum over all devices in the sync group.
  let syncCounts = null;

  function ownCounts() {
    const id = getDeviceId();
    if (!syncCounts.devices[id]) syncCounts.devices[id] = { daily: {}, perCard: {} };
    return syncCounts.devices[id];
  }

  function saveSyncCounts() {
    saveJson(SYNC_COUNTS_KEY, syncCounts);
  }

  function bumpOwnCounts(day, cardKey, correct) {
    const own = ownCounts();
    const d = own.daily[day] || (own.daily[day] = { completed: 0, right: 0, wrong: 0, reviews: 0 });
    d.completed++;
    d[correct ? "right" : "wrong"]++;
    const c = own.perCard[cardKey] || (own.perCard[cardKey] = { right: 0, wrong: 0 });
    c[correct ? "right" : "wrong"]++;
    saveSyncCounts();
  }

  // ---------- rank (sumo ranks, levelled up by completing reviews) ----------
  // A review is a question answered correctly in 復習 or すべて復習. Each rank
  // has five levels, and a level takes 100 reviews in the first rank (前相撲),
  // 200 in the next, and so on up to 横綱.

  const RANKS = ["前相撲", "序ノ口", "序二段", "三段目", "幕下", "十両", "前頭", "小結", "関脇", "大関", "横綱"];
  const LEVELS_PER_RANK = 5;

  // Colours (r, g, b), cold to warm: one per rank, and a cycle for the streak
  // that moves on every 10 days.
  const RANK_TONES = [
    "130, 140, 230",
    "100, 165, 240",
    "92, 195, 240",
    "76, 205, 205",
    "100, 215, 160",
    "170, 220, 110",
    "255, 215, 80",
    "255, 175, 90",
    "255, 130, 80",
    "255, 100, 95",
    "235, 60, 60",
  ];
  const STREAK_TONES = [
    "110, 130, 240",
    "92, 180, 240",
    "76, 200, 200",
    "126, 226, 168",
    "255, 210, 77",
    "255, 150, 90",
    "255, 100, 100",
  ];

  function totalReviews() {
    return Object.values(stats.daily || {}).reduce((sum, day) => sum + ((day && day.reviews) || 0), 0);
  }

  function rankInfo(total) {
    let remaining = total;
    for (let i = 0; i < RANKS.length; i++) {
      const perLevel = 100 * (i + 1);
      if (remaining < perLevel * LEVELS_PER_RANK) {
        const level = Math.floor(remaining / perLevel) + 1;
        return {
          name: RANKS[i],
          index: i,
          level,
          toNext: perLevel - (remaining % perLevel),
          nextRank: i + 1 < RANKS.length ? RANKS[i + 1] : null,
          toNextRank: perLevel * LEVELS_PER_RANK - remaining,
          maxed: false,
        };
      }
      remaining -= perLevel * LEVELS_PER_RANK;
    }
    return {
      name: RANKS[RANKS.length - 1],
      index: RANKS.length - 1,
      level: LEVELS_PER_RANK,
      toNext: 0,
      nextRank: null,
      toNextRank: 0,
      maxed: true,
    };
  }

  // Tapping the rank bubble shows how far the next level and the next rank are.
  function openRankModal() {
    const total = totalReviews();
    const rank = rankInfo(total);
    els.rankModal.style.setProperty("--tone", RANK_TONES[rank.index]);
    els.rankModalTitle.textContent = `${rank.name} Lv.${rank.level}`;
    const rows = [];
    if (rank.maxed) {
      rows.push(["", "最高ランクを達成しました。"]);
    } else {
      const lastLevel = rank.level === LEVELS_PER_RANK;
      if (!lastLevel || !rank.nextRank) {
        rows.push(["次のレベルまで", `あと${rank.toNext}回`]);
      }
      if (rank.nextRank) {
        rows.push([`${rank.nextRank}にランクアップまで`, `あと${rank.toNextRank}回`]);
      }
    }
    rows.push(["これまでの復習回数", `${total}回`]);
    els.rankModalBody.innerHTML =
      rows
        .map(([label, value]) =>
          label
            ? `<div class="modal-row"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></div>`
            : `<div class="modal-note">${escapeHtml(value)}</div>`
        )
        .join("") + `<div class="modal-note">復習・すべて復習で正解するたびに1回と数えます。</div>`;
    els.rankModal.hidden = false;
    els.rankModalClose.focus();
  }

  function closeRankModal() {
    els.rankModal.hidden = true;
  }

  els.rank.addEventListener("click", openRankModal);
  els.rankModalClose.addEventListener("click", closeRankModal);
  els.rankModal.addEventListener("click", (event) => {
    if (event.target === els.rankModal) closeRankModal();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !els.rankModal.hidden) closeRankModal();
  });

  function addReviewPoint() {
    const day = dateKey(new Date());
    if (!stats.daily[day]) stats.daily[day] = { completed: 0, right: 0, wrong: 0, reviews: 0 };
    stats.daily[day].reviews = (stats.daily[day].reviews || 0) + 1;
    const own = ownCounts();
    const d = own.daily[day] || (own.daily[day] = { completed: 0, right: 0, wrong: 0, reviews: 0 });
    d.reviews = (d.reviews || 0) + 1;
    saveStats();
    saveSyncCounts();
  }

  // Makes this device's own counters cover whatever the local statistics have
  // beyond what other devices already account for (first run, or after a
  // backup import). Only ever raises a counter, as counters must never go down.
  function reconcileOwnWithStats() {
    const id = getDeviceId();
    const others = { epoch: syncCounts.epoch, devices: { ...syncCounts.devices } };
    delete others.devices[id];
    const otherTotals = KanjiFlashSync.totalCounts(others);
    const own = ownCounts();
    Object.keys(stats.daily || {}).forEach((day) => {
      const mine = own.daily[day] || (own.daily[day] = { completed: 0, right: 0, wrong: 0, reviews: 0 });
      ["completed", "right", "wrong", "reviews"].forEach((field) => {
        const need = (stats.daily[day][field] || 0) - ((otherTotals.daily[day] && otherTotals.daily[day][field]) || 0);
        if (need > mine[field]) mine[field] = need;
      });
    });
    Object.keys(stats.perCard || {}).forEach((key) => {
      const mine = own.perCard[key] || (own.perCard[key] = { right: 0, wrong: 0 });
      ["right", "wrong"].forEach((field) => {
        const need = (stats.perCard[key][field] || 0) - ((otherTotals.perCard[key] && otherTotals.perCard[key][field]) || 0);
        if (need > mine[field]) mine[field] = need;
      });
    });
    saveSyncCounts();
  }

  function initSyncCounts() {
    migrateOldPairing();
    ensureSelfInGroup();
    const saved = loadJson(SYNC_COUNTS_KEY, null);
    syncCounts =
      saved && typeof saved === "object" && saved.devices && typeof saved.devices === "object"
        ? { epoch: Number(saved.epoch) || 0, devices: saved.devices }
        : { epoch: 0, devices: {} };
    ownCounts();
    reconcileOwnWithStats();
  }

  function recordResult(kanjiNum, correct, gradeSrs = true) {
    const day = dateKey(new Date());
    if (!stats.daily[day]) {
      stats.daily[day] = { completed: 0, right: 0, wrong: 0, reviews: 0 };
    }
    stats.daily[day].completed++;
    if (correct) {
      stats.daily[day].right++;
    } else {
      stats.daily[day].wrong++;
    }

    const cardKey = String(kanjiNum);
    if (!stats.perCard[cardKey]) {
      stats.perCard[cardKey] = { right: 0, wrong: 0 };
    }
    if (correct) {
      stats.perCard[cardKey].right++;
    } else {
      stats.perCard[cardKey].wrong++;
    }
    if (gradeSrs) {
      Object.assign(stats.perCard[cardKey], applySrsResult(stats.perCard[cardKey], correct, day));
    }

    bumpOwnCounts(day, cardKey, correct);
    saveStats();
  }

  // A kanji and the word (verb or adjective) that goes with it are scheduled
  // separately: the kanji (its meaning and onyomi) under its number, the word
  // (its reading and meaning) under "w<number>".
  // A kanji, the word (verb or adjective) that goes with it, and the noun made
  // of just that kanji (read as a kunyomi) are scheduled separately: the kanji
  // under its number, the word under "w<number>" and the noun under "n<number>".
  const groupOfType = (type) =>
    type === "wordReading" || type === "wordMeaning"
      ? "word"
      : type === "nounReading" || type === "nounMeaning"
      ? "noun"
      : "kanji";
  const srsKeyOf = (num, group) => (group === "word" ? `w${num}` : group === "noun" ? `n${num}` : String(num));

  function gradeBuiltinSrs(kanjiNum, correct, group = "kanji") {
    const cardKey = srsKeyOf(kanjiNum, group);
    if (!stats.perCard[cardKey]) {
      stats.perCard[cardKey] = { right: 0, wrong: 0 };
    }
    Object.assign(
      stats.perCard[cardKey],
      applySrsResult(stats.perCard[cardKey], correct, dateKey(new Date()))
    );
    saveStats();
  }

  // Progress for an item lives in stats.perCard for the built-in deck and in
  // the deck's own srs (keyed by card front) for a custom deck, so Lessons and
  // Ultimate Challenge share progress with that deck's other study modes.
  function srsOf(item, group = "kanji") {
    if (item.deckId) {
      const deck = customDeckById(item.deckId);
      return (deck && deck.srs && deck.srs[item.front]) || null;
    }
    return stats.perCard[srsKeyOf(item.num, group)] || null;
  }

  // Progress shown by colour. A correct answer moves a card up one box: the
  // lesson takes it to box 1 and each review one higher, so box 2 means one
  // review is done (yellow), 3 two (lime), 4 three (green), 5 four (pink), 6
  // five (purple), 7 six (light blue). Before that a studied card is
  // "learning"; one never
  // studied is "new".
  const REVIEW_STATUS_BY_BOX = { 2: "r1", 3: "r2", 4: "r3", 5: "r4", 6: "r5", 7: "r6" };

  function statusOfEntry(entry, studied) {
    if (!studied || !entry) return "new";
    const box = Math.min(entry.box || 0, MAX_BOX);
    return REVIEW_STATUS_BY_BOX[box] || "learning";
  }

  function isItemStudied(item) {
    const entry = srsOf(item);
    if (!entry) return false;
    return item.deckId ? Boolean(entry.lastSeen) : entry.right > 0 || entry.wrong > 0;
  }

  function recordItemResult(item, correct, gradeSrs = true) {
    if (!item.deckId) {
      recordResult(item.num, correct, gradeSrs);
      return;
    }
    const deck = customDeckById(item.deckId);
    if (deck && gradeSrs) applyCustomSrsResult(deck, item.front, correct);
  }

  function gradeItemSrs(item, correct, group = "kanji") {
    if (!item.deckId) {
      gradeBuiltinSrs(item.num, correct, group);
      return;
    }
    const deck = customDeckById(item.deckId);
    if (deck) applyCustomSrsResult(deck, item.front, correct);
  }

  function getCardStats(kanjiNum) {
    return stats.perCard[String(kanjiNum)] || { right: 0, wrong: 0 };
  }

  // ---------- custom (user-added) answers ----------
  // Stored per kanji as { meaning: string[], onyomi: string[], kunyomi: string[] }.
  // Answers were originally a flat string[] per kanji (before question types
  // were split out); normalizeCustomAnswersShape migrates that old shape by
  // sorting each answer into a bucket based on its script (katakana ->
  // onyomi, hiragana -> kunyomi, else -> meaning).

  const HIRAGANA_RANGE = /[぀-ゟ]/;
  const KATAKANA_RANGE = /[゠-ヿ]/;

  function normalizeCustomAnswersShape(raw) {
    const result = {};
    Object.keys(raw || {}).forEach((key) => {
      const val = raw[key];
      if (Array.isArray(val)) {
        const migrated = { meaning: [], onyomi: [], kunyomi: [] };
        val.forEach((ans) => {
          if (KATAKANA_RANGE.test(ans)) migrated.onyomi.push(ans);
          else if (HIRAGANA_RANGE.test(ans)) migrated.kunyomi.push(ans);
          else migrated.meaning.push(ans);
        });
        result[key] = migrated;
      } else if (val && typeof val === "object") {
        result[key] = {
          meaning: Array.isArray(val.meaning) ? val.meaning : [],
          onyomi: Array.isArray(val.onyomi) ? val.onyomi : [],
          kunyomi: Array.isArray(val.kunyomi) ? val.kunyomi : [],
          wordMeaning: Array.isArray(val.wordMeaning) ? val.wordMeaning : [],
          nounReading: Array.isArray(val.nounReading) ? val.nounReading : [],
          nounMeaning: Array.isArray(val.nounMeaning) ? val.nounMeaning : [],
        };
      }
    });
    return result;
  }

  function loadCustomAnswers() {
    try {
      const raw = localStorage.getItem(CUSTOM_ANSWERS_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch (err) {
      return {};
    }
  }

  function saveCustomAnswers() {
    try {
      localStorage.setItem(CUSTOM_ANSWERS_KEY, JSON.stringify(customAnswers));
    } catch (err) {
      /* localStorage unavailable (private mode, quota, etc.) */
    }
  }

  function getCustomAnswers(kanjiNum, type) {
    const entry = customAnswers[String(kanjiNum)];
    return (entry && entry[type]) || [];
  }

  function getAllCustomAnswers(kanjiNum) {
    return customAnswers[String(kanjiNum)] || null;
  }

  function addCustomAnswer(kanjiNum, type, rawAnswer) {
    const trimmed = rawAnswer.trim();
    if (!trimmed) return;
    const key = String(kanjiNum);
    const entry = customAnswers[key] || { meaning: [], onyomi: [], kunyomi: [] };
    const norm = normalize(trimmed);
    const list = entry[type] || [];
    if (list.some((a) => normalize(a) === norm)) return;
    customAnswers[key] = { ...entry, [type]: [...list, trimmed] };
    saveCustomAnswers();
  }

  function formatCustomAnswersSummary(kanjiNum) {
    const entry = getAllCustomAnswers(kanjiNum);
    if (!entry) return "";
    const parts = [];
    if (entry.kunyomi && entry.kunyomi.length) {
      parts.push(`Kunyomi: ${entry.kunyomi.join(", ")}`);
    }
    if (entry.onyomi && entry.onyomi.length) {
      parts.push(`Onyomi: ${entry.onyomi.join(", ")}`);
    }
    if (entry.meaning && entry.meaning.length) {
      parts.push(`Meaning: ${entry.meaning.join(", ")}`);
    }
    return parts.join(" · ");
  }

  // ---------- custom decks (user-uploaded CSV flashcard sets) ----------
  // Each deck: { id, name, createdAt, updatedAt, cards: [{ front, sections: [{label, value}] }] }.
  // The first CSV column is the card front (no label shown); the header text
  // of every later column becomes a section label on the back, paired with
  // that row's value in the same column.

  function parseCsvText(text) {
    const clean = String(text).replace(/^\uFEFF/, "");
    const rows = [];
    let row = [];
    let field = "";
    let inQuotes = false;
    let i = 0;
    const n = clean.length;
    while (i < n) {
      const c = clean[i];
      if (inQuotes) {
        if (c === '"') {
          if (clean[i + 1] === '"') {
            field += '"';
            i += 2;
            continue;
          }
          inQuotes = false;
          i++;
          continue;
        }
        field += c;
        i++;
        continue;
      }
      if (c === '"') {
        inQuotes = true;
        i++;
        continue;
      }
      if (c === ",") {
        row.push(field);
        field = "";
        i++;
        continue;
      }
      if (c === "\r") {
        i++;
        continue;
      }
      if (c === "\n") {
        row.push(field);
        rows.push(row);
        row = [];
        field = "";
        i++;
        continue;
      }
      field += c;
      i++;
    }
    row.push(field);
    rows.push(row);
    return rows.filter((r) => !(r.length === 1 && r[0].trim() === ""));
  }

  // A header named "<Label> (extra answers)" carries added-answer data
  // (see addCustomDeckAnswer) rather than display content — deckToCsvText
  // emits one of these per column that has any, so re-uploading a deck you
  // exported restores your added answers instead of showing them as a
  // bogus extra flashcard section.
  const EXTRA_ANSWERS_SUFFIX = " (extra answers)";

  // Two optional columns carry Jisho-style labels instead of study content:
  // "Common" ("Common word" or "Uncommon") and "JLPT" ("N3"). They are kept on
  // the card as `tags` and shown as badges, never asked as questions.
  const COMMON_HEADER = "common";
  const JLPT_HEADER = "jlpt";
  const POS_HEADERS = ["part of speech", "pos"];

  // The part of speech column holds Jisho/JMdict-style text such as
  // "verb (ru)", "i-adj" or "noun, suru verb". Each comma-separated part maps
  // to one broad category used for the filters and the badges.
  const POS_CATEGORIES = [
    ["noun", "Noun"],
    ["verb", "Verb"],
    ["adjective", "Adjective"],
    ["adverb", "Adverb"],
    ["pronoun", "Pronoun"],
    ["particle", "Particle"],
    ["conjunction", "Conjunction"],
    ["interjection", "Interjection"],
    ["expression", "Expression"],
    ["auxiliary", "Auxiliary"],
    ["affix", "Prefix / Suffix"],
    ["number", "Number"],
    ["other", "Other"],
  ];
  const POS_LABELS = Object.fromEntries(POS_CATEGORIES);

  function posCategories(raw) {
    const found = new Set();
    String(raw || "")
      .split(",")
      .map((p) => p.trim().toLowerCase())
      .filter(Boolean)
      .forEach((p) => {
        if (/^aux/.test(p)) found.add("auxiliary");
        else if (/^adv/.test(p)) found.add("adverb");
        else if (/verb/.test(p) || p === "kuru") found.add("verb");
        else if (/adj/.test(p)) found.add("adjective");
        else if (/^pron/.test(p)) found.add("pronoun");
        else if (/^part/.test(p)) found.add("particle");
        else if (/^conj/.test(p)) found.add("conjunction");
        else if (/^interj/.test(p)) found.add("interjection");
        else if (/^expr/.test(p)) found.add("expression");
        else if (/suffix|prefix/.test(p)) found.add("affix");
        else if (/^num|^count/.test(p)) found.add("number");
        else if (/^noun|^n$/.test(p)) found.add("noun");
        else found.add("other");
      });
    return Array.from(found);
  }

  function parseTags(commonCell, jlptCell, posCell) {
    const common = /^common/i.test(commonCell) ? true : /^(uncommon|not common)/i.test(commonCell) ? false : null;
    const level = /([1-5])/.exec(jlptCell || "");
    const jlpt = level ? Number(level[1]) : null;
    const pos = posCell ? posCell : null;
    return common === null && jlpt === null && pos === null ? null : { common, jlpt, pos };
  }

  function termTagsHtml(tags) {
    if (!tags) return "";
    const out = [];
    if (tags.common) out.push(`<span class="tag tag-common">Common word</span>`);
    if (tags.jlpt) out.push(`<span class="tag tag-jlpt tag-jlpt${tags.jlpt}">JLPT N${tags.jlpt}</span>`);
    if (tags.common === false && !tags.jlpt) out.push(`<span class="tag">Uncommon</span>`);
    posCategories(tags.pos).forEach((cat) => out.push(`<span class="tag tag-pos">${escapeHtml(POS_LABELS[cat])}</span>`));
    return out.join("");
  }

  // What the lesson filters look at for a card.
  function tagFacets(tags) {
    if (!tags) return null;
    return {
      common: tags.common ? "common" : "other",
      jlpt: tags.jlpt ? String(tags.jlpt) : "none",
      pos: posCategories(tags.pos),
    };
  }

  // Returns { columns, cards, answers }. `columns` is the full ordered
  // header list of regular content columns (kept at the deck level, not
  // just implied by each card's sections) so a column that's blank on
  // every row still round-trips correctly on export — a card's `sections`
  // only lists its non-empty cells. `answers` mirrors deck.answers' shape,
  // parsed out of any "(extra answers)" columns present.
  // A CSV without a header row would lose its first card, whose reading and
  // meaning (e.g. あう, "to meet") become the column names shown on every
  // card. Real column names are never a kana word followed by an English one.
  const KANA_TEXT = /^[ぁ-ゖァ-ヺー、。・,，\/\s~〜～()（）-]+$/;
  const COLUMN_NAMES = /^(かな|ひらがな|カタカナ|ことば|たんご|front|back|word|term|kanji|expression|notes?|example|sentence|translation|romaji|tags?|type|pos|part of speech|jlpt|common|column \d+)$/i;

  function isLostHeaderPair(first, second) {
    const a = String(first || "").trim();
    const b = String(second || "").trim();
    return (
      KANA_TEXT.test(a) &&
      /[ぁ-ゖァ-ヺ]/.test(a) &&
      !READING_LABEL_PATTERN.test(a) &&
      !COLUMN_NAMES.test(a) &&
      /[a-z]/i.test(b) &&
      !/[ぁ-ヿ一-鿿]/.test(b) &&
      !MEANING_LABEL_PATTERN.test(b) &&
      !COLUMN_NAMES.test(b) &&
      !b.endsWith(EXTRA_ANSWERS_SUFFIX)
    );
  }

  // Decks already imported that way get their columns renamed back to Reading
  // and Meaning (cards, and answers added under the old names, included).
  function repairLostHeaders() {
    let changed = false;
    customDecks.forEach((deck) => {
      const columns = deckColumns(deck);
      const rename = {};
      columns.forEach((label, i) => {
        if (i + 1 < columns.length && isLostHeaderPair(label, columns[i + 1])) {
          rename[label] = "Reading";
          rename[columns[i + 1]] = "Meaning";
        }
      });
      if (!Object.keys(rename).length) return;
      const newName = (label) => (Object.prototype.hasOwnProperty.call(rename, label) ? rename[label] : label);
      deck.columns = Array.from(new Set(columns.map(newName)));
      deck.cards.forEach((card) => {
        const seen = new Set();
        card.sections = (card.sections || [])
          .map((section) => ({ ...section, label: newName(section.label) }))
          .filter((section) => !seen.has(section.label) && seen.add(section.label));
      });
      Object.values(deck.answers || {}).forEach((entry) => {
        Object.keys(entry).forEach((label) => {
          const to = newName(label);
          if (to === label) return;
          entry[to] = Array.from(new Set([...(entry[to] || []), ...entry[label]]));
          delete entry[label];
        });
      });
      deck.updatedAt = new Date().toISOString();
      changed = true;
    });
    if (changed) saveCustomDecks();
  }

  // ---------- kana-only terms in the N5-N3 vocabulary decks ----------
  // In the N5, N4 and N3 単語 decks, a term written with any kanji above N2
  // (N1 or on no JLPT list) is turned into its kana reading and loses its
  // reading question, leaving only the meaning. The card keeps the old
  // spelling in `original`; progress and notes move with it.
  const KANA_DECK_NAME = /^N\s*[345].*単語/i;
  const KANJI_CHAR = /[㐀-鿿豈-﫿]/g;
  let knownKanji = null; // the N5-N2 kanji, once loaded

  const hasHardKanji = (text) => (text.match(KANJI_CHAR) || []).some((ch) => !knownKanji.has(ch));

  // The automatic rule: the card as kana only, or null if it should be left as
  // it is (one switched back to kanji in 編集 stays that way).
  function kanaVersion(card) {
    if (card.keepKanji || !card.front || !hasHardKanji(card.front)) return null;
    return kanaCard(card);
  }

  // The kana spelling in a reading cell: its first reading, without notes in
  // brackets or pitch-accent numbers. "" if that isn't kana.
  function kanaSpelling(value) {
    const first = String(value || "")
      .replace(/[(（\[［【][^)）\]］】]*[)）\]］】]/g, "")
      .split(/[、,，;；・\/／\n]/)[0]
      .replace(/[0-9０-９⓪①-⑨.。\s]+$/g, "")
      .trim();
    return /^[ぁ-ゖァ-ヺー〜～\s-]+$/.test(first) ? first : "";
  }

  // The section(s) holding a card's reading: those labelled as readings, or
  // failing that the first one that is written entirely in kana.
  function readingSections(card) {
    const sections = card.sections || [];
    const labelled = sections.filter((s) => kindOfLabel(s.label) === "reading");
    if (labelled.length) return labelled;
    const kana = sections.find((s) => kindOfLabel(s.label) !== "meaning" && kanaSpelling(s.value));
    return kana ? [kana] : [];
  }

  // Why a card with its kanji spelling can't be written in kana, or "" if it can.
  function kanaBlocker(card) {
    if (!card.front || !card.front.match(KANJI_CHAR)) return "漢字がない";
    const reading = readingSections(card);
    if (!reading.length || !kanaSpelling(reading[0].value)) return "かなの読み方がない";
    if (reading.length === (card.sections || []).length) return "意味がない";
    return "";
  }

  // Any card with kanji and a kana reading, written in kana with the reading
  // set aside so it can be brought back; null if it can't be.
  function kanaCard(card) {
    if (kanaBlocker(card)) return null;
    const removedReading = readingSections(card);
    const kana = {
      ...card,
      front: kanaSpelling(removedReading[0].value),
      sections: card.sections.filter((s) => !removedReading.includes(s)),
      original: card.front,
      removedReading,
    };
    delete kana.keepKanji;
    return kana;
  }

  function convertHardKanjiTerms() {
    if (!knownKanji) return;
    let changed = false;
    customDecks.forEach((deck) => {
      if (!KANA_DECK_NAME.test(String(deck.name || "").normalize("NFKC").trim())) return;
      const planned = deck.cards.map((card) => ({ card, kana: kanaVersion(card) }));
      if (!planned.some((p) => p.kana)) return;
      // Terms that would end up spelled the same as another stay in kanji.
      const uses = new Map();
      planned.forEach(({ card, kana }) => {
        const front = kana ? kana.front : card.front;
        uses.set(front, (uses.get(front) || 0) + 1);
      });
      const moved = [];
      const cards = [];
      planned.forEach(({ card, kana }) => {
        // The same term brought back by a re-upload or another device.
        if (kana && deck.cards.some((c) => c.original === card.front && c.front === kana.front)) {
          moved.push([card.front, kana.front]);
        } else if (kana && uses.get(kana.front) === 1) {
          cards.push(kana);
          moved.push([card.front, kana.front]);
        } else {
          cards.push(card);
        }
      });
      if (!moved.length) return;
      deck.cards = cards;
      moved.forEach(([from, to]) => moveTermData(deck, from, to));
      deck.updatedAt = new Date().toISOString();
      changed = true;
    });
    if (changed) saveTermChanges();
  }

  function saveTermChanges() {
    saveCustomDecks();
    saveLeeches();
    saveMnemonics();
    saveJson(FLASH_HISTORY_KEY, flashHistory);
  }

  // 編集: switches one term between its kanji spelling and kana only. Returns
  // a message if it can't.
  function toggleTermKana(deck, index, save = true) {
    const card = deck.cards[index];
    if (!card) return "";
    let next;
    if (card.original) {
      // Older conversions didn't keep the reading: the kana front is it.
      const label = deckColumns(deck).find((c) => kindOfLabel(c) === "reading") || "Reading";
      const reading = card.removedReading || [{ label, value: card.front }];
      next = { ...card, front: card.original, sections: [...reading, ...card.sections], keepKanji: true };
      delete next.original;
      delete next.removedReading;
      delete next.removedAnswers;
    } else {
      next = kanaCard(card);
    }
    if (!next) return "このカードは切り替えできません（読み方と意味が必要です）。";
    if (deck.cards.some((other) => other !== card && other.front === next.front)) {
      return `「${next.front}」のカードがすでにあるため、切り替えできません。`;
    }
    deck.cards[index] = next;
    moveTermData(deck, card.front, next.front);
    // Answers added to the reading come back with it.
    if (card.original && card.removedAnswers) {
      const entry = { ...((deck.answers || {})[next.front] || {}), ...card.removedAnswers };
      deck.answers = { ...(deck.answers || {}), [next.front]: entry };
    }
    deck.updatedAt = new Date().toISOString();
    if (save) saveTermChanges();
    return "";
  }

  // Says why there is nothing to switch.
  function nothingToSwitch(deck, toKana) {
    if (!toKana) return "かな表記に切り替えたカードがないため、漢字に戻すものはありません。";
    const counts = {};
    deck.cards.forEach((card) => {
      const why = card.original ? "すでにかな表記" : kanaBlocker(card);
      if (why) counts[why] = (counts[why] || 0) + 1;
    });
    const detail = Object.entries(counts)
      .map(([why, n]) => `${why} ${n}件`)
      .join("、");
    return `かなにできるカードはありません（${detail || "カードがありません"}）。`;
  }

  // How many of a deck's terms can switch to kana, or back to kanji.
  const kanaSwitchable = (deck, toKana) =>
    deck.cards.filter((card) => (toKana ? !card.original && kanaCard(card) : card.original)).length;

  // 編集: starts a deck's lessons and reviews over. Every term goes back to
  // not studied and its leech status is cleared; the terms already deleted stay
  // deleted, and memos, added answers and the daily history are kept.
  function resetDeckProgress(deckId) {
    const builtin = builtinDeck(deckId);
    if (builtin) {
      const ofDeck = (key) => /^[wn]?\d+$/.test(key) && deckOfKanji(Number(key.replace(/^[wn]/, ""))) === builtin;
      Object.keys(stats.perCard).filter(ofDeck).forEach((key) => delete stats.perCard[key]);
      saveStats();
      // Everyone's counters for these terms, so they are not summed back in.
      Object.values(syncCounts.devices).forEach((device) => {
        Object.keys(device.perCard || {}).filter(ofDeck).forEach((key) => delete device.perCard[key]);
      });
      ownCounts();
      saveSyncCounts();
      Object.keys(leeches).filter((key) => key.startsWith(`${builtin.key}|`)).forEach((key) => delete leeches[key]);
      deckResets = { ...deckResets, [builtin.key]: Date.now() };
      saveJson(DECK_RESETS_KEY, deckResets);
    } else {
      const deck = customDeckById(deckId);
      if (!deck) return;
      deck.srs = {};
      deck.resetAt = Date.now();
      deck.updatedAt = new Date().toISOString();
      Object.keys(leeches).filter((key) => key.startsWith(`${deck.id}|`)).forEach((key) => delete leeches[key]);
      saveCustomDecks();
    }
    saveLeeches();
  }

  // 編集: switches every term that can to kana, or every one back to kanji.
  // Returns what happened, for the status line.
  function switchAllKana(deck, toKana) {
    let done = 0;
    let skipped = 0;
    for (let i = 0; i < deck.cards.length; i++) {
      const card = deck.cards[i];
      if (toKana ? card.original || !kanaCard(card) : !card.original) continue;
      if (toggleTermKana(deck, i, false)) skipped++;
      else done++;
    }
    if (done) saveTermChanges();
    const result = `${done}件を${toKana ? "かな" : "漢字"}にしました。`;
    return skipped ? `${result}同じ表記のカードがある${skipped}件はそのままです。` : result;
  }

  // The 漢字 / かな switch on a term's row in 編集, where it applies.
  function kanaToggleHtml(card) {
    const kana = Boolean(card.original);
    if (!kana && !kanaCard(card)) return "";
    return `<button class="edit-kana" data-action="toggle-kana" type="button" aria-pressed="${kana}" aria-label="${escapeHtml(card.front)}：漢字とかなを切り替え"><span class="${kana ? "" : "on"}">漢</span><span class="${kana ? "on" : ""}">あ</span></button>`;
  }

  // Moves everything saved under a term's old spelling to its new one.
  function moveTermData(deck, from, to) {
    const readingLabels = (label) => kindOfLabel(label) === "reading";
    if (deck.srs && deck.srs[from]) {
      const mine = deck.srs[to];
      if (!mine || String(deck.srs[from].lastSeen || "") > String(mine.lastSeen || "")) deck.srs[to] = deck.srs[from];
      delete deck.srs[from];
    }
    if (deck.answers && deck.answers[from]) {
      const entry = { ...(deck.answers[to] || {}) };
      const target = deck.cards.find((card) => card.front === to);
      Object.entries(deck.answers[from]).forEach(([label, list]) => {
        if (!readingLabels(label) || !target || !target.original) {
          entry[label] = Array.from(new Set([...(entry[label] || []), ...list]));
        } else {
          // Set aside with the reading, for if the kanji comes back.
          target.removedAnswers = { ...(target.removedAnswers || {}), [label]: list };
        }
      });
      deck.answers[to] = entry;
      delete deck.answers[from];
    }
    const oldKey = `${deck.id}|${from}`;
    const newKey = `${deck.id}|${to}`;
    if (leeches[oldKey]) {
      if (!leeches[newKey]) leeches[newKey] = leeches[oldKey];
      delete leeches[oldKey];
    }
    Object.keys(mnemonics).forEach((key) => {
      if (!key.startsWith(`${oldKey}|`)) return;
      const moved = newKey + key.slice(oldKey.length);
      if (!mnemonics[moved]) mnemonics[moved] = mnemonics[key];
      delete mnemonics[key];
    });
    (flashHistory[`custom:${deck.id}`] || []).forEach((entry) => {
      entry.misses = entry.misses.map((key) => (key.startsWith(`${from}|`) ? `${to}|` : key));
    });
  }

  // ---------- grammar decks (N3文法, N2文法) ----------
  // Built into the app from data/grammar.json as ordinary decks with a fixed id,
  // so levels, 復習, リーチ, 編集, reset and sync work as for any deck. Their
  // cards are typed, asking only the meaning. Only the meaning and formation are
  // saved with a card; explanations and examples are read from the data file.
  const GRAMMAR_DECKS = [
    ["grammar-n3", "N3文法", "N3"],
    ["grammar-n2", "N2文法", "N2"],
  ];
  const GRAMMAR_CREATED = "2026-12-03T00:00:00.000Z";
  const grammarData = new Map(); // deck id -> Map(front -> entry)

  function addGrammarDecks(data) {
    const deleted = loadJson(DECK_TOMBSTONES_KEY, {});
    let added = false;
    GRAMMAR_DECKS.forEach(([id, name, level]) => {
      const entries = data[level] || [];
      grammarData.set(id, new Map(entries.map((e) => [e.front, e])));
      if (!entries.length || deleted[id] || customDecks.some((deck) => deck.id === id)) return;
      customDecks.push({
        id,
        name,
        grammar: level,
        columns: ["Meaning", "接続"],
        cards: entries.map((e) => ({
          front: e.front,
          grammar: true,
          sections: [
            { label: "Meaning", value: e.meaning },
            ...(e.formation ? [{ label: "接続", value: e.formation }] : []),
          ],
        })),
        answers: {},
        srs: {},
        createdAt: GRAMMAR_CREATED,
        updatedAt: GRAMMAR_CREATED,
      });
      added = true;
    });
    if (added) saveCustomDecks();
  }

  const grammarEntry = (item) => (grammarData.get(item.grammarRef || item.deckId) || new Map()).get(item.front) || null;
  const isGrammarTerm = (item) => Boolean(item.grammar || item.grammarRef);

  // A grammar pattern as a flashcard: meaning, formation and one example.
  function grammarFlashCard(item) {
    const entry = grammarEntry(item);
    const example = entry && entry.examples[0];
    return {
      front: item.front,
      reading: [],
      meaning: [...item.sections.map((s) => s.value), example && example.jp, example && example.en].filter(Boolean),
    };
  }

  // Grammar is typed, and only its meaning is asked. What counts is a short
  // everyday translation (data/grammar-answers.json), not the explanation saved
  // on the card: ～ことはない is answered by "don't have to".
  const grammarAnswerData = new Map(); // deck id -> { front: [answers] }

  const grammarAnswers = (item) => (grammarAnswerData.get(item.grammarRef || item.deckId) || {})[item.front] || [];
  const isGrammarQuestion = (item, section) =>
    isGrammarTerm(item) && MEANING_LABEL_PATTERN.test(section.label) && grammarAnswers(item).length > 0;

  // A translation reduced for comparing: contractions written out, and case,
  // punctuation and a leading "to" ignored ("Don't have to." = "do not have to").
  function grammarKey(text) {
    return String(text)
      .toLowerCase()
      .replace(/[’‘]/g, "'")
      .replace(/\bwon'?t\b/g, "will not")
      .replace(/\b(can'?t|cannot)\b/g, "can not")
      .replace(/\b(do|does|did|is|are|was|were|has|have|had|should|would|could|must)n'?t\b/g, "$1 not")
      .replace(/\b(it|that|there|what)'s\b/g, "$1 is")
      .replace(/\blet's\b/g, "let us")
      .replace(/\bi'm\b/g, "i am")
      .replace(/\byou're\b/g, "you are")
      .replace(/[^a-z0-9぀-ヿ一-鿿]+/g, " ")
      .trim()
      .replace(/^to /, "");
  }

  // Checks a typed answer for one section of a card of any deck.
  function matchSection(item, section, raw, extra) {
    if (!isGrammarQuestion(item, section)) {
      const set = buildCustomAcceptedAnswers(section.value, extra);
      if (typeof wanakana !== "undefined" && wanakana.isKana(section.value)) {
        set.add(wanakana.toHiragana(section.value));
        set.add(wanakana.toKatakana(section.value));
      }
      return matchAnswer(raw, set, true);
    }
    const accepted = new Set([...grammarAnswers(item), ...extra].map(grammarKey).filter(Boolean));
    const typed = grammarKey(raw);
    const result = matchAnswer(typed, accepted, true);
    // "likely" is not a typo of "unlikely".
    if (result.fuzzy && (result.matched === `un${typed}` || typed === `un${result.matched}`)) {
      return { correct: false, fuzzy: false };
    }
    return result;
  }

  // What is shown after answering: the accepted translations above the sections.
  function sectionsShown(item, sections) {
    const meaning = sections.find((s) => isGrammarQuestion(item, s));
    return meaning ? [{ label: "答え", value: grammarAnswers(item).join(" / ") }, ...sections] : sections;
  }

  // The questions a card has: a grammar pattern only its meaning.
  const askedSections = (card) => (card.grammar ? card.sections.slice(0, 1) : card.sections);

  function buildCustomDeckCards(rows) {
    if (!rows.length) return { columns: [], cards: [], answers: {} };
    if (isLostHeaderPair(rows[0][1], rows[0][2])) rows = [["Front", "Reading", "Meaning"], ...rows];
    const header = rows[0];
    const rawLabels = header.slice(1).map((h, idx) => (h || "").trim() || `Column ${idx + 2}`);
    const columns = [];
    const commonIdx = rawLabels.findIndex((l) => l.toLowerCase() === COMMON_HEADER);
    const jlptIdx = rawLabels.findIndex((l) => l.toLowerCase() === JLPT_HEADER);
    const posIdx = rawLabels.findIndex((l) => POS_HEADERS.includes(l.toLowerCase()));
    // Parallel to rawLabels: null for a regular column, or the label it
    // supplies extra answers for.
    const extraAnswerTarget = rawLabels.map((label, idx) => {
      if (label.endsWith(EXTRA_ANSWERS_SUFFIX)) {
        return label.slice(0, -EXTRA_ANSWERS_SUFFIX.length);
      }
      if (idx !== commonIdx && idx !== jlptIdx && idx !== posIdx) columns.push(label);
      return null;
    });

    const cards = [];
    const answers = {};
    for (let r = 1; r < rows.length; r++) {
      const row = rows[r];
      const front = (row[0] || "").trim();
      if (!front) continue;
      const sections = [];
      rawLabels.forEach((label, idx) => {
        const value = (row[idx + 1] || "").trim();
        if (!value) return;
        if (idx === commonIdx || idx === jlptIdx || idx === posIdx) return;
        const targetLabel = extraAnswerTarget[idx];
        if (targetLabel) {
          const list = value.split(";").map((s) => s.trim()).filter(Boolean);
          if (!list.length) return;
          const existing = (answers[front] && answers[front][targetLabel]) || [];
          answers[front] = {
            ...(answers[front] || {}),
            [targetLabel]: Array.from(new Set([...existing, ...list])),
          };
        } else {
          sections.push({ label, value });
        }
      });
      const tags = parseTags(
        commonIdx >= 0 ? (row[commonIdx + 1] || "").trim() : "",
        jlptIdx >= 0 ? (row[jlptIdx + 1] || "").trim() : "",
        posIdx >= 0 ? (row[posIdx + 1] || "").trim() : ""
      );
      cards.push(tags ? { front, sections, tags } : { front, sections });
    }
    return { columns, cards, answers };
  }

  function csvEscapeField(value) {
    const str = String(value != null ? value : "");
    if (/[",\r\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  }

  // Older decks saved before `columns` was tracked at the deck level don't
  // have it; fall back to the union of section labels actually present
  // across their cards (in first-seen order) so export still works.
  function deckColumns(deck) {
    if (Array.isArray(deck.columns) && deck.columns.length) return deck.columns;
    const seen = [];
    const seenSet = new Set();
    (deck.cards || []).forEach((card) => {
      (card.sections || []).forEach((s) => {
        if (!seenSet.has(s.label)) {
          seenSet.add(s.label);
          seen.push(s.label);
        }
      });
    });
    return seen;
  }

  function deckToCsvText(deck) {
    const columns = deckColumns(deck);
    const answers = deck.answers || {};
    // Only emit an "(extra answers)" column for labels that actually have
    // at least one added answer somewhere in the deck, so decks that never
    // used the feature export exactly as before.
    const extraColumns = columns.filter((label) =>
      deck.cards.some((card) => ((answers[card.front] && answers[card.front][label]) || []).length)
    );
    const hasTags = deck.cards.some((card) => card.tags);
    const header = [
      "Front",
      ...columns,
      ...extraColumns.map((label) => `${label}${EXTRA_ANSWERS_SUFFIX}`),
      ...(hasTags ? ["Common", "JLPT", "Part of speech"] : []),
    ];
    const lines = [header.map(csvEscapeField).join(",")];
    deck.cards.forEach((card) => {
      const valueByLabel = new Map(card.sections.map((s) => [s.label, s.value]));
      const mainCells = columns.map((label) => valueByLabel.get(label) || "");
      const extraCells = extraColumns.map((label) =>
        ((answers[card.front] && answers[card.front][label]) || []).join("; ")
      );
      const tagCells = hasTags
        ? [
            card.tags && card.tags.common ? "Common word" : card.tags && card.tags.common === false ? "Uncommon" : "",
            card.tags && card.tags.jlpt ? `N${card.tags.jlpt}` : "",
            (card.tags && card.tags.pos) || "",
          ]
        : [];
      const row = [card.front, ...mainCells, ...extraCells, ...tagCells];
      lines.push(row.map(csvEscapeField).join(","));
    });
    return lines.join("\r\n");
  }

  function sanitizeFilename(name) {
    const cleaned = String(name || "").trim().replace(/[\\/:*?"<>|]+/g, "_");
    return cleaned || "deck";
  }

  function downloadTextFile(filename, text, mimeType) {
    const blob = new Blob([text], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  const CUSTOM_DECK_TEMPLATE_CSV =
    "Front,Reading,Meaning\r\n" +
    '舞台,ぶたい,"stage, setting (of a story)"\r\n' +
    '幕,まく,"curtain, act (of a play)"\r\n' +
    "猫,ねこ,cat\r\n";

  function loadCustomDecks() {
    try {
      const raw = localStorage.getItem(CUSTOM_DECKS_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch (err) {
      return [];
    }
  }

  function saveCustomDecks() {
    try {
      localStorage.setItem(CUSTOM_DECKS_KEY, JSON.stringify(customDecks));
    } catch (err) {
      /* localStorage unavailable (private mode, quota, etc.) */
    }
  }

  function jsonByteSize(value) {
    try {
      return new Blob([JSON.stringify(value)]).size;
    } catch (err) {
      return JSON.stringify(value).length;
    }
  }

  function makeDeckId() {
    if (window.crypto && typeof crypto.randomUUID === "function") return crypto.randomUUID();
    return `d${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  }

  // Unions added-answer data from a re-uploaded file (parsed "(extra
  // answers)" columns) into a deck's existing answers, deduping by
  // normalized text — never lets a replace/re-import lose answers that
  // were already recorded locally.
  function mergeDeckAnswers(existing, incoming) {
    const merged = { ...(existing || {}) };
    Object.keys(incoming || {}).forEach((front) => {
      const existingEntry = merged[front] || {};
      const combinedEntry = { ...existingEntry };
      Object.keys(incoming[front]).forEach((label) => {
        const existingList = existingEntry[label] || [];
        const seen = new Set(existingList.map((a) => normalize(a)));
        const combinedList = [...existingList];
        incoming[front][label].forEach((a) => {
          const norm = normalize(a);
          if (!seen.has(norm)) {
            seen.add(norm);
            combinedList.push(a);
          }
        });
        combinedEntry[label] = combinedList;
      });
      merged[front] = combinedEntry;
    });
    return merged;
  }

  function upsertCustomDeck(name, cards, columns, parsedAnswers, replaceId) {
    const now = new Date().toISOString();
    let deck = null;
    if (replaceId) {
      const idx = customDecks.findIndex((d) => d.id === replaceId);
      if (idx !== -1) {
        const answers = mergeDeckAnswers(customDecks[idx].answers, parsedAnswers);
        customDecks[idx] = { ...customDecks[idx], name, cards, columns, answers, updatedAt: now };
        deck = customDecks[idx];
      }
    }
    if (!deck) {
      deck = { id: makeDeckId(), name, cards, columns, answers: parsedAnswers || {}, srs: {}, createdAt: now, updatedAt: now };
      customDecks.push(deck);
    }
    saveCustomDecks();
    convertHardKanjiTerms();
    return deck;
  }

  function loadJson(key, fallback) {
    try {
      const parsed = JSON.parse(localStorage.getItem(key) || "null");
      return parsed === null ? fallback : parsed;
    } catch (err) {
      return fallback;
    }
  }

  function saveJson(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (err) {
      /* localStorage unavailable */
    }
  }

  function deleteCustomDeckById(id) {
    customDecks = customDecks.filter((d) => d.id !== id);
    saveCustomDecks();
    // Device sync matches decks by id; the tombstone stops the other device
    // from sending a deleted deck back.
    const tombstones = loadJson(DECK_TOMBSTONES_KEY, {});
    tombstones[id] = new Date().toISOString();
    saveJson(DECK_TOMBSTONES_KEY, tombstones);
  }

  // One button per deck: tapping it starts that deck's review right away.
  // The bubble gets warmer for every 100 reviews waiting (cool blue up to red).
  // The left edge of a deck button shows the review level most of the deck's
  // terms are at, in the same colours as the rest of the app (white for terms
  // not studied yet).
  const STATUS_EDGE = {
    new: "#ffffff",
    learning: "rgb(232, 176, 75)",
    r1: "rgb(245, 224, 70)",
    r2: "rgb(176, 208, 70)",
    r3: "rgb(76, 195, 138)",
    r4: "rgb(240, 111, 168)",
    r5: "rgb(167, 123, 240)",
    r6: "rgb(92, 200, 240)",
  };

  function deckEdgeColor(items) {
    const counts = {};
    items.forEach((item) => {
      const status = statusOfEntry(srsOf(item), isItemStudied(item));
      counts[status] = (counts[status] || 0) + 1;
    });
    let best = "new";
    let most = 0;
    Object.keys(STATUS_EDGE).forEach((status) => {
      if ((counts[status] || 0) > most) {
        best = status;
        most = counts[status];
      }
    });
    return STATUS_EDGE[best];
  }

  function deckReviewButton(name, meta, dueCount) {
    return `
          <button class="deck-review-btn deck-review-btn-chip" data-action="review" type="button"${dueCount ? "" : " disabled"}>
            <span class="deck-review-text">
              <span class="custom-deck-name">${escapeHtml(name)}</span>
              <span class="custom-deck-meta">${escapeHtml(meta)}</span>
            </span>
            <span class="mode-due${dueCount ? ` has-due due-tier-${Math.min(5, Math.floor(dueCount / 100))}` : ""}"><span class="mode-due-num">${dueCount}</span></span>
          </button>`;
  }

  // The number on a deck's button is how many questions its review asks: one
  // for each answer a due term has (meaning, reading, ...).
  function questionCount(items) {
    return items.reduce((n, item) => n + availableQuestionTypes(item).length, 0);
  }

  function customQuestionCount(cards) {
    return cards.reduce((n, card) => n + askedSections(card).length, 0);
  }

  // Each deck has its own リーチ review, started from the button on its row. The
  // number on it is the questions waiting there.
  function deckReviewRow(id, name, meta, items, dueCount) {
    const waiting = questionCount(getLeechItems(id));
    return `
      <div class="custom-deck-row" data-deck-id="${escapeHtml(id)}" style="--deck-color: ${deckEdgeColor(items)}">
        <div class="custom-deck-header">${deckReviewButton(name, meta, dueCount)}
          <button class="leech-btn" data-action="leech" type="button" aria-label="${escapeHtml(name)}のリーチ復習（${waiting}問）"${waiting ? "" : " disabled"}>
            <span class="leech-btn-label">リーチ</span>
            <span class="leech-btn-num">${waiting}</span>
          </button>
        </div>
      </div>`;
  }

  // ---------- deck categories ----------
  // The レッスン, すべて復習 and 復習 deck lists keep their decks in dropdowns by
  // kind, which goes by the deck's name (a 文法 deck says so itself). Which ones
  // are left open is remembered for each list.
  const DECK_CATEGORIES = ["漢字", "単語", "文法", "カスタム"];
  const OPEN_GROUPS_KEY = "kanjiFlashN2.openDeckGroups.v1";

  function deckCategory(id) {
    if (isBuiltinDeck(id)) return "漢字";
    const deck = customDeckById(id);
    if (!deck) return "カスタム";
    if (deck.grammar || deck.name.includes("文法")) return "文法";
    if (deck.name.includes("単語")) return "単語";
    return /漢字|kanji/i.test(deck.name) ? "漢字" : "カスタム";
  }

  // `rows`: [{ id, html, due?, current? }]. A list never opened or closed by
  // hand shows only the category of the deck in use, if it has one.
  function deckGroupsHtml(list, rows) {
    const saved = loadJson(OPEN_GROUPS_KEY, {}) || {};
    return DECK_CATEGORIES.map((category) => {
      const inside = rows.filter((row) => deckCategory(row.id) === category);
      if (!inside.length) return "";
      const key = `${list}:${category}`;
      const open = key in saved ? saved[key] : inside.some((row) => row.current);
      const due = list === "review" ? inside.reduce((n, row) => n + row.due, 0) : null;
      return `
      <details class="deck-group" data-group="${key}"${open ? " open" : ""}>
        <summary class="deck-group-head">
          <span class="deck-group-name">${category}</span>
          <span class="deck-group-count">${inside.length}デッキ</span>
          ${due === null ? "" : `<span class="deck-group-due${due ? " has-due" : ""}">復習待ち ${due}</span>`}
        </summary>
        <div class="deck-group-body">${inside.map((row) => row.html).join("")}</div>
      </details>`;
    }).join("");
  }

  function rememberDeckGroup(event) {
    const head = event.target.closest(".deck-group-head");
    if (!head) return;
    const group = head.parentElement;
    const saved = loadJson(OPEN_GROUPS_KEY, {}) || {};
    saved[group.dataset.group] = !group.open; // the click is about to flip it
    try {
      localStorage.setItem(OPEN_GROUPS_KEY, JSON.stringify(saved));
    } catch (err) {
      /* storage full or blocked: the choice just isn't remembered */
    }
  }

  function renderCustomDecksList() {
    els.customDecksEmpty.hidden = customDecks.length > 0;
    const row = (id, name, count, items, due) => ({ id, due, html: deckReviewRow(id, name, `${count}枚`, items, due) });
    els.customDecksList.innerHTML = deckGroupsHtml("review", [
      ...KANJI_DECKS.map(({ id, name }) =>
        row(id, name, visibleKanji(id).length, visibleKanji(id), unitQuestionCount(getReviewUnits(visibleKanji(id))))
      ),
      ...customDecks.map((deck) =>
        row(deck.id, deck.name, deck.cards.length, deckItems(deck.id), customQuestionCount(getDueCustomCards(deck)))
      ),
    ]);
  }

  els.customDecksList.addEventListener("click", rememberDeckGroup);

  els.customDecksList.addEventListener("click", (event) => {
    const actionBtn = event.target.closest("[data-action]");
    if (!actionBtn) return;
    const row = actionBtn.closest(".custom-deck-row");
    const deckId = row && row.dataset.deckId;
    if (actionBtn.dataset.action === "leech") {
      if (isBuiltinDeck(deckId)) activateDeck(deckId);
      const items = getLeechItems(deckId);
      if (items.length) beginLesson(items, "leech");
      return;
    }
    if (isBuiltinDeck(deckId)) {
      activateDeck(deckId);
      const units = getReviewUnits();
      if (units.length) startReview(units);
      return;
    }
    const deck = customDecks.find((d) => d.id === deckId);
    if (!deck) return;
    const action = actionBtn.dataset.action;
    if (action === "review") {
      startCustomDeckReview(deck);
    }
  });

  // ---------- deck editor ----------
  // Changes here are saved straight to the deck, so Lessons, 復習 and すべて復習
  // (which read the deck when they open) pick them up.

  let editingDeckId = null;
  let lastDeletedCard = null;
  let undoTimer = null;

  function hideEditUndo() {
    window.clearTimeout(undoTimer);
    els.deckEditUndo.hidden = true;
    els.deckEditStatus.hidden = true; // also left behind whenever the screen changes
    lastDeletedCard = null;
  }

  function cardSummary(card) {
    return card.sections.map((s) => s.value).join(" · ");
  }

  // ---------- mnemonics of a term, from 編集 ----------
  // The same notes as the Mnemonic box on the study screen (same keys), for a
  // kanji, its word and its noun, or for a custom card: one note for the
  // meaning and one for the readings of each.

  function deckCardItem(deck, card) {
    return {
      deckId: deck.id,
      front: card.front,
      kanji: card.front,
      sections: card.sections,
      grammar: Boolean(card.grammar),
      grammarRef: card.grammarRef,
    };
  }

  function noteFieldsFor(item) {
    const base = leechKey(item);
    const fields = [
      { label: "Meaning", key: `${base}|meaning` },
      { label: "Readings", key: `${base}|readings` },
    ];
    if (item.word) {
      fields.push({ label: `単語 ${item.word} · Meaning`, key: `${base}|word|meaning` });
      fields.push({ label: `単語 ${item.word} · Readings`, key: `${base}|word|readings` });
    }
    if (item.noun) {
      fields.push({ label: `名詞 ${item.noun} · Meaning`, key: `${base}|noun|meaning` });
      fields.push({ label: `名詞 ${item.noun} · Readings`, key: `${base}|noun|readings` });
    }
    return fields;
  }

  // ---------- added answers of a term, from 編集 ----------
  // The answers added with 答えを追加 while answering, listed per question so
  // they can be looked at, added by hand and removed. A slot is one question:
  // { label, list(), add(text), remove(text) }.

  function answerSlotsFor(item, deck) {
    if (item.sections) {
      return item.sections.map((section) => ({
        label: section.label,
        list: () => getCustomDeckAnswers(deck, item.front, section.label),
        add: (text) => {
          addCustomDeckAnswer(deck, item.front, section.label, text);
          deck.updatedAt = new Date().toISOString();
          saveCustomDecks();
        },
        remove: (text) => {
          const entry = (deck.answers && deck.answers[item.front]) || {};
          const list = (entry[section.label] || []).filter((a) => a !== text);
          deck.answers = { ...(deck.answers || {}), [item.front]: { ...entry, [section.label]: list } };
          deck.updatedAt = new Date().toISOString();
          saveCustomDecks();
        },
      }));
    }
    const slot = (label, bucket) => ({
      label,
      list: () => getCustomAnswers(item.num, bucket),
      add: (text) => addCustomAnswer(item.num, bucket, text),
      remove: (text) => {
        const entry = customAnswers[String(item.num)] || {};
        customAnswers[String(item.num)] = { ...entry, [bucket]: (entry[bucket] || []).filter((a) => a !== text) };
        saveCustomAnswers();
      },
    });
    const slots = [slot("Meaning", "meaning")];
    if (item.onyomi) slots.push(slot("音読み", "onyomi"));
    if (item.word) {
      slots.push(slot("単語の読み方", answerBucket("wordReading")));
      slots.push(slot("Word meaning", "wordMeaning"));
    }
    if (item.noun) {
      slots.push(slot("訓読み", "nounReading"));
      slots.push(slot("Noun meaning", "nounMeaning"));
    }
    return slots;
  }

  function editAnswersButton(slots) {
    const has = slots.some((s) => s.list().length);
    return `<button class="edit-answers${has ? " has-answers" : ""}" data-action="edit-answers" type="button" aria-label="追加した答え">答え</button>`;
  }

  let answersContext = null; // { title, slots }

  function renderAnswersModal() {
    els.answersModalTitle.textContent = answersContext.title;
    els.answersBody.innerHTML = answersContext.slots
      .map((slot, s) => {
        const list = slot.list();
        return `<div class="answer-slot" data-slot="${s}">
          <div class="note-field-label">${escapeHtml(slot.label)}</div>
          ${
            list.length
              ? `<div class="answer-chips">${list
                  .map(
                    (a, i) =>
                      `<span class="answer-chip">${escapeHtml(a)}<button type="button" data-action="remove-answer" data-index="${i}" aria-label="${escapeHtml(a)}を削除">✕</button></span>`
                  )
                  .join("")}</div>`
              : `<div class="answer-none">追加した答えはありません</div>`
          }
          <div class="answer-add">
            <input type="text" placeholder="答えを追加" autocapitalize="off" autocorrect="off" autocomplete="off" spellcheck="false">
            <button class="secondary-btn" type="button" data-action="add-answer">追加</button>
          </div>
        </div>`;
      })
      .join("");
  }

  function openAnswersModal(title, slots) {
    answersContext = { title, slots };
    renderAnswersModal();
    els.answersModal.hidden = false;
  }

  function closeAnswersModal() {
    els.answersModal.hidden = true;
    answersContext = null;
    renderDeckEdit(); // refresh which rows have added answers
  }

  function addAnswerFromInput(slotEl) {
    const input = slotEl.querySelector("input");
    const text = input.value.trim();
    if (!text) return;
    answersContext.slots[Number(slotEl.dataset.slot)].add(text);
    renderAnswersModal();
  }

  els.answersBody.addEventListener("click", (event) => {
    const button = event.target.closest("[data-action]");
    if (!button || !answersContext) return;
    const slotEl = button.closest(".answer-slot");
    const slot = answersContext.slots[Number(slotEl.dataset.slot)];
    if (button.dataset.action === "remove-answer") {
      const answer = slot.list()[Number(button.dataset.index)];
      if (answer !== undefined) slot.remove(answer);
      renderAnswersModal();
    } else if (button.dataset.action === "add-answer") {
      addAnswerFromInput(slotEl);
    }
  });
  els.answersBody.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" || event.isComposing || !event.target.closest(".answer-add input")) return;
    event.preventDefault();
    addAnswerFromInput(event.target.closest(".answer-slot"));
  });
  els.answersModalClose.addEventListener("click", closeAnswersModal);
  els.answersModal.addEventListener("click", (event) => {
    if (event.target === els.answersModal) closeAnswersModal();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !els.answersModal.hidden) closeAnswersModal();
  });

  function editNoteButton(fields) {
    const has = fields.some((f) => mnemonics[f.key] && mnemonics[f.key].text.trim());
    return `<button class="edit-note${has ? " has-note" : ""}" data-action="edit-note" type="button" aria-label="メモ">メモ</button>`;
  }

  function openNoteModal(title, fields) {
    els.noteModalTitle.textContent = title;
    els.noteFields.innerHTML = fields
      .map(
        (f, i) => `<div>
          <div class="note-field-label">${escapeHtml(f.label)}</div>
          <textarea class="note-field-input" rows="2" data-key="${escapeHtml(f.key)}" placeholder="語呂合わせやメモを入力" autocapitalize="off" autocorrect="off" autocomplete="off" spellcheck="false">${escapeHtml(mnemonics[f.key] ? mnemonics[f.key].text : "")}</textarea>
        </div>`
      )
      .join("");
    els.noteModal.hidden = false;
  }

  function closeNoteModal() {
    els.noteModal.hidden = true;
    renderDeckEdit(); // refresh which rows have a note
  }

  // Saved as it is typed, like the box on the study screen.
  els.noteFields.addEventListener("input", (event) => {
    const field = event.target.closest(".note-field-input");
    if (!field) return;
    mnemonics[field.dataset.key] = { text: field.value, at: Date.now() };
    saveMnemonics();
  });
  els.noteModalClose.addEventListener("click", closeNoteModal);
  els.noteModal.addEventListener("click", (event) => {
    if (event.target === els.noteModal) closeNoteModal();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !els.noteModal.hidden) closeNoteModal();
  });

  // The N2漢字 editor shows one kind of term at a time: the kanji, their
  // verbs and adjectives, or their nouns.
  let kanjiEditView = "kanji"; // "kanji" | "word" | "noun"
  const ANSWER_SLOTS_BY_VIEW = {
    kanji: ["Meaning", "音読み"],
    word: ["単語の読み方", "Word meaning"],
    noun: ["訓読み", "Noun meaning"],
  };

  // A term's mnemonic fields and added answers for the view on screen.
  const viewNoteFields = (item) =>
    noteFieldsFor(item).filter((f) => {
      const part = f.key.includes("|word|") ? "word" : f.key.includes("|noun|") ? "noun" : "kanji";
      return part === kanjiEditView;
    });
  const viewAnswerSlots = (item) =>
    answerSlotsFor(item).filter((slot) => ANSWER_SLOTS_BY_VIEW[kanjiEditView].includes(slot.label));
  const viewTerm = (item) => (kanjiEditView === "kanji" ? item.kanji : item[kanjiEditView]);

  function kanjiEditRow(item) {
    const view = kanjiEditView;
    const term = viewTerm(item);
    let status;
    let summary;
    if (view === "kanji") {
      status = statusOfEntry(srsOf(item), isItemStudied(item));
      summary = [item.onyomi || item.kunyomi, item.meaning];
    } else {
      const entry = srsOf(item, view);
      status = statusOfEntry(entry, Boolean(entry && (entry.lastSeen || entry.right > 0 || entry.wrong > 0)));
      summary = [item[`${view}Reading`], item[`${view}Meaning`]];
    }
    // Verbs and adjectives belong to their kanji and can't be deleted alone.
    const remove =
      view === "word"
        ? ""
        : `<button class="edit-delete" data-action="delete-card" type="button" aria-label="${escapeHtml(term)}を削除">✕</button>`;
    const types = view === "word" ? ` data-types="${kanjiWordTypes(item).join(" ")}"` : "";
    return `
        <div class="edit-row status-${status}" data-num="${item.num}"${types}>
          <span class="edit-front">${escapeHtml(term)}</span>
          <span class="edit-sub">${escapeHtml(summary.filter(Boolean).join(" · "))}</span>
          ${editNoteButton(viewNoteFields(item))}
          ${editAnswersButton(viewAnswerSlots(item))}
          ${remove}
        </div>`;
  }

  // 編集 filters: tap colours in the legend and word-type chips to list only
  // those terms. Nothing picked shows everything.
  const editFilter = { deck: "", statuses: new Set(), types: new Set() };

  const rowStatus = (row) => Array.from(row.classList).find((name) => name.startsWith("status-") && name !== "status-dot");
  const rowTypes = (row) => (row.dataset.types || "").split(" ").filter(Boolean);
  const typeMatches = (row) => !editFilter.types.size || rowTypes(row).some((type) => editFilter.types.has(type));

  function renderEditTypes() {
    const rows = Array.from(els.deckEditList.querySelectorAll(".edit-row[data-types]"));
    const chips = FLASH_TYPES.map(([id, label]) => {
      const n = rows.filter((row) => rowTypes(row).includes(id)).length;
      if (!n && !editFilter.types.has(id)) return "";
      const on = editFilter.types.has(id);
      return `<button class="edit-type${on ? " on" : ""}" type="button" data-type="${id}" aria-pressed="${on}">${label}<i>${n}</i></button>`;
    }).join("");
    els.deckEditTypes.innerHTML = chips;
    els.deckEditTypes.hidden = !chips;
  }

  function applyEditFilter() {
    const rows = Array.from(els.deckEditList.querySelectorAll(".edit-row"));
    let shown = 0;
    rows.forEach((row) => {
      const show = (!editFilter.statuses.size || editFilter.statuses.has(rowStatus(row))) && typeMatches(row);
      row.hidden = !show;
      if (show) shown++;
    });
    let empty = els.deckEditList.querySelector(".edit-filter-empty");
    if (rows.length && !shown) {
      if (!empty) {
        els.deckEditList.insertAdjacentHTML("beforeend", `<p class="stats-footnote edit-filter-empty">条件に合う用語がありません。</p>`);
      }
    } else if (empty) {
      empty.remove();
    }
  }

  els.deckEditLegend.addEventListener("click", (event) => {
    const item = event.target.closest(".legend-item");
    if (!item) return;
    const status = rowStatus(item.querySelector(".status-dot"));
    if (editFilter.statuses.has(status)) editFilter.statuses.delete(status);
    else editFilter.statuses.add(status);
    updateLegendCounts();
  });

  els.deckEditTypes.addEventListener("click", (event) => {
    const chip = event.target.closest("[data-type]");
    if (!chip) return;
    const type = chip.dataset.type;
    if (editFilter.types.has(type)) editFilter.types.delete(type);
    else editFilter.types.add(type);
    updateLegendCounts();
  });

  // Under each colour of the legend, how many of the terms of the chosen types
  // are at that level.
  function updateLegendCounts() {
    // Another deck or view starts unfiltered.
    const shownDeck = `${editingDeckId}|${isBuiltinDeck(editingDeckId) ? kanjiEditView : ""}`;
    if (editFilter.deck !== shownDeck) {
      editFilter.deck = shownDeck;
      editFilter.statuses.clear();
      editFilter.types.clear();
    }
    renderEditTypes();
    applyEditFilter();
    els.deckEditLegend.classList.toggle("filtering", editFilter.statuses.size > 0);
    els.deckEditLegend.querySelectorAll(".legend-item").forEach((item) => {
      const dot = item.querySelector(".status-dot");
      const status = Array.from(dot.classList).find((name) => name.startsWith("status-") && name !== "status-dot");
      let count = item.querySelector(".legend-count");
      if (!count) {
        count = document.createElement("b");
        count.className = "legend-count";
        item.appendChild(count);
      }
      const total = Array.from(els.deckEditList.querySelectorAll(`.edit-row.${status}`)).filter(typeMatches).length;
      count.textContent = total;
      // The tile takes the level's colour, and fades when nothing is there.
      item.classList.add(status);
      item.classList.toggle("is-empty", total === 0);
      const picked = editFilter.statuses.has(status);
      item.classList.toggle("picked", picked);
      item.setAttribute("role", "button");
      item.setAttribute("tabindex", "0");
      item.setAttribute("aria-pressed", String(picked));
    });
  }

  function renderKanjiEdit() {
    const view = kanjiEditView;
    const removedCount = kanjiList(editingDeckId).length - visibleKanji(editingDeckId).length;
    els.deckEditLegend.hidden = false;
    els.deckEditToolbar.hidden = view === "word";
    els.deckEditToolbar.querySelectorAll("[data-action]").forEach((btn) => {
      btn.hidden =
        btn.dataset.action !== (view === "noun" ? "restore-nouns" : "restore-kanji") &&
        !(view === "kanji" && btn.dataset.action === "reset-progress");
    });
    const removedNouns = kanjiList(editingDeckId).filter((k) => k.removedNoun).length;
    els.deckEditViewSeg.hidden = false;
    els.deckEditViewSeg.querySelectorAll("button").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.view === view);
      btn.setAttribute("aria-pressed", String(btn.dataset.view === view));
    });
    if (view !== "noun" || removedNouns === 0) els.deckEditRestoreNounsBtn.hidden = true;
    if (view === "noun" && removedNouns === 0) els.deckEditToolbar.hidden = true;
    els.deckEditRestoreNounsBtn.textContent = `削除した名詞を戻す（${removedNouns}）`;
    const terms = byCommonness(visibleKanji(editingDeckId).filter((item) => view === "kanji" || item[view]));
    els.deckEditRestoreBtn.disabled = removedCount === 0;
    els.deckEditRestoreBtn.textContent = removedCount ? `削除した漢字を戻す（${removedCount}）` : "削除した漢字はありません";
    els.deckEditTitle.textContent = builtinDeck(editingDeckId).name;
    els.deckEditList.innerHTML = terms.map(kanjiEditRow).join("");
    updateLegendCounts();
  }

  els.deckEditViewSeg.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-view]");
    if (!btn) return;
    kanjiEditView = btn.dataset.view;
    hideEditUndo();
    renderDeckEdit();
    els.deckEditList.scrollTop = 0;
  });

  // The title of one of your own decks is a button that renames it.
  const renamableDeck = () =>
    editingDeckId && !isBuiltinDeck(editingDeckId) ? customDeckById(editingDeckId) : null;

  function markTitleRenamable() {
    const title = els.deckEditTitle;
    const renamable = Boolean(renamableDeck());
    title.classList.toggle("renamable", renamable);
    if (renamable) {
      title.setAttribute("role", "button");
      title.setAttribute("tabindex", "0");
      title.title = "クリックして名前を変更";
    } else {
      ["role", "tabindex", "title"].forEach((name) => title.removeAttribute(name));
    }
  }

  function renameEditingDeck() {
    const deck = renamableDeck();
    if (deck) renameDeck(deck);
  }

  els.deckEditTitle.addEventListener("click", renameEditingDeck);
  els.deckEditTitle.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    renameEditingDeck();
  });

  function renderDeckEdit() {
    markTitleRenamable();
    els.deckEditNewBtn.hidden = Boolean(editingDeckId);
    if (isBuiltinDeck(editingDeckId)) {
      renderKanjiEdit();
      return;
    }
    const deck = editingDeckId ? customDeckById(editingDeckId) : null;
    if (editingDeckId && !deck) editingDeckId = null;
    els.deckEditViewSeg.hidden = true;
    els.deckEditTypes.hidden = true;
    if (!deck) editFilter.deck = "";
    els.deckEditLegend.hidden = !deck;
    els.deckEditToolbar.hidden = !deck;
    if (deck) {
      els.deckEditToolbar.querySelectorAll("[data-action]").forEach((btn) => {
        btn.hidden = btn.dataset.action === "restore-kanji" || btn.dataset.action === "restore-nouns";
      });
    }
    if (!deck) {
      els.deckEditTitle.textContent = "デッキを編集";
      els.deckEditList.innerHTML =
        KANJI_DECKS.map(
          ({ id, name }) => `
        <button class="edit-row edit-deck-row" type="button" data-edit-deck="${id}" style="--deck-color: ${deckEdgeColor(visibleKanji(id))}">
          <span class="edit-front">${name}</span>
          <span class="edit-sub">${visibleKanji(id).length}枚</span>
        </button>`
        ).join("") +
        customDecks
          .map(
            (d) => `
        <button class="edit-row edit-deck-row" type="button" data-edit-deck="${escapeHtml(d.id)}" style="--deck-color: ${deckEdgeColor(deckItems(d.id))}">
          <span class="edit-front">${escapeHtml(d.name)}</span>
          <span class="edit-sub">${d.cards.length}枚</span>
        </button>`
          )
          .join("");
      return;
    }
    els.deckEditTitle.textContent = deck.name;
    els.deckEditList.innerHTML = deck.cards.length
      ? // Most common first; each row keeps its place in the deck for its buttons.
        byCommonness(deck.cards.map((card, index) => ({ card, index })), ({ card }) => lessonCommonness(card))
          .map(({ card, index }) => {
            const entry = deck.srs && deck.srs[card.front];
            const status = statusOfEntry(entry, Boolean(entry && entry.lastSeen));
            return `
        <div class="edit-row status-${status}" data-index="${index}" data-types="${(cardWordTypes(card).length ? cardWordTypes(card) : ["other"]).join(" ")}">
          <span class="edit-front">${escapeHtml(card.front)}</span>
          <span class="edit-main">
            <span class="edit-sub">${escapeHtml(cardSummary(card))}</span>
            ${card.tags ? `<span class="edit-tags">${termTagsHtml(card.tags)}</span>` : ""}
          </span>
          ${kanaToggleHtml(card)}
          ${editNoteButton(noteFieldsFor(deckCardItem(deck, card)))}
          ${editAnswersButton(answerSlotsFor(deckCardItem(deck, card), deck))}
          <button class="edit-delete" data-action="delete-card" type="button" aria-label="${escapeHtml(card.front)}を削除">✕</button>
        </div>`;
          })
          .join("")
      : `<p class="stats-footnote">このデッキにはカードがありません。</p>`;
    updateLegendCounts();
  }

  function openDeckEdit() {
    editingDeckId = null;
    hideEditUndo();
    renderDeckEdit();
    showScreen("deckEdit");
  }

  function deleteDeckCard(deck, index) {
    const [card] = deck.cards.splice(index, 1);
    if (!card) return;
    const srsEntry = deck.srs && deck.srs[card.front];
    if (deck.srs) delete deck.srs[card.front];
    deck.updatedAt = new Date().toISOString();
    saveCustomDecks();
    lastDeletedCard = { deckId: deck.id, card, index, srsEntry };
    els.deckEditUndoText.textContent = `「${card.front}」を削除しました`;
    els.deckEditUndo.hidden = false;
    window.clearTimeout(undoTimer);
    undoTimer = window.setTimeout(hideEditUndo, 8000);
    renderDeckEdit();
  }

  els.editDecksBtn.addEventListener("click", openDeckEdit);

  // A new deck starts empty, with reading and meaning columns, and opens
  // straight away so terms can be added to it.
  els.deckEditNewBtn.addEventListener("click", () => {
    const name = (window.prompt("新しいデッキの名前") || "").trim();
    if (!name) return;
    const deck = upsertCustomDeck(name, [], ["読み", "意味"], {}, null);
    hideEditUndo();
    editingDeckId = deck.id;
    renderDeckEdit();
  });

  els.deckEditBackBtn.addEventListener("click", () => {
    hideEditUndo();
    if (editingDeckId) {
      editingDeckId = null;
      renderDeckEdit();
    } else {
      showScreen("home");
    }
  });

  els.deckEditList.addEventListener("click", (event) => {
    const open = event.target.closest("[data-edit-deck]");
    if (open) {
      editingDeckId = open.dataset.editDeck;
      hideEditUndo();
      renderDeckEdit();
      return;
    }
    const answers = event.target.closest("[data-action='edit-answers']");
    if (answers) {
      const row = answers.closest(".edit-row");
      if (isBuiltinDeck(editingDeckId)) {
        const item = everyKanji().find((k) => k.num === Number(row.dataset.num));
        if (item) openAnswersModal(viewTerm(item), viewAnswerSlots(item));
      } else {
        const deck = editingDeckId && customDeckById(editingDeckId);
        const card = deck && deck.cards[Number(row.dataset.index)];
        if (card) openAnswersModal(card.front, answerSlotsFor(deckCardItem(deck, card), deck));
      }
      return;
    }
    const note = event.target.closest("[data-action='edit-note']");
    if (note) {
      const row = note.closest(".edit-row");
      if (isBuiltinDeck(editingDeckId)) {
        const item = everyKanji().find((k) => k.num === Number(row.dataset.num));
        if (item) openNoteModal(viewTerm(item), viewNoteFields(item));
      } else {
        const deck = editingDeckId && customDeckById(editingDeckId);
        const card = deck && deck.cards[Number(row.dataset.index)];
        if (card) openNoteModal(card.front, noteFieldsFor(deckCardItem(deck, card)));
      }
      return;
    }
    const kana = event.target.closest("[data-action='toggle-kana']");
    if (kana) {
      const deck = editingDeckId && customDeckById(editingDeckId);
      if (!deck) return;
      const message = toggleTermKana(deck, Number(kana.closest(".edit-row").dataset.index));
      renderDeckEdit();
      els.deckEditStatus.textContent = message;
      els.deckEditStatus.hidden = !message;
      return;
    }
    const del = event.target.closest("[data-action='delete-card']");
    if (del && isBuiltinDeck(editingDeckId)) {
      const num = Number(del.closest(".edit-row").dataset.num);
      const item = everyKanji().find((k) => k.num === num);
      if (!item) return;
      const noun = kanjiEditView === "noun";
      const term = viewTerm(item);
      if (noun) setNounRemoved(num, true);
      else setKanjiRemoved(num, true);
      lastDeletedCard = noun ? { nounNum: num } : { kanjiNum: num };
      els.deckEditUndoText.textContent = `「${term}」を削除しました`;
      els.deckEditUndo.hidden = false;
      window.clearTimeout(undoTimer);
      undoTimer = window.setTimeout(hideEditUndo, 8000);
      renderDeckEdit();
      return;
    }
    const deck = editingDeckId && customDeckById(editingDeckId);
    if (!del || !deck) return;
    deleteDeckCard(deck, Number(del.closest(".edit-row").dataset.index));
  });

  els.deckEditUndoBtn.addEventListener("click", () => {
    const last = lastDeletedCard;
    if (last && last.nounNum !== undefined) {
      setNounRemoved(last.nounNum, false);
      hideEditUndo();
      renderDeckEdit();
      return;
    }
    if (last && last.kanjiNum !== undefined) {
      setKanjiRemoved(last.kanjiNum, false);
      hideEditUndo();
      renderDeckEdit();
      return;
    }
    const deck = last && customDeckById(last.deckId);
    if (!deck) return;
    deck.cards.splice(Math.min(last.index, deck.cards.length), 0, last.card);
    if (last.srsEntry) {
      deck.srs = deck.srs || {};
      deck.srs[last.card.front] = last.srsEntry;
    }
    deck.updatedAt = new Date().toISOString();
    saveCustomDecks();
    hideEditUndo();
    renderDeckEdit();
  });

  // ---------- add terms from JMdict ----------
  // Searches Jotoba (a JMdict front end that allows requests from the
  // browser) by Japanese or English and adds the picked word to the deck being
  // edited as a card: the written form on the front, with its reading and
  // meaning as the card's sections.

  const TERM_SEARCH_URL = "https://jotoba.de/api/search/words";
  const READING_LABEL_PATTERN = /読み|よみ|reading|kana|ふりがな/i;
  const MEANING_LABEL_PATTERN = /意味|いみ|meaning|definition|english/i;
  const MAX_TERM_RESULTS = 10;
  const MAX_ADDED_GLOSSES = 4;
  let termSearchResultsList = [];
  let termSearchToken = 0;

  // JLPT level (1-5) of a word, from data/jlpt-vocab.json: Jonathan Waller's
  // lists (the ones Jisho uses), keyed "written form|reading" per level. It is
  // loaded the first time a search needs it; if it can't be, words just have
  // no level.
  let jlptLevels = null;
  async function loadJlptLevels() {
    if (jlptLevels) return jlptLevels;
    const levels = new Map();
    try {
      const data = await fetch("data/jlpt-vocab.json").then((res) => res.json());
      Object.keys(data).forEach((level) => data[level].forEach((key) => levels.set(key, Number(level))));
      jlptLevels = levels;
    } catch (err) {
      return levels;
    }
    return jlptLevels;
  }

  const wordJlpt = (word) => (jlptLevels && jlptLevels.get(`${wordFront(word)}|${word.reading.kana}`)) || null;

  function termSearchMessage(text) {
    els.termSearchResults.innerHTML = `<div class="term-search-status">${escapeHtml(text)}</div>`;
  }

  function wordFront(word) {
    return word.reading.kanji || word.reading.kana;
  }

  // The first few glosses of the first two senses, e.g. "to eat, to live on".
  function wordMeaning(word) {
    const glosses = [];
    word.senses.slice(0, 2).forEach((sense) => {
      sense.glosses.forEach((g) => {
        if (glosses.length < MAX_ADDED_GLOSSES && !glosses.includes(g)) glosses.push(g);
      });
    });
    return glosses.join(", ");
  }

  // "verb, noun" from Jotoba's [{ Verb: "Ichidan" }, "Noun"] part-of-speech list.
  function wordPos(word) {
    const found = [];
    word.senses.forEach((sense) =>
      (sense.pos || []).forEach((p) => {
        const name = (typeof p === "string" ? p : Object.keys(p)[0] || "").toLowerCase();
        if (name && !found.includes(name)) found.push(name);
      })
    );
    return found.join(", ");
  }

  // Grammar patterns matching a search, from the built-in grammar data: by the
  // pattern for a Japanese query (ignoring ～, A, B and punctuation), by the
  // meaning for an English one.
  const MAX_GRAMMAR_RESULTS = 8;
  let grammarResultsList = []; // [{ deckId, level, entry }]

  function grammarMatches(query) {
    const text = query.trim();
    if (!text) return [];
    const japanese = isKanaOrKanji(text);
    const bare = (s) => s.replace(/[〜～~\sＡＢAB。、，.…?？!！()（）\d]/g, "");
    const wanted = japanese ? bare(text) : text.toLowerCase();
    if (wanted.length < (japanese ? 2 : 3)) return [];
    const word = japanese ? null : new RegExp(`\\b${wanted.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`);
    const found = [];
    GRAMMAR_DECKS.forEach(([deckId, , level]) => {
      (grammarData.get(deckId) || new Map()).forEach((entry) => {
        let rank = null;
        if (japanese) {
          const front = bare(entry.front);
          if (front === wanted) rank = 0;
          else if (front.includes(wanted)) rank = 1;
          else if (front.length >= 2 && wanted.includes(front)) rank = 2;
        } else if (word.test(entry.meaning.toLowerCase())) {
          rank = 3;
        }
        if (rank !== null) found.push({ deckId, level, entry, rank });
      });
    });
    return found.sort((a, b) => a.rank - b.rank || a.entry.front.length - b.entry.front.length).slice(0, MAX_GRAMMAR_RESULTS);
  }

  function grammarResultsHtml(deck) {
    return grammarResultsList
      .map(({ level, entry }, index) => {
        const added = deck.cards.some((c) => c.front === entry.front);
        return `
        <div class="term-result term-result-grammar">
          <span class="term-result-text">
            <span class="term-result-front">${escapeHtml(entry.front)}</span>
            <span class="term-result-meaning">${escapeHtml(entry.meaning)}</span>
            ${entry.formation ? `<span class="term-result-reading">接続：${escapeHtml(entry.formation)}</span>` : ""}
            <span class="edit-tags"><span class="tag tag-grammar">文法 ${level}</span></span>
          </span>
          <button class="secondary-btn term-result-add" type="button" data-grammar="${index}"${added ? " disabled" : ""}>${added ? "追加済み" : "追加"}</button>
        </div>`;
      })
      .join("");
  }

  // A pattern added to a deck of your own. In an ordinary deck it is typed like
  // any card, so its meaning is cut down to the short quoted translations; the
  // formation, explanation and examples stay on its lesson screens.
  function addGrammarToDeck(deck, found) {
    const { deckId, entry } = found;
    if (deck.cards.some((c) => c.front === entry.front)) return;
    const columns = Array.isArray(deck.columns) ? deck.columns : (deck.columns = deckColumns(deck).slice());
    let card;
    if (deck.grammar) {
      card = {
        front: entry.front,
        grammar: true,
        grammarRef: deckId,
        sections: [{ label: "Meaning", value: entry.meaning }, ...(entry.formation ? [{ label: "接続", value: entry.formation }] : [])],
      };
    } else {
      let label = columns.find((c) => MEANING_LABEL_PATTERN.test(c));
      if (!label) columns.push((label = "意味"));
      const quoted = Array.from(entry.meaning.matchAll(/(?<![A-Za-z])'(.+?)'(?![A-Za-z])/g), (m) => m[1]);
      card = { front: entry.front, grammarRef: deckId, sections: [{ label, value: quoted.join(", ") || entry.meaning }] };
    }
    deck.cards.push(card);
    deck.updatedAt = new Date().toISOString();
    saveCustomDecks();
    renderDeckEdit();
  }

  function renderTermResults(note = "") {
    const deck = customDeckById(editingDeckId);
    if (!deck) return;
    if (!termSearchResultsList.length && !grammarResultsList.length) {
      termSearchMessage(note || "見つかりませんでした");
      return;
    }
    const words = termSearchResultsList
      .map((word, index) => {
        const front = wordFront(word);
        const added = deck.cards.some((c) => c.front === front);
        const reading = word.reading.kanji ? word.reading.kana : "";
        return `
        <div class="term-result">
          <span class="term-result-text">
            <span class="term-result-front">${escapeHtml(front)}</span>
            ${reading ? `<span class="term-result-reading">${escapeHtml(reading)}</span>` : ""}
            <span class="term-result-meaning">${escapeHtml(wordMeaning(word))}</span>
            <span class="edit-tags">${termTagsHtml({ common: Boolean(word.common), jlpt: wordJlpt(word), pos: wordPos(word) })}</span>
          </span>
          <button class="secondary-btn term-result-add" type="button" data-index="${index}"${added ? " disabled" : ""}>${added ? "追加済み" : "追加"}</button>
        </div>`;
      })
      .join("");
    els.termSearchResults.innerHTML =
      grammarResultsHtml(deck) + words + (note ? `<div class="term-search-status">${escapeHtml(note)}</div>` : "");
  }

  async function searchTerms(query) {
    const token = ++termSearchToken;
    // Grammar is searched here, so it shows at once and without a network.
    grammarResultsList = grammarMatches(query);
    termSearchResultsList = [];
    if (grammarResultsList.length) renderTermResults("検索中…");
    else termSearchMessage("検索中…");
    try {
      const res = await fetch(TERM_SEARCH_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query, language: "English", no_english: false }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      await loadJlptLevels();
      if (token !== termSearchToken) return;
      termSearchResultsList = (data.words || [])
        .filter((w) => w && w.reading && w.reading.kana && Array.isArray(w.senses) && w.senses.length)
        .slice(0, MAX_TERM_RESULTS);
      renderTermResults();
    } catch (err) {
      if (token !== termSearchToken) return;
      renderTermResults("検索できませんでした。ネットワークを確認してください。");
    }
  }

  function addWordToDeck(deck, word) {
    const front = wordFront(word);
    if (deck.cards.some((c) => c.front === front)) return;
    const columns = Array.isArray(deck.columns) ? deck.columns : (deck.columns = deckColumns(deck).slice());
    const labelFor = (pattern, fallback) => {
      const found = columns.find((c) => pattern.test(c));
      if (found) return found;
      columns.push(fallback);
      return fallback;
    };
    const sections = [];
    if (word.reading.kanji) sections.push({ label: labelFor(READING_LABEL_PATTERN, "読み"), value: word.reading.kana });
    const meaning = wordMeaning(word);
    if (meaning) sections.push({ label: labelFor(MEANING_LABEL_PATTERN, "意味"), value: meaning });
    const pos = wordPos(word);
    deck.cards.push({ front, sections, tags: { common: Boolean(word.common), jlpt: wordJlpt(word), pos: pos || null } });
    deck.updatedAt = new Date().toISOString();
    saveCustomDecks();
    renderDeckEdit();
  }

  // ---------- fill in labels for a deck's cards ----------
  // Looks each card without labels up in JMdict and gives it the common flag,
  // part of speech and JLPT level, which is what the lesson filters use. A
  // card is only labelled when a result has exactly its written form (and its
  // reading, when the deck has one), so a wrong word is never attached.

  const LABEL_LOOKUP_PARALLEL = 3;
  let labelLookupRunning = false;

  const kanaKey = (text) =>
    typeof wanakana !== "undefined" && wanakana.isKana(text) ? wanakana.toHiragana(text) : text;

  function cardReadings(deck, card) {
    return card.sections
      .filter((s) => READING_LABEL_PATTERN.test(s.label))
      .flatMap((s) => s.value.split(/[;,、]/))
      .map((v) => kanaKey(v.trim()))
      .filter(Boolean);
  }

  function findCardWord(deck, card, words) {
    const readings = cardReadings(deck, card);
    return (
      words.find((w) => {
        if (wordFront(w) !== card.front) return false;
        return !readings.length || readings.includes(kanaKey(w.reading.kana));
      }) || null
    );
  }

  async function lookupWords(query) {
    const res = await fetch(TERM_SEARCH_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query, language: "English", no_english: false }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    return (data.words || []).filter((w) => w && w.reading && w.reading.kana && Array.isArray(w.senses));
  }

  async function fetchDeckLabels(deck) {
    if (labelLookupRunning) return;
    const todo = deck.cards.filter((card) => !card.tags);
    if (!todo.length) {
      els.deckEditStatus.textContent = "すべてのカードにラベルがあります。";
      els.deckEditStatus.hidden = false;
      return;
    }
    labelLookupRunning = true;
    els.deckEditTagsBtn.disabled = true;
    els.deckEditStatus.hidden = false;
    await loadJlptLevels();
    let done = 0;
    let labelled = 0;
    let failed = 0;
    const show = () => {
      els.deckEditTagsBtn.textContent = `取得中… ${done}/${todo.length}`;
    };
    show();
    let next = 0;
    const worker = async () => {
      while (next < todo.length) {
        const card = todo[next++];
        try {
          const word = findCardWord(deck, card, await lookupWords(card.front));
          if (word) {
            card.tags = { common: Boolean(word.common), jlpt: wordJlpt(word), pos: wordPos(word) || null };
            labelled++;
          }
        } catch (err) {
          failed++;
        }
        done++;
        show();
      }
    };
    await Promise.all(Array.from({ length: LABEL_LOOKUP_PARALLEL }, worker));
    if (labelled) {
      deck.updatedAt = new Date().toISOString();
      saveCustomDecks();
    }
    labelLookupRunning = false;
    els.deckEditTagsBtn.disabled = false;
    els.deckEditTagsBtn.textContent = "ラベルを取得";
    const skipped = todo.length - labelled - failed;
    els.deckEditStatus.textContent =
      failed === todo.length
        ? "取得できませんでした。ネットワークを確認してください。"
        : `${labelled}枚にラベルを付けました` +
          (skipped ? `（${skipped}枚は一致する単語が見つかりませんでした）` : "") +
          (failed ? `（${failed}枚は取得に失敗しました）` : "");
    if (customDeckById(deck.id) && editingDeckId === deck.id) renderDeckEdit();
  }

  function openTermSearch() {
    termSearchResultsList = [];
    grammarResultsList = [];
    termSearchToken++;
    els.termSearchInput.value = "";
    els.termSearchResults.innerHTML = "";
    els.termSearchModal.hidden = false;
    els.termSearchInput.focus();
  }

  function closeTermSearch() {
    termSearchToken++;
    els.termSearchModal.hidden = true;
  }

  els.termSearchForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const query = els.termSearchInput.value.trim();
    if (query) searchTerms(query);
  });

  els.termSearchResults.addEventListener("click", (event) => {
    const btn = event.target.closest(".term-result-add");
    const deck = customDeckById(editingDeckId);
    if (!btn || !deck || btn.disabled) return;
    if (btn.dataset.grammar !== undefined) {
      const found = grammarResultsList[Number(btn.dataset.grammar)];
      if (found) addGrammarToDeck(deck, found);
      renderTermResults();
      return;
    }
    const word = termSearchResultsList[Number(btn.dataset.index)];
    if (!word) return;
    addWordToDeck(deck, word);
    renderTermResults();
  });

  els.termSearchClose.addEventListener("click", closeTermSearch);
  els.termSearchModal.addEventListener("click", (event) => {
    if (event.target === els.termSearchModal) closeTermSearch();
  });

  els.deckEditToolbar.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-action]");
    if (btn && btn.dataset.action === "reset-progress" && editingDeckId) {
      const name = isBuiltinDeck(editingDeckId) ? builtinDeck(editingDeckId).name : (customDeckById(editingDeckId) || {}).name;
      const question =
        `「${name}」のレッスンと復習の進捗をすべてリセットしますか？\n\nすべての用語が未学習に戻り、リーチも消えます。` +
        `削除した用語は削除されたままで、メモと追加した答えは残ります。元に戻せません。`;
      if (!window.confirm(question)) return;
      resetDeckProgress(editingDeckId);
      renderDeckEdit();
      els.deckEditStatus.textContent = "進捗をリセットしました。";
      els.deckEditStatus.hidden = false;
      return;
    }
    if (btn && btn.dataset.action === "restore-nouns" && isBuiltinDeck(editingDeckId)) {
      Object.keys(nounRemovals).forEach((num) => {
        if (nounRemovals[num].removed && deckOfKanji(Number(num)).id === editingDeckId) setNounRemoved(num, false);
      });
      renderDeckEdit();
      return;
    }
    if (btn && btn.dataset.action === "restore-kanji" && isBuiltinDeck(editingDeckId)) {
      Object.keys(kanjiRemovals).forEach((num) => {
        if (kanjiRemovals[num].removed && deckOfKanji(Number(num)).id === editingDeckId) setKanjiRemoved(num, false);
      });
      hideEditUndo();
      renderDeckEdit();
      return;
    }
    const deck = btn && editingDeckId && customDeckById(editingDeckId);
    if (!deck) return;
    const action = btn.dataset.action;
    if (action === "all-kana" || action === "all-kanji") {
      const toKana = action === "all-kana";
      const count = kanaSwitchable(deck, toKana);
      const question = `「${deck.name}」の${count}件を${toKana ? "かな表記（意味のみ出題）" : "漢字表記"}にしますか？`;
      // With nothing to change, say why instead of doing nothing.
      if (count && !window.confirm(question)) return;
      const message = count ? switchAllKana(deck, toKana) : nothingToSwitch(deck, toKana);
      renderDeckEdit();
      els.deckEditStatus.textContent = message;
      els.deckEditStatus.hidden = false;
    } else if (action === "add-term") {
      openTermSearch();
    } else if (action === "fetch-tags") {
      fetchDeckLabels(deck);
    } else if (action === "download") {
      downloadTextFile(`${sanitizeFilename(deck.name)}.csv`, deckToCsvText(deck), "text/csv;charset=utf-8");
    } else if (action === "replace") {
      pendingReplaceId = deck.id;
      els.csvFileInput.value = "";
      els.csvFileInput.click();
    } else if (action === "delete-deck") {
      const ok = window.confirm(`「${deck.name}」を削除しますか？この操作は元に戻せません。`);
      if (!ok) return;
      deleteCustomDeckById(deck.id);
      hideEditUndo();
      editingDeckId = null;
      renderDeckEdit();
    }
  });

  if (els.downloadTemplateBtn) {
    els.downloadTemplateBtn.addEventListener("click", () => {
      downloadTextFile("deck-template.csv", CUSTOM_DECK_TEMPLATE_CSV, "text/csv;charset=utf-8");
    });
  }

  els.modeCustomDecksBtn.addEventListener("click", () => {
    renderCustomDecksList();
    showScreen("customDecks");
  });

  els.uploadCsvBtn.addEventListener("click", () => {
    pendingReplaceId = null;
    els.csvFileInput.value = "";
    els.csvFileInput.click();
  });

  function isExcelFile(file) {
    return /\.(xlsx|xls)$/i.test(file.name);
  }

  // SheetJS is only needed for the (less common) Excel path, so it's loaded
  // on demand rather than unconditionally on every page load — this is a
  // mobile-first app and most uploads will be plain CSV. The "mini" build
  // (~245KB) covers reading modern .xlsx/.xls; it's cached by the browser
  // after the first load.
  let xlsxLoadPromise = null;
  function ensureXlsxLoaded() {
    if (window.XLSX) return Promise.resolve();
    if (xlsxLoadPromise) return xlsxLoadPromise;
    xlsxLoadPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.mini.min.js";
      script.onload = () => resolve();
      script.onerror = () => {
        xlsxLoadPromise = null;
        reject(new Error("Failed to load Excel support"));
      };
      document.head.appendChild(script);
    });
    return xlsxLoadPromise;
  }

  function excelFileToRows(arrayBuffer) {
    const workbook = XLSX.read(arrayBuffer, { type: "array" });
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: "", raw: false });
    return rows.map((row) => row.map((cell) => String(cell != null ? cell : "")));
  }

  function handleParsedDeckRows(rows, file) {
    const { columns, cards, answers } = buildCustomDeckCards(rows);
    if (!cards.length) {
      window.alert(
        "ファイルにフラッシュカードが見つかりませんでした。1行目に見出しがあり、各行の1列目に内容があることを確認してください。"
      );
      return;
    }
    const replaceId = pendingReplaceId;
    const existing = replaceId ? customDecks.find((d) => d.id === replaceId) : null;
    const defaultName = existing ? existing.name : file.name.replace(/\.(csv|xlsx|xls)$/i, "");
    pendingCsvParse = { cards, columns, answers, replaceId };
    els.customSaveTitle.textContent = existing ? "デッキを置き換え" : "新しいデッキ";
    els.customDeckNameInput.value = defaultName;
    updateCustomSaveNote();
    showScreen("customDeckSave");
  }

  // A new upload with the name of a deck that already exists is merged into
  // that deck instead of making a second one.
  function findDeckByName(name) {
    const wanted = name.trim().toLowerCase();
    return wanted ? customDecks.find((d) => d.name.trim().toLowerCase() === wanted) || null : null;
  }

  // 編集: gives a deck of your own a new name. Its terms and progress are kept
  // (they go by the deck's id).
  function renameDeck(deck) {
    const entered = window.prompt("デッキの新しい名前", deck.name);
    if (entered === null) return;
    const name = entered.replace(/\s+/g, " ").trim().slice(0, 60);
    if (!name || name === deck.name) return;
    const other = findDeckByName(name);
    if ((other && other !== deck) || KANJI_DECKS.some((builtin) => builtin.name === name)) {
      window.alert(`「${name}」という名前のデッキはすでにあります。`);
      return;
    }
    // Two kinds of name change how a deck behaves; say so first.
    const gainsKana = KANA_DECK_NAME.test(name.normalize("NFKC")) && !KANA_DECK_NAME.test(deck.name.normalize("NFKC"));
    if (
      gainsKana &&
      !window.confirm(`「${name}」はN5〜N3の単語デッキの名前です。次に開いたとき、N1以上の漢字を含む用語はかな表記になります。変更しますか？`)
    ) {
      return;
    }
    deck.name = name;
    deck.updatedAt = new Date().toISOString();
    saveCustomDecks();
    renderDeckEdit();
    els.deckEditStatus.textContent = `デッキ名を「${name}」に変更しました。`;
    els.deckEditStatus.hidden = false;
  }

  // The cards of an upload that the deck does not have yet (by front text).
  function newCardsFor(deck, cards) {
    const fronts = new Set(deck.cards.map((c) => c.front));
    return cards.filter((card) => {
      if (fronts.has(card.front)) return false;
      fronts.add(card.front);
      return true;
    });
  }

  function mergeIntoDeck(deck, cards, columns, answers) {
    const added = newCardsFor(deck, cards);
    deck.cards.push(...added);
    deck.columns = Array.from(new Set([...deckColumns(deck), ...columns]));
    deck.answers = mergeDeckAnswers(deck.answers, answers);
    deck.updatedAt = new Date().toISOString();
    saveCustomDecks();
    convertHardKanjiTerms();
    return added.length;
  }

  function updateCustomSaveNote() {
    if (!pendingCsvParse) return;
    const target = pendingCsvParse.replaceId ? null : findDeckByName(els.customDeckNameInput.value);
    const total = pendingCsvParse.cards.length;
    if (target) {
      const fresh = newCardsFor(target, pendingCsvParse.cards).length;
      els.customSaveInfo.textContent = `${total}枚を読み込み · 既存のデッキに統合します（追加${fresh}枚、重複${total - fresh}枚はスキップ）`;
    } else {
      els.customSaveInfo.textContent = `${total}枚を読み込み`;
    }
    els.customSaveConfirmBtn.textContent = target ? "デッキを統合" : "デッキを保存";
    els.customSaveWarning.hidden = true;
  }

  els.customDeckNameInput.addEventListener("input", updateCustomSaveNote);

  els.csvFileInput.addEventListener("change", () => {
    const file = els.csvFileInput.files && els.csvFileInput.files[0];
    if (!file) return;

    if (isExcelFile(file)) {
      ensureXlsxLoaded()
        .then(() => {
          const reader = new FileReader();
          reader.onload = () => {
            try {
              const rows = excelFileToRows(reader.result);
              handleParsedDeckRows(rows, file);
            } catch (err) {
              window.alert("Excelファイルを読み込めませんでした。有効な.xlsxまたは.xlsファイルか確認してください。");
            }
          };
          reader.onerror = () => {
            window.alert("ファイルを読み込めませんでした。もう一度お試しください。");
          };
          reader.readAsArrayBuffer(file);
        })
        .catch(() => {
          window.alert(
            "Excelのサポートを読み込めませんでした。接続を確認してもう一度お試しいただくか、CSVをアップロードしてください。"
          );
        });
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const rows = parseCsvText(String(reader.result || ""));
      handleParsedDeckRows(rows, file);
    };
    reader.onerror = () => {
      window.alert("ファイルを読み込めませんでした。もう一度お試しください。");
    };
    reader.readAsText(file, "UTF-8");
  });

  els.customSaveConfirmBtn.addEventListener("click", () => {
    if (!pendingCsvParse) return;
    const name = els.customDeckNameInput.value.trim() || "Untitled Deck";
    const target = pendingCsvParse.replaceId ? null : findDeckByName(name);
    if (target) {
      mergeIntoDeck(target, pendingCsvParse.cards, pendingCsvParse.columns, pendingCsvParse.answers);
    } else {
      upsertCustomDeck(
        name,
        pendingCsvParse.cards,
        pendingCsvParse.columns,
        pendingCsvParse.answers,
        pendingCsvParse.replaceId
      );
    }
    pendingCsvParse = null;
    renderCustomDecksList();
    showScreen("customDecks");
  });

  els.customSaveCancelBtn.addEventListener("click", () => {
    pendingCsvParse = null;
    showScreen("customDecks");
  });

  // ---------- shared helpers for both custom study modes ----------

  function sectionsToHtml(sections) {
    return sections.length
      ? sections
          .map(
            (s) => `
        <div class="reading-block">
          <div class="reading-label">${escapeHtml(s.label)}</div>
          <div class="reading-value">${escapeHtml(s.value)}</div>
        </div>`
          )
          .join("")
      : `<div class="reading-block"><div class="reading-value">—</div></div>`;
  }

  // Deterministic label -> one of the existing themed badge colors, so
  // different columns in the same deck read as visually distinct without
  // needing to know their names ahead of time.
  const CUSTOM_BADGE_CLASSES = ["", "qt-kunyomi", "qt-onyomi"];
  function badgeClassForLabel(label) {
    let hash = 0;
    for (let i = 0; i < label.length; i++) hash = (hash * 31 + label.charCodeAt(i)) >>> 0;
    return CUSTOM_BADGE_CLASSES[hash % CUSTOM_BADGE_CLASSES.length];
  }

  // Per-deck user-added accepted answers, keyed by card front text (stable
  // across reorders/edits as long as the front text itself doesn't change)
  // and section label. Stored on the deck object itself so it travels
  // through the same local save (and export/import) as everything else.
  function getCustomDeckAnswers(deck, front, label) {
    const entry = (deck.answers && deck.answers[front]) || {};
    return entry[label] || [];
  }

  function addCustomDeckAnswer(deck, front, label, rawAnswer) {
    const trimmed = rawAnswer.trim();
    if (!trimmed) return;
    const norm = normalize(trimmed);
    const entry = (deck.answers && deck.answers[front]) || {};
    const list = entry[label] || [];
    if (list.some((a) => normalize(a) === norm)) return;
    deck.answers = { ...(deck.answers || {}), [front]: { ...entry, [label]: [...list, trimmed] } };
    saveCustomDecks();
  }

  // Per-card SRS state for a custom deck, keyed by front text (same stable
  // key deck.answers already uses). Reuses the same Leitner-box logic as the
  // built-in deck's recordResult via applySrsResult.
  function applyCustomSrsResult(deck, front, correct) {
    const today = dateKey(new Date());
    const srs = deck.srs || {};
    srs[front] = applySrsResult(srs[front], correct, today);
    deck.srs = srs;
    deck.updatedAt = new Date().toISOString();
    saveCustomDecks();
  }

  // Cards previously graded at least once whose SRS box has come due,
  // weakest/most-overdue first — mirrors getReviewCards() for the built-in
  // deck. Never-studied cards aren't included; a first pass through
  // Flashcards or Type Answer is what starts tracking them.
  function getDueCustomCards(deck) {
    const today = dateKey(new Date());
    const srs = deck.srs || {};
    const due = [];
    deck.cards.forEach((card) => {
      const entry = srs[card.front];
      if (!entry || !entry.lastSeen) return;
      if (!isDue(entry, today)) return;
      due.push({ card, box: entry.box || 0, dueDate: entry.due || "" });
    });
    due.sort((a, b) => a.box - b.box || (a.dueDate < b.dueDate ? -1 : a.dueDate > b.dueDate ? 1 : 0));
    return due.map((d) => d.card);
  }

  // A card counts as reviewed once any mode (Flashcards, Type Answer, Review
  // or Quiz) has graded it, i.e. it has an SRS entry with a lastSeen date.
  function isCustomCardReviewed(deck, card) {
    const entry = deck.srs && deck.srs[card.front];
    return Boolean(entry && entry.lastSeen);
  }

  // Only cards with answer data count: the quiz is typed, so a front-only card
  // can't be asked.
  function getUnreviewedCustomCards(deck) {
    return deck.cards.filter((card) => card.sections.length && !isCustomCardReviewed(deck, card));
  }

  // Quiz order: never-reviewed cards first (shuffled, so a partial quiz
  // samples the whole deck rather than just its start), then already-reviewed
  // cards that have gone longest without being seen.
  function buildQuizQueue(deck) {
    const srs = deck.srs || {};
    const seen = deck.cards
      .filter((card) => card.sections.length && isCustomCardReviewed(deck, card))
      .sort((a, b) => (srs[a.front].lastSeen < srs[b.front].lastSeen ? -1 : 1));
    return [...shuffle(getUnreviewedCustomCards(deck)), ...seen];
  }

  // Grades a quiz answer. First-time cards are placed directly into a box
  // based on the self-assessment; already-reviewed cards get a normal grade.
  function applyCustomQuizResult(deck, card, known) {
    if (isCustomCardReviewed(deck, card)) {
      applyCustomSrsResult(deck, card.front, known);
      return;
    }
    const today = dateKey(new Date());
    const box = known ? QUIZ_KNOWN_BOX : 0;
    const [y, m, d] = today.split("-").map(Number);
    const srs = deck.srs || {};
    srs[card.front] = {
      box,
      due: dateKey(new Date(y, m - 1, d + BOX_INTERVALS_DAYS[box])),
      lastSeen: today,
      streak: known ? 1 : 0,
    };
    deck.srs = srs;
    deck.updatedAt = new Date().toISOString();
    saveCustomDecks();
  }

  // Same convention the built-in meaning-matching uses: split on ;/, so a
  // multi-definition value ("stage, setting (of a story)") accepts any one
  // part, plus the whole value verbatim; each candidate also gets plural
  // variants. matchAnswer() itself still requires an exact match for any
  // kana/kanji candidate regardless, so this is safe for non-English data.
  function buildCustomAcceptedAnswers(value, extra) {
    const set = new Set();
    const addWithPlurals = (t) => {
      if (!t) return;
      set.add(t);
      pluralVariants(t).forEach((v) => set.add(v));
    };
    addWithPlurals(normalize(value));
    addWithPlurals(stripParens(normalize(value)));
    splitOutsideParens(value, ";,").forEach((part) => {
      addWithPlurals(normalize(part));
      addWithPlurals(stripParens(normalize(part)));
      // A kana answer is the same in hiragana and in katakana.
      [part.trim(), stripParens(part)].forEach((kana) => {
        if (kana && typeof wanakana !== "undefined" && wanakana.isKana(kana)) {
          set.add(wanakana.toHiragana(kana));
          set.add(wanakana.toKatakana(kana));
        }
      });
    });
    (extra || []).forEach((a) => {
      const t = normalize(a);
      if (t) set.add(t);
    });
    return set;
  }

  // ---------- misses of a 復習 → 暗記カード ----------
  // The questions missed in a review (復習 or リーチ), as flashcard keys per
  // deck. When the session ends they are kept in that deck's タイプ history in
  // 暗記カード, to be practised from there.
  let customReviewMisses = new Map(); // deck id (as in 暗記カード) -> Set of keys

  const REVIEW_CARD_OF_TYPE = {
    meaning: ["kanji", "Meaning"],
    onyomi: ["kanji", "音読み"],
    wordReading: ["word", "単語の読み方"],
    wordMeaning: ["word", "Word meaning"],
    nounReading: ["noun", "訓読み"],
    nounMeaning: ["noun", "Noun meaning"],
  };

  function addReviewMiss(misses, deckId, key) {
    if (!misses.has(deckId)) misses.set(deckId, new Set());
    misses.get(deckId).add(key);
  }

  // A custom deck's card for one section: 単語 decks have one card per term.
  function noteCustomMiss(misses, deckId, front, section) {
    const label = isWordDeck(customDeckById(deckId)) ? "" : displayLabel(section.label, section.value);
    addReviewMiss(misses, `custom:${deckId}`, `${front}|${label}`);
  }

  function noteLessonMiss(misses, item, type) {
    if (item.sections) {
      noteCustomMiss(misses, item.deckId, item.front, item.sections[sectionIndex(type)]);
      return;
    }
    const [part, label] = REVIEW_CARD_OF_TYPE[type] || [];
    if (part) addReviewMiss(misses, deckOfKanji(item.num).id, `${item[part]}|${label}`);
  }

  // Saves the misses to the history (once).
  function keepReviewMisses(misses) {
    misses.forEach((keys, deckId) => {
      if (!keys.size) return;
      const entry = { at: Date.now(), source: "review", total: keys.size, right: 0, wrong: keys.size, misses: Array.from(keys) };
      addFlashHistory(deckId, entry);
    });
    misses.clear();
  }

  function showCustomDeckComplete(deck, mode, count) {
    customCompleteDeck = deck;
    customCompleteMode = mode;
    const shown = typeof count === "number" ? count : deck.cards.length;
    if (mode === "quiz") {
      const left = getUnreviewedCustomCards(deck).length;
      els.customCompleteStat.textContent =
        `${shown}枚中${customQuizKnown}枚正解 · 未復習${left}枚`;
    } else {
      els.customCompleteStat.textContent = `${shown}枚を復習しました`;
    }
    els.customStudyAgainBtn.textContent = mode === "quiz" ? "次のラウンド" : "もう一度学習";
    els.customHomeBtn.hidden = mode !== "review";
    if (mode === "review") keepReviewMisses(customReviewMisses);
    showScreen("customComplete");
  }

  els.customStudyAgainBtn.addEventListener("click", () => {
    if (!customCompleteDeck) {
      showScreen("customDecks");
      return;
    }
    if (customCompleteMode === "type") {
      startCustomDeckType(customCompleteDeck);
    } else if (customCompleteMode === "review") {
      startCustomDeckReview(customCompleteDeck);
    } else if (customCompleteMode === "quiz") {
      startCustomDeckQuiz(customCompleteDeck);
    } else {
      startCustomDeckStudy(customCompleteDeck);
    }
  });

  els.customHomeBtn.addEventListener("click", () => {
    customCompleteDeck = null;
    showScreen("home");
  });

  els.lessonResultsHomeBtn.addEventListener("click", () => showScreen("home"));

  els.customBackToListBtn.addEventListener("click", () => {
    customCompleteDeck = null;
    renderCustomDecksList();
    showScreen("customDecks");
  });

  // ---------- custom deck study: flashcards (tap-to-reveal, Again/Got it grading) ----------

  function startCustomDeckStudy(deck) {
    customStudyDeck = deck;
    customStudyCards = deck.cards;
    customStudyMode = "cards";
    customStudyIndex = 0;
    customStudyFlipped = false;
    showScreen("customStudy");
    renderCustomStudy();
  }

  // Typed-answer review of just this deck's due cards (cards with no answer
  // data can't be typed against, so they're skipped).
  function startCustomDeckReview(deck) {
    const due = getDueCustomCards(deck).filter((c) => c.sections.length);
    if (!due.length) {
      renderCustomDecksList();
      showScreen("customDecks");
      window.alert("このデッキには現在復習するカードがありません。");
      return;
    }
    startCustomTypeSession(deck, buildTypedQuestions(due, true), "review");
  }

  function renderCustomStudy() {
    const cards = customStudyCards;
    const card = cards[customStudyIndex];
    els.customStudyProgress.textContent = `${customStudyIndex + 1} / ${cards.length}`;
    els.customStudyFront.textContent = card.front;
    fitFront(els.customStudyFront, card.front);
    els.customStudyBackSections.innerHTML = sectionsToHtml(card.sections);
    els.customStudyCard.classList.toggle("flipped", customStudyFlipped);
    els.customFlashAgainBtn.disabled = !customStudyFlipped;
    els.customFlashGotItBtn.disabled = !customStudyFlipped;
  }

  function flipCustomCard() {
    if (customStudyFlipped) return;
    customStudyFlipped = true;
    renderCustomStudy();
  }

  function resolveCustomCard(correct) {
    if (!customStudyFlipped) return;
    const card = customStudyCards[customStudyIndex];
    applyCustomSrsResult(customStudyDeck, card.front, correct);
    const nextIndex = customStudyIndex + 1;
    if (nextIndex >= customStudyCards.length) {
      showCustomDeckComplete(customStudyDeck, customStudyMode, customStudyCards.length);
      return;
    }
    customStudyIndex = nextIndex;
    customStudyFlipped = false;
    renderCustomStudy();
  }

  els.customStudyCard.addEventListener("click", () => {
    if (!customStudyFlipped) flipCustomCard();
  });

  els.customStudyCard.addEventListener("keydown", (e) => {
    if (e.code === "Space" || e.code === "Enter") {
      e.preventDefault();
      if (!customStudyFlipped) flipCustomCard();
    } else if (e.code === "ArrowLeft" && customStudyFlipped) {
      resolveCustomCard(false);
    } else if (e.code === "ArrowRight" && customStudyFlipped) {
      resolveCustomCard(true);
    }
  });

  els.customFlashAgainBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    resolveCustomCard(false);
  });

  els.customFlashGotItBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    resolveCustomCard(true);
  });

  els.customStudyBackBtn.addEventListener("click", () => {
    customStudyDeck = null;
    customStudyCards = [];
    renderCustomDecksList();
    showScreen("customDecks");
  });

  // ---------- custom deck study: type answer (sequential, typo + plural tolerant) ----------

  // Typed modes (Type Answer, Quiz, Review) ask every section (reading,
  // meaning, ...) of each card as its own question, shuffled with a term's
  // questions kept apart where possible.
  function buildTypedQuestions(cards, fullyRandom = false) {
    const questions = cards.flatMap((card) => askedSections(card).map((section) => ({ card, section })));
    return fullyRandom ? clusterShuffle(questions, (q) => q.card.front) : spreadQuestions(questions, (q) => q.card);
  }

  function startCustomTypeSession(deck, questions, mode) {
    customTypeDeck = deck;
    customTypeCards = questions.map((q) => q.card);
    customTypeAsked = questions.map((q) => q.section);
    // A term is graded once per session however many questions it has.
    customTermState = new Map();
    questions.forEach((q) => {
      const state = customTermState.get(q.card.front);
      if (state) state.left++;
      else customTermState.set(q.card.front, { left: 1, wrongs: 0, graded: null });
    });
    customTypeMode = mode;
    customTypeIndex = 0;
    customWrapping = false;
    customReviewMisses = new Map();
    customScore = { attempted: new Set(), missed: new Set(), right: 0, wrong: 0 };
    customTypeDone = 0;
    customTypeTotal = questions.length;
    customQuizKnown = 0;
    showScreen("customType");
    renderCustomType();
  }

  function startCustomDeckType(deck) {
    startCustomTypeSession(
      deck,
      buildTypedQuestions(deck.cards.filter((c) => c.sections.length)),
      "type"
    );
  }

  // Typed-answer placement quiz, played in fixed-size rounds (the Quiz
  // Questions setting). Each round draws whole cards, never-reviewed ones
  // first, until it has at least that many questions. Answers are saved as
  // they happen (a miss immediately, a pass once all of a card's questions
  // are right), so quitting mid-round loses nothing and the next round
  // continues with whatever is still unreviewed.
  function startCustomDeckQuiz(deck) {
    const cards = [];
    let questionCount = 0;
    for (const card of buildQuizQueue(deck)) {
      if (questionCount >= settings.quizQuestions) break;
      cards.push(card);
      questionCount += askedSections(card).length;
    }
    startCustomTypeSession(deck, buildTypedQuestions(cards), "quiz");
  }

  // The custom-deck counterpart of alignLessonDueTimes (not for the quiz).
  function alignCustomDueTimes() {
    const deck = customTypeDeck;
    if (!deck || customTypeMode === "quiz") return;
    const end = Date.now();
    let changed = false;
    customTermState.forEach((state, front) => {
      if (!state.graded) return;
      stampDue(deck.srs && deck.srs[front], state.graded === "right", end);
      changed = true;
    });
    if (changed) {
      deck.updatedAt = new Date(end).toISOString();
      saveCustomDecks();
    }
  }

  function gradeCustomTerm(deck, card, correct) {
    if (customTypeMode === "quiz") applyCustomQuizResult(deck, card, correct);
    else applyCustomSrsResult(deck, card.front, correct);
  }

  function renderCustomType() {
    const deck = customTypeDeck;
    const idx = customTypeIndex;
    if (idx >= customTypeCards.length) {
      alignCustomDueTimes();
      // Cards dropped by Wrap up were never started and are not counted.
      showCustomDeckComplete(deck, customTypeMode, Array.from(customTermState.values()).filter((state) => state.started).length);
      return;
    }
    const card = customTypeCards[idx];
    customTypeCurrentSection = customTypeAsked[idx];
    customTypeAnswering = true;
    els.customTypeCard.classList.remove("answer-wrong", "answer-right");
    lockAnswerInput(els.customTypeInput, false);
    bindKanaInput(els.customTypeInput, kanaModeFor(customTypeCurrentSection.value));
    els.customTypeInput.placeholder = answerPlaceholder(customTypeCurrentSection.value);
    els.customTypeInput.value = "";
    els.customTypeFeedback.hidden = true;
    els.customTypeSubmitBtn.textContent = "確認";
    els.customTypeBadge.textContent = displayLabel(customTypeCurrentSection.label, customTypeCurrentSection.value);
    setQuestionTone(
      els.screenCustomType,
      card.grammar || isWordDeck(customTypeDeck) ? "plain" : kindOfLabel(customTypeCurrentSection.label)
    );
    const badgeClass = badgeClassForLabel(customTypeCurrentSection.label);
    els.customTypeBadge.className = "question-type-badge" + (badgeClass ? ` ${badgeClass}` : "");
    els.customTypeFront.textContent = card.front;
    fitFront(els.customTypeFront, card.front);
    els.customTypeProgress.textContent =
      customTypeMode === "quiz"
        ? `${idx + 1} / ${customTypeCards.length} · 新規${getUnreviewedCustomCards(deck).length}`
        : `${customTypeDone} / ${customTypeTotal}`;
    els.customTypeInput.focus();
    updateCustomScore(false);
    updateCustomWrapUpButton();
  }

  function updateCustomTypeFeedbackResult(correct, raw, fuzzy) {
    els.customTypeCard.classList.toggle("answer-wrong", !correct);
    els.customTypeCard.classList.toggle("answer-right", correct);
    els.customTypeFeedbackResult.textContent = correct
      ? fuzzy
        ? "✓ 正解！（ほぼ一致 — 軽いタイプミス）"
        : "✓ 正解！"
      : ""; // a miss is shown by the red bar and the answer below
    els.customTypeFeedbackResult.className =
      "type-feedback-result " + (correct ? "feedback-good" : "feedback-bad");
  }

  function updateCustomAddAnswerButton() {
    const canAdd = !pendingCustomTypeCorrect && Boolean(pendingCustomTypeRawAnswer);
    els.customAddAnswerBtn.hidden = !canAdd;
    els.customAddAnswerRow.hidden = !canAdd;
    if (canAdd) {
      els.customAddAnswerBtnText.textContent = "答えを追加";
    }
  }

  function checkCustomTypeAnswer() {
    const deck = customTypeDeck;
    const card = customTypeCards[customTypeIndex];
    const section = customTypeCurrentSection;
    const raw = els.customTypeInput.value;
    const extra = getCustomDeckAnswers(deck, card.front, section.label);
    const { correct, fuzzy } = matchSection({ ...card, deckId: deck.id }, section, raw, extra);
    const state = customTermState.get(card.front);
    // Outside the quiz a missed question is asked again, so it isn't counted off.
    if (customTypeMode === "quiz" || correct) state.left--;
    if (!correct) {
      state.wrongs++;
      if (!state.graded) {
        // Kept so the miss can be taken back if it is ruled a typo.
        const key = `${deck.id}|${card.front}`;
        state.undo = {
          srs: deck.srs && deck.srs[card.front] ? { ...deck.srs[card.front] } : null,
          leech: leeches[key] ? { ...leeches[key] } : null,
        };
        if (customTypeMode === "review") noteLeechAnswer(key, false, false);
        gradeCustomTerm(deck, card, false);
        state.graded = "wrong";
      }
    }
    if (state.left === 0 && state.wrongs === 0 && !state.graded) {
      if (customTypeMode === "review") noteLeechAnswer(`${deck.id}|${card.front}`, true, true);
      gradeCustomTerm(deck, card, true);
      state.graded = "right";
      if (customTypeMode === "quiz") customQuizKnown++;
    }

    customTypeAnswering = false;
    pendingCustomTypeCorrect = correct;
    pendingCustomTypeRawAnswer = raw.trim();
    updateCustomScore(true);
    lockAnswerInput(els.customTypeInput, true);
    els.customTypeSubmitBtn.textContent = "次へ";

    els.customTypeFeedback.hidden = false;
    els.customTypeFeedback.classList.toggle("quick", correct);
    els.customTypeFeedback.classList.remove("revealed");
    els.customTypeMnemonic.hidden = true;
    els.customTypeExamples.hidden = true;
    updateCustomTypeFeedbackResult(correct, pendingCustomTypeRawAnswer, fuzzy);
    customTypeInfoRevealed = false;
    els.customTypeSections.innerHTML = sectionsToHtml(
      sectionsShown({ ...card, deckId: deck.id }, correct ? card.sections : [section])
    );
    updateCustomAddAnswerButton();

    if (correct) {
      customTypeAutoAdvanceTimer = startAutoAdvance(() => {
        customTypeAutoAdvanceTimer = null;
        if (!customTypeAnswering && pendingCustomTypeCorrect) advanceCustomTypeCard();
      });
    } else {
      els.customTypeInput.focus();
    }
  }

  function customQuestionKey() {
    return `${customTypeCards[customTypeIndex].front}|${customTypeAsked[customTypeIndex].label}`;
  }

  // As in the N2 review: a missed term's later right answers don't count.
  const customTermMissed = () =>
    customTypeMode === "review" && customScore.missed.has(customTypeCards[customTypeIndex].front);

  function updateCustomScore(answeredNow) {
    let pending = null;
    if (answeredNow && customTypeCards[customTypeIndex] && !customScore.attempted.has(customQuestionKey())) {
      pending = pendingCustomTypeCorrect && customTermMissed() ? null : pendingCustomTypeCorrect;
    }
    renderScore(els.customTypeScore, customScore.right, customScore.wrong, pending);
  }

  function updateCustomWrapUpButton() {
    const on = customTypeMode === "review";
    els.customWrapUpBtn.hidden = !on;
    if (!on) return;
    els.customWrapUpBtn.disabled = customWrapping;
    els.customWrapUpBtn.textContent = customWrapping ? "仕上げ中" : "仕上げる";
  }

  // Wrap up for a custom deck's review: only the cards already started are
  // finished; the rest stay due.
  function wrapUpCustomReview() {
    if (customTypeMode !== "review" || customWrapping || !customTypeDeck) return;
    const answeredPending = !customTypeAnswering && customTypeIndex < customTypeCards.length;
    const pendingFront = answeredPending ? customTypeCards[customTypeIndex].front : null;
    const started = (card) => {
      const state = customTermState.get(card.front);
      return card.front === pendingFront || Boolean(state && state.started);
    };
    let keep = 0;
    const droppedCards = new Set();
    for (let i = customTypeIndex + (answeredPending ? 1 : 0); i < customTypeCards.length; i++) {
      if (started(customTypeCards[i])) keep++;
      else droppedCards.add(customTypeCards[i].front);
    }
    if (!window.confirm(wrapUpMessage(keep, droppedCards.size))) return;

    customWrapping = true;
    if (answeredPending) advanceCustomTypeCard(); // finish the answer on screen first
    if (customTypeIndex >= customTypeCards.length) return; // that was the last question
    const front = customTypeCards[customTypeIndex];
    const frontSection = customTypeAsked[customTypeIndex];
    for (let i = customTypeCards.length - 1; i >= customTypeIndex; i--) {
      if (!started(customTypeCards[i])) {
        customTypeCards.splice(i, 1);
        customTypeAsked.splice(i, 1);
      }
    }
    customTypeTotal = customTypeDone + (customTypeCards.length - customTypeIndex);
    if (
      customTypeIndex >= customTypeCards.length ||
      customTypeCards[customTypeIndex] !== front ||
      customTypeAsked[customTypeIndex] !== frontSection
    ) {
      renderCustomType(); // the question on screen is gone (or nothing is left: the session ends)
    } else {
      els.customTypeProgress.textContent = `${customTypeDone} / ${customTypeTotal}`;
      updateCustomWrapUpButton();
    }
  }

  els.customWrapUpBtn.addEventListener("click", wrapUpCustomReview);

  function advanceCustomTypeCard() {
    stopAutoAdvance(customTypeAutoAdvanceTimer);
    customTypeAutoAdvanceTimer = null;
    const answeredState = customTermState.get(customTypeCards[customTypeIndex].front);
    if (answeredState) answeredState.started = true; // for Wrap up
    // Each question counts once, by its first answer.
    const scoreKey = customQuestionKey();
    if (!customScore.attempted.has(scoreKey)) {
      customScore.attempted.add(scoreKey);
      if (!pendingCustomTypeCorrect) customScore.wrong++;
      else if (!customTermMissed()) customScore.right++;
    }
    if (!pendingCustomTypeCorrect) customScore.missed.add(customTypeCards[customTypeIndex].front);
    if (customTypeMode === "review" && !pendingCustomTypeCorrect && customTypeDeck) {
      noteCustomMiss(customReviewMisses, customTypeDeck.id, customTypeCards[customTypeIndex].front, customTypeAsked[customTypeIndex]);
    }
    if (customTypeMode !== "quiz") {
      if (pendingCustomTypeCorrect) {
        customTypeDone++;
        if (customTypeMode === "review") addReviewPoint();
      } else {
        const at = Math.min(customTypeCards.length, customTypeIndex + 1 + REQUEUE_GAP);
        customTypeCards.splice(at, 0, customTypeCards[customTypeIndex]);
        customTypeAsked.splice(at, 0, customTypeAsked[customTypeIndex]);
      }
    }
    customTypeIndex++;
    renderCustomType();
  }

  els.customTypeForm.addEventListener("submit", (e) => {
    e.preventDefault();
    if (customTypeAnswering) {
      if (!els.customTypeInput.value.trim()) return;
      checkCustomTypeAnswer();
    } else {
      advanceCustomTypeCard();
    }
  });

  // Rules the missed question correct, either because the player's answer was
  // added to the card (`addToCard`) or because it was only a typo.
  function acceptCustomMiss(addToCard) {
    if (customTypeAnswering || pendingCustomTypeCorrect || !pendingCustomTypeRawAnswer) return;
    const deck = customTypeDeck;
    const card = customTypeCards[customTypeIndex];
    if (addToCard) addCustomDeckAnswer(deck, card.front, customTypeCurrentSection.label, pendingCustomTypeRawAnswer);
    const state = customTermState.get(card.front);
    state.wrongs--;
    if (customTypeMode !== "quiz") state.left--;
    if (state.wrongs === 0 && state.graded === "wrong" && state.undo) {
      // The miss was already saved as this card's first grade; now that the
      // answer has been accepted, take it back.
      const key = `${deck.id}|${card.front}`;
      deck.srs = deck.srs || {};
      if (state.undo.srs) deck.srs[card.front] = state.undo.srs;
      else delete deck.srs[card.front];
      deck.updatedAt = new Date().toISOString();
      saveCustomDecks();
      if (customTypeMode === "review") {
        if (state.undo.leech) leeches[key] = { ...state.undo.leech, at: Date.now() };
        else delete leeches[key];
        saveLeeches();
      }
      state.graded = null;
    }
    if (state.left === 0 && state.wrongs === 0 && !state.graded) {
      if (customTypeMode === "review") noteLeechAnswer(`${deck.id}|${card.front}`, true, true);
      gradeCustomTerm(deck, card, true);
      state.graded = "right";
      if (customTypeMode === "quiz") customQuizKnown++;
    }
    pendingCustomTypeCorrect = true;
    updateCustomScore(true);
    updateCustomTypeFeedbackResult(true, pendingCustomTypeRawAnswer, !addToCard);
    els.customAddAnswerBtn.hidden = true;
    els.customAddAnswerRow.hidden = true;
    stopAutoAdvance(customTypeAutoAdvanceTimer);
    customTypeAutoAdvanceTimer = startAutoAdvance(() => {
      customTypeAutoAdvanceTimer = null;
      if (!customTypeAnswering && pendingCustomTypeCorrect) advanceCustomTypeCard();
    });
  }

  els.customAddAnswerBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    acceptCustomMiss(true);
  });

  els.customTypoBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    acceptCustomMiss(false);
  });

  els.customTypeBackBtn.addEventListener("click", () => {
    stopAutoAdvance(customTypeAutoAdvanceTimer);
    customTypeAutoAdvanceTimer = null;
    alignCustomDueTimes();
    keepReviewMisses(customReviewMisses); // left early: still in the history
    customTypeDeck = null;
    renderCustomDecksList();
    showScreen("customDecks");
  });

  // ---------- settings ----------

  function loadSettings() {
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") return null;
      return {
        stylizedFont:
          typeof parsed.stylizedFont === "boolean" ? parsed.stylizedFont : true,
        fontScale:
          typeof parsed.fontScale === "number" && parsed.fontScale > 0
            ? parsed.fontScale
            : 1,
        defaultDailyMinutes:
          Number.isFinite(parsed.defaultDailyMinutes) &&
          parsed.defaultDailyMinutes >= MIN_MINUTES &&
          parsed.defaultDailyMinutes <= MAX_MINUTES
            ? parsed.defaultDailyMinutes
            : DEFAULT_MINUTES,
        quizQuestions: Number.isFinite(parsed.quizQuestions)
          ? Math.min(MAX_QUESTIONS, Math.max(MIN_QUESTIONS, parsed.quizQuestions))
          : DEFAULT_QUESTIONS,
        theme: THEMES.includes(parsed.theme) ? parsed.theme : DEFAULT_THEME,
        lessonDeck: typeof parsed.lessonDeck === "string" ? parsed.lessonDeck : "n2-kanji",
        marathonDeck: typeof parsed.marathonDeck === "string" ? parsed.marathonDeck : "n2-kanji",
        marathonIncludeRemoved: parsed.marathonIncludeRemoved === true,
      };
    } catch (err) {
      return null;
    }
  }

  function saveSettings() {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch (err) {
      /* localStorage unavailable (private mode, quota, etc.) */
    }
  }

  function applySettings() {
    document.documentElement.style.setProperty(
      "--font-scale",
      String(settings.fontScale)
    );
    document.body.classList.toggle("no-stylized-font", !settings.stylizedFont);
    document.documentElement.setAttribute("data-theme", settings.theme);
  }

  function refreshSettingsUI() {
    els.stylizedFontToggle.checked = settings.stylizedFont;
    const pct = Math.round(settings.fontScale * 100);
    els.fontSizeSlider.value = String(pct);
    els.fontSizeValue.textContent = `${pct}%`;
    els.quizQuestionsValue.textContent = String(settings.quizQuestions);
    if (els.themeOptions) {
      els.themeOptions.querySelectorAll(".theme-option").forEach((btn) => {
        btn.classList.toggle("active", btn.dataset.themeValue === settings.theme);
      });
    }
  }

  els.settingsBtn.addEventListener("click", () => {
    refreshSettingsUI();
    showScreen("settings");
  });

  if (els.themeOptions) {
    els.themeOptions.addEventListener("click", (event) => {
      const btn = event.target.closest(".theme-option");
      if (!btn || !els.themeOptions.contains(btn)) return;
      const value = btn.dataset.themeValue;
      if (!THEMES.includes(value) || value === settings.theme) return;
      settings.theme = value;
      applySettings();
      refreshSettingsUI();
      saveSettings();
    });
  }

  els.stylizedFontToggle.addEventListener("change", () => {
    settings.stylizedFont = els.stylizedFontToggle.checked;
    applySettings();
    saveSettings();
  });

  els.fontSizeSlider.addEventListener("input", () => {
    const pct = Number(els.fontSizeSlider.value);
    settings.fontScale = pct / 100;
    els.fontSizeValue.textContent = `${pct}%`;
    applySettings();
    saveSettings();
  });

  function changeQuestionSetting(name, amount) {
    settings[name] = Math.min(MAX_QUESTIONS, Math.max(MIN_QUESTIONS, settings[name] + amount));
    refreshSettingsUI();
    saveSettings();
  }

  els.quizQuestionsDownBtn.addEventListener("click", () => changeQuestionSetting("quizQuestions", -1));
  els.quizQuestionsUpBtn.addEventListener("click", () => changeQuestionSetting("quizQuestions", 1));

  // ---------- shared flashcard engine ----------

  function render() {
    if (queue.length === 0) {
      if (mode === "daily") {
        endDailyChallenge();
        return;
      }
      els.kanji.textContent = "完";
      els.frontHint.hidden = true;
      els.congratsMsg.hidden = false;
      els.newDeckBtn.hidden = false;
      els.card.classList.add("complete");
      els.card.classList.remove("flipped");
      els.progress.textContent = `${masteredCount} / ${totalCount} · 完了！`;
      els.againBtn.disabled = true;
      els.gotItBtn.disabled = true;
      if (mode === "marathon") saveState();
      return;
    }
    const item = queue[0];
    els.kanji.textContent = item.kanji;
    els.frontHint.hidden = false;
    els.frontHint.textContent = "タップして答えを見る";
    els.congratsMsg.hidden = true;
    els.newDeckBtn.hidden = true;
    els.card.classList.remove("complete");
    els.kanjiBack.textContent = item.kanji;
    fitFront(els.kanji, item.kanji);
    els.cardLegacyRows.hidden = Boolean(item.sections);
    els.cardSections.hidden = !item.sections;
    if (item.sections) {
      els.cardSections.innerHTML = sectionsToHtml(item.sections);
    } else {
      els.onyomi.textContent = item.onyomi || "—";
      els.kunyomi.textContent = item.kunyomi || "—";
      els.meaning.textContent = item.meaning || "—";
      els.cardWordBlock.hidden = !item.word;
      if (item.word) els.cardWord.textContent = `${item.word}（${item.wordReading}）${item.wordMeaning}`;
    }
    els.cardStats.hidden = Boolean(item.sections);
    const cardStats = getCardStats(item.num);
    els.cardStatsRight.textContent = String(cardStats.right);
    els.cardStatsWrong.textContent = String(cardStats.wrong);
    const customSummary = formatCustomAnswersSummary(item.num);
    if (customSummary) {
      els.cardCustomAnswersList.textContent = customSummary;
      els.cardCustomAnswers.hidden = false;
    } else {
      els.cardCustomAnswers.hidden = true;
    }
    if (mode === "marathon") {
      els.progress.textContent = `${masteredCount} / ${totalCount} · 残り${queue.length}`;
    }
    els.card.classList.toggle("flipped", flipped);
    els.againBtn.disabled = !flipped;
    els.gotItBtn.disabled = !flipped;
    if (mode === "marathon" || mode === "daily") saveState();
  }

  function flipCard() {
    if (queue.length === 0 || flipped || animating) return;
    flipped = true;
    render();
  }

  function resolveCard(correct) {
    if (queue.length === 0 || !flipped || animating) return;
    animating = true;
    els.card.classList.add(correct ? "fly-right" : "fly-left");
    window.setTimeout(() => {
      const item = queue.shift();
      if (correct) {
        masteredCount++;
      }
      recordItemResult(item, correct);
      if (mode === "daily") {
        dailyTally.seen++;
        if (correct) dailyTally.right++;
        else dailyTally.wrong++;
      }
      flipped = false;
      els.card.style.transition = "none";
      els.card.classList.remove("fly-right", "fly-left");
      render();
      void els.card.offsetWidth;
      els.card.style.transition = "";
      animating = false;
    }, 240);
  }

  els.card.addEventListener("click", () => {
    if (animating) return;
    if (queue.length === 0) {
      if (mode === "lesson-type") {
        finishLesson();
        return;
      }
      if (mode === "marathon") {
        reshuffleDeck();
        render();
      }
      return;
    }
    if (!flipped) flipCard();
  });

  els.card.addEventListener("keydown", (e) => {
    if (e.code === "Space" || e.code === "Enter") {
      e.preventDefault();
      if (queue.length === 0) {
        if (mode === "marathon") {
          reshuffleDeck();
          render();
        }
      } else if (!flipped) {
        flipCard();
      }
    } else if (e.code === "ArrowLeft" && flipped) {
      resolveCard(false);
    } else if (e.code === "ArrowRight" && flipped) {
      resolveCard(true);
    }
  });

  els.againBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    resolveCard(false);
  });

  els.gotItBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    resolveCard(true);
  });

  els.newDeckBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    reshuffleDeck();
    render();
  });

  // ---------- marathon mode ----------

  function startMarathon() {
    mode = "marathon";
    els.progress.hidden = false;
    els.timerDisplay.hidden = true;
    flipped = false;
    showScreen("play");
    render();
  }

  // ---------- deck picker ----------

  let deckPickFor = "lesson"; // "lesson" | "marathon"

  function deckPickEntries(includeRemoved = false) {
    const entries = KANJI_DECKS.map(({ id, name }) => ({
      id,
      name,
      count: includeRemoved ? kanjiList(id).length : visibleKanji(id).length,
    }));
    customDecks.forEach((deck) => {
      entries.push({
        id: `custom:${deck.id}`,
        name: deck.name,
        count: deck.cards.filter((card) => card.sections.length).length,
      });
    });
    return entries;
  }

  function openDeckPicker(forMode) {
    deckPickFor = forMode;
    const current = resolveDeckId(forMode === "lesson" ? settings.lessonDeck : settings.marathonDeck);
    els.deckPickTitle.textContent = forMode === "lesson" ? "レッスンのデッキ" : "すべて復習のデッキ";
    // すべて復習 can include the N2 kanji removed in 編集.
    els.deckPickOptions.hidden = forMode === "lesson";
    els.includeRemovedToggle.checked = settings.marathonIncludeRemoved;
    const rows = deckPickEntries(forMode !== "lesson" && settings.marathonIncludeRemoved)
      .map((entry) => {
        const usable = entry.count > 0;
        const html = `
      <button class="deck-pick-item${entry.id === current ? " selected" : ""}" type="button" data-deck="${escapeHtml(entry.id)}" style="--deck-color: ${deckEdgeColor(deckItems(entry.id))}"${usable ? "" : " disabled"}>
        <span class="deck-pick-name">${escapeHtml(entry.name)}</span>
        <span class="deck-pick-meta">${usable ? `${entry.count}枚` : "出題できるカードがありません"}</span>
      </button>`;
        return { id: entry.id.replace(/^custom:/, ""), current: entry.id === current, html };
      });
    els.deckPickList.innerHTML = deckGroupsHtml(forMode, rows);
    els.deckPickList.style.setProperty("--mode-color", forMode === "lesson" ? "#ff5a5a" : "#4d8dff");
    showScreen("deckPick");
  }

  function chooseDeck(forMode, deckId) {
    settings[forMode === "lesson" ? "lessonDeck" : "marathonDeck"] = deckId;
    saveSettings();
    activateDeck(deckId);
    if (forMode === "lesson") {
      renderLessons();
      showScreen("lessons");
    } else {
      startAllReview();
    }
  }

  // すべて復習: every question of every term in the deck, shuffled, each asked
  // once; a report card of the mistakes follows.
  function startAllReview() {
    const pool = isKanjiDeck() && settings.marathonIncludeRemoved ? kanjiList(activeDeckId) : allKanji;
    if (pool.length) beginLesson(shuffle(pool), "all");
  }

  els.includeRemovedToggle.addEventListener("change", () => {
    settings.marathonIncludeRemoved = els.includeRemovedToggle.checked;
    saveSettings();
    openDeckPicker(deckPickFor); // refresh the counts
  });

  els.deckPickList.addEventListener("click", rememberDeckGroup);

  els.deckPickList.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-deck]");
    if (btn && !btn.disabled) chooseDeck(deckPickFor, btn.dataset.deck);
  });

  els.modeMarathonBtn.addEventListener("click", () => {
    if (!n2Kanji.length) return;
    openDeckPicker("marathon");
  });

  els.lessonDeckBtn.addEventListener("click", () => openDeckPicker("lesson"));

  // ---------- lessons ----------

  // `placement` maps a kanji number to the preliminary test's verdict:
  // "known" (answered everything right, kept out of lessons) or "learn".
  // `today` is the day's lesson: the kanji the test caught (see below).
  function normalizeLessonHistory(raw) {
    const history = raw && typeof raw === "object" && raw.completed ? raw : { completed: {} };
    if (!history.placement || typeof history.placement !== "object") history.placement = {};
    const today = history.today;
    history.today =
      today && typeof today.date === "string" && Array.isArray(today.nums)
        ? { date: today.date, nums: today.nums.filter((n) => Number.isFinite(n)) }
        : null;
    return history;
  }

  function loadLessonHistory() {
    try {
      return normalizeLessonHistory(JSON.parse(localStorage.getItem(LESSONS_KEY) || "null"));
    } catch (err) {
      return normalizeLessonHistory(null);
    }
  }

  function saveLessonHistory() {
    try {
      localStorage.setItem(LESSONS_KEY, JSON.stringify(lessonHistory));
    } catch (err) {
      /* localStorage unavailable */
    }
  }

  // Calendar marks are per deck; the built-in deck keeps the plain date key.
  function completedKey(date) {
    return activeDeckId === KANJI_DECK_ID ? date : `${date}|${activeDeckId}`;
  }

  // Today's lesson is the terms the player has selected on the chart.
  // `today.nums` holds the selection for every deck; the active deck's part is
  // whichever of them belong to it. A new day keeps selected terms that were
  // never studied.
  function ensureTodaysLesson() {
    const today = dateKey(new Date());
    if (!lessonHistory.today || lessonHistory.today.date !== today) {
      const previous = lessonHistory.today ? lessonHistory.today.nums : [];
      const carried = previous.filter((num) => {
        const item = kanjiByNum.get(num);
        return item && !isItemStudied(item);
      });
      lessonHistory.today = { date: today, nums: carried };
      saveLessonHistory();
    }
    return lessonHistory.today;
  }

  // Terms whose lesson is already done leave the chart; what is left to pick
  // from (and what counts as selected) is the terms never studied.
  function lessonPending(item) {
    return !isItemStudied(item);
  }

  function todaysNums() {
    const today = ensureTodaysLesson();
    return today.nums.filter((n) => kanjiByNum.has(n) && lessonPending(kanjiByNum.get(n)));
  }

  function todaysLessonCards() {
    return todaysNums().map((num) => kanjiByNum.get(num));
  }

  // A kanji whose lesson is done can still have a verb, adjective or noun
  // that was never studied (one added to the data later, say). Those are
  // offered on their own, as "word:<num>" / "noun:<num>".
  const lessonPartPicks = new Set();

  function pendingParts() {
    const out = [];
    allKanji.forEach((item) => {
      if (item.sections || lessonPending(item)) return;
      ["word", "noun"].forEach((part) => {
        if (!item[part]) return;
        const entry = srsOf(item, part);
        if (entry && (entry.lastSeen || entry.right > 0 || entry.wrong > 0)) return;
        out.push({ item, part, key: `${part}:${item.num}` });
      });
    });
    return out;
  }

  const pickedParts = () => pendingParts().filter((unit) => lessonPartPicks.has(unit.key));
  const byCommonnessUnits = (units) =>
    units
      .map((unit, index) => ({ unit, index, score: lessonCommonness(unit.item) }))
      .sort((a, b) => b.score - a.score || a.index - b.index)
      .map(({ unit }) => unit);

  // Sets one term's selection (rather than toggling it) and returns the state.
  function setLessonSelected(num, on) {
    const today = ensureTodaysLesson();
    const at = today.nums.indexOf(num);
    if (on && at === -1) today.nums.push(num);
    else if (!on && at !== -1) today.nums.splice(at, 1);
    saveLessonHistory();
    return on;
  }

  function toggleLessonSelection(num) {
    const today = ensureTodaysLesson();
    const at = today.nums.indexOf(num);
    if (at === -1) today.nums.push(num);
    else today.nums.splice(at, 1);
    saveLessonHistory();
    return at === -1;
  }

  // Spaced-repetition review queue: any previously-attempted kanji whose SRS
  // box has come due, weakest/most-overdue first. Brand-new kanji are
  // introduced via Lessons instead, not here.
  // Reviews work on units: a kanji (meaning and onyomi) and its word (reading
  // and meaning) are separate units, each due on its own schedule.
  function getReviewUnits(items = allKanji) {
    const today = dateKey(new Date());
    const units = [];
    items.forEach((item) => {
      const entry = srsOf(item);
      if (entry && isItemStudied(item) && isDue(entry, today)) units.push({ item, part: "kanji" });
      if (item.word && !item.deckId) {
        const word = srsOf(item, "word");
        if (word && word.lastSeen && isDue(word, today)) units.push({ item, part: "word" });
      }
      if (item.noun && !item.deckId) {
        const noun = srsOf(item, "noun");
        if (noun && noun.lastSeen && isDue(noun, today)) units.push({ item, part: "noun" });
      }
    });
    return units;
  }

  const unitQuestionCount = (units) =>
    units.reduce((n, u) => n + availableQuestionTypes(u.item, u.part).length, 0);

  function startReview(units) {
    const cards = Array.from(new Set(units.map((u) => u.item)));
    beginLesson(cards, "review", units);
  }

  // Kanji studied before words had their own schedule start the word on the
  // kanji's current one.
  function migrateWordSchedules() {
    let changed = false;
    n2Kanji.forEach((item) => { // only N2 had progress before words did
      const entry = stats.perCard[String(item.num)];
      // A word added later (wordAdded) starts unstudied, to be taken in レッスン.
      if (!item.word || item.wordAdded || !entry || !entry.lastSeen || stats.perCard[`w${item.num}`]) return;
      stats.perCard[`w${item.num}`] = {
        right: 0,
        wrong: 0,
        box: entry.box,
        due: entry.due,
        dueAt: entry.dueAt,
        lastSeen: entry.lastSeen,
        streak: entry.streak,
      };
      changed = true;
    });
    if (changed) saveStats();
  }

  // What a chart tile shows above and below the term: for kanji the reading
  // and meaning; for a custom card its first and last columns.
  function chartParts(item) {
    if (item.sections) {
      const s = item.sections;
      return { above: s.length > 1 ? s[0].value : "", below: s[s.length - 1].value };
    }
    return { above: item.onyomi || item.kunyomi || "", below: item.meaning || "" };
  }

  function updateLessonSelection() {
    const parts = pickedParts().length;
    const count = todaysNums().length + parts;
    els.startLessonBtn.textContent = count ? `レッスンを始める（${count}${parts ? "件" : deckUnit()}）` : "学習する項目を選択";
    els.startLessonBtn.disabled = count === 0;
    els.clearSelectionBtn.disabled = count === 0;
  }

  // ---- lesson filters (labels from the deck's Common / JLPT / part of speech columns)

  const lessonFilters = { common: new Set(), jlpt: new Set(), pos: new Set() };
  let lessonFilterDeckId = null;
  let lessonFilterOpen = false;

  function matchesLessonFilters(item) {
    return Object.keys(lessonFilters).every((group) => {
      const wanted = lessonFilters[group];
      if (!wanted.size) return true;
      if (!item.facets) return false;
      const value = item.facets[group];
      return Array.isArray(value) ? value.some((v) => wanted.has(v)) : wanted.has(value);
    });
  }

  function filterOptions(pending) {
    const count = (group, test) => pending.filter((item) => item.facets && test(item.facets[group])).length;
    const jlptValues = ["5", "4", "3", "2", "1", "none"];
    return [
      {
        group: "common",
        title: "共通性",
        options: [
          ["common", "Common word"],
          ["other", "Not common"],
        ].map(([value, label]) => ({ value, label, n: count("common", (v) => v === value) })),
      },
      {
        group: "jlpt",
        title: "JLPTレベル",
        options: jlptValues.map((value) => ({
          value,
          label: value === "none" ? "No JLPT level" : `JLPT N${value}`,
          n: count("jlpt", (v) => v === value),
        })),
      },
      {
        group: "pos",
        title: "品詞",
        options: POS_CATEGORIES.map(([value, label]) => ({ value, label, n: count("pos", (v) => v.includes(value)) })),
      },
    ].map((g) => ({ ...g, options: g.options.filter((o) => o.n > 0 || lessonFilters[g.group].has(o.value)) }));
  }

  // How common a term is, for ordering レッスン and 編集 (higher is more
  // common). A word of the JLPT lists has a score in data/word-commonness.json
  // (how often it occurs in subtitles); another custom card falls back on its
  // labels (JLPT level, Common); a N2 kanji uses how many JLPT words are written
  // with it (data/n2-kanji.json).
  let wordCommonness = {};

  function lessonCommonness(item) {
    if (!item.sections) return item.common || 0;
    const reading = [...(item.removedReading || []), ...item.sections].find((s) => kindOfLabel(s.label) === "reading");
    const written = item.original || item.front;
    const readings = String(reading ? reading.value : written)
      .split(/[、,，;；・\/／]/)
      .map((r) => r.replace(/[(（][^)）]*[)）]/g, "").trim())
      .filter(Boolean);
    for (const r of readings) {
      const score = wordCommonness[`${written}|${r}`];
      if (score !== undefined) return score;
    }
    const tags = item.tags || {};
    // Below any counted word: its JLPT level (N5 easiest) and Common label.
    return (tags.jlpt ? tags.jlpt * 10 : 0) + (tags.common === true ? 5 : 0);
  }

  // Most common first; terms that tie keep the deck's own order.
  const byCommonness = (list, score = lessonCommonness) =>
    list
      .map((item, index) => ({ item, index, score: score(item) }))
      .sort((a, b) => b.score - a.score || a.index - b.index)
      .map(({ item }) => item);

  function renderTermChart() {
    const selected = new Set(todaysNums());
    const pending = byCommonness(allKanji.filter(lessonPending));
    const tagged = pending.some((item) => item.facets);
    const visible = pending.filter(matchesLessonFilters);
    const activeCount = Object.values(lessonFilters).reduce((n, set) => n + set.size, 0);

    els.lessonFilterBar.hidden = !tagged;
    els.lessonFilterPanel.hidden = !tagged || !lessonFilterOpen;
    els.lessonFilterBtn.textContent = activeCount ? `絞り込み（${activeCount}）` : "絞り込み";
    els.selectShownBtn.hidden = !activeCount;
    if (tagged && lessonFilterOpen) {
      els.lessonFilterPanel.innerHTML =
        filterOptions(pending)
          .filter((g) => g.options.length)
          .map(
            (g) => `
        <div class="filter-group">
          <div class="filter-title">${g.title}</div>
          <div class="filter-chips">${g.options
            .map(
              (o) =>
                `<button class="filter-chip${lessonFilters[g.group].has(o.value) ? " on" : ""}" type="button" data-group="${g.group}" data-value="${escapeHtml(o.value)}">${escapeHtml(o.label)} <i>${o.n}</i></button>`
            )
            .join("")}</div>
        </div>`
          )
          .join("") +
        `<button class="secondary-btn filter-clear" type="button" data-action="clear-filters"${activeCount ? "" : " disabled"}>絞り込みを解除</button>`;
    }

    // Words and nouns left over from kanji already learned, listed after the
    // kanji.
    const leftovers = activeCount ? [] : byCommonnessUnits(pendingParts());
    els.lessonSubtitle.textContent = !pending.length && !leftovers.length
      ? `すべての${deckNoun()}のレッスンが完了しました。復習で定着させましょう。`
      : activeCount
      ? `${visible.length}件を表示中（全${pending.length}件）。タップして選択してください。`
      : pending.length
      ? "よく使われる順に並んでいます。"
      : "";
    els.lessonSubtitle.hidden = !els.lessonSubtitle.textContent;
    els.termChart.innerHTML = visible.length
      ? visible
          .map((item) => {
            const parts = chartParts(item);
            const classes = `term-tile${selected.has(item.num) ? " selected" : ""}`;
            return `<button class="${classes}" type="button" data-num="${item.num}">
          <span class="term-reading">${escapeHtml(parts.above)}</span>
          <span class="term-word">${escapeHtml(item.kanji)}</span>
          <span class="term-meaning">${escapeHtml(parts.below)}</span>
          ${item.tags ? `<span class="term-tags">${termTagsHtml(item.tags)}</span>` : ""}
        </button>`;
          })
          .join("")
      : pending.length
      ? `<p class="filter-empty">条件に合う項目がありません。</p>`
      : "";
    if (leftovers.length) {
      els.termChart.insertAdjacentHTML(
        "beforeend",
        `<div class="chart-heading">未学習の単語・名詞（学習済みの漢字）</div>` +
          leftovers
            .map(
              ({ item, part, key }) =>
                `<button class="term-tile term-tile-${part}${lessonPartPicks.has(key) ? " selected" : ""}" type="button" data-num="${key}">
          <span class="term-reading">${escapeHtml(item[`${part}Reading`] || "")}</span>
          <span class="term-word">${escapeHtml(item[part])}</span>
          <span class="term-meaning">${escapeHtml(item[`${part}Meaning`] || "")}</span>
        </button>`
            )
            .join("")
      );
    }
    // Long words shrink to one line once the screen is visible.
    window.requestAnimationFrame(() => {
      els.termChart.querySelectorAll(".term-word").forEach((el) => fitFront(el, el.textContent));
    });
    updateLessonSelection();
  }

  els.lessonFilterBtn.addEventListener("click", () => {
    lessonFilterOpen = !lessonFilterOpen;
    renderTermChart();
  });

  els.lessonFilterPanel.addEventListener("click", (event) => {
    if (event.target.closest("[data-action='clear-filters']")) {
      Object.values(lessonFilters).forEach((set) => set.clear());
      renderTermChart();
      return;
    }
    const chip = event.target.closest(".filter-chip");
    if (!chip) return;
    const set = lessonFilters[chip.dataset.group];
    if (set.has(chip.dataset.value)) set.delete(chip.dataset.value);
    else set.add(chip.dataset.value);
    renderTermChart();
  });

  // Selects every term the filters currently show.
  els.selectShownBtn.addEventListener("click", () => {
    const today = ensureTodaysLesson();
    allKanji
      .filter((item) => lessonPending(item) && matchesLessonFilters(item))
      .forEach((item) => {
        if (!today.nums.includes(item.num)) today.nums.push(item.num);
      });
    saveLessonHistory();
    renderTermChart();
  });

  function renderLessons() {
    const today = new Date();
    const firstDay = new Date(today.getFullYear(), today.getMonth(), 1);
    const daysInMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate();
    const todayKey = dateKey(today);
    ensureTodaysLesson();
    els.lessonDeckBtn.textContent = `デッキ: ${deckName(activeDeckId)}`;
    els.lessonMonthLabel.textContent = today.toLocaleDateString("ja-JP", { year: "numeric", month: "long" });
    els.lessonTitle.textContent = "今日のレッスン";

    if (lessonFilterDeckId !== activeDeckId) {
      lessonFilterDeckId = activeDeckId;
      Object.values(lessonFilters).forEach((set) => set.clear());
      lessonFilterOpen = false;
    }
    els.termChart.parentElement.scrollTop = 0;
    renderTermChart();

    const headings = ["日", "月", "火", "水", "木", "金", "土"];
    let html = headings.map((day) => `<span class="calendar-heading">${day}</span>`).join("");
    for (let i = 0; i < firstDay.getDay(); i++) html += `<span class="calendar-day calendar-empty"></span>`;
    for (let day = 1; day <= daysInMonth; day++) {
      const key = dateKey(new Date(today.getFullYear(), today.getMonth(), day));
      const completed = Boolean(lessonHistory.completed[completedKey(key)]);
      html += `<span class="calendar-day${key === todayKey ? " calendar-today" : ""}${completed ? " calendar-complete" : ""}">${day}</span>`;
    }
    els.lessonCalendar.innerHTML = html;
    const reviewCount = getReviewUnits().length;
    els.startReviewBtn.disabled = reviewCount === 0;
  }

  // Lessons are typed: every kanji gets a question per available answer type
  // (meaning and onyomi reading), all shuffled together.
  // Lessons keep a term's questions apart; a review (復習 or リーチ) is shuffled
  // completely, so any question can follow any other.
  function buildLessonQuestions(cards, fullyRandom = false, units = null) {
    const list = units || cards.map((item) => ({ item, part: "all" }));
    const questions = list.flatMap(({ item, part }) =>
      availableQuestionTypes(item, part).map((type) => ({ item, type }))
    );
    const termKey = (q) => `${q.item.deckId ? q.item.deckId + "|" + q.item.front : q.item.num}:${groupOfType(q.type)}`;
    return fullyRandom ? clusterShuffle(questions, termKey) : spreadQuestions(questions, (q) => q.item);
  }

  // ---------- lesson: study a batch of five, then quiz on it ----------
  // The selected terms are taken five at a time (ten for a vocabulary or 文法 deck). Each batch is first shown
  // term by term (meaning, readings and example sentences on tabs), then asked
  // as the usual typed quiz; the next batch follows until all are done.

  const LESSON_BATCH_SIZE = 5;
  const VOCAB_BATCH_SIZE = 10; // custom decks (vocabulary and 文法)
  const STUDY_TABS = [
    ["meaning", "Meaning"],
    ["readings", "Readings"],
    ["examples", "Examples"],
  ];
  let lessonRun = null; // { batches, index, seen, right, wrong }
  let study = null; // { batch, index, tab }
  const exampleCache = new Map();

  // `units`: words and nouns picked on their own ({ item, part }), studied in
  // batches after the full terms.
  function startLesson(cards, units = []) {
    // The picked terms are studied in random order, not the order listed.
    cards = shuffle(cards);
    units = shuffle(units);
    const size = cards[0] && cards[0].sections ? VOCAB_BATCH_SIZE : LESSON_BATCH_SIZE;
    const batches = [];
    for (let i = 0; i < cards.length; i += size) batches.push({ cards: cards.slice(i, i + size), units: null });
    for (let i = 0; i < units.length; i += LESSON_BATCH_SIZE) {
      const some = units.slice(i, i + LESSON_BATCH_SIZE);
      batches.push({ cards: Array.from(new Set(some.map((unit) => unit.item))), units: some });
    }
    lessonRun = { batches, index: 0, seen: 0, right: 0, wrong: 0 };
    startStudy();
  }

  function startStudy() {
    // The five kanji come first, then the word (verb or adjective) that goes
    // with each of them, shown the same way as separate entries.
    const { cards: batch, units } = lessonRun.batches[lessonRun.index];
    const has = (item, part) => !units || units.some((unit) => unit.item === item && unit.part === part);
    const entries = [
      ...(units ? [] : batch.map((item) => ({ view: item }))),
      ...batch
        .filter((item) => item.word && has(item, "word"))
        .map((item) => ({
          kind: "word",
          view: {
            front: item.word,
            kanji: item.word,
            wordEntry: true,
            entryKind: "word",
            parent: item,
            meaning: item.wordMeaning,
            wordReading: item.wordReading,
          },
        })),
      // the noun made of just the kanji, read as a kunyomi
      ...batch
        .filter((item) => item.noun && has(item, "noun"))
        .map((item) => ({
          kind: "noun",
          view: {
            front: item.noun,
            kanji: item.noun,
            wordEntry: true,
            entryKind: "noun",
            parent: item,
            meaning: item.nounMeaning,
            wordReading: item.nounReading,
          },
        })),
    ];
    study = { batch, units, entries, index: 0, tab: "meaning", openWord: null };
    showScreen("lessonStudy");
    renderStudy();
  }

  const termText = (item) => item.front || item.kanji;

  function studyReadingParts(item) {
    if (item.wordEntry) return item.wordReading ? [[item.entryKind === "noun" ? "訓読み" : "読み方", item.wordReading]] : [];
    if (!item.sections) {
      const parts = [];
      if (item.onyomi) parts.push(["音読み", item.onyomi]);
      if (item.kunyomi) parts.push(["訓読み", item.kunyomi]);
      if (item.word) parts.push(["単語", `${item.word}（${item.wordReading}）`]);
      return parts;
    }
    return item.sections.filter((s) => kindOfLabel(s.label) === "reading").map((s) => [s.label, s.value]);
  }

  // ---------- verb and politeness labels ----------
  // data/word-forms.json (from JMdict) says which words are transitive or
  // intransitive verbs, or polite, humble or honorific.
  let wordForms = {};
  const FORM_LABELS = {
    s: "する動詞 suru verb",
    t: "他動詞 transitive",
    i: "自動詞 intransitive",
    p: "丁寧語 polite",
    h: "謙譲語 humble",
    o: "尊敬語 honorific",
  };

  // `reading` may list several; the first one the data knows is used.
  function formTagsHtml(written, reading) {
    const readings = String(reading || written || "")
      .split(/[、,，;；・\/／]/)
      .map((r) => r.replace(/[(（][^)）]*[)）]/g, "").trim())
      .filter(Boolean);
    const found = readings.map((r) => wordForms[`${written}|${r}`]).find(Boolean);
    const labels = Array.from(found || "").filter((letter) => FORM_LABELS[letter]);
    if (!labels.length) return "";
    return `<div class="form-tags">${labels
      .map((letter) => `<span class="form-tag form-tag-${letter}">${FORM_LABELS[letter]}</span>`)
      .join("")}</div>`;
  }

  // For a custom deck's card, including one switched to kana only.
  function cardFormTagsHtml(card) {
    const reading = [...(card.removedReading || []), ...(card.sections || [])].find((s) => kindOfLabel(s.label) === "reading");
    return formTagsHtml(card.original || card.front, reading ? reading.value : card.front);
  }

  // The word types of a written word and its reading(s), from the same data.
  const TYPE_BY_LETTER = { V: "verb", N: "noun", A: "adjective", D: "adverb" };

  function wordTypes(written, reading) {
    const readings = String(reading || written || "")
      .split(/[、,，;；・\/／]/)
      .map((r) => r.replace(/[(（][^)）]*[)）]/g, "").trim())
      .filter(Boolean);
    const found = readings.map((r) => wordForms[`${written}|${r}`]).find(Boolean);
    return Array.from(found || "")
      .map((letter) => TYPE_BY_LETTER[letter])
      .filter(Boolean);
  }

  // The N2 deck's words are verbs and adjectives; the ending decides if the
  // data can't.
  function kanjiWordTypes(item) {
    const types = wordTypes(item.word, item.wordReading).filter((t) => t === "verb" || t === "adjective");
    return types.length ? types : [/[うくぐすつぬぶむる]$/.test(item.word) ? "verb" : "adjective"];
  }

  // A custom card's types: its part-of-speech label if it has one, otherwise
  // looked up from its spelling and reading.
  function cardWordTypes(item) {
    const tagged = item.tags && item.tags.pos ? posCategories(item.tags.pos) : [];
    const known = tagged.filter((type) => Object.values(TYPE_BY_LETTER).includes(type));
    if (tagged.length) return known;
    const reading = [...(item.removedReading || []), ...(item.sections || [])].find((s) => kindOfLabel(s.label) === "reading");
    return wordTypes(item.original || item.front, reading ? reading.value : item.front);
  }

  // Each part is [label, value, labels shown under the value].
  function studyMeaningParts(item) {
    if (item.wordEntry) return [["Meaning", item.meaning || "—", formTagsHtml(item.kanji, item.wordReading)]];
    if (!item.sections) {
      const parts = [["Meaning", item.meaning || "—"]];
      if (item.word) parts.push(["単語", `${item.word}: ${item.wordMeaning}`, formTagsHtml(item.word, item.wordReading)]);
      return parts;
    }
    const rest = item.sections.filter((s) => kindOfLabel(s.label) !== "reading");
    const parts = (rest.length ? rest : item.sections).map((s) => [displayLabel(s.label, s.value), s.value]);
    if (isGrammarTerm(item)) {
      const entry = grammarEntry(item);
      if (entry && entry.formation && !item.sections.some((s) => s.label === "接続")) parts.push(["接続", entry.formation]);
      if (entry && entry.explanation) parts.push(["解説", entry.explanation]);
      return parts;
    }
    if (parts.length) parts[0] = [...parts[0], cardFormTagsHtml(item)];
    return parts;
  }

  function studyTabsFor(item) {
    return STUDY_TABS.filter(([id]) => id !== "readings" || studyReadingParts(item).length);
  }

  function studyGloss(item) {
    const first = studyMeaningParts(item)[0];
    return first ? splitOutsideParens(first[1], ";,")[0].trim() : "";
  }

  // Jotoba's "[担当者|たん|とう|しゃ]" furigana markup as ruby text.
  function furiganaHtml(markup) {
    let html = "";
    let last = 0;
    const pattern = /\[([^\]|]+)\|([^\]]+)\]/g;
    let match;
    while ((match = pattern.exec(markup))) {
      html += escapeHtml(markup.slice(last, match.index));
      html += `<ruby>${escapeHtml(match[1])}<rt>${escapeHtml(match[2].split("|").join(""))}</rt></ruby>`;
      last = match.index + match[0].length;
    }
    return html + escapeHtml(markup.slice(last));
  }

  // `strict` keeps only sentences that contain the query exactly; a word's
  // sentences are matched by Jotoba on its dictionary form (so a verb may show
  // up conjugated) and are kept as they come.
  async function loadExamples(query, strict = true) {
    const cacheKey = strict ? query : `${query}|loose`;
    if (exampleCache.has(cacheKey)) return exampleCache.get(cacheKey);
    const res = await fetch("https://jotoba.de/api/search/sentences", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query, language: "English", no_english: false }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const sentences = (Array.isArray(data) ? data : data.sentences || [])
      .filter((x) => x && x.content && x.translation && (!strict || x.content.includes(query)))
      .slice(0, 3);
    exampleCache.set(cacheKey, sentences);
    return sentences;
  }

  // The N2 kanji's Examples tab lists words that contain the kanji, with their
  // English definitions; tapping one shows example sentences for it.
  const MAX_EXAMPLE_WORDS = 8;
  const exampleWordsCache = new Map();

  async function loadExampleWords(kanji) {
    if (exampleWordsCache.has(kanji)) return exampleWordsCache.get(kanji);
    // The wildcard search returns the words that contain the kanji anywhere.
    const words = (await lookupWords(`*${kanji}*`))
      .filter((w) => wordFront(w).includes(kanji) && w.senses.length)
      .sort((a, b) => Number(Boolean(b.common)) - Number(Boolean(a.common)))
      .slice(0, MAX_EXAMPLE_WORDS);
    exampleWordsCache.set(kanji, words);
    return words;
  }

  function exampleSentencesHtml(front) {
    const sentences = exampleCache.get(`${front}|loose`);
    if (!sentences) return `<div class="study-status">読み込み中…</div>`;
    if (!sentences.length) return `<div class="study-status">例文が見つかりませんでした。</div>`;
    return sentences
      .map(
        (x) =>
          `<div class="study-example"><div class="study-example-ja">${furiganaHtml(x.furigana || x.content)}</div><div class="study-example-en">${escapeHtml(x.translation)}</div></div>`
      )
      .join("");
  }

  function kanjiExamplesHtml(item) {
    const words = exampleWordsCache.get(termText(item));
    if (!words) return `<div class="study-status">読み込み中…</div>`;
    if (!words.length) return `<div class="study-status">この漢字を含む単語が見つかりませんでした。</div>`;
    return `<div class="study-words">${words
      .map((w) => {
        const front = wordFront(w);
        const open = study.openWord === front;
        const reading = w.reading.kanji ? w.reading.kana : "";
        return `<div class="study-word-item">
          <button class="study-word${open ? " open" : ""}" type="button" data-word="${escapeHtml(front)}">
            <span class="study-word-form">${escapeHtml(front)}</span>
            ${reading ? `<span class="study-word-reading">${escapeHtml(reading)}</span>` : ""}
            <span class="study-word-gloss">${escapeHtml(wordMeaning(w))}</span>
          </button>
          ${open ? `<div class="study-word-examples">${exampleSentencesHtml(front)}</div>` : ""}
        </div>`;
      })
      .join("")}</div>`;
  }

  function mnemonicKey(item, tab) {
    const base = item.wordEntry ? `${leechKey(item.parent)}|${item.entryKind}` : leechKey(item);
    return `${base}|${tab}`;
  }

  function mnemonicFieldHtml(item, tab) {
    const saved = mnemonics[mnemonicKey(item, tab)];
    return `<div class="study-mnemonic">
      <div class="study-label">Mnemonic</div>
      <textarea class="study-mnemonic-input" rows="3" data-tab="${tab}" placeholder="語呂合わせやメモを入力" autocapitalize="off" autocorrect="off" autocomplete="off" spellcheck="false" enterkeyhint="done">${escapeHtml(saved ? saved.text : "")}</textarea>
    </div>`;
  }

  function studyPanelHtml(item, tab) {
    const block = ([label, value, tags]) =>
      `<div class="study-block"><div class="study-label">${escapeHtml(label)}</div><div class="study-value">${escapeHtml(value)}</div>${tags || ""}</div>`;
    if (tab === "meaning") return `<div class="study-blocks">${studyMeaningParts(item).map(block).join("")}</div>${mnemonicFieldHtml(item, tab)}`;
    if (tab === "readings") return `<div class="study-blocks study-blocks-row">${studyReadingParts(item).map(block).join("")}</div>${mnemonicFieldHtml(item, tab)}`;
    if (item.wordEntry) return exampleSentencesHtml(item.front);
    if (isGrammarTerm(item)) {
      const examples = (grammarEntry(item) || {}).examples || [];
      if (!examples.length) return `<div class="study-status">例文がありません。</div>`;
      return examples
        .map(
          (x) =>
            `<div class="study-example"><div class="study-example-ja">${escapeHtml(x.jp)}</div><div class="study-example-en">${escapeHtml(x.en)}</div></div>`
        )
        .join("");
    }
    if (!item.sections) return kanjiExamplesHtml(item);
    const cached = exampleCache.get(termText(item));
    if (!cached) return `<div class="study-status">読み込み中…</div>`;
    if (!cached.length) return `<div class="study-status">例文が見つかりませんでした。</div>`;
    return cached
      .map(
        (x) =>
          `<div class="study-example"><div class="study-example-ja">${furiganaHtml(x.furigana || x.content)}</div><div class="study-example-en">${escapeHtml(x.translation)}</div></div>`
      )
      .join("");
  }

  function renderStudy() {
    if (!study) return;
    const entry = study.entries[study.index];
    const item = entry.view;
    const tabs = studyTabsFor(item);
    if (!tabs.some(([id]) => id === study.tab)) study.tab = "meaning";
    // Pink for the kanji itself, purple for its word and noun; a custom deck's
    // readings are pink and its meanings purple.
    setQuestionTone(
      els.screenLessonStudy,
      item.sections && (item.grammar || isWordDeck(customDeckById(item.deckId)))
        ? "plain"
        : item.sections
        ? study.tab === "readings"
          ? "reading"
          : "meaning"
        : entry.kind === "noun"
        ? "noun"
        : entry.kind
        ? "meaning"
        : "reading"
    );
    els.studyProgress.textContent = `${entry.kind === "word" ? "単語 " : entry.kind === "noun" ? "名詞 " : ""}${study.index + 1} / ${study.entries.length}`;
    // Only a noun can be deleted by hand here.
    els.studyDeleteBtn.hidden = entry.kind !== "noun";
    els.studyDeleteSpacer.hidden = entry.kind === "noun";
    els.studyTerm.textContent = termText(item);
    els.studyGloss.textContent = studyGloss(item);
    els.studyTabs.innerHTML = tabs
      .map(
        ([id, label]) =>
          `<button class="study-tab${id === study.tab ? " active" : ""}" type="button" role="tab" data-tab="${id}">${label}</button>`
      )
      .join("");
    els.studyPanel.innerHTML = studyPanelHtml(item, study.tab);
    const chips = (kind) =>
      study.entries
        .map((e, i) => ({ e, i }))
        .filter(({ e }) => e.kind === kind)
        .map(
          ({ e, i }) =>
            `<button class="study-chip${kind ? ` study-chip-${kind}` : ""}${i === study.index ? " active" : ""}" type="button" data-index="${i}">${escapeHtml(termText(e.view))}</button>`
        )
        .join("");
    els.studyStrip.innerHTML = [undefined, "word", "noun"]
      .filter((kind) => !kind || study.entries.some((e) => e.kind === kind))
      .map((kind) => `<div class="study-strip-row">${chips(kind)}</div>`)
      .join("");
    const last = study.index === study.entries.length - 1;
    els.studyPrevBtn.disabled = study.index === 0;
    els.studyNextBtn.disabled = last;
    els.studyContinueBtn.textContent = last ? "クイズを始める" : "次へ";
    window.requestAnimationFrame(() => fitFront(els.studyTerm, termText(item)));
    if (study.tab === "examples") loadStudyExamples(item);
  }

  // Fetches what the Examples tab needs (sentences for a custom term, the word
  // list for a kanji, and the sentences of the word that is open), then draws
  // the screen again if the player is still looking at it.
  function loadStudyExamples(item) {
    if (isGrammarTerm(item)) return; // its examples come with the grammar data
    const query = termText(item);
    const shown = study;
    const refresh = () => {
      if (study === shown && study.tab === "examples" && termText(study.entries[study.index].view) === query) renderStudy();
    };
    if (item.wordEntry) {
      if (!exampleCache.has(`${query}|loose`)) {
        loadExamples(query, false)
          .catch(() => exampleCache.set(`${query}|loose`, []))
          .then(refresh);
      }
      return;
    }
    if (item.sections) {
      if (!exampleCache.has(query)) {
        loadExamples(query)
          .catch(() => exampleCache.set(query, []))
          .then(refresh);
      }
      return;
    }
    if (!exampleWordsCache.has(query)) {
      loadExampleWords(query)
        .catch(() => exampleWordsCache.set(query, []))
        .then(refresh);
      return;
    }
    const open = study.openWord;
    if (open && !exampleCache.has(`${open}|loose`)) {
      loadExamples(open, false)
        .catch(() => exampleCache.set(`${open}|loose`, []))
        .then(refresh);
    }
  }

  function studyMove(step) {
    if (!study) return;
    const next = study.index + step;
    if (next < 0 || next >= study.entries.length) return;
    study.index = next;
    study.openWord = null;
    study.tab = "meaning"; // every new term starts on its meaning
    renderStudy();
  }

  function studyAdvance() {
    if (!study) return;
    if (study.index < study.entries.length - 1) {
      studyMove(1);
      return;
    }
    const { batch, units } = study;
    study = null;
    beginLesson(batch, "lesson", units);
  }

  function studyShiftTab(step) {
    if (!study) return;
    const tabs = studyTabsFor(study.entries[study.index].view);
    const at = tabs.findIndex(([id]) => id === study.tab);
    const next = tabs[at + step];
    // Past the last tab (→) or the first (←) the arrow goes on to the next or
    // previous term, which opens on its meaning.
    if (!next) {
      // → past the last tab of the last term starts the quiz.
      if (step > 0 && study.index === study.entries.length - 1) studyAdvance();
      else studyMove(step);
      return;
    }
    study.tab = next[0];
    renderStudy();
  }

  els.studyTabs.addEventListener("click", (event) => {
    const tab = event.target.closest("[data-tab]");
    if (!tab || !study) return;
    study.tab = tab.dataset.tab;
    renderStudy();
  });
  els.studyStrip.addEventListener("click", (event) => {
    const chip = event.target.closest("[data-index]");
    if (!chip || !study) return;
    study.index = Number(chip.dataset.index);
    study.openWord = null;
    study.tab = "meaning"; // every new term starts on its meaning
    renderStudy();
  });
  // On a touch screen, while a mnemonic is being typed the screen is compacted
  // (the term shrinks and the term bubbles and button go away) so the field
  // stays above the keyboard. On a computer nothing moves.
  els.studyPanel.addEventListener("focusin", (event) => {
    const field = event.target.closest(".study-mnemonic-input");
    if (!field || !window.matchMedia("(hover: none), (pointer: coarse)").matches) return;
    els.screenLessonStudy.classList.add("typing");
    window.setTimeout(() => field.scrollIntoView({ block: "center" }), 150);
  });
  // Enter (Shift+Enter starts a new line) or ↓ finishes the note: it is
  // already saved as it was typed, so the field just lets go of the cursor.
  els.studyPanel.addEventListener("keydown", (event) => {
    const field = event.target.closest(".study-mnemonic-input");
    if (!field || event.shiftKey || event.isComposing) return;
    if (event.key !== "Enter" && event.key !== "ArrowDown") return;
    event.preventDefault();
    field.blur();
  });
  els.studyPanel.addEventListener("focusout", (event) => {
    if (event.target.closest(".study-mnemonic-input")) els.screenLessonStudy.classList.remove("typing");
  });

  // What is typed is saved as it goes, for the term and tab being shown.
  els.studyPanel.addEventListener("input", (event) => {
    const field = event.target.closest(".study-mnemonic-input");
    if (!field || !study) return;
    const item = study.entries[study.index].view;
    mnemonics[mnemonicKey(item, field.dataset.tab)] = { text: field.value, at: Date.now() };
    saveMnemonics();
  });
  els.studyPanel.addEventListener("click", (event) => {
    const word = event.target.closest("[data-word]");
    if (!word || !study) return;
    study.openWord = study.openWord === word.dataset.word ? null : word.dataset.word;
    renderStudy();
  });
  els.studyPrevBtn.addEventListener("click", () => studyMove(-1));
  els.studyNextBtn.addEventListener("click", () => studyMove(1));
  els.studyContinueBtn.addEventListener("click", studyAdvance);

  // 削除: take this noun out of the lesson and every other mode (it can be
  // brought back from 編集 > its deck).
  els.studyDeleteBtn.addEventListener("click", () => {
    if (!study) return;
    const entry = study.entries[study.index];
    if (!entry || entry.kind !== "noun") return;
    const noun = entry.view.kanji;
    if (!window.confirm(`名詞「${noun}」を削除しますか？
レッスン・復習などに出なくなります。（編集 > ${deckOfKanji(entry.view.parent.num).name}から戻せます）`)) return;
    setNounRemoved(entry.view.parent.num, true);
    study.entries.splice(study.index, 1);
    if (!study.entries.length) {
      // The batch held only deleted nouns: go on to the next, if any.
      study = null;
      if (lessonRun && lessonRun.index + 1 < lessonRun.batches.length) {
        lessonRun.index++;
        startStudy();
      } else {
        lessonRun = null;
        renderLessons();
        showScreen("lessons");
      }
      return;
    }
    study.index = Math.min(study.index, study.entries.length - 1);
    study.openWord = null;
    study.tab = "meaning";
    renderStudy();
  });
  els.studyBackBtn.addEventListener("click", () => {
    study = null;
    lessonRun = null;
    renderLessons();
    showScreen("lessons");
  });

  // ←/→ switch between Meaning, Readings and Examples (→ on the last tab and ←
  // on the first move to the next or previous term, and → on the last term's
  // last tab starts the quiz); ↓, Enter or Space goes
  // to the next term (and from the last one into the quiz). ↑ puts the cursor
  // in the mnemonic box (↓ or Enter leaves it); on Examples, which has no box,
  // ↑ goes to the previous term.
  document.addEventListener("keydown", (event) => {
    if (!study || els.screenLessonStudy.hidden) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.target instanceof Element && event.target.closest("textarea, input")) return; // typing a mnemonic
    const actions = {
      ArrowLeft: () => studyShiftTab(-1),
      ArrowRight: () => studyShiftTab(1),
      ArrowUp: () => {
        const field = els.studyPanel.querySelector(".study-mnemonic-input");
        if (!field) {
          studyMove(-1);
          return;
        }
        field.focus();
        field.setSelectionRange(field.value.length, field.value.length);
      },
      ArrowDown: studyAdvance,
      Enter: studyAdvance,
      " ": studyAdvance,
    };
    const action = actions[event.key];
    if (!action) return;
    event.preventDefault();
    action();
  });

  window.addEventListener("resize", () => {
    if (study && !els.screenLessonStudy.hidden) fitFront(els.studyTerm, termText(study.entries[study.index].view));
  });

  function beginLesson(cards, kind, units = null) {
    savedMainSession = { queue, totalCount, masteredCount };
    const questions = buildLessonQuestions(cards, kind === "review" || kind === "leech", units);
    lessonSession = {
      date: dateKey(new Date()),
      kind,
      cards,
      total: questions.length,
      seen: 0,
      right: 0,
      wrong: 0,
      mistakes: [],
      leechCounted: new Set(),
      missed: new Map(), // review misses for 暗記カード
      missedTerms: new Set(), // their later right answers don't count
      attempted: new Set(),
      completed: new Set(), // questions answered correctly at least once (the counter at the top)
    };
    // A kanji and its word are each graded once per session: wrong as soon as
    // any of their questions is missed, right after all of them are answered
    // correctly. They are graded separately, so a missed word doesn't hold
    // back its kanji.
    lessonTermState = new Map();
    questions.forEach((q) => {
      const group = groupOfType(q.type);
      const key = `${q.item.num}:${group}`;
      const state = lessonTermState.get(key);
      if (state) state.left++;
      else lessonTermState.set(key, { item: q.item, group, left: 1, wrongs: 0, graded: null });
    });
    queue = questions.map((q) => q.item);
    lessonQuestionTypes = questions.map((q) => q.type);
    totalCount = questions.length;
    masteredCount = 0;
    mode = "lesson-type";
    showScreen("type");
    renderType();
  }

  // In すべて復習 a term only counts toward the review schedule if it was
  // already studied, and a correct run only moves it up when it was due, so
  // going through the whole deck neither marks new terms as lessoned nor
  // speeds up the schedule.
  function gradeLessonTerm(item, correct, type) {
    const group = groupOfType(type);
    const state = lessonTermState.get(`${item.num}:${group}`);
    const kind = lessonSession.kind;
    const all = kind === "all";
    const counts = kind !== "leech" && (!all || isItemStudied(item));
    // In lessons and reviews a missed question stays in the session, so it is
    // not counted off.
    if (correct || all) state.left--;
    if (!correct) {
      state.wrongs++;
      if (!state.graded) {
        // A kanji counts as one miss per session, whichever part was missed.
        if ((kind === "review" || all) && !lessonSession.leechCounted.has(leechKey(item))) {
          lessonSession.leechCounted.add(leechKey(item));
          noteLeechAnswer(leechKey(item), false, false);
        }
        if (counts) {
          gradeItemSrs(item, false, group);
          state.scheduled = true;
        }
        state.graded = "wrong";
      }
    }
    if (state.left === 0 && state.wrongs === 0 && !state.graded) {
      if ((kind === "review" || all) && group === "kanji") noteLeechAnswer(leechKey(item), true, true);
      if (counts && (!all || isDue(srsOf(item, group), dateKey(new Date())))) {
        gradeItemSrs(item, true, group);
        state.scheduled = true;
      }
      state.graded = "right";
    }
  }

  // What the right answer to a question was, for the report card.
  function expectedAnswerText(item, type) {
    if (item.sections) return item.sections[sectionIndex(type)].value;
    return {
      meaning: item.meaning,
      onyomi: item.onyomi,
      wordReading: item.wordReading,
      wordMeaning: item.wordMeaning,
      nounReading: item.nounReading,
      nounMeaning: item.nounMeaning,
    }[type] || "";
  }

  function reportCardHtml(mistakes) {
    if (!mistakes.length) return `<div class="report-perfect">全問正解！</div>`;
    const rows = mistakes
      .map(({ item, type, given }) => {
        const shown = isWordType(type) ? item.word : item.kanji;
        return `
        <div class="report-row">
          <div class="report-head"><span class="report-term">${escapeHtml(shown)}</span><span class="report-type">${escapeHtml(typeConfig(item, type).label)}</span></div>
          <div class="report-line"><span class="report-given">${given ? escapeHtml(given) : "未回答"}</span><span class="report-arrow">→</span><span class="report-answer">${escapeHtml(expectedAnswerText(item, type))}</span></div>
        </div>`;
      })
      .join("");
    return `<div class="report-title">間違えた問題（${mistakes.length}）</div>${rows}`;
  }

  let lessonResultsKind = "lesson";

  // When a lesson or review ends (or is left), the terms it graded all get
  // their next due time counted from that moment.
  function alignLessonDueTimes() {
    if (!lessonSession) return;
    const end = Date.now();
    const touched = new Set();
    lessonTermState.forEach((state) => {
      if (!state.scheduled) return;
      stampDue(srsOf(state.item, state.group), state.graded === "right", end);
      if (state.item.deckId) touched.add(state.item.deckId);
    });
    saveStats();
    touched.forEach((id) => {
      const deck = customDeckById(id);
      if (deck) deck.updatedAt = new Date(end).toISOString();
    });
    if (touched.size) saveCustomDecks();
  }

  function finishLesson() {
    alignLessonDueTimes();
    if (lessonSession.kind === "lesson") {
      const key = completedKey(lessonSession.date);
      const done = lessonHistory.completed[key] || [];
      lessonHistory.completed[key] = Array.from(new Set([...done, ...lessonSession.cards.map((item) => item.num)]));
      saveLessonHistory();
    }
    if (savedMainSession) {
      queue = savedMainSession.queue;
      totalCount = savedMainSession.totalCount;
      masteredCount = savedMainSession.masteredCount;
    }
    savedMainSession = null;
    const kind = lessonSession.kind;
    // A lesson is several batches: add this one to the running totals and go
    // on to the next batch's study screen until all are done.
    if (kind === "lesson" && lessonRun) {
      lessonRun.seen += lessonSession.seen;
      lessonRun.right += lessonSession.right;
      lessonRun.wrong += lessonSession.wrong;
      lessonSession = null;
      mode = null;
      if (lessonRun.index + 1 < lessonRun.batches.length) {
        lessonRun.index++;
        startStudy();
        return;
      }
      lessonSession = { seen: lessonRun.seen, right: lessonRun.right, wrong: lessonRun.wrong, kind };
      lessonRun = null;
    }
    lessonResultsKind = kind;
    els.lessonResultTitle.textContent =
      kind === "all" ? "すべて復習完了" : kind === "review" ? "復習完了" : kind === "leech" ? "リーチ復習完了" : "レッスン完了";
    els.lessonResultNote.hidden = true;
    els.lessonResultReport.hidden = kind !== "all";
    if (kind === "all") els.lessonResultReport.innerHTML = reportCardHtml(lessonSession.mistakes);
    // A 復習 (or リーチ) goes back to its deck list, as other decks' reviews do.
    els.lessonResultsLessonsBtn.textContent =
      kind === "all" ? "ホームに戻る" : kind === "lesson" ? "レッスンに戻る" : "デッキ一覧に戻る";
    // The review's misses go to the タイプ history in 暗記カード.
    if (kind === "review" || kind === "leech") keepReviewMisses(lessonSession.missed);
    // A finished review can also go straight home.
    els.lessonResultsHomeBtn.hidden = !(kind === "review" || kind === "leech");
    els.lessonResultSeen.textContent = String(lessonSession.seen);
    els.lessonResultRight.textContent = String(lessonSession.right);
    els.lessonResultWrong.textContent = String(lessonSession.wrong);
    // Of the answers that count (a missed term's later right ones don't).
    const counted = lessonSession.right + lessonSession.wrong;
    const accuracy = counted ? Math.round((lessonSession.right / counted) * 100) : 0;
    els.lessonResultAccuracy.textContent = `正答率 ${accuracy}%`;
    lessonSession = null;
    mode = null;
    showScreen("lessonResults");
  }

  els.modeLessonsBtn.addEventListener("click", () => {
    if (!n2Kanji.length) return;
    openDeckPicker("lesson");
  });
  // Starts a lesson on the terms selected on the chart.
  els.startLessonBtn.addEventListener("click", () => {
    const cards = todaysLessonCards();
    const units = pickedParts().map(({ item, part }) => ({ item, part }));
    lessonPartPicks.clear();
    if (cards.length || units.length) startLesson(cards, units);
  });
  els.clearSelectionBtn.addEventListener("click", () => {
    const today = ensureTodaysLesson();
    today.nums = today.nums.filter((n) => !kanjiByNum.has(n));
    lessonPartPicks.clear();
    saveLessonHistory();
    els.termChart.querySelectorAll(".term-tile.selected").forEach((tile) => tile.classList.remove("selected"));
    updateLessonSelection();
  });
  // Quick selection: Shift+click selects (or deselects) everything from the
  // last term clicked to this one; on a touch screen, touching a term and
  // holding for a moment starts a drag that selects (or deselects) every term
  // the finger passes over.
  let lessonAnchor = null; // the last term clicked
  let lessonDragSuppressClick = false;

  function setTileSelected(tile, on) {
    const key = tile.dataset.num;
    if (!key.includes(":")) setLessonSelected(Number(key), on);
    else if (on) lessonPartPicks.add(key);
    else lessonPartPicks.delete(key);
    tile.classList.toggle("selected", on);
  }

  els.termChart.addEventListener("mousedown", (event) => {
    if (event.shiftKey) event.preventDefault(); // no text selection while ranging
  });

  els.termChart.addEventListener("click", (event) => {
    const tile = event.target.closest(".term-tile");
    if (!tile) return;
    if (lessonDragSuppressClick) {
      lessonDragSuppressClick = false;
      return;
    }
    const tiles = Array.from(els.termChart.querySelectorAll(".term-tile"));
    const anchor = lessonAnchor && tiles.find((t) => t.dataset.num === lessonAnchor);
    if (event.shiftKey && anchor && anchor !== tile) {
      const from = tiles.indexOf(anchor);
      const to = tiles.indexOf(tile);
      const on = anchor.classList.contains("selected");
      tiles.slice(Math.min(from, to), Math.max(from, to) + 1).forEach((t) => setTileSelected(t, on));
    } else {
      setTileSelected(tile, !tile.classList.contains("selected"));
    }
    lessonAnchor = tile.dataset.num;
    updateLessonSelection();
  });

  const LESSON_DRAG_HOLD_MS = 250;
  const LESSON_DRAG_SLOP_PX = 10;
  let lessonDrag = null; // { timer, startX, startY, active, on }

  function lessonDragEnd() {
    if (!lessonDrag) return;
    window.clearTimeout(lessonDrag.timer);
    if (lessonDrag.active) lessonDragSuppressClick = true;
    lessonDrag = null;
  }

  els.termChart.addEventListener(
    "touchstart",
    (event) => {
      const tile = event.target.closest(".term-tile");
      if (!tile || event.touches.length !== 1) return;
      const touch = event.touches[0];
      lessonDrag = { startX: touch.clientX, startY: touch.clientY, active: false, on: false };
      lessonDrag.timer = window.setTimeout(() => {
        if (!lessonDrag) return;
        lessonDrag.active = true;
        lessonDrag.on = !tile.classList.contains("selected");
        setTileSelected(tile, lessonDrag.on);
        lessonAnchor = tile.dataset.num;
        updateLessonSelection();
        if (navigator.vibrate) navigator.vibrate(15);
      }, LESSON_DRAG_HOLD_MS);
    },
    { passive: true }
  );

  els.termChart.addEventListener(
    "touchmove",
    (event) => {
      if (!lessonDrag) return;
      const touch = event.touches[0];
      if (!lessonDrag.active) {
        // Moving before the hold is up means the player is scrolling.
        if (Math.hypot(touch.clientX - lessonDrag.startX, touch.clientY - lessonDrag.startY) > LESSON_DRAG_SLOP_PX) {
          window.clearTimeout(lessonDrag.timer);
          lessonDrag = null;
        }
        return;
      }
      event.preventDefault(); // dragging, not scrolling
      const over = document.elementFromPoint(touch.clientX, touch.clientY);
      const tile = over && over.closest(".term-tile");
      if (tile && els.termChart.contains(tile) && tile.classList.contains("selected") !== lessonDrag.on) {
        setTileSelected(tile, lessonDrag.on);
        lessonAnchor = tile.dataset.num;
        updateLessonSelection();
      }
    },
    { passive: false }
  );
  els.termChart.addEventListener("touchend", lessonDragEnd);
  els.termChart.addEventListener("touchcancel", lessonDragEnd);
  els.startReviewBtn.addEventListener("click", () => {
    const units = getReviewUnits();
    if (units.length) startReview(units);
  });

  els.lessonResultsLessonsBtn.addEventListener("click", () => {
    if (lessonResultsKind === "all") {
      showScreen("home");
      return;
    }
    if (lessonResultsKind === "review" || lessonResultsKind === "leech") {
      renderCustomDecksList();
      showScreen("customDecks");
      return;
    }
    renderLessons();
    showScreen("lessons");
  });

  // ---------- daily challenge mode ----------

  function formatTimer(totalSeconds) {
    const s = Math.max(0, totalSeconds);
    const m = Math.floor(s / 60);
    const sec = s % 60;
    return `${m}:${String(sec).padStart(2, "0")}`;
  }

  function updateTimeValue() {
    els.timeValue.textContent = String(dailyMinutes);
  }

  els.timeUpBtn.addEventListener("click", () => {
    dailyMinutes = Math.min(MAX_MINUTES, dailyMinutes + 1);
    updateTimeValue();
  });

  els.timeDownBtn.addEventListener("click", () => {
    dailyMinutes = Math.max(MIN_MINUTES, dailyMinutes - 1);
    updateTimeValue();
  });

  if (els.modeDailyBtn) els.modeDailyBtn.addEventListener("click", () => {
    if (!allKanji.length) return;
    updateTimeValue();
    showScreen("dailySetup");
  });

  els.startDailyBtn.addEventListener("click", () => {
    startDailyChallenge();
  });

  function clearDailyInterval() {
    if (dailyIntervalId !== null) {
      window.clearInterval(dailyIntervalId);
      dailyIntervalId = null;
    }
  }

  function startDailyChallenge() {
    mode = "daily";
    els.progress.hidden = true;
    els.timerDisplay.hidden = false;

    dailyTimeLeft = dailyMinutes * 60;
    dailyTally = { seen: 0, right: 0, wrong: 0 };
    flipped = false;

    showScreen("play");
    render();
    els.timerDisplay.textContent = formatTimer(dailyTimeLeft);

    clearDailyInterval();
    dailyIntervalId = window.setInterval(() => {
      dailyTimeLeft--;
      els.timerDisplay.textContent = formatTimer(dailyTimeLeft);
      if (dailyTimeLeft <= 0) {
        clearDailyInterval();
        endDailyChallenge();
      }
    }, 1000);
  }

  function endDailyChallenge() {
    clearDailyInterval();
    els.resultSeen.textContent = String(dailyTally.seen);
    els.resultRight.textContent = String(dailyTally.right);
    els.resultWrong.textContent = String(dailyTally.wrong);
    const accuracy = dailyTally.seen
      ? Math.round((dailyTally.right / dailyTally.seen) * 100)
      : 0;
    els.resultAccuracy.textContent = `正答率 ${accuracy}%`;
    showScreen("dailyResults");
  }

  els.dailyAgainBtn.addEventListener("click", () => {
    updateTimeValue();
    showScreen("dailySetup");
  });

  els.dailyHomeBtn.addEventListener("click", () => {
    mode = null;
    showScreen("home");
  });

  // ---------- back navigation ----------

  document.querySelectorAll("[data-back]").forEach((btn) => {
    btn.addEventListener("click", () => {
      clearDailyInterval();
      lessonRun = null;
      study = null;
      if (lessonSession) {
        if (lessonSession.missed) keepReviewMisses(lessonSession.missed); // left early
        alignLessonDueTimes();
        if (savedMainSession) {
          queue = savedMainSession.queue;
          totalCount = savedMainSession.totalCount;
          masteredCount = savedMainSession.masteredCount;
        }
        savedMainSession = null;
        lessonSession = null;
      }
      mode = null;
      showScreen("home");
    });
  });

  // ---------- statistics ----------

  function formatDayLabel(d, isToday) {
    if (isToday) return "今日";
    return d.toLocaleDateString("ja-JP", { weekday: "short" });
  }

  // Terms per progress colour, one chart per deck.
  const STATUS_LABELS = [
    ["new", "未学習"],
    ["learning", "学習済み"],
    ["r1", "復習1"],
    ["r2", "復習2"],
    ["r3", "復習3"],
    ["r4", "復習4"],
    ["r5", "復習5"],
    ["r6", "復習6"],
  ];

  function progressChartsHtml() {
    const decks = KANJI_DECKS.map(({ id, name }) => ({ id, name })).concat(
      customDecks.map((deck) => ({ id: `custom:${deck.id}`, name: deck.name }))
    );
    return decks
      .map(({ id, name }) => {
        const items = deckItems(id);
        if (!items.length) return "";
        const counts = {};
        items.forEach((item) => {
          const status = statusOfEntry(srsOf(item), isItemStudied(item));
          counts[status] = (counts[status] || 0) + 1;
        });
        const rows = STATUS_LABELS.map(([status, label]) => {
          const count = counts[status] || 0;
          const pct = Math.round((count / items.length) * 100);
          return `
        <div class="progress-row">
          <i class="status-dot status-${status}"></i>
          <span class="progress-label">${label}</span>
          <span class="progress-bar"><span class="progress-fill status-${status}" style="width:${count && pct < 2 ? 2 : pct}%"></span></span>
          <span class="progress-count">${count}</span>
        </div>`;
        }).join("");
        return `
      <div class="stats-section-title">進捗の内訳 · ${escapeHtml(name)}（${items.length}）</div>
      <div class="progress-chart">${rows}
      </div>`;
      })
      .join("");
  }

  function renderStats() {
    const rows = [];
    const today = new Date();
    for (let i = 0; i <= 6; i++) {
      const d = new Date();
      d.setDate(today.getDate() - i);
      const key = dateKey(d);
      const entry = stats.daily[key] || { completed: 0, right: 0, wrong: 0, reviews: 0 };
      rows.push({ label: formatDayLabel(d, i === 0), ...entry });
    }

    const rowsHtml = rows
      .map(
        (r) => `
      <div class="stats-row">
        <span class="stats-cell stats-cell-date">${r.label}</span>
        <span class="stats-cell stats-cell-num">${r.completed}</span>
        <span class="stats-cell stats-cell-right">${r.right}</span>
        <span class="stats-cell stats-cell-wrong">${r.wrong}</span>
      </div>`
      )
      .join("");

    let totalCompleted = 0;
    let totalRight = 0;
    let totalWrong = 0;
    Object.keys(stats.daily).forEach((key) => {
      const v = stats.daily[key];
      totalCompleted += v.completed;
      totalRight += v.right;
      totalWrong += v.wrong;
    });
    const overallAccuracy = totalCompleted
      ? Math.round((totalRight / totalCompleted) * 100)
      : 0;
    const kanjiKeys = Object.keys(stats.perCard).filter((key) => /^\d+$/.test(key));
    const cardsAttempted = kanjiKeys.length;

    let known = 0;
    let learning = 0;
    kanjiKeys.forEach((key) => {
      if (srsTier(stats.perCard[key]) === "known") known++;
      else learning++;
    });
    const totalKanji = KANJI_DECKS.reduce((n, { id }) => n + visibleKanji(id).length, 0);
    const newCount = Math.max(totalKanji - cardsAttempted, 0);
    const dueCount = getReviewUnits().length;

    els.statsBody.innerHTML = `
      <div class="stats-section-title">過去7日間</div>
      <div class="stats-table">
        <div class="stats-row stats-header">
          <span class="stats-cell stats-cell-date">日</span>
          <span class="stats-cell stats-cell-num">合計</span>
          <span class="stats-cell stats-cell-right">覚えた</span>
          <span class="stats-cell stats-cell-wrong">もう一度</span>
        </div>
        ${rowsHtml}
      </div>
      <div class="stats-section-title">全体</div>
      <div class="stats-overall">
        <div class="overall-tile">
          <div class="overall-num">${totalCompleted}</div>
          <div class="overall-label">復習数</div>
        </div>
        <div class="overall-tile">
          <div class="overall-num">${totalRight}</div>
          <div class="overall-label">覚えた</div>
        </div>
        <div class="overall-tile">
          <div class="overall-num">${totalWrong}</div>
          <div class="overall-label">もう一度</div>
        </div>
        <div class="overall-tile">
          <div class="overall-num">${overallAccuracy}%</div>
          <div class="overall-label">正答率</div>
        </div>
      </div>
      <div class="stats-section-title">習熟度</div>
      <div class="stats-overall">
        <div class="overall-tile">
          <div class="overall-num">${newCount}</div>
          <div class="overall-label">新規</div>
        </div>
        <div class="overall-tile">
          <div class="overall-num">${learning}</div>
          <div class="overall-label">学習中</div>
        </div>
        <div class="overall-tile">
          <div class="overall-num">${known}</div>
          <div class="overall-label">習得済み</div>
        </div>
      </div>
      ${progressChartsHtml()}
      ${
        dueCount
          ? `<button class="secondary-btn stats-review-btn" type="button" data-action="review-now">${dueCount}枚が復習待ち — 今すぐ復習</button>`
          : `<div class="stats-footnote">現在復習するカードはありません。</div>`
      }
    `;
  }

  els.statsBody.addEventListener("click", (event) => {
    if (!event.target.closest("[data-action='review-now']")) return;
    const units = getReviewUnits();
    if (units.length) startReview(units);
  });

  // ---------- flashcards ----------
  // Practice only: cards of a deck, chosen by review level, flipped and
  // marked right (→ or a right swipe) or wrong (← or a left swipe). Nothing
  // here touches the review schedule or statistics.

  const FLASH_KEY = "kanjiFlashN2.flash.v1";
  const FLASH_LEVELS = [
    { id: "new", label: "未学習" },
    { id: "learning", label: "学習中" },
    { id: "r1", label: "復習1" },
    { id: "r2", label: "復習2" },
    { id: "r3", label: "復習3" },
    { id: "r4", label: "復習4" },
    { id: "r5", label: "復習5" },
    { id: "r6", label: "復習6" },
  ];
  const flashPrefs = { levels: FLASH_LEVELS.map((l) => l.id), ...(loadJson(FLASH_KEY, {}) || {}) };
  if (!Array.isArray(flashPrefs.levels)) flashPrefs.levels = FLASH_LEVELS.map((l) => l.id);
  // 復習1 was split off 学習中: keep it on for saved choices that had that on.
  if (!flashPrefs.hasR1) {
    if (flashPrefs.levels.includes("learning") && !flashPrefs.levels.includes("r1")) flashPrefs.levels.push("r1");
    flashPrefs.hasR1 = true;
  }
  const saveFlashPrefs = () => saveJson(FLASH_KEY, flashPrefs);
  let flashOpenDeck = null; // the deck whose level picker is open
  let flashSession = null;
  const flashEl = (id) => document.getElementById(id);

  // ----- history -----
  // The last sessions of each deck, with the cards that were missed, so they
  // can be practised again: { deckId: [{ at, total, right, wrong, misses }] },
  // newest first. A card is remembered by its front and question label.
  const FLASH_HISTORY_KEY = "kanjiFlashN2.flashHistory.v1";
  const FLASH_HISTORY_LIMIT = 10;
  const flashHistory = loadJson(FLASH_HISTORY_KEY, {}) || {};
  const flashCardKey = (card) => `${card.front}|${card.label || ""}`;

  // Saves a session once, when it ends or is left after at least one answer.
  function recordFlashSession(s) {
    if (!s || s.saved || !s.deckId || s.right + s.wrong === 0) return;
    s.saved = true;
    const entry = {
      at: Date.now(),
      total: s.cards.length,
      right: s.right,
      wrong: s.wrong,
      misses: s.misses.map(flashCardKey),
    };
    addFlashHistory(s.deckId, entry);
  }

  // Two histories share a deck's list: "card" (暗記カード sessions) and "type"
  // (questions missed in a typed 復習). Each keeps its own latest entries.
  const historyKind = (entry) => (entry.source === "review" ? "type" : "card");

  function addFlashHistory(deckId, entry) {
    const kept = { card: 0, type: 0 };
    flashHistory[deckId] = [entry, ...(flashHistory[deckId] || [])].filter(
      (item) => ++kept[historyKind(item)] <= FLASH_HISTORY_LIMIT
    );
    saveJson(FLASH_HISTORY_KEY, flashHistory);
  }

  // The missed cards of a past session as they are now (ones since removed
  // from the deck are left out).
  function flashMissedCards(deckId, entry) {
    const wanted = new Set(entry.misses);
    return flashCards(deckId).filter((card) => wanted.delete(flashCardKey(card)));
  }

  function flashHistoryHtml(deckId) {
    const tab = flashPrefs.historyTab === "type" ? "type" : "card";
    // Keeps each entry's place in the deck's list, for its button.
    const entries = (flashHistory[deckId] || [])
      .map((entry, index) => ({ entry, index }))
      .filter(({ entry }) => historyKind(entry) === tab);
    const button = (index, count, label, cls) =>
      `<button class="${cls}" type="button" data-history="${index}" data-history-deck="${escapeHtml(deckId)}"${count ? "" : " disabled"}>${label}</button>`;
    const rows = entries
      .map(({ entry, index }) => {
        const when = new Date(entry.at);
        const date = `${when.getMonth() + 1}/${when.getDate()} ${when.getHours()}:${String(when.getMinutes()).padStart(2, "0")}`;
        const answered = entry.right + entry.wrong;
        const cut = answered < entry.total ? `（${entry.total}枚中で中断）` : "";
        const score = tab === "type" ? `復習で間違い ${entry.wrong}問` : `正解 ${entry.right} / ${answered}${cut}`;
        const count = flashMissedCards(deckId, entry).length;
        return `
            <li>
              <span class="flash-history-info"><b>${date}</b><span>${score}</span></span>
              ${button(index, count, count ? `間違い ${count}枚` : "間違いなし", "flash-history-btn")}
            </li>`;
      })
      .join("");
    const tabs = [
      ["card", "カード"],
      ["type", "タイプ"],
    ]
      .map(
        ([id, label]) =>
          `<button type="button" role="tab" data-history-tab="${id}" aria-selected="${id === tab}" class="${id === tab ? "active" : ""}">${label}</button>`
      )
      .join("");
    const empty = tab === "type" ? "復習で間違えた問題はまだありません。" : "カードの履歴はまだありません。";
    return `
          <div class="flash-panel-label">履歴</div>
          <div class="flash-tabs" role="tablist">${tabs}</div>
          ${rows ? `<ul class="flash-history">${rows}
          </ul>` : `<p class="flash-empty">${empty}</p>`}`;
  }

  const unitStudied = (entry) => Boolean(entry && (entry.lastSeen || entry.right > 0 || entry.wrong > 0));

  // Every card of a deck, each with the review level it is at.
  // A deck with 単語 in its name is plain: one card per term with the reading
  // above the meaning. Every other deck is colour-coded, with one card per
  // question and only that answer on the back.
  function flashCards(deckId) {
    const cards = [];
    const customDeck = isBuiltinDeck(deckId) ? null : customDeckById(deckId.replace(/^custom:/, ""));
    const plain = Boolean(customDeck && customDeck.name.includes("単語"));
    deckItems(deckId).forEach((item) => {
      // A leech is a whole term, so every card of it counts.
      const leech = Boolean((leeches[leechKey(item)] || {}).leech);
      const first = cards.length;
      const typed = (types) => {
        const list = types.length ? types : ["other"];
        for (let i = first; i < cards.length; i++) if (!cards[i].types) cards[i].types = list;
      };
      if (item.grammar) {
        const entry = srsOf(item);
        cards.push({ ...grammarFlashCard(item), level: statusOfEntry(entry, Boolean(entry && entry.lastSeen)), leech });
        typed([]);
        return;
      }
      if (item.deckId) {
        const types = cardWordTypes(item);
        const entry = srsOf(item);
        const level = statusOfEntry(entry, Boolean(entry && entry.lastSeen));
        if (plain) {
          const reading = item.sections.filter((s) => kindOfLabel(s.label) === "reading").map((s) => s.value);
          const rest = item.sections.filter((s) => kindOfLabel(s.label) !== "reading").map((s) => s.value);
          cards.push({ front: item.front, reading, meaning: rest, level, leech });
          typed(types);
          return;
        }
        // Readings are pink and meanings purple, as in the app.
        item.sections.forEach((s) => {
          if (!s.value) return;
          const kind = kindOfLabel(s.label);
          cards.push({
            front: item.front,
            tone: kind === "reading" ? "pink" : kind === "meaning" ? "purple" : "",
            kind,
            label: displayLabel(s.label, s.value),
            reading: [],
            meaning: [s.value],
            level,
            leech,
          });
        });
        typed(types);
        return;
      }
      // One card per question, as in the reviews, with only that answer on
      // the back: pink for the kanji (音読み, Meaning), purple for its word,
      // teal for its noun.
      const level = (group) => {
        const entry = srsOf(item, group);
        return statusOfEntry(entry, unitStudied(entry));
      };
      const add = (front, tone, kind, label, answer, lvl) => {
        if (answer) cards.push({ front, tone, kind, label, reading: [], meaning: [answer], level: lvl, leech });
      };
      const kanjiLevel = statusOfEntry(srsOf(item), isItemStudied(item));
      add(item.kanji, "pink", "reading", "音読み", item.onyomi, kanjiLevel);
      add(item.kanji, "pink", "meaning", "Meaning", item.meaning, kanjiLevel);
      typed(["kanji"]);
      const mark = (types, from) => {
        for (let i = from; i < cards.length; i++) cards[i].types = types.length ? types : ["other"];
      };
      if (item.word) {
        const from = cards.length;
        add(item.word, "purple", "reading", "単語の読み方", item.wordReading, level("word"));
        add(item.word, "purple", "meaning", "Word meaning", item.wordMeaning, level("word"));
        mark(kanjiWordTypes(item), from);
      }
      if (item.noun) {
        const from = cards.length;
        add(item.noun, "teal", "reading", "訓読み", item.nounReading, level("noun"));
        add(item.noun, "teal", "meaning", "Noun meaning", item.nounMeaning, level("noun"));
        mark(["noun"], from);
      }
    });
    return cards;
  }

  const FLASH_TYPES = [
    ["kanji", "漢字"],
    ["verb", "動詞"],
    ["noun", "名詞"],
    ["adjective", "形容詞"],
    ["adverb", "副詞"],
    ["other", "その他"],
  ];
  // Types are on unless switched off. A word of several types counts if any of
  // them is on.
  if (!Array.isArray(flashPrefs.typesOff)) flashPrefs.typesOff = [];
  const typeWanted = (card) => (card.types || ["other"]).some((type) => !flashPrefs.typesOff.includes(type));
  const flashWanted = (card) =>
    (flashPrefs.levels.includes(card.level) || (flashPrefs.leech && card.leech)) && typeWanted(card);
  const flashChosen = (deckId) => flashCards(deckId).filter(flashWanted);

  function renderFlashDecks() {
    flashEl("flashDeckList").innerHTML = deckPickEntries()
      .map((entry) => {
        const open = entry.id === flashOpenDeck;
        const color = deckEdgeColor(deckItems(entry.id));
        let panel = "";
        if (open) {
          const cards = flashCards(entry.id);
          const counts = {};
          cards.forEach((c) => (counts[c.level] = (counts[c.level] || 0) + 1));
          const chosen = cards.filter(flashWanted).length;
          const leechCards = cards.filter((c) => c.leech).length;
          const typeChips = FLASH_TYPES.map(([id, label]) => {
            const n = cards.filter((c) => (c.types || ["other"]).includes(id)).length;
            if (!n) return "";
            const on = !flashPrefs.typesOff.includes(id);
            return `<button class="flash-level flash-type${on ? " on" : ""}" type="button" data-type="${id}" aria-pressed="${on}">${label}<i>${n}</i></button>`;
          }).join("");
          panel = `
        <div class="flash-panel">
          <div class="flash-panel-label">練習する復習レベル</div>
          <div class="flash-levels">${FLASH_LEVELS.map(
            (l) =>
              `<button class="flash-level status-${l.id}${flashPrefs.levels.includes(l.id) ? " on" : ""}" type="button" data-level="${l.id}">${l.label}<i>${counts[l.id] || 0}</i></button>`
          ).join("")}<button class="flash-level flash-level-leech${flashPrefs.leech ? " on" : ""}" type="button" data-leech aria-pressed="${Boolean(flashPrefs.leech)}">リーチ<i>${leechCards}</i></button></div>
          <div class="flash-panel-label">品詞</div>
          <div class="flash-levels">${typeChips}</div>
          <button class="flash-start" type="button" data-start="${escapeHtml(entry.id)}"${chosen ? "" : " disabled"}>${chosen ? `スタート（${chosen}枚）` : "出せるカードがありません"}</button>${flashHistoryHtml(entry.id)}
        </div>`;
        }
        return `
      <div class="flash-deck${open ? " open" : ""}" style="--deck-color: ${color}">
        <button class="deck-pick-item" type="button" data-flash-deck="${escapeHtml(entry.id)}">
          <span class="deck-pick-name">${escapeHtml(entry.name)}</span>
          <span class="deck-pick-meta">${entry.count}枚 ${open ? "▴" : "▾"}</span>
        </button>${panel}
      </div>`;
      })
      .join("");
  }

  flashEl("flashDeckList").addEventListener("click", (event) => {
    const type = event.target.closest("[data-type]");
    if (type) {
      const id = type.dataset.type;
      flashPrefs.typesOff = flashPrefs.typesOff.includes(id) ? flashPrefs.typesOff.filter((x) => x !== id) : [...flashPrefs.typesOff, id];
      saveFlashPrefs();
      renderFlashDecks();
      return;
    }
    if (event.target.closest("[data-leech]")) {
      flashPrefs.leech = !flashPrefs.leech;
      saveFlashPrefs();
      renderFlashDecks();
      return;
    }
    const level = event.target.closest("[data-level]");
    if (level) {
      const id = level.dataset.level;
      flashPrefs.levels = flashPrefs.levels.includes(id) ? flashPrefs.levels.filter((x) => x !== id) : [...flashPrefs.levels, id];
      saveFlashPrefs();
      renderFlashDecks();
      return;
    }
    const start = event.target.closest("[data-start]");
    if (start && !start.disabled) {
      startFlash(shuffle(flashChosen(start.dataset.start)), start.dataset.start);
      return;
    }
    const tab = event.target.closest("[data-history-tab]");
    if (tab) {
      flashPrefs.historyTab = tab.dataset.historyTab;
      saveFlashPrefs();
      renderFlashDecks();
      return;
    }
    const past = event.target.closest("[data-history]");
    if (past && !past.disabled) {
      const deckId = past.dataset.historyDeck;
      const entry = (flashHistory[deckId] || [])[Number(past.dataset.history)];
      if (entry) startFlash(shuffle(flashMissedCards(deckId, entry)), deckId);
      return;
    }
    const deck = event.target.closest("[data-flash-deck]");
    if (deck) {
      flashOpenDeck = flashOpenDeck === deck.dataset.flashDeck ? null : deck.dataset.flashDeck;
      renderFlashDecks();
    }
  });

  flashEl("modeFlashBtn").addEventListener("click", () => {
    renderFlashDecks();
    showScreen("flash");
  });

  // ----- practice -----

  function startFlash(cards, deckId) {
    if (!cards.length) return;
    flashSession = { deckId, all: cards, cards, index: 0, right: 0, wrong: 0, misses: [], busy: false, flipped: false };
    showScreen("flashPlay");
    renderFlashCard();
  }

  function flashLines(list, el) {
    el.innerHTML = list.filter(Boolean).map((t) => `<div>${escapeHtml(t)}</div>`).join("");
  }

  function renderFlashCard() {
    const s = flashSession;
    if (s.index >= s.cards.length) return finishFlash();
    const card = s.cards[s.index];
    s.flipped = false;
    s.busy = false;
    const drag = flashEl("flashDrag");
    drag.style.transition = "none";
    drag.style.transform = "";
    drag.style.opacity = "";
    flashEl("flashCard").classList.remove("flipped");
    flashEl("flashCard").dataset.tone = card.tone || "";
    flashEl("flashCard").dataset.kind = card.kind || "";
    flashEl("flashLabel").textContent = card.label || "";
    flashEl("flashTerm").textContent = card.front;
    flashEl("flashTerm").classList.toggle("long", card.front.length > 4);
    flashLines(card.reading, flashEl("flashReading"));
    flashLines(card.meaning, flashEl("flashMeaning"));
    flashEl("flashProgress").textContent = `${s.index + 1} / ${s.cards.length}`;
    flashEl("flashRight").textContent = s.right;
    flashEl("flashWrong").textContent = s.wrong;
    flashStageHint(0);
    window.requestAnimationFrame(() => (drag.style.transition = ""));
  }

  function flipFlash() {
    if (!flashSession || flashSession.busy) return;
    flashSession.flipped = !flashSession.flipped;
    flashEl("flashCard").classList.toggle("flipped", flashSession.flipped);
  }

  // dx: how far the card is dragged; tints the matching side while dragging.
  function flashStageHint(dx) {
    const stage = flashEl("flashStage");
    stage.classList.toggle("lean-right", dx > 40);
    stage.classList.toggle("lean-wrong", dx < -40);
  }

  function answerFlash(right) {
    const s = flashSession;
    if (!s || s.busy) return;
    s.busy = true;
    const card = s.cards[s.index];
    if (right) s.right++;
    else {
      s.wrong++;
      s.misses.push(card);
    }
    const drag = flashEl("flashDrag");
    drag.style.transition = "transform 0.22s ease-out, opacity 0.22s ease-out";
    drag.style.transform = `translateX(${right ? 130 : -130}%) rotate(${right ? 18 : -18}deg)`;
    drag.style.opacity = "0";
    flashEl("flashRight").textContent = s.right;
    flashEl("flashWrong").textContent = s.wrong;
    window.setTimeout(() => {
      if (flashSession !== s) return;
      s.index++;
      renderFlashCard();
    }, 230);
  }

  function finishFlash() {
    const s = flashSession;
    recordFlashSession(s);
    showScreen("flashResults");
    flashEl("flashResultScore").textContent = `${s.right} / ${s.cards.length}`;
    flashEl("flashResultLine").textContent = `${s.cards.length ? Math.round((s.right / s.cards.length) * 100) : 0}%　正解 ${s.right}　間違い ${s.wrong}`;
    flashEl("flashMissesBtn").disabled = !s.misses.length;
    flashEl("flashMissList").innerHTML = s.misses
      .map(
        (c) =>
          `<li class="flash-miss ${c.tone ? `tone-${c.tone}` : ""}"><span class="flash-miss-term">${escapeHtml(c.front)}</span><span class="flash-miss-body">${escapeHtml([c.label, ...c.reading, ...c.meaning].filter(Boolean).join("　"))}</span></li>`
      )
      .join("");
  }

  // Drag to answer, tap to flip.
  (() => {
    const drag = flashEl("flashDrag");
    let start = null;
    drag.addEventListener("pointerdown", (event) => {
      if (!flashSession || flashSession.busy) return;
      start = { x: event.clientX, dx: 0, moved: false };
      drag.setPointerCapture(event.pointerId);
      drag.style.transition = "none";
    });
    drag.addEventListener("pointermove", (event) => {
      if (!start) return;
      start.dx = event.clientX - start.x;
      if (Math.abs(start.dx) > 8) start.moved = true;
      if (!start.moved) return;
      drag.style.transform = `translateX(${start.dx}px) rotate(${start.dx / 18}deg)`;
      flashStageHint(start.dx);
    });
    const release = (event) => {
      if (!start) return;
      const { dx, moved } = start;
      start = null;
      drag.style.transition = "";
      flashStageHint(0);
      if (event.type === "pointercancel") {
        drag.style.transform = "";
        return;
      }
      const threshold = Math.min(110, drag.offsetWidth * 0.3);
      if (moved && Math.abs(dx) >= threshold) answerFlash(dx > 0);
      else {
        drag.style.transform = "";
        if (!moved) flipFlash();
      }
    };
    drag.addEventListener("pointerup", release);
    drag.addEventListener("pointercancel", release);
  })();

  flashEl("flashFlipBtn").addEventListener("click", flipFlash);
  flashEl("flashWrongBtn").addEventListener("click", () => answerFlash(false));
  flashEl("flashRightBtn").addEventListener("click", () => answerFlash(true));

  document.addEventListener("keydown", (event) => {
    if (!flashSession || screens.flashPlay.hidden || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === " " || event.code === "Space") {
      event.preventDefault();
      flipFlash();
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      answerFlash(false);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      answerFlash(true);
    }
  });

  const leaveFlash = () => {
    recordFlashSession(flashSession);
    flashSession = null;
    renderFlashDecks();
    showScreen("flash");
  };
  flashEl("flashPlayBack").addEventListener("click", leaveFlash);
  flashEl("flashResultsBack").addEventListener("click", leaveFlash);
  flashEl("flashBackBtn").addEventListener("click", leaveFlash);
  flashEl("flashAgainBtn").addEventListener("click", () => startFlash(shuffle(flashSession.all), flashSession.deckId));
  flashEl("flashMissesBtn").addEventListener("click", () => {
    if (flashSession.misses.length) startFlash(shuffle(flashSession.misses), flashSession.deckId);
  });

  els.modeStatsBtn.addEventListener("click", () => {
    // "Review now" on this screen reviews the Lessons deck.
    activateDeck(settings.lessonDeck);
    renderStats();
    showScreen("stats");
  });

  els.resetStatsBtn.addEventListener("click", () => {
    const ok = window.confirm(
      "Reset all statistics? Daily history, per-card right/wrong counts and your rank will be erased. This cannot be undone."
    );
    if (!ok) return;
    stats = { daily: {}, perCard: {} };
    saveStats();
    // A higher epoch makes every synced device drop its counts and schedules
    // from before the reset when it next syncs.
    syncCounts = { epoch: Date.now(), devices: {} };
    ownCounts();
    saveSyncCounts();
    renderStats();
  });

  // ---------- type answer mode ----------

  function normalize(s) {
    return s.trim().toLowerCase();
  }

  function splitReading(str) {
    return str
      .split(/[,、]/)
      .map((s) => s.trim())
      .filter(Boolean);
  }

  function expandParenVariants(token) {
    const variants = new Set([token]);
    if (token.includes("(") && token.includes(")")) {
      variants.add(token.replace(/[()]/g, ""));
      variants.add(token.replace(/\([^)]*\)/g, "").trim());
    }
    return variants;
  }

  function pluralVariants(word) {
    const variants = new Set();
    if (!word) return variants;
    if (/[^aeiou]y$/.test(word)) {
      variants.add(word.slice(0, -1) + "ies");
    } else if (/(s|x|z|ch|sh)$/.test(word)) {
      variants.add(word + "es");
    } else if (!word.endsWith("s")) {
      variants.add(word + "s");
    }
    if (word.endsWith("ies") && word.length > 3) {
      variants.add(word.slice(0, -3) + "y");
    } else if (/(ses|xes|zes|ches|shes)$/.test(word)) {
      variants.add(word.slice(0, -2));
    } else if (word.endsWith("s") && !word.endsWith("ss")) {
      variants.add(word.slice(0, -1));
    }
    return variants;
  }

  function levenshtein(a, b) {
    const m = a.length;
    const n = b.length;
    if (m === 0) return n;
    if (n === 0) return m;
    let prev = new Array(n + 1);
    let curr = new Array(n + 1);
    for (let j = 0; j <= n; j++) prev[j] = j;
    for (let i = 1; i <= m; i++) {
      curr[0] = i;
      for (let j = 1; j <= n; j++) {
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
      }
      [prev, curr] = [curr, prev];
    }
    return prev[n];
  }

  function typoThreshold(len) {
    if (len <= 3) return 0;
    if (len <= 7) return 1;
    return 2;
  }

  function isKanaOrKanji(str) {
    return /[぀-ヿ一-鿿]/.test(str);
  }

  // Exact match first; otherwise allow a small typo (bounded edit distance
  // that grows with word length) against Latin-script answers only. Kana
  // readings must match exactly — allowFuzzy is false for onyomi/kunyomi
  // questions since the input is auto-converted kana, not free-typed prose.
  function matchAnswer(raw, accepted, allowFuzzy) {
    const norm = normalize(raw);
    if (!norm) return { correct: false, fuzzy: false };
    if (accepted.has(norm)) return { correct: true, fuzzy: false };
    if (!allowFuzzy || isKanaOrKanji(norm)) return { correct: false, fuzzy: false };
    for (const candidate of accepted) {
      if (isKanaOrKanji(candidate)) continue;
      const maxLen = Math.max(norm.length, candidate.length);
      const threshold = typoThreshold(maxLen);
      if (threshold === 0) continue;
      if (Math.abs(norm.length - candidate.length) > threshold) continue;
      if (levenshtein(norm, candidate) <= threshold) {
        return { correct: true, fuzzy: true, matched: candidate };
      }
    }
    return { correct: false, fuzzy: false };
  }

  // Type Answer questions come in three flavors, each checked against only
  // the matching field on the kanji (plus any custom answers saved for that
  // same field) rather than one combined pool of everything.
  const QUESTION_TYPES = {
    meaning: {
      label: "Meaning",
      badgeClass: "",
      placeholder: "Answer",
    },
    onyomi: {
      label: "音読み",
      badgeClass: "qt-onyomi",
      placeholder: "答え",
    },
    // The kanji's verb or adjective (item.word): its reading, then its meaning.
    wordReading: {
      label: "単語の読み方",
      badgeClass: "qt-kunyomi",
      placeholder: "答え",
    },
    wordMeaning: {
      label: "Word meaning",
      badgeClass: "",
      placeholder: "Answer",
    },
    // The noun made of just the kanji, read as a kunyomi.
    nounReading: {
      label: "訓読み",
      badgeClass: "qt-kunyomi",
      placeholder: "答え",
    },
    nounMeaning: {
      label: "Noun meaning",
      badgeClass: "",
      placeholder: "Answer",
    },
  };

  const isWordType = (type) => type === "wordReading" || type === "wordMeaning";
  const isNounType = (type) => type === "nounReading" || type === "nounMeaning";

  // Where a question type's added answers are kept.
  const answerBucket = (type) => (type === "wordReading" ? "kunyomi" : type);

  // Accepted forms of one English gloss: with and without a leading "to" and
  // without parenthetical notes ("to run (a business)" -> "run").
  // Splits an answer at separators that are not inside parentheses.
  function splitOutsideParens(text, separators) {
    const parts = [];
    let depth = 0;
    let current = "";
    for (const ch of text) {
      if (ch === "(" || ch === "（") depth++;
      else if ((ch === ")" || ch === "）") && depth > 0) depth--;
      if (depth === 0 && separators.includes(ch)) {
        parts.push(current);
        current = "";
      } else {
        current += ch;
      }
    }
    parts.push(current);
    return parts;
  }

  // The answer without its parenthetical notes: what is in parentheses is not
  // required to be typed.
  function stripParens(text) {
    return text.replace(/\s*[(（][^)）]*[)）]/g, "").replace(/\s+/g, " ").trim();
  }

  function glossVariants(part) {
    const t = normalize(part);
    const noParens = stripParens(t);
    return [t, noParens, t.replace(/^to\s+/, ""), noParens.replace(/^to\s+/, "")].filter(Boolean);
  }

  // Custom-deck items ask one question per section (type ids "s0", "s1", ...).
  const sectionIndex = (type) => Number(type.slice(1));

  // The badge above the answer bar names the question in the language of its
  // answer: English answers say "Meaning" rather than 意味.
  // Reading questions are called 読み方, whatever the column is named.
  const MEANING_LABELS = new Set(["意味", "いみ", "単語の意味"]);
  function displayLabel(label, value) {
    if (/^reading$/i.test(label) || label === "よみ" || label === "読み") return "読み方";
    if (label === "単語の読み") return "単語の読み方";
    if (!MEANING_LABELS.has(label) || isKanaOrKanji(value)) return label;
    return label === "単語の意味" ? "Word meaning" : "Meaning";
  }

  // The area above the answer bar takes a muted colour by what is asked: one
  // for readings, one for meanings (none for any other kind of column).
  function kindOfLabel(label) {
    if (READING_LABEL_PATTERN.test(label)) return "reading";
    if (MEANING_LABEL_PATTERN.test(label)) return "meaning";
    return null;
  }

  // A deck with 単語 in its name isn't colour-coded: its lesson and review
  // screens stay dark grey.
  const isWordDeck = (deck) => Boolean(deck && deck.name.includes("単語"));

  function setQuestionTone(screen, kind) {
    screen.classList.toggle("q-plain", kind === "plain");
    screen.classList.toggle("q-reading", kind === "reading");
    screen.classList.toggle("q-meaning", kind === "meaning");
    screen.classList.toggle("q-noun", kind === "noun");
  }

  // Which note a question uses: the readings' or the meaning's.
  function questionKind(item, type) {
    if (item.sections) return kindOfLabel(item.sections[sectionIndex(type)].label);
    return type === "onyomi" || type === "wordReading" || type === "nounReading" ? "reading" : "meaning";
  }

  // The colour of the screen. For the N2 kanji it follows what is asked about:
  // pink for the kanji itself (音読み and its meaning), purple for its word and
  // teal for its noun (their readings and meanings). A custom deck's readings
  // are pink and its meanings purple.
  function questionTone(item, type) {
    if (item.sections) {
      return item.grammar || isWordDeck(customDeckById(item.deckId))
        ? "plain"
        : kindOfLabel(item.sections[sectionIndex(type)].label);
    }
    // the noun made of just the kanji (訓読み and Noun meaning) is teal
    const group = groupOfType(type);
    return group === "kanji" ? "reading" : group === "noun" ? "noun" : "meaning";
  }

  function typeConfig(item, type) {
    if (!item.sections) return QUESTION_TYPES[type];
    const section = item.sections[sectionIndex(type)];
    return {
      label: displayLabel(section.label, section.value),
      badgeClass: badgeClassForLabel(section.label),
      placeholder: answerPlaceholder(section.value),
    };
  }

  // One- and two-character fronts keep their normal size. Longer ones stay on
  // a single line and shrink just enough to fit the width of their container.
  function fitFront(el, text) {
    el.style.fontSize = "";
    el.style.whiteSpace = "";
    if (Array.from(text).length > 2) {
      el.style.whiteSpace = "nowrap";
      // The element can grow to fit its text, so the room is also limited by
      // its parent's width.
      const parent = el.parentElement;
      const parentStyle = parent && getComputedStyle(parent);
      const parentRoom = parent
        ? parent.clientWidth - parseFloat(parentStyle.paddingLeft) - parseFloat(parentStyle.paddingRight)
        : Infinity;
      const available = Math.min(el.clientWidth, parentRoom) * 0.94;
      if (available) {
        const range = document.createRange();
        range.selectNodeContents(el);
        const needed = range.getBoundingClientRect().width;
        if (needed > available) {
          const current = parseFloat(getComputedStyle(el).fontSize);
          el.style.fontSize = `${Math.floor((current * available) / needed)}px`;
        }
      }
    }
    capToHeight(el);
  }

  // On the typed screens the front fills whatever height is left above the
  // answer bar, which shrinks when a phone keyboard is open (or the feedback
  // shows), so the character is also scaled to fit that height.
  function capToHeight(el) {
    if (getComputedStyle(el).flexGrow !== "1") return;
    const height = el.clientHeight;
    if (!height) return;
    const current = parseFloat(getComputedStyle(el).fontSize);
    const largest = Math.max(28, Math.floor(height * 0.8));
    if (current > largest) el.style.fontSize = `${largest}px`;
  }

  if (typeof ResizeObserver !== "undefined") {
    const frontObserver = new ResizeObserver((entries) => {
      entries.forEach(({ target }) => {
        if (target.clientHeight && getComputedStyle(target).flexGrow === "1") fitFront(target, target.textContent);
      });
    });
    frontObserver.observe(els.typeKanji);
    frontObserver.observe(els.customTypeFront);
  }

  // iOS keeps the layout viewport the same size when the keyboard opens and
  // scrolls the page instead, which pushed the top of the screen out of view.
  // Size the app to the visible area and pin it to the top of that area.
  function trackViewport() {
    const vv = window.visualViewport;
    const app = document.querySelector(".app");
    if (!vv || !app) return;
    const root = document.documentElement;
    const update = () => {
      root.style.setProperty("--app-h", `${vv.height}px`);
      app.style.transform = vv.offsetTop ? `translateY(${vv.offsetTop}px)` : "";
      root.classList.toggle("kb-open", window.innerHeight - vv.height > 120);
    };
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    update();
  }
  trackViewport();

  // After an answer is submitted the field is "locked": it ignores typing but is
  // never disabled or blurred, so a phone keyboard stays up for the next
  // question. (A disabled field loses focus and closes the keyboard.)
  function lockAnswerInput(input, locked) {
    input.dataset.locked = locked ? input.value : "";
    input.classList.toggle("locked", locked);
    input.readOnlyLock = locked;
  }

  [els.typeInput, els.customTypeInput].forEach((input) => {
    input.addEventListener("beforeinput", (event) => {
      if (input.readOnlyLock) event.preventDefault();
    });
    // Composition input can't be cancelled, so put the answer back instead.
    input.addEventListener("input", () => {
      if (input.readOnlyLock && input.value !== input.dataset.locked) input.value = input.dataset.locked;
    });
  });

  // Tapping the check / next button must not pull focus off the field.
  [els.typeSubmitBtn, els.customTypeSubmitBtn].forEach((btn) => {
    btn.addEventListener("pointerdown", (event) => event.preventDefault());
  });

  // After a miss, A adds the typed answer to the card, T rules it a typo (the
  // same as the two buttons, which are replaced by these keys on a computer)
  // and F shows everything about the card, not only the part that was asked.
  document.addEventListener("keydown", (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
    const key = event.key.toLowerCase();
    if (key !== "a" && key !== "t" && key !== "f" && key !== "m") return;
    let missed = null;
    if (!els.screenType.hidden && !typeAnswering && !pendingTypeCorrect && pendingTypeRawAnswer) {
      missed = { add: els.addAnswerBtn, typo: els.typoBtn, reveal: revealTypeInfo, mnemonic: showTypeMnemonic };
    } else if (!els.screenCustomType.hidden && !customTypeAnswering && !pendingCustomTypeCorrect && pendingCustomTypeRawAnswer) {
      missed = { add: els.customAddAnswerBtn, typo: els.customTypoBtn, reveal: revealCustomTypeInfo, mnemonic: showCustomTypeMnemonic };
    }
    if (!missed) return;
    event.preventDefault();
    if (key === "f") missed.reveal();
    else if (key === "m") missed.mnemonic();
    else (key === "a" ? missed.add : missed.typo).click();
  });

  // X, once a grammar question is answered (before that it is a letter of the
  // answer), shows the pattern's example sentences; X again hides them. After a
  // right answer it also holds the screen until Enter.
  function toggleGrammarExamples(item, box, feedback, infoRevealed) {
    if (box.hidden) {
      const examples = (grammarEntry(item) || {}).examples || [];
      box.innerHTML = examples.length
        ? examples
            .map(
              (x) =>
                `<div class="study-example"><div class="study-example-ja">${escapeHtml(x.jp)}</div><div class="study-example-en">${escapeHtml(x.en)}</div></div>`
            )
            .join("")
        : `<div class="study-status">例文がありません。</div>`;
    }
    box.hidden = !box.hidden;
    feedback.classList.remove("quick");
    feedback.classList.toggle("revealed", infoRevealed || !box.hidden);
    if (!box.hidden) box.scrollIntoView({ block: "nearest" });
  }

  document.addEventListener("keydown", (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing || event.repeat) return;
    if (event.key.toLowerCase() !== "x") return;
    if (!els.screenType.hidden && !typeAnswering && queue[0] && isGrammarTerm(queue[0])) {
      stopAutoAdvance(typeAutoAdvanceTimer);
      typeAutoAdvanceTimer = null;
      toggleGrammarExamples(queue[0], els.typeExamples, els.typeFeedback, typeInfoRevealed);
    } else if (!els.screenCustomType.hidden && !customTypeAnswering) {
      const card = customTypeCards[customTypeIndex];
      if (!card || !isGrammarTerm(card)) return;
      stopAutoAdvance(customTypeAutoAdvanceTimer);
      customTypeAutoAdvanceTimer = null;
      toggleGrammarExamples({ ...card, deckId: customTypeDeck.id }, els.customTypeExamples, els.customTypeFeedback, customTypeInfoRevealed);
    } else {
      return;
    }
    event.preventDefault();
  });

  // The information under the term: everything (`full`), or after a miss just
  // the part that was asked.
  let typeInfoRevealed = false;
  let customTypeInfoRevealed = false;

  function renderTypeInfo(item, type, full) {
    if (item.sections) {
      els.typeSections.innerHTML = sectionsToHtml(sectionsShown(item, full ? item.sections : [item.sections[sectionIndex(type)]]));
      if (full) els.typeSections.insertAdjacentHTML("afterbegin", cardFormTagsHtml(item));
      return;
    }
    els.typeOnyomi.textContent = item.onyomi || "—";
    els.typeKunyomi.textContent = item.kunyomi || "—";
    els.typeMeaning.textContent = item.meaning || "—";
    els.typeOnyomiBlock.hidden = !full && type !== "onyomi";
    els.typeKunyomiBlock.hidden = !full;
    els.typeMeaning.hidden = !full && type !== "meaning";
    els.typeWordBlock.hidden = !item.word || (!full && !isWordType(type));
    if (item.word) els.typeWord.textContent = `${item.word}（${item.wordReading}）${item.wordMeaning}`;
    els.typeNounBlock.hidden = !item.noun || (!full && !isNounType(type));
    if (item.noun) els.typeNoun.textContent = `${item.noun}（${item.nounReading}）${item.nounMeaning}`;
    // F also says whether the word is transitive or intransitive, polite, ...
    if (full && item.word) els.typeWord.insertAdjacentHTML("beforeend", formTagsHtml(item.word, item.wordReading));
    if (full && item.noun) els.typeNoun.insertAdjacentHTML("beforeend", formTagsHtml(item.noun, item.nounReading));
  }

  // F shows everything about the card after a miss, and F again hides it.
  // M after a miss shows (or hides) the mnemonic written for what was asked:
  // the meaning's for a meaning question, the readings' for a reading question.
  function mnemonicText(base, kind) {
    const saved = mnemonics[`${base}|${kind === "reading" || kind === "kun" ? "readings" : "meaning"}`];
    return saved ? saved.text.trim() : "";
  }

  // The note shows the mnemonic for what was asked; once everything about the
  // card is revealed (F) it shows both the meaning's and the readings'.
  function renderMnemonicNote(note, base, kind, both) {
    const meaning = mnemonicText(base, "meaning");
    const reading = mnemonicText(base, "reading");
    const part = (label, text) =>
      `<div class="mnemonic-part">${label ? `<div class="study-label">${label}</div>` : ""}<div class="mnemonic-text">${text ? escapeHtml(text) : "—"}</div></div>`;
    let body;
    let empty;
    if (both) {
      empty = !meaning && !reading;
      body = empty
        ? `<div class="mnemonic-text">メモはありません</div>`
        : part("Meaning", meaning) + part("Readings", reading);
    } else {
      const text = mnemonicText(base, kind);
      empty = !text;
      body = `<div class="mnemonic-text">${text ? escapeHtml(text) : "メモはありません"}</div>`;
    }
    note.innerHTML = `<div class="mnemonic-card"><div class="study-label">Mnemonic</div>${body}</div>`;
    note.classList.toggle("empty", empty);
  }

  function typeMnemonicBase(item) {
    return !item.sections && isWordType(currentQuestionType)
      ? `${leechKey(item)}|word`
      : !item.sections && isNounType(currentQuestionType)
      ? `${leechKey(item)}|noun`
      : leechKey(item);
  }

  function refreshTypeMnemonic() {
    const item = queue[0];
    if (item && !els.typeMnemonic.hidden) {
      renderMnemonicNote(els.typeMnemonic, typeMnemonicBase(item), questionKind(item, currentQuestionType), typeInfoRevealed);
    }
  }

  function showTypeMnemonic() {
    const item = queue[0];
    if (!item) return;
    if (!els.typeMnemonic.hidden) {
      els.typeMnemonic.hidden = true;
      return;
    }
    els.typeMnemonic.hidden = false;
    refreshTypeMnemonic();
  }

  function customMnemonicBase() {
    return `${customTypeDeck.id}|${customTypeCards[customTypeIndex].front}`;
  }

  function refreshCustomTypeMnemonic() {
    if (!customTypeCards[customTypeIndex] || els.customTypeMnemonic.hidden) return;
    renderMnemonicNote(
      els.customTypeMnemonic,
      customMnemonicBase(),
      kindOfLabel(customTypeCurrentSection.label),
      customTypeInfoRevealed
    );
  }

  function showCustomTypeMnemonic() {
    if (!customTypeCards[customTypeIndex]) return;
    if (!els.customTypeMnemonic.hidden) {
      els.customTypeMnemonic.hidden = true;
      return;
    }
    els.customTypeMnemonic.hidden = false;
    refreshCustomTypeMnemonic();
  }

  function revealTypeInfo() {
    const item = queue[0];
    if (!item) return;
    typeInfoRevealed = !typeInfoRevealed;
    els.typeFeedback.classList.toggle("revealed", typeInfoRevealed || !els.typeExamples.hidden);
    renderTypeInfo(item, currentQuestionType, typeInfoRevealed);
    refreshTypeMnemonic(); // an open mnemonic follows: both notes once revealed
  }

  function revealCustomTypeInfo() {
    const card = customTypeCards[customTypeIndex];
    if (!card) return;
    customTypeInfoRevealed = !customTypeInfoRevealed;
    els.customTypeFeedback.classList.toggle("revealed", customTypeInfoRevealed || !els.customTypeExamples.hidden);
    els.customTypeSections.innerHTML = sectionsToHtml(
      sectionsShown({ ...card, deckId: customTypeDeck.id }, customTypeInfoRevealed ? card.sections : [customTypeCurrentSection])
    );
    if (customTypeInfoRevealed) els.customTypeSections.insertAdjacentHTML("afterbegin", cardFormTagsHtml(card));
    refreshCustomTypeMnemonic(); // an open mnemonic follows: both notes once revealed
  }

  // Re-fit the visible front when the window changes size.
  window.addEventListener("resize", () => {
    if (!els.screenPlay.hidden && queue[0]) fitFront(els.kanji, queue[0].kanji);
    if (!els.screenType.hidden && queue[0]) fitFront(els.typeKanji, queue[0].kanji);
    if (!els.screenCustomType.hidden && customTypeCards[customTypeIndex]) {
      fitFront(els.customTypeFront, customTypeCards[customTypeIndex].front);
    }
    if (!els.screenCustomStudy.hidden && customStudyCards[customStudyIndex]) {
      fitFront(els.customStudyFront, customStudyCards[customStudyIndex].front);
    }
  });

  // `part` limits a kanji to its own questions ("kanji"), its word's ("word")
  // or its noun's ("noun"); "all" asks everything.
  function availableQuestionTypes(item, part = "all") {
    if (item.grammar) return ["s0"]; // only the meaning
    if (item.sections) {
      return item.sections.map((s, i) => (s.value ? `s${i}` : null)).filter(Boolean);
    }
    const types = [];
    if (part === "all" || part === "kanji") {
      types.push("meaning");
      if (item.onyomi) types.push("onyomi");
    }
    if ((part === "all" || part === "word") && item.word) types.push("wordReading", "wordMeaning");
    if ((part === "all" || part === "noun") && item.noun) types.push("nounReading", "nounMeaning");
    return types;
  }

  function pickQuestionType(item) {
    const types = availableQuestionTypes(item);
    return types[Math.floor(Math.random() * types.length)];
  }

  // Typing in romaji turns into kana when a custom card's answer is written
  // in a single kana script: toKatakana or toHiragana, else null. Separators
  // between several answers ("ぶたい, ぶたい") don't count.
  function kanaModeFor(value) {
    if (typeof wanakana === "undefined") return null;
    const letters = String(value).replace(/[\s,;、，；\/／.。()（）~〜-]/g, "");
    if (!letters) return null;
    if (wanakana.isKatakana(letters)) return "toKatakana";
    // Hiragana, or a mix of the two scripts (either spelling is accepted).
    if (wanakana.isKana(letters)) return "toHiragana";
    return null;
  }

  // The grey text in the answer bar, in the script the answer is typed in:
  // Japanese when it is kana (or other Japanese text), English otherwise.
  function answerPlaceholder(value) {
    return kanaModeFor(value) || !/[a-z]/i.test(value) ? "答え" : "Answer";
  }

  function bindKanaInput(input, mode) {
    if (typeof wanakana === "undefined") return;
    try {
      wanakana.unbind(input);
    } catch (err) {
      /* wasn't bound; ignore */
    }
    if (mode) wanakana.bind(input, { IMEMode: mode });
  }

  function setTypeInputMode(type, item) {
    if (typeof wanakana === "undefined") return;
    try {
      wanakana.unbind(els.typeInput);
    } catch (err) {
      /* wasn't bound; ignore */
    }
    if (item && item.sections) {
      const mode = kanaModeFor(item.sections[sectionIndex(type)].value);
      if (mode) wanakana.bind(els.typeInput, { IMEMode: mode });
    } else if (type === "onyomi") {
      wanakana.bind(els.typeInput, { IMEMode: "toKatakana" });
    } else if (type === "wordReading" || type === "nounReading") {
      wanakana.bind(els.typeInput, { IMEMode: "toHiragana" });
    }
  }

  function buildAnswersForType(item, type) {
    const set = new Set();
    if (type === "wordReading") {
      set.add(normalize(item.wordReading));
    } else if (type === "nounReading") {
      set.add(normalize(item.nounReading));
    } else if (type === "nounMeaning") {
      splitOutsideParens(item.nounMeaning, ";,/").forEach((part) => glossVariants(part).forEach((v) => set.add(v)));
    } else if (type === "wordMeaning") {
      splitOutsideParens(item.wordMeaning, ";,/").forEach((part) => glossVariants(part).forEach((v) => set.add(v)));
    } else if (type === "meaning") {
      splitOutsideParens(item.meaning, ";,").forEach((part) => {
        [normalize(part), stripParens(normalize(part))].forEach((t) => {
          if (t) {
            set.add(t);
            pluralVariants(t).forEach((v) => set.add(v));
          }
        });
      });
    } else {
      [item[`${type}Romaji`], item[type]].forEach((field) => {
        if (!field) return;
        splitReading(field).forEach((token) => {
          expandParenVariants(token).forEach((v) => {
            const t = normalize(v);
            if (t) set.add(t);
          });
        });
      });
    }
    getCustomAnswers(item.num, answerBucket(type)).forEach((a) => {
      const t = normalize(a);
      if (t) set.add(t);
    });
    return set;
  }

  function startTypeMode() {
    mode = "type";
    showScreen("type");
    renderType();
  }

  // In 復習 (and リーチ), once a term has been missed no later right answer for
  // it counts, whether a retry or one of its other questions.
  const lessonTermKey = (item, type) => `${item.num}:${groupOfType(type)}`;
  const termMissed = (item, type) =>
    (lessonSession.kind === "review" || lessonSession.kind === "leech") &&
    lessonSession.missedTerms.has(lessonTermKey(item, type));

  // The running score in the corner: ✓ right, ✕ wrong and the percentage,
  // counting each question once by its first answer (as the summary does).
  // `pending` adds the question just answered, before it has been moved on from.
  function renderScore(el, right, wrong, pending) {
    if (pending === true) right++;
    else if (pending === false) wrong++;
    const answered = right + wrong;
    const percent = answered ? `${Math.round((right / answered) * 100)}%` : "—";
    el.innerHTML =
      `<span class="score-right">✓ ${right}</span><span class="score-wrong">✕ ${wrong}</span><span class="score-percent">${percent}</span>`;
    el.hidden = false;
  }

  function updateTypeScore(answeredNow) {
    if (mode !== "lesson-type" || !lessonSession) {
      els.typeScore.hidden = true;
      return;
    }
    let pending = null;
    if (answeredNow && queue[0] && !lessonSession.attempted.has(`${queue[0].num}:${currentQuestionType}`)) {
      pending = pendingTypeCorrect && termMissed(queue[0], currentQuestionType) ? null : pendingTypeCorrect;
    }
    renderScore(els.typeScore, lessonSession.right, lessonSession.wrong, pending);
  }

  // ---------- wrap up ----------
  // In a review, 仕上げる (wrap up) drops the questions of every term (kanji, word or noun)
  // that has not been started and keeps the rest of the ones that have, so the
  // session ends once those are done. Unstarted terms are left untouched and
  // stay due.

  const WRAP_UP_KINDS = new Set(["review", "leech", "all"]);
  const lessonUnitKey = (item, type) => `${item.num}:${groupOfType(type)}`;

  // The counter at the top: questions done out of all of them. A question is
  // done once it has been answered right, on a retry too (the session ends when
  // all are), which is why it isn't the same number as the right answers in the
  // score and summary, those being first answers only.
  function typeSessionProgress() {
    return `${lessonSession.kind === "all" ? lessonSession.seen : lessonSession.completed.size} / ${lessonSession.total}`;
  }

  function updateWrapUpButton() {
    const on = mode === "lesson-type" && Boolean(lessonSession) && WRAP_UP_KINDS.has(lessonSession.kind);
    els.wrapUpBtn.hidden = !on;
    if (!on) return;
    els.wrapUpBtn.disabled = Boolean(lessonSession.wrapping);
    els.wrapUpBtn.textContent = lessonSession.wrapping ? "仕上げ中" : "仕上げる";
  }

  function wrapUpMessage(keep, dropped) {
    return (
      `この復習を仕上げますか？\n\n始めた用語の残り ${keep} 問に答えると、この復習は終わります。` +
      (dropped ? `\nまだ始めていない ${dropped} 件は今回は行わず、そのまま次回に残ります。` : "")
    );
  }

  function wrapUpReview() {
    if (!lessonSession || lessonSession.wrapping || mode !== "lesson-type") return;
    if (!WRAP_UP_KINDS.has(lessonSession.kind)) return;
    // A question already answered but not yet moved on from counts as started.
    const answeredPending = !typeAnswering && queue.length > 0;
    const pendingKey = answeredPending ? lessonUnitKey(queue[0], currentQuestionType) : null;
    const started = (item, type) => {
      const key = lessonUnitKey(item, type);
      const state = lessonTermState.get(key);
      return key === pendingKey || Boolean(state && state.started);
    };
    let keep = 0;
    const droppedUnits = new Set();
    for (let i = answeredPending ? 1 : 0; i < queue.length; i++) {
      if (started(queue[i], lessonQuestionTypes[i])) keep++;
      else droppedUnits.add(lessonUnitKey(queue[i], lessonQuestionTypes[i]));
    }
    if (!window.confirm(wrapUpMessage(keep, droppedUnits.size))) return;

    lessonSession.wrapping = true;
    if (answeredPending) advanceTypeCard(); // finish the answer on screen first
    if (!lessonSession) return; // that was the last question
    const front = queue[0];
    const frontType = lessonQuestionTypes[0];
    for (let i = queue.length - 1; i >= 0; i--) {
      if (!started(queue[i], lessonQuestionTypes[i])) {
        queue.splice(i, 1);
        lessonQuestionTypes.splice(i, 1);
      }
    }
    const remaining = new Set();
    queue.forEach((item, i) => {
      const key = `${item.num}:${lessonQuestionTypes[i]}`;
      if (!lessonSession.attempted.has(key)) remaining.add(key);
    });
    lessonSession.total = lessonSession.attempted.size + remaining.size;
    if (queue.length === 0 || queue[0] !== front || lessonQuestionTypes[0] !== frontType) {
      renderType(); // the question on screen is gone (or nothing is left: the session ends)
    } else {
      els.typeProgress.textContent = typeSessionProgress();
      updateWrapUpButton();
    }
  }

  els.wrapUpBtn.addEventListener("click", wrapUpReview);

  function renderType() {
    typeAnswering = true;
    els.typeCard.classList.remove("answer-wrong", "answer-right");
    lockAnswerInput(els.typeInput, false);
    els.typeInput.value = "";
    els.typeFeedback.hidden = true;
    els.typeSubmitBtn.textContent = "確認";

    if (queue.length === 0) {
      if (mode === "lesson-type") {
        finishLesson();
        return;
      }
      els.questionTypeBadge.hidden = true;
      setTypeInputMode("meaning");
      els.typeKanji.textContent = "完";
      els.typeForm.hidden = true;
      els.typeCongratsMsg.hidden = false;
      els.typeNewDeckBtn.hidden = false;
      els.typeProgress.textContent = `${masteredCount} / ${totalCount} · 完了！`;
      if (mode === "type") saveState();
      return;
    }

    const item = queue[0];
    currentQuestionType =
      mode === "lesson-type" ? lessonQuestionTypes[0] : pickQuestionType(item);
    const config = typeConfig(item, currentQuestionType);

    els.questionTypeBadge.hidden = false;
    setQuestionTone(els.screenType, questionTone(item, currentQuestionType));
    els.questionTypeBadge.textContent = config.label;
    els.questionTypeBadge.className =
      "question-type-badge" + (config.badgeClass ? ` ${config.badgeClass}` : "");
    els.typeInput.placeholder = config.placeholder;
    setTypeInputMode(currentQuestionType, item);

    els.typeForm.hidden = false;
    els.typeCongratsMsg.hidden = true;
    els.typeNewDeckBtn.hidden = true;
    const shown = isWordType(currentQuestionType) ? item.word : item.kanji;
    els.typeKanji.textContent = shown;
    fitFront(els.typeKanji, shown);
    els.typeProgress.textContent =
      mode === "lesson-type"
        ? typeSessionProgress()
        : `${masteredCount} / ${totalCount} · 残り${queue.length}`;
    els.typeInput.focus();
    updateTypeScore(false);
    updateWrapUpButton();
    if (mode === "type") saveState();
  }

  function updateTypeFeedbackResult(correct, raw, fuzzy) {
    els.typeCard.classList.toggle("answer-wrong", !correct);
    els.typeCard.classList.toggle("answer-right", correct);
    els.typeFeedbackResult.textContent = correct
      ? fuzzy
        ? "✓ 正解！（ほぼ一致 — 軽いタイプミス）"
        : "✓ 正解！"
      : ""; // a miss is shown by the red bar and the answer below
    els.typeFeedbackResult.className =
      "type-feedback-result " + (correct ? "feedback-good" : "feedback-bad");
  }

  function renderTypeCustomAnswers(item, type) {
    let list;
    if (item.sections) {
      const deck = customDeckById(item.deckId);
      list = deck ? getCustomDeckAnswers(deck, item.front, item.sections[sectionIndex(type)].label) : [];
    } else {
      list = getCustomAnswers(item.num, answerBucket(type));
    }
    if (list.length) {
      els.typeCustomAnswersList.textContent = list.join(", ");
      els.typeCustomAnswers.hidden = false;
    } else {
      els.typeCustomAnswers.hidden = true;
    }
  }

  function updateAddAnswerButton() {
    const canAdd = !pendingTypeCorrect && Boolean(pendingTypeRawAnswer);
    els.addAnswerBtn.hidden = !canAdd;
    els.addAnswerRow.hidden = !canAdd;
    if (canAdd) {
      els.addAnswerBtnText.textContent = "答えを追加";
    }
  }

  function checkTypeAnswer() {
    if (queue.length === 0) return;
    const item = queue[0];
    const raw = els.typeInput.value;
    let result;
    if (item.sections) {
      const section = item.sections[sectionIndex(currentQuestionType)];
      const deck = customDeckById(item.deckId);
      result = matchSection(item, section, raw, deck ? getCustomDeckAnswers(deck, item.front, section.label) : []);
    } else {
      const meaning = currentQuestionType === "meaning" || currentQuestionType === "wordMeaning" || currentQuestionType === "nounMeaning";
      result = matchAnswer(raw, buildAnswersForType(item, currentQuestionType), meaning);
    }
    const { correct, fuzzy } = result;

    typeAnswering = false;
    pendingTypeCorrect = correct;
    pendingTypeRawAnswer = raw.trim();
    updateTypeScore(true);
    lockAnswerInput(els.typeInput, true);
    els.typeSubmitBtn.textContent = "次へ";

    els.typeFeedback.hidden = false;
    els.typeFeedback.classList.toggle("quick", correct);
    els.typeFeedback.classList.remove("revealed");
    els.typeMnemonic.hidden = true;
    els.typeExamples.hidden = true;
    updateTypeFeedbackResult(correct, pendingTypeRawAnswer, fuzzy);
    els.typeLegacyRows.hidden = Boolean(item.sections);
    els.typeSections.hidden = !item.sections;
    els.typeCardStats.hidden = Boolean(item.sections);
    // After a miss only the part that was asked is shown, to keep it short
    // (F shows the rest).
    typeInfoRevealed = false;
    renderTypeInfo(item, currentQuestionType, correct);
    renderTypeCustomAnswers(item, currentQuestionType);
    updateAddAnswerButton();
    const cardStats = getCardStats(item.num);
    els.typeCardStatsRight.textContent = String(cardStats.right);
    els.typeCardStatsWrong.textContent = String(cardStats.wrong);

    if (correct) {
      typeAutoAdvanceTimer = startAutoAdvance(() => {
        typeAutoAdvanceTimer = null;
        if (!typeAnswering && pendingTypeCorrect) advanceTypeCard();
      });
    } else {
      // The disabled input drops focus; park it on Next so Enter continues.
      els.typeInput.focus();
    }
  }

  function advanceTypeCard() {
    stopAutoAdvance(typeAutoAdvanceTimer);
    typeAutoAdvanceTimer = null;
    const item = queue.shift();
    if (pendingTypeCorrect) {
      masteredCount++;
    }
    if (mode === "lesson-type") {
      const type = lessonQuestionTypes.shift();
      const all = lessonSession.kind === "all";
      if (!pendingTypeCorrect && (lessonSession.kind === "review" || lessonSession.kind === "leech")) {
        noteLessonMiss(lessonSession.missed, item, type);
      }
      if (!pendingTypeCorrect) {
        if (all) {
          lessonSession.mistakes.push({ item, type, given: pendingTypeRawAnswer });
        } else {
          const at = Math.min(queue.length, REQUEUE_GAP);
          queue.splice(at, 0, item);
          lessonQuestionTypes.splice(at, 0, type);
        }
      }
      if (!all || isItemStudied(item)) recordItemResult(item, pendingTypeCorrect, false);
      if (pendingTypeCorrect && (all || lessonSession.kind === "review" || lessonSession.kind === "leech")) addReviewPoint();
      gradeLessonTerm(item, pendingTypeCorrect, type);
      // The summary counts each question once, by its first answer: a question
      // missed and later answered right still counts as incorrect only.
      const questionKey = `${item.num}:${type}`;
      const unitState = lessonTermState.get(`${item.num}:${groupOfType(type)}`);
      if (unitState) unitState.started = true; // for Wrap up
      if (pendingTypeCorrect) lessonSession.completed.add(questionKey);
      if (!lessonSession.attempted.has(questionKey)) {
        lessonSession.attempted.add(questionKey);
        lessonSession.seen++;
        if (!pendingTypeCorrect) lessonSession.wrong++;
        else if (!termMissed(item, type)) lessonSession.right++;
      }
      if (!pendingTypeCorrect) lessonSession.missedTerms.add(lessonTermKey(item, type));
    } else {
      recordItemResult(item, pendingTypeCorrect);
    }
    renderType();
  }

  els.typeForm.addEventListener("submit", (e) => {
    e.preventDefault();
    if (queue.length === 0) return;
    if (typeAnswering) {
      // Enter on an empty field does nothing; it is not an answer.
      if (!els.typeInput.value.trim()) return;
      checkTypeAnswer();
    } else {
      advanceTypeCard();
    }
  });

  els.addAnswerBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    if (queue.length === 0 || typeAnswering || !pendingTypeRawAnswer) return;
    const item = queue[0];
    if (item.sections) {
      const deck = customDeckById(item.deckId);
      if (deck) addCustomDeckAnswer(deck, item.front, item.sections[sectionIndex(currentQuestionType)].label, pendingTypeRawAnswer);
    } else {
      addCustomAnswer(item.num, answerBucket(currentQuestionType), pendingTypeRawAnswer);
    }
    pendingTypeCorrect = true;
    updateTypeScore(true);
    updateTypeFeedbackResult(true, pendingTypeRawAnswer);
    renderTypeCustomAnswers(item, currentQuestionType);
    els.addAnswerBtn.hidden = true;
    els.addAnswerRow.hidden = true;
    scheduleTypeAdvance();
  });

  // A miss ruled correct moves on after the same short pause as a right answer.
  function scheduleTypeAdvance() {
    stopAutoAdvance(typeAutoAdvanceTimer);
    typeAutoAdvanceTimer = startAutoAdvance(() => {
      typeAutoAdvanceTimer = null;
      if (!typeAnswering && pendingTypeCorrect) advanceTypeCard();
    });
  }

  // Rules a missed answer correct without saving it as an accepted answer.
  els.typoBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    if (queue.length === 0 || typeAnswering || pendingTypeCorrect || !pendingTypeRawAnswer) return;
    pendingTypeCorrect = true;
    updateTypeScore(true);
    updateTypeFeedbackResult(true, pendingTypeRawAnswer, true);
    els.addAnswerBtn.hidden = true;
    els.addAnswerRow.hidden = true;
    scheduleTypeAdvance();
  });

  els.typeNewDeckBtn.addEventListener("click", () => {
    reshuffleDeck();
    renderType();
  });

  if (els.modeTypeBtn) els.modeTypeBtn.addEventListener("click", () => {
    if (!allKanji.length) return;
    startTypeMode();
  });

  // ---------- export / import ----------

  function buildLocalProfileSnapshot() {
    return {
      settings,
      customAnswers,
      stats,
      lessons: lessonHistory,
      leeches,
      mnemonics,
      deck: {
        queueNums: queue.map((item) => item.num),
        masteredCount,
        totalCount,
      },
    };
  }

  // Applies a profile snapshot (from an import, or a merge result) to local
  // state. Uses the existing save*() functions so persistence stays in one
  // place.
  function applyProfileSnapshot(profile) {
    if (!profile) return;
    if (profile.settings) {
      settings = { ...settings, ...profile.settings };
      applySettings();
      refreshSettingsUI();
      saveSettings();
    }
    if (profile.customAnswers) {
      customAnswers = normalizeCustomAnswersShape(profile.customAnswers);
      saveCustomAnswers();
    }
    if (profile.stats) {
      stats = profile.stats;
      saveStats();
    }
    if (profile.mnemonics) {
      mnemonics = KanjiFlashSync.mergeMnemonics({}, profile.mnemonics);
      saveMnemonics();
    }
    if (profile.leeches) {
      leeches = KanjiFlashSync.mergeLeeches({}, profile.leeches);
      saveLeeches();
    }
    if (profile.lessons) {
      lessonHistory = normalizeLessonHistory(profile.lessons);
      saveLessonHistory();
    }
    if (profile.deck && Array.isArray(profile.deck.queueNums)) {
      const nums = profile.deck.queueNums.filter((n) => kanjiByNum.has(n));
      if (nums.length) {
        queue = nums.map((n) => kanjiByNum.get(n));
        totalCount = profile.deck.totalCount || allKanji.length;
        masteredCount = profile.deck.masteredCount || 0;
        saveState();
      }
    }
  }

  // Custom decks are keyed by id; on conflict (same deck edited on two
  // devices before syncing) the most recently updated copy wins, matching
  // how a replace/rename should behave rather than trying to merge card lists.
  function mergeCustomDecksLists(a, b) {
    const byId = new Map();
    (a || []).forEach((d) => byId.set(d.id, d));
    (b || []).forEach((d) => {
      const existing = byId.get(d.id);
      if (!existing || (d.updatedAt || "") > (existing.updatedAt || "")) {
        byId.set(d.id, d);
      }
    });
    return Array.from(byId.values());
  }

  function mergeAnswerLists(a, b) {
    const seen = new Set();
    const merged = [];
    [...a, ...b].forEach((answer) => {
      const norm = normalize(answer);
      if (norm && !seen.has(norm)) {
        seen.add(norm);
        merged.push(answer);
      }
    });
    return merged;
  }

  function mergeCustomAnswerEntries(a, b) {
    return {
      wordMeaning: mergeAnswerLists((a && a.wordMeaning) || [], (b && b.wordMeaning) || []),
      meaning: mergeAnswerLists((a && a.meaning) || [], (b && b.meaning) || []),
      onyomi: mergeAnswerLists((a && a.onyomi) || [], (b && b.onyomi) || []),
      kunyomi: mergeAnswerLists((a && a.kunyomi) || [], (b && b.kunyomi) || []),
      nounReading: mergeAnswerLists((a && a.nounReading) || [], (b && b.nounReading) || []),
      nounMeaning: mergeAnswerLists((a && a.nounMeaning) || [], (b && b.nounMeaning) || []),
    };
  }

  function mergeProfiles(local, incoming) {
    const localAnswers = normalizeCustomAnswersShape(local.customAnswers || {});
    const incomingAnswers = normalizeCustomAnswersShape(incoming.customAnswers || {});
    const customAnswersMerged = {};
    new Set([
      ...Object.keys(localAnswers),
      ...Object.keys(incomingAnswers),
    ]).forEach((key) => {
      customAnswersMerged[key] = mergeCustomAnswerEntries(
        localAnswers[key],
        incomingAnswers[key]
      );
    });

    const daily = {};
    new Set([
      ...Object.keys((local.stats && local.stats.daily) || {}),
      ...Object.keys((incoming.stats && incoming.stats.daily) || {}),
    ]).forEach((key) => {
      const a = (local.stats && local.stats.daily && local.stats.daily[key]) || {
        completed: 0,
        right: 0,
        wrong: 0,
      };
      const b = (incoming.stats && incoming.stats.daily && incoming.stats.daily[key]) || {
        completed: 0,
        right: 0,
        wrong: 0,
      };
      daily[key] = {
        completed: a.completed + b.completed,
        right: a.right + b.right,
        wrong: a.wrong + b.wrong,
        reviews: (a.reviews || 0) + (b.reviews || 0),
      };
    });

    const perCard = {};
    new Set([
      ...Object.keys((local.stats && local.stats.perCard) || {}),
      ...Object.keys((incoming.stats && incoming.stats.perCard) || {}),
    ]).forEach((key) => {
      const a = (local.stats && local.stats.perCard && local.stats.perCard[key]) || {
        right: 0,
        wrong: 0,
      };
      const b = (incoming.stats && incoming.stats.perCard && incoming.stats.perCard[key]) || {
        right: 0,
        wrong: 0,
      };
      // right/wrong are lifetime counters, safe to sum; box/due/streak are
      // point-in-time state, so the more recently-graded side wins instead.
      perCard[key] = {
        right: a.right + b.right,
        wrong: a.wrong + b.wrong,
        ...pickNewerSrs(a, b),
      };
    });

    const completed = {};
    new Set([
      ...Object.keys((local.lessons && local.lessons.completed) || {}),
      ...Object.keys((incoming.lessons && incoming.lessons.completed) || {}),
    ]).forEach((key) => {
      const a = (local.lessons && local.lessons.completed && local.lessons.completed[key]) || [];
      const b = (incoming.lessons && incoming.lessons.completed && incoming.lessons.completed[key]) || [];
      completed[key] = Array.from(new Set([...a, ...b]));
    });
    const localEpoch = local.lessons && local.lessons.epoch;
    const incomingEpoch = incoming.lessons && incoming.lessons.epoch;
    const epoch =
      localEpoch && incomingEpoch
        ? localEpoch < incomingEpoch
          ? localEpoch
          : incomingEpoch
        : localEpoch || incomingEpoch;

    // A kanji either side wants to learn stays "learn"; otherwise known wins.
    const placement = {};
    new Set([
      ...Object.keys((local.lessons && local.lessons.placement) || {}),
      ...Object.keys((incoming.lessons && incoming.lessons.placement) || {}),
    ]).forEach((key) => {
      const a = local.lessons && local.lessons.placement && local.lessons.placement[key];
      const b = incoming.lessons && incoming.lessons.placement && incoming.lessons.placement[key];
      placement[key] = a === "learn" || b === "learn" ? "learn" : a || b;
    });

    const todayA = local.lessons && local.lessons.today;
    const todayB = incoming.lessons && incoming.lessons.today;
    let today = todayA || todayB || null;
    if (todayA && todayB) {
      if (todayA.date === todayB.date) {
        today = { date: todayA.date, nums: Array.from(new Set([...todayA.nums, ...todayB.nums])) };
      } else {
        today = todayA.date > todayB.date ? todayA : todayB;
      }
    }

    return {
      customAnswers: customAnswersMerged,
      stats: { daily, perCard },
      lessons: { completed, epoch, placement, today },
      leeches: KanjiFlashSync.mergeLeeches(local.leeches, incoming.leeches),
      mnemonics: KanjiFlashSync.mergeMnemonics(local.mnemonics, incoming.mnemonics),
      settings: incoming.settings || local.settings,
      deck: incoming.deck || local.deck,
    };
  }

  // ---------- device sync ----------

  let syncPairing = null; // room watcher that joins new devices to the group
  let syncSession = null; // running group sync
  let peerLoadPromise = null;
  let syncVerify = null; // resolver for the open "same number on both?" question
  let syncStages = [];

  // The last few connection steps, shown small under the status so a stalled
  // attempt shows where it stopped.
  function setSyncTech(stage) {
    if (stage === null) syncStages = [];
    else syncStages = [...syncStages, stage].slice(-5);
    els.syncTech.textContent = syncStages.join(" → ");
  }

  // Steps of the same-network search, shown for a device already in a group
  // (its main status line shows the sync itself).
  let roomStages = [];

  function setRoomTech(stage) {
    roomStages = [...roomStages, stage].slice(-4);
    els.syncRoomTech.textContent = "近くの検索: " + roomStages.join(" → ");
  }

  function setNearbyStatus(text) {
    els.syncNearbyStatus.textContent = text;
  }

  function resolveSyncVerify(same) {
    els.syncSasBox.hidden = true;
    if (syncVerify) {
      const resolve = syncVerify;
      syncVerify = null;
      resolve(same);
    }
  }

  const VERIFY_QUESTION = "もう一方の画面にも同じ番号が表示されていますか？";

  function askToVerifyNumber(number, info) {
    const hasMine = Boolean(info && info.hasMine);
    const hasTheirs = Boolean(info && info.hasTheirs);
    els.syncSas.textContent = number;
    if (hasMine && hasTheirs) {
      els.syncSasTitle.textContent = "別のグループのデバイスが見つかりました";
      els.syncSasHint.textContent = `${VERIFY_QUESTION}「同じ」を押すと、2つのグループが1つに統合されます。`;
    } else if (hasMine) {
      els.syncSasTitle.textContent = "新しいデバイスが見つかりました";
      els.syncSasHint.textContent = `${VERIFY_QUESTION}「同じ」を押すと、そのデバイスがグループに追加されます。`;
    } else {
      els.syncSasTitle.textContent = "近くのデバイスが見つかりました";
      els.syncSasHint.textContent = hasTheirs
        ? `${VERIFY_QUESTION}「同じ」を押すと、そのデバイスのグループに参加します。`
        : `${VERIFY_QUESTION}「同じ」を押すと、2台でグループを作成します。`;
      setNearbyStatus("近くのデバイスが見つかりました。");
    }
    els.syncSasBox.hidden = false;
    return new Promise((resolve) => {
      syncVerify = resolve;
    });
  }

  // Finds devices on the same network. A device that is not in a group yet
  // joins (or starts) one after both people confirm the same number; a device
  // that is in a group keeps watching quietly so it can add newcomers.
  function startNearby() {
    const group = loadSyncGroup();
    if (syncPairing) {
      syncPairing.cancel();
      syncPairing = null;
    }
    resolveSyncVerify(false);
    roomStages = [];
    els.syncRoomTech.textContent = "";
    if (!group) {
      setSyncTech(null);
      setSyncStatus("");
      setNearbyStatus("近くのデバイスを探しています…");
    }
    ensurePeerLoaded()
      .then(() => {
        if (els.screenSync.hidden || Boolean(loadSyncGroup()) !== Boolean(group)) return;
        syncPairing = KanjiFlashSync.nearbyPairing(
          {
            onStage: group ? setRoomTech : setSyncTech,
            onWaiting: () => {
              resolveSyncVerify(false);
              if (!group) {
                setNearbyStatus("近くのデバイスを探しています…もう一方のデバイスでもこの画面を開いてください。");
              }
            },
            onVerify: askToVerifyNumber,
            onVerifyCancelled: () => resolveSyncVerify(false),
            onRejected: (who) =>
              setSyncStatus(
                group
                  ? "キャンセルしました。"
                  : who === "remote"
                  ? "相手のデバイスがキャンセルしました。もう一度探しています…"
                  : "キャンセルしました。もう一度探しています…"
              ),
            onMemberSeen: addGroupMember,
            onJoined: ({ key, members }) => joinGroup(key, members),
            onError: (err) => {
              if (group) return;
              const type = typeof err === "string" ? err : err && err.type;
              setNearbyStatus(
                type === "no-network-id"
                  ? "ネットワークを特定できませんでした。ネットワークを確認して、もう一度お試しください。"
                  : describeSyncError(err)
              );
            },
          },
          {
            key: group ? group.key : undefined,
            roomSalt: loadJson("kanjiFlashN2.testRoomSalt", ""), // testing only
            deviceId: getDeviceId(),
            getMembers: () => {
              const current = loadSyncGroup();
              return current ? current.members : {};
            },
          }
        );
      })
      .catch(() => {
        if (!group) setNearbyStatus("同期の準備に失敗しました。ネットワークを確認してください。");
      });
  }

  function setSyncStatus(text, tone) {
    els.syncStatus.textContent = text;
    els.syncStatus.className = "sync-status" + (tone ? ` sync-${tone}` : "");
  }

  function ensurePeerLoaded() {
    if (window.Peer) return Promise.resolve();
    if (peerLoadPromise) return peerLoadPromise;
    peerLoadPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = PEERJS_SRC;
      script.integrity = PEERJS_SRI;
      script.crossOrigin = "anonymous";
      script.onload = () => resolve();
      script.onerror = () => {
        peerLoadPromise = null;
        reject(new Error("Failed to load PeerJS"));
      };
      document.head.appendChild(script);
    });
    return peerLoadPromise;
  }

  // The group this device belongs to: a shared secret key and the ids of its
  // devices (including this one), or null if not in a group yet.
  function loadSyncGroup() {
    const group = loadJson(SYNC_GROUP_KEY, null);
    if (!group || typeof group.key !== "string") return null;
    return { key: group.key, members: isPlainObject(group.members) ? group.members : {} };
  }

  function saveSyncGroup(group) {
    saveJson(SYNC_GROUP_KEY, group);
  }

  // Devices only connect to members they know about, so every member must
  // list itself and learn the others. A device is added once it has proved it
  // holds the group key (by answering the keyed challenge).
  function addGroupMember(deviceId) {
    const group = loadSyncGroup();
    if (!group || typeof deviceId !== "string" || !deviceId || group.members[deviceId]) return;
    group.members[deviceId] = new Date().toISOString();
    saveSyncGroup(group);
    refreshSyncUI();
  }

  function ensureSelfInGroup() {
    const group = loadSyncGroup();
    const id = getDeviceId();
    if (group && !group.members[id]) {
      group.members[id] = new Date().toISOString();
      saveSyncGroup(group);
    }
  }

  // Devices paired with the earlier two-device version keep working: its pair
  // key becomes the group key, and the partner (if known) becomes a member.
  function migrateOldPairing() {
    if (loadSyncGroup()) return;
    const old = loadJson(OLD_SYNC_PAIR_KEY, null);
    if (!old || typeof old.key !== "string") return;
    const base = loadJson(OLD_SYNC_BASE_KEY, null);
    const now = new Date().toISOString();
    const members = { [getDeviceId()]: now };
    if (base && typeof base.with === "string") members[base.with] = now;
    saveSyncGroup({ key: old.key, members });
    try {
      localStorage.removeItem(OLD_SYNC_PAIR_KEY);
      localStorage.removeItem(OLD_SYNC_BASE_KEY);
    } catch (err) {
      /* ignore */
    }
  }

  function stopSyncActivity() {
    resolveSyncVerify(false);
    if (syncPairing) {
      syncPairing.cancel();
      syncPairing = null;
    }
    if (syncSession) {
      syncSession.stop();
      syncSession = null;
    }
  }

  function refreshSyncUI() {
    const group = loadSyncGroup();
    els.syncUnpaired.hidden = Boolean(group);
    els.syncPaired.hidden = !group;
    els.syncSasBox.hidden = true;
    if (group) {
      els.syncGroupTitle.textContent = `同期グループ（${Math.max(Object.keys(group.members).length, 1)}台）`;
    }
  }

  function describeSyncError(err) {
    const type = typeof err === "string" ? err : err && err.type;
    if (type === "ice-failed") {
      return "デバイス間の直接接続に失敗しました。VPNや、端末同士の通信を制限するWi-Fi（ゲストWi-Fiなど）が原因かもしれません。";
    }
    if (type === "guest-left" || type === "closed") {
      return "相手のデバイスとの接続が切れました。もう一度お試しください。";
    }
    if (type === "network" || type === "server-error" || type === "socket-error" || type === "socket-closed") {
      return "同期サーバーに接続できません。ネットワークを確認してください。";
    }
    return "接続できませんでした。同じWi-Fiに接続して、もう一度お試しください。";
  }

  // A random id for this browser; it names this device within a group.
  function getDeviceId() {
    let id = loadJson(DEVICE_ID_KEY, null);
    if (typeof id !== "string" || id.length < 16) {
      const bytes = new Uint8Array(16);
      window.crypto.getRandomValues(bytes);
      id = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
      saveJson(DEVICE_ID_KEY, id);
    }
    return id;
  }

  const SRS_FIELD_NAMES = ["box", "due", "dueAt", "lastSeen", "streak"];

  function buildSyncState() {
    const group = loadSyncGroup();
    const srs = {};
    Object.keys(stats.perCard || {}).forEach((key) => {
      const entry = stats.perCard[key];
      const fields = {};
      SRS_FIELD_NAMES.forEach((name) => {
        if (entry[name] !== undefined) fields[name] = entry[name];
      });
      if (Object.keys(fields).length) srs[key] = fields;
    });
    return {
      deviceId: getDeviceId(),
      members: group ? group.members : {},
      counts: syncCounts,
      srs,
      customAnswers,
      lessons: {
        completed: lessonHistory.completed,
        placement: lessonHistory.placement,
        today: lessonHistory.today,
        ...(lessonHistory.epoch ? { epoch: lessonHistory.epoch } : {}),
      },
      customDecks,
      deletedDecks: loadJson(DECK_TOMBSTONES_KEY, {}),
      kanjiRemovals,
      nounRemovals,
      leeches,
      mnemonics,
      ...(Object.keys(deckResets).length ? { deckResets: { ...deckResets } } : {}),
    };
  }

  // Same content regardless of key order, to tell whether a merge changed
  // anything (so changes are only passed on when there is something new).
  function canonicalJson(value) {
    if (Array.isArray(value)) return "[" + value.map(canonicalJson).join(",") + "]";
    if (value && typeof value === "object") {
      return (
        "{" +
        Object.keys(value)
          .sort()
          .filter((key) => value[key] !== undefined)
          .map((key) => JSON.stringify(key) + ":" + canonicalJson(value[key]))
          .join(",") +
        "}"
      );
    }
    return JSON.stringify(value);
  }

  // Shows the summed counters, with each kanji's review schedule alongside.
  function applyCountsToStats(srs) {
    const total = KanjiFlashSync.totalCounts(syncCounts);
    const perCard = {};
    new Set([...Object.keys(total.perCard), ...Object.keys(srs || {})]).forEach((key) => {
      perCard[key] = {
        right: (total.perCard[key] && total.perCard[key].right) || 0,
        wrong: (total.perCard[key] && total.perCard[key].wrong) || 0,
        ...((srs && srs[key]) || {}),
      };
    });
    stats = { daily: total.daily, perCard };
    saveStats();
  }

  // Merges another device's state into this one. Returns true if anything here
  // changed (the sync layer then passes the news on to other devices).
  function applySyncState(remote) {
    if (!remote || typeof remote !== "object" || JSON.stringify(remote).includes('"__proto__"')) {
      throw new Error("Invalid sync data");
    }
    const before = buildSyncState();
    const merged = KanjiFlashSync.mergeState(before, remote);
    if (canonicalJson(before) === canonicalJson(merged)) return false;

    syncCounts = { epoch: merged.counts.epoch, devices: merged.counts.devices };
    ownCounts(); // recreated if a reset elsewhere dropped it
    saveSyncCounts();
    applyCountsToStats(merged.srs);
    customAnswers = normalizeCustomAnswersShape(merged.customAnswers);
    saveCustomAnswers();
    lessonHistory = normalizeLessonHistory({ ...merged.lessons });
    saveLessonHistory();
    customDecks = merged.customDecks;
    saveCustomDecks();
    repairLostHeaders();
    saveJson(DECK_TOMBSTONES_KEY, merged.deletedDecks);
    kanjiRemovals = merged.kanjiRemovals || {};
    saveKanjiRemovals();
    nounRemovals = merged.nounRemovals || {};
    saveNounRemovals();
    applyNounRemovals();
    deckResets = merged.deckResets || {};
    saveJson(DECK_RESETS_KEY, deckResets);
    leeches = merged.leeches || {};
    saveLeeches();
    mnemonics = merged.mnemonics || {};
    saveMnemonics();
    convertHardKanjiTerms();
    const group = loadSyncGroup();
    if (group) {
      group.members = merged.members;
      saveSyncGroup(group);
      refreshSyncUI();
    }
    return true;
  }

  function startSyncSession() {
    const group = loadSyncGroup();
    if (!group) return;
    if (syncSession) {
      syncSession.stop();
      syncSession = null;
    }
    setSyncTech(null);
    setSyncStatus("準備中…");
    ensurePeerLoaded()
      .then(() =>
        KanjiFlashSync.startGroupSync({
          key: group.key,
          deviceId: getDeviceId(),
          getMembers: () => {
            const current = loadSyncGroup();
            return current ? current.members : group.members;
          },
          getState: buildSyncState,
          onRemoteState: applySyncState,
          onMember: addGroupMember,
          onStage: setSyncTech,
          onStatus: ({ connected }) =>
            setSyncStatus(
              connected
                ? `${connected}台のデバイスと接続中…`
                : "同じグループの他のデバイスを待っています…（待機中）"
            ),
          onSynced: ({ connected }) => setSyncStatus(`同期が完了しました。（接続中: ${connected}台）`, "ok"),
          onError: (err) => setSyncStatus(describeSyncError(err), "bad"),
        })
      )
      .then((session) => {
        if (els.screenSync.hidden) session.stop();
        else syncSession = session;
      })
      .catch(() => setSyncStatus("同期の準備に失敗しました。ネットワークを確認してください。", "bad"));
  }

  // Called when this device has been added to a group (or two groups merged).
  function joinGroup(key, members) {
    const current = loadSyncGroup();
    const merged = { ...(current ? current.members : {}), ...members };
    const id = getDeviceId();
    if (!merged[id]) merged[id] = new Date().toISOString();
    saveSyncGroup({ key, members: merged });
    refreshSyncUI();
    setSyncStatus("グループに参加しました。", "ok");
    startSyncSession();
    startNearby(); // keep watching for new devices, now with the group's key
  }

  els.openSyncBtn.addEventListener("click", () => {
    showScreen("sync");
    refreshSyncUI();
    setSyncStatus("");
    if (loadSyncGroup()) startSyncSession();
    startNearby(); // in a group: admits newcomers; otherwise finds a device to join
  });

  els.syncSasYesBtn.addEventListener("click", () => resolveSyncVerify(true));
  els.syncSasNoBtn.addEventListener("click", () => resolveSyncVerify(false));

  els.syncNowBtn.addEventListener("click", () => {
    if (syncSession) syncSession.syncNow();
    else startSyncSession();
  });

  // ---------- export / import ----------

  function buildExportData() {
    return {
      app: EXPORT_APP_ID,
      version: EXPORT_VERSION,
      exportedAt: new Date().toISOString(),
      profile: buildLocalProfileSnapshot(),
      customDecks,
    };
  }

  function setDataStatus(message) {
    els.dataStatus.textContent = message;
  }

  function exportData() {
    const blob = new Blob([JSON.stringify(buildExportData())], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `kanji-flash-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setDataStatus("Backup file downloaded.");
  }

  function isPlainObject(value) {
    return typeof value === "object" && value !== null && !Array.isArray(value);
  }

  // Returns { profile, decks } or null if the file isn't a Kanji Flash backup.
  function parseImportText(text) {
    // Keys like __proto__ have no business in a backup and would be unsafe
    // as object keys in the merge below.
    if (text.includes('"__proto__"')) return null;
    let data;
    try {
      data = JSON.parse(text);
    } catch (err) {
      return null;
    }
    if (!isPlainObject(data) || data.app !== EXPORT_APP_ID) return null;
    if (data.version !== EXPORT_VERSION || !isPlainObject(data.profile)) return null;
    const decks = (Array.isArray(data.customDecks) ? data.customDecks : []).filter(
      (d) =>
        isPlainObject(d) &&
        typeof d.id === "string" &&
        typeof d.name === "string" &&
        Array.isArray(d.cards)
    );
    return { profile: data.profile, decks };
  }

  function finishImport(profile, decks) {
    applyProfileSnapshot(profile);
    reconcileOwnWithStats();
    customDecks = decks;
    saveCustomDecks();
    pendingImport = null;
    setDataStatus("Backup imported.");
    showScreen("home");
  }

  els.exportDataBtn.addEventListener("click", exportData);
  els.importDataBtn.addEventListener("click", () => els.importFileInput.click());

  els.importFileInput.addEventListener("change", () => {
    const file = els.importFileInput.files && els.importFileInput.files[0];
    els.importFileInput.value = "";
    if (!file) return;
    file
      .text()
      .then((text) => {
        const parsed = parseImportText(text);
        if (!parsed) {
          setDataStatus("This file is not a valid Kanji Flash backup.");
          return;
        }
        pendingImport = parsed;
        showScreen("importChoice");
      })
      .catch(() => setDataStatus("Could not read the file."));
  });

  els.importMergeBtn.addEventListener("click", () => {
    if (!pendingImport) return;
    const local = buildLocalProfileSnapshot();
    finishImport(
      mergeProfiles(local, pendingImport.profile),
      mergeCustomDecksLists(customDecks, pendingImport.decks)
    );
  });

  els.importReplaceBtn.addEventListener("click", () => {
    if (!pendingImport) return;
    finishImport(pendingImport.profile, pendingImport.decks);
  });

  els.importCancelBtn.addEventListener("click", () => {
    pendingImport = null;
    showScreen("settings");
  });

  // The title plate keeps one line: its font shrinks until it fits between
  // the corner button and the matching empty space on the other side.
  function fitBrand() {
    const brand = document.querySelector("#screen-home .brand");
    if (!brand || els.screenHome.hidden) return;
    brand.style.fontSize = "";
    const bar = brand.parentElement;
    const sideWidth = Math.max(0, ...Array.from(bar.querySelectorAll(".icon-btn")).map((el) => el.offsetWidth));
    const available = bar.clientWidth - 2 * sideWidth - 16;
    const needed = brand.getBoundingClientRect().width;
    if (available > 0 && needed > available) {
      const current = parseFloat(getComputedStyle(brand).fontSize);
      brand.style.fontSize = `${Math.floor((current * available) / needed)}px`;
    }
  }
  window.addEventListener("resize", fitBrand);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitBrand);

  // ---------- boot ----------

  stats = loadStats();
  initSyncCounts();
  settings = loadSettings() || settings;
  lessonHistory = loadLessonHistory();
  customAnswers = normalizeCustomAnswersShape(loadCustomAnswers());
  saveCustomAnswers();
  customDecks = loadCustomDecks();
  repairLostHeaders();
  migrateTodaysMisses();
  alignDueTimesTo6am();
  kanjiRemovals = loadJson(KANJI_REMOVALS_KEY, {}) || {};
  nounRemovals = loadJson(NOUN_REMOVALS_KEY, {}) || {};
  deckResets = loadJson(DECK_RESETS_KEY, {}) || {};
  leeches = loadJson(LEECHES_KEY, {}) || {};
  mnemonics = loadJson(MNEMONICS_KEY, {}) || {};
  applySettings();
  dailyMinutes = settings.defaultDailyMinutes;

  Promise.all(["data/grammar.json", "data/grammar-answers.json"].map((url) => fetch(url).then((res) => res.json())))
    .then(([data, answers]) => {
      GRAMMAR_DECKS.forEach(([id, , level]) => grammarAnswerData.set(id, answers[level] || {}));
      addGrammarDecks(data);
      updateHomeInfo();
    })
    .catch(() => {
      /* the grammar decks need the file */
    });

  fetch("data/word-commonness.json")
    .then((res) => res.json())
    .then((data) => {
      wordCommonness = data;
    })
    .catch(() => {
      /* without it terms are ordered by their labels */
    });

  fetch("data/word-forms.json")
    .then((res) => res.json())
    .then((data) => {
      wordForms = data;
    })
    .catch(() => {
      /* the labels are left off without it */
    });

  fetch("data/jlpt-kanji.json")
    .then((res) => res.json())
    .then((data) => {
      knownKanji = new Set(data.kanji);
      convertHardKanjiTerms();
    })
    .catch(() => {
      /* without the list the decks are left as they are */
    });

  Promise.all(["data/n2-kanji.json", "data/n1-kanji.json"].map((url) => fetch(url).then((res) => res.json())))
    .then(([n2, n1]) => {
      n2Kanji = n2;
      n1Kanji = n1;
      applyNounRemovals();
      migrateWordSchedules();
      allKanji = visibleKanji();
      kanjiByNum = new Map(allKanji.map((item) => [item.num, item]));
      applyDeckState();

      showScreen("home");
    })
    .catch((err) => {
      console.error("Failed to load kanji data", err);
    });
})();

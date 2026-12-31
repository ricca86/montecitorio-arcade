import assert from "node:assert/strict";
import test from "node:test";

import {
  TRAINING_DUMMY_MODES,
  createTrainingState,
  recordTrainingInput,
  formatInputHistory,
  formatHitTelemetry,
  stepTrainingDummy
} from "../training.js";

import {
  TournamentManager,
  VersusManager,
  DIFFICULTY_PRESETS,
  difficultyForStage,
  difficultyForPreset,
  QuickMatchManager,
  SURVIVAL_HEAL_AMOUNT,
  SurvivalManager
} from "../tournament.js";

import {
  DEFAULT_WIN_QUOTES,
  RIVAL_WIN_QUOTES,
  getWinQuote,
  PRE_FIGHT_BANTER,
  getPreFightBanter,
  EXTENDED_RIVAL_QUOTES,
  getDirectedWinQuote,
  WIN_QUOTE_EN,
  getWinQuoteTranslation
} from "../win-quotes.js";

import { SUPPORTED_LANGS, TRANSLATIONS, t } from "../i18n.js";

import {
  KEYBIND_PRESETS,
  DEFAULT_1P_KEYBINDS,
  resolvePreset,
  buildActionMapFromKeybinds,
  formatKeyLabel
} from "../keybinds.js";

import { keyboardActions } from "../input.js";

// --- 1. training.js ---

test("training state, input recording, capping, and badge formatting", () => {
  assert.deepEqual(TRAINING_DUMMY_MODES, ["stand", "guard", "crouch", "attack", "parry"]);

  const state = createTrainingState();
  assert.deepEqual(state, {
    dummyMode: "stand",
    inputHistory: [],
    lastTelemetry: "",
    idleTimer: 0,
    attackTimer: 1.2,
    maxHistory: 10
  });

  const actions = [
    ["left", "←"],
    ["right", "→"],
    ["up", "↑"],
    ["down", "↓"],
    ["punchL", "LP"],
    ["punchR", "RP"],
    ["kickL", "LK"],
    ["kickR", "RK"],
    ["launcher", "LAUNCH"],
    ["special", "SP"],
    ["parry", "PARRY"],
    ["grab", "GRAB"]
  ];

  for (const [action] of actions) {
    recordTrainingInput(state, action);
  }
  assert.equal(state.inputHistory.length, 10, "inputHistory is capped to maxHistory");
  assert.deepEqual(formatInputHistory(state), [
    "↑", "↓", "LP", "RP", "LK", "RK", "LAUNCH", "SP", "PARRY", "GRAB"
  ]);

  recordTrainingInput(state, "special", "ULTRA");
  assert.equal(formatInputHistory(state).at(-1), "ULTRA");
});

test("formatHitTelemetry produces crisp frame/outcome strings", () => {
  assert.equal(
    formatHitTelemetry({ height: "high", outcome: "hit", damage: 14, counter: true }),
    "HIGH · COUNTER · 14 DMG"
  );
  assert.equal(
    formatHitTelemetry({ height: "low", outcome: "block", damage: 2 }),
    "LOW · BLOCKED · 2 DMG"
  );
  assert.equal(
    formatHitTelemetry({ height: "high", outcome: "duck" }),
    "HIGH · DUCKED"
  );
  assert.equal(
    formatHitTelemetry({ height: "mid", outcome: "parry" }),
    "MID · PARRIED"
  );
  assert.equal(
    formatHitTelemetry({ attack: { low: true }, outcome: "hit", damage: 9.6 }),
    "LOW · 10 DMG"
  );
});

test("stepTrainingDummy drives stand, guard, crouch, parry, attack, and auto-refill", () => {
  const state = createTrainingState();
  const dummy = { health: 60, maxHealth: 100, stun: 0, airborne: false, attack: null, blocking: false, guardMode: null, blockTimer: 0, parryTimer: 0 };
  const player = { health: 70, maxHealth: 100, superMeter: 20, stun: 0, attack: null };

  // stand
  state.dummyMode = "stand";
  dummy.blocking = true;
  dummy.guardMode = "standing";
  stepTrainingDummy(state, dummy, player, 0.2);
  assert.equal(dummy.blocking, false);
  assert.equal(dummy.guardMode, null);

  // guard
  state.dummyMode = "guard";
  stepTrainingDummy(state, dummy, player, 0.2);
  assert.equal(dummy.blocking, true);
  assert.equal(dummy.guardMode, "standing");
  assert.equal(dummy.blockTimer, 0.2);

  // crouch
  state.dummyMode = "crouch";
  stepTrainingDummy(state, dummy, player, 0.2);
  assert.equal(dummy.blocking, true);
  assert.equal(dummy.guardMode, "low");
  assert.equal(dummy.blockTimer, 0.2);

  // parry refreshes parryTimer = 0.15 every 1.2s
  state.dummyMode = "parry";
  stepTrainingDummy(state, dummy, player, 0.1);
  assert.equal(dummy.blocking, false);
  assert.equal(dummy.guardMode, null);
  assert.equal(dummy.parryTimer, 0.15);
  dummy.parryTimer = 0;
  stepTrainingDummy(state, dummy, player, 0.6);
  assert.equal(dummy.parryTimer, 0);
  stepTrainingDummy(state, dummy, player, 0.6);
  assert.equal(dummy.parryTimer, 0.15);

  // attack cycles ["u", "j", "i"] and resets attackTimer to 1.35
  state.dummyMode = "attack";
  state.attackTimer = 0.5;
  const attacks = [];
  const onAttack = (_dummy, step) => attacks.push(step);
  stepTrainingDummy(state, dummy, player, 0.5, { onAttack });
  assert.deepEqual(attacks, ["u"]);
  assert.equal(state.attackTimer, 1.35);
  stepTrainingDummy(state, dummy, player, 1.35, { onAttack });
  stepTrainingDummy(state, dummy, player, 1.35, { onAttack });
  stepTrainingDummy(state, dummy, player, 1.35, { onAttack });
  assert.deepEqual(attacks, ["u", "j", "i", "u"]);

  // Auto-refill resets idleTimer on activity and refills after 1.5s idle
  state.dummyMode = "stand";
  player.attack = { limb: "leftPunch" };
  stepTrainingDummy(state, dummy, player, 0.5);
  assert.equal(state.idleTimer, 0);

  player.attack = null;
  dummy.health = 40;
  player.health = 55;
  player.superMeter = 10;
  stepTrainingDummy(state, dummy, player, 1.0);
  assert.equal(dummy.health, 40, "does not refill before 1.5s");
  stepTrainingDummy(state, dummy, player, 0.5);
  assert.equal(dummy.health, 100);
  assert.equal(player.health, 100);
  assert.equal(player.superMeter, 100);
});

// --- 2. tournament.js ---

test("TournamentManager optional shuffle keeps stage 6 rival and stage 7 boss intact", () => {
  const unshuffled = new TournamentManager("renzi");
  // Deterministic RNG that reverses order during Fisher-Yates
  const shuffled = new TournamentManager("renzi", { shuffle: true, rng: () => 0 });

  assert.equal(shuffled.ladder.length, 8);
  assert.equal(shuffled.ladder[6], unshuffled.ladder[6], "stage 6 rival preserved");
  assert.equal(shuffled.ladder[7], unshuffled.ladder[7], "stage 7 boss preserved");
  assert.deepEqual([...shuffled.ladder.slice(0, 6)].sort(), [...unshuffled.ladder.slice(0, 6)].sort());
  assert.notDeepEqual(shuffled.ladder.slice(0, 6), unshuffled.ladder.slice(0, 6));
});

test("VersusManager supports configurable Best-of-5 roundsToWin", () => {
  const bo5 = new VersusManager("meloni", "schlein", { roundsToWin: 3 });
  assert.equal(bo5.roundLabel, "ROUND 1");
  assert.equal(bo5.recordRound("player"), "round");
  assert.equal(bo5.recordRound("cpu"), "round");
  assert.equal(bo5.roundLabel, "ROUND 3");
  assert.equal(bo5.recordRound("player"), "round");
  assert.equal(bo5.roundLabel, "ROUND 4");
  assert.equal(bo5.recordRound("cpu"), "round");
  assert.equal(bo5.roundLabel, "FINAL ROUND");
  assert.equal(bo5.recordRound("cpu"), "versus-p2");
});

test("DIFFICULTY_PRESETS and difficultyForPreset resolve all presets", () => {
  assert.deepEqual(Object.keys(DIFFICULTY_PRESETS), ["easy", "normal", "hard", "chigi"]);
  assert.equal(DIFFICULTY_PRESETS.chigi.label, "PALAZZO CHIGI");
  assert.equal(DIFFICULTY_PRESETS.chigi.stage, 7);

  const chigi = difficultyForPreset("chigi");
  assert.deepEqual(chigi, { ...difficultyForStage(7), presetId: "chigi", label: "PALAZZO CHIGI" });

  const fallback = difficultyForPreset("unknown-preset");
  assert.equal(fallback.presetId, "normal");
  assert.equal(fallback.stage, 3);
});

test("QuickMatchManager handles rounds, scoring, win/loss outcomes, and retry", () => {
  const qm = new QuickMatchManager("salvini", "conte", { difficulty: "hard", roundsToWin: 2 });
  assert.equal(qm.roundLabel, "ROUND 1");
  assert.equal(qm.recordRound("player", 80), "round");
  assert.equal(qm.totalScore, 1800);
  assert.equal(qm.recordRound("cpu"), "round");
  assert.equal(qm.roundLabel, "FINAL ROUND");
  assert.equal(qm.recordRound("player", 50), "quick-win");
  assert.equal(qm.totalScore, 3300);

  qm.retry();
  assert.equal(qm.totalScore, 0);
  assert.deepEqual(qm.roundWins, { player: 0, cpu: 0 });
  assert.equal(qm.recordRound("cpu"), "round");
  assert.equal(qm.recordRound("cpu"), "quick-loss");
});

test("SurvivalManager cycles rivals infinitely, heals +25 capped at 100, and scales difficulty every 2 wins", () => {
  assert.equal(SURVIVAL_HEAL_AMOUNT, 25);
  const survival = new SurvivalManager("meloni", { difficulty: "easy" });
  assert.equal(survival.roundLabel, "BOUT 1");
  assert.equal(survival.getDifficulty().stage, 0);
  assert.equal(survival.currentHealth, 100);

  const seenOpponents = [];
  for (let i = 0; i < 9; i += 1) {
    seenOpponents.push(survival.opponentId);
    assert.notEqual(survival.opponentId, "meloni");
    const outcome = survival.recordRound("player", i === 0 ? 50 : 90);
    assert.equal(outcome, "survival-next");
    if (i === 0) assert.equal(survival.currentHealth, 75);
    if (i === 1) assert.equal(survival.currentHealth, 100, "healing caps at 100");
  }
  assert.equal(survival.wins, 9);
  assert.equal(survival.roundLabel, "BOUT 10");
  assert.equal(seenOpponents[0], seenOpponents[7], "cycles after facing all 7 rivals");
  assert.equal(survival.getDifficulty().stage, 4, "stage scales up every 2 wins (0 + floor(9/2) = 4)");

  // Advance until stage caps at 7
  for (let i = 0; i < 10; i += 1) survival.recordRound("player", 80);
  assert.equal(survival.getDifficulty().stage, 7);

  assert.equal(survival.recordRound("cpu"), "survival-over");
  survival.retry();
  assert.equal(survival.wins, 0);
  assert.equal(survival.currentHealth, 100);
  assert.equal(survival.totalScore, 0);
  assert.equal(survival.currentStage, 0);
  assert.equal(survival.roundLabel, "BOUT 1");
});

// --- 3. win-quotes.js ---

test("PRE_FIGHT_BANTER, EXTENDED_RIVAL_QUOTES, and WIN_QUOTE_EN cover all matchups and quotes", () => {
  assert.ok(Object.keys(PRE_FIGHT_BANTER).length >= 8);
  const iconicPairs = [
    ["renzi", "calenda"],
    ["meloni", "schlein"],
    ["salvini", "conte"],
    ["tajani", "meloni"],
    ["meloni", "salvini"],
    ["conte", "renzi"],
    ["bonelli", "salvini"],
    ["schlein", "conte"]
  ];
  for (const [a, b] of iconicPairs) {
    const ab = getPreFightBanter(a, b);
    const ba = getPreFightBanter({ id: b }, { id: a });
    assert.ok(ab.length > 0);
    assert.equal(ab, ba, `Pre-fight banter is symmetric for ${a} vs ${b}`);
  }
  assert.ok(getPreFightBanter("bonelli", "tajani").length > 0, "generic fallback banter");

  // Directed rival quotes are winner->loser specific
  assert.notEqual(getDirectedWinQuote("meloni", "schlein"), getDirectedWinQuote("schlein", "meloni"));
  assert.equal(getDirectedWinQuote("meloni", "schlein"), EXTENDED_RIVAL_QUOTES["meloni->schlein"]);
  assert.equal(getDirectedWinQuote("tajani", "meloni"), getWinQuote("tajani", "meloni"), "falls back to symmetric rival quote");
  assert.equal(getDirectedWinQuote("bonelli", "calenda"), DEFAULT_WIN_QUOTES.bonelli, "falls back to default quote");

  // Every single quote in DEFAULT_WIN_QUOTES, RIVAL_WIN_QUOTES, and EXTENDED_RIVAL_QUOTES has an English translation
  const allQuotes = [
    ...Object.values(DEFAULT_WIN_QUOTES),
    ...Object.values(RIVAL_WIN_QUOTES),
    ...Object.values(EXTENDED_RIVAL_QUOTES)
  ];
  for (const quote of allQuotes) {
    const translation = getWinQuoteTranslation(quote);
    assert.ok(translation && translation.length > 0, `Missing WIN_QUOTE_EN translation for: ${quote}`);
    assert.equal(WIN_QUOTE_EN[quote], translation);
  }
  assert.equal(getWinQuoteTranslation("UNKNOWN QUOTE"), "");
});

// --- 4. i18n.js ---

test("i18n provides complete EN/IT dictionaries and fallback resolution", () => {
  assert.deepEqual(SUPPORTED_LANGS, ["en", "it"]);
  const requiredKeys = [
    "eyebrow", "selectHeading", "modeArcade", "modeVersus", "modeQuick", "modeSurvival", "modeTraining",
    "chamberTime", "difficultyLabel", "startArcade", "startVersus", "startQuick", "startSurvival", "startTraining",
    "pauseTitle", "resume", "restart", "returnSelect", "keybindsTitle", "hintStrip", "randomFighter",
    "sessionScore", "trainingReset", "trainingDummy", "crtOn", "crtOff", "shakeOn", "shakeOff",
    "sfxOn", "sfxOff", "musicOn", "musicOff", "touchOn", "touchOff"
  ];

  for (const key of requiredKeys) {
    assert.ok(typeof TRANSLATIONS.en[key] === "string" && TRANSLATIONS.en[key].length > 0, `en.${key}`);
    assert.ok(typeof TRANSLATIONS.it[key] === "string" && TRANSLATIONS.it[key].length > 0, `it.${key}`);
    assert.equal(t("en", key), TRANSLATIONS.en[key]);
    assert.equal(t("it", key), TRANSLATIONS.it[key]);
  }

  assert.equal(t("fr", "modeArcade"), TRANSLATIONS.en.modeArcade, "unknown language falls back to en");
  assert.equal(t("it", "missingKey", "FALLBACK"), "FALLBACK");
  assert.equal(t("en", "missingKey"), "");
});

// --- 5. keybinds.js ---

test("keybinds presets, action map builder, arrow fallbacks, and key labels", () => {
  assert.deepEqual(Object.keys(KEYBIND_PRESETS), ["default", "arrows", "compact"]);
  assert.deepEqual(DEFAULT_1P_KEYBINDS, KEYBIND_PRESETS.default.binds);

  const cloned = resolvePreset("default");
  assert.deepEqual(cloned, DEFAULT_1P_KEYBINDS);
  cloned.punchL = "q";
  assert.equal(DEFAULT_1P_KEYBINDS.punchL, "u", "resolvePreset returns a clone");
  assert.deepEqual(resolvePreset("nonexistent"), DEFAULT_1P_KEYBINDS);

  // Default action map matches legacy keyboardActions 100%
  const defaultMap = buildActionMapFromKeybinds(resolvePreset("default"));
  assert.deepEqual(defaultMap, keyboardActions);

  // Arrows preset maps arrows to movement and a/s to special/grab cleanly
  const arrowsMap = buildActionMapFromKeybinds(resolvePreset("arrows"));
  assert.equal(arrowsMap.arrowleft, "left");
  assert.equal(arrowsMap.z, "punchL");
  assert.equal(arrowsMap.a, "special");
  assert.equal(arrowsMap.s, "grab");
  assert.equal(arrowsMap.escape, "pause");
  assert.equal(arrowsMap.p, "pause");

  // Compact preset
  const compactMap = buildActionMapFromKeybinds(resolvePreset("compact"));
  assert.equal(compactMap.j, "punchL");
  assert.equal(compactMap.k, "punchR");
  assert.equal(compactMap.n, "kickL");
  assert.equal(compactMap.m, "kickR");
  assert.equal(compactMap.escape, "pause");

  // Key labels
  assert.equal(formatKeyLabel("arrowleft"), "←");
  assert.equal(formatKeyLabel("arrowright"), "→");
  assert.equal(formatKeyLabel("arrowup"), "↑");
  assert.equal(formatKeyLabel("arrowdown"), "↓");
  assert.equal(formatKeyLabel("shift"), "SHIFT");
  assert.equal(formatKeyLabel("escape"), "ESC");
  assert.equal(formatKeyLabel("u"), "U");
});

import * as THREE from "./vendor/three/three.module.min.js";
import { fighters } from "./fighters.js";
import { sound } from "./sound-engine.js";
import {
  getWinQuote,
  getDirectedWinQuote,
  getPreFightBanter,
  getWinQuoteTranslation,
  startQuoteTypewriter
} from "./win-quotes.js";
import {
  TournamentManager,
  VersusManager,
  QuickMatchManager,
  SurvivalManager,
  DIFFICULTY_PRESETS,
  difficultyForPreset,
  difficultyForStage,
  formatTournamentTime,
  SURVIVAL_HEAL_AMOUNT
} from "./tournament.js";
import {
  TRAINING_DUMMY_MODES,
  createTrainingState,
  recordTrainingInput,
  formatInputHistory,
  formatHitTelemetry,
  stepTrainingDummy
} from "./training.js";
import { SUPPORTED_LANGS, TRANSLATIONS, t } from "./i18n.js";
import {
  KEYBIND_PRESETS,
  DEFAULT_1P_KEYBINDS,
  resolvePreset,
  buildActionMapFromKeybinds,
  formatKeyLabel
} from "./keybinds.js";
import { createComboInput, bufferInput, advanceInputClock, resolveComboInput, endComboAttack, clearComboInput } from "./combo.js";
import { attackHeight, defenseOutcome, isCounterHit } from "./defense.js";
import { InputManager, keyboardActions, gamepadActions } from "./input.js";
import {
  buildFighterModel,
  updateGroundedRig,
  applyKickAnimation,
  isKickHitboxActive,
  setSpecialReadyGlow,
  setFighterExpression,
  setFighterHandPose,
  drawFighterPortrait,
  createFaceTexture,
  computeAirborneModelOffset,
  preloadCharacterAssets,
  onCharacterAssetsUpdated
} from "./fighter-model.js";
import { createArena } from "./arena.js";
import { createAtmosphereRig, createDynamicCamera } from "./atmosphere.js";
import {
  triggerHitFlash,
  updateHitFlash,
  spawnSwooshTrail,
  updateSwooshTrails,
  clearSwooshTrails,
  spawnFloorDust,
  updateFloorDust,
  clearFloorDust,
  createSuperFreezeController,
  createSpecialProjectileVisual,
  spawnGuardCancelBurst
} from "./vfx-extras.js";
import {
  SUPER_METER_START,
  SUPER_METER_COST,
  GUARD_CANCEL_COST,
  ROUND_METER_CARRYOVER,
  SPECIAL_FRAME_DATA,
  METER_GAIN,
  addSuperMeter,
  applyCombatMeter,
  canUseSpecial,
  canAICastSpecial,
  spendSuperMeter,
  carryOverSuperMeter,
  canGuardCancel,
  spendGuardCancel,
  interruptSpecialStartup,
  computeSpecialDamage
} from "./super-meter.js";
import {
  THROW_CONFIG,
  JUGGLE_DAMAGE_SCALING,
  COMMAND_NORMALS,
  getCommandNormal,
  createThrowAttack,
  scaleJuggleDamage,
  getSpecialEnhancements
} from "./combat-extras.js";

const mount = document.querySelector("#game-canvas");
const rosterNode = document.querySelector("#roster");
const selectScreen = document.querySelector("#select-screen");
const resultScreen = document.querySelector("#result-screen");
const ladderScreen = document.querySelector("#ladder-screen");
const versusScreen = document.querySelector("#versus-screen");
const continueScreen = document.querySelector("#continue-screen");
const modeArcadeButton = document.querySelector("#mode-arcade");
const modeVersusButton = document.querySelector("#mode-versus");
const modeQuickButton = document.querySelector("#mode-quick");
const modeSurvivalButton = document.querySelector("#mode-survival");
const modeTrainingButton = document.querySelector("#mode-training");
const versusChangeButton = document.querySelector("#versus-change-button");
const versusMenuButton = document.querySelector("#versus-menu-button");
const pauseScreen = document.querySelector("#pause-screen");
const pauseButton = document.querySelector("#pause-button");
const stageElement = document.querySelector(".stage");
const calloutLayer = document.querySelector("#callout-layer");
const announcer = document.querySelector("#announcer");
const toast = document.querySelector("#signature-toast");
const controllerToast = document.querySelector("#controller-toast");
const startButton = document.querySelector("#start-button");
const langToggle = document.querySelector("#lang-toggle");
const shakeToggle = document.querySelector("#shake-toggle");
const crtToggle = document.querySelector("#crt-toggle");
const superFreezeBanner = document.querySelector("#super-freeze-banner");
const sfxToggle = document.querySelector("#sfx-toggle");
const musicToggle = document.querySelector("#music-toggle");
const touchToggle = document.querySelector("#touch-toggle");
const touchControls = document.querySelector("#touch-controls");
const rotatePrompt = document.querySelector("#rotate-prompt");
const difficultySelect = document.querySelector("#difficulty-select");
const arcadeOptionsRow = document.querySelector("#arcade-options-row");
const shuffleLadderToggle = document.querySelector("#shuffle-ladder-toggle");
const versusRulesRow = document.querySelector("#versus-rules-row");
const versusSessionScoreNode = document.querySelector("#versus-session-score");
const randomFighterButton = document.querySelector("#random-fighter-button");
const trainingHud = document.querySelector("#training-hud");
const trainingInputTape = document.querySelector("#training-input-tape");
const trainingTelemetry = document.querySelector("#training-telemetry");
const trainingDummyBtn = document.querySelector("#training-dummy-btn");
const trainingResetBtn = document.querySelector("#training-reset-btn");
const hintStrip = document.querySelector("#hint-strip");
const hintStripText = document.querySelector("#hint-strip-text");
const hintStripDismiss = document.querySelector("#hint-strip-dismiss");
const pauseKeybindsRow = document.querySelector("#pause-keybinds-row");
const playerHealthNode = document.querySelector("#player-health");
const opponentHealthNode = document.querySelector("#opponent-health");
const playerHudFrame = document.querySelector("#player-hud-frame");
const playerHudPortrait = document.querySelector("#player-hud-portrait");
const opponentHudFrame = document.querySelector("#opponent-hud-frame");
const opponentHudPortrait = document.querySelector("#opponent-hud-portrait");
const rosterPortraitCanvases = new Map();
const playerTrailNode = document.querySelector("#player-trail");
const opponentTrailNode = document.querySelector("#opponent-trail");
const playerSuperTrack = document.querySelector("#player-super-track");
const playerSuperFill = document.querySelector("#player-super-fill");
const playerSuperPercent = document.querySelector("#player-super-percent");
const playerSuperBadge = document.querySelector("#player-super-badge");
const opponentSuperTrack = document.querySelector("#opponent-super-track");
const opponentSuperFill = document.querySelector("#opponent-super-fill");
const opponentSuperPercent = document.querySelector("#opponent-super-percent");
const opponentSuperBadge = document.querySelector("#opponent-super-badge");
const playerOrbsNode = document.querySelector("#player-orbs");
const opponentOrbsNode = document.querySelector("#opponent-orbs");
const touchSpecialButton = document.querySelector(".touch-special");
const vsFlashNode = document.querySelector("#vs-flash");
const timerNode = document.querySelector("#timer");
const hudNode = document.querySelector("#hud");
const playerPercentNode = document.querySelector("#player-percent");
const opponentPercentNode = document.querySelector("#opponent-percent");
const roundStatusNode = document.querySelector("#round-status");
const editionNode = document.querySelector(".edition");
const versusMoodRow = document.querySelector("#versus-mood-row");
const versusDetailGrid = document.querySelector("#versus-detail-grid");
const arcadeRecordNode = document.querySelector("#arcade-record");
const pauseVersusCombos = document.querySelector("#pause-versus-combos");
const engineErrorNode = document.querySelector("#engine-error");

const PREFS_KEY = "montecitorio_arcade_prefs_v1";
function readPrefs() {
  try {
    if (typeof localStorage === "undefined") return {};
    const raw = localStorage.getItem(PREFS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}
function writePrefs(patch) {
  try {
    if (typeof localStorage === "undefined") return;
    const next = { ...readPrefs(), ...patch };
    localStorage.setItem(PREFS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}
const savedPrefs = readPrefs();

const scene = new THREE.Scene();
scene.background = new THREE.Color("#2b1e33");
scene.fog = new THREE.FogExp2("#2b1e33", 0.018);

const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 80);
camera.position.set(0, 7.4, 17.4);
camera.lookAt(0, 1.5, -0.5);

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
} catch (err) {
  if (engineErrorNode) engineErrorNode.classList.remove("hidden");
  throw err;
}
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
mount.appendChild(renderer.domElement);
renderer.domElement.addEventListener?.("webglcontextlost", (event) => {
  event.preventDefault();
  if (matchActive) setPaused(true);
});
renderer.domElement.addEventListener?.("webglcontextrestored", () => {
  resize();
});

const atmosphere = createAtmosphereRig(scene, renderer);
const ambientLight = atmosphere.rig.hemiLight;
const keyLight = atmosphere.rig.keyLight;
const rimLight = atmosphere.rig.rimLight;
const dynamicCamera = createDynamicCamera(camera);
const cameraRig = dynamicCamera.rigPos;
const cameraTarget = dynamicCamera.targetPos;
const superFreeze = typeof createSuperFreezeController === "function"
  ? createSuperFreezeController()
  : { trigger() {}, update() {}, isActive: () => false, getIntensity: () => 0, reset() {} };

const clock = new THREE.Clock();
const fightersById = new Map(fighters.map((fighter) => [fighter.id, fighter]));
const inputManager = new InputManager();
const inputState = inputManager.p1Input;
const p2InputState = inputManager.p2Input;
const lastTap = { up: 0, down: 0 };
const p2LastTap = { up: 0, down: 0 };
const touchPointers = new Map();
const gamepadPrevious = new Map();
let touchEnabled = typeof savedPrefs.touchEnabled === "boolean"
  ? savedPrefs.touchEnabled
  : ("ontouchstart" in window || navigator.maxTouchPoints > 0);
let crtEnabled = Boolean(savedPrefs.crtEnabled);
let currentLang = savedPrefs.lang === "it" ? "it" : "en";
let shakeEnabled = typeof savedPrefs.shakeEnabled === "boolean"
  ? savedPrefs.shakeEnabled
  : !(typeof dynamicCamera?.isReducedMotion === "function" && dynamicCamera.isReducedMotion());
let keybindPresetId = typeof savedPrefs.keybindPreset === "string" ? savedPrefs.keybindPreset : "default";
let active1PKeybinds = typeof resolvePreset === "function"
  ? resolvePreset(keybindPresetId)
  : {
      left: "a", right: "d", up: "w", down: "s", guard: "shift",
      punchL: "u", punchR: "i", kickL: "j", kickR: "k", special: "l", grab: "h"
    };
let selectedDifficulty = typeof savedPrefs.difficulty === "string" ? savedPrefs.difficulty : "normal";
let shuffleLadder = Boolean(savedPrefs.shuffleLadder);
let versusRoundsToWin = Number(savedPrefs.versusRoundsToWin) === 3 ? 3 : 2;
let versusRoundTimer = savedPrefs.versusRoundTimer === 99
  ? 99
  : (savedPrefs.versusRoundTimer === "Infinity" || savedPrefs.versusRoundTimer === Infinity ? Infinity : 60);
let versusSessionScore = { p1: 0, p2: 0 };
let trainingState = null;
let hintDismissed = Boolean(savedPrefs.hintDismissed);
const fightersInMatch = [];
const showcaseFighters = [];
const ballots = [];
const ballotGeometry = new THREE.PlaneGeometry(0.28, 0.19);
const ballotMaterialCache = new Map();
function getBallotMaterial(color) {
  let mat = ballotMaterialCache.get(color);
  if (!mat) {
    mat = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide });
    ballotMaterialCache.set(color, mat);
  }
  return mat;
}
const burstGeometry = new THREE.IcosahedronGeometry(1, 0);
const burstMaterialCache = new Map();
function getBurstMaterial(color) {
  let mat = burstMaterialCache.get(color);
  if (!mat) {
    mat = new THREE.MeshBasicMaterial({ color });
    burstMaterialCache.set(color, mat);
  }
  return mat;
}
const _upVec = new THREE.Vector3(0, 1, 0);
const _sparkDirVec = new THREE.Vector3();
const _headTargetVec = new THREE.Vector3();
const particles = [];
const impactEffects = [];
const sidestepGhosts = [];
const callouts = [];
const comicWords = ["RIBALTONE!", "VETO!", "FIDUCIA!", "QUORUM!"];
const sparkGeometry = new THREE.OctahedronGeometry(0.08, 0);
const lineSparkGeometry = new THREE.BoxGeometry(0.026, 0.34, 0.026);
const ringGeometry = new THREE.RingGeometry(0.58, 0.78, 28);

function createLensFlareTexture() {
  const size = 64;
  const data = new Uint8ClampedArray(size * size * 4);
  const half = (size - 1) * 0.5;
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const dx = (x - half) / half;
      const dy = (y - half) / half;
      const dist = Math.hypot(dx, dy);
      const core = Math.exp(-dist * dist * 10);
      const halo = Math.max(0, 1 - dist) ** 2.6 * 0.65;
      const cross = Math.exp(-Math.abs(dx) * 14) * Math.max(0, 1 - Math.abs(dy)) +
        Math.exp(-Math.abs(dy) * 14) * Math.max(0, 1 - Math.abs(dx));
      const v = THREE.MathUtils.clamp(core + halo + cross * 0.55, 0, 1);
      const idx = (y * size + x) * 4;
      data[idx] = 255;
      data[idx + 1] = Math.round(232 + 23 * core);
      data[idx + 2] = Math.round(170 + 85 * core);
      data[idx + 3] = Math.round(v * 255);
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

const lensFlareTexture = createLensFlareTexture();

let selectedId = null;
let p2SelectedId = fighters[1].id;
let gameMode = "arcade";
let versusStageMood = 0;
let p1Locked = false;
let p2Locked = false;
let resultShownAt = 0;
let activeVictoryQuoteText = "";
let player = null;
let opponent = null;
let tournament = null;
let tournamentStartedAt = 0;
let ladderTimeout = null;
let versusTimeout = null;
let stopVictoryQuote = null;
let continueInterval = null;
let continueDeadline = 0;
let matchActive = false;
let isPaused = false;
let matchOver = false;
let matchCheckpoint = null;
let victory = null;
let elapsed = 60;
let tenSecondBellRung = false;
let superFreezeBannerTimer = 0;
let hitStop = 0;
let koSlowMo = 0;
let shake = 0;
let cameraTilt = 0;
let toastTimer = 0;
let nextBallot = 0;
let announcerTimer = 0;
let pausedAnimations = [];
let controllerNoticeUntil = 0;

const clamp = THREE.MathUtils.clamp;
const random = (min, max) => min + Math.random() * (max - min);

function resize() {
  const width = Math.max(mount.clientWidth, 1);
  const height = Math.max(mount.clientHeight, 1);
  renderer.setSize(width, height, false);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
}

window.addEventListener("resize", resize);
resize();

const arena = createArena(scene);
atmosphere.bindArena(arena);

function createCombatant(definition, x, z, facing, isPlayer, options = {}) {
  const body = buildFighterModel(definition, facing, options);
  scene.add(body.root);
  body.root.position.set(x, 0, z);
  return {
    definition,
    isPlayer,
    altSuit: Boolean(options.altSuit),
    ringColor: options.ringColor || null,
    ...body,
    x,
    z,
    y: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    health: 100,
    maxHealth: 100,
    superMeter: SUPER_METER_START,
    facing,
    attack: null,
    cooldown: 0,
    recovery: 0,
    dodgeTimer: 0,
    ghostTimer: 0,
    blockTimer: 0,
    blocking: false,
    guardMode: null,
    parryTimer: 0,
    parryRecovery: 0,
    parryPose: 0,
    risingTimer: 0,
    throwBreakTimer: 0,
    ukemiUsed: false,
    comboWindow: 0,
    usedSpecialInRound: false,
    lastAttackWasSpecial: false,
    stun: 0,
    animationTime: 0,
    reactionTime: 0,
    airborne: false,
    airRotation: 0,
    landingTime: 0,
    landingTargetRotation: null,
    input: createComboInput(),
    juggle: null,
    hitCombo: null,
    aiState: "IDLE",
    aiTimer: random(0.3, 0.9),
    aiCombo: 0,
    aiSide: 0,
    aiQueue: [],
    aiRange: "MID",
    aiFootsieDir: 1,
    desiredGuardMode: null,
    aiGuardComboPending: false,
    aiBlockedComboCount: 0,
    walkPhase: 0
  };
}

function resetCombatantForRound(combatant, x, z, facing, difficulty = null, { carryMeter = false } = {}) {
  clearSidestepGhosts(combatant);
  combatant.x = x;
  combatant.z = z;
  combatant.y = 0;
  combatant.vx = 0;
  combatant.vy = 0;
  combatant.vz = 0;
  const maxHealth = difficulty?.health || 100;
  combatant.health = maxHealth;
  combatant.maxHealth = maxHealth;
  combatant.difficulty = difficulty || undefined;
  if (carryMeter && typeof carryOverSuperMeter === "function") {
    carryOverSuperMeter(combatant);
  } else {
    combatant.superMeter = SUPER_METER_START;
  }
  combatant.facing = facing;
  combatant.attack = null;
  combatant.cooldown = 0;
  combatant.recovery = 0;
  combatant.dodgeTimer = 0;
  combatant.ghostTimer = 0;
  combatant.blockTimer = 0;
  combatant.blocking = false;
  combatant.guardMode = null;
  combatant.parryTimer = 0;
  combatant.parryRecovery = 0;
  combatant.parryPose = 0;
  combatant.risingTimer = 0;
  combatant.throwBreakTimer = 0;
  combatant.ukemiUsed = false;
  combatant.comboWindow = 0;
  combatant.usedSpecialInRound = false;
  combatant.lastAttackWasSpecial = false;
  combatant.stun = 0;
  combatant.animationTime = 0;
  combatant.reactionTime = 0;
  combatant.airborne = false;
  combatant.airRotation = 0;
  combatant.landingTime = 0;
  combatant.landingTargetRotation = null;
  combatant.input = createComboInput();
  combatant.juggle = null;
  combatant.hitCombo = null;
  combatant.aiState = "IDLE";
  combatant.aiTimer = random(0.3, 0.9);
  combatant.aiCombo = 0;
  combatant.aiSide = 0;
  combatant.aiQueue = [];
  combatant.aiRange = "MID";
  combatant.aiFootsieDir = 1;
  combatant.desiredGuardMode = null;
  combatant.aiGuardComboPending = false;
  combatant.aiBlockedComboCount = 0;
  combatant.observedAttack = null;
  combatant.reactionTimer = 0;
  combatant.defense = "none";
  combatant.walkPhase = 0;
  combatant.headYaw = 0;
  combatant.headPitch = 0;
  combatant.root.position.set(x, 0, z);
  combatant.root.rotation.set(0, 0, 0);
  combatant.root.scale.x = facing;
  if (combatant.model) {
    combatant.model.position.set(0, 0, 0);
    combatant.model.rotation.set(0, 0, 0);
  }
  if (combatant.prop) {
    combatant.prop.visible = false;
    combatant.prop.scale.setScalar(1);
  }
  if (combatant.clothing) {
    for (const piece of combatant.clothing) piece.spring = null;
  }
  if (typeof setSpecialReadyGlow === "function") setSpecialReadyGlow(combatant, false, 0);
  if (typeof setFighterExpression === "function") setFighterExpression(combatant, "neutral");
}

function tr(key, fallback = "") {
  if (typeof t === "function") {
    return t(typeof currentLang !== "undefined" ? currentLang : "en", key, fallback);
  }
  return fallback;
}

function keyLabel(action, fallback = "") {
  const raw = active1PKeybinds?.[action];
  if (!raw) return fallback;
  if (typeof formatKeyLabel === "function") return formatKeyLabel(raw) || fallback;
  return String(raw).toUpperCase();
}

function triggerHaptic(pattern) {
  if (typeof touchEnabled !== "undefined" && !touchEnabled) return;
  try {
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      navigator.vibrate(pattern);
    }
  } catch {
    // Ignore unsupported haptic vibration errors
  }
}

function syncRoundOrbs(count = 2) {
  for (const container of [playerOrbsNode, opponentOrbsNode]) {
    if (!container) continue;
    if (count <= 0) {
      container.replaceChildren();
      continue;
    }
    if (container.children.length === count) continue;
    container.replaceChildren();
    for (let i = 0; i < count; i += 1) {
      const orb = document.createElement("span");
      orb.className = "round-orb";
      container.appendChild(orb);
    }
  }
}

function updateVersusSessionBadge() {
  if (!versusSessionScoreNode) return;
  const label = tr("sessionScore", "SESSION SCORE");
  versusSessionScoreNode.textContent = `${label} 1P ${versusSessionScore.p1} – ${versusSessionScore.p2} 2P`;
}

function updateTrainingHud() {
  if (!trainingHud) return;
  const show = gameMode === "training" && matchActive && !isPaused;
  trainingHud.classList.toggle("hidden", !show);
  if (!show) return;
  if (trainingInputTape) {
    const tokens = typeof formatInputHistory === "function" && trainingState
      ? formatInputHistory(trainingState)
      : [];
    trainingInputTape.textContent = tokens.length ? tokens.join(" · ") : "—";
  }
  if (trainingTelemetry) {
    trainingTelemetry.textContent = trainingState?.lastTelemetry || "TRAINING LAB · READY";
  }
  if (trainingDummyBtn) {
    const mode = String(trainingState?.dummyMode || "stand").toUpperCase();
    trainingDummyBtn.textContent = `${tr("trainingDummy", "DUMMY")}: ${mode}`;
  }
  if (trainingResetBtn) {
    trainingResetBtn.textContent = `${tr("trainingReset", "RESET")} [TAB]`;
  }
}

function recordTrainingTelemetry(payload) {
  if (typeof gameMode === "undefined" || gameMode !== "training") return;
  if (typeof trainingState === "undefined" || !trainingState) return;
  if (typeof formatHitTelemetry !== "function") return;
  trainingState.lastTelemetry = formatHitTelemetry(payload);
  if (typeof trainingTelemetry !== "undefined" && trainingTelemetry) {
    trainingTelemetry.textContent = trainingState.lastTelemetry;
  }
}

function resetTrainingPositions() {
  if (gameMode !== "training" || !player || !opponent) return;
  clearCombatEffects();
  clearInputs();
  resetCombatantForRound(player, -2.7, 0.25, 1, null, { carryMeter: false });
  resetCombatantForRound(opponent, 2.7, -0.15, -1, opponent.difficulty || null, { carryMeter: false });
  player.superMeter = 100;
  opponent.superMeter = 100;
  if (trainingState) {
    trainingState.idleTimer = 0;
    trainingState.lastTelemetry = "POSITIONS RESET";
  }
  updateComboBadge(player);
  updateComboBadge(opponent);
  updateHealthDisplay();
  updateTrainingHud();
  sound.select?.();
}

function cycleTrainingDummyMode() {
  if (gameMode !== "training" || !trainingState) return;
  const modes = typeof TRAINING_DUMMY_MODES !== "undefined" && Array.isArray(TRAINING_DUMMY_MODES)
    ? TRAINING_DUMMY_MODES
    : ["stand", "guard", "crouch", "attack", "parry"];
  const idx = modes.indexOf(trainingState.dummyMode);
  trainingState.dummyMode = modes[(idx + 1) % modes.length];
  if (opponent) {
    opponent.blocking = false;
    opponent.guardMode = null;
    opponent.parryTimer = 0;
  }
  updateTrainingHud();
  sound.select?.();
}

function updateHintStrip() {
  if (!hintStrip) return;
  const isFirstMatchContext =
    (gameMode === "arcade" && tournament?.currentStage === 0) ||
    gameMode === "quick" ||
    (gameMode === "survival" && (tournament?.wins || 0) === 0);
  const show = Boolean(matchActive && !isPaused && !hintDismissed && !touchEnabled && isFirstMatchContext);
  hintStrip.classList.toggle("hidden", !show);
  if (show && hintStripText) {
    const moveKeys = `${keyLabel("left", "A")}/${keyLabel("right", "D")}`;
    const stepKeys = `${keyLabel("up", "W")}/${keyLabel("down", "S")}`;
    const atkKeys = `${keyLabel("punchL", "U")}/${keyLabel("punchR", "I")}/${keyLabel("kickL", "J")}/${keyLabel("kickR", "K")}`;
    const grabKey = keyLabel("grab", "H");
    const spKey = keyLabel("special", "L");
    hintStripText.textContent = currentLang === "it"
      ? `MUOVI: ${moveKeys} · PASSO: ${stepKeys} · ATTACCO: ${atkKeys} · PRESA: ${grabKey} · SPECIALE: ${spKey} · PAUSA: ESC`
      : `MOVE: ${moveKeys} · STEP: ${stepKeys} · ATTACK: ${atkKeys} · GRAB: ${grabKey} · SPECIAL: ${spKey} · PAUSE: ESC`;
  }
}

function applyKeybindPreset(presetId = "default", { persist = true } = {}) {
  const validIds = typeof KEYBIND_PRESETS === "object" && KEYBIND_PRESETS
    ? Object.keys(KEYBIND_PRESETS)
    : ["default", "arrows", "compact"];
  keybindPresetId = validIds.includes(presetId) ? presetId : validIds[0];
  if (typeof resolvePreset === "function") {
    active1PKeybinds = resolvePreset(keybindPresetId);
  }
  if (typeof inputManager !== "undefined") {
    if (keybindPresetId === "default" && typeof inputManager.resetCustom1PBindings === "function") {
      inputManager.resetCustom1PBindings();
    } else if (typeof buildActionMapFromKeybinds === "function" && typeof inputManager.setCustom1PBindings === "function") {
      inputManager.setCustom1PBindings(buildActionMapFromKeybinds(active1PKeybinds));
    }
  }
  if (pauseKeybindsRow) {
    const buttons = [...(pauseKeybindsRow.querySelectorAll?.("button[data-preset]") || [])];
    buttons.forEach((btn) => {
      const active = btn.dataset.preset === keybindPresetId;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-pressed", String(active));
    });
  }
  if (playerSuperBadge && gameMode !== "versus") {
    playerSuperBadge.textContent = `SPECIAL READY [${keyLabel("special", "L")}]`;
  }
  if (isPaused && typeof refreshPauseMoveList === "function") refreshPauseMoveList();
  updateHintStrip();
  if (persist) writePrefs({ keybindPreset: keybindPresetId });
}

function applyShakeEnabled(enabled, { persist = false } = {}) {
  shakeEnabled = Boolean(enabled);
  if (typeof dynamicCamera !== "undefined" && typeof dynamicCamera.setReducedMotion === "function") {
    dynamicCamera.setReducedMotion(!shakeEnabled);
  }
  if (shakeToggle) {
    shakeToggle.setAttribute("aria-pressed", String(shakeEnabled));
    shakeToggle.textContent = shakeEnabled
      ? tr("shakeOn", "SHAKE: ON")
      : tr("shakeOff", "SHAKE: OFF");
  }
  if (persist) writePrefs({ shakeEnabled });
}

function applyLanguage(lang, { persist = false } = {}) {
  const supported = typeof SUPPORTED_LANGS !== "undefined" && Array.isArray(SUPPORTED_LANGS)
    ? SUPPORTED_LANGS
    : ["en", "it"];
  currentLang = supported.includes(lang) ? lang : "en";
  if (document.documentElement?.setAttribute) {
    document.documentElement.setAttribute("lang", currentLang);
  }
  if (langToggle) {
    langToggle.textContent = currentLang === "it" ? "IT / EN" : "EN / IT";
    langToggle.setAttribute("aria-pressed", String(currentLang === "it"));
    if (langToggle.dataset) langToggle.dataset.lang = currentLang;
  }
  const eyebrowNode = document.querySelector("#select-eyebrow");
  if (eyebrowNode) eyebrowNode.textContent = tr("eyebrow", "Choose your representative");
  const headingNode = document.querySelector("#select-heading");
  if (headingNode) {
    headingNode.innerHTML = currentLang === "it"
      ? `Scegli il tuo <em>lottatore</em>`
      : `Select your <em>fighter</em>`;
  }
  if (modeArcadeButton) modeArcadeButton.textContent = tr("modeArcade", "[ 1P ARCADE LADDER ]");
  if (modeVersusButton) modeVersusButton.textContent = tr("modeVersus", "[ 2P LOCAL VERSUS ]");
  if (modeQuickButton) modeQuickButton.textContent = tr("modeQuick", "[ QUICK MATCH ]");
  if (modeSurvivalButton) modeSurvivalButton.textContent = tr("modeSurvival", "[ SURVIVAL ]");
  if (modeTrainingButton) modeTrainingButton.textContent = tr("modeTraining", "[ TRAINING DOJO ]");
  const moodLabel = document.querySelector("#mood-chamber-label");
  if (moodLabel) moodLabel.textContent = tr("chamberTime", "CHAMBER TIME");
  const diffLabel = document.querySelector("#difficulty-label");
  if (diffLabel) diffLabel.textContent = tr("difficultyLabel", "DIFFICULTY");
  if (randomFighterButton) randomFighterButton.textContent = `? ${tr("randomFighter", "RANDOM")}`;
  if (shuffleLadderToggle) {
    const label = currentLang === "it" ? "ORDINE CASUALE" : "SHUFFLE LADDER";
    shuffleLadderToggle.textContent = `${label}: ${shuffleLadder ? "ON" : "OFF"}`;
  }
  const pauseTitle = document.querySelector("#pause-title");
  if (pauseTitle) pauseTitle.textContent = tr("pauseTitle", "PAUSE / MOVES");
  const resumeBtn = document.querySelector("#resume-button");
  if (resumeBtn) resumeBtn.textContent = tr("resume", "RESUME FIGHT");
  const restartBtn = document.querySelector("#restart-button");
  if (restartBtn) restartBtn.textContent = tr("restart", "RESTART MATCH");
  const pauseQuitBtn = document.querySelector("#pause-quit-button");
  if (pauseQuitBtn) pauseQuitBtn.textContent = tr("returnSelect", "RETURN TO CHARACTER SELECT");
  const keybindsLabel = document.querySelector("#pause-keybinds-label");
  if (keybindsLabel) keybindsLabel.textContent = tr("keybindsTitle", "CONTROLS PRESET");
  if (crtToggle) crtToggle.textContent = crtEnabled ? tr("crtOn", "CRT: ON") : tr("crtOff", "CRT: OFF");
  if (shakeToggle) shakeToggle.textContent = shakeEnabled ? tr("shakeOn", "SHAKE: ON") : tr("shakeOff", "SHAKE: OFF");
  if (touchToggle) touchToggle.textContent = touchEnabled ? tr("touchOn", "TOUCH PAD: ON") : tr("touchOff", "TOUCH PAD: OFF");
  if (sfxToggle) {
    const sfxOn = sfxToggle.getAttribute("aria-pressed") === "true";
    sfxToggle.textContent = sfxOn ? tr("sfxOn", "SFX: ON") : tr("sfxOff", "SFX: OFF");
  }
  if (musicToggle) {
    const musicOn = musicToggle.getAttribute("aria-pressed") === "true";
    musicToggle.textContent = musicOn ? tr("musicOn", "MUSIC: ON") : tr("musicOff", "MUSIC: OFF");
  }
  updateVersusSessionBadge();
  updateTrainingHud();
  updateHintStrip();
  if (typeof updateSelectDisplay === "function" && selectedId) updateSelectDisplay();
  const transNode = document.querySelector("#result-quote-translation");
  if (transNode && activeVictoryQuoteText) {
    const enText = currentLang === "en" && typeof getWinQuoteTranslation === "function"
      ? getWinQuoteTranslation(activeVictoryQuoteText)
      : "";
    transNode.textContent = enText;
    transNode.classList.toggle("hidden", !enText);
  }
  if (persist) writePrefs({ lang: currentLang });
}

function pickRandomFighters() {
  const pickOne = (excludeId = null) => {
    const pool = excludeId ? fighters.filter((f) => f.id !== excludeId) : fighters;
    return pool[Math.floor(Math.random() * pool.length)]?.id || fighters[0].id;
  };
  if (gameMode === "versus") {
    if (!p1Locked) selectFighter(pickOne(selectedId), true, 1);
    else if (!p2Locked) selectFighter(pickOne(p2SelectedId), true, 2);
    else {
      p1Locked = false;
      p2Locked = false;
      selectFighter(pickOne(selectedId), false, 1);
      selectFighter(pickOne(selectedId), false, 2);
      sound.select();
    }
    return;
  }
  const p1 = pickOne(selectedId);
  selectFighter(p1, true, 1);
  if (gameMode === "quick" || gameMode === "training") {
    selectFighter(pickOne(p1), false, 2);
  }
}

function statRowMarkup(label, value) {
  const pct = clamp(Math.round((value / 5) * 100), 15, 100);
  return `<div class="stat-bar-row"><span>${label}</span><span class="stat-track"><i style="width:${pct}%"></i></span></div>`;
}

function updateSelectDisplay() {
  const p1Index = Math.max(0, fighters.findIndex((entry) => entry.id === selectedId));
  const dualPick = gameMode === "versus" || gameMode === "quick" || gameMode === "training";
  const p2Index = dualPick
    ? Math.max(0, fighters.findIndex((entry) => entry.id === p2SelectedId))
    : (p1Index + 1) % fighters.length;

  [...rosterNode.children].forEach((card, index) => {
    const isP1 = index === p1Index;
    const isP2 = index === p2Index;
    card.classList.toggle("selected", isP1);
    card.classList.toggle("cpu-selected", isP2);
    card.classList.toggle("locked-p1", gameMode === "versus" && isP1 && p1Locked);
    card.classList.toggle("locked-p2", gameMode === "versus" && isP2 && p2Locked);
    card.setAttribute("aria-selected", String(isP1));
    const p1Tag = card.querySelector(".cursor-p1");
    const p2Tag = card.querySelector(".cursor-cpu");
    if (p1Tag) p1Tag.textContent = gameMode === "versus" && p1Locked ? "1P OK" : "1P";
    if (p2Tag) {
      p2Tag.textContent = gameMode === "versus"
        ? (p2Locked ? "2P OK" : "2P")
        : gameMode === "training"
          ? "DUMMY"
          : "CPU";
    }
  });

  const p1Fighter = fighters[p1Index];
  const p2Fighter = fighters[p2Index];
  const countNode = document.querySelector(".select-count");
  if (countNode) {
    countNode.textContent = gameMode === "versus"
      ? `1P 0${p1Index + 1} · 2P 0${p2Index + 1}`
      : `0${p1Index + 1} / 08`;
  }
  const detailLabel = document.querySelector(".detail-label");
  const detailStats = document.querySelector("#detail-stats");
  if (gameMode === "versus") {
    if (detailLabel) detailLabel.textContent = "LOCAL 2P MATCHUP";
    document.querySelector("#detail-name").textContent = `${p1Fighter.name} vs ${p2Fighter.name}`;
    document.querySelector("#detail-move").textContent =
      `1P: ${p1Locked ? "READY!" : "A/D + F/Space (or click again)"} · 2P: ${p2Locked ? "READY!" : "Arrows + J/Enter"}`;
    if (detailStats) detailStats.classList.add("hidden");
    if (versusDetailGrid) {
      versusDetailGrid.classList.remove("hidden");
      versusDetailGrid.innerHTML =
        `<div class="versus-detail-card"><header><span>1P · ${p1Fighter.name}</span><span>${p1Locked ? "OK" : "..."}</span></header>` +
        `<span class="versus-special">[R] ${p1Fighter.special}</span>` +
        `${statRowMarkup("SPEED", p1Fighter.stats.speed)}${statRowMarkup("POWER", p1Fighter.stats.power)}${statRowMarkup("RHETORIC", p1Fighter.stats.range)}</div>` +
        `<div class="versus-detail-card p2-card"><header><span>2P · ${p2Fighter.name}</span><span>${p2Locked ? "OK" : "..."}</span></header>` +
        `<span class="versus-special">[L/N6] ${p2Fighter.special}</span>` +
        `${statRowMarkup("SPEED", p2Fighter.stats.speed)}${statRowMarkup("POWER", p2Fighter.stats.power)}${statRowMarkup("RHETORIC", p2Fighter.stats.range)}</div>`;
    }
  } else {
    if (detailLabel) {
      detailLabel.textContent = gameMode === "quick"
        ? `QUICK MATCH · VS ${p2Fighter.name}`
        : gameMode === "training"
          ? `TRAINING DOJO · DUMMY: ${p2Fighter.name}`
          : gameMode === "survival"
            ? "SURVIVAL CHALLENGER"
            : "YOUR CANDIDATE";
    }
    document.querySelector("#detail-name").textContent = p1Fighter.name;
    document.querySelector("#detail-move").textContent = (gameMode === "quick" || gameMode === "training")
      ? `Signature: ${p1Fighter.special} · Shift+Click to pick ${gameMode === "training" ? "dummy" : "opponent"}`
      : `Signature move: ${p1Fighter.special}`;
    if (versusDetailGrid) versusDetailGrid.classList.add("hidden");
    if (detailStats) {
      detailStats.classList.remove("hidden");
      detailStats.innerHTML =
        `${statRowMarkup("SPEED", p1Fighter.stats.speed)}${statRowMarkup("POWER", p1Fighter.stats.power)}${statRowMarkup("RHETORIC", p1Fighter.stats.range)}`;
    }
  }
  if (arcadeRecordNode) {
    const prefs = readPrefs();
    if (gameMode === "arcade" && prefs.bestScore > 0) {
      const timeLabel = prefs.bestTimeMs ? ` · BEST TIME ${formatTournamentTime(prefs.bestTimeMs)}` : "";
      arcadeRecordNode.textContent = `CHAMBER RECORD · HIGH SCORE ${prefs.bestScore}${timeLabel}`;
      arcadeRecordNode.classList.remove("hidden");
    } else if (gameMode === "survival" && prefs.bestSurvivalWins > 0) {
      arcadeRecordNode.textContent = `SURVIVAL RECORD · BEST STREAK ${prefs.bestSurvivalWins} WINS`;
      arcadeRecordNode.classList.remove("hidden");
    } else {
      arcadeRecordNode.classList.add("hidden");
    }
  }
  startButton.disabled = false;
  const startText = gameMode === "versus"
    ? tr("startVersus", "Start 1P vs 2P")
    : gameMode === "quick"
      ? tr("startQuick", "Start Quick Match")
      : gameMode === "survival"
        ? tr("startSurvival", "Enter Survival")
        : gameMode === "training"
          ? tr("startTraining", "Enter Training Dojo")
          : tr("startArcade", "Enter the chamber");
  startButton.innerHTML = `${startText} <span aria-hidden="true">↗</span>`;
  if (typeof syncShowcaseFighters === "function") syncShowcaseFighters();
}

function clearShowcaseFighters() {
  if (!showcaseFighters.length) return;
  showcaseFighters.forEach(disposeFighter);
  showcaseFighters.length = 0;
}

function triggerShowcaseFlex(slot = 1) {
  for (const entry of showcaseFighters) {
    if (entry.showcaseSlot === slot) {
      entry.flexTimer = 0.52;
    }
  }
}

function syncShowcaseFighters(flexSlot = 0) {
  if (matchActive || victory || !selectScreen || selectScreen.classList.contains("hidden")) {
    return;
  }
  const p1Id = selectedId || fighters[0].id;
  const p2Id = p2SelectedId || fighters[1].id;
  const desired = gameMode === "versus"
    ? [
        { slot: 1, id: p1Id, x: -1.6, z: 0.35, facing: 1, altSuit: false, ringColor: "#ff5a36" },
        { slot: 2, id: p2Id, x: 1.6, z: 0.35, facing: -1, altSuit: p1Id === p2Id, ringColor: "#48b8ff" }
      ]
    : [
        { slot: 1, id: p1Id, x: 0, z: 0.35, facing: 1, altSuit: false, ringColor: null }
      ];

  const matchesExisting =
    showcaseFighters.length === desired.length &&
    desired.every((spec, idx) => {
      const existing = showcaseFighters[idx];
      return Boolean(
        existing &&
        existing.definition?.id === spec.id &&
        Boolean(existing.altSuit) === spec.altSuit &&
        (existing.ringColor || null) === spec.ringColor
      );
    });

  if (matchesExisting) {
    desired.forEach((spec, idx) => {
      const entry = showcaseFighters[idx];
      entry.showcaseSlot = spec.slot;
      entry.x = spec.x;
      entry.z = spec.z;
      entry.facing = spec.facing;
      entry.root.position.set(spec.x, 0, spec.z);
      entry.root.scale.x = spec.facing;
    });
    if (flexSlot) triggerShowcaseFlex(flexSlot);
    return;
  }

  clearShowcaseFighters();
  for (const spec of desired) {
    const def = fightersById.get(spec.id);
    if (!def) continue;
    const preview = createCombatant(def, spec.x, spec.z, spec.facing, spec.slot === 1, {
      altSuit: spec.altSuit,
      ringColor: spec.ringColor
    });
    preview.showcaseSlot = spec.slot;
    preview.flexTimer = flexSlot === spec.slot ? 0.52 : 0.36;
    showcaseFighters.push(preview);
  }
}

function updateShowcaseFighters(dt) {
  if (!showcaseFighters.length) return;
  for (const preview of showcaseFighters) {
    preview.root.position.set(preview.x, 0, preview.z);
    preview.root.scale.x = preview.facing;
    poseFighter(preview, dt, null);
    preview.root.rotation.y = gameMode === "versus" ? preview.facing * -0.22 : -0.32;
    if (preview.flexTimer > 0) {
      preview.flexTimer = Math.max(0, preview.flexTimer - dt);
      const flexAmt = Math.sin(clamp(preview.flexTimer / 0.52, 0, 1) * Math.PI);
      preview.joints.rightShoulder.rotation.z = THREE.MathUtils.lerp(preview.joints.rightShoulder.rotation.z, 2.45, flexAmt);
      preview.joints.rightElbow.rotation.z = THREE.MathUtils.lerp(preview.joints.rightElbow.rotation.z, 0.38, flexAmt);
      preview.joints.leftShoulder.rotation.z = THREE.MathUtils.lerp(preview.joints.leftShoulder.rotation.z, 1.35, flexAmt * 0.65);
      preview.joints.torso.rotation.z -= flexAmt * 0.08;
      if (typeof setFighterExpression === "function") setFighterExpression(preview, "victory");
      if (typeof setFighterHandPose === "function") setFighterHandPose(preview, "open");
    } else {
      if (typeof setFighterExpression === "function") setFighterExpression(preview, "neutral");
      if (typeof setFighterHandPose === "function") setFighterHandPose(preview, "fist");
    }
  }
}

function showSuperFreezeBanner(combatant, duration = 0.72) {
  if (!superFreezeBanner || !combatant?.definition) return;
  superFreezeBanner.textContent = `${combatant.definition.name.toUpperCase()} — ${combatant.definition.special.toUpperCase()}!`;
  superFreezeBanner.classList.remove("hidden", "show");
  if (typeof superFreezeBanner.offsetWidth !== "undefined") void superFreezeBanner.offsetWidth;
  superFreezeBanner.classList.add("show");
  superFreezeBannerTimer = duration;
}

function hideSuperFreezeBanner() {
  superFreezeBannerTimer = 0;
  if (!superFreezeBanner) return;
  superFreezeBanner.classList.remove("show");
  superFreezeBanner.classList.add("hidden");
}

function setGameMode(mode) {
  const validModes = ["arcade", "versus", "quick", "survival", "training"];
  gameMode = validModes.includes(mode) ? mode : "arcade";
  inputManager.setMode(gameMode === "versus" ? "versus" : "arcade");
  p1Locked = false;
  p2Locked = false;
  const tabPairs = [
    [modeArcadeButton, "arcade"],
    [modeVersusButton, "versus"],
    [modeQuickButton, "quick"],
    [modeSurvivalButton, "survival"],
    [modeTrainingButton, "training"]
  ];
  for (const [btn, tabMode] of tabPairs) {
    if (!btn) continue;
    const isActive = gameMode === tabMode;
    btn.classList.toggle("active", isActive);
    btn.setAttribute("aria-selected", String(isActive));
  }
  if (difficultySelect) {
    difficultySelect.classList.toggle("hidden", gameMode !== "quick" && gameMode !== "survival");
  }
  if (arcadeOptionsRow) {
    arcadeOptionsRow.classList.toggle("hidden", gameMode !== "arcade");
  }
  if (versusRulesRow) {
    versusRulesRow.classList.toggle("hidden", gameMode !== "versus");
  }
  if (versusMoodRow) {
    versusMoodRow.classList.toggle("hidden", gameMode !== "versus" && gameMode !== "quick" && gameMode !== "training");
  }
  if (gameMode === "versus" || gameMode === "quick" || gameMode === "training") setStageMood(versusStageMood);
  else setStageMood(0);
  const intro = document.querySelector("#select-intro");
  const hint = document.querySelector("#select-hint");
  if (intro) {
    if (gameMode === "versus") {
      intro.textContent = "2P LOCAL VERSUS · P1 (WASD + F/G/C/V/R/T) vs P2 (ARROWS + J/K/N/M/L/O or NUMPAD)";
    } else if (gameMode === "quick") {
      intro.textContent = `QUICK MATCH · Single Best-of-3 bout vs CPU (${selectedDifficulty.toUpperCase()}).`;
    } else if (gameMode === "survival") {
      intro.textContent = `ENDLESS SURVIVAL · Single-round bouts, +${typeof SURVIVAL_HEAL_AMOUNT === "number" ? SURVIVAL_HEAL_AMOUNT : 25} HP heal between victories.`;
    } else if (gameMode === "training") {
      intro.textContent = "TRAINING DOJO · Infinite timer, live input tape, frame/hit telemetry & dummy controls.";
    } else {
      intro.textContent = "ELEZIONI 2027 ARCADE LADDER · Seven rivals and a final boss await.";
    }
  }
  if (hint) {
    hint.textContent = gameMode === "versus"
      ? "1P: A/D MOVE · F/U/SPACE LOCK   |   2P: ARROWS MOVE · J/NUMPAD 1/ENTER LOCK"
      : (gameMode === "quick" || gameMode === "training")
        ? "CLICK TO PICK 1P · SHIFT+CLICK TO PICK OPPONENT · ENTER TO START"
        : "CLICK A PORTRAIT OR USE THE ARROW KEYS · ENTER TO CONFIRM";
  }
  if (!p2SelectedId) p2SelectedId = fighters[1].id;
  updateVersusSessionBadge();
  updateSelectDisplay();
}

function buildRoster() {
  rosterNode.innerHTML = "";
  const champions = new Set(readPrefs().champions || []);
  fighters.forEach((fighter, index) => {
    const button = document.createElement("button");
    button.className = "fighter-card";
    button.type = "button";
    button.setAttribute("role", "option");
    button.setAttribute("aria-selected", "false");
    button.style.setProperty("--accent", fighter.color);
    const crownMarkup = champions.has(fighter.id) ? `<span class="champion-crown" title="Arcade Champion">★</span>` : "";
    button.innerHTML =
      `<span class="card-cursor cursor-p1">1P</span>${crownMarkup}<span class="card-cursor cursor-cpu">CPU</span>` +
      `<div class="card-head"><span class="portrait" aria-hidden="true">${fighter.initials}</span><strong>${fighter.name}</strong></div>` +
      `<div class="card-stats">${statRowMarkup("SPEED", fighter.stats.speed)}${statRowMarkup("POWER", fighter.stats.power)}${statRowMarkup("RHETORIC", fighter.stats.range)}</div>`;
    if (typeof document.createElement === "function") {
      const portraitCanvas = document.createElement("canvas");
      portraitCanvas.width = 144;
      portraitCanvas.height = 168;
      portraitCanvas.className = "roster-portrait";
      portraitCanvas.setAttribute("aria-hidden", "true");
      const ctx = portraitCanvas.getContext?.("2d");
      const head = button.querySelector?.(".card-head");
      const initialsNode = button.querySelector?.(".portrait");
      if (ctx && head && initialsNode && typeof head.replaceChild === "function") {
        drawLadderPortrait(portraitCanvas, fighter);
        rosterPortraitCanvases.set(fighter.id, portraitCanvas);
        head.replaceChild(portraitCanvas, initialsNode);
      }
    }
    button.addEventListener("click", (event) => {
      if (gameMode === "versus") {
        if (!p1Locked) {
          if (selectedId === fighter.id) {
            p1Locked = true;
            sound.select();
            updateSelectDisplay();
            if (typeof triggerShowcaseFlex === "function") triggerShowcaseFlex(1);
          } else {
            selectFighter(fighter.id, true, 1);
          }
        } else if (!p2Locked) {
          if (p2SelectedId === fighter.id) {
            p2Locked = true;
            sound.select();
            updateSelectDisplay();
            if (typeof triggerShowcaseFlex === "function") triggerShowcaseFlex(2);
            beginMatch();
          } else {
            selectFighter(fighter.id, true, 2);
          }
        }
      } else if ((gameMode === "quick" || gameMode === "training") && event?.shiftKey) {
        selectFighter(fighter.id, true, 2);
      } else {
        selectFighter(fighter.id, true, 1);
      }
    });
    rosterNode.appendChild(button);
    if (index === 0 && !selectedId) selectedId = fighter.id;
  });
  selectFighter(selectedId, false, 1);
}

function selectFighter(id, focusCard = false, slot = 1) {
  const fighter = fightersById.get(id);
  if (!fighter) return;
  if (focusCard) sound.select();
  if (slot === 2) {
    p2SelectedId = id;
  } else {
    selectedId = id;
    if (gameMode === "arcade") {
      const idx = fighters.findIndex((entry) => entry.id === id);
      p2SelectedId = fighters[(idx + 1) % fighters.length].id;
    }
  }
  updateSelectDisplay();
  if (focusCard && typeof triggerShowcaseFlex === "function") triggerShowcaseFlex(slot);
  const idx = fighters.findIndex((entry) => entry.id === id);
  if (focusCard && slot === 1 && rosterNode.children[idx]) rosterNode.children[idx].focus();
}

function showAnnouncer(headline = "ELEZIONI!", subline = tournament?.roundLabel || "ROUND 1", { ko = false, duration = 1.7 } = {}) {
  const label = announcer.querySelector?.("span");
  const strong = announcer.querySelector?.("strong");
  if (label) label.textContent = subline;
  if (strong) strong.textContent = headline;
  announcer.classList.toggle("ko-slam", ko);
  announcer.classList.remove("show");
  if (typeof announcer.offsetWidth !== "undefined") void announcer.offsetWidth;
  announcer.classList.add("show");
  announcerTimer = duration;
}

function disposeFighter(combatant) {
  clearSidestepGhosts(combatant);
  scene.remove(combatant.root);
  const geometries = new Set();
  const materials = new Set();
  const maps = new Set();
  combatant.root.traverse((part) => {
    if (!part.isMesh) return;
    if (part.geometry && !part.geometry.userData?.sharedAsset) geometries.add(part.geometry);
    const list = Array.isArray(part.material) ? part.material : [part.material];
    for (const entry of list) {
      if (!entry) continue;
      materials.add(entry);
      if (entry.map && !entry.map.userData?.sharedAsset) maps.add(entry.map);
      if (entry.normalMap && !entry.normalMap.userData?.sharedAsset) maps.add(entry.normalMap);
      if (entry.roughnessMap && !entry.roughnessMap.userData?.sharedAsset) maps.add(entry.roughnessMap);
    }
  });
  if (combatant.faceAtlas && !combatant.faceAtlas.userData?.sharedAsset) {
    maps.add(combatant.faceAtlas);
  }
  if (combatant.faceTextures) {
    for (const tex of Object.values(combatant.faceTextures)) {
      if (tex && !tex.userData?.sharedAsset) maps.add(tex);
    }
  }
  geometries.forEach((g) => g.dispose());
  maps.forEach((m) => m.dispose());
  materials.forEach((m) => m.dispose());
}

function showVersusScreen() {
  matchActive = false;
  victory = null;
  clearTimeout(versusTimeout);
  const isVersus = gameMode === "versus";
  const isSurvival = gameMode === "survival";
  const isQuick = gameMode === "quick";
  setStageMood(isSurvival ? Math.min(7, tournament?.currentStage || 0) : versusStageMood);
  (hudNode || document.querySelector("#hud")).classList.remove("active");
  ladderScreen.classList.add("hidden");
  continueScreen.classList.add("hidden");
  if (versusScreen) versusScreen.classList.remove("hidden");
  const p1 = fightersById.get(tournament.playerId);
  const p2 = fightersById.get(tournament.opponentId);
  const p1Name = document.querySelector("#vs-player-name");
  const p2Name = document.querySelector("#vs-opponent-name");
  const note = document.querySelector("#vs-mirror-note");
  const banterNode = document.querySelector("#vs-banter");
  if (p1Name) p1Name.textContent = `1P · ${p1.name}`;
  if (p2Name) p2Name.textContent = `${isVersus ? "2P" : "CPU"} · ${p2.name}`;
  if (note) {
    if (isSurvival) {
      const boutNum = (tournament.wins || 0) + 1;
      const hp = Math.round(tournament.currentHealth ?? 100);
      note.textContent = `SURVIVAL BOUT ${boutNum} · ${String(selectedDifficulty).toUpperCase()} · HP ${hp}%`;
    } else if (isQuick) {
      note.textContent = `QUICK MATCH · ${String(selectedDifficulty).toUpperCase()} · BEST OF ${(tournament.roundsToWin || 2) * 2 - 1}`;
    } else {
      const bestOf = (tournament.roundsToWin || 2) * 2 - 1;
      note.textContent = p1.id === p2.id
        ? `MIRROR MATCH · P2 IN ALTERNATE SUIT · BEST OF ${bestOf}`
        : `BEST OF ${bestOf} ROUNDS · FIRST TO ${tournament.roundsToWin || 2} WINS`;
    }
  }
  if (banterNode) {
    const banterText = typeof getPreFightBanter === "function" ? getPreFightBanter(p1, p2) : "";
    if (banterText) {
      banterNode.textContent = banterText;
      banterNode.classList.remove("hidden");
    } else {
      banterNode.textContent = "";
      banterNode.classList.add("hidden");
    }
  }
  const p1Canvas = document.querySelector("#vs-player-portrait");
  const p2Canvas = document.querySelector("#vs-opponent-portrait");
  if (p1Canvas) drawLadderPortrait(p1Canvas, p1);
  if (p2Canvas) drawLadderPortrait(p2Canvas, p2);
  sound.confirm();
  versusTimeout = setTimeout(startRound, isSurvival ? 1600 : 2000);
}

function beginMatch() {
  if (!selectedId || matchActive) return;
  clearTimeout(ladderTimeout);
  clearTimeout(versusTimeout);
  const fallbackOpp = fighters.find((f) => f.id !== selectedId)?.id || fighters[1].id;
  if (gameMode === "versus") {
    p1Locked = true;
    p2Locked = true;
    updateSelectDisplay();
    tournament = new VersusManager(selectedId, p2SelectedId || fighters[1].id, {
      roundsToWin: versusRoundsToWin
    });
  } else if (gameMode === "quick") {
    const oppId = p2SelectedId || fallbackOpp;
    tournament = typeof QuickMatchManager === "function"
      ? new QuickMatchManager(selectedId, oppId, { difficulty: selectedDifficulty, roundsToWin: 2 })
      : new VersusManager(selectedId, oppId);
  } else if (gameMode === "survival") {
    tournament = typeof SurvivalManager === "function"
      ? new SurvivalManager(selectedId, { difficulty: selectedDifficulty })
      : new TournamentManager(selectedId);
  } else if (gameMode === "training") {
    const dummyId = p2SelectedId || fallbackOpp;
    trainingState = typeof createTrainingState === "function"
      ? createTrainingState()
      : { dummyMode: "stand", inputHistory: [], lastTelemetry: "", idleTimer: 0, attackTimer: 1.2, maxHistory: 10 };
    tournament = {
      playerId: selectedId,
      opponentId: dummyId,
      currentStage: 0,
      roundsToWin: 0,
      roundWins: { player: 0, cpu: 0 },
      totalScore: 0,
      winStreak: 0,
      roundLabel: "TRAINING",
      recordRound: () => "round",
      retry() {}
    };
  } else {
    tournament = new TournamentManager(selectedId, { shuffle: shuffleLadder });
  }
  tournamentStartedAt = performance.now();
  selectScreen.classList.add("hidden");
  const prefersReducedMotion = Boolean(
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches
  );
  if (vsFlashNode && !prefersReducedMotion) {
    vsFlashNode.classList.remove("hidden", "active");
    void vsFlashNode.offsetWidth;
    vsFlashNode.classList.add("active");
    setTimeout(() => vsFlashNode.classList.add("hidden"), 420);
  } else if (vsFlashNode) {
    vsFlashNode.classList.add("hidden");
    vsFlashNode.classList.remove("active");
  }
  if (gameMode === "training") startRound();
  else if (gameMode === "versus" || gameMode === "quick" || gameMode === "survival") showVersusScreen();
  else showLadder();
}

function setStageMood(stage) {
  if (typeof atmosphere !== "undefined") {
    atmosphere.applyStage(stage + 1);
    return;
  }
  const mood = stage < 3
    ? { background: "#4b5267", sky: "#d7e5ff", ground: "#3d3442", ambient: 1.1, key: "#fff3d4", intensity: 210, rim: "#a7c6ff" }
    : stage < 6
      ? { background: "#5c3440", sky: "#ffd39b", ground: "#422332", ambient: 0.8, key: "#ffc278", intensity: 220, rim: "#e68165" }
      : { background: "#290f22", sky: "#9a5260", ground: "#160c19", ambient: 0.55, key: "#ff6654", intensity: 230, rim: "#ffb56b" };
  scene.background.set(mood.background);
  scene.fog.color.set(mood.background);
  ambientLight.color.set(mood.sky);
  ambientLight.groundColor.set(mood.ground);
  ambientLight.intensity = mood.ambient;
  keyLight.color.set(mood.key);
  keyLight.intensity = mood.intensity;
  rimLight.color.set(mood.rim);
}

function drawLadderPortrait(canvas, fighter, options) {
  if (typeof drawFighterPortrait === "function") {
    drawFighterPortrait(canvas, fighter, options);
  }
}

function refreshAllVisiblePortraits() {
  for (const [id, canvas] of rosterPortraitCanvases.entries()) {
    const f = fightersById.get(id);
    if (f && canvas) drawLadderPortrait(canvas, f);
  }
  if (player?.definition) {
    drawLadderPortrait(playerHudPortrait, player.definition);
    drawLadderPortrait(document.querySelector("#pause-portrait"), player.definition);
  }
  if (opponent?.definition) {
    drawLadderPortrait(opponentHudPortrait, opponent.definition, { mirror: true });
  }
  if (tournament) {
    const p1 = fightersById.get(tournament.playerId);
    const p2 = fightersById.get(tournament.opponentId);
    if (p1) {
      drawLadderPortrait(document.querySelector("#ladder-player-portrait"), p1);
      drawLadderPortrait(document.querySelector("#vs-player-portrait"), p1);
    }
    if (p2) {
      drawLadderPortrait(document.querySelector("#ladder-opponent-portrait"), p2);
      drawLadderPortrait(document.querySelector("#vs-opponent-portrait"), p2);
    }
  }
}

function showLadder() {
  matchActive = false;
  victory = null;
  clearTimeout(ladderTimeout);
  matchCheckpoint = { totalScore: tournament.totalScore, winStreak: tournament.winStreak };
  setStageMood(tournament.currentStage);
  document.querySelector("#hud").classList.remove("active");
  continueScreen.classList.add("hidden");
  ladderScreen.classList.remove("hidden");
  document.querySelector("#ladder-title").textContent = tournament.currentStage === 7 ? "FINAL BOSS: PALAZZO CHIGI" : `STAGE ${tournament.currentStage + 1}`;
  document.querySelector("#ladder-summary").textContent = `Score ${tournament.totalScore} · Win streak ${tournament.winStreak} · Best of 3`;
  const list = document.querySelector("#ladder-list");
  list.replaceChildren();
  for (let index = tournament.ladder.length - 1; index >= 0; index -= 1) {
    const item = document.createElement("li");
    const locked = index > tournament.currentStage;
    const silhouette = document.createElement("span");
    silhouette.className = "ladder-silhouette";
    silhouette.setAttribute("aria-hidden", "true");
    item.appendChild(silhouette);
    const label = document.createElement("span");
    label.className = "ladder-stage-name";
    const stage = index === 7 ? "FINAL BOSS: PALAZZO CHIGI" : `STAGE ${index + 1}`;
    label.textContent = `${stage} · ${locked ? "???" : fightersById.get(tournament.ladder[index]).name}`;
    item.appendChild(label);
    if (index === tournament.currentStage) item.className = "current";
    else if (locked) item.className = "locked";
    else {
      item.className = "completed";
      const stamp = document.createElement("span");
      stamp.className = "ladder-stamp";
      stamp.textContent = "ELETTO / DEFEATED";
      item.appendChild(stamp);
    }
    list.appendChild(item);
  }
  const chosen = fightersById.get(tournament.playerId);
  const rival = fightersById.get(tournament.opponentId);
  document.querySelector("#ladder-player-name").textContent = chosen.name;
  document.querySelector("#ladder-opponent-name").textContent = rival.name;
  const banterNode = document.querySelector("#ladder-banter");
  if (banterNode) {
    const banterText = typeof getPreFightBanter === "function" ? getPreFightBanter(chosen, rival) : "";
    if (banterText) {
      banterNode.textContent = banterText;
      banterNode.classList.remove("hidden");
    } else {
      banterNode.textContent = "";
      banterNode.classList.add("hidden");
    }
  }
  drawLadderPortrait(document.querySelector("#ladder-player-portrait"), chosen);
  drawLadderPortrait(document.querySelector("#ladder-opponent-portrait"), rival);
  document.querySelector("#next-stage-button").focus();
  ladderTimeout = setTimeout(startRound, 3000);
}

function clearProjectiles() {
  for (let i = ballots.length - 1; i >= 0; i -= 1) {
    if (!ballots[i].projectile) continue;
    const ballot = ballots[i];
    scene.remove(ballot.mesh);
    ballot.mesh.traverse((part) => {
      if (!part.isMesh) return;
      if (typeof ballotGeometry === "undefined" || part.geometry !== ballotGeometry) {
        part.geometry.dispose();
      }
      if (typeof ballotMaterialCache === "undefined" || ballotMaterialCache.get(ballot.color) !== part.material) {
        part.material.dispose();
      }
    });
    ballots.splice(i, 1);
  }
}

function clearCombatEffects() {
  clearProjectiles();
  clearSidestepGhosts();
  for (const particle of particles) {
    scene.remove(particle.mesh);
    if (typeof burstGeometry === "undefined" || particle.mesh.geometry !== burstGeometry) {
      particle.mesh.geometry.dispose();
    }
    if (typeof burstMaterialCache === "undefined" || burstMaterialCache.get(particle.color) !== particle.mesh.material) {
      particle.mesh.material.dispose();
    }
  }
  particles.length = 0;
  for (const effect of impactEffects) {
    scene.remove(effect.mesh);
    effect.mesh.material.dispose();
  }
  impactEffects.length = 0;
  for (const callout of callouts) callout.element.remove();
  callouts.length = 0;
  if (typeof clearSwooshTrails === "function" && typeof scene !== "undefined") clearSwooshTrails(scene);
  if (typeof clearFloorDust === "function" && typeof scene !== "undefined") clearFloorDust(scene);
  if (typeof superFreeze !== "undefined" && superFreeze?.reset) superFreeze.reset();
  if (typeof hideSuperFreezeBanner === "function") hideSuperFreezeBanner();
  announcerTimer = 0;
  announcer.classList.remove("show", "ko-slam");
  toastTimer = 0;
  toast.classList.remove("show");
}

function startRound() {
  if (!tournament || matchActive) return;
  clearTimeout(ladderTimeout);
  clearTimeout(versusTimeout);
  ladderTimeout = null;
  versusTimeout = null;
  if (typeof clearShowcaseFighters === "function") clearShowcaseFighters();
  if (typeof clearVictoryQuote === "function") clearVictoryQuote();
  clearCombatEffects();
  clearInputs();
  arena.resetProps();
  if (typeof tenSecondBellRung !== "undefined") tenSecondBellRung = false;
  const isVersus = typeof gameMode !== "undefined" && gameMode === "versus";
  const isQuick = typeof gameMode !== "undefined" && gameMode === "quick";
  const isSurvival = typeof gameMode !== "undefined" && gameMode === "survival";
  const isTraining = typeof gameMode !== "undefined" && gameMode === "training";
  const useCustomMood = isVersus || isQuick || isTraining;
  const stageIdxForMood = useCustomMood
    ? versusStageMood
    : isSurvival
      ? Math.min(7, tournament.currentStage || 0)
      : tournament.currentStage;
  sound.setTrack?.(stageIdxForMood >= 6 ? "boss" : "chamber");
  sound.setUrgency?.(false);
  sound.confirm();
  sound.bell?.("start");
  sound.startMatch();
  const neutralDifficulty = { stage: 0, reaction: 0, block: 0, sidestep: 0, speed: 1, combo: 1, launcher: 0, special: 0, damage: 1, health: 100 };
  const difficulty = (isVersus || isTraining)
    ? neutralDifficulty
    : (isQuick || isSurvival)
      ? (typeof tournament.getDifficulty === "function"
        ? tournament.getDifficulty()
        : (typeof difficultyForPreset === "function" ? difficultyForPreset(selectedDifficulty) : difficultyForStage(3)))
      : difficultyForStage(tournament.currentStage);
  const mirrorMatch = (isVersus || isQuick || isTraining) && tournament.playerId === tournament.opponentId;
  const p1RingColor = isVersus ? "#ff5a36" : null;
  const p2RingColor = isVersus ? "#48b8ff" : null;
  const wantBossAura = !isVersus && !isTraining && !isQuick && !isSurvival && tournament.currentStage === 7;
  const canReuseFighters = Boolean(
    player &&
    opponent &&
    fightersInMatch.length === 2 &&
    player.definition?.id === tournament.playerId &&
    opponent.definition?.id === tournament.opponentId &&
    Boolean(player.altSuit) === false &&
    Boolean(opponent.altSuit) === mirrorMatch &&
    (player.ringColor || null) === p1RingColor &&
    (opponent.ringColor || null) === p2RingColor &&
    Boolean(opponent.root?.getObjectByName?.("bossAura")) === wantBossAura
  );
  const carryMeter = Boolean(
    !isTraining &&
    canReuseFighters &&
    tournament?.roundWins &&
    (tournament.roundWins.player + tournament.roundWins.cpu) > 0
  );
  if (canReuseFighters) {
    resetCombatantForRound(player, -2.7, 0.25, 1, null, { carryMeter });
    resetCombatantForRound(opponent, 2.7, -0.15, -1, difficulty, { carryMeter });
  } else {
    if (fightersInMatch.length) {
      fightersInMatch.forEach(disposeFighter);
      fightersInMatch.length = 0;
    }
    player = createCombatant(fightersById.get(tournament.playerId), -2.7, 0.25, 1, true, {
      ringColor: p1RingColor
    });
    opponent = createCombatant(fightersById.get(tournament.opponentId), 2.7, -0.15, -1, false, {
      altSuit: mirrorMatch,
      ringColor: p2RingColor
    });
    opponent.health = opponent.maxHealth = difficulty.health;
    opponent.difficulty = difficulty;
    if (wantBossAura) {
      const aura = new THREE.Mesh(
        new THREE.SphereGeometry(0.9, 8, 6),
        new THREE.MeshBasicMaterial({ color: "#ffd353", transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })
      );
      aura.name = "bossAura";
      aura.scale.set(0.8, 1.65, 0.65);
      aura.position.y = 1.25;
      opponent.root.add(aura);
    }
    fightersInMatch.push(player, opponent);
  }
  if (isSurvival && typeof tournament.currentHealth === "number") {
    player.health = clamp(tournament.currentHealth, 1, player.maxHealth || 100);
  }
  if (isTraining) {
    player.superMeter = 100;
    opponent.superMeter = 100;
    if (!trainingState && typeof createTrainingState === "function") trainingState = createTrainingState();
  }
  if (typeof syncRoundOrbs === "function") {
    syncRoundOrbs(isTraining ? 0 : isSurvival ? 1 : (tournament.roundsToWin || 2));
  }
  updateComboBadge(player);
  updateComboBadge(opponent);
  elapsed = isTraining ? Infinity : isVersus ? versusRoundTimer : 60;
  matchOver = false;
  matchActive = true;
  koSlowMo = 0;
  updateTouchVisibility();
  victory = null;
  hitStop = 0;
  const playerPct = clamp((player.health / (player.maxHealth || 100)) * 100, 0, 100);
  const oppPct = clamp((opponent.health / (opponent.maxHealth || 100)) * 100, 0, 100);
  playerTrailNode.style.transition = "none";
  playerTrailNode.style.width = `${playerPct}%`;
  void playerTrailNode.offsetWidth;
  playerTrailNode.style.transition = "";
  opponentTrailNode.style.transition = "none";
  opponentTrailNode.style.width = `${oppPct}%`;
  void opponentTrailNode.offsetWidth;
  opponentTrailNode.style.transition = "";
  selectScreen.classList.add("hidden");
  ladderScreen.classList.add("hidden");
  if (typeof versusScreen !== "undefined" && versusScreen) versusScreen.classList.add("hidden");
  continueScreen.classList.add("hidden");
  resultScreen.classList.add("hidden");
  resultScreen.classList.remove("versus-result");
  document.querySelector("#hud").classList.add("active");
  drawLadderPortrait(playerHudPortrait, player.definition);
  drawLadderPortrait(opponentHudPortrait, opponent.definition, { mirror: true });
  document.querySelector("#player-name").textContent = player.definition.name;
  document.querySelector("#opponent-name").textContent =
    `${opponent.definition.name}${wantBossAura ? " · BOSS" : ""}`;
  const oppTag = document.querySelector("#opponent-tag");
  const p1Label = document.querySelector("#player-health-label");
  const oppLabel = document.querySelector("#opponent-health-label");
  if (oppTag) oppTag.textContent = isVersus ? "2P" : isTraining ? "DUMMY" : "CPU";
  if (p1Label) p1Label.textContent = isVersus ? "CONSENSO 1P" : "CONSENSO";
  if (oppLabel) oppLabel.textContent = isVersus ? "CONSENSO 2P" : isTraining ? "DUMMY HP" : "APPROVAZIONE";
  const spKeyLabel = typeof keyLabel === "function" ? keyLabel("special", "L") : "L";
  if (playerSuperBadge) playerSuperBadge.textContent = isVersus ? "SPECIAL READY [R]" : `SPECIAL READY [${spKeyLabel}]`;
  if (opponentSuperBadge) opponentSuperBadge.textContent = isVersus ? "SPECIAL READY [L / N6]" : "SPECIAL READY";
  const stagePreset = atmosphere.applyStage(stageIdxForMood + 1);
  (editionNode || document.querySelector(".edition")).innerHTML = isVersus
    ? `2P LOCAL VERSUS <span>•</span> ${stagePreset.label}`
    : isQuick
      ? `QUICK MATCH <span>•</span> ${stagePreset.label}`
      : isSurvival
        ? `SURVIVAL BOUT ${(tournament.wins || 0) + 1} <span>•</span> ${stagePreset.label}`
        : isTraining
          ? `TRAINING DOJO <span>•</span> ${stagePreset.label}`
          : `STAGE ${tournament.currentStage + 1}/8 <span>•</span> ${stagePreset.label}`;
  toast.textContent = isVersus
    ? `1P: [R] ${player.definition.special.toUpperCase()} · 2P: [L/NUM6] ${opponent.definition.special.toUpperCase()}`
    : `SIGNATURE: ${player.definition.special.toUpperCase()}  ·  BUILD 100% & PRESS ${spKeyLabel}`;
  updateHealthDisplay();
  if (typeof updateTrainingHud === "function") updateTrainingHud();
  if (typeof updateHintStrip === "function") updateHintStrip();
  showAnnouncer(isTraining ? "TRAINING LAB!" : "ELEZIONI!", isTraining ? "FREE PRACTICE" : (tournament?.roundLabel || "ROUND 1"));
}

function setPaused(paused) {
  if (paused && (!matchActive || !player)) return;
  if (paused === isPaused) return;
  if (paused) {
    pausedAnimations = (stageElement.getAnimations?.({ subtree: true }) || [])
      .filter((animation) => animation.playState === "running");
    pausedAnimations.forEach((animation) => animation.pause());
  }
  isPaused = paused;
  if (typeof sound !== "undefined") sound.setPaused?.(paused);
  clearInputs();
  updateTouchVisibility();
  if (typeof updateTrainingHud === "function") updateTrainingHud();
  if (typeof updateHintStrip === "function") updateHintStrip();
  stageElement.classList.toggle("paused", paused);
  if (!paused) {
    pausedAnimations.forEach((animation) => animation.play());
    pausedAnimations = [];
  }
  pauseScreen.classList.toggle("hidden", !paused);
  pauseButton.setAttribute("aria-expanded", String(paused));
  if (paused) {
    const isVersus = typeof gameMode !== "undefined" && gameMode === "versus" && opponent;
    drawLadderPortrait(document.querySelector("#pause-portrait"), player.definition);
    document.querySelector("#pause-fighter-name").textContent = isVersus
      ? `1P ${player.definition.name} vs 2P ${opponent.definition.name}`
      : player.definition.name;
    document.querySelector("#pause-signature").textContent = isVersus
      ? `1P [R]: ${player.definition.special} · 2P [L/N6]: ${opponent.definition.special}`
      : `Signature: ${player.definition.special}`;

    refreshPauseMoveList();
    document.querySelector("#resume-button").focus();
  } else if (matchActive) pauseButton.focus();
}

function refreshPauseMoveList() {
  if (!player) return;
  const isVersus = typeof gameMode !== "undefined" && gameMode === "versus" && opponent;
  const controlsTitle = document.querySelector("#controls-title");
  const combosTitle = document.querySelector("#combos-title");
  const controlsList = document.querySelector("#pause-controls-list");
  const combosList = document.querySelector("#pause-combos-list");
  const keybindsRow = document.querySelector("#pause-keybinds-row");
  if (keybindsRow) keybindsRow.classList.toggle("hidden", Boolean(isVersus));
  const p1Cmd = typeof getCommandNormal === "function" ? getCommandNormal(player.definition?.id) : null;
  const p2Cmd = isVersus && typeof getCommandNormal === "function" ? getCommandNormal(opponent.definition?.id) : null;
  if (!controlsTitle || !combosTitle || !controlsList || !combosList) return;
  if (isVersus) {
    controlsTitle.textContent = "PLAYER 1 (LEFT SIDE)";
    controlsList.innerHTML =
      `<div><dt><kbd>A</kbd> / <kbd>D</kbd></dt><dd>Walk / Back Guard</dd></div>` +
      `<div><dt><kbd>W</kbd><kbd>W</kbd> / <kbd>S</kbd><kbd>S</kbd></dt><dd>Sidestep (double-tap) / Crouch</dd></div>` +
      `<div><dt><kbd>F</kbd> / <kbd>G</kbd></dt><dd>Left Punch / Right Punch</dd></div>` +
      `<div><dt><kbd>C</kbd> / <kbd>V</kbd></dt><dd>Left Kick / Right Kick</dd></div>` +
      `<div><dt><kbd>S+G</kbd> / <kbd>T</kbd></dt><dd>Launcher (Fwd+<kbd>F</kbd> Parry)</dd></div>` +
      (p1Cmd ? `<div><dt>Fwd+<kbd>G</kbd></dt><dd>${p1Cmd.name}${p1Cmd.armor ? " (Armor)" : ""}</dd></div>` : "") +
      `<div><dt><kbd>E</kbd> / <kbd>R</kbd></dt><dd>Grab / Special (Block+<kbd>R</kbd> Guard Cancel 50%)</dd></div>`;
    combosTitle.textContent = "PLAYER 2 (RIGHT SIDE / NUMPAD)";
    combosList.innerHTML =
      `<div><dt><kbd>←</kbd> / <kbd>→</kbd></dt><dd>Walk / Back Guard</dd></div>` +
      `<div><dt><kbd>↑</kbd><kbd>↑</kbd> / <kbd>↓</kbd><kbd>↓</kbd></dt><dd>Sidestep (double-tap) / Crouch</dd></div>` +
      `<div><dt><kbd>J</kbd>/<kbd>N4</kbd> · <kbd>K</kbd>/<kbd>N5</kbd></dt><dd>Left Punch / Right Punch</dd></div>` +
      `<div><dt><kbd>N</kbd>/<kbd>N1</kbd> · <kbd>M</kbd>/<kbd>N2</kbd></dt><dd>Left Kick / Right Kick</dd></div>` +
      `<div><dt><kbd>↓+K</kbd> / <kbd>O</kbd></dt><dd>Launcher (Fwd+<kbd>J</kbd> Parry)</dd></div>` +
      (p2Cmd ? `<div><dt>Fwd+<kbd>K</kbd></dt><dd>${p2Cmd.name}${p2Cmd.armor ? " (Armor)" : ""}</dd></div>` : "") +
      `<div><dt><kbd>I</kbd>/<kbd>N9</kbd> · <kbd>L</kbd>/<kbd>N6</kbd></dt><dd>Grab / Special (50% Guard Cancel)</dd></div>`;
    if (typeof pauseVersusCombos !== "undefined" && pauseVersusCombos) {
      pauseVersusCombos.innerHTML =
        `COMBOS (BOTH PLAYERS): LP→LP→RP (Knockdown) · LP→RP→RK (Roundhouse) · LK→RK→RK (Heel Drop) · LP→LP→Launch (Juggle) · RP→RP→Special (Finisher)`;
      pauseVersusCombos.classList.remove("hidden");
    }
  } else {
    const k = (action, fallback) => (typeof keyLabel === "function" ? keyLabel(action, fallback) : fallback);
    const kL = k("left", "A");
    const kR = k("right", "D");
    const kU = k("up", "W");
    const kD = k("down", "S");
    const kLP = k("punchL", "U");
    const kRP = k("punchR", "I");
    const kLK = k("kickL", "J");
    const kRK = k("kickR", "K");
    const kGr = k("grab", "H");
    const kSp = k("special", "L");
    controlsTitle.textContent = "UNIVERSAL CONTROLS";
    controlsList.innerHTML =
      `<div><dt><kbd>${kL}</kbd> / <kbd>${kR}</kbd></dt><dd>Walk</dd></div>` +
      `<div><dt><kbd>${kU}</kbd><kbd>${kU}</kbd> / <kbd>${kD}</kbd><kbd>${kD}</kbd></dt><dd>3D sidestep</dd></div>` +
      `<div><dt>Hold back</dt><dd>Standing guard (<kbd>${kD}</kbd>+back low)</dd></div>` +
      `<div><dt>Forward + <kbd>${kLP}</kbd></dt><dd>Timed parry</dd></div>` +
      `<div><dt><kbd>${kGr}</kbd> / <kbd>${kLP}+${kLK}</kbd></dt><dd>Throw / Throw Break</dd></div>` +
      `<div><dt>Block + <kbd>${kSp}</kbd></dt><dd>Guard Cancel (50% Meter)</dd></div>` +
      `<div><dt><kbd>${kD}+${kRP}</kbd></dt><dd>Launcher</dd></div>`;
    combosTitle.textContent = "COMBO STRINGS";
    combosList.innerHTML =
      (p1Cmd ? `<div><dt>Fwd + <kbd>${kRP}</kbd></dt><dd>${p1Cmd.name} — ${p1Cmd.description || "Command Normal"}</dd></div>` : "") +
      `<div><dt><kbd>${kLP}</kbd> → <kbd>${kLP}</kbd> → <kbd>${kRP}</kbd></dt><dd>1-2-Straight Knockdown</dd></div>` +
      `<div><dt><kbd>${kLP}</kbd> → <kbd>${kRP}</kbd> → <kbd>${kRK}</kbd></dt><dd>Parliamentary Roundhouse</dd></div>` +
      `<div><dt><kbd>${kLK}</kbd> → <kbd>${kRK}</kbd> → <kbd>${kRK}</kbd></dt><dd>Double Kick Filibuster</dd></div>` +
      `<div><dt><kbd>${kLP}</kbd> → <kbd>${kLP}</kbd> → <kbd>${kD}+${kRP}</kbd></dt><dd>Jab-to-Launcher Juggle Starter</dd></div>` +
      `<div><dt><kbd>${kRP}</kbd> → <kbd>${kRP}</kbd> → <kbd>${kSp}</kbd></dt><dd>Signature Special Finisher</dd></div>`;
    if (typeof pauseVersusCombos !== "undefined" && pauseVersusCombos) {
      pauseVersusCombos.classList.add("hidden");
    }
  }
}

function restartMatch() {
  const isNonArcade = typeof gameMode !== "undefined" && gameMode !== "arcade";
  if (!isPaused || !tournament || (!matchCheckpoint && !isNonArcade)) return;
  if (typeof gameMode !== "undefined" && gameMode === "training" && typeof resetTrainingPositions === "function") {
    setPaused(false);
    resetTrainingPositions();
    pauseButton.focus();
    return;
  }
  tournament.roundWins = { player: 0, cpu: 0 };
  if (matchCheckpoint) {
    tournament.totalScore = matchCheckpoint.totalScore;
    tournament.winStreak = matchCheckpoint.winStreak;
  }
  matchActive = false;
  setPaused(false);
  startRound();
  pauseButton.focus();
}

function returnToTitleScreen(targetMode = null) {
  clearTimeout(ladderTimeout);
  ladderTimeout = null;
  if (typeof versusTimeout !== "undefined") {
    clearTimeout(versusTimeout);
    versusTimeout = null;
  }
  clearInterval(continueInterval);
  continueInterval = null;
  continueDeadline = 0;
  if (typeof clearVictoryQuote === "function") clearVictoryQuote();
  clearInputs();
  sound.stopMatch();
  sound.setUrgency?.(false);
  matchActive = false;
  matchOver = false;
  setPaused(false);
  updateTouchVisibility();
  clearCombatEffects();
  victory = null;
  hitStop = 0;
  if (typeof koSlowMo !== "undefined") koSlowMo = 0;
  shake = 0;
  cameraTilt = 0;
  elapsed = 60;
  tournamentStartedAt = 0;
  matchCheckpoint = null;
  resultScreen.classList.add("hidden");
  resultScreen.classList.remove("versus-result");
  ladderScreen.classList.add("hidden");
  if (typeof versusScreen !== "undefined" && versusScreen) versusScreen.classList.add("hidden");
  if (typeof trainingHud !== "undefined" && trainingHud) trainingHud.classList.add("hidden");
  if (typeof hintStrip !== "undefined" && hintStrip) hintStrip.classList.add("hidden");
  if (typeof trainingState !== "undefined") trainingState = null;
  continueScreen.classList.add("hidden");
  selectScreen.classList.remove("hidden");
  document.querySelector("#hud").classList.remove("active");
  fightersInMatch.forEach(disposeFighter);
  fightersInMatch.length = 0;
  if (typeof arena !== "undefined" && arena.resetProps) arena.resetProps();
  player = null;
  opponent = null;
  document.querySelector("#player-combo").classList.add("hidden");
  document.querySelector("#cpu-combo").classList.add("hidden");
  tournament = null;
  if (typeof p1Locked !== "undefined") p1Locked = false;
  if (typeof p2Locked !== "undefined") p2Locked = false;
  if (typeof targetMode === "string" && typeof setGameMode === "function") setGameMode(targetMode);
  else if (typeof updateSelectDisplay === "function") updateSelectDisplay();
  if (typeof atmosphere !== "undefined") {
    atmosphere.applyStage(1);
    document.querySelector(".edition").innerHTML = `LIVE FROM THE CHAMBER <span>•</span> ROUND 1`;
  } else {
    scene.background.set("#33243b");
    scene.fog.color.set("#33243b");
    ambientLight.color.set("#b5a5bf");
    ambientLight.groundColor.set("#1a1424");
    ambientLight.intensity = 0.7;
    keyLight.color.set("#ffe1a0");
    keyLight.intensity = 190;
    rimLight.color.set("#788fce");
  }
  cameraRig.set(0, 7.4, 17.4);
  cameraTarget.set(0, 1.5, -0.5);
  camera.position.copy(cameraRig);
  camera.lookAt(cameraTarget);
  buildRoster();
  rosterNode.querySelector(".selected").focus();
}

function updateHealthDisplay() {
  if (!player || !opponent) return;
  const playerHealth = clamp(player.health / (player.maxHealth || 100) * 100, 0, 100);
  const opponentHealth = clamp(opponent.health / (opponent.maxHealth || 100) * 100, 0, 100);
  playerHealthNode.style.width = `${playerHealth}%`;
  opponentHealthNode.style.width = `${opponentHealth}%`;
  playerHealthNode.classList.toggle("low", playerHealth <= 25);
  opponentHealthNode.classList.toggle("low", opponentHealth <= 25);
  playerTrailNode.style.width = `${playerHealth}%`;
  opponentTrailNode.style.width = `${opponentHealth}%`;
  (playerPercentNode || document.querySelector("#player-percent")).textContent = `${Math.ceil(playerHealth)}%`;
  (opponentPercentNode || document.querySelector("#opponent-percent")).textContent = `${Math.ceil(opponentHealth)}%`;

  if (playerOrbsNode && opponentOrbsNode && tournament?.roundWins) {
    [...playerOrbsNode.children].forEach((orb, idx) => orb.classList.toggle("won", idx < tournament.roundWins.player));
    [...opponentOrbsNode.children].forEach((orb, idx) => orb.classList.toggle("won", idx < tournament.roundWins.cpu));
  }

  if (playerSuperFill && opponentSuperFill) {
    const playerMeter = clamp(player.superMeter ?? 0, 0, 100);
    const opponentMeter = clamp(opponent.superMeter ?? 0, 0, 100);
    const playerReady = canUseSpecial(player);
    const opponentReady = canUseSpecial(opponent);
    playerSuperFill.style.width = `${playerMeter}%`;
    opponentSuperFill.style.width = `${opponentMeter}%`;
    playerSuperPercent.textContent = `${Math.floor(playerMeter)}%`;
    opponentSuperPercent.textContent = `${Math.floor(opponentMeter)}%`;
    playerSuperTrack.classList.toggle("ready", playerReady);
    playerSuperBadge.classList.toggle("ready", playerReady);
    opponentSuperTrack.classList.toggle("ready", opponentReady);
    opponentSuperBadge.classList.toggle("ready", opponentReady);
    if (touchSpecialButton) touchSpecialButton.classList.toggle("ready", playerReady);
  }

  const syncHudPortraitFrame = (frame, combatant, isWinner) => {
    if (!frame || !combatant) return;
    const isKo = combatant.health <= 0;
    const isHit = !isKo && (combatant.reactionTime > 0 || combatant.airborne);
    const isSpecial = !isKo && !isHit && canUseSpecial(combatant);
    frame.classList.toggle("is-ko", isKo);
    frame.classList.toggle("is-hit", isHit);
    frame.classList.toggle("is-special", isSpecial);
    frame.classList.toggle("is-victory", Boolean(isWinner));
  };
  syncHudPortraitFrame(playerHudFrame, player, victory?.winner === player);
  syncHudPortraitFrame(opponentHudFrame, opponent, victory?.winner === opponent);

  timerNode.textContent = Number.isFinite(elapsed) ? `${Math.ceil(elapsed)}` : "∞";
  const isTraining = typeof gameMode !== "undefined" && gameMode === "training";
  const isSurvival = typeof gameMode !== "undefined" && gameMode === "survival";
  (roundStatusNode || document.querySelector("#round-status")).textContent = isTraining
    ? "TRAINING LAB · ∞"
    : isSurvival
      ? `${tournament.roundLabel} · WINS ${tournament.wins || 0}`
      : `${tournament.roundLabel} · ${tournament.roundWins.player}–${tournament.roundWins.cpu}`;
}

function announceSpecial(combatant) {
  toast.textContent = `${combatant.definition.special.toUpperCase()}!`;
  toast.classList.add("show");
  toastTimer = 2.4;
  if (combatant.definition.quip) spawnCallout(combatant.definition.quip, combatant.x, combatant.y + 2.5, combatant.z);
}

function spawnCallout(text, x, y, z) {
  const point = new THREE.Vector3(x, y, z).project(camera);
  const rect = renderer.domElement.getBoundingClientRect();
  const element = document.createElement("span");
  element.className = "comic-callout";
  element.textContent = text;
  element.style.left = `${(point.x * 0.5 + 0.5) * rect.width}px`;
  element.style.top = `${(-point.y * 0.5 + 0.5) * rect.height}px`;
  calloutLayer.appendChild(element);
  callouts.push({ element, life: 0.95 });
}

function spawnBallot(x, y, z, direction, color = "#f4ecd8", scale = 1, properties = {}) {
  let group;
  if (properties.projectile &&
      typeof createSpecialProjectileVisual === "function" &&
      (properties.kind === "dossier" || properties.kind === "palette" || properties.kind === "decree")) {
    group = createSpecialProjectileVisual(properties.kind, color, scale);
  } else {
    group = new THREE.Group();
    const geo = typeof ballotGeometry !== "undefined"
      ? ballotGeometry
      : new THREE.PlaneGeometry(0.28, 0.19);
    const mat = typeof getBallotMaterial === "function"
      ? getBallotMaterial(color)
      : new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide });
    const paper = new THREE.Mesh(geo, mat);
    paper.scale.set(scale, scale, 1);
    group.add(paper);
  }
  group.position.set(x, y, z);
  scene.add(group);
  ballots.push({
    mesh: group,
    vx: direction * (properties.projectile ? 7 : random(1.6, 3.4)),
    vy: properties.projectile ? 0 : random(-0.1, 1.4),
    vz: properties.projectile ? 0 : random(-0.7, 0.7),
    spin: properties.groundWave ? 1.0 : properties.kind === "palette" ? 0.5 : random(-5, 5),
    life: properties.projectile ? 1.5 : 4.2,
    projectile: Boolean(properties.projectile),
    kind: properties.kind,
    damage: properties.damage,
    launch: properties.launch,
    unblockable: properties.unblockable,
    special: properties.special,
    limb: properties.limb,
    high: properties.high,
    low: properties.low,
    height: properties.height,
    wideZ: properties.wideZ,
    groundWave: Boolean(properties.groundWave),
    owner: properties.owner,
    color
  });
}

function spawnBurst(combatant, color = "#f4c96b", count = 12) {
  const geo = typeof burstGeometry !== "undefined" ? burstGeometry : null;
  const mat = typeof getBurstMaterial === "function" ? getBurstMaterial(color) : null;
  for (let i = 0; i < count; i += 1) {
    const size = random(0.035, 0.09);
    const mesh = new THREE.Mesh(
      geo || new THREE.IcosahedronGeometry(size, 0),
      mat || new THREE.MeshBasicMaterial({ color })
    );
    if (geo) mesh.scale.setScalar(size);
    mesh.position.set(combatant.x, combatant.y + 1.2, combatant.z);
    scene.add(mesh);
    particles.push({
      mesh,
      color,
      vx: random(-2.5, 2.5),
      vy: random(0.5, 3.8),
      vz: random(-1.6, 1.6),
      life: random(0.3, 0.75)
    });
  }
}

function spawnImpact(point, { launch = false, counter = false, special = false, blocked = false, ko = false, direction = 1 } = {}) {
  const highDrama = !blocked && (launch || counter || special || ko);
  const colors = blocked
    ? ["#38c8ff", "#7ff6ff", "#e2ffff"]
    : ko
      ? ["#ff263c", "#ff9424", "#ffe86b"]
      : special || counter
        ? ["#ff3045", "#ff9e24", "#ffe46b"]
        : launch
          ? ["#ff4a42", "#ffd24d", "#ff9c38"]
          : ["#ffd84d", "#ff9b19", "#fff29e"];
  const count = ko ? 32 : highDrama ? 18 : 14;
  const duration = ko ? 0.52 : highDrama ? 0.34 : 0.25;

  for (let i = 0; i < count; i += 1) {
    const isLine = i % 2 === 1;
    const material = new THREE.MeshBasicMaterial({
      color: colors[i % colors.length],
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false
    });
    const mesh = new THREE.Mesh(isLine ? lineSparkGeometry : sparkGeometry, material);
    mesh.position.copy(point);
    const phi = random(0, Math.PI * 2);
    const elevation = random(-0.65, 0.95);
    const speed = ko ? random(5.5, 11.5) : highDrama ? random(4.2, 8.8) : random(3.4, 6.8);
    const velocity = new THREE.Vector3(
      Math.cos(phi) * speed * 0.85 + direction * random(0.8, 2.8),
      elevation * speed + random(0.4, 2.2),
      Math.sin(phi) * speed * 0.72
    );
    const baseScale = isLine
      ? new THREE.Vector3(random(0.8, 1.35), random(1.1, 2.2), random(0.8, 1.35))
      : new THREE.Vector3(random(0.85, 1.5), random(0.85, 1.5), random(0.85, 1.5));
    mesh.scale.copy(baseScale);
    if (velocity.lengthSq() > 0.001) {
      const up = typeof _upVec !== "undefined" ? _upVec : new THREE.Vector3(0, 1, 0);
      const dir = typeof _sparkDirVec !== "undefined" ? _sparkDirVec.copy(velocity).normalize() : velocity.clone().normalize();
      mesh.quaternion.setFromUnitVectors(up, dir);
    }
    scene.add(mesh);
    impactEffects.push({
      mesh,
      kind: "spark",
      velocity,
      baseScale,
      life: duration,
      duration
    });
  }

  if (highDrama) {
    // Expanding crimson & gold Tekken energy shockwave rings
    for (const [idx, ringColor] of (ko || special || counter ? ["#ff2c40", "#ffd447"] : ["#ff4a3d", "#ffe066"]).entries()) {
      const material = new THREE.MeshBasicMaterial({
        color: ringColor,
        side: THREE.DoubleSide,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false
      });
      const mesh = new THREE.Mesh(ringGeometry, material);
      mesh.position.copy(point);
      mesh.quaternion.copy(camera.quaternion);
      mesh.scale.setScalar(0.22);
      scene.add(mesh);
      const ringDuration = (ko ? 0.56 : 0.38) - idx * 0.06;
      impactEffects.push({
        mesh,
        kind: "ring",
        maxScale: ko ? 3.8 : 2.5 - idx * 0.45,
        life: ringDuration,
        duration: ringDuration
      });
    }

    // Bright additive lens-flare impact flash sprite
    const flareMat = new THREE.SpriteMaterial({
      map: lensFlareTexture,
      color: ko || special ? "#ff9e5e" : "#ffe694",
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false
    });
    const flare = new THREE.Sprite(flareMat);
    flare.position.copy(point);
    const baseFlare = ko ? 3.2 : 2.1;
    flare.scale.set(baseFlare, baseFlare, 1);
    scene.add(flare);
    impactEffects.push({
      mesh: flare,
      kind: "flare",
      baseSize: baseFlare,
      life: ko ? 0.34 : 0.22,
      duration: ko ? 0.34 : 0.22
    });
  }
}

function contactPoint(attacker, target, attack) {
  const kick = attack.limb === "leftKick" || attack.limb === "rightKick";
  if (target.airborne || target.landingTime > 0) {
    return new THREE.Vector3(target.x, target.y + (target.airborne ? 0.95 : 0.45), target.z);
  }
  const heightScale = target.definition?.height || 1;
  let contactHeight = 1.4;
  if (kick) {
    if (attack.low) contactHeight = 0.68 * heightScale;
    else if (attack.limb === "leftKick") contactHeight = 1.52 * heightScale;
    else if (attack.comboMove === "heel" || attack.comboMove === "roundhouse") contactHeight = 1.38 * heightScale;
    else contactHeight = 1.24 * heightScale;
  }
  return new THREE.Vector3(
    target.x - attacker.facing * 0.28,
    target.y + contactHeight,
    target.z + clamp(attacker.z - target.z, -0.2, 0.2)
  );
}

function attackDefinition(combatant, kind, extra = {}) {
  const fast = combatant.definition.stats.speed;
  const power = combatant.definition.stats.power;
  const ranged = combatant.definition.stats.range;
  const isKick = kind === "kick" || kind === "spin" || kind === "eco-spin" || kind === "axe-kick";
  const isLimbKick = extra.limb === "leftKick" || extra.limb === "rightKick";
  const isHeavy = kind === "heavy";
  const base = {
    kind,
    high: !extra.low,
    damage: (isHeavy ? 11 : isKick ? 8 : 6) + power * 0.7,
    range: (isHeavy ? 1.55 : isKick ? 1.42 : 1.08) + ranged * 0.12,
    windup: isHeavy ? 0.23 : 0.13,
    duration: isHeavy ? 0.48 : isKick ? 0.36 : 0.33,
    launch: false,
    knockdown: false,
    unblockable: false,
    projectile: false,
    color: combatant.definition.color,
    ...extra
  };
  base.height = extra.height || (extra.low ? "low" :
    kind === "punch" && extra.limb === "leftPunch" ? "high" : "mid");
  if (base.isThrow) {
    base.unblockable = true;
    base.height = extra.height || "mid";
    base.windup = typeof extra.windup === "number"
      ? extra.windup
      : ((typeof THROW_CONFIG !== "undefined" && THROW_CONFIG?.windup) || 0.12);
  } else if (base.commandNormal) {
    base.windup = typeof extra.windup === "number" ? extra.windup : base.windup;
    if (isKick || isLimbKick) {
      base.activeStart = clamp(base.windup / Math.max(base.duration, 0.001), 0.15, 0.75);
      base.activeEnd = clamp(base.activeStart + 0.25, base.activeStart + 0.1, 0.92);
    }
  } else if (base.special) {
    base.height = "high";
    base.high = true;
    base.unblockable = false;
    base.activeStart = SPECIAL_FRAME_DATA.activeStart;
    base.activeEnd = SPECIAL_FRAME_DATA.activeEnd;
    base.windup = base.duration * SPECIAL_FRAME_DATA.startupEnd;
  } else if (isKick || isLimbKick) {
    base.activeStart = 0.30;
    base.activeEnd = 0.55;
    base.windup = base.duration * base.activeStart;
  } else {
    base.windup = kind === "punch" ? 0.08 : Math.max(0.07, base.windup - fast * 0.012);
  }
  return base;
}

function queueAttack(combatant, kind, extra = {}) {
  if (!matchActive || combatant.health <= 0 || combatant.stun > 0 || (combatant.recovery || 0) > 0 || combatant.airborne || combatant.landingTime > 0) return false;
  if (combatant.cooldown > 0) return false;
  const attack = attackDefinition(combatant, kind, extra);
  attack.damage *= combatant.difficulty?.damage || 1;
  combatant.attack = { ...attack, age: 0, hit: false, rushed: false, recoveryTriggered: false, landedUnblocked: false };
  combatant.lastAttackWasSpecial = Boolean(attack.special);
  combatant.cooldown = attack.duration + 0.04;
  combatant.blocking = false;
  combatant.guardMode = null;
  if (!attack.special) {
    const isHeavySwing = attack.kind === "heavy" || attack.kind === "launcher" || attack.kind === "combo-finisher" ||
      attack.limb === "rightPunch" || attack.limb === "rightKick";
    sound.swing({
      heavy: isHeavySwing,
      kick: attack.limb === "leftKick" || attack.limb === "rightKick",
      pan: clamp((combatant.x || 0) / 6, -0.7, 0.7)
    });
  }
  const isSwooshMove = Boolean(
    attack.special ||
    attack.launch ||
    attack.kind === "heavy" ||
    attack.kind === "launcher" ||
    attack.kind === "combo-finisher" ||
    attack.kind === "kick" ||
    attack.kind === "spin" ||
    attack.kind === "eco-spin" ||
    attack.kind === "axe-kick" ||
    attack.limb === "rightPunch" ||
    attack.limb === "leftKick" ||
    attack.limb === "rightKick"
  );
  if (isSwooshMove && typeof spawnSwooshTrail === "function" && typeof scene !== "undefined") {
    spawnSwooshTrail(scene, combatant, combatant.attack);
  }
  return true;
}

function getSpecial(combatant) {
  const id = combatant.definition.id;
  const common = {
    damage: 25,
    duration: 0.90,
    color: combatant.definition.accent,
    special: true,
    high: true,
    unblockable: false,
    limb: id === "renzi" || id === "bonelli" ? "rightKick" : "rightPunch"
  };
  const details = {
    meloni: { kind: "rush", range: 2.15, launch: true, damage: 25, duration: 0.86 },
    salvini: { kind: "heavy", range: 1.75, knockdown: true, damage: 28, duration: 0.94 },
    tajani: { kind: "counter", range: 1.70, damage: 24, duration: 0.88, guard: true },
    renzi: { kind: "spin", range: 1.95, damage: 26, duration: 0.90, launch: true },
    calenda: { kind: "dossier", range: 7.0, damage: 26, duration: 0.90, projectile: true },
    schlein: { kind: "palette", range: 6.2, damage: 24, duration: 0.88, projectile: true, launch: true },
    conte: { kind: "decree", range: 5.0, damage: 27, duration: 0.90, projectile: true },
    bonelli: { kind: "eco-spin", range: 2.0, damage: 25, duration: 0.90, launch: true }
  };
  return { ...common, ...details[id] };
}

function useSpecial(combatant) {
  if (!combatant || !matchActive || combatant.cooldown > 0 || (combatant.recovery || 0) > 0 || combatant.stun > 0 || combatant.airborne || combatant.landingTime > 0) return false;
  if (!spendSuperMeter(combatant, SUPER_METER_COST)) {
    if (combatant.isPlayer || (typeof gameMode !== "undefined" && gameMode === "versus")) {
      sound.emptyClick?.();
      const track = combatant.isPlayer
        ? (typeof playerSuperTrack !== "undefined" ? playerSuperTrack : null)
        : (typeof opponentSuperTrack !== "undefined" ? opponentSuperTrack : null);
      if (track && track.classList) {
        track.classList.remove("empty-flash");
        if (typeof track.offsetWidth !== "undefined") void track.offsetWidth;
        track.classList.add("empty-flash");
      }
    }
    return false;
  }
  combatant.usedSpecialInRound = true;
  if (typeof setSpecialReadyGlow === "function") setSpecialReadyGlow(combatant, false, combatant.animationTime || 0);
  updateHealthDisplay();
  const special = getSpecial(combatant);
  queueAttack(combatant, special.kind, special);
  sound.specialWindup?.(clamp((combatant.x || 0) / 6, -0.7, 0.7));
  if (typeof superFreeze !== "undefined" && superFreeze?.trigger) superFreeze.trigger(0.26);
  if (typeof showSuperFreezeBanner === "function") showSuperFreezeBanner(combatant);
  if (typeof arena !== "undefined" && arena?.triggerCrowdReaction) arena.triggerCrowdReaction("cheer", 1.8);
  announceSpecial(combatant);
  spawnBurst(combatant, "#fff0a8", 12);
  return true;
}

function fighterAttack(combatant, key, state = inputState, parryShortcut = false) {
  if (!combatant || !matchActive) return;

  // 160ms Throw Break window refreshes whenever Grab is pressed while grounded
  if (key === "grab") {
    if (!combatant.airborne && combatant.health > 0) {
      combatant.throwBreakTimer = (typeof THROW_CONFIG !== "undefined" && THROW_CONFIG?.breakWindow) || 0.16;
    }
    if (combatant.stun > 0 || combatant.airborne || combatant.landingTime > 0 ||
        combatant.cooldown > 0 || (combatant.recovery || 0) > 0 || combatant.attack) return;
    const throwSpec = typeof createThrowAttack === "function"
      ? createThrowAttack(combatant)
      : {
          kind: "throw",
          isThrow: true,
          unblockable: true,
          height: "mid",
          damage: (typeof THROW_CONFIG !== "undefined" && THROW_CONFIG?.damage) || 14,
          range: (typeof THROW_CONFIG !== "undefined" && THROW_CONFIG?.range) || 1.05,
          windup: (typeof THROW_CONFIG !== "undefined" && THROW_CONFIG?.windup) || 0.12,
          duration: (typeof THROW_CONFIG !== "undefined" && THROW_CONFIG?.duration) || 0.44,
          knockdown: true,
          limb: "rightPunch"
        };
    clearComboInput(combatant.input);
    queueAttack(combatant, throwSpec.kind || "throw", {
      ...throwSpec,
      isThrow: true,
      unblockable: true,
      knockdown: throwSpec.knockdown ?? true,
      height: throwSpec.height || "mid",
      limb: throwSpec.limb || "rightPunch"
    });
    return;
  }

  // 50%-Meter Guard Cancel ("Questione di Fiducia") while blocking / in block-stun
  if (key === "l" && !combatant.airborne && combatant.landingTime <= 0 && typeof spendGuardCancel === "function") {
    const back = combatant.facing === 1 ? "left" : "right";
    const inBlockStun = combatant.stun > 0 && (combatant.blocking || (combatant.blockTimer || 0) > 0);
    const activelyGuarding = Boolean(
      (combatant.blockTimer || 0) > 0 ||
      (combatant.blocking && (
        state?.has?.("guard") ||
        state?.has?.(back) ||
        !canUseSpecial(combatant)
      ))
    );
    if ((inBlockStun || activelyGuarding) && spendGuardCancel(combatant)) {
      const rival = combatant === player ? opponent : player;
      combatant.stun = 0;
      combatant.reactionTime = 0;
      combatant.blockTimer = 0;
      combatant.blocking = false;
      combatant.guardMode = null;
      combatant.attack = null;
      combatant.cooldown = 0.12;
      if (combatant.input) clearComboInput(combatant.input);
      if (rival) {
        rival.vx = combatant.facing * 4.8;
        if (!rival.airborne) {
          rival.stun = Math.max(rival.stun || 0, 0.22);
          rival.attack = null;
          rival.cooldown = Math.max(rival.cooldown || 0, 0.22);
          if (rival.input) clearComboInput(rival.input);
        }
      }
      if (typeof spawnGuardCancelBurst === "function" && typeof scene !== "undefined") {
        spawnGuardCancelBurst(scene, combatant);
      }
      spawnCallout("QUESTIONE DI FIDUCIA!", combatant.x, combatant.y + 2.65, combatant.z);
      sound.parry?.(clamp((combatant.x || 0) / 6, -0.7, 0.7));
      if (typeof arena !== "undefined" && arena?.triggerCrowdReaction) arena.triggerCrowdReaction("gasp", 1.1);
      hitStop = Math.max(hitStop, 0.08);
      updateHealthDisplay();
      return;
    }
  }

  if (combatant.stun > 0 || combatant.airborne || combatant.landingTime > 0) return;
  const forward = combatant.facing === 1 ? "right" : "left";
  if (key === "u" && (parryShortcut || state.has(forward)) && !combatant.attack && combatant.cooldown <= 0 &&
      combatant.parryRecovery <= 0 && !combatant.input.chain.length && !combatant.input.queue.length) {
    combatant.parryTimer = 0.15;
    combatant.parryRecovery = 0.35;
    combatant.parryPose = 0.2;
    combatant.guardMode = null;
    combatant.blocking = false;
    clearComboInput(combatant.input);
    return;
  }
  if (parryShortcut) return;
  if (combatant.parryTimer > 0) return;

  // Unique Command Normal (Forward + RP / Forward + I) from neutral
  if (key === "i" && state.has(forward) && !state.has("down") &&
      !combatant.attack && combatant.cooldown <= 0 && (combatant.recovery || 0) <= 0 &&
      !combatant.input.chain.length && !combatant.input.queue.length &&
      typeof getCommandNormal === "function") {
    const cmd = getCommandNormal(combatant.definition?.id);
    if (cmd) {
      clearComboInput(combatant.input);
      const queued = queueAttack(combatant, cmd.kind || "command-normal", {
        ...cmd,
        commandNormal: true,
        limb: cmd.limb || "rightPunch"
      });
      if (queued && cmd.name) {
        spawnCallout(cmd.name.toUpperCase(), combatant.x, combatant.y + 2.45, combatant.z);
      }
      return;
    }
  }

  bufferInput(combatant.input, key === "i" && (state.has("down") || combatant.risingTimer > 0) ? "launcher" : key);
  if (key === "i" || key === "launcher") combatant.risingTimer = 0;
  consumeBufferedAttack(combatant);
}

function playerAttack(key, parryShortcut = false) {
  fighterAttack(player, key, inputState, parryShortcut);
}

function consumeBufferedAttack(combatant) {
  const state = combatant.input;
  if (!state || !state.queue.length || !matchActive || combatant.stun > 0 || combatant.airborne || combatant.landingTime > 0) return;
  const current = combatant.attack;
  if (current && (current.special || current.age < Math.max(current.windup + 0.025, current.duration * 0.4))) return;
  if (!current && combatant.cooldown > 0) return;
  const { key } = state.queue.shift();
  const { code, cross, snap, heavy } = resolveComboInput(state, key);
  if (current) {
    combatant.attack = null;
    combatant.cooldown = 0;
  }
  if (key === "l") {
    useSpecial(combatant);
  } else if (key === "launcher") {
    queueAttack(combatant, "launcher", { damage: 10, range: 1.38, windup: 0.17, duration: 0.42, launch: true, limb: "rightPunch" });
  } else if (code === "u-u-i") {
    queueAttack(combatant, "combo-finisher", { damage: 14, range: 1.5, knockdown: true, duration: 0.4, limb: "rightPunch", comboMove: "straight" });
  } else if (code === "u-i-k" || code === "j-k-k") {
    queueAttack(combatant, "kick", { damage: 13, range: 1.55, knockdown: true, duration: 0.48, limb: "rightKick", comboMove: code === "u-i-k" ? "roundhouse" : "heel" });
  } else if (key === "u" || key === "i") {
    queueAttack(combatant, "punch", { ...(key === "i" ? { damage: heavy ? 10 : 8, range: 1.18, meterGain: 14 } : { meterGain: 8 }), height: key === "u" ? "high" : "mid", limb: key === "i" || cross ? "rightPunch" : "leftPunch" });
  } else {
    queueAttack(combatant, "kick", { damage: snap ? 10 : 8, range: 1.4, low: key === "j", duration: key === "j" ? 0.36 : 0.42, meterGain: key === "j" ? 8 : 14, limb: key === "j" ? "leftKick" : "rightKick" });
  }
}

function recordCombatHit(attacker, target, damage, attack, blocked = false, armored = false) {
  const actualDamage = Math.min(target.health, damage);
  target.health = Math.max(0, target.health - damage);
  if (!blocked && !armored) {
    attacker.comboWindow = 0.9;
    if (target.input) {
      clearComboInput(target.input);
      target.attack = null;
      target.cooldown = 0;
    }
    if (!target.hitCombo || target.hitCombo.attacker !== attacker) {
      target.hitCombo = { attacker, hits: 0, damage: 0 };
    }
    target.hitCombo.hits += 1;
    target.hitCombo.damage += actualDamage;
    if (target.airborne && target.juggle && target.juggle.hits < 4 &&
        ["leftPunch", "rightPunch", "leftKick", "rightKick"].includes(attack.limb) && !attack.special) {
      target.juggle.hits += 1;
      target.vy = Math.max(target.vy, 1.6);
    }
  }
  updateComboBadge(target);
}

function updateComboBadge(target) {
  const badge = document.querySelector(target.isPlayer ? "#cpu-combo" : "#player-combo");
  if (target.hitCombo && target.hitCombo.hits >= 2) {
    badge.textContent = `${target.hitCombo.hits} HIT COMBO! ${Math.round(target.hitCombo.damage)} DAMAGE!`;
    badge.classList.remove("hidden");
  } else {
    badge.classList.add("hidden");
    badge.textContent = "";
  }
}

function canMeleeHit(attacker, target) {
  if (!attacker || !target) return false;
  const attack = attacker.attack;
  if (!attack || attack.hit || attack.projectile) return false;
  const isWindowed = typeof attack.activeStart === "number" && typeof attack.activeEnd === "number";
  if (isWindowed) {
    if (!isKickHitboxActive(attack)) return false;
  } else if (attack.age < attack.windup) {
    return false;
  }
  const dx = Math.abs(attacker.x - target.x);
  const dz = Math.abs(attacker.z - target.z);
  if (dx > attack.range || dz > 0.95 || (target.airborne && target.y > 2.2)) return false;
  if ((target.x - attacker.x) * attacker.facing < -0.45) return false;
  return true;
}

function resolveClash(a, b) {
  const bothThrows = Boolean(a.attack?.isThrow && b.attack?.isThrow);
  if (a.attack) {
    a.attack.hit = true;
    a.attack.connected = true;
  }
  if (b.attack) {
    b.attack.hit = true;
    b.attack.connected = true;
  }
  if (bothThrows) {
    a.throwBreakTimer = 0;
    b.throwBreakTimer = 0;
    a.attack = null;
    b.attack = null;
    a.cooldown = 0.18;
    b.cooldown = 0.18;
    a.vx = -a.facing * 2.4;
    b.vx = -b.facing * 2.4;
    hitStop = Math.max(hitStop, 0.08);
    const midPoint = new THREE.Vector3(
      (a.x + b.x) * 0.5,
      Math.max(a.y, b.y) + 1.35,
      (a.z + b.z) * 0.5
    );
    spawnImpact(midPoint, { blocked: true, direction: a.facing });
    spawnCallout("EMENDAMENTO RESPINTO!", midPoint.x, midPoint.y + 1.15, midPoint.z);
    if (typeof triggerHaptic === "function") triggerHaptic([20, 20, 20]);
    if (typeof sound.clash === "function") sound.clash(clamp((midPoint.x || 0) / 6, -0.7, 0.7));
    else sound.impact({ blocked: true });
    return;
  }
  a.vx = -a.facing * 2.6;
  b.vx = -b.facing * 2.6;
  hitStop = Math.max(hitStop, 0.08);
  const midPoint = new THREE.Vector3(
    (a.x + b.x) * 0.5,
    Math.max(a.y, b.y) + 1.35,
    (a.z + b.z) * 0.5
  );
  spawnImpact(midPoint, { blocked: true, direction: a.facing });
  spawnImpact(midPoint, { blocked: true, direction: b.facing });
  spawnCallout("CLASH! ORDINE IN AULA!", midPoint.x, midPoint.y + 1.15, midPoint.z);
  if (typeof triggerHaptic === "function") triggerHaptic([20, 20, 20]);
  if (typeof sound.clash === "function") sound.clash(clamp((midPoint.x || 0) / 6, -0.7, 0.7));
  else sound.impact({ blocked: true });
  addSuperMeter(a, 6);
  addSuperMeter(b, 6);
  updateHealthDisplay();
}

function tryHit(attacker, target) {
  const attack = attacker.attack;
  if (!attack || attack.hit) return;

  const isWindowed = typeof attack.activeStart === "number" && typeof attack.activeEnd === "number";
  if (isWindowed) {
    if (!isKickHitboxActive(attack)) return;
  } else {
    if (attack.age < attack.windup) return;
    attack.hit = true;
  }

  if (attack.projectile) {
    attack.hit = true;
    const enh = typeof getSpecialEnhancements === "function"
      ? getSpecialEnhancements(attacker.definition?.id)
      : null;
    if (enh?.multiShot && enh.multiShot > 1) {
      const count = enh.multiShot;
      for (let s = 0; s < count; s += 1) {
        const xOffset = attacker.facing * (0.75 - s * 0.55);
        const zSpread = (s - (count - 1) / 2) * 0.42;
        const yOffset = 1.65 + (s === 1 ? 0.14 : -0.05);
        spawnBallot(
          attacker.x + xOffset,
          attacker.y + yOffset,
          attacker.z + zSpread,
          attacker.facing,
          attack.color,
          1.55,
          { ...attack, damage: 10, owner: attacker, wideZ: enh.wideZ, groundWave: enh.groundWave }
        );
      }
    } else {
      const spawnY = enh?.groundWave ? attacker.y + 0.55 : attacker.y + 1.65;
      spawnBallot(
        attacker.x + attacker.facing * 0.75,
        spawnY,
        attacker.z,
        attacker.facing,
        attack.color,
        attack.kind === "dossier" ? 1.7 : 1.45,
        {
          ...attack,
          owner: attacker,
          wideZ: enh?.wideZ,
          groundWave: Boolean(enh?.groundWave),
          ...(enh?.groundWave ? { low: true, height: "low" } : {})
        }
      );
    }
    return;
  }
  const dx = Math.abs(attacker.x - target.x);
  const dz = Math.abs(attacker.z - target.z);
  if (dx > attack.range || dz > 0.95 || (target.airborne && target.y > 2.2)) return;
  if (typeof attack.duration === "number" && (target.x - attacker.x) * attacker.facing < -0.45) return;
  attack.hit = true;
  resolveCombatImpact(attacker, target, attack, contactPoint(attacker, target, attack));
}

function resolveCombatImpact(attacker, target, attack, point) {
  // 160ms Throw Break ("Emendamento Respinto!")
  if (attack.isThrow && ((target.throwBreakTimer || 0) > 0 || target.attack?.isThrow)) {
    attack.connected = true;
    if (target.attack?.isThrow) {
      target.attack.hit = true;
      target.attack.connected = true;
    }
    target.throwBreakTimer = 0;
    attacker.throwBreakTimer = 0;
    attacker.attack = null;
    attacker.cooldown = 0.18;
    target.attack = null;
    target.cooldown = 0.18;
    attacker.vx = -attacker.facing * 2.4;
    target.vx = -target.facing * 2.4;
    hitStop = Math.max(hitStop, 0.08);
    const midPoint = point || new THREE.Vector3(
      (attacker.x + target.x) * 0.5,
      Math.max(attacker.y, target.y) + 1.35,
      (attacker.z + target.z) * 0.5
    );
    spawnImpact(midPoint, { blocked: true, direction: attacker.facing });
    spawnCallout("EMENDAMENTO RESPINTO!", midPoint.x, midPoint.y + 1.15, midPoint.z);
    if (typeof sound.clash === "function") sound.clash(clamp((midPoint.x || 0) / 6, -0.7, 0.7));
    else sound.impact?.({ blocked: true });
    return;
  }

  const interruptedSpecial = interruptSpecialStartup(target);
  const outcome = interruptedSpecial ? "hit" : defenseOutcome(target, attack);
  if (outcome === "sidestep" || outcome === "duck") {
    spawnCallout(outcome === "duck" ? "SCHIVATA BASSA!" : "SCHIVATA!", target.x, target.y + 2.4, target.z);
    if (typeof recordTrainingTelemetry === "function") {
      recordTrainingTelemetry({ attack, outcome, damage: 0, counter: false, height: attackHeight(attack) });
    }
    if (attack.special) {
      attacker.recovery = SPECIAL_FRAME_DATA.whiffRecoverySeconds;
      attacker.cooldown = Math.max(attacker.cooldown, SPECIAL_FRAME_DATA.whiffRecoverySeconds);
      attacker.blocking = false;
      attacker.guardMode = null;
      attack.recoveryTriggered = true;
    }
    return;
  }
  attack.connected = true;

  // Tajani Counter-Riposte: striking Tajani during his guard: true special triggers instant briefcase riposte!
  const targetEnh = typeof getSpecialEnhancements === "function"
    ? getSpecialEnhancements(target.definition?.id)
    : null;
  if (outcome === "block" && target.attack?.guard && targetEnh?.counterRiposte && !target.attack.riposteFired) {
    target.attack.riposteFired = true;
    target.attack.landedUnblocked = true;
    target.attack.hit = true;
    if (typeof triggerHitFlash === "function") triggerHitFlash(target, 0.16);
    spawnBurst(target, "#ffd84d", 14);
    sound.parry?.(clamp((target.x || 0) / 6, -0.7, 0.7));
    if (typeof arena !== "undefined" && arena?.triggerCrowdReaction) arena.triggerCrowdReaction("gasp", 1.3);
    sound.crowd?.("gasp");
    attacker.attack = null;
    attacker.cooldown = 0;
    attacker.blocking = false;
    attacker.guardMode = null;
    if (attacker.input) clearComboInput(attacker.input);
    const riposteAttack = {
      kind: "counter-riposte",
      limb: "rightPunch",
      height: "mid",
      damage: 20,
      knockdown: true,
      unblockable: true,
      special: true,
      color: target.definition?.accent || "#ffd84d"
    };
    recordCombatHit(target, attacker, riposteAttack.damage, riposteAttack, false);
    applyCombatMeter(target, attacker, { attack: riposteAttack, blocked: false, counterHit: true });
    attacker.stun = 0.48;
    attacker.reactionTime = 0.45;
    attacker.vx = target.facing * 4.4;
    if (!attacker.airborne) {
      attacker.vy = 2.6;
      attacker.airborne = true;
      attacker.landingTime = 0;
    }
    hitStop = Math.max(hitStop, 0.12);
    shake = Math.max(shake, 0.34);
    if (typeof dynamicCamera !== "undefined") {
      dynamicCamera.triggerImpact({
        knockdown: true,
        counter: true,
        heavy: true,
        special: true,
        blocked: false,
        damage: 20,
        direction: target.facing
      });
    }
    spawnCallout("MOZIONE DI RIPOSTA!", target.x, target.y + 2.7, target.z);
    updateHealthDisplay();
    const ripostePoint = contactPoint(target, attacker, riposteAttack);
    if (attacker.health <= 0) {
      finishMatch(target, "knockout", ripostePoint);
    } else {
      spawnImpact(ripostePoint, { counter: true, special: true, direction: target.facing });
      sound.impact({ heavy: true, counter: true, special: true, pan: clamp((attacker.x || 0) / 6, -0.7, 0.7) });
    }
    return;
  }

  if (outcome === "parry") {
    target.parryTimer = 0;
    target.parryPose = 0.25;
    attacker.attack = null;
    attacker.cooldown = 0;
    attacker.stun = 0.6;
    attacker.reactionTime = 0.6;
    attacker.vx = -attacker.facing * 1.4;
    if (attacker.input) clearComboInput(attacker.input);
    addSuperMeter(target, METER_GAIN.block);
    spawnCallout("PARRIED! MOZIONE D'ORDINE!", target.x, target.y + 2.65, target.z);
    if (typeof recordTrainingTelemetry === "function") {
      recordTrainingTelemetry({ attack, outcome: "parry", damage: 0, counter: false, height: attackHeight(attack) });
    }
    if (typeof triggerHaptic === "function") triggerHaptic([18, 24, 32]);
    spawnImpact(point, { blocked: true, direction: attacker.facing });
    if (typeof sound.parry === "function") sound.parry(clamp((target.x || 0) / 6, -0.7, 0.7));
    else sound.impact({ blocked: true });
    updateHealthDisplay();
    hitStop = Math.max(hitStop, 0.06);
    return;
  }

  const direction = attack.projectile ? Math.sign(attack.vx) : attacker.facing;
  const targetAirborne = target.airborne;
  const armored = Boolean(
    outcome !== "block" &&
    !attack.special &&
    !attack.isThrow &&
    target.attack?.armor &&
    target.attack.age < (target.attack.windup || target.attack.duration * 0.5)
  );
  const counter = !armored && !attack.isThrow && (interruptedSpecial || (outcome !== "block" && isCounterHit(target)));
  const blocked = outcome === "block" && !(attack.special && counter);

  let damage;
  if (armored) {
    damage = attack.damage * 0.5;
  } else if (attack.special) {
    damage = computeSpecialDamage(attack.damage, {
      blocked,
      counterHit: counter,
      targetAirborne: Boolean(targetAirborne || target.y > 0.25)
    });
  } else {
    damage = attack.damage * (blocked ? 0.15 : counter ? 1.35 : 1);
    if (!blocked && targetAirborne && target.juggle && typeof scaleJuggleDamage === "function") {
      damage = scaleJuggleDamage(damage, target.juggle.hits);
    }
  }

  recordCombatHit(attacker, target, damage, attack, blocked, armored);
  applyCombatMeter(attacker, target, { attack, blocked, counterHit: counter });

  if (armored) {
    if (typeof triggerHitFlash === "function") triggerHitFlash(target, 0.08);
    hitStop = Math.max(hitStop, 0.055);
    shake = Math.max(shake, 0.12);
    spawnCallout("CORAZZA!", target.x, target.y + 2.55, target.z);
    updateHealthDisplay();
    if (target.health <= 0) {
      finishMatch(attacker, "knockout", point);
    } else {
      spawnImpact(point, { blocked: true, direction });
      sound.impact({ blocked: true, heavy: true, pan: clamp((target.x || 0) / 6, -0.7, 0.7) });
    }
    return;
  }

  if (attack.special) {
    if (blocked) {
      attacker.recovery = SPECIAL_FRAME_DATA.whiffRecoverySeconds;
      attacker.cooldown = Math.max(attacker.cooldown, SPECIAL_FRAME_DATA.whiffRecoverySeconds);
      attacker.blocking = false;
      attacker.guardMode = null;
      attack.recoveryTriggered = true;
    } else {
      attack.landedUnblocked = true;
    }
  }

  if (blocked) {
    target.blockTimer = Math.max(target.blockTimer || 0, 0.25);
  } else {
    target.guardMode = null;
    target.blocking = false;
    target.blockTimer = 0;
    target.parryTimer = 0;
    if (typeof triggerHitFlash === "function") {
      triggerHitFlash(target, counter || attack.special ? 0.13 : 0.08);
    }
  }
  target.stun = blocked ? 0.12 : counter ? 0.36 : 0.25;
  target.reactionTime = blocked ? 0.12 : 0.3;
  const hitPush = attack.commandNormal && typeof attack.pushback === "number"
    ? attack.pushback
    : (attack.knockdown ? 4.4 : attack.launch ? 0.8 : targetAirborne ? 0.15 : 2.2);
  target.vx = direction * (blocked ? 0.5 : hitPush);
  const launches = !blocked && (attack.launch || (counter && attack.knockdown));
  if (launches && !targetAirborne) {
    target.vy = 5.1;
    target.airborne = true;
    target.juggle = { hits: 0 };
    target.landingTime = 0;
  } else if (!blocked && attack.knockdown && !targetAirborne) {
    target.vy = 2.2;
    target.airborne = true;
    target.landingTime = 0;
  }
  if (!attack.projectile) attacker.vx = targetAirborne ? 0 : -direction * 0.22;
  const isHeavyHit = attack.kind === "heavy" || attack.kind === "combo-finisher" || launches ||
    (!blocked && attack.knockdown) || attack.limb === "rightPunch" || attack.limb === "rightKick";
  const stopSeconds = attack.special && !blocked ? 0.130 : (counter || isHeavyHit) && !blocked ? 0.095 : 0.055;
  hitStop = Math.max(hitStop, stopSeconds);
  const dmgShake = clamp((damage / 28) * 0.42, 0.08, 0.46) * (blocked ? 0.45 : 1);
  shake = Math.max(shake, dmgShake);
  if (!blocked && (attack.launch || attack.knockdown || isHeavyHit || attack.special)) {
    cameraTilt = direction * (attack.launch ? 0.045 : 0.03);
  }
  if (typeof dynamicCamera !== "undefined") {
    dynamicCamera.triggerImpact({
      launch: launches,
      counter,
      knockdown: !blocked && attack.knockdown,
      heavy: isHeavyHit || attack.special,
      special: Boolean(attack.special),
      blocked,
      damage,
      direction
    });
  }
  const hitCallout = blocked
    ? "BLOCCATO!"
    : attack.isThrow
      ? "MOZIONE DI SFIDUCIA!"
      : counter
        ? "COUNTER HIT!"
        : attack.unblockable && attack.projectile
          ? "VETO!"
          : comicWords[Math.floor(Math.random() * comicWords.length)];
  spawnCallout(hitCallout, target.x, target.y + 2.65, target.z);
  if (typeof recordTrainingTelemetry === "function") {
    recordTrainingTelemetry({
      attack,
      outcome: blocked ? "block" : "hit",
      damage,
      counter,
      height: attackHeight(attack)
    });
  }
  if (typeof triggerHaptic === "function") {
    triggerHaptic(blocked ? 12 : (isHeavyHit || counter || attack.special ? [22, 18, 28] : 16));
  }
  if (typeof gameMode !== "undefined" && gameMode === "training" && target.health <= 0) {
    target.health = 1;
  }
  updateHealthDisplay();
  if (target.health <= 0) {
    finishMatch(attacker, "knockout", point);
  } else {
    if (!blocked) {
      if (typeof arena !== "undefined" && arena?.triggerCrowdReaction) {
        arena.triggerCrowdReaction(counter || attack.special ? "gasp" : "cheer", 1.1);
      }
      sound.crowd?.(counter ? "gasp" : "cheer");
    }
    spawnImpact(point, {
      launch: launches,
      counter,
      special: !blocked && attack.special,
      blocked,
      direction
    });
    sound.impact({
      blocked,
      launch: launches,
      heavy: isHeavyHit,
      counter,
      special: Boolean(attack.special),
      pan: clamp((target.x || 0) / 6, -0.7, 0.7)
    });
  }
}

function finishMatch(winner, reason = "knockout", koPoint = null) {
  if (matchOver) return;
  matchOver = true;
  matchActive = false;
  clearInputs();
  updateTouchVisibility();
  sound.stopMatch();
  const loser = winner === player ? opponent : player;
  if (reason === "knockout") {
    sound.knockout();
    sound.bell?.("ko");
    sound.crowd?.("uproar");
    if (typeof triggerHaptic === "function") triggerHaptic([45, 30, 75]);
    if (typeof arena !== "undefined" && arena?.triggerCrowdReaction) arena.triggerCrowdReaction("uproar", 2.5);
    koSlowMo = 1.2;
    if (loser && !loser.airborne && loser.y === 0) {
      loser.vx = winner.facing * 3.4;
      loser.vy = 3.2;
      loser.airborne = true;
    }
    const impactPos = koPoint || (loser ? new THREE.Vector3(loser.x, loser.y + 1.35, loser.z) : new THREE.Vector3());
    if (typeof spawnImpact === "function") {
      spawnImpact(impactPos, { ko: true, launch: true, special: true, direction: winner.facing || 1 });
    }
    if (typeof dynamicCamera !== "undefined") dynamicCamera.triggerKO(winner.facing);
  }
  winner.attack = null;
  loser.attack = null;
  const outcome = tournament.recordRound(winner === player ? "player" : "cpu", winner.health);
  if (reason !== "knockout" && typeof showAnnouncer === "function") {
    const isFinalOutcome = outcome === "champion" || outcome === "versus-p1" || outcome === "versus-p2";
    const maxHp = winner.maxHealth || 100;
    const hpPct = (winner.health / maxHp) * 100;
    const roundCallout = hpPct >= 100
      ? "PERFECT!"
      : hpPct <= 15
        ? "GREAT!"
        : `${winner.definition.name.toUpperCase()} WINS!`;
    showAnnouncer(
      isFinalOutcome ? "TIME UP!" : roundCallout,
      isFinalOutcome ? (tournament?.roundLabel || "DECISION") : "TIME UP!",
      { duration: 1.5 }
    );
  }
  updateHealthDisplay();
  victory = {
    winner,
    loser,
    time: 0,
    outcome,
    totalTime: performance.now() - tournamentStartedAt,
    reason,
    koSlammed: reason !== "knockout",
    groundAt: reason !== "knockout" ? 0 : null
  };
}

function showContinue() {
  continueScreen.classList.remove("hidden");
  continueDeadline = Date.now() + 9000;
  const tick = () => {
    const remaining = Math.max(0, Math.ceil((continueDeadline - Date.now()) / 1000));
    document.querySelector("#continue-count").textContent = remaining;
    if (remaining === 0) returnToTitleScreen();
  };
  tick();
  continueInterval = setInterval(tick, 100);
  document.querySelector("#continue-button").focus();
}

function retryStage() {
  if (continueScreen.classList.contains("hidden")) return;
  if (Date.now() >= continueDeadline) {
    returnToTitleScreen();
    return;
  }
  clearInterval(continueInterval);
  continueInterval = null;
  tournament.retry();
  showLadder();
}

function clearVictoryQuote() {
  if (typeof stopVictoryQuote === "function") {
    stopVictoryQuote();
    stopVictoryQuote = null;
  }
  const quoteNode = document.querySelector("#result-quote");
  if (quoteNode) {
    quoteNode.textContent = "";
    quoteNode.classList.remove("is-typing");
    quoteNode.classList.add("hidden");
  }
  const transNode = document.querySelector("#result-quote-translation");
  if (transNode) {
    transNode.textContent = "";
    transNode.classList.add("hidden");
  }
}

function renderVictoryQuote(winner, loser) {
  clearVictoryQuote();
  const quoteNode = document.querySelector("#result-quote");
  if (!quoteNode || (typeof getDirectedWinQuote !== "function" && typeof getWinQuote !== "function")) return;
  const quote = typeof getDirectedWinQuote === "function"
    ? getDirectedWinQuote(winner?.definition, loser?.definition)
    : getWinQuote(winner?.definition, loser?.definition);
  if (typeof activeVictoryQuoteText !== "undefined") activeVictoryQuoteText = quote || "";
  if (!quote) return;
  quoteNode.classList.remove("hidden");
  const transNode = document.querySelector("#result-quote-translation");
  if (transNode) {
    const enText = (typeof currentLang === "undefined" || currentLang === "en") && typeof getWinQuoteTranslation === "function"
      ? getWinQuoteTranslation(quote)
      : "";
    if (enText) {
      transNode.textContent = enText;
      transNode.classList.remove("hidden");
    } else {
      transNode.textContent = "";
      transNode.classList.add("hidden");
    }
  }
  const speakerId = winner?.definition?.id || "";
  stopVictoryQuote = typeof startQuoteTypewriter === "function"
    ? startQuoteTypewriter(quoteNode, quote, {
      setTimer: setInterval,
      clearTimer: clearInterval,
      onStep: (_index, currentText) => {
        sound.voiceBlip?.(speakerId, currentText.slice(-1));
      }
    })
    : (() => { quoteNode.textContent = quote; return () => {}; })();
}

function finishRoundTransition(outcome) {
  const isTerminalOutcome = ["champion", "versus-p1", "versus-p2", "quick-win", "quick-loss", "survival-over"].includes(outcome);
  if (!isTerminalOutcome) victory = null;
  if (outcome === "round") startRound();
  else if (outcome === "stage") showLadder();
  else if (outcome === "continue") showContinue();
  else if (outcome === "survival-next") {
    if (typeof readPrefs === "function" && typeof writePrefs === "function") {
      const prefs = readPrefs();
      const bestSurvivalWins = Math.max(prefs.bestSurvivalWins || 0, tournament?.wins || 0);
      writePrefs({ bestSurvivalWins });
    }
    showVersusScreen();
  } else if (outcome === "survival-over") {
    if (victory) victory.champion = true;
    resultShownAt = performance.now();
    let bestSurvivalWins = tournament?.wins || 0;
    if (typeof readPrefs === "function" && typeof writePrefs === "function") {
      const prefs = readPrefs();
      bestSurvivalWins = Math.max(prefs.bestSurvivalWins || 0, tournament?.wins || 0);
      writePrefs({ bestSurvivalWins });
    }
    document.querySelector("#hud").classList.remove("active");
    const eyebrow = document.querySelector("#result-eyebrow");
    const subtitle = document.querySelector("#result-subtitle");
    if (eyebrow) eyebrow.textContent = `Endless Survival · ${String(selectedDifficulty).toUpperCase()}`;
    document.querySelector("#result-title").textContent = "SURVIVAL OVER";
    if (subtitle) subtitle.textContent = `${tournament?.wins || 0} WINS · BEST ${bestSurvivalWins}`;
    sound.victoryFanfare?.();
    renderVictoryQuote(opponent, player);
    document.querySelector("#result-copy").textContent =
      `${player.definition.name} · SCORE ${tournament?.totalScore || 0} · STOPPED BY ${opponent.definition.name}`;
    const rematchBtn = document.querySelector("#rematch-button");
    if (rematchBtn) rematchBtn.textContent = "REMATCH";
    if (versusChangeButton) versusChangeButton.classList.remove("hidden");
    if (versusMenuButton) versusMenuButton.classList.remove("hidden");
    resultScreen.classList.add("versus-result");
    resultScreen.classList.remove("hidden");
    rematchBtn.focus();
  } else if (outcome === "quick-win" || outcome === "quick-loss") {
    if (victory) victory.champion = true;
    resultShownAt = performance.now();
    const p1Won = outcome === "quick-win";
    const winner = p1Won ? player : opponent;
    const loser = p1Won ? opponent : player;
    document.querySelector("#hud").classList.remove("active");
    const eyebrow = document.querySelector("#result-eyebrow");
    const subtitle = document.querySelector("#result-subtitle");
    if (eyebrow) eyebrow.textContent = `Quick Match · ${String(selectedDifficulty).toUpperCase()}`;
    document.querySelector("#result-title").textContent = p1Won ? "VICTORY!" : "DEFEAT!";
    if (subtitle) subtitle.textContent = `${winner.definition.name.toUpperCase()} WINS THE FLOOR!`;
    sound.victoryFanfare?.();
    renderVictoryQuote(winner, loser);
    document.querySelector("#result-copy").textContent =
      `${player.definition.name} ${tournament.roundWins.player} – ${tournament.roundWins.cpu} ${opponent.definition.name}`;
    const rematchBtn = document.querySelector("#rematch-button");
    if (rematchBtn) rematchBtn.textContent = "REMATCH";
    if (versusChangeButton) versusChangeButton.classList.remove("hidden");
    if (versusMenuButton) versusMenuButton.classList.remove("hidden");
    resultScreen.classList.add("versus-result");
    resultScreen.classList.remove("hidden");
    rematchBtn.focus();
  } else if (outcome === "versus-p1" || outcome === "versus-p2") {
    if (victory) victory.champion = true;
    resultShownAt = performance.now();
    const p1Won = outcome === "versus-p1";
    if (typeof versusSessionScore !== "undefined" && versusSessionScore) {
      if (p1Won) versusSessionScore.p1 += 1;
      else versusSessionScore.p2 += 1;
      if (typeof updateVersusSessionBadge === "function") updateVersusSessionBadge();
    }
    const winner = p1Won ? player : opponent;
    const loser = p1Won ? opponent : player;
    const winnerName = winner.definition.name;
    document.querySelector("#hud").classList.remove("active");
    const eyebrow = document.querySelector("#result-eyebrow");
    const subtitle = document.querySelector("#result-subtitle");
    const bestOf = (tournament?.roundsToWin || 2) * 2 - 1;
    if (eyebrow) eyebrow.textContent = `2P Local Versus · Best of ${bestOf}`;
    document.querySelector("#result-title").textContent = p1Won ? "PLAYER 1 WINS!" : "PLAYER 2 WINS!";
    if (subtitle) subtitle.textContent = `${winnerName.toUpperCase()} WINS THE FLOOR!`;
    sound.victoryFanfare?.();
    renderVictoryQuote(winner, loser);
    const sessionLine = typeof versusSessionScore !== "undefined" && versusSessionScore
      ? ` · SESSION ${versusSessionScore.p1}–${versusSessionScore.p2}`
      : "";
    document.querySelector("#result-copy").textContent =
      `${player.definition.name} ${tournament.roundWins.player} – ${tournament.roundWins.cpu} ${opponent.definition.name}${sessionLine}`;
    const rematchBtn = document.querySelector("#rematch-button");
    if (rematchBtn) rematchBtn.textContent = "REMATCH";
    if (versusChangeButton) versusChangeButton.classList.remove("hidden");
    if (versusMenuButton) versusMenuButton.classList.remove("hidden");
    resultScreen.classList.add("versus-result");
    resultScreen.classList.remove("hidden");
    rematchBtn.focus();
  } else {
    victory.champion = true;
    resultShownAt = performance.now();
    if (typeof readPrefs === "function" && typeof writePrefs === "function") {
      const prefs = readPrefs();
      const champions = new Set(prefs.champions || []);
      if (player?.definition?.id) champions.add(player.definition.id);
      const bestScore = Math.max(prefs.bestScore || 0, tournament.totalScore || 0);
      const bestTimeMs = prefs.bestTimeMs
        ? Math.min(prefs.bestTimeMs, victory.totalTime)
        : victory.totalTime;
      writePrefs({ bestScore, bestTimeMs, champions: [...champions] });
    }
    document.querySelector("#hud").classList.remove("active");
    const eyebrow = document.querySelector("#result-eyebrow");
    const subtitle = document.querySelector("#result-subtitle");
    if (eyebrow) eyebrow.textContent = "Elezioni 2027 arcade champion";
    document.querySelector("#result-title").textContent = "NUOVO PREMIER!";
    if (subtitle) subtitle.textContent = "LANDSLIDE VICTORY!";
    sound.victoryFanfare?.();
    renderVictoryQuote(player, opponent);
    document.querySelector("#result-copy").textContent = `${player.definition.name} · FINAL SCORE ${tournament.totalScore} · TOTAL TIME ${formatTournamentTime(victory.totalTime)}`;
    const rematchBtn = document.querySelector("#rematch-button");
    if (rematchBtn) rematchBtn.innerHTML = `Play again <span aria-hidden="true">↗</span>`;
    if (versusChangeButton) versusChangeButton.classList.add("hidden");
    if (versusMenuButton) versusMenuButton.classList.add("hidden");
    resultScreen.classList.remove("versus-result", "hidden");
    rematchBtn.focus();
  }
}

function setAIState(state, duration = random(0.25, 0.65)) {
  if (!opponent) return;
  opponent.aiState = state;
  opponent.aiTimer = duration;
  if (state === "SIDESTEP") opponent.aiSide = Math.random() < 0.5 ? -1 : 1;
  else if (state === "FOOTSIE") opponent.aiFootsieDir = Math.random() < 0.55 ? 1 : -1;
  else opponent.aiSide = 0;
}

const AI_COMBO_ROUTES = {
  lightChain: ["u", "u2", "u-u-i"],
  mixupChain: ["u", "i", "u-i-k"],
  lowChain: ["j", "k", "j-k-k"],
  juggleStarter: ["u", "u2", "launcher", "k", "k"],
  punishJuggle: ["launcher", "k", "k"]
};

function classifyAIRange(distance, playerAttack) {
  if (playerAttack && !playerAttack.connected) {
    const duration = Math.max(playerAttack.duration || 0.36, 0.001);
    const windup = playerAttack.windup ?? duration * 0.3;
    const age = playerAttack.age || 0;
    const reach = Math.max(playerAttack.range || 1.6, 1.85);
    if (age >= windup * 0.65 && age <= duration * 0.85 && distance <= reach) return "DANGER";
  }
  if (distance > 3.2) return "FAR";
  if (distance >= 1.6) return "MID";
  return "STRIKE";
}

function isLinearRightThreat(attack) {
  if (!attack || attack.special || attack.projectile) return false;
  return (attack.kind === "launcher" ||
    attack.kind === "combo-finisher" ||
    (attack.kind === "punch" && attack.limb === "rightPunch"));
}

function isPlayerWhiff(attack) {
  if (!attack || attack.connected) return false;
  const duration = Math.max(attack.duration || 0.36, 0.001);
  const progress = (attack.age || 0) / duration;
  return Boolean(attack.hit) || progress > 0.55;
}

function chooseAIComboQueue(ai, { isPunish = false } = {}) {
  const difficulty = ai.difficulty;
  if ((difficulty.combo || 1) <= 1) {
    if (isPunish) return ["u"];
    return [Math.random() < 0.38 ? "j" : "u"];
  }
  if (isPunish) {
    if (difficulty.launcher > 0 && Math.random() < Math.max(difficulty.launcher, difficulty.stage >= 5 ? 0.45 : 0.25)) {
      return difficulty.stage >= 5 ? [...AI_COMBO_ROUTES.punishJuggle] : ["launcher", "k"];
    }
    return difficulty.combo >= 3 ? [...AI_COMBO_ROUTES.lightChain] : ["u", "u2"];
  }
  const roll = Math.random();
  if (difficulty.combo >= 3) {
    if (difficulty.launcher > 0 && roll < difficulty.launcher * 0.7) return [...AI_COMBO_ROUTES.juggleStarter];
    if (roll < 0.48) return [...AI_COMBO_ROUTES.lightChain];
    if (roll < 0.78) return [...AI_COMBO_ROUTES.mixupChain];
    return [...AI_COMBO_ROUTES.lowChain];
  }
  if (difficulty.launcher > 0 && roll < difficulty.launcher * 0.55) return ["launcher", "k"];
  return roll < 0.55 ? ["u", "u2"] : ["j", "k"];
}

function executeAIMove(ai, step) {
  if (!step) return false;
  if (ai.attack) {
    ai.attack = null;
    ai.cooldown = 0;
  }
  if (step === "l") return useSpecial(ai);
  if (step === "launcher") {
    return queueAttack(ai, "launcher", { damage: 10, range: 1.38, windup: 0.17, duration: 0.42, launch: true, limb: "rightPunch" });
  }
  if (step === "u-u-i") {
    return queueAttack(ai, "combo-finisher", { damage: 14, range: 1.5, knockdown: true, duration: 0.4, limb: "rightPunch", comboMove: "straight" });
  }
  if (step === "u-i-k") {
    return queueAttack(ai, "kick", { damage: 13, range: 1.55, knockdown: true, duration: 0.48, limb: "rightKick", comboMove: "roundhouse" });
  }
  if (step === "j-k-k") {
    return queueAttack(ai, "kick", { damage: 13, range: 1.55, knockdown: true, duration: 0.48, limb: "rightKick", comboMove: "heel" });
  }
  if (step === "i") {
    return queueAttack(ai, "punch", { damage: 9, range: 1.24, meterGain: 14, height: "mid", limb: "rightPunch" });
  }
  if (step === "u2") {
    return queueAttack(ai, "punch", { meterGain: 8, height: "high", limb: "rightPunch" });
  }
  if (step === "j") {
    return queueAttack(ai, "kick", { damage: 8, range: 1.4, low: true, duration: 0.36, meterGain: 8, limb: "leftKick" });
  }
  if (step === "k") {
    return queueAttack(ai, "kick", { damage: 8, range: 1.65, duration: 0.42, meterGain: 14, limb: "rightKick" });
  }
  return queueAttack(ai, "punch", { meterGain: 8, height: "high", limb: "leftPunch" });
}

function updateAI(dt) {
  if (!opponent || !player || opponent.health <= 0 || player.health <= 0) return;
  const ai = opponent;
  const difficulty = ai.difficulty;
  if (!Array.isArray(ai.aiQueue)) ai.aiQueue = [];
  if (ai.airborne || ai.landingTime > 0 || ai.stun > 0 || (ai.recovery || 0) > 0) {
    if ((ai.recovery || 0) > 0) {
      ai.blocking = false;
      ai.guardMode = null;
      ai.desiredGuardMode = null;
    }
    ai.aiQueue.length = 0;
    return;
  }

  const dx = player.x - ai.x;
  const dz = player.z - ai.z;
  const distance = Math.abs(dx);
  if ((!ai.attack && (ai.recovery || 0) <= 0) || !ai.facing) {
    ai.facing = dx >= 0 ? 1 : -1;
  }
  ai.root.scale.x = ai.facing;
  ai.aiTimer -= dt;
  const rangeBand = classifyAIRange(distance, player.attack);
  ai.aiRange = rangeBand;
  const reactionProb = difficulty.reactionSkill ?? difficulty.block ?? 0.25;

  // 1. Frame-reading reaction when P1 enters attack startup
  if (player.attack && ai.observedAttack !== player.attack) {
    ai.observedAttack = player.attack;
    ai.reactionTimer = difficulty.reaction;
    const height = attackHeight(player.attack);
    const inGuardZone = distance <= Math.max(player.attack.range || 1.6, 1.9);
    const comboThreat = (player.input?.chain?.length || 0) >= 2 || Boolean(player.attack.comboMove);
    const blockChance = comboThreat ? Math.max(0.7, reactionProb) : reactionProb;

    if (comboThreat) ai.aiBlockedComboCount = Math.max(ai.aiBlockedComboCount || 0, player.input?.chain?.length || 2);
    else if (!player.input?.chain?.length) ai.aiBlockedComboCount = 0;

    if (distance < 2.8 && isLinearRightThreat(player.attack) && Math.random() < Math.max(difficulty.sidestep, difficulty.stage >= 2 ? 0.25 : 0.08)) {
      ai.defense = "sidestep";
    } else if (inGuardZone && Math.random() < blockChance) {
      ai.defense = height === "low" ? "block-low" : "block-stand";
    } else if (distance < 2.4 && height !== "low" && Math.random() < difficulty.sidestep) {
      ai.defense = "sidestep";
    } else {
      ai.defense = "none";
    }
  }

  if (player.attack && ai.defense && ai.defense !== "none") {
    ai.reactionTimer -= dt;
    if (ai.reactionTimer <= 0) {
      if (ai.defense === "sidestep" && distance < 2.8 && !player.attack.special) {
        ai.dodgeTimer = 0.42;
        ai.ghostTimer = Math.max(ai.ghostTimer || 0, 0.24);
        ai.aiQueue.length = 0;
        setAIState("SIDESTEP", 0.35);
      } else if ((ai.defense === "block-low" || ai.defense === "block-stand") && !ai.attack && ai.stun <= 0) {
        ai.blockTimer = 0.45;
        ai.desiredGuardMode = ai.defense === "block-low" ? "low" : "standing";
        ai.aiGuardComboPending = (player.input?.chain?.length || 0) >= 1 || Boolean(player.attack.comboMove);
        if (ai.aiGuardComboPending) ai.aiBlockedComboCount = (ai.aiBlockedComboCount || 0) + 1;
      }
      ai.defense = "none";
    }
  }

  // Wait for P1's 3-hit combo pressure to finish before immediately punishing P1's recovery
  const holdingForComboEnd = ai.blockTimer > 0 && ai.aiGuardComboPending && (player.attack || (player.input?.chain?.length || 0) > 0);
  if (ai.aiGuardComboPending && !player.attack && !(player.input?.chain?.length || 0) && distance < 1.85 && difficulty.stage >= 2) {
    ai.aiGuardComboPending = false;
    ai.aiBlockedComboCount = 0;
    ai.blockTimer = 0;
    ai.desiredGuardMode = null;
    if (ai.cooldown <= 0 && ai.stun <= 0 && ai.aiState !== "SIDESTEP") {
      ai.aiCombo = 0;
      ai.aiQueue = chooseAIComboQueue(ai, { isPunish: true });
      setAIState("ATTACK", Math.max(0.7, ai.aiQueue.length * 0.42));
    }
  }

  // 2. Whiff Punish: if P1 swings and misses (progress > 0.55 or synthetic whiff), dash & counter-combo
  const heavyWhiff = player.attack?.kind === "heavy" || player.attack?.kind === "launcher" ||
    player.attack?.kind === "combo-finisher" || player.attack?.special || player.attack?.knockdown;
  if ((difficulty.speed > 1 || (difficulty.stage >= 3 && heavyWhiff) || (difficulty.stage >= 2 && (player.attack?.age || 0) / Math.max(player.attack?.duration || 0.36, 0.001) > 0.55)) &&
      isPlayerWhiff(player.attack) && distance < 2.6 && ai.cooldown <= 0 && ai.stun <= 0 && ai.aiState !== "SIDESTEP" && !holdingForComboEnd) {
    ai.aiCombo = 0;
    ai.blockTimer = 0;
    ai.desiredGuardMode = null;
    const roundCloser = canAICastSpecial(ai) && (player.health <= 32 || (difficulty.special > 0 && Math.random() < difficulty.special));
    if (roundCloser && distance < 2.6) {
      ai.aiQueue = ["l"];
    } else if (!ai.aiQueue.length || ai.aiState !== "ATTACK") {
      ai.aiQueue = chooseAIComboQueue(ai, { isPunish: true });
    }
    if (distance > 1.6) {
      ai.vx = ai.facing * ai.definition.stats.speed * 0.42;
    }
    setAIState("ATTACK", Math.max(0.65, difficulty.combo * 0.48));
  }

  // 3. Air-Juggle conversion whenever P1 is launched into the air
  if (difficulty.combo > 1 && player.y > 0.4 && distance < 3.2) {
    if (ai.aiState !== "JUGGLE_FOLLOWUP") {
      if (!ai.aiQueue.length || ai.aiQueue[0] !== "k") ai.aiQueue = ["k", "k"];
      setAIState("JUGGLE_FOLLOWUP", 0.72);
    }
  } else if (ai.aiState === "JUGGLE_FOLLOWUP" && ai.aiTimer <= 0 && player.y < 0.1) {
    ai.aiQueue.length = 0;
    setAIState("FOOTSIE", 0.35);
  }

  // 4. Strategic state transitions & execution
  switch (ai.aiState) {
    case "IDLE":
      if (rangeBand === "FAR") setAIState("APPROACH", 0.8);
      else if (rangeBand === "MID") setAIState("FOOTSIE", random(0.28, 0.46));
      else if (ai.aiTimer <= 0 && ai.cooldown <= 0) {
        if (!ai.aiQueue.length) ai.aiQueue = chooseAIComboQueue(ai);
        setAIState("ATTACK", Math.max(0.6, difficulty.combo * 0.48 + difficulty.reaction));
      }
      break;
    case "APPROACH":
      ai.vx = ai.facing * ai.definition.stats.speed * 0.22 * difficulty.speed;
      if (distance < 1.65) {
        if (!ai.aiQueue.length) ai.aiQueue = chooseAIComboQueue(ai);
        setAIState("ATTACK", Math.max(0.6, difficulty.combo * 0.48 + difficulty.reaction));
      } else if (rangeBand === "MID" && ai.aiTimer <= 0) {
        setAIState("FOOTSIE", random(0.26, 0.44));
      }
      break;
    case "FOOTSIE": {
      const weaveDir = ai.aiFootsieDir || 1;
      const clampedDir = distance > 2.85 ? 1 : distance < 1.72 ? -1 : weaveDir;
      ai.vx = ai.facing * clampedDir * ai.definition.stats.speed * 0.16 * difficulty.speed;
      if (rangeBand === "FAR") {
        setAIState("APPROACH", 0.75);
      } else if (distance < 1.6 && ai.cooldown <= 0) {
        if (!ai.aiQueue.length) ai.aiQueue = chooseAIComboQueue(ai);
        setAIState("ATTACK", Math.max(0.6, difficulty.combo * 0.48 + difficulty.reaction));
      } else if (ai.aiTimer <= 0) {
        if (Math.random() < Math.max(0.22, difficulty.sidestep * 0.55) && distance < 2.6) {
          setAIState("SIDESTEP", 0.32);
        } else if (distance < 2.25 && ai.cooldown <= 0 && Math.random() < 0.55) {
          ai.aiQueue = chooseAIComboQueue(ai);
          setAIState("ATTACK", Math.max(0.6, difficulty.combo * 0.48));
        } else {
          setAIState("FOOTSIE", random(0.24, 0.4));
        }
      }
      break;
    }
    case "ATTACK": {
      const canChainCurrent = Boolean(ai.attack && !ai.attack.special &&
        ai.attack.age >= Math.max((ai.attack.windup || 0.08) + 0.025, (ai.attack.duration || 0.33) * 0.4));
      const canStartNeutral = !ai.attack && ai.cooldown <= 0;
      const blockedByGuard = difficulty.stage >= 3 && ai.blockTimer > 0;

      // Cancel queued ground combo follow-ups if an attack completely whiffed non-launcher
      if (ai.attack?.hit && !ai.attack.connected && !ai.attack.launch && player.y <= 0.1) {
        ai.aiQueue.length = 0;
      }

      if (ai.stun <= 0 && !blockedByGuard && (canStartNeutral || canChainCurrent)) {
        if (!ai.aiQueue.length && ai.aiCombo < difficulty.combo) {
          ai.aiQueue = chooseAIComboQueue(ai);
        }
        const missed = isPlayerWhiff(player.attack) && distance < 2.6;
        // Strategic Super Meter: unleash Signature Special as a whiff punish, round-closer, or combo ender
        if (canAICastSpecial(ai) && distance <= 2.6 &&
            ((missed && difficulty.special && Math.random() < difficulty.special) ||
             (player.health <= 32 && difficulty.special && Math.random() < Math.max(0.6, difficulty.special)) ||
             (!ai.aiQueue.length && ai.aiCombo > 0 && difficulty.special && Math.random() < difficulty.special * 0.65))) {
          ai.aiQueue.length = 0;
          useSpecial(ai);
          ai.aiCombo += 1;
        } else if (ai.aiQueue.length) {
          const nextStep = ai.aiQueue.shift();
          executeAIMove(ai, nextStep);
          ai.aiCombo += 1;
        }
      }

      if (ai.aiTimer <= 0 && !ai.aiQueue.length) {
        ai.aiCombo = 0;
        setAIState(distance > 2.8 ? "APPROACH" : "FOOTSIE", random(0.28, 0.55));
      }
      break;
    }
    case "SIDESTEP":
      if (ai.aiSide === 0) ai.aiSide = Math.random() < 0.5 ? -1 : 1;
      ai.vz = ai.aiSide * 3.8;
      if (ai.aiTimer <= 0) {
        if (distance < 2.2 && ai.cooldown <= 0 && difficulty.stage >= 2) {
          ai.aiQueue = chooseAIComboQueue(ai, { isPunish: true });
          setAIState("ATTACK", 0.65);
        } else {
          setAIState("FOOTSIE", 0.4);
        }
      }
      break;
    case "JUGGLE_FOLLOWUP": {
      if (distance > 1.35) ai.vx = ai.facing * ai.definition.stats.speed * 0.22 * difficulty.speed;
      const canChainAir = Boolean(ai.attack && !ai.attack.special &&
        ai.attack.age >= Math.max((ai.attack.windup || 0.08) + 0.025, (ai.attack.duration || 0.33) * 0.4));
      if (distance < 1.95 && player.y > 0.2 && (!ai.attack && ai.cooldown <= 0 || canChainAir)) {
        const airStep = ai.aiQueue.length ? ai.aiQueue.shift() : "k";
        executeAIMove(ai, airStep);
      }
      if (ai.aiTimer <= 0 && player.y < 0.1) {
        ai.aiQueue.length = 0;
        setAIState("FOOTSIE", 0.35);
      }
      break;
    }
    default:
      setAIState("IDLE");
  }

  ai.blocking = ai.blockTimer > 0 && !(ai.attack?.special && ai.attack.age < ai.attack.windup);
  ai.guardMode = ai.blocking ? (ai.desiredGuardMode || "standing") : null;
  if (!ai.blocking) ai.desiredGuardMode = null;
  if (distance > 1.7) ai.vz += clamp(dz, -1, 1) * 33 * dt;
}

function movePlayer(dt) {
  moveFighter(player, opponent, inputState, dt);
}

function moveFighter(combatant, rival, state, dt) {
  if (!combatant) return;
  if (rival && !combatant.attack && (combatant.recovery || 0) <= 0) {
    combatant.facing = rival.x >= combatant.x ? 1 : -1;
  }
  let direction = 0;
  if (state.has("left")) direction -= 1;
  if (state.has("right")) direction += 1;
  const inRecovery = (combatant.recovery || 0) > 0;
  const canGuard = !inRecovery && !combatant.airborne && combatant.landingTime <= 0 && !combatant.attack &&
    combatant.parryTimer <= 0 && (combatant.stun <= 0 || combatant.blocking);
  const away = direction === -combatant.facing;
  const lowGuard = state.has("down") && (away || state.has("guard"));
  const pureCrouch = state.has("down") && !away && !state.has("guard");
  if (canGuard && pureCrouch) {
    combatant.guardMode = "crouch";
  } else {
    combatant.guardMode = canGuard && (away || state.has("guard") || (direction === 0 && !state.has("down"))) ?
      (lowGuard ? "low" : "standing") : null;
  }
  if (!inRecovery && combatant.blockTimer > 0 && !combatant.airborne && !combatant.attack?.special) {
    combatant.guardMode = lowGuard ? "low" : "standing";
  }
  combatant.blocking = combatant.guardMode === "standing" || combatant.guardMode === "low";
  // Grounded Wakeup Roll (Ukemi): hold up, down, or back during late landing recovery
  if (!combatant.airborne && combatant.landingTime > 0 && combatant.landingTime < 0.35 && !combatant.ukemiUsed) {
    const holdUp = state.has("up");
    const holdDown = state.has("down");
    const holdBack = away;
    if (holdUp || holdDown || holdBack) {
      combatant.ukemiUsed = true;
      combatant.dodgeTimer = 0.28;
      combatant.vz = holdUp ? -4.2 : holdDown ? 4.2 : 0;
      combatant.vx = holdBack ? -combatant.facing * 3.2 : 0;
      combatant.landingTime *= 0.5;
      combatant.stun *= 0.5;
      if (typeof spawnFloorDust === "function" && typeof scene !== "undefined") {
        spawnFloorDust(scene, combatant.x, combatant.z, 6);
      }
      spawnCallout("UKEMI!", combatant.x, combatant.y + 2.2, combatant.z);
      return;
    }
  }
  if (combatant.stun > 0 || inRecovery || combatant.airborne || combatant.landingTime > 0 || combatant.parryTimer > 0) return;
  if (direction) {
    combatant.vx += direction * combatant.definition.stats.speed * 22.8 * dt;
  }
}

function movePlayer2(dt) {
  moveFighter(opponent, player, p2InputState, dt);
}

function spawnSidestepGhost(combatant) {
  const ghost = combatant.root.clone();
  const ghostMaterial = new THREE.MeshBasicMaterial({
    color: combatant.definition.color, transparent: true, opacity: 0.13,
    depthWrite: false, side: THREE.DoubleSide
  });
  ghost.traverse((part) => {
    if (!part.isMesh) return;
    part.material = ghostMaterial;
    part.castShadow = false;
    part.receiveShadow = false;
  });
  scene.add(ghost);
  sidestepGhosts.push({ ghost, material: ghostMaterial, owner: combatant, life: 0.18 });
}

function clearSidestepGhosts(owner) {
  for (let i = sidestepGhosts.length - 1; i >= 0; i -= 1) {
    const entry = sidestepGhosts[i];
    if (owner && entry.owner !== owner) continue;
    scene.remove(entry.ghost);
    entry.material.dispose();
    sidestepGhosts.splice(i, 1);
  }
}

function updateSidestepGhosts(dt) {
  for (let i = sidestepGhosts.length - 1; i >= 0; i -= 1) {
    const entry = sidestepGhosts[i];
    entry.life -= dt;
    entry.material.opacity = 0.13 * Math.max(entry.life, 0) / 0.18;
    if (entry.life <= 0) {
      scene.remove(entry.ghost);
      entry.material.dispose();
      sidestepGhosts.splice(i, 1);
    }
  }
}

function springAccessory(piece, targetX, targetZ, dt) {
  if (!piece.spring) {
    piece.spring = { x: piece.joint.rotation.x, z: piece.joint.rotation.z, vx: 0, vz: 0 };
  }
  const spring = piece.spring;
  let remaining = Math.min(dt, 0.1);
  while (remaining > 0) {
    const step = Math.min(remaining, 1 / 120);
    spring.vx += ((targetX - spring.x) * 90 - spring.vx * 12) * step;
    spring.vz += ((targetZ - spring.z) * 90 - spring.vz * 12) * step;
    spring.x += spring.vx * step;
    spring.z += spring.vz * step;
    remaining -= step;
  }
  piece.joint.rotation.x = spring.x;
  piece.joint.rotation.z = spring.z;
}

function sampleKeyframes(time, frames) {
  for (let i = 1; i < frames.length; i += 1) {
    if (time <= frames[i][0]) {
      const [startTime, startValue] = frames[i - 1];
      const [endTime, endValue] = frames[i];
      const t = clamp((time - startTime) / Math.max(endTime - startTime, 0.001), 0, 1);
      return THREE.MathUtils.lerp(startValue, endValue, t * t * (3 - 2 * t));
    }
  }
  return frames[frames.length - 1][1];
}

function poseFighter(combatant, dt, opponentBody = null) {
  const { joints, definition, attack } = combatant;
  const movement = clamp(Math.hypot(combatant.vx, combatant.vz) / 2.5, 0, 1);
  combatant.animationTime += dt;
  combatant.walkPhase += dt * (3 + movement * 7.2);
  const step = Math.sin(combatant.walkPhase) * movement;
  const walkSign = combatant.vx * combatant.facing < -0.15 ? -1 : 1;
  const stride = step * walkSign;
  const bounce = Math.sin(combatant.animationTime * 6.5);
  const wide = definition.id === "renzi" ? 0.30 : definition.id === "schlein" ? 0.24 : 0.18;
  const guard = combatant.blocking ? 0.32 : 0;
  const sidestep = combatant.dodgeTimer > 0 && Math.abs(combatant.vz) > 0.3 && !combatant.airborne;
  const side = sidestep ? Math.sign(combatant.vz) : 0;
  const baseKnee = 0.22 + (bounce + 1) * 0.055;
  const leftKneeBend = baseKnee + Math.max(0, -stride) * 0.48;
  const rightKneeBend = baseKnee + 0.04 + Math.max(0, stride) * 0.48;

  // Authentic 3/4 Tekken fighting stance: angled toward opponent (+X) while open to camera (+Z)
  const stanceYaw = 0.52;
  joints.hips.rotation.set(0, stanceYaw + stride * 0.14, stride * 0.04 + bounce * 0.025);
  joints.torso.rotation.set(0, -0.10 - stride * 0.08, (definition.id === "schlein" ? -0.10 : -0.05) + bounce * 0.02);
  const breath = Math.sin(combatant.animationTime * 2.4);
  joints.torso.scale.set(1 + breath * 0.012, 1 + breath * 0.006, 1 + breath * 0.018);
  joints.head.rotation.set(0, 0.1, 0.04 - bounce * 0.02);

  // Compact boxing guard aligned along +X (elbows tucked near ribs, fists up guarding chin)
  const armAlignY = -(stanceYaw - 0.10);
  joints.leftShoulder.rotation.set(-0.24, armAlignY - 0.10 + stride * 0.14, 0.34 + guard + bounce * 0.05);
  joints.rightShoulder.rotation.set(-0.28, armAlignY + 0.05 - stride * 0.14, 0.36 + guard - bounce * 0.05);
  joints.leftElbow.rotation.set(-0.22, 0, 1.90 + guard + bounce * 0.06);
  joints.rightElbow.rotation.set(-0.18, 0, 1.95 + guard - bounce * 0.06);

  // Sagittal martial-arts footwork along the combat axis with clean hinge knees (knee.z = 0)
  joints.leftHip.rotation.set(0.24 - leftKneeBend * 0.48 + stride * 0.36, -0.18, -0.06 - wide * 0.32);
  joints.rightHip.rotation.set(-0.30 - rightKneeBend * 0.48 - stride * 0.36, 0.24, 0.06 + wide * 0.32);
  joints.leftKnee.rotation.set(leftKneeBend, 0, 0);
  joints.rightKnee.rotation.set(rightKneeBend, 0, 0);
  if (joints.leftAnkle) joints.leftAnkle.rotation.set(0, 0, 0);
  if (joints.rightAnkle) joints.rightAnkle.rotation.set(0, 0, 0);
  combatant.model.position.set(0, 0, 0);
  combatant.prop.rotation.z = -2.2;
  combatant.prop.visible = false;
  combatant.prop.scale.setScalar(1);

  let support = "both";
  let lift = 0;
  let handledKick = false;

  if (combatant.guardMode === "low" || combatant.guardMode === "crouch") {
    joints.leftHip.rotation.x -= 0.38;
    joints.rightHip.rotation.x -= 0.38;
    joints.leftKnee.rotation.x += 0.75;
    joints.rightKnee.rotation.x += 0.75;
    joints.torso.rotation.z -= 0.18;
  } else if (combatant.parryPose > 0) {
    joints.leftShoulder.rotation.y = -0.35;
    joints.leftShoulder.rotation.z = 1.9;
    joints.leftElbow.rotation.z = 0.45;
    joints.torso.rotation.y = 0.35;
  }

  combatant.root.rotation.y = 0;
  if (sidestep) {
    const dip = clamp(Math.abs(combatant.vz) / 3.8, 0, 1);
    joints.torso.rotation.x += side * 0.22 * dip;
    joints.torso.rotation.z -= side * 0.13 * dip;
    joints.hips.rotation.y += side * 0.3 * dip;
    joints.leftHip.rotation.x -= 0.16 * dip;
    joints.rightHip.rotation.x -= 0.16 * dip;
    joints.leftKnee.rotation.x += 0.32 * dip;
    joints.rightKnee.rotation.x += 0.32 * dip;
    combatant.root.rotation.y = side * 0.18 * dip;
  }
  if (attack && !combatant.airborne && combatant.landingTime <= 0) {
    const progress = clamp(attack.age / Math.max(attack.duration, 0.001), 0, 1);
    const impact = clamp(attack.windup / Math.max(attack.duration, 0.001), 0.01, 0.95);
    const holdEnd = Math.min(impact + 0.065 / Math.max(attack.duration, 0.001), 0.98);
    const strike = sampleKeyframes(progress, [
      [0, 0], [impact * 0.6, 0], [impact, 1], [holdEnd, 1], [1, 0]
    ]);
    const crouch = sampleKeyframes(progress, [
      [0, 0], [impact * 0.6, 1], [impact, 0], [1, 0]
    ]);
    const isKickLimb = attack.limb === "leftKick" || attack.limb === "rightKick";
    if (!isKickLimb) {
      joints.torso.rotation.y -= crouch * 0.32;
      joints.hips.rotation.y += crouch * 0.18;
      joints.leftKnee.rotation.x += crouch * 0.25 + strike * 0.08;
      joints.rightKnee.rotation.x += crouch * 0.12 + strike * 0.26;
      combatant.model.position.x += strike * 0.15 - crouch * 0.1;
    }
    const punch = (punchSide, angle = 1.48, amount = strike) => {
      const isLeft = punchSide === "left";
      const shoulder = isLeft ? joints.leftShoulder : joints.rightShoulder;
      const elbow = isLeft ? joints.leftElbow : joints.rightElbow;
      const offShoulder = isLeft ? joints.rightShoulder : joints.leftShoulder;
      const offElbow = isLeft ? joints.rightElbow : joints.leftElbow;
      const hipDrive = isLeft ? 0.32 : 0.18;
      const torsoDrive = isLeft ? 0.52 : 0.30;
      joints.hips.rotation.y = stanceYaw - crouch * 0.16 + amount * hipDrive;
      joints.torso.rotation.y = -0.10 - crouch * 0.30 + amount * torsoDrive;
      joints.torso.rotation.z -= amount * 0.12;
      // Counter-rotate shoulder yaw so the fist drives dead-straight along +X into the opponent!
      const punchAlignY = -(joints.hips.rotation.y + joints.torso.rotation.y);
      shoulder.rotation.y = THREE.MathUtils.lerp(shoulder.rotation.y, punchAlignY, amount);
      shoulder.rotation.z = THREE.MathUtils.lerp(shoulder.rotation.z - crouch * 0.35, angle, amount);
      shoulder.rotation.x = THREE.MathUtils.lerp(shoulder.rotation.x, -0.04, amount);
      elbow.rotation.z = THREE.MathUtils.lerp(elbow.rotation.z + crouch * 0.30, 0.08, amount);
      elbow.rotation.x = THREE.MathUtils.lerp(elbow.rotation.x, -0.04, amount);
      // Pull off-hand tightly back to guard the chin
      offShoulder.rotation.y = THREE.MathUtils.lerp(offShoulder.rotation.y, punchAlignY * 0.65, amount);
      offShoulder.rotation.z = THREE.MathUtils.lerp(offShoulder.rotation.z, 0.52, amount);
      offElbow.rotation.z = THREE.MathUtils.lerp(offElbow.rotation.z, 1.92, amount);
    };

    const uppercut = attack.kind === "launcher" ||
      (attack.commandNormal && attack.launch) ||
      (attack.special && definition.id === "meloni");
    if (attack.isThrow) {
      joints.torso.rotation.y = -0.05 + strike * 0.24;
      joints.torso.rotation.z -= strike * 0.18;
      joints.leftShoulder.rotation.z = THREE.MathUtils.lerp(joints.leftShoulder.rotation.z, 1.55, strike);
      joints.rightShoulder.rotation.z = THREE.MathUtils.lerp(joints.rightShoulder.rotation.z, 1.55, strike);
      joints.leftElbow.rotation.z = THREE.MathUtils.lerp(joints.leftElbow.rotation.z, 0.42, strike);
      joints.rightElbow.rotation.z = THREE.MathUtils.lerp(joints.rightElbow.rotation.z, 0.42, strike);
      combatant.model.position.x += strike * 0.22;
    } else if (attack.limb === "leftPunch") punch("left");
    else if (attack.limb === "rightPunch" && !uppercut) punch("right");
    else if (attack.limb === "leftKick") {
      applyKickAnimation(joints, {
        style: "roundhouse",
        side: "left",
        progress,
        height: attack.low ? "low" : "high"
      });
      handledKick = true;
    } else if (attack.limb === "rightKick") {
      const style = (attack.comboMove === "heel" || attack.comboMove === "roundhouse")
        ? "axe"
        : (attack.kind === "spin" || attack.kind === "eco-spin")
          ? "roundhouse"
          : "side";
      applyKickAnimation(joints, { style, side: "right", progress });
      handledKick = true;
    }

    if (uppercut) {
      const rise = sampleKeyframes(progress, [
        [0, 0], [impact * 0.6, 0], [impact, 1],
        [holdEnd, 1], [1, 0]
      ]);
      punch("right", 2.55, rise);
      joints.leftHip.rotation.x -= crouch * 0.42;
      joints.rightHip.rotation.x -= crouch * 0.42;
      joints.leftKnee.rotation.x += crouch * 0.80;
      joints.rightKnee.rotation.x += crouch * 0.80;
      joints.hips.rotation.z -= crouch * 0.18;
      lift = rise * 0.10;
    }

    if (attack.comboMove === "straight") {
      joints.torso.rotation.z -= strike * 0.2;
      combatant.model.position.x += strike * 0.18;
    }

    if (attack.special) {
      const propScale = sampleKeyframes(progress, [
        [0, 0.25], [0.09, 1.14], [0.16, 1], [0.85, 1], [1, 0.25]
      ]);
      combatant.prop.visible = true;
      combatant.prop.scale.setScalar(propScale);
      switch (definition.id) {
        case "meloni":
          joints.leftShoulder.rotation.z = THREE.MathUtils.lerp(joints.leftShoulder.rotation.z - crouch * 0.4, 1.65, strike);
          joints.rightShoulder.rotation.z = THREE.MathUtils.lerp(joints.rightShoulder.rotation.z - crouch * 0.4, 1.65, strike);
          joints.leftElbow.rotation.z = THREE.MathUtils.lerp(joints.leftElbow.rotation.z + crouch * 0.3, 0.12, strike);
          joints.rightElbow.rotation.z = THREE.MathUtils.lerp(joints.rightElbow.rotation.z + crouch * 0.3, 0.12, strike);
          combatant.model.position.x += strike * 0.22;
          break;
        case "salvini":
          joints.rightShoulder.rotation.z = sampleKeyframes(progress, [
            [0, 1.05], [impact * 0.6, 2.9], [impact, 1.4],
            [holdEnd, 1.4], [1, 1.05]
          ]);
          joints.rightElbow.rotation.z = THREE.MathUtils.lerp(1.2, 0.2, strike);
          joints.torso.rotation.z += crouch * 0.2 - strike * 0.24;
          joints.leftShoulder.rotation.z += crouch * 0.8;
          lift = Math.sin(progress * Math.PI) * 0.20;
          joints.leftKnee.rotation.x += Math.sin(progress * Math.PI) * 0.45;
          break;
        case "tajani":
          joints.leftShoulder.rotation.z += crouch * 1.1;
          joints.leftElbow.rotation.z += crouch * 0.7;
          joints.rightShoulder.rotation.z -= crouch * 0.5;
          joints.rightElbow.rotation.z += crouch * 0.5;
          joints.torso.rotation.z += crouch * 0.2;
          break;
        case "renzi":
          joints.leftShoulder.rotation.z -= strike * 0.5;
          joints.torso.rotation.y += strike * 0.4;
          break;
        case "calenda":
          joints.rightShoulder.rotation.z = THREE.MathUtils.lerp(joints.rightShoulder.rotation.z + crouch * 1.6, 1.4, strike);
          joints.leftShoulder.rotation.z += crouch * 1.3 - strike * 0.5;
          joints.leftElbow.rotation.z -= strike * 0.7;
          joints.torso.rotation.z += crouch * 0.25 - strike * 0.3;
          combatant.model.position.x += strike * 0.16;
          break;
        case "schlein":
          joints.rightShoulder.rotation.z = THREE.MathUtils.lerp(joints.rightShoulder.rotation.z - crouch * 0.3, 2.45, strike);
          joints.rightShoulder.rotation.x -= strike * 0.9;
          joints.rightElbow.rotation.y += Math.sin(attack.age * 20) * strike * 0.5;
          joints.torso.rotation.z += crouch * 0.2 - strike * 0.2;
          lift = Math.max(0, strike * 0.10 - crouch * 0.04);
          break;
        case "conte":
          joints.rightShoulder.rotation.z -= crouch * 0.45;
          joints.rightShoulder.rotation.y -= strike * 0.6;
          joints.rightElbow.rotation.z += Math.sin(progress * Math.PI * 4) * strike * 0.25;
          joints.rightElbow.rotation.x += strike * 0.45;
          combatant.model.position.x += strike * 0.2;
          joints.head.rotation.z -= crouch * 0.15;
          break;
        case "bonelli":
          joints.rightShoulder.rotation.z = THREE.MathUtils.lerp(joints.rightShoulder.rotation.z, 2.6, strike);
          joints.rightElbow.rotation.z = THREE.MathUtils.lerp(joints.rightElbow.rotation.z, 0.3, strike);
          joints.leftShoulder.rotation.z -= strike * 0.5;
          combatant.prop.rotation.z += progress * Math.PI * 2;
          break;
      }
    }
  }

  if (!handledKick) {
    updateGroundedRig(joints, { support, lift });
  }

  const recoil = clamp(combatant.reactionTime / 0.3, 0, 1);
  joints.torso.rotation.z += recoil * 0.55;
  if ((combatant.recovery || 0) > 0) {
    joints.torso.rotation.z -= clamp(combatant.recovery / SPECIAL_FRAME_DATA.whiffRecoverySeconds, 0, 1) * 0.22;
  }
  joints.head.rotation.z += recoil * 0.2;
  const tumbleBlend = combatant.airborne
    ? 1
    : combatant.landingTime > 0
      ? clamp(Math.abs(Math.sin(combatant.airRotation)), 0, 1)
      : 0;
  if (tumbleBlend > 0.01) {
    // Tuck limbs closer to the torso during airborne tumble / grounded knockdown so nothing juts into the floor
    joints.torso.rotation.z = THREE.MathUtils.lerp(joints.torso.rotation.z, 0.08, tumbleBlend);
    joints.leftShoulder.rotation.z = THREE.MathUtils.lerp(joints.leftShoulder.rotation.z, 0.22, tumbleBlend);
    joints.rightShoulder.rotation.z = THREE.MathUtils.lerp(joints.rightShoulder.rotation.z, -0.12, tumbleBlend);
    joints.leftElbow.rotation.z = THREE.MathUtils.lerp(joints.leftElbow.rotation.z, 0.42, tumbleBlend);
    joints.rightElbow.rotation.z = THREE.MathUtils.lerp(joints.rightElbow.rotation.z, 0.38, tumbleBlend);
    joints.leftHip.rotation.z = THREE.MathUtils.lerp(joints.leftHip.rotation.z, -0.08, tumbleBlend);
    joints.rightHip.rotation.z = THREE.MathUtils.lerp(joints.rightHip.rotation.z, 0.08, tumbleBlend);
    joints.leftKnee.rotation.x = THREE.MathUtils.lerp(joints.leftKnee.rotation.x, 0.32, tumbleBlend);
    joints.rightKnee.rotation.x = THREE.MathUtils.lerp(joints.rightKnee.rotation.x, 0.28, tumbleBlend);
  }
  combatant.model.rotation.z = combatant.airRotation;
  if (Math.abs(combatant.airRotation) > 1e-5) {
    const offset = typeof computeAirborneModelOffset === "function"
      ? computeAirborneModelOffset(combatant.airRotation, definition.height)
      : (() => {
          const h = definition.height || 1;
          const c = Math.cos(combatant.airRotation);
          const s = Math.sin(combatant.airRotation);
          const minY = h * (Math.min(-0.50 * s, 0.56 * s) + Math.min((0.11 / h) * c, 2.56 * c));
          return { x: 1.18 * h * s, y: Math.max(0, 0.11 - minY) };
        })();
    combatant.model.position.x += offset.x;
    combatant.model.position.y += offset.y;
  }
  if (opponentBody) {
    const target = typeof _headTargetVec !== "undefined" ? _headTargetVec : new THREE.Vector3();
    opponentBody.joints.head.getWorldPosition(target);
    joints.head.parent.worldToLocal(target);
    target.sub(joints.head.position);
    const yaw = Math.atan2(target.x, target.z);
    const pitch = -Math.atan2(target.y, Math.hypot(target.x, target.z));
    const tracking = 1 - Math.exp(-8 * dt);
    const previousYaw = combatant.headYaw ?? 0;
    const yawDelta = Math.atan2(Math.sin(yaw - previousYaw), Math.cos(yaw - previousYaw));
    combatant.headYaw = previousYaw + yawDelta * tracking;
    combatant.headPitch = THREE.MathUtils.lerp(combatant.headPitch ?? 0, pitch, tracking);
    joints.head.rotation.y = combatant.headYaw;
    joints.head.rotation.x = combatant.headPitch;
  }
  const action = attack ? Math.sin(clamp(attack.age / attack.duration, 0, 1) * Math.PI) : 0;
  const motionX = clamp(combatant.vz * 0.06 + (combatant.vy || 0) * 0.025, -0.35, 0.35);
  const motionZ = clamp(combatant.vx * combatant.facing * 0.04 + joints.torso.rotation.z * 0.5 + action * 0.2, -0.45, 0.45);
  for (const piece of combatant.clothing) {
    const { side: pieceSide, kind } = piece;
    const strength = kind === "hair" ? 0.35 : kind === "tie" ? 0.55 : kind === "coat" ? 0.65 : 1;
    const legLift = kind === "coat"
      ? Math.max(0, -(pieceSide < 0 ? joints.leftHip.rotation.x : joints.rightHip.rotation.x) - 0.25)
      : 0;
    const baseX = kind === "scarf" ? -0.4 : kind === "coat" ? -legLift * 0.45 : 0;
    const baseZ = kind === "coat"
      ? pieceSide * (0.09 + legLift * 0.42)
      : kind === "scarf"
        ? pieceSide * 0.08
        : 0;
    const flutter = Math.sin(combatant.animationTime * 4 + pieceSide) * 0.025;
    springAccessory(piece, baseX - motionX * strength + flutter, baseZ - motionZ * strength + flutter, dt);
  }
  if (typeof setFighterHandPose === "function") {
    const openHands = Boolean(
      combatant.parryPose > 0 ||
      (attack && attack.special && !combatant.prop?.visible) ||
      (typeof victory !== "undefined" && victory?.winner === combatant)
    );
    setFighterHandPose(combatant, openHands ? "open" : "fist");
  }
  if (typeof setFighterExpression === "function") {
    const targetExpression = combatant.health <= 0
      ? "ko"
      : (combatant.reactionTime > 0 || combatant.airborne || combatant.landingTime > 0)
        ? "hit"
        : attack
          ? "attack"
          : "neutral";
    setFighterExpression(combatant, targetExpression);
  }
}

function updateCombatant(combatant, dt, opponentBody, options = {}) {
  if (!combatant) return;
  combatant.cooldown = Math.max(0, combatant.cooldown - dt);
  combatant.recovery = Math.max(0, (combatant.recovery || 0) - dt);
  combatant.comboWindow = Math.max(0, (combatant.comboWindow || 0) - dt);
  if (combatant.input) {
    advanceInputClock(combatant.input, dt);
    if (combatant.stun > 0 || combatant.airborne || combatant.landingTime > 0) clearComboInput(combatant.input);
  }
  combatant.stun = Math.max(0, combatant.stun - dt);
  combatant.reactionTime = Math.max(0, combatant.reactionTime - dt);
  combatant.dodgeTimer = Math.max(0, combatant.dodgeTimer - dt);
  combatant.blockTimer = Math.max(0, combatant.blockTimer - dt);
  combatant.parryTimer = Math.max(0, (combatant.parryTimer || 0) - dt);
  combatant.parryRecovery = Math.max(0, (combatant.parryRecovery || 0) - dt);
  combatant.parryPose = Math.max(0, (combatant.parryPose || 0) - dt);
  combatant.risingTimer = Math.max(0, (combatant.risingTimer || 0) - dt);
  combatant.throwBreakTimer = Math.max(0, (combatant.throwBreakTimer || 0) - dt);
  if (!combatant.isPlayer && (typeof gameMode === "undefined" || gameMode !== "versus") && combatant.blockTimer <= 0) {
    combatant.blocking = false;
    combatant.guardMode = null;
  }

  if (combatant.attack) {
    combatant.attack.age += dt;
    const progress = combatant.attack.age / Math.max(combatant.attack.duration, 0.001);
    if (combatant.attack.special && combatant.attack.kind === "rush" && !combatant.attack.rushed && progress >= SPECIAL_FRAME_DATA.activeStart) {
      combatant.attack.rushed = true;
      combatant.x += combatant.facing * 0.48;
      combatant.root.position.x = combatant.x;
    }
    if (!options.skipTryHit) tryHit(combatant, opponentBody);
    if (combatant.attack && combatant.attack.special && !combatant.attack.recoveryTriggered && !combatant.attack.landedUnblocked && progress >= SPECIAL_FRAME_DATA.activeEnd) {
      combatant.attack.recoveryTriggered = true;
      combatant.recovery = SPECIAL_FRAME_DATA.whiffRecoverySeconds;
      combatant.cooldown = Math.max(combatant.cooldown, SPECIAL_FRAME_DATA.whiffRecoverySeconds);
      combatant.blocking = false;
      combatant.guardMode = null;
    }
    if (combatant.attack && combatant.attack.age > combatant.attack.duration) {
      combatant.attack = null;
      if (combatant.input) endComboAttack(combatant.input);
    }
  }

  if ((combatant.isPlayer || (typeof gameMode !== "undefined" && gameMode === "versus")) && combatant.input) {
    consumeBufferedAttack(combatant);
  }
  const aura = combatant.root.getObjectByName("bossAura");
  if (aura) aura.material.opacity = 0.1 + (Math.sin(combatant.animationTime * 5) + 1) * 0.035;
  combatant.vy -= (combatant.airborne && combatant.juggle?.hits ? 10.5 : 13.5) * dt;
  combatant.y += combatant.vy * dt;
  if (combatant.y < 0) {
    combatant.y = 0;
    if (combatant.airborne) {
      combatant.airborne = false;
      combatant.juggle = null;
      combatant.airRotation = Math.atan2(Math.sin(combatant.airRotation), Math.cos(combatant.airRotation));
      combatant.landingTargetRotation = combatant.airRotation < -Math.PI / 2 ? -Math.PI / 2 : Math.PI / 2;
      combatant.landingTime = 0.55;
      combatant.ukemiUsed = false;
      combatant.stun = Math.max(combatant.stun, 0.55);
      shake = Math.max(shake, 0.18);
      if (typeof dynamicCamera !== "undefined" && typeof dynamicCamera.triggerShake === "function") {
        dynamicCamera.triggerShake(0.18);
      }
      if (typeof spawnFloorDust === "function" && typeof scene !== "undefined") {
        spawnFloorDust(scene, combatant.x, combatant.z, 8);
      }
    }
    combatant.vy = 0;
  }
  if (combatant.airborne) {
    combatant.airRotation += 7 * dt;
  } else if (combatant.landingTime > 0) {
    combatant.landingTime = Math.max(0, combatant.landingTime - dt);
    const targetRotation = combatant.landingTime < 0.25 ? 0 : (combatant.landingTargetRotation ?? Math.PI / 2);
    const delta = Math.atan2(Math.sin(targetRotation - combatant.airRotation), Math.cos(targetRotation - combatant.airRotation));
    combatant.airRotation += delta * (1 - Math.exp(-12 * dt));
    combatant.airRotation = Math.atan2(Math.sin(combatant.airRotation), Math.cos(combatant.airRotation));
  } else {
    combatant.landingTargetRotation = null;
    combatant.ukemiUsed = false;
    combatant.airRotation *= Math.exp(-12 * dt);
  }
  if (combatant.hitCombo && !combatant.airborne && combatant.landingTime <= 0 && combatant.stun <= 0) {
    combatant.hitCombo = null;
    updateComboBadge(combatant);
  }
  combatant.x += combatant.vx * dt;
  combatant.z += combatant.vz * dt;
  combatant.vx *= Math.pow(0.0007, dt);
  combatant.vz *= Math.pow(0.003, dt);
  combatant.x = clamp(combatant.x, -6.1, 6.1);
  combatant.z = clamp(combatant.z, -2.65, 2.65);

  const target = opponentBody;
  if (target && !combatant.attack && (combatant.recovery || 0) <= 0) {
    combatant.facing = target.x >= combatant.x ? 1 : -1;
  }
  if (target && Math.abs(combatant.x - target.x) < 0.78 && Math.abs(combatant.z - target.z) < 0.55) {
    const overlap = 0.78 - Math.abs(combatant.x - target.x);
    const direction = combatant.x <= target.x ? -1 : 1;
    combatant.x = clamp(combatant.x + direction * Math.max(0.01, overlap * 0.55), -6.1, 6.1);
  }
  combatant.root.position.set(combatant.x, combatant.y, combatant.z);
  combatant.root.scale.x = combatant.facing;
  poseFighter(combatant, dt, opponentBody);
  if (combatant.dodgeTimer > 0 && Math.abs(combatant.vz) > 0.8 && !combatant.airborne) {
    combatant.ghostTimer = (combatant.ghostTimer ?? 0) - dt;
    if (combatant.ghostTimer <= 0) {
      spawnSidestepGhost(combatant);
      combatant.ghostTimer = 0.09;
    }
  } else combatant.ghostTimer = 0;
}

function updateBallots(dt) {
  nextBallot -= dt;
  if (nextBallot <= 0) {
    nextBallot = random(0.42, 1.2);
    spawnBallot(random(-7.5, 7.5), random(3, 7), random(-6.5, 0), Math.random() < 0.5 ? -1 : 1);
  }
  for (let i = ballots.length - 1; i >= 0; i -= 1) {
    const ballot = ballots[i];
    ballot.life -= dt;
    ballot.mesh.position.x += ballot.vx * dt;
    ballot.mesh.position.y += ballot.vy * dt;
    ballot.mesh.position.z += ballot.vz * dt;
    ballot.mesh.rotation.set(ballot.mesh.rotation.x + dt * ballot.spin, ballot.mesh.rotation.y + dt * ballot.spin * 0.5, ballot.mesh.rotation.z + dt * ballot.spin * 0.2);
    if (ballot.projectile) checkSingleProjectile(ballot);
    if (ballot.life <= 0 || Math.abs(ballot.mesh.position.x) > 10 || ballot.mesh.position.y < -1) {
      scene.remove(ballot.mesh);
      ballot.mesh.traverse?.((part) => {
        if (!part.isMesh) return;
        if (typeof ballotGeometry === "undefined" || part.geometry !== ballotGeometry) {
          part.geometry?.dispose?.();
        }
        if (typeof ballotMaterialCache === "undefined" || ballotMaterialCache.get(ballot.color) !== part.material) {
          part.material?.dispose?.();
        }
      });
      ballots.splice(i, 1);
    }
  }
}

function checkSingleProjectile(ballot) {
  if (ballot.hit || !matchActive) return;
  const source = ballot.owner;
  const target = source === player ? opponent : player;
  if (!source || !target) return;
  const zLimit = ballot.wideZ || 0.85;
  if (Math.abs(ballot.mesh.position.x - target.x) < 0.48 &&
      Math.abs(ballot.mesh.position.z - target.z) < zLimit &&
      Math.abs(ballot.mesh.position.y - target.y - 1.1) < 1.25) {
    ballot.hit = true;
    ballot.life = 0;
    resolveCombatImpact(source, target, { ...ballot, damage: ballot.damage ?? 14 }, ballot.mesh.position);
  }
}

function updateParticles(dt) {
  for (let i = particles.length - 1; i >= 0; i -= 1) {
    const particle = particles[i];
    particle.life -= dt;
    particle.vy -= 8 * dt;
    particle.mesh.position.x += particle.vx * dt;
    particle.mesh.position.y += particle.vy * dt;
    particle.mesh.position.z += particle.vz * dt;
    particle.mesh.scale.multiplyScalar(Math.pow(0.985, dt * 60));
    if (particle.life <= 0) {
      scene.remove(particle.mesh);
      if (typeof burstGeometry === "undefined" || particle.mesh.geometry !== burstGeometry) {
        particle.mesh.geometry.dispose();
      }
      if (typeof burstMaterialCache === "undefined" || burstMaterialCache.get(particle.color) !== particle.mesh.material) {
        particle.mesh.material.dispose();
      }
      particles.splice(i, 1);
    }
  }
}

function updateImpactEffects(dt) {
  for (let i = impactEffects.length - 1; i >= 0; i -= 1) {
    const effect = impactEffects[i];
    effect.life -= dt;
    const progress = clamp(1 - Math.max(effect.life, 0) / effect.duration, 0, 1);
    const fade = 1 - progress;
    if (effect.mesh.material) effect.mesh.material.opacity = fade;
    if (effect.kind === "spark") {
      effect.mesh.position.addScaledVector(effect.velocity, dt);
      effect.velocity.multiplyScalar(Math.exp(-9 * dt));
      effect.velocity.y -= 6.5 * dt;
      if (effect.baseScale) {
        const pulse = (0.55 + fade * 0.65) * (1 + Math.sin(progress * Math.PI * 3) * 0.16);
        effect.mesh.scale.copy(effect.baseScale).multiplyScalar(pulse);
      }
    } else if (effect.kind === "flare") {
      const flareScale = (effect.baseSize || 2.1) * (0.45 + Math.sin(Math.min(progress * 1.4, 1) * Math.PI) * 0.95);
      effect.mesh.scale.set(flareScale, flareScale, 1);
    } else {
      const maxScale = effect.maxScale || 2.2;
      effect.mesh.scale.setScalar(0.22 + (1 - Math.pow(1 - progress, 2)) * maxScale);
      effect.mesh.quaternion.copy(camera.quaternion);
    }
    if (effect.life <= 0) {
      scene.remove(effect.mesh);
      effect.mesh.material.dispose();
      impactEffects.splice(i, 1);
    }
  }
}

function checkTimer(dt) {
  if (!matchActive) return;
  if (!Number.isFinite(elapsed)) {
    timerNode.textContent = "∞";
    return;
  }
  elapsed = Math.max(0, elapsed - dt);
  timerNode.textContent = `${Math.ceil(elapsed)}`;
  if (typeof tenSecondBellRung !== "undefined" && !tenSecondBellRung && elapsed <= 10 && elapsed > 0) {
    tenSecondBellRung = true;
    if (typeof sound !== "undefined") sound.bell?.("warning");
  }
  if (elapsed === 0) {
    const winner = player.health / 100 >= opponent.health / (opponent.maxHealth || 100) ? player : opponent;
    finishMatch(winner, "timeout");
  }
}

function updateVictory(dt) {
  const { winner, loser } = victory;
  victory.time += dt;

  winner.vy -= 13.5 * dt;
  winner.y = Math.max(0, winner.y + winner.vy * dt);
  if (winner.y === 0) winner.vy = 0;
  winner.root.position.set(winner.x, winner.y, winner.z);
  winner.root.rotation.y = 0;
  winner.airRotation *= Math.exp(-8 * dt);
  winner.reactionTime = Math.max(0, winner.reactionTime - dt);
  poseFighter(winner, dt);
  if (winner.prop) {
    winner.prop.visible = true;
    const t = clamp(victory.time / 0.24, 0, 1);
    const winPropScale = t < 0.65
      ? THREE.MathUtils.lerp(0.25, 1.12, t / 0.65)
      : THREE.MathUtils.lerp(1.12, 1, (t - 0.65) / 0.35);
    winner.prop.scale.setScalar(winPropScale);
  }
  if (loser.prop) {
    loser.prop.visible = false;
    loser.prop.scale.setScalar(1);
  }
  if (typeof setFighterExpression === "function") {
    setFighterExpression(winner, "victory");
    setFighterExpression(loser, victory.reason === "knockout" ? "ko" : "hit");
  }
  const celebration = Math.min(victory.time / 0.55, 1);
  const pump = Math.sin(victory.time * 5);
  winner.joints.rightShoulder.rotation.z = THREE.MathUtils.lerp(
    winner.joints.rightShoulder.rotation.z, 2.8 + pump * 0.22, celebration
  );
  winner.joints.rightElbow.rotation.z = THREE.MathUtils.lerp(
    winner.joints.rightElbow.rotation.z, 0.25 + pump * 0.3, celebration
  );
  if (winner.definition.id === "conte" || winner.definition.id === "tajani") {
    winner.joints.leftElbow.rotation.z += Math.sin(victory.time * 3) * 0.25 * celebration;
  }

  loser.vy -= 13.5 * dt;
  loser.y = Math.max(0, loser.y + loser.vy * dt);
  if (loser.y === 0) {
    loser.vy = 0;
    loser.airborne = false;
    if (!victory.koSlammed && victory.reason === "knockout") {
      victory.koSlammed = true;
      victory.groundAt = victory.time;
      koSlowMo = 0;
      shake = Math.max(shake, 0.24);
      if (typeof dynamicCamera !== "undefined" && typeof dynamicCamera.triggerShake === "function") {
        dynamicCamera.triggerShake(0.24);
      }
      spawnBurst(loser, "#e2c896", 10);
      const isFinalOutcome = victory.outcome === "champion" || victory.outcome === "versus-p1" || victory.outcome === "versus-p2";
      const maxHp = winner.maxHealth || 100;
      const hpPct = (winner.health / maxHp) * 100;
      const roundCallout = hpPct >= 100
        ? "PERFECT!"
        : hpPct <= 15
          ? "GREAT!"
          : `${winner.definition.name.toUpperCase()} WINS!`;
      showAnnouncer(
        "K.O. — MOZIONE APPROVATA!",
        isFinalOutcome ? "FINITO IL DIBATTITO" : roundCallout,
        { ko: true, duration: 1.65 }
      );
      if (!isFinalOutcome && typeof spawnCallout === "function") {
        spawnCallout(roundCallout, winner.x, winner.y + 2.75, winner.z);
      }
    }
  }
  loser.x = clamp(loser.x + loser.vx * dt, -6.1, 6.1);
  loser.vx *= Math.exp(-5 * dt);
  loser.root.position.set(loser.x, loser.y, loser.z);
  loser.root.rotation.y = 0;
  const settle = 1 - Math.exp(-8 * dt);
  const fall = Math.atan2(Math.sin(Math.PI / 2 - loser.airRotation), Math.cos(Math.PI / 2 - loser.airRotation));
  loser.airRotation += fall * settle;
  loser.airRotation = Math.atan2(Math.sin(loser.airRotation), Math.cos(loser.airRotation));
  loser.model.rotation.z = loser.airRotation;
  const loserOffset = typeof computeAirborneModelOffset === "function"
    ? computeAirborneModelOffset(loser.airRotation, loser.definition.height, { minXLocal: -0.34, maxXLocal: 0.42 })
    : (() => {
        const h = loser.definition.height || 1;
        const c = Math.cos(loser.airRotation);
        const s = Math.sin(loser.airRotation);
        const minY = h * (Math.min(-0.34 * s, 0.42 * s) + Math.min((0.11 / h) * c, 2.56 * c));
        return { x: 1.18 * h * s, y: Math.max(0, 0.11 - minY) };
      })();
  loser.model.position.x = loserOffset.x;
  loser.model.position.y = loserOffset.y;
  loser.joints.hips.rotation.z = THREE.MathUtils.lerp(loser.joints.hips.rotation.z, 0, settle);
  loser.joints.torso.rotation.y = THREE.MathUtils.lerp(loser.joints.torso.rotation.y, Math.PI / 2, settle);
  loser.joints.torso.rotation.z = THREE.MathUtils.lerp(loser.joints.torso.rotation.z, 0, settle);
  loser.joints.leftShoulder.rotation.z = THREE.MathUtils.lerp(loser.joints.leftShoulder.rotation.z, 0.45, settle);
  loser.joints.leftElbow.rotation.z = THREE.MathUtils.lerp(loser.joints.leftElbow.rotation.z, 0.25, settle);
  loser.joints.rightShoulder.rotation.z = THREE.MathUtils.lerp(loser.joints.rightShoulder.rotation.z, -0.45, settle);
  loser.joints.rightElbow.rotation.z = THREE.MathUtils.lerp(loser.joints.rightElbow.rotation.z, 0.25, settle);
  for (const joint of [loser.joints.leftHip, loser.joints.rightHip, loser.joints.leftKnee, loser.joints.rightKnee]) {
    joint.rotation.x = THREE.MathUtils.lerp(joint.rotation.x, 0, settle);
    joint.rotation.z = THREE.MathUtils.lerp(joint.rotation.z, 0, settle);
  }
  const groundAge = victory.groundAt !== null && victory.groundAt !== undefined ? victory.time - victory.groundAt : victory.time;
  if (victory.time >= 1.8 && victory.koSlammed && groundAge >= 1.25 && !victory.champion) finishRoundTransition(victory.outcome);
}

function update(dt) {
  if (dt <= 0) return;
  if (matchActive) {
    movePlayer(dt);
    if (gameMode === "versus") movePlayer2(dt);
    else if (gameMode === "training") {
      if (typeof stepTrainingDummy === "function" && trainingState) {
        const prevPHp = player?.health;
        const prevOHp = opponent?.health;
        const prevPMeter = player?.superMeter;
        stepTrainingDummy(trainingState, opponent, player, dt, {
          onAttack: (dummy, step) => executeAIMove(dummy, step)
        });
        if (player?.health !== prevPHp || opponent?.health !== prevOHp || player?.superMeter !== prevPMeter) {
          updateHealthDisplay();
        }
      }
    } else updateAI(dt);
    updateCombatant(player, dt, opponent, { skipTryHit: true });
    updateCombatant(opponent, dt, player, { skipTryHit: true });
    if (matchActive) {
      const pCanHit = canMeleeHit(player, opponent);
      const oCanHit = canMeleeHit(opponent, player);
      if (pCanHit && oCanHit) {
        resolveClash(player, opponent);
      } else {
        if (player?.attack) tryHit(player, opponent);
        if (matchActive && hitStop <= 0 && opponent?.attack) tryHit(opponent, player);
      }
    }
    const pStartupFlash = Boolean(player?.attack?.special && player.attack.age < player.attack.windup);
    const oStartupFlash = Boolean(opponent?.attack?.special && opponent.attack.age < opponent.attack.windup);
    setSpecialReadyGlow(player, canUseSpecial(player) || pStartupFlash, player?.animationTime || 0);
    setSpecialReadyGlow(opponent, canUseSpecial(opponent) || oStartupFlash, opponent?.animationTime || 0);
    checkTimer(dt);
  } else if (victory) {
    updateVictory(dt);
  } else if (typeof updateShowcaseFighters === "function") {
    updateShowcaseFighters(dt);
  }
  if (typeof sound !== "undefined") {
    sound.setUrgency?.(Boolean(
      matchActive &&
      player &&
      opponent &&
      ((typeof elapsed !== "undefined" && elapsed <= 10) || player.health <= 25 || opponent.health <= 25)
    ));
  }
  if (typeof updateHitFlash === "function") {
    updateHitFlash(player, dt);
    updateHitFlash(opponent, dt);
  }
  if (typeof updateSwooshTrails === "function" && typeof scene !== "undefined") updateSwooshTrails(scene, dt);
  if (typeof updateFloorDust === "function" && typeof scene !== "undefined") updateFloorDust(scene, dt);
  if (typeof superFreeze !== "undefined" && superFreeze?.update) {
    superFreeze.update(dt, typeof atmosphere !== "undefined" ? atmosphere : null);
  }
  arena.update(
    dt,
    [player, opponent],
    (bx, by, bz, dir) => {
      spawnBallot(bx, by, bz, dir, "#f6efdc", 1.15);
    },
    (c) => {
      if (!matchActive || !c || c.health <= 0) return;
      if (!c.airborne && (c.stun || 0) <= 0) return;
      const rival = c === player ? opponent : player;
      c.health = Math.max(0, c.health - 4);
      c.stun = Math.max(c.stun || 0, 0) + 0.15;
      c.reactionTime = Math.max(c.reactionTime || 0, 0.25);
      shake = Math.max(shake, 0.24);
      if (typeof dynamicCamera !== "undefined" && typeof dynamicCamera.triggerShake === "function") {
        dynamicCamera.triggerShake(0.24);
      }
      spawnBurst(c, "#f6efdc", 8);
      spawnCallout("URNA TRAVOLTA!", c.x, c.y + 2.6, c.z);
      sound.impact?.({ heavy: true, pan: clamp((c.x || 0) / 6, -0.7, 0.7) });
      updateHealthDisplay();
      if (c.health <= 0 && rival) {
        finishMatch(rival, "knockout", new THREE.Vector3(c.x, c.y + 1.1, c.z));
      }
    }
  );
  updateBallots(dt);
  updateParticles(dt);
  updateSidestepGhosts(dt);
  for (let i = callouts.length - 1; i >= 0; i -= 1) {
    callouts[i].life -= dt;
    if (callouts[i].life <= 0) {
      callouts[i].element.remove();
      callouts.splice(i, 1);
    }
  }
  if (announcerTimer > 0) {
    announcerTimer -= dt;
    if (announcerTimer <= 0) announcer.classList.remove("show");
  }
  if (typeof superFreezeBannerTimer !== "undefined" && superFreezeBannerTimer > 0) {
    superFreezeBannerTimer -= dt;
    if (superFreezeBannerTimer <= 0 && typeof hideSuperFreezeBanner === "function") hideSuperFreezeBanner();
  }
  toastTimer -= dt;
  if (toastTimer <= 0) toast.classList.remove("show");
}

function updateCamera(dt) {
  dynamicCamera.update(dt, { player, opponent, victory, koSlowMo });
}

function animate() {
  requestAnimationFrame(animate);
  const elapsedFrame = clock.getDelta();
  if (controllerNoticeUntil && performance.now() >= controllerNoticeUntil) {
    controllerToast.classList.add("hidden");
    controllerNoticeUntil = 0;
  }
  pollGamepads();
  if (isPaused) {
    renderer.render(scene, camera);
    return;
  }
  const frozen = Math.min(hitStop, elapsedFrame);
  hitStop -= frozen;
  const simFrame = elapsedFrame - frozen;
  let simDt = Math.min(simFrame, 0.04);
  if (typeof koSlowMo !== "undefined" && koSlowMo > 0) {
    koSlowMo = Math.max(0, koSlowMo - elapsedFrame);
    simDt *= 0.25;
  }
  update(simDt);
  const visualDt = Math.min(elapsedFrame, 0.1);
  if (typeof atmosphere !== "undefined") atmosphere.update(visualDt);
  updateCamera(visualDt);
  updateImpactEffects(visualDt);
  renderer.render(scene, camera);
}

function navigateRoster(key, slot = 1) {
  const currentId = slot === 2 ? p2SelectedId : selectedId;
  const current = Math.max(0, fighters.findIndex((fighter) => fighter.id === currentId));
  let next = current;
  if (key === "ArrowRight" || key === "d") next = (current + 1) % fighters.length;
  if (key === "ArrowLeft" || key === "a") next = (current + fighters.length - 1) % fighters.length;
  if (key === "ArrowDown" || key === "s") next = (current + 4) % fighters.length;
  if (key === "ArrowUp" || key === "w") next = (current + fighters.length - 4) % fighters.length;
  selectFighter(fighters[next].id, slot === 1, slot);
}

function updateTouchVisibility() {
  const visible = touchEnabled && matchActive && !isPaused;
  touchControls.classList.toggle("hidden", !visible);
  rotatePrompt.classList.toggle("hidden", !visible || window.innerHeight <= window.innerWidth);
  touchToggle.textContent = touchEnabled
    ? (typeof tr === "function" ? tr("touchOn", "TOUCH PAD: ON") : "TOUCH PAD: ON")
    : (typeof tr === "function" ? tr("touchOff", "TOUCH PAD: OFF") : "TOUCH PAD: OFF");
  touchToggle.setAttribute("aria-pressed", String(touchEnabled));
  document.body.classList.toggle("touch-enabled", touchEnabled);
  if (typeof updateHintStrip === "function") updateHintStrip();
}

function clearInputs() {
  inputState.clear();
  lastTap.up = lastTap.down = 0;
  if (typeof p2InputState !== "undefined") p2InputState.clear();
  if (typeof p2LastTap !== "undefined") p2LastTap.up = p2LastTap.down = 0;
  for (const { button } of touchPointers.values()) button.classList.remove("pressed");
  touchPointers.clear();
}

function sidestep(action) {
  fighterSidestep(player, action);
}

function setInput(action, source, pressed, directSidestep = false) {
  setFighterInput(player, inputState, lastTap, playerAttack, action, source, pressed, directSidestep);
}

function setP2Input(action, source, pressed, directSidestep = false) {
  setFighterInput(opponent, p2InputState, p2LastTap, (k, p = false) => fighterAttack(opponent, k, p2InputState, p), action, source, pressed, directSidestep);
}

function fighterSidestep(combatant, action) {
  if (!combatant || combatant.stun > 0 || (combatant.recovery || 0) > 0 || combatant.airborne || combatant.landingTime > 0 || combatant.attack) return;
  combatant.vz = (action === "up" ? -1 : 1) * 5.2;
  combatant.dodgeTimer = 0.36;
  if (typeof spawnFloorDust === "function" && typeof scene !== "undefined") {
    spawnFloorDust(scene, combatant.x, combatant.z, 5);
  }
}

function setFighterInput(combatant, state, tapMap, attackFn, action, source, pressed, directSidestep = false) {
  const change = state.set(action, source, pressed);
  if (change.released && action === "down" && !isPaused && (combatant?.guardMode === "low" || combatant?.guardMode === "crouch")) combatant.risingTimer = 0.25;
  if (!change.pressed) return;
  if (action === "pause") {
    if (matchActive || isPaused) setPaused(!isPaused);
    return;
  }
  if (!matchActive || isPaused) return;
  if (typeof gameMode !== "undefined" && gameMode === "training" &&
      typeof trainingState !== "undefined" && trainingState &&
      typeof recordTrainingInput === "function" && combatant === player) {
    recordTrainingInput(trainingState, action);
    if (typeof trainingInputTape !== "undefined" && trainingInputTape && typeof formatInputHistory === "function") {
      const tokens = formatInputHistory(trainingState);
      trainingInputTape.textContent = tokens.length ? tokens.join(" · ") : "—";
    }
  }
  if (action === "up" || action === "down") {
    const now = performance.now();
    if (directSidestep || (tapMap[action] && now - tapMap[action] < 280)) {
      fighterSidestep(combatant, action);
      tapMap[action] = 0;
    } else tapMap[action] = now;
  }
  const attacks = { punchL: "u", punchR: "i", kickL: "j", kickR: "k", launcher: "launcher", special: "l", grab: "grab" };
  if (action === "punchL" && state.has("kickL") && combatant && !combatant.airborne && combatant.landingTime <= 0) {
    if (combatant.stun > 0) {
      attackFn("grab");
      return;
    }
    if (combatant.attack && combatant.attack === combatant._chordKick && !combatant.attack.hit && combatant.attack.age <= 0.06) {
      combatant.attack = null;
      combatant.cooldown = 0;
      combatant._chordKick = null;
      attackFn("grab");
      return;
    }
  }
  if (action === "kickL" && state.has("punchL") && combatant && !combatant.airborne && combatant.landingTime <= 0) {
    if (combatant.stun > 0) {
      attackFn("grab");
      return;
    }
    if (combatant.attack && combatant.attack === combatant._chordPunch && !combatant.attack.hit && combatant.attack.age <= 0.06) {
      combatant.attack = null;
      combatant.cooldown = 0;
      combatant._chordPunch = null;
      attackFn("grab");
      return;
    }
  }
  if (action === "parry") attackFn("u", true);
  if (attacks[action]) {
    attackFn(attacks[action]);
    if (combatant && action === "punchL" && combatant.attack?.limb === "leftPunch") {
      combatant._chordPunch = combatant.attack;
    } else if (combatant && action === "kickL" && combatant.attack?.limb === "leftKick") {
      combatant._chordKick = combatant.attack;
    }
  }
}

function handleGamepadMenu(action, padIndex = 0) {
  const directions = { left: "ArrowLeft", right: "ArrowRight", up: "ArrowUp", down: "ArrowDown" };
  const confirm = action === "kickL" || action === "pause";
  if (!isPaused && !selectScreen.classList.contains("hidden")) {
    if (typeof gameMode !== "undefined" && gameMode === "versus") {
      const slot = padIndex > 0 ? 2 : 1;
      if (directions[action]) {
        if ((slot === 1 && !p1Locked) || (slot === 2 && !p2Locked)) navigateRoster(directions[action], slot);
      } else if (confirm) {
        if (slot === 1) p1Locked = !p1Locked;
        else p2Locked = !p2Locked;
        sound.select();
        updateSelectDisplay();
        if (p1Locked && p2Locked) beginMatch();
      }
      return;
    }
    if (directions[action]) navigateRoster(directions[action]);
    else if (confirm) beginMatch();
    return;
  }
  let buttons;
  if (isPaused) buttons = [...pauseScreen.querySelectorAll("button")];
  else if (!ladderScreen.classList.contains("hidden")) {
    buttons = [document.querySelector("#next-stage-button"), document.querySelector("#change-fighter-button")];
  } else if (!continueScreen.classList.contains("hidden")) {
    buttons = [document.querySelector("#continue-button"), document.querySelector("#quit-button")];
  } else if (!resultScreen.classList.contains("hidden")) {
    buttons = [...resultScreen.querySelectorAll("button")].filter((btn) => !btn.classList.contains("hidden"));
  } else return;

  const index = buttons.indexOf(document.activeElement);
  if (directions[action]) {
    const offset = action === "up" || action === "left" ? -1 : 1;
    buttons[index < 0 ? 0 : (index + offset + buttons.length) % buttons.length].focus();
  } else if (confirm) {
    (buttons[index < 0 ? 0 : index]).click();
  }
}

function pollGamepads() {
  const current = new Map();
  const pads = [...(navigator.getGamepads?.() || [])].filter((pad) => pad && pad.mapping === "standard");
  pads.forEach((pad, listIndex) => {
    const slot = typeof inputManager !== "undefined"
      ? inputManager.resolveGamepadSlot(listIndex, pads.length)
      : 1;
    const isP2 = slot === 2;
    for (const [action, pressed] of Object.entries(gamepadActions(pad))) {
      const source = `gamepad:${pad.index}:${action}`;
      if (pressed) current.set(source, { action, padIndex: listIndex, isP2 });
    }
  });
  for (const [source, entry] of gamepadPrevious) {
    if (!current.has(source)) {
      if (entry.isP2 && typeof setP2Input === "function") setP2Input(entry.action, source, false);
      else setInput(entry.action, source, false);
    }
  }
  for (const [source, entry] of current) {
    if (gamepadPrevious.has(source)) continue;
    if (isPaused && entry.action === "pause") setInput(entry.action, source, true);
    else if (isPaused || !matchActive) handleGamepadMenu(entry.action, entry.isP2 ? 1 : 0);
    else if (entry.isP2 && typeof setP2Input === "function") setP2Input(entry.action, source, true);
    else setInput(entry.action, source, true);
  }
  gamepadPrevious.clear();
  for (const [source, entry] of current) gamepadPrevious.set(source, entry);
}

window.addEventListener("keydown", (event) => {
  const key = event.key.startsWith("Arrow") ? event.key : event.key.toLowerCase();
  const codeLower = event.code ? event.code.toLowerCase() : "";
  if ((key === "escape" || key === "p") && (matchActive || isPaused)) {
    event.preventDefault();
    if (!event.repeat) setInput("pause", `keyboard:${key}`, true);
    return;
  }
  if (isPaused) {
    if (key === "tab") {
      const buttons = [...pauseScreen.querySelectorAll("button")];
      if (!buttons.includes(document.activeElement)) {
        event.preventDefault();
        (event.shiftKey ? buttons[buttons.length - 1] : buttons[0]).focus();
      } else if (event.shiftKey && document.activeElement === buttons[0]) {
        event.preventDefault();
        buttons[buttons.length - 1].focus();
      } else if (!event.shiftKey && document.activeElement === buttons[buttons.length - 1]) {
        event.preventDefault();
        buttons[0].focus();
      }
    }
    return;
  }
  if (event.target === musicToggle || event.target === sfxToggle || event.target === touchToggle ||
      event.target === crtToggle || event.target === langToggle || event.target === shakeToggle) return;
  if (matchActive && !isPaused && typeof gameMode !== "undefined" && gameMode === "training" && key === "tab") {
    event.preventDefault();
    if (!event.repeat && typeof resetTrainingPositions === "function") resetTrainingPositions();
    return;
  }
  if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.key) ||
      (event.key === " " && event.target !== document.querySelector("#quit-button") &&
        event.target !== document.querySelector("#change-fighter-button"))) event.preventDefault();

  if (!matchActive) {
    if (!continueScreen.classList.contains("hidden")) {
      if (event.target === document.querySelector("#quit-button") && (key === "enter" || key === " ")) return;
      if (key === "enter" || key === " ") {
        event.preventDefault();
        retryStage();
      } else if (key === "escape") returnToTitleScreen();
      return;
    }
    if (!ladderScreen.classList.contains("hidden")) {
      if (event.target === document.querySelector("#change-fighter-button")) return;
      if (key === "enter" || key === " ") {
        event.preventDefault();
        startRound();
      }
      return;
    }
    if (typeof versusScreen !== "undefined" && versusScreen && !versusScreen.classList.contains("hidden")) {
      if (key === "enter" || key === " ") {
        event.preventDefault();
        startRound();
      }
      return;
    }
    if (!selectScreen.classList.contains("hidden")) {
      const isModeTabTarget = [modeArcadeButton, modeVersusButton, modeQuickButton, modeSurvivalButton, modeTrainingButton]
        .filter(Boolean).includes(event.target);
      const isOptionControlTarget = Boolean(
        event.target === shuffleLadderToggle ||
        event.target === randomFighterButton ||
        (difficultySelect && difficultySelect.contains?.(event.target)) ||
        (versusRulesRow && versusRulesRow.contains?.(event.target)) ||
        (versusMoodRow && versusMoodRow.contains?.(event.target))
      );
      if ((isModeTabTarget || isOptionControlTarget) && (key === "enter" || key === " ")) return;
      if (typeof gameMode !== "undefined" && gameMode === "versus") {
        if (!event.repeat) {
          if (["a", "d", "w", "s"].includes(key) && !p1Locked) {
            navigateRoster(key, 1);
          } else if (key.startsWith("Arrow") && !p2Locked) {
            navigateRoster(key, 2);
          } else if (key === "f" || key === "u" || (key === " " && event.target !== startButton)) {
            p1Locked = !p1Locked;
            sound.select();
            updateSelectDisplay();
            if (p1Locked && typeof triggerShowcaseFlex === "function") triggerShowcaseFlex(1);
            if (p1Locked && p2Locked) beginMatch();
          } else if (key === "j" || key === "n" || codeLower === "numpad1" || (key === "enter" && event.target !== startButton)) {
            p2Locked = !p2Locked;
            sound.select();
            updateSelectDisplay();
            if (p2Locked && typeof triggerShowcaseFlex === "function") triggerShowcaseFlex(2);
            if (p1Locked && p2Locked) beginMatch();
          }
        }
        return;
      }
      if (key.startsWith("Arrow")) navigateRoster(key);
      if (key === "enter" && selectedId) {
        event.preventDefault();
        beginMatch();
      }
    }
    if (!resultScreen.classList.contains("hidden") && (key === "enter" || key === " ")) {
      event.preventDefault();
      if (performance.now() - resultShownAt < 450) return;
      const quoteNode = document.querySelector("#result-quote");
      if (quoteNode && quoteNode.classList.contains("is-typing")) {
        if (typeof stopVictoryQuote === "function") {
          stopVictoryQuote();
          stopVictoryQuote = null;
        }
        if (activeVictoryQuoteText) quoteNode.textContent = activeVictoryQuoteText;
        quoteNode.classList.remove("is-typing");
        return;
      }
      if (typeof gameMode !== "undefined" && (gameMode === "versus" || gameMode === "quick" || gameMode === "survival")) {
        const active = document.activeElement;
        if (active && resultScreen.contains(active) && active.tagName === "BUTTON") active.click();
        else document.querySelector("#rematch-button").click();
      } else returnToTitleScreen();
    }
    return;
  }

  if (typeof inputManager !== "undefined") {
    const resolved = inputManager.resolveKeyboardEvent(event);
    if (resolved && !event.repeat) {
      if (resolved.slot === 2) setP2Input(resolved.action, `p2keyboard:${resolved.token}`, true);
      else setInput(resolved.action, `keyboard:${resolved.token}`, true);
    }
    return;
  }
  const action = keyboardActions[key.toLowerCase()];
  if (action && !event.repeat) setInput(action, `keyboard:${key.toLowerCase()}`, true);
});

window.addEventListener("keyup", (event) => {
  if (typeof inputManager !== "undefined") {
    const resolved = inputManager.resolveKeyboardEvent(event);
    if (resolved) {
      if (resolved.slot === 2) setP2Input(resolved.action, `p2keyboard:${resolved.token}`, false);
      else setInput(resolved.action, `keyboard:${resolved.token}`, false);
    }
    return;
  }
  const key = event.key.toLowerCase();
  const action = keyboardActions[key];
  if (action) setInput(action, `keyboard:${key}`, false);
});
window.addEventListener("blur", clearInputs);
window.addEventListener("gamepadconnected", () => {
  controllerToast.textContent = "CONTROLLER CONNECTED - PRESS START";
  controllerToast.classList.remove("hidden");
  controllerNoticeUntil = performance.now() + 2500;
});
window.addEventListener("gamepaddisconnected", () => {
  controllerToast.textContent = "CONTROLLER DISCONNECTED";
  controllerToast.classList.remove("hidden");
  controllerNoticeUntil = performance.now() + 2500;
});
window.addEventListener("resize", updateTouchVisibility);
touchToggle.addEventListener("click", () => {
  touchEnabled = !touchEnabled;
  writePrefs({ touchEnabled });
  clearInputs();
  updateTouchVisibility();
});
touchControls.addEventListener("pointerdown", (event) => {
  const button = event.target.closest("button[data-action]");
  if (!button || !matchActive || isPaused || !touchEnabled) return;
  event.preventDefault();
  button.setPointerCapture(event.pointerId);
  touchPointers.set(event.pointerId, { button, action: button.dataset.action });
  button.classList.add("pressed");
  setInput(button.dataset.action, `touch:${event.pointerId}`, true, true);
});
function releaseTouch(event) {
  const entry = touchPointers.get(event.pointerId);
  if (!entry) return;
  touchPointers.delete(event.pointerId);
  if (![...touchPointers.values()].some(({ button }) => button === entry.button)) entry.button.classList.remove("pressed");
  setInput(entry.action, `touch:${event.pointerId}`, false);
}
touchControls.addEventListener("pointerup", releaseTouch);
touchControls.addEventListener("pointercancel", releaseTouch);
touchControls.addEventListener("lostpointercapture", releaseTouch);

if (modeArcadeButton) modeArcadeButton.addEventListener("click", () => { sound.select(); setGameMode("arcade"); });
if (modeVersusButton) modeVersusButton.addEventListener("click", () => { sound.select(); setGameMode("versus"); });
if (modeQuickButton) modeQuickButton.addEventListener("click", () => { sound.select(); setGameMode("quick"); });
if (modeSurvivalButton) modeSurvivalButton.addEventListener("click", () => { sound.select(); setGameMode("survival"); });
if (modeTrainingButton) modeTrainingButton.addEventListener("click", () => { sound.select(); setGameMode("training"); });
if (difficultySelect) {
  difficultySelect.addEventListener("click", (event) => {
    const chip = event.target.closest?.("button[data-difficulty]");
    if (!chip) return;
    const diff = chip.dataset.difficulty;
    if (!diff) return;
    selectedDifficulty = diff;
    writePrefs({ difficulty: selectedDifficulty });
    [...difficultySelect.querySelectorAll("button[data-difficulty]")].forEach((btn) => {
      const active = btn === chip;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-checked", String(active));
    });
    sound.select();
    setGameMode(gameMode);
  });
}
if (shuffleLadderToggle) {
  shuffleLadderToggle.addEventListener("click", () => {
    shuffleLadder = !shuffleLadder;
    writePrefs({ shuffleLadder });
    shuffleLadderToggle.classList.toggle("active", shuffleLadder);
    shuffleLadderToggle.setAttribute("aria-pressed", String(shuffleLadder));
    const label = currentLang === "it" ? "ORDINE CASUALE" : "SHUFFLE LADDER";
    shuffleLadderToggle.textContent = `${label}: ${shuffleLadder ? "ON" : "OFF"}`;
    sound.select();
  });
}
if (versusRulesRow) {
  versusRulesRow.addEventListener("click", (event) => {
    const roundsChip = event.target.closest?.("button[data-rounds]");
    if (roundsChip) {
      const val = Number(roundsChip.dataset.rounds);
      if (val === 2 || val === 3) {
        versusRoundsToWin = val;
        writePrefs({ versusRoundsToWin });
        [...versusRulesRow.querySelectorAll("button[data-rounds]")].forEach((btn) => {
          const active = Number(btn.dataset.rounds) === versusRoundsToWin;
          btn.classList.toggle("active", active);
          btn.setAttribute("aria-pressed", String(active));
        });
        sound.select();
      }
      return;
    }
    const timerChip = event.target.closest?.("button[data-timer]");
    if (timerChip) {
      const raw = timerChip.dataset.timer;
      versusRoundTimer = raw === "Infinity" ? Infinity : Number(raw) === 99 ? 99 : 60;
      writePrefs({ versusRoundTimer: Number.isFinite(versusRoundTimer) ? versusRoundTimer : "Infinity" });
      [...versusRulesRow.querySelectorAll("button[data-timer]")].forEach((btn) => {
        const active = btn.dataset.timer === raw;
        btn.classList.toggle("active", active);
        btn.setAttribute("aria-pressed", String(active));
      });
      sound.select();
    }
  });
}
if (randomFighterButton) randomFighterButton.addEventListener("click", pickRandomFighters);
if (trainingDummyBtn) trainingDummyBtn.addEventListener("click", cycleTrainingDummyMode);
if (trainingResetBtn) trainingResetBtn.addEventListener("click", resetTrainingPositions);
if (hintStripDismiss) {
  hintStripDismiss.addEventListener("click", () => {
    hintDismissed = true;
    writePrefs({ hintDismissed: true });
    updateHintStrip();
  });
}
if (pauseKeybindsRow) {
  pauseKeybindsRow.addEventListener("click", (event) => {
    const btn = event.target.closest?.("button[data-preset]");
    if (!btn) return;
    sound.select();
    applyKeybindPreset(btn.dataset.preset, { persist: true });
  });
}
if (versusMoodRow) {
  versusMoodRow.addEventListener("click", (event) => {
    const chip = event.target.closest?.("button[data-mood]");
    if (!chip) return;
    const moodStage = Number(chip.dataset.mood);
    if (!Number.isFinite(moodStage)) return;
    versusStageMood = moodStage;
    [...versusMoodRow.querySelectorAll("button[data-mood]")].forEach((btn) => {
      const active = btn === chip;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-checked", String(active));
    });
    sound.select();
    setStageMood(versusStageMood);
  });
}
startButton.addEventListener("click", beginMatch);
document.querySelector("#next-stage-button").addEventListener("click", startRound);
document.querySelector("#continue-button").addEventListener("click", retryStage);
document.querySelector("#quit-button").addEventListener("click", () => returnToTitleScreen());
document.querySelector("#rematch-button").addEventListener("click", () => {
  if ((gameMode === "versus" || gameMode === "quick" || gameMode === "survival") && tournament) {
    tournament.retry();
    matchActive = false;
    victory = null;
    startRound();
  } else {
    returnToTitleScreen();
  }
});
if (versusChangeButton) versusChangeButton.addEventListener("click", () => returnToTitleScreen(gameMode));
if (versusMenuButton) versusMenuButton.addEventListener("click", () => returnToTitleScreen("arcade"));
document.querySelector("#change-fighter-button").addEventListener("click", () => returnToTitleScreen());
pauseButton.addEventListener("click", () => setPaused(true));
document.querySelector("#resume-button").addEventListener("click", () => setPaused(false));
document.querySelector("#restart-button").addEventListener("click", restartMatch);
document.querySelector("#pause-quit-button").addEventListener("click", () => returnToTitleScreen());

if (!sound.available) {
  musicToggle.disabled = true;
  musicToggle.title = "Web Audio is not available in this browser.";
  if (sfxToggle) {
    sfxToggle.disabled = true;
    sfxToggle.title = "Web Audio is not available in this browser.";
  }
}
function unlockAudio() {
  if (!sound.unlock()) {
    musicToggle.disabled = true;
    musicToggle.title = "Web Audio could not be initialized.";
    if (sfxToggle) {
      sfxToggle.disabled = true;
      sfxToggle.title = "Web Audio could not be initialized.";
    }
  }
}
window.addEventListener("pointerdown", unlockAudio, true);
window.addEventListener("touchstart", unlockAudio, true);
window.addEventListener("keydown", unlockAudio, true);
if (typeof savedPrefs.musicEnabled === "boolean") {
  musicToggle.setAttribute("aria-pressed", String(savedPrefs.musicEnabled));
  musicToggle.textContent = `Music: ${savedPrefs.musicEnabled ? "On" : "Off"}`;
  sound.setMusicEnabled(savedPrefs.musicEnabled);
}
if (sfxToggle && typeof savedPrefs.sfxEnabled === "boolean") {
  sfxToggle.setAttribute("aria-pressed", String(savedPrefs.sfxEnabled));
  sfxToggle.textContent = `SFX: ${savedPrefs.sfxEnabled ? "On" : "Off"}`;
  sound.setSfxEnabled(savedPrefs.sfxEnabled);
}
musicToggle.addEventListener("click", () => {
  sound.unlock();
  const enabled = musicToggle.getAttribute("aria-pressed") !== "true";
  musicToggle.setAttribute("aria-pressed", String(enabled));
  musicToggle.textContent = `Music: ${enabled ? "On" : "Off"}`;
  sound.setMusicEnabled(enabled);
  writePrefs({ musicEnabled: enabled });
});
if (sfxToggle) {
  sfxToggle.addEventListener("click", () => {
    sound.unlock();
    const enabled = sfxToggle.getAttribute("aria-pressed") !== "true";
    sfxToggle.setAttribute("aria-pressed", String(enabled));
    sfxToggle.textContent = `SFX: ${enabled ? "On" : "Off"}`;
    sound.setSfxEnabled(enabled);
    writePrefs({ sfxEnabled: enabled });
  });
}

function applyCrtMode(enabled) {
  crtEnabled = Boolean(enabled);
  if (stageElement) stageElement.classList.toggle("crt-mode", crtEnabled);
  if (crtToggle) {
    crtToggle.setAttribute("aria-pressed", String(crtEnabled));
    crtToggle.textContent = crtEnabled ? tr("crtOn", "CRT: ON") : tr("crtOff", "CRT: OFF");
  }
}
if (crtToggle) {
  crtToggle.addEventListener("click", () => {
    applyCrtMode(!crtEnabled);
    writePrefs({ crtEnabled });
  });
}
if (shakeToggle) {
  shakeToggle.addEventListener("click", () => {
    applyShakeEnabled(!shakeEnabled, { persist: true });
  });
}
if (langToggle) {
  langToggle.addEventListener("click", () => {
    applyLanguage(currentLang === "en" ? "it" : "en", { persist: true });
  });
}
if (difficultySelect) {
  [...(difficultySelect.querySelectorAll?.("button[data-difficulty]") || [])].forEach((btn) => {
    const active = btn.dataset.difficulty === selectedDifficulty;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-checked", String(active));
  });
}
if (shuffleLadderToggle) {
  shuffleLadderToggle.classList.toggle("active", shuffleLadder);
  shuffleLadderToggle.setAttribute("aria-pressed", String(shuffleLadder));
}
if (versusRulesRow) {
  [...(versusRulesRow.querySelectorAll?.("button[data-rounds]") || [])].forEach((btn) => {
    const active = Number(btn.dataset.rounds) === versusRoundsToWin;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-pressed", String(active));
  });
  const timerKey = Number.isFinite(versusRoundTimer) ? String(versusRoundTimer) : "Infinity";
  [...(versusRulesRow.querySelectorAll?.("button[data-timer]") || [])].forEach((btn) => {
    const active = btn.dataset.timer === timerKey;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-pressed", String(active));
  });
}
applyCrtMode(crtEnabled);
applyShakeEnabled(shakeEnabled, { persist: false });
applyKeybindPreset(keybindPresetId, { persist: false });

buildRoster();
if (typeof onCharacterAssetsUpdated === "function") {
  onCharacterAssetsUpdated(({ kind }) => {
    if (kind === "portrait" || kind === "complete") {
      refreshAllVisiblePortraits();
    }
    if (kind === "complete" && !matchActive && !victory && selectScreen && !selectScreen.classList.contains("hidden")) {
      clearShowcaseFighters();
      syncShowcaseFighters(0);
    }
  });
}
if (typeof preloadCharacterAssets === "function") {
  preloadCharacterAssets();
}
applyLanguage(currentLang, { persist: false });
updateTouchVisibility();
animate();

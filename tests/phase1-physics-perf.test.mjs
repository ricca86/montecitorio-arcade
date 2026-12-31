import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import * as THREE from "../vendor/three/three.module.min.js";
import * as combo from "../combo.js";
import * as defense from "../defense.js";
import * as superMeter from "../super-meter.js";
import * as input from "../input.js";
import * as fighterModel from "../fighter-model.js";
import * as arenaMod from "../arena.js";
import * as atmosphereMod from "../atmosphere.js";
import { fighters } from "../fighters.js";
import { VersusManager, TournamentManager, difficultyForStage, formatTournamentTime } from "../tournament.js";
import { getWinQuote, startQuoteTypewriter } from "../win-quotes.js";

const source = await readFile(new URL("../game.js", import.meta.url), "utf8");
const slice = (start, end) => source.slice(source.indexOf(start), source.indexOf(end));

function createSimulationContext() {
  const badge = () => ({ textContent: "", classList: { add() {}, remove() {} } });
  const badges = { "#player-combo": badge(), "#cpu-combo": badge() };
  const calls = { impacts: [], callouts: [], sounds: [], healthUpdates: 0 };

  const makeFighter = (def, isPlayer, x, facing) => ({
    definition: def,
    ...fighterModel.buildFighterModel(def, facing),
    input: combo.createComboInput(),
    isPlayer,
    health: 100,
    maxHealth: 100,
    superMeter: 0,
    x,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    facing,
    attack: null,
    cooldown: 0,
    recovery: 0,
    stun: 0,
    airborne: false,
    landingTime: 0,
    dodgeTimer: 0,
    ghostTimer: 0,
    blocking: false,
    blockTimer: 0,
    guardMode: null,
    parryTimer: 0,
    parryRecovery: 0,
    parryPose: 0,
    risingTimer: 0,
    comboWindow: 0,
    usedSpecialInRound: false,
    lastAttackWasSpecial: false,
    reactionTime: 0,
    animationTime: 0,
    walkPhase: 0,
    airRotation: 0
  });

  const player = makeFighter(fighters[0], true, -1.0, 1);
  const opponent = makeFighter(fighters[1], false, 1.0, -1);
  const inputState = new input.InputState();
  const p2InputState = new input.InputState();
  const scene = new THREE.Scene();
  scene.add(player.root, opponent.root);

  const context = vm.createContext({
    THREE,
    ...combo,
    ...defense,
    ...superMeter,
    isKickHitboxActive: fighterModel.isKickHitboxActive,
    setSpecialReadyGlow: fighterModel.setSpecialReadyGlow,
    updateGroundedRig: fighterModel.updateGroundedRig,
    applyKickAnimation: fighterModel.applyKickAnimation,
    computeAirborneModelOffset: fighterModel.computeAirborneModelOffset,
    setFighterExpression: fighterModel.setFighterExpression,
    gameMode: "versus",
    player,
    opponent,
    scene,
    matchActive: true,
    matchOver: false,
    isPaused: false,
    victory: null,
    hitStop: 0,
    koSlowMo: 0,
    shake: 0,
    cameraTilt: 0,
    announcerTimer: 0,
    toastTimer: 0,
    announcer: { classList: { remove() {}, add() {} } },
    toast: { classList: { remove() {}, add() {} } },
    inputState,
    p2InputState,
    lastTap: { up: 0, down: 0 },
    p2LastTap: { up: 0, down: 0 },
    ballots: [],
    particles: [],
    impactEffects: [],
    sidestepGhosts: [],
    callouts: [],
    comicWords: ["FIDUCIA!"],
    arena: { update() {} },
    document: { querySelector: (sel) => badges[sel] || badge() },
    sound: {
      swing() {},
      impact(opts) { calls.sounds.push({ type: "impact", opts }); },
      clash(pan) { calls.sounds.push({ type: "clash", pan }); },
      parry() {},
      emptyClick() {},
      specialWindup() {}
    },
    announceSpecial() {},
    spawnBurst() {},
    spawnBallot() {},
    spawnCallout(text, x, y, z) { calls.callouts.push({ text, x, y, z }); },
    spawnImpact(point, opts) { calls.impacts.push({ point: point.clone(), opts }); },
    updateHealthDisplay() { calls.healthUpdates += 1; },
    finishMatch() {},
    checkTimer() {},
    updateBallots() {},
    updateParticles() {},
    updateSidestepGhosts() {},
    contactPoint: (_a, target) => new THREE.Vector3(target.x, target.y + 1.35, target.z),
    clamp: THREE.MathUtils.clamp,
    random: (min, max) => (min + max) / 2,
    performance,
    Math
  });

  vm.runInContext([
    slice("function attackDefinition(", "function finishMatch("),
    slice("function movePlayer(", "function updateBallots("),
    slice("function update(", "function updateCamera("),
    slice("function sidestep(", "function handleGamepadMenu(")
  ].join("\n"), context);

  return { context, player, opponent, inputState, p2InputState, calls };
}

test("dt-normalized player movement produces consistent displacement over 0.5s at 30fps, 60fps, and 120fps", () => {
  const simulateWalk = (fps) => {
    const { context, player, opponent, inputState } = createSimulationContext();
    player.x = -5.5;
    opponent.x = 6.0;
    inputState.set("right", "keyboard:d", true);
    const dt = 1 / fps;
    const steps = Math.round(0.5 * fps);
    for (let i = 0; i < steps; i += 1) {
      context.movePlayer(dt);
      context.updateCombatant(player, dt, opponent);
    }
    return player.x - (-5.5);
  };

  const d30 = simulateWalk(30);
  const d60 = simulateWalk(60);
  const d120 = simulateWalk(120);

  assert.ok(d60 > 0.5, `expected meaningful displacement at 60fps, got ${d60}`);
  const rel30 = Math.abs(d30 - d60) / d60;
  const rel120 = Math.abs(d120 - d60) / d60;
  assert.ok(rel30 < 0.12, `30fps displacement (${d30.toFixed(4)}) should closely match 60fps (${d60.toFixed(4)}), diff ${(rel30 * 100).toFixed(1)}%`);
  assert.ok(rel120 < 0.12, `120fps displacement (${d120.toFixed(4)}) should closely match 60fps (${d60.toFixed(4)}), diff ${(rel120 * 100).toFixed(1)}%`);
});

test("pure crouch guardMode ducks highs, gets hit by lows and mids, while low guard blocks lows and ducks highs", () => {
  // Direct defenseOutcome checks
  const crouchTarget = { guardMode: "crouch", blocking: false, airborne: false, landingTime: 0, dodgeTimer: 0, parryTimer: 0 };
  const lowGuardTarget = { guardMode: "low", blocking: true, airborne: false, landingTime: 0, dodgeTimer: 0, parryTimer: 0 };

  assert.equal(defense.defenseOutcome(crouchTarget, { height: "high" }), "duck");
  assert.equal(defense.defenseOutcome(crouchTarget, { height: "low" }), "hit");
  assert.equal(defense.defenseOutcome(crouchTarget, { height: "mid" }), "hit");

  assert.equal(defense.defenseOutcome(lowGuardTarget, { height: "high" }), "duck");
  assert.equal(defense.defenseOutcome(lowGuardTarget, { height: "low" }), "block");
  assert.equal(defense.defenseOutcome(lowGuardTarget, { height: "mid" }), "hit");

  // Full moveFighter + poseFighter + setFighterInput integration for pure S crouch
  const { context, player, opponent, inputState } = createSimulationContext();
  player.x = -0.5;
  opponent.x = 0.5;
  inputState.set("down", "keyboard:s", true);
  context.movePlayer(1 / 60);
  assert.equal(player.guardMode, "crouch");
  assert.equal(player.blocking, false);

  // Crouch pose bends knees similarly to low guard
  const standingKnee = player.joints.leftKnee.rotation.x;
  context.poseFighter(player, 1 / 60, opponent);
  const crouchKnee = player.joints.leftKnee.rotation.x;
  assert.ok(crouchKnee > standingKnee + 0.5, "crouch guardMode should apply low-crouch knee bend");

  // High jab is ducked cleanly (zero damage)
  context.queueAttack(opponent, "punch", { damage: 12, range: 2.0, height: "high", limb: "leftPunch" });
  opponent.attack.age = 0.1;
  context.tryHit(opponent, player);
  assert.equal(player.health, 100, "pure crouch should duck high attacks");

  // Low kick hits pure crouch (not blocked!)
  opponent.attack = null;
  opponent.cooldown = 0;
  assert.equal(context.queueAttack(opponent, "kick", { damage: 10, range: 2.0, low: true, height: "low", limb: "leftKick" }), true);
  opponent.attack.age = opponent.attack.duration * 0.4;
  context.tryHit(opponent, player);
  assert.ok(player.health < 95, `pure crouch should take full low kick damage, got health=${player.health}`);

  // Releasing S from pure crouch arms risingTimer for rising launcher
  player.stun = 0;
  player.guardMode = "crouch";
  context.setInput("down", "keyboard:s", false);
  assert.equal(player.risingTimer, 0.25);
});

test("simultaneous melee clash triggers mutual knockback without P1 priority", () => {
  const { context, player, opponent, calls } = createSimulationContext();
  player.x = -0.45;
  opponent.x = 0.45;
  player.facing = 1;
  opponent.facing = -1;
  player.superMeter = 10;
  opponent.superMeter = 10;

  // Both start identical jabs on the exact same frame
  assert.equal(context.queueAttack(player, "punch", { damage: 10, range: 1.5, limb: "leftPunch" }), true);
  assert.equal(context.queueAttack(opponent, "punch", { damage: 10, range: 1.5, limb: "leftPunch" }), true);

  // Advance just past windup (0.08s) in one update step
  player.attack.age = 0.075;
  opponent.attack.age = 0.075;
  context.update(1 / 60);

  // Mutual knockback, zero damage, hitStop >= 0.08, +6 meter each, callout, dual sparks
  assert.equal(player.health, 100, "P1 must not take damage in a clash");
  assert.equal(opponent.health, 100, "P2 must not take damage in a clash (no P1 priority)");
  assert.equal(player.vx, -2.6, "P1 should be pushed back away from facing");
  assert.equal(opponent.vx, 2.6, "P2 should be pushed back away from facing");
  assert.ok(context.hitStop >= 0.08, `expected hitStop >= 0.08, got ${context.hitStop}`);
  assert.equal(player.superMeter, 16);
  assert.equal(opponent.superMeter, 16);
  assert.equal(player.attack.hit, true);
  assert.equal(opponent.attack.hit, true);
  assert.equal(player.attack.connected, true);
  assert.equal(opponent.attack.connected, true);
  assert.ok(calls.callouts.some((c) => c.text === "CLASH! ORDINE IN AULA!"));
  assert.equal(calls.impacts.length, 2, "clash should spawn dual blocked impact sparks");
  assert.ok(calls.impacts.every((e) => e.opts.blocked === true));
  assert.ok(calls.sounds.some((s) => s.type === "clash"));
});

test("facing locks during active attacks and recovery, back attacks miss, and pushbox prevents overlap past 0.78", () => {
  const { context, player, opponent } = createSimulationContext();
  player.x = -1.0;
  opponent.x = 1.0;
  player.facing = 1;
  opponent.facing = -1;

  // Start an attack facing right, then move opponent behind player (crossed up)
  assert.equal(context.queueAttack(player, "punch", { damage: 12, range: 1.8, limb: "rightPunch" }), true);
  opponent.x = -1.8;

  context.movePlayer(1 / 60);
  assert.equal(player.facing, 1, "moveFighter must lock facing during an active attack");

  context.updateCombatant(player, 1 / 60, opponent, { skipTryHit: true });
  assert.equal(player.facing, 1, "updateCombatant must lock facing during an active attack");

  // Front-facing check prevents hitting an opponent standing behind the attacker
  player.attack.age = player.attack.windup + 0.01;
  assert.equal(context.canMeleeHit(player, opponent), false, "canMeleeHit must reject targets behind attacker");
  context.tryHit(player, opponent);
  assert.equal(opponent.health, 100, "tryHit must not hit an opponent behind the attacker");

  // Facing also stays locked during whiff recovery
  player.attack = null;
  player.cooldown = 0;
  player.recovery = 0.35;
  context.movePlayer(1 / 60);
  context.updateCombatant(player, 1 / 60, opponent);
  assert.equal(player.facing, 1, "facing must stay locked during whiff recovery");

  // Once recovery ends, facing updates normally toward opponent
  player.recovery = 0;
  context.updateCombatant(player, 1 / 60, opponent);
  assert.equal(player.facing, -1, "facing should unlock once attack and recovery finish");

  // Hard pushbox separation prevents overlapping past 0.78 units
  player.x = 0.0;
  opponent.x = 0.2;
  player.z = 0;
  opponent.z = 0;
  player.vx = 0;
  opponent.vx = 0;
  for (let i = 0; i < 6; i += 1) {
    context.updateCombatant(player, 1 / 60, opponent);
    context.updateCombatant(opponent, 1 / 60, player);
  }
  const separation = Math.abs(player.x - opponent.x);
  assert.ok(separation >= 0.78 - 1e-6, `expected pushbox separation >= 0.78, got ${separation}`);

  // Wall clamp still holds during pushbox separation
  player.x = -6.08;
  opponent.x = -5.95;
  context.updateCombatant(player, 1 / 60, opponent);
  assert.ok(player.x >= -6.1, `expected player.x >= -6.1, got ${player.x}`);
});

test("comboWindow wires to unblocked hits, burst particles pool geometry/materials, fighters reuse across rounds, and reduced-motion skips vs-flash", async () => {
  const savedWindow = globalThis.window;
  globalThis.window = { AudioContext: null, webkitAudioContext: null };
  const { sound } = await import("../sound-engine.js");
  globalThis.window = savedWindow;

  const makeEl = (tag = "div") => {
    const classes = new Set(["hidden"]);
    const attrs = new Map();
    const children = [];
    const el = {
      tagName: tag.toUpperCase(),
      style: { setProperty() {}, transition: "", width: "" },
      children,
      clientWidth: 960,
      clientHeight: 540,
      offsetWidth: 0,
      textContent: "",
      innerHTML: "",
      disabled: false,
      title: "",
      dataset: {},
      classList: {
        add: (...c) => c.forEach((x) => classes.add(x)),
        remove: (...c) => c.forEach((x) => classes.delete(x)),
        toggle: (c, f) => (f === undefined ? (classes.has(c) ? classes.delete(c) : classes.add(c)) : (f ? classes.add(c) : classes.delete(c))),
        contains: (c) => classes.has(c)
      },
      setAttribute: (k, v) => attrs.set(k, String(v)),
      getAttribute: (k) => attrs.get(k) ?? null,
      appendChild: (c) => { children.push(c); return c; },
      replaceChildren: (...c) => { children.length = 0; children.push(...c); },
      remove() {},
      focus() {},
      blur() {},
      closest: () => null,
      contains: () => false,
      addEventListener() {},
      removeEventListener() {},
      getBoundingClientRect: () => ({ width: 960, height: 540, left: 0, top: 0 }),
      getContext: () => ({
        imageSmoothingEnabled: false,
        fillStyle: "",
        strokeStyle: "",
        lineWidth: 1,
        clearRect() {},
        fillRect() {},
        beginPath() {},
        moveTo() {},
        lineTo() {},
        fill() {},
        strokeRect() {},
        drawImage() {},
        createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
        putImageData() {}
      }),
      querySelector: (s) => getEl(s),
      querySelectorAll: () => [],
      getAnimations: () => []
    };
    return el;
  };
  const domMap = new Map();
  const getEl = (sel) => {
    if (!domMap.has(sel)) domMap.set(sel, makeEl());
    return domMap.get(sel);
  };
  getEl("#select-screen").classList.remove("hidden");
  const doc = {
    querySelector: getEl,
    querySelectorAll: () => [],
    createElement: makeEl,
    body: makeEl("body"),
    activeElement: null,
    addEventListener() {}
  };
  const MockTHREE = {
    ...THREE,
    WebGLRenderer: class {
      constructor() { this.domElement = makeEl("canvas"); this.shadowMap = {}; }
      setPixelRatio() {}
      setSize() {}
      render() {}
    }
  };

  let reducedMotion = true;
  const ctx = vm.createContext({
    THREE: MockTHREE,
    fighters,
    sound,
    getWinQuote,
    startQuoteTypewriter,
    TournamentManager,
    VersusManager,
    difficultyForStage,
    formatTournamentTime,
    ...combo,
    ...defense,
    ...input,
    ...fighterModel,
    ...arenaMod,
    ...atmosphereMod,
    ...superMeter,
    document: doc,
    window: {
      devicePixelRatio: 1,
      innerHeight: 720,
      innerWidth: 1280,
      matchMedia: (q) => ({ matches: q === "(prefers-reduced-motion: reduce)" ? reducedMotion : false }),
      addEventListener() {}
    },
    navigator: { maxTouchPoints: 0, getGamepads: () => [] },
    performance,
    requestAnimationFrame: () => 1,
    setTimeout: () => 1,
    clearTimeout() {},
    setInterval: () => 1,
    clearInterval() {},
    Math
  });

  vm.runInContext(source.slice(source.indexOf("const mount =")), ctx);

  // prefers-reduced-motion skips vs-flash strobe on beginMatch
  ctx.beginMatch();
  assert.equal(getEl("#vs-flash").classList.contains("active"), false, "vs-flash should not activate under prefers-reduced-motion");
  assert.equal(getEl("#vs-flash").classList.contains("hidden"), true);

  // Start Round 1 and capture fighter object + root references
  ctx.startRound();
  const r1 = vm.runInContext("({ player, opponent, burstGeometry, burstMaterialCache, particles })", ctx);
  assert.equal(r1.player.comboWindow, 0);

  // Unblocked hit sets attacker.comboWindow = 0.9 and decays in updateCombatant
  r1.player.x = -0.4;
  r1.opponent.x = 0.4;
  vm.runInContext(`
    queueAttack(player, "punch", { damage: 8, range: 1.8, limb: "leftPunch" });
    player.attack.age = player.attack.windup + 0.01;
    tryHit(player, opponent);
  `, ctx);
  assert.equal(r1.player.comboWindow, 0.9);
  vm.runInContext("updateCombatant(player, 0.25, opponent, { skipTryHit: true });", ctx);
  assert.ok(Math.abs(r1.player.comboWindow - 0.65) < 1e-6);

  // Pooled burst particle geometry & material are reused and NOT disposed when particles expire
  let sharedGeoDisposed = false;
  let sharedMatDisposed = false;
  r1.burstGeometry.addEventListener("dispose", () => { sharedGeoDisposed = true; });
  vm.runInContext('spawnBurst(player, "#ffd353", 6);', ctx);
  assert.equal(r1.particles.length, 6);
  const sharedMat = r1.burstMaterialCache.get("#ffd353");
  assert.ok(sharedMat);
  sharedMat.addEventListener("dispose", () => { sharedMatDisposed = true; });
  assert.ok(r1.particles.every((p) => p.mesh.geometry === r1.burstGeometry && p.mesh.material === sharedMat));

  // Expire particles via updateParticles and confirm shared resources survive
  vm.runInContext("updateParticles(2.0);", ctx);
  assert.equal(r1.particles.length, 0);
  assert.equal(sharedGeoDisposed, false, "shared burstGeometry must not be disposed");
  assert.equal(sharedMatDisposed, false, "shared burst material must not be disposed");

  // Round 2 of the same match reuses existing fighter instances & 3D roots in-place
  vm.runInContext("matchActive = false; player.health = 25; opponent.health = 0; player.superMeter = 88;", ctx);
  ctx.startRound();
  const r2 = vm.runInContext("({ player, opponent })", ctx);
  assert.strictEqual(r2.player, r1.player, "P1 should be reused across rounds of the same match");
  assert.strictEqual(r2.opponent, r1.opponent, "opponent should be reused across rounds of the same match");
  assert.strictEqual(r2.player.root, r1.player.root, "P1 3D root should not be rebuilt across rounds");
  assert.equal(r2.player.health, 100);
  assert.equal(r2.opponent.health, r2.opponent.maxHealth);
  assert.equal(r2.player.superMeter, superMeter.SUPER_METER_START);
  assert.equal(r2.player.comboWindow, 0);
});

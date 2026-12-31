import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import * as THREE from "../vendor/three/three.module.min.js";
import { fighters } from "../fighters.js";
import { VersusManager, TournamentManager, difficultyForStage, formatTournamentTime } from "../tournament.js";
import * as combo from "../combo.js";
import * as defense from "../defense.js";
import * as input from "../input.js";
import * as fighterModel from "../fighter-model.js";
import * as arenaMod from "../arena.js";
import * as atmosphereMod from "../atmosphere.js";
import * as superMeter from "../super-meter.js";
import * as combatExtras from "../combat-extras.js";
import * as vfxExtras from "../vfx-extras.js";
import { getWinQuote, startQuoteTypewriter } from "../win-quotes.js";

const gameJs = await readFile(new URL("../game.js", import.meta.url), "utf8");

function createFullGameHarness() {
  const soundCalls = [];
  const calloutTexts = [];
  const mockSound = {
    available: true,
    unlock: () => true,
    setMusicEnabled() {},
    setSfxEnabled() {},
    select() {},
    confirm() {},
    startMatch() {},
    stopMatch() {},
    swing() {},
    impact: (opts) => soundCalls.push({ fn: "impact", opts }),
    knockout: () => soundCalls.push({ fn: "knockout" }),
    parry: (pan) => soundCalls.push({ fn: "parry", pan }),
    clash: (pan) => soundCalls.push({ fn: "clash", pan }),
    emptyClick: () => soundCalls.push({ fn: "emptyClick" }),
    specialWindup: (pan) => soundCalls.push({ fn: "specialWindup", pan }),
    bell: (kind) => soundCalls.push({ fn: "bell", kind }),
    crowd: (mood) => soundCalls.push({ fn: "crowd", mood }),
    setPaused() {},
    setTrack() {},
    setUrgency() {},
    victoryFanfare() {},
    voiceBlip() {}
  };

  const listeners = { window: { keydown: [], keyup: [] }, docs: new Map() };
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
      appendChild: (c) => {
        children.push(c);
        if (el === domMap.get("#callout-layer") && c.textContent) {
          calloutTexts.push(c.textContent);
        }
        return c;
      },
      replaceChildren: (...c) => { children.length = 0; children.push(...c); },
      remove() {},
      focus() {},
      blur() {},
      closest: () => null,
      contains: (other) => other === el || children.some((c) => c.contains?.(other)),
      addEventListener: (type, fn) => {
        if (!listeners.docs.has(el)) listeners.docs.set(el, {});
        listeners.docs.get(el)[type] = fn;
      },
      click() { listeners.docs.get(el)?.click?.(); },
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
      animate: () => ({ playState: "running", pause() {}, play() {}, cancel() {} }),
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

  const ctx = vm.createContext({
    THREE: MockTHREE,
    fighters,
    sound: mockSound,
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
    ...combatExtras,
    ...vfxExtras,
    document: doc,
    window: {
      devicePixelRatio: 1,
      innerHeight: 720,
      innerWidth: 1280,
      addEventListener: (type, fn) => {
        if (!listeners.window[type]) listeners.window[type] = [];
        listeners.window[type].push(fn);
      }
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

  vm.runInContext(gameJs.slice(gameJs.indexOf("const mount =")), ctx);

  function startMatchWith(p1Id = "meloni", p2Id = "salvini") {
    vm.runInContext("matchActive = false; matchOver = false; victory = null;", ctx);
    getEl("#mode-versus").click();
    ctx.selectFighter(p1Id, false, 1);
    ctx.selectFighter(p2Id, false, 2);
    ctx.beginMatch();
    ctx.startRound();
    calloutTexts.length = 0;
    soundCalls.length = 0;
  }

  return {
    ctx,
    getEl,
    soundCalls,
    calloutTexts,
    startMatchWith,
    readState: () => vm.runInContext("({ player, opponent, ballots, scene, arena, hitStop, shake, matchOver, victory, tournament })", ctx)
  };
}

test("Throw beats standing & crouch guard, simultaneous LP+LK triggers grab, and Throw Break cancels cleanly", () => {
  const { ctx, soundCalls, calloutTexts, startMatchWith, readState } = createFullGameHarness();
  startMatchWith("meloni", "salvini");
  let { player, opponent } = readState();

  // 1. Throw beats standing guard
  player.x = 0;
  opponent.x = 0.85;
  opponent.guardMode = "standing";
  opponent.blocking = true;
  ctx.setInput("grab", "keyboard:h", true);
  ctx.setInput("grab", "keyboard:h", false);
  assert.equal(player.attack?.isThrow, true);
  player.attack.age = player.attack.windup + 0.01;
  ctx.tryHit(player, opponent);
  assert.equal(opponent.health, 100 - combatExtras.THROW_CONFIG.damage);
  assert.equal(opponent.airborne, true, "clean throw should knock down defender");
  assert.ok(calloutTexts.includes("MOZIONE DI SFIDUCIA!"));

  // 2. Throw beats crouch guard via simultaneous punchL + kickL
  startMatchWith("meloni", "salvini");
  ({ player, opponent } = readState());
  player.x = 0;
  opponent.x = 0.85;
  opponent.guardMode = "low";
  opponent.blocking = true;
  ctx.setInput("punchL", "keyboard:f", true);
  ctx.setInput("kickL", "keyboard:c", true);
  assert.equal(player.attack?.isThrow, true, "simultaneous punchL + kickL should trigger throw");
  ctx.setInput("punchL", "keyboard:f", false);
  ctx.setInput("kickL", "keyboard:c", false);
  player.attack.age = player.attack.windup + 0.01;
  ctx.tryHit(player, opponent);
  assert.equal(opponent.health, 100 - combatExtras.THROW_CONFIG.damage);
  assert.equal(opponent.airborne, true);

  // 3. Throw Break within 160ms window cancels throw with pushback 2.4, hitStop 0.08, clash SFX, zero damage
  startMatchWith("meloni", "salvini");
  ({ player, opponent } = readState());
  player.x = 0;
  opponent.x = 0.85;
  ctx.setInput("grab", "keyboard:h", true);
  ctx.setInput("grab", "keyboard:h", false);
  // Defender presses grab within break window
  ctx.setP2Input("grab", "p2keyboard:i", true);
  ctx.setP2Input("grab", "p2keyboard:i", false);
  assert.ok(opponent.throwBreakTimer > 0);
  player.attack.age = player.attack.windup + 0.01;
  ctx.tryHit(player, opponent);
  const afterBreak = readState();
  assert.equal(opponent.health, 100, "throw break must deal zero damage");
  assert.equal(player.health, 100);
  assert.ok(Math.abs(player.vx - (-player.facing * 2.4)) < 1e-6);
  assert.ok(Math.abs(opponent.vx - (-opponent.facing * 2.4)) < 1e-6);
  assert.equal(afterBreak.hitStop, 0.08);
  assert.ok(calloutTexts.includes("EMENDAMENTO RESPINTO!"));
  assert.ok(soundCalls.some((c) => c.fn === "clash"));
});

test("Command normal triggers on Forward+I, appears in Pause Move List, and Salvini armor resists normal interruption", () => {
  const { ctx, getEl, startMatchWith, readState } = createFullGameHarness();
  startMatchWith("salvini", "meloni");
  const { player, opponent } = readState();

  // Forward + punchR triggers Salvini's armored command normal
  ctx.setInput("right", "keyboard:d", true);
  ctx.fighterAttack(player, "i", ctx.inputState);
  ctx.setInput("right", "keyboard:d", false);
  assert.equal(player.attack?.commandNormal, true);
  assert.equal(player.attack?.name, "Ginocchiata Ruspa");
  assert.equal(player.attack?.armor, true);

  // Pause Move List displays the fighter's unique Command Normal
  ctx.setPaused(true);
  assert.ok(getEl("#pause-controls-list").innerHTML.includes("Ginocchiata Ruspa"));
  assert.ok(getEl("#pause-combos-list").innerHTML.includes("Gomito Sovranista"));
  ctx.setPaused(false);

  // During Salvini's armored startup, a normal strike deals 50% damage without interrupting him
  player.x = 0;
  opponent.x = 0.9;
  player.attack.age = 0.08; // < windup (0.24)
  opponent.attack = { kind: "punch", limb: "leftPunch", height: "mid", damage: 10, range: 1.5, age: 0.1, windup: 0.08, hit: false };
  ctx.tryHit(opponent, player);
  assert.equal(player.health, 95, "armored startup should reduce normal hit damage by 50%");
  assert.equal(player.attack?.name, "Ginocchiata Ruspa", "armored command normal must not be interrupted by normal strike");
  assert.equal(player.stun, 0, "armored fighter must not enter hit-stun");

  // Throws break armor and interrupt cleanly
  opponent.attack = { ...combatExtras.createThrowAttack(opponent), age: 0.14, hit: false };
  ctx.tryHit(opponent, player);
  assert.equal(player.attack, null, "throw must break armor and interrupt");
  assert.equal(player.health, 95 - combatExtras.THROW_CONFIG.damage);
});

test("Guard Cancel spends 50% meter while blocking, cancels block-stun, pushes attacker back, and spawns golden burst", () => {
  const { ctx, soundCalls, calloutTexts, startMatchWith, readState } = createFullGameHarness();
  startMatchWith("meloni", "salvini");
  const { player, opponent, scene } = readState();

  player.x = 0;
  opponent.x = 0.95;
  player.superMeter = 75;
  player.blocking = true;
  player.blockTimer = 0.25;
  player.stun = 0.12;

  ctx.setInput("special", "keyboard:r", true);
  ctx.setInput("special", "keyboard:r", false);

  assert.equal(player.superMeter, 25, "Guard Cancel must spend 50% meter");
  assert.equal(player.stun, 0, "Guard Cancel must clear block-stun");
  assert.equal(player.blocking, false, "Guard Cancel resets neutral");
  assert.ok(Math.abs(opponent.vx - (player.facing * 4.8)) < 1e-6, "opponent must be pushed back at 4.8");
  assert.ok(calloutTexts.includes("QUESTIONE DI FIDUCIA!"));
  assert.ok(soundCalls.some((c) => c.fn === "parry"));
  assert.ok(scene.children.some((obj) => obj.name === "guard-cancel-burst"), "expected golden guard-cancel-burst in scene");
});

test("50% Super Meter carries over between rounds of the same match and resets on fresh match", () => {
  const { ctx, startMatchWith, readState } = createFullGameHarness();
  startMatchWith("meloni", "salvini");
  let { player, opponent, tournament } = readState();

  player.superMeter = 80;
  opponent.superMeter = 50;
  tournament.recordRound("player", 100);
  vm.runInContext("matchActive = false;", ctx);
  ctx.startRound();

  ({ player, opponent } = readState());
  assert.equal(player.superMeter, 40, "Round 2 should carry over 50% of P1 meter");
  assert.equal(opponent.superMeter, 25, "Round 2 should carry over 50% of P2 meter");

  // Rematch resets roundWins to 0-0 -> meter starts fresh at 0
  tournament.retry();
  vm.runInContext("matchActive = false;", ctx);
  ctx.startRound();
  ({ player, opponent } = readState());
  assert.equal(player.superMeter, 0);
  assert.equal(opponent.superMeter, 0);
});

test("Tajani Counter-Riposte fires when struck during guard: true special", () => {
  const { ctx, soundCalls, calloutTexts, startMatchWith, readState } = createFullGameHarness();
  startMatchWith("meloni", "tajani");
  const { player, opponent } = readState();

  player.x = 0;
  opponent.x = 1.0;
  opponent.superMeter = 100;
  ctx.useSpecial(opponent);
  assert.equal(opponent.attack?.guard, true);
  opponent.attack.age = 0.40; // Past startupEnd (0.38 * 0.88 = 0.3344), inside activeEnd (0.6 * 0.88 = 0.528)

  player.attack = { kind: "punch", limb: "rightPunch", height: "mid", damage: 10, range: 1.5, age: 0.1, windup: 0.08, hit: false };
  ctx.tryHit(player, opponent);

  assert.equal(opponent.attack.riposteFired, true);
  assert.equal(opponent.health, 100, "Tajani should take no damage when counter-riposting");
  assert.equal(player.health, 80, "Counter-riposte should deal 20 damage to attacker");
  assert.equal(player.airborne, true, "Counter-riposte should knock down attacker");
  assert.ok(calloutTexts.includes("MOZIONE DI RIPOSTA!"));
  assert.ok(soundCalls.some((c) => c.fn === "parry"));
  assert.ok(soundCalls.some((c) => c.fn === "crowd" && c.mood === "gasp"));
});

test("Calenda 3-sheet dossier volley, Schlein wide-Z Armocromia wave, and Conte low Midnight Decree", () => {
  // 1. Calenda 3 staggered dossier projectiles
  const h1 = createFullGameHarness();
  h1.startMatchWith("calenda", "salvini");
  let s1 = h1.readState();
  s1.player.superMeter = 100;
  h1.ctx.useSpecial(s1.player);
  s1.player.attack.age = s1.player.attack.duration * 0.45;
  h1.ctx.tryHit(s1.player, s1.opponent);
  const calendaProjs = s1.ballots.filter((b) => b.projectile);
  assert.equal(calendaProjs.length, 3, "Calenda must spawn 3 staggered dossier projectiles");
  assert.ok(calendaProjs.every((p) => p.damage === 10 && p.mesh.name === "projectile-dossier"));
  const xs = new Set(calendaProjs.map((p) => Number(p.mesh.position.x.toFixed(2))));
  assert.equal(xs.size, 3, "Calenda projectiles should be staggered along X");

  // 2. Schlein wide-Z Armocromia wave hits opponent offset by 1.35 in Z (> 0.85, < 1.65)
  const h2 = createFullGameHarness();
  h2.startMatchWith("schlein", "salvini");
  const s2 = h2.readState();
  s2.player.x = -2;
  s2.player.z = 0;
  s2.opponent.x = 0;
  s2.opponent.z = 1.35;
  s2.player.superMeter = 100;
  h2.ctx.useSpecial(s2.player);
  s2.player.attack.age = s2.player.attack.duration * 0.45;
  h2.ctx.tryHit(s2.player, s2.opponent);
  const schleinProj = s2.ballots.find((b) => b.projectile);
  assert.ok(schleinProj);
  assert.equal(schleinProj.mesh.name, "projectile-palette");
  assert.equal(schleinProj.wideZ, 1.65);
  schleinProj.mesh.position.x = s2.opponent.x;
  h2.ctx.checkSingleProjectile(schleinProj);
  assert.ok(s2.opponent.health < 100, "Schlein wide-Z wave must hit target at dz = 1.35");

  // 3. Conte low ground-wave Midnight Decree spawns at y + 0.55 with decree scroll mesh
  const h3 = createFullGameHarness();
  h3.startMatchWith("conte", "salvini");
  const s3 = h3.readState();
  s3.player.y = 0;
  s3.player.superMeter = 100;
  h3.ctx.useSpecial(s3.player);
  s3.player.attack.age = s3.player.attack.duration * 0.45;
  h3.ctx.tryHit(s3.player, s3.opponent);
  const conteProj = s3.ballots.find((b) => b.projectile);
  assert.ok(conteProj);
  assert.equal(conteProj.mesh.name, "projectile-decree");
  assert.equal(conteProj.groundWave, true);
  assert.ok(Math.abs(conteProj.mesh.position.y - 0.55) < 1e-6, "Conte decree must spawn at low height y + 0.55");
});

test("Juggle scaling reduces successive air-hit damage and Wakeup Ukemi grants dodge roll on landing", () => {
  const { ctx, calloutTexts, startMatchWith, readState } = createFullGameHarness();
  startMatchWith("meloni", "salvini");
  const { player, opponent } = readState();

  // Launch opponent
  player.x = 0;
  opponent.x = 0.8;
  ctx.queueAttack(player, "launcher", { damage: 10, range: 1.5, windup: 0.1, duration: 0.4, launch: true, limb: "rightPunch" });
  player.attack.age = 0.15;
  ctx.tryHit(player, opponent);
  assert.equal(opponent.airborne, true);
  assert.equal(opponent.juggle.hits, 0);

  // Track 4 successive air hits with base damage 10 -> 10, 8.5, 7.0, 5.5
  opponent.y = 0.9;
  const dealt = [];
  for (let i = 0; i < 4; i += 1) {
    const before = opponent.health;
    player.attack = { kind: "punch", limb: "leftPunch", damage: 10, range: 2, age: 0.1, windup: 0.08, hit: false };
    ctx.tryHit(player, opponent);
    dealt.push(Number((before - opponent.health).toFixed(2)));
  }
  assert.deepEqual(dealt, [10, 8.5, 7, 5.5], "juggle scaling should follow [1.0, 0.85, 0.70, 0.55]");

  // Wakeup Ukemi during landingTime in (0, 0.35) while holding up
  player.airborne = false;
  player.landingTime = 0.28;
  player.stun = 0.30;
  player.ukemiUsed = false;
  player.dodgeTimer = 0;
  ctx.setInput("up", "keyboard:w", true);
  ctx.movePlayer(0.016);
  ctx.setInput("up", "keyboard:w", false);

  assert.equal(player.ukemiUsed, true);
  assert.equal(player.dodgeTimer, 0.28);
  assert.equal(player.vz, -4.2);
  assert.ok(Math.abs(player.landingTime - 0.14) < 1e-6);
  assert.ok(Math.abs(player.stun - 0.15) < 1e-6);
  assert.ok(calloutTexts.includes("UKEMI!"));
});

test("Arena onPropImpact fires on tipped ballot box and awards +4 bonus damage, +0.15s stun, callout, and KO on 0 HP", () => {
  // Unit test on arena.update directly
  const unitScene = new THREE.Scene();
  const unitArena = arenaMod.createArena(unitScene);
  const impacts = [];
  const knocked = { x: -5.5, z: -1.0, vx: -3.0, vz: 0, stun: 0.25, airborne: true };
  unitArena.update(0.016, [knocked], null, (c, p) => impacts.push({ c, kind: p.kind }));
  assert.equal(impacts.length, 1);
  assert.equal(impacts[0].c, knocked);
  assert.equal(impacts[0].kind, "urna");
  unitArena.dispose();

  // Integration test inside game.js update loop
  const { ctx, calloutTexts, startMatchWith, readState } = createFullGameHarness();
  startMatchWith("meloni", "salvini");
  let state = readState();
  const { opponent } = state;

  opponent.x = -5.6;
  opponent.z = -1.0;
  opponent.vx = -3.0;
  opponent.stun = 0.25;
  opponent.airborne = true;
  opponent.health = 20;

  ctx.update(0.016);
  state = readState();
  assert.equal(opponent.health, 16, "tipping urna into stunned/airborne fighter deals +4 bonus damage");
  assert.ok(opponent.stun >= 0.35, "prop impact adds +0.15s stun");
  assert.ok(calloutTexts.includes("URNA TRAVOLTA!"));
  assert.ok(state.shake >= 0.24, "prop impact shakes camera");

  // Tipping second urna when HP <= 4 clamps to 0 and triggers finishMatch
  opponent.x = 5.6;
  opponent.z = -1.0;
  opponent.vx = 3.0;
  opponent.stun = 0.3;
  opponent.airborne = true;
  opponent.health = 3;
  ctx.update(0.016);
  state = readState();
  assert.equal(opponent.health, 0, "prop impact HP must clamp at 0 without negative HP");
  assert.equal(state.matchOver, true, "prop impact reducing HP to 0 must trigger finishMatch");
});

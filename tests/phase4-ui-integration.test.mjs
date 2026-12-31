import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import * as THREE from "../vendor/three/three.module.min.js";
import { fighters } from "../fighters.js";
import * as tournamentMod from "../tournament.js";
import * as trainingMod from "../training.js";
import * as i18nMod from "../i18n.js";
import * as keybindsMod from "../keybinds.js";
import * as winQuotesMod from "../win-quotes.js";
import * as combo from "../combo.js";
import * as defense from "../defense.js";
import * as input from "../input.js";
import * as fighterModel from "../fighter-model.js";
import * as arenaMod from "../arena.js";
import * as atmosphereMod from "../atmosphere.js";
import * as superMeter from "../super-meter.js";
import * as combatExtras from "../combat-extras.js";
import * as vfxExtras from "../vfx-extras.js";

const gameJs = await readFile(new URL("../game.js", import.meta.url), "utf8");
const indexHtml = await readFile(new URL("../index.html", import.meta.url), "utf8");

test("InputManager.setCustom1PBindings and resetCustom1PBindings override 1P cleanly without breaking 2P split", () => {
  const manager = new input.InputManager({ mode: "arcade" });
  // Default bindings resolve 'u' -> punchL
  assert.deepEqual(manager.resolveKeyboardEvent({ key: "u", code: "KeyU" }), {
    slot: 1,
    action: "punchL",
    token: "u"
  });

  // Apply ARROWS + ZXCV preset
  const arrowsMap = keybindsMod.buildActionMapFromKeybinds(keybindsMod.resolvePreset("arrows"));
  manager.setCustom1PBindings(arrowsMap);
  assert.deepEqual(manager.resolveKeyboardEvent({ key: "z", code: "KeyZ" }), {
    slot: 1,
    action: "punchL",
    token: "z"
  });
  assert.deepEqual(manager.resolveKeyboardEvent({ key: "a", code: "KeyA" }), {
    slot: 1,
    action: "special",
    token: "a"
  });
  assert.equal(manager.resolveKeyboardEvent({ key: "u", code: "KeyU" }), null);

  // Switching to 2P versus ignores custom 1P bindings and keeps disjoint split layout intact
  manager.setMode("versus");
  assert.deepEqual(manager.resolveKeyboardEvent({ key: "f", code: "KeyF" }), {
    slot: 1,
    action: "punchL",
    token: "f"
  });
  assert.deepEqual(manager.resolveKeyboardEvent({ key: "j", code: "KeyJ" }), {
    slot: 2,
    action: "punchL",
    token: "j"
  });
  assert.equal(manager.resolveKeyboardEvent({ key: "z", code: "KeyZ" }), null);

  // Back to 1P + reset restores default keyboardActions
  manager.setMode("arcade");
  manager.resetCustom1PBindings();
  assert.deepEqual(manager.resolveKeyboardEvent({ key: "u", code: "KeyU" }), {
    slot: 1,
    action: "punchL",
    token: "u"
  });
  assert.equal(manager.resolveKeyboardEvent({ key: "z", code: "KeyZ" }), null);
});

test("index.html includes Phase 4B mode tabs, toggles, training HUD, keybinds, hint strip, touch parry/grab, and banter/translation nodes", () => {
  for (const id of [
    "mode-arcade",
    "mode-versus",
    "mode-quick",
    "mode-survival",
    "mode-training",
    "lang-toggle",
    "shake-toggle",
    "match-options-row",
    "difficulty-select",
    "versus-rules-row",
    "versus-session-score",
    "shuffle-ladder-toggle",
    "random-fighter-button",
    "training-hud",
    "training-input-tape",
    "training-telemetry",
    "training-dummy-btn",
    "training-reset-btn",
    "ladder-banter",
    "vs-banter",
    "result-quote-translation",
    "pause-keybinds-row",
    "hint-strip",
    "hint-strip-dismiss"
  ]) {
    assert.ok(indexHtml.includes(`id="${id}"`), `Expected index.html to contain #${id}`);
  }
  assert.ok(indexHtml.includes('data-action="parry"'), "Expected touch parry button");
  assert.ok(indexHtml.includes('data-action="grab"'), "Expected touch grab button");
});

function createPhase4Harness() {
  const storage = new Map();
  const vibrateCalls = [];
  const listeners = { window: { keydown: [], keyup: [] }, docs: new Map() };
  const scheduled = [];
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
    impact() {},
    knockout() {},
    parry() {},
    clash() {},
    emptyClick() {},
    specialWindup() {},
    bell() {},
    crowd() {},
    setPaused() {},
    setTrack() {},
    setUrgency() {},
    victoryFanfare() {},
    voiceBlip() {}
  };

  const domMap = new Map();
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
      focus() { doc.activeElement = el; },
      blur() {},
      closest: () => null,
      contains: (other) => other === el || children.some((c) => c.contains?.(other)),
      addEventListener: (type, fn) => {
        if (!listeners.docs.has(el)) listeners.docs.set(el, {});
        listeners.docs.get(el)[type] = fn;
      },
      click(event = {}) { listeners.docs.get(el)?.click?.(event); },
      removeEventListener() {},
      getBoundingClientRect: () => ({ width: 960, height: 540, left: 0, top: 0 }),
      getContext: () => ({
        imageSmoothingEnabled: false, fillStyle: "", strokeStyle: "", lineWidth: 1,
        clearRect() {}, fillRect() {}, beginPath() {}, moveTo() {}, lineTo() {}, fill() {}, strokeRect() {}, drawImage() {},
        createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), putImageData() {}
      }),
      querySelector: (s) => getEl(s),
      querySelectorAll: () => children.filter((c) => c.tagName === "BUTTON"),
      animate: () => ({ playState: "running", pause() {}, play() {}, cancel() {} }),
      getAnimations: () => []
    };
    return el;
  };
  const getEl = (sel) => {
    if (!domMap.has(sel)) domMap.set(sel, makeEl());
    return domMap.get(sel);
  };
  getEl("#select-screen").classList.remove("hidden");

  const doc = {
    documentElement: makeEl("html"),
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

  const localStorageMock = {
    getItem: (k) => (storage.has(k) ? storage.get(k) : null),
    setItem: (k, v) => storage.set(k, String(v))
  };

  const ctx = vm.createContext({
    THREE: MockTHREE,
    fighters,
    sound: mockSound,
    ...tournamentMod,
    ...trainingMod,
    ...i18nMod,
    ...keybindsMod,
    ...winQuotesMod,
    ...combo,
    ...defense,
    ...input,
    ...fighterModel,
    ...arenaMod,
    ...atmosphereMod,
    ...superMeter,
    ...combatExtras,
    ...vfxExtras,
    localStorage: localStorageMock,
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
    navigator: {
      maxTouchPoints: 0,
      getGamepads: () => [],
      vibrate: (pattern) => { vibrateCalls.push(pattern); return true; }
    },
    performance,
    requestAnimationFrame: () => 1,
    setTimeout: (cb, delay) => { scheduled.push({ cb, delay }); return scheduled.length; },
    clearTimeout() {},
    setInterval: () => 1,
    clearInterval() {},
    Math
  });

  vm.runInContext(gameJs.slice(gameJs.indexOf("const mount =")), ctx);
  return { ctx, getEl, doc, listeners, storage, vibrateCalls };
}

test("End-to-end Phase 4B UI smoke test: 5 modes, i18n toggle, shake toggle, keybind presets, training HUD, haptics & hint strip", () => {
  const { ctx, getEl, doc, listeners, storage, vibrateCalls } = createPhase4Harness();

  // 1. All 5 mode tabs switch cleanly and toggle mode-specific option rows
  for (const [btnId, modeName] of [
    ["#mode-quick", "quick"],
    ["#mode-survival", "survival"],
    ["#mode-training", "training"],
    ["#mode-versus", "versus"],
    ["#mode-arcade", "arcade"]
  ]) {
    getEl(btnId).click();
    assert.equal(getEl(btnId).classList.contains("active"), true, `${btnId} should become active`);
    assert.equal(vm.runInContext("gameMode", ctx), modeName);
  }

  // 2. Language toggle switches EN <-> IT and updates UI labels
  assert.equal(vm.runInContext("currentLang", ctx), "en");
  getEl("#lang-toggle").click();
  assert.equal(vm.runInContext("currentLang", ctx), "it");
  assert.equal(getEl("#mode-training").textContent, "[ DOJO ALLENAMENTO ]");
  assert.equal(doc.documentElement.getAttribute("lang"), "it");
  getEl("#lang-toggle").click();
  assert.equal(vm.runInContext("currentLang", ctx), "en");
  assert.equal(getEl("#mode-training").textContent, "[ TRAINING DOJO ]");

  // 3. Screen shake toggle wires dynamicCamera.setReducedMotion
  const initialReduced = vm.runInContext("dynamicCamera.isReducedMotion()", ctx);
  getEl("#shake-toggle").click();
  assert.equal(vm.runInContext("dynamicCamera.isReducedMotion()", ctx), !initialReduced);
  getEl("#shake-toggle").click();
  assert.equal(vm.runInContext("dynamicCamera.isReducedMotion()", ctx), initialReduced);

  // 4. Keybind preset application updates InputManager 1P bindings and dynamic Pause menu display
  ctx.applyKeybindPreset("arrows", { persist: true });
  const resolvedZ = vm.runInContext('inputManager.resolveKeyboardEvent({ key: "z", code: "KeyZ" })', ctx);
  assert.deepEqual(resolvedZ, { slot: 1, action: "punchL", token: "z" });

  // 5. Training mode: infinite timer, input history tape, telemetry, dummy cycling, reset positions
  getEl("#mode-training").click();
  ctx.selectFighter("meloni", false, 1);
  ctx.selectFighter("salvini", false, 2);
  ctx.beginMatch();
  assert.equal(getEl("#training-hud").classList.contains("hidden"), false, "Training HUD should be visible");
  assert.equal(getEl("#timer").textContent, "∞");

  // Record inputs via arrows preset ('z' = punchL) and verify training input tape updates
  const kd = (key, code = "") => listeners.window.keydown.forEach((fn) => fn({ key, code, repeat: false, target: doc.body, preventDefault() {} }));
  kd("z", "KeyZ");
  assert.ok(getEl("#training-input-tape").textContent.includes("LP"), "Training input tape should record LP");

  // Trigger a hit and verify telemetry updates
  const { player, opponent } = vm.runInContext("({ player, opponent })", ctx);
  player.x = 0;
  opponent.x = 0.85;
  player.attack = { kind: "punch", limb: "rightPunch", height: "mid", damage: 12, range: 1.5, age: 0.1, windup: 0.08, hit: false };
  ctx.tryHit(player, opponent);
  assert.match(getEl("#training-telemetry").textContent, /MID.*12 DMG/);

  // Cycle dummy mode and reset positions via Tab
  getEl("#training-dummy-btn").click();
  assert.ok(getEl("#training-dummy-btn").textContent.includes("GUARD"));
  kd("Tab", "Tab");
  const afterReset = vm.runInContext("({ px: player.x, ox: opponent.x, pHp: player.health })", ctx);
  assert.equal(afterReset.px, -2.7);
  assert.equal(afterReset.ox, 2.7);
  assert.equal(afterReset.pHp, 100);

  // Check Pause Menu displays ARROWS + ZXCV keys dynamically
  ctx.setPaused(true);
  assert.ok(getEl("#pause-controls-list").innerHTML.includes("<kbd>←</kbd> / <kbd>→</kbd>"));
  assert.ok(getEl("#pause-combos-list").innerHTML.includes("<kbd>Z</kbd>"));
  ctx.setPaused(false);
  ctx.returnToTitleScreen();

  // 6. Quick Match: pre-fight banter, victory directed quote + EN subtitle, Stage-1 hint strip & dismiss
  getEl("#mode-quick").click();
  ctx.selectFighter("meloni", false, 1);
  ctx.selectFighter("schlein", false, 2);
  ctx.beginMatch();
  assert.equal(getEl("#vs-banter").classList.contains("hidden"), false, "Pre-fight banter should appear");
  assert.ok(getEl("#vs-banter").textContent.length > 0);
  ctx.startRound();
  assert.equal(getEl("#hint-strip").classList.contains("hidden"), false, "Hint strip should show on first match");
  getEl("#hint-strip-dismiss").click();
  assert.equal(getEl("#hint-strip").classList.contains("hidden"), true, "Dismissing hint strip should hide it");

  // Enable touch pad and verify haptics trigger on impact
  getEl("#touch-toggle").click();
  const quickFighters = vm.runInContext("({ player, opponent })", ctx);
  quickFighters.player.x = 0;
  quickFighters.opponent.x = 0.85;
  quickFighters.player.attack = { kind: "punch", limb: "leftPunch", height: "high", damage: 8, range: 1.5, age: 0.1, windup: 0.08, hit: false };
  ctx.tryHit(quickFighters.player, quickFighters.opponent);
  assert.ok(vibrateCalls.length > 0, "Touch haptic vibration should trigger on combat impact");

  ctx.finishRoundTransition("quick-win");
  assert.equal(getEl("#result-title").textContent, "VICTORY!");
  assert.equal(getEl("#result-quote-translation").classList.contains("hidden"), false, "English subtitle should appear when lang=en");
  assert.ok(getEl("#result-quote-translation").textContent.length > 0);
  ctx.returnToTitleScreen();

  // 7. Survival mode: carries HP + 25 heal across bouts & persists bestSurvivalWins
  getEl("#mode-survival").click();
  ctx.selectFighter("meloni", false, 1);
  ctx.beginMatch();
  ctx.startRound();
  const outcome = vm.runInContext('tournament.recordRound("player", 50)', ctx);
  assert.equal(outcome, "survival-next");
  ctx.finishRoundTransition("survival-next");
  ctx.startRound();
  assert.equal(vm.runInContext("player.health", ctx), 75, "Survival should carry 50 HP + 25 heal = 75 HP");
  const persisted = JSON.parse(storage.get("montecitorio_arcade_prefs_v1") || "{}");
  assert.equal(persisted.bestSurvivalWins, 1);
});

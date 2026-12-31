import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import * as THREE from "../vendor/three/three.module.min.js";
import { createArena } from "../arena.js";
import { createAtmosphereRig } from "../atmosphere.js";
import { fighters } from "../fighters.js";
import * as fighterModel from "../fighter-model.js";
import * as vfxExtras from "../vfx-extras.js";
import { VersusManager, TournamentManager, difficultyForStage, formatTournamentTime } from "../tournament.js";
import * as combo from "../combo.js";
import * as defense from "../defense.js";
import * as input from "../input.js";
import * as superMeter from "../super-meter.js";
import { getWinQuote, startQuoteTypewriter } from "../win-quotes.js";

test("createArena builds instanced crowd-torsos, crowd-heads (>=40), presiding-officer, and animates reactions", () => {
  const scene = new THREE.Scene();
  const arena = createArena(scene);

  assert.ok(arena.crowd, "arena should expose crowd metadata");
  assert.ok(arena.crowd.count >= 40, `expected >= 40 deputies, got ${arena.crowd.count}`);
  assert.equal(typeof arena.triggerCrowdReaction, "function");

  const torsos = arena.group.getObjectByName("crowd-torsos");
  const heads = arena.group.getObjectByName("crowd-heads");
  const presiding = arena.group.getObjectByName("presiding-officer");

  assert.ok(torsos && torsos.isInstancedMesh, "crowd-torsos should be a THREE.InstancedMesh");
  assert.ok(heads && heads.isInstancedMesh, "crowd-heads should be a THREE.InstancedMesh");
  assert.equal(torsos, arena.crowd.torsos);
  assert.equal(heads, arena.crowd.heads);
  assert.equal(torsos.count, arena.crowd.count);
  assert.equal(heads.count, arena.crowd.count);
  assert.ok(presiding, "presiding-officer should be mounted behind President's rostrum");

  // Verify varied colors via instanceColor
  const suitColors = new Set();
  const skinColors = new Set();
  const c = new THREE.Color();
  for (let i = 0; i < arena.crowd.count; i += 1) {
    torsos.getColorAt(i, c);
    suitColors.add(c.getHexString());
    heads.getColorAt(i, c);
    skinColors.add(c.getHexString());
  }
  assert.ok(suitColors.size >= 4, "crowd torsos should have varied muted parliamentary suit colors");
  assert.ok(skinColors.size >= 3, "crowd heads should have varied skin tones");

  // Capture neutral matrix for deputy 0, trigger uproar, and confirm matrix elevates/animates
  const neutralMat = new THREE.Matrix4();
  const uproarMat = new THREE.Matrix4();
  const neutralPos = new THREE.Vector3();
  const uproarPos = new THREE.Vector3();

  arena.update(0.05, [], null);
  torsos.getMatrixAt(0, neutralMat);
  neutralPos.setFromMatrixPosition(neutralMat);

  arena.triggerCrowdReaction("uproar", 2.0);
  arena.update(0.12, [], null);
  torsos.getMatrixAt(0, uproarMat);
  uproarPos.setFromMatrixPosition(uproarMat);

  assert.ok(uproarPos.y > neutralPos.y + 0.15, `expected uproar reaction to raise deputies (neutral=${neutralPos.y.toFixed(3)}, uproar=${uproarPos.y.toFixed(3)})`);

  // Also test cheer and gasp after uproar expires
  arena.update(2.2, [], null);
  arena.triggerCrowdReaction("cheer", 1.2);
  arena.update(0.08, [], null);
  const cheerMat = new THREE.Matrix4();
  torsos.getMatrixAt(0, cheerMat);
  assert.notDeepEqual(cheerMat.elements, neutralMat.elements);

  arena.triggerCrowdReaction("gasp", 1.0);
  arena.update(0.05, [], null);
  const gaspMat = new THREE.Matrix4();
  torsos.getMatrixAt(0, gaspMat);
  assert.notDeepEqual(gaspMat.elements, cheerMat.elements);

  arena.dispose();
  assert.equal(scene.children.length, 0);
});

test("triggerHitFlash applies & restores emissive color cleanly without touching hands or prop", () => {
  const meloni = fighters.find((f) => f.id === "meloni");
  const combatant = {
    definition: meloni,
    ...fighterModel.buildFighterModel(meloni, 1)
  };

  // Turn on Super Ready glow on hands & prop first
  fighterModel.setSpecialReadyGlow(combatant, true, 0.5);
  const snapshotPart = (part) => {
    const out = [];
    part.traverse((obj) => {
      if (obj.isMesh && obj.material?.emissive) {
        out.push({ hex: obj.material.emissive.getHex(), intensity: obj.material.emissiveIntensity });
      }
    });
    return out;
  };
  const beforeLeftHand = snapshotPart(combatant.leftHand);
  const beforeRightHand = snapshotPart(combatant.rightHand);
  const beforeProp = snapshotPart(combatant.prop);

  const headMat = combatant.faceMesh.material;
  const origHeadHex = headMat.emissive.getHex();
  const origHeadIntensity = headMat.emissiveIntensity;

  vfxExtras.triggerHitFlash(combatant, 0.12);
  assert.ok(headMat.emissiveIntensity > 0.7, "head/torso material should flash brightly");
  assert.notEqual(headMat.emissive.getHex(), origHeadHex);

  // Hands and prop Super Ready glow must remain untouched
  assert.deepEqual(snapshotPart(combatant.leftHand), beforeLeftHand);
  assert.deepEqual(snapshotPart(combatant.rightHand), beforeRightHand);
  assert.deepEqual(snapshotPart(combatant.prop), beforeProp);

  // Mid-flash decay keeps flashing; expiry restores exact original emissive state
  vfxExtras.updateHitFlash(combatant, 0.05);
  assert.ok(headMat.emissiveIntensity > origHeadIntensity);
  vfxExtras.updateHitFlash(combatant, 0.10);
  assert.equal(headMat.emissive.getHex(), origHeadHex);
  assert.equal(headMat.emissiveIntensity, origHeadIntensity);
  assert.deepEqual(snapshotPart(combatant.leftHand), beforeLeftHand);
  assert.deepEqual(snapshotPart(combatant.rightHand), beforeRightHand);
  assert.deepEqual(snapshotPart(combatant.prop), beforeProp);
});

test("spawnSwooshTrail and spawnFloorDust spawn, animate, and clean up without leaks", () => {
  const scene = new THREE.Scene();
  const combatant = {
    definition: fighters[0],
    x: -1,
    y: 0,
    z: 0.2,
    facing: 1
  };

  // Swoosh trail lifecycle
  const trail = vfxExtras.spawnSwooshTrail(scene, combatant, {
    kind: "kick",
    limb: "rightKick",
    special: false
  });
  assert.ok(trail);
  assert.equal(scene.children.length, 1);
  assert.equal(trail.mesh.geometry.type, "RingGeometry");
  const initialOpacity = trail.material.opacity;
  const initialScale = trail.mesh.scale.x;

  let trailMatDisposed = false;
  trail.material.addEventListener("dispose", () => { trailMatDisposed = true; });

  vfxExtras.updateSwooshTrails(scene, 0.08);
  assert.ok(trail.material.opacity < initialOpacity, "swoosh trail opacity should fade");
  assert.ok(trail.mesh.scale.x > initialScale, "swoosh trail scale should expand");

  vfxExtras.updateSwooshTrails(scene, 0.20);
  assert.equal(scene.children.length, 0, "expired swoosh trail must be removed from scene");
  assert.equal(trailMatDisposed, true, "expired swoosh trail material must be disposed");

  // Clear swoosh trail immediately
  vfxExtras.spawnSwooshTrail(scene, combatant, { kind: "rush", special: true });
  assert.equal(scene.children.length, 1);
  vfxExtras.clearSwooshTrails(scene);
  assert.equal(scene.children.length, 0);

  // Floor dust lifecycle & pooling
  const spawned = vfxExtras.spawnFloorDust(scene, 0.5, -0.3, 6);
  assert.equal(spawned, 6);
  assert.equal(scene.children.length, 6);
  const sharedGeo = scene.children[0].geometry;
  const sharedMat = scene.children[0].material;
  let sharedGeoDisposed = false;
  let sharedMatDisposed = false;
  sharedGeo.addEventListener("dispose", () => { sharedGeoDisposed = true; });
  sharedMat.addEventListener("dispose", () => { sharedMatDisposed = true; });
  assert.ok(scene.children.every((m) => m.geometry === sharedGeo && m.material === sharedMat));

  vfxExtras.updateFloorDust(scene, 0.12);
  vfxExtras.updateFloorDust(scene, 0.60);
  assert.equal(scene.children.length, 0, "expired dust puffs must be removed from scene");
  assert.equal(sharedGeoDisposed, false, "pooled dust geometry must not be disposed");
  assert.equal(sharedMatDisposed, false, "pooled dust material must not be disposed");

  // Clear floor dust immediately
  vfxExtras.spawnFloorDust(scene, 0, 0, 5);
  assert.equal(scene.children.length, 5);
  vfxExtras.clearFloorDust(scene);
  assert.equal(scene.children.length, 0);
});

test("createSuperFreezeController activates, dips ambient/bounce lights, and decays cleanly", () => {
  const scene = new THREE.Scene();
  const atmosphere = createAtmosphereRig(scene);
  const basePreset = atmosphere.getPreset();
  const ctrl = vfxExtras.createSuperFreezeController();

  assert.equal(ctrl.isActive(), false);
  assert.equal(ctrl.getIntensity(), 0);

  ctrl.trigger(0.26);
  assert.equal(ctrl.isActive(), true);
  assert.equal(ctrl.getIntensity(), 1);

  ctrl.update(0.05, atmosphere);
  assert.equal(ctrl.isActive(), true);
  assert.ok(atmosphere.rig.hemiLight.intensity < basePreset.hemiIntensity * 0.5, "ambient hemi light should dip during super freeze");
  assert.ok(atmosphere.rig.leftBounce.intensity < basePreset.bounceIntensity * 0.5, "bounce lights should dip during super freeze");
  assert.ok(atmosphere.rig.keyLight.intensity >= basePreset.keyIntensity, "overhead key spotlight should stay focused/bright");

  // Advance past freeze duration -> lights smoothly restore to baseline
  ctrl.update(0.30, atmosphere);
  assert.equal(ctrl.isActive(), false);
  assert.equal(ctrl.getIntensity(), 0);
  assert.equal(atmosphere.rig.hemiLight.intensity, basePreset.hemiIntensity);
  assert.equal(atmosphere.rig.leftBounce.intensity, basePreset.bounceIntensity);
  assert.equal(atmosphere.rig.keyLight.intensity, basePreset.keyIntensity);

  // Trigger and reset mid-freeze restores immediately
  ctrl.trigger(0.26);
  ctrl.update(0.04, atmosphere);
  assert.equal(ctrl.isActive(), true);
  ctrl.reset();
  assert.equal(ctrl.isActive(), false);
  assert.equal(ctrl.getIntensity(), 0);
  assert.equal(atmosphere.rig.hemiLight.intensity, basePreset.hemiIntensity);

  atmosphere.dispose();
});

test("index.html and style.css include #crt-toggle, #super-freeze-banner, and CRT/banner styles", async () => {
  const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
  const css = await readFile(new URL("../style.css", import.meta.url), "utf8");

  const headerBlock = html.match(/<div class="header-actions">([\s\S]*?)<\/div>/)?.[1] || "";
  assert.ok(headerBlock.includes('id="crt-toggle"'), "#crt-toggle should be inside .header-actions");
  assert.ok(html.includes('id="super-freeze-banner"'), "index.html should include #super-freeze-banner");
  assert.ok(css.includes(".stage.crt-mode::after"), "style.css should style .stage.crt-mode::after");
  assert.ok(css.includes(".super-freeze-banner"), "style.css should style .super-freeze-banner");
});

test("game.js integrates 3D select showcase, CRT toggle persistence, super freeze banner, and 10s bell", async () => {
  const gameJs = await readFile(new URL("../game.js", import.meta.url), "utf8");
  const soundCalls = [];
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
    specialWindup: (pan) => soundCalls.push({ fn: "specialWindup", pan }),
    bell: (kind) => soundCalls.push({ fn: "bell", kind }),
    crowd: (mood) => soundCalls.push({ fn: "crowd", mood }),
    setPaused: (paused) => soundCalls.push({ fn: "setPaused", paused }),
    setTrack: (track) => soundCalls.push({ fn: "setTrack", track }),
    setUrgency: (urgent) => soundCalls.push({ fn: "setUrgency", urgent })
  };

  const storage = new Map();
  const listeners = new Map();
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
      addEventListener: (type, fn) => {
        if (!listeners.has(el)) listeners.set(el, {});
        listeners.get(el)[type] = fn;
      },
      click() { listeners.get(el)?.click?.(); },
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
    createArena,
    createAtmosphereRig,
    createDynamicCamera: (await import("../atmosphere.js")).createDynamicCamera,
    ...superMeter,
    ...vfxExtras,
    localStorage: {
      getItem: (k) => storage.get(k) ?? null,
      setItem: (k, v) => storage.set(k, String(v))
    },
    document: doc,
    window: {
      devicePixelRatio: 1,
      innerHeight: 720,
      innerWidth: 1280,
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

  vm.runInContext(gameJs.slice(gameJs.indexOf("const mount =")), ctx);

  // 1P select screen shows 1 live 3D showcase fighter centered at x = 0
  let showcase = vm.runInContext("showcaseFighters", ctx);
  assert.equal(showcase.length, 1);
  assert.equal(showcase[0].x, 0);

  // Switching to 2P Versus shows 2 showcase fighters at x = -1.6 and x = 1.6
  getEl("#mode-versus").click();
  showcase = vm.runInContext("showcaseFighters", ctx);
  assert.equal(showcase.length, 2);
  assert.equal(showcase[0].x, -1.6);
  assert.equal(showcase[1].x, 1.6);

  // CRT toggle toggles .crt-mode on .stage and persists to localStorage
  getEl("#crt-toggle").click();
  assert.equal(getEl(".stage").classList.contains("crt-mode"), true);
  assert.equal(getEl("#crt-toggle").getAttribute("aria-pressed"), "true");
  assert.equal(getEl("#crt-toggle").textContent, "CRT: ON");
  assert.equal(JSON.parse(storage.get("montecitorio_arcade_prefs_v1")).crtEnabled, true);

  // Starting a match disposes showcase fighters and triggers round start bell & music track
  ctx.beginMatch();
  ctx.startRound();
  assert.equal(vm.runInContext("showcaseFighters.length", ctx), 0);
  assert.ok(soundCalls.some((c) => c.fn === "bell" && c.kind === "start"));
  assert.ok(soundCalls.some((c) => c.fn === "setTrack" && c.track === "chamber"));

  // Super activation triggers superFreeze + super-freeze-banner
  vm.runInContext("player.superMeter = 100; useSpecial(player);", ctx);
  assert.equal(vm.runInContext("superFreeze.isActive()", ctx), true);
  assert.equal(getEl("#super-freeze-banner").classList.contains("hidden"), false);

  // Pause forwards sound.setPaused
  ctx.setPaused(true);
  assert.ok(soundCalls.some((c) => c.fn === "setPaused" && c.paused === true));
  ctx.setPaused(false);
  assert.ok(soundCalls.some((c) => c.fn === "setPaused" && c.paused === false));

  // 10-second warning bell fires exactly once per round
  soundCalls.length = 0;
  vm.runInContext("elapsed = 10.02; checkTimer(0.05); checkTimer(0.05);", ctx);
  const warnings = soundCalls.filter((c) => c.fn === "bell" && c.kind === "warning");
  assert.equal(warnings.length, 1);

  // Returning to title restores 3D showcase fighters
  ctx.returnToTitleScreen();
  assert.ok(vm.runInContext("showcaseFighters.length", ctx) >= 1);
});

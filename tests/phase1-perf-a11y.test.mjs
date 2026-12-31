import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "../vendor/three/three.module.min.js";
import { fighters } from "../fighters.js";
import {
  clearTexturePixelCache,
  getTexturePixelCacheStats,
  generateFighterTextures,
  createFaceTexture,
  FIGHTER_EXPRESSIONS
} from "../fighter-model.js";
import {
  clearTexturePixelCache as clearTexturePixelCacheDirect,
  getTexturePixelCacheStats as getTexturePixelCacheStatsDirect
} from "../character-textures.js";
import { createDynamicCamera } from "../atmosphere.js";

test("texture pixel-buffer cache re-exports match and cache hits return distinct disposable CanvasTextures", () => {
  assert.equal(clearTexturePixelCache, clearTexturePixelCacheDirect);
  assert.equal(getTexturePixelCacheStats, getTexturePixelCacheStatsDirect);

  clearTexturePixelCache();
  assert.deepEqual(getTexturePixelCacheStats(), { size: 0, hits: 0, misses: 0 });

  const salvini = fighters.find((f) => f.id === "salvini");
  const first = generateFighterTextures(salvini);
  const afterFirst = getTexturePixelCacheStats();
  assert.ok(afterFirst.size > 0, "cache should store generated pixel buffers");
  assert.equal(afterFirst.misses, afterFirst.size, "first build should populate cache via misses");
  assert.equal(afterFirst.hits, 0, "first build for unique textures should have zero hits");

  const second = generateFighterTextures(salvini);
  const afterSecond = getTexturePixelCacheStats();
  const keyCount = Object.keys(first).length;
  assert.equal(afterSecond.misses, afterFirst.misses, "second build must incur zero cache misses");
  assert.equal(afterSecond.hits, afterFirst.hits + keyCount, "second build must hit cache for every texture");

  // Verify every texture is a distinct NearestFilter CanvasTexture with identical pixels
  const firstDisposed = new Set();
  const secondDisposed = new Set();
  for (const key of Object.keys(first)) {
    const texA = first[key];
    const texB = second[key];
    assert.notEqual(texA, texB, `${key} should return distinct CanvasTexture instances`);
    assert.equal(texA.isCanvasTexture, true);
    assert.equal(texB.isCanvasTexture, true);
    assert.equal(texA.magFilter, THREE.NearestFilter);
    assert.equal(texB.magFilter, THREE.NearestFilter);
    assert.equal(texA.minFilter, THREE.NearestFilter);
    assert.equal(texB.minFilter, THREE.NearestFilter);
    assert.equal(texA.image.width, 128);
    assert.equal(texB.image.height, 128);
    assert.equal(texA.userData.pixels.length, 128 * 128 * 4);
    assert.deepEqual(texB.userData.pixels, texA.userData.pixels);

    texA.addEventListener("dispose", () => firstDisposed.add(key));
    texB.addEventListener("dispose", () => secondDisposed.add(key));
  }

  // Disposing first fighter's textures must not dispose second's or corrupt cached buffers for third
  for (const tex of Object.values(first)) {
    tex.dispose();
  }
  assert.equal(firstDisposed.size, keyCount, "all first-instance textures should dispose cleanly");
  assert.equal(secondDisposed.size, 0, "disposing first fighter must not affect second fighter textures");

  const third = generateFighterTextures(salvini);
  const afterThird = getTexturePixelCacheStats();
  assert.equal(afterThird.misses, afterFirst.misses, "third build should still hit cache after first was disposed");
  assert.equal(afterThird.hits, afterSecond.hits + keyCount);
  for (const key of Object.keys(third)) {
    assert.notEqual(third[key], second[key]);
    assert.equal(third[key].userData.pixels.length, 128 * 128 * 4);
    assert.deepEqual(third[key].userData.pixels, second[key].userData.pixels);
  }
});

test("createFaceTexture caches per expression and returns distinct disposable CanvasTextures", () => {
  clearTexturePixelCache();
  const meloni = fighters.find((f) => f.id === "meloni");

  const firstPass = {};
  for (const expr of FIGHTER_EXPRESSIONS) {
    firstPass[expr] = createFaceTexture(meloni, expr);
  }
  const afterFirst = getTexturePixelCacheStats();
  assert.equal(afterFirst.size, FIGHTER_EXPRESSIONS.length);
  assert.equal(afterFirst.misses, FIGHTER_EXPRESSIONS.length);
  assert.equal(afterFirst.hits, 0);

  // Dispose first pass and re-fetch every expression from pixel cache
  for (const expr of FIGHTER_EXPRESSIONS) {
    firstPass[expr].dispose();
  }

  const secondPass = {};
  for (const expr of FIGHTER_EXPRESSIONS) {
    secondPass[expr] = createFaceTexture(meloni, expr);
    assert.notEqual(secondPass[expr], firstPass[expr], `${expr} must produce a new CanvasTexture instance`);
    assert.equal(secondPass[expr].magFilter, THREE.NearestFilter);
    assert.equal(secondPass[expr].minFilter, THREE.NearestFilter);
    assert.deepEqual(secondPass[expr].userData.pixels, firstPass[expr].userData.pixels);
  }

  const afterSecond = getTexturePixelCacheStats();
  assert.equal(afterSecond.misses, FIGHTER_EXPRESSIONS.length, "expression repeat should not recompute pixels");
  assert.equal(afterSecond.hits, FIGHTER_EXPRESSIONS.length, "every repeated expression should be a cache hit");
});

test("createDynamicCamera reducedMotion suppresses shake, tilt, and jitter and toggles cleanly", () => {
  const cam = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 80);
  const dyn = createDynamicCamera(cam, { reducedMotion: true });
  assert.equal(dyn.isReducedMotion(), true);

  const p1 = { x: -1.0, y: 0, z: 0, facing: 1, comboWindow: 0.4, stun: 0, attack: null, definition: { height: 1 } };
  const p2 = { x: 1.0, y: 0, z: 0, facing: -1, comboWindow: 0, stun: 0.2, attack: null, definition: { height: 1 } };

  // triggerShake is fully suppressed
  dyn.triggerShake(0.5);
  assert.equal(dyn.getState().shake, 0);
  assert.equal(dyn.getState().tilt, 0);

  // triggerImpact suppresses shake and Dutch tilt while clamping zoomPunch <= 0.5
  for (const impact of [
    { launch: true, damage: 22, direction: 1 },
    { counter: true, damage: 28, direction: -1 },
    { knockdown: true, heavy: true, damage: 24, direction: 1 },
    { special: true, damage: 30, direction: -1 }
  ]) {
    dyn.triggerImpact(impact);
    const st = dyn.getState();
    assert.equal(st.shake, 0, "reducedMotion must zero shake on triggerImpact");
    assert.equal(st.tilt, 0, "reducedMotion must zero tilt on triggerImpact");
    assert.ok(st.zoomPunch > 0 && st.zoomPunch <= 0.5, `zoomPunch should be gentle (0 < z <= 0.5), got ${st.zoomPunch}`);
  }

  // triggerKO zeroes shake & tilt and uses gentle zoomPunch = 0.8
  dyn.triggerKO(1);
  assert.equal(dyn.getState().shake, 0);
  assert.equal(dyn.getState().tilt, 0);
  assert.equal(dyn.getState().zoomPunch, 0.8);

  // update() skips random jitter completely so camera.position === rigPos
  dyn.update(0.03, { player: p1, opponent: p2 });
  assert.equal(cam.position.x, dyn.rigPos.x);
  assert.equal(cam.position.y, dyn.rigPos.y);
  assert.equal(cam.position.z, dyn.rigPos.z);

  // Disabling reducedMotion restores normal shake, tilt, and full zoomPunch
  dyn.setReducedMotion(false);
  assert.equal(dyn.isReducedMotion(), false);

  dyn.triggerShake(0.4);
  assert.ok(dyn.getState().shake >= 0.4, "shake should be active when reducedMotion is disabled");

  dyn.triggerImpact({ counter: true, damage: 26, direction: 1 });
  assert.ok(dyn.getState().shake > 0.3, "impact shake should be restored");
  assert.ok(Math.abs(dyn.getState().tilt) > 0.05, "impact Dutch tilt should be restored");
  assert.ok(dyn.getState().zoomPunch >= 1.8, "full impact zoomPunch should be restored");

  dyn.triggerKO(-1);
  assert.ok(dyn.getState().shake >= 0.5);
  assert.ok(dyn.getState().tilt < -0.07);
  assert.equal(dyn.getState().zoomPunch, 2.65);

  // Re-enabling reducedMotion clears existing shake and tilt immediately
  dyn.setReducedMotion(true);
  assert.equal(dyn.isReducedMotion(), true);
  assert.equal(dyn.getState().shake, 0);
  assert.equal(dyn.getState().tilt, 0);
  assert.ok(dyn.getState().zoomPunch <= 0.8);
});

test("createDynamicCamera detects prefers-reduced-motion media query by default", () => {
  const prevWindow = globalThis.window;
  try {
    globalThis.window = {
      matchMedia: (query) => ({ matches: query === "(prefers-reduced-motion: reduce)" })
    };
    const cam = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 80);
    const dyn = createDynamicCamera(cam);
    assert.equal(dyn.isReducedMotion(), true);

    dyn.triggerImpact({ launch: true, direction: 1 });
    assert.equal(dyn.getState().shake, 0);
    assert.equal(dyn.getState().tilt, 0);
    assert.ok(dyn.getState().zoomPunch <= 0.5);
  } finally {
    if (prevWindow === undefined) {
      delete globalThis.window;
    } else {
      globalThis.window = prevWindow;
    }
  }
});

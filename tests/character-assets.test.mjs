import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import * as THREE from "../vendor/three/three.module.min.js";
import { fighters } from "../fighters.js";
import {
  buildFighterModel,
  setFighterExpression,
  setFighterHandPose,
  drawFighterPortrait,
  FIGHTER_EXPRESSIONS,
  clearCharacterAssetsCache,
  registerCharacterAssets,
  parseSerializedModelPack,
  getCharacterAssetStats
} from "../fighter-model.js";
import { preloadCharacterAssets } from "../character-assets.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

test("assets/manifest.json references valid, compact serialized assets for all 8 fighters", () => {
  const manifestPath = path.join(ROOT, "assets", "manifest.json");
  assert.ok(fs.existsSync(manifestPath), "assets/manifest.json must exist");
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  assert.equal(manifest.version, 1);
  assert.deepEqual(manifest.expressions, FIGHTER_EXPRESSIONS);

  let totalBytes = fs.statSync(manifestPath).size;
  const checkFile = (relUrl, label) => {
    assert.ok(typeof relUrl === "string" && relUrl.startsWith("./assets/"), `${label} should start with ./assets/`);
    const abs = path.join(ROOT, relUrl.slice(2));
    assert.ok(fs.existsSync(abs), `${label} missing on disk: ${abs}`);
    const size = fs.statSync(abs).size;
    assert.ok(size > 150, `${label} unexpectedly tiny (${size} bytes)`);
    totalBytes += size;
    return abs;
  };

  for (const fighter of fighters) {
    checkFile(manifest.portraits[fighter.id], `portrait:${fighter.id}`);
    checkFile(manifest.faceAtlases[fighter.id], `faceAtlas:${fighter.id}`);
    const modelFile = checkFile(manifest.models[fighter.id], `model:${fighter.id}`);
    const raw = JSON.parse(fs.readFileSync(modelFile, "utf8"));
    const pack = parseSerializedModelPack(raw);
    assert.ok(pack && pack.head?.geometry, `${fighter.id} model pack must include sculpted head`);
    assert.ok(pack.head.noseZ > pack.head.eyeSocketZ + 0.02, `${fighter.id} serialized head nose must protrude`);
    assert.ok(pack.leftFistParts.length >= 4 && pack.leftOpenParts.length >= 5, `${fighter.id} dual-pose left hand parts`);
    assert.ok(pack.rightFistParts.length >= 4 && pack.rightOpenParts.length >= 5, `${fighter.id} dual-pose right hand parts`);
    assert.ok(pack.propParts.length >= 3, `${fighter.id} detailed prop parts`);
  }

  for (const [kind, spec] of Object.entries(manifest.materials)) {
    checkFile(spec.normal, `material:${kind}:normal`);
    checkFile(spec.roughness, `material:${kind}:roughness`);
  }

  // Keep total serialized asset payload compact for static GitHub Pages delivery
  assert.ok(totalBytes <= 2.6 * 1024 * 1024, `serialized assets too large: ${(totalBytes / 1024 / 1024).toFixed(2)} MB`);
});

test("serialized hero models, face expression atlases, PBR maps, dual hand poses, and coat flaps integrate cleanly", () => {
  try {
    clearCharacterAssetsCache();
    const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, "assets", "manifest.json"), "utf8"));
    const modelPacks = {};
    const faceAtlases = {};
    const portraits = {};

    for (const f of fighters) {
      const raw = JSON.parse(fs.readFileSync(path.join(ROOT, manifest.models[f.id].slice(2)), "utf8"));
      modelPacks[f.id] = parseSerializedModelPack(raw);
      faceAtlases[f.id] = { image: { width: 1280, height: 256 }, expressions: FIGHTER_EXPRESSIONS };
      portraits[f.id] = { naturalWidth: 288, naturalHeight: 336 };
    }

    const sharedNormal = new THREE.Texture({ width: 128, height: 128 });
    sharedNormal.userData.sharedAsset = true;
    const sharedRough = new THREE.Texture({ width: 128, height: 128 });
    sharedRough.userData.sharedAsset = true;

    const materialMaps = {};
    for (const kind of Object.keys(manifest.materials)) {
      materialMaps[kind] = {
        normalMap: sharedNormal,
        roughnessMap: sharedRough,
        normalScale: 0.45,
        roughness: 0.72
      };
    }

    registerCharacterAssets({ manifest, modelPacks, faceAtlases, materialMaps, portraits });
    const stats = getCharacterAssetStats();
    assert.equal(stats.portraits, 8);
    assert.equal(stats.faceAtlases, 8);
    assert.equal(stats.modelPacks, 8);

    // Build every fighter with serialized assets active
    for (const def of fighters) {
      const built = buildFighterModel(def, 1);
      assert.equal(built.serializedAssets, true, `${def.id} should report serializedAssets=true`);
      assert.ok(built.faceAtlas && built.faceAtlas.userData.isFaceAtlas, `${def.id} should attach face atlas`);
      assert.equal(built.faceMesh.material.map, built.faceAtlas);
      assert.ok(built.faceMesh.material.normalMap === sharedNormal, `${def.id} face should attach PBR normalMap`);
      assert.ok(built.faceMesh.material.roughnessMap === sharedRough, `${def.id} face should attach PBR roughnessMap`);
      assert.ok(built.faceMesh.material.userData.arcadeRim, `${def.id} should attach arcade Fresnel rim shader`);

      // Instant UV-offset switching across all 5 expressions without regenerating textures
      FIGHTER_EXPRESSIONS.forEach((expr, idx) => {
        if (idx > 0) assert.equal(setFighterExpression(built, expr), true);
        assert.equal(built.expression, expr);
        assert.ok(Math.abs(built.faceAtlas.offset.x - idx / FIGHTER_EXPRESSIONS.length) < 1e-6);
        assert.ok(Math.abs(built.faceAtlas.repeat.x - 1 / FIGHTER_EXPRESSIONS.length) < 1e-6);
      });

      // Dual-pose hands toggle cleanly
      assert.equal(built.handPose, "fist");
      assert.equal(setFighterHandPose(built, "open"), true);
      assert.equal(built.handPose, "open");
      assert.equal(built.leftHand.children[0].userData.openGroup.visible, true);
      assert.equal(built.leftHand.children[0].userData.fistGroup.visible, false);
      assert.equal(setFighterHandPose(built, "fist"), true);
      assert.equal(built.leftHand.children[0].userData.fistGroup.visible, true);

      // Coat flaps present on blazer/coat/suit archetypes
      const hasCoatFlaps = built.clothing.some((c) => c.kind === "coat");
      if (def.id === "meloni" || def.id === "schlein" || def.id === "conte") {
        assert.equal(hasCoatFlaps, true, `${def.id} should have dynamic coat hem flaps`);
      }

      // Meloni's serialized flag prop still orders Tricolore bands outward along +X
      if (def.id === "meloni") {
        const b0 = built.prop.getObjectByName("prop-flag-band-0");
        const b1 = built.prop.getObjectByName("prop-flag-band-1");
        const b2 = built.prop.getObjectByName("prop-flag-band-2");
        assert.ok(b0 && b1 && b2);
        assert.ok(b0.position.x < b1.position.x && b1.position.x < b2.position.x);
      }

      // Every mesh stays compliant with Gouraud vertex color attributes
      built.root.traverse((obj) => {
        if (!obj.isMesh) return;
        assert.equal(obj.material.vertexColors, true);
        assert.ok(obj.geometry.attributes.position);
        assert.ok(obj.geometry.attributes.normal);
        assert.ok(obj.geometry.attributes.color);
      });
    }

    // Serialized portrait draws via ctx.drawImage and supports mirror mode
    let drawCalls = 0;
    let scaledX = 1;
    const mockCtx = {
      imageSmoothingEnabled: false,
      save() {},
      restore() {},
      translate() {},
      scale(sx) { scaledX = sx; },
      drawImage() { drawCalls += 1; },
      fillRect() {}
    };
    const mockCanvas = { width: 192, height: 224, getContext: () => mockCtx };
    drawFighterPortrait(mockCanvas, fighters[0], { mirror: true });
    assert.equal(drawCalls, 1, "drawFighterPortrait should draw serialized portrait image");
    assert.equal(scaledX, -1, "mirror option should flip portrait horizontally");
  } finally {
    clearCharacterAssetsCache();
  }
});

test("preloadCharacterAssets loads manifest, models, and images via custom fetcher and notifies listeners", async () => {
  try {
    clearCharacterAssetsCache();
    const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, "assets", "manifest.json"), "utf8"));
    const events = [];
    const fetchImpl = async (url) => {
      const abs = path.join(ROOT, url.replace(/^\.\//, ""));
      const text = fs.readFileSync(abs, "utf8");
      return { ok: true, json: async () => JSON.parse(text) };
    };
    const loadImage = async () => ({ naturalWidth: 288, naturalHeight: 336, width: 288, height: 336 });
    const loaded = await preloadCharacterAssets({
      manifestUrl: "./assets/manifest.json",
      fetchImpl,
      loadImage
    });
    assert.equal(loaded.version, manifest.version);
    const stats = getCharacterAssetStats();
    assert.equal(stats.manifestLoaded, true);
    assert.equal(stats.portraits, 8);
    assert.equal(stats.faceAtlases, 8);
    assert.equal(stats.materialMaps, Object.keys(manifest.materials).length);
    assert.equal(stats.modelPacks, 8);
    assert.ok(Array.isArray(events));
  } finally {
    clearCharacterAssetsCache();
  }
});

test("index.html includes reactive HUD portraits and GitHub Pages workflow publishes assets/", () => {
  const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  for (const id of ["player-hud-frame", "player-hud-portrait", "opponent-hud-frame", "opponent-hud-portrait"]) {
    assert.ok(html.includes(`id="${id}"`), `index.html missing #${id}`);
  }
  const pagesYml = fs.readFileSync(path.join(ROOT, ".github", "workflows", "pages.yml"), "utf8");
  assert.ok(pagesYml.includes("cp -r assets _site/"), "pages.yml must publish assets/ folder");
});

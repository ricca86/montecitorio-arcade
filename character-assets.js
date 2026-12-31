import * as THREE from "./vendor/three/three.module.min.js";
import { FIGHTER_EXPRESSIONS } from "./character-textures.js";

export const ASSET_MANIFEST_URL = "./assets/manifest.json";

const state = {
  manifest: null,
  manifestLoaded: false,
  loadingPromise: null,
  portraits: new Map(),
  faceAtlases: new Map(),
  materialMaps: new Map(),
  modelPacks: new Map(),
  listeners: new Set()
};

function notifyListeners(kind, id = null) {
  for (const fn of state.listeners) {
    try {
      fn({ kind, id });
    } catch {
      // Listener errors should not abort asset loading
    }
  }
}

export function onCharacterAssetsUpdated(listener) {
  if (typeof listener !== "function") return () => {};
  state.listeners.add(listener);
  return () => state.listeners.delete(listener);
}

export function getCharacterAssetStats() {
  return {
    manifestLoaded: state.manifestLoaded,
    portraits: state.portraits.size,
    faceAtlases: state.faceAtlases.size,
    materialMaps: state.materialMaps.size,
    modelPacks: state.modelPacks.size
  };
}

export function clearCharacterAssetsCache() {
  state.manifest = null;
  state.manifestLoaded = false;
  state.loadingPromise = null;
  state.portraits.clear();
  for (const tex of state.faceAtlases.values()) {
    tex?.dispose?.();
  }
  state.faceAtlases.clear();
  for (const pair of state.materialMaps.values()) {
    pair?.normalMap?.dispose?.();
    pair?.roughnessMap?.dispose?.();
  }
  state.materialMaps.clear();
  for (const pack of state.modelPacks.values()) {
    disposeModelPack(pack);
  }
  state.modelPacks.clear();
}

function disposeModelPack(pack) {
  if (!pack) return;
  if (pack.head?.geometry) pack.head.geometry.dispose?.();
  for (const list of [pack.hairParts, pack.leftFistParts, pack.rightFistParts, pack.leftOpenParts, pack.rightOpenParts, pack.propParts]) {
    if (!Array.isArray(list)) continue;
    for (const part of list) {
      part?.geometry?.dispose?.();
    }
  }
}

function decodeSerializedGeometry(spec) {
  if (!spec || !Array.isArray(spec.position)) return null;
  const geo = new THREE.BufferGeometry();
  const posScale = typeof spec.posScale === "number" ? spec.posScale : 1;
  const posArr = new Float32Array(spec.position.length);
  for (let i = 0; i < spec.position.length; i += 1) {
    posArr[i] = spec.position[i] * posScale;
  }
  geo.setAttribute("position", new THREE.BufferAttribute(posArr, 3));

  if (Array.isArray(spec.uv) && spec.uv.length) {
    const uvScale = typeof spec.uvScale === "number" ? spec.uvScale : 1;
    const uvArr = new Float32Array(spec.uv.length);
    for (let i = 0; i < spec.uv.length; i += 1) {
      uvArr[i] = spec.uv[i] * uvScale;
    }
    geo.setAttribute("uv", new THREE.BufferAttribute(uvArr, 2));
  }

  if (Array.isArray(spec.color) && spec.color.length) {
    const colScale = typeof spec.colorScale === "number" ? spec.colorScale : 1;
    const colArr = new Float32Array(spec.color.length);
    for (let i = 0; i < spec.color.length; i += 1) {
      colArr[i] = spec.color[i] * colScale;
    }
    geo.setAttribute("color", new THREE.BufferAttribute(colArr, 3));
  }

  if (Array.isArray(spec.index) && spec.index.length) {
    geo.setIndex(spec.index);
  }

  if (Array.isArray(spec.normal) && spec.normal.length === spec.position.length) {
    const normScale = typeof spec.normalScale === "number" ? spec.normalScale : 1;
    const normArr = new Float32Array(spec.normal.length);
    for (let i = 0; i < spec.normal.length; i += 1) {
      normArr[i] = spec.normal[i] * normScale;
    }
    geo.setAttribute("normal", new THREE.BufferAttribute(normArr, 3));
  } else {
    geo.computeVertexNormals();
  }
  return geo;
}

export function parseSerializedModelPack(raw) {
  if (!raw || typeof raw !== "object") return null;
  const decodePartList = (list) => {
    if (!Array.isArray(list)) return [];
    const out = [];
    for (const item of list) {
      const geometry = decodeSerializedGeometry(item.geometry || item);
      if (!geometry) continue;
      out.push({
        name: item.name || "",
        role: item.role || "mesh",
        color: item.color || null,
        roughness: item.roughness,
        metalness: item.metalness,
        emissive: item.emissive,
        emissiveIntensity: item.emissiveIntensity,
        doubleSide: Boolean(item.doubleSide),
        useTexture: item.useTexture || null,
        position: Array.isArray(item.position) ? item.position : null,
        geometry
      });
    }
    return out;
  };

  const headGeo = raw.head ? decodeSerializedGeometry(raw.head.geometry || raw.head) : null;
  return {
    id: raw.id || "",
    version: raw.version || 1,
    head: headGeo
      ? {
          geometry: headGeo,
          eyeSocketZ: raw.head.eyeSocketZ ?? null,
          noseZ: raw.head.noseZ ?? null
        }
      : null,
    hairParts: decodePartList(raw.hairParts),
    leftFistParts: decodePartList(raw.leftFistParts),
    rightFistParts: decodePartList(raw.rightFistParts),
    leftOpenParts: decodePartList(raw.leftOpenParts),
    rightOpenParts: decodePartList(raw.rightOpenParts),
    propParts: decodePartList(raw.propParts)
  };
}

function loadImageElement(url) {
  return new Promise((resolve, reject) => {
    if (typeof Image === "undefined") {
      reject(new Error("Image constructor unavailable"));
      return;
    }
    const img = new Image();
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err || new Error(`Failed to load image ${url}`));
    img.src = url;
  });
}

function buildFaceAtlasTexture(image, expressions = FIGHTER_EXPRESSIONS, filtering = "retro") {
  const tex = new THREE.Texture(image);
  const count = Math.max(1, expressions.length);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  if (filtering === "smooth") {
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.generateMipmaps = true;
  } else {
    // Dreamcast / PS2 crisp retro arcade filtering: crisp mag + clean min
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.generateMipmaps = true;
  }
  tex.repeat.set(1 / count, 1);
  tex.offset.set(0, 0);
  tex.userData = {
    isFaceAtlas: true,
    expressions: [...expressions],
    sharedImage: true
  };
  tex.needsUpdate = true;
  return tex;
}

function buildMaterialMapTexture(image, isNormal = false) {
  const tex = new THREE.Texture(image);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.userData = {
    sharedAsset: true,
    isNormalMap: isNormal
  };
  tex.needsUpdate = true;
  return tex;
}

export function getPortraitImage(fighterId) {
  return state.portraits.get(fighterId) || null;
}

export function getFaceAtlasTexture(fighterId, expression = "neutral") {
  const master = state.faceAtlases.get(fighterId);
  if (!master) return null;
  const clone = master.clone();
  const expressions = master.userData?.expressions || FIGHTER_EXPRESSIONS;
  const count = Math.max(1, expressions.length);
  const idx = Math.max(0, expressions.indexOf(expression));
  clone.repeat.set(1 / count, 1);
  clone.offset.set(idx / count, 0);
  clone.userData = {
    ...master.userData,
    sharedAsset: false
  };
  clone.needsUpdate = true;
  return clone;
}

export function setFaceAtlasExpression(texture, expression = "neutral") {
  if (!texture || !texture.userData?.isFaceAtlas) return false;
  const expressions = texture.userData.expressions || FIGHTER_EXPRESSIONS;
  const idx = expressions.indexOf(expression);
  if (idx < 0) return false;
  const count = Math.max(1, expressions.length);
  texture.repeat.set(1 / count, 1);
  texture.offset.set(idx / count, 0);
  texture.needsUpdate = true;
  return true;
}

export function getMaterialMapSet(materialKind) {
  return state.materialMaps.get(materialKind) || null;
}

export function getSerializedFighterModelPack(fighterId) {
  return state.modelPacks.get(fighterId) || null;
}

export function registerCharacterAssets(mock = {}) {
  if (mock.manifest) {
    state.manifest = mock.manifest;
    state.manifestLoaded = true;
  }
  if (mock.portraits) {
    for (const [id, img] of Object.entries(mock.portraits)) {
      state.portraits.set(id, img);
    }
  }
  if (mock.faceAtlases) {
    for (const [id, entry] of Object.entries(mock.faceAtlases)) {
      const tex = entry?.isTexture ? entry : buildFaceAtlasTexture(entry.image || entry, entry.expressions);
      state.faceAtlases.set(id, tex);
    }
  }
  if (mock.materialMaps) {
    for (const [kind, pair] of Object.entries(mock.materialMaps)) {
      state.materialMaps.set(kind, pair);
    }
  }
  if (mock.modelPacks) {
    for (const [id, raw] of Object.entries(mock.modelPacks)) {
      const parsed = raw?.head || raw?.hairParts ? raw : parseSerializedModelPack(raw);
      if (parsed) state.modelPacks.set(id, parsed);
    }
  }
}

/**
 * Asynchronously preload serialized character portraits, face expression atlases,
 * PBR material maps, and 3D hero geometry packs listed in assets/manifest.json.
 * Safe no-op in headless Node environments without fetch/Image.
 */
export function preloadCharacterAssets({ manifestUrl = ASSET_MANIFEST_URL, fetchImpl = null, loadImage = loadImageElement } = {}) {
  if (state.loadingPromise) return state.loadingPromise;
  const fetcher = fetchImpl || (typeof fetch === "function" ? fetch.bind(globalThis) : null);
  if (!fetcher) return Promise.resolve(null);
  if (typeof window === "undefined" && !fetchImpl) return Promise.resolve(null);

  state.loadingPromise = (async () => {
    let manifest;
    try {
      const res = await fetcher(manifestUrl);
      if (!res || !res.ok) return null;
      manifest = await res.json();
    } catch {
      return null;
    }

    state.manifest = manifest;
    state.manifestLoaded = true;

    const tasks = [];

    // 1. Load portraits first for fastest select-screen visual upgrade
    if (manifest.portraits && typeof manifest.portraits === "object") {
      for (const [id, url] of Object.entries(manifest.portraits)) {
        if (!url) continue;
        tasks.push(
          loadImage(url)
            .then((img) => {
              state.portraits.set(id, img);
              notifyListeners("portrait", id);
            })
            .catch(() => {})
        );
      }
    }

    // 2. Load shared PBR normal/roughness material maps
    if (manifest.materials && typeof manifest.materials === "object") {
      for (const [kind, spec] of Object.entries(manifest.materials)) {
        if (!spec) continue;
        tasks.push(
          Promise.all([
            spec.normal ? loadImage(spec.normal).catch(() => null) : Promise.resolve(null),
            spec.roughness ? loadImage(spec.roughness).catch(() => null) : Promise.resolve(null)
          ]).then(([normImg, roughImg]) => {
            if (!normImg && !roughImg) return;
            state.materialMaps.set(kind, {
              normalMap: normImg ? buildMaterialMapTexture(normImg, true) : null,
              roughnessMap: roughImg ? buildMaterialMapTexture(roughImg, false) : null,
              normalScale: spec.normalScale ?? 0.55,
              roughness: spec.roughnessValue ?? 0.72
            });
            notifyListeners("material", kind);
          })
        );
      }
    }

    // 3. Load face expression atlases
    if (manifest.faceAtlases && typeof manifest.faceAtlases === "object") {
      const exprs = Array.isArray(manifest.expressions) ? manifest.expressions : FIGHTER_EXPRESSIONS;
      for (const [id, url] of Object.entries(manifest.faceAtlases)) {
        if (!url) continue;
        tasks.push(
          loadImage(url)
            .then((img) => {
              state.faceAtlases.set(id, buildFaceAtlasTexture(img, exprs));
              notifyListeners("faceAtlas", id);
            })
            .catch(() => {})
        );
      }
    }

    // 4. Load serialized 3D hero geometry packs
    if (manifest.models && typeof manifest.models === "object") {
      for (const [id, url] of Object.entries(manifest.models)) {
        if (!url) continue;
        tasks.push(
          fetcher(url)
            .then((res) => (res && res.ok ? res.json() : null))
            .then((json) => {
              const parsed = parseSerializedModelPack(json);
              if (parsed) {
                state.modelPacks.set(id, parsed);
                notifyListeners("model", id);
              }
            })
            .catch(() => {})
        );
      }
    }

    await Promise.allSettled(tasks);
    notifyListeners("complete", null);
    return manifest;
  })();

  return state.loadingPromise;
}

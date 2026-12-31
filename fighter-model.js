import * as THREE from "./vendor/three/three.module.min.js";
import { drawFighterPortrait, renderFighterPortraitSurface } from "./character-portraits.js";
import {
  getFaceAtlasTexture,
  setFaceAtlasExpression,
  getMaterialMapSet,
  getSerializedFighterModelPack,
  preloadCharacterAssets,
  onCharacterAssetsUpdated,
  getCharacterAssetStats,
  clearCharacterAssetsCache,
  registerCharacterAssets,
  parseSerializedModelPack
} from "./character-assets.js";
import {
  FIGHTER_EXPRESSIONS,
  getTrouserColor,
  getFighterStyle,
  createFaceTexture,
  createSuitTexture,
  createFelpaTexture,
  createCorduroyTexture,
  createScarfTexture,
  createTieTexture,
  createTrouserTexture,
  createSkinTexture,
  createHairTexture,
  createShirtTexture,
  createShoeTexture,
  generateFighterTextures,
  clearTexturePixelCache,
  getTexturePixelCacheStats
} from "./character-textures.js";

export {
  drawFighterPortrait,
  renderFighterPortraitSurface,
  preloadCharacterAssets,
  onCharacterAssetsUpdated,
  getCharacterAssetStats,
  clearCharacterAssetsCache,
  registerCharacterAssets,
  parseSerializedModelPack,
  FIGHTER_EXPRESSIONS,
  getTrouserColor,
  getFighterStyle,
  createFaceTexture,
  createSuitTexture,
  createFelpaTexture,
  createCorduroyTexture,
  createScarfTexture,
  createTieTexture,
  createTrouserTexture,
  createSkinTexture,
  createHairTexture,
  createShirtTexture,
  createShoeTexture,
  generateFighterTextures,
  clearTexturePixelCache,
  getTexturePixelCacheStats
};

const clamp = THREE.MathUtils.clamp;

function makeColor(hex) {
  return new THREE.Color(hex);
}

/**
 * Bake PS1-style Gouraud vertex colors into a BufferGeometry.
 * When a material has `map`, pass `baseColor = "#ffffff"` so vertex colors act as
 * clean Gouraud light/shadow multipliers without double-darkening the texture.
 */
export function applyGouraudShading(geometry, baseColor, shadeFn) {
  if (!geometry.attributes.normal) {
    geometry.computeVertexNormals();
  }
  const pos = geometry.attributes.position;
  const norm = geometry.attributes.normal;
  const base = makeColor(baseColor);
  const colors = new Float32Array(pos.count * 3);

  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const nx = norm.getX(i);
    const ny = norm.getY(i);
    const nz = norm.getZ(i);

    let factor = 0.88 + 0.16 * ny + 0.08 * nz;
    let tint = base;
    if (shadeFn) {
      const result = shadeFn(x, y, z, nx, ny, nz);
      if (typeof result === "number") {
        factor = result;
      } else if (result) {
        factor = result.factor ?? factor;
        if (result.color) tint = result.color;
      }
    }
    colors[i * 3] = clamp(tint.r * factor, 0, 1);
    colors[i * 3 + 1] = clamp(tint.g * factor, 0, 1);
    colors[i * 3 + 2] = clamp(tint.b * factor, 0, 1);
  }

  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return geometry;
}

let activeBuildContext = null;

function resolveSuitMaterialKind(archetype) {
  if (archetype === "felpa") return "felpa-fleece";
  if (archetype === "corduroyJacket") return "corduroy";
  if (archetype === "powerBlazer" || archetype === "armocromiaCoat") return "blazer-crepe";
  return "suit-wool";
}

function applyArcadeRimShader(material, rimHex = "#ffe194", rimStrength = 0.28, inkStrength = 0.26) {
  const rimColor = makeColor(rimHex);
  material.userData.arcadeRim = { color: rimColor, strength: rimStrength, inkStrength };
  material.customProgramCacheKey = () => "montecitorio-arcade-rim-v1";
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uArcadeRimColor = { value: rimColor };
    shader.uniforms.uArcadeRimStrength = { value: rimStrength };
    shader.uniforms.uArcadeInkStrength = { value: inkStrength };
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
uniform vec3 uArcadeRimColor;
uniform float uArcadeRimStrength;
uniform float uArcadeInkStrength;`
      )
      .replace(
        "#include <opaque_fragment>",
        `vec3 _arcViewDir = normalize( vViewPosition );
float _arcNdotV = clamp( dot( normalize( normal ), _arcViewDir ), 0.0, 1.0 );
float _arcRim = pow( 1.0 - _arcNdotV, 2.75 );
float _arcUpMask = smoothstep( -0.35, 0.55, normal.y );
outgoingLight += uArcadeRimColor * ( _arcRim * uArcadeRimStrength * ( 0.35 + 0.65 * _arcUpMask ) );
float _arcInk = smoothstep( 0.24, 0.06, _arcNdotV ) * uArcadeInkStrength;
outgoingLight *= ( 1.0 - _arcInk * 0.42 );
#include <opaque_fragment>`
      );
  };
}

function gouraudMaterial(options = {}) {
  const matKind = options.materialKind || null;
  const pbr = matKind ? getMaterialMapSet(matKind) : null;
  const matParams = {
    color: "#ffffff",
    map: options.map ?? null,
    normalMap: options.normalMap ?? pbr?.normalMap ?? null,
    roughnessMap: options.roughnessMap ?? pbr?.roughnessMap ?? null,
    roughness: options.roughness ?? pbr?.roughness ?? 0.74,
    metalness: options.metalness ?? 0.04,
    vertexColors: true,
    flatShading: false,
    side: options.side ?? THREE.FrontSide,
    emissive: options.emissive ?? "#000000",
    emissiveIntensity: options.emissiveIntensity ?? 0,
    transparent: Boolean(options.transparent),
    opacity: options.opacity ?? 1
  };
  if (pbr?.normalMap) {
    const ns = pbr.normalScale ?? 0.45;
    matParams.normalScale = new THREE.Vector2(ns, ns);
  }
  const mat = new THREE.MeshStandardMaterial(matParams);
  if (options.arcadeRim !== false && !options.transparent) {
    const rimHex = options.rimColor || activeBuildContext?.rimColor || "#ffe194";
    const rimStrength = options.rimStrength ?? (matKind === "hair-strands" ? 0.38 : matKind === "skin-pores" ? 0.22 : 0.30);
    const inkStrength = options.inkStrength ?? (matKind === "skin-pores" ? 0.16 : 0.28);
    applyArcadeRimShader(mat, rimHex, rimStrength, inkStrength);
  }
  return mat;
}

function buildSerializedPartMeshes(parts, textures, fallbackColor, defaultMaterialKind = null) {
  const meshes = [];
  for (const part of parts) {
    const geo = part.geometry.clone();
    const map =
      part.useTexture === "skin" ? textures?.skin :
      part.useTexture === "hair" ? textures?.hair :
      part.useTexture === "suit" ? textures?.suit :
      part.useTexture === "shirt" ? textures?.shirt :
      null;
    if (!geo.attributes.color) {
      applyGouraudShading(geo, map ? "#ffffff" : (part.color || fallbackColor || "#ffffff"));
    }
    const matKind =
      part.useTexture === "skin" ? "skin-pores" :
      part.useTexture === "hair" ? "hair-strands" :
      defaultMaterialKind;
    const mat = gouraudMaterial({
      map,
      materialKind: matKind,
      roughness: part.roughness ?? 0.62,
      metalness: part.metalness ?? 0.06,
      emissive: part.emissive ?? "#000000",
      emissiveIntensity: part.emissiveIntensity ?? 0,
      side: part.doubleSide ? THREE.DoubleSide : THREE.FrontSide
    });
    const mesh = new THREE.Mesh(geo, mat);
    if (part.name) mesh.name = part.name;
    if (Array.isArray(part.position) && part.position.length === 3) {
      mesh.position.set(part.position[0], part.position[1], part.position[2]);
    }
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    meshes.push(mesh);
  }
  return meshes;
}

function buildShadedMesh(geometry, baseColor, shadeFn, materialOptions = {}) {
  const vertexBase = materialOptions.map ? "#ffffff" : baseColor;
  applyGouraudShading(geometry, vertexBase, shadeFn);
  const mesh = new THREE.Mesh(geometry, gouraudMaterial(materialOptions));
  mesh.castShadow = materialOptions.castShadow !== false;
  mesh.receiveShadow = materialOptions.receiveShadow !== false;
  return mesh;
}

/**
 * Create a vertex-sculpted anatomical limb with PS1 Gouraud vertex shading.
 */
export function createSculptedLimb(
  topRadius,
  midRadius,
  bottomRadius,
  length,
  radialSegments,
  heightSegments,
  baseColor,
  options = {}
) {
  const rSeg = Math.max(6, Math.round(radialSegments));
  const hSeg = Math.max(2, Math.round(heightSegments));
  const geometry = new THREE.CylinderGeometry(topRadius, bottomRadius, length, rSeg, hSeg, false);
  const pos = geometry.attributes.position;
  const anatomy = options.anatomy || "generic";
  const side = options.side ?? 1;
  const trouserCrease = Boolean(options.trouserCrease);
  const minR = Math.min(topRadius, midRadius, bottomRadius) * 0.65;

  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const rCurr = Math.hypot(x, z);
    if (rCurr < 1e-5) continue;

    const t = clamp((y + length / 2) / length, 0, 1);
    const angle = Math.atan2(x, z);
    const front = Math.cos(angle);
    const outer = Math.sin(angle) * side;

    const w0 = (1 - t) * (1 - 2 * t);
    const w1 = 4 * t * (1 - t);
    const w2 = t * (2 * t - 1);
    const baseR = Math.max(minR, bottomRadius * w0 + midRadius * w1 + topRadius * w2);

    let radialBoost = 0;
    let rxScale = 1;
    let rzScale = 1;

    if (anatomy === "upperArm") {
      const deltoid = Math.exp(-Math.pow((t - 0.82) / 0.16, 2));
      radialBoost += deltoid * topRadius * (0.20 + 0.26 * Math.max(0, outer));
      const biceps = Math.exp(-Math.pow((t - 0.48) / 0.22, 2));
      radialBoost += biceps * midRadius * (0.14 * Math.max(0, front) + 0.10 * Math.max(0, -front));
      rxScale = 0.93;
      rzScale = 1.05;
    } else if (anatomy === "forearm") {
      const flexor = Math.exp(-Math.pow((t - 0.68) / 0.19, 2));
      radialBoost += flexor * midRadius * (0.16 + 0.10 * Math.max(0, front));
      const wristFlat = 1 - Math.min(1, t / 0.35);
      rxScale = 1 - 0.16 * wristFlat;
      rzScale = 1 + 0.08 * wristFlat;
    } else if (anatomy === "thigh") {
      const quad = Math.exp(-Math.pow((t - 0.56) / 0.25, 2));
      radialBoost += quad * midRadius * (0.08 + 0.16 * Math.max(0, front) + 0.11 * Math.max(0, outer));
      const hamstring = Math.exp(-Math.pow((t - 0.62) / 0.22, 2));
      radialBoost += hamstring * midRadius * 0.09 * Math.max(0, -front);
      if (trouserCrease) {
        radialBoost += Math.pow(Math.abs(front), 8) * 0.011 * (0.4 + 0.6 * (1 - t * 0.4));
      }
      rxScale = 0.96;
      rzScale = 1.04;
    } else if (anatomy === "calf") {
      const gastro = Math.exp(-Math.pow((t - 0.66) / 0.18, 2));
      radialBoost += gastro * midRadius * (0.07 + 0.24 * Math.max(0, -front) + 0.08 * Math.abs(outer));
      radialBoost += Math.pow(Math.max(0, front), 4) * 0.008;
      if (trouserCrease) {
        radialBoost += Math.pow(Math.abs(front), 8) * 0.010 * Math.sin(t * Math.PI);
        if (t < 0.13) radialBoost += 0.008 * Math.sin((t / 0.13) * Math.PI);
      }
      rxScale = 0.94;
      rzScale = 1.05;
    } else if (anatomy === "neck") {
      const trapBase = Math.exp(-Math.pow(t / 0.28, 2));
      radialBoost += trapBase * bottomRadius * 0.16;
      rxScale = 0.95;
      rzScale = 1.05;
    } else {
      const belly = Math.exp(-Math.pow((t - 0.6) / 0.23, 2));
      radialBoost += belly * midRadius * (0.08 + 0.06 * Math.abs(front));
      rxScale = 0.96;
      rzScale = 1.04;
    }

    const rTarget = Math.max(0.004, baseR + radialBoost);
    const scale = rTarget / rCurr;
    pos.setX(i, x * scale * rxScale);
    pos.setZ(i, z * scale * rzScale);
  }

  geometry.computeVertexNormals();

  return buildShadedMesh(
    geometry,
    baseColor,
    (x, y, z, nx, ny, nz) => {
      const t = clamp((y + length / 2) / length, 0, 1);
      const r = Math.hypot(x, z) || 1;
      const innerFactor = Math.max(0, -(x / r) * side);
      let shade = 0.94 + 0.10 * ny + 0.07 * nz - 0.15 * innerFactor;

      if (anatomy === "neck") {
        shade -= Math.max(0, (t - 0.52) / 0.48) * 0.24;
      } else if (anatomy === "calf" || trouserCrease) {
        const lowerDark = anatomy === "calf" ? (1 - t) * 0.22 : (1 - t) * 0.08;
        const creaseHighlight = trouserCrease ? Math.pow(Math.abs(z / r), 8) * 0.08 : 0;
        shade += creaseHighlight - lowerDark;
      } else {
        shade += t * 0.06 - (1 - t) * 0.06;
      }
      return clamp(shade, 0.56, 1.12);
    },
    options.material
  );
}

/**
 * Loft closed cross-section rings into a solid watertight BufferGeometry with clean UVs.
 * Each ring has N `[x, y, z]` vertices ordered CCW around +Y.
 */
function createLoftedGeometry(rings, closeBottom = true, closeTop = true) {
  const ringCount = rings.length;
  const radialCount = rings[0].length;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let r = 0; r < ringCount; r += 1) {
    const v = ringCount > 1 ? r / (ringCount - 1) : 0.5;
    for (let i = 0; i < radialCount; i += 1) {
      const [x, y, z] = rings[r][i];
      positions.push(x, y, z);
      uvs.push(i / radialCount, v);
    }
  }

  for (let r = 0; r < ringCount - 1; r += 1) {
    const row0 = r * radialCount;
    const row1 = (r + 1) * radialCount;
    for (let i = 0; i < radialCount; i += 1) {
      const next = (i + 1) % radialCount;
      const a = row0 + i;
      const b = row0 + next;
      const c = row1 + next;
      const d = row1 + i;
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  if (closeBottom) {
    const centerIdx = positions.length / 3;
    let cx = 0, cy = 0, cz = 0;
    for (const [x, y, z] of rings[0]) {
      cx += x; cy += y; cz += z;
    }
    positions.push(cx / radialCount, cy / radialCount, cz / radialCount);
    uvs.push(0.5, 0);
    for (let i = 0; i < radialCount; i += 1) {
      const next = (i + 1) % radialCount;
      indices.push(centerIdx, next, i);
    }
  }

  if (closeTop) {
    const topStart = (ringCount - 1) * radialCount;
    const centerIdx = positions.length / 3;
    let cx = 0, cy = 0, cz = 0;
    for (const [x, y, z] of rings[ringCount - 1]) {
      cx += x; cy += y; cz += z;
    }
    positions.push(cx / radialCount, cy / radialCount, cz / radialCount);
    uvs.push(0.5, 1);
    for (let i = 0; i < radialCount; i += 1) {
      const next = (i + 1) % radialCount;
      indices.push(centerIdx, topStart + i, topStart + next);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * Create a crisp faceted PS1 ribbon/lock extruded along a spine with flat/angular bevel profile.
 * Much sharper and more architectural than round sausages for hair planes, collars, scarves, and flaps.
 */
function createFacetedRibbon(spinePoints, widths, thicknesses, color, shadeBias = 0, tex = null, matOpts = {}) {
  const rings = [];
  for (let k = 0; k < spinePoints.length; k += 1) {
    const p = spinePoints[k];
    const w = widths[k];
    const th = thicknesses[k];
    const prev = spinePoints[Math.max(0, k - 1)];
    const next = spinePoints[Math.min(spinePoints.length - 1, k + 1)];
    const tangent = new THREE.Vector3(next[0] - prev[0], next[1] - prev[1], next[2] - prev[2]).normalize();
    const ref = Math.abs(tangent.z) < 0.88 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0);
    const sideAxis = new THREE.Vector3().crossVectors(ref, tangent).normalize();
    const fwdAxis = new THREE.Vector3().crossVectors(sideAxis, tangent).normalize();

    // 6-point hexagonal beveled cross-section: sharp chiseled edges like PS1 Tekken 3 hair/clothing!
    const profile = [
      [0, th],
      [w * 0.78, th * 0.62],
      [w, 0],
      [w * 0.78, -th * 0.62],
      [0, -th],
      [-w * 0.78, -th * 0.62],
      [-w, 0],
      [-w * 0.78, th * 0.62]
    ];
    const ring = profile.map(([sx, cz]) => [
      p[0] + sideAxis.x * sx + fwdAxis.x * cz,
      p[1] + sideAxis.y * sx + fwdAxis.y * cz,
      p[2] + sideAxis.z * sx + fwdAxis.z * cz
    ]);
    rings.push(ring);
  }
  const geo = createLoftedGeometry(rings, true, true);
  return buildShadedMesh(
    geo,
    color,
    (x, y, z, nx, ny, nz) => clamp(0.90 + 0.16 * ny + 0.08 * nz + shadeBias, 0.54, 1.14),
    { roughness: 0.62, map: tex, ...matOpts }
  );
}

function createTaperedStrand(spinePoints, radiiX, radiiZ, radialSegments, color, shadeBias = 0, tex = null, matOpts = {}) {
  const rings = [];
  for (let k = 0; k < spinePoints.length; k += 1) {
    const p = spinePoints[k];
    const rx = radiiX[k];
    const rz = radiiZ[k];

    const prev = spinePoints[Math.max(0, k - 1)];
    const next = spinePoints[Math.min(spinePoints.length - 1, k + 1)];
    const tangent = new THREE.Vector3(next[0] - prev[0], next[1] - prev[1], next[2] - prev[2]).normalize();
    const ref = Math.abs(tangent.z) < 0.9 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0);
    const sideAxis = new THREE.Vector3().crossVectors(ref, tangent).normalize();
    const fwdAxis = new THREE.Vector3().crossVectors(sideAxis, tangent).normalize();

    const ring = [];
    for (let i = 0; i < radialSegments; i += 1) {
      const theta = (i / radialSegments) * Math.PI * 2;
      const sx = Math.sin(theta) * rx;
      const cz = Math.cos(theta) * rz;
      ring.push([
        p[0] + sideAxis.x * sx + fwdAxis.x * cz,
        p[1] + sideAxis.y * sx + fwdAxis.y * cz,
        p[2] + sideAxis.z * sx + fwdAxis.z * cz
      ]);
    }
    rings.push(ring);
  }

  const geo = createLoftedGeometry(rings, true, true);
  return buildShadedMesh(
    geo,
    color,
    (x, y, z, nx, ny, nz) => clamp(0.88 + 0.16 * ny + 0.08 * nz + shadeBias, 0.52, 1.12),
    { roughness: 0.66, map: tex, ...matOpts }
  );
}

// ---------------------------------------------------------------------------
// 3D BODY & 8 BESPOKE OUTFIT ARCHETYPES
// ---------------------------------------------------------------------------

function createSculptedPelvis(trouserColor, widthScale, trouserTex, style) {
  const radial = 16;
  const levels = [
    { y: -0.08, rx: 0.134 * widthScale, rz: 0.095 },
    { y: -0.02, rx: 0.164 * widthScale, rz: 0.110 },
    { y: 0.04, rx: 0.161 * widthScale, rz: 0.108 },
    { y: 0.08, rx: 0.154 * widthScale, rz: 0.103 },
    { y: 0.11, rx: 0.147 * widthScale, rz: 0.098 }
  ];
  const rings = levels.map((lvl) => {
    const ring = [];
    for (let i = 0; i < radial; i += 1) {
      const theta = (i / radial) * Math.PI * 2;
      const sx = Math.sin(theta);
      const cz = Math.cos(theta);
      const x = Math.sign(sx) * Math.pow(Math.abs(sx), 0.85) * lvl.rx;
      let z = Math.sign(cz) * Math.pow(Math.abs(cz), 0.88) * lvl.rz;
      if (cz < -0.2 && lvl.y < 0.05) z -= 0.012;
      ring.push([x, lvl.y, z]);
    }
    return ring;
  });

  const beltColor = makeColor(style.beltColor || "#1c1922");
  const buckleColor = makeColor(style.buckleColor || "#e2bd64");
  const pelvisGeo = createLoftedGeometry(rings, true, true);
  return buildShadedMesh(
    pelvisGeo,
    trouserColor,
    (x, y, z, nx, ny) => {
      if (y > 0.042 && y < 0.098) {
        const isBuckle = Math.abs(x) < 0.028 && z > 0.082;
        return { factor: isBuckle ? 1.52 : 0.72, color: isBuckle ? buckleColor : beltColor };
      }
      const groinShadow = y < -0.03 ? 0.66 : 1.0;
      return clamp((0.92 + 0.12 * ny) * groinShadow, 0.56, 1.08);
    },
    { map: trouserTex }
  );
}

/**
 * Tailored torso geometry shaped specifically per outfit archetype:
 * - powerBlazer (Meloni): nipped waist, sculpted feminine flare hem, crisp V-neck
 * - felpa (Salvini): athletic boxy hoodie torso with ribbed hem & no V-cutout
 * - rolledShirt (Renzi): slim tucked dress shirt with narrow waist meeting belt cleanly
 * - armocromiaCoat (Schlein): longer structured fashion trench with bold shoulder & flared lower coat
 * - openBlazer (Calenda): broad heroic chest with wide open V revealing shirt & tie
 * - diplomatSuit / bespokeSuit / corduroyJacket: tailored Italian jackets with distinct waist/shoulder lines
 */
function createSculptedTorso(suitColor, style, suitTex) {
  const radial = 24;
  const heightSteps = 11;
  const widthScale = style.widthScale;
  const arch = style.archetype;
  const rings = [];

  const yBottom =
    arch === "armocromiaCoat" ? -0.20 :
    arch === "rolledShirt" ? 0.065 :
    arch === "felpa" ? -0.04 :
    arch === "powerBlazer" ? -0.11 :
    -0.10;
  const yTop = 0.695;

  for (let h = 0; h <= heightSteps; h += 1) {
    const t = h / heightSteps;
    const y = THREE.MathUtils.lerp(yBottom, yTop, t);

    let rx;
    let rz;
    if (arch === "rolledShirt") {
      // Sleek tucked dress shirt (slimmer waist, crisp athletic V-taper)
      if (t < 0.35) {
        const u = t / 0.35;
        rx = THREE.MathUtils.lerp(0.146, 0.156, u) * widthScale;
        rz = THREE.MathUtils.lerp(0.098, 0.106, u);
      } else if (t < 0.82) {
        const u = (t - 0.35) / 0.47;
        const sm = u * u * (3 - 2 * u);
        rx = THREE.MathUtils.lerp(0.156, 0.236, sm) * widthScale;
        rz = THREE.MathUtils.lerp(0.106, 0.138, sm);
      } else {
        const u = (t - 0.82) / 0.18;
        rx = THREE.MathUtils.lerp(0.236, 0.088, u * u) * widthScale;
        rz = THREE.MathUtils.lerp(0.138, 0.084, u);
      }
    } else if (arch === "felpa") {
      // Broad stocky hooded sweatshirt silhouette
      if (t < 0.16) {
        const u = t / 0.16;
        rx = THREE.MathUtils.lerp(0.172, 0.188, u) * widthScale;
        rz = THREE.MathUtils.lerp(0.114, 0.128, u);
      } else if (t < 0.82) {
        const u = (t - 0.16) / 0.66;
        const sm = u * u * (3 - 2 * u);
        rx = THREE.MathUtils.lerp(0.188, 0.258, sm) * widthScale;
        rz = THREE.MathUtils.lerp(0.128, 0.156, sm);
      } else {
        const u = (t - 0.82) / 0.18;
        rx = THREE.MathUtils.lerp(0.258, 0.102, u * u) * widthScale;
        rz = THREE.MathUtils.lerp(0.156, 0.092, u);
      }
    } else if (arch === "powerBlazer") {
      // Tailored feminine power-blazer: distinct nipped waist + crisp flared peplum hem
      if (t < 0.36) {
        const u = t / 0.36;
        rx = THREE.MathUtils.lerp(0.194, 0.140, u) * widthScale;
        rz = THREE.MathUtils.lerp(0.122, 0.098, u);
      } else if (t < 0.80) {
        const u = (t - 0.36) / 0.44;
        const sm = u * u * (3 - 2 * u);
        rx = THREE.MathUtils.lerp(0.140, 0.246, sm) * widthScale;
        rz = THREE.MathUtils.lerp(0.098, 0.142, sm);
      } else if (t < 0.92) {
        const u = (t - 0.80) / 0.12;
        rx = THREE.MathUtils.lerp(0.246, 0.218, u) * widthScale;
        rz = THREE.MathUtils.lerp(0.142, 0.110, u);
      } else {
        const u = (t - 0.92) / 0.08;
        rx = THREE.MathUtils.lerp(0.218, 0.090, u * u);
        rz = THREE.MathUtils.lerp(0.110, 0.084, u);
      }
    } else if (arch === "armocromiaCoat") {
      // Oversized structured coat/trench silhouette
      if (t < 0.40) {
        const u = t / 0.40;
        rx = THREE.MathUtils.lerp(0.218, 0.168, u) * widthScale;
        rz = THREE.MathUtils.lerp(0.136, 0.114, u);
      } else if (t < 0.82) {
        const u = (t - 0.40) / 0.42;
        const sm = u * u * (3 - 2 * u);
        rx = THREE.MathUtils.lerp(0.168, 0.258, sm) * widthScale;
        rz = THREE.MathUtils.lerp(0.114, 0.148, sm);
      } else {
        const u = (t - 0.82) / 0.18;
        rx = THREE.MathUtils.lerp(0.258, 0.096, u * u) * widthScale;
        rz = THREE.MathUtils.lerp(0.148, 0.088, u);
      }
    } else {
      // Classic Italian tailored suit / open blazer / corduroy jacket
      if (t < 0.34) {
        const u = t / 0.34;
        rx = THREE.MathUtils.lerp(0.186, 0.154, u) * widthScale;
        rz = THREE.MathUtils.lerp(0.120, 0.106, u);
      } else if (t < 0.80) {
        const u = (t - 0.34) / 0.46;
        const sm = u * u * (3 - 2 * u);
        rx = THREE.MathUtils.lerp(0.154, 0.252, sm) * widthScale;
        rz = THREE.MathUtils.lerp(0.106, 0.146, sm);
      } else if (t < 0.92) {
        const u = (t - 0.80) / 0.12;
        rx = THREE.MathUtils.lerp(0.252, 0.224, u) * widthScale;
        rz = THREE.MathUtils.lerp(0.146, 0.114, u);
      } else {
        const u = (t - 0.92) / 0.08;
        rx = THREE.MathUtils.lerp(0.224, 0.096, u * u);
        rz = THREE.MathUtils.lerp(0.114, 0.086, u);
      }
    }

    const hasVOpen = arch !== "felpa" && arch !== "rolledShirt";
    const vStart = arch === "openBlazer" ? 0.24 : arch === "armocromiaCoat" ? 0.42 : 0.46;
    const vOpenWidth = hasVOpen && t > vStart
      ? THREE.MathUtils.lerp(0.012, arch === "openBlazer" ? 0.098 : 0.082, (t - vStart) / (1 - vStart))
      : 0;
    const hemSplitWidth = hasVOpen && t < 0.22
      ? THREE.MathUtils.lerp(arch === "armocromiaCoat" ? 0.068 : 0.048, 0.008, t / 0.22)
      : 0;

    const ring = [];
    for (let i = 0; i < radial; i += 1) {
      const theta = (i / radial) * Math.PI * 2;
      const sx = Math.sin(theta);
      const cz = Math.cos(theta);
      const x = Math.sign(sx) * Math.pow(Math.abs(sx), 0.83) * rx;
      let z = Math.sign(cz) * Math.pow(Math.abs(cz), 0.87) * rz;

      if (cz > 0.2 && t > 0.48 && t < 0.86) {
        z += Math.sin(((t - 0.48) / 0.38) * Math.PI) * (arch === "powerBlazer" ? 0.022 : 0.016) * cz;
      }
      if (cz < -0.5 && Math.abs(x) < 0.048 && t > 0.25 && t < 0.88) {
        z += 0.013 * (1 - Math.abs(x) / 0.048);
      }
      if (cz > 0.25 && vOpenWidth > 0 && Math.abs(x) < vOpenWidth) {
        const depthBlend = 1 - Math.abs(x) / Math.max(vOpenWidth, 0.001);
        z -= 0.050 * (0.4 + 0.6 * depthBlend);
      }
      if (cz > 0.60 && hemSplitWidth > 0 && Math.abs(x) < hemSplitWidth) {
        const splitBlend = 1 - Math.abs(x) / Math.max(hemSplitWidth, 0.001);
        z -= 0.028 * (1 - t / 0.22) * (0.4 + 0.6 * splitBlend);
      }
      ring.push([x, y, z]);
    }
    rings.push(ring);
  }

  const geometry = createLoftedGeometry(rings, true, true);
  // Shift UVs by +0.5 so canvas x=64 (center placket/zipper/buttons) sits on front +Z
  const uv = geometry.attributes.uv;
  for (let i = 0; i < uv.count; i += 1) {
    uv.setX(i, (uv.getX(i) + 0.5) % 1);
  }

  return buildShadedMesh(
    geometry,
    suitColor,
    (x, y, z, nx, ny, nz) => {
      const t = clamp((y - yBottom) / Math.max(yTop - yBottom, 0.01), 0, 1);
      const inVNeck = arch !== "felpa" && arch !== "rolledShirt" && z < 0.105 && z > 0.02 && t > 0.44 && Math.abs(x) < 0.09;
      const underarm = Math.abs(x) > 0.16 && t > 0.45 && t < 0.76 ? 0.17 : 0;
      const hemDark = t < 0.24 ? (0.24 - t) * 0.80 : 0;
      const vNeckShadow = inVNeck ? 0.26 : 0;
      const chestHighlight = nz > 0.4 && t > 0.54 && t < 0.86 ? 0.11 : 0;
      const waistPinch = t > 0.28 && t < 0.48 && Math.abs(x) > 0.10 ? 0.07 : 0;
      return clamp(0.92 + 0.14 * ny + chestHighlight - underarm - hemDark - vNeckShadow - waistPinch, 0.50, 1.12);
    },
    { map: suitTex, roughness: arch === "felpa" || arch === "corduroyJacket" ? 0.84 : 0.72 }
  );
}

function createFelpaHoodAndCollar(suitColor, trimColor, suitTex) {
  const group = new THREE.Group();
  // Stand-up quarter-zip sweatshirt collar
  const collarRings = [];
  const rad = 14;
  for (let h = 0; h <= 2; h += 1) {
    const t = h / 2;
    const y = 0.655 + t * 0.088;
    const rx = THREE.MathUtils.lerp(0.106, 0.094, t);
    const rz = THREE.MathUtils.lerp(0.104, 0.092, t);
    const ring = [];
    for (let i = 0; i < rad; i += 1) {
      const theta = (i / rad) * Math.PI * 2;
      const sx = Math.sin(theta);
      const cz = Math.cos(theta);
      const frontNotch = cz > 0.72 && t > 0.4 ? -0.025 * t : 0;
      ring.push([sx * rx, y + frontNotch, 0.004 + cz * rz]);
    }
    collarRings.push(ring);
  }
  group.add(
    buildShadedMesh(
      createLoftedGeometry(collarRings, true, true),
      suitColor,
      (x, y, z, nx, ny) => clamp(0.88 + 0.16 * ny, 0.62, 1.10),
      { map: suitTex, roughness: 0.84 }
    )
  );

  // Folded hoodie hood draped cleanly across upper back & shoulders!
  group.add(
    createFacetedRibbon(
      [
        [-0.125, 0.655, -0.052],
        [-0.085, 0.625, -0.145],
        [0.0, 0.595, -0.172],
        [0.085, 0.625, -0.145],
        [0.125, 0.655, -0.052]
      ],
      [0.036, 0.058, 0.068, 0.058, 0.036],
      [0.024, 0.044, 0.052, 0.044, 0.024],
      suitColor,
      -0.04,
      suitTex,
      { roughness: 0.86 }
    )
  );

  // Crisp metallic zipper ridge + pull tab
  const zipTrack = createTaperedStrand(
    [[0, 0.02, 0.132], [0, 0.36, 0.156], [0, 0.68, 0.114]],
    [0.009, 0.010, 0.009],
    [0.006, 0.007, 0.006],
    6,
    "#cdd6e0",
    0.08,
    null,
    { roughness: 0.28, metalness: 0.62 }
  );
  group.add(zipTrack);
  const chestTrim = createTaperedStrand(
    [[-0.155, 0.50, 0.142], [-0.088, 0.50, 0.148]],
    [0.014, 0.014],
    [0.008, 0.008],
    6,
    trimColor,
    0.04
  );
  group.add(chestTrim);

  return group;
}

function createSuitCollarRoll(suitColor, suitTex) {
  return createFacetedRibbon(
    [
      [-0.076, 0.672, 0.076],
      [-0.096, 0.688, 0.015],
      [-0.074, 0.698, -0.068],
      [0.0, 0.704, -0.094],
      [0.074, 0.698, -0.068],
      [0.096, 0.688, 0.015],
      [0.076, 0.672, 0.076]
    ],
    [0.018, 0.020, 0.022, 0.023, 0.022, 0.020, 0.018],
    [0.016, 0.018, 0.020, 0.021, 0.020, 0.018, 0.016],
    suitColor,
    0.04,
    suitTex
  );
}

function createJacketDetails(suitColor, style, suitTex) {
  const group = new THREE.Group();
  const arch = style.archetype;
  if (arch === "rolledShirt" || arch === "felpa") return group;

  const widthScale = style.widthScale;
  for (const s of [-1, 1]) {
    const flapY = arch === "armocromiaCoat" ? 0.04 : 0.085;
    group.add(
      createFacetedRibbon(
        [
          [s * 0.084 * widthScale, flapY, 0.116],
          [s * 0.136 * widthScale, flapY - 0.003, 0.098],
          [s * 0.168 * widthScale, flapY - 0.001, 0.056]
        ],
        [0.014, 0.016, 0.011],
        [0.011, 0.013, 0.009],
        suitColor,
        -0.06,
        suitTex
      )
    );
  }

  const btnCols = style.doubleBreasted ? [-0.032, 0.032] : [0.004];
  const btnRows = arch === "openBlazer" ? [] : [[0.235, 0.132], [0.115, 0.120]];
  for (const bx of btnCols) {
    for (const [by, bz] of btnRows) {
      const btnGeo = new THREE.CylinderGeometry(0.011, 0.012, 0.008, 6);
      const btn = buildShadedMesh(
        btnGeo,
        style.buttonColor || "#1f1d24",
        (x, y, z, nx, ny) => clamp(0.88 + 0.20 * ny, 0.62, 1.18),
        { roughness: 0.30, metalness: 0.45 }
      );
      btn.rotation.x = Math.PI / 2;
      btn.position.set(bx, by, bz);
      group.add(btn);
    }
  }
  return group;
}

function createSculptedShoulderCap(suitColor, side, tex, arch) {
  const geo = new THREE.SphereGeometry(arch === "rolledShirt" ? 0.076 : 0.086, 10, 8);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    if (y > 0) y *= arch === "armocromiaCoat" || arch === "powerBlazer" ? 0.78 : 0.84;
    if (x * side > 0) x *= arch === "felpa" ? 1.15 : 1.12;
    z *= 1.06;
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return buildShadedMesh(
    geo,
    suitColor,
    (x, y, z, nx, ny, nz) => {
      const under = ny < -0.25 ? 0.22 : 0;
      const topHi = ny > 0.35 ? 0.12 : 0;
      return clamp(0.92 + 0.12 * ny + 0.06 * nz + topHi - under, 0.56, 1.12);
    },
    { map: tex }
  );
}

function createLapelMesh(side, style, suitColor, suitTex) {
  const s = side;
  const widthScale = style.widthScale;
  const wide = style.archetype === "armocromiaCoat" || style.doubleBreasted ? 1.24 : style.archetype === "openBlazer" ? 1.12 : 1.0;
  const xBase = s * (style.archetype === "openBlazer" ? 0.044 : 0.014);
  const xNotch = s * 0.100 * Math.min(widthScale, 1.06) * wide;
  const xPeak = s * 0.112 * Math.min(widthScale, 1.06) * wide;
  const xCollar = s * 0.074;
  const xInnerMid = s * (style.archetype === "openBlazer" ? 0.066 : 0.046);
  const yBase = style.archetype === "openBlazer" ? 0.10 : 0.275;

  const pts = [
    [xBase, yBase, 0.142],
    [xInnerMid, 0.49, 0.150],
    [xCollar, 0.676, 0.089],
    [xNotch, 0.585, 0.135],
    [xPeak, 0.485, 0.148],
    [xBase, yBase, 0.122],
    [xInnerMid * 0.85, 0.49, 0.126],
    [xCollar * 0.9, 0.676, 0.069],
    [xNotch * 0.95, 0.585, 0.114],
    [xPeak * 0.95, 0.485, 0.124]
  ];
  const lapelUvs = [
    0.1, 0.0,  0.35, 0.55,  0.5, 1.0,  0.85, 0.78,  0.95, 0.52,
    0.1, 0.0,  0.35, 0.55,  0.5, 1.0,  0.85, 0.78,  0.95, 0.52
  ];
  const positions = pts.flat();
  const frontTris = s > 0
    ? [
        0, 4, 1,  1, 4, 3,  1, 3, 2,
        5, 6, 9,  6, 8, 9,  6, 7, 8,
        0, 5, 9,  0, 9, 4,
        4, 9, 8,  4, 8, 3,
        3, 8, 7,  3, 7, 2,
        0, 1, 6,  0, 6, 5,
        1, 2, 7,  1, 7, 6
      ]
    : [
        0, 1, 4,  1, 3, 4,  1, 2, 3,
        5, 9, 6,  6, 9, 8,  6, 8, 7,
        0, 9, 5,  0, 4, 9,
        4, 8, 9,  4, 3, 8,
        3, 7, 8,  3, 2, 7,
        0, 6, 1,  0, 5, 6,
        1, 7, 2,  1, 6, 7
      ];

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(lapelUvs, 2));
  geometry.setIndex(frontTris);
  geometry.computeVertexNormals();

  return buildShadedMesh(
    geometry,
    suitColor,
    (x, y, z, nx, ny, nz) => {
      const isUnderside = nz < 0.2 || z < 0.128;
      const baseShade = isUnderside ? 0.56 : 0.98 + 0.08 * ny + 0.06 * nz;
      const tipShadow = y < 0.34 ? -0.10 : 0;
      return clamp(baseShade + tipShadow, 0.52, 1.12);
    },
    { side: THREE.DoubleSide, map: suitTex }
  );
}

function createShirtChestAndCollar(shirtColor = "#f4f1e8", shirtTex, options = {}) {
  const group = new THREE.Group();
  const isBlouse = Boolean(options.isBlouse);
  const collarOnly = Boolean(options.collarOnly);
  const wideOpen = Boolean(options.wideOpen);

  if (!collarOnly) {
    const rings = [];
    const radial = 10;
    const yStart = wideOpen ? 0.09 : 0.27;
    const ySpan = 0.68 - yStart;
    for (let h = 0; h <= 4; h += 1) {
      const t = h / 4;
      const y = yStart + t * ySpan;
      const w = THREE.MathUtils.lerp(wideOpen ? 0.058 : 0.032, 0.086, t);
      const zFront = THREE.MathUtils.lerp(0.130, 0.092, Math.pow(t, 1.3));
      const ring = [];
      for (let i = 0; i < radial; i += 1) {
        const theta = (i / radial) * Math.PI * 2;
        const x = Math.sin(theta) * w;
        const z = zFront - 0.025 + Math.cos(theta) * 0.032;
        ring.push([x, y, z]);
      }
      rings.push(ring);
    }
    group.add(
      buildShadedMesh(
        createLoftedGeometry(rings, true, true),
        shirtColor,
        (x, y, z, nx, ny, nz) => {
          const underLapelShadow = Math.abs(x) > 0.032 ? 0.16 : 0;
          const underChinShadow = y > 0.62 ? 0.16 : 0;
          return clamp(0.96 + 0.07 * nz - underLapelShadow - underChinShadow, 0.60, 1.08);
        },
        { map: shirtTex }
      )
    );
  }

  // Collar band
  if (!isBlouse) {
    const collarRings = [];
    const cRad = 14;
    for (let h = 0; h <= 2; h += 1) {
      const t = h / 2;
      const y = 0.665 + t * 0.062;
      const rx = THREE.MathUtils.lerp(0.082, 0.072, t);
      const rz = THREE.MathUtils.lerp(0.084, 0.074, t);
      const ring = [];
      for (let i = 0; i < cRad; i += 1) {
        const theta = (i / cRad) * Math.PI * 2;
        ring.push([Math.sin(theta) * rx, y, 0.006 + Math.cos(theta) * rz]);
      }
      collarRings.push(ring);
    }
    group.add(
      buildShadedMesh(
        createLoftedGeometry(collarRings, true, true),
        shirtColor,
        (x, y) => (y < 0.685 ? 0.74 : 0.98),
        { map: shirtTex }
      )
    );

    if (!options.teeOnly) {
      for (const s of [-1, 1]) {
        const pts = [
          s * 0.015, 0.696, 0.087,
          s * 0.066, 0.691, 0.077,
          s * 0.050, 0.624, 0.107,
          s * 0.016, 0.648, 0.103,
          s * 0.015, 0.696, 0.073,
          s * 0.066, 0.691, 0.063,
          s * 0.050, 0.624, 0.091,
          s * 0.016, 0.648, 0.089
        ];
        const uvs = [0, 1, 1, 1, 0.8, 0, 0.2, 0.2, 0, 1, 1, 1, 0.8, 0, 0.2, 0.2];
        const idx = s > 0
          ? [0, 3, 2, 0, 2, 1, 4, 6, 7, 4, 5, 6, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7]
          : [0, 2, 3, 0, 1, 2, 4, 7, 6, 4, 6, 5, 0, 5, 1, 0, 4, 5, 1, 6, 2, 1, 5, 6, 2, 7, 3, 2, 6, 7, 3, 4, 0, 3, 7, 4];
        const tipGeo = new THREE.BufferGeometry();
        tipGeo.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
        tipGeo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
        tipGeo.setIndex(idx);
        tipGeo.computeVertexNormals();
        group.add(
          buildShadedMesh(
            tipGeo,
            shirtColor,
            (x, y, z, nx, ny, nz) => (nz < 0 ? 0.66 : clamp(0.96 - (0.69 - y) * 1.4, 0.74, 1.06)),
            { map: shirtTex }
          )
        );
      }
    }
  } else {
    // Sleek V-neck blouse trim + skin collarbone triangle (Meloni / Schlein)
    const vTrim = createFacetedRibbon(
      [[-0.068, 0.66, 0.082], [0, 0.56, 0.125], [0.068, 0.66, 0.082]],
      [0.011, 0.012, 0.011],
      [0.008, 0.009, 0.008],
      shirtColor,
      0.06,
      shirtTex
    );
    group.add(vTrim);
  }

  return group;
}

function createKnottedTie(tieColor, tieTex) {
  const group = new THREE.Group();

  const knotRings = [
    [[-0.016, 0.620, 0.108], [0, 0.620, 0.126], [0.016, 0.620, 0.108], [0, 0.620, 0.095]],
    [[-0.028, 0.668, 0.096], [0, 0.668, 0.118], [0.028, 0.668, 0.096], [0, 0.668, 0.082]]
  ];
  group.add(
    buildShadedMesh(
      createLoftedGeometry(knotRings, true, true),
      tieColor,
      (x, y, z, nx, ny, nz) => clamp(0.90 + 0.12 * ny + 0.08 * nz - (y < 0.635 ? 0.16 : 0), 0.58, 1.10),
      { map: tieTex, roughness: 0.42 }
    )
  );

  const bladeSpecs = [
    { y: 0.275, w: 0.004, zF: 0.140, zB: 0.130 },
    { y: 0.335, w: 0.036, zF: 0.148, zB: 0.134 },
    { y: 0.450, w: 0.030, zF: 0.150, zB: 0.134 },
    { y: 0.555, w: 0.023, zF: 0.139, zB: 0.122 },
    { y: 0.625, w: 0.017, zF: 0.124, zB: 0.108 }
  ];
  const bladeRings = bladeSpecs.map((s) => [
    [-s.w, s.y, (s.zF + s.zB) * 0.5],
    [0, s.y, s.zF],
    [s.w, s.y, (s.zF + s.zB) * 0.5],
    [0, s.y, s.zB]
  ]);
  group.add(
    buildShadedMesh(
      createLoftedGeometry(bladeRings, true, true),
      tieColor,
      (x, y, z, nx, ny, nz) => {
        const underKnot = y > 0.59 ? (y - 0.59) * 5.0 : 0;
        const tipShadow = y < 0.33 ? 0.12 : 0;
        return clamp(0.96 + 0.10 * nz - underKnot - tipShadow, 0.58, 1.10);
      },
      { map: tieTex, roughness: 0.42 }
    )
  );
  return group;
}

function createGoldPendantNecklace(pendantColor = "#f2ca52") {
  const group = new THREE.Group();
  group.add(
    createTaperedStrand(
      [[-0.060, 0.680, 0.072], [-0.030, 0.620, 0.108], [0, 0.592, 0.122], [0.030, 0.620, 0.108], [0.060, 0.680, 0.072]],
      [0.004, 0.004, 0.005, 0.004, 0.004],
      [0.004, 0.004, 0.005, 0.004, 0.004],
      5,
      pendantColor,
      0.10,
      null,
      { roughness: 0.25, metalness: 0.68 }
    )
  );
  const charm = buildShadedMesh(
    new THREE.OctahedronGeometry(0.018, 0),
    pendantColor,
    (x, y) => clamp(0.95 + y * 10, 0.72, 1.2),
    { roughness: 0.22, metalness: 0.75 }
  );
  charm.scale.set(0.85, 1.15, 0.45);
  charm.position.set(0, 0.576, 0.126);
  group.add(charm);
  return group;
}

function createFelpaDrawstrings() {
  const group = new THREE.Group();
  for (const s of [-1, 1]) {
    group.add(
      createTaperedStrand(
        [[s * 0.028, 0.655, 0.104], [s * 0.032, 0.560, 0.132], [s * 0.030, 0.465, 0.144]],
        [0.005, 0.005, 0.006],
        [0.005, 0.005, 0.006],
        5,
        "#ede8dc",
        0.04
      )
    );
  }
  return group;
}

function createTrapezius(suitColor, widthScale, suitTex) {
  const rings = [];
  const radial = 14;
  const levels = [
    { y: 0.58, rx: 0.235 * widthScale, rz: 0.095 },
    { y: 0.65, rx: 0.175 * widthScale, rz: 0.084 },
    { y: 0.72, rx: 0.072, rz: 0.072 }
  ];
  for (const lvl of levels) {
    const ring = [];
    for (let i = 0; i < radial; i += 1) {
      const theta = (i / radial) * Math.PI * 2;
      ring.push([Math.sin(theta) * lvl.rx, lvl.y, Math.cos(theta) * lvl.rz]);
    }
    rings.push(ring);
  }
  return buildShadedMesh(
    createLoftedGeometry(rings, true, true),
    suitColor,
    (x, y, z, nx, ny) => clamp(0.90 + 0.14 * ny + (y - 0.62) * 0.5, 0.64, 1.08),
    { map: suitTex }
  );
}

function createSculptedKnee(trouserColor, tex) {
  const geo = new THREE.SphereGeometry(0.068, 10, 8);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    let z = pos.getZ(i);
    if (z > 0) z *= 1.15;
    pos.setX(i, x * 0.92);
    pos.setY(i, y * 1.12);
    pos.setZ(i, z);
  }
  geo.computeVertexNormals();
  return buildShadedMesh(
    geo,
    trouserColor,
    (x, y, z, nx, ny, nz) => {
      const backCrease = nz < -0.2 ? 0.22 : 0;
      return clamp(0.92 + 0.10 * ny + 0.06 * nz - backCrease, 0.58, 1.08);
    },
    { map: tex }
  );
}

function createSculptedShoe(side, shoeTex, style) {
  const group = new THREE.Group();
  const isSneaker = style.shoeStyle === "sneaker";
  const isBoot = style.shoeStyle === "boot";

  const slices = [
    { z: -0.095, w: isBoot ? 0.052 : 0.048, yBot: -0.078, yTop: isBoot ? 0.036 : 0.025 },
    { z: -0.055, w: isBoot ? 0.058 : 0.054, yBot: -0.078, yTop: isBoot ? 0.036 : 0.028 },
    { z: 0.005, w: 0.054, yBot: -0.074, yTop: 0.015 },
    { z: 0.065, w: isSneaker ? 0.060 : 0.057, yBot: -0.118, yTop: isSneaker ? -0.008 : -0.015 },
    { z: 0.125, w: isSneaker ? 0.050 : 0.044, yBot: -0.115, yTop: -0.036 },
    { z: 0.162, w: isSneaker ? 0.032 : 0.024, yBot: -0.102, yTop: -0.055 }
  ];

  const radial = 8;
  const rings = slices.map((s) => {
    const yMid = (s.yBot + s.yTop) * 0.5;
    const hHalf = (s.yTop - s.yBot) * 0.5;
    const ring = [];
    for (let i = 0; i < radial; i += 1) {
      const a = (i / radial) * Math.PI * 2;
      const sx = Math.sin(a);
      const cy = Math.cos(a);
      const y = cy < 0 ? s.yBot : yMid + Math.pow(cy, 0.8) * hHalf;
      const x = Math.sign(sx) * Math.pow(Math.abs(sx), 0.78) * s.w;
      ring.push([x, y, s.z]);
    }
    return ring;
  });

  const positions = [];
  const uvs = [];
  const indices = [];
  for (let r = 0; r < rings.length; r += 1) {
    const v = r / (rings.length - 1);
    for (let i = 0; i < radial; i += 1) {
      const [x, y, z] = rings[r][i];
      positions.push(x, y, z);
      uvs.push(i / radial, v);
    }
  }
  for (let r = 0; r < rings.length - 1; r += 1) {
    const row0 = r * radial;
    const row1 = (r + 1) * radial;
    for (let i = 0; i < radial; i += 1) {
      const next = (i + 1) % radial;
      indices.push(row0 + i, row1 + i, row1 + next);
      indices.push(row0 + i, row1 + next, row0 + next);
    }
  }
  const backCenter = positions.length / 3;
  positions.push(0, -0.026, -0.095);
  uvs.push(0.5, 0);
  for (let i = 0; i < radial; i += 1) {
    indices.push(backCenter, i, (i + 1) % radial);
  }
  const frontStart = (rings.length - 1) * radial;
  const frontCenter = positions.length / 3;
  positions.push(0, -0.075, 0.162);
  uvs.push(0.5, 1);
  for (let i = 0; i < radial; i += 1) {
    indices.push(frontCenter, frontStart + ((i + 1) % radial), frontStart + i);
  }

  const upperGeo = new THREE.BufferGeometry();
  upperGeo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  upperGeo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  upperGeo.setIndex(indices);
  upperGeo.computeVertexNormals();
  group.add(
    buildShadedMesh(
      upperGeo,
      style.shoeColor || "#1f1d25",
      (x, y, z, nx, ny) => {
        if (y < -0.088) return isSneaker ? 0.88 : 0.56;
        const vampHighlight = ny > 0.35 && z > 0.02 ? 0.22 : 0;
        return clamp(0.88 + 0.14 * ny + vampHighlight, 0.54, 1.15);
      },
      { roughness: isSneaker ? 0.62 : 0.32, metalness: isSneaker ? 0.04 : 0.18, map: shoeTex }
    )
  );

  const sockCollar = createSculptedLimb(0.044, 0.043, 0.042, 0.065, 8, 2, "#1c1b24", {
    side,
    material: { roughness: 0.86, map: shoeTex }
  });
  sockCollar.position.set(0, 0.016, -0.014);
  group.add(sockCollar);

  const heelRings = [
    [[-0.044, -0.120, -0.022], [0.044, -0.120, -0.022], [0.042, -0.120, -0.094], [-0.042, -0.120, -0.094]],
    [[-0.048, -0.070, -0.020], [0.048, -0.070, -0.020], [0.046, -0.070, -0.096], [-0.046, -0.070, -0.096]]
  ];
  group.add(
    buildShadedMesh(
      createLoftedGeometry(heelRings, true, true),
      isSneaker ? "#f0ece4" : "#141218",
      (x, y, z, nx, ny) => (ny < -0.2 ? 0.56 : 0.82),
      { roughness: 0.52, map: shoeTex }
    )
  );

  group.rotation.y = side > 0 ? 0.28 : -0.14;
  return group;
}

function createSculptedFist(side, skinColor, cuffColor, skinTex, cuffTex, options = {}) {
  const isTajani = typeof options === "boolean" ? options : Boolean(options.isTajani);
  const hasWatch = typeof options === "object" && Boolean(options.watch);
  const modelPack = typeof options === "object" ? options.modelPack : null;
  const textures = typeof options === "object" ? options.textures : null;
  const group = new THREE.Group();
  const s = side;

  const cuff = createSculptedLimb(0.044, 0.043, 0.041, 0.055, 10, 2, cuffColor, {
    side: s,
    material: { roughness: 0.65, map: cuffTex }
  });
  cuff.position.set(0, 0.022, 0);
  group.add(cuff);

  if (hasWatch && s < 0) {
    const bandGeo = new THREE.CylinderGeometry(0.043, 0.042, 0.020, 8);
    const band = buildShadedMesh(
      bandGeo,
      "#d4ae52",
      (x, y, z, nx, ny, nz) => clamp(0.90 + 0.16 * nz + 0.10 * ny, 0.64, 1.18),
      { roughness: 0.26, metalness: 0.64 }
    );
    band.position.set(0, 0.024, 0);
    group.add(band);
  }

  if (isTajani) {
    const star = new THREE.Shape();
    for (let i = 0; i < 10; i += 1) {
      const angle = Math.PI / 2 + (i * Math.PI) / 5;
      const radius = i % 2 ? 0.011 : 0.026;
      if (i === 0) star.moveTo(Math.cos(angle) * radius, Math.sin(angle) * radius);
      else star.lineTo(Math.cos(angle) * radius, Math.sin(angle) * radius);
    }
    star.closePath();
    const starGeo = new THREE.ShapeGeometry(star);
    const starMesh = buildShadedMesh(
      starGeo,
      "#ffe064",
      () => 1.0,
      { emissive: "#c99214", emissiveIntensity: 0.65, side: THREE.DoubleSide }
    );
    starMesh.position.set(0, 0.022, 0.045);
    group.add(starMesh);
  }

  const fistGroup = new THREE.Group();
  fistGroup.name = s < 0 ? "leftFistPose" : "rightFistPose";
  const openGroup = new THREE.Group();
  openGroup.name = s < 0 ? "leftOpenPose" : "rightOpenPose";
  openGroup.visible = false;

  const serializedFist = s < 0 ? modelPack?.leftFistParts : modelPack?.rightFistParts;
  const serializedOpen = s < 0 ? modelPack?.leftOpenParts : modelPack?.rightOpenParts;

  if (serializedFist?.length && serializedOpen?.length) {
    for (const mesh of buildSerializedPartMeshes(serializedFist, textures, skinColor, "skin-pores")) {
      fistGroup.add(mesh);
    }
    for (const mesh of buildSerializedPartMeshes(serializedOpen, textures, skinColor, "skin-pores")) {
      openGroup.add(mesh);
    }
  } else {
    const fistRings = [
      [
        [-0.026 * s, -0.100, 0.020],
        [0.002 * s, -0.104, 0.030],
        [0.028 * s, -0.100, 0.022],
        [0.030 * s, -0.097, -0.020],
        [0.002 * s, -0.096, -0.026],
        [-0.024 * s, -0.097, -0.020]
      ],
      [
        [-0.036 * s, -0.058, 0.038],
        [0.004 * s, -0.064, 0.048],
        [0.042 * s, -0.068, 0.036],
        [0.040 * s, -0.062, -0.028],
        [0.002 * s, -0.056, -0.034],
        [-0.034 * s, -0.048, -0.026]
      ],
      [
        [-0.035 * s, -0.025, 0.032],
        [0.004 * s, -0.028, 0.040],
        [0.040 * s, -0.030, 0.030],
        [0.038 * s, -0.028, -0.026],
        [0.002 * s, -0.024, -0.031],
        [-0.033 * s, -0.020, -0.024]
      ],
      [
        [-0.031 * s, 0.004, 0.024],
        [0.0, 0.004, 0.030],
        [0.031 * s, 0.004, 0.024],
        [0.031 * s, 0.004, -0.022],
        [0.0, 0.004, -0.026],
        [-0.031 * s, 0.004, -0.022]
      ]
    ];
    const orientedFistRings = s < 0
      ? fistRings.map((ring) => [ring[2], ring[1], ring[0], ring[5], ring[4], ring[3]])
      : fistRings;
    fistGroup.add(
      buildShadedMesh(
        createLoftedGeometry(orientedFistRings, true, true),
        skinColor,
        (x, y, z, nx, ny, nz) => {
          const innerPalm = x * s < 0 && z < 0.01 ? 0.22 : 0;
          const knuckleLight = y > -0.075 && y < -0.03 && nz > 0.2 ? 0.14 : 0;
          const fingerFold = y < -0.08 ? 0.12 : 0;
          return clamp(0.88 + 0.14 * ny + knuckleLight - innerPalm - fingerFold, 0.56, 1.12);
        },
        { map: skinTex, materialKind: "skin-pores" }
      )
    );

    const thumbGeo = new THREE.CylinderGeometry(0.014, 0.019, 0.066, 6, 2);
    const tPos = thumbGeo.attributes.position;
    for (let i = 0; i < tPos.count; i += 1) {
      if (tPos.getY(i) > 0) {
        tPos.setX(i, tPos.getX(i) * 0.78);
        tPos.setZ(i, tPos.getZ(i) * 0.85);
      }
    }
    thumbGeo.computeVertexNormals();
    const thumb = buildShadedMesh(
      thumbGeo,
      skinColor,
      (x, y, z, nx, ny) => clamp(0.88 + 0.15 * ny, 0.60, 1.10),
      { map: skinTex, materialKind: "skin-pores" }
    );
    thumb.position.set(-s * 0.033, -0.052, 0.032);
    thumb.rotation.set(0.38, 0, s * 0.68);
    fistGroup.add(thumb);

    // Procedural fallback expressive open hand for parries, specials, and victory poses
    const palmGeo = new THREE.BoxGeometry(0.070, 0.072, 0.026);
    const palmMesh = buildShadedMesh(
      palmGeo,
      skinColor,
      (x, y, z, nx, ny, nz) => clamp(0.88 + 0.12 * ny + 0.08 * nz, 0.60, 1.10),
      { map: skinTex, materialKind: "skin-pores" }
    );
    palmMesh.position.set(0, -0.035, 0.004);
    openGroup.add(palmMesh);
    for (let fi = 0; fi < 4; fi += 1) {
      const fLen = fi === 1 || fi === 2 ? 0.062 : 0.050;
      const fGeo = new THREE.CylinderGeometry(0.0068, 0.0085, fLen, 5, 1);
      const fMesh = buildShadedMesh(
        fGeo,
        skinColor,
        (x, y, z, nx, ny, nz) => clamp(0.90 + 0.14 * nz, 0.62, 1.12),
        { map: skinTex, materialKind: "skin-pores" }
      );
      fMesh.position.set(s * (-0.024 + fi * 0.016), -0.068 - fLen * 0.45, 0.006);
      fMesh.rotation.set(0.18, 0, s * (-0.12 + fi * 0.08));
      openGroup.add(fMesh);
    }
    const oThumb = buildShadedMesh(
      new THREE.CylinderGeometry(0.009, 0.011, 0.050, 5, 1),
      skinColor,
      (x, y, z, nx, ny) => clamp(0.90 + 0.14 * ny, 0.62, 1.12),
      { map: skinTex, materialKind: "skin-pores" }
    );
    oThumb.position.set(-s * 0.042, -0.050, 0.016);
    oThumb.rotation.set(0.24, 0, -s * 0.72);
    openGroup.add(oThumb);
  }

  group.add(fistGroup);
  group.add(openGroup);
  group.userData.fistGroup = fistGroup;
  group.userData.openGroup = openGroup;

  return group;
}

/**
 * Create dynamic split coat/blazer hem panels so kicks and runs flare the jacket tail
 * instead of legs clipping through a rigid torso shell.
 */
function createCoatHemFlaps(suitColor, style, suitTex, materialKind) {
  const arch = style.archetype;
  if (arch === "felpa" || arch === "rolledShirt") return [];

  const flaps = [];
  const isLong = arch === "armocromiaCoat";
  const isFlared = arch === "powerBlazer";
  const wScale = style.widthScale;
  const dropLen = isLong ? 0.30 : isFlared ? 0.18 : 0.16;

  for (const side of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.name = side < 0 ? "leftCoatFlap" : "rightCoatFlap";
    pivot.position.set(side * 0.112 * wScale, 0.045, 0.008);

    const panel = createFacetedRibbon(
      [
        [0, 0, 0],
        [side * 0.022, -dropLen * 0.50, 0.010],
        [side * (isLong ? 0.046 : 0.032), -dropLen, 0.016]
      ],
      [0.064 * wScale, 0.072 * wScale, (isLong ? 0.082 : 0.070) * wScale],
      [0.012, 0.011, 0.008],
      suitColor,
      -0.06,
      suitTex,
      { materialKind, roughness: arch === "corduroyJacket" ? 0.84 : 0.72 }
    );
    panel.rotation.y = side * 0.45;
    pivot.add(panel);
    flaps.push({ joint: pivot, side, kind: "coat" });
  }
  return flaps;
}

// ---------------------------------------------------------------------------
// REBUILT FACETED PS1 HAIR SILHOUETTES, GLASSES, BEARD & FRONT-UV HEAD
// ---------------------------------------------------------------------------

function createSculptedHairCap(hairColor, definition, hairTex) {
  const radial = 16;
  const rings = [];
  const id = definition.id;
  const isTajani = id === "tajani";
  const isSalvini = id === "salvini";
  const isSchlein = id === "schlein";
  const isMeloni = id === "meloni";
  const isConte = id === "conte";
  const isCalenda = id === "calenda";

  const scaleX = isCalenda || isSalvini ? 1.07 : isMeloni ? 0.98 : 1.02;
  const levels = [
    { y: 0.012, rx: 0.112 * scaleX, rz: 0.124, zOff: -0.022, backDrop: 0.072 },
    { y: 0.095, rx: 0.120 * scaleX, rz: 0.130, zOff: -0.014, backDrop: 0.034 },
    { y: 0.168, rx: 0.120 * scaleX, rz: 0.130, zOff: -0.006, backDrop: 0.006 },
    { y: 0.222, rx: 0.095 * scaleX, rz: 0.106, zOff: -0.004, backDrop: 0 },
    { y: 0.256, rx: 0.044 * scaleX, rz: 0.050, zOff: -0.004, backDrop: 0 }
  ];

  const crownLift = isConte ? 0.028 : isSchlein ? 0.024 : isCalenda ? 0.018 : isMeloni ? 0.012 : 0.008;

  for (let l = 0; l < levels.length; l += 1) {
    const lvl = levels[l];
    const ring = [];
    for (let i = 0; i < radial; i += 1) {
      const theta = (i / radial) * Math.PI * 2;
      const sx = Math.sin(theta);
      const cz = Math.cos(theta);
      let y = lvl.y + (l >= 2 ? crownLift * (l / 4) : 0);

      // Expose front forehead cleanly above eyes while letting back wrap down to nape
      if (cz > 0.22 && l === 0) y += (isTajani ? 0.122 : isSalvini ? 0.112 : 0.100) * cz;
      if (cz > 0.28 && l === 1) y += (isTajani ? 0.056 : isSalvini ? 0.044 : 0.036) * cz;
      if (cz < -0.2) y -= lvl.backDrop * (-cz);

      let rx = lvl.rx;
      let rz = lvl.rz;
      if (isSchlein && l >= 1 && l <= 3) {
        const wave = Math.sin(theta * 5) * 0.013;
        rx += wave + 0.010;
        rz += wave + 0.008;
      }
      if (isConte && l >= 2 && cz > 0) {
        y += 0.022 * cz;
        rz += 0.008 * cz;
      }
      ring.push([sx * rx, y, lvl.zOff + cz * rz]);
    }
    rings.push(ring);
  }

  return buildShadedMesh(
    createLoftedGeometry(rings, true, true),
    hairColor,
    (x, y, z, nx, ny) => {
      const napeDark = z < -0.05 && y < 0.08 ? 0.22 : 0;
      const templeDark = Math.abs(x) > 0.08 && y < 0.10 ? 0.10 : 0;
      return clamp(0.92 + 0.18 * ny - napeDark - templeDark, 0.54, 1.14);
    },
    { roughness: 0.62, map: hairTex }
  );
}

/**
 * Architectural PS1 Tekken-3 hair volumes — faceted hair sheets & crisp sculpted locks
 * giving every single politician an instantly readable silhouette!
 */
function createSculptedHair(definition, hairTex) {
  const group = new THREE.Group();
  const hairColor = definition.hair;
  group.add(createSculptedHairCap(hairColor, definition, hairTex));

  switch (definition.id) {
    case "meloni": {
      // Iconic sleek golden-blonde side-parted angled bob (faceted cheek curtains + sweeping fringe)
      for (const s of [-1, 1]) {
        // Primary cheek-framing beveled bob wing curving slightly inward at jaw
        group.add(
          createFacetedRibbon(
            [
              [s * 0.072, 0.232, 0.022],
              [s * 0.128, 0.140, 0.036],
              [s * 0.132, 0.025, 0.026],
              [s * 0.108, -0.075, 0.014],
              [s * 0.084, -0.118, 0.008]
            ],
            [0.034, 0.046, 0.044, 0.034, 0.016],
            [0.056, 0.074, 0.068, 0.048, 0.022],
            hairColor,
            0.04,
            hairTex
          )
        );
        // Rear angled bob layer
        group.add(
          createFacetedRibbon(
            [
              [s * 0.070, 0.195, -0.065],
              [s * 0.106, 0.085, -0.102],
              [s * 0.094, -0.075, -0.106]
            ],
            [0.048, 0.056, 0.034],
            [0.034, 0.040, 0.022],
            hairColor,
            -0.05,
            hairTex
          )
        );
      }
      // Full layered back bob curtain
      group.add(
        createFacetedRibbon(
          [[0, 0.185, -0.102], [0, 0.068, -0.124], [0, -0.072, -0.112]],
          [0.076, 0.086, 0.058],
          [0.024, 0.030, 0.018],
          hairColor,
          -0.06,
          hairTex
        )
      );
      // Crisp diagonal blonde side-swept fringe across forehead
      group.add(
        createFacetedRibbon(
          [[-0.056, 0.242, 0.090], [0.028, 0.214, 0.124], [0.104, 0.160, 0.106], [0.120, 0.078, 0.076]],
          [0.034, 0.038, 0.030, 0.014],
          [0.018, 0.022, 0.016, 0.010],
          hairColor,
          0.08,
          hairTex
        )
      );
      break;
    }
    case "schlein": {
      // Unmistakable voluminous dark espresso wavy/curly mane framing face & shoulders
      for (const s of [-1, 1]) {
        // Outer cascading wavy volume curtain
        group.add(
          createFacetedRibbon(
            [
              [s * 0.066, 0.252, 0.052],
              [s * 0.136, 0.185, 0.042],
              [s * 0.148, 0.092, 0.005],
              [s * 0.138, -0.015, -0.022],
              [s * 0.118, -0.115, -0.038]
            ],
            [0.042, 0.056, 0.058, 0.050, 0.026],
            [0.048, 0.058, 0.058, 0.048, 0.024],
            hairColor,
            0.03,
            hairTex
          )
        );
        // Inner cheek-framing wavy curl lock
        group.add(
          createFacetedRibbon(
            [
              [s * 0.040, 0.260, 0.092],
              [s * 0.092, 0.228, 0.112],
              [s * 0.122, 0.155, 0.092],
              [s * 0.124, 0.055, 0.062],
              [s * 0.108, -0.035, 0.038]
            ],
            [0.028, 0.034, 0.030, 0.024, 0.014],
            [0.024, 0.028, 0.024, 0.020, 0.012],
            hairColor,
            0.05,
            hairTex
          )
        );
        // Rear full wavy mane curtain
        group.add(
          createFacetedRibbon(
            [
              [s * 0.064, 0.190, -0.078],
              [s * 0.106, 0.072, -0.120],
              [s * 0.096, -0.088, -0.115]
            ],
            [0.054, 0.064, 0.038],
            [0.038, 0.046, 0.026],
            hairColor,
            -0.05,
            hairTex
          )
        );
      }
      // Center back curly mane fill
      group.add(
        createFacetedRibbon(
          [[0, 0.185, -0.106], [0, 0.055, -0.132], [0, -0.095, -0.120]],
          [0.078, 0.090, 0.060],
          [0.032, 0.040, 0.024],
          hairColor,
          -0.06,
          hairTex
        )
      );
      break;
    }
    case "conte": {
      // Immaculate slicked-back sculpted jet-black pompadour with crisp ridges & silver temples
      for (const offsetX of [-0.048, 0, 0.048]) {
        group.add(
          createFacetedRibbon(
            [
              [offsetX * 0.78, 0.214, 0.108],
              [offsetX, 0.274, 0.030],
              [offsetX * 1.08, 0.238, -0.078],
              [offsetX, 0.112, -0.132]
            ],
            [0.032, 0.040, 0.034, 0.018],
            [0.024, 0.032, 0.026, 0.014],
            hairColor,
            0.05,
            hairTex
          )
        );
      }
      // Sleek silver-streaked swept side wings
      for (const s of [-1, 1]) {
        group.add(
          createFacetedRibbon(
            [[s * 0.098, 0.182, 0.056], [s * 0.118, 0.160, -0.024], [s * 0.102, 0.112, -0.104]],
            [0.020, 0.024, 0.016],
            [0.020, 0.024, 0.016],
            "#7a828f",
            0.06,
            hairTex
          )
        );
      }
      break;
    }
    case "renzi": {
      // Crisp swept-up energetic executive quiff
      group.add(
        createFacetedRibbon(
          [[-0.074, 0.224, 0.088], [-0.004, 0.270, 0.118], [0.078, 0.248, 0.090]],
          [0.028, 0.042, 0.022],
          [0.026, 0.036, 0.018],
          hairColor,
          0.07,
          hairTex
        )
      );
      group.add(
        createFacetedRibbon(
          [[-0.038, 0.242, 0.058], [0.015, 0.264, 0.015], [0.054, 0.234, -0.074]],
          [0.028, 0.034, 0.022],
          [0.022, 0.028, 0.018],
          hairColor,
          0.03,
          hairTex
        )
      );
      break;
    }
    case "tajani": {
      // Distinguished bright silver-white side-parted statesman sweep with higher forehead
      group.add(
        createFacetedRibbon(
          [[0.076, 0.228, 0.076], [0.002, 0.256, 0.096], [-0.084, 0.224, 0.068]],
          [0.024, 0.034, 0.020],
          [0.020, 0.026, 0.016],
          hairColor,
          0.08,
          hairTex
        )
      );
      for (const s of [-1, 1]) {
        group.add(
          createFacetedRibbon(
            [[s * 0.108, 0.168, 0.025], [s * 0.114, 0.135, -0.048], [s * 0.098, 0.088, -0.105]],
            [0.018, 0.022, 0.016],
            [0.018, 0.020, 0.014],
            hairColor,
            0.04,
            hairTex
          )
        );
      }
      break;
    }
    case "calenda": {
      // Thick, broad salt-and-pepper swept crown + fuller temples
      group.add(
        createFacetedRibbon(
          [[-0.084, 0.226, 0.088], [0.008, 0.268, 0.108], [0.092, 0.226, 0.082]],
          [0.030, 0.042, 0.026],
          [0.026, 0.034, 0.022],
          hairColor,
          0.04,
          hairTex
        )
      );
      for (const s of [-1, 1]) {
        group.add(
          createFacetedRibbon(
            [[s * 0.112, 0.155, 0.034], [s * 0.114, 0.095, 0.024], [s * 0.102, 0.045, 0.024]],
            [0.018, 0.018, 0.014],
            [0.018, 0.018, 0.014],
            hairColor,
            -0.02,
            hairTex
          )
        );
      }
      break;
    }
    case "bonelli": {
      // Tousled wavy salt-and-pepper eco-activist tufts
      for (const [x0, x1, y1, z0, z1] of [
        [-0.072, -0.012, 0.262, 0.088, 0.100],
        [-0.012, 0.062, 0.268, 0.100, 0.080],
        [0.024, 0.092, 0.244, 0.070, 0.018]
      ]) {
        group.add(
          createFacetedRibbon(
            [[x0, 0.222, z0], [(x0 + x1) * 0.5, y1, (z0 + z1) * 0.5 + 0.014], [x1, 0.218, z1]],
            [0.024, 0.034, 0.020],
            [0.020, 0.028, 0.016],
            hairColor,
            0.04,
            hairTex
          )
        );
      }
      break;
    }
    default: {
      // Salvini: crisp cropped executive-casual top + bold sideburns connecting to beard
      group.add(
        createFacetedRibbon(
          [[-0.074, 0.224, 0.082], [0.004, 0.252, 0.098], [0.082, 0.218, 0.076]],
          [0.022, 0.032, 0.018],
          [0.020, 0.026, 0.016],
          hairColor,
          0.03,
          hairTex
        )
      );
      for (const s of [-1, 1]) {
        group.add(
          createFacetedRibbon(
            [[s * 0.110, 0.150, 0.036], [s * 0.112, 0.086, 0.032], [s * 0.104, 0.032, 0.034]],
            [0.016, 0.018, 0.016],
            [0.018, 0.020, 0.018],
            hairColor,
            -0.03,
            hairTex
          )
        );
      }
    }
  }

  return group;
}

function createTailoredGlasses(definition) {
  const group = new THREE.Group();
  const isSalvini = definition.id === "salvini";
  const isBonelli = definition.id === "bonelli";
  const frameColor = isSalvini ? "#666e7a" : isBonelli ? "#2d221c" : "#1e1f28";
  const tube = isSalvini ? 0.0034 : isBonelli ? 0.0052 : 0.0048;
  const rx = isBonelli ? 0.028 : 0.030;
  const ry = isSalvini ? 0.019 : isBonelli ? 0.025 : 0.022;
  const lensY = 0.092;
  const lensZ = 0.130;

  for (const s of [-1, 1]) {
    const cx = s * 0.044;
    const rimPts = [
      [cx - rx * 0.85, lensY + ry, lensZ],
      [cx + rx * 0.85, lensY + ry, lensZ],
      [cx + rx, lensY + ry * 0.45, lensZ - 0.003],
      [cx + rx, lensY - ry * 0.55, lensZ - 0.003],
      [cx + rx * 0.72, lensY - ry, lensZ],
      [cx - rx * 0.72, lensY - ry, lensZ],
      [cx - rx, lensY - ry * 0.55, lensZ - 0.003],
      [cx - rx, lensY + ry * 0.45, lensZ - 0.003],
      [cx - rx * 0.85, lensY + ry, lensZ]
    ];
    const rArr = rimPts.map(() => tube);
    group.add(
      createTaperedStrand(rimPts, rArr, rArr, 5, frameColor, 0.08, null, {
        roughness: isSalvini ? 0.25 : 0.42,
        metalness: isSalvini ? 0.65 : 0.20
      })
    );

    const lensGeo = new THREE.PlaneGeometry(rx * 1.82, ry * 1.78, 1, 1);
    const lens = buildShadedMesh(
      lensGeo,
      "#d2ecff",
      (vx, vy) => clamp(0.90 + (vy + vx * 0.4) * 5.0, 0.68, 1.18),
      {
        roughness: 0.08,
        metalness: 0.35,
        transparent: true,
        opacity: 0.16,
        side: THREE.DoubleSide,
        castShadow: false,
        receiveShadow: false
      }
    );
    lens.position.set(cx, lensY, lensZ - 0.002);
    group.add(lens);

    group.add(
      createTaperedStrand(
        [
          [cx + s * rx, lensY + ry * 0.42, lensZ - 0.004],
          [s * 0.114, lensY + 0.006, 0.056],
          [s * 0.116, 0.086, -0.005],
          [s * 0.110, 0.064, -0.028]
        ],
        [tube * 1.05, tube, tube * 0.95, tube * 0.85],
        [tube * 1.05, tube, tube * 0.95, tube * 0.85],
        5,
        frameColor,
        0.04
      )
    );
  }

  group.add(
    createTaperedStrand(
      [[-0.015, lensY + 0.006, lensZ + 0.003], [0, lensY + 0.010, lensZ + 0.006], [0.015, lensY + 0.006, lensZ + 0.003]],
      [tube, tube * 1.1, tube],
      [tube, tube * 1.1, tube],
      5,
      frameColor,
      0.06
    )
  );
  return group;
}

function createSculptedBeard(hairColor, hairTex) {
  // Chiseled low-poly 3D jaw/chin beard shell hugging Salvini's lower jaw without covering his mouth
  const rings = [];
  const levels = [
    { y: -0.082, rx: 0.056, rz: 0.068, zOff: 0.036 },
    { y: -0.046, rx: 0.090, rz: 0.094, zOff: 0.030 },
    { y: -0.008, rx: 0.108, rz: 0.104, zOff: 0.022 },
    { y: 0.026, rx: 0.112, rz: 0.100, zOff: 0.012 }
  ];
  const radial = 10;
  for (let l = 0; l < levels.length; l += 1) {
    const lvl = levels[l];
    const ring = [];
    for (let i = 0; i < radial; i += 1) {
      const t = i / (radial - 1);
      const a = -Math.PI * 0.62 + t * Math.PI * 1.24;
      const sx = Math.sin(a);
      const cz = Math.cos(a);
      // Clean cutout below lower lip so mouth & dynamic expressions stay clearly visible!
      const mouthNotch = l >= 2 && Math.abs(sx) < 0.42 ? -0.026 * (1 - Math.abs(sx) / 0.42) : 0;
      ring.push([sx * lvl.rx, lvl.y + mouthNotch, lvl.zOff + cz * lvl.rz]);
    }
    rings.push(ring);
  }
  return buildShadedMesh(
    createLoftedGeometry(rings, true, false),
    hairColor,
    (x, y, z, nx, ny, nz) => {
      const under = y < -0.05 ? 0.24 : 0;
      const pepperHi = nz > 0.45 && y > -0.03 ? 0.12 : 0;
      return clamp(0.86 + 0.14 * ny + pepperHi - under, 0.52, 1.08);
    },
    { roughness: 0.84, map: hairTex, side: THREE.DoubleSide }
  );
}

/**
 * Remap spherical UV coordinates on the 16x16 sculpted head so the front hemisphere
 * (|azimuth| <= 67.5 deg, elevation v in [0.125, 0.875]) occupies ~90% of the 128x128 face texture.
 * Breakpoints sit directly on the 16x16 vertex rings (zero intra-triangle warp!).
 */
function remapFrontFaceUv(u0, v0) {
  const s = (u0 - 0.5) * 2; // [-1, 1], 0 at front +Z
  const absS = Math.abs(s);
  let uNew;
  if (absS <= 0.375) {
    uNew = 0.5 + (s / 0.375) * 0.45;
  } else {
    uNew = 0.5 + Math.sign(s) * (0.45 + ((absS - 0.375) / 0.625) * 0.05);
  }

  let vNew;
  if (v0 < 0.125) {
    vNew = (v0 / 0.125) * 0.03;
  } else if (v0 <= 0.875) {
    vNew = 0.03 + ((v0 - 0.125) / 0.75) * 0.94;
  } else {
    vNew = 0.97 + ((v0 - 0.875) / 0.125) * 0.03;
  }
  return [clamp(uNew, 0, 1), clamp(vNew, 0, 1)];
}

/**
 * Create a 16x16 front-UV-projected PS1 sculpted head with crisp facial planes,
 * protruding character-specific nose, sculpted ears, glasses, beard, and iconic faceted hair.
 */
function createSculptedHead(definition, textures, style, { modelPack = null, faceAtlas = null } = {}) {
  const headGroup = new THREE.Group();
  const [sxHead, syHead, szHead] = style.headScale;
  const faceMap = faceAtlas || textures.face;
  let headMesh;

  if (modelPack?.head?.geometry) {
    const heroSkullGeo = modelPack.head.geometry.clone();
    if (!heroSkullGeo.attributes.color) {
      applyGouraudShading(heroSkullGeo, "#ffffff");
    }
    headMesh = new THREE.Mesh(
      heroSkullGeo,
      gouraudMaterial({ map: faceMap, roughness: 0.58, materialKind: "skin-pores" })
    );
    headMesh.castShadow = true;
    headMesh.receiveShadow = true;
  } else {
    // phiStart = -PI/2 puts u0=0.5 dead center at +Z (front of face) and seam at -Z (back)
    const skullGeo = new THREE.SphereGeometry(0.140, 16, 16, -Math.PI / 2, Math.PI * 2, 0, Math.PI);
    const pos = skullGeo.attributes.position;
    const uv = skullGeo.attributes.uv;

    for (let i = 0; i < pos.count; i += 1) {
      let x = pos.getX(i);
      let y = pos.getY(i);
      let z = pos.getZ(i);
      const u0 = uv.getX(i);
      const v0 = uv.getY(i);

      // Character-specific head proportions
      x *= sxHead;
      y *= syHead;
      z *= szHead;

      // Tapered jawline, angular PS1 mandible, and forward chin
      if (v0 < 0.45) {
        const jawT = clamp((0.45 - v0) / 0.45, 0, 1);
        x *= 1 - style.jawTaper * jawT;
        if (z > 0) {
          const chinFocus = Math.exp(-Math.pow((u0 - 0.5) / 0.085, 2)) * Math.exp(-Math.pow((v0 - 0.22) / 0.12, 2));
          z += style.chinPush * chinFocus;
        } else {
          z *= 1 - 0.30 * jawT;
        }
        if (v0 < 0.14) y += (0.14 - v0) * 0.07;
      }

      // Crisp brow shelf (stronger for Calenda, Conte, Salvini)
      const browRidge = Math.exp(-Math.pow((v0 - 0.65) / 0.055, 2)) * Math.exp(-Math.pow((u0 - 0.5) / 0.14, 2));
      z += style.browDepth * browRidge;

      // Recessed eye sockets (u0 = 0.4375 and u0 = 0.5625, v0 = 0.57)
      const socketL = Math.exp(-Math.pow((u0 - 0.4375) / 0.042, 2)) * Math.exp(-Math.pow((v0 - 0.57) / 0.055, 2));
      const socketR = Math.exp(-Math.pow((u0 - 0.5625) / 0.042, 2)) * Math.exp(-Math.pow((v0 - 0.57) / 0.055, 2));
      z -= 0.015 * (socketL + socketR);

      // Sculpted cheekbone facets
      const cheekL = Math.exp(-Math.pow((u0 - 0.38) / 0.062, 2)) * Math.exp(-Math.pow((v0 - 0.46) / 0.062, 2));
      const cheekR = Math.exp(-Math.pow((u0 - 0.62) / 0.062, 2)) * Math.exp(-Math.pow((v0 - 0.46) / 0.062, 2));
      const cheek = cheekL + cheekR;
      x += Math.sign(x) * 0.009 * cheek;
      z += 0.013 * cheek;

      // Sculpted bridge nose & crisp tip directly in head mesh (prominent aquiline profile for Schlein!)
      const noseBridge = Math.exp(-Math.pow((u0 - 0.5) / 0.032, 2));
      const noseTip = Math.exp(-Math.pow((v0 - 0.445) / 0.070, 2)) * 0.028;
      const noseUpper = Math.exp(-Math.pow((v0 - 0.555) / 0.055, 2)) * 0.016;
      z += noseBridge * (noseTip + noseUpper) * style.noseScale;

      // Subtle upper/lower lip muzzle projection
      const muzzle = Math.exp(-Math.pow((u0 - 0.5) / 0.065, 2)) * Math.exp(-Math.pow((v0 - 0.33) / 0.05, 2));
      z += 0.007 * muzzle;

      pos.setXYZ(i, x, y + 0.08, z);

      // Apply Front-Focused UV projection so front face gets ~115x115 crisp pixels!
      const [uNew, vNew] = remapFrontFaceUv(u0, v0);
      uv.setXY(i, uNew, vNew);
    }
    skullGeo.computeVertexNormals();

    headMesh = buildShadedMesh(
      skullGeo,
      definition.skin,
      (x, y, z, nx, ny, nz) => {
        const underJaw = y < 0.03 && ny < -0.15 ? 0.30 * Math.max(0, -ny) : 0;
        const eyeSocket = z > 0.07 && y > 0.06 && y < 0.12 && Math.abs(x) > 0.015 && Math.abs(x) < 0.068 ? 0.10 : 0;
        const neckShadow = y < -0.03 && z < 0.03 ? 0.22 : 0;
        const browHighlight = nz > 0.5 && y > 0.12 && y < 0.18 ? 0.08 : 0;
        return clamp(0.98 + 0.10 * ny + browHighlight - underJaw - eyeSocket - neckShadow, 0.56, 1.12);
      },
      { map: faceMap, roughness: 0.62, materialKind: "skin-pores" }
    );
  }
  headMesh.name = "fighterHeadSkull";
  headGroup.add(headMesh);

  // Sculpted ears
  const earX = 0.136 * sxHead;
  for (const s of [-1, 1]) {
    const earGeo = new THREE.CylinderGeometry(0.018, 0.013, 0.054, 6, 2);
    const ePos = earGeo.attributes.position;
    for (let i = 0; i < ePos.count; i += 1) {
      if (ePos.getZ(i) > 0) ePos.setZ(i, ePos.getZ(i) * 0.72);
    }
    earGeo.computeVertexNormals();
    const ear = buildShadedMesh(
      earGeo,
      definition.skin,
      (x, y, z, nx, ny, nz) => clamp(0.82 + 0.16 * ny - (nz > 0.2 ? 0.10 : 0), 0.60, 1.02),
      { map: textures.skin, roughness: 0.66 }
    );
    ear.position.set(s * earX, 0.066, -0.008);
    ear.rotation.z = -s * 0.15;
    ear.scale.set(0.55, 1, 0.85);
    headGroup.add(ear);
  }

  // 3D sculpted low-poly beard cap for Salvini
  if (definition.beard) {
    headGroup.add(createSculptedBeard(definition.hair, textures.hair));
  }

  // Tailored low-poly glasses with frames, specular lenses & temple arms
  if (definition.glasses) {
    headGroup.add(createTailoredGlasses(definition));
  }

  // Sculpted hair MUST remain last child so buildFighterModel attaches it to hairPivot
  headGroup.add(createSculptedHair(definition, textures.hair));
  return { headGroup, headMesh };
}

// ---------------------------------------------------------------------------
// UPGRADED FACETED SIGNATURE PROPS
// ---------------------------------------------------------------------------

function addShadedBox(parent, size, position, color, options = {}) {
  const geo = new THREE.BoxGeometry(...size);
  const mesh = buildShadedMesh(
    geo,
    color,
    (x, y, z, nx, ny, nz) => clamp(0.88 + 0.14 * ny + 0.07 * nz, 0.58, 1.12),
    options
  );
  mesh.position.set(...position);
  if (options.rotation) mesh.rotation.set(...options.rotation);
  parent.add(mesh);
  return mesh;
}

function addShadedSphere(parent, radius, position, color, scale = [1, 1, 1]) {
  const geo = new THREE.SphereGeometry(radius, 10, 8);
  const mesh = buildShadedMesh(geo, color, (x, y, z, nx, ny, nz) => clamp(0.88 + 0.14 * ny + 0.07 * nz, 0.60, 1.12));
  mesh.position.set(...position);
  mesh.scale.set(...scale);
  parent.add(mesh);
  return mesh;
}

function makePropFlag(parent, x, y, z, colors) {
  const poleGeo = new THREE.CylinderGeometry(0.015, 0.017, 0.82, 6);
  const pole = buildShadedMesh(poleGeo, "#e0c888", (vx, vy, vz, nx, ny) => clamp(0.90 + 0.14 * ny, 0.66, 1.15), {
    roughness: 0.34,
    metalness: 0.48
  });
  pole.position.set(x, y + 0.38, z);
  parent.add(pole);
  const finial = buildShadedMesh(new THREE.OctahedronGeometry(0.036, 0), "#ffd858", (vx, vy) => clamp(0.96 + vy * 6, 0.72, 1.20), {
    roughness: 0.24,
    metalness: 0.64
  });
  finial.position.set(x, y + 0.81, z);
  parent.add(finial);
  // Authentic 3:2 Italian Tricolore: vertical bands side-by-side (Green at pole -> White middle -> Red fly)
  const bandW = 0.17;
  const flagH = 0.34;
  colors.forEach((color, index) => {
    const waveZ = index === 1 ? 0.014 : index === 2 ? -0.008 : 0.003;
    const band = addShadedBox(
      parent,
      [bandW, flagH, 0.022],
      [x + 0.10 + index * bandW, y + 0.58, z + waveZ],
      color,
      { rotation: [0, index === 1 ? 0.10 : index === 2 ? -0.10 : 0.02, 0] }
    );
    band.name = `prop-flag-band-${index}`;
  });
}

function createProp(hand, fighter, modelPack = null) {
  const prop = new THREE.Group();
  prop.name = `${fighter.id}-prop`;
  prop.position.set(0, -0.045, 0.015);
  prop.rotation.z = -2.2;
  prop.visible = false;
  hand.add(prop);

  if (modelPack?.propParts?.length) {
    for (const mesh of buildSerializedPartMeshes(modelPack.propParts, null, fighter.accent || "#f5cf48")) {
      prop.add(mesh);
    }
    return prop;
  }

  switch (fighter.prop) {
    case "shovel":
      // Articulated yellow miniature "Ruspa" excavator boom & toothed bucket
      addShadedBox(prop, [0.34, 0.15, 0.22], [0.14, 0.06, 0], "#e5b020", { roughness: 0.42 });
      addShadedBox(prop, [0.18, 0.13, 0.20], [0.06, 0.18, 0], "#262c36", { roughness: 0.32, metalness: 0.30 });
      addShadedBox(prop, [0.10, 0.58, 0.12], [0.33, 0.29, 0], "#f2c82c", { rotation: [0, 0, -0.55] });
      addShadedSphere(prop, 0.08, [0.48, 0.52, 0], "#44464a");
      addShadedBox(prop, [0.10, 0.44, 0.12], [0.62, 0.38, 0], "#f6ce38", { rotation: [0, 0, 0.65] });
      addShadedBox(prop, [0.27, 0.16, 0.25], [0.72, 0.18, 0], "#efbd21", { rotation: [0, 0, 0.35] });
      addShadedBox(prop, [0.27, 0.032, 0.26], [0.75, 0.10, 0], "#685c44");
      for (const tz of [-0.08, 0, 0.08]) {
        addShadedBox(prop, [0.075, 0.025, 0.026], [0.89, 0.08, tz], "#4c4a46", { metalness: 0.52 });
      }
      break;
    case "briefcase":
      addShadedBox(prop, [0.48, 0.35, 0.18], [0.10, -0.14, 0], "#7a4c2c", { roughness: 0.48 });
      addShadedBox(prop, [0.50, 0.036, 0.19], [0.10, -0.02, 0], "#58351f", { roughness: 0.54 });
      addShadedBox(prop, [0.17, 0.042, 0.042], [0.10, 0.076, 0], "#382214");
      for (const cx of [-0.05, 0.25]) {
        addShadedBox(prop, [0.048, 0.052, 0.198], [cx, -0.02, 0], "#ecc664", { roughness: 0.26, metalness: 0.64 });
      }
      // Subtle blue-and-gold EU diplomat badge on briefcase side
      addShadedBox(prop, [0.14, 0.10, 0.19], [0.10, -0.18, 0], "#224a9c", { roughness: 0.42 });
      break;
    case "dossier":
      for (let i = 0; i < 5; i += 1) {
        addShadedBox(prop, [0.56, 0.092, 0.38], [0.10, i * 0.09 - 0.17, 0.04], i % 2 ? "#fffaf0" : "#e5e1d8");
        addShadedBox(prop, [0.060, 0.09, 0.39], [-0.15, i * 0.09 - 0.17, 0.04], i % 2 ? "#c44238" : "#2c5892");
      }
      addShadedBox(prop, [0.58, 0.026, 0.06], [0.10, 0.02, 0.04], "#d43c34");
      break;
    case "microphone": {
      const handleGeo = new THREE.CylinderGeometry(0.030, 0.024, 0.44, 7);
      const handle = buildShadedMesh(handleGeo, "#282832", (x, y, z, nx, ny) => clamp(0.86 + 0.16 * ny, 0.58, 1.10), {
        roughness: 0.38,
        metalness: 0.42
      });
      handle.position.set(0, 0.16, 0);
      prop.add(handle);
      addShadedBox(prop, [0.125, 0.125, 0.125], [0, 0.26, 0], "#e24d40");
      const grille = buildShadedMesh(new THREE.IcosahedronGeometry(0.090, 1), "#9ca2b0", (x, y, z, nx, ny) => clamp(0.86 + 0.20 * ny, 0.60, 1.15), {
        roughness: 0.32,
        metalness: 0.58
      });
      grille.position.set(0, 0.42, 0);
      grille.scale.set(1, 1.22, 1);
      prop.add(grille);
      break;
    }
    case "palette": {
      // Sculpted oval painter's armocromia palette with vivid color swatches
      const board = buildShadedMesh(
        new THREE.CylinderGeometry(0.24, 0.24, 0.055, 10),
        "#e6cfa8",
        (x, y, z, nx, ny) => clamp(0.88 + 0.16 * ny, 0.62, 1.12),
        { roughness: 0.62 }
      );
      board.rotation.x = Math.PI / 2;
      board.scale.set(1.12, 1, 0.78);
      board.position.set(0.06, 0.02, 0);
      prop.add(board);
      ["#e85252", "#f6d244", "#4ec484", "#4686dc", "#c45cc2"].forEach((color, index) => {
        const angle = -1.0 + index * 0.50;
        addShadedSphere(prop, 0.056, [0.06 + Math.sin(angle) * 0.155, 0.02 + Math.cos(angle) * 0.095, 0.048], color);
      });
      break;
    }
    case "pen": {
      const barrel = buildShadedMesh(new THREE.CylinderGeometry(0.038, 0.032, 0.64, 8), "#1d202c", (x, y, z, nx, ny) => clamp(0.86 + 0.18 * ny, 0.60, 1.14), {
        roughness: 0.24,
        metalness: 0.46
      });
      barrel.position.set(0, 0.15, 0);
      prop.add(barrel);
      addShadedBox(prop, [0.092, 0.056, 0.092], [0, 0.04, 0], "#f0c65a", { roughness: 0.22, metalness: 0.70 });
      addShadedBox(prop, [0.022, 0.28, 0.024], [0.046, 0.08, 0], "#f5d87e", { roughness: 0.22, metalness: 0.70 });
      const nib = buildShadedMesh(new THREE.ConeGeometry(0.064, 0.20, 4), "#ffe27a", (x, y) => clamp(0.92 + y * 2, 0.72, 1.18), {
        roughness: 0.22,
        metalness: 0.72
      });
      nib.position.y = 0.56;
      prop.add(nib);
      break;
    }
    case "plant": {
      const pot = buildShadedMesh(new THREE.CylinderGeometry(0.17, 0.12, 0.25, 8), "#be664a", (x, y, z, nx, ny) => clamp(0.86 + 0.16 * ny, 0.58, 1.10), {
        roughness: 0.80
      });
      pot.position.set(0, -0.24, 0);
      prop.add(pot);
      const rim = buildShadedMesh(new THREE.CylinderGeometry(0.19, 0.175, 0.055, 8), "#d27658", (x, y, z, nx, ny) => clamp(0.88 + 0.16 * ny, 0.60, 1.12), {
        roughness: 0.76
      });
      rim.position.set(0, -0.12, 0);
      prop.add(rim);
      addShadedBox(prop, [0.068, 0.90, 0.068], [0, 0.28, 0], "#6f512f");
      for (const [r, px, py, pz, col] of [
        [0.21, 0, 0.78, 0, "#4ca45a"],
        [0.15, -0.15, 0.63, 0.03, "#7ac068"],
        [0.15, 0.15, 0.67, -0.02, "#65b45c"],
        [0.13, 0.02, 0.93, 0.04, "#92d278"]
      ]) {
        const crown = buildShadedMesh(new THREE.IcosahedronGeometry(r, 0), col, (x, y, z, nx, ny) => clamp(0.86 + 0.22 * ny, 0.58, 1.14), {
          roughness: 0.74
        });
        crown.position.set(px, py, pz);
        prop.add(crown);
      }
      break;
    }
    default:
      makePropFlag(prop, 0, 0, 0, ["#009246", "#f7f1e4", "#ce2b37"]);
  }
  return prop;
}

// ---------------------------------------------------------------------------
// SKELETAL RIG, GROUND ANCHORING, KICK KINEMATICS & EXPRESSIONS
// ---------------------------------------------------------------------------

function makeJoint(parent, name, position, rotationOrder = "XYZ") {
  const joint = new THREE.Group();
  joint.name = name;
  joint.rotation.order = rotationOrder;
  joint.position.set(...position);
  parent.add(joint);
  return joint;
}

const _qHips = new THREE.Quaternion();
const _qHip = new THREE.Quaternion();
const _qKnee = new THREE.Quaternion();
const _qThigh = new THREE.Quaternion();
const _qShin = new THREE.Quaternion();
const _qInvShin = new THREE.Quaternion();
const _vLocalUp = new THREE.Vector3();
const _vHipOffset = new THREE.Vector3();
const _vThigh = new THREE.Vector3();
const _vCalf = new THREE.Vector3();

function computeLegChain(qHips, hipJoint, kneeJoint, ankleJoint, thighLen, calfLen, soleHeight, levelAnkle) {
  _vHipOffset.copy(hipJoint.position).applyQuaternion(qHips);
  _qHip.setFromEuler(hipJoint.rotation);
  _qThigh.multiplyQuaternions(qHips, _qHip);
  _vThigh.set(0, -thighLen, 0).applyQuaternion(_qThigh);

  _qKnee.setFromEuler(kneeJoint.rotation);
  _qShin.multiplyQuaternions(_qThigh, _qKnee);
  _vCalf.set(0, -calfLen, 0).applyQuaternion(_qShin);

  if (levelAnkle && ankleJoint) {
    _qInvShin.copy(_qShin).invert();
    _vLocalUp.set(0, 1, 0).applyQuaternion(_qInvShin);
    const rz = -Math.asin(clamp(_vLocalUp.x, -0.92, 0.92));
    const rx = Math.atan2(_vLocalUp.z, _vLocalUp.y);
    ankleJoint.rotation.set(rx, 0, rz);
  }

  return -(_vHipOffset.y + _vThigh.y + _vCalf.y) + soleHeight;
}

export function updateGroundedRig(joints, { support = "both", lift = 0 } = {}) {
  const { hips, leftHip, leftKnee, leftAnkle, rightHip, rightKnee, rightAnkle } = joints;
  const thighLen = hips.userData.legThigh ?? 0.56;
  const calfLen = hips.userData.legCalf ?? 0.53;
  const soleHeight = hips.userData.soleHeight ?? 0.12;
  const floorLocalY = hips.userData.floorLocalY ?? 0.11;

  _qHips.setFromEuler(hips.rotation);

  const leftDrop = computeLegChain(
    _qHips, leftHip, leftKnee, leftAnkle, thighLen, calfLen, soleHeight,
    support === "left" || support === "both"
  );
  const rightDrop = computeLegChain(
    _qHips, rightHip, rightKnee, rightAnkle, thighLen, calfLen, soleHeight,
    support === "right" || support === "both"
  );

  const activeDrop =
    support === "left" ? leftDrop :
    support === "right" ? rightDrop :
    Math.max(leftDrop, rightDrop);

  hips.position.y = floorLocalY + Math.max(0.25, activeDrop) + lift;
  return hips.position.y;
}

const smooth01 = (t) => {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
};

export function evaluateKickCurve(progress) {
  const p = clamp(progress, 0, 1);

  let lift = 0;
  let kneeAngle = 0.14;
  let extension = 0;
  let standDip = 0;
  let phase = "chamber";

  if (p <= 0.28) {
    phase = "chamber";
    const t = p / 0.28;
    const ease = 1 - Math.pow(1 - t, 2.2);
    lift = 0.84 * ease;
    kneeAngle = THREE.MathUtils.lerp(0.14, 1.65, ease);
    extension = 0;
    standDip = smooth01(t);
  } else if (p <= 0.62) {
    phase = "extend";
    if (p <= 0.42) {
      const t = (p - 0.28) / 0.14;
      const snap = 1 - Math.pow(1 - t, 3);
      lift = THREE.MathUtils.lerp(0.84, 1.0, snap);
      kneeAngle = THREE.MathUtils.lerp(1.65, 0.08, snap);
      extension = snap;
    } else {
      const t = (p - 0.42) / 0.20;
      lift = THREE.MathUtils.lerp(1.0, 0.94, t * t);
      kneeAngle = 0.08;
      extension = 1.0;
    }
    standDip = 1.0;
  } else {
    phase = "rechamber";
    if (p <= 0.80) {
      const t = (p - 0.62) / 0.18;
      const fold = smooth01(t);
      lift = THREE.MathUtils.lerp(0.94, 0.62, fold);
      kneeAngle = THREE.MathUtils.lerp(0.08, 1.2, fold);
      extension = 1 - fold;
      standDip = THREE.MathUtils.lerp(1.0, 0.55, fold);
    } else {
      const t = (p - 0.80) / 0.20;
      const plant = smooth01(t);
      lift = THREE.MathUtils.lerp(0.62, 0, plant);
      kneeAngle = THREE.MathUtils.lerp(1.2, 0.14, plant);
      extension = 0;
      standDip = THREE.MathUtils.lerp(0.55, 0, plant);
    }
  }

  return { phase, progress: p, lift, kneeAngle, extension, standDip };
}

export const KICK_ACTIVE_WINDOW = { start: 0.30, end: 0.55 };

export function isKickHitboxActive(attack, window = KICK_ACTIVE_WINDOW) {
  if (!attack || attack.hit) return false;
  const duration = Math.max(attack.duration || 0, 0.001);
  const progress = (attack.age || 0) / duration;
  const start = typeof attack.activeStart === "number" ? attack.activeStart : window.start;
  const end = typeof attack.activeEnd === "number" ? attack.activeEnd : window.end;
  return progress >= start - 1e-6 && progress <= end + 1e-6;
}

export function applyKickAnimation(joints, { style = "roundhouse", side = "left", progress = 0, height = "high" } = {}) {
  const curve = evaluateKickCurve(progress);
  const { lift, kneeAngle, extension, standDip } = curve;
  const isLeft = side === "left";

  const hip = isLeft ? joints.leftHip : joints.rightHip;
  const knee = isLeft ? joints.leftKnee : joints.rightKnee;
  const ankle = isLeft ? joints.leftAnkle : joints.rightAnkle;
  const supportHip = isLeft ? joints.rightHip : joints.leftHip;
  const supportKnee = isLeft ? joints.rightKnee : joints.leftKnee;
  const leadArm = joints.leftShoulder;
  const leadElbow = joints.leftElbow;
  const rearArm = joints.rightShoulder;
  const rearElbow = joints.rightElbow;

  let support = isLeft ? "right" : "left";
  let verticalLift = 0;

  supportKnee.rotation.z = THREE.MathUtils.lerp(supportKnee.rotation.z, 0, standDip);
  supportHip.rotation.z = THREE.MathUtils.lerp(supportHip.rotation.z, 0, standDip);

  if (style === "axe") {
    const p = curve.progress;
    const jumpArc = p < 0.10
      ? -0.06 * smooth01(p / 0.10)
      : Math.sin(clamp((p - 0.10) / 0.84, 0, 1) * Math.PI);
    verticalLift = jumpArc > 0 ? 0.38 * jumpArc : jumpArc;

    const baseYaw = joints.hips.rotation.y;
    const spinT = smooth01((p - 0.04) / 0.38);
    joints.hips.rotation.y = baseYaw + Math.PI * 2 * spinT;
    joints.hips.rotation.z = THREE.MathUtils.lerp(joints.hips.rotation.z, 0.14, lift);

    supportHip.rotation.x -= 0.42 * standDip;
    supportKnee.rotation.x += 0.82 * standDip;

    const chopT = clamp((p - 0.42) / 0.20, 0, 1);
    const targetHipX = p <= 0.42
      ? THREE.MathUtils.lerp(-1.95, -2.28, extension)
      : THREE.MathUtils.lerp(-2.28, -1.12, chopT * chopT);
    const targetHipYaw = Math.PI * 0.5 - baseYaw;
    hip.rotation.y = THREE.MathUtils.lerp(hip.rotation.y, targetHipYaw, lift);
    hip.rotation.x = THREE.MathUtils.lerp(hip.rotation.x, targetHipX, lift);
    hip.rotation.z = THREE.MathUtils.lerp(hip.rotation.z, 0.06, lift);
    knee.rotation.x = kneeAngle;
    knee.rotation.z = THREE.MathUtils.lerp(knee.rotation.z, 0, lift);
    ankle.rotation.x = THREE.MathUtils.lerp(ankle.rotation.x, -0.25, lift);

    joints.torso.rotation.z = THREE.MathUtils.lerp(joints.torso.rotation.z, 0.38, lift);
    joints.torso.rotation.x = THREE.MathUtils.lerp(joints.torso.rotation.x, -0.14, lift);
    leadArm.rotation.y = THREE.MathUtils.lerp(leadArm.rotation.y, -0.35, lift);
    leadArm.rotation.z = THREE.MathUtils.lerp(leadArm.rotation.z, 1.75, lift);
    leadElbow.rotation.z = THREE.MathUtils.lerp(leadElbow.rotation.z, 0.95, lift);
    rearArm.rotation.y = THREE.MathUtils.lerp(rearArm.rotation.y, -0.25, lift);
    rearArm.rotation.z = THREE.MathUtils.lerp(rearArm.rotation.z, 1.65, lift);
    rearElbow.rotation.z = THREE.MathUtils.lerp(rearElbow.rotation.z, 0.95, lift);
    support = "both";
  } else if (style === "roundhouse") {
    supportHip.rotation.x -= 0.34 * standDip;
    supportKnee.rotation.x += 0.68 * standDip;

    const pelvisTargetYaw = isLeft ? 1.38 : 1.24;
    joints.hips.rotation.y = THREE.MathUtils.lerp(joints.hips.rotation.y, pelvisTargetYaw, lift);
    joints.hips.rotation.z = THREE.MathUtils.lerp(joints.hips.rotation.z, height === "low" ? 0.08 : 0.22, lift);
    supportHip.rotation.y = THREE.MathUtils.lerp(supportHip.rotation.y, -0.55, lift);

    const chamberYaw = isLeft ? -0.36 : 0.36;
    const impactYaw = isLeft ? 0.16 : 0.30;
    const kickPitch = height === "low" ? -1.04 : -1.84;
    hip.rotation.y = THREE.MathUtils.lerp(hip.rotation.y, THREE.MathUtils.lerp(chamberYaw, impactYaw, extension), lift);
    hip.rotation.x = THREE.MathUtils.lerp(hip.rotation.x, kickPitch, lift);
    hip.rotation.z = THREE.MathUtils.lerp(hip.rotation.z, (isLeft ? 0.16 : -0.12) * (1 - extension * 0.4), lift);
    knee.rotation.x = kneeAngle;
    knee.rotation.z = THREE.MathUtils.lerp(knee.rotation.z, 0, lift);
    ankle.rotation.x = THREE.MathUtils.lerp(ankle.rotation.x, 0.45, lift);

    joints.torso.rotation.z = THREE.MathUtils.lerp(joints.torso.rotation.z, height === "low" ? 0.26 : 0.44, lift);
    joints.torso.rotation.x = THREE.MathUtils.lerp(joints.torso.rotation.x, -0.14, lift);
    joints.torso.rotation.y = THREE.MathUtils.lerp(joints.torso.rotation.y, -0.68, lift);

    leadArm.rotation.y = THREE.MathUtils.lerp(leadArm.rotation.y, -0.25, lift);
    leadArm.rotation.z = THREE.MathUtils.lerp(leadArm.rotation.z, 0.22, lift);
    leadArm.rotation.x = THREE.MathUtils.lerp(leadArm.rotation.x, 0.45, lift);
    leadElbow.rotation.z = THREE.MathUtils.lerp(leadElbow.rotation.z, 0.35, lift);
    rearArm.rotation.y = THREE.MathUtils.lerp(rearArm.rotation.y, -0.30, lift);
    rearArm.rotation.z = THREE.MathUtils.lerp(rearArm.rotation.z, 1.18, lift);
    rearArm.rotation.x = THREE.MathUtils.lerp(rearArm.rotation.x, -0.42, lift);
    rearElbow.rotation.z = THREE.MathUtils.lerp(rearElbow.rotation.z, 2.05, lift);
  } else {
    supportHip.rotation.x -= 0.34 * standDip;
    supportKnee.rotation.x += 0.68 * standDip;

    joints.hips.rotation.y = THREE.MathUtils.lerp(joints.hips.rotation.y, -0.04, lift);
    joints.hips.rotation.z = THREE.MathUtils.lerp(joints.hips.rotation.z, 0.16, lift);
    supportHip.rotation.y = THREE.MathUtils.lerp(supportHip.rotation.y, -0.22, lift);

    hip.rotation.y = THREE.MathUtils.lerp(hip.rotation.y, 1.56, lift);
    hip.rotation.x = THREE.MathUtils.lerp(hip.rotation.x, THREE.MathUtils.lerp(-1.38, -1.60, extension), lift);
    hip.rotation.z = THREE.MathUtils.lerp(hip.rotation.z, 0.04, lift);
    knee.rotation.x = kneeAngle;
    knee.rotation.z = THREE.MathUtils.lerp(knee.rotation.z, 0, lift);
    ankle.rotation.x = THREE.MathUtils.lerp(ankle.rotation.x, -0.25, lift);

    joints.torso.rotation.z = THREE.MathUtils.lerp(joints.torso.rotation.z, 0.54, lift);
    joints.torso.rotation.x = THREE.MathUtils.lerp(joints.torso.rotation.x, -0.08, lift);
    joints.torso.rotation.y = THREE.MathUtils.lerp(joints.torso.rotation.y, 0.20, lift);

    leadArm.rotation.y = THREE.MathUtils.lerp(leadArm.rotation.y, 0.15, lift);
    leadArm.rotation.z = THREE.MathUtils.lerp(leadArm.rotation.z, 0.85, lift);
    leadElbow.rotation.z = THREE.MathUtils.lerp(leadElbow.rotation.z, 1.75, lift);
    rearArm.rotation.y = THREE.MathUtils.lerp(rearArm.rotation.y, 0.10, lift);
    rearArm.rotation.z = THREE.MathUtils.lerp(rearArm.rotation.z, 1.25, lift);
    rearElbow.rotation.z = THREE.MathUtils.lerp(rearElbow.rotation.z, 1.90, lift);
  }

  updateGroundedRig(joints, { support, lift: verticalLift });
  return { ...curve, support, verticalLift };
}

export function computeAirborneModelOffset(airRotation, height = 1, options = {}) {
  if (!airRotation || Math.abs(airRotation) < 1e-5) {
    return { x: 0, y: 0 };
  }
  const h = height || 1;
  const floorY = options.floorY ?? 0.11;
  const yMinLocal = floorY / h;
  const yMaxLocal = options.topLocalY ?? 2.56;
  const xMinLocal = options.minXLocal ?? -0.50;
  const xMaxLocal = options.maxXLocal ?? 0.56;
  const pivotCenterLocal = options.pivotCenterLocal ?? 1.18;

  const c = Math.cos(airRotation);
  const s = Math.sin(airRotation);
  const minRotatedY = h * (
    Math.min(xMinLocal * s, xMaxLocal * s) +
    Math.min(yMinLocal * c, yMaxLocal * c)
  );
  const y = Math.max(0, floorY - minRotatedY);
  const x = pivotCenterLocal * h * s;
  return { x, y };
}

function alternateMirrorPalette(definition) {
  const suit = new THREE.Color(definition.suit);
  const hsl = { h: 0, s: 0, l: 0 };
  suit.getHSL(hsl);
  const newHue = (hsl.h + (hsl.h > 0.5 && hsl.h < 0.72 ? -0.18 : 0.14) + 1) % 1;
  const newSat = Math.min(1, hsl.s + 0.08);
  const newLight = hsl.l > 0.45 ? hsl.l * 0.58 : Math.max(0.08, hsl.l * 0.72);
  suit.setHSL(newHue, newSat, newLight);

  const trousers = new THREE.Color(getTrouserColor(definition));
  trousers.offsetHSL(hsl.h > 0.5 && hsl.h < 0.72 ? -0.14 : 0.12, 0.05, -0.05);

  const tie = new THREE.Color(definition.tie);
  tie.offsetHSL(0.38, 0.1, -0.06);

  return {
    ...definition,
    suit: `#${suit.getHexString()}`,
    trousers: `#${trousers.getHexString()}`,
    tie: `#${tie.getHexString()}`
  };
}

export function createFloorRing(color = "#ffd447") {
  const geo = new THREE.RingGeometry(0.46, 0.58, 24);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
    depthWrite: false
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = "playerFloorRing";
  mesh.position.y = 0.125;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  return mesh;
}

/**
 * Toggle sculpted hand poses between "fist" (combat strikes/guard) and "open"
 * (parries, specials, taunts, and victory poses).
 */
export function setFighterHandPose(fighter, pose = "fist", side = "both") {
  if (!fighter) return false;
  const open = pose === "open";
  const targets = side === "left"
    ? [fighter.leftHand]
    : side === "right"
      ? [fighter.rightHand]
      : [fighter.leftHand, fighter.rightHand];
  let changed = false;
  for (const hand of targets) {
    if (!hand) continue;
    const holder = hand.children?.[0];
    const fistGroup = holder?.userData?.fistGroup;
    const openGroup = holder?.userData?.openGroup;
    if (!fistGroup || !openGroup) continue;
    if (fistGroup.visible === open || openGroup.visible !== open) {
      fistGroup.visible = !open;
      openGroup.visible = open;
      changed = true;
    }
  }
  fighter.handPose = open ? "open" : "fist";
  return changed;
}

/**
 * Dynamically switch a fighter's painted face expression ("neutral", "attack", "hit", "victory", "ko").
 * Uses instant UV-offset swapping on serialized expression atlases when loaded, falling back
 * to cached procedural CanvasTextures otherwise.
 */
export function setFighterExpression(fighter, expression = "neutral") {
  if (!fighter || !fighter.faceMesh) return false;
  const target = FIGHTER_EXPRESSIONS.includes(expression) ? expression : "neutral";
  if (fighter.expression === target) return false;

  if (fighter.faceAtlas && setFaceAtlasExpression(fighter.faceAtlas, target)) {
    if (fighter.faceMesh.material.map !== fighter.faceAtlas) {
      fighter.faceMesh.material.map = fighter.faceAtlas;
      fighter.faceMesh.material.needsUpdate = true;
    }
    fighter.expression = target;
    return true;
  }

  if (!fighter.faceTextures) return false;
  if (!fighter.faceTextures[target]) {
    const def = fighter.renderedDefinition || fighter.definition;
    if (!def) return false;
    fighter.faceTextures[target] = createFaceTexture(def, target);
  }
  fighter.faceMesh.material.map = fighter.faceTextures[target];
  fighter.faceMesh.material.needsUpdate = true;
  fighter.expression = target;
  return true;
}

/**
 * Build a 7.5-heads-tall Dreamcast/PS2 upgraded arcade 3D fighter model
 * with serialized hero caricature head, face expression atlas, PBR fabric/hair/leather maps,
 * arcade rim-light shading, dual-pose sculpted hands, dynamic coat flaps, and instant procedural fallback.
 */
export function buildFighterModel(rawDefinition, facing, { altSuit = false, ringColor = null } = {}) {
  const definition = altSuit ? alternateMirrorPalette(rawDefinition) : rawDefinition;
  const style = getFighterStyle(definition);
  const arch = style.archetype;
  const suitMaterialKind = resolveSuitMaterialKind(arch);
  const modelPack = getSerializedFighterModelPack(definition.id);
  const faceAtlas = getFaceAtlasTexture(definition.id, "neutral");
  const prevBuildContext = activeBuildContext;
  activeBuildContext = {
    rimColor: definition.accent || "#ffe194",
    suitMaterialKind
  };
  try {

  const root = new THREE.Group();
  root.scale.x = facing;
  const model = new THREE.Group();
  model.scale.setScalar(definition.height);
  root.add(model);

  if (ringColor) {
    root.add(createFloorRing(ringColor));
  }

  const textures = generateFighterTextures(definition);
  const clothing = [];
  const widthScale = style.widthScale;
  const shoulderX = (arch === "rolledShirt" ? 0.242 : 0.255) * widthScale;
  const hipX = 0.115 * style.hipScale;

  const thighLen = 0.56;
  const calfLen = 0.53;
  const soleHeight = 0.12;
  const floorLocalY = 0.11 / definition.height;
  const baseHipY = thighLen + calfLen + soleHeight + floorLocalY;

  const hips = makeJoint(model, "hips", [0, baseHipY, 0], "YXZ");
  hips.userData.baseY = baseHipY;
  hips.userData.floorLocalY = floorLocalY;
  hips.userData.legThigh = thighLen;
  hips.userData.legCalf = calfLen;
  hips.userData.soleHeight = soleHeight;

  const torso = makeJoint(hips, "torso", [0, 0.06, 0], "YXZ");
  const head = makeJoint(torso, "head", [0, 0.87, 0.01], "YXZ");
  const leftShoulder = makeJoint(torso, "leftShoulder", [-shoulderX, 0.64, 0.01], "YXZ");
  const rightShoulder = makeJoint(torso, "rightShoulder", [shoulderX, 0.64, 0.01], "YXZ");
  const leftElbow = makeJoint(leftShoulder, "leftElbow", [0, -0.39, 0], "YXZ");
  const rightElbow = makeJoint(rightShoulder, "rightElbow", [0, -0.39, 0], "YXZ");
  const leftHip = makeJoint(hips, "leftHip", [-hipX, 0, 0], "YXZ");
  const rightHip = makeJoint(hips, "rightHip", [hipX, 0, 0], "YXZ");
  const leftKnee = makeJoint(leftHip, "leftKnee", [0, -thighLen, 0], "YXZ");
  const rightKnee = makeJoint(rightHip, "rightKnee", [0, -thighLen, 0], "YXZ");
  const leftAnkle = makeJoint(leftKnee, "leftAnkle", [0, -calfLen, 0], "YXZ");
  const rightAnkle = makeJoint(rightKnee, "rightAnkle", [0, -calfLen, 0], "YXZ");
  const joints = {
    hips, torso, head,
    leftShoulder, leftElbow, rightShoulder, rightElbow,
    leftHip, leftKnee, leftAnkle, rightHip, rightKnee, rightAnkle
  };

  const trouserColor = getTrouserColor(definition);
  hips.add(createSculptedPelvis(trouserColor, widthScale, textures.trousers, style));
  for (const flap of createCoatHemFlaps(definition.suit, style, textures.suit, suitMaterialKind)) {
    hips.add(flap.joint);
    clothing.push(flap);
  }

  // Torso & bespoke outfit layers
  torso.add(createSculptedTorso(definition.suit, style, textures.suit));
  torso.add(createTrapezius(definition.suit, widthScale, textures.suit));

  const tiePivot = makeJoint(torso, "tiePivot", [0, 0.64, 0.11]);
  torso.add(tiePivot);

  if (arch === "felpa") {
    torso.add(createFelpaHoodAndCollar(definition.suit, style.trimColor, textures.suit));
    torso.add(createShirtChestAndCollar(style.shirtColor, textures.shirt, { collarOnly: true, teeOnly: true }));
    const strings = createFelpaDrawstrings();
    strings.position.set(0, -0.64, -0.11);
    tiePivot.add(strings);
    clothing.push({ joint: tiePivot, side: 1, kind: "tie" });
  } else if (arch === "rolledShirt") {
    torso.add(createShirtChestAndCollar(definition.suit, textures.shirt, { collarOnly: true }));
    const tieMesh = createKnottedTie(definition.tie, textures.tie);
    tieMesh.position.set(0, -0.64, -0.11);
    tiePivot.add(tieMesh);
    clothing.push({ joint: tiePivot, side: 1, kind: "tie" });
  } else if (arch === "powerBlazer") {
    torso.add(createSuitCollarRoll(definition.suit, textures.suit));
    torso.add(createJacketDetails(definition.suit, style, textures.suit));
    torso.add(createLapelMesh(-1, style, definition.suit, textures.suit));
    torso.add(createLapelMesh(1, style, definition.suit, textures.suit));
    torso.add(createShirtChestAndCollar(style.blouseColor, textures.shirt, { isBlouse: true }));
    const pendant = createGoldPendantNecklace(style.pendantColor);
    pendant.position.set(0, -0.64, -0.11);
    tiePivot.add(pendant);
    clothing.push({ joint: tiePivot, side: 1, kind: "tie" });
  } else if (arch === "armocromiaCoat") {
    torso.add(createSuitCollarRoll(definition.suit, textures.suit));
    torso.add(createJacketDetails(definition.suit, style, textures.suit));
    torso.add(createLapelMesh(-1, style, definition.suit, textures.suit));
    torso.add(createLapelMesh(1, style, definition.suit, textures.suit));
    torso.add(createShirtChestAndCollar(style.blouseColor, textures.shirt, { isBlouse: true }));
    const scarfTex = createScarfTexture(style.scarfColor, style.scarfAccent);
    // Draped armocromia neck wrap + spring-animated front statement sash!
    torso.add(
      createFacetedRibbon(
        [
          [0.088, 0.665, 0.064],
          [0.0, 0.655, 0.112],
          [-0.088, 0.665, 0.064],
          [-0.082, 0.688, -0.056],
          [0.0, 0.692, -0.090],
          [0.082, 0.688, -0.056],
          [0.088, 0.665, 0.064]
        ],
        [0.030, 0.036, 0.032, 0.028, 0.028, 0.028, 0.030],
        [0.022, 0.026, 0.024, 0.020, 0.020, 0.020, 0.022],
        style.scarfColor,
        0.04,
        scarfTex
      )
    );
    const sash = createFacetedRibbon(
      [[0.015, 0.0, 0.018], [0.028, -0.15, 0.042], [0.020, -0.32, 0.038]],
      [0.036, 0.042, 0.032],
      [0.014, 0.016, 0.012],
      style.scarfColor,
      0.04,
      scarfTex
    );
    tiePivot.add(sash);
    clothing.push({ joint: tiePivot, side: 1, kind: "tie" });
  } else {
    torso.add(createSuitCollarRoll(definition.suit, textures.suit));
    torso.add(createJacketDetails(definition.suit, style, textures.suit));
    torso.add(createLapelMesh(-1, style, definition.suit, textures.suit));
    torso.add(createLapelMesh(1, style, definition.suit, textures.suit));
    torso.add(
      createShirtChestAndCollar(style.shirtColor || "#f4f1e8", textures.shirt, {
        wideOpen: arch === "openBlazer"
      })
    );
    if (style.hasTie) {
      const tieMesh = createKnottedTie(definition.tie, textures.tie);
      tieMesh.position.set(0, -0.64, -0.11);
      tiePivot.add(tieMesh);
      clothing.push({ joint: tiePivot, side: 1, kind: "tie" });
    }
  }

  // Sculpted neck
  const neck = createSculptedLimb(0.056, 0.058, 0.068, 0.21, 10, 4, definition.skin, {
    anatomy: "neck",
    material: { map: textures.skin, roughness: 0.64 }
  });
  neck.position.set(0, 0.775, 0.006);
  torso.add(neck);

  // Signature character torso badges & accessories
  if (definition.id === "conte") {
    // Crisp folded white silk pocket square (pochette)
    const pocketSq = new THREE.BufferGeometry();
    pocketSq.setAttribute(
      "position",
      new THREE.Float32BufferAttribute([
        -0.148, 0.494, 0.146,
        -0.092, 0.494, 0.150,
        -0.118, 0.548, 0.153,
        -0.148, 0.494, 0.132,
        -0.092, 0.494, 0.136,
        -0.118, 0.548, 0.139
      ], 3)
    );
    pocketSq.setAttribute(
      "uv",
      new THREE.Float32BufferAttribute([0, 0, 1, 0, 0.5, 1, 0, 0, 1, 0, 0.5, 1], 2)
    );
    pocketSq.setIndex([0, 1, 2, 3, 5, 4, 0, 2, 5, 0, 5, 3, 1, 4, 5, 1, 5, 2, 0, 3, 4, 0, 4, 1]);
    pocketSq.computeVertexNormals();
    torso.add(
      buildShadedMesh(
        pocketSq,
        "#faf8f2",
        (x, y) => clamp(0.92 + (y - 0.5) * 2.5, 0.76, 1.10),
        { map: textures.shirt }
      )
    );
  }
  if (definition.pin) {
    const pinGeo = new THREE.CylinderGeometry(0.024, 0.024, 0.011, 8);
    const pinMesh = buildShadedMesh(pinGeo, "#f4cf3e", (x, y, z, nx, ny) => clamp(0.96 + 0.14 * ny, 0.78, 1.15), {
      roughness: 0.28,
      metalness: 0.62
    });
    pinMesh.rotation.x = Math.PI / 2;
    pinMesh.position.set(-0.084, 0.505, 0.151);
    torso.add(pinMesh);
  }
  if (definition.scarf) {
    const scarfTex = createScarfTexture(style.scarfColor || "#368a52", style.scarfAccent || "#6ec47a");
    torso.add(
      createFacetedRibbon(
        [
          [0.092, 0.67, 0.062],
          [0.0, 0.67, 0.108],
          [-0.096, 0.67, 0.052],
          [-0.092, 0.69, -0.060],
          [0.0, 0.69, -0.096],
          [0.092, 0.68, -0.052],
          [0.092, 0.67, 0.062]
        ],
        [0.038, 0.042, 0.044, 0.040, 0.040, 0.038, 0.038],
        [0.032, 0.036, 0.038, 0.034, 0.034, 0.032, 0.032],
        "#368a52",
        0.02,
        scarfTex
      )
    );
    // Front scarf tuck onto tiePivot so Bonelli has both front drape & flowing rear tail!
    const frontDrape = createFacetedRibbon(
      [[0.012, 0.0, 0.012], [0.018, -0.14, 0.036], [0.014, -0.28, 0.032]],
      [0.036, 0.040, 0.030],
      [0.014, 0.016, 0.012],
      "#368a52",
      0.02,
      scarfTex
    );
    tiePivot.add(frontDrape);
    clothing.push({ joint: tiePivot, side: 1, kind: "tie" });

    const scarfTailPivot = makeJoint(torso, "scarfEnd", [-0.086, 0.66, -0.05]);
    const scarfTail = createFacetedRibbon(
      [[0, 0, 0], [-0.06, -0.14, -0.108], [-0.13, -0.35, -0.160]],
      [0.044, 0.048, 0.036],
      [0.016, 0.018, 0.014],
      "#4fa862",
      -0.02,
      scarfTex
    );
    scarfTailPivot.add(scarfTail);
    torso.add(scarfTailPivot);
    clothing.push({ joint: scarfTailPivot, side: -1, kind: "scarf" });
  }

  // Arms — sleeves & rolled-sleeve cuffs
  const upperArmColor = definition.suit;
  const forearmColor = definition.rolledSleeves ? definition.skin : upperArmColor;
  const forearmTex = definition.rolledSleeves ? textures.skin : textures.sleeve;
  const wristCuffColor = definition.rolledSleeves
    ? definition.skin
    : arch === "felpa"
      ? style.trimColor
      : "#f4f1e8";
  const wristCuffTex = definition.rolledSleeves
    ? textures.skin
    : arch === "felpa"
      ? textures.sleeve
      : textures.shirt;

  for (const [side, shoulder, elbow] of [[-1, leftShoulder, leftElbow], [1, rightShoulder, rightElbow]]) {
    const shoulderCap = createSculptedShoulderCap(upperArmColor, side, textures.sleeve, arch);
    shoulderCap.position.set(0, -0.01, 0);
    shoulder.add(shoulderCap);

    const upperArm = createSculptedLimb(0.072, 0.066, 0.054, 0.42, 10, 6, upperArmColor, {
      anatomy: "upperArm",
      side,
      material: { map: textures.sleeve }
    });
    upperArm.position.set(0, -0.195, 0);
    shoulder.add(upperArm);

    const elbowCap = createSculptedKnee(forearmColor, forearmTex);
    elbowCap.scale.setScalar(0.72);
    elbow.add(elbowCap);

    const forearm = createSculptedLimb(0.055, 0.052, 0.039, 0.36, 10, 5, forearmColor, {
      anatomy: "forearm",
      side,
      material: { map: forearmTex }
    });
    forearm.position.set(0, -0.18, 0);
    elbow.add(forearm);

    if (definition.rolledSleeves) {
      const cuffCol = arch === "openBlazer" ? style.shirtColor : definition.suit;
      const rolledCuff = createSculptedLimb(0.064, 0.064, 0.060, 0.078, 10, 2, cuffCol, {
        side,
        material: { map: textures.shirt }
      });
      rolledCuff.position.set(0, -0.04, 0);
      elbow.add(rolledCuff);
    }
  }

  const leftHand = makeJoint(leftElbow, "leftHand", [0, -0.36, 0.01]);
  const rightHand = makeJoint(rightElbow, "rightHand", [0, -0.36, 0.01]);
  leftHand.add(
    createSculptedFist(-1, definition.skin, wristCuffColor, textures.skin, wristCuffTex, {
      isTajani: definition.id === "tajani",
      watch: Boolean(definition.rolledSleeves),
      modelPack,
      textures
    })
  );
  rightHand.add(
    createSculptedFist(1, definition.skin, wristCuffColor, textures.skin, wristCuffTex, {
      isTajani: definition.id === "tajani",
      modelPack,
      textures
    })
  );

  // Legs & bespoke footwear
  const legScale = style.legScale;
  for (const [side, hip, knee, ankle] of [[-1, leftHip, leftKnee, leftAnkle], [1, rightHip, rightKnee, rightAnkle]]) {
    const thigh = createSculptedLimb(
      0.095 * legScale, 0.088 * legScale, 0.067 * legScale, 0.58, 12, 7, trouserColor,
      { anatomy: "thigh", side, trouserCrease: arch !== "felpa", material: { map: textures.trousers, materialKind: "suit-wool" } }
    );
    thigh.position.set(0, -0.28, 0);
    hip.add(thigh);

    knee.add(createSculptedKnee(trouserColor, textures.trousers));

    const calf = createSculptedLimb(
      0.069 * legScale, 0.076 * legScale, 0.053 * legScale, 0.53, 12, 7, trouserColor,
      { anatomy: "calf", side, trouserCrease: arch !== "felpa", material: { map: textures.trousers, materialKind: "suit-wool" } }
    );
    calf.position.set(0, -0.265, 0);
    knee.add(calf);

    ankle.add(createSculptedShoe(side, textures.shoe, style));
  }

  // Head + dynamic face expression hook + spring-mounted faceted hair
  const hairPivot = makeJoint(head, "hairPivot", [0, 0.14, 0]);
  const { headGroup, headMesh } = createSculptedHead(definition, textures, style, { modelPack, faceAtlas });
  const hairChild = headGroup.children[headGroup.children.length - 1];
  hairChild.position.y -= 0.14;
  hairPivot.add(hairChild);
  headGroup.add(hairPivot);
  head.add(headGroup);
  clothing.push({ joint: hairPivot, side: 1, kind: "hair" });

  // Upgrade torso/tie/hair/shoe materials with PBR normal & roughness maps when loaded
  const applyPbrToMaterial = (mat, kind) => {
    const pbr = getMaterialMapSet(kind);
    if (!mat || !pbr) return;
    if (!mat.normalMap && pbr.normalMap) {
      mat.normalMap = pbr.normalMap;
      mat.normalScale = new THREE.Vector2(pbr.normalScale ?? 0.45, pbr.normalScale ?? 0.45);
    }
    if (!mat.roughnessMap && pbr.roughnessMap) {
      mat.roughnessMap = pbr.roughnessMap;
    }
  };
  torso.traverse((obj) => {
    if (!obj.isMesh || !obj.material) return;
    if (obj.material.map === textures.suit || obj.material.map === textures.sleeve) {
      applyPbrToMaterial(obj.material, suitMaterialKind);
    } else if (obj.material.map === textures.tie) {
      applyPbrToMaterial(obj.material, "tie-silk");
    }
  });
  hairPivot.traverse((obj) => {
    if (obj.isMesh && obj.material?.map === textures.hair) {
      applyPbrToMaterial(obj.material, "hair-strands");
    }
  });
  for (const ankle of [leftAnkle, rightAnkle]) {
    ankle.traverse((obj) => {
      if (obj.isMesh && obj.material?.map === textures.shoe) {
        applyPbrToMaterial(obj.material, "leather-shoe");
      }
    });
  }

  const faceTextures = { neutral: textures.face };
  const prop = createProp(rightHand, definition, modelPack);

  return {
    root,
    model,
    joints,
    leftHand,
    rightHand,
    prop,
    clothing,
    faceMesh: headMesh,
    faceTextures,
    faceAtlas: faceAtlas || null,
    serializedAssets: Boolean(modelPack || faceAtlas),
    renderedDefinition: definition,
    expression: "neutral",
    handPose: "fist"
  };
  } finally {
    activeBuildContext = prevBuildContext;
  }
}

const _glowGold = new THREE.Color("#ffd447");
const _glowCyan = new THREE.Color("#4ef2ff");
const _glowColor = new THREE.Color();

export function setSpecialReadyGlow(fighter, ready, time = 0) {
  if (!fighter) return;
  const pulse = 0.5 + 0.5 * Math.sin(time * 7.5);
  if (ready) {
    _glowColor.copy(_glowGold).lerp(_glowCyan, pulse);
  }
  const intensity = ready ? 0.45 + pulse * 0.35 : 0;

  for (const part of [fighter.leftHand, fighter.rightHand, fighter.prop]) {
    if (!part) continue;
    part.traverse((obj) => {
      if (!obj.isMesh) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const mat of mats) {
        if (!mat || !mat.emissive) continue;
        if (ready) {
          mat.emissive.copy(_glowColor);
          mat.emissiveIntensity = intensity;
        } else {
          mat.emissive.setHex(0x000000);
          mat.emissiveIntensity = 0;
        }
      }
    });
  }
}

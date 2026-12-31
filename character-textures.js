import * as THREE from "./vendor/three/three.module.min.js";
import { PixelSurface, hexToRgb, scaleRgb, mixRgb } from "./pixel-surface.js";

const clamp = THREE.MathUtils.clamp;

export const FIGHTER_EXPRESSIONS = ["neutral", "attack", "hit", "victory", "ko"];

const texturePixelCache = new Map();
let textureCacheHits = 0;
let textureCacheMisses = 0;

function createCanvasTextureFromBuffer(entry, repeat = null) {
  const { width, height, pixels } = entry;
  let canvas;
  if (typeof document !== "undefined" && typeof document.createElement === "function") {
    canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      const img = ctx.createImageData(width, height);
      img.data.set(pixels);
      ctx.putImageData(img, 0, 0);
    }
  } else {
    canvas = { width, height, data: pixels };
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  if (Array.isArray(repeat) && repeat.length >= 2) {
    texture.repeat.set(repeat[0], repeat[1]);
  }
  texture.userData.pixels = pixels;
  texture.needsUpdate = true;
  return texture;
}

function getCachedPixelTexture(cacheKey, buildSurface) {
  let entry = texturePixelCache.get(cacheKey);
  if (entry) {
    textureCacheHits += 1;
  } else {
    textureCacheMisses += 1;
    const surf = buildSurface();
    entry = {
      width: surf.width,
      height: surf.height,
      pixels: surf.data
    };
    texturePixelCache.set(cacheKey, entry);
  }
  return createCanvasTextureFromBuffer(entry);
}

export function clearTexturePixelCache() {
  texturePixelCache.clear();
  textureCacheHits = 0;
  textureCacheMisses = 0;
}

export function getTexturePixelCacheStats() {
  return {
    size: texturePixelCache.size,
    hits: textureCacheHits,
    misses: textureCacheMisses
  };
}

// Authentic 4x4 PS1 ordered Bayer dither matrix normalized to [-0.47, +0.47]
const BAYER_4X4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5]
];

function bayer4(x, y) {
  return BAYER_4X4[y & 3][x & 3] / 16 - 0.46875;
}

function hash2d(x, y) {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

export function getTrouserColor(definition) {
  if (definition.trousers) return definition.trousers;
  switch (definition.id) {
    case "meloni": return "#1e4b8f";
    case "salvini": return "#23324a";
    case "tajani": return "#1d2a44";
    case "renzi": return "#263042";
    case "calenda": return "#364050";
    case "schlein": return "#522848";
    case "conte": return "#1b2434";
    case "bonelli": return "#2c362e";
    default: return "#2f2c38";
  }
}

export function getFighterStyle(definition) {
  const id = definition.id;
  switch (id) {
    case "meloni":
      return {
        archetype: "powerBlazer",
        hasTie: false,
        blouseColor: "#f7f4ec",
        pendantColor: "#f2ca52",
        buttonColor: "#eac454",
        iris: [54, 148, 224],
        lipColor: [204, 86, 94],
        shoeColor: "#1d1a24",
        shoeStyle: "heel",
        widthScale: 0.90,
        legScale: 0.92,
        hipScale: 0.96,
        headScale: [0.80, 1.15, 0.90],
        jawTaper: 0.40,
        chinPush: 0.017,
        noseScale: 0.95,
        browDepth: 0.009,
        expressionStyle: "determined"
      };
    case "salvini":
      return {
        archetype: "felpa",
        hasTie: false,
        shirtColor: "#f2f0ea",
        zipperColor: "#c8d2dc",
        trimColor: "#1b4478",
        iris: [86, 60, 44],
        lipColor: [164, 96, 86],
        shoeColor: "#29201c",
        shoeStyle: "boot",
        widthScale: 1.09,
        legScale: 1.04,
        hipScale: 1.04,
        headScale: [0.87, 1.17, 0.93],
        jawTaper: 0.22,
        chinPush: 0.018,
        noseScale: 1.12,
        browDepth: 0.014,
        expressionStyle: "grit"
      };
    case "tajani":
      return {
        archetype: "diplomatSuit",
        hasTie: true,
        doubleBreasted: true,
        shirtColor: "#f7f5f0",
        buttonColor: "#202430",
        iris: [88, 126, 158],
        lipColor: [162, 96, 88],
        shoeColor: "#191820",
        shoeStyle: "oxford",
        widthScale: 1.04,
        legScale: 1.02,
        hipScale: 1.03,
        headScale: [0.85, 1.18, 0.92],
        jawTaper: 0.26,
        chinPush: 0.015,
        noseScale: 1.06,
        browDepth: 0.011,
        expressionStyle: "statesman"
      };
    case "renzi":
      return {
        archetype: "rolledShirt",
        hasTie: true,
        shirtColor: definition.suit || "#f4f1e8",
        beltColor: "#5c3924",
        buckleColor: "#d6dbe2",
        iris: [76, 52, 38],
        lipColor: [166, 94, 86],
        shoeColor: "#33221a",
        shoeStyle: "oxford",
        widthScale: 0.96,
        legScale: 0.97,
        hipScale: 0.96,
        headScale: [0.79, 1.19, 0.91],
        jawTaper: 0.44,
        chinPush: 0.025,
        noseScale: 1.04,
        browDepth: 0.011,
        expressionStyle: "smirk"
      };
    case "calenda":
      return {
        archetype: "openBlazer",
        hasTie: true,
        shirtColor: "#dce6f2",
        buttonColor: "#262a34",
        iris: [82, 64, 52],
        lipColor: [154, 90, 82],
        shoeColor: "#32241d",
        shoeStyle: "boot",
        widthScale: 1.11,
        legScale: 1.05,
        hipScale: 1.05,
        headScale: [0.88, 1.18, 0.93],
        jawTaper: 0.24,
        chinPush: 0.019,
        noseScale: 1.08,
        browDepth: 0.017,
        expressionStyle: "scowl"
      };
    case "schlein":
      return {
        archetype: "armocromiaCoat",
        hasTie: false,
        blouseColor: "#f0d058",
        scarfColor: "#ecc648",
        scarfAccent: "#48b692",
        buttonColor: "#e6c252",
        iris: [64, 44, 34],
        lipColor: [192, 88, 102],
        shoeColor: "#e8e0d2",
        shoeAccent: "#b35b91",
        shoeStyle: "sneaker",
        widthScale: 1.03,
        legScale: 0.96,
        hipScale: 0.98,
        headScale: [0.79, 1.20, 0.92],
        jawTaper: 0.36,
        chinPush: 0.018,
        noseScale: 1.48,
        browDepth: 0.011,
        expressionStyle: "warm"
      };
    case "conte":
      return {
        archetype: "bespokeSuit",
        hasTie: true,
        shirtColor: "#f7f5f0",
        pocketSquareColor: "#faf8f2",
        buttonColor: "#1b1c24",
        iris: [64, 48, 38],
        lipColor: [158, 92, 86],
        shoeColor: "#16151c",
        shoeStyle: "oxford",
        widthScale: 0.99,
        legScale: 0.98,
        hipScale: 0.98,
        headScale: [0.79, 1.20, 0.91],
        jawTaper: 0.38,
        chinPush: 0.018,
        noseScale: 1.04,
        browDepth: 0.014,
        expressionStyle: "suave"
      };
    case "bonelli":
      return {
        archetype: "corduroyJacket",
        hasTie: false,
        shirtColor: "#d9e3d4",
        scarfColor: "#368a52",
        scarfAccent: "#6ec47a",
        buttonColor: "#4a3828",
        iris: [76, 114, 74],
        lipColor: [156, 92, 84],
        shoeColor: "#38281e",
        shoeStyle: "boot",
        widthScale: 1.00,
        legScale: 1.00,
        hipScale: 1.00,
        headScale: [0.81, 1.18, 0.91],
        jawTaper: 0.34,
        chinPush: 0.016,
        noseScale: 1.06,
        browDepth: 0.012,
        expressionStyle: "earnest"
      };
    default:
      return {
        archetype: "bespokeSuit",
        hasTie: true,
        shirtColor: "#f4f1e8",
        buttonColor: "#202028",
        iris: [70, 48, 36],
        lipColor: [160, 92, 86],
        shoeColor: "#1c1a22",
        shoeStyle: "oxford",
        widthScale: 1.0,
        legScale: 1.0,
        hipScale: 1.0,
        headScale: [0.81, 1.18, 0.91],
        jawTaper: 0.34,
        chinPush: 0.017,
        noseScale: 1.0,
        browDepth: 0.011,
        expressionStyle: "determined"
      };
  }
}

/**
 * Paint a crisp 128x128 PS1 Tekken-3 / Metal Gear Solid caricature face texture
 * aligned to the front-projected head UVs:
 * - Front face spans x = [6..122], y = [6..122] (~116x116 dedicated face pixels!)
 * - Center axis: x = 64
 * - Eyes centered at x = 46 and x = 82, y = 52 (~18x10 px per eye!)
 * - Nose bridge/tip: y = 46..75
 * - Mouth: y = 86..96, x = 48..80
 * - Chin / beard: y = 98..120
 */
export function createFaceTexture(definition, expression = "neutral") {
  const cacheKey = `face|${definition.id ?? ""}|${definition.skin ?? ""}|${definition.hair ?? ""}|${definition.beard ? 1 : 0}|${expression}`;
  return getCachedPixelTexture(cacheKey, () => {
  const surf = new PixelSurface(128, 128);
  const style = getFighterStyle(definition);
  const id = definition.id;
  const skin = hexToRgb(definition.skin);
  const skinLit = scaleRgb(skin, 1.15, 8, 6, 4);
  const skinSpec = scaleRgb(skin, 1.24, 12, 9, 6);
  const skinMid = scaleRgb(skin, 0.86, 5, -3, -3);
  const skinShadow = scaleRgb(skin, 0.70, 6, -6, -6);
  const skinDeep = scaleRgb(skin, 0.50, 4, -8, -7);
  const blush = scaleRgb(skin, 0.94, 28, -8, -8);
  const hair = hexToRgb(definition.hair);
  const hairDark = scaleRgb(hair, 0.58);
  const hairLight = scaleRgb(hair, 1.24, 8, 7, 5);
  const silver = [212, 220, 232];
  const ink = [28, 20, 26];

  const isMeloni = id === "meloni";
  const isSalvini = id === "salvini";
  const isTajani = id === "tajani";
  const isRenzi = id === "renzi";
  const isCalenda = id === "calenda";
  const isSchlein = id === "schlein";
  const isConte = id === "conte";
  const isBonelli = id === "bonelli";

  surf.fill(skin);

  // 1. Clean graphic PS1 planar face shading + hairline + sideburns
  for (let y = 0; y < 128; y += 1) {
    for (let x = 0; x < 128; x += 1) {
      const dx = Math.abs(x - 64);
      const d = bayer4(x, y);

      // Keep outer margin (back-of-head compressed strip x < 7 or x > 120) clean skin/hair
      if (x < 7 || x > 120) {
        if (y < 62) {
          surf.blendPixel(x, y, hairDark, 0.92);
        } else {
          surf.blendPixel(x, y, skinShadow, 0.65);
        }
        continue;
      }

      // Character-specific hairline contour
      let hairlineY = 20;
      if (isTajani) {
        // High mature receding temples
        hairlineY = 26 + Math.max(0, 18 - Math.abs(dx - 28)) * 0.42;
      } else if (isConte) {
        // Immaculate sleek widow's peak
        hairlineY = 21 - Math.max(0, 14 - dx) * 0.25 + Math.max(0, dx - 24) * 0.24;
      } else if (isMeloni) {
        // Side-parted blonde hairline sweeping lower on viewer's right
        const sweep = (x - 42) * 0.14;
        hairlineY = 20 + clamp(sweep, -3, 10) + Math.max(0, dx - 34) * 0.22;
      } else if (isSalvini) {
        // Slightly receded broad forehead
        hairlineY = 23 + Math.max(0, 14 - Math.abs(dx - 26)) * 0.30;
      } else if (isSchlein) {
        // Rich framing curly hairline
        hairlineY = 22 + Math.sin(x * 0.28) * 1.8 + Math.max(0, dx - 30) * 0.28;
      } else {
        hairlineY = 21 + Math.max(0, dx - 28) * 0.22;
      }

      if (y < hairlineY) {
        const strandPhase = Math.sin(x * 0.45 + y * 0.08);
        const strand = 1.0 + strandPhase * 0.09 + d * 0.05;
        const templeBlend = (isConte || isTajani || isBonelli || isCalenda)
          ? clamp((dx - 32) / 14, 0, 1) * clamp((y - (hairlineY - 16)) / 12, 0, 1)
          : 0;
        const baseH = templeBlend > 0
          ? mixRgb(hair, silver, templeBlend * (isTajani ? 0.65 : 0.48))
          : hair;
        const alpha = clamp((hairlineY - y) / 2.6, 0, 1);
        surf.blendPixel(x, y, scaleRgb(baseH, strand), alpha);
        continue;
      }

      // Crisp hairline cast shadow on upper forehead
      if (y < hairlineY + 4 && dx < 46) {
        const sh = (1 - (y - hairlineY) / 4) * 0.32;
        surf.blendPixel(x, y, skinShadow, sh);
      }

      // Sculpted sideburns (x in [7..18] and [110..120])
      const sideburnBottom = isSalvini ? 82 : isBonelli ? 76 : isCalenda ? 70 : isMeloni || isSchlein ? 62 : 64;
      if (dx >= 46 && dx <= 57 && y >= hairlineY && y <= sideburnBottom) {
        const sbEdge = clamp((dx - 45) / 5, 0, 1);
        const sbCol = (isConte || isTajani || isBonelli) ? mixRgb(hair, silver, isTajani ? 0.65 : 0.35) : hair;
        const strand = x % 2 === 0 ? 0.88 : 1.08;
        surf.blendPixel(x, y, scaleRgb(sbCol, strand), sbEdge * (isMeloni || isSchlein ? 0.55 : 0.88));
      }

      // Graphic PS1 side-plane shading (temples & outer jaw planes)
      if (dx > 38) {
        const sideT = clamp((dx - 38) / 20, 0, 1);
        const stepped = sideT > 0.55 ? 0.62 : sideT * 0.92;
        surf.blendPixel(x, y, skinShadow, clamp(stepped + d * 0.06, 0, 0.72));
      }

      // Under-chin & jaw AO shadow
      if (y > 106) {
        const jawT = clamp((y - 106) / 18, 0, 1);
        surf.blendPixel(x, y, skinDeep, clamp(jawT * 0.82 + d * 0.06, 0, 0.90));
      }

      // Forehead planar key highlight
      if (y >= 26 && y <= 39 && dx < 28) {
        const fLit = (1 - dx / 28) * (1 - Math.abs(y - 32.5) / 7);
        if (fLit > 0.25) {
          surf.blendPixel(x, y, skinLit, clamp(fLit * 0.45 + d * 0.04, 0, 0.52));
        }
      }
    }
  }

  // 2. Planar cheekbone highlights, sub-cheek hollow, & warm arcade blush
  for (const s of [-1, 1]) {
    // High zygomatic highlight plane
    surf.fillPolygon(
      [
        [64 + s * 20, 62],
        [64 + s * 36, 60],
        [64 + s * 34, 72],
        [64 + s * 18, 71]
      ],
      skinLit,
      0.38
    );
    // Warm cheek blush (stronger for Meloni, Schlein, KO/hit states)
    const blushA = expression === "ko" || expression === "hit"
      ? 0.38
      : (isMeloni || isSchlein ? 0.32 : 0.18);
    surf.blendEllipse(64 + s * 26, 68, 10, 6.5, blush, blushA, 1.5);
    // Sculpted sub-cheek / jaw plane shadow (classic MGS/Tekken 3 cheek hollow)
    surf.blendEllipse(64 + s * 36, 84, 12, 14, skinMid, isRenzi || isConte || isMeloni ? 0.34 : 0.24, 1.4);
    // Soft sculpted jawline shadow (no harsh scratch line)
    surf.blendEllipse(64 + s * 30, 102, 13, 8, skinShadow, 0.36, 1.5);
  }

  // 3. Character-specific forehead & expression creases
  if (isCalenda || isTajani || isSalvini || expression === "attack") {
    const fAlpha = isCalenda ? 0.62 : isTajani ? 0.50 : 0.38;
    surf.drawSegment(45, 31, 83, 31, 0.7, skinShadow, fAlpha);
    surf.drawSegment(50, 27, 78, 27, 0.6, skinShadow, fAlpha * 0.75);
  }
  if (isCalenda || expression === "attack" || expression === "hit") {
    // Vertical glabella furrow ("11" frown lines between brows)
    surf.drawSegment(61, 36, 61, 44, 0.85, skinDeep, 0.72);
    surf.drawSegment(67, 36, 67, 44, 0.85, skinDeep, 0.72);
  }

  // 4. Sculpted Nose — high-contrast PS1 bridge, side shadow, nostrils & tip catchlight
  const noseW = isSchlein ? 4.8 : isSalvini ? 4.6 : isMeloni ? 3.2 : 3.8;
  const noseTipY = isSchlein ? 76 : 74;
  // Left & right nose side-planes (asymmetric key light from upper-left so nose pops in 3D!)
  surf.fillPolygon(
    [[64 - noseW, 47], [64, 47], [64, noseTipY], [64 - noseW - 2.5, noseTipY - 1]],
    skinLit,
    0.26
  );
  surf.fillPolygon(
    [[64, 47], [64 + noseW, 47], [64 + noseW + 3, noseTipY - 1], [64, noseTipY]],
    skinShadow,
    0.44
  );
  // Crisp highlight down nose ridge + nose tip specular dot
  surf.drawSegment(63.2, 48, 63.2, noseTipY - 2, isSchlein ? 1.8 : 1.4, skinLit, 0.88);
  surf.fillEllipse(63.5, noseTipY - 2, noseW * 0.65, 2.5, skinSpec, 0.75);
  // Crisp nostrils & under-nose cast shadow
  surf.fillPolygon(
    [[64 - noseW - 2.5, noseTipY], [64 + noseW + 2.5, noseTipY], [64 + noseW, noseTipY + 4], [64 - noseW, noseTipY + 4]],
    skinShadow,
    0.72
  );
  for (const s of [-1, 1]) {
    surf.fillEllipse(64 + s * (noseW * 0.78), noseTipY + 1.2, 2.1, 1.3, skinDeep, 0.94);
    // Subtle alar wing highlight
    surf.drawSegment(64 + s * (noseW + 1.5), noseTipY - 3, 64 + s * (noseW + 2.5), noseTipY + 1, 0.7, skinShadow, 0.68);
  }

  // Nasolabial folds (crisp for Tajani/Calenda, subtle/clean for Meloni/Schlein)
  const foldA = isTajani || isCalenda ? 0.56 : isRenzi ? 0.44 : isMeloni || isSchlein ? 0.16 : 0.36;
  for (const s of [-1, 1]) {
    surf.drawQuadCurve(
      64 + s * (noseW + 3.5), noseTipY - 1,
      64 + s * 16, noseTipY + 6,
      64 + s * 19, 91,
      0.7,
      skinShadow,
      foldA
    );
  }

  // 5. Crisp, Unmistakable PS1 Eyes & Expressive Eyebrows (x = 46 & x = 82, y = 52)
  const iris = style.iris;
  const irisDark = scaleRgb(iris, 0.52);
  const irisBright = scaleRgb(iris, 1.38, 16, 18, 22);
  const browColor = isMeloni
    ? scaleRgb(hair, 0.56)
    : isTajani
      ? mixRgb(hair, silver, 0.62)
      : hairDark;

  for (const s of [-1, 1]) {
    const ex = 64 + s * 18; // 46 and 82
    const ey = 52;

    // Sculpted orbital socket shadow around eye
    surf.blendEllipse(ex, ey - 2, 12.5, 8.5, skinShadow, 0.58, 1.35);
    surf.blendEllipse(ex - s * 5, ey - 3, 6.5, 5.5, skinDeep, 0.40, 1.4);

    if (expression === "hit") {
      // Squeezed-shut "> <" wincing eyes!
      const innerX = ex - s * 7;
      const outerX = ex + s * 8;
      surf.drawSegment(outerX, ey - 5, innerX, ey, 1.5, ink, 0.98);
      surf.drawSegment(innerX, ey, outerX, ey + 5, 1.5, ink, 0.98);
      surf.drawSegment(outerX, ey - 3, innerX + s * 2, ey, 0.7, skinDeep, 0.7);
    } else if (expression === "ko") {
      // Classic arcade dazed "X" / dizzy eyes!
      surf.fillEllipse(ex, ey, 8.5, 5.2, [238, 232, 224], 0.90);
      surf.drawSegment(ex - 5, ey - 4, ex + 5, ey + 4, 1.35, ink, 0.96);
      surf.drawSegment(ex + 5, ey - 4, ex - 5, ey + 4, 1.35, ink, 0.96);
      surf.drawSegment(ex - 8, ey - 5, ex + 8, ey - 5, 1.1, ink, 0.92);
    } else {
      // Crisp almond eye shape (~18x10 px!)
      const eyeHalfW = isMeloni || isSchlein ? 9.2 : 8.5;
      const eyeTopH = expression === "attack"
        ? 3.4
        : isMeloni || isSchlein
          ? 5.4
          : isCalenda
            ? 3.8
            : 4.5;
      const eyeBotH = isMeloni || isSchlein ? 4.4 : 3.8;
      const scleraPoly = [
        [ex - s * eyeHalfW, ey + 0.5],
        [ex - s * (eyeHalfW * 0.45), ey - eyeTopH],
        [ex + s * (eyeHalfW * 0.45), ey - eyeTopH],
        [ex + s * eyeHalfW, ey - (isMeloni || isSchlein ? 0.8 : 0)],
        [ex + s * (eyeHalfW * 0.45), ey + eyeBotH],
        [ex - s * (eyeHalfW * 0.45), ey + eyeBotH]
      ];
      // Clean white sclera
      surf.fillPolygon(scleraPoly, [246, 243, 236], 0.98);
      // Soft upper-lid cast shadow along top strip of sclera
      surf.fillPolygon(
        [
          [ex - s * eyeHalfW, ey + 0.5],
          [ex - s * (eyeHalfW * 0.45), ey - eyeTopH],
          [ex + s * (eyeHalfW * 0.45), ey - eyeTopH],
          [ex + s * eyeHalfW, ey - 0.5],
          [ex + s * (eyeHalfW * 0.45), ey - eyeTopH + 2.2],
          [ex - s * (eyeHalfW * 0.45), ey - eyeTopH + 2.2]
        ],
        [184, 178, 178],
        0.58
      );

      // Vivid multi-layer iris + dark limbal ring + centered pupil + bright catchlight!
      const irisRx = isMeloni || isSchlein ? 4.4 : 4.0;
      const irisRy = Math.min(eyeTopH + eyeBotH - 2.6, isMeloni || isSchlein ? 4.5 : 4.0);
      const iy = ey + 0.3;
      surf.fillEllipse(ex, iy, irisRx, irisRy, irisDark, 0.98);
      surf.fillEllipse(ex, iy + 0.3, irisRx - 1.0, irisRy - 0.9, iris, 1.0);
      // Bright lower iris crescent (makes Meloni's blue eyes & others shine!)
      surf.fillEllipse(ex, iy + 1.5, irisRx - 1.6, Math.max(1.2, irisRy - 2.3), irisBright, 0.92);
      // Crisp deep black pupil (smaller than iris so the colored iris ring is super clear!)
      surf.fillEllipse(ex, iy, 1.85, 1.9, [16, 12, 20], 1.0);
      // Crisp white arcade catchlight (upper-left!)
      surf.fillRect(ex - 2.2, iy - 2.2, 2, 2, [255, 255, 250], 0.98);
      surf.blendPixel(ex + 1.5, iy + 1.5, [255, 250, 240], 0.65);

      // Bold graphic upper lash / eyeliner
      const wingLift = isMeloni || isSchlein ? -2.4 : -0.6;
      const lashThick = isMeloni || isSchlein ? 1.45 : 1.15;
      surf.drawQuadCurve(
        ex - s * (eyeHalfW + 0.5), ey + 0.5,
        ex, ey - eyeTopH - 1.2,
        ex + s * (eyeHalfW + (isMeloni || isSchlein ? 2.5 : 0.8)), ey + wingLift,
        lashThick,
        ink,
        0.98
      );
      // Upper eyelid fold crease
      surf.drawQuadCurve(
        ex - s * (eyeHalfW - 1), ey - eyeTopH - 2.2,
        ex, ey - eyeTopH - 3.6,
        ex + s * (eyeHalfW - 0.5), ey - eyeTopH - 1.8,
        0.55,
        skinDeep,
        0.55
      );
      // Clean lower lash & lower-lid highlight
      surf.drawQuadCurve(
        ex - s * (eyeHalfW - 1.5), ey + eyeBotH,
        ex, ey + eyeBotH + 1.0,
        ex + s * (eyeHalfW - 1), ey + eyeBotH - 0.4,
        0.6,
        skinDeep,
        0.65
      );
      surf.drawSegment(ex - 5, ey + eyeBotH + 2.4, ex + 5, ey + eyeBotH + 2.4, 0.6, skinLit, 0.48);
    }

    // Character-specific expressive eyebrows (y ~ 36..44)
    let bxIn = 64 + s * 7.5;
    let bxMid = 64 + s * 18.5;
    let bxOut = 64 + s * 29.5;
    let byIn = 42;
    let byMid = 39.5;
    let byOut = 42;
    let browThick = 2.0;

    if (isConte) {
      // Iconic dramatic high arched eyebrows
      byIn = 42; byMid = 36.2; byOut = 40.5; browThick = 2.2;
    } else if (isCalenda) {
      // Heavy furrowed authoritative brows
      byIn = 44.5; byMid = 40.5; byOut = 39.5; browThick = 2.6;
    } else if (isMeloni) {
      // Crisp sculpted determined angled brows
      byIn = 42.5; byMid = 38.2; byOut = 40.2; browThick = 1.65;
    } else if (isSchlein) {
      // Expressive full arched dark brows
      byIn = 41.5; byMid = 38.0; byOut = 40.8; browThick = 1.95;
    } else if (isTajani) {
      // Thick distinguished silver statesman brows
      byIn = 41.0; byMid = 38.5; byOut = 41.8; browThick = 2.4;
    } else if (isSalvini) {
      // Bold thick rugged brows
      byIn = 43.0; byMid = 39.5; byOut = 41.0; browThick = 2.5;
    } else if (isRenzi) {
      // Lively raised playful brows
      byIn = 40.5; byMid = 37.5; byOut = 40.0; browThick = 1.9;
    } else if (isBonelli) {
      // Earnest slightly upturned inner brows
      byIn = 39.5; byMid = 38.5; byOut = 41.8; browThick = 2.1;
    }

    // Dynamic expression brow offsets
    if (expression === "attack") {
      byIn += 4.2;
      byMid += 0.5;
      byOut -= 2.2;
    } else if (expression === "hit") {
      byIn -= 2.5;
      byMid -= 0.5;
      byOut += 2.5;
    } else if (expression === "victory") {
      byIn -= 1.8;
      byMid -= 2.4;
      byOut -= 1.0;
    } else if (expression === "ko") {
      byIn -= 1.5;
      byOut += 3.0;
    }

    surf.drawSegment(bxIn, byIn, bxMid, byMid, browThick, browColor, 0.98);
    surf.drawSegment(bxMid, byMid, bxOut, byOut, browThick * 0.72, browColor, 0.94);
    // Subtle brow highlight along top edge
    surf.drawSegment(bxIn, byIn - 2.2, bxMid, byMid - 2.2, 0.65, skinLit, 0.36);
  }

  // 6. Sculpted Philtrum, Mouth & Dynamic Expressions (y = 84..99)
  surf.drawSegment(62.5, 77, 62.5, 84, 0.65, skinLit, 0.42);
  surf.drawSegment(65.5, 77, 65.5, 84, 0.65, skinShadow, 0.42);

  const lipUp = style.lipColor;
  const lipLow = scaleRgb(lipUp, 1.18, 12, 8, 6);
  const mouthDark = [58, 22, 28];
  const teeth = [246, 242, 234];

  if (expression === "attack") {
    // Fierce arcade battle-cry open shouting mouth with upper & lower teeth!
    surf.fillPolygon(
      [[50, 88], [58, 84], [70, 84], [78, 88], [75, 97], [64, 99], [53, 97]],
      mouthDark,
      0.98
    );
    surf.fillRect(54, 85, 20, 4, teeth, 0.98);
    surf.fillRect(56, 94, 16, 3, teeth, 0.94);
    surf.strokePolyline([[50, 88], [58, 84], [70, 84], [78, 88], [75, 97], [64, 99], [53, 97]], 0.95, lipUp, 0.95, true);
  } else if (expression === "hit") {
    // Grimacing shocked O / grit mouth
    surf.fillEllipse(64, 91, 9.5, 5.8, mouthDark, 0.98);
    surf.fillRect(57, 87, 14, 3, teeth, 0.94);
    surf.drawQuadCurve(54, 89, 64, 84, 74, 89, 1.0, lipUp, 0.92);
    surf.drawQuadCurve(55, 95, 64, 98, 73, 95, 1.0, lipLow, 0.88);
  } else if (expression === "ko") {
    // Slack open dazed mouth
    surf.fillEllipse(64, 92, 7.5, 5.5, mouthDark, 0.96);
    surf.fillEllipse(64, 95, 4.5, 2.2, [196, 92, 98], 0.88);
    surf.drawQuadCurve(56, 90, 64, 86, 72, 90, 0.9, lipUp, 0.9);
  } else if (expression === "victory" || isRenzi) {
    // Big charismatic Italian politician toothy grin! (Renzi has it by default!)
    const wide = expression === "victory" ? 16 : 15;
    const rightLift = isRenzi && expression === "neutral" ? -2.8 : -2.2;
    const leftLift = isRenzi && expression === "neutral" ? -0.8 : -2.2;
    surf.fillPolygon(
      [
        [64 - wide, 88 + leftLift],
        [64, 86.5],
        [64 + wide, 88 + rightLift],
        [64 + wide * 0.72, 94.5 + rightLift * 0.4],
        [64, 95.8],
        [64 - wide * 0.72, 94.5 + leftLift * 0.4]
      ],
      teeth,
      0.98
    );
    surf.drawQuadCurve(64 - wide, 88 + leftLift, 64, 86, 64 + wide, 88 + rightLift, 1.15, lipUp, 0.96);
    surf.drawQuadCurve(64 - wide + 2, 94.5, 64, 96.8, 64 + wide - 2, 94.5 + rightLift * 0.3, 1.25, lipLow, 0.92);
    surf.drawSegment(64 - wide, 88 + leftLift, 64 + wide, 88 + rightLift, 0.6, mouthDark, 0.85);
  } else {
    // Character-specific neutral expression
    const mouthW = isSchlein ? 14.5 : isMeloni ? 12.5 : isConte ? 13.5 : 13.0;
    const liftL = isConte ? -0.4 : isSchlein ? -1.8 : isTajani ? -1.2 : isCalenda ? 1.4 : 0.2;
    const liftR = isConte ? -2.2 : isSchlein ? -1.8 : isTajani ? -1.4 : isCalenda ? 1.4 : -0.3;

    // Upper lip cupid's bow
    surf.drawQuadCurve(64 - mouthW, 89 + liftL, 61, 86.4, 64, 87.6, isMeloni || isSchlein ? 1.35 : 1.05, lipUp, 0.95);
    surf.drawQuadCurve(64, 87.6, 67, 86.4, 64 + mouthW, 89 + liftR, isMeloni || isSchlein ? 1.35 : 1.05, lipUp, 0.95);
    // Crisp parting line
    surf.drawSegment(64 - mouthW - 0.8, 89.2 + liftL, 64, 89.2, 0.75, mouthDark, 0.96);
    surf.drawSegment(64, 89.2, 64 + mouthW + 0.8, 89.2 + liftR, 0.75, mouthDark, 0.96);
    // Subtle smile tooth peek for Schlein / Tajani
    if (isSchlein || isTajani) {
      surf.drawSegment(57, 89.6, 71, 89.6, 0.75, teeth, 0.82);
    }
    // Lower lip + glossy catchlight
    surf.drawQuadCurve(64 - mouthW * 0.78, 92.2, 64, 93.8, 64 + mouthW * 0.78, 92.2 + liftR * 0.3, isMeloni || isSchlein ? 1.55 : 1.2, lipLow, 0.90);
    surf.drawSegment(60, 92.5, 68, 92.5, 0.65, skinSpec, 0.45);
  }

  // Chin crease & highlight
  surf.drawQuadCurve(56, 99.5, 64, 100.8, 72, 99.5, 0.9, skinDeep, 0.58);
  surf.fillEllipse(64, 106, 7.5, 3.8, skinLit, 0.36);

  // 7. Signature Facial Hair (sculpted directional PS1 beards — zero static noise!)
  if (definition.beard) {
    const darkB = scaleRgb(hair, 0.64);
    const midB = scaleRgb(hair, 0.88);
    const salt = mixRgb(hair, [202, 208, 218], 0.58);
    for (let y = 72; y <= 125; y += 1) {
      for (let x = 14; x <= 114; x += 1) {
        const dx = Math.abs(x - 64);
        // Natural curved beard cheek-line rising smoothly toward sideburns
        const cheekLineY = 85 - Math.pow(clamp((dx - 16) / 30, 0, 1), 1.5) * 14;
        const inJaw = y >= 90 && dx <= 47 - Math.max(0, y - 98) * 0.65;
        const inCheek = y >= cheekLineY && y < 90 && dx >= 16 && dx <= 48;
        const inMustache = y >= 78 && y <= 87 && dx <= 18 - Math.max(0, 81 - y) * 1.4;
        const inSoulPatch = y >= 94 && y <= 104 && dx <= 8;
        if (!(inJaw || inCheek || inMustache || inSoulPatch)) continue;
        const mouthHalfH = expression === "attack" || expression === "hit" ? 6.5 : 4.2;
        if (Math.abs(y - 90.5) <= mouthHalfH && dx <= 13.5) continue;

        const edgeSoft = inCheek && y < cheekLineY + 4 ? clamp((y - cheekLineY) / 4, 0, 1) : 1;
        // Directional vertical beard hair strands + chin salt-and-pepper streaks
        const strand = ((x * 3 + Math.floor(y / 3)) % 5);
        const chinSilver = (y > 96 && dx < 18 && strand === 0) || (dx > 34 && strand === 1);
        const underJawDark = y > 108 ? 0.78 : 1.0;
        const tone = chinSilver ? salt : strand === 2 ? midB : darkB;
        surf.blendPixel(x, y, scaleRgb(tone, underJawDark), edgeSoft * 0.90);
      }
    }
  } else if (isBonelli) {
    // Cohesive trimmed salt-and-pepper eco-beard & mustache
    const darkB = scaleRgb(hair, 0.70);
    const salt = mixRgb(hair, [196, 204, 214], 0.56);
    for (let y = 78; y <= 122; y += 1) {
      for (let x = 20; x <= 108; x += 1) {
        const dx = Math.abs(x - 64);
        const cheekLineY = 90 - clamp((dx - 20) / 22, 0, 1) * 10;
        const inJaw = y >= 93 && dx <= 40 - Math.max(0, y - 101) * 0.75;
        const inSide = y >= cheekLineY && y < 93 && dx >= 20 && dx <= 42;
        const inMustache = y >= 79 && y <= 86.5 && dx <= 16;
        if (!(inJaw || inSide || inMustache)) continue;
        const mouthHalfH = expression === "attack" || expression === "hit" ? 6.2 : 3.8;
        if (Math.abs(y - 90.5) <= mouthHalfH && dx <= 13) continue;
        const strand = (x * 2 + Math.floor(y / 3)) % 4;
        const isSilver = (y > 97 && dx < 16 && strand === 0) || (dx > 30 && strand === 3);
        const soft = inSide && y < cheekLineY + 4 ? clamp((y - cheekLineY) / 4, 0, 1) : 1;
        surf.blendPixel(x, y, isSilver ? salt : darkB, soft * (strand === 1 ? 0.62 : 0.78));
      }
    }
  } else if (isCalenda) {
    // Subtle cohesive 5-o'clock jaw stubble
    const stubble = scaleRgb(hair, 0.76);
    for (let y = 82; y <= 120; y += 1) {
      for (let x = 24; x <= 104; x += 1) {
        const dx = Math.abs(x - 64);
        if (dx > 39 - Math.max(0, y - 100) * 0.72) continue;
        if (Math.abs(y - 90.5) <= 4.8 && dx <= 14.5) continue;
        const n = hash2d(x * 1.4, y * 1.4);
        const alpha = (0.14 + 0.14 * n) * clamp((y - 82) / 6, 0, 1);
        surf.blendPixel(x, y, stubble, alpha);
      }
    }
  }

  return surf;
  });
}

export function createSuitTexture(suitColor, accentColor, options = {}) {
  const pinstripe = options.pinstripe !== false;
  const cacheKey = `suit|${suitColor ?? ""}|${accentColor ?? ""}|${options.buttonColor ?? ""}|${pinstripe ? 1 : 0}|${options.buttons ? 1 : 0}|${options.doubleBreasted ? 1 : 0}`;
  return getCachedPixelTexture(cacheKey, () => {
  const surf = new PixelSurface(128, 128);
  const base = hexToRgb(suitColor);
  const dark = scaleRgb(base, 0.74);
  const deep = scaleRgb(base, 0.56);
  const stripe = scaleRgb(base, 1.22, 10, 10, 14);
  const sheen = scaleRgb(base, 1.14, 8, 8, 10);
  const btnCol = options.buttonColor ? hexToRgb(options.buttonColor) : [26, 24, 30];
  const btnHi = scaleRgb(btnCol, 1.7, 36, 36, 36);

  surf.fill(base);
  for (let y = 0; y < 128; y += 1) {
    for (let x = 0; x < 128; x += 1) {
      const d = bayer4(x, y);
      if (pinstripe && x % 8 === 0) {
        surf.blendPixel(x, y, stripe, 0.46);
      } else if ((x + y) % 4 === 0) {
        surf.blendPixel(x, y, dark, 0.12);
      } else if ((x + y) % 4 === 2) {
        surf.blendPixel(x, y, sheen, 0.07);
      }
      if (x === 44 || x === 84) {
        surf.blendPixel(x, y, deep, 0.34);
        surf.blendPixel(x + 1, y, sheen, 0.18);
      }
      if (y > 110) {
        const hemT = (y - 110) / 18;
        surf.blendPixel(x, y, deep, clamp(hemT * 0.48 + d * 0.06, 0, 0.62));
      } else if (y < 22) {
        const topT = (22 - y) / 22;
        surf.blendPixel(x, y, sheen, clamp(topT * 0.24 + d * 0.05, 0, 0.34));
      }
    }
  }

  if (options.buttons) {
    surf.drawSegment(64, 70, 64, 126, 0.6, deep, 0.58);
    surf.drawSegment(65, 70, 65, 126, 0.45, sheen, 0.26);
    const cols = options.doubleBreasted ? [56, 72] : [64];
    for (const bx of cols) {
      for (const by of [86, 105]) {
        surf.fillEllipse(bx, by + 1, 3.6, 3.6, deep, 0.55);
        surf.fillEllipse(bx, by, 2.9, 2.9, btnCol, 0.98);
        surf.blendPixel(bx - 1, by - 1, btnHi, 0.95);
      }
    }
    // Tailored breast welt pocket on left chest
    surf.drawSegment(40, 44, 54, 45, 0.85, deep, 0.72);
    surf.drawSegment(40, 43, 54, 44, 0.5, sheen, 0.55);
  }

  if (accentColor) {
    const acc = hexToRgb(accentColor);
    surf.drawSegment(0, 124, 127, 124, 0.9, acc, 0.40);
  }

  return surf;
  });
}

export function createFelpaTexture(baseColor, trimColor = "#1b4478", options = {}) {
  const cacheKey = `felpa|${baseColor ?? ""}|${trimColor ?? ""}|${options.frontZip ? 1 : 0}`;
  return getCachedPixelTexture(cacheKey, () => {
  const surf = new PixelSurface(128, 128);
  const base = hexToRgb(baseColor);
  const dark = scaleRgb(base, 0.76);
  const deep = scaleRgb(base, 0.58);
  const light = scaleRgb(base, 1.16, 8, 8, 10);
  const trim = hexToRgb(trimColor);
  const zip = [212, 220, 228];

  surf.fill(base);
  for (let y = 0; y < 128; y += 1) {
    for (let x = 0; x < 128; x += 1) {
      const d = bayer4(x, y);
      // Soft cotton fleece micro-heather
      if ((x + y) % 2 === 0) surf.blendPixel(x, y, dark, 0.09);
      if (y > 112) {
        // Ribbed sweatshirt waistband cuff
        surf.blendPixel(x, y, x % 3 === 0 ? deep : trim, 0.72);
      } else if (y < 18) {
        surf.blendPixel(x, y, light, ((18 - y) / 18) * 0.22);
      }
      // Raglan shoulder seam
      if (Math.abs(Math.abs(x - 64) - (16 + y * 0.45)) < 1.3 && y < 56) {
        surf.blendPixel(x, y, deep, 0.45);
      }
      if (d > 0.3 && y > 96 && y <= 112) {
        surf.blendPixel(x, y, dark, 0.14);
      }
    }
  }

  if (options.frontZip) {
    // Crisp metallic center zipper + placket
    surf.fillRect(61, 0, 7, 128, trim, 0.75);
    for (let y = 0; y < 128; y += 3) {
      surf.fillRect(63, y, 2, 2, zip, 0.92);
    }
    // Kangaroo hand-warmer pocket seams
    surf.drawSegment(40, 86, 58, 86, 0.9, deep, 0.65);
    surf.drawSegment(70, 86, 88, 86, 0.9, deep, 0.65);
    surf.drawSegment(36, 110, 40, 86, 0.9, deep, 0.65);
    surf.drawSegment(92, 110, 88, 86, 0.9, deep, 0.65);
    // Subtle chest emblem patch (Italian/Lega style geometric badge)
    surf.fillRect(42, 40, 12, 8, [238, 232, 218], 0.85);
    surf.fillRect(44, 42, 8, 4, trim, 0.92);
  }

  return surf;
  });
}

export function createCorduroyTexture(baseColor, accentColor = null) {
  const cacheKey = `corduroy|${baseColor ?? ""}|${accentColor ?? ""}`;
  return getCachedPixelTexture(cacheKey, () => {
  const surf = new PixelSurface(128, 128);
  const base = hexToRgb(baseColor);
  const waleLight = scaleRgb(base, 1.18, 6, 8, 4);
  const waleDark = scaleRgb(base, 0.72);
  const deep = scaleRgb(base, 0.54);

  surf.fill(base);
  for (let y = 0; y < 128; y += 1) {
    for (let x = 0; x < 128; x += 1) {
      const mod = x % 4;
      if (mod === 0) surf.blendPixel(x, y, waleDark, 0.58);
      else if (mod === 2) surf.blendPixel(x, y, waleLight, 0.34);
      if (y > 112) surf.blendPixel(x, y, deep, ((y - 112) / 16) * 0.52);
    }
  }
  if (accentColor) {
    surf.drawSegment(42, 44, 54, 45, 0.9, deep, 0.72);
    surf.drawSegment(64, 72, 64, 126, 0.7, deep, 0.55);
    for (const by of [86, 105]) {
      surf.fillEllipse(64, by, 3.0, 3.0, [74, 54, 38], 0.96);
      surf.blendPixel(63, by - 1, [164, 134, 96], 0.92);
    }
  }
  return surf;
  });
}

export function createScarfTexture(mainColor, accentColor) {
  const cacheKey = `scarf|${mainColor ?? ""}|${accentColor ?? ""}`;
  return getCachedPixelTexture(cacheKey, () => {
  const surf = new PixelSurface(128, 128);
  const base = hexToRgb(mainColor);
  const dark = scaleRgb(base, 0.72);
  const acc = hexToRgb(accentColor || mainColor);
  const light = scaleRgb(base, 1.24, 10, 10, 8);

  surf.fill(base);
  for (let y = 0; y < 128; y += 1) {
    for (let x = 0; x < 128; x += 1) {
      const band = y % 16;
      if (band < 3) surf.blendPixel(x, y, acc, 0.72);
      else if (band === 4 || band === 12) surf.blendPixel(x, y, dark, 0.45);
      if ((x + y) % 3 === 0) surf.blendPixel(x, y, light, 0.16);
      if (x % 4 === 0) surf.blendPixel(x, y, dark, 0.22);
    }
  }
  return surf;
  });
}

export function createTieTexture(tieColor, accentColor, pattern = "regimental") {
  const cacheKey = `tie|${tieColor ?? ""}|${accentColor ?? ""}|${pattern}`;
  return getCachedPixelTexture(cacheKey, () => {
  const surf = new PixelSurface(128, 128);
  const base = hexToRgb(tieColor);
  const dark = scaleRgb(base, 0.68);
  const light = scaleRgb(base, 1.28, 14, 14, 14);
  const acc = accentColor ? hexToRgb(accentColor) : light;

  surf.fill(base);
  for (let y = 0; y < 128; y += 1) {
    for (let x = 0; x < 128; x += 1) {
      const d = bayer4(x, y);
      if (pattern === "dots") {
        const gx = x % 10;
        const gy = (y + Math.floor(x / 10) * 5) % 10;
        if (Math.hypot(gx - 5, gy - 5) <= 1.7) {
          surf.blendPixel(x, y, mixRgb(light, acc, 0.55), 0.82);
        } else if ((x + y) % 2 === 0) {
          surf.blendPixel(x, y, dark, 0.12);
        }
      } else if (pattern === "jacquard") {
        const diamond = Math.abs((x % 12) - 6) + Math.abs((y % 12) - 6);
        if (diamond <= 2) surf.blendPixel(x, y, mixRgb(light, acc, 0.5), 0.56);
        else if (diamond === 5) surf.blendPixel(x, y, dark, 0.36);
      } else {
        const diag = (x + y) % 14;
        if (diag < 2) surf.blendPixel(x, y, mixRgb(light, acc, 0.55), 0.72);
        else if (diag === 3) surf.blendPixel(x, y, dark, 0.44);
        else if (diag === 8) surf.blendPixel(x, y, light, 0.25);
        else if ((x + y) % 2 === 0) surf.blendPixel(x, y, dark, 0.12);
      }
      const centerGlow = Math.max(0, 1 - Math.abs(x - 64) / 28);
      if (centerGlow > 0) {
        surf.blendPixel(x, y, light, clamp(centerGlow * 0.24 + d * 0.04, 0, 0.32));
      }
      if (y < 18) surf.blendPixel(x, y, dark, ((18 - y) / 18) * 0.45);
    }
  }
  return surf;
  });
}

export function createTrouserTexture(trouserColor) {
  const cacheKey = `trouser|${trouserColor ?? ""}`;
  return getCachedPixelTexture(cacheKey, () => {
  const surf = new PixelSurface(128, 128);
  const base = hexToRgb(trouserColor);
  const dark = scaleRgb(base, 0.74);
  const deep = scaleRgb(base, 0.54);
  const stripe = scaleRgb(base, 1.18, 6, 6, 8);
  const creaseHi = scaleRgb(base, 1.26, 10, 10, 12);

  surf.fill(base);
  for (let y = 0; y < 128; y += 1) {
    for (let x = 0; x < 128; x += 1) {
      const d = bayer4(x, y);
      if (x % 8 === 0) surf.blendPixel(x, y, stripe, 0.28);
      if ((x + y) % 4 === 0) surf.blendPixel(x, y, dark, 0.14);
      const creaseDist = Math.min(Math.abs(x - 64), Math.min(x, 127 - x));
      if (creaseDist < 4) {
        surf.blendPixel(x, y, creaseHi, (1 - creaseDist / 4) * 0.28);
      }
      if (y > 54 && y < 70) {
        const kneeShade = 1 - Math.abs(y - 62) / 8;
        surf.blendPixel(x, y, dark, kneeShade * 0.15);
      }
      if (y > 106) {
        surf.blendPixel(x, y, deep, clamp(((y - 106) / 22) * 0.54 + d * 0.05, 0, 0.64));
      }
      if (y === 116) surf.blendPixel(x, y, stripe, 0.30);
    }
  }
  return surf;
  });
}

export function createSkinTexture(skinColor) {
  const cacheKey = `skin|${skinColor ?? ""}`;
  return getCachedPixelTexture(cacheKey, () => {
  const surf = new PixelSurface(128, 128);
  const base = hexToRgb(skinColor);
  const shadow = scaleRgb(base, 0.80, 6, -3, -3);
  const light = scaleRgb(base, 1.12, 6, 4, 2);
  const knuckle = scaleRgb(base, 0.90, 16, -6, -6);

  surf.fill(base);
  for (let y = 0; y < 128; y += 1) {
    for (let x = 0; x < 128; x += 1) {
      const d = bayer4(x, y);
      if ((x + y) % 4 === 0) {
        surf.blendPixel(x, y, shadow, 0.08);
      } else if (x > 34 && x < 94 && y > 26 && y < 102) {
        surf.blendPixel(x, y, light, clamp(0.15 + d * 0.04, 0, 0.22));
      }
      if (y >= 72 && y <= 84) {
        const band = 1 - Math.abs(y - 78) / 6;
        surf.blendPixel(x, y, knuckle, band * 0.20);
      }
    }
  }
  return surf;
  });
}

export function createHairTexture(hairColor, definition) {
  const cacheKey = `hair|${hairColor ?? ""}|${definition?.id ?? ""}|${definition?.wavyHair ? 1 : 0}|${definition?.slickHair ? 1 : 0}`;
  return getCachedPixelTexture(cacheKey, () => {
  const surf = new PixelSurface(128, 128);
  const base = hexToRgb(hairColor);
  const dark = scaleRgb(base, 0.58);
  const deep = scaleRgb(base, 0.44);
  const light = scaleRgb(base, 1.36, 14, 12, 10);
  const silver = [222, 230, 240];

  surf.fill(base);
  for (let y = 0; y < 128; y += 1) {
    for (let x = 0; x < 128; x += 1) {
      const d = bayer4(x, y);
      const waveAmp = definition.wavyHair ? 3.8 : definition.slickHair ? 0.35 : 1.1;
      const strand = (x + Math.floor(Math.sin(y * 0.19) * waveAmp)) % 6;
      if (strand === 0 || strand === 1) {
        surf.blendPixel(x, y, dark, 0.62);
      } else if (strand === 3) {
        const hi = definition.id === "tajani" ? silver : light;
        surf.blendPixel(x, y, hi, 0.52);
      } else if (
        strand === 4 &&
        (definition.id === "conte" || definition.id === "calenda" || definition.id === "bonelli" || definition.id === "salvini") &&
        (x < 26 || x > 102)
      ) {
        surf.blendPixel(x, y, silver, 0.42);
      }
      // Classic Tekken-3 crisp horizontal anisotropic hair halo highlight
      const sheenBand = Math.exp(-Math.pow((y - 42) / 12, 2));
      if (sheenBand > 0.16 && strand >= 2 && strand <= 4) {
        const sheenCol = definition.id === "tajani" ? [246, 250, 255] : light;
        surf.blendPixel(x, y, sheenCol, clamp(sheenBand * 0.52 + d * 0.06, 0, 0.65));
      }
      if (y > 90) surf.blendPixel(x, y, deep, ((y - 90) / 38) * 0.56);
      if (y < 14) surf.blendPixel(x, y, dark, ((14 - y) / 14) * 0.34);
    }
  }
  return surf;
  });
}

export function createShirtTexture(shirtColor) {
  const cacheKey = `shirt|${shirtColor ?? ""}`;
  return getCachedPixelTexture(cacheKey, () => {
  const surf = new PixelSurface(128, 128);
  const base = hexToRgb(shirtColor);
  const weave = scaleRgb(base, 0.90);
  const shadow = scaleRgb(base, 0.78);
  const button = [218, 214, 206];
  const buttonRim = [148, 144, 138];

  surf.fill(base);
  for (let y = 0; y < 128; y += 1) {
    for (let x = 0; x < 128; x += 1) {
      if ((x + y) % 4 === 0) surf.blendPixel(x, y, weave, 0.18);
      if (x === 60 || x === 68) surf.blendPixel(x, y, shadow, 0.48);
      if (y < 18) surf.blendPixel(x, y, shadow, ((18 - y) / 18) * 0.30);
    }
  }
  for (const by of [34, 60, 86, 110]) {
    surf.fillEllipse(64, by, 2.3, 2.3, buttonRim, 0.86);
    surf.fillEllipse(64, by, 1.4, 1.4, button, 0.98);
  }
  return surf;
  });
}

export function createShoeTexture(shoeColor = "#1f1d25", options = {}) {
  const cacheKey = `shoe|${shoeColor ?? ""}|${options.shoeStyle ?? ""}|${options.shoeAccent ?? ""}`;
  return getCachedPixelTexture(cacheKey, () => {
  const surf = new PixelSurface(128, 128);
  const base = hexToRgb(shoeColor);
  const hi = scaleRgb(base, 1.65, 16, 16, 20);
  const seam = scaleRgb(base, 0.60);
  const sole = options.shoeStyle === "sneaker" ? [242, 238, 230] : [14, 12, 18];
  const accent = options.shoeAccent ? hexToRgb(options.shoeAccent) : [82, 58, 38];

  surf.fill(base);
  for (let y = 0; y < 128; y += 1) {
    for (let x = 0; x < 128; x += 1) {
      const d = bayer4(x, y);
      if (y < 22) {
        surf.blendPixel(x, y, sole, 0.94);
      } else if (y >= 22 && y <= 27) {
        surf.blendPixel(x, y, x % 4 === 0 ? seam : accent, 0.86);
      } else if (options.shoeStyle === "sneaker" && y > 40 && y < 62) {
        // Retro arcade sneaker side stripe
        surf.blendPixel(x, y, accent, 0.72);
      } else if (y > 76 && y < 108 && x > 36 && x < 92) {
        const glow = 1 - Math.hypot((x - 64) / 28, (y - 92) / 16);
        if (glow > 0) surf.blendPixel(x, y, hi, clamp(glow * 0.46 + d * 0.05, 0, 0.56));
      }
      if (y === 82 && x > 28 && x < 100) {
        surf.blendPixel(x, y, x % 3 === 0 ? hi : seam, 0.58);
      }
    }
  }
  for (const ly of [44, 52, 60, 68]) {
    surf.drawSegment(54, ly, 74, ly, 0.9, seam, 0.85);
    surf.blendPixel(53, ly, hi, 0.70);
    surf.blendPixel(75, ly, hi, 0.70);
  }
  return surf;
  });
}

/**
 * Generate the full set of 128x128 NearestFilter PS1 textures for one fighter,
 * including dynamic combat facial expressions.
 */
export function generateFighterTextures(definition) {
  const style = getFighterStyle(definition);
  const tiePattern =
    definition.id === "conte" || definition.id === "tajani" ? "dots" :
    definition.id === "schlein" || definition.id === "meloni" ? "jacquard" :
    "regimental";

  let suitTex;
  let sleeveTex;
  if (style.archetype === "felpa") {
    suitTex = createFelpaTexture(definition.suit, style.trimColor, { frontZip: true });
    sleeveTex = createFelpaTexture(definition.suit, style.trimColor, { frontZip: false });
  } else if (style.archetype === "corduroyJacket") {
    suitTex = createCorduroyTexture(definition.suit, definition.accent);
    sleeveTex = createCorduroyTexture(definition.suit, null);
  } else if (style.archetype === "rolledShirt") {
    suitTex = createShirtTexture(definition.suit);
    sleeveTex = createShirtTexture(definition.suit);
  } else if (style.archetype === "powerBlazer" || style.archetype === "armocromiaCoat") {
    suitTex = createSuitTexture(definition.suit, definition.accent, {
      buttons: true,
      pinstripe: false,
      buttonColor: style.buttonColor
    });
    sleeveTex = createSuitTexture(definition.suit, null, { pinstripe: false });
  } else {
    suitTex = createSuitTexture(definition.suit, definition.accent, {
      buttons: true,
      doubleBreasted: Boolean(style.doubleBreasted),
      buttonColor: style.buttonColor
    });
    sleeveTex = createSuitTexture(definition.suit, null);
  }

  const face = createFaceTexture(definition, "neutral");
  return {
    face,
    suit: suitTex,
    sleeve: sleeveTex,
    tie: createTieTexture(definition.tie, definition.accent, tiePattern),
    trousers: createTrouserTexture(getTrouserColor(definition)),
    skin: createSkinTexture(definition.skin),
    hair: createHairTexture(definition.hair, definition),
    shirt: createShirtTexture(style.shirtColor || style.blouseColor || "#f4f1e8"),
    shoe: createShoeTexture(style.shoeColor, { shoeStyle: style.shoeStyle, shoeAccent: style.shoeAccent })
  };
}

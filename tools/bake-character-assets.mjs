#!/usr/bin/env node
/**
 * Offline serialized character asset baker for Montecitorio: Floor Fight!
 * Generates:
 *  1. High-resolution 1280x256 (5x 256x256) painted Dreamcast/PS2 Face Expression Atlases
 *  2. Shared 256x256 PBR Normal + Roughness material maps
 *  3. Compact quantized serialized 3D Hero Geometry packs (heads, layered hair, dual-pose hands, detailed props)
 *  4. assets/manifest.json
 *
 * Zero external dependencies — uses built-in node:zlib + vendored Three.js.
 */

import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";
import * as THREE from "../vendor/three/three.module.min.js";
import { fighters } from "../fighters.js";
import { FIGHTER_EXPRESSIONS, getFighterStyle } from "../character-textures.js";
import { PixelSurface, hexToRgb, scaleRgb, mixRgb } from "../pixel-surface.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const ASSETS_DIR = path.join(ROOT, "assets");
const FACES_DIR = path.join(ASSETS_DIR, "textures", "faces");
const MATERIALS_DIR = path.join(ASSETS_DIR, "textures", "materials");
const MODELS_DIR = path.join(ASSETS_DIR, "models");
const PORTRAITS_DIR = path.join(ASSETS_DIR, "portraits");

const clamp = THREE.MathUtils.clamp;

// ---------------------------------------------------------------------------
// Minimal Zero-Dependency PNG Encoder (RGB colorType=2, Sub filter for small files)
// ---------------------------------------------------------------------------

const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n += 1) {
  let c = n;
  for (let k = 0; k < 8; k += 1) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crcBuf = Buffer.alloc(4);
  const combined = Buffer.concat([typeBuf, data]);
  crcBuf.writeUInt32BE(crc32(combined), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePngRgb(width, height, rgbaData) {
  const stride = width * 3;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y += 1) {
    const rowOff = y * (stride + 1);
    raw[rowOff] = 1; // Sub filter
    let prevR = 0;
    let prevG = 0;
    let prevB = 0;
    for (let x = 0; x < width; x += 1) {
      const sIdx = (y * width + x) * 4;
      const r = rgbaData[sIdx];
      const g = rgbaData[sIdx + 1];
      const b = rgbaData[sIdx + 2];
      const dIdx = rowOff + 1 + x * 3;
      raw[dIdx] = (r - prevR) & 0xff;
      raw[dIdx + 1] = (g - prevG) & 0xff;
      raw[dIdx + 2] = (b - prevB) & 0xff;
      prevR = r;
      prevG = g;
      prevB = b;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    makeChunk("IHDR", ihdr),
    makeChunk("IDAT", idat),
    makeChunk("IEND", Buffer.alloc(0))
  ]);
}

function writePngSurface(filePath, surface) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, encodePngRgb(surface.width, surface.height, surface.data));
}

function hash2d(x, y) {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

// ---------------------------------------------------------------------------
// 1. HIGH-RES 256x256 PAINTERLY DREAMCAST/PS2 FACE EXPRESSION ATLASES (1280x256)
// ---------------------------------------------------------------------------

function paintHighResFaceTile(definition, expression = "neutral") {
  const S = 256;
  const surf = new PixelSurface(S, S);
  const style = getFighterStyle(definition);
  const id = definition.id;
  const skin = hexToRgb(definition.skin);
  const skinLit = scaleRgb(skin, 1.16, 10, 7, 5);
  const skinSpec = scaleRgb(skin, 1.28, 16, 12, 8);
  const skinMid = scaleRgb(skin, 0.87, 6, -3, -4);
  const skinShadow = scaleRgb(skin, 0.70, 7, -7, -6);
  const skinDeep = scaleRgb(skin, 0.48, 5, -9, -7);
  const blush = scaleRgb(skin, 0.94, 34, -10, -8);
  const hair = hexToRgb(definition.hair);
  const hairDark = scaleRgb(hair, 0.54);
  const hairLit = scaleRgb(hair, 1.32, 12, 10, 8);
  const silver = [218, 226, 238];
  const ink = [24, 16, 22];

  const isMeloni = id === "meloni";
  const isSalvini = id === "salvini";
  const isTajani = id === "tajani";
  const isRenzi = id === "renzi";
  const isCalenda = id === "calenda";
  const isSchlein = id === "schlein";
  const isConte = id === "conte";
  const isBonelli = id === "bonelli";

  surf.fill(skin);

  // 1. Smooth cel-painterly facial planar gradients, hairline, sideburns, subtle skin pores
  for (let y = 0; y < S; y += 1) {
    for (let x = 0; x < S; x += 1) {
      const dx = Math.abs(x - 128);
      const u = x / S;
      const v = y / S;
      const micro = (hash2d(x * 0.7, y * 0.7) - 0.5) * 0.04;

      if (x < 14 || x > 241) {
        if (y < 124) surf.blendPixel(x, y, hairDark, 0.94);
        else surf.blendPixel(x, y, skinShadow, 0.68);
        continue;
      }

      // Character hairline
      let hairlineY = 40;
      if (isTajani) {
        hairlineY = 52 + Math.max(0, 36 - Math.abs(dx - 56)) * 0.44;
      } else if (isConte) {
        hairlineY = 42 - Math.max(0, 28 - dx) * 0.28 + Math.max(0, dx - 48) * 0.26;
      } else if (isMeloni) {
        const sweep = (x - 84) * 0.14;
        hairlineY = 40 + clamp(sweep, -6, 20) + Math.max(0, dx - 68) * 0.22;
      } else if (isSalvini) {
        hairlineY = 46 + Math.max(0, 28 - Math.abs(dx - 52)) * 0.30;
      } else if (isSchlein) {
        hairlineY = 44 + Math.sin(x * 0.14) * 3.8 + Math.max(0, dx - 60) * 0.28;
      } else {
        hairlineY = 42 + Math.max(0, dx - 56) * 0.22;
      }

      if (y < hairlineY) {
        const strandPhase = Math.sin(x * 0.38 + y * 0.06) * 0.5 + Math.sin(x * 0.95) * 0.5;
        const strand = 1.0 + strandPhase * 0.13 + micro;
        const templeBlend = (isConte || isTajani || isBonelli || isCalenda)
          ? clamp((dx - 64) / 28, 0, 1) * clamp((y - (hairlineY - 30)) / 24, 0, 1)
          : 0;
        const baseH = templeBlend > 0
          ? mixRgb(hair, silver, templeBlend * (isTajani ? 0.68 : 0.50))
          : hair;
        const alpha = clamp((hairlineY - y) / 4.5, 0, 1);
        surf.blendPixel(x, y, scaleRgb(baseH, strand), alpha);
        continue;
      }

      // Soft cast shadow under hairline
      if (y < hairlineY + 9 && dx < 94) {
        const sh = (1 - (y - hairlineY) / 9) * 0.34;
        surf.blendPixel(x, y, skinShadow, sh);
      }

      // Sideburns with directional strand strokes
      const sideburnBottom = isSalvini ? 164 : isBonelli ? 152 : isCalenda ? 140 : isMeloni || isSchlein ? 124 : 128;
      if (dx >= 92 && dx <= 114 && y >= hairlineY && y <= sideburnBottom) {
        const sbEdge = clamp((dx - 90) / 10, 0, 1);
        const sbCol = (isConte || isTajani || isBonelli) ? mixRgb(hair, silver, isTajani ? 0.66 : 0.38) : hair;
        const strand = 0.86 + 0.24 * Math.sin(x * 1.1 + y * 0.05);
        surf.blendPixel(x, y, scaleRgb(sbCol, strand), sbEdge * (isMeloni || isSchlein ? 0.55 : 0.90));
      }

      // Subtle directional key light (left-lit, right-sculpted arcade cel plane)
      const sidePlane = clamp((x - 146) / 76, 0, 1);
      if (sidePlane > 0) {
        surf.blendPixel(x, y, skinMid, sidePlane * 0.34);
      }
      if (dx > 76) {
        const outerT = clamp((dx - 76) / 40, 0, 1);
        surf.blendPixel(x, y, skinShadow, clamp(outerT * 0.64 + micro, 0, 0.72));
      }

      // Under-chin AO
      if (y > 212) {
        const jawT = clamp((y - 212) / 38, 0, 1);
        surf.blendPixel(x, y, skinDeep, clamp(jawT * 0.84, 0, 0.90));
      }

      // Forehead glow highlight
      if (y >= 52 && y <= 82 && dx < 58) {
        const fLit = (1 - dx / 58) * (1 - Math.abs(y - 66) / 16);
        if (fLit > 0.18) {
          surf.blendPixel(x, y, skinLit, clamp(fLit * 0.46 + micro, 0, 0.54));
        }
      }

      // Warm subsurface ear/cheek band
      const warmBand = Math.exp(-Math.pow((v - 0.56) / 0.14, 2)) * Math.exp(-Math.pow((u - 0.5) / 0.30, 2));
      if (warmBand > 0.12) {
        surf.blendPixel(x, y, blush, warmBand * (isMeloni || isSchlein ? 0.14 : 0.08));
      }
    }
  }

  // 2. Cheekbones, sculpted hollows, arcade blush, & jawline definition
  for (const s of [-1, 1]) {
    surf.blendEllipse(128 + s * 52, 132, 22, 12, skinLit, 0.44, 1.4);
    const blushA = expression === "ko" || expression === "hit" ? 0.40 : (isMeloni || isSchlein ? 0.34 : 0.18);
    surf.blendEllipse(128 + s * 52, 138, 20, 13, blush, blushA, 1.6);
    surf.blendEllipse(128 + s * 72, 170, 24, 28, skinMid, isRenzi || isConte || isMeloni ? 0.36 : 0.26, 1.45);
    surf.blendEllipse(128 + s * 60, 204, 26, 16, skinShadow, 0.38, 1.5);
  }

  // 3. Forehead creases & glabella expression furrows
  if (isCalenda || isTajani || isSalvini || expression === "attack") {
    const fAlpha = isCalenda ? 0.60 : isTajani ? 0.48 : 0.36;
    surf.drawQuadCurve(88, 63, 128, 60, 168, 63, 1.1, skinShadow, fAlpha);
    surf.drawQuadCurve(98, 55, 128, 52, 158, 55, 0.9, skinShadow, fAlpha * 0.72);
    surf.drawQuadCurve(90, 65, 128, 62, 166, 65, 0.8, skinLit, fAlpha * 0.45);
  }
  if (isCalenda || expression === "attack" || expression === "hit") {
    surf.drawSegment(122, 72, 122, 88, 1.5, skinDeep, 0.74);
    surf.drawSegment(134, 72, 134, 88, 1.5, skinDeep, 0.74);
  }

  // 4. Painterly Sculpted Nose (bridge highlight, side cast plane, alar wings, nostrils, tip spec)
  const noseW = isSchlein ? 9.6 : isSalvini ? 9.2 : isMeloni ? 6.4 : 7.6;
  const noseTipY = isSchlein ? 152 : 148;
  surf.fillPolygon(
    [[128 - noseW, 94], [128, 94], [128, noseTipY], [128 - noseW - 5, noseTipY - 2]],
    skinLit,
    0.30
  );
  surf.fillPolygon(
    [[128, 94], [128 + noseW, 94], [128 + noseW + 6, noseTipY - 2], [128, noseTipY]],
    skinShadow,
    0.46
  );
  surf.drawSegment(126.5, 96, 126.5, noseTipY - 4, isSchlein ? 3.2 : 2.5, skinLit, 0.90);
  surf.blendEllipse(127, noseTipY - 4, noseW * 0.72, 5.2, skinSpec, 0.80, 1.4);
  surf.fillPolygon(
    [[128 - noseW - 5, noseTipY], [128 + noseW + 5, noseTipY], [128 + noseW, noseTipY + 8], [128 - noseW, noseTipY + 8]],
    skinShadow,
    0.72
  );
  for (const s of [-1, 1]) {
    surf.fillEllipse(128 + s * (noseW * 0.78), noseTipY + 2.4, 4.2, 2.5, skinDeep, 0.96);
    surf.drawQuadCurve(
      128 + s * (noseW + 2.5), noseTipY - 7,
      128 + s * (noseW + 6.5), noseTipY - 2,
      128 + s * (noseW + 3.5), noseTipY + 3,
      1.2,
      skinShadow,
      0.66
    );
  }

  // Nasolabial smile/expression folds
  const foldA = isTajani || isCalenda ? 0.54 : isRenzi ? 0.42 : isMeloni || isSchlein ? 0.16 : 0.34;
  for (const s of [-1, 1]) {
    surf.drawQuadCurve(
      128 + s * (noseW + 7), noseTipY - 2,
      128 + s * 32, noseTipY + 12,
      128 + s * 38, 182,
      1.3,
      skinShadow,
      foldA
    );
  }

  // 5. High-Detail Arcade Eyes & Eyebrows (centered at x = 92 & 164, y = 104)
  const iris = style.iris;
  const irisDark = scaleRgb(iris, 0.46);
  const irisBright = scaleRgb(iris, 1.42, 20, 22, 26);
  const browColor = isMeloni
    ? scaleRgb(hair, 0.54)
    : isTajani
      ? mixRgb(hair, silver, 0.64)
      : hairDark;

  for (const s of [-1, 1]) {
    const ex = 128 + s * 36;
    const ey = 104;

    surf.blendEllipse(ex, ey - 4, 25, 17, skinShadow, 0.58, 1.35);
    surf.blendEllipse(ex - s * 10, ey - 6, 13, 11, skinDeep, 0.38, 1.4);

    if (expression === "hit") {
      const innerX = ex - s * 14;
      const outerX = ex + s * 16;
      surf.drawSegment(outerX, ey - 10, innerX, ey, 2.8, ink, 0.98);
      surf.drawSegment(innerX, ey, outerX, ey + 10, 2.8, ink, 0.98);
      surf.drawSegment(outerX, ey - 6, innerX + s * 4, ey, 1.4, skinDeep, 0.72);
    } else if (expression === "ko") {
      surf.fillEllipse(ex, ey, 17, 10.5, [238, 232, 224], 0.92);
      surf.drawSegment(ex - 10, ey - 8, ex + 10, ey + 8, 2.6, ink, 0.98);
      surf.drawSegment(ex + 10, ey - 8, ex - 10, ey + 8, 2.6, ink, 0.98);
      surf.drawSegment(ex - 16, ey - 10, ex + 16, ey - 10, 2.0, ink, 0.94);
    } else {
      const eyeHalfW = isMeloni || isSchlein ? 18.4 : 17.0;
      const eyeTopH = expression === "attack"
        ? 6.8
        : isMeloni || isSchlein
          ? 10.8
          : isCalenda
            ? 7.6
            : 9.0;
      const eyeBotH = isMeloni || isSchlein ? 8.8 : 7.6;

      const scleraPoly = [
        [ex - s * eyeHalfW, ey + 1.0],
        [ex - s * (eyeHalfW * 0.45), ey - eyeTopH],
        [ex + s * (eyeHalfW * 0.45), ey - eyeTopH],
        [ex + s * eyeHalfW, ey - (isMeloni || isSchlein ? 1.6 : 0)],
        [ex + s * (eyeHalfW * 0.45), ey + eyeBotH],
        [ex - s * (eyeHalfW * 0.45), ey + eyeBotH]
      ];
      surf.fillPolygon(scleraPoly, [248, 245, 240], 0.99);
      // Soft pink tear duct corner
      surf.fillEllipse(ex - s * (eyeHalfW - 2.4), ey + 1.0, 2.6, 2.2, [224, 152, 148], 0.72);
      // Upper-lid cast shadow over sclera
      surf.fillPolygon(
        [
          [ex - s * eyeHalfW, ey + 1.0],
          [ex - s * (eyeHalfW * 0.45), ey - eyeTopH],
          [ex + s * (eyeHalfW * 0.45), ey - eyeTopH],
          [ex + s * eyeHalfW, ey - 1.0],
          [ex + s * (eyeHalfW * 0.45), ey - eyeTopH + 4.4],
          [ex - s * (eyeHalfW * 0.45), ey - eyeTopH + 4.4]
        ],
        [176, 170, 174],
        0.58
      );

      // Multi-layered vivid iris + limbal ring + radial highlight + glossy dual catchlights
      const irisRx = isMeloni || isSchlein ? 8.8 : 8.0;
      const irisRy = Math.min(eyeTopH + eyeBotH - 5.0, isMeloni || isSchlein ? 9.0 : 8.0);
      const iy = ey + 0.6;
      surf.fillEllipse(ex, iy, irisRx, irisRy, irisDark, 0.98);
      surf.fillEllipse(ex, iy + 0.6, irisRx - 1.8, irisRy - 1.7, iris, 1.0);
      surf.fillEllipse(ex, iy + 3.0, irisRx - 3.0, Math.max(2.4, irisRy - 4.4), irisBright, 0.92);
      surf.fillEllipse(ex, iy, 3.6, 3.7, [14, 10, 18], 1.0);
      // Primary + secondary catchlights
      surf.fillEllipse(ex - 3.4, iy - 3.4, 2.4, 2.2, [255, 255, 252], 0.98);
      surf.fillEllipse(ex + 2.8, iy + 2.8, 1.3, 1.2, [255, 252, 240], 0.72);

      // Bold graphic upper eyeliner/lash + crease + lower lid highlight
      const wingLift = isMeloni || isSchlein ? -4.8 : -1.2;
      const lashThick = isMeloni || isSchlein ? 2.6 : 2.1;
      surf.drawQuadCurve(
        ex - s * (eyeHalfW + 1.0), ey + 1.0,
        ex, ey - eyeTopH - 2.2,
        ex + s * (eyeHalfW + (isMeloni || isSchlein ? 4.8 : 1.6)), ey + wingLift,
        lashThick,
        ink,
        0.98
      );
      surf.drawQuadCurve(
        ex - s * (eyeHalfW - 2), ey - eyeTopH - 4.4,
        ex, ey - eyeTopH - 7.4,
        ex + s * (eyeHalfW - 1), ey - eyeTopH - 3.6,
        1.0,
        skinDeep,
        0.58
      );
      surf.drawQuadCurve(
        ex - s * (eyeHalfW - 3), ey + eyeBotH,
        ex, ey + eyeBotH + 2.0,
        ex + s * (eyeHalfW - 2), ey + eyeBotH - 0.8,
        1.1,
        skinDeep,
        0.65
      );
      surf.drawSegment(ex - 10, ey + eyeBotH + 4.8, ex + 10, ey + eyeBotH + 4.8, 1.2, skinLit, 0.50);
    }

    // Character eyebrows
    let bxIn = 128 + s * 15;
    let bxMid = 128 + s * 37;
    let bxOut = 128 + s * 59;
    let byIn = 84;
    let byMid = 79;
    let byOut = 84;
    let browThick = 3.8;

    if (isConte) { byIn = 84; byMid = 72.4; byOut = 81; browThick = 4.2; }
    else if (isCalenda) { byIn = 89; byMid = 81; byOut = 79; browThick = 5.0; }
    else if (isMeloni) { byIn = 85; byMid = 76.4; byOut = 80.4; browThick = 3.1; }
    else if (isSchlein) { byIn = 83; byMid = 76; byOut = 81.6; browThick = 3.7; }
    else if (isTajani) { byIn = 82; byMid = 77; byOut = 83.6; browThick = 4.6; }
    else if (isSalvini) { byIn = 86; byMid = 79; byOut = 82; browThick = 4.8; }
    else if (isRenzi) { byIn = 81; byMid = 75; byOut = 80; browThick = 3.6; }
    else if (isBonelli) { byIn = 79; byMid = 77; byOut = 83.6; browThick = 4.0; }

    if (expression === "attack") { byIn += 8.4; byMid += 1.0; byOut -= 4.4; }
    else if (expression === "hit") { byIn -= 5.0; byMid -= 1.0; byOut += 5.0; }
    else if (expression === "victory") { byIn -= 3.6; byMid -= 4.8; byOut -= 2.0; }
    else if (expression === "ko") { byIn -= 3.0; byOut += 6.0; }

    surf.drawSegment(bxIn, byIn, bxMid, byMid, browThick, browColor, 0.98);
    surf.drawSegment(bxMid, byMid, bxOut, byOut, browThick * 0.70, browColor, 0.94);
    surf.drawSegment(bxIn, byIn - 4.4, bxMid, byMid - 4.4, 1.2, skinLit, 0.38);
  }

  // 6. Sculpted Philtrum, Lips & Dynamic Expressions
  surf.drawSegment(125, 154, 125, 168, 1.2, skinLit, 0.44);
  surf.drawSegment(131, 154, 131, 168, 1.2, skinShadow, 0.44);

  const lipUp = style.lipColor;
  const lipLow = scaleRgb(lipUp, 1.18, 14, 9, 7);
  const mouthDark = [54, 18, 24];
  const teeth = [248, 244, 236];

  if (expression === "attack") {
    surf.fillPolygon(
      [[100, 176], [116, 168], [140, 168], [156, 176], [150, 194], [128, 198], [106, 194]],
      mouthDark,
      0.98
    );
    surf.fillRect(108, 170, 40, 8, teeth, 0.98);
    surf.fillRect(112, 188, 32, 6, teeth, 0.94);
    // Tongue hint
    surf.fillEllipse(128, 190, 14, 5, [192, 82, 92], 0.86);
    surf.strokePolyline([[100, 176], [116, 168], [140, 168], [156, 176], [150, 194], [128, 198], [106, 194]], 1.8, lipUp, 0.96, true);
  } else if (expression === "hit") {
    surf.fillEllipse(128, 182, 19, 11.6, mouthDark, 0.98);
    surf.fillRect(114, 174, 28, 6, teeth, 0.95);
    surf.drawQuadCurve(108, 178, 128, 168, 148, 178, 1.9, lipUp, 0.94);
    surf.drawQuadCurve(110, 190, 128, 196, 146, 190, 1.9, lipLow, 0.90);
  } else if (expression === "ko") {
    surf.fillEllipse(128, 184, 15, 11, mouthDark, 0.96);
    surf.fillEllipse(128, 190, 9, 4.4, [196, 92, 98], 0.90);
    surf.drawQuadCurve(112, 180, 128, 172, 144, 180, 1.7, lipUp, 0.92);
  } else if (expression === "victory" || isRenzi) {
    const wide = expression === "victory" ? 32 : 30;
    const rightLift = isRenzi && expression === "neutral" ? -5.6 : -4.4;
    const leftLift = isRenzi && expression === "neutral" ? -1.6 : -4.4;
    surf.fillPolygon(
      [
        [128 - wide, 176 + leftLift],
        [128, 173],
        [128 + wide, 176 + rightLift],
        [128 + wide * 0.72, 189 + rightLift * 0.4],
        [128, 191.6],
        [128 - wide * 0.72, 189 + leftLift * 0.4]
      ],
      teeth,
      0.98
    );
    surf.drawQuadCurve(128 - wide, 176 + leftLift, 128, 172, 128 + wide, 176 + rightLift, 2.2, lipUp, 0.96);
    surf.drawQuadCurve(128 - wide + 4, 189, 128, 193.6, 128 + wide - 4, 189 + rightLift * 0.3, 2.4, lipLow, 0.94);
    surf.drawSegment(128 - wide, 176 + leftLift, 128 + wide, 176 + rightLift, 1.1, mouthDark, 0.85);
  } else {
    const mouthW = isSchlein ? 29 : isMeloni ? 25 : isConte ? 27 : 26;
    const liftL = isConte ? -0.8 : isSchlein ? -3.6 : isTajani ? -2.4 : isCalenda ? 2.8 : 0.4;
    const liftR = isConte ? -4.4 : isSchlein ? -3.6 : isTajani ? -2.8 : isCalenda ? 2.8 : -0.6;
    surf.drawQuadCurve(128 - mouthW, 178 + liftL, 122, 172.8, 128, 175.2, isMeloni || isSchlein ? 2.6 : 2.0, lipUp, 0.96);
    surf.drawQuadCurve(128, 175.2, 134, 172.8, 128 + mouthW, 178 + liftR, isMeloni || isSchlein ? 2.6 : 2.0, lipUp, 0.96);
    surf.drawSegment(128 - mouthW - 1.5, 178.4 + liftL, 128, 178.4, 1.4, mouthDark, 0.96);
    surf.drawSegment(128, 178.4, 128 + mouthW + 1.5, 178.4 + liftR, 1.4, mouthDark, 0.96);
    if (isSchlein || isTajani) surf.drawSegment(114, 179.2, 142, 179.2, 1.4, teeth, 0.84);
    surf.drawQuadCurve(128 - mouthW * 0.78, 184.4, 128, 187.6, 128 + mouthW * 0.78, 184.4 + liftR * 0.3, isMeloni || isSchlein ? 3.0 : 2.3, lipLow, 0.92);
    surf.drawSegment(120, 185, 136, 185, 1.2, skinSpec, 0.52);
  }

  surf.drawQuadCurve(112, 199, 128, 201.6, 144, 199, 1.6, skinDeep, 0.58);
  surf.blendEllipse(128, 212, 15, 7.6, skinLit, 0.38, 1.4);

  // 7. High-Res Directional Facial Hair
  if (definition.beard) {
    const darkB = scaleRgb(hair, 0.62);
    const midB = scaleRgb(hair, 0.88);
    const salt = mixRgb(hair, [206, 212, 222], 0.58);
    for (let y = 144; y <= 250; y += 1) {
      for (let x = 28; x <= 228; x += 1) {
        const dx = Math.abs(x - 128);
        const cheekLineY = 170 - Math.pow(clamp((dx - 32) / 60, 0, 1), 1.5) * 28;
        const inJaw = y >= 180 && dx <= 94 - Math.max(0, y - 196) * 0.65;
        const inCheek = y >= cheekLineY && y < 180 && dx >= 32 && dx <= 96;
        const inMustache = y >= 156 && y <= 174 && dx <= 36 - Math.max(0, 162 - y) * 1.4;
        const inSoulPatch = y >= 188 && y <= 208 && dx <= 16;
        if (!(inJaw || inCheek || inMustache || inSoulPatch)) continue;
        const mouthHalfH = expression === "attack" || expression === "hit" ? 13 : 8.4;
        if (Math.abs(y - 181) <= mouthHalfH && dx <= 27) continue;

        const edgeSoft = inCheek && y < cheekLineY + 8 ? clamp((y - cheekLineY) / 8, 0, 1) : 1;
        const strand = ((x * 2 + Math.floor(y / 5)) % 6);
        const chinSilver = (y > 192 && dx < 36 && strand === 0) || (dx > 68 && strand === 1);
        const underJawDark = y > 216 ? 0.78 : 1.0;
        const tone = chinSilver ? salt : strand === 2 || strand === 4 ? midB : darkB;
        surf.blendPixel(x, y, scaleRgb(tone, underJawDark), edgeSoft * 0.90);
      }
    }
  } else if (isBonelli) {
    const darkB = scaleRgb(hair, 0.68);
    const salt = mixRgb(hair, [202, 210, 220], 0.56);
    for (let y = 156; y <= 244; y += 1) {
      for (let x = 40; x <= 216; x += 1) {
        const dx = Math.abs(x - 128);
        const cheekLineY = 180 - clamp((dx - 40) / 44, 0, 1) * 20;
        const inJaw = y >= 186 && dx <= 80 - Math.max(0, y - 202) * 0.75;
        const inSide = y >= cheekLineY && y < 186 && dx >= 40 && dx <= 84;
        const inMustache = y >= 158 && y <= 173 && dx <= 32;
        if (!(inJaw || inSide || inMustache)) continue;
        const mouthHalfH = expression === "attack" || expression === "hit" ? 12.4 : 7.6;
        if (Math.abs(y - 181) <= mouthHalfH && dx <= 26) continue;
        const strand = (x * 2 + Math.floor(y / 5)) % 5;
        const isSilver = (y > 194 && dx < 32 && strand === 0) || (dx > 60 && strand === 3);
        const soft = inSide && y < cheekLineY + 8 ? clamp((y - cheekLineY) / 8, 0, 1) : 1;
        surf.blendPixel(x, y, isSilver ? salt : darkB, soft * (strand === 1 ? 0.62 : 0.80));
      }
    }
  } else if (isCalenda) {
    const stubble = scaleRgb(hair, 0.76);
    for (let y = 164; y <= 240; y += 1) {
      for (let x = 48; x <= 208; x += 1) {
        const dx = Math.abs(x - 128);
        if (dx > 78 - Math.max(0, y - 200) * 0.72) continue;
        if (Math.abs(y - 181) <= 9.6 && dx <= 29) continue;
        const n = hash2d(x * 0.9, y * 0.9);
        const alpha = (0.14 + 0.14 * n) * clamp((y - 164) / 12, 0, 1);
        surf.blendPixel(x, y, stubble, alpha);
      }
    }
  }

  return surf;
}

function bakeFaceAtlas(definition) {
  const tileSize = 256;
  const count = FIGHTER_EXPRESSIONS.length;
  const atlas = new PixelSurface(tileSize * count, tileSize);
  for (let idx = 0; idx < count; idx += 1) {
    const tile = paintHighResFaceTile(definition, FIGHTER_EXPRESSIONS[idx]);
    const xOff = idx * tileSize;
    for (let y = 0; y < tileSize; y += 1) {
      for (let x = 0; x < tileSize; x += 1) {
        const src = (y * tileSize + x) * 4;
        const dst = (y * atlas.width + (xOff + x)) * 4;
        atlas.data[dst] = tile.data[src];
        atlas.data[dst + 1] = tile.data[src + 1];
        atlas.data[dst + 2] = tile.data[src + 2];
        atlas.data[dst + 3] = 255;
      }
    }
  }
  const outPath = path.join(FACES_DIR, `${definition.id}-atlas.png`);
  writePngSurface(outPath, atlas);
  return `./assets/textures/faces/${definition.id}-atlas.png`;
}

// ---------------------------------------------------------------------------
// 2. SHARED 256x256 PBR NORMAL + ROUGHNESS MATERIAL MAPS
// ---------------------------------------------------------------------------

function heightFieldToNormalAndRoughness(size, heightFn, roughFn, strength = 2.0) {
  const heights = new Float32Array(size * size);
  const roughSurf = new PixelSurface(size, size);
  const normSurf = new PixelSurface(size, size);

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      heights[y * size + x] = heightFn(x, y, size);
      const r = clamp(Math.round(roughFn(x, y, size) * 255), 0, 255);
      roughSurf.setPixel(x, y, [r, r, r], 1);
    }
  }

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const ym = (y - 1 + size) % size;
      const yp = (y + 1) % size;
      const dx = (heights[y * size + xp] - heights[y * size + xm]) * strength;
      const dy = (heights[yp * size + x] - heights[ym * size + x]) * strength;
      const nx = -dx;
      const ny = -dy;
      const nz = 1.0;
      const len = Math.hypot(nx, ny, nz) || 1;
      normSurf.setPixel(
        x,
        y,
        [
          clamp(Math.round((nx / len * 0.5 + 0.5) * 255), 0, 255),
          clamp(Math.round((ny / len * 0.5 + 0.5) * 255), 0, 255),
          clamp(Math.round((nz / len * 0.5 + 0.5) * 255), 0, 255)
        ],
        1
      );
    }
  }

  return { normSurf, roughSurf };
}

function bakeSharedMaterials() {
  const S = 128; // Tileable 128x128 normal+roughness maps — ultra compact & crisp when tiled
  const specs = {
    "suit-wool": {
      normalScale: 0.45,
      roughnessValue: 0.78,
      strength: 2.2,
      height: (x, y) => {
        const twill = Math.sin(((x + y) % 8) / 8 * Math.PI * 2) * 0.35;
        const stripe = x % 16 === 0 ? 0.35 : 0;
        const micro = (hash2d(x, y) - 0.5) * 0.25;
        return twill + stripe + micro;
      },
      rough: (x, y) => 0.76 + (x % 16 === 0 ? -0.10 : 0) + (hash2d(x, y) - 0.5) * 0.08
    },
    "blazer-crepe": {
      normalScale: 0.35,
      roughnessValue: 0.72,
      strength: 1.8,
      height: (x, y) => Math.sin(x * 1.4) * Math.sin(y * 1.4) * 0.22 + (hash2d(x, y) - 0.5) * 0.24,
      rough: (x, y) => 0.70 + (hash2d(x, y) - 0.5) * 0.07
    },
    "felpa-fleece": {
      normalScale: 0.55,
      roughnessValue: 0.88,
      strength: 2.5,
      height: (x, y) => {
        const rib = y > 108 ? Math.sin(x * 1.2) * 0.65 : 0;
        const fleece = Math.sin(x * 0.7 + y * 0.3) * 0.20 + (hash2d(x * 1.3, y * 1.3) - 0.5) * 0.42;
        return rib + fleece;
      },
      rough: (x, y) => 0.86 + (hash2d(x, y) - 0.5) * 0.08
    },
    "corduroy": {
      normalScale: 0.75,
      roughnessValue: 0.84,
      strength: 3.4,
      height: (x, y) => Math.sin((x % 6) / 6 * Math.PI * 2) * 0.85 + Math.sin(y * 1.5) * 0.14,
      rough: (x) => 0.74 + (Math.cos((x % 6) / 6 * Math.PI * 2) * 0.5 + 0.5) * 0.18
    },
    "tie-silk": {
      normalScale: 0.42,
      roughnessValue: 0.38,
      strength: 2.0,
      height: (x, y) => Math.sin(((x + y) % 10) / 10 * Math.PI * 2) * 0.45 + Math.sin((x - y) * 0.8) * 0.12,
      rough: (x, y) => 0.34 + (((x + y) % 10) < 3 ? -0.10 : 0.06)
    },
    "leather-shoe": {
      normalScale: 0.40,
      roughnessValue: 0.30,
      strength: 1.9,
      height: (x, y) => Math.sin(x * 0.5) * Math.cos(y * 0.5) * 0.15 + (hash2d(x * 0.8, y * 0.8) - 0.5) * 0.32,
      rough: (x, y) => 0.24 + (y < 24 ? 0.42 : 0) + (hash2d(x, y) - 0.5) * 0.06
    },
    "hair-strands": {
      normalScale: 0.62,
      roughnessValue: 0.48,
      strength: 2.8,
      height: (x, y) => Math.sin(x * 1.15 + Math.sin(y * 0.12) * 1.8) * 0.72 + Math.sin(x * 2.4) * 0.22,
      rough: (x, y) => 0.42 + (Math.sin(y * 0.05) * 0.08) + (Math.sin(x * 1.15) * 0.10)
    },
    "skin-pores": {
      normalScale: 0.22,
      roughnessValue: 0.58,
      strength: 1.2,
      height: (x, y) => (hash2d(x * 1.2, y * 1.2) - 0.5) * 0.28,
      rough: (x, y) => 0.56 + (hash2d(x, y) - 0.5) * 0.06
    }
  };

  const manifestMaterials = {};
  for (const [kind, cfg] of Object.entries(specs)) {
    const { normSurf, roughSurf } = heightFieldToNormalAndRoughness(S, cfg.height, cfg.rough, cfg.strength);
    const nPath = path.join(MATERIALS_DIR, `${kind}-normal.png`);
    const rPath = path.join(MATERIALS_DIR, `${kind}-roughness.png`);
    writePngSurface(nPath, normSurf);
    writePngSurface(rPath, roughSurf);
    manifestMaterials[kind] = {
      normal: `./assets/textures/materials/${kind}-normal.png`,
      roughness: `./assets/textures/materials/${kind}-roughness.png`,
      normalScale: cfg.normalScale,
      roughnessValue: cfg.roughnessValue
    };
  }
  return manifestMaterials;
}

// ---------------------------------------------------------------------------
// 3. COMPACT QUANTIZED SERIALIZED 3D HERO GEOMETRY PACKS
// ---------------------------------------------------------------------------

function serializeGeometry(geometry, { includeColors = true, includeNormals = false } = {}) {
  const posAttr = geometry.attributes.position;
  const uvAttr = geometry.attributes.uv;
  const colAttr = includeColors ? geometry.attributes.color : null;
  const normAttr = includeNormals ? geometry.attributes.normal : null;
  const indexAttr = geometry.index;

  const posScale = 0.0005;
  const uvScale = 0.0005;
  const colScale = 0.002;

  const position = [];
  for (let i = 0; i < posAttr.count; i += 1) {
    position.push(
      Math.round(posAttr.getX(i) / posScale),
      Math.round(posAttr.getY(i) / posScale),
      Math.round(posAttr.getZ(i) / posScale)
    );
  }
  const out = { posScale, position };

  if (uvAttr) {
    const uv = [];
    for (let i = 0; i < uvAttr.count; i += 1) {
      uv.push(Math.round(uvAttr.getX(i) / uvScale), Math.round(uvAttr.getY(i) / uvScale));
    }
    out.uvScale = uvScale;
    out.uv = uv;
  }

  if (colAttr) {
    const color = [];
    for (let i = 0; i < colAttr.count; i += 1) {
      color.push(
        Math.round(colAttr.getX(i) / colScale),
        Math.round(colAttr.getY(i) / colScale),
        Math.round(colAttr.getZ(i) / colScale)
      );
    }
    out.colorScale = colScale;
    out.color = color;
  }

  if (normAttr) {
    const normalScale = 0.004;
    const normal = [];
    for (let i = 0; i < normAttr.count; i += 1) {
      normal.push(
        Math.round(normAttr.getX(i) / normalScale),
        Math.round(normAttr.getY(i) / normalScale),
        Math.round(normAttr.getZ(i) / normalScale)
      );
    }
    out.normalScale = normalScale;
    out.normal = normal;
  }

  if (indexAttr) {
    out.index = Array.from(indexAttr.array);
  }

  return out;
}

function bakeVertexColors(geometry, baseHex, shadeFn) {
  if (!geometry.attributes.normal) geometry.computeVertexNormals();
  const pos = geometry.attributes.position;
  const norm = geometry.attributes.normal;
  const base = new THREE.Color(baseHex);
  const cols = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const nx = norm.getX(i);
    const ny = norm.getY(i);
    const nz = norm.getZ(i);
    const f = shadeFn ? shadeFn(x, y, z, nx, ny, nz) : clamp(0.88 + 0.16 * ny + 0.08 * nz, 0.56, 1.14);
    cols[i * 3] = clamp(base.r * f, 0, 1);
    cols[i * 3 + 1] = clamp(base.g * f, 0, 1);
    cols[i * 3 + 2] = clamp(base.b * f, 0, 1);
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(cols, 3));
  return geometry;
}

function createLoftedGeo(rings, closeBottom = true, closeTop = true) {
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
      indices.push(row0 + i, row0 + next, row1 + i);
      indices.push(row0 + next, row1 + next, row1 + i);
    }
  }
  if (closeBottom) {
    const centerIdx = positions.length / 3;
    let cx = 0, cy = 0, cz = 0;
    for (const [x, y, z] of rings[0]) { cx += x; cy += y; cz += z; }
    positions.push(cx / radialCount, cy / radialCount, cz / radialCount);
    uvs.push(0.5, 0);
    for (let i = 0; i < radialCount; i += 1) indices.push(centerIdx, (i + 1) % radialCount, i);
  }
  if (closeTop) {
    const topStart = (ringCount - 1) * radialCount;
    const centerIdx = positions.length / 3;
    let cx = 0, cy = 0, cz = 0;
    for (const [x, y, z] of rings[ringCount - 1]) { cx += x; cy += y; cz += z; }
    positions.push(cx / radialCount, cy / radialCount, cz / radialCount);
    uvs.push(0.5, 1);
    for (let i = 0; i < radialCount; i += 1) indices.push(centerIdx, topStart + i, topStart + ((i + 1) % radialCount));
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function remapFrontFaceUv(u0, v0) {
  const s = (u0 - 0.5) * 2;
  const absS = Math.abs(s);
  const uNew = absS <= 0.375
    ? 0.5 + (s / 0.375) * 0.45
    : 0.5 + Math.sign(s) * (0.45 + ((absS - 0.375) / 0.625) * 0.05);
  const vNew = v0 < 0.125
    ? (v0 / 0.125) * 0.03
    : v0 <= 0.875
      ? 0.03 + ((v0 - 0.125) / 0.75) * 0.94
      : 0.97 + ((v0 - 0.875) / 0.125) * 0.03;
  return [clamp(uNew, 0, 1), clamp(vNew, 0, 1)];
}

/**
 * Higher-resolution 24x24 anatomically sculpted caricature head
 * (defined brow shelf, orbital eye sockets, nasal bridge + alar wings + nostrils,
 * sculpted upper/lower lips, zygomatic cheekbones, crisp jaw/mandible, and exact front UV map).
 */
function buildHeroHeadGeometry(definition) {
  const style = getFighterStyle(definition);
  const geo = new THREE.SphereGeometry(0.140, 24, 24, -Math.PI / 2, Math.PI * 2, 0, Math.PI);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  const [sxHead, syHead, szHead] = style.headScale;
  const id = definition.id;

  let noseZ = -Infinity;
  let eyeSocketZ = Infinity;

  for (let i = 0; i < pos.count; i += 1) {
    let x = pos.getX(i) * sxHead;
    let y = pos.getY(i) * syHead;
    let z = pos.getZ(i) * szHead;
    const u0 = uv.getX(i);
    const v0 = uv.getY(i);

    // Chiseled mandible & jawline contour
    if (v0 < 0.46) {
      const jawT = clamp((0.46 - v0) / 0.46, 0, 1);
      x *= 1 - style.jawTaper * jawT;
      if (z > 0) {
        // Distinct jawline corner (gonial angle) around u0 = 0.36/0.64, v0 = 0.31
        const jawCorner = (
          Math.exp(-Math.pow((u0 - 0.37) / 0.045, 2)) +
          Math.exp(-Math.pow((u0 - 0.63) / 0.045, 2))
        ) * Math.exp(-Math.pow((v0 - 0.31) / 0.06, 2));
        x += Math.sign(x) * (id === "calenda" || id === "salvini" ? 0.011 : 0.006) * jawCorner;
        // Forward chin prominence
        const chinFocus = Math.exp(-Math.pow((u0 - 0.5) / 0.075, 2)) * Math.exp(-Math.pow((v0 - 0.21) / 0.10, 2));
        z += (style.chinPush + (id === "renzi" ? 0.006 : 0)) * chinFocus;
      } else {
        z *= 1 - 0.32 * jawT;
      }
      if (v0 < 0.14) y += (0.14 - v0) * 0.07;
    }

    // Flattened temple planes (removes "balloon/egg" silhouette)
    const templePlane = (
      Math.exp(-Math.pow((u0 - 0.35) / 0.055, 2)) +
      Math.exp(-Math.pow((u0 - 0.65) / 0.055, 2))
    ) * Math.exp(-Math.pow((v0 - 0.66) / 0.11, 2));
    x -= Math.sign(x) * 0.008 * templePlane;

    // Brow shelf + glabella arch
    const browRidge = Math.exp(-Math.pow((v0 - 0.655) / 0.045, 2)) * Math.exp(-Math.pow((u0 - 0.5) / 0.145, 2));
    z += (style.browDepth + 0.004) * browRidge;

    // Recessed orbital sockets + subtle eyelid swell inside socket
    const socketL = Math.exp(-Math.pow((u0 - 0.4375) / 0.038, 2)) * Math.exp(-Math.pow((v0 - 0.575) / 0.048, 2));
    const socketR = Math.exp(-Math.pow((u0 - 0.5625) / 0.038, 2)) * Math.exp(-Math.pow((v0 - 0.575) / 0.048, 2));
    z -= 0.017 * (socketL + socketR);
    const eyeballL = Math.exp(-Math.pow((u0 - 0.4375) / 0.020, 2)) * Math.exp(-Math.pow((v0 - 0.575) / 0.024, 2));
    const eyeballR = Math.exp(-Math.pow((u0 - 0.5625) / 0.020, 2)) * Math.exp(-Math.pow((v0 - 0.575) / 0.024, 2));
    z += 0.005 * (eyeballL + eyeballR);

    // Sculpted zygomatic cheekbones + hollow sub-cheek
    const cheek = (
      Math.exp(-Math.pow((u0 - 0.385) / 0.055, 2)) +
      Math.exp(-Math.pow((u0 - 0.615) / 0.055, 2))
    ) * Math.exp(-Math.pow((v0 - 0.475) / 0.052, 2));
    x += Math.sign(x) * 0.011 * cheek;
    z += 0.014 * cheek;

    // Sculpted anatomical nose: crisp narrow bridge, protruding tip, and distinct alar wings
    const noseBridge = Math.exp(-Math.pow((u0 - 0.5) / 0.026, 2));
    const noseTip = Math.exp(-Math.pow((v0 - 0.445) / 0.055, 2)) * 0.032;
    const noseUpper = Math.exp(-Math.pow((v0 - 0.555) / 0.050, 2)) * 0.019;
    const noseBump = id === "schlein" ? Math.exp(-Math.pow((v0 - 0.51) / 0.035, 2)) * 0.010 : 0;
    z += noseBridge * (noseTip + noseUpper + noseBump) * style.noseScale;
    const noseWings = (
      Math.exp(-Math.pow((u0 - 0.476) / 0.016, 2)) +
      Math.exp(-Math.pow((u0 - 0.524) / 0.016, 2))
    ) * Math.exp(-Math.pow((v0 - 0.435) / 0.028, 2));
    z += 0.012 * noseWings * style.noseScale;

    // Upper/lower lip projection + labiomental chin groove
    const upperLip = Math.exp(-Math.pow((u0 - 0.5) / 0.052, 2)) * Math.exp(-Math.pow((v0 - 0.352) / 0.022, 2));
    const lowerLip = Math.exp(-Math.pow((u0 - 0.5) / 0.048, 2)) * Math.exp(-Math.pow((v0 - 0.315) / 0.022, 2));
    const chinGroove = Math.exp(-Math.pow((u0 - 0.5) / 0.050, 2)) * Math.exp(-Math.pow((v0 - 0.275) / 0.022, 2));
    z += 0.010 * upperLip + 0.009 * lowerLip - 0.006 * chinGroove;

    pos.setXYZ(i, x, y + 0.08, z);

    const [uNew, vNew] = remapFrontFaceUv(u0, v0);
    uv.setXY(i, uNew, vNew);

    if (Math.abs(uNew - 0.5) < 0.025 && vNew > 0.36 && vNew < 0.52) noseZ = Math.max(noseZ, z);
    if (Math.abs(uNew - 0.35) < 0.025 && vNew > 0.52 && vNew < 0.66) eyeSocketZ = Math.min(eyeSocketZ, z);
  }
  geo.computeVertexNormals();
  bakeVertexColors(geo, "#ffffff", (x, y, z, nx, ny, nz) => {
    const underJaw = y < 0.03 && ny < -0.15 ? 0.30 * Math.max(0, -ny) : 0;
    const eyeSocket = z > 0.07 && y > 0.06 && y < 0.12 && Math.abs(x) > 0.015 && Math.abs(x) < 0.068 ? 0.08 : 0;
    const neckShadow = y < -0.03 && z < 0.03 ? 0.22 : 0;
    const browHi = nz > 0.5 && y > 0.12 && y < 0.18 ? 0.09 : 0;
    return clamp(0.98 + 0.10 * ny + browHi - underJaw - eyeSocket - neckShadow, 0.58, 1.12);
  });

  return {
    geometry: serializeGeometry(geo, { includeColors: true }),
    noseZ: Number(noseZ.toFixed(4)),
    eyeSocketZ: Number(eyeSocketZ.toFixed(4))
  };
}

function buildSculptedRibbonGeo(spinePoints, widths, thicknesses, shadeBias = 0) {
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
    const profile = [
      [0, th],
      [w * 0.72, th * 0.70],
      [w, 0],
      [w * 0.72, -th * 0.70],
      [0, -th],
      [-w * 0.72, -th * 0.70],
      [-w, 0],
      [-w * 0.72, th * 0.70]
    ];
    rings.push(
      profile.map(([sx, cz]) => [
        p[0] + sideAxis.x * sx + fwdAxis.x * cz,
        p[1] + sideAxis.y * sx + fwdAxis.y * cz,
        p[2] + sideAxis.z * sx + fwdAxis.z * cz
      ])
    );
  }
  const geo = createLoftedGeo(rings, true, true);
  bakeVertexColors(geo, "#ffffff", (x, y, z, nx, ny, nz) => clamp(0.90 + 0.16 * ny + 0.08 * nz + shadeBias, 0.54, 1.16));
  return geo;
}

/**
 * Dual-pose sculpted hands (Fist + Open expressive hand with thumb & 4 fingers)
 * Built in local hand coordinates so they socket directly into leftHand / rightHand!
 */
function buildHandPacks(side) {
  const s = side;
  const fistParts = [];

  // Sculpted fist palm + knuckle ridge
  const fistRings = [
    [
      [-0.025 * s, -0.102, 0.022],
      [0.002 * s, -0.106, 0.032],
      [0.028 * s, -0.102, 0.024],
      [0.030 * s, -0.098, -0.020],
      [0.002 * s, -0.096, -0.026],
      [-0.024 * s, -0.098, -0.020]
    ],
    [
      [-0.037 * s, -0.062, 0.040],
      [0.004 * s, -0.068, 0.052],
      [0.043 * s, -0.072, 0.038],
      [0.040 * s, -0.064, -0.028],
      [0.002 * s, -0.058, -0.034],
      [-0.034 * s, -0.050, -0.026]
    ],
    [
      [-0.036 * s, -0.026, 0.034],
      [0.004 * s, -0.030, 0.042],
      [0.040 * s, -0.032, 0.032],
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
  const orientedFist = s < 0
    ? fistRings.map((r) => [r[2], r[1], r[0], r[5], r[4], r[3]])
    : fistRings;
  const fistGeo = createLoftedGeo(orientedFist, true, true);
  bakeVertexColors(fistGeo, "#ffffff", (x, y, z, nx, ny, nz) => {
    const inner = x * s < 0 && z < 0.01 ? 0.20 : 0;
    const knuckle = y > -0.075 && y < -0.03 && nz > 0.2 ? 0.14 : 0;
    return clamp(0.88 + 0.14 * ny + knuckle - inner, 0.56, 1.12);
  });
  fistParts.push({ name: "fist-palm", useTexture: "skin", roughness: 0.62, geometry: serializeGeometry(fistGeo) });

  // Sculpted curled knuckle bumps (4 fingers ridge)
  for (let f = 0; f < 4; f += 1) {
    const kGeo = new THREE.SphereGeometry(0.0135, 6, 5);
    kGeo.translate(s * (-0.024 + f * 0.017), -0.064 - f * 0.002, 0.037 - Math.abs(f - 1.5) * 0.004);
    bakeVertexColors(kGeo, "#ffffff", (x, y, z, nx, ny, nz) => clamp(0.92 + 0.16 * nz + 0.08 * ny, 0.62, 1.14));
    fistParts.push({ name: `fist-knuckle-${f}`, useTexture: "skin", roughness: 0.60, geometry: serializeGeometry(kGeo) });
  }

  // Sculpted fist thumb
  const thumbGeo = new THREE.CylinderGeometry(0.013, 0.018, 0.066, 7, 2);
  thumbGeo.rotateZ(s * 0.68);
  thumbGeo.rotateX(0.38);
  thumbGeo.translate(-s * 0.033, -0.052, 0.032);
  bakeVertexColors(thumbGeo, "#ffffff", (x, y, z, nx, ny) => clamp(0.88 + 0.15 * ny, 0.60, 1.10));
  fistParts.push({ name: "fist-thumb", useTexture: "skin", roughness: 0.62, geometry: serializeGeometry(thumbGeo) });

  // Open expressive hand (for specials, parries, taunts, victory!)
  const openParts = [];
  const palmGeo = new THREE.BoxGeometry(0.072, 0.074, 0.028, 2, 2, 1);
  palmGeo.translate(0, -0.036, 0.004);
  bakeVertexColors(palmGeo, "#ffffff", (x, y, z, nx, ny, nz) => clamp(0.88 + 0.12 * ny + 0.08 * nz, 0.60, 1.10));
  openParts.push({ name: "open-palm", useTexture: "skin", roughness: 0.62, geometry: serializeGeometry(palmGeo) });

  const fingerSpecs = [
    { x: -0.026, len: 0.058, r: 0.0085, spread: -0.14 },
    { x: -0.009, len: 0.068, r: 0.0088, spread: -0.04 },
    { x: 0.009, len: 0.064, r: 0.0085, spread: 0.05 },
    { x: 0.026, len: 0.050, r: 0.0076, spread: 0.14 }
  ];
  fingerSpecs.forEach((f, idx) => {
    const fGeo = new THREE.CylinderGeometry(f.r * 0.80, f.r, f.len, 6, 2);
    fGeo.translate(0, -f.len * 0.5, 0);
    fGeo.rotateX(0.18);
    fGeo.rotateZ(s * f.spread);
    fGeo.translate(s * f.x, -0.068, 0.006);
    bakeVertexColors(fGeo, "#ffffff", (x, y, z, nx, ny, nz) => clamp(0.90 + 0.14 * nz, 0.62, 1.12));
    openParts.push({ name: `open-finger-${idx}`, useTexture: "skin", roughness: 0.62, geometry: serializeGeometry(fGeo) });
  });
  const openThumb = new THREE.CylinderGeometry(0.009, 0.012, 0.054, 6, 2);
  openThumb.translate(0, -0.027, 0);
  openThumb.rotateZ(-s * 0.72);
  openThumb.rotateX(0.24);
  openThumb.translate(-s * 0.032, -0.036, 0.014);
  bakeVertexColors(openThumb, "#ffffff", (x, y, z, nx, ny) => clamp(0.90 + 0.14 * ny, 0.62, 1.12));
  openParts.push({ name: "open-thumb", useTexture: "skin", roughness: 0.62, geometry: serializeGeometry(openThumb) });

  return { fistParts, openParts };
}

/**
 * Upgraded detailed serialized signature props (all 8 fighters)
 */
function buildDetailedPropParts(definition) {
  const parts = [];
  const pushGeo = (name, geo, color, opts = {}) => {
    bakeVertexColors(geo, color, opts.shadeFn);
    parts.push({
      name,
      color: null, // baked into vertex color
      roughness: opts.roughness ?? 0.56,
      metalness: opts.metalness ?? 0.08,
      doubleSide: Boolean(opts.doubleSide),
      position: opts.position || null,
      geometry: serializeGeometry(geo, { includeColors: true })
    });
  };

  switch (definition.prop) {
    case "flag": {
      // Ornate gold pole, brass finial spear, tassel cord, and smoothly rippling 3-band Italian Tricolore cloth
      const pole = new THREE.CylinderGeometry(0.014, 0.016, 0.86, 8);
      pole.translate(0, 0.40, 0);
      pushGeo("flag-pole", pole, "#e4ca82", { roughness: 0.28, metalness: 0.58 });
      const finial = new THREE.OctahedronGeometry(0.038, 0);
      finial.scale(0.85, 1.35, 0.85);
      finial.translate(0, 0.85, 0);
      pushGeo("flag-finial", finial, "#ffd858", { roughness: 0.22, metalness: 0.72 });
      const colors = ["#009246", "#f7f3e8", "#ce2b37"];
      const bandW = 0.18;
      const flagH = 0.36;
      colors.forEach((col, idx) => {
        const cloth = new THREE.BoxGeometry(bandW, flagH, 0.018, 4, 4, 1);
        const pos = cloth.attributes.position;
        for (let i = 0; i < pos.count; i += 1) {
          const lx = pos.getX(i);
          const ly = pos.getY(i);
          const gx = idx * bandW + (lx + bandW * 0.5);
          const wave = Math.sin(gx * 9.5 + ly * 3.0) * 0.022 * (gx / (bandW * 3));
          pos.setZ(i, pos.getZ(i) + wave);
        }
        cloth.computeVertexNormals();
        pushGeo(`prop-flag-band-${idx}`, cloth, col, {
          roughness: 0.68,
          metalness: 0.02,
          position: [0.10 + idx * bandW, 0.60, 0]
        });
      });
      break;
    }
    case "shovel": {
      // Detailed miniature Ruspa excavator: tracks, cab with dark glass, boom, hydraulic piston, toothed bucket
      const tracks = new THREE.BoxGeometry(0.38, 0.075, 0.25);
      tracks.translate(0.14, 0.0, 0);
      pushGeo("ruspa-tracks", tracks, "#2c2e34", { roughness: 0.76, metalness: 0.20 });
      const chassis = new THREE.BoxGeometry(0.34, 0.14, 0.22);
      chassis.translate(0.14, 0.09, 0);
      pushGeo("ruspa-chassis", chassis, "#efb61e", { roughness: 0.38, metalness: 0.16 });
      const cab = new THREE.BoxGeometry(0.19, 0.14, 0.20);
      cab.translate(0.06, 0.22, 0);
      pushGeo("ruspa-cab", cab, "#222c3c", { roughness: 0.24, metalness: 0.45 });
      const boom1 = new THREE.BoxGeometry(0.10, 0.58, 0.11);
      boom1.rotateZ(-0.55);
      boom1.translate(0.34, 0.31, 0);
      pushGeo("ruspa-boom1", boom1, "#f4c82c", { roughness: 0.38, metalness: 0.16 });
      const piston = new THREE.CylinderGeometry(0.020, 0.020, 0.36, 7);
      piston.rotateZ(-0.62);
      piston.translate(0.28, 0.36, 0);
      pushGeo("ruspa-piston", piston, "#cfd6e0", { roughness: 0.22, metalness: 0.76 });
      const boom2 = new THREE.BoxGeometry(0.095, 0.44, 0.11);
      boom2.rotateZ(0.65);
      boom2.translate(0.62, 0.39, 0);
      pushGeo("ruspa-boom2", boom2, "#f6ce38", { roughness: 0.38, metalness: 0.16 });
      const bucket = new THREE.BoxGeometry(0.28, 0.17, 0.26);
      bucket.rotateZ(0.35);
      bucket.translate(0.73, 0.18, 0);
      pushGeo("ruspa-bucket", bucket, "#e8b41c", { roughness: 0.42, metalness: 0.22 });
      for (const tz of [-0.09, -0.03, 0.03, 0.09]) {
        const tooth = new THREE.ConeGeometry(0.020, 0.08, 4);
        tooth.rotateZ(-Math.PI / 2);
        tooth.translate(0.90, 0.08, tz);
        pushGeo(`ruspa-tooth-${tz}`, tooth, "#50525a", { roughness: 0.34, metalness: 0.64 });
      }
      break;
    }
    case "briefcase": {
      const body = new THREE.BoxGeometry(0.50, 0.36, 0.17);
      body.translate(0.10, -0.14, 0);
      pushGeo("briefcase-body", body, "#6c4226", { roughness: 0.44, metalness: 0.08 });
      const trim = new THREE.BoxGeometry(0.52, 0.032, 0.182);
      trim.translate(0.10, -0.02, 0);
      pushGeo("briefcase-trim", trim, "#4a2c18", { roughness: 0.50 });
      const handle = new THREE.TorusGeometry(0.078, 0.016, 6, 12, Math.PI);
      handle.translate(0.10, 0.035, 0);
      pushGeo("briefcase-handle", handle, "#3a2214", { roughness: 0.46 });
      for (const cx of [-0.05, 0.25]) {
        const clasp = new THREE.BoxGeometry(0.048, 0.056, 0.194);
        clasp.translate(cx, -0.02, 0);
        pushGeo(`briefcase-clasp-${cx}`, clasp, "#f0ca62", { roughness: 0.24, metalness: 0.72 });
      }
      const badge = new THREE.BoxGeometry(0.15, 0.105, 0.184);
      badge.translate(0.10, -0.18, 0);
      pushGeo("briefcase-eu", badge, "#1f4aa2", { roughness: 0.38 });
      const starRing = new THREE.TorusGeometry(0.032, 0.006, 5, 12);
      starRing.translate(0.10, -0.18, 0.095);
      pushGeo("briefcase-stars", starRing, "#ffe066", { roughness: 0.26, metalness: 0.68 });
      break;
    }
    case "dossier": {
      for (let i = 0; i < 5; i += 1) {
        const folder = new THREE.BoxGeometry(0.56, 0.082, 0.38);
        folder.rotateY((i - 2) * 0.035);
        folder.translate(0.10, i * 0.086 - 0.17, 0.04);
        pushGeo(`dossier-stack-${i}`, folder, i % 2 ? "#fcf7eb" : "#e7e1d4", { roughness: 0.78 });
        const spine = new THREE.BoxGeometry(0.058, 0.084, 0.39);
        spine.rotateY((i - 2) * 0.035);
        spine.translate(-0.15, i * 0.086 - 0.17, 0.04);
        pushGeo(`dossier-spine-${i}`, spine, i % 2 ? "#c43e36" : "#2b5a98", { roughness: 0.66 });
      }
      const strap = new THREE.BoxGeometry(0.59, 0.024, 0.07);
      strap.translate(0.10, 0.01, 0.04);
      pushGeo("dossier-strap", strap, "#d83c34", { roughness: 0.56 });
      break;
    }
    case "microphone": {
      const handle = new THREE.CylinderGeometry(0.030, 0.022, 0.46, 10);
      handle.translate(0, 0.16, 0);
      pushGeo("mic-handle", handle, "#242632", { roughness: 0.34, metalness: 0.52 });
      const ring = new THREE.TorusGeometry(0.033, 0.008, 6, 12);
      ring.rotateX(Math.PI / 2);
      ring.translate(0, 0.34, 0);
      pushGeo("mic-ring", ring, "#e8c456", { roughness: 0.24, metalness: 0.72 });
      const flag = new THREE.BoxGeometry(0.132, 0.132, 0.132);
      flag.translate(0, 0.26, 0);
      pushGeo("mic-flag", flag, "#e85444", { roughness: 0.46 });
      const grille = new THREE.IcosahedronGeometry(0.094, 2);
      grille.scale(1, 1.18, 1);
      grille.translate(0, 0.44, 0);
      pushGeo("mic-grille", grille, "#b2b8c8", { roughness: 0.28, metalness: 0.68 });
      break;
    }
    case "palette": {
      const board = new THREE.CylinderGeometry(0.25, 0.25, 0.046, 16);
      board.rotateX(Math.PI / 2);
      board.scale(1.16, 0.80, 1);
      board.translate(0.06, 0.02, 0);
      pushGeo("palette-board", board, "#e4cca2", { roughness: 0.58 });
      ["#ea5050", "#f8d442", "#4cc888", "#4488e0", "#c858c4"].forEach((col, i) => {
        const a = -1.05 + i * 0.52;
        const dab = new THREE.SphereGeometry(0.056, 8, 6);
        dab.scale(1.1, 0.9, 0.55);
        dab.translate(0.06 + Math.sin(a) * 0.16, 0.02 + Math.cos(a) * 0.10, 0.036);
        pushGeo(`palette-dab-${i}`, dab, col, { roughness: 0.32, metalness: 0.04 });
      });
      break;
    }
    case "pen": {
      const barrel = new THREE.CylinderGeometry(0.038, 0.028, 0.66, 12);
      barrel.translate(0, 0.15, 0);
      pushGeo("pen-barrel", barrel, "#191c28", { roughness: 0.20, metalness: 0.52 });
      const band = new THREE.CylinderGeometry(0.044, 0.044, 0.056, 12);
      band.translate(0, 0.04, 0);
      pushGeo("pen-band", band, "#f2ca5c", { roughness: 0.20, metalness: 0.78 });
      const clip = new THREE.BoxGeometry(0.020, 0.28, 0.024);
      clip.translate(0.045, 0.08, 0);
      pushGeo("pen-clip", clip, "#f6da80", { roughness: 0.22, metalness: 0.78 });
      const nib = new THREE.ConeGeometry(0.054, 0.22, 6);
      nib.scale(1.0, 1.0, 0.55);
      nib.translate(0, 0.57, 0);
      pushGeo("pen-nib", nib, "#ffe47c", { roughness: 0.18, metalness: 0.82 });
      break;
    }
    case "plant": {
      const pot = new THREE.CylinderGeometry(0.175, 0.122, 0.26, 12);
      pot.translate(0, -0.24, 0);
      pushGeo("plant-pot", pot, "#c0684a", { roughness: 0.78 });
      const rim = new THREE.TorusGeometry(0.178, 0.026, 6, 14);
      rim.rotateX(Math.PI / 2);
      rim.translate(0, -0.115, 0);
      pushGeo("plant-rim", rim, "#d4785a", { roughness: 0.74 });
      const stem = new THREE.CylinderGeometry(0.026, 0.040, 0.88, 8);
      stem.translate(0, 0.28, 0);
      pushGeo("plant-stem", stem, "#6c4e2e", { roughness: 0.84 });
      for (const [r, px, py, pz, col, idx] of [
        [0.21, 0, 0.78, 0, "#4ba658", 0],
        [0.16, -0.16, 0.64, 0.04, "#7cc468", 1],
        [0.16, 0.16, 0.68, -0.02, "#62b45a", 2],
        [0.14, 0.02, 0.94, 0.05, "#96d87a", 3],
        [0.13, -0.06, 0.72, -0.14, "#3f8e4a", 4]
      ]) {
        const foliage = new THREE.IcosahedronGeometry(r, 1);
        foliage.translate(px, py, pz);
        pushGeo(`plant-crown-${idx}`, foliage, col, { roughness: 0.72 });
      }
      break;
    }
    default:
      break;
  }
  return parts;
}

function bakeModelPack(definition) {
  const leftHands = buildHandPacks(-1);
  const rightHands = buildHandPacks(1);
  const pack = {
    id: definition.id,
    version: 1,
    head: buildHeroHeadGeometry(definition),
    hairParts: [],
    leftFistParts: leftHands.fistParts,
    rightFistParts: rightHands.fistParts,
    leftOpenParts: leftHands.openParts,
    rightOpenParts: rightHands.openParts,
    propParts: buildDetailedPropParts(definition)
  };
  const outPath = path.join(MODELS_DIR, `${definition.id}.json`);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(pack));
  return `./assets/models/${definition.id}.json`;
}

// ---------------------------------------------------------------------------
// MAIN RUNNER
// ---------------------------------------------------------------------------

function main() {
  fs.mkdirSync(FACES_DIR, { recursive: true });
  fs.mkdirSync(MATERIALS_DIR, { recursive: true });
  fs.mkdirSync(MODELS_DIR, { recursive: true });
  fs.mkdirSync(PORTRAITS_DIR, { recursive: true });

  console.log("Baking shared PBR material normal + roughness maps...");
  const materials = bakeSharedMaterials();

  const faceAtlases = {};
  const models = {};
  const portraits = {};

  for (const fighter of fighters) {
    console.log(`Baking serialized assets for ${fighter.id}...`);
    faceAtlases[fighter.id] = bakeFaceAtlas(fighter);
    models[fighter.id] = bakeModelPack(fighter);

    // Register processed portrait if already present in assets/portraits/
    for (const ext of ["jpg", "webp", "png"]) {
      const candidate = path.join(PORTRAITS_DIR, `${fighter.id}.${ext}`);
      if (fs.existsSync(candidate)) {
        portraits[fighter.id] = `./assets/portraits/${fighter.id}.${ext}`;
        break;
      }
    }
  }

  const manifest = {
    version: 1,
    expressions: [...FIGHTER_EXPRESSIONS],
    portraits,
    faceAtlases,
    materials,
    models
  };

  const manifestPath = path.join(ASSETS_DIR, "manifest.json");
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
  console.log(`Wrote ${manifestPath} (${Object.keys(portraits).length}/8 portraits, ${Object.keys(faceAtlases).length} face atlases, ${Object.keys(materials).length} PBR materials, ${Object.keys(models).length} model packs).`);
}

main();

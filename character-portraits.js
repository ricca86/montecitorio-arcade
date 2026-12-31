import { PixelSurface, hexToRgb, scaleRgb, mixRgb } from "./pixel-surface.js";
import { getFighterStyle } from "./character-textures.js";
import { getPortraitImage } from "./character-assets.js";

const PORTRAIT_W = 96;
const PORTRAIT_H = 112;
const portraitCache = new Map();

const BAYER_4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5]
];

function bayer(x, y) {
  return BAYER_4[y & 3][x & 3] / 16 - 0.46875;
}

function hash2d(x, y) {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

/**
 * Render a crisp 96x112 1998 PS1 arcade select portrait for one fighter into a PixelSurface.
 * Matches each fighter's 3D head shape, hairstyle, facial expression, glasses, beard,
 * and bespoke outfit archetype 1:1.
 */
export function renderFighterPortraitSurface(fighter) {
  const surf = new PixelSurface(PORTRAIT_W, PORTRAIT_H);
  const style = getFighterStyle(fighter);
  const id = fighter.id;

  const isMeloni = id === "meloni";
  const isSalvini = id === "salvini";
  const isTajani = id === "tajani";
  const isRenzi = id === "renzi";
  const isCalenda = id === "calenda";
  const isSchlein = id === "schlein";
  const isConte = id === "conte";
  const isBonelli = id === "bonelli";

  const bg = hexToRgb(fighter.color);
  const bgDeep = scaleRgb(bg, 0.36, -6, -6, 6);
  const bgBright = scaleRgb(bg, 1.32, 18, 16, 12);
  const accent = hexToRgb(fighter.accent || "#f5cf48");
  const suit = hexToRgb(fighter.suit);
  const suitDark = scaleRgb(suit, 0.64);
  const suitLit = scaleRgb(suit, 1.22, 10, 10, 12);
  const skin = hexToRgb(fighter.skin);
  const skinLit = scaleRgb(skin, 1.15, 8, 6, 4);
  const skinSpec = scaleRgb(skin, 1.24, 12, 9, 6);
  const skinMid = scaleRgb(skin, 0.85, 5, -3, -3);
  const skinShadow = scaleRgb(skin, 0.68, 5, -6, -6);
  const skinDeep = scaleRgb(skin, 0.48, 4, -8, -7);
  const blush = scaleRgb(skin, 0.94, 26, -8, -8);
  const hair = hexToRgb(fighter.hair);
  const hairDark = scaleRgb(hair, 0.56);
  const hairLit = scaleRgb(hair, 1.34, 14, 12, 10);
  const silver = [220, 228, 238];
  const ink = [22, 16, 24];

  // 1. Dramatic 1998 Arcade Diagonal Spotlight Backdrop + Subtle Scanlines
  for (let y = 0; y < PORTRAIT_H; y += 1) {
    for (let x = 0; x < PORTRAIT_W; x += 1) {
      const gradT = y / PORTRAIT_H;
      const d = bayer(x, y);
      let col = mixRgb(bg, bgDeep, Math.min(1, Math.max(0, gradT * 0.92 + d * 0.08)));

      // Dramatic arcade diagonal spotlight slash behind bust
      const diag = (x * 0.72 + y * 0.55) - 56;
      if (Math.abs(diag) < 16) {
        const beam = (1 - Math.abs(diag) / 16) * 0.48;
        col = mixRgb(col, bgBright, beam);
      } else if (diag > 20 && diag < 26) {
        col = mixRgb(col, accent, 0.42);
      }

      // Subtle vignette toward top corners & bottom
      const rEdge = Math.hypot((x - 48) / 56, (y - 46) / 68);
      if (rEdge > 0.78) {
        col = scaleRgb(col, Math.max(0.52, 1 - (rEdge - 0.78) * 0.95));
      }
      // Subtle arcade CRT scanline texture
      if (y % 2 === 1) col = scaleRgb(col, 0.92);
      surf.setPixel(x, y, col, 1);
    }
  }

  // 2. Back Hair Volume (behind face & shoulders for Meloni & Schlein, behind crown for others)
  const cx = 48;
  if (isSchlein) {
    // Rich voluminous cascading dark curly mane with natural rounded crown & organic curls
    surf.fillEllipse(cx, 32, 34, 21, hairDark, 1);
    surf.fillPolygon(
      [[14, 30], [82, 30], [85, 62], [79, 94], [17, 94], [11, 62]],
      hairDark,
      1
    );
    surf.fillEllipse(cx, 32, 31, 19, hair, 1);
    surf.fillPolygon(
      [[17, 30], [79, 30], [82, 60], [76, 90], [20, 90], [14, 60]],
      hair,
      1
    );
    // Curly wave highlights along outer mane
    for (const s of [-1, 1]) {
      for (const wy of [32, 46, 60, 74]) {
        surf.fillEllipse(cx + s * 28, wy, 5.5, 6.2, hair, 0.96);
        surf.drawQuadCurve(cx + s * 25, wy - 3, cx + s * 30, wy, cx + s * 25, wy + 4, 0.9, hairLit, 0.36);
      }
    }
  } else if (isMeloni) {
    // Sleek curved golden-blonde bob curtain
    surf.fillEllipse(cx, 31, 30, 19, hairDark, 1);
    surf.fillPolygon(
      [[18, 28], [78, 28], [80, 62], [74, 85], [22, 85], [16, 62]],
      hairDark,
      1
    );
    surf.fillEllipse(cx, 31, 28, 17, hair, 1);
    surf.fillPolygon(
      [[20, 28], [76, 28], [78, 60], [72, 82], [24, 82], [18, 60]],
      hair,
      1
    );
  } else {
    // Natural curved crown mass behind ears
    const crownTop = isConte || isRenzi ? 10 : isCalenda || isBonelli ? 11 : 13;
    surf.fillEllipse(cx, 37, isCalenda || isSalvini ? 27 : 25, 37 - crownTop, hairDark, 1);
  }

  // 3. Bespoke Outfit Shoulders, Neck, Collar, Tie / Scarf / Felpa / Blouse
  const shoulderW = isCalenda || isSalvini ? 43 : isMeloni ? 35 : isSchlein ? 39 : 38;
  const shoulderY = isMeloni ? 88 : 86;

  // Suit / Coat / Felpa / Shirt torso silhouette
  surf.fillPolygon(
    [
      [cx - shoulderW - 4, 112],
      [cx - shoulderW, shoulderY + 4],
      [cx - 18, shoulderY - 6],
      [cx + 18, shoulderY - 6],
      [cx + shoulderW, shoulderY + 4],
      [cx + shoulderW + 4, 112]
    ],
    suitDark,
    1
  );
  surf.fillPolygon(
    [
      [cx - shoulderW - 2, 112],
      [cx - shoulderW + 2, shoulderY + 5],
      [cx - 16, shoulderY - 4],
      [cx + 16, shoulderY - 4],
      [cx + shoulderW - 2, shoulderY + 5],
      [cx + shoulderW + 2, 112]
    ],
    suit,
    1
  );
  // Crisp key-light left shoulder plane & rim highlight right shoulder edge
  surf.fillPolygon(
    [[cx - shoulderW + 2, shoulderY + 5], [cx - 16, shoulderY - 4], [cx - 14, 112], [cx - shoulderW + 2, 112]],
    suitLit,
    0.26
  );
  surf.drawSegment(cx + shoulderW - 1, shoulderY + 5, cx + 17, shoulderY - 4, 1.0, accent, 0.52);

  // Subtle pinstripe / corduroy texture on shoulders
  if (isBonelli) {
    for (let x = cx - shoulderW; x <= cx + shoulderW; x += 3) {
      surf.drawSegment(x, shoulderY, x, 111, 0.45, suitDark, 0.34);
    }
  } else if (isTajani || isConte || isCalenda) {
    for (let x = cx - shoulderW; x <= cx + shoulderW; x += 6) {
      surf.drawSegment(x, shoulderY + 1, x, 111, 0.45, suitLit, 0.25);
    }
  }

  // Sculpted neck with strong under-chin cast shadow
  const neckW = isMeloni || isSchlein ? 9 : isSalvini || isCalenda ? 13 : 11;
  surf.fillPolygon(
    [[cx - neckW, 70], [cx + neckW, 70], [cx + neckW + 2, 92], [cx - neckW - 2, 92]],
    skin,
    1
  );
  surf.fillPolygon(
    [[cx - neckW, 70], [cx + neckW, 70], [cx + neckW, 83], [cx - neckW, 81]],
    skinShadow,
    0.84
  );

  // Bespoke chest / collar / accessory art per politician
  const arch = style.archetype;
  const shirtCol = hexToRgb(style.shirtColor || style.blouseColor || "#f5f2ea");
  const shirtSh = scaleRgb(shirtCol, 0.82);
  const tieCol = hexToRgb(fighter.tie);
  const tieDark = scaleRgb(tieCol, 0.66);
  const tieLit = scaleRgb(tieCol, 1.24, 12, 12, 12);

  if (arch === "felpa") {
    // Salvini's cobalt hoodie collar, folded hood behind neck, white undershirt peek & center metallic zip!
    surf.fillPolygon([[cx - 24, 82], [cx - 12, 74], [cx + 12, 74], [cx + 24, 82], [cx + 20, 91], [cx - 20, 91]], suitDark, 1);
    surf.fillPolygon([[cx - 12, 82], [cx + 12, 82], [cx + 7, 94], [cx - 7, 94]], shirtCol, 1);
    // Stand-up zip collar flaps
    surf.fillPolygon([[cx - 18, 79], [cx - 9, 86], [cx - 4, 96], [cx - 15, 97]], suitLit, 1);
    surf.fillPolygon([[cx + 18, 79], [cx + 9, 86], [cx + 4, 96], [cx + 15, 97]], suitLit, 1);
    // Metallic center zipper track
    surf.fillRect(cx - 2, 93, 4, 19, hexToRgb(style.trimColor), 0.92);
    for (let y = 94; y < 112; y += 3) surf.fillRect(cx - 1, y, 2, 2, [224, 230, 238], 0.96);
    // Crisp drawstrings
    surf.drawSegment(cx - 5, 92, cx - 6, 108, 0.8, [238, 234, 224], 0.95);
    surf.drawSegment(cx + 5, 92, cx + 6, 108, 0.8, [238, 234, 224], 0.95);
  } else if (arch === "powerBlazer") {
    // Meloni: crisp V-neck white silk blouse, gold chain + pendant, sharp blazer lapels!
    surf.fillPolygon([[cx - 13, 84], [cx + 13, 84], [cx + 7, 112], [cx - 7, 112]], shirtCol, 1);
    // V-neck collarbone skin triangle
    surf.fillPolygon([[cx - 9, 84], [cx + 9, 84], [cx, 99]], skin, 1);
    surf.fillPolygon([[cx - 9, 84], [cx + 9, 84], [cx, 91]], skinShadow, 0.45);
    // Gold chain + pendant
    surf.drawQuadCurve(cx - 9, 85, cx, 98, cx + 9, 85, 0.65, [242, 206, 86], 0.96);
    surf.fillEllipse(cx, 98, 2.2, 2.8, [255, 224, 102], 0.98);
    // Sharp blazer lapels
    surf.fillPolygon([[cx - 16, 82], [cx - 23, 94], [cx - 18, 97], [cx - 8, 112], [cx - 11, 88]], suitLit, 1);
    surf.fillPolygon([[cx + 16, 82], [cx + 23, 94], [cx + 18, 97], [cx + 8, 112], [cx + 11, 88]], suitLit, 1);
    surf.drawSegment(cx - 15, 83, cx - 7, 112, 0.65, ink, 0.55);
    surf.drawSegment(cx + 15, 83, cx + 7, 112, 0.65, ink, 0.55);
  } else if (arch === "armocromiaCoat") {
    // Schlein: wide magenta coat lapels + vibrant chartreuse-gold draped armocromia scarf!
    const scarfCol = hexToRgb(style.scarfColor);
    const scarfAcc = hexToRgb(style.scarfAccent);
    const scarfDark = scaleRgb(scarfCol, 0.72);
    // Wide fashion lapels
    surf.fillPolygon([[cx - 18, 82], [cx - 28, 96], [cx - 16, 112], [cx - 8, 112], [cx - 11, 88]], suitLit, 1);
    surf.fillPolygon([[cx + 18, 82], [cx + 28, 96], [cx + 16, 112], [cx + 8, 112], [cx + 11, 88]], suitLit, 1);
    // Vibrant draped armocromia scarf around neck
    surf.fillPolygon([[cx - 15, 83], [cx + 15, 83], [cx + 17, 94], [cx + 8, 112], [cx - 10, 112], [cx - 17, 94]], scarfCol, 1);
    surf.drawQuadCurve(cx - 15, 88, cx, 94, cx + 15, 88, 1.4, scarfDark, 0.72);
    surf.drawQuadCurve(cx - 13, 95, cx, 100, cx + 13, 95, 1.2, scarfAcc, 0.80);
    surf.drawSegment(cx - 5, 96, cx - 7, 111, 1.1, scarfDark, 0.55);
  } else if (arch === "corduroyJacket") {
    // Bonelli: olive corduroy lapels + chunky emerald-moss eco scarf!
    const scarfCol = hexToRgb(style.scarfColor);
    const scarfAcc = hexToRgb(style.scarfAccent);
    const scarfDark = scaleRgb(scarfCol, 0.68);
    surf.fillPolygon([[cx - 17, 82], [cx - 24, 96], [cx - 11, 112], [cx - 11, 88]], suitLit, 1);
    surf.fillPolygon([[cx + 17, 82], [cx + 24, 96], [cx + 11, 112], [cx + 11, 88]], suitLit, 1);
    // Chunky knit green scarf wrap + draped front end
    surf.fillPolygon([[cx - 16, 82], [cx + 16, 82], [cx + 18, 95], [cx + 10, 101], [cx + 9, 112], [cx - 9, 112], [cx - 18, 94]], scarfCol, 1);
    surf.drawQuadCurve(cx - 16, 87, cx, 93, cx + 16, 87, 1.5, scarfDark, 0.78);
    surf.drawQuadCurve(cx - 14, 92, cx, 97, cx + 14, 92, 1.2, scarfAcc, 0.75);
    surf.fillRect(cx - 7, 99, 14, 3, scarfAcc, 0.68);
    surf.fillRect(cx - 7, 106, 14, 2, scarfDark, 0.68);
  } else {
    // Tailored Shirt + Tie (Tajani, Renzi, Calenda, Conte)
    if (arch !== "rolledShirt") {
      // Crisp shirt V-front
      const vW = arch === "openBlazer" ? 16 : 13;
      surf.fillPolygon([[cx - vW, 84], [cx + vW, 84], [cx + 8, 112], [cx - 8, 112]], shirtCol, 1);
      // Lapels
      surf.fillPolygon([[cx - 16, 82], [cx - 25, 94], [cx - 20, 98], [cx - 8, 112], [cx - 12, 86]], suitLit, 1);
      surf.fillPolygon([[cx + 16, 82], [cx + 25, 94], [cx + 20, 98], [cx + 8, 112], [cx + 12, 86]], suitLit, 1);
      surf.drawSegment(cx - 15, 83, cx - 8, 112, 0.65, ink, 0.55);
      surf.drawSegment(cx + 15, 83, cx + 8, 112, 0.65, ink, 0.55);
    } else {
      // Renzi's bare crisp white dress shirt placket
      surf.fillRect(cx - 2, 88, 5, 24, shirtSh, 0.48);
    }
    // Shirt collar points
    surf.fillPolygon([[cx - 12, 80], [cx - 4, 88], [cx - 10, 94], [cx - 15, 86]], shirtCol, 1);
    surf.fillPolygon([[cx + 12, 80], [cx + 4, 88], [cx + 10, 94], [cx + 15, 86]], shirtCol, 1);
    surf.drawSegment(cx - 15, 86, cx - 10, 94, 0.6, shirtSh, 0.85);
    surf.drawSegment(cx + 15, 86, cx + 10, 94, 0.6, shirtSh, 0.85);
    // Crisp silk tie knot & blade
    surf.fillPolygon([[cx - 4, 87], [cx + 4, 87], [cx + 3, 94], [cx - 3, 94]], tieDark, 1);
    surf.fillPolygon([[cx - 3, 88], [cx + 3, 88], [cx + 2, 93], [cx - 2, 93]], tieCol, 1);
    surf.fillPolygon([[cx - 3, 94], [cx + 3, 94], [cx + 5, 112], [cx - 5, 112]], tieCol, 1);
    surf.drawSegment(cx - 1, 95, cx - 1, 111, 0.7, tieLit, 0.55);
    if (isConte) {
      // Crisp white folded silk pocket square (pochette!)
      surf.fillPolygon([[cx + 17, 105], [cx + 26, 104], [cx + 22, 98]], [250, 248, 242], 0.98);
      surf.drawSegment(cx + 16, 106, cx + 27, 105, 0.7, ink, 0.65);
    }
    if (fighter.pin) {
      // Tajani's gleaming gold EU lapel pin
      surf.fillEllipse(cx + 19, 97, 3.0, 3.0, [246, 208, 66], 0.98);
      surf.blendPixel(cx + 18, 96, [255, 250, 220], 0.95);
    }
  }

  // 4. Sculpted Character-Specific Head Silhouette & Ears
  const headW = isCalenda || isSalvini ? 23 : isTajani ? 22 : isMeloni ? 20 : 21;
  const jawW = isRenzi ? 13 : isMeloni ? 14 : isConte || isSchlein ? 15 : isSalvini || isCalenda ? 19 : 17;
  const chinY = isRenzi ? 80 : isMeloni ? 77 : 78;
  const faceTopY = isTajani ? 24 : 25;

  // Ears
  for (const s of [-1, 1]) {
    const earX = cx + s * (headW + 1);
    surf.fillEllipse(earX, 51, 3.8, 7.0, skinShadow, 1);
    surf.fillEllipse(earX - s * 0.5, 50, 2.8, 5.8, skin, 1);
    surf.drawSegment(earX, 48, earX, 54, 0.7, skinDeep, 0.6);
  }

  const headPoly = [
    [cx - headW + 2, faceTopY],
    [cx + headW - 2, faceTopY],
    [cx + headW, 44],
    [cx + headW - 1, 58],
    [cx + jawW, 71],
    [cx + 6, chinY],
    [cx - 6, chinY],
    [cx - jawW, 71],
    [cx - headW + 1, 58],
    [cx - headW, 44]
  ];
  // Crisp outer graphic ink line around jaw/face
  surf.strokePolyline(headPoly, 1.0, ink, 0.72, true);
  surf.fillPolygon(headPoly, skin, 1);

  // Graphic PS1 planar shading across face (left key-lit, right sculpted shadow + rim light!)
  surf.fillPolygon(
    [[cx + 7, faceTopY + 2], [cx + headW - 1, 44], [cx + headW - 2, 58], [cx + jawW - 1, 71], [cx + 5, chinY - 1], [cx + 4, 62]],
    skinMid,
    0.46
  );
  surf.fillPolygon(
    [[cx + headW - 5, 44], [cx + headW - 1, 44], [cx + headW - 2, 58], [cx + jawW - 1, 71], [cx + jawW - 4, 69]],
    skinShadow,
    0.58
  );
  // Subtle forehead & cheekbone key-light planes
  surf.fillEllipse(cx - 5, 34, 10, 5, skinLit, 0.42);
  surf.fillEllipse(cx - 11, 55, 6, 4.2, skinLit, 0.40);
  surf.fillEllipse(cx + 11, 55, 5.2, 3.8, skinLit, 0.25);
  surf.blendEllipse(cx - 12, 58, 5.5, 3.5, blush, isMeloni || isSchlein ? 0.34 : 0.16, 1.4);
  surf.blendEllipse(cx + 12, 58, 5.5, 3.5, blush, isMeloni || isSchlein ? 0.28 : 0.14, 1.4);
  // Rim highlight on right cheek edge
  surf.drawSegment(cx + headW - 1, 46, cx + jawW, 69, 0.65, skinSpec, 0.58);

  // Forehead creases (Calenda, Tajani)
  if (isCalenda || isTajani) {
    surf.drawSegment(cx - 10, 34, cx + 10, 34, 0.55, skinShadow, isCalenda ? 0.62 : 0.45);
    surf.drawSegment(cx - 7, 31, cx + 7, 31, 0.5, skinShadow, 0.42);
    if (isCalenda) {
      surf.drawSegment(cx - 2, 38, cx - 2, 43, 0.6, skinDeep, 0.68);
      surf.drawSegment(cx + 2, 38, cx + 2, 43, 0.6, skinDeep, 0.68);
    }
  }

  // 5. Crisp Expressive Eyes & Eyebrows (y = 47)
  const eyeY = 47;
  const eyeOff = isMeloni ? 9.5 : 9.8;
  const iris = style.iris;
  const irisDark = scaleRgb(iris, 0.50);
  const irisHi = scaleRgb(iris, 1.38, 16, 18, 22);
  const browCol = isMeloni ? scaleRgb(hair, 0.56) : isTajani ? mixRgb(hair, silver, 0.62) : hairDark;

  for (const s of [-1, 1]) {
    const ex = cx + s * eyeOff;
    surf.blendEllipse(ex, eyeY - 1, 6.8, 4.6, skinShadow, 0.52, 1.4);

    const hw = isMeloni || isSchlein ? 5.2 : 4.8;
    const th = isMeloni || isSchlein ? 3.2 : isCalenda ? 2.2 : 2.7;
    const bh = isMeloni || isSchlein ? 2.5 : 2.1;
    surf.fillPolygon(
      [
        [ex - s * hw, eyeY],
        [ex - s * 2, eyeY - th],
        [ex + s * 2, eyeY - th],
        [ex + s * hw, eyeY - (isMeloni || isSchlein ? 0.6 : 0)],
        [ex + s * 2, eyeY + bh],
        [ex - s * 2, eyeY + bh]
      ],
      [248, 245, 238],
      0.98
    );
    // Upper lid cast shadow
    surf.drawSegment(ex - hw + 1, eyeY - th + 0.8, ex + hw - 1, eyeY - th + 0.8, 0.55, [180, 174, 176], 0.62);
    // Vivid iris + pupil + crisp white catchlight
    const ir = isMeloni || isSchlein ? 2.5 : 2.2;
    surf.fillEllipse(ex, eyeY + 0.2, ir, ir, irisDark, 0.98);
    surf.fillEllipse(ex, eyeY + 0.3, ir - 0.6, ir - 0.6, iris, 1.0);
    surf.blendPixel(ex, eyeY + 1.1, irisHi, 0.92);
    surf.fillEllipse(ex, eyeY + 0.2, 1.05, 1.05, [14, 10, 18], 1.0);
    surf.blendPixel(ex - 1, eyeY - 1, [255, 255, 250], 0.98);

    // Bold upper lash / eyeliner
    const wing = isMeloni || isSchlein ? -1.4 : -0.3;
    surf.drawQuadCurve(
      ex - s * (hw + 0.3), eyeY + 0.2,
      ex, eyeY - th - 0.8,
      ex + s * (hw + (isMeloni || isSchlein ? 1.5 : 0.4)), eyeY + wing,
      isMeloni || isSchlein ? 0.95 : 0.78,
      ink,
      0.98
    );

    // Character eyebrows
    const bIn = isCalenda ? 43.2 : isMeloni ? 42.0 : isConte ? 41.8 : 41.5;
    const bMid = isConte ? 38.0 : isMeloni ? 39.2 : isSchlein ? 39.2 : isCalenda ? 41.0 : 39.8;
    const bOut = isMeloni ? 40.5 : isConte ? 41.0 : isCalenda ? 40.5 : 41.5;
    const bThick = isCalenda || isSalvini || isTajani ? 1.45 : isMeloni ? 1.0 : 1.2;
    surf.drawSegment(cx + s * 4.2, bIn, cx + s * 10.2, bMid, bThick, browCol, 0.98);
    surf.drawSegment(cx + s * 10.2, bMid, cx + s * 16.0, bOut, bThick * 0.72, browCol, 0.94);
  }

  // 6. Sculpted Nose (prominent aquiline bridge for Schlein, clean refined nose for all!)
  const noseTipY = isSchlein ? 60.0 : 58.5;
  const noseW = isSchlein ? 3.0 : isSalvini ? 3.0 : isMeloni ? 2.0 : 2.4;
  surf.fillPolygon([[cx, 45.5], [cx + noseW, 46.5], [cx + noseW + 1.2, noseTipY], [cx, noseTipY]], skinShadow, 0.48);
  surf.drawSegment(cx - 0.6, 46, cx - 0.6, noseTipY - 1, isSchlein ? 1.1 : 0.85, skinLit, 0.88);
  surf.fillEllipse(cx - 0.4, noseTipY - 1, noseW * 0.52, 1.3, skinSpec, 0.72);
  surf.drawSegment(cx - noseW + 0.4, noseTipY + 1, cx + noseW - 0.4, noseTipY + 1, 0.55, skinShadow, 0.52);
  surf.blendPixel(cx - Math.round(noseW * 0.8), Math.round(noseTipY + 1), skinDeep, 0.90);
  surf.blendPixel(cx + Math.round(noseW * 0.8), Math.round(noseTipY + 1), skinDeep, 0.90);

  // Nasolabial lines (clean & youthful for Meloni/Schlein, expressive for Tajani/Calenda/Renzi)
  const foldA = isTajani || isCalenda ? 0.50 : isRenzi ? 0.42 : isMeloni || isSchlein ? 0.14 : 0.34;
  for (const s of [-1, 1]) {
    surf.drawQuadCurve(cx + s * (noseW + 2.0), noseTipY, cx + s * 9, 64, cx + s * 10.5, 69.5, 0.45, skinShadow, foldA);
  }

  // 7. Character-Specific Mouth & Expression (y = 66..71)
  const lipUp = style.lipColor;
  const lipLow = scaleRgb(lipUp, 1.18, 12, 8, 6);
  const mouthDark = [54, 20, 26];
  const teeth = [248, 244, 236];

  if (isRenzi) {
    // Iconic confident wide toothy smirk!
    surf.fillPolygon([[cx - 9, 67], [cx, 66], [cx + 10, 65.2], [cx + 7, 70.2], [cx, 70.8], [cx - 6, 70]], teeth, 0.98);
    surf.drawQuadCurve(cx - 9, 67, cx, 65.4, cx + 10, 65.2, 0.8, lipUp, 0.96);
    surf.drawQuadCurve(cx - 7, 70.2, cx, 71.5, cx + 8, 69.8, 0.85, lipLow, 0.92);
  } else {
    const mw = isSchlein ? 8.5 : isMeloni ? 7.5 : 7.8;
    const liftL = isConte ? -0.2 : isSchlein ? -1.2 : isTajani ? -0.8 : isCalenda ? 0.9 : 0;
    const liftR = isConte ? -1.6 : isSchlein ? -1.2 : isTajani ? -1.0 : isCalenda ? 0.9 : -0.3;
    surf.drawQuadCurve(cx - mw, 67 + liftL, cx - 2, 65.4, cx, 66.2, isMeloni || isSchlein ? 0.95 : 0.75, lipUp, 0.95);
    surf.drawQuadCurve(cx, 66.2, cx + 2, 65.4, cx + mw, 67 + liftR, isMeloni || isSchlein ? 0.95 : 0.75, lipUp, 0.95);
    surf.drawSegment(cx - mw - 0.5, 67.2 + liftL, cx, 67.2, 0.55, mouthDark, 0.96);
    surf.drawSegment(cx, 67.2, cx + mw + 0.5, 67.2 + liftR, 0.55, mouthDark, 0.96);
    if (isSchlein || isTajani) surf.drawSegment(cx - 4.5, 67.6, cx + 4.5, 67.6, 0.55, teeth, 0.82);
    surf.drawQuadCurve(cx - mw * 0.75, 69.2, cx, 70.2, cx + mw * 0.75, 69.2 + liftR * 0.3, isMeloni || isSchlein ? 1.05 : 0.85, lipLow, 0.90);
    surf.drawSegment(cx - 3, 69.5, cx + 3, 69.5, 0.45, skinSpec, 0.45);
  }
  surf.drawSegment(cx - 4, 73, cx + 4, 73, 0.55, skinDeep, 0.55);

  // 8. Signature Facial Hair (cohesive directional sculpted beards — zero TV-static speckles!)
  if (fighter.beard) {
    const darkB = scaleRgb(hair, 0.62);
    const midB = scaleRgb(hair, 0.86);
    const salt = mixRgb(hair, [202, 208, 218], 0.56);
    for (let y = 56; y <= 81; y += 1) {
      for (let x = 24; x <= 72; x += 1) {
        const dx = Math.abs(x - cx);
        const cheekLineY = 63 - Math.pow(Math.min(1, Math.max(0, (dx - 9) / 13)), 1.4) * 7;
        const inJaw = y >= 66 && dx <= 22 - Math.max(0, y - 70) * 1.15;
        const inCheek = y >= cheekLineY && y < 66 && dx >= 9 && dx <= 22;
        const inMustache = y >= 61 && y <= 66 && dx <= 9.5;
        if (!(inJaw || inCheek || inMustache)) continue;
        if (Math.abs(y - 67.5) <= 2.2 && dx <= 7.5) continue;
        const strand = (x * 3 + Math.floor(y / 2)) % 5;
        const isSilver = (y > 70 && dx < 9 && strand === 0) || (dx > 16 && strand === 2);
        const softTop = inCheek && y < cheekLineY + 2.5 ? Math.max(0, (y - cheekLineY) / 2.5) : 1;
        const underDark = y > 74 ? 0.82 : 1.0;
        const tone = isSilver ? salt : strand === 1 ? midB : darkB;
        surf.blendPixel(x, y, scaleRgb(tone, underDark), softTop * 0.92);
      }
    }
  } else if (isBonelli) {
    const darkB = scaleRgb(hair, 0.68);
    const salt = mixRgb(hair, [196, 204, 214], 0.54);
    for (let y = 60; y <= 79; y += 1) {
      for (let x = 28; x <= 68; x += 1) {
        const dx = Math.abs(x - cx);
        const inZone = (y >= 68 && dx <= 17 - Math.max(0, y - 71) * 1.2) || (y >= 62 && y <= 65.5 && dx <= 8.5);
        if (!inZone) continue;
        if (Math.abs(y - 67.5) <= 2.0 && dx <= 7) continue;
        const strand = (x * 2 + Math.floor(y / 2)) % 4;
        const isSilver = (y > 71 && dx < 8 && strand === 0) || (dx > 13 && strand === 3);
        surf.blendPixel(x, y, isSilver ? salt : darkB, strand === 1 ? 0.64 : 0.80);
      }
    }
  } else if (isCalenda) {
    const stubble = scaleRgb(hair, 0.74);
    for (let y = 62; y <= 78; y += 1) {
      for (let x = 27; x <= 69; x += 1) {
        const dx = Math.abs(x - cx);
        if (dx > 19 - Math.max(0, y - 69) * 1.0) continue;
        if (Math.abs(y - 67.5) <= 2.4 && dx <= 8) continue;
        const n = hash2d(x * 1.4, y * 1.4);
        surf.blendPixel(x, y, stubble, 0.14 + 0.14 * n);
      }
    }
  }

  // 9. Iconic Front Hair Sculpt & Organic Anisotropic Sheen (zero boxy beanie tops!)
  if (isMeloni) {
    // Sleek curved golden-blonde side-parted bob + diagonal sweeping fringe (no harsh dark line across crown!)
    surf.fillEllipse(cx, 22, 27, 10, hair, 1);
    surf.fillPolygon([[21, 28], [26, 16], [52, 14], [72, 19], [77, 30], [72, 34], [52, 26], [30, 32]], hair, 1);
    // Asymmetric side-part sweeping fringe lock across forehead
    surf.fillPolygon([[30, 18], [58, 17], [76, 30], [74, 42], [67, 35], [52, 26], [32, 28]], hair, 1);
    // Cheek-framing golden bob locks
    surf.fillPolygon([[20, 26], [28, 28], [27, 68], [32, 82], [22, 80], [18, 56]], hair, 1);
    surf.fillPolygon([[76, 28], [68, 30], [69, 68], [64, 82], [74, 80], [78, 56]], hair, 1);
    // Warm amber part line + golden anisotropic sheen
    surf.drawSegment(33, 15, 36, 23, 0.8, hairDark, 0.62);
    surf.drawQuadCurve(28, 21, 50, 18, 70, 26, 1.2, hairLit, 0.82);
    surf.drawSegment(23, 36, 23, 66, 0.9, hairLit, 0.52);
    surf.drawSegment(73, 38, 73, 66, 0.9, hairLit, 0.52);
  } else if (isSchlein) {
    // Lush curved wavy dark crown + organic framing curls
    surf.fillEllipse(cx, 23, 29, 11, hair, 1);
    surf.fillPolygon([[19, 32], [26, 16], [70, 16], [77, 32], [70, 35], [60, 25], [38, 25], [26, 35]], hair, 1);
    surf.fillPolygon([[18, 28], [28, 26], [26, 62], [30, 82], [18, 86], [14, 56]], hair, 1);
    surf.fillPolygon([[78, 28], [68, 26], [70, 62], [66, 82], [78, 86], [82, 56]], hair, 1);
    surf.drawQuadCurve(27, 21, 48, 17, 69, 21, 1.2, hairLit, 0.48);
    surf.drawQuadCurve(20, 42, 23, 52, 20, 64, 0.9, hairLit, 0.42);
    surf.drawQuadCurve(76, 42, 73, 52, 76, 64, 0.9, hairLit, 0.42);
  } else if (isConte) {
    // Immaculate swept-back glossy pompadour with angled side-part waves & silver temples
    surf.fillPolygon([[24, 34], [25, 19], [36, 11], [54, 9], [69, 14], [73, 23], [72, 34], [64, 27], [48, 23], [32, 28]], hair, 1);
    // Angled combed pompadour sheen strokes
    surf.drawQuadCurve(31, 21, 45, 14, 64, 16, 1.1, hairLit, 0.65);
    surf.drawQuadCurve(36, 24, 52, 18, 68, 22, 0.85, hairLit, 0.45);
    // Smooth silver temple streaks
    surf.fillPolygon([[24, 32], [29, 33], [28, 45], [24, 44]], mixRgb(hair, silver, 0.58), 0.92);
    surf.fillPolygon([[67, 33], [72, 32], [72, 44], [68, 45]], mixRgb(hair, silver, 0.58), 0.92);
  } else if (isTajani) {
    // Natural curved bright silver-white statesman sweep with high mature forehead
    surf.fillEllipse(cx, 23, 24, 10, hair, 1);
    surf.fillPolygon([[24, 36], [26, 20], [44, 13], [64, 15], [72, 22], [72, 36], [66, 30], [56, 25], [38, 26], [29, 32]], hair, 1);
    surf.drawQuadCurve(33, 20, 50, 17, 67, 21, 1.2, [248, 250, 255], 0.75);
    surf.drawSegment(33, 18, 36, 25, 0.7, hairDark, 0.45);
    surf.fillRect(24, 34, 4, 11, hairDark, 0.78);
    surf.fillRect(68, 34, 4, 11, hairDark, 0.78);
  } else if (isRenzi) {
    // Crisp dark brown angled executive quiff
    surf.fillPolygon([[25, 34], [26, 19], [38, 12], [60, 10], [72, 19], [71, 34], [64, 27], [48, 24], [32, 28]], hair, 1);
    surf.drawQuadCurve(34, 19, 49, 13, 66, 17, 1.1, hairLit, 0.60);
    surf.drawQuadCurve(39, 22, 54, 18, 67, 22, 0.75, hairLit, 0.36);
  } else if (isCalenda) {
    // Natural swept textured salt-and-pepper crown with subtle side part
    surf.fillEllipse(cx, 23, 25, 11, hair, 1);
    surf.fillPolygon([[22, 36], [24, 19], [40, 12], [64, 13], [74, 21], [74, 36], [67, 29], [48, 26], [30, 29]], hair, 1);
    surf.drawQuadCurve(30, 20, 48, 16, 67, 20, 1.1, hairLit, 0.48);
    surf.drawSegment(34, 15, 36, 24, 0.7, hairDark, 0.55);
    surf.fillRect(23, 35, 4, 13, mixRgb(hair, silver, 0.42), 0.85);
    surf.fillRect(69, 35, 4, 13, mixRgb(hair, silver, 0.42), 0.85);
  } else if (isBonelli) {
    // Tousled wavy eco-activist crown with organic messy locks (not a flat cylinder!)
    surf.fillEllipse(cx, 23, 25, 11, hair, 1);
    surf.fillPolygon([[23, 36], [24, 19], [36, 12], [50, 10], [65, 13], [73, 20], [74, 35], [66, 28], [56, 25], [46, 28], [36, 26], [28, 30]], hair, 1);
    // Organic tousled curls & silver wisps
    surf.drawQuadCurve(29, 21, 42, 14, 56, 18, 1.1, hairLit, 0.52);
    surf.drawQuadCurve(46, 16, 58, 14, 70, 22, 1.0, silver, 0.42);
    surf.drawQuadCurve(34, 24, 48, 21, 64, 25, 0.8, hairDark, 0.45);
  } else {
    // Salvini: natural cropped executive-casual cut with curved top & slightly receded temples
    surf.fillEllipse(cx, 24, 24, 10, hair, 1);
    surf.fillPolygon([[23, 36], [25, 21], [42, 15], [58, 15], [71, 21], [73, 36], [66, 29], [56, 27], [40, 27], [30, 29]], hair, 1);
    surf.drawQuadCurve(33, 21, 48, 18, 63, 21, 1.0, hairLit, 0.44);
    surf.fillRect(23, 36, 4, 18, hairDark, 0.90);
    surf.fillRect(69, 36, 4, 18, hairDark, 0.90);
  }

  // 10. Tailored Glasses (Salvini wire-rim, Tajani diplomat frames, Bonelli bold frames)
  if (fighter.glasses) {
    const frameCol = isSalvini ? [102, 112, 126] : isBonelli ? [44, 32, 26] : [30, 32, 42];
    const thick = isSalvini ? 0.85 : isBonelli ? 1.25 : 1.05;
    const rx = isBonelli ? 7.2 : 7.5;
    const ry = isSalvini ? 4.8 : isBonelli ? 5.8 : 5.2;
    for (const s of [-1, 1]) {
      const gx = cx + s * 10.2;
      const gy = 47.5;
      // Subtle translucent lens glare
      surf.fillRect(gx - rx + 1, gy - ry + 1, rx * 2 - 2, ry * 2 - 2, [205, 232, 255], 0.18);
      surf.drawSegment(gx - rx + 2, gy - ry + 2, gx - 1, gy + ry - 2, 0.6, [255, 255, 255], 0.36);
      // Crisp frame border
      surf.strokePolyline(
        [
          [gx - rx, gy - ry],
          [gx + rx, gy - ry],
          [gx + rx, gy + ry],
          [gx - rx, gy + ry]
        ],
        thick,
        frameCol,
        0.98,
        true
      );
      // Temple arms back to ears
      surf.drawSegment(gx + s * rx, gy - 1, cx + s * (headW + 1), gy - 1, 0.85, frameCol, 0.95);
    }
    // Bridge
    surf.drawSegment(cx - 2.6, 46.5, cx + 2.6, 46.5, thick, frameCol, 0.98);
  }

  // 11. Subtle Arcade Frame Inner Bevel Trim
  surf.drawSegment(0, 0, PORTRAIT_W - 1, 0, 0.5, accent, 0.45);
  surf.drawSegment(0, PORTRAIT_H - 1, PORTRAIT_W - 1, PORTRAIT_H - 1, 0.5, ink, 0.65);

  return surf;
}

let fallbackScratchCanvas = null;

function blitProceduralFallback(canvas, surf) {
  const ctx = canvas.getContext?.("2d");
  if (!ctx) return;
  const cw = canvas.width || PORTRAIT_W;
  const ch = canvas.height || PORTRAIT_H;
  if (cw === surf.width && ch === surf.height) {
    surf.blitToCanvas(canvas);
    return;
  }
  if (typeof document !== "undefined" && typeof document.createElement === "function" && typeof ctx.drawImage === "function") {
    if (!fallbackScratchCanvas) {
      fallbackScratchCanvas = document.createElement("canvas");
      fallbackScratchCanvas.width = surf.width;
      fallbackScratchCanvas.height = surf.height;
    }
    surf.blitToCanvas(fallbackScratchCanvas);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(fallbackScratchCanvas, 0, 0, surf.width, surf.height, 0, 0, cw, ch);
    return;
  }
  surf.blitToCanvas(canvas);
}

/**
 * Draw a high-craft serialized arcade portrait onto any 2D canvas, falling back
 * instantaneously to the cached 96x112 procedural PixelSurface if serialized art
 * is still loading or running in headless Node tests.
 */
export function drawFighterPortrait(canvas, fighter, options = {}) {
  if (!canvas || !fighter) return;
  const ctx = typeof canvas.getContext === "function" ? canvas.getContext("2d") : null;
  const serialized = getPortraitImage(fighter.id);

  if (serialized && ctx && typeof ctx.drawImage === "function") {
    const cw = canvas.width || PORTRAIT_W;
    const ch = canvas.height || PORTRAIT_H;
    const iw = serialized.naturalWidth || serialized.width || cw;
    const ih = serialized.naturalHeight || serialized.height || ch;

    // Aspect-cover crop anchored slightly toward top so heads/hair never clip
    const targetAspect = cw / Math.max(ch, 1);
    const imgAspect = iw / Math.max(ih, 1);
    let sx = 0;
    let sy = 0;
    let sw = iw;
    let sh = ih;
    if (imgAspect > targetAspect) {
      sw = ih * targetAspect;
      sx = (iw - sw) * 0.5;
    } else if (imgAspect < targetAspect) {
      sh = iw / targetAspect;
      sy = (ih - sh) * 0.18;
    }

    ctx.save?.();
    ctx.imageSmoothingEnabled = true;
    if ("imageSmoothingQuality" in ctx) ctx.imageSmoothingQuality = "high";
    if (options.mirror) {
      ctx.translate?.(cw, 0);
      ctx.scale?.(-1, 1);
    }
    ctx.drawImage(serialized, sx, sy, sw, sh, 0, 0, cw, ch);
    ctx.restore?.();

    // Subtle arcade bevel highlight matching fighter accent color
    if (typeof ctx.fillRect === "function") {
      ctx.fillStyle = fighter.accent || "#f5cf48";
      ctx.globalAlpha = 0.55;
      ctx.fillRect(0, 0, cw, Math.max(1, Math.round(ch * 0.014)));
      ctx.fillStyle = "#120c18";
      ctx.globalAlpha = 0.65;
      ctx.fillRect(0, ch - Math.max(1, Math.round(ch * 0.016)), cw, Math.max(1, Math.round(ch * 0.016)));
      ctx.globalAlpha = 1;
    }
    return;
  }

  let surf = portraitCache.get(fighter.id);
  if (!surf) {
    surf = renderFighterPortraitSurface(fighter);
    portraitCache.set(fighter.id, surf);
  }
  blitProceduralFallback(canvas, surf);
}

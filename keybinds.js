export const KEYBIND_PRESETS = {
  default: {
    id: "default",
    label: "WASD + UIJK",
    binds: {
      left: "a",
      right: "d",
      up: "w",
      down: "s",
      guard: "shift",
      punchL: "u",
      punchR: "i",
      kickL: "j",
      kickR: "k",
      special: "l",
      grab: "h"
    }
  },
  arrows: {
    id: "arrows",
    label: "ARROWS + ZXCV",
    binds: {
      left: "arrowleft",
      right: "arrowright",
      up: "arrowup",
      down: "arrowdown",
      guard: "shift",
      punchL: "z",
      punchR: "x",
      kickL: "c",
      kickR: "v",
      special: "a",
      grab: "s"
    }
  },
  compact: {
    id: "compact",
    label: "WASD + JKL;",
    binds: {
      left: "a",
      right: "d",
      up: "w",
      down: "s",
      guard: "shift",
      punchL: "j",
      punchR: "k",
      kickL: "n",
      kickR: "m",
      special: "l",
      grab: "h"
    }
  }
};

export const DEFAULT_1P_KEYBINDS = KEYBIND_PRESETS.default.binds;

export function resolvePreset(presetId = "default") {
  const preset = KEYBIND_PRESETS[presetId] || KEYBIND_PRESETS.default;
  return { ...preset.binds };
}

export function buildActionMapFromKeybinds(binds) {
  const source = binds && typeof binds === "object" ? binds : DEFAULT_1P_KEYBINDS;
  const map = {};
  for (const [action, key] of Object.entries(source)) {
    if (!key) continue;
    map[String(key).toLowerCase()] = action;
  }

  // Preserve Arrow fallbacks when using default WASD movement with unbound arrow keys
  const isDefaultMovement =
    map.a === "left" &&
    map.d === "right" &&
    map.w === "up" &&
    map.s === "down";
  const arrowsUnbound =
    !map.arrowleft &&
    !map.arrowright &&
    !map.arrowup &&
    !map.arrowdown;

  if (isDefaultMovement && arrowsUnbound) {
    map.arrowleft = "left";
    map.arrowright = "right";
    map.arrowup = "up";
    map.arrowdown = "down";
  }

  map.escape = "pause";
  map.p = "pause";
  return map;
}

const KEY_LABELS = {
  arrowleft: "←",
  arrowright: "→",
  arrowup: "↑",
  arrowdown: "↓",
  shift: "SHIFT",
  shiftleft: "SHIFT",
  shiftright: "SHIFT",
  escape: "ESC",
  enter: "ENTER",
  tab: "TAB",
  backspace: "BKSP",
  control: "CTRL",
  alt: "ALT",
  space: "SPACE",
  " ": "SPACE"
};

export function formatKeyLabel(key) {
  if (key === null || key === undefined) return "";
  const raw = String(key);
  if (!raw) return "";
  const lower = raw.toLowerCase();
  if (Object.prototype.hasOwnProperty.call(KEY_LABELS, lower)) {
    return KEY_LABELS[lower];
  }
  return raw.toUpperCase();
}

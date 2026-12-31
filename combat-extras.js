export const THROW_CONFIG = {
  range: 1.05,
  damage: 14,
  breakWindow: 0.16,
  windup: 0.12,
  duration: 0.44
};

export const JUGGLE_DAMAGE_SCALING = [1.0, 0.85, 0.70, 0.55];

export const COMMAND_NORMALS = {
  meloni: {
    name: "Gomito Sovranista",
    inputLabel: "FWD + RP",
    kind: "command-normal",
    height: "mid",
    damage: 11,
    range: 1.45,
    windup: 0.14,
    duration: 0.38,
    knockdown: false,
    launch: false,
    low: false,
    armor: false,
    pushback: 2.2,
    limb: "rightPunch",
    description: "Fast rush-in mid elbow"
  },
  salvini: {
    name: "Ginocchiata Ruspa",
    inputLabel: "FWD + RP",
    kind: "command-normal",
    height: "mid",
    damage: 13,
    range: 1.5,
    windup: 0.24,
    duration: 0.50,
    knockdown: true,
    launch: false,
    low: false,
    armor: true,
    pushback: 2.8,
    limb: "rightKick",
    description: "Armored heavy overhead strike"
  },
  tajani: {
    name: "Valigetta di Procedura",
    inputLabel: "FWD + RP",
    kind: "command-normal",
    height: "mid",
    damage: 10,
    range: 1.75,
    windup: 0.17,
    duration: 0.42,
    knockdown: false,
    launch: false,
    low: false,
    armor: false,
    pushback: 3.4,
    limb: "rightPunch",
    description: "Long mid briefcase shove"
  },
  renzi: {
    name: "Calcio Rottamatore",
    inputLabel: "FWD + RP",
    kind: "command-normal",
    height: "low",
    damage: 10,
    range: 1.52,
    windup: 0.15,
    duration: 0.40,
    knockdown: true,
    launch: false,
    low: true,
    armor: false,
    pushback: 2.2,
    limb: "rightKick",
    description: "Swift evasive low sweep"
  },
  calenda: {
    name: "Dito Puntato",
    inputLabel: "FWD + RP",
    kind: "command-normal",
    height: "mid",
    damage: 11,
    range: 1.82,
    windup: 0.16,
    duration: 0.40,
    knockdown: false,
    launch: false,
    low: false,
    armor: false,
    pushback: 3.0,
    limb: "rightPunch",
    description: "Long-range lecture poke"
  },
  schlein: {
    name: "Slancio Armocromatico",
    inputLabel: "FWD + RP",
    kind: "command-normal",
    height: "mid",
    damage: 10,
    range: 1.46,
    windup: 0.18,
    duration: 0.43,
    knockdown: false,
    launch: true,
    low: false,
    armor: false,
    pushback: 2.0,
    limb: "rightPunch",
    description: "Quick mid pop-up launcher"
  },
  conte: {
    name: "Stoccata del Professore",
    inputLabel: "FWD + RP",
    kind: "command-normal",
    height: "mid",
    damage: 12,
    range: 1.72,
    windup: 0.16,
    duration: 0.42,
    knockdown: false,
    launch: false,
    low: false,
    armor: false,
    pushback: 2.6,
    limb: "rightPunch",
    description: "Crisp mid thrust with high counter value"
  },
  bonelli: {
    name: "Frustata Verde",
    inputLabel: "FWD + RP",
    kind: "command-normal",
    height: "low",
    damage: 11,
    range: 1.65,
    windup: 0.17,
    duration: 0.44,
    knockdown: false,
    launch: false,
    low: true,
    armor: false,
    pushback: 2.5,
    limb: "leftKick",
    description: "Wide low-mid sweeping kick"
  }
};

export function getCommandNormal(fighterId) {
  return COMMAND_NORMALS[fighterId] || null;
}

export function createThrowAttack(combatant) {
  return {
    kind: "throw",
    isThrow: true,
    unblockable: true,
    height: "mid",
    damage: THROW_CONFIG.damage,
    range: THROW_CONFIG.range,
    windup: THROW_CONFIG.windup,
    duration: THROW_CONFIG.duration,
    knockdown: true,
    limb: "rightPunch",
    color: combatant?.definition?.accent || "#f5cf48"
  };
}

export function scaleJuggleDamage(baseDamage, juggleHitIndex = 0) {
  const index = Number.isFinite(juggleHitIndex) ? Math.floor(juggleHitIndex) : 0;
  const clamped = Math.max(0, Math.min(JUGGLE_DAMAGE_SCALING.length - 1, index));
  return baseDamage * JUGGLE_DAMAGE_SCALING[clamped];
}

const SPECIAL_ENHANCEMENTS = {
  tajani: { counterRiposte: true, multiShot: 1, wideZ: 0.85, groundWave: false },
  calenda: { counterRiposte: false, multiShot: 3, wideZ: 0.85, groundWave: false },
  schlein: { counterRiposte: false, multiShot: 1, wideZ: 1.65, groundWave: false },
  conte: { counterRiposte: false, multiShot: 1, wideZ: 1.05, groundWave: true }
};

const DEFAULT_SPECIAL_ENHANCEMENTS = {
  counterRiposte: false,
  multiShot: 1,
  wideZ: 0.85,
  groundWave: false
};

export function getSpecialEnhancements(fighterId) {
  return { ...(SPECIAL_ENHANCEMENTS[fighterId] || DEFAULT_SPECIAL_ENHANCEMENTS) };
}

export const TRAINING_DUMMY_MODES = ["stand", "guard", "crouch", "attack", "parry"];

const ACTION_LABELS = {
  left: "←",
  right: "→",
  up: "↑",
  down: "↓",
  guard: "GUARD",
  punchL: "LP",
  punchR: "RP",
  kickL: "LK",
  kickR: "RK",
  launcher: "LAUNCH",
  special: "SP",
  parry: "PARRY",
  grab: "GRAB"
};

const DUMMY_ATTACK_CYCLE = ["u", "j", "i"];
const DUMMY_ATTACK_INTERVAL = 1.35;
const DUMMY_PARRY_INTERVAL = 1.2;
const DUMMY_PARRY_WINDOW = 0.15;
const AUTO_REFILL_DELAY = 1.5;

const internalTrackers = new WeakMap();

function getTracker(state) {
  let tracker = internalTrackers.get(state);
  if (!tracker) {
    tracker = { attackIndex: 0, parryTimer: 0 };
    internalTrackers.set(state, tracker);
  }
  return tracker;
}

export function createTrainingState() {
  return {
    dummyMode: "stand",
    inputHistory: [],
    lastTelemetry: "",
    idleTimer: 0,
    attackTimer: 1.2,
    maxHistory: 10
  };
}

export function recordTrainingInput(state, action, label = null) {
  if (!state) return null;
  if (!Array.isArray(state.inputHistory)) state.inputHistory = [];
  const mapped = ACTION_LABELS[action] || String(action || "").toUpperCase();
  const entry = {
    action,
    label: label || mapped,
    time: Date.now()
  };
  state.inputHistory.push(entry);
  const limit = state.maxHistory || 10;
  if (state.inputHistory.length > limit) {
    state.inputHistory.splice(0, state.inputHistory.length - limit);
  }
  return entry;
}

export function formatInputHistory(state) {
  if (!state || !Array.isArray(state.inputHistory)) return [];
  return state.inputHistory.map((entry) => entry.label);
}

export function formatHitTelemetry({
  attack = null,
  outcome = "hit",
  damage = 0,
  counter = false,
  height
} = {}) {
  const resolvedHeight = String(
    height ||
    attack?.height ||
    (attack?.low ? "low" : attack?.high === false ? "mid" : attack ? "high" : "mid")
  ).toUpperCase();

  const parts = [resolvedHeight];
  const normOutcome = String(outcome || "hit").toLowerCase();
  const roundedDamage = Math.max(0, Math.round(Number(damage) || 0));

  if (normOutcome === "block" || normOutcome === "blocked") {
    parts.push("BLOCKED");
    if (roundedDamage > 0) parts.push(`${roundedDamage} DMG`);
  } else if (normOutcome === "duck" || normOutcome === "ducked") {
    parts.push("DUCKED");
  } else if (normOutcome === "parry" || normOutcome === "parried") {
    parts.push("PARRIED");
  } else if (normOutcome === "sidestep" || normOutcome === "dodged") {
    parts.push("SIDESTEPPED");
  } else {
    if (counter) {
      parts.push("COUNTER");
    } else if (normOutcome !== "hit") {
      parts.push(normOutcome.toUpperCase());
    }
    parts.push(`${roundedDamage} DMG`);
  }

  return parts.join(" · ");
}

export function stepTrainingDummy(state, dummy, player, dt, { onAttack = null } = {}) {
  if (!state || !dummy || !player) return;
  const delta = Math.max(0, Number(dt) || 0);
  const tracker = getTracker(state);
  const mode = TRAINING_DUMMY_MODES.includes(state.dummyMode) ? state.dummyMode : "stand";
  const dummyFree = !dummy.attack && !dummy.airborne && (dummy.stun || 0) <= 0;

  if (mode === "stand") {
    dummy.blocking = false;
    dummy.guardMode = null;
  } else if (mode === "guard") {
    if (dummyFree) {
      dummy.blocking = true;
      dummy.guardMode = "standing";
      dummy.blockTimer = 0.2;
    }
  } else if (mode === "crouch") {
    if (dummyFree) {
      dummy.blocking = true;
      dummy.guardMode = "low";
      dummy.blockTimer = 0.2;
    }
  } else if (mode === "parry") {
    dummy.blocking = false;
    dummy.guardMode = null;
    tracker.parryTimer -= delta;
    if (tracker.parryTimer <= 0) {
      dummy.parryTimer = DUMMY_PARRY_WINDOW;
      tracker.parryTimer = DUMMY_PARRY_INTERVAL;
    }
  } else if (mode === "attack") {
    dummy.blocking = false;
    dummy.guardMode = null;
    state.attackTimer -= delta;
    if (state.attackTimer <= 0) {
      state.attackTimer = DUMMY_ATTACK_INTERVAL;
      const step = DUMMY_ATTACK_CYCLE[tracker.attackIndex % DUMMY_ATTACK_CYCLE.length];
      tracker.attackIndex = (tracker.attackIndex + 1) % DUMMY_ATTACK_CYCLE.length;
      onAttack?.(dummy, step);
    }
  }

  const bothIdle =
    !player.attack &&
    !dummy.attack &&
    !dummy.airborne &&
    (dummy.stun || 0) <= 0 &&
    (player.stun || 0) <= 0;

  if (bothIdle) {
    state.idleTimer += delta;
    if (state.idleTimer >= AUTO_REFILL_DELAY) {
      dummy.health = dummy.maxHealth || 100;
      player.health = player.maxHealth || 100;
      player.superMeter = 100;
    }
  } else {
    state.idleTimer = 0;
  }
}

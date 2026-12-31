import assert from "node:assert/strict";
import test from "node:test";
import { fighters } from "../fighters.js";
import {
  THROW_CONFIG,
  JUGGLE_DAMAGE_SCALING,
  COMMAND_NORMALS,
  getCommandNormal,
  createThrowAttack,
  scaleJuggleDamage,
  getSpecialEnhancements
} from "../combat-extras.js";
import {
  GUARD_CANCEL_COST,
  ROUND_METER_CARRYOVER,
  carryOverSuperMeter,
  canGuardCancel,
  spendGuardCancel
} from "../super-meter.js";
import {
  InputManager,
  keyboardActions,
  p1VersusKeyboardActions,
  p2VersusKeyboardActions,
  gamepadActions
} from "../input.js";

test("all 8 fighters have balanced 12-point stats, distinct archetype pairs, and unique command normals", () => {
  assert.equal(fighters.length, 8);

  const byId = new Map(fighters.map((f) => [f.id, f]));
  const moveNames = new Set();

  for (const fighter of fighters) {
    const { speed, power, range } = fighter.stats;
    for (const val of [speed, power, range]) {
      assert.ok(val >= 2 && val <= 5, `${fighter.id} stat ${val} out of 2..5 range`);
    }
    assert.equal(speed + power + range, 12, `${fighter.id} stat total should be 12`);

    const cmd = getCommandNormal(fighter.id);
    assert.ok(cmd, `${fighter.id} should have a command normal`);
    assert.equal(cmd, COMMAND_NORMALS[fighter.id]);
    assert.equal(fighter.commandNormal, cmd);
    assert.equal(cmd.inputLabel, "FWD + RP");
    assert.equal(cmd.kind, "command-normal");
    assert.ok(cmd.damage >= 10 && cmd.damage <= 13);
    assert.ok(cmd.range >= 1.4 && cmd.range <= 1.9);
    assert.ok(typeof cmd.description === "string" && cmd.description.length > 0);
    moveNames.add(cmd.name);
  }

  assert.equal(moveNames.size, 8, "every fighter should have a unique command normal name");
  assert.equal(getCommandNormal("unknown-fighter"), null);

  // Verify previously identical pairs now have distinct stat profiles
  assert.notDeepEqual(byId.get("meloni").stats, byId.get("renzi").stats);
  assert.notDeepEqual(byId.get("schlein").stats, byId.get("bonelli").stats);
  assert.deepEqual(byId.get("tajani").stats, { speed: 3, power: 4, range: 5 });

  // Spot-check archetype signatures on command normals
  assert.equal(getCommandNormal("salvini").armor, true);
  assert.equal(getCommandNormal("salvini").knockdown, true);
  assert.equal(getCommandNormal("renzi").low, true);
  assert.equal(getCommandNormal("renzi").height, "low");
  assert.equal(getCommandNormal("schlein").launch, true);
  assert.equal(getCommandNormal("bonelli").low, true);
  assert.equal(getCommandNormal("bonelli").limb, "leftKick");
});

test("createThrowAttack, scaleJuggleDamage progression, and getSpecialEnhancements match contract", () => {
  assert.deepEqual(THROW_CONFIG, {
    range: 1.05,
    damage: 14,
    breakWindow: 0.16,
    windup: 0.12,
    duration: 0.44
  });

  const throwAtk = createThrowAttack({ definition: { accent: "#ee6a55" } });
  assert.deepEqual(throwAtk, {
    kind: "throw",
    isThrow: true,
    unblockable: true,
    height: "mid",
    damage: 14,
    range: 1.05,
    windup: 0.12,
    duration: 0.44,
    knockdown: true,
    limb: "rightPunch",
    color: "#ee6a55"
  });

  const defaultThrow = createThrowAttack(null);
  assert.equal(defaultThrow.color, "#f5cf48");

  assert.deepEqual(JUGGLE_DAMAGE_SCALING, [1.0, 0.85, 0.70, 0.55]);
  assert.equal(scaleJuggleDamage(20, 0), 20);
  assert.equal(scaleJuggleDamage(20, 1), 17);
  assert.equal(scaleJuggleDamage(20, 2), 14);
  assert.equal(scaleJuggleDamage(20, 3), 11);
  assert.equal(scaleJuggleDamage(20, 8), 11, "juggle scaling should floor at 0.55");
  assert.equal(scaleJuggleDamage(20, -1), 20, "negative juggle index should clamp to 0");

  assert.deepEqual(getSpecialEnhancements("tajani"), {
    counterRiposte: true,
    multiShot: 1,
    wideZ: 0.85,
    groundWave: false
  });
  assert.deepEqual(getSpecialEnhancements("calenda"), {
    counterRiposte: false,
    multiShot: 3,
    wideZ: 0.85,
    groundWave: false
  });
  assert.deepEqual(getSpecialEnhancements("schlein"), {
    counterRiposte: false,
    multiShot: 1,
    wideZ: 1.65,
    groundWave: false
  });
  assert.deepEqual(getSpecialEnhancements("conte"), {
    counterRiposte: false,
    multiShot: 1,
    wideZ: 1.05,
    groundWave: true
  });
  assert.deepEqual(getSpecialEnhancements("meloni"), {
    counterRiposte: false,
    multiShot: 1,
    wideZ: 0.85,
    groundWave: false
  });
});

test("carryOverSuperMeter retains 50% between rounds and Guard Cancel enforces 50 meter + blocking state", () => {
  assert.equal(GUARD_CANCEL_COST, 50);
  assert.equal(ROUND_METER_CARRYOVER, 0.5);

  const fighter = { superMeter: 75, blocking: false, blockTimer: 0, guardMode: null };
  assert.equal(carryOverSuperMeter(fighter), 37);
  assert.equal(fighter.superMeter, 37);

  fighter.superMeter = 100;
  assert.equal(carryOverSuperMeter(fighter), 50);
  assert.equal(fighter.superMeter, 50);
  assert.equal(carryOverSuperMeter(null), 0);

  // Not blocking -> cannot guard cancel even with 50+ meter
  assert.equal(canGuardCancel(fighter), false);
  assert.equal(spendGuardCancel(fighter), false);
  assert.equal(fighter.superMeter, 50);

  // Blocking with < 50 meter -> cannot guard cancel
  fighter.superMeter = 49;
  fighter.blocking = true;
  assert.equal(canGuardCancel(fighter), false);
  assert.equal(spendGuardCancel(fighter), false);
  assert.equal(fighter.superMeter, 49);

  // Blocking with >= 50 meter -> succeeds and spends 50
  fighter.superMeter = 65;
  assert.equal(canGuardCancel(fighter), true);
  assert.equal(spendGuardCancel(fighter), true);
  assert.equal(fighter.superMeter, 15);

  // Also works via blockTimer or standing/low guardMode
  assert.equal(canGuardCancel({ superMeter: 50, blockTimer: 0.15 }), true);
  assert.equal(canGuardCancel({ superMeter: 50, guardMode: "standing" }), true);
  assert.equal(canGuardCancel({ superMeter: 50, guardMode: "low" }), true);
  assert.equal(canGuardCancel({ superMeter: 50, guardMode: "none" }), false);
});

test("input.js exposes grab bindings cleanly in 1P arcade, 2P versus split, and gamepad modes", () => {
  assert.equal(keyboardActions.h, "grab");
  assert.equal(p1VersusKeyboardActions.e, "grab");
  assert.equal(p2VersusKeyboardActions.i, "grab");
  assert.equal(p2VersusKeyboardActions.numpad9, "grab");

  // Confirm P1 and P2 versus bindings remain completely disjoint
  for (const token of Object.keys(p1VersusKeyboardActions)) {
    assert.equal(Object.hasOwn(p2VersusKeyboardActions, token), false, `conflict on ${token}`);
  }

  const manager = new InputManager({ mode: "arcade" });
  assert.deepEqual(manager.resolveKeyboardEvent({ key: "h", code: "KeyH" }), {
    slot: 1,
    action: "grab",
    token: "h"
  });

  manager.setMode("versus");
  assert.deepEqual(manager.resolveKeyboardEvent({ key: "e", code: "KeyE" }), {
    slot: 1,
    action: "grab",
    token: "e"
  });
  assert.deepEqual(manager.resolveKeyboardEvent({ key: "i", code: "KeyI" }), {
    slot: 2,
    action: "grab",
    token: "i"
  });
  assert.deepEqual(manager.resolveKeyboardEvent({ key: "9", code: "Numpad9" }), {
    slot: 2,
    action: "grab",
    token: "numpad9"
  });

  // L2 trigger (button 6) maps to grab on standard gamepad
  const buttons = Array.from({ length: 16 }, () => ({ pressed: false }));
  assert.equal(gamepadActions({ buttons, axes: [0, 0] }).grab, false);
  buttons[6].pressed = true;
  assert.equal(gamepadActions({ buttons, axes: [0, 0] }).grab, true);
});

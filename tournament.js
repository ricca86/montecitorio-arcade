const opponentOrder = ["bonelli", "calenda", "tajani", "renzi", "salvini", "schlein", "conte", "meloni"];

export const DIFFICULTY_PRESETS = {
  easy: { id: "easy", label: "EASY", stage: 0 },
  normal: { id: "normal", label: "NORMAL", stage: 3 },
  hard: { id: "hard", label: "HARD", stage: 5 },
  chigi: { id: "chigi", label: "PALAZZO CHIGI", stage: 7 }
};

export const SURVIVAL_HEAL_AMOUNT = 25;

function shufflePrefix(list, count, rng = Math.random) {
  const result = [...list];
  const limit = Math.min(count, result.length);
  for (let i = limit - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

export class TournamentManager {
  constructor(playerId, options = {}) {
    if (!opponentOrder.includes(playerId)) throw new Error(`Unknown fighter: ${playerId}`);
    this.playerId = playerId;
    const baseLadder = [...opponentOrder.filter((id) => id !== playerId), playerId === "meloni" ? "schlein" : "meloni"];
    this.ladder = options?.shuffle === true
      ? shufflePrefix(baseLadder, 6, options?.rng || Math.random)
      : baseLadder;
    this.currentStage = 0;
    this.roundWins = { player: 0, cpu: 0 };
    this.totalScore = 0;
    this.winStreak = 0;
  }

  get opponentId() {
    return this.ladder[this.currentStage];
  }

  get roundLabel() {
    const round = this.roundWins.player + this.roundWins.cpu + 1;
    return round === 3 ? "FINAL ROUND" : `ROUND ${round}`;
  }

  recordRound(winner, health = 0) {
    if (winner !== "player" && winner !== "cpu") throw new Error(`Invalid round winner: ${winner}`);
    this.roundWins[winner] += 1;
    if (winner === "player") {
      this.winStreak += 1;
      this.totalScore += 1000 + Math.round(health * 10);
    } else {
      this.winStreak = 0;
    }
    if (this.roundWins[winner] < 2) return "round";
    if (winner === "cpu") return "continue";
    if (this.currentStage === this.ladder.length - 1) return "champion";
    this.currentStage += 1;
    this.roundWins = { player: 0, cpu: 0 };
    return "stage";
  }

  retry() {
    this.roundWins = { player: 0, cpu: 0 };
    this.totalScore = 0;
    this.winStreak = 0;
  }
}

export class VersusManager {
  constructor(playerId, opponentId, options = {}) {
    if (!opponentOrder.includes(playerId)) throw new Error(`Unknown fighter: ${playerId}`);
    if (!opponentOrder.includes(opponentId)) throw new Error(`Unknown fighter: ${opponentId}`);
    this.playerId = playerId;
    this.opponentId = opponentId;
    this.roundsToWin = Math.max(1, Number(options?.roundsToWin) || 2);
    this.currentStage = 0;
    this.roundWins = { player: 0, cpu: 0 };
    this.totalScore = 0;
    this.winStreak = 0;
  }

  get roundLabel() {
    if (this.roundWins.player === this.roundsToWin - 1 && this.roundWins.cpu === this.roundsToWin - 1) {
      return "FINAL ROUND";
    }
    const round = this.roundWins.player + this.roundWins.cpu + 1;
    return `ROUND ${round}`;
  }

  recordRound(winner) {
    if (winner !== "player" && winner !== "cpu") throw new Error(`Invalid round winner: ${winner}`);
    this.roundWins[winner] += 1;
    if (this.roundWins[winner] < this.roundsToWin) return "round";
    return winner === "player" ? "versus-p1" : "versus-p2";
  }

  retry() {
    this.roundWins = { player: 0, cpu: 0 };
  }
}

export class QuickMatchManager {
  constructor(playerId, opponentId, { difficulty = "normal", roundsToWin = 2 } = {}) {
    if (!opponentOrder.includes(playerId)) throw new Error(`Unknown fighter: ${playerId}`);
    if (!opponentOrder.includes(opponentId)) throw new Error(`Unknown fighter: ${opponentId}`);
    this.playerId = playerId;
    this.opponentId = opponentId;
    const preset = DIFFICULTY_PRESETS[difficulty] || DIFFICULTY_PRESETS.normal;
    this.difficulty = preset.id;
    this.roundsToWin = Math.max(1, Number(roundsToWin) || 2);
    this.currentStage = preset.stage;
    this.roundWins = { player: 0, cpu: 0 };
    this.totalScore = 0;
    this.winStreak = 0;
  }

  get roundLabel() {
    if (this.roundWins.player === this.roundsToWin - 1 && this.roundWins.cpu === this.roundsToWin - 1) {
      return "FINAL ROUND";
    }
    const round = this.roundWins.player + this.roundWins.cpu + 1;
    return `ROUND ${round}`;
  }

  getDifficulty() {
    return difficultyForPreset(this.difficulty);
  }

  recordRound(winner, health = 0) {
    if (winner !== "player" && winner !== "cpu") throw new Error(`Invalid round winner: ${winner}`);
    this.roundWins[winner] += 1;
    if (winner === "player") {
      this.winStreak += 1;
      this.totalScore += 1000 + Math.round(health * 10);
    } else {
      this.winStreak = 0;
    }
    if (this.roundWins[winner] < this.roundsToWin) return "round";
    return winner === "player" ? "quick-win" : "quick-loss";
  }

  retry() {
    this.roundWins = { player: 0, cpu: 0 };
    this.totalScore = 0;
    this.winStreak = 0;
  }
}

export class SurvivalManager {
  constructor(playerId, { difficulty = "normal" } = {}) {
    if (!opponentOrder.includes(playerId)) throw new Error(`Unknown fighter: ${playerId}`);
    this.playerId = playerId;
    const preset = DIFFICULTY_PRESETS[difficulty] || DIFFICULTY_PRESETS.normal;
    this.difficulty = preset.id;
    this.baseStage = preset.stage;
    this.rivals = opponentOrder.filter((id) => id !== playerId);
    this.wins = 0;
    this.totalScore = 0;
    this.currentHealth = 100;
    this.currentStage = 0;
    this.roundWins = { player: 0, cpu: 0 };
    this.winStreak = 0;
  }

  get opponentId() {
    return this.rivals[this.currentStage % this.rivals.length];
  }

  get roundLabel() {
    return `BOUT ${this.wins + 1}`;
  }

  getDifficulty() {
    const stage = Math.min(7, this.baseStage + Math.floor(this.wins / 2));
    const preset = DIFFICULTY_PRESETS[this.difficulty] || DIFFICULTY_PRESETS.normal;
    return { ...difficultyForStage(stage), presetId: preset.id, label: preset.label };
  }

  recordRound(winner, remainingHealth = 0) {
    if (winner !== "player" && winner !== "cpu") throw new Error(`Invalid round winner: ${winner}`);
    if (winner === "player") {
      const clampedHealth = Math.max(0, Math.min(100, Number(remainingHealth) || 0));
      this.wins += 1;
      this.winStreak += 1;
      this.totalScore += 1000 + Math.round(clampedHealth * 10);
      this.currentHealth = Math.min(100, clampedHealth + SURVIVAL_HEAL_AMOUNT);
      this.currentStage += 1;
      this.roundWins = { player: 0, cpu: 0 };
      return "survival-next";
    }
    this.winStreak = 0;
    this.roundWins = { player: 0, cpu: 1 };
    return "survival-over";
  }

  retry() {
    this.wins = 0;
    this.totalScore = 0;
    this.currentHealth = 100;
    this.currentStage = 0;
    this.roundWins = { player: 0, cpu: 0 };
    this.winStreak = 0;
  }
}

export function difficultyForStage(stage) {
  if (!Number.isInteger(stage) || stage < 0 || stage > 7) throw new RangeError(`Invalid stage: ${stage}`);
  // Smoothly scales frame-reading reaction skill from 25% (Stage 1) up to 80% (Stage 8)
  const reactionSkill = Number((0.25 + (stage / 7) * 0.55).toFixed(3));
  if (stage < 2) {
    return { stage, reactionSkill, reaction: 0.16, block: 0.08, sidestep: 0.05, speed: 0.72, combo: 1, launcher: 0, special: 0, damage: 1, health: 100 };
  }
  if (stage < 5) {
    return { stage, reactionSkill, reaction: 0.065, block: 0.4, sidestep: 0.16, speed: 1, combo: 2, launcher: 0.22, special: 0, damage: 1, health: 100 };
  }
  if (stage < 7) {
    return { stage, reactionSkill, reaction: 0.025, block: 0.52, sidestep: 0.34, speed: 1.25, combo: 3, launcher: 0.38, special: 0.28, damage: 1, health: 100 };
  }
  return { stage, reactionSkill, reaction: 0.015, block: 0.6, sidestep: 0.44, speed: 1.4, combo: 3, launcher: 0.48, special: 0.38, damage: 1.2, health: 120 };
}

export function difficultyForPreset(presetId = "normal") {
  const preset = DIFFICULTY_PRESETS[presetId] || DIFFICULTY_PRESETS.normal;
  return {
    ...difficultyForStage(preset.stage),
    presetId: preset.id,
    label: preset.label
  };
}

export function formatTournamentTime(milliseconds) {
  const seconds = Math.floor(Math.max(0, milliseconds) / 1000);
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  const remainder = seconds % 60;
  const clock = `${String(minutes).padStart(2, "0")}:${String(remainder).padStart(2, "0")}`;
  return hours ? `${hours}:${clock}` : clock;
}

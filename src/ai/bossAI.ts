import { HANDS, SKILLS, getSkillForHand } from '../engine/constants';
import type { BossId, CombatOutcome, Hand, SkillId } from '../engine/types';
import { BOSS_PROFILES } from './bosses';

export interface BossPlanInput {
  bossId: BossId;
  bossHp: number;
  bossOverdrive: number;
  lockedHand: Hand | null;
  lastOutcome: CombatOutcome | null;
  lastPlayerHand: Hand | null;
  round: number;
}

export interface BossPlanResult {
  hand: Hand;
  skill: SkillId | null;
  tell: string;
}

function pickWeighted(weights: Record<Hand, number>, lockedHand: Hand | null): Hand {
  const entries = HANDS.filter((h) => h !== lockedHand).map((h) => ({
    hand: h,
    weight: Math.max(0.05, weights[h]),
  }));
  const total = entries.reduce((sum, e) => sum + e.weight, 0);
  let r = Math.random() * total;
  for (const entry of entries) {
    r -= entry.weight;
    if (r <= 0) return entry.hand;
  }
  return entries[entries.length - 1].hand;
}

function pickFrom(arr: string[]): string {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function planBossTurn(input: BossPlanInput): BossPlanResult {
  const { bossId, bossHp, bossOverdrive, lockedHand, lastOutcome, lastPlayerHand } = input;
  const profile = BOSS_PROFILES[bossId];

  const weights: Record<Hand, number> = {
    ROCK: 1.0,
    PAPER: 1.0,
    SCISSORS: 1.0,
  };

  let tellPool = profile.tells.default;

  if (bossId === 'IRON_FIST') {
    // 70% Rock immediately after losing a round (PLAYER_WIN means Boss lost)
    if (lastOutcome === 'PLAYER_WIN' && lockedHand !== 'ROCK') {
      weights.ROCK = 0.7;
      weights.PAPER = 0.15;
      weights.SCISSORS = 0.15;
      tellPool = profile.tells.afterLoss;
    } else if (lastOutcome === 'CLASH') {
      weights.ROCK = 0.45;
      weights.SCISSORS = 0.3;
      weights.PAPER = 0.25;
      tellPool = profile.tells.afterClash;
    } else {
      // Slight aggression bias toward Rock/Scissors
      weights.ROCK = 0.42;
      weights.SCISSORS = 0.33;
      weights.PAPER = 0.25;
    }
  } else {
    // PHANTOM_BLADE: favors Scissors after Clash, reads player's repeated hands
    if (lastOutcome === 'CLASH' && lockedHand !== 'SCISSORS') {
      weights.SCISSORS = 0.7;
      weights.ROCK = 0.15;
      weights.PAPER = 0.15;
      tellPool = profile.tells.afterClash;
    } else if (lastOutcome === 'PLAYER_WIN') {
      // Attempts to counter what beat him last round
      if (lastPlayerHand === 'ROCK') weights.PAPER = 0.55;
      if (lastPlayerHand === 'PAPER') weights.SCISSORS = 0.55;
      if (lastPlayerHand === 'SCISSORS') weights.ROCK = 0.55;
      tellPool = profile.tells.afterLoss;
    } else {
      weights.SCISSORS = 0.4;
      weights.PAPER = 0.35;
      weights.ROCK = 0.25;
    }
  }

  const chosenHand = pickWeighted(weights, lockedHand);
  const candidateSkill = getSkillForHand(chosenHand);
  const skillCost = SKILLS[candidateSkill].cost;

  let chosenSkill: SkillId | null = null;
  if (bossOverdrive >= skillCost) {
    if (bossId === 'PHANTOM_BLADE') {
      // Phantom Blade aggressively fires skills as soon as >= 50% OD (or >=40% for Paper)
      if (bossOverdrive >= 50 || chosenHand === 'PAPER') {
        if (Math.random() < 0.9) {
          chosenSkill = candidateSkill;
        }
      }
    } else {
      // Iron Fist favors Meteor Fist on Rock, moderate chance on others
      const chance = chosenHand === 'ROCK' ? 0.85 : 0.45;
      if (Math.random() < chance) {
        chosenSkill = candidateSkill;
      }
    }
  }

  // Override tell for high-signal mind-game hints
  if (chosenSkill && Math.random() < 0.65) {
    tellPool = profile.tells.skillReady;
  } else if (bossHp <= 35 && Math.random() < 0.5) {
    tellPool = profile.tells.lowHp;
  }

  return {
    hand: chosenHand,
    skill: chosenSkill,
    tell: pickFrom(tellPool),
  };
}

export function pickScryForbiddenHand(bossPlannedHand: Hand, bossLockedHand: Hand | null): Hand {
  const candidates = HANDS.filter((h) => h !== bossPlannedHand && h !== bossLockedHand);
  if (candidates.length > 0) {
    return candidates[Math.floor(Math.random() * candidates.length)];
  }
  const fallback = HANDS.filter((h) => h !== bossPlannedHand);
  return fallback[Math.floor(Math.random() * fallback.length)];
}

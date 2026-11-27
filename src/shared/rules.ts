import type { CharacterId } from './characters';

export type GameMode = 'PVE' | 'PVP_LOCAL' | 'PVP_ONLINE';

export type GameState =
  | 'IDLE'
  | 'CHARACTER_SELECT'
  | 'LOBBY'
  | 'COUNTDOWN'
  | 'LOCKED'
  | 'BULLET_TIME'
  | 'SKILL_VFX'
  | 'RESOLVE'
  | 'GAME_OVER';

export type Hand = 'ROCK' | 'SCISSORS' | 'PAPER';

export type SkillId =
  | 'METEOR_FIST'
  | 'TWIN_BLADES'
  | 'LOTUS_SEAL'
  | 'TESSERACT_REVERSAL';

export type SkillArmMode = 'NONE' | 'HAND' | 'ULTIMATE';

export type BossId = 'IRON_FIST' | 'PHANTOM_BLADE';

export type SideId = 'LEFT' | 'RIGHT';

/**
 * Outcome from Left side's perspective:
 * - LEFT_WIN (PvE Player / P1 / Online You)
 * - RIGHT_WIN (PvE Boss / P2 / Online Opponent)
 * - CLASH (Draw / Super Clash)
 */
export type CombatOutcome = 'PLAYER_WIN' | 'BOSS_WIN' | 'CLASH';

export type FighterPose = 'idle' | 'attack' | 'hit' | 'block' | 'clash' | 'skill';

export interface SkillDefinition {
  id: SkillId;
  name: string;
  shortName: string;
  hand: Hand | 'ANY';
  cost: number;
  description: string;
  accentColor: string;
}

export interface FighterStatus {
  hp: number;
  maxHp: number;
  overdrive: number;
  lockedHand: Hand | null;
  pose: FighterPose;
}

export interface ResolutionBreakdown {
  outcome: CombatOutcome;
  playerHand: Hand;
  bossHand: Hand;
  playerSkill: SkillId | null;
  bossSkill: SkillId | null;
  damageToBoss: number;
  damageToPlayer: number;
  playerHeal: number;
  bossHeal: number;
  playerOdDelta: number;
  bossOdDelta: number;
  playerOdBurned: number;
  bossOdBurned: number;
  playerBlocked: boolean;
  bossBlocked: boolean;
  nextLockedForBoss: Hand | null;
  nextLockedForPlayer: Hand | null;
  grantPlayerScry: boolean;
  grantBossScry: boolean;
  nextClashStreak: number;
  nextClashMultiplier: number;
  superClash: boolean;
  calloutTitle: string;
  calloutSubtitle: string;
}

export const MAX_HP = 100;
export const MAX_OVERDRIVE = 100;

export const TURN_DURATION_MS = 4000;
export const LOCKED_DURATION_MS = 380;
export const BULLET_TIME_DURATION_MS = 1200;
export const RESOLVE_DURATION_MS = 1150;
export const HITSTOP_DURATION_MS = 90;
export const LOBBY_COUNTDOWN_SEC = 3;

export const BASE_DAMAGE = 15;
export const METEOR_CLASH_PIERCE_DAMAGE = 10;
export const METEOR_OD_BURN = 30;
export const LOTUS_HEAL_AMOUNT = 15;

export const WIN_OD_GAIN = 20;
export const LOSS_OD_GAIN = 15;
export const CLASH_OD_GAIN = 25;

export const CLASH_MULT_STEP = 0.5;
export const MAX_CLASH_MULT = 3.0;

export const HANDS: readonly Hand[] = ['ROCK', 'SCISSORS', 'PAPER'];

export const HAND_LABELS: Record<Hand, { vi: string; en: string; key: string; p2Key: string }> = {
  ROCK: { vi: 'BÚA', en: 'ROCK', key: 'A', p2Key: 'J' },
  SCISSORS: { vi: 'KÉO', en: 'SCISSORS', key: 'S', p2Key: 'K' },
  PAPER: { vi: 'BAO', en: 'PAPER', key: 'D', p2Key: 'L' },
};

export const SKILLS: Record<SkillId, SkillDefinition> = {
  METEOR_FIST: {
    id: 'METEOR_FIST',
    name: 'Thiên Thạch Thiết Quyền',
    shortName: 'THIẾT QUYỀN',
    hand: 'ROCK',
    cost: 50,
    description: 'Thắng bằng Búa: x2 sát thương & đốt 30% Nộ. Hòa vẫn gây 10 sát thương xuyên giáp.',
    accentColor: '#ff3b30',
  },
  TWIN_BLADES: {
    id: 'TWIN_BLADES',
    name: 'Trảm Không Song Nhận',
    shortName: 'SONG NHẬN',
    hand: 'SCISSORS',
    cost: 50,
    description: 'Thắng hoặc Hòa bằng Kéo: Khóa ngẫu nhiên 1 lựa chọn của đối thủ ở lượt sau.',
    accentColor: '#00f0ff',
  },
  LOTUS_SEAL: {
    id: 'LOTUS_SEAL',
    name: 'Bát Quái Linh Ấn',
    shortName: 'LINH ẤN',
    hand: 'PAPER',
    cost: 40,
    description: 'Thua: Chặn 100% sát thương. Thắng: Hồi 15 HP & soi 1 nước đối thủ KHÔNG dùng lượt sau.',
    accentColor: '#ffd000',
  },
  TESSERACT_REVERSAL: {
    id: 'TESSERACT_REVERSAL',
    name: 'Nghịch Chuyển Càn Khôn',
    shortName: 'CÀN KHÔN',
    hand: 'ANY',
    cost: 100,
    description: 'Sau khi đối thủ lật bài, kích hoạt Bullet-Time 1.2s để đổi tay khắc chế lật kèo!',
    accentColor: '#c084fc',
  },
};

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function getSkillForHand(hand: Hand): SkillId {
  switch (hand) {
    case 'ROCK':
      return 'METEOR_FIST';
    case 'SCISSORS':
      return 'TWIN_BLADES';
    case 'PAPER':
      return 'LOTUS_SEAL';
  }
}

export function getCounterHand(hand: Hand): Hand {
  switch (hand) {
    case 'ROCK':
      return 'PAPER';
    case 'PAPER':
      return 'SCISSORS';
    case 'SCISSORS':
      return 'ROCK';
  }
}

export function determineOutcome(playerHand: Hand, bossHand: Hand): CombatOutcome {
  if (playerHand === bossHand) return 'CLASH';
  if (
    (playerHand === 'ROCK' && bossHand === 'SCISSORS') ||
    (playerHand === 'SCISSORS' && bossHand === 'PAPER') ||
    (playerHand === 'PAPER' && bossHand === 'ROCK')
  ) {
    return 'PLAYER_WIN';
  }
  return 'BOSS_WIN';
}

export function pickRandomHand(exclude: Hand | null = null): Hand {
  const pool = exclude ? HANDS.filter((h) => h !== exclude) : [...HANDS];
  return pool[Math.floor(Math.random() * pool.length)];
}

export function getMinAffordableUnlockedSkillCost(lockedHand: Hand | null): number {
  const unlocked = HANDS.filter((h) => h !== lockedHand);
  const costs = unlocked.map((h) => SKILLS[getSkillForHand(h)].cost);
  return Math.min(...costs);
}

export function resolveArmedSkill(
  chosenHand: Hand,
  overdrive: number,
  armMode: SkillArmMode,
): SkillId | null {
  if (armMode === 'ULTIMATE' && overdrive >= SKILLS.TESSERACT_REVERSAL.cost) {
    return 'TESSERACT_REVERSAL';
  }
  if (armMode === 'HAND') {
    const handSkill = getSkillForHand(chosenHand);
    if (overdrive >= SKILLS[handSkill].cost) {
      return handSkill;
    }
  }
  return null;
}

export function cycleArmMode(
  current: SkillArmMode,
  overdrive: number,
  lockedHand: Hand | null,
): SkillArmMode {
  const canHand = overdrive >= getMinAffordableUnlockedSkillCost(lockedHand);
  const canUlt = overdrive >= SKILLS.TESSERACT_REVERSAL.cost;

  if (!canHand && !canUlt) return 'NONE';

  if (canUlt) {
    if (current === 'NONE') return 'ULTIMATE';
    if (current === 'ULTIMATE') return canHand ? 'HAND' : 'NONE';
    return 'NONE';
  }

  return current === 'NONE' ? 'HAND' : 'NONE';
}

export interface ResolveInput {
  playerHand: Hand;
  bossHand: Hand;
  playerSkill: SkillId | null;
  bossSkill: SkillId | null;
  currentClashStreak: number;
  currentClashMultiplier: number;
  bulletTimeSwapped: boolean;
  superClash?: boolean;
  leftLabel?: string;
  rightLabel?: string;
}

export function resolveCombatTurn(input: ResolveInput): ResolutionBreakdown {
  const {
    playerHand,
    bossHand,
    playerSkill,
    bossSkill,
    currentClashStreak,
    currentClashMultiplier,
    bulletTimeSwapped,
    superClash = false,
    leftLabel = 'BẠN',
    rightLabel = 'ĐỐI THỦ',
  } = input;

  const outcome: CombatOutcome = superClash ? 'CLASH' : determineOutcome(playerHand, bossHand);

  let damageToBoss = 0;
  let damageToPlayer = 0;
  let playerHeal = 0;
  let bossHeal = 0;
  let playerOdDelta = 0;
  let bossOdDelta = 0;
  let playerOdBurned = 0;
  let bossOdBurned = 0;
  let playerBlocked = false;
  let bossBlocked = false;
  let nextLockedForBoss: Hand | null = null;
  let nextLockedForPlayer: Hand | null = null;
  let grantPlayerScry = false;
  let grantBossScry = false;
  let nextClashStreak = 0;
  let nextClashMultiplier = 1.0;

  let calloutTitle = '';
  let calloutSubtitle = '';

  if (outcome === 'CLASH') {
    const streakInc = superClash ? 2 : 1;
    const multInc = superClash ? CLASH_MULT_STEP * 2 : CLASH_MULT_STEP;
    nextClashStreak = currentClashStreak + streakInc;
    nextClashMultiplier = Math.min(
      MAX_CLASH_MULT,
      Number((currentClashMultiplier + multInc).toFixed(2)),
    );
    playerOdDelta += CLASH_OD_GAIN;
    bossOdDelta += CLASH_OD_GAIN;

    if (superClash) {
      calloutTitle = `SIÊU CLASH x${nextClashMultiplier.toFixed(1)}!`;
      calloutSubtitle = `2 Tối Thượng triệt tiêu! +${CLASH_OD_GAIN}% Nộ cho cả hai!`;
    } else {
      calloutTitle = `CLASH!! x${nextClashMultiplier.toFixed(1)}`;
      calloutSubtitle = `+${CLASH_OD_GAIN}% Nộ cho cả hai!`;
    }

    if (playerSkill === 'METEOR_FIST') {
      damageToBoss += METEOR_CLASH_PIERCE_DAMAGE;
      calloutSubtitle = `Thiết Quyền xuyên giáp ${METEOR_CLASH_PIERCE_DAMAGE} DMG!`;
    }
    if (bossSkill === 'METEOR_FIST') {
      damageToPlayer += METEOR_CLASH_PIERCE_DAMAGE;
    }

    if (playerSkill === 'TWIN_BLADES') {
      nextLockedForBoss = pickRandomHand();
      calloutSubtitle += ' • Khóa 1 tay đối thủ!';
    }
    if (bossSkill === 'TWIN_BLADES') {
      nextLockedForPlayer = pickRandomHand();
    }
  } else if (outcome === 'PLAYER_WIN') {
    const baseHit = Math.round(BASE_DAMAGE * currentClashMultiplier);
    playerOdDelta += WIN_OD_GAIN;
    bossOdDelta += LOSS_OD_GAIN;

    let rawDamage = baseHit;
    if (playerSkill === 'METEOR_FIST') {
      rawDamage = baseHit * 2;
      bossOdBurned = METEOR_OD_BURN;
    }

    if (bossSkill === 'LOTUS_SEAL') {
      bossBlocked = true;
      damageToBoss = 0;
    } else {
      damageToBoss = rawDamage;
    }

    if (playerSkill === 'TWIN_BLADES') {
      nextLockedForBoss = pickRandomHand();
    }
    if (playerSkill === 'LOTUS_SEAL') {
      playerHeal = LOTUS_HEAL_AMOUNT;
      grantPlayerScry = true;
    }

    if (bulletTimeSwapped) {
      calloutTitle = 'CÀN KHÔN LẬT KÈO!';
      calloutSubtitle = `${leftLabel} đổi tay chuẩn xác • Gây ${damageToBoss} DMG`;
    } else if (playerSkill === 'METEOR_FIST') {
      calloutTitle = 'THIÊN THẠCH PHÁ GIÁP!';
      calloutSubtitle = bossBlocked
        ? `${rightLabel} dùng Linh Ấn chặn sát thương!`
        : `${damageToBoss} DMG & Đốt ${bossOdBurned}% Nộ!`;
    } else if (playerSkill === 'TWIN_BLADES') {
      calloutTitle = 'TRẢM KHÔNG KHÓA MẠCH!';
      calloutSubtitle = `${damageToBoss} DMG • Khóa 1 tay ${rightLabel} lượt sau!`;
    } else if (playerSkill === 'LOTUS_SEAL') {
      calloutTitle = 'LINH ẤN KHAI NHÃN!';
      calloutSubtitle = `${damageToBoss} DMG • +${playerHeal} HP & Soi bài!`;
    } else {
      calloutTitle =
        currentClashMultiplier > 1
          ? `OVERDRIVE HIT x${currentClashMultiplier.toFixed(1)}!`
          : 'COUNTER HIT!';
      calloutSubtitle = bossBlocked
        ? `${rightLabel} chặn 100% sát thương!`
        : `${leftLabel} gây ${damageToBoss} sát thương!`;
    }
  } else {
    // BOSS_WIN (Right Win)
    const baseHit = Math.round(BASE_DAMAGE * currentClashMultiplier);
    bossOdDelta += WIN_OD_GAIN;
    playerOdDelta += LOSS_OD_GAIN;

    let rawDamage = baseHit;
    if (bossSkill === 'METEOR_FIST') {
      rawDamage = baseHit * 2;
      playerOdBurned = METEOR_OD_BURN;
    }

    if (playerSkill === 'LOTUS_SEAL') {
      playerBlocked = true;
      damageToPlayer = 0;
    } else {
      damageToPlayer = rawDamage;
    }

    if (bossSkill === 'TWIN_BLADES') {
      nextLockedForPlayer = pickRandomHand();
    }
    if (bossSkill === 'LOTUS_SEAL') {
      bossHeal = LOTUS_HEAL_AMOUNT;
      grantBossScry = true;
    }

    if (playerBlocked) {
      calloutTitle = 'BÁT QUÁI HỘ THÂN!';
      calloutSubtitle = `${leftLabel} chặn đứng 100% sát thương!`;
    } else if (bulletTimeSwapped) {
      calloutTitle = `${rightLabel} LẬT KÈO!`;
      calloutSubtitle = `Đổi tay chuẩn xác • Gây ${damageToPlayer} DMG`;
    } else if (bossSkill === 'METEOR_FIST') {
      calloutTitle = `${rightLabel} BẠO KÍCH!`;
      calloutSubtitle = `Nhận ${damageToPlayer} DMG & Mất ${playerOdBurned}% Nộ!`;
    } else if (bossSkill === 'TWIN_BLADES') {
      calloutTitle = 'SONG NHẬN ĐOẠT MẠCH!';
      calloutSubtitle = `Nhận ${damageToPlayer} DMG • Bị khóa 1 tay lượt sau!`;
    } else if (bossSkill === 'LOTUS_SEAL') {
      calloutTitle = 'LINH ẤN KHAI NHÃN!';
      calloutSubtitle = `${rightLabel} gây ${damageToPlayer} DMG & hồi ${bossHeal} HP!`;
    } else {
      calloutTitle = 'GUARD BREAK!';
      calloutSubtitle = `${rightLabel} gây ${damageToPlayer} sát thương!`;
    }
  }

  return {
    outcome,
    playerHand,
    bossHand,
    playerSkill,
    bossSkill,
    damageToBoss,
    damageToPlayer,
    playerHeal,
    bossHeal,
    playerOdDelta,
    bossOdDelta,
    playerOdBurned,
    bossOdBurned,
    playerBlocked,
    bossBlocked,
    nextLockedForBoss,
    nextLockedForPlayer,
    grantPlayerScry,
    grantBossScry,
    nextClashStreak,
    nextClashMultiplier,
    superClash,
    calloutTitle,
    calloutSubtitle,
  };
}

// ============================================================
// Online Socket.io Shared Protocol Contracts
// ============================================================

export type OnlineLobbyPhase = 'MENU' | 'WAITING' | 'STARTING' | 'IN_MATCH' | 'DISCONNECTED';

export interface OnlineSideView {
  hp: number;
  overdrive: number;
  lockedHand: Hand | null;
  characterId: CharacterId;
}

export interface OnlineRoomSyncPayload {
  code: string;
  youCharacterId: CharacterId;
  opponentCharacterId: CharacterId | null;
}

export interface OnlineRoundStartPayload {
  roomCode: string;
  round: number;
  durationMs: number;
  clashStreak: number;
  clashMultiplier: number;
  you: OnlineSideView;
  opponent: OnlineSideView;
  scryHint: Hand | null;
}

export interface OnlineRevealPayload {
  yourHand: Hand;
  opponentHand: Hand;
  yourSkill: SkillId | null;
  opponentSkill: SkillId | null;
  superClash: boolean;
}

export interface OnlineBulletTimePayload {
  role: 'CASTER' | 'FROZEN';
  durationMs: number;
  yourHand: Hand;
  opponentHand: Hand | null; // null for FROZEN player (anti-cheat!)
}

export interface OnlineRoundResultPayload {
  breakdown: ResolutionBreakdown;
  you: OnlineSideView;
  opponent: OnlineSideView;
  clashStreak: number;
  clashMultiplier: number;
  winner: 'YOU' | 'OPPONENT' | null;
  round: number;
}

export interface ClientToServerEvents {
  create_room: (
    payload: { characterId?: CharacterId } | undefined,
    cb?: (res: { ok: boolean; code?: string; error?: string }) => void,
  ) => void;
  join_room: (
    payload: { code: string; characterId?: CharacterId },
    cb?: (res: { ok: boolean; code?: string; error?: string }) => void,
  ) => void;
  select_character: (payload: { characterId: CharacterId }) => void;
  leave_room: () => void;
  submit_choice: (payload: { hand: Hand; armMode: SkillArmMode }) => void;
  bullet_time_swap: (payload: { hand: Hand }) => void;
  request_rematch: () => void;
}

export interface ServerToClientEvents {
  room_created: (payload: OnlineRoomSyncPayload) => void;
  room_joined: (payload: OnlineRoomSyncPayload) => void;
  room_characters: (payload: OnlineRoomSyncPayload) => void;
  lobby_countdown: (payload: {
    code: string;
    secondsLeft: number;
    youCharacterId: CharacterId;
    opponentCharacterId: CharacterId;
  }) => void;
  round_start: (payload: OnlineRoundStartPayload) => void;
  opponent_locked: (payload: { scryHintForYou: Hand | null }) => void;
  your_locked: (payload: { hand: Hand }) => void;
  round_reveal: (payload: OnlineRevealPayload) => void;
  bullet_time_start: (payload: OnlineBulletTimePayload) => void;
  bullet_time_swapped: (payload: { hand: Hand }) => void;
  round_result: (payload: OnlineRoundResultPayload) => void;
  rematch_status: (payload: { readyCount: number }) => void;
  opponent_disconnected: (payload: { reason: string }) => void;
  room_error: (payload: { message: string }) => void;
}

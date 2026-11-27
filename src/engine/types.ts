export * from '../shared/rules';
export * from '../shared/characters';
import type { CharacterId } from '../shared/characters';
import type {
  BossId,
  FighterStatus,
  GameMode,
  GameState,
  Hand,
  OnlineLobbyPhase,
  ResolutionBreakdown,
  SideId,
  SkillArmMode,
  SkillId,
} from '../shared/rules';

export interface MatchStats {
  round: number;
  maxClashStreak: number;
  maxClashMultiplier: number;
  skillsUsed: number;
  bulletTimeReversals: number;
  winner: 'PLAYER' | 'BOSS' | null;
}

export interface OnlineUiState {
  phase: OnlineLobbyPhase;
  roomCode: string;
  lobbyCountdownSec: number;
  errorMessage: string | null;
  disconnectReason: string | null;
  rematchReadyCount: number;
  rematchRequested: boolean;
  opponentFrozenBulletTime: boolean;
  opponentCharacterId: CharacterId | null;
}

export interface MatchSnapshot {
  mode: GameMode;
  state: GameState;
  round: number;
  bossId: BossId;
  playerCharacterId: CharacterId;
  bossCharacterId: CharacterId;
  p1CharConfirmed: boolean;
  p2CharConfirmed: boolean;
  player: FighterStatus;
  boss: FighterStatus;
  clashStreak: number;
  clashMultiplier: number;
  countdownRemainingMs: number;
  countdownTotalMs: number;
  bulletTimeRemainingMs: number;
  bulletTimeTotalMs: number;
  armedHandSkill: boolean;
  armedUltimate: boolean;
  p1ArmMode: SkillArmMode;
  p2ArmMode: SkillArmMode;
  p1LockedChoice: boolean;
  p2LockedChoice: boolean;
  bulletTimeActor: SideId | null;
  playerHand: Hand | null;
  bossHand: Hand | null;
  activePlayerSkill: SkillId | null;
  activeBossSkill: SkillId | null;
  scryForbiddenBossHand: Hand | null;
  scryForbiddenLeftHand: Hand | null;
  bossTell: string;
  lastResolution: ResolutionBreakdown | null;
  stats: MatchStats;
  bulletTimeSwapped: boolean;
  online: OnlineUiState;
}

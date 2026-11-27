import { pickScryForbiddenHand, planBossTurn } from '../ai/bossAI';
import { BOSS_PROFILES } from '../ai/bosses';
import type { OnlineClient } from '../net/onlineClient';
import {
  CHARACTERS,
  CHARACTER_LIST,
  pickDifferentCharacter,
  type CharacterId,
} from '../shared/characters';
import {
  BULLET_TIME_DURATION_MS,
  HANDS,
  LOCKED_DURATION_MS,
  MAX_HP,
  MAX_OVERDRIVE,
  RESOLVE_DURATION_MS,
  SKILLS,
  TURN_DURATION_MS,
  clamp,
  cycleArmMode,
  getMinAffordableUnlockedSkillCost,
  getSkillForHand,
  pickRandomHand,
  resolveArmedSkill,
  resolveCombatTurn,
} from './constants';
import type {
  BossId,
  CombatOutcome,
  GameMode,
  GameState,
  Hand,
  MatchSnapshot,
  OnlineBulletTimePayload,
  OnlineRevealPayload,
  OnlineRoomSyncPayload,
  OnlineRoundResultPayload,
  OnlineRoundStartPayload,
  OnlineUiState,
  ResolutionBreakdown,
  SideId,
  SkillArmMode,
  SkillId,
} from './types';

export type EngineEvent =
  | { type: 'STATE_CHANGED'; snapshot: MatchSnapshot }
  | { type: 'TIMER_TICK'; snapshot: MatchSnapshot }
  | { type: 'ROUND_LOCKED'; snapshot: MatchSnapshot }
  | { type: 'BULLET_TIME_START'; snapshot: MatchSnapshot }
  | { type: 'BULLET_TIME_SWAP'; snapshot: MatchSnapshot; newHand: Hand }
  | {
      type: 'SKILL_VFX_START';
      snapshot: MatchSnapshot;
      playerSkill: SkillId | null;
      bossSkill: SkillId | null;
    }
  | { type: 'ROUND_RESOLVED'; snapshot: MatchSnapshot; breakdown: ResolutionBreakdown }
  | { type: 'GAME_OVER'; snapshot: MatchSnapshot };

export type EngineListener = (event: EngineEvent) => void;

export interface SkillColorPalette {
  playerColor?: string;
  bossColor?: string;
}

export interface VfxDriver {
  playSkillSequence(
    playerSkill: SkillId | null,
    bossSkill: SkillId | null,
    onImpact: () => void,
    colors?: SkillColorPalette,
  ): Promise<void>;
  startBulletTimeTesseract(casterColor?: string): void;
  finishBulletTimeTesseract(onImpact: () => void, casterColor?: string): Promise<void>;
  stopAll?(): void;
}

function createInitialOnlineState(): OnlineUiState {
  return {
    phase: 'MENU',
    roomCode: '',
    lobbyCountdownSec: 3,
    errorMessage: null,
    disconnectReason: null,
    rematchReadyCount: 0,
    rematchRequested: false,
    opponentFrozenBulletTime: false,
    opponentCharacterId: null,
  };
}

function preferredBossCharacter(bossId: BossId): CharacterId {
  return bossId === 'IRON_FIST' ? 'VULCAN' : 'NYX';
}

export class GameEngine {
  private mode: GameMode = 'PVE';
  private state: GameState = 'IDLE';
  private round = 1;
  private bossId: BossId = 'IRON_FIST';
  private playerCharacterId: CharacterId = 'KAZE';
  private bossCharacterId: CharacterId = 'VULCAN';
  private p1CharConfirmed = false;
  private p2CharConfirmed = false;

  private playerHp = MAX_HP;
  private bossHp = MAX_HP;
  private playerOd = 0;
  private bossOd = 0;
  private playerPose: MatchSnapshot['player']['pose'] = 'idle';
  private bossPose: MatchSnapshot['boss']['pose'] = 'idle';

  private playerLockedHand: Hand | null = null;
  private bossLockedHand: Hand | null = null;

  private clashStreak = 0;
  private clashMultiplier = 1.0;

  // PvE / Online arming flags + unified Local P1/P2 arm modes
  private armedHandSkill = false;
  private armedUltimate = false;
  private p1ArmMode: SkillArmMode = 'NONE';
  private p2ArmMode: SkillArmMode = 'NONE';

  // Anti-peek choice tracking for PvP Local & Online
  private p1LockedChoice = false;
  private p2LockedChoice = false;
  private p1LocalSecretHand: Hand | null = null;
  private p2LocalSecretHand: Hand | null = null;
  private bulletTimeActor: SideId | null = null;
  private superClashPending = false;

  private playerHand: Hand | null = null;
  private bossHand: Hand | null = null;
  private plannedBossHand: Hand = 'ROCK';
  private plannedBossSkill: SkillId | null = null;
  private activePlayerSkill: SkillId | null = null;
  private activeBossSkill: SkillId | null = null;

  private pendingPlayerScry = false;
  private pendingBossScry = false;
  private scryForbiddenBossHand: Hand | null = null;
  private scryForbiddenLeftHand: Hand | null = null;
  private bossTell = BOSS_PROFILES.IRON_FIST.introQuote;

  private lastOutcome: CombatOutcome | null = null;
  private lastPlayerHand: Hand | null = null;
  private lastResolution: ResolutionBreakdown | null = null;

  private countdownRemainingMs = TURN_DURATION_MS;
  private bulletTimeRemainingMs = BULLET_TIME_DURATION_MS;
  private bulletTimeSwapped = false;

  private maxClashStreak = 0;
  private maxClashMultiplier = 1.0;
  private skillsUsed = 0;
  private bulletTimeReversals = 0;
  private winner: 'PLAYER' | 'BOSS' | null = null;

  private online: OnlineUiState = createInitialOnlineState();
  private onlineClient: OnlineClient | null = null;

  private timerRafId: number | null = null;
  private lastFrameTs = 0;
  private phaseTimeoutId: number | null = null;

  private listeners = new Set<EngineListener>();
  private vfxDriver: VfxDriver | null = null;
  private onImpactCallback: (() => void) | null = null;

  public subscribe(listener: EngineListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  public setVfxDriver(driver: VfxDriver, onImpact: () => void): void {
    this.vfxDriver = driver;
    this.onImpactCallback = onImpact;
  }

  public setOnlineClient(client: OnlineClient): void {
    this.onlineClient = client;
    client.setCallbacks({
      onConnectError: (msg) => {
        if (this.mode !== 'PVP_ONLINE') return;
        this.online.errorMessage = msg;
        this.emit({ type: 'STATE_CHANGED', snapshot: this.getSnapshot() });
      },
      onRoomCreated: (payload) => this.handleOnlineRoomCreated(payload),
      onRoomJoined: (payload) => this.handleOnlineRoomJoined(payload),
      onRoomCharacters: (payload) => this.handleOnlineRoomCharacters(payload),
      onLobbyCountdown: (code, secondsLeft, youChar, oppChar) =>
        this.handleOnlineLobbyCountdown(code, secondsLeft, youChar, oppChar),
      onRoundStart: (payload) => this.handleOnlineRoundStart(payload),
      onYourLocked: (hand) => this.handleOnlineYourLocked(hand),
      onOpponentLocked: (scryHint) => this.handleOnlineOpponentLocked(scryHint),
      onRoundReveal: (payload) => this.handleOnlineRoundReveal(payload),
      onBulletTimeStart: (payload) => this.handleOnlineBulletTimeStart(payload),
      onBulletTimeSwapped: (hand) => this.handleOnlineBulletTimeSwapped(hand),
      onRoundResult: (payload) => this.handleOnlineRoundResult(payload),
      onRematchStatus: (readyCount) => {
        this.online.rematchReadyCount = readyCount;
        this.emit({ type: 'STATE_CHANGED', snapshot: this.getSnapshot() });
      },
      onOpponentDisconnected: (reason) => this.handleOnlineDisconnect(reason),
    });
  }

  private emit(event: EngineEvent): void {
    for (const listener of this.listeners) {
      listener(event);
    }
  }

  public getSnapshot(): MatchSnapshot {
    return {
      mode: this.mode,
      state: this.state,
      round: this.round,
      bossId: this.bossId,
      playerCharacterId: this.playerCharacterId,
      bossCharacterId: this.bossCharacterId,
      p1CharConfirmed: this.p1CharConfirmed,
      p2CharConfirmed: this.p2CharConfirmed,
      player: {
        hp: this.playerHp,
        maxHp: MAX_HP,
        overdrive: this.playerOd,
        lockedHand: this.playerLockedHand,
        pose: this.playerPose,
      },
      boss: {
        hp: this.bossHp,
        maxHp: MAX_HP,
        overdrive: this.bossOd,
        lockedHand: this.bossLockedHand,
        pose: this.bossPose,
      },
      clashStreak: this.clashStreak,
      clashMultiplier: this.clashMultiplier,
      countdownRemainingMs: this.countdownRemainingMs,
      countdownTotalMs: TURN_DURATION_MS,
      bulletTimeRemainingMs: this.bulletTimeRemainingMs,
      bulletTimeTotalMs: BULLET_TIME_DURATION_MS,
      armedHandSkill: this.armedHandSkill,
      armedUltimate: this.armedUltimate,
      p1ArmMode: this.p1ArmMode,
      p2ArmMode: this.p2ArmMode,
      p1LockedChoice: this.p1LockedChoice,
      p2LockedChoice: this.p2LockedChoice,
      bulletTimeActor: this.bulletTimeActor,
      playerHand: this.playerHand,
      bossHand: this.bossHand,
      activePlayerSkill: this.activePlayerSkill,
      activeBossSkill: this.activeBossSkill,
      scryForbiddenBossHand: this.scryForbiddenBossHand,
      scryForbiddenLeftHand: this.scryForbiddenLeftHand,
      bossTell: this.bossTell,
      lastResolution: this.lastResolution,
      stats: {
        round: this.round,
        maxClashStreak: this.maxClashStreak,
        maxClashMultiplier: this.maxClashMultiplier,
        skillsUsed: this.skillsUsed,
        bulletTimeReversals: this.bulletTimeReversals,
        winner: this.winner,
      },
      bulletTimeSwapped: this.bulletTimeSwapped,
      online: { ...this.online },
    };
  }

  public setMode(mode: GameMode): void {
    this.clearTimers();
    this.vfxDriver?.stopAll?.();
    if (this.mode === 'PVP_ONLINE' && mode !== 'PVP_ONLINE') {
      this.onlineClient?.leaveRoom();
    }
    this.mode = mode;

    if (mode === 'PVP_ONLINE') {
      this.state = 'LOBBY';
      this.online = createInitialOnlineState();
      this.onlineClient?.ensureConnected();
    } else {
      this.state = 'IDLE';
    }
    this.emit({ type: 'STATE_CHANGED', snapshot: this.getSnapshot() });
  }

  public selectBoss(bossId: BossId): void {
    if (this.state !== 'IDLE' && this.state !== 'CHARACTER_SELECT' && this.state !== 'GAME_OVER') return;
    this.bossId = bossId;
    this.bossCharacterId = pickDifferentCharacter(
      this.playerCharacterId,
      preferredBossCharacter(bossId),
    );
    this.bossTell = BOSS_PROFILES[bossId].introQuote;
    this.emit({ type: 'STATE_CHANGED', snapshot: this.getSnapshot() });
  }

  public enterCharacterSelect(mode?: 'PVE' | 'PVP_LOCAL'): void {
    this.clearTimers();
    this.vfxDriver?.stopAll?.();
    if (mode) this.mode = mode;
    if (this.mode === 'PVP_ONLINE') return;

    this.state = 'CHARACTER_SELECT';
    this.p1CharConfirmed = false;
    this.p2CharConfirmed = false;
    if (this.mode === 'PVE') {
      this.bossCharacterId = pickDifferentCharacter(
        this.playerCharacterId,
        preferredBossCharacter(this.bossId),
      );
    } else if (this.bossCharacterId === this.playerCharacterId) {
      this.bossCharacterId = pickDifferentCharacter(this.playerCharacterId, 'NYX');
    }
    this.emit({ type: 'STATE_CHANGED', snapshot: this.getSnapshot() });
  }

  public selectCharacter(side: SideId, characterId: CharacterId): void {
    if (side === 'LEFT') {
      this.playerCharacterId = characterId;
      if (this.mode === 'PVE') {
        this.bossCharacterId = pickDifferentCharacter(
          characterId,
          preferredBossCharacter(this.bossId),
        );
      } else if (this.mode === 'PVP_ONLINE') {
        this.onlineClient?.selectCharacter(characterId);
      }
    } else {
      this.bossCharacterId = characterId;
    }
    this.emit({ type: 'STATE_CHANGED', snapshot: this.getSnapshot() });
  }

  public cycleCharacter(side: SideId, delta: 1 | -1): void {
    if (this.state !== 'CHARACTER_SELECT') return;
    if (side === 'LEFT' && this.p1CharConfirmed) return;
    if (side === 'RIGHT' && this.p2CharConfirmed) return;

    const current = side === 'LEFT' ? this.playerCharacterId : this.bossCharacterId;
    const idx = CHARACTER_LIST.findIndex((c) => c.id === current);
    const nextIdx = (idx + delta + CHARACTER_LIST.length) % CHARACTER_LIST.length;
    this.selectCharacter(side, CHARACTER_LIST[nextIdx].id);
  }

  public confirmCharacter(side: SideId): void {
    if (this.state !== 'CHARACTER_SELECT') return;
    if (this.mode === 'PVE') {
      if (side === 'LEFT') {
        this.p1CharConfirmed = true;
        this.startMatch();
      }
      return;
    }

    if (side === 'LEFT') this.p1CharConfirmed = true;
    else this.p2CharConfirmed = true;

    this.emit({ type: 'STATE_CHANGED', snapshot: this.getSnapshot() });

    if (this.p1CharConfirmed && this.p2CharConfirmed) {
      this.phaseTimeoutId = window.setTimeout(() => {
        this.startLocalMatch();
      }, 240);
    }
  }

  public startMatch(bossId?: BossId): void {
    this.clearTimers();
    this.vfxDriver?.stopAll?.();
    if (bossId) this.bossId = bossId;
    this.mode = 'PVE';
    this.bossCharacterId = pickDifferentCharacter(
      this.playerCharacterId,
      preferredBossCharacter(this.bossId),
    );
    this.resetCommonMatchCounters();
    this.enterCountdown();
  }

  public startLocalMatch(): void {
    this.clearTimers();
    this.vfxDriver?.stopAll?.();
    this.mode = 'PVP_LOCAL';
    this.resetCommonMatchCounters();
    this.enterCountdown();
  }

  private resetCommonMatchCounters(): void {
    this.round = 1;
    this.playerHp = MAX_HP;
    this.bossHp = MAX_HP;
    this.playerOd = 0;
    this.bossOd = 0;
    this.playerPose = 'idle';
    this.bossPose = 'idle';
    this.playerLockedHand = null;
    this.bossLockedHand = null;
    this.clashStreak = 0;
    this.clashMultiplier = 1.0;
    this.armedHandSkill = false;
    this.armedUltimate = false;
    this.p1ArmMode = 'NONE';
    this.p2ArmMode = 'NONE';
    this.p1LockedChoice = false;
    this.p2LockedChoice = false;
    this.p1LocalSecretHand = null;
    this.p2LocalSecretHand = null;
    this.bulletTimeActor = null;
    this.superClashPending = false;
    this.playerHand = null;
    this.bossHand = null;
    this.activePlayerSkill = null;
    this.activeBossSkill = null;
    this.pendingPlayerScry = false;
    this.pendingBossScry = false;
    this.scryForbiddenBossHand = null;
    this.scryForbiddenLeftHand = null;
    this.lastOutcome = null;
    this.lastPlayerHand = null;
    this.lastResolution = null;
    this.maxClashStreak = 0;
    this.maxClashMultiplier = 1.0;
    this.skillsUsed = 0;
    this.bulletTimeReversals = 0;
    this.winner = null;
  }

  public returnToBossSelect(): void {
    this.clearTimers();
    this.vfxDriver?.stopAll?.();
    if (this.mode === 'PVP_ONLINE') {
      this.onlineClient?.leaveRoom();
      this.online = createInitialOnlineState();
    }
    this.state = 'IDLE';
    this.playerPose = 'idle';
    this.bossPose = 'idle';
    this.bossTell = BOSS_PROFILES[this.bossId].introQuote;
    this.emit({ type: 'STATE_CHANGED', snapshot: this.getSnapshot() });
  }

  // ============================================================
  // Online Lobby Actions
  // ============================================================

  public async createOnlineRoom(): Promise<void> {
    if (!this.onlineClient) return;
    this.online.errorMessage = null;
    this.online.disconnectReason = null;
    const res = await this.onlineClient.createRoom(this.playerCharacterId);
    if (!res.ok) {
      this.online.errorMessage = res.error ?? 'Không thể tạo phòng.';
      this.emit({ type: 'STATE_CHANGED', snapshot: this.getSnapshot() });
    }
  }

  public async joinOnlineRoom(code: string): Promise<void> {
    if (!this.onlineClient) return;
    const clean = code.trim().toUpperCase();
    if (clean.length !== 4) {
      this.online.errorMessage = 'Vui lòng nhập đủ mã phòng 4 ký tự.';
      this.emit({ type: 'STATE_CHANGED', snapshot: this.getSnapshot() });
      return;
    }
    this.online.errorMessage = null;
    this.online.disconnectReason = null;
    const res = await this.onlineClient.joinRoom(clean, this.playerCharacterId);
    if (!res.ok) {
      this.online.errorMessage = res.error ?? 'Không thể vào phòng.';
      this.emit({ type: 'STATE_CHANGED', snapshot: this.getSnapshot() });
    }
  }

  public requestOnlineRematch(): void {
    if (this.mode !== 'PVP_ONLINE' || this.state !== 'GAME_OVER') return;
    this.online.rematchRequested = true;
    this.onlineClient?.requestRematch();
    this.emit({ type: 'STATE_CHANGED', snapshot: this.getSnapshot() });
  }

  // ============================================================
  // Skill Arming & Hand Selection
  // ============================================================

  public toggleArmHandSkill(): boolean {
    if (this.state !== 'COUNTDOWN') return false;
    if (this.mode === 'PVP_ONLINE' && this.p1LockedChoice) return false;
    const minNeeded = getMinAffordableUnlockedSkillCost(this.playerLockedHand);
    if (this.playerOd < minNeeded) return false;

    this.armedHandSkill = !this.armedHandSkill;
    if (this.armedHandSkill) {
      this.armedUltimate = false;
      this.p1ArmMode = 'HAND';
    } else {
      this.p1ArmMode = 'NONE';
    }
    this.emit({ type: 'STATE_CHANGED', snapshot: this.getSnapshot() });
    return true;
  }

  public toggleArmUltimate(): boolean {
    if (this.state !== 'COUNTDOWN') return false;
    if (this.mode === 'PVP_ONLINE' && this.p1LockedChoice) return false;
    if (this.playerOd < SKILLS.TESSERACT_REVERSAL.cost) return false;

    this.armedUltimate = !this.armedUltimate;
    if (this.armedUltimate) {
      this.armedHandSkill = false;
      this.p1ArmMode = 'ULTIMATE';
    } else {
      this.p1ArmMode = 'NONE';
    }
    this.emit({ type: 'STATE_CHANGED', snapshot: this.getSnapshot() });
    return true;
  }

  public cycleLocalArm(side: SideId): boolean {
    if (this.state !== 'COUNTDOWN') return false;
    if (side === 'LEFT') {
      if (this.p1LockedChoice) return false;
      const next = cycleArmMode(this.p1ArmMode, this.playerOd, this.playerLockedHand);
      if (next === this.p1ArmMode) return false;
      this.p1ArmMode = next;
      this.armedHandSkill = next === 'HAND';
      this.armedUltimate = next === 'ULTIMATE';
      this.emit({ type: 'STATE_CHANGED', snapshot: this.getSnapshot() });
      return true;
    } else {
      if (this.p2LockedChoice) return false;
      const next = cycleArmMode(this.p2ArmMode, this.bossOd, this.bossLockedHand);
      if (next === this.p2ArmMode) return false;
      this.p2ArmMode = next;
      this.emit({ type: 'STATE_CHANGED', snapshot: this.getSnapshot() });
      return true;
    }
  }

  public pickHand(hand: Hand): void {
    if (this.mode === 'PVP_LOCAL') {
      this.pickLocalHand('LEFT', hand);
      return;
    }

    if (this.mode === 'PVP_ONLINE') {
      if (this.state === 'COUNTDOWN') {
        if (this.p1LockedChoice || this.playerLockedHand === hand) return;
        this.onlineClient?.submitChoice(hand, this.p1ArmMode);
        return;
      }
      if (this.state === 'BULLET_TIME') {
        if (this.online.opponentFrozenBulletTime || this.playerLockedHand === hand) return;
        this.onlineClient?.sendBulletTimeSwap(hand);
      }
      return;
    }

    // PVE
    if (this.state === 'COUNTDOWN') {
      if (this.playerLockedHand === hand) return;
      this.lockPveChoices(hand);
      return;
    }

    if (this.state === 'BULLET_TIME') {
      if (this.playerLockedHand === hand) return;
      if (hand !== this.playerHand) {
        this.bulletTimeSwapped = true;
        this.bulletTimeReversals += 1;
      }
      this.playerHand = hand;
      this.emit({ type: 'BULLET_TIME_SWAP', snapshot: this.getSnapshot(), newHand: hand });
      this.finishBulletTimeEarly();
    }
  }

  public pickLocalHand(side: SideId, hand: Hand): void {
    if (this.mode !== 'PVP_LOCAL') return;

    if (this.state === 'COUNTDOWN') {
      if (side === 'LEFT') {
        if (this.p1LockedChoice || this.playerLockedHand === hand) return;
        this.p1LocalSecretHand = hand;
        this.p1LockedChoice = true;
        if (this.pendingBossScry) {
          this.scryForbiddenLeftHand = pickRandomHand(hand);
          this.pendingBossScry = false;
        }
      } else {
        if (this.p2LockedChoice || this.bossLockedHand === hand) return;
        this.p2LocalSecretHand = hand;
        this.p2LockedChoice = true;
        if (this.pendingPlayerScry) {
          this.scryForbiddenBossHand = pickRandomHand(hand);
          this.pendingPlayerScry = false;
        }
      }

      if (this.p1LockedChoice && this.p2LockedChoice) {
        this.lockLocalChoices();
      } else {
        this.emit({ type: 'STATE_CHANGED', snapshot: this.getSnapshot() });
      }
      return;
    }

    if (this.state === 'BULLET_TIME') {
      if (side !== this.bulletTimeActor) return;
      const locked = side === 'LEFT' ? this.playerLockedHand : this.bossLockedHand;
      if (locked === hand) return;

      if (side === 'LEFT') {
        if (hand !== this.playerHand) {
          this.bulletTimeSwapped = true;
          this.bulletTimeReversals += 1;
        }
        this.playerHand = hand;
      } else {
        if (hand !== this.bossHand) {
          this.bulletTimeSwapped = true;
          this.bulletTimeReversals += 1;
        }
        this.bossHand = hand;
      }
      this.emit({ type: 'BULLET_TIME_SWAP', snapshot: this.getSnapshot(), newHand: hand });
      this.finishBulletTimeEarly();
    }
  }

  // ============================================================
  // Countdown & Resolution Loops (PvE & PvP Local)
  // ============================================================

  private enterCountdown(): void {
    this.clearTimers();
    this.state = 'COUNTDOWN';
    this.playerPose = 'idle';
    this.bossPose = 'idle';
    this.playerHand = null;
    this.bossHand = null;
    this.activePlayerSkill = null;
    this.activeBossSkill = null;
    this.armedHandSkill = false;
    this.armedUltimate = false;
    this.p1ArmMode = 'NONE';
    this.p2ArmMode = 'NONE';
    this.p1LockedChoice = false;
    this.p2LockedChoice = false;
    this.p1LocalSecretHand = null;
    this.p2LocalSecretHand = null;
    this.bulletTimeActor = null;
    this.superClashPending = false;
    this.bulletTimeSwapped = false;
    this.scryForbiddenBossHand = null;
    this.scryForbiddenLeftHand = null;
    this.countdownRemainingMs = TURN_DURATION_MS;

    if (this.mode === 'PVE') {
      const plan = planBossTurn({
        bossId: this.bossId,
        bossHp: this.bossHp,
        bossOverdrive: this.bossOd,
        lockedHand: this.bossLockedHand,
        lastOutcome: this.lastOutcome,
        lastPlayerHand: this.lastPlayerHand,
        round: this.round,
      });
      this.plannedBossHand = plan.hand;
      this.plannedBossSkill = plan.skill;
      this.bossTell = plan.tell;

      if (this.pendingPlayerScry) {
        this.scryForbiddenBossHand = pickScryForbiddenHand(
          this.plannedBossHand,
          this.bossLockedHand,
        );
        this.pendingPlayerScry = false;
      }
    }

    this.emit({ type: 'STATE_CHANGED', snapshot: this.getSnapshot() });
    this.startUiTimerLoop();
  }

  private startUiTimerLoop(): void {
    this.lastFrameTs = performance.now();
    const tick = (now: number) => {
      const dt = Math.max(0, Math.min(80, now - this.lastFrameTs));
      this.lastFrameTs = now;

      if (this.state === 'COUNTDOWN') {
        this.countdownRemainingMs = Math.max(0, this.countdownRemainingMs - dt);
        this.emit({ type: 'TIMER_TICK', snapshot: this.getSnapshot() });
        if (this.countdownRemainingMs <= 0) {
          this.stopUiTimerLoop();
          if (this.mode === 'PVE') {
            const unlocked = HANDS.filter((h) => h !== this.playerLockedHand);
            const randomHand = unlocked[Math.floor(Math.random() * unlocked.length)];
            this.lockPveChoices(randomHand);
          } else if (this.mode === 'PVP_LOCAL') {
            if (!this.p1LockedChoice) {
              this.p1LocalSecretHand = pickRandomHand(this.playerLockedHand);
              this.p1LockedChoice = true;
            }
            if (!this.p2LockedChoice) {
              this.p2LocalSecretHand = pickRandomHand(this.bossLockedHand);
              this.p2LockedChoice = true;
            }
            this.lockLocalChoices();
          }
          // In PVP_ONLINE, server timer drives round reveal authoritatively
          return;
        }
        this.timerRafId = requestAnimationFrame(tick);
      } else if (this.state === 'BULLET_TIME') {
        this.bulletTimeRemainingMs = Math.max(0, this.bulletTimeRemainingMs - dt);
        this.emit({ type: 'TIMER_TICK', snapshot: this.getSnapshot() });
        if (this.bulletTimeRemainingMs <= 0) {
          this.stopUiTimerLoop();
          if (this.mode !== 'PVP_ONLINE') {
            this.concludeBulletTime();
          }
          return;
        }
        this.timerRafId = requestAnimationFrame(tick);
      }
    };
    this.timerRafId = requestAnimationFrame(tick);
  }

  private stopUiTimerLoop(): void {
    if (this.timerRafId !== null) {
      cancelAnimationFrame(this.timerRafId);
      this.timerRafId = null;
    }
  }

  private lockPveChoices(chosenHand: Hand): void {
    this.stopUiTimerLoop();
    this.state = 'LOCKED';
    this.playerHand = chosenHand;
    this.bossHand = this.plannedBossHand;

    this.activePlayerSkill = null;
    if (this.armedUltimate && this.playerOd >= SKILLS.TESSERACT_REVERSAL.cost) {
      this.activePlayerSkill = 'TESSERACT_REVERSAL';
      this.playerOd = clamp(this.playerOd - SKILLS.TESSERACT_REVERSAL.cost, 0, MAX_OVERDRIVE);
      this.skillsUsed += 1;
    } else if (this.armedHandSkill) {
      const handSkill = getSkillForHand(chosenHand);
      const cost = SKILLS[handSkill].cost;
      if (this.playerOd >= cost) {
        this.activePlayerSkill = handSkill;
        this.playerOd = clamp(this.playerOd - cost, 0, MAX_OVERDRIVE);
        this.skillsUsed += 1;
      }
    }

    this.activeBossSkill = null;
    if (this.plannedBossSkill && this.bossOd >= SKILLS[this.plannedBossSkill].cost) {
      this.activeBossSkill = this.plannedBossSkill;
      this.bossOd = clamp(this.bossOd - SKILLS[this.activeBossSkill].cost, 0, MAX_OVERDRIVE);
    }

    this.armedHandSkill = false;
    this.armedUltimate = false;
    this.p1ArmMode = 'NONE';
    this.emit({ type: 'ROUND_LOCKED', snapshot: this.getSnapshot() });

    this.phaseTimeoutId = window.setTimeout(() => {
      if (this.activePlayerSkill === 'TESSERACT_REVERSAL') {
        this.enterBulletTime('LEFT');
      } else if (this.activePlayerSkill || this.activeBossSkill) {
        this.enterSkillVfx();
      } else {
        this.enterResolve();
      }
    }, LOCKED_DURATION_MS);
  }

  private lockLocalChoices(): void {
    this.stopUiTimerLoop();
    this.state = 'LOCKED';
    const p1Hand = this.p1LocalSecretHand ?? pickRandomHand(this.playerLockedHand);
    const p2Hand = this.p2LocalSecretHand ?? pickRandomHand(this.bossLockedHand);
    this.playerHand = p1Hand;
    this.bossHand = p2Hand;

    this.activePlayerSkill = resolveArmedSkill(p1Hand, this.playerOd, this.p1ArmMode);
    if (this.activePlayerSkill) {
      this.playerOd = clamp(
        this.playerOd - SKILLS[this.activePlayerSkill].cost,
        0,
        MAX_OVERDRIVE,
      );
      this.skillsUsed += 1;
    }

    this.activeBossSkill = resolveArmedSkill(p2Hand, this.bossOd, this.p2ArmMode);
    if (this.activeBossSkill) {
      this.bossOd = clamp(this.bossOd - SKILLS[this.activeBossSkill].cost, 0, MAX_OVERDRIVE);
      this.skillsUsed += 1;
    }

    this.armedHandSkill = false;
    this.armedUltimate = false;
    this.p1ArmMode = 'NONE';
    this.p2ArmMode = 'NONE';

    const p1Ult = this.activePlayerSkill === 'TESSERACT_REVERSAL';
    const p2Ult = this.activeBossSkill === 'TESSERACT_REVERSAL';
    this.superClashPending = p1Ult && p2Ult;

    this.emit({ type: 'ROUND_LOCKED', snapshot: this.getSnapshot() });

    this.phaseTimeoutId = window.setTimeout(() => {
      if (this.superClashPending) {
        this.enterSkillVfx();
      } else if (p1Ult || p2Ult) {
        this.enterBulletTime(p1Ult ? 'LEFT' : 'RIGHT');
      } else if (this.activePlayerSkill || this.activeBossSkill) {
        this.enterSkillVfx();
      } else {
        this.enterResolve();
      }
    }, LOCKED_DURATION_MS);
  }

  private enterBulletTime(actor: SideId): void {
    this.state = 'BULLET_TIME';
    this.bulletTimeActor = actor;
    this.bulletTimeRemainingMs = BULLET_TIME_DURATION_MS;
    this.bulletTimeSwapped = false;
    if (actor === 'LEFT') this.playerPose = 'skill';
    else this.bossPose = 'skill';

    const casterColor =
      actor === 'LEFT'
        ? CHARACTERS[this.playerCharacterId].primaryColor
        : CHARACTERS[this.bossCharacterId].primaryColor;
    this.vfxDriver?.startBulletTimeTesseract(casterColor);
    this.emit({ type: 'BULLET_TIME_START', snapshot: this.getSnapshot() });
    this.startUiTimerLoop();
  }

  private finishBulletTimeEarly(): void {
    this.stopUiTimerLoop();
    this.concludeBulletTime();
  }

  private concludeBulletTime(): void {
    this.state = 'SKILL_VFX';
    const otherSkill = this.bulletTimeActor === 'LEFT' ? this.activeBossSkill : this.activePlayerSkill;
    this.emit({
      type: 'SKILL_VFX_START',
      snapshot: this.getSnapshot(),
      playerSkill: this.bulletTimeActor === 'LEFT' ? 'TESSERACT_REVERSAL' : this.activePlayerSkill,
      bossSkill: this.bulletTimeActor === 'RIGHT' ? 'TESSERACT_REVERSAL' : this.activeBossSkill,
    });

    const colors: SkillColorPalette = {
      playerColor: CHARACTERS[this.playerCharacterId].primaryColor,
      bossColor: CHARACTERS[this.bossCharacterId].primaryColor,
    };
    const casterColor = this.bulletTimeActor === 'LEFT' ? colors.playerColor : colors.bossColor;

    const runClimax = async () => {
      if (this.vfxDriver) {
        await this.vfxDriver.finishBulletTimeTesseract(() => {
          this.onImpactCallback?.();
        }, casterColor);
        if (otherSkill) {
          await this.vfxDriver.playSkillSequence(
            this.bulletTimeActor === 'RIGHT' ? otherSkill : null,
            this.bulletTimeActor === 'LEFT' ? otherSkill : null,
            () => {
              this.onImpactCallback?.();
            },
            colors,
          );
        }
      }
      this.enterResolve();
    };

    void runClimax();
  }

  private enterSkillVfx(): void {
    this.state = 'SKILL_VFX';
    if (this.activePlayerSkill) this.playerPose = 'skill';
    if (this.activeBossSkill) this.bossPose = 'skill';

    this.emit({
      type: 'SKILL_VFX_START',
      snapshot: this.getSnapshot(),
      playerSkill: this.activePlayerSkill,
      bossSkill: this.activeBossSkill,
    });

    const colors: SkillColorPalette = {
      playerColor: CHARACTERS[this.playerCharacterId].primaryColor,
      bossColor: CHARACTERS[this.bossCharacterId].primaryColor,
    };

    const run = async () => {
      if (this.vfxDriver) {
        if (this.superClashPending) {
          await this.vfxDriver.playSkillSequence(
            'TESSERACT_REVERSAL',
            null,
            () => {
              this.onImpactCallback?.();
            },
            colors,
          );
        } else {
          await this.vfxDriver.playSkillSequence(
            this.activePlayerSkill,
            this.activeBossSkill,
            () => {
              this.onImpactCallback?.();
            },
            colors,
          );
        }
      }
      this.enterResolve();
    };

    void run();
  }

  private enterResolve(): void {
    if (!this.playerHand || !this.bossHand) return;
    this.state = 'RESOLVE';

    const leftLabel =
      this.mode === 'PVP_LOCAL'
        ? `P1 (${CHARACTERS[this.playerCharacterId].name})`
        : CHARACTERS[this.playerCharacterId].name;
    const rightLabel =
      this.mode === 'PVP_LOCAL'
        ? `P2 (${CHARACTERS[this.bossCharacterId].name})`
        : BOSS_PROFILES[this.bossId].name;

    const breakdown = resolveCombatTurn({
      playerHand: this.playerHand,
      bossHand: this.bossHand,
      playerSkill: this.activePlayerSkill,
      bossSkill: this.activeBossSkill,
      currentClashStreak: this.clashStreak,
      currentClashMultiplier: this.clashMultiplier,
      bulletTimeSwapped: this.bulletTimeSwapped,
      superClash: this.superClashPending,
      leftLabel,
      rightLabel,
    });

    this.playerHp = clamp(this.playerHp - breakdown.damageToPlayer + breakdown.playerHeal, 0, MAX_HP);
    this.bossHp = clamp(this.bossHp - breakdown.damageToBoss + breakdown.bossHeal, 0, MAX_HP);

    this.playerOd = clamp(
      this.playerOd + breakdown.playerOdDelta - breakdown.playerOdBurned,
      0,
      MAX_OVERDRIVE,
    );
    this.bossOd = clamp(
      this.bossOd + breakdown.bossOdDelta - breakdown.bossOdBurned,
      0,
      MAX_OVERDRIVE,
    );

    this.clashStreak = breakdown.nextClashStreak;
    this.clashMultiplier = breakdown.nextClashMultiplier;
    this.maxClashStreak = Math.max(this.maxClashStreak, this.clashStreak);
    this.maxClashMultiplier = Math.max(this.maxClashMultiplier, this.clashMultiplier);

    this.bossLockedHand = breakdown.nextLockedForBoss;
    this.playerLockedHand = breakdown.nextLockedForPlayer;

    if (breakdown.grantPlayerScry) {
      this.pendingPlayerScry = true;
    }
    if (breakdown.grantBossScry) {
      this.pendingBossScry = true;
    }

    this.lastOutcome = breakdown.outcome;
    this.lastPlayerHand = this.playerHand;
    this.lastResolution = breakdown;

    this.applyOutcomePoses(breakdown);

    this.emit({
      type: 'ROUND_RESOLVED',
      snapshot: this.getSnapshot(),
      breakdown,
    });

    this.phaseTimeoutId = window.setTimeout(() => {
      if (this.playerHp <= 0 || this.bossHp <= 0) {
        this.state = 'GAME_OVER';
        this.winner =
          this.playerHp <= 0 && this.bossHp <= 0
            ? this.playerHp >= this.bossHp
              ? 'PLAYER'
              : 'BOSS'
            : this.bossHp <= 0
              ? 'PLAYER'
              : 'BOSS';
        this.emit({ type: 'GAME_OVER', snapshot: this.getSnapshot() });
      } else {
        this.round += 1;
        this.enterCountdown();
      }
    }, RESOLVE_DURATION_MS);
  }

  private applyOutcomePoses(breakdown: ResolutionBreakdown): void {
    if (breakdown.outcome === 'CLASH') {
      this.playerPose = 'clash';
      this.bossPose = 'clash';
    } else if (breakdown.outcome === 'PLAYER_WIN') {
      this.playerPose = 'attack';
      this.bossPose = breakdown.bossBlocked ? 'block' : 'hit';
    } else {
      this.bossPose = 'attack';
      this.playerPose = breakdown.playerBlocked ? 'block' : 'hit';
    }
  }

  // ============================================================
  // PvP Online Socket Handlers
  // ============================================================

  private handleOnlineRoomCreated(payload: OnlineRoomSyncPayload): void {
    if (this.mode !== 'PVP_ONLINE') return;
    this.state = 'LOBBY';
    this.online.phase = 'WAITING';
    this.online.roomCode = payload.code;
    this.playerCharacterId = payload.youCharacterId;
    this.online.opponentCharacterId = payload.opponentCharacterId;
    this.online.errorMessage = null;
    this.emit({ type: 'STATE_CHANGED', snapshot: this.getSnapshot() });
  }

  private handleOnlineRoomJoined(payload: OnlineRoomSyncPayload): void {
    if (this.mode !== 'PVP_ONLINE') return;
    this.state = 'LOBBY';
    this.online.phase = 'STARTING';
    this.online.roomCode = payload.code;
    this.playerCharacterId = payload.youCharacterId;
    this.online.opponentCharacterId = payload.opponentCharacterId;
    if (payload.opponentCharacterId) {
      this.bossCharacterId = payload.opponentCharacterId;
    }
    this.online.lobbyCountdownSec = 3;
    this.online.errorMessage = null;
    this.emit({ type: 'STATE_CHANGED', snapshot: this.getSnapshot() });
  }

  private handleOnlineRoomCharacters(payload: OnlineRoomSyncPayload): void {
    if (this.mode !== 'PVP_ONLINE') return;
    this.playerCharacterId = payload.youCharacterId;
    this.online.opponentCharacterId = payload.opponentCharacterId;
    if (payload.opponentCharacterId) {
      this.bossCharacterId = payload.opponentCharacterId;
    }
    this.emit({ type: 'STATE_CHANGED', snapshot: this.getSnapshot() });
  }

  private handleOnlineLobbyCountdown(
    code: string,
    secondsLeft: number,
    youCharacterId: CharacterId,
    opponentCharacterId: CharacterId,
  ): void {
    if (this.mode !== 'PVP_ONLINE') return;
    this.state = 'LOBBY';
    this.online.phase = 'STARTING';
    this.online.roomCode = code;
    this.online.lobbyCountdownSec = secondsLeft;
    this.playerCharacterId = youCharacterId;
    this.bossCharacterId = opponentCharacterId;
    this.online.opponentCharacterId = opponentCharacterId;
    this.emit({ type: 'STATE_CHANGED', snapshot: this.getSnapshot() });
  }

  private handleOnlineRoundStart(payload: OnlineRoundStartPayload): void {
    if (this.mode !== 'PVP_ONLINE') return;
    this.clearTimers();
    this.vfxDriver?.stopAll?.();
    if (payload.round === 1) {
      this.resetCommonMatchCounters();
    }
    this.state = 'COUNTDOWN';
    this.online.phase = 'IN_MATCH';
    this.online.roomCode = payload.roomCode;
    this.online.rematchReadyCount = 0;
    this.online.rematchRequested = false;
    this.online.opponentFrozenBulletTime = false;

    this.round = payload.round;
    this.playerCharacterId = payload.you.characterId;
    this.bossCharacterId = payload.opponent.characterId;
    this.online.opponentCharacterId = payload.opponent.characterId;
    this.playerHp = payload.you.hp;
    this.bossHp = payload.opponent.hp;
    this.playerOd = payload.you.overdrive;
    this.bossOd = payload.opponent.overdrive;
    this.playerLockedHand = payload.you.lockedHand;
    this.bossLockedHand = payload.opponent.lockedHand;
    this.clashStreak = payload.clashStreak;
    this.clashMultiplier = payload.clashMultiplier;
    this.playerPose = 'idle';
    this.bossPose = 'idle';
    this.p1ArmMode = 'NONE';
    this.armedHandSkill = false;
    this.armedUltimate = false;
    this.p1LockedChoice = false;
    this.p2LockedChoice = false;
    this.playerHand = null;
    this.bossHand = null;
    this.activePlayerSkill = null;
    this.activeBossSkill = null;
    this.superClashPending = false;
    this.bulletTimeActor = null;
    this.bulletTimeSwapped = false;
    this.scryForbiddenBossHand = payload.scryHint;
    this.countdownRemainingMs = payload.durationMs;

    this.emit({ type: 'STATE_CHANGED', snapshot: this.getSnapshot() });
    this.startUiTimerLoop();
  }

  private handleOnlineYourLocked(hand: Hand): void {
    if (this.mode !== 'PVP_ONLINE' || this.state !== 'COUNTDOWN') return;
    this.p1LockedChoice = true;
    this.playerHand = hand;
    this.emit({ type: 'STATE_CHANGED', snapshot: this.getSnapshot() });
  }

  private handleOnlineOpponentLocked(scryHintForYou: Hand | null): void {
    if (this.mode !== 'PVP_ONLINE' || this.state !== 'COUNTDOWN') return;
    this.p2LockedChoice = true;
    if (scryHintForYou) {
      this.scryForbiddenBossHand = scryHintForYou;
    }
    this.emit({ type: 'STATE_CHANGED', snapshot: this.getSnapshot() });
  }

  private handleOnlineRoundReveal(payload: OnlineRevealPayload): void {
    if (this.mode !== 'PVP_ONLINE') return;
    this.stopUiTimerLoop();
    this.state = 'LOCKED';
    this.playerHand = payload.yourHand;
    this.bossHand = payload.opponentHand;
    this.activePlayerSkill = payload.yourSkill;
    this.activeBossSkill = payload.opponentSkill;
    this.superClashPending = payload.superClash;

    if (payload.yourSkill) {
      this.playerOd = clamp(this.playerOd - SKILLS[payload.yourSkill].cost, 0, MAX_OVERDRIVE);
      this.skillsUsed += 1;
    }
    if (payload.opponentSkill) {
      this.bossOd = clamp(this.bossOd - SKILLS[payload.opponentSkill].cost, 0, MAX_OVERDRIVE);
    }

    this.armedHandSkill = false;
    this.armedUltimate = false;
    this.p1ArmMode = 'NONE';
    this.emit({ type: 'ROUND_LOCKED', snapshot: this.getSnapshot() });
  }

  private handleOnlineBulletTimeStart(payload: OnlineBulletTimePayload): void {
    if (this.mode !== 'PVP_ONLINE') return;
    this.state = 'BULLET_TIME';
    this.bulletTimeRemainingMs = payload.durationMs;
    this.bulletTimeSwapped = false;
    this.playerHand = payload.yourHand;

    if (payload.role === 'CASTER') {
      this.bulletTimeActor = 'LEFT';
      this.online.opponentFrozenBulletTime = false;
      this.bossHand = payload.opponentHand;
      this.playerPose = 'skill';
    } else {
      this.bulletTimeActor = 'RIGHT';
      this.online.opponentFrozenBulletTime = true;
      this.bossPose = 'skill';
    }

    const casterColor =
      payload.role === 'CASTER'
        ? CHARACTERS[this.playerCharacterId].primaryColor
        : CHARACTERS[this.bossCharacterId].primaryColor;
    this.vfxDriver?.startBulletTimeTesseract(casterColor);
    this.emit({ type: 'BULLET_TIME_START', snapshot: this.getSnapshot() });
    this.startUiTimerLoop();
  }

  private handleOnlineBulletTimeSwapped(hand: Hand): void {
    if (this.mode !== 'PVP_ONLINE') return;
    if (hand !== this.playerHand) {
      this.bulletTimeSwapped = true;
      this.bulletTimeReversals += 1;
    }
    this.playerHand = hand;
    this.emit({ type: 'BULLET_TIME_SWAP', snapshot: this.getSnapshot(), newHand: hand });
  }

  private handleOnlineRoundResult(payload: OnlineRoundResultPayload): void {
    if (this.mode !== 'PVP_ONLINE') return;
    this.stopUiTimerLoop();

    const wasBulletTime = this.state === 'BULLET_TIME';
    const b = payload.breakdown;
    this.playerHand = b.playerHand;
    this.bossHand = b.bossHand;
    this.activePlayerSkill = b.playerSkill;
    this.activeBossSkill = b.bossSkill;
    this.online.opponentFrozenBulletTime = false;

    const finishResolve = () => {
      if (this.mode !== 'PVP_ONLINE') return;
      this.state = 'RESOLVE';
      this.playerHp = payload.you.hp;
      this.playerOd = payload.you.overdrive;
      this.playerLockedHand = payload.you.lockedHand;

      this.bossHp = payload.opponent.hp;
      this.bossOd = payload.opponent.overdrive;
      this.bossLockedHand = payload.opponent.lockedHand;

      this.clashStreak = payload.clashStreak;
      this.clashMultiplier = payload.clashMultiplier;
      this.maxClashStreak = Math.max(this.maxClashStreak, this.clashStreak);
      this.maxClashMultiplier = Math.max(this.maxClashMultiplier, this.clashMultiplier);
      this.lastResolution = b;
      this.applyOutcomePoses(b);

      this.emit({
        type: 'ROUND_RESOLVED',
        snapshot: this.getSnapshot(),
        breakdown: b,
      });

      if (payload.winner) {
        this.phaseTimeoutId = window.setTimeout(() => {
          if (this.mode !== 'PVP_ONLINE') return;
          this.state = 'GAME_OVER';
          this.winner = payload.winner === 'YOU' ? 'PLAYER' : 'BOSS';
          this.emit({ type: 'GAME_OVER', snapshot: this.getSnapshot() });
        }, RESOLVE_DURATION_MS);
      }
    };

    const colors: SkillColorPalette = {
      playerColor: CHARACTERS[this.playerCharacterId].primaryColor,
      bossColor: CHARACTERS[this.bossCharacterId].primaryColor,
    };

    if (wasBulletTime && this.vfxDriver) {
      this.state = 'SKILL_VFX';
      this.emit({
        type: 'SKILL_VFX_START',
        snapshot: this.getSnapshot(),
        playerSkill: b.playerSkill,
        bossSkill: b.bossSkill,
      });
      const otherSkill = this.bulletTimeActor === 'LEFT' ? b.bossSkill : b.playerSkill;
      const casterColor = this.bulletTimeActor === 'LEFT' ? colors.playerColor : colors.bossColor;
      void (async () => {
        await this.vfxDriver!.finishBulletTimeTesseract(
          () => this.onImpactCallback?.(),
          casterColor,
        );
        if (otherSkill) {
          await this.vfxDriver!.playSkillSequence(
            this.bulletTimeActor === 'RIGHT' ? otherSkill : null,
            this.bulletTimeActor === 'LEFT' ? otherSkill : null,
            () => this.onImpactCallback?.(),
            colors,
          );
        }
        finishResolve();
      })();
    } else if ((b.playerSkill || b.bossSkill || b.superClash) && this.vfxDriver) {
      this.state = 'SKILL_VFX';
      if (b.playerSkill) this.playerPose = 'skill';
      if (b.bossSkill) this.bossPose = 'skill';
      this.emit({
        type: 'SKILL_VFX_START',
        snapshot: this.getSnapshot(),
        playerSkill: b.playerSkill,
        bossSkill: b.bossSkill,
      });
      void (async () => {
        if (b.superClash) {
          await this.vfxDriver!.playSkillSequence(
            'TESSERACT_REVERSAL',
            null,
            () => {
              this.onImpactCallback?.();
            },
            colors,
          );
        } else {
          await this.vfxDriver!.playSkillSequence(
            b.playerSkill,
            b.bossSkill,
            () => {
              this.onImpactCallback?.();
            },
            colors,
          );
        }
        finishResolve();
      })();
    } else {
      finishResolve();
    }
  }

  private handleOnlineDisconnect(reason: string): void {
    if (this.mode !== 'PVP_ONLINE') return;
    this.clearTimers();
    this.vfxDriver?.stopAll?.();
    this.state = 'LOBBY';
    this.online.phase = 'DISCONNECTED';
    this.online.disconnectReason = reason;
    this.emit({ type: 'STATE_CHANGED', snapshot: this.getSnapshot() });
  }

  private clearTimers(): void {
    this.stopUiTimerLoop();
    if (this.phaseTimeoutId !== null) {
      clearTimeout(this.phaseTimeoutId);
      this.phaseTimeoutId = null;
    }
  }
}

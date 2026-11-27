import type { Server, Socket } from 'socket.io';
import { CHARACTERS, type CharacterId } from '../src/shared/characters';
import {
  BULLET_TIME_DURATION_MS,
  HANDS,
  LOBBY_COUNTDOWN_SEC,
  LOCKED_DURATION_MS,
  MAX_HP,
  MAX_OVERDRIVE,
  RESOLVE_DURATION_MS,
  SKILLS,
  TURN_DURATION_MS,
  clamp,
  pickRandomHand,
  resolveArmedSkill,
  resolveCombatTurn,
  type ClientToServerEvents,
  type Hand,
  type OnlineRoundResultPayload,
  type OnlineRoundStartPayload,
  type ResolutionBreakdown,
  type ServerToClientEvents,
  type SideId,
  type SkillArmMode,
  type SkillId,
} from '../src/shared/rules';

type TypedSocket = Socket<ClientToServerEvents, ServerToClientEvents>;
type TypedServer = Server<ClientToServerEvents, ServerToClientEvents>;

interface ServerFighterState {
  hp: number;
  overdrive: number;
  lockedHand: Hand | null;
  characterId: CharacterId;
}

interface RoomState {
  code: string;
  players: Record<SideId, TypedSocket | null>;
  phase: 'WAITING' | 'STARTING' | 'COUNTDOWN' | 'LOCKED' | 'BULLET_TIME' | 'RESOLVE' | 'GAME_OVER';
  round: number;
  fighters: Record<SideId, ServerFighterState>;
  clashStreak: number;
  clashMultiplier: number;
  choices: Record<SideId, Hand | null>;
  skills: Record<SideId, SkillId | null>;
  locked: Record<SideId, boolean>;
  pendingScry: Record<SideId, boolean>;
  bulletTimeCaster: SideId | null;
  bulletTimeSwapped: boolean;
  superClash: boolean;
  rematchReady: Set<SideId>;
  timers: ReturnType<typeof setTimeout>[];
}

const ROOM_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function validChar(id: CharacterId | undefined, fallback: CharacterId): CharacterId {
  if (id && id in CHARACTERS) return id;
  return fallback;
}

function flipOutcome(outcome: ResolutionBreakdown['outcome']): ResolutionBreakdown['outcome'] {
  if (outcome === 'PLAYER_WIN') return 'BOSS_WIN';
  if (outcome === 'BOSS_WIN') return 'PLAYER_WIN';
  return 'CLASH';
}

function flipBreakdownForRight(raw: ResolutionBreakdown): ResolutionBreakdown {
  return {
    outcome: flipOutcome(raw.outcome),
    playerHand: raw.bossHand,
    bossHand: raw.playerHand,
    playerSkill: raw.bossSkill,
    bossSkill: raw.playerSkill,
    damageToBoss: raw.damageToPlayer,
    damageToPlayer: raw.damageToBoss,
    playerHeal: raw.bossHeal,
    bossHeal: raw.playerHeal,
    playerOdDelta: raw.bossOdDelta,
    bossOdDelta: raw.playerOdDelta,
    playerOdBurned: raw.bossOdBurned,
    bossOdBurned: raw.playerOdBurned,
    playerBlocked: raw.bossBlocked,
    bossBlocked: raw.playerBlocked,
    nextLockedForBoss: raw.nextLockedForPlayer,
    nextLockedForPlayer: raw.nextLockedForBoss,
    grantPlayerScry: raw.grantBossScry,
    grantBossScry: raw.grantPlayerScry,
    nextClashStreak: raw.nextClashStreak,
    nextClashMultiplier: raw.nextClashMultiplier,
    superClash: raw.superClash,
    calloutTitle: raw.calloutTitle,
    calloutSubtitle: raw.calloutSubtitle,
  };
}

export class RoomManager {
  private rooms = new Map<string, RoomState>();
  private socketToRoom = new Map<string, { code: string; side: SideId }>();
  private io: TypedServer;

  constructor(io: TypedServer) {
    this.io = io;
  }

  private generateCode(): string {
    for (let attempt = 0; attempt < 50; attempt++) {
      let code = '';
      for (let i = 0; i < 4; i++) {
        code += ROOM_CHARS[Math.floor(Math.random() * ROOM_CHARS.length)];
      }
      if (!this.rooms.has(code)) return code;
    }
    return String(Math.floor(1000 + Math.random() * 9000));
  }

  private clearTimers(room: RoomState): void {
    for (const t of room.timers) clearTimeout(t);
    room.timers = [];
  }

  private schedule(room: RoomState, fn: () => void, ms: number): void {
    const t = setTimeout(fn, ms);
    room.timers.push(t);
  }

  public createRoom(
    socket: TypedSocket,
    characterId?: CharacterId,
  ): { ok: boolean; code?: string; error?: string } {
    this.leaveCurrentRoom(socket, false);

    const code = this.generateCode();
    const leftChar = validChar(characterId, 'KAZE');
    const room: RoomState = {
      code,
      players: { LEFT: socket, RIGHT: null },
      phase: 'WAITING',
      round: 1,
      fighters: {
        LEFT: { hp: MAX_HP, overdrive: 0, lockedHand: null, characterId: leftChar },
        RIGHT: { hp: MAX_HP, overdrive: 0, lockedHand: null, characterId: 'NYX' },
      },
      clashStreak: 0,
      clashMultiplier: 1.0,
      choices: { LEFT: null, RIGHT: null },
      skills: { LEFT: null, RIGHT: null },
      locked: { LEFT: false, RIGHT: false },
      pendingScry: { LEFT: false, RIGHT: false },
      bulletTimeCaster: null,
      bulletTimeSwapped: false,
      superClash: false,
      rematchReady: new Set(),
      timers: [],
    };

    this.rooms.set(code, room);
    this.socketToRoom.set(socket.id, { code, side: 'LEFT' });
    socket.emit('room_created', {
      code,
      youCharacterId: leftChar,
      opponentCharacterId: null,
    });
    return { ok: true, code };
  }

  public joinRoom(
    socket: TypedSocket,
    rawCode: string,
    characterId?: CharacterId,
  ): { ok: boolean; code?: string; error?: string } {
    const code = rawCode.trim().toUpperCase();
    const room = this.rooms.get(code);
    if (!room) {
      return { ok: false, error: `Không tìm thấy phòng "${code}".` };
    }
    if (room.players.RIGHT !== null || room.phase !== 'WAITING') {
      return { ok: false, error: `Phòng "${code}" đã đủ 2 người hoặc đang đấu.` };
    }

    this.leaveCurrentRoom(socket, false);
    room.players.RIGHT = socket;
    room.fighters.RIGHT.characterId = validChar(characterId, 'NYX');
    this.socketToRoom.set(socket.id, { code, side: 'RIGHT' });

    socket.emit('room_joined', {
      code,
      youCharacterId: room.fighters.RIGHT.characterId,
      opponentCharacterId: room.fighters.LEFT.characterId,
    });
    this.broadcastCharacters(room);
    this.startLobbyCountdown(room);
    return { ok: true, code };
  }

  public selectCharacter(socket: TypedSocket, characterId: CharacterId): void {
    const membership = this.socketToRoom.get(socket.id);
    if (!membership) return;
    const room = this.rooms.get(membership.code);
    if (!room || (room.phase !== 'WAITING' && room.phase !== 'STARTING')) return;
    if (!(characterId in CHARACTERS)) return;

    room.fighters[membership.side].characterId = characterId;
    this.broadcastCharacters(room);
  }

  private broadcastCharacters(room: RoomState): void {
    room.players.LEFT?.emit('room_characters', {
      code: room.code,
      youCharacterId: room.fighters.LEFT.characterId,
      opponentCharacterId: room.players.RIGHT ? room.fighters.RIGHT.characterId : null,
    });
    room.players.RIGHT?.emit('room_characters', {
      code: room.code,
      youCharacterId: room.fighters.RIGHT.characterId,
      opponentCharacterId: room.fighters.LEFT.characterId,
    });
  }

  public leaveCurrentRoom(socket: TypedSocket, notifyOpponent = true): void {
    const membership = this.socketToRoom.get(socket.id);
    if (!membership) return;
    this.socketToRoom.delete(socket.id);

    const room = this.rooms.get(membership.code);
    if (!room) return;

    this.clearTimers(room);
    room.players[membership.side] = null;

    const otherSide: SideId = membership.side === 'LEFT' ? 'RIGHT' : 'LEFT';
    const otherSocket = room.players[otherSide];
    if (otherSocket) {
      this.socketToRoom.delete(otherSocket.id);
      if (notifyOpponent) {
        otherSocket.emit('opponent_disconnected', {
          reason: 'Đối thủ đã rời phòng hoặc mất kết nối.',
        });
      }
    }

    this.rooms.delete(room.code);
  }

  private startLobbyCountdown(room: RoomState): void {
    this.clearTimers(room);
    room.phase = 'STARTING';

    for (let i = 0; i < LOBBY_COUNTDOWN_SEC; i++) {
      const secondsLeft = LOBBY_COUNTDOWN_SEC - i;
      this.schedule(
        room,
        () => {
          room.players.LEFT?.emit('lobby_countdown', {
            code: room.code,
            secondsLeft,
            youCharacterId: room.fighters.LEFT.characterId,
            opponentCharacterId: room.fighters.RIGHT.characterId,
          });
          room.players.RIGHT?.emit('lobby_countdown', {
            code: room.code,
            secondsLeft,
            youCharacterId: room.fighters.RIGHT.characterId,
            opponentCharacterId: room.fighters.LEFT.characterId,
          });
        },
        i * 1000,
      );
    }

    this.schedule(
      room,
      () => {
        this.resetMatchState(room);
        this.startRound(room);
      },
      LOBBY_COUNTDOWN_SEC * 1000,
    );
  }

  private resetMatchState(room: RoomState): void {
    room.round = 1;
    room.fighters = {
      LEFT: {
        hp: MAX_HP,
        overdrive: 0,
        lockedHand: null,
        characterId: room.fighters.LEFT.characterId,
      },
      RIGHT: {
        hp: MAX_HP,
        overdrive: 0,
        lockedHand: null,
        characterId: room.fighters.RIGHT.characterId,
      },
    };
    room.clashStreak = 0;
    room.clashMultiplier = 1.0;
    room.pendingScry = { LEFT: false, RIGHT: false };
    room.rematchReady.clear();
  }

  private startRound(room: RoomState): void {
    this.clearTimers(room);
    room.phase = 'COUNTDOWN';
    room.choices = { LEFT: null, RIGHT: null };
    room.skills = { LEFT: null, RIGHT: null };
    room.locked = { LEFT: false, RIGHT: false };
    room.bulletTimeCaster = null;
    room.bulletTimeSwapped = false;
    room.superClash = false;

    const emitForSide = (side: SideId) => {
      const other: SideId = side === 'LEFT' ? 'RIGHT' : 'LEFT';
      const payload: OnlineRoundStartPayload = {
        roomCode: room.code,
        round: room.round,
        durationMs: TURN_DURATION_MS,
        clashStreak: room.clashStreak,
        clashMultiplier: room.clashMultiplier,
        you: { ...room.fighters[side] },
        opponent: { ...room.fighters[other] },
        scryHint: null,
      };
      room.players[side]?.emit('round_start', payload);
    };

    emitForSide('LEFT');
    emitForSide('RIGHT');

    this.schedule(
      room,
      () => {
        for (const side of ['LEFT', 'RIGHT'] as const) {
          if (!room.locked[side]) {
            room.choices[side] = pickRandomHand(room.fighters[side].lockedHand);
            room.skills[side] = null;
            room.locked[side] = true;
          }
        }
        this.revealAndAdvance(room);
      },
      TURN_DURATION_MS,
    );
  }

  public submitChoice(socket: TypedSocket, hand: Hand, armMode: SkillArmMode): void {
    const membership = this.socketToRoom.get(socket.id);
    if (!membership) return;
    const room = this.rooms.get(membership.code);
    if (!room || room.phase !== 'COUNTDOWN') return;

    const side = membership.side;
    if (room.locked[side]) return;
    if (!HANDS.includes(hand)) return;
    if (room.fighters[side].lockedHand === hand) return;

    const skill = resolveArmedSkill(hand, room.fighters[side].overdrive, armMode);
    room.choices[side] = hand;
    room.skills[side] = skill;
    room.locked[side] = true;

    socket.emit('your_locked', { hand });

    const otherSide: SideId = side === 'LEFT' ? 'RIGHT' : 'LEFT';
    let scryHintForYou: Hand | null = null;
    if (room.pendingScry[otherSide]) {
      scryHintForYou = pickRandomHand(hand);
      room.pendingScry[otherSide] = false;
    }
    room.players[otherSide]?.emit('opponent_locked', { scryHintForYou });

    if (room.locked.LEFT && room.locked.RIGHT) {
      this.revealAndAdvance(room);
    }
  }

  private revealAndAdvance(room: RoomState): void {
    this.clearTimers(room);
    if (room.phase !== 'COUNTDOWN') return;
    room.phase = 'LOCKED';

    const leftHand = room.choices.LEFT ?? pickRandomHand(room.fighters.LEFT.lockedHand);
    const rightHand = room.choices.RIGHT ?? pickRandomHand(room.fighters.RIGHT.lockedHand);
    room.choices.LEFT = leftHand;
    room.choices.RIGHT = rightHand;

    const leftSkill = room.skills.LEFT;
    const rightSkill = room.skills.RIGHT;

    if (leftSkill) {
      room.fighters.LEFT.overdrive = clamp(
        room.fighters.LEFT.overdrive - SKILLS[leftSkill].cost,
        0,
        MAX_OVERDRIVE,
      );
    }
    if (rightSkill) {
      room.fighters.RIGHT.overdrive = clamp(
        room.fighters.RIGHT.overdrive - SKILLS[rightSkill].cost,
        0,
        MAX_OVERDRIVE,
      );
    }

    const leftUlt = leftSkill === 'TESSERACT_REVERSAL';
    const rightUlt = rightSkill === 'TESSERACT_REVERSAL';
    room.superClash = leftUlt && rightUlt;

    room.players.LEFT?.emit('round_reveal', {
      yourHand: leftHand,
      opponentHand: rightHand,
      yourSkill: leftSkill,
      opponentSkill: rightSkill,
      superClash: room.superClash,
    });
    room.players.RIGHT?.emit('round_reveal', {
      yourHand: rightHand,
      opponentHand: leftHand,
      yourSkill: rightSkill,
      opponentSkill: leftSkill,
      superClash: room.superClash,
    });

    this.schedule(
      room,
      () => {
        if (!room.superClash && leftUlt !== rightUlt) {
          this.enterBulletTime(room, leftUlt ? 'LEFT' : 'RIGHT');
        } else {
          this.finalizeRound(room);
        }
      },
      LOCKED_DURATION_MS,
    );
  }

  private enterBulletTime(room: RoomState, casterSide: SideId): void {
    this.clearTimers(room);
    room.phase = 'BULLET_TIME';
    room.bulletTimeCaster = casterSide;
    room.bulletTimeSwapped = false;

    const frozenSide: SideId = casterSide === 'LEFT' ? 'RIGHT' : 'LEFT';
    const casterHand = room.choices[casterSide]!;
    const frozenHand = room.choices[frozenSide]!;

    room.players[casterSide]?.emit('bullet_time_start', {
      role: 'CASTER',
      durationMs: BULLET_TIME_DURATION_MS,
      yourHand: casterHand,
      opponentHand: frozenHand,
    });

    room.players[frozenSide]?.emit('bullet_time_start', {
      role: 'FROZEN',
      durationMs: BULLET_TIME_DURATION_MS,
      yourHand: frozenHand,
      opponentHand: null,
    });

    this.schedule(
      room,
      () => {
        this.finalizeRound(room);
      },
      BULLET_TIME_DURATION_MS,
    );
  }

  public handleBulletTimeSwap(socket: TypedSocket, newHand: Hand): void {
    const membership = this.socketToRoom.get(socket.id);
    if (!membership) return;
    const room = this.rooms.get(membership.code);
    if (!room || room.phase !== 'BULLET_TIME') return;
    if (membership.side !== room.bulletTimeCaster) return;
    if (!HANDS.includes(newHand)) return;
    if (room.fighters[membership.side].lockedHand === newHand) return;

    this.clearTimers(room);
    if (room.choices[membership.side] !== newHand) {
      room.bulletTimeSwapped = true;
    }
    room.choices[membership.side] = newHand;
    socket.emit('bullet_time_swapped', { hand: newHand });
    this.finalizeRound(room);
  }

  private finalizeRound(room: RoomState): void {
    this.clearTimers(room);
    room.phase = 'RESOLVE';

    const leftHand = room.choices.LEFT!;
    const rightHand = room.choices.RIGHT!;
    const leftSkill = room.skills.LEFT;
    const rightSkill = room.skills.RIGHT;

    const leftCharName = CHARACTERS[room.fighters.LEFT.characterId].name;
    const rightCharName = CHARACTERS[room.fighters.RIGHT.characterId].name;

    const rawBreakdown = resolveCombatTurn({
      playerHand: leftHand,
      bossHand: rightHand,
      playerSkill: leftSkill,
      bossSkill: rightSkill,
      currentClashStreak: room.clashStreak,
      currentClashMultiplier: room.clashMultiplier,
      bulletTimeSwapped: room.bulletTimeSwapped,
      superClash: room.superClash,
      leftLabel: leftCharName,
      rightLabel: rightCharName,
    });

    room.fighters.LEFT.hp = clamp(
      room.fighters.LEFT.hp - rawBreakdown.damageToPlayer + rawBreakdown.playerHeal,
      0,
      MAX_HP,
    );
    room.fighters.RIGHT.hp = clamp(
      room.fighters.RIGHT.hp - rawBreakdown.damageToBoss + rawBreakdown.bossHeal,
      0,
      MAX_HP,
    );

    room.fighters.LEFT.overdrive = clamp(
      room.fighters.LEFT.overdrive + rawBreakdown.playerOdDelta - rawBreakdown.playerOdBurned,
      0,
      MAX_OVERDRIVE,
    );
    room.fighters.RIGHT.overdrive = clamp(
      room.fighters.RIGHT.overdrive + rawBreakdown.bossOdDelta - rawBreakdown.bossOdBurned,
      0,
      MAX_OVERDRIVE,
    );

    room.clashStreak = rawBreakdown.nextClashStreak;
    room.clashMultiplier = rawBreakdown.nextClashMultiplier;

    room.fighters.LEFT.lockedHand = rawBreakdown.nextLockedForPlayer;
    room.fighters.RIGHT.lockedHand = rawBreakdown.nextLockedForBoss;

    room.pendingScry.LEFT = rawBreakdown.grantPlayerScry;
    room.pendingScry.RIGHT = rawBreakdown.grantBossScry;

    let winnerSide: SideId | null = null;
    if (room.fighters.LEFT.hp <= 0 || room.fighters.RIGHT.hp <= 0) {
      winnerSide = room.fighters.LEFT.hp >= room.fighters.RIGHT.hp ? 'LEFT' : 'RIGHT';
      room.phase = 'GAME_OVER';
    }

    const leftPayload: OnlineRoundResultPayload = {
      breakdown: rawBreakdown,
      you: { ...room.fighters.LEFT },
      opponent: { ...room.fighters.RIGHT },
      clashStreak: room.clashStreak,
      clashMultiplier: room.clashMultiplier,
      winner: winnerSide ? (winnerSide === 'LEFT' ? 'YOU' : 'OPPONENT') : null,
      round: room.round,
    };

    const rightPayload: OnlineRoundResultPayload = {
      breakdown: flipBreakdownForRight(rawBreakdown),
      you: { ...room.fighters.RIGHT },
      opponent: { ...room.fighters.LEFT },
      clashStreak: room.clashStreak,
      clashMultiplier: room.clashMultiplier,
      winner: winnerSide ? (winnerSide === 'RIGHT' ? 'YOU' : 'OPPONENT') : null,
      round: room.round,
    };

    room.players.LEFT?.emit('round_result', leftPayload);
    room.players.RIGHT?.emit('round_result', rightPayload);

    if (!winnerSide) {
      const skillCount = (leftSkill ? 1 : 0) + (rightSkill && !room.superClash ? 1 : 0);
      const vfxBudgetMs = skillCount * 1550;
      this.schedule(
        room,
        () => {
          room.round += 1;
          this.startRound(room);
        },
        vfxBudgetMs + RESOLVE_DURATION_MS + 120,
      );
    }

    void this.io;
  }

  public requestRematch(socket: TypedSocket): void {
    const membership = this.socketToRoom.get(socket.id);
    if (!membership) return;
    const room = this.rooms.get(membership.code);
    if (!room || room.phase !== 'GAME_OVER') return;

    room.rematchReady.add(membership.side);
    const readyCount = room.rematchReady.size;
    room.players.LEFT?.emit('rematch_status', { readyCount });
    room.players.RIGHT?.emit('rematch_status', { readyCount });

    if (readyCount === 2) {
      this.resetMatchState(room);
      this.startRound(room);
    }
  }
}

import { io, type Socket } from 'socket.io-client';
import type { CharacterId } from '../shared/characters';
import type {
  ClientToServerEvents,
  Hand,
  OnlineBulletTimePayload,
  OnlineRevealPayload,
  OnlineRoomSyncPayload,
  OnlineRoundResultPayload,
  OnlineRoundStartPayload,
  ServerToClientEvents,
  SkillArmMode,
} from '../shared/rules';

export interface OnlineCallbacks {
  onConnectError: (msg: string) => void;
  onRoomCreated: (payload: OnlineRoomSyncPayload) => void;
  onRoomJoined: (payload: OnlineRoomSyncPayload) => void;
  onRoomCharacters: (payload: OnlineRoomSyncPayload) => void;
  onLobbyCountdown: (
    code: string,
    secondsLeft: number,
    youCharacterId: CharacterId,
    opponentCharacterId: CharacterId,
  ) => void;
  onRoundStart: (payload: OnlineRoundStartPayload) => void;
  onYourLocked: (hand: Hand) => void;
  onOpponentLocked: (scryHintForYou: Hand | null) => void;
  onRoundReveal: (payload: OnlineRevealPayload) => void;
  onBulletTimeStart: (payload: OnlineBulletTimePayload) => void;
  onBulletTimeSwapped: (hand: Hand) => void;
  onRoundResult: (payload: OnlineRoundResultPayload) => void;
  onRematchStatus: (readyCount: number) => void;
  onOpponentDisconnected: (reason: string) => void;
}

export class OnlineClient {
  private socket: Socket<ServerToClientEvents, ClientToServerEvents> | null = null;
  private callbacks: OnlineCallbacks | null = null;
  private readonly serverUrl: string | undefined;

  constructor(serverUrl?: string) {
    if (serverUrl) {
      this.serverUrl = serverUrl;
    } else if (import.meta.env.PROD) {
      // Production: pass no URL to io() so Socket.io connects to the current origin automatically
      this.serverUrl = undefined;
    } else {
      const host =
        typeof window !== 'undefined' && window.location.hostname
          ? window.location.hostname
          : 'localhost';
      this.serverUrl = `http://${host}:3001`;
    }
  }

  public setCallbacks(callbacks: OnlineCallbacks): void {
    this.callbacks = callbacks;
  }

  public ensureConnected(): Socket<ServerToClientEvents, ClientToServerEvents> {
    if (this.socket) {
      if (!this.socket.connected) {
        this.socket.connect();
      }
      return this.socket;
    }

    const socketOpts = {
      transports: ['websocket', 'polling'],
      autoConnect: true,
    };
    const socket: Socket<ServerToClientEvents, ClientToServerEvents> = this.serverUrl
      ? io(this.serverUrl, socketOpts)
      : io();

    socket.on('connect_error', () => {
      const target =
        this.serverUrl ?? (typeof window !== 'undefined' ? window.location.origin : 'server');
      this.callbacks?.onConnectError(
        `Không thể kết nối server PvP (${target}). Hãy chắc chắn server đang hoạt động.`,
      );
    });

    socket.on('room_created', (payload) => this.callbacks?.onRoomCreated(payload));
    socket.on('room_joined', (payload) => this.callbacks?.onRoomJoined(payload));
    socket.on('room_characters', (payload) => this.callbacks?.onRoomCharacters(payload));
    socket.on('lobby_countdown', ({ code, secondsLeft, youCharacterId, opponentCharacterId }) =>
      this.callbacks?.onLobbyCountdown(code, secondsLeft, youCharacterId, opponentCharacterId),
    );
    socket.on('round_start', (payload) => this.callbacks?.onRoundStart(payload));
    socket.on('your_locked', ({ hand }) => this.callbacks?.onYourLocked(hand));
    socket.on('opponent_locked', ({ scryHintForYou }) =>
      this.callbacks?.onOpponentLocked(scryHintForYou),
    );
    socket.on('round_reveal', (payload) => this.callbacks?.onRoundReveal(payload));
    socket.on('bullet_time_start', (payload) => this.callbacks?.onBulletTimeStart(payload));
    socket.on('bullet_time_swapped', ({ hand }) => this.callbacks?.onBulletTimeSwapped(hand));
    socket.on('round_result', (payload) => this.callbacks?.onRoundResult(payload));
    socket.on('rematch_status', ({ readyCount }) => this.callbacks?.onRematchStatus(readyCount));
    socket.on('opponent_disconnected', ({ reason }) =>
      this.callbacks?.onOpponentDisconnected(reason),
    );

    this.socket = socket;
    return socket;
  }

  public async createRoom(
    characterId?: CharacterId,
  ): Promise<{ ok: boolean; code?: string; error?: string }> {
    const socket = this.ensureConnected();
    return new Promise((resolve) => {
      socket.emit('create_room', { characterId }, (res) => resolve(res));
    });
  }

  public async joinRoom(
    code: string,
    characterId?: CharacterId,
  ): Promise<{ ok: boolean; code?: string; error?: string }> {
    const socket = this.ensureConnected();
    return new Promise((resolve) => {
      socket.emit('join_room', { code, characterId }, (res) => resolve(res));
    });
  }

  public selectCharacter(characterId: CharacterId): void {
    this.socket?.emit('select_character', { characterId });
  }

  public leaveRoom(): void {
    if (this.socket?.connected) {
      this.socket.emit('leave_room');
    }
  }

  public disconnect(): void {
    this.leaveRoom();
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }
  }

  public submitChoice(hand: Hand, armMode: SkillArmMode): void {
    this.socket?.emit('submit_choice', { hand, armMode });
  }

  public sendBulletTimeSwap(hand: Hand): void {
    this.socket?.emit('bullet_time_swap', { hand });
  }

  public requestRematch(): void {
    this.socket?.emit('request_rematch');
  }
}

import { BOSS_PROFILES } from '../ai/bosses';
import type { SoundEngine } from '../audio/soundEngine';
import {
  renderCharacterFighter,
  renderCharacterPortraitSvg,
} from '../components/CharacterFighter';
import {
  HANDS,
  HAND_LABELS,
  SKILLS,
  getCounterHand,
  getMinAffordableUnlockedSkillCost,
  getSkillForHand,
} from '../engine/constants';
import type { GameEngine } from '../engine/gameEngine';
import type { BossId, GameMode, Hand, MatchSnapshot, SideId } from '../engine/types';
import { CHARACTERS, CHARACTER_LIST, type CharacterId } from '../shared/characters';
import {
  renderHandSvg,
  renderLockChainSvg,
} from './fightersSvg';
import { updateTimerHud } from './hudRenderer';
import {
  MENU_MODES,
  type ServerStatus,
  getMenuModeMeta,
  renderArcadeMainMenu,
  renderArcadeOnlineLobby,
  renderShowcasePanel,
} from './menuView';
import type { ScreenEffects } from './screenEffects';

export class GameView {
  private root: HTMLElement;
  private engine: GameEngine;
  private sound: SoundEngine;
  private effects: ScreenEffects;

  private prevPlayerHp = 100;
  private prevBossHp = 100;
  private lastTickSecond = -1;
  private lastHeartbeatBucket = -1;
  private joinCodeDraft = '';
  private copiedCode = false;
  private copyCodeTimer: number | null = null;

  private focusedMenuMode: GameMode = 'PVE';
  private showHowToModal = false;
  private serverStatus: ServerStatus = 'CONNECTING';
  private isWipingTransition = false;

  constructor(
    root: HTMLElement,
    engine: GameEngine,
    sound: SoundEngine,
    effects: ScreenEffects,
  ) {
    this.root = root;
    this.engine = engine;
    this.sound = sound;
    this.effects = effects;

    this.bindGlobalInputs();
    this.subscribeToEngine();
    this.startServerHealthPolling();
    this.render(this.engine.getSnapshot());
  }

  private startServerHealthPolling(): void {
    const check = async () => {
      const state = this.engine.getSnapshot().state;
      if (state !== 'IDLE' && state !== 'LOBBY') return;

      const healthUrl = import.meta.env.PROD
        ? '/health'
        : `http://${window.location.hostname || 'localhost'}:3001/health`;
      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 1600);
      let nextStatus: ServerStatus = 'CONNECTING';
      try {
        const res = await fetch(healthUrl, {
          method: 'GET',
          signal: controller.signal,
        });
        if (res.ok) nextStatus = 'ONLINE';
      } catch {
        nextStatus = 'CONNECTING';
      } finally {
        clearTimeout(timeoutId);
      }

      if (nextStatus !== this.serverStatus) {
        this.serverStatus = nextStatus;
        this.updateServerStatusBadgeDom();
      }
    };

    void check();
    window.setInterval(() => {
      void check();
    }, 4500);
  }

  private updateServerStatusBadgeDom(): void {
    const badge = this.root.querySelector<HTMLElement>('[data-server-badge]');
    if (!badge) return;
    const isOnline = this.serverStatus === 'ONLINE';
    badge.className = `inline-flex items-center gap-2 px-2.5 py-1 border text-[10px] md:text-[11px] font-black tracking-wider ${
      isOnline
        ? 'border-emerald-400/50 bg-emerald-950/55 text-emerald-300'
        : 'border-amber-400/50 bg-amber-950/55 text-amber-300'
    }`;
    badge.innerHTML = `
      <span class="w-2 h-2 rounded-full ${
        isOnline ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]' : 'bg-amber-400 animate-ping'
      }"></span>
      <span>${isOnline ? 'SERVER ONLINE' : 'ĐANG KẾT NỐI SERVER...'}</span>`;
  }

  private setFocusedMenuMode(mode: GameMode, withSound = true): void {
    if (this.focusedMenuMode === mode) return;
    this.focusedMenuMode = mode;
    if (withSound) {
      this.sound.playHoverTick();
    }

    const meta = getMenuModeMeta(mode);
    this.root.querySelectorAll<HTMLElement>('[data-hover-mode]').forEach((card) => {
      const m = card.dataset.hoverMode as GameMode;
      const itemMeta = getMenuModeMeta(m);
      const isFocused = m === mode;
      card.dataset.focused = isFocused ? 'true' : 'false';
      card.style.borderColor = isFocused ? itemMeta.accentColor : '';
      card.style.boxShadow = isFocused ? `0 0 28px ${itemMeta.accentGlow}` : '';
      card.style.background = isFocused ? 'rgba(15, 22, 44, 0.96)' : '';
      const bar = card.querySelector<HTMLElement>('.menu-neon-bar');
      if (bar) {
        bar.style.boxShadow = isFocused ? `0 0 16px ${itemMeta.accentColor}` : '';
      }
    });

    const vignette = this.root.querySelector<HTMLElement>('#menu-vignette');
    if (vignette) {
      vignette.style.background = `radial-gradient(circle at 72% 48%, ${meta.accentGlow} 0%, rgba(12, 16, 36, 0.65) 45%, #070913 85%), linear-gradient(125deg, ${meta.accentColor}16 0%, transparent 55%)`;
    }

    const grid = this.root.querySelector<HTMLElement>('#menu-cyber-grid');
    if (grid) {
      grid.style.backgroundImage = `linear-gradient(to bottom, ${meta.accentColor}44 1px, transparent 1px), linear-gradient(to right, ${meta.accentColor}38 1px, transparent 1px)`;
    }

    const showcaseRoot = this.root.querySelector<HTMLElement>('#menu-showcase-root');
    if (showcaseRoot) {
      showcaseRoot.innerHTML = renderShowcasePanel(mode);
    }
  }

  private launchModeWithWipe(mode: GameMode): void {
    if (this.isWipingTransition) return;
    this.isWipingTransition = true;
    this.focusedMenuMode = mode;
    this.showHowToModal = false;
    this.sound.playUiClick();

    const meta = getMenuModeMeta(mode);
    this.effects.triggerDiagonalWipe(meta.accentColor, () => {
      if (mode === 'PVP_ONLINE') {
        this.engine.setMode('PVP_ONLINE');
      } else {
        this.engine.enterCharacterSelect(mode);
      }
    });

    window.setTimeout(() => {
      this.isWipingTransition = false;
    }, 280);
  }

  private bindGlobalInputs(): void {
    window.addEventListener('keydown', (e) => {
      this.sound.unlock();
      if (e.repeat) return;

      const snap = this.engine.getSnapshot();
      const activeTag = document.activeElement?.tagName;
      if (activeTag === 'INPUT' || activeTag === 'TEXTAREA') {
        if (e.key === 'Enter' && snap.state === 'LOBBY' && snap.online.phase === 'MENU') {
          this.sound.playUiClick();
          void this.engine.joinOnlineRoom(this.joinCodeDraft);
        } else if (e.key === 'Escape' && snap.state === 'LOBBY') {
          (document.activeElement as HTMLElement).blur();
          this.sound.playUiClick();
          this.engine.returnToBossSelect();
        }
        return;
      }

      const key = e.key.toLowerCase();

      if (key === 'm') {
        this.sound.toggleMute();
        this.render(snap);
        return;
      }

      if (snap.state === 'IDLE') {
        if (this.showHowToModal) {
          if (key === 'escape') {
            e.preventDefault();
            this.showHowToModal = false;
            this.sound.playUiClick();
            this.render(snap);
          }
          return;
        }

        if (key === 'arrowup' || key === 'w') {
          e.preventDefault();
          const idx = MENU_MODES.findIndex((m) => m.id === this.focusedMenuMode);
          const next = MENU_MODES[(idx - 1 + MENU_MODES.length) % MENU_MODES.length];
          this.setFocusedMenuMode(next.id, true);
        } else if (key === 'arrowdown' || key === 's') {
          e.preventDefault();
          const idx = MENU_MODES.findIndex((m) => m.id === this.focusedMenuMode);
          const next = MENU_MODES[(idx + 1) % MENU_MODES.length];
          this.setFocusedMenuMode(next.id, true);
        } else if (key === 'enter' || key === ' ') {
          e.preventDefault();
          this.launchModeWithWipe(this.focusedMenuMode);
        } else if (key === 'escape') {
          e.preventDefault();
          this.setFocusedMenuMode('PVE', true);
        }
        return;
      }

      if (snap.state === 'LOBBY') {
        if (key === 'escape') {
          e.preventDefault();
          this.sound.playUiClick();
          this.engine.returnToBossSelect();
        }
        return;
      }

      if (snap.state === 'CHARACTER_SELECT') {
        if (key === 'escape') {
          e.preventDefault();
          this.sound.playUiClick();
          this.engine.returnToBossSelect();
          return;
        }
        if (snap.mode === 'PVP_LOCAL') {
          if (key === 'a') {
            this.sound.playUiClick();
            this.engine.cycleCharacter('LEFT', -1);
          } else if (key === 'd') {
            this.sound.playUiClick();
            this.engine.cycleCharacter('LEFT', 1);
          } else if (key === ' ') {
            e.preventDefault();
            this.sound.playArmSkill(true);
            this.engine.confirmCharacter('LEFT');
          } else if (key === 'j') {
            this.sound.playUiClick();
            this.engine.cycleCharacter('RIGHT', -1);
          } else if (key === 'l') {
            this.sound.playUiClick();
            this.engine.cycleCharacter('RIGHT', 1);
          } else if (key === 'enter') {
            e.preventDefault();
            this.sound.playArmSkill(true);
            this.engine.confirmCharacter('RIGHT');
          }
        } else {
          // PvE Character Select
          if (key === 'a' || key === 'arrowleft') {
            this.sound.playUiClick();
            this.engine.cycleCharacter('LEFT', -1);
          } else if (key === 'd' || key === 'arrowright') {
            this.sound.playUiClick();
            this.engine.cycleCharacter('LEFT', 1);
          } else if (key === ' ' || key === 'enter') {
            e.preventDefault();
            this.sound.playArmSkill(true);
            this.engine.confirmCharacter('LEFT');
          }
        }
        return;
      }

      if (snap.state !== 'COUNTDOWN' && snap.state !== 'BULLET_TIME') return;

      if (snap.mode === 'PVP_LOCAL') {
        if (key === 'a') {
          this.sound.playUiClick();
          this.engine.pickLocalHand('LEFT', 'ROCK');
        } else if (key === 's') {
          this.sound.playUiClick();
          this.engine.pickLocalHand('LEFT', 'SCISSORS');
        } else if (key === 'd') {
          this.sound.playUiClick();
          this.engine.pickLocalHand('LEFT', 'PAPER');
        } else if ((key === 'w' || key === ' ') && snap.state === 'COUNTDOWN') {
          e.preventDefault();
          const changed = this.engine.cycleLocalArm('LEFT');
          if (changed) this.sound.playArmSkill(this.engine.getSnapshot().p1ArmMode !== 'NONE');
        }

        if (key === 'j') {
          this.sound.playUiClick();
          this.engine.pickLocalHand('RIGHT', 'ROCK');
        } else if (key === 'k') {
          this.sound.playUiClick();
          this.engine.pickLocalHand('RIGHT', 'SCISSORS');
        } else if (key === 'l') {
          this.sound.playUiClick();
          this.engine.pickLocalHand('RIGHT', 'PAPER');
        } else if ((key === 'i' || key === 'enter') && snap.state === 'COUNTDOWN') {
          e.preventDefault();
          const changed = this.engine.cycleLocalArm('RIGHT');
          if (changed) this.sound.playArmSkill(this.engine.getSnapshot().p2ArmMode !== 'NONE');
        }
        return;
      }

      // PvE & PvP Online controls
      if (key === 'a') {
        this.sound.playUiClick();
        this.engine.pickHand('ROCK');
      } else if (key === 's') {
        this.sound.playUiClick();
        this.engine.pickHand('SCISSORS');
      } else if (key === 'd') {
        this.sound.playUiClick();
        this.engine.pickHand('PAPER');
      } else if ((key === ' ' || key === 'w') && snap.state === 'COUNTDOWN') {
        e.preventDefault();
        const changed = this.engine.toggleArmHandSkill();
        if (changed) this.sound.playArmSkill(this.engine.getSnapshot().armedHandSkill);
      } else if (key === 'e' && snap.state === 'COUNTDOWN') {
        const changed = this.engine.toggleArmUltimate();
        if (changed) this.sound.playArmSkill(this.engine.getSnapshot().armedUltimate);
      }
    });

    this.root.addEventListener('mouseover', (e) => {
      if (this.engine.getSnapshot().state !== 'IDLE' || this.showHowToModal) return;
      const card = (e.target as HTMLElement).closest<HTMLElement>('[data-hover-mode]');
      if (!card) return;
      const mode = card.dataset.hoverMode as GameMode;
      if (mode) {
        this.setFocusedMenuMode(mode, true);
      }
    });

    this.root.addEventListener('mousemove', (e) => {
      if (this.engine.getSnapshot().state !== 'IDLE' || this.showHowToModal) return;
      const showcase = this.root.querySelector<HTMLElement>('#menu-showcase-card');
      if (!showcase) return;
      const nx = (e.clientX / window.innerWidth - 0.5) * 2;
      const ny = (e.clientY / window.innerHeight - 0.5) * 2;
      showcase.style.transform = `perspective(900px) rotateY(${(nx * 8.5).toFixed(2)}deg) rotateX(${(-ny * 6.5).toFixed(2)}deg) translate3d(${(nx * 8).toFixed(1)}px, ${(ny * 6).toFixed(1)}px, 0)`;
    });

    this.root.addEventListener('input', (e) => {
      const target = e.target as HTMLInputElement;
      if (target && target.dataset.role === 'room-code-input') {
        target.value = target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
        this.joinCodeDraft = target.value;
      }
    });

    this.root.addEventListener('click', (e) => {
      this.sound.unlock();

      // Close How-To modal when clicking backdrop
      if (this.showHowToModal && (e.target as HTMLElement).id === 'howto-modal') {
        this.showHowToModal = false;
        this.sound.playUiClick();
        this.render(this.engine.getSnapshot());
        return;
      }

      const target = (e.target as HTMLElement).closest<HTMLElement>('[data-action]');
      if (!target) return;

      const action = target.dataset.action;
      if (!action) return;

      switch (action) {
        case 'launch-mode': {
          const mode = target.dataset.mode as GameMode;
          if (mode) {
            this.launchModeWithWipe(mode);
          }
          break;
        }
        case 'select-mode': {
          const mode = target.dataset.mode as GameMode;
          if (mode) {
            this.sound.playUiClick();
            this.engine.setMode(mode);
          }
          break;
        }
        case 'open-howto': {
          this.showHowToModal = true;
          this.sound.playUiClick();
          this.render(this.engine.getSnapshot());
          break;
        }
        case 'close-howto': {
          this.showHowToModal = false;
          this.sound.playUiClick();
          this.render(this.engine.getSnapshot());
          break;
        }
        case 'select-boss': {
          const bossId = target.dataset.boss as BossId;
          if (bossId) {
            this.sound.playUiClick();
            this.engine.selectBoss(bossId);
          }
          break;
        }
        case 'enter-char-select': {
          this.sound.playUiClick();
          this.engine.enterCharacterSelect();
          break;
        }
        case 'pick-char': {
          const side = (target.dataset.side as SideId) || 'LEFT';
          const charId = target.dataset.char as CharacterId;
          if (charId) {
            this.sound.playUiClick();
            this.engine.selectCharacter(side, charId);
          }
          break;
        }
        case 'confirm-char': {
          const side = (target.dataset.side as SideId) || 'LEFT';
          this.sound.playArmSkill(true);
          this.engine.confirmCharacter(side);
          break;
        }
        case 'start-match': {
          this.sound.playUiClick();
          const snap = this.engine.getSnapshot();
          if (snap.mode === 'PVP_LOCAL') {
            this.engine.startLocalMatch();
          } else {
            this.engine.startMatch();
          }
          break;
        }
        case 'create-room': {
          this.sound.playUiClick();
          void this.engine.createOnlineRoom();
          break;
        }
        case 'join-room': {
          this.sound.playUiClick();
          void this.engine.joinOnlineRoom(this.joinCodeDraft);
          break;
        }
        case 'copy-room-code': {
          const code = this.engine.getSnapshot().online.roomCode;
          if (code) {
            if (navigator.clipboard?.writeText) {
              void navigator.clipboard.writeText(code).catch(() => {});
            }
            this.copiedCode = true;
            this.sound.playUiClick();
            this.render(this.engine.getSnapshot());
            if (this.copyCodeTimer !== null) {
              clearTimeout(this.copyCodeTimer);
            }
            this.copyCodeTimer = window.setTimeout(() => {
              this.copiedCode = false;
              this.copyCodeTimer = null;
              if (this.engine.getSnapshot().state === 'LOBBY') {
                this.render(this.engine.getSnapshot());
              }
            }, 1500);
          }
          break;
        }
        case 'request-rematch': {
          this.sound.playUiClick();
          this.engine.requestOnlineRematch();
          break;
        }
        case 'pick-hand': {
          const hand = target.dataset.hand as Hand;
          if (hand) {
            this.sound.playUiClick();
            this.engine.pickHand(hand);
          }
          break;
        }
        case 'arm-skill': {
          const ok = this.engine.toggleArmHandSkill();
          if (ok) this.sound.playArmSkill(this.engine.getSnapshot().armedHandSkill);
          break;
        }
        case 'arm-ultimate': {
          const ok = this.engine.toggleArmUltimate();
          if (ok) this.sound.playArmSkill(this.engine.getSnapshot().armedUltimate);
          break;
        }
        case 'toggle-mute': {
          this.sound.toggleMute();
          this.render(this.engine.getSnapshot());
          break;
        }
        case 'back-menu': {
          this.sound.playUiClick();
          this.engine.returnToBossSelect();
          break;
        }
      }
    });
  }

  private subscribeToEngine(): void {
    this.engine.subscribe((event) => {
      const snap = event.snapshot;

      switch (event.type) {
        case 'TIMER_TICK': {
          updateTimerHud(this.root, snap);
          this.handleTimerAudio(snap);
          break;
        }
        case 'STATE_CHANGED': {
          if (snap.state === 'COUNTDOWN') {
            this.lastTickSecond = Math.ceil(snap.countdownRemainingMs / 1000);
            this.lastHeartbeatBucket = -1;
          }
          this.render(snap);
          break;
        }
        case 'ROUND_LOCKED': {
          this.sound.playUiClick();
          this.render(snap);
          break;
        }
        case 'BULLET_TIME_START': {
          this.render(snap);
          if (snap.online.opponentFrozenBulletTime) {
            this.effects.triggerMangaBanner('THỜI GIAN ĐÓNG BĂNG!', 'danger');
          } else {
            const actorChar =
              snap.bulletTimeActor === 'RIGHT' ? snap.bossCharacterId : snap.playerCharacterId;
            void this.effects.triggerSkillCutIn(
              actorChar,
              SKILLS.TESSERACT_REVERSAL.name,
              snap.bulletTimeActor === 'RIGHT' ? 'RIGHT' : 'LEFT',
            );
          }
          break;
        }
        case 'BULLET_TIME_SWAP': {
          this.sound.playArmSkill(true);
          this.render(snap);
          this.effects.triggerMangaBanner('COUNTER REVERSAL!', 'counter');
          break;
        }
        case 'SKILL_VFX_START': {
          // Renders arena stage and binds #manga-banner-layer BEFORE SkillDirector fires Cut-In + 3D VFX
          this.render(snap);
          break;
        }
        case 'ROUND_RESOLVED': {
          const b = event.breakdown;
          const hasSkill = Boolean(b.playerSkill || b.bossSkill);
          if (b.outcome === 'CLASH') {
            this.sound.playClash(b.nextClashStreak);
          } else {
            const heavy = b.damageToBoss >= 25 || b.damageToPlayer >= 25;
            if (b.playerBlocked || b.bossBlocked) {
              this.sound.playBlock();
            } else if (!hasSkill) {
              this.sound.playHit(heavy);
            }
          }

          if (b.nextLockedForPlayer || b.nextLockedForBoss) {
            this.sound.playLock();
          }

          this.render(snap);

          const clashText = Number.isInteger(b.nextClashMultiplier)
            ? `CLASH x${b.nextClashMultiplier.toFixed(0)}!`
            : `CLASH x${b.nextClashMultiplier.toFixed(1)}!`;

          if (b.outcome === 'CLASH') {
            this.effects.triggerClashSparks(b.nextClashMultiplier);
            this.effects.triggerMangaBanner(b.superClash ? `SIÊU ${clashText}` : clashText, 'clash');
            if (!hasSkill) {
              window.setTimeout(() => {
                this.effects.triggerImpactFeel(12 + b.nextClashStreak * 2);
              }, 115);
            }
          } else if (b.outcome === 'PLAYER_WIN') {
            const heavy = b.damageToBoss >= 25;
            this.effects.triggerMangaBanner(
              heavy ? 'OVERDRIVE!' : 'COUNTER!',
              heavy ? 'overdrive' : 'counter',
            );
            if (!hasSkill) {
              window.setTimeout(() => {
                this.effects.triggerImpactFeel(heavy ? 18 : 11);
              }, 115);
            }
          } else {
            if (b.playerBlocked) {
              this.effects.triggerMangaBanner('GUARD!', 'counter');
            } else {
              this.effects.triggerMangaBanner(
                snap.mode === 'PVE' ? 'GUARD BREAK!' : 'P2 COUNTER!',
                'danger',
              );
            }
            if (!hasSkill) {
              const heavy = b.damageToPlayer >= 25;
              window.setTimeout(() => {
                this.effects.triggerImpactFeel(heavy ? 18 : 11);
              }, 115);
            }
          }

          window.setTimeout(() => {
            this.prevPlayerHp = snap.player.hp;
            this.prevBossHp = snap.boss.hp;
            this.root.querySelectorAll<HTMLElement>('[data-ghost-player]').forEach((el) => {
              el.style.width = `${snap.player.hp}%`;
            });
            this.root.querySelectorAll<HTMLElement>('[data-ghost-boss]').forEach((el) => {
              el.style.width = `${snap.boss.hp}%`;
            });
          }, 280);
          break;
        }
        case 'GAME_OVER': {
          this.sound.playMatchEnd(snap.stats.winner === 'PLAYER');
          this.render(snap);
          break;
        }
      }
    });
  }

  private handleTimerAudio(snap: MatchSnapshot): void {
    if (snap.state === 'COUNTDOWN') {
      const sec = Math.ceil(snap.countdownRemainingMs / 1000);
      if (sec !== this.lastTickSecond && sec > 0) {
        this.lastTickSecond = sec;
        this.sound.playTick(sec <= 2);
      }
      if (snap.countdownRemainingMs <= 1600 || snap.player.hp <= 30) {
        const bucket = Math.floor(snap.countdownRemainingMs / 550);
        if (bucket !== this.lastHeartbeatBucket) {
          this.lastHeartbeatBucket = bucket;
          this.sound.playHeartbeat(snap.player.hp <= 30 ? 1.15 : 0.75);
        }
      }
    } else if (snap.state === 'BULLET_TIME') {
      const bucket = Math.floor(snap.bulletTimeRemainingMs / 420);
      if (bucket !== this.lastHeartbeatBucket) {
        this.lastHeartbeatBucket = bucket;
        this.sound.playHeartbeat(1.2);
      }
    }
  }

  private render(snap: MatchSnapshot): void {
    if (snap.state === 'IDLE') {
      this.prevPlayerHp = 100;
      this.prevBossHp = 100;
      this.root.innerHTML = this.renderTitleScreen(snap);
      return;
    }

    if (snap.state === 'CHARACTER_SELECT') {
      this.prevPlayerHp = 100;
      this.prevBossHp = 100;
      this.root.innerHTML = this.renderCharacterSelectScreen(snap);
      return;
    }

    if (snap.state === 'LOBBY') {
      this.prevPlayerHp = 100;
      this.prevBossHp = 100;
      this.root.innerHTML = this.renderOnlineLobby(snap);
      return;
    }

    this.root.innerHTML = this.renderArenaScreen(snap);

    const stageEl = this.root.querySelector<HTMLElement>('#arena-stage');
    const crackEl = this.root.querySelector<HTMLElement>('#screen-crack-layer');
    const clashEl = this.root.querySelector<HTMLElement>('#clash-sparks-layer');
    const mangaEl = this.root.querySelector<HTMLElement>('#manga-banner-layer');
    if (stageEl && crackEl && clashEl && mangaEl) {
      this.effects.bindElements(stageEl, crackEl, clashEl, mangaEl);
    }

    updateTimerHud(this.root, snap);
  }

  private renderTitleScreen(_snap: MatchSnapshot): string {
    return renderArcadeMainMenu({
      focusedMode: this.focusedMenuMode,
      isMuted: this.sound.isMuted(),
      serverStatus: this.serverStatus,
      showHowTo: this.showHowToModal,
    });
  }

  private renderCharacterSelectScreen(snap: MatchSnapshot): string {
    const isLocal = snap.mode === 'PVP_LOCAL';
    const leftChar = CHARACTERS[snap.playerCharacterId];
    const rightChar = CHARACTERS[snap.bossCharacterId];
    const bossProfile = BOSS_PROFILES[snap.bossId];

    const renderRosterGrid = (side: SideId, selectedId: CharacterId, locked: boolean) =>
      CHARACTER_LIST.map((c) => {
        const selected = c.id === selectedId;
        return `
          <button
            data-action="pick-char"
            data-side="${side}"
            data-char="${c.id}"
            ${locked ? 'disabled' : ''}
            class="p-2.5 border-2 text-left transition-all ${
              selected
                ? 'bg-slate-900 scale-[1.02]'
                : 'border-slate-700/80 bg-slate-950/80 hover:border-slate-400'
            } ${locked ? 'opacity-70 cursor-default' : 'cursor-pointer'}"
            style="${
              selected
                ? `border-color:${c.primaryColor}; box-shadow: 0 0 18px ${c.primaryColor}55;`
                : ''
            }"
          >
            <div class="flex items-center gap-2.5">
              <div class="w-12 h-12 shrink-0 bg-black/60 border border-white/15 p-1">
                ${renderCharacterPortraitSvg(c.id, 'w-full h-full')}
              </div>
              <div class="min-w-0">
                <div class="font-display text-lg text-white leading-tight">${c.name}</div>
                <div class="text-[10px] font-bold uppercase tracking-wider truncate" style="color:${c.primaryColor}">${c.title}</div>
              </div>
            </div>
          </button>`;
      }).join('');

    return `
      <div class="relative w-screen h-screen bg-arcade-grid flex flex-col justify-between p-4 md:p-6 overflow-y-auto">
        <div class="absolute inset-0 bg-speedlines pointer-events-none"></div>

        <header class="relative z-10 flex items-center justify-between max-w-6xl w-full mx-auto">
          <button data-action="back-menu" class="px-3 py-1.5 text-xs font-bold bg-black/60 border border-white/25 hover:bg-white/10 cursor-pointer">
            ← MENU CHÍNH
          </button>
          <div class="font-display text-2xl md:text-3xl tracking-wider text-white">
            CHỌN NHÂN VẬT <span class="text-amber-400">(${isLocal ? 'PvP 2 NGƯỜI' : 'PvE ĐẤU BOSS'})</span>
          </div>
          <div class="text-xs font-bold text-slate-300">
            ${isLocal ? 'P1: A/D + SPACE • P2: J/L + ENTER' : 'A/D chọn • SPACE/ENTER vào trận'}
          </div>
        </header>

        <main class="relative z-10 max-w-6xl w-full mx-auto my-auto grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] gap-4 items-center py-3">
          <!-- LEFT: PLAYER 1 -->
          <div class="p-4 bg-slate-950/90 border-2 space-y-3" style="border-color:${leftChar.primaryColor}">
            <div class="flex items-center justify-between">
              <div>
                <div class="text-[11px] font-black tracking-widest uppercase text-cyan-300">
                  ${isLocal ? 'PLAYER 1 (A / D + SPACE)' : 'CHIẾN BINH CỦA BẠN'}
                </div>
                <div class="font-display text-3xl text-white">${leftChar.name} <span class="text-sm font-normal" style="color:${leftChar.primaryColor}">• ${leftChar.title}</span></div>
              </div>
              ${
                snap.p1CharConfirmed
                  ? '<span class="px-2.5 py-1 bg-emerald-500 text-black text-xs font-black">ĐÃ SẴN SÀNG ✓</span>'
                  : ''
              }
            </div>

            <div class="flex items-center gap-4 bg-black/50 border border-white/10 p-3">
              <div class="w-32 h-36 shrink-0">
                ${renderCharacterFighter({
                  characterId: leftChar.id,
                  side: 'LEFT',
                  pose: snap.p1CharConfirmed ? 'block' : 'idle',
                  isLockedChoice: snap.p1CharConfirmed,
                  overdrive: snap.p1CharConfirmed ? 60 : 0,
                })}
              </div>
              <div class="text-xs text-slate-300 space-y-1.5">
                <div class="inline-block px-2 py-0.5 text-[10px] font-black bg-white/10" style="color:${leftChar.primaryColor}">
                  ${leftChar.archetype}
                </div>
                <p class="leading-relaxed">${leftChar.tagline}</p>
                <div class="text-[11px] text-slate-400">Màu VFX 3D: <span class="font-bold" style="color:${leftChar.primaryColor}">${leftChar.primaryColor}</span></div>
              </div>
            </div>

            <div class="grid grid-cols-2 gap-2">
              ${renderRosterGrid('LEFT', snap.playerCharacterId, snap.p1CharConfirmed)}
            </div>

            <button
              data-action="confirm-char"
              data-side="LEFT"
              ${snap.p1CharConfirmed ? 'disabled' : ''}
              class="skew-hud w-full py-2.5 border-2 border-black font-display text-xl transition-all ${
                snap.p1CharConfirmed
                  ? 'bg-emerald-600 text-white cursor-default'
                  : 'bg-amber-400 text-black hover:bg-amber-300 cursor-pointer'
              }"
            >
              <span class="unskew-hud block">
                ${isLocal ? (snap.p1CharConfirmed ? 'P1 SẴN SÀNG ✓' : 'XÁC NHẬN P1 [SPACE]') : 'VÀO TRẬN NGAY [SPACE / ENTER]'}
              </span>
            </button>
          </div>

          <!-- VS BADGE -->
          <div class="flex flex-col items-center justify-center px-1">
            <div class="font-display text-5xl text-amber-400 drop-shadow-[4px_4px_0_#ff1e42]">VS</div>
          </div>

          <!-- RIGHT: PLAYER 2 OR BOSS -->
          <div class="p-4 bg-slate-950/90 border-2 space-y-3" style="border-color:${rightChar.primaryColor}">
            <div class="flex items-center justify-between">
              <div>
                <div class="text-[11px] font-black tracking-widest uppercase text-purple-300">
                  ${isLocal ? 'PLAYER 2 (J / L + ENTER)' : `BOSS AI: ${bossProfile.name}`}
                </div>
                <div class="font-display text-3xl text-white">
                  ${rightChar.name} <span class="text-sm font-normal" style="color:${rightChar.primaryColor}">• ${rightChar.title}</span>
                </div>
              </div>
              ${
                isLocal && snap.p2CharConfirmed
                  ? '<span class="px-2.5 py-1 bg-emerald-500 text-black text-xs font-black">ĐÃ SẴN SÀNG ✓</span>'
                  : !isLocal
                    ? '<span class="px-2 py-0.5 bg-rose-600/30 border border-rose-500 text-rose-200 text-[10px] font-black">AUTO-PICK</span>'
                    : ''
              }
            </div>

            <div class="flex items-center gap-4 bg-black/50 border border-white/10 p-3">
              <div class="w-32 h-36 shrink-0">
                ${renderCharacterFighter({
                  characterId: rightChar.id,
                  side: 'RIGHT',
                  pose: snap.p2CharConfirmed ? 'block' : 'idle',
                  isLockedChoice: snap.p2CharConfirmed,
                  overdrive: snap.p2CharConfirmed ? 60 : 0,
                })}
              </div>
              <div class="text-xs text-slate-300 space-y-1.5">
                <div class="inline-block px-2 py-0.5 text-[10px] font-black bg-white/10" style="color:${rightChar.primaryColor}">
                  ${isLocal ? rightChar.archetype : bossProfile.archetype}
                </div>
                <p class="leading-relaxed">${isLocal ? rightChar.tagline : bossProfile.passiveSummary}</p>
                <div class="text-[11px] text-slate-400">Màu VFX 3D: <span class="font-bold" style="color:${rightChar.primaryColor}">${rightChar.primaryColor}</span></div>
              </div>
            </div>

            ${
              isLocal
                ? `
                  <div class="grid grid-cols-2 gap-2">
                    ${renderRosterGrid('RIGHT', snap.bossCharacterId, snap.p2CharConfirmed)}
                  </div>
                  <button
                    data-action="confirm-char"
                    data-side="RIGHT"
                    ${snap.p2CharConfirmed ? 'disabled' : ''}
                    class="skew-hud w-full py-2.5 border-2 border-black font-display text-xl transition-all ${
                      snap.p2CharConfirmed
                        ? 'bg-emerald-600 text-white cursor-default'
                        : 'bg-purple-500 text-white hover:bg-purple-400 cursor-pointer'
                    }"
                  >
                    <span class="unskew-hud block">
                      ${snap.p2CharConfirmed ? 'P2 SẴN SÀNG ✓' : 'XÁC NHẬN P2 [ENTER]'}
                    </span>
                  </button>`
                : `
                  <div class="grid grid-cols-2 gap-2">
                    ${(Object.keys(BOSS_PROFILES) as BossId[])
                      .map((id) => {
                        const b = BOSS_PROFILES[id];
                        const act = snap.bossId === id;
                        return `
                          <button
                            data-action="select-boss"
                            data-boss="${id}"
                            class="p-2.5 border-2 text-left cursor-pointer ${
                              act ? 'border-amber-400 bg-slate-900' : 'border-slate-700 bg-slate-950/70'
                            }"
                          >
                            <div class="font-display text-base text-white">${b.name}</div>
                            <div class="text-[10px] text-slate-400">${b.vnTitle} • ${b.difficulty}</div>
                          </button>`;
                      })
                      .join('')}
                  </div>
                  <div class="p-2.5 bg-black/55 border border-white/10 text-[11px] text-slate-300 text-center">
                    Boss tự động chọn chiến binh đối nghịch khác bạn!
                  </div>`
            }
          </div>
        </main>

        <footer class="relative z-10 text-center text-[11px] text-slate-500">
          Mỗi nhân vật đồng bộ màu sắc riêng cho hiệu ứng 3D Three.js và Cut-In
        </footer>
      </div>`;
  }

  private renderOnlineLobby(snap: MatchSnapshot): string {
    return renderArcadeOnlineLobby({
      snap,
      isMuted: this.sound.isMuted(),
      serverStatus: this.serverStatus,
      joinCodeDraft: this.joinCodeDraft,
      copiedCode: this.copiedCode,
    });
  }

  private renderArenaScreen(snap: MatchSnapshot): string {
    const boss = BOSS_PROFILES[snap.bossId];
    const leftChar = CHARACTERS[snap.playerCharacterId];
    const rightChar = CHARACTERS[snap.bossCharacterId];
    const isLocal = snap.mode === 'PVP_LOCAL';
    const isOnline = snap.mode === 'PVP_ONLINE';
    const isBulletTime = snap.state === 'BULLET_TIME';
    const isCountdown = snap.state === 'COUNTDOWN';

    const leftName = isLocal
      ? `P1 • ${leftChar.name}`
      : isOnline
        ? `BẠN (${leftChar.name})`
        : leftChar.name;
    const rightName = isLocal
      ? `P2 • ${rightChar.name}`
      : isOnline
        ? `${rightChar.name} (#${snap.online.roomCode})`
        : `${rightChar.name} (${boss.name})`;

    const canPickOnlineOrPve =
      (isCountdown && !(isOnline && snap.p1LockedChoice)) ||
      (isBulletTime && !snap.online.opponentFrozenBulletTime);

    const leftLockedVisual =
      snap.mode === 'PVE'
        ? snap.state === 'LOCKED'
        : snap.p1LockedChoice || snap.state === 'LOCKED';
    const rightLockedVisual =
      snap.mode === 'PVE'
        ? snap.state === 'LOCKED'
        : snap.p2LockedChoice || snap.state === 'LOCKED';

    const minSkillCost = getMinAffordableUnlockedSkillCost(snap.player.lockedHand);
    const canArmHandSkill =
      isCountdown && !(isOnline && snap.p1LockedChoice) && snap.player.overdrive >= minSkillCost;
    const canArmUltimate =
      isCountdown &&
      !(isOnline && snap.p1LockedChoice) &&
      snap.player.overdrive >= SKILLS.TESSERACT_REVERSAL.cost;

    const actionCards = HANDS.map((hand) => {
      const label = HAND_LABELS[hand];
      const skill = SKILLS[getSkillForHand(hand)];
      const isLocked = snap.player.lockedHand === hand;
      const isBulletCounter =
        isBulletTime &&
        !snap.online.opponentFrozenBulletTime &&
        snap.bossHand !== null &&
        getCounterHand(snap.bossHand) === hand;
      const skillReady = snap.armedHandSkill && snap.player.overdrive >= skill.cost && !isLocked;

      return `
        <button
          data-action="pick-hand"
          data-hand="${hand}"
          ${isLocked || !canPickOnlineOrPve ? 'disabled' : ''}
          class="relative group flex-1 min-w-[115px] max-w-[230px] p-3 md:p-4 border-2 transition-all duration-150 text-left ${
            isLocked
              ? 'border-rose-700/80 bg-slate-950/90 opacity-60 cursor-not-allowed'
              : !canPickOnlineOrPve
                ? 'border-slate-700 bg-slate-900/70 opacity-75 cursor-default'
                : isBulletCounter
                  ? 'border-cyan-300 bg-cyan-950/75 shadow-[0_0_24px_rgba(0,240,255,0.65)] scale-[1.04] cursor-pointer'
                  : skillReady
                    ? 'border-amber-400 bg-amber-950/60 shadow-[0_0_22px_rgba(255,208,0,0.5)] hover:-translate-y-1 cursor-pointer'
                    : 'border-slate-500/80 bg-slate-900/90 hover:border-white hover:-translate-y-1 cursor-pointer'
          }"
        >
          <div class="flex items-center justify-between mb-1.5">
            <span class="px-2 py-0.5 text-xs font-black bg-black/75 border border-white/25 text-white">${label.key}</span>
            <span class="text-[11px] font-bold tracking-wider" style="color:${skill.accentColor}">
              ${skill.cost}% NỘ
            </span>
          </div>
          <div class="flex items-center gap-3">
            <div class="shrink-0">${renderHandSvg(hand, 'w-11 h-11 md:w-12 md:h-12')}</div>
            <div class="min-w-0">
              <div class="font-display text-xl md:text-2xl text-white leading-none">${label.vi}</div>
              <div class="text-[11px] text-slate-300 truncate mt-1">${skill.shortName}</div>
            </div>
          </div>
          ${
            skillReady
              ? `<div class="mt-2 text-[10px] font-black tracking-widest uppercase text-amber-300">⚡ SKILL ARMED</div>`
              : isBulletCounter
                ? `<div class="mt-2 text-[10px] font-black tracking-widest uppercase text-cyan-300">★ KHẮC CHẾ!</div>`
                : ''
          }
          ${
            isLocked
              ? `<div class="absolute inset-0 bg-black/65 flex flex-col items-center justify-center z-10 backdrop-blur-[1px]">
                  ${renderLockChainSvg()}
                  <span class="text-[10px] font-black tracking-widest text-rose-400 mt-1">BỊ KHÓA</span>
                </div>`
              : ''
          }
        </button>`;
    }).join('');

    const bottomDeck = isLocal
      ? this.renderLocalBottomDeck(snap)
      : `
        <div class="flex flex-wrap items-center justify-center gap-2.5 mb-2.5">
          <button
            data-action="arm-skill"
            ${canArmHandSkill ? '' : 'disabled'}
            class="skew-hud px-5 py-2 border-2 border-black font-bold text-xs md:text-sm transition-all ${
              snap.armedHandSkill
                ? 'bg-amber-400 text-black shadow-[0_0_20px_rgba(255,208,0,0.85)] scale-105 cursor-pointer'
                : canArmHandSkill
                  ? 'bg-slate-800 text-amber-300 hover:bg-slate-700 cursor-pointer'
                  : 'bg-slate-900/70 text-slate-600 cursor-not-allowed'
            }"
          >
            <span class="unskew-hud block">
              ${snap.armedHandSkill ? '⚡ ĐÃ NẠP SKILL (CHỌN TAY!) [SPACE/W]' : '⚡ NẠP SKILL TAY (40-50% NỘ) [SPACE/W]'}
            </span>
          </button>

          <button
            data-action="arm-ultimate"
            ${canArmUltimate ? '' : 'disabled'}
            class="skew-hud px-5 py-2 border-2 border-black font-bold text-xs md:text-sm transition-all ${
              snap.armedUltimate
                ? 'bg-purple-500 text-white shadow-[0_0_24px_rgba(168,85,247,0.95)] scale-105 cursor-pointer'
                : canArmUltimate
                  ? 'bg-gradient-to-r from-purple-700 to-cyan-600 text-white anim-overdrive-ready cursor-pointer'
                  : 'bg-slate-900/70 text-slate-600 cursor-not-allowed'
            }"
          >
            <span class="unskew-hud block">
              ⏳ NGHỊCH CHUYỂN CÀN KHÔN (100% NỘ) [E]
            </span>
          </button>
        </div>

        <div class="flex items-stretch justify-center gap-2.5 md:gap-4">
          ${actionCards}
        </div>`;

    const centerOverlay = this.renderCenterOverlay(snap);
    const gameOverModal = snap.state === 'GAME_OVER' ? this.renderGameOverModal(snap) : '';

    return `
      <div class="relative w-screen h-screen bg-arcade-grid overflow-hidden flex flex-col justify-between">
        <!-- 2D VFX Overlays -->
        <div id="screen-crack-layer" class="fixed inset-0 pointer-events-none z-30 opacity-0 transition-opacity duration-300"></div>
        <div id="clash-sparks-layer" class="fixed inset-0 pointer-events-none z-30 flex items-center justify-center opacity-0"></div>
        <div id="manga-banner-layer" class="fixed inset-0 pointer-events-none z-[35] flex items-center justify-center overflow-hidden"></div>
        ${
          isBulletTime
            ? '<div class="fixed inset-0 pointer-events-none z-20 bg-slate-950/65 anim-bullet-time"></div>'
            : ''
        }

        <div id="arena-stage" class="relative z-10 flex-1 flex flex-col justify-between p-3 md:p-5">
          <!-- TOP FIGHTING HUD -->
          <header class="w-full max-w-6xl mx-auto">
            <div class="grid grid-cols-[1fr_auto_1fr] items-start gap-2 md:gap-4">
              <!-- LEFT HUD -->
              <div>
                <div class="flex items-baseline justify-between mb-1">
                  <span class="font-display text-lg md:text-xl tracking-wide" style="color:${leftChar.primaryColor}">${leftName}</span>
                  <span class="font-display text-lg text-white">${snap.player.hp} <span class="text-xs text-slate-400">/ 100 HP</span></span>
                </div>
                <div class="skew-hud h-6 bg-slate-950 border-2 border-black shadow-[3px_3px_0_#000] overflow-hidden relative">
                  <div data-ghost-player class="absolute inset-y-0 left-0 bg-gradient-to-r from-amber-200 via-yellow-100 to-white transition-all duration-700 ease-out" style="width:${this.prevPlayerHp}%"></div>
                  <div class="absolute inset-y-0 left-0 bg-gradient-to-r from-cyan-500 to-emerald-400 transition-all duration-100" style="width:${snap.player.hp}%"></div>
                </div>
                <div class="mt-2 flex items-center gap-2">
                  <div class="skew-hud flex-1 h-3.5 bg-slate-950 border border-black relative overflow-hidden">
                    <div class="h-full bg-gradient-to-r from-amber-500 via-yellow-400 to-rose-500 transition-all duration-200 ${
                      snap.player.overdrive >= 100 ? 'anim-overdrive-ready' : ''
                    }" style="width:${snap.player.overdrive}%"></div>
                    <div class="absolute inset-y-0 left-[40%] w-0.5 bg-black/70"></div>
                    <div class="absolute inset-y-0 left-[50%] w-0.5 bg-white/60"></div>
                  </div>
                  <span class="font-display text-xs md:text-sm text-amber-300 w-16 text-right">${snap.player.overdrive}% NỘ</span>
                </div>
              </div>

              <!-- CENTER TIMER & CLASH MULTIPLIER -->
              <div class="flex flex-col items-center px-2 md:px-4">
                <div data-timer-sub class="text-[10px] font-black tracking-[0.22em] text-slate-300 uppercase">ROUND ${snap.round}</div>
                <div data-timer-text class="font-display text-4xl md:text-5xl text-amber-300 leading-none">4.0s</div>
                <div class="w-28 md:w-36 h-2 bg-slate-950 border border-black mt-1 overflow-hidden">
                  <div data-timer-bar class="h-full bg-amber-400" style="width:100%"></div>
                </div>
                ${
                  snap.clashMultiplier > 1
                    ? `<div class="mt-1.5 skew-hud bg-amber-400 text-black px-2.5 py-0.5 border border-black shadow-[2px_2px_0_#000]">
                        <span class="unskew-hud block font-display text-xs md:text-sm">CLASH x${snap.clashMultiplier.toFixed(1)}</span>
                      </div>`
                    : ''
                }
              </div>

              <!-- RIGHT HUD -->
              <div>
                <div class="flex items-baseline justify-between mb-1">
                  <span class="font-display text-lg text-white">${snap.boss.hp} <span class="text-xs text-slate-400">/ 100 HP</span></span>
                  <span class="font-display text-lg md:text-xl" style="color:${rightChar.primaryColor}">${rightName}</span>
                </div>
                <div class="skew-hud-right h-6 bg-slate-950 border-2 border-black shadow-[-3px_3px_0_#000] overflow-hidden relative">
                  <div data-ghost-boss class="absolute inset-y-0 right-0 bg-gradient-to-l from-amber-200 via-yellow-100 to-white transition-all duration-700 ease-out" style="width:${this.prevBossHp}%"></div>
                  <div class="absolute inset-y-0 right-0 bg-gradient-to-l from-rose-600 to-orange-400 transition-all duration-100" style="width:${snap.boss.hp}%"></div>
                </div>
                <div class="mt-2 flex items-center gap-2">
                  <span class="font-display text-xs md:text-sm text-rose-300 w-16">${snap.boss.overdrive}% NỘ</span>
                  <div class="skew-hud-right flex-1 h-3.5 bg-slate-950 border border-black relative overflow-hidden">
                    <div class="h-full ml-auto bg-gradient-to-l from-rose-500 via-fuchsia-500 to-amber-400 transition-all duration-200" style="width:${snap.boss.overdrive}%"></div>
                  </div>
                </div>
              </div>
            </div>

            <!-- STATUS ALERTS -->
            <div class="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div class="flex flex-wrap items-center gap-2">
                <button data-action="back-menu" class="px-2.5 py-1 bg-black/60 border border-white/20 hover:bg-white/10 text-slate-300 cursor-pointer">
                  ← MENU
                </button>
                <button data-action="toggle-mute" class="px-2.5 py-1 bg-black/60 border border-white/20 hover:bg-white/10 text-slate-300 cursor-pointer">
                  ${this.sound.isMuted() ? '🔇' : '🔊'}
                </button>
                ${
                  snap.scryForbiddenBossHand
                    ? `<div class="px-3 py-1 bg-amber-500/20 border border-amber-400 text-amber-200 font-bold animate-pulse">
                        👁️ LINH ẤN SOI BÀI: ${isLocal ? 'P2' : 'Đối thủ'} KHÔNG ra ${HAND_LABELS[snap.scryForbiddenBossHand].vi}!
                      </div>`
                    : ''
                }
                ${
                  snap.scryForbiddenLeftHand
                    ? `<div class="px-3 py-1 bg-purple-500/20 border border-purple-400 text-purple-200 font-bold animate-pulse">
                        👁️ P2 SOI BÀI: P1 KHÔNG ra ${HAND_LABELS[snap.scryForbiddenLeftHand].vi}!
                      </div>`
                    : ''
                }
                ${
                  snap.boss.lockedHand
                    ? `<div class="px-3 py-1 bg-cyan-500/20 border border-cyan-400 text-cyan-200 font-bold">
                        ⛓️ ${isLocal ? 'P2' : 'ĐỐI THỦ'} BỊ KHÓA: ${HAND_LABELS[snap.boss.lockedHand].vi}
                      </div>`
                    : ''
                }
              </div>

              ${
                snap.mode === 'PVE'
                  ? `<div class="ml-auto px-3 py-1.5 bg-black/75 border-l-4 text-slate-200 italic max-w-md" style="border-color:${boss.primaryColor}">
                      <span class="font-bold not-italic mr-1" style="color:${boss.primaryColor}">${boss.name}:</span>"${snap.bossTell}"
                    </div>`
                  : isOnline
                    ? `<div class="ml-auto px-3 py-1 bg-black/70 border border-cyan-500/40 text-cyan-300 font-bold">
                        PHÒNG: ${snap.online.roomCode}
                      </div>`
                    : ''
              }
            </div>
          </header>

          <!-- CENTER FIGHTERS STAGE -->
          <main class="relative flex-1 max-w-6xl w-full mx-auto flex items-center justify-between px-2 md:px-10 my-2">
            <div class="relative w-36 h-44 sm:w-48 sm:h-60 md:w-60 md:h-72">
              ${renderCharacterFighter({
                characterId: snap.playerCharacterId,
                side: 'LEFT',
                pose: snap.player.pose,
                isLockedChoice: leftLockedVisual,
                overdrive: snap.player.overdrive,
              })}
            </div>

            <div class="relative z-20 flex flex-col items-center justify-center text-center px-2">
              ${centerOverlay}
            </div>

            <div class="relative w-36 h-44 sm:w-48 sm:h-60 md:w-60 md:h-72">
              ${renderCharacterFighter({
                characterId: snap.bossCharacterId,
                side: 'RIGHT',
                pose: snap.boss.pose,
                isLockedChoice: rightLockedVisual,
                overdrive: snap.boss.overdrive,
              })}
            </div>
          </main>

          <!-- BOTTOM ACTION DECK -->
          <footer class="w-full max-w-5xl mx-auto pb-1">
            ${bottomDeck}
          </footer>
        </div>

        ${gameOverModal}
      </div>
    `;
  }

  private renderLocalBottomDeck(snap: MatchSnapshot): string {
    const p1Locked = snap.player.lockedHand;
    const p2Locked = snap.boss.lockedHand;

    const renderPills = (
      sideLabel: string,
      locked: Hand | null,
      useP2Keys: boolean,
      accentColor: string,
    ) => {
      const items = HANDS.map((h) => {
        const keyLabel = useP2Keys ? HAND_LABELS[h].p2Key : HAND_LABELS[h].key;
        const isLocked = locked === h;
        return `
          <span class="inline-flex items-center gap-1 px-2 py-1 border ${
            isLocked
              ? 'border-rose-600 bg-rose-950/80 text-rose-400 line-through'
              : 'border-white/20 bg-black/70 text-white'
          } text-xs font-bold">
            <b class="text-amber-300">[${keyLabel}]</b> ${HAND_LABELS[h].vi}${isLocked ? ' ⛓️' : ''}
          </span>`;
      }).join('');

      return `
        <div class="flex flex-col gap-1.5 p-2.5 bg-slate-950/90 border-2" style="border-color:${accentColor}">
          <div class="flex items-center justify-between text-xs">
            <span class="font-display text-sm tracking-wider" style="color:${accentColor}">${sideLabel}</span>
            <span class="text-[11px] text-slate-300">
              ${useP2Keys ? '[I / ENTER] Nạp Skill' : '[W / SPACE] Nạp Skill'}
            </span>
          </div>
          <div class="flex flex-wrap gap-1.5">${items}</div>
        </div>`;
    };

    return `
      <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
        ${renderPills(
          `P1 • ${CHARACTERS[snap.playerCharacterId].name}`,
          p1Locked,
          false,
          CHARACTERS[snap.playerCharacterId].primaryColor,
        )}
        ${renderPills(
          `P2 • ${CHARACTERS[snap.bossCharacterId].name}`,
          p2Locked,
          true,
          CHARACTERS[snap.bossCharacterId].primaryColor,
        )}
      </div>
      <div class="mt-1.5 text-center text-[11px] text-slate-400">
        Chế độ 1 bàn phím: Chống nhìn bài đang bật — kết quả chỉ lật khi cả 2 đã chốt hoặc hết 4.0s!
      </div>`;
  }

  private renderCenterOverlay(snap: MatchSnapshot): string {
    if (snap.state === 'COUNTDOWN') {
      if (snap.mode === 'PVP_LOCAL') {
        return `
          <div class="px-5 py-3 bg-black/75 border-2 border-white/20 backdrop-blur-xs space-y-2">
            <div class="font-display text-xl md:text-2xl text-white tracking-widest">CHỐT CHIÊU BÍ MẬT!</div>
            <div class="flex items-center justify-center gap-3 text-xs font-black">
              <span class="px-3 py-1 border ${
                snap.p1LockedChoice
                  ? 'border-emerald-400 bg-emerald-500/25 text-emerald-300'
                  : 'border-slate-600 bg-slate-900 text-slate-400'
              }">
                ${snap.p1LockedChoice ? 'P1 ĐÃ CHỐT ✓' : 'P1 ĐANG CHỌN...'}
              </span>
              <span class="px-3 py-1 border ${
                snap.p2LockedChoice
                  ? 'border-amber-400 bg-amber-500/25 text-amber-300'
                  : 'border-slate-600 bg-slate-900 text-slate-400'
              }">
                ${snap.p2LockedChoice ? 'P2 ĐÃ CHỐT ✓' : 'P2 ĐANG CHỌN...'}
              </span>
            </div>
          </div>`;
      }

      if (snap.mode === 'PVP_ONLINE') {
        return `
          <div class="px-5 py-3 bg-black/75 border-2 border-cyan-400/30 backdrop-blur-xs space-y-2">
            <div class="font-display text-2xl text-white tracking-widest">
              ${snap.p1LockedChoice ? 'ĐÃ CHỐT TAY!' : 'CHỌN CHIÊU!'}
            </div>
            <div class="flex items-center justify-center gap-2 text-xs font-black">
              <span class="px-2.5 py-1 border ${
                snap.p1LockedChoice
                  ? 'border-cyan-400 bg-cyan-500/25 text-cyan-300'
                  : 'border-slate-600 bg-slate-900 text-slate-400'
              }">
                ${snap.p1LockedChoice ? 'BẠN ĐÃ CHỐT ✓' : 'CHỌN A/S/D'}
              </span>
              <span class="px-2.5 py-1 border ${
                snap.p2LockedChoice
                  ? 'border-amber-400 bg-amber-500/25 text-amber-300'
                  : 'border-slate-600 bg-slate-900 text-slate-400'
              }">
                ${snap.p2LockedChoice ? 'ĐỐI THỦ ĐÃ CHỐT ✓' : 'ĐỐI THỦ ĐANG CHỌN...'}
              </span>
            </div>
          </div>`;
      }

      return `
        <div class="px-4 py-2 bg-black/55 border border-white/15 backdrop-blur-xs">
          <div class="font-display text-2xl md:text-3xl text-white tracking-widest">CHỌN CHIÊU!</div>
          <div class="text-xs text-slate-300 mt-0.5">Nhấn A / S / D hoặc Click</div>
        </div>`;
    }

    if (snap.state === 'BULLET_TIME') {
      if (snap.online.opponentFrozenBulletTime) {
        return `
          <div class="z-30 p-5 bg-slate-950/95 border-2 border-rose-500 shadow-[0_0_36px_rgba(255,30,66,0.7)] max-w-sm">
            <div class="font-display text-3xl text-rose-400 tracking-wider animate-pulse">THỜI GIAN BỊ ĐÓNG BĂNG!</div>
            <p class="text-xs text-slate-200 mt-2">Đối thủ đang kích hoạt <b>Nghịch Chuyển Càn Khôn</b>...</p>
            <div class="w-full h-2.5 bg-black border border-rose-500/50 overflow-hidden mt-3">
              <div data-bt-bar class="h-full bg-gradient-to-r from-rose-500 to-purple-500" style="width:100%"></div>
            </div>
          </div>`;
      }

      const casterLeft = snap.bulletTimeActor !== 'RIGHT';
      const casterHand = casterLeft ? snap.playerHand : snap.bossHand;
      const targetHand = casterLeft ? snap.bossHand : snap.playerHand;

      return `
        <div class="z-30 p-4 bg-slate-950/90 border-2 border-cyan-400 shadow-[0_0_32px_rgba(0,240,255,0.65)] max-w-sm">
          <div class="font-display text-2xl text-cyan-300 tracking-wider">NGHỊCH CHUYỂN CÀN KHÔN</div>
          <div class="my-2 flex items-center justify-center gap-4">
            <div class="flex flex-col items-center">
              <span class="text-[10px] text-slate-400">${casterLeft ? 'TAY HIỆN TẠI' : 'P2 HIỆN TẠI'}</span>
              ${casterHand ? renderHandSvg(casterHand, 'w-12 h-12') : ''}
            </div>
            <span class="font-display text-2xl text-purple-400">VS</span>
            <div class="flex flex-col items-center">
              <span class="text-[10px] text-rose-400">ĐỐI THỦ LẬT BÀI</span>
              ${targetHand ? renderHandSvg(targetHand, 'w-14 h-14') : ''}
            </div>
          </div>
          <div data-bt-text class="text-xs font-black text-amber-300 mb-1.5">ĐỔI TAY NGAY!</div>
          <div class="w-full h-2.5 bg-black border border-cyan-500/50 overflow-hidden">
            <div data-bt-bar class="h-full bg-gradient-to-r from-cyan-400 to-purple-500" style="width:100%"></div>
          </div>
        </div>`;
    }

    const pHand = snap.playerHand;
    const bHand = snap.bossHand;
    const res = snap.lastResolution;

    const handDuel =
      pHand && bHand
        ? `
        <div class="flex items-center justify-center gap-4 md:gap-7 mb-2">
          <div class="flex flex-col items-center p-2.5 bg-black/75 border-2 border-cyan-400 shadow-[4px_4px_0_#000]">
            ${renderHandSvg(pHand, 'w-12 h-12 md:w-16 md:h-16')}
            <span class="font-display text-xs text-cyan-300 mt-1">${HAND_LABELS[pHand].vi}</span>
          </div>
          <span class="font-display text-3xl text-amber-400 drop-shadow-[2px_2px_0_#000]">VS</span>
          <div class="flex flex-col items-center p-2.5 bg-black/75 border-2 border-rose-500 shadow-[4px_4px_0_#000]">
            ${renderHandSvg(bHand, 'w-12 h-12 md:w-16 md:h-16')}
            <span class="font-display text-xs text-rose-400 mt-1">${HAND_LABELS[bHand].vi}</span>
          </div>
        </div>`
        : '';

    if (snap.state === 'RESOLVE' && res) {
      const badgeColor =
        res.outcome === 'PLAYER_WIN'
          ? 'bg-emerald-500 text-black'
          : res.outcome === 'BOSS_WIN'
            ? 'bg-rose-600 text-white'
            : 'bg-amber-400 text-black';
      return `
        ${handDuel}
        <div class="anim-callout px-5 py-2 border-2 border-black shadow-[5px_5px_0_#000] ${badgeColor}">
          <div class="font-display text-xl md:text-3xl tracking-wider">${res.calloutTitle}</div>
          <div class="text-xs font-bold">${res.calloutSubtitle}</div>
        </div>`;
    }

    return handDuel;
  }

  private renderGameOverModal(snap: MatchSnapshot): string {
    const won = snap.stats.winner === 'PLAYER';
    let title = won ? 'OVERDRIVE VICTORY!' : 'DEFEATED...';
    let subtitle = won
      ? 'Bạn đã hạ gục đối thủ bằng tư duy và tuyệt kỹ!'
      : 'Đối thủ đã đọc vị thành công. Thử lại nhé!';

    if (snap.mode === 'PVP_LOCAL') {
      title = won ? 'PLAYER 1 WINS!' : 'PLAYER 2 WINS!';
      subtitle = won ? 'Player 1 giành chiến thắng tuyệt đối!' : 'Player 2 đã làm chủ đấu trường!';
    }

    const rematchBtn =
      snap.mode === 'PVP_ONLINE'
        ? `<button data-action="request-rematch" ${snap.online.rematchRequested ? 'disabled' : ''} class="skew-hud px-5 py-3 ${
            snap.online.rematchRequested
              ? 'bg-emerald-600 text-white opacity-80 cursor-default'
              : 'bg-rose-600 text-white hover:bg-rose-500 cursor-pointer'
          } border-2 border-black font-display text-lg">
            <span class="unskew-hud block">
              ${snap.online.rematchRequested ? `ĐÃ SẴN SÀNG (${snap.online.rematchReadyCount}/2)` : `ĐẤU LẠI (${snap.online.rematchReadyCount}/2)`}
            </span>
          </button>`
        : `<button data-action="start-match" class="skew-hud px-5 py-3 bg-rose-600 text-white border-2 border-black font-display text-lg hover:bg-rose-500 cursor-pointer">
            <span class="unskew-hud block">ĐẤU LẠI</span>
          </button>`;

    const changeCharBtn =
      snap.mode !== 'PVP_ONLINE'
        ? `<button data-action="enter-char-select" class="skew-hud px-5 py-3 bg-amber-400 text-black border-2 border-black font-display text-lg hover:bg-amber-300 cursor-pointer">
            <span class="unskew-hud block">ĐỔI NHÂN VẬT</span>
          </button>`
        : '';

    return `
      <div class="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4">
        <div class="w-full max-w-lg bg-slate-950 border-4 border-black shadow-[10px_10px_0_#ff1e42] p-6 text-center">
          <div class="font-display text-5xl ${won ? 'text-amber-400' : 'text-rose-500'}">
            ${title}
          </div>
          <p class="text-sm text-slate-300 mt-2">${subtitle}</p>

          <div class="grid grid-cols-2 gap-2.5 my-5 text-left text-xs">
            <div class="bg-slate-900 p-3 border border-white/10">
              <div class="text-slate-400">Số hiệp đấu</div>
              <div class="font-display text-2xl text-white">${snap.stats.round}</div>
            </div>
            <div class="bg-slate-900 p-3 border border-white/10">
              <div class="text-slate-400">Max Clash Mult</div>
              <div class="font-display text-2xl text-amber-300">x${snap.stats.maxClashMultiplier.toFixed(1)}</div>
            </div>
            <div class="bg-slate-900 p-3 border border-white/10">
              <div class="text-slate-400">Skill đã tung</div>
              <div class="font-display text-2xl text-cyan-300">${snap.stats.skillsUsed}</div>
            </div>
            <div class="bg-slate-900 p-3 border border-white/10">
              <div class="text-slate-400">Càn Khôn Lật Kèo</div>
              <div class="font-display text-2xl text-purple-300">${snap.stats.bulletTimeReversals}</div>
            </div>
          </div>

          <div class="flex flex-wrap gap-2.5 justify-center">
            ${rematchBtn}
            ${changeCharBtn}
            <button data-action="back-menu" class="skew-hud px-5 py-3 bg-slate-800 text-white border-2 border-black font-display text-lg hover:bg-slate-700 cursor-pointer">
              <span class="unskew-hud block">MENU CHÍNH</span>
            </button>
          </div>
        </div>
      </div>`;
  }
}

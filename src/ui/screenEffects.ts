import { renderSkillCutInOverlay } from '../components/CharacterFighter';
import { HITSTOP_DURATION_MS } from '../engine/constants';
import type { CharacterId } from '../shared/characters';

export type MangaBannerVariant = 'clash' | 'overdrive' | 'counter' | 'danger';

export class ScreenEffects {
  private stageEl: HTMLElement | null = null;
  private crackLayerEl: HTMLElement | null = null;
  private clashLayerEl: HTMLElement | null = null;
  private mangaLayerEl: HTMLElement | null = null;
  private hitstopTimer: number | null = null;
  private shakeRafId: number | null = null;
  private mangaTimer: number | null = null;

  public bindElements(
    stageEl: HTMLElement,
    crackLayerEl: HTMLElement,
    clashLayerEl: HTMLElement,
    mangaLayerEl: HTMLElement,
  ): void {
    this.stageEl = stageEl;
    this.crackLayerEl = crackLayerEl;
    this.clashLayerEl = clashLayerEl;
    this.mangaLayerEl = mangaLayerEl;
  }

  public setHitstop(frozen: boolean): void {
    if (!this.stageEl) return;
    this.stageEl.classList.toggle('hitstop-frozen', frozen);
  }

  public applyDomShake(dx: number, dy: number, active: boolean): void {
    if (!this.stageEl) return;
    if (!active) {
      this.stageEl.style.transform = '';
      return;
    }
    this.stageEl.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
  }

  /**
   * Standalone 90ms Hitstop + DOM Screen Shake for non-3D normal impacts or Clash sparks.
   */
  public triggerImpactFeel(shakeStrength = 12): void {
    if (this.hitstopTimer !== null) {
      clearTimeout(this.hitstopTimer);
    }
    if (this.shakeRafId !== null) {
      cancelAnimationFrame(this.shakeRafId);
    }

    this.setHitstop(true);
    this.hitstopTimer = window.setTimeout(() => {
      this.setHitstop(false);
      this.runDomShake(shakeStrength);
    }, HITSTOP_DURATION_MS);
  }

  private runDomShake(initialStrength: number): void {
    let strength = initialStrength;
    let lastTs = performance.now();

    const step = (now: number) => {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;
      if (strength <= 0.3) {
        this.applyDomShake(0, 0, false);
        this.shakeRafId = null;
        return;
      }
      const dx = (Math.random() * 2 - 1) * strength;
      const dy = (Math.random() * 2 - 1) * strength;
      this.applyDomShake(dx, dy, true);
      strength = Math.max(0, strength - dt * 52);
      this.shakeRafId = requestAnimationFrame(step);
    };
    this.shakeRafId = requestAnimationFrame(step);
  }

  public triggerScreenCrack(): void {
    if (!this.crackLayerEl) return;
    this.crackLayerEl.innerHTML = `
      <svg viewBox="0 0 1200 800" preserveAspectRatio="none" class="w-full h-full opacity-95 transition-opacity duration-700">
        <g stroke="#fff7ed" stroke-width="3.5" stroke-linecap="round" fill="none">
          <path d="M600 400 L520 260 L410 180 L240 60"/>
          <path d="M600 400 L680 250 L820 140 L1020 35"/>
          <path d="M600 400 L760 390 L940 440 L1160 510"/>
          <path d="M600 400 L640 560 L720 690 L820 790"/>
          <path d="M600 400 L440 470 L280 570 L80 680"/>
          <path d="M600 400 L430 350 L210 310 L40 240"/>
          <path d="M520 260 L580 180 L550 80" stroke="#ffd000" stroke-width="2.5"/>
          <path d="M680 250 L740 310 L860 280" stroke="#ff3b30" stroke-width="2.5"/>
          <path d="M440 470 L500 590 L460 720" stroke="#ffd000" stroke-width="2.5"/>
        </g>
        <circle cx="600" cy="400" r="36" fill="#ffd000" fill-opacity="0.35"/>
      </svg>`;
    this.crackLayerEl.classList.remove('opacity-0');
    this.crackLayerEl.classList.add('opacity-100');

    window.setTimeout(() => {
      if (!this.crackLayerEl) return;
      this.crackLayerEl.classList.remove('opacity-100');
      this.crackLayerEl.classList.add('opacity-0');
    }, 650);
  }

  public triggerClashSparks(multiplier: number): void {
    if (!this.clashLayerEl) return;
    const rays = 14;
    const paths: string[] = [];
    for (let i = 0; i < rays; i++) {
      const a = (i / rays) * Math.PI * 2 + (Math.random() - 0.5) * 0.2;
      const r1 = 22 + Math.random() * 18;
      const r2 = 120 + Math.random() * 140;
      const x1 = 200 + Math.cos(a) * r1;
      const y1 = 200 + Math.sin(a) * r1;
      const xm = 200 + Math.cos(a + 0.08) * ((r1 + r2) * 0.52);
      const ym = 200 + Math.sin(a + 0.08) * ((r1 + r2) * 0.52);
      const x2 = 200 + Math.cos(a) * r2;
      const y2 = 200 + Math.sin(a) * r2;
      const color = i % 2 === 0 ? '#ffd000' : '#00f0ff';
      paths.push(
        `<path d="M${x1.toFixed(1)} ${y1.toFixed(1)} L${xm.toFixed(1)} ${ym.toFixed(1)} L${x2.toFixed(1)} ${y2.toFixed(1)}" stroke="${color}" stroke-width="${2.5 + multiplier}" stroke-linecap="round" fill="none"/>`,
      );
    }

    this.clashLayerEl.innerHTML = `
      <svg viewBox="0 0 400 400" class="w-80 h-80 animate-ping" style="animation-duration: 420ms; animation-iteration-count: 1;">
        <circle cx="200" cy="200" r="28" fill="#ffffff" fill-opacity="0.9"/>
        ${paths.join('')}
      </svg>`;
    this.clashLayerEl.classList.remove('opacity-0');
    this.clashLayerEl.classList.add('opacity-100');

    window.setTimeout(() => {
      if (!this.clashLayerEl) return;
      this.clashLayerEl.classList.remove('opacity-100');
      this.clashLayerEl.classList.add('opacity-0');
    }, 430);
  }

  public triggerMangaBanner(text: string, variant: MangaBannerVariant = 'overdrive'): void {
    if (!this.mangaLayerEl) return;
    if (this.mangaTimer !== null) {
      clearTimeout(this.mangaTimer);
    }

    const palette: Record<MangaBannerVariant, { strip: string; text: string }> = {
      clash: { strip: 'bg-amber-400/90 border-y-4 border-black', text: 'text-white' },
      overdrive: { strip: 'bg-gradient-to-r from-rose-600 via-amber-500 to-rose-600 border-y-4 border-black', text: 'text-yellow-300' },
      counter: { strip: 'bg-cyan-500/90 border-y-4 border-black', text: 'text-white' },
      danger: { strip: 'bg-rose-700/95 border-y-4 border-black', text: 'text-white' },
    };
    const style = palette[variant];

    this.mangaLayerEl.innerHTML = `
      <div class="anim-manga-banner w-[125vw] py-2.5 md:py-4 ${style.strip} shadow-[0_10px_35px_rgba(0,0,0,0.85)] flex items-center justify-center">
        <span class="font-display text-5xl md:text-7xl tracking-wider uppercase manga-stroke ${style.text}">
          ${text}
        </span>
      </div>`;

    this.mangaTimer = window.setTimeout(() => {
      if (this.mangaLayerEl) this.mangaLayerEl.innerHTML = '';
      this.mangaTimer = null;
    }, 950);
  }

  public triggerSkillCutIn(
    characterId: CharacterId,
    skillName: string,
    side: 'LEFT' | 'RIGHT',
  ): Promise<void> {
    if (!this.mangaLayerEl) return Promise.resolve();
    if (this.mangaTimer !== null) {
      clearTimeout(this.mangaTimer);
    }

    this.mangaLayerEl.innerHTML = renderSkillCutInOverlay(characterId, skillName, side);
    this.mangaTimer = window.setTimeout(() => {
      if (this.mangaLayerEl) this.mangaLayerEl.innerHTML = '';
      this.mangaTimer = null;
    }, 580);

    return new Promise((resolve) => {
      window.setTimeout(resolve, 360);
    });
  }

  /**
   * 250ms diagonal cyber slash wipe across screen transitions.
   */
  public triggerDiagonalWipe(accentColor: string, onMidpoint: () => void): void {
    let layer = document.getElementById('diagonal-wipe-layer');
    if (!layer) {
      layer = document.createElement('div');
      layer.id = 'diagonal-wipe-layer';
      layer.className = 'fixed inset-0 pointer-events-none z-[90] overflow-hidden';
      document.body.appendChild(layer);
    }

    layer.innerHTML = `
      <div class="anim-diagonal-wipe w-[140vw] h-full flex" style="will-change: transform;">
        <div class="w-1/4 h-full opacity-85" style="background: linear-gradient(90deg, transparent, ${accentColor});"></div>
        <div class="w-2/4 h-full bg-[#070913] border-x-4" style="border-color: ${accentColor}; box-shadow: 0 0 42px ${accentColor};"></div>
        <div class="w-1/4 h-full opacity-90" style="background: linear-gradient(90deg, ${accentColor}, transparent);"></div>
      </div>`;

    window.setTimeout(() => {
      onMidpoint();
    }, 115);

    window.setTimeout(() => {
      if (layer) layer.innerHTML = '';
    }, 260);
  }
}

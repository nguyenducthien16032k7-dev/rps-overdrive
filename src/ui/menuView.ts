import {
  renderCharacterFighter,
  renderCharacterPortraitSvg,
} from '../components/CharacterFighter';
import { SKILLS } from '../engine/constants';
import type { GameMode, MatchSnapshot } from '../engine/types';
import { CHARACTERS, CHARACTER_LIST } from '../shared/characters';

export type ServerStatus = 'ONLINE' | 'CONNECTING';

export interface MenuModeMeta {
  id: GameMode;
  code: string;
  title: string;
  tag: string;
  accentColor: string;
  accentGlow: string;
  description: string;
  showcaseCharId: 'KAZE' | 'VULCAN' | 'NYX' | 'AUREUS';
  showcaseRole: string;
  showcaseSpecs: readonly string[];
}

export const MENU_MODES: readonly MenuModeMeta[] = [
  {
    id: 'PVE',
    code: '01',
    title: 'ARCADE // PvE ĐẤU BOSS',
    tag: '1P VS BOSS AI',
    accentColor: '#00f0ff',
    accentGlow: 'rgba(0, 240, 255, 0.36)',
    description: 'Thách đấu Boss AI chiến thuật — Đọc tâm lý đối thủ & tung tuyệt kỹ 3D.',
    showcaseCharId: 'KAZE',
    showcaseRole: 'CHIẾN DỊCH ĐẤU BOSS',
    showcaseSpecs: ['2 Boss AI: IRON-FIST & PHANTOM', 'Hệ thống Khắc chế & Clash x3.0', 'Mở khóa chọn Chiến binh trước trận'],
  },
  {
    id: 'PVP_LOCAL',
    code: '02',
    title: 'VERSUS // PvP 1 BÀN PHÍM',
    tag: '2P LOCAL',
    accentColor: '#ffb800',
    accentGlow: 'rgba(255, 184, 0, 0.36)',
    description: '2 người đối kháng chung 1 bàn phím — Chống nhìn bài & Siêu Clash.',
    showcaseCharId: 'AUREUS',
    showcaseRole: 'ĐẤU TAY ĐÔI TẠI CHỖ',
    showcaseSpecs: ['P1: [A/S/D] + [W/SPACE] Nạp Skill', 'P2: [J/K/L] + [I/ENTER] Nạp Skill', 'Ẩn tay bí mật đến khi cả 2 chốt'],
  },
  {
    id: 'PVP_ONLINE',
    code: '03',
    title: 'ONLINE // ĐẤU TRƯỜNG 1v1',
    tag: 'SOCKET ROOM',
    accentColor: '#ff007a',
    accentGlow: 'rgba(255, 0, 122, 0.38)',
    description: 'Ghép trận qua mã phòng 4 ký tự — Server-Authoritative chống gian lận.',
    showcaseCharId: 'NYX',
    showcaseRole: 'ĐẤU TRƯỜNG TRỰC TUYẾN',
    showcaseSpecs: ['Tạo mã phòng 4 ký tự trong 1 giây', 'Đồng bộ nhân vật & màu 3D qua Socket.io', 'Chống soi bài qua DevTools'],
  },
];

export function getMenuModeMeta(mode: GameMode): MenuModeMeta {
  return MENU_MODES.find((m) => m.id === mode) ?? MENU_MODES[0];
}

const PARTICLES: ReadonlyArray<{ left: string; top: string; size: string; dur: string; delay: string; color: string }> = [
  { left: '8%', top: '76%', size: '4px', dur: '7.2s', delay: '0s', color: '#00f0ff' },
  { left: '19%', top: '88%', size: '3px', dur: '8.4s', delay: '-2.1s', color: '#ff007a' },
  { left: '34%', top: '79%', size: '5px', dur: '6.8s', delay: '-4.4s', color: '#ffb800' },
  { left: '47%', top: '92%', size: '3px', dur: '9.1s', delay: '-1.5s', color: '#00f0ff' },
  { left: '61%', top: '82%', size: '4px', dur: '7.5s', delay: '-5.2s', color: '#ff007a' },
  { left: '74%', top: '90%', size: '3px', dur: '8.7s', delay: '-3.0s', color: '#00f0ff' },
  { left: '84%', top: '75%', size: '5px', dur: '6.4s', delay: '-1.1s', color: '#ffb800' },
  { left: '26%', top: '65%', size: '2px', dur: '7.9s', delay: '-3.6s', color: '#ffffff' },
  { left: '68%', top: '68%', size: '2px', dur: '8.2s', delay: '-6.0s', color: '#00f0ff' },
];

export function renderCyberBackdrop(accentColor: string, accentGlow: string): string {
  const particleHtml = PARTICLES.map(
    (p) =>
      `<span class="cyber-particle" style="left:${p.left}; top:${p.top}; width:${p.size}; height:${p.size}; background:${p.color}; box-shadow:0 0 10px ${p.color}; animation-duration:${p.dur}; animation-delay:${p.delay};"></span>`,
  ).join('');

  return `
    <div class="fixed inset-0 pointer-events-none overflow-hidden bg-cyber-backdrop">
      <!-- Dynamic Mode Vignette Glow -->
      <div
        id="menu-vignette"
        class="absolute inset-0 transition-all duration-300"
        style="background: radial-gradient(circle at 72% 48%, ${accentGlow} 0%, rgba(12, 16, 36, 0.65) 45%, #070913 85%), linear-gradient(125deg, ${accentColor}16 0%, transparent 55%);"
      ></div>

      <!-- Lower 3D Perspective Cyber Grid Floor -->
      <div class="absolute inset-x-0 top-[46%] bottom-0 overflow-hidden opacity-65">
        <div
          id="menu-cyber-grid"
          class="cyber-floor-grid w-[180%] -ml-[40%] h-[180%]"
          style="background-image: linear-gradient(to bottom, ${accentColor}44 1px, transparent 1px), linear-gradient(to right, ${accentColor}38 1px, transparent 1px);"
        ></div>
      </div>

      <!-- Floating Diagonal Energy Particles -->
      <div class="absolute inset-0">${particleHtml}</div>

      <!-- CRT Subtle Horizontal Scanlines -->
      <div class="bg-crt-scanlines absolute inset-0"></div>
    </div>`;
}

export function renderArcadeHeaderBar(options: {
  isMuted: boolean;
  serverStatus: ServerStatus;
  showBackButton?: boolean;
}): string {
  const { isMuted, serverStatus, showBackButton = false } = options;
  const isOnline = serverStatus === 'ONLINE';

  return `
    <header class="relative z-20 w-full px-3 sm:px-6 md:px-8 py-2.5 border-b border-white/10 bg-[#070913]/80 backdrop-blur-md flex items-center justify-between gap-2 sm:gap-3 shrink-0">
      <div class="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
        ${
          showBackButton
            ? `<button
                data-action="back-menu"
                class="px-2.5 sm:px-3 py-1 text-[11px] sm:text-xs font-black tracking-wider border border-white/25 bg-black/60 text-white hover:border-cyan-400 hover:text-cyan-300 transition-colors cursor-pointer shrink-0"
              >
                <span class="hidden sm:inline">← MENU CHÍNH [ESC]</span>
                <span class="sm:hidden">← MENU</span>
              </button>`
            : `<div class="flex items-center gap-2 min-w-0">
                <span class="inline-block w-2 h-2 bg-cyan-400 shadow-[0_0_8px_#00f0ff] shrink-0"></span>
                <span class="hidden sm:inline text-xs font-black tracking-[0.22em] text-cyan-300 uppercase truncate">
                  ARCADE FIGHTING SYSTEM
                </span>
                <span class="sm:hidden text-[11px] font-black tracking-[0.16em] text-cyan-300 uppercase truncate">
                  RPS: OVERDRIVE
                </span>
              </div>`
        }
        <span class="hidden md:inline-block px-2 py-0.5 text-[10px] font-black tracking-[0.2em] border border-white/15 bg-white/5 text-slate-300 shrink-0">
          VER 2.0 // OVERDRIVE
        </span>
      </div>

      <div class="flex items-center gap-1.5 sm:gap-3 shrink-0">
        <div
          data-server-badge
          class="inline-flex items-center gap-1.5 sm:gap-2 px-2 sm:px-2.5 py-1 border text-[10px] md:text-[11px] font-black tracking-wider ${
            isOnline
              ? 'border-emerald-400/50 bg-emerald-950/55 text-emerald-300'
              : 'border-amber-400/50 bg-amber-950/55 text-amber-300'
          }"
        >
          <span
            class="w-2 h-2 rounded-full shrink-0 ${
              isOnline
                ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]'
                : 'bg-amber-400 animate-ping'
            }"
          ></span>
          <span>${isOnline ? 'SERVER ONLINE' : 'ĐANG KẾT NỐI SERVER...'}</span>
        </div>

        <button
          data-action="toggle-mute"
          class="px-2 sm:px-2.5 py-1 text-[10px] md:text-[11px] font-black tracking-wider border border-white/25 bg-black/60 hover:bg-white/10 text-white cursor-pointer"
        >
          ${isMuted ? '🔇 SFX OFF' : '🔊 SFX ON'}
        </button>
      </div>
    </header>`;
}

export function renderArcadeFooterBar(leftHint: string): string {
  return `
    <footer class="relative z-20 w-full px-4 md:px-8 py-2 border-t border-white/10 bg-[#070913]/85 backdrop-blur-md flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-300 shrink-0">
      <div class="font-bold tracking-wider text-slate-200">${leftHint}</div>
      <div class="hidden sm:flex items-center gap-3 text-slate-400 font-semibold">
        <span>[M] Âm thanh</span>
        <span>•</span>
        <span class="text-cyan-300/90">VER 2.0 // OVERDRIVE</span>
      </div>
    </footer>`;
}

export function renderShowcasePanel(mode: GameMode): string {
  const meta = getMenuModeMeta(mode);
  const char = CHARACTERS[meta.showcaseCharId];

  const specsHtml = meta.showcaseSpecs
    .map(
      (line) =>
        `<div class="flex items-center gap-2 text-xs text-slate-200">
          <span class="w-1.5 h-1.5 rotate-45 shrink-0" style="background:${meta.accentColor}"></span>
          <span class="truncate">${line}</span>
        </div>`,
    )
    .join('');

  return `
    <div
      id="menu-showcase-card"
      class="relative w-full max-w-[440px] lg:max-w-[500px] flex flex-col items-center transition-transform duration-150 ease-out"
      style="transform-style: preserve-3d;"
    >
      <!-- Spinning Holographic Aura Rings -->
      <div class="relative w-64 h-64 lg:w-80 lg:h-80 flex items-center justify-center">
        <div
          class="anim-holo-spin absolute inset-2 rounded-full border-2 border-dashed opacity-70"
          style="border-color:${meta.accentColor}; box-shadow: 0 0 32px ${meta.accentGlow};"
        ></div>
        <div
          class="anim-holo-spin-reverse absolute inset-7 rounded-full border border-white/25"
        ></div>
        <div
          class="absolute inset-8 rounded-full blur-2xl opacity-45"
          style="background: radial-gradient(circle, ${meta.accentColor} 0%, transparent 72%);"
        ></div>

        <!-- Character Portrait Visual -->
        <div class="relative z-10 w-56 h-60 lg:w-72 lg:h-76 drop-shadow-[0_18px_28px_rgba(0,0,0,0.9)]">
          ${renderCharacterPortraitSvg(char.id, 'w-full h-full')}
        </div>

        <!-- Top Floating Mode Tag -->
        <div
          class="absolute -top-1 right-0 px-3 py-1 bg-[#070913]/90 border text-[10px] font-black tracking-[0.2em] uppercase"
          style="border-color:${meta.accentColor}; color:${meta.accentColor}; box-shadow:0 0 14px ${meta.accentGlow};"
        >
          ${char.name} // ${char.title}
        </div>
      </div>

      <!-- Mode Brief Glass Card -->
      <div
        class="w-full mt-2 p-3.5 lg:p-4 bg-[#0b1022]/85 backdrop-blur-md border-l-4 border border-white/15 shadow-[0_14px_34px_rgba(0,0,0,0.75)]"
        style="border-left-color:${meta.accentColor};"
      >
        <div class="flex items-center justify-between gap-2 mb-1.5">
          <span class="font-display text-lg lg:text-xl tracking-wide text-white">${meta.showcaseRole}</span>
          <span
            class="px-2 py-0.5 text-[10px] font-black tracking-widest bg-black/70 border"
            style="border-color:${meta.accentColor}; color:${meta.accentColor};"
          >
            ${meta.tag}
          </span>
        </div>
        <div class="space-y-1">
          ${specsHtml}
        </div>
      </div>
    </div>`;
}

export function renderHowToModal(): string {
  const skillItems = (Object.keys(SKILLS) as (keyof typeof SKILLS)[])
    .map((key) => {
      const s = SKILLS[key];
      return `
        <div class="p-3 bg-black/60 border border-white/15">
          <div class="flex items-center justify-between gap-2">
            <span class="font-display text-base tracking-wide" style="color:${s.accentColor}">${s.name}</span>
            <span class="px-2 py-0.5 text-[10px] font-black bg-white/10 text-amber-300">${s.cost}% NỘ</span>
          </div>
          <p class="text-xs text-slate-300 mt-1 leading-relaxed">${s.description}</p>
        </div>`;
    })
    .join('');

  return `
    <div
      id="howto-modal"
      class="fixed inset-0 z-50 bg-[#070913]/85 backdrop-blur-md flex items-center justify-center p-4"
    >
      <div class="w-full max-w-3xl max-h-[90vh] overflow-y-auto bg-[#0b1022]/95 border-2 border-cyan-400/70 shadow-[0_0_50px_rgba(0,240,255,0.28)] p-5 md:p-6 space-y-4">
        <div class="flex items-center justify-between gap-3 border-b border-white/15 pb-3">
          <div>
            <div class="text-[10px] font-black tracking-[0.25em] text-cyan-300 uppercase">COMBAT BRIEFING</div>
            <h2 class="font-display text-2xl md:text-3xl text-white">KỸ NĂNG & CÁCH CHƠI OVERDRIVE</h2>
          </div>
          <button
            data-action="close-howto"
            class="px-3 py-1.5 text-xs font-black bg-rose-600/90 hover:bg-rose-500 text-white border border-white/25 cursor-pointer"
          >
            [ESC] ĐÓNG
          </button>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          <div class="p-3 bg-slate-900/90 border border-cyan-400/40 space-y-1">
            <div class="font-display text-base text-cyan-300">1. ĐẤU TRÍ 4 GIÂY</div>
            <p class="text-slate-300 leading-relaxed">
              Chọn <b>Búa [A]</b>, <b>Kéo [S]</b> hoặc <b>Bao [D]</b> trước khi hết giờ. Thắng nước thường gây 15 DMG, khóa nước thua của đối thủ ở hiệp kế tiếp.
            </p>
          </div>
          <div class="p-3 bg-slate-900/90 border border-amber-400/40 space-y-1">
            <div class="font-display text-base text-amber-300">2. CHUỖI CLASH x3.0</div>
            <p class="text-slate-300 leading-relaxed">
              Hòa nhau kích hoạt <b>CLASH</b>: hệ số sát thương cộng dồn <b>+0.5x</b> (tối đa <b>x3.0</b>) và cả hai tăng ngay <b>+25% Nộ</b>.
            </p>
          </div>
          <div class="p-3 bg-slate-900/90 border border-fuchsia-400/40 space-y-1">
            <div class="font-display text-base text-fuchsia-300">3. NẠP NỘ & TỐI THƯỢNG</div>
            <p class="text-slate-300 leading-relaxed">
              Bấm <b>[W / SPACE]</b> để nạp Skill tay (40-50% Nộ) hoặc <b>[E]</b> ở 100% Nộ để đóng băng Bullet-Time 1.2s lật kèo!
            </p>
          </div>
        </div>

        <div>
          <div class="text-xs font-black tracking-[0.2em] text-amber-300 uppercase mb-2">4 TUYỆT KỸ 3D CEL-SHADING</div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            ${skillItems}
          </div>
        </div>
      </div>
    </div>`;
}

export function renderArcadeMainMenu(options: {
  focusedMode: GameMode;
  isMuted: boolean;
  serverStatus: ServerStatus;
  showHowTo: boolean;
}): string {
  const { focusedMode, isMuted, serverStatus, showHowTo } = options;
  const activeMeta = getMenuModeMeta(focusedMode);

  const cardsHtml = MENU_MODES.map((m) => {
    const focused = m.id === focusedMode;
    return `
      <button
        type="button"
        data-action="launch-mode"
        data-hover-mode="${m.id}"
        data-mode="${m.id}"
        data-focused="${focused ? 'true' : 'false'}"
        class="menu-mode-card group relative w-full text-left border bg-[#0d1326]/90 backdrop-blur-sm cursor-pointer overflow-hidden flex items-stretch ${
          focused ? 'border-white/80' : 'border-white/15 hover:border-white/40'
        }"
        style="${
          focused
            ? `border-color:${m.accentColor}; box-shadow: 0 0 28px ${m.accentGlow}; background: rgba(15, 22, 44, 0.96);`
            : ''
        }"
      >
        <div
          class="menu-neon-bar shrink-0"
          style="background:${m.accentColor}; ${focused ? `box-shadow: 0 0 16px ${m.accentColor};` : ''}"
        ></div>
        <div class="menu-mode-card-inner flex-1 px-3 sm:px-4 lg:px-5 py-2.5 lg:py-3.5 min-w-0">
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-1.5 sm:gap-2 min-w-0">
              <span class="font-display text-xs opacity-70 shrink-0" style="color:${m.accentColor}">${m.code}</span>
              <span class="font-display text-[15px] sm:text-lg lg:text-2xl text-white tracking-wide truncate">${m.title}</span>
            </div>
            <span
              class="shrink-0 px-1.5 sm:px-2 py-0.5 text-[9px] sm:text-[10px] font-black tracking-widest uppercase border"
              style="color:${m.accentColor}; border-color:${m.accentColor}66; background:${m.accentColor}18;"
            >
              ${m.tag}
            </span>
          </div>
          <p class="text-[11px] lg:text-xs text-slate-300 mt-1 truncate">${m.description}</p>
        </div>
      </button>`;
  }).join('');

  return `
    <div class="relative w-screen h-screen overflow-hidden flex flex-col justify-between text-white">
      ${renderCyberBackdrop(activeMeta.accentColor, activeMeta.accentGlow)}
      ${renderArcadeHeaderBar({ isMuted, serverStatus, showBackButton: false })}

      <main class="relative z-10 flex-1 w-full max-w-7xl mx-auto px-5 md:px-10 py-3 flex items-center min-h-0">
        <div class="w-full grid grid-cols-1 md:grid-cols-[1.08fr_0.92fr] gap-6 lg:gap-10 items-center">
          <!-- LEFT COLUMN: 2-TIER LOGO + 3 SKEWED MODE CARDS -->
          <section class="flex flex-col justify-center min-w-0">
            <div class="mb-4 lg:mb-6">
              <div class="inline-flex items-center gap-2 mb-1">
                <span class="px-2 py-0.5 text-[10px] font-black tracking-[0.28em] bg-cyan-400 text-[#070913] uppercase">
                  CYBERPUNK FIGHTING RPS
                </span>
                <span class="text-[11px] font-bold tracking-widest text-slate-400">4 FIGHTERS • 3D VFX</span>
              </div>

              <h1 class="select-none leading-none">
                <span class="block font-display italic text-2xl lg:text-3xl tracking-[0.24em] text-cyan-300 drop-shadow-[0_0_12px_rgba(0,240,255,0.6)]">
                  RPS:
                </span>
                <span class="anim-logo-glitch inline-block font-display italic text-5xl sm:text-6xl lg:text-7xl tracking-tight text-white">
                  OVERDRIVE
                </span>
              </h1>
            </div>

            <div class="space-y-2.5 lg:space-y-3.5 pr-4">
              ${cardsHtml}
            </div>

            <div class="mt-4 lg:mt-5 flex flex-wrap items-center gap-3">
              <button
                type="button"
                data-action="open-howto"
                class="px-4 py-2 text-xs font-black tracking-[0.18em] uppercase border border-cyan-400/50 bg-slate-900/80 hover:bg-cyan-500/20 text-cyan-200 transition-colors cursor-pointer"
              >
                ⚡ KỸ NĂNG & CÁCH CHƠI
              </button>
              <span class="text-[11px] text-slate-400">
                Nhấn <b class="text-white">[ENTER]</b> hoặc Click thẻ chế độ để vào ngay
              </span>
            </div>
          </section>

          <!-- RIGHT COLUMN: LIVE SHOWCASE (HIDDEN < 768PX) -->
          <section
            id="menu-showcase-root"
            class="hidden md:flex items-center justify-center min-w-0"
          >
            ${renderShowcasePanel(focusedMode)}
          </section>
        </div>
      </main>

      ${renderArcadeFooterBar('↑ / ↓ Di chuyển • ENTER Chọn • ESC Quay lại')}
      ${showHowTo ? renderHowToModal() : ''}
    </div>`;
}

export function renderArcadeOnlineLobby(options: {
  snap: MatchSnapshot;
  isMuted: boolean;
  serverStatus: ServerStatus;
  joinCodeDraft: string;
  copiedCode: boolean;
}): string {
  const { snap, isMuted, serverStatus, joinCodeDraft, copiedCode } = options;
  const { online } = snap;
  const youChar = CHARACTERS[snap.playerCharacterId];
  const oppChar = online.opponentCharacterId ? CHARACTERS[online.opponentCharacterId] : null;
  const accentColor = '#ff007a';

  const charStrip = `
    <div class="p-3.5 bg-[#070913]/75 backdrop-blur-md border border-white/15 space-y-2">
      <div class="flex items-center justify-between gap-2 text-xs">
        <span class="font-black text-slate-300 uppercase tracking-widest">CHIẾN BINH ONLINE CỦA BẠN</span>
        <span class="font-display text-base tracking-wide" style="color:${youChar.primaryColor}">
          ${youChar.name} • ${youChar.title}
        </span>
      </div>
      <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
        ${CHARACTER_LIST.map((c) => {
          const active = c.id === snap.playerCharacterId;
          return `
            <button
              type="button"
              data-action="pick-char"
              data-side="LEFT"
              data-char="${c.id}"
              class="p-2 border-2 flex items-center gap-2 transition-all cursor-pointer ${
                active ? 'bg-slate-900/95 scale-[1.02]' : 'border-white/15 bg-black/50 hover:border-white/40'
              }"
              style="${active ? `border-color:${c.primaryColor}; box-shadow:0 0 16px ${c.primaryColor}55;` : ''}"
            >
              <div class="w-9 h-9 shrink-0">${renderCharacterPortraitSvg(c.id, 'w-full h-full')}</div>
              <div class="text-left min-w-0">
                <div class="font-display text-sm text-white leading-none">${c.name}</div>
                <div class="text-[10px] truncate mt-0.5" style="color:${c.primaryColor}">${c.title}</div>
              </div>
            </button>`;
        }).join('')}
      </div>
    </div>`;

  let modalBody = '';

  if (online.phase === 'DISCONNECTED') {
    modalBody = `
      <div class="p-6 bg-[#090d1f]/85 backdrop-blur-xl border-2 border-rose-500 shadow-[0_0_36px_rgba(244,63,94,0.35)] text-center space-y-4">
        <div class="font-display text-3xl text-rose-400 tracking-wide">MẤT KẾT NỐI ĐỐI THỦ</div>
        <p class="text-sm text-slate-300">${online.disconnectReason ?? 'Đối thủ đã thoát khỏi trận đấu.'}</p>
        <button
          type="button"
          data-action="back-menu"
          class="skew-hud px-8 py-3 bg-rose-600 text-white border-2 border-black font-display text-xl cursor-pointer hover:bg-rose-500"
        >
          <span class="unskew-hud block">QUAY VỀ MENU CHÍNH</span>
        </button>
      </div>`;
  } else if (online.phase === 'WAITING') {
    modalBody = `
      ${charStrip}
      <div class="p-5 md:p-6 bg-[#090d1f]/80 backdrop-blur-xl border-2 border-cyan-400/80 shadow-[0_0_40px_rgba(0,240,255,0.22)] text-center space-y-4">
        <div class="text-xs font-black tracking-[0.26em] text-cyan-300 uppercase">PHÒNG ĐẤU ĐÃ SẴN SÀNG</div>
        <div class="inline-flex flex-wrap items-center justify-center gap-3 px-5 py-3 bg-black/80 border-2 border-amber-400 shadow-[0_0_24px_rgba(255,184,0,0.22)]">
          <span class="font-display text-4xl md:text-5xl tracking-[0.28em] text-amber-300 pl-2">${online.roomCode}</span>
          <button
            type="button"
            data-action="copy-room-code"
            class="px-4 py-2 text-xs font-black tracking-wider border border-black transition-all cursor-pointer ${
              copiedCode
                ? 'bg-emerald-400 text-black shadow-[0_0_14px_rgba(52,211,153,0.75)]'
                : 'bg-amber-400 text-black hover:bg-amber-300'
            }"
          >
            ${copiedCode ? 'ĐÃ COPY!' : 'COPY MÃ'}
          </button>
        </div>
        <div class="flex items-center justify-center gap-2.5 text-sm text-slate-200">
          <span class="w-2.5 h-2.5 rounded-full bg-cyan-400 animate-ping"></span>
          <span>Đang chờ đối thủ nhập mã phòng...</span>
        </div>
        <button
          type="button"
          data-action="back-menu"
          class="px-5 py-2 text-xs font-black tracking-wider bg-slate-900/90 border border-white/20 text-slate-300 hover:border-rose-400 hover:text-white cursor-pointer"
        >
          HỦY PHÒNG & QUAY LẠI [ESC]
        </button>
      </div>`;
  } else if (online.phase === 'STARTING') {
    modalBody = `
      ${charStrip}
      <div class="p-5 md:p-6 bg-[#090d1f]/85 backdrop-blur-xl border-2 border-amber-400 shadow-[0_0_40px_rgba(255,184,0,0.25)] text-center space-y-3">
        <div class="text-xs font-black tracking-[0.25em] text-emerald-400 uppercase">
          ĐÃ GHÉP ĐỐI THỦ — PHÒNG ${online.roomCode}
        </div>
        <div class="flex items-center justify-center gap-6 my-2">
          <div class="flex flex-col items-center">
            <div class="w-20 h-24">${renderCharacterFighter({ characterId: youChar.id, side: 'LEFT', pose: 'idle', isLockedChoice: true, overdrive: 0 })}</div>
            <span class="font-display text-sm" style="color:${youChar.primaryColor}">BẠN: ${youChar.name}</span>
          </div>
          <span class="font-display text-5xl text-amber-300 drop-shadow-[0_0_16px_rgba(255,184,0,0.7)]">${online.lobbyCountdownSec}</span>
          <div class="flex flex-col items-center">
            <div class="w-20 h-24">${renderCharacterFighter({ characterId: (oppChar ?? CHARACTERS.NYX).id, side: 'RIGHT', pose: 'idle', isLockedChoice: true, overdrive: 0 })}</div>
            <span class="font-display text-sm" style="color:${(oppChar ?? CHARACTERS.NYX).primaryColor}">ĐỐI THỦ: ${(oppChar ?? CHARACTERS.NYX).name}</span>
          </div>
        </div>
        <div class="text-xs text-slate-300">Có thể đổi nhanh chiến binh phía trên trước khi vào trận!</div>
      </div>`;
  } else {
    modalBody = `
      ${charStrip}
      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div class="p-5 bg-[#090d1f]/75 backdrop-blur-xl border-2 border-cyan-400/75 shadow-[0_0_30px_rgba(0,240,255,0.16)] flex flex-col justify-between gap-4">
          <div>
            <div class="text-[10px] font-black tracking-[0.24em] text-cyan-300 uppercase mb-1">HOST A MATCH</div>
            <div class="font-display text-2xl text-white">TẠO PHÒNG MỚI</div>
            <p class="text-xs text-slate-300 mt-1.5 leading-relaxed">
              Sinh mã phòng 4 ký tự in hoa và gửi cho bạn bè để đấu 1v1 trực tuyến.
            </p>
          </div>
          <button
            type="button"
            data-action="create-room"
            class="skew-hud w-full py-3 bg-cyan-400 text-[#070913] border-2 border-black font-display text-xl tracking-wide hover:bg-cyan-300 shadow-[0_0_20px_rgba(0,240,255,0.4)] cursor-pointer"
          >
            <span class="unskew-hud block">TẠO PHÒNG NGAY</span>
          </button>
        </div>

        <div class="p-5 bg-[#090d1f]/75 backdrop-blur-xl border-2 border-[#ff007a]/75 shadow-[0_0_30px_rgba(255,0,122,0.18)] flex flex-col justify-between gap-4">
          <div>
            <div class="text-[10px] font-black tracking-[0.24em] text-pink-300 uppercase mb-1">JOIN ROOM CODE</div>
            <div class="font-display text-2xl text-white">VÀO PHÒNG BẠN BÈ</div>
            <input
              type="text"
              maxlength="4"
              value="${joinCodeDraft}"
              data-role="room-code-input"
              placeholder="VD: K9X2"
              class="mt-3 w-full px-4 py-2 bg-black/75 border-2 border-white/25 focus:border-pink-400 outline-none font-display text-2xl tracking-[0.32em] text-center text-white uppercase shadow-inner"
            />
          </div>
          <button
            type="button"
            data-action="join-room"
            class="skew-hud w-full py-3 bg-[#ff007a] text-white border-2 border-black font-display text-xl tracking-wide hover:bg-pink-500 shadow-[0_0_20px_rgba(255,0,122,0.4)] cursor-pointer"
          >
            <span class="unskew-hud block">VÀO PHÒNG [ENTER]</span>
          </button>
        </div>
      </div>`;
  }

  return `
    <div class="relative w-screen h-screen overflow-hidden flex flex-col justify-between text-white">
      ${renderCyberBackdrop(accentColor, 'rgba(255, 0, 122, 0.32)')}
      ${renderArcadeHeaderBar({ isMuted, serverStatus, showBackButton: true })}

      <main class="relative z-10 flex-1 max-w-4xl w-full mx-auto px-4 md:px-6 py-3 flex flex-col justify-center overflow-y-auto md:overflow-visible">
        <div class="w-full p-4 md:p-5 bg-[#0a0f22]/75 backdrop-blur-xl border border-white/20 shadow-[0_24px_70px_rgba(0,0,0,0.85)] space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
            <div>
              <div class="text-[10px] font-black tracking-[0.24em] text-pink-300 uppercase">SOCKET.IO AUTHORITATIVE LOBBY</div>
              <h2 class="font-display text-3xl md:text-4xl text-white leading-none mt-0.5">
                SẢNH CHỜ <span class="text-cyan-400">ONLINE 1v1</span>
              </h2>
            </div>
            <span class="px-2.5 py-1 text-[10px] font-black tracking-widest border border-cyan-400/40 bg-cyan-950/40 text-cyan-200">
              PORT 3001 • ANTI-PEEK SYNC
            </span>
          </div>

          ${
            online.errorMessage
              ? `<div class="p-2.5 bg-rose-950/90 border border-rose-500 text-rose-200 text-xs text-center font-bold">${online.errorMessage}</div>`
              : ''
          }

          ${modalBody}
        </div>
      </main>

      ${renderArcadeFooterBar('Click chọn Nhân vật • ENTER Vào phòng • ESC Quay lại Menu')}
    </div>`;
}

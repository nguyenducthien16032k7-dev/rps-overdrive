import type { BossId, FighterPose, Hand } from '../engine/types';

export function renderHandSvg(hand: Hand, className = 'w-10 h-10'): string {
  switch (hand) {
    case 'ROCK':
      return `
        <svg viewBox="0 0 64 64" class="${className}" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path d="M16 26L22 14H44L50 26L46 48L32 54L18 48L16 26Z" fill="#ff3b30" stroke="#09090f" stroke-width="4" stroke-linejoin="round"/>
          <path d="M22 22H42M24 30H40M20 38L32 43L44 38" stroke="#fff7ed" stroke-width="3.5" stroke-linecap="round"/>
          <path d="M26 14V26M34 14V26M41 16V26" stroke="#09090f" stroke-width="3" stroke-linecap="round"/>
        </svg>`;
    case 'PAPER':
      return `
        <svg viewBox="0 0 64 64" class="${className}" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path d="M16 12L40 8L50 20L44 54L18 52L16 12Z" fill="#ffd000" stroke="#09090f" stroke-width="4" stroke-linejoin="round"/>
          <path d="M24 22H40M24 31H39M24 40H35" stroke="#09090f" stroke-width="3.5" stroke-linecap="round"/>
          <path d="M39 8L40 21L50 20" fill="#fffbeb" stroke="#09090f" stroke-width="3" stroke-linejoin="round"/>
        </svg>`;
    case 'SCISSORS':
      return `
        <svg viewBox="0 0 64 64" class="${className}" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path d="M14 12L36 34L28 40L10 18L14 12Z" fill="#00f0ff" stroke="#09090f" stroke-width="3.5" stroke-linejoin="round"/>
          <path d="M50 12L28 34L36 40L54 18L50 12Z" fill="#e0faff" stroke="#09090f" stroke-width="3.5" stroke-linejoin="round"/>
          <circle cx="22" cy="47" r="7" fill="#ff1e42" stroke="#09090f" stroke-width="3.5"/>
          <circle cx="42" cy="47" r="7" fill="#ff1e42" stroke="#09090f" stroke-width="3.5"/>
        </svg>`;
  }
}

export function renderLockChainSvg(): string {
  return `
    <svg viewBox="0 0 64 64" class="w-11 h-11 drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)]" fill="none">
      <path d="M10 10L54 54M54 10L10 54" stroke="#ff1e42" stroke-width="5" stroke-linecap="round" stroke-dasharray="6 6"/>
      <rect x="19" y="27" width="26" height="22" rx="4" fill="#181825" stroke="#00f0ff" stroke-width="3.5"/>
      <path d="M24 27V20C24 15.5 27.5 12 32 12C36.5 12 40 15.5 40 20V27" stroke="#00f0ff" stroke-width="4" stroke-linecap="round"/>
      <circle cx="32" cy="37" r="3.5" fill="#ff1e42"/>
    </svg>`;
}

export function renderPlayerSvg(pose: FighterPose): string {
  const glowColor = pose === 'skill' ? '#ffd000' : pose === 'block' ? '#22d3ee' : '#ff1e42';
  return `
    <svg viewBox="0 0 240 280" class="w-full h-full drop-shadow-[0_12px_20px_rgba(0,0,0,0.85)]" fill="none">
      <!-- Dynamic aura slash -->
      <path d="M28 220L76 54L198 110L138 250Z" fill="${glowColor}" fill-opacity="0.14"/>
      <!-- Flowing crimson scarf -->
      <path d="M98 86L34 108L18 134L72 126L46 154L96 132Z" fill="#ff1e42" stroke="#09090f" stroke-width="5" stroke-linejoin="round"/>
      <!-- Torso armor -->
      <path d="M84 96L152 92L166 174L92 182Z" fill="#181b2a" stroke="#09090f" stroke-width="5" stroke-linejoin="round"/>
      <path d="M98 104L142 102L134 148L104 148Z" fill="#f8fafc" stroke="#09090f" stroke-width="4"/>
      <path d="M112 114L132 114L124 138Z" fill="#00f0ff"/>
      <!-- Legs -->
      <path d="M96 180L74 264H104L122 196Z" fill="#11131e" stroke="#09090f" stroke-width="5" stroke-linejoin="round"/>
      <path d="M132 178L158 264H186L156 174Z" fill="#1e2235" stroke="#09090f" stroke-width="5" stroke-linejoin="round"/>
      <!-- Head & spiked anime silhouette -->
      <path d="M96 48L130 30L156 48L148 88L106 88Z" fill="#f8fafc" stroke="#09090f" stroke-width="5" stroke-linejoin="round"/>
      <path d="M84 52L116 14L142 32L170 24L154 58L114 48Z" fill="#0f172a" stroke="#09090f" stroke-width="4.5" stroke-linejoin="round"/>
      <!-- Glowing visor eye -->
      <path d="M122 60L154 56L146 68L124 68Z" fill="#00f0ff" stroke="#09090f" stroke-width="2.5"/>
      <!-- Lead striker gauntlet -->
      <path d="M144 108L208 118L216 144L172 152L142 132Z" fill="#ff1e42" stroke="#09090f" stroke-width="5" stroke-linejoin="round"/>
      <path d="M188 116L212 122L208 142L184 142Z" fill="#ffd000" stroke="#09090f" stroke-width="3.5"/>
      ${
        pose === 'block'
          ? '<polygon points="186,52 224,96 224,184 186,228 164,184 164,96" fill="#22d3ee" fill-opacity="0.28" stroke="#ffd000" stroke-width="4"/>'
          : ''
      }
    </svg>`;
}

export function renderBossSvg(bossId: BossId, pose: FighterPose): string {
  if (bossId === 'IRON_FIST') {
    const coreGlow = pose === 'skill' ? '#ffd000' : '#ff3b30';
    return `
      <svg viewBox="0 0 260 280" class="w-full h-full drop-shadow-[0_12px_20px_rgba(0,0,0,0.85)]" fill="none">
        <path d="M40 220L90 42L224 88L198 250Z" fill="#ff2e4c" fill-opacity="0.16"/>
        <!-- Heavy shoulder pauldrons & torso -->
        <path d="M74 88L128 66L196 80L214 156L84 176Z" fill="#2b121b" stroke="#09090f" stroke-width="5.5" stroke-linejoin="round"/>
        <path d="M168 62L232 76L216 126L172 110Z" fill="#ff2e4c" stroke="#09090f" stroke-width="5" stroke-linejoin="round"/>
        <!-- Furnace core -->
        <polygon points="118,108 152,102 162,136 126,146" fill="${coreGlow}" stroke="#09090f" stroke-width="4"/>
        <!-- Legs -->
        <path d="M98 174L84 264H124L134 182Z" fill="#1b0e14" stroke="#09090f" stroke-width="5"/>
        <path d="M148 170L168 264H208L182 164Z" fill="#3a1622" stroke="#09090f" stroke-width="5"/>
        <!-- Mecha head -->
        <path d="M96 42L144 34L158 76L106 82Z" fill="#451a26" stroke="#09090f" stroke-width="5"/>
        <path d="M96 54L128 52L122 66L98 64Z" fill="#ffd000"/>
        <!-- Oversized hydraulic fist -->
        <path d="M22 104L94 96L108 154L36 164L16 134Z" fill="#ff2e4c" stroke="#09090f" stroke-width="5.5" stroke-linejoin="round"/>
        <path d="M24 114H56M24 134H58M28 150H58" stroke="#ffd000" stroke-width="4" stroke-linecap="round"/>
        ${
          pose === 'block'
            ? '<polygon points="44,58 76,96 76,184 44,220 24,184 24,96" fill="#ffd000" fill-opacity="0.24" stroke="#ffd000" stroke-width="4"/>'
            : ''
        }
      </svg>`;
  }

  // PHANTOM BLADE
  const bladeGlow = pose === 'skill' ? '#f472b6' : '#00f0ff';
  return `
    <svg viewBox="0 0 260 280" class="w-full h-full drop-shadow-[0_12px_20px_rgba(0,0,0,0.85)]" fill="none">
      <path d="M60 230L128 32L232 106L180 250Z" fill="#00f0ff" fill-opacity="0.14"/>
      <!-- Twin energy katana behind/front -->
      <path d="M26 76L156 124L148 134L18 82Z" fill="${bladeGlow}" stroke="#09090f" stroke-width="4"/>
      <path d="M44 196L176 112L184 122L54 206Z" fill="#a855f7" stroke="#09090f" stroke-width="4"/>
      <!-- Razor scarf -->
      <path d="M148 76L228 54L244 82L184 102L236 114L172 122Z" fill="#a855f7" stroke="#09090f" stroke-width="4.5" stroke-linejoin="round"/>
      <!-- Sleek assassin torso -->
      <path d="M104 86L164 82L152 174L98 170Z" fill="#0f172a" stroke="#09090f" stroke-width="5" stroke-linejoin="round"/>
      <path d="M114 98L148 96L134 144Z" fill="#00f0ff" fill-opacity="0.85"/>
      <!-- Legs -->
      <path d="M102 170L72 264H102L126 184Z" fill="#090d1a" stroke="#09090f" stroke-width="5"/>
      <path d="M134 172L158 264H188L154 168Z" fill="#1e1b4b" stroke="#09090f" stroke-width="5"/>
      <!-- Cyber mask head -->
      <path d="M104 42L144 26L164 56L150 86L108 82Z" fill="#1e293b" stroke="#09090f" stroke-width="5" stroke-linejoin="round"/>
      <path d="M102 52L134 48L130 60L106 60Z" fill="#00f0ff"/>
      <path d="M106 66L146 66L142 82L112 80Z" fill="#0f172a" stroke="#00f0ff" stroke-width="2.5"/>
    </svg>`;
}

export function renderPlayer2Svg(pose: FighterPose): string {
  const glowColor = pose === 'skill' ? '#ffd000' : pose === 'block' ? '#22d3ee' : '#a855f7';
  return `
    <svg viewBox="0 0 240 280" class="w-full h-full drop-shadow-[0_12px_20px_rgba(0,0,0,0.85)]" fill="none">
      <path d="M212 220L164 54L42 110L102 250Z" fill="${glowColor}" fill-opacity="0.16"/>
      <!-- Flowing neon-violet cape -->
      <path d="M142 86L206 108L222 134L168 126L194 154L144 132Z" fill="#a855f7" stroke="#09090f" stroke-width="5" stroke-linejoin="round"/>
      <!-- Torso armor -->
      <path d="M156 96L88 92L74 174L148 182Z" fill="#1e1b3a" stroke="#09090f" stroke-width="5" stroke-linejoin="round"/>
      <path d="M142 104L98 102L106 148L136 148Z" fill="#f8fafc" stroke="#09090f" stroke-width="4"/>
      <path d="M128 114L108 114L116 138Z" fill="#f59e0b"/>
      <!-- Legs -->
      <path d="M144 180L166 264H136L118 196Z" fill="#131026" stroke="#09090f" stroke-width="5" stroke-linejoin="round"/>
      <path d="M108 178L82 264H54L84 174Z" fill="#29204a" stroke="#09090f" stroke-width="5" stroke-linejoin="round"/>
      <!-- Head & spiked anime silhouette -->
      <path d="M144 48L110 30L84 48L92 88L134 88Z" fill="#f8fafc" stroke="#09090f" stroke-width="5" stroke-linejoin="round"/>
      <path d="M156 52L124 14L98 32L70 24L86 58L126 48Z" fill="#1e1b4b" stroke="#09090f" stroke-width="4.5" stroke-linejoin="round"/>
      <!-- Glowing amber visor -->
      <path d="M118 60L86 56L94 68L116 68Z" fill="#f59e0b" stroke="#09090f" stroke-width="2.5"/>
      <!-- Lead striker gauntlet -->
      <path d="M96 108L32 118L24 144L68 152L98 132Z" fill="#a855f7" stroke="#09090f" stroke-width="5" stroke-linejoin="round"/>
      <path d="M52 116L28 122L32 142L56 142Z" fill="#ffd000" stroke="#09090f" stroke-width="3.5"/>
      ${
        pose === 'block'
          ? '<polygon points="54,52 16,96 16,184 54,228 76,184 76,96" fill="#a855f7" fill-opacity="0.28" stroke="#ffd000" stroke-width="4"/>'
          : ''
      }
    </svg>`;
}

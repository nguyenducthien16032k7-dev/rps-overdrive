import { CHARACTERS, type CharacterId } from '../shared/characters';
import type { FighterPose } from '../shared/rules';

export type CharacterAnimState = 'IDLE' | 'LOCKED' | 'ATTACK' | 'HIT' | 'OVERDRIVE';

export interface CharacterFighterProps {
  characterId: CharacterId;
  side: 'LEFT' | 'RIGHT';
  pose: FighterPose;
  isLockedChoice: boolean;
  overdrive: number;
}

export function deriveCharacterAnimState(
  pose: FighterPose,
  isLockedChoice: boolean,
  overdrive: number,
): CharacterAnimState {
  if (pose === 'hit') return 'HIT';
  if (pose === 'attack' || pose === 'skill' || pose === 'clash') return 'ATTACK';
  if (isLockedChoice || pose === 'block') return 'LOCKED';
  if (overdrive >= 50) return 'OVERDRIVE';
  return 'IDLE';
}

function renderCharacterSvgBody(
  characterId: CharacterId,
  animState: CharacterAnimState,
  overdrive: number,
): string {
  const c = CHARACTERS[characterId];
  const isLocked = animState === 'LOCKED';
  const isAttack = animState === 'ATTACK';
  const isOverdrive = overdrive >= 50;
  const strokeGlow = isLocked
    ? `drop-shadow(0 0 12px ${c.primaryColor}) drop-shadow(0 0 4px #ffffff)`
    : isOverdrive
      ? `drop-shadow(0 0 10px ${c.auraColor})`
      : 'drop-shadow(0 12px 18px rgba(0,0,0,0.85))';

  // Motion streak lines behind fighter when attacking
  const motionStreaks = isAttack
    ? `
      <g opacity="0.9">
        <path d="M-24 68 H68" stroke="${c.primaryColor}" stroke-width="5" stroke-linecap="round"/>
        <path d="M-36 112 H54" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round"/>
        <path d="M-18 156 H76" stroke="${c.auraColor}" stroke-width="4.5" stroke-linecap="round"/>
        <path d="M-28 202 H60" stroke="${c.primaryColor}" stroke-width="3" stroke-linecap="round"/>
      </g>`
    : '';

  if (characterId === 'KAZE') {
    // KAZE (Cyber Striker) - #00f0ff Neon Cyan tech-ninja with glowing visor & plasma gauntlet
    return `
      <svg viewBox="0 0 240 280" class="w-full h-full overflow-visible" style="filter:${strokeGlow}" fill="none">
        ${motionStreaks}
        <!-- Flowing Cyber Scarf -->
        <path d="M102 82 L24 96 L8 124 L68 118 L34 148 L96 126 Z" fill="${c.primaryColor}" stroke="#07070c" stroke-width="4.5" stroke-linejoin="round"/>
        <path d="M96 92 L46 106 L34 118 L86 110 Z" fill="#0f172a" opacity="0.7"/>
        <!-- Back Plasma Dagger Wing -->
        <path d="M68 114 L26 62 L44 54 L92 104 Z" fill="${c.auraColor}" stroke="#07070c" stroke-width="3.5"/>
        <!-- Torso & Shoulder Plates -->
        <path d="M84 94 L152 88 L164 172 L92 178 Z" fill="#111827" stroke="#07070c" stroke-width="5" stroke-linejoin="round"/>
        <path d="M76 92 L114 82 L118 112 L80 118 Z" fill="${c.primaryColor}" stroke="#07070c" stroke-width="4"/>
        <path d="M132 86 L168 94 L162 118 L132 110 Z" fill="#1e293b" stroke="#07070c" stroke-width="4"/>
        <!-- Chest Core -->
        <polygon points="116,112 140,112 128,140" fill="${c.primaryColor}" stroke="#07070c" stroke-width="3" class="anim-eye-pulse"/>
        <!-- Legs -->
        <path d="M94 176 L68 264 H98 L120 194 Z" fill="#0b1120" stroke="#07070c" stroke-width="5" stroke-linejoin="round"/>
        <path d="M132 174 L160 264 H192 L156 172 Z" fill="#1e293b" stroke="#07070c" stroke-width="5" stroke-linejoin="round"/>
        <path d="M148 214 L170 214" stroke="${c.primaryColor}" stroke-width="4"/>
        <!-- Cyber Ninja Helmet & Spiked Hair -->
        <path d="M96 46 L132 28 L158 48 L148 86 L104 86 Z" fill="#e2e8f0" stroke="#07070c" stroke-width="5" stroke-linejoin="round"/>
        <path d="M80 48 L114 12 L140 30 L172 20 L154 56 L112 46 Z" fill="#090d16" stroke="#07070c" stroke-width="4.5" stroke-linejoin="round"/>
        <!-- Glowing Cyan Visor -->
        <path d="M120 56 L156 52 L148 68 L122 68 Z" fill="${c.primaryColor}" stroke="#07070c" stroke-width="2.5" class="anim-eye-pulse"/>
        <!-- Striker Gauntlet + Energy Blade -->
        <path d="M142 106 L204 114 L214 140 L170 148 L140 128 Z" fill="#1e293b" stroke="#07070c" stroke-width="4.5" stroke-linejoin="round"/>
        <path d="M188 118 L234 110 L214 138 L186 138 Z" fill="${c.primaryColor}" stroke="#07070c" stroke-width="3.5"/>
      </svg>`;
  }

  if (characterId === 'VULCAN') {
    // VULCAN (Titan Breaker) - #ff3b00 Red-Orange Heavy Mech Armor, Broad Pauldrons, Jet Fist
    return `
      <svg viewBox="0 0 240 280" class="w-full h-full overflow-visible" style="filter:${strokeGlow}" fill="none">
        ${motionStreaks}
        <!-- Rear Jet Exhaust Fins -->
        <path d="M56 76 L24 54 L36 104 L68 110 Z" fill="#ff9500" stroke="#07070c" stroke-width="4"/>
        <!-- Massive Broad Pauldrons & Heavy Torso -->
        <path d="M64 86 L124 66 L192 80 L182 174 L76 176 Z" fill="#2b1116" stroke="#07070c" stroke-width="5.5" stroke-linejoin="round"/>
        <path d="M46 72 L106 60 L108 118 L50 126 Z" fill="${c.primaryColor}" stroke="#07070c" stroke-width="5" stroke-linejoin="round"/>
        <path d="M146 66 L208 78 L196 124 L148 112 Z" fill="${c.primaryColor}" stroke="#07070c" stroke-width="5" stroke-linejoin="round"/>
        <!-- Pressurized Furnace Core -->
        <polygon points="108,104 152,102 160,138 114,146" fill="#ffd000" stroke="#07070c" stroke-width="4" class="anim-eye-pulse"/>
        <path d="M120 116 H148" stroke="${c.primaryColor}" stroke-width="4"/>
        <!-- Heavy Armored Legs -->
        <path d="M84 174 L68 264 H112 L124 182 Z" fill="#1c0b0e" stroke="#07070c" stroke-width="5" stroke-linejoin="round"/>
        <path d="M136 174 L156 264 H202 L176 170 Z" fill="#3a141c" stroke="#07070c" stroke-width="5" stroke-linejoin="round"/>
        <!-- Heavy Mech Helm & Glowing Slit Visor -->
        <path d="M96 36 L148 28 L162 74 L104 80 Z" fill="#3f1720" stroke="#07070c" stroke-width="5" stroke-linejoin="round"/>
        <path d="M114 48 L158 46 L152 62 L116 62 Z" fill="${c.coreColor}" stroke="#07070c" stroke-width="2.5" class="anim-eye-pulse"/>
        <!-- Oversized Jet-Fist Gauntlet -->
        <path d="M138 112 L222 106 L232 152 L162 164 L136 138 Z" fill="${c.primaryColor}" stroke="#07070c" stroke-width="5.5" stroke-linejoin="round"/>
        <path d="M196 116 H224 M196 132 H226 M192 146 H220" stroke="#ffd000" stroke-width="4" stroke-linecap="round"/>
      </svg>`;
  }

  if (characterId === 'NYX') {
    // NYX (Phantom Edge) - #d900ff Magenta Tech Cloak, Sleek Assassin Silhouette
    return `
      <svg viewBox="0 0 240 280" class="w-full h-full overflow-visible" style="filter:${strokeGlow}" fill="none">
        ${motionStreaks}
        <!-- Flowing High-Tech Cloak & Split Tails -->
        <path d="M98 78 L18 112 L40 162 L12 198 L76 178 L110 144 Z" fill="#2e1065" stroke="#07070c" stroke-width="4.5" stroke-linejoin="round"/>
        <path d="M98 84 L32 114 L56 144 L96 122 Z" fill="${c.primaryColor}" opacity="0.75"/>
        <!-- Sleek Assassin Body -->
        <path d="M92 90 L146 86 L140 176 L88 172 Z" fill="#130b24" stroke="#07070c" stroke-width="5" stroke-linejoin="round"/>
        <path d="M104 98 L138 96 L124 146 Z" fill="${c.primaryColor}" stroke="#07070c" stroke-width="3" class="anim-eye-pulse"/>
        <!-- High-Collar Shoulder Guard -->
        <path d="M78 86 L106 62 L120 96 L82 104 Z" fill="${c.primaryColor}" stroke="#07070c" stroke-width="4"/>
        <!-- Agile Legs -->
        <path d="M92 172 L64 264 H92 L116 188 Z" fill="#090514" stroke="#07070c" stroke-width="5" stroke-linejoin="round"/>
        <path d="M120 174 L154 264 H182 L144 170 Z" fill="#1e1b4b" stroke="#07070c" stroke-width="5" stroke-linejoin="round"/>
        <!-- Hooded Cyber Mask & Magenta Eyes -->
        <path d="M96 40 L138 22 L162 52 L146 86 L100 82 Z" fill="#1e1035" stroke="#07070c" stroke-width="5" stroke-linejoin="round"/>
        <path d="M122 54 L156 46 L146 62 L124 62 Z" fill="${c.primaryColor}" stroke="#07070c" stroke-width="2" class="anim-eye-pulse"/>
        <!-- Twin Neon Phantom Blades -->
        <path d="M138 112 L226 84 L218 102 L144 128 Z" fill="${c.primaryColor}" stroke="#07070c" stroke-width="4"/>
        <path d="M134 128 L216 156 L204 168 L132 140 Z" fill="#00f0ff" stroke="#07070c" stroke-width="3.5"/>
      </svg>`;
  }

  // AUREUS (Chrono Prime) - #ffd000 Gold Warrior of Light with Sacred Chrono Halo Ring
  return `
    <svg viewBox="0 0 240 280" class="w-full h-full overflow-visible" style="filter:${strokeGlow}" fill="none">
      ${motionStreaks}
      <!-- Sacred Chrono Halo Ring Behind Back -->
      <circle cx="116" cy="112" r="74" stroke="${c.primaryColor}" stroke-width="6" stroke-dasharray="18 8" opacity="0.9"/>
      <circle cx="116" cy="112" r="58" stroke="#fffbeb" stroke-width="2.5" opacity="0.65"/>
      <!-- Winged Royal Cape -->
      <path d="M92 84 L22 72 L42 132 L18 176 L88 150 Z" fill="#b45309" stroke="#07070c" stroke-width="4.5" stroke-linejoin="round"/>
      <!-- Paladin Armor Torso -->
      <path d="M88 90 L152 88 L158 174 L92 178 Z" fill="#1f1a0d" stroke="#07070c" stroke-width="5" stroke-linejoin="round"/>
      <path d="M74 84 L116 74 L120 112 L78 114 Z" fill="${c.primaryColor}" stroke="#07070c" stroke-width="4"/>
      <path d="M130 78 L174 86 L166 114 L130 108 Z" fill="${c.primaryColor}" stroke="#07070c" stroke-width="4"/>
      <!-- Solar Core -->
      <polygon points="124,104 142,126 124,148 106,126" fill="#fffbeb" stroke="#07070c" stroke-width="3.5" class="anim-eye-pulse"/>
      <!-- Legs -->
      <path d="M96 176 L74 264 H104 L122 194 Z" fill="#171206" stroke="#07070c" stroke-width="5" stroke-linejoin="round"/>
      <path d="M132 174 L158 264 H188 L156 172 Z" fill="#3b2f0b" stroke="#07070c" stroke-width="5" stroke-linejoin="round"/>
      <!-- Crowned Chrono Helm -->
      <path d="M96 42 L134 22 L160 44 L148 86 L104 86 Z" fill="#fffbeb" stroke="#07070c" stroke-width="5" stroke-linejoin="round"/>
      <path d="M88 38 L118 8 L138 26 L168 12 L152 46 Z" fill="${c.primaryColor}" stroke="#07070c" stroke-width="4"/>
      <path d="M122 54 L156 52 L148 66 L124 66 Z" fill="${c.primaryColor}" stroke="#07070c" stroke-width="2.5" class="anim-eye-pulse"/>
      <!-- Chrono Spear / Gauntlet -->
      <path d="M142 108 L210 114 L204 144 L142 134 Z" fill="${c.primaryColor}" stroke="#07070c" stroke-width="4.5"/>
      <polygon points="196,102 238,126 196,150" fill="#fffbeb" stroke="#07070c" stroke-width="3.5"/>
    </svg>`;
}

export function renderCharacterPortraitSvg(
  characterId: CharacterId,
  className = 'w-20 h-20',
): string {
  const char = CHARACTERS[characterId];
  const svg = renderCharacterSvgBody(characterId, 'IDLE', 0);
  if (char.avatarUrl) {
    return `
      <div class="relative ${className}">
        <img src="${char.avatarUrl}" alt="${char.name}" class="w-full h-full object-cover" onerror="this.style.display='none';this.nextElementSibling.style.display='block';" />
        <div class="w-full h-full hidden">${svg}</div>
      </div>`;
  }
  return `<div class="${className}">${svg}</div>`;
}

export function renderCharacterFighter(props: CharacterFighterProps): string {
  const { characterId, side, pose, isLockedChoice, overdrive } = props;
  const char = CHARACTERS[characterId];
  const animState = deriveCharacterAnimState(pose, isLockedChoice, overdrive);
  const isLeft = side === 'LEFT';

  let animClass = 'anim-idle';
  if (animState === 'HIT') {
    animClass = isLeft ? 'anim-hit-left' : 'anim-hit-right';
  } else if (animState === 'ATTACK') {
    if (pose === 'clash') {
      animClass = isLeft ? 'anim-clash-left' : 'anim-clash-right';
    } else {
      animClass = isLeft ? 'anim-lunge-left' : 'anim-lunge-right';
    }
  } else if (animState === 'LOCKED') {
    animClass = 'anim-locked-stance';
  }

  // Rising Overdrive Aura when overdrive >= 50% (stronger at 100%)
  const showAura = overdrive >= 50;
  const auraStrong = overdrive >= 100;
  const auraMarkup = showAura
    ? `
      <div class="pointer-events-none absolute -inset-4 flex items-end justify-center">
        <div class="w-full h-4/5 rounded-full blur-md anim-overdrive-aura" style="background: radial-gradient(circle, ${char.auraColor}66 0%, transparent 72%);"></div>
        ${
          auraStrong
            ? `<div class="absolute inset-x-2 bottom-2 h-full rounded-full border-2 anim-overdrive-aura" style="border-color:${char.primaryColor}; animation-delay: 0.35s;"></div>`
            : ''
        }
      </div>`
    : '';

  const mirrorStyle = isLeft ? '' : 'transform: scaleX(-1);';
  const bodyHtml = char.avatarUrl
    ? `<img src="${char.avatarUrl}" alt="${char.name}" class="w-full h-full object-contain" onerror="this.style.display='none';this.nextElementSibling.style.display='block';" /><div class="w-full h-full hidden">${renderCharacterSvgBody(characterId, animState, overdrive)}</div>`
    : renderCharacterSvgBody(characterId, animState, overdrive);

  return `
    <div class="relative w-full h-full ${animClass}" data-char-state="${animState}">
      ${auraMarkup}
      <div class="absolute -bottom-2 inset-x-6 h-4 blur-md rounded-full" style="background:${char.primaryColor}55"></div>
      <div class="w-full h-full" style="${mirrorStyle}">
        ${bodyHtml}
      </div>
    </div>`;
}

export function renderSkillCutInOverlay(
  characterId: CharacterId,
  skillName: string,
  side: 'LEFT' | 'RIGHT',
): string {
  const char = CHARACTERS[characterId];
  const mirror = side === 'RIGHT' ? 'transform: scaleX(-1);' : '';
  return `
    <div
      class="anim-skill-cutin w-[130vw] h-36 md:h-44 border-y-4 border-black shadow-[0_14px_45px_rgba(0,0,0,0.9)] flex items-center justify-center relative overflow-hidden"
      style="background: linear-gradient(95deg, #09090f 0%, ${char.secondaryColor} 30%, ${char.primaryColor} 78%, #09090f 100%);"
    >
      <div class="absolute inset-0 bg-speedlines opacity-55"></div>
      <div class="relative z-10 flex items-center gap-6 px-8 max-w-5xl w-full justify-center">
        <div class="w-28 h-28 md:w-36 md:h-36 shrink-0 bg-black/50 border-2 border-white/80 p-1 overflow-hidden shadow-[6px_6px_0_#000]" style="${mirror}">
          ${renderCharacterPortraitSvg(characterId, 'w-full h-full scale-125 translate-y-2')}
        </div>
        <div class="text-left">
          <div class="text-xs md:text-sm font-black tracking-[0.28em] uppercase text-white/90">
            ${char.name} • ${char.title}
          </div>
          <div class="font-display text-4xl md:text-6xl uppercase manga-stroke text-white leading-none mt-1">
            ${skillName}
          </div>
        </div>
      </div>
    </div>`;
}

export type CharacterId = 'KAZE' | 'VULCAN' | 'NYX' | 'AUREUS';

export interface CharacterDefinition {
  id: CharacterId;
  name: string;
  title: string;
  archetype: string;
  primaryColor: string;
  secondaryColor: string;
  auraColor: string;
  coreColor: string;
  tagline: string;
  avatarUrl?: string;
}

export const CHARACTERS: Record<CharacterId, CharacterDefinition> = {
  KAZE: {
    id: 'KAZE',
    name: 'KAZE',
    title: 'Cyber Striker',
    archetype: 'Xung Kích Tốc Độ',
    primaryColor: '#00f0ff',
    secondaryColor: '#0f172a',
    auraColor: '#22d3ee',
    coreColor: '#ffffff',
    tagline: 'Lưỡi gió điện từ cắt đôi mọi phòng tuyến trong chớp mắt.',
  },
  VULCAN: {
    id: 'VULCAN',
    name: 'VULCAN',
    title: 'Titan Breaker',
    archetype: 'Giáp Nặng Phản Lực',
    primaryColor: '#ff3b00',
    secondaryColor: '#2b1015',
    auraColor: '#ff6a00',
    coreColor: '#ffd000',
    tagline: 'Lò phản ứng quá tải — một quyền san phẳng chiến trường.',
  },
  NYX: {
    id: 'NYX',
    name: 'NYX',
    title: 'Phantom Edge',
    archetype: 'Sát Thủ Ảo Ảnh',
    primaryColor: '#d900ff',
    secondaryColor: '#1e1035',
    auraColor: '#f0abfc',
    coreColor: '#00f0ff',
    tagline: 'Bóng đêm tím thẫm ẩn giấu sát khí lạnh người.',
  },
  AUREUS: {
    id: 'AUREUS',
    name: 'AUREUS',
    title: 'Chrono Prime',
    archetype: 'Chiến Binh Ánh Sáng',
    primaryColor: '#ffd000',
    secondaryColor: '#271e08',
    auraColor: '#fde047',
    coreColor: '#fffbeb',
    tagline: 'Hào quang vĩnh hằng xoay chuyển dòng chảy thời không.',
  },
};

export const CHARACTER_LIST: readonly CharacterDefinition[] = [
  CHARACTERS.KAZE,
  CHARACTERS.VULCAN,
  CHARACTERS.NYX,
  CHARACTERS.AUREUS,
];

export function pickDifferentCharacter(
  excludeId: CharacterId,
  preferredId?: CharacterId,
): CharacterId {
  if (preferredId && preferredId !== excludeId) return preferredId;
  const pool = CHARACTER_LIST.filter((c) => c.id !== excludeId);
  return pool[Math.floor(Math.random() * pool.length)].id;
}

import type { BossId } from '../engine/types';

export interface BossProfile {
  id: BossId;
  name: string;
  vnTitle: string;
  archetype: string;
  difficulty: string;
  primaryColor: string;
  secondaryColor: string;
  passiveSummary: string;
  introQuote: string;
  tells: {
    default: string[];
    afterLoss: string[];
    afterClash: string[];
    skillReady: string[];
    lowHp: string[];
  };
}

export const BOSS_PROFILES: Record<BossId, BossProfile> = {
  IRON_FIST: {
    id: 'IRON_FIST',
    name: 'IRON FIST',
    vnTitle: 'THIẾT QUYỀN',
    archetype: 'Cận Chiến Cuồng Nộ',
    difficulty: '★★☆',
    primaryColor: '#ff2e4c',
    secondaryColor: '#ff9500',
    passiveSummary:
      '70% tỉ lệ tung BÚA ngay sau khi vừa bị thua. Ưu tiên kích hoạt Thiên Thạch Thiết Quyền khi đủ 50% Nộ.',
    introQuote: 'Nắm đấm thép này sẽ nghiền nát mọi chiêu trò của ngươi!',
    tells: {
      default: [
        'Khởi động lò phản ứng... chuẩn bị đón đòn!',
        'Đừng đứng đực ra đó, chọn tay đi!',
        'Nhịp tim mày đang loạn lên rồi kìa.',
      ],
      afterLoss: [
        'Tch! Đau đấy... Lần này tao dồn toàn lực vào NẮM ĐẤM!',
        'Không có chuyện thua hai lần! Cảm nhận sức nặng đi!',
        'Găng tay đang quá nhiệt — BÚA SẮT XUẤT KÍCH!',
      ],
      afterClash: [
        'Tia lửa đẹp đấy! Nhưng lực tay tao vẫn trên cơ!',
        'Hòa à? Càng đánh tao càng hăng!',
      ],
      skillReady: [
        'Nộ đã đầy! Coi chừng mặt đất rung chuyển!',
        'Thiên Thạch đang nạp đạn... 50% Overdrive sẵn sàng!',
      ],
      lowHp: [
        'Khá lắm... Nhưng giáp tao chưa vỡ đâu!',
        'Còn thở là còn đấm!',
      ],
    },
  },
  PHANTOM_BLADE: {
    id: 'PHANTOM_BLADE',
    name: 'PHANTOM BLADE',
    vnTitle: 'ẢO ẢNH',
    archetype: 'Sát Thủ Đọc Vị',
    difficulty: '★★★',
    primaryColor: '#00f0ff',
    secondaryColor: '#a855f7',
    passiveSummary:
      'Ưu tiên tung KÉO sau các pha Clash và gần như luôn bật Skill ngay khi chạm ngưỡng 50% Nộ.',
    introQuote: 'Tốc độ của thanh kiếm nhanh hơn cả suy nghĩ của ngươi.',
    tells: {
      default: [
        'Ta đã nhìn thấy nhịp thở tiếp theo của ngươi.',
        'Mọi lựa chọn đều nằm trong tính toán.',
        'Khoảng trống lộ ra rồi...',
      ],
      afterLoss: [
        'Thú vị. Ngươi vừa phá được một ảo ảnh thôi.',
        'Sai số nhỏ. Ta sẽ cắt đứt nhịp của ngươi ngay.',
      ],
      afterClash: [
        'Sau tia lửa Clash... lưỡi KÉO mới là thứ kết liễu!',
        'Đấu kiếm sau va chạm là sở trường của ta!',
        'Ngươi nghĩ ta sẽ đổi bài sau khi Hòa sao?',
      ],
      skillReady: [
        '50% Nộ... Song Nhận đã ra khỏi vỏ!',
        'Chuẩn bị bị khóa mạch đi là vừa.',
      ],
      lowHp: [
        'Áp lực thật đấy... Nhưng sát chiêu vẫn còn nguyên!',
        'Chỉ một nhát cắt chí mạng nữa thôi.',
      ],
    },
  },
};

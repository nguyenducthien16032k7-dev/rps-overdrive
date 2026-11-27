import { HAND_LABELS } from '../engine/constants';
import type { MatchSnapshot } from '../engine/types';

export function updateTimerHud(root: HTMLElement, snap: MatchSnapshot): void {
  const timerLabel = root.querySelector<HTMLElement>('[data-timer-text]');
  const timerBar = root.querySelector<HTMLElement>('[data-timer-bar]');
  const timerSub = root.querySelector<HTMLElement>('[data-timer-sub]');

  if (snap.state === 'BULLET_TIME') {
    const sec = (snap.bulletTimeRemainingMs / 1000).toFixed(2);
    const pct = Math.max(0, Math.min(100, (snap.bulletTimeRemainingMs / snap.bulletTimeTotalMs) * 100));
    if (timerLabel) {
      timerLabel.textContent = `${sec}s`;
      timerLabel.className = 'font-display text-4xl md:text-5xl text-cyan-300 drop-shadow-[0_0_12px_rgba(0,240,255,0.9)]';
    }
    if (timerBar) {
      timerBar.style.width = `${pct}%`;
      timerBar.className = 'h-full bg-gradient-to-r from-cyan-400 via-fuchsia-400 to-purple-500 transition-none';
    }
    if (timerSub) {
      timerSub.textContent = 'BULLET-TIME';
    }
    const btBar = root.querySelector<HTMLElement>('[data-bt-bar]');
    const btText = root.querySelector<HTMLElement>('[data-bt-text]');
    if (btBar && btText) {
      btBar.style.width = `${pct}%`;
      if (snap.online.opponentFrozenBulletTime) {
        btText.textContent = `THỜI GIAN BỊ ĐÓNG BĂNG! ${(snap.bulletTimeRemainingMs / 1000).toFixed(2)}s`;
      } else if (snap.mode === 'PVP_LOCAL') {
        const who = snap.bulletTimeActor === 'LEFT' ? 'P1 (A/S/D)' : 'P2 (J/K/L)';
        const targetHand =
          snap.bulletTimeActor === 'LEFT' ? snap.bossHand : snap.playerHand;
        btText.textContent = `${who} ĐỔI TAY NGAY! ${(snap.bulletTimeRemainingMs / 1000).toFixed(2)}s — ĐỐI THỦ RA: ${
          targetHand ? HAND_LABELS[targetHand].vi : ''
        }`;
      } else {
        btText.textContent = `ĐỔI TAY NGAY! ${(snap.bulletTimeRemainingMs / 1000).toFixed(2)}s — ĐỐI THỦ RA: ${
          snap.bossHand ? HAND_LABELS[snap.bossHand].vi : ''
        }`;
      }
    }
    return;
  }

  const sec = (snap.countdownRemainingMs / 1000).toFixed(1);
  const pct = Math.max(0, Math.min(100, (snap.countdownRemainingMs / snap.countdownTotalMs) * 100));
  const urgent = snap.countdownRemainingMs <= 1500 && snap.state === 'COUNTDOWN';

  if (timerLabel) {
    timerLabel.textContent = snap.state === 'COUNTDOWN' ? `${sec}s` : snap.state === 'LOCKED' ? 'LOCK!' : 'CLASH';
    timerLabel.className = urgent
      ? 'font-display text-4xl md:text-5xl text-rose-500 animate-pulse drop-shadow-[0_0_14px_rgba(255,30,66,0.9)]'
      : 'font-display text-4xl md:text-5xl text-amber-300 drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)]';
  }

  if (timerBar) {
    timerBar.style.width = `${snap.state === 'COUNTDOWN' ? pct : 100}%`;
    timerBar.className = urgent
      ? 'h-full bg-gradient-to-r from-rose-600 to-amber-400 transition-none'
      : 'h-full bg-gradient-to-r from-amber-400 to-cyan-400 transition-none';
  }

  if (timerSub) {
    timerSub.textContent = `ROUND ${snap.round}`;
  }
}

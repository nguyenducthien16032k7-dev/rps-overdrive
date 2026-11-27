import './style.css';
import { SoundEngine } from './audio/soundEngine';
import { SKILLS } from './engine/constants';
import { GameEngine } from './engine/gameEngine';
import { OnlineClient } from './net/onlineClient';
import { AssetLoader } from './three/AssetLoader';
import { SkillDirector } from './three/skillDirector';
import { VfxOverlay } from './three/vfxOverlay';
import { GameView } from './ui/gameView';
import { ScreenEffects } from './ui/screenEffects';

const appRoot = document.getElementById('app');
const vfxCanvas = document.getElementById('vfx-canvas') as HTMLCanvasElement | null;

if (!appRoot || !vfxCanvas) {
  throw new Error('Missing #app or #vfx-canvas mount elements');
}

const sound = new SoundEngine();
const engine = new GameEngine();
const effects = new ScreenEffects();
const vfxOverlay = new VfxOverlay(vfxCanvas);
const assetLoader = new AssetLoader('/draco/');
const onlineClient = new OnlineClient();

// Non-blocking preload so optional Draco .glb models in public/models/ are ready before first turn
void assetLoader.preloadAll();

vfxOverlay.setDomFeelHandlers(
  (dx, dy, active) => effects.applyDomShake(dx, dy, active),
  (frozen) => effects.setHitstop(frozen),
);

const skillDirector = new SkillDirector(
  vfxOverlay,
  sound,
  assetLoader,
  () => {
    effects.triggerScreenCrack();
  },
  (side, skillId) => {
    const snap = engine.getSnapshot();
    const charId = side === 'LEFT' ? snap.playerCharacterId : snap.bossCharacterId;
    sound.playArmSkill(true);
    return effects.triggerSkillCutIn(charId, SKILLS[skillId].name, side);
  },
);

engine.setVfxDriver(skillDirector, () => {
  sound.playHit(true);
});
engine.setOnlineClient(onlineClient);

new GameView(appRoot, engine, sound, effects);

declare global {
  interface Window {
    __RPS_OVERDRIVE__?: {
      engine: GameEngine;
      vfxOverlay: VfxOverlay;
      skillDirector: SkillDirector;
      assetLoader: AssetLoader;
      onlineClient: OnlineClient;
      sound: SoundEngine;
    };
  }
}

window.__RPS_OVERDRIVE__ = {
  engine,
  vfxOverlay,
  skillDirector,
  assetLoader,
  onlineClient,
  sound,
};

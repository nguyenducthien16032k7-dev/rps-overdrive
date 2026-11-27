import type { VfxDriver } from '../engine/gameEngine';
import type { SkillId } from '../engine/types';
import type { SoundEngine } from '../audio/soundEngine';
import type { AssetLoader } from './AssetLoader';
import { createLotusSealRunner } from './skills/lotusSealVfx';
import { createMeteorFistRunner } from './skills/meteorFistVfx';
import { buildTesseractGroup, createTesseractClimaxRunner } from './skills/tesseractVfx';
import { createTwinBladesRunner } from './skills/twinBladesVfx';
import type { VfxOverlay } from './vfxOverlay';

export interface SkillColorPalette {
  playerColor?: string;
  bossColor?: string;
}

export class SkillDirector implements VfxDriver {
  private overlay: VfxOverlay;
  private sound: SoundEngine;
  private assetLoader: AssetLoader;
  private onScreenCrack: () => void;
  private onPreSkillCutIn?: (side: 'LEFT' | 'RIGHT', skillId: SkillId) => Promise<void>;

  constructor(
    overlay: VfxOverlay,
    sound: SoundEngine,
    assetLoader: AssetLoader,
    onScreenCrack: () => void,
    onPreSkillCutIn?: (side: 'LEFT' | 'RIGHT', skillId: SkillId) => Promise<void>,
  ) {
    this.overlay = overlay;
    this.sound = sound;
    this.assetLoader = assetLoader;
    this.onScreenCrack = onScreenCrack;
    this.onPreSkillCutIn = onPreSkillCutIn;
  }

  public setCutInHandler(
    handler: (side: 'LEFT' | 'RIGHT', skillId: SkillId) => Promise<void>,
  ): void {
    this.onPreSkillCutIn = handler;
  }

  public async playSkillSequence(
    playerSkill: SkillId | null,
    bossSkill: SkillId | null,
    onImpact: () => void,
    colors?: SkillColorPalette,
  ): Promise<void> {
    if (playerSkill) {
      await this.playSingleSkill(playerSkill, false, onImpact, colors?.playerColor);
    }
    if (bossSkill) {
      await this.playSingleSkill(bossSkill, true, onImpact, colors?.bossColor);
    }
  }

  private async playSingleSkill(
    skillId: SkillId,
    fromBoss: boolean,
    onImpact: () => void,
    casterColor?: string,
  ): Promise<void> {
    if (this.onPreSkillCutIn) {
      await this.onPreSkillCutIn(fromBoss ? 'RIGHT' : 'LEFT', skillId);
    }

    const customModel = await this.assetLoader.loadSkillModel(skillId);
    this.overlay.setSkillRimColor(casterColor);
    this.sound.playSkillSfx(skillId);

    switch (skillId) {
      case 'METEOR_FIST': {
        const runner = createMeteorFistRunner(
          fromBoss,
          () => {
            this.onScreenCrack();
          },
          customModel,
          casterColor,
        );
        return this.overlay.playRunner(runner, 0.56, () => {
          this.overlay.triggerHitstopAndShake(22);
          onImpact();
        });
      }
      case 'TWIN_BLADES': {
        const runner = createTwinBladesRunner(fromBoss, customModel, casterColor);
        return this.overlay.playRunner(runner, 0.52, () => {
          this.overlay.triggerHitstopAndShake(16);
          onImpact();
        });
      }
      case 'LOTUS_SEAL': {
        const runner = createLotusSealRunner(fromBoss, customModel, casterColor);
        return this.overlay.playRunner(runner, 0.45, () => {
          this.overlay.triggerHitstopAndShake(10);
          onImpact();
        });
      }
      case 'TESSERACT_REVERSAL': {
        const runner = createTesseractClimaxRunner(customModel, casterColor);
        return this.overlay.playRunner(runner, 0.45, () => {
          this.overlay.triggerHitstopAndShake(18);
          onImpact();
        });
      }
    }
  }

  public startBulletTimeTesseract(casterColor?: string): void {
    this.sound.playSkillSfx('TESSERACT_REVERSAL');
    this.overlay.setSkillRimColor(casterColor);
    const customModel = this.assetLoader.getCachedSkillModel('TESSERACT_REVERSAL');
    const tesseract = buildTesseractGroup(customModel, casterColor);
    this.overlay.startPersistentLoop(tesseract.root, (elapsedSec) => {
      tesseract.update(elapsedSec, 1.35);
    });
  }

  public async finishBulletTimeTesseract(
    onImpact: () => void,
    casterColor?: string,
  ): Promise<void> {
    const customModel = await this.assetLoader.loadSkillModel('TESSERACT_REVERSAL');
    this.overlay.setSkillRimColor(casterColor);
    const runner = createTesseractClimaxRunner(customModel, casterColor);
    return this.overlay.playRunner(runner, 0.45, () => {
      this.overlay.triggerHitstopAndShake(18);
      onImpact();
    });
  }

  public stopAll(): void {
    this.overlay.stopAndClear();
  }
}

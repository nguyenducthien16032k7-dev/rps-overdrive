import * as THREE from 'three';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { SkillId } from '../engine/types';

export const SKILL_MODEL_PATHS: Record<SkillId, string> = {
  METEOR_FIST: '/models/meteor_fist.glb',
  TWIN_BLADES: '/models/twin_blades.glb',
  LOTUS_SEAL: '/models/lotus_seal.glb',
  TESSERACT_REVERSAL: '/models/tesseract_reversal.glb',
};

export type AssetSourceMode = 'glb' | 'procedural' | 'pending';

const GLB_MAGIC_LE = 0x46546c67; // 'glTF'

function cloneModelForVfx(template: THREE.Group): THREE.Group {
  const clone = template.clone(true);
  // Clone geometries & materials so VfxOverlay.stopAndClear() can safely dispose instances
  // without corrupting the cached template.
  clone.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry = obj.geometry.clone();
      if (Array.isArray(obj.material)) {
        obj.material = obj.material.map((m) => m.clone());
      } else if (obj.material) {
        obj.material = obj.material.clone();
      }
    }
  });
  return clone;
}

function normalizeModelBounds(scene: THREE.Group, targetSize: number): THREE.Group {
  const wrapper = new THREE.Group();
  const box = new THREE.Box3().setFromObject(scene);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const maxDim = Math.max(size.x, size.y, size.z, 0.001);
  const scale = targetSize / maxDim;

  scene.position.sub(center);
  scene.scale.setScalar(scale);
  wrapper.add(scene);
  return wrapper;
}

export class AssetLoader {
  private readonly dracoLoader: DRACOLoader;
  private readonly gltfLoader: GLTFLoader;
  private readonly templateCache = new Map<SkillId, THREE.Group | null>();
  private readonly inflightLoads = new Map<SkillId, Promise<THREE.Group | null>>();
  private readonly targetSizes: Record<SkillId, number> = {
    METEOR_FIST: 3.4,
    TWIN_BLADES: 3.6,
    LOTUS_SEAL: 4.2,
    TESSERACT_REVERSAL: 3.3,
  };

  constructor(dracoDecoderPath = '/draco/') {
    this.dracoLoader = new DRACOLoader();
    this.dracoLoader.setDecoderPath(dracoDecoderPath);
    this.dracoLoader.preload();

    this.gltfLoader = new GLTFLoader();
    this.gltfLoader.setDRACOLoader(this.dracoLoader);
  }

  public getSourceMode(skillId: SkillId): AssetSourceMode {
    if (!this.templateCache.has(skillId)) return 'pending';
    return this.templateCache.get(skillId) ? 'glb' : 'procedural';
  }

  public getStatusSummary(): Record<SkillId, AssetSourceMode> {
    return {
      METEOR_FIST: this.getSourceMode('METEOR_FIST'),
      TWIN_BLADES: this.getSourceMode('TWIN_BLADES'),
      LOTUS_SEAL: this.getSourceMode('LOTUS_SEAL'),
      TESSERACT_REVERSAL: this.getSourceMode('TESSERACT_REVERSAL'),
    };
  }

  public getCachedSkillModel(skillId: SkillId): THREE.Group | null {
    const cached = this.templateCache.get(skillId);
    return cached ? cloneModelForVfx(cached) : null;
  }

  public async preloadAll(): Promise<void> {
    await Promise.all(
      (Object.keys(SKILL_MODEL_PATHS) as SkillId[]).map((id) => this.loadSkillModel(id)),
    );
  }

  public async loadSkillModel(skillId: SkillId): Promise<THREE.Group | null> {
    if (this.templateCache.has(skillId)) {
      const cached = this.templateCache.get(skillId);
      return cached ? cloneModelForVfx(cached) : null;
    }

    const existingPromise = this.inflightLoads.get(skillId);
    if (existingPromise) {
      const template = await existingPromise;
      return template ? cloneModelForVfx(template) : null;
    }

    const loadPromise = this.fetchAndDecodeModel(skillId);
    this.inflightLoads.set(skillId, loadPromise);

    try {
      const template = await loadPromise;
      this.templateCache.set(skillId, template);
      return template ? cloneModelForVfx(template) : null;
    } finally {
      this.inflightLoads.delete(skillId);
    }
  }

  private async fetchAndDecodeModel(skillId: SkillId): Promise<THREE.Group | null> {
    const url = SKILL_MODEL_PATHS[skillId];

    try {
      const res = await fetch(url);
      if (!res.ok) {
        return null;
      }

      // Guard against SPA HTML fallback returning 200 OK for missing static files
      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('text/html')) {
        return null;
      }

      const buffer = await res.arrayBuffer();
      if (buffer.byteLength < 12) {
        return null;
      }

      const magic = new DataView(buffer).getUint32(0, true);
      if (magic !== GLB_MAGIC_LE) {
        return null;
      }

      const gltf = await this.gltfLoader.parseAsync(buffer, '/models/');
      return normalizeModelBounds(gltf.scene, this.targetSizes[skillId]);
    } catch {
      // Safe fallback to Procedural 3D if file is absent, corrupted, or Draco decode fails
      return null;
    }
  }

  public clearCache(): void {
    this.templateCache.clear();
    this.inflightLoads.clear();
  }

  public dispose(): void {
    this.dracoLoader.dispose();
    this.clearCache();
  }
}

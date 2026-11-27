import * as THREE from 'three';
import { createCelMesh } from '../toonMaterials';
import type { ActiveSkillRunner } from '../vfxOverlay';

export function createLotusSealRunner(
  fromBoss: boolean,
  customModel?: THREE.Group | null,
  casterColor?: string,
): ActiveSkillRunner {
  const root = new THREE.Group();
  const sealGroup = new THREE.Group();

  const gold = 0xffd000;
  const accent = casterColor
    ? new THREE.Color(casterColor).getHex()
    : fromBoss
      ? 0xa855f7
      : 0x22d3ee;

  // Outer Bagua octagon halo frame
  const baguaRing = createCelMesh(new THREE.TorusGeometry(3.2, 0.12, 6, 8), {
    color: gold,
    emissive: accent,
    emissiveIntensity: 0.6,
    outlineScale: 1.05,
  });
  sealGroup.add(baguaRing);

  const innerHalo = createCelMesh(new THREE.TorusGeometry(2.15, 0.08, 6, 24), {
    color: accent,
    emissive: accent,
    emissiveIntensity: 0.85,
    outlineScale: 1.04,
  });
  sealGroup.add(innerHalo);

  const innerPetals: THREE.Group[] = [];
  const outerPetals: THREE.Group[] = [];
  let core: THREE.Group | null = null;

  if (customModel) {
    sealGroup.add(customModel);
  } else {
    // Central polyhedral crystal core
    core = createCelMesh(new THREE.IcosahedronGeometry(0.95, 0), {
      color: 0xffffff,
      emissive: gold,
      emissiveIntensity: 0.75,
      outlineScale: 1.07,
    });
    sealGroup.add(core);

    const petalShape = new THREE.Shape();
    petalShape.moveTo(0, 0);
    petalShape.lineTo(0.55, 1.15);
    petalShape.lineTo(0, 2.25);
    petalShape.lineTo(-0.55, 1.15);
    petalShape.closePath();

    const petalGeo = new THREE.ExtrudeGeometry(petalShape, {
      depth: 0.07,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.02,
      bevelSegments: 1,
    });

    for (let i = 0; i < 8; i++) {
      const angle = (i / 8) * Math.PI * 2;

      const innerPivot = new THREE.Group();
      innerPivot.rotation.z = angle;
      const innerPetal = createCelMesh(petalGeo, {
        color: gold,
        emissive: 0xff8800,
        emissiveIntensity: 0.4,
        doubleSided: true,
      });
      innerPetal.position.y = 0.45;
      innerPetal.scale.setScalar(0.72);
      innerPivot.add(innerPetal);
      sealGroup.add(innerPivot);
      innerPetals.push(innerPetal);

      const outerPivot = new THREE.Group();
      outerPivot.rotation.z = angle + Math.PI / 8;
      const outerPetal = createCelMesh(petalGeo, {
        color: accent,
        emissive: accent,
        emissiveIntensity: 0.5,
        doubleSided: true,
      });
      outerPetal.position.y = 0.72;
      outerPetal.scale.setScalar(1.02);
      outerPivot.add(outerPetal);
      sealGroup.add(outerPivot);
      outerPetals.push(outerPetal);
    }
  }

  sealGroup.position.set(0, 0, 1.2);
  sealGroup.rotation.x = -0.35;
  root.add(sealGroup);

  return {
    durationMs: 1120,
    root,
    update(progress, dtSec) {
      const bloom = 1 - Math.pow(1 - Math.min(1, progress / 0.7), 3);
      sealGroup.scale.setScalar(0.25 + bloom * 0.92);
      sealGroup.rotation.z += dtSec * 0.95;
      baguaRing.rotation.z -= dtSec * 1.4;
      innerHalo.rotation.z += dtSec * 2.1;
      if (core) {
        core.rotation.y += dtSec * 2.4;
        core.rotation.x += dtSec * 1.3;
      }
      if (customModel) {
        customModel.rotation.y += dtSec * 2.1;
      }

      for (const p of innerPetals) {
        p.rotation.x = THREE.MathUtils.lerp(1.25, 0.35, bloom);
      }
      for (const p of outerPetals) {
        p.rotation.x = THREE.MathUtils.lerp(1.4, 0.72, bloom);
      }

      if (progress > 0.78) {
        const fade = (progress - 0.78) / 0.22;
        sealGroup.position.z = 1.2 + fade * 2.5;
        sealGroup.scale.setScalar((0.25 + bloom * 0.92) * (1 - fade * 0.4));
      }
    },
  };
}

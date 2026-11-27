import * as THREE from 'three';
import { createCelMesh } from '../toonMaterials';
import type { ActiveSkillRunner } from '../vfxOverlay';

interface SparkShard {
  mesh: THREE.Group;
  vel: THREE.Vector3;
  rot: THREE.Vector3;
}

export function createMeteorFistRunner(
  fromBoss: boolean,
  onScreenCrack?: () => void,
  customModel?: THREE.Group | null,
  casterColor?: string,
): ActiveSkillRunner {
  const root = new THREE.Group();
  const fistGroup = new THREE.Group();

  const primaryColor = casterColor
    ? new THREE.Color(casterColor).getHex()
    : fromBoss
      ? 0xff2244
      : 0xff5500;
  const coreColor = 0xffd000;

  if (customModel) {
    fistGroup.add(customModel);
  } else {
    // Mechanical forearm & thruster ring
    const forearm = createCelMesh(new THREE.CylinderGeometry(0.92, 1.15, 2.2, 8), {
      color: 0x26293a,
      emissive: 0x110508,
    });
    forearm.rotation.x = Math.PI / 2;
    forearm.position.z = -1.6;
    fistGroup.add(forearm);

    const thrusterRing = createCelMesh(new THREE.TorusGeometry(1.18, 0.16, 6, 12), {
      color: coreColor,
      emissive: primaryColor,
      emissiveIntensity: 0.75,
    });
    thrusterRing.position.z = -0.7;
    fistGroup.add(thrusterRing);

    // Palm block
    const palm = createCelMesh(new THREE.BoxGeometry(2.1, 1.85, 1.5), {
      color: primaryColor,
      emissive: 0xaa1100,
      emissiveIntensity: 0.45,
    });
    fistGroup.add(palm);

    // 4 Articulated mechanical finger knuckles
    for (let i = 0; i < 4; i++) {
      const x = -0.72 + i * 0.48;
      const knuckle = createCelMesh(new THREE.BoxGeometry(0.42, 0.72, 1.05), {
        color: 0xff8c00,
        emissive: primaryColor,
        emissiveIntensity: 0.35,
      });
      knuckle.position.set(x, 0.45, 0.92);
      knuckle.rotation.x = 0.28;
      fistGroup.add(knuckle);

      const fingerTip = createCelMesh(new THREE.BoxGeometry(0.38, 0.65, 0.75), {
        color: 0x32364a,
      });
      fingerTip.position.set(x, -0.32, 1.05);
      fingerTip.rotation.x = -0.35;
      fistGroup.add(fingerTip);
    }

    // Thumb clamp
    const thumb = createCelMesh(new THREE.BoxGeometry(0.85, 0.55, 0.95), {
      color: coreColor,
      emissive: 0xff5500,
      emissiveIntensity: 0.4,
    });
    thumb.position.set(fromBoss ? 1.1 : -1.1, -0.35, 0.65);
    thumb.rotation.z = fromBoss ? -0.45 : 0.45;
    fistGroup.add(thumb);
  }

  // Fiery meteor aura cone around the fist
  const auraCone = createCelMesh(new THREE.ConeGeometry(2.4, 4.4, 7, 1, true), {
    color: coreColor,
    emissive: primaryColor,
    emissiveIntensity: 0.9,
    doubleSided: true,
    transparent: true,
    opacity: 0.42,
    outlineScale: 1,
    withEdgeLines: false,
  });
  auraCone.rotation.x = -Math.PI / 2;
  auraCone.position.z = -0.4;
  fistGroup.add(auraCone);

  fistGroup.position.set(fromBoss ? 1.5 : -1.5, 0.3, -24);
  root.add(fistGroup);

  // Impact shockwave ring (hidden until impact)
  const shockRing = createCelMesh(new THREE.RingGeometry(0.8, 1.35, 16), {
    color: coreColor,
    emissive: 0xff3b30,
    emissiveIntensity: 1.0,
    doubleSided: true,
    transparent: true,
    opacity: 0,
    outlineScale: 1,
    withEdgeLines: false,
  });
  shockRing.position.z = 3.8;
  root.add(shockRing);

  // 28 cel-shaded meteor shards
  const shards: SparkShard[] = [];
  const shardGeo = new THREE.OctahedronGeometry(0.24, 0);
  for (let i = 0; i < 28; i++) {
    const shard = createCelMesh(shardGeo, {
      color: i % 2 === 0 ? coreColor : primaryColor,
      emissive: primaryColor,
      emissiveIntensity: 0.8,
      outlineScale: 1.1,
      withEdgeLines: false,
    });
    const angle = (i / 28) * Math.PI * 2 + Math.random() * 0.3;
    const speed = 5.5 + Math.random() * 8.5;
    shard.visible = false;
    shard.position.set(0, 0, 3.2);
    root.add(shard);
    shards.push({
      mesh: shard,
      vel: new THREE.Vector3(
        Math.cos(angle) * speed,
        Math.sin(angle) * speed,
        (Math.random() - 0.3) * 6,
      ),
      rot: new THREE.Vector3(Math.random() * 8, Math.random() * 8, Math.random() * 8),
    });
  }

  let cracked = false;

  return {
    durationMs: 960,
    root,
    update(progress, dtSec) {
      if (progress < 0.56) {
        const t = progress / 0.56;
        const ease = t * t * t;
        fistGroup.position.z = THREE.MathUtils.lerp(-24, 3.8, ease);
        fistGroup.position.x = THREE.MathUtils.lerp(fromBoss ? 2.6 : -2.6, 0, ease);
        fistGroup.rotation.z = t * Math.PI * 2.2 * (fromBoss ? -1 : 1);
        auraCone.scale.setScalar(1 + Math.sin(t * 25) * 0.14);
      } else {
        if (!cracked) {
          cracked = true;
          onScreenCrack?.();
        }
        const post = (progress - 0.56) / 0.44;
        fistGroup.position.z = THREE.MathUtils.lerp(3.8, 2.6, post);
        fistGroup.scale.setScalar(1.08 - post * 0.22);

        const ringMat = (shockRing.children[0] as THREE.Mesh).material as THREE.MeshToonMaterial;
        ringMat.opacity = Math.max(0, 0.9 * (1 - post));
        shockRing.scale.setScalar(1 + post * 7.5);

        for (const s of shards) {
          s.mesh.visible = true;
          s.mesh.position.addScaledVector(s.vel, dtSec);
          s.mesh.rotation.x += s.rot.x * dtSec;
          s.mesh.rotation.y += s.rot.y * dtSec;
          s.mesh.scale.setScalar(Math.max(0.05, 1 - post));
        }
      }
    },
  };
}

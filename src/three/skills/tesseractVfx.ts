import * as THREE from 'three';
import { createCelMesh } from '../toonMaterials';
import type { ActiveSkillRunner } from '../vfxOverlay';

export function buildTesseractGroup(
  customModel?: THREE.Group | null,
  casterColor?: string,
): {
  root: THREE.Group;
  update: (elapsedSec: number, speedMult?: number) => void;
} {
  const root = new THREE.Group();
  const tesseract = new THREE.Group();
  let innerCube: THREE.Group | null = null;
  const accentHex = casterColor ? new THREE.Color(casterColor).getHex() : 0x00f0ff;

  if (customModel) {
    tesseract.add(customModel);
  } else {
    // Outer hypercube wireframe + crisp toon struts
    const outerGeo = new THREE.BoxGeometry(3.3, 3.3, 3.3);
    const outerEdges = new THREE.EdgesGeometry(outerGeo);
    const outerWire = new THREE.LineSegments(
      outerEdges,
      new THREE.LineBasicMaterial({ color: new THREE.Color(accentHex).multiplyScalar(2.0) }),
    );
    tesseract.add(outerWire);
    outerGeo.dispose();

    // Outer corner nodes
    const nodeGeo = new THREE.OctahedronGeometry(0.18, 0);
    const corners = [-1.65, 1.65];
    for (const x of corners) {
      for (const y of corners) {
        for (const z of corners) {
          const node = createCelMesh(nodeGeo, {
            color: accentHex,
            emissive: 0xa855f7,
            emissiveIntensity: 1.75,
            outlineScale: 1.1,
          });
          node.position.set(x, y, z);
          tesseract.add(node);

          // Diagonal 4D projection connector from outer corner to inner corner
          const strutPoints = [
            new THREE.Vector3(x, y, z),
            new THREE.Vector3(x * 0.48, y * 0.48, z * 0.48),
          ];
          const strutGeo = new THREE.BufferGeometry().setFromPoints(strutPoints);
          const strut = new THREE.LineSegments(
            strutGeo,
            new THREE.LineBasicMaterial({ color: new THREE.Color(0xe879f9).multiplyScalar(1.9) }),
          );
          tesseract.add(strut);
        }
      }
    }

    // Inner counter-rotating cube
    innerCube = createCelMesh(new THREE.BoxGeometry(1.58, 1.58, 1.58), {
      color: 0xa855f7,
      emissive: accentHex,
      emissiveIntensity: 1.25,
      transparent: true,
      opacity: 0.62,
      outlineScale: 1,
      outlineColor: 0xffffff,
    });
    tesseract.add(innerCube);
  }

  // Orbiting time-matrix rings
  const ringA = createCelMesh(new THREE.TorusGeometry(2.85, 0.055, 6, 32), {
    color: accentHex,
    emissive: accentHex,
    emissiveIntensity: 1.9,
    outlineScale: 1,
    withEdgeLines: false,
  });
  const ringB = createCelMesh(new THREE.TorusGeometry(3.4, 0.055, 6, 32), {
    color: 0xc084fc,
    emissive: 0xc084fc,
    emissiveIntensity: 1.85,
    outlineScale: 1,
    withEdgeLines: false,
  });
  root.add(ringA, ringB);

  tesseract.position.z = 1.6;
  ringA.position.z = 1.6;
  ringB.position.z = 1.6;
  root.add(tesseract);

  return {
    root,
    update(elapsedSec: number, speedMult = 1) {
      const t = elapsedSec * speedMult;
      tesseract.rotation.x = t * 2.1;
      tesseract.rotation.y = t * 2.8;
      tesseract.rotation.z = t * 1.1;

      if (innerCube) {
        innerCube.rotation.x = -t * 3.4;
        innerCube.rotation.y = -t * 2.5;
        const pulse = 1 + Math.sin(t * 9) * 0.09;
        innerCube.scale.setScalar(pulse);
      }

      ringA.rotation.x = Math.PI / 3 + t * 2.2;
      ringA.rotation.y = t * 1.7;
      ringB.rotation.x = -Math.PI / 4 - t * 1.9;
      ringB.rotation.z = t * 2.4;
    },
  };
}

export function createTesseractClimaxRunner(
  customModel?: THREE.Group | null,
  casterColor?: string,
): ActiveSkillRunner {
  const { root, update } = buildTesseractGroup(customModel, casterColor);

  return {
    durationMs: 650,
    root,
    update(progress) {
      update(progress * 0.65, 2.4);
      if (progress < 0.45) {
        const s = 1 + (progress / 0.45) * 0.4;
        root.scale.setScalar(s);
      } else {
        const collapse = (progress - 0.45) / 0.55;
        root.scale.setScalar(Math.max(0.02, 1.4 * (1 - collapse * collapse)));
      }
    },
  };
}

import * as THREE from 'three';
import { createCelMesh } from '../toonMaterials';
import type { ActiveSkillRunner } from '../vfxOverlay';

function buildCurvedBladeMesh(color: THREE.ColorRepresentation, emissive: THREE.ColorRepresentation): THREE.Group {
  const bladeGroup = new THREE.Group();

  const shape = new THREE.Shape();
  shape.moveTo(0, -1.6);
  shape.quadraticCurveTo(0.32, 0, 0.08, 1.9);
  shape.lineTo(-0.18, 1.45);
  shape.quadraticCurveTo(-0.04, 0, -0.14, -1.6);
  shape.closePath();

  const bladeGeo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.08,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.03,
    bevelSegments: 1,
  });
  bladeGeo.center();

  const blade = createCelMesh(bladeGeo, {
    color,
    emissive,
    emissiveIntensity: 1.5,
    outlineScale: 1.07,
  });
  bladeGroup.add(blade);

  const guard = createCelMesh(new THREE.BoxGeometry(0.68, 0.14, 0.24), {
    color: 0xffd000,
    emissive: 0xaa6600,
  });
  guard.position.y = -1.45;
  bladeGroup.add(guard);

  const hilt = createCelMesh(new THREE.CylinderGeometry(0.07, 0.08, 0.65, 6), {
    color: 0x161822,
  });
  hilt.position.y = -1.85;
  bladeGroup.add(hilt);

  return bladeGroup;
}

class NeonRibbonTrail {
  public readonly mesh: THREE.Mesh;
  private readonly points: THREE.Vector3[] = [];
  private readonly maxPoints = 22;
  private readonly geometry: THREE.BufferGeometry;
  private readonly positions: Float32Array;
  private readonly width: number;

  constructor(color: THREE.ColorRepresentation, width = 0.28) {
    this.width = width;
    this.geometry = new THREE.BufferGeometry();
    this.positions = new Float32Array(this.maxPoints * 2 * 3);
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));

    const indices: number[] = [];
    for (let i = 0; i < this.maxPoints - 1; i++) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, b, c, b, d, c);
    }
    this.geometry.setIndex(indices);

    const hdrColor = new THREE.Color(color).multiplyScalar(1.85);
    const mat = new THREE.MeshBasicMaterial({
      color: hdrColor,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.92,
    });
    this.mesh = new THREE.Mesh(this.geometry, mat);
    this.mesh.frustumCulled = false;
  }

  public push(pt: THREE.Vector3): void {
    this.points.unshift(pt.clone());
    if (this.points.length > this.maxPoints) {
      this.points.pop();
    }
    if (this.points.length < 2) return;

    for (let i = 0; i < this.maxPoints; i++) {
      const p = this.points[Math.min(i, this.points.length - 1)];
      const next = this.points[Math.min(i + 1, this.points.length - 1)];
      const dir = new THREE.Vector3().subVectors(p, next);
      if (dir.lengthSq() < 0.0001) dir.set(1, 0, 0);
      const perp = new THREE.Vector3(-dir.y, dir.x, 0).normalize();
      const taper = 1 - i / this.maxPoints;
      const offset = perp.multiplyScalar(this.width * taper);

      const idx = i * 6;
      this.positions[idx] = p.x + offset.x;
      this.positions[idx + 1] = p.y + offset.y;
      this.positions[idx + 2] = p.z;
      this.positions[idx + 3] = p.x - offset.x;
      this.positions[idx + 4] = p.y - offset.y;
      this.positions[idx + 5] = p.z;
    }

    this.geometry.attributes.position.needsUpdate = true;
  }
}

export function createTwinBladesRunner(
  fromBoss: boolean,
  customModel?: THREE.Group | null,
  casterColor?: string,
): ActiveSkillRunner {
  const root = new THREE.Group();

  const colorA = casterColor
    ? new THREE.Color(casterColor).getHex()
    : fromBoss
      ? 0xa855f7
      : 0x00f0ff;
  const colorB = fromBoss ? 0xff1e42 : 0xffd000;

  const bladeA = customModel ?? buildCurvedBladeMesh(0xe0faff, colorA);
  const bladeB = customModel ? customModel.clone(true) : buildCurvedBladeMesh(0xffe4ea, colorB);
  root.add(bladeA, bladeB);

  const trailA = new NeonRibbonTrail(colorA, 0.34);
  const trailB = new NeonRibbonTrail(colorB, 0.34);
  root.add(trailA.mesh, trailB.mesh);

  // Two diagonal slash flash planes on impact
  const slashGeo = new THREE.PlaneGeometry(14, 0.2);
  const slashA = new THREE.Mesh(
    slashGeo,
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(colorA).multiplyScalar(2.1),
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
    }),
  );
  slashA.rotation.z = Math.PI / 5;
  slashA.position.z = 2.6;

  const slashB = new THREE.Mesh(
    slashGeo.clone(),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(colorB).multiplyScalar(2.1),
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
    }),
  );
  slashB.rotation.z = -Math.PI / 5;
  slashB.position.z = 2.6;
  root.add(slashA, slashB);

  const curveA = new THREE.CubicBezierCurve3(
    new THREE.Vector3(-7.5, 4.2, -3),
    new THREE.Vector3(-2.5, -2.5, 2.8),
    new THREE.Vector3(2.8, 2.2, 3.2),
    new THREE.Vector3(7.8, -4.0, 0.5),
  );

  const curveB = new THREE.CubicBezierCurve3(
    new THREE.Vector3(7.5, 4.0, -3),
    new THREE.Vector3(2.2, -2.8, 3.0),
    new THREE.Vector3(-2.5, 2.4, 3.2),
    new THREE.Vector3(-7.8, -4.2, 0.5),
  );

  return {
    durationMs: 920,
    root,
    update(progress) {
      const t = Math.min(1, progress / 0.82);
      const posA = curveA.getPoint(t);
      const posB = curveB.getPoint(t);

      bladeA.position.copy(posA);
      bladeB.position.copy(posB);

      bladeA.rotation.z = -t * Math.PI * 6;
      bladeA.rotation.x = 0.6;
      bladeB.rotation.z = t * Math.PI * 6;
      bladeB.rotation.x = -0.6;

      trailA.push(posA);
      trailB.push(posB);

      if (progress > 0.45) {
        const flashPhase = 1 - Math.abs((progress - 0.62) / 0.38);
        const opacity = Math.max(0, flashPhase);
        (slashA.material as THREE.MeshBasicMaterial).opacity = opacity;
        (slashB.material as THREE.MeshBasicMaterial).opacity = opacity;
        slashA.scale.y = 1 + opacity * 2.2;
        slashB.scale.y = 1 + opacity * 2.2;
      }
    },
  };
}

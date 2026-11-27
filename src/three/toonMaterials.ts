import * as THREE from 'three';

let sharedToonGradient: THREE.DataTexture | null = null;

export function getToonGradientMap(): THREE.DataTexture {
  if (sharedToonGradient) return sharedToonGradient;

  // 4-step sharp anime cel-shading bands
  const colors = new Uint8Array([
    68, 68, 68, 255,
    145, 145, 145, 255,
    218, 218, 218, 255,
    255, 255, 255, 255,
  ]);
  const tex = new THREE.DataTexture(colors, 4, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  sharedToonGradient = tex;
  return tex;
}

export interface CelMeshOptions {
  color: THREE.ColorRepresentation;
  emissive?: THREE.ColorRepresentation;
  emissiveIntensity?: number;
  outlineScale?: number;
  outlineColor?: THREE.ColorRepresentation;
  withEdgeLines?: boolean;
  edgeThresholdAngle?: number;
  doubleSided?: boolean;
  transparent?: boolean;
  opacity?: number;
}

export function createCelMesh(
  geometry: THREE.BufferGeometry,
  options: CelMeshOptions,
): THREE.Group {
  const group = new THREE.Group();

  const toonMat = new THREE.MeshToonMaterial({
    color: options.color,
    gradientMap: getToonGradientMap(),
    emissive: options.emissive ?? 0x000000,
    emissiveIntensity: options.emissiveIntensity ?? 0,
    side: options.doubleSided ? THREE.DoubleSide : THREE.FrontSide,
    transparent: options.transparent ?? false,
    opacity: options.opacity ?? 1,
  });

  const mainMesh = new THREE.Mesh(geometry, toonMat);
  group.add(mainMesh);

  const outlineScale = options.outlineScale ?? 1.065;
  if (outlineScale > 1 && !options.transparent) {
    const outlineMat = new THREE.MeshBasicMaterial({
      color: options.outlineColor ?? 0x06060b,
      side: THREE.BackSide,
    });
    const outlineMesh = new THREE.Mesh(geometry, outlineMat);
    outlineMesh.scale.setScalar(outlineScale);
    group.add(outlineMesh);
  }

  if (options.withEdgeLines ?? true) {
    const edges = new THREE.EdgesGeometry(geometry, options.edgeThresholdAngle ?? 22);
    const lineMat = new THREE.LineBasicMaterial({
      color: options.outlineColor ?? 0x06060b,
      transparent: options.transparent ?? false,
      opacity: options.opacity ?? 1,
    });
    const lines = new THREE.LineSegments(edges, lineMat);
    group.add(lines);
  }

  return group;
}

export function disposeObject3D(root: THREE.Object3D): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();

  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh || obj instanceof THREE.LineSegments || obj instanceof THREE.Points) {
      if (obj.geometry) geometries.add(obj.geometry);
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (m) materials.add(m);
      }
    }
  });

  for (const g of geometries) g.dispose();
  for (const m of materials) m.dispose();
}

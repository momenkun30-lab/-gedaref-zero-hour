import * as THREE from 'three';

export interface SplitComponentInfo {
  triIndices: number[];
  min: THREE.Vector3;
  max: THREE.Vector3;
  center: THREE.Vector3;
  size: THREE.Vector3;
}

/**
 * Splits a BufferGeometry into welded triangle connected components.
 * Works safely on both indexed and non-indexed geometries.
 */
export function findConnectedTriangleComponents(
  geometry: THREE.BufferGeometry,
  weldPrecision = 1000,
): SplitComponentInfo[] {
  const posAttr = geometry.getAttribute('position') as THREE.BufferAttribute | undefined;
  if (!posAttr) return [];

  const indexAttr = geometry.getIndex();
  const vertCount = posAttr.count;
  const triCount = indexAttr ? Math.floor(indexAttr.count / 3) : Math.floor(vertCount / 3);
  if (triCount === 0) return [];

  const parent = new Int32Array(vertCount);
  for (let i = 0; i < vertCount; i++) parent[i] = i;

  const find = (a: number): number => {
    while (parent[a] !== a) {
      parent[a] = parent[parent[a]];
      a = parent[a];
    }
    return a;
  };
  const union = (a: number, b: number): void => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[ra] = rb;
  };

  // Weld coincident vertices (handles UV/normal seam splits cleanly)
  const seen = new Map<string, number>();
  for (let i = 0; i < vertCount; i++) {
    const k = `${Math.round(posAttr.getX(i) * weldPrecision)}_${Math.round(posAttr.getY(i) * weldPrecision)}_${Math.round(posAttr.getZ(i) * weldPrecision)}`;
    const prev = seen.get(k);
    if (prev !== undefined) union(i, prev);
    else seen.set(k, i);
  }

  for (let t = 0; t < triCount; t++) {
    const a = indexAttr ? indexAttr.getX(t * 3) : t * 3;
    const b = indexAttr ? indexAttr.getX(t * 3 + 1) : t * 3 + 1;
    const c = indexAttr ? indexAttr.getX(t * 3 + 2) : t * 3 + 2;
    union(a, b);
    union(b, c);
  }

  const groups = new Map<number, SplitComponentInfo>();
  for (let t = 0; t < triCount; t++) {
    const a = indexAttr ? indexAttr.getX(t * 3) : t * 3;
    const b = indexAttr ? indexAttr.getX(t * 3 + 1) : t * 3 + 1;
    const c = indexAttr ? indexAttr.getX(t * 3 + 2) : t * 3 + 2;
    const r = find(a);
    let info = groups.get(r);
    if (!info) {
      info = {
        triIndices: [],
        min: new THREE.Vector3(Infinity, Infinity, Infinity),
        max: new THREE.Vector3(-Infinity, -Infinity, -Infinity),
        center: new THREE.Vector3(),
        size: new THREE.Vector3(),
      };
      groups.set(r, info);
    }
    info.triIndices.push(a, b, c);
    for (const v of [a, b, c]) {
      const x = posAttr.getX(v);
      const y = posAttr.getY(v);
      const z = posAttr.getZ(v);
      if (x < info.min.x) info.min.x = x;
      if (y < info.min.y) info.min.y = y;
      if (z < info.min.z) info.min.z = z;
      if (x > info.max.x) info.max.x = x;
      if (y > info.max.y) info.max.y = y;
      if (z > info.max.z) info.max.z = z;
    }
  }

  const out: SplitComponentInfo[] = [];
  for (const info of groups.values()) {
    info.center.addVectors(info.min, info.max).multiplyScalar(0.5);
    info.size.subVectors(info.max, info.min);
    out.push(info);
  }
  return out;
}

/**
 * Builds a clean indexed BufferGeometry containing only the selected triangle
 * vertex indices, preserving every vertex attribute (position, normal, uv, etc.).
 */
export function buildSubGeometry(
  source: THREE.BufferGeometry,
  triIndices: number[],
): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  const remap = new Map<number, number>();
  const oldIndices: number[] = [];
  const newIndices = new Uint32Array(triIndices.length);

  for (let i = 0; i < triIndices.length; i++) {
    const oldV = triIndices[i];
    let nv = remap.get(oldV);
    if (nv === undefined) {
      nv = oldIndices.length;
      remap.set(oldV, nv);
      oldIndices.push(oldV);
    }
    newIndices[i] = nv;
  }

  const newVertCount = oldIndices.length;
  for (const [name, attr] of Object.entries(source.attributes)) {
    if (!(attr instanceof THREE.BufferAttribute)) continue;
    const itemSize = attr.itemSize;
    const arr = new Float32Array(newVertCount * itemSize);
    for (let i = 0; i < newVertCount; i++) {
      const ov = oldIndices[i];
      for (let k = 0; k < itemSize; k++) {
        arr[i * itemSize + k] = attr.array[ov * itemSize + k];
      }
    }
    geo.setAttribute(name, new THREE.BufferAttribute(arr, itemSize, attr.normalized));
  }

  geo.setIndex(new THREE.BufferAttribute(newIndices, 1));
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Extracts matching connected components from a mesh's geometry into a new mesh,
 * leaving the remaining triangles untouched inside the original mesh.
 */
export function extractMatchingComponents(
  mesh: THREE.Mesh,
  predicate: (comp: SplitComponentInfo) => boolean,
  weldPrecision = 1000,
): THREE.Mesh | null {
  const comps = findConnectedTriangleComponents(mesh.geometry, weldPrecision);
  const keepTris: number[] = [];
  const extractTris: number[] = [];

  for (const c of comps) {
    if (predicate(c)) {
      for (let i = 0; i < c.triIndices.length; i++) extractTris.push(c.triIndices[i]);
    } else {
      for (let i = 0; i < c.triIndices.length; i++) keepTris.push(c.triIndices[i]);
    }
  }

  if (extractTris.length === 0) return null;

  const extractedGeo = buildSubGeometry(mesh.geometry, extractTris);
  const extractedMesh = new THREE.Mesh(extractedGeo, mesh.material);
  extractedMesh.castShadow = mesh.castShadow;
  extractedMesh.receiveShadow = mesh.receiveShadow;
  extractedMesh.name = `${mesh.name}_extracted`;

  if (keepTris.length > 0) {
    const remainingGeo = buildSubGeometry(mesh.geometry, keepTris);
    mesh.geometry.dispose();
    mesh.geometry = remainingGeo;
  } else {
    mesh.visible = false;
  }

  return extractedMesh;
}

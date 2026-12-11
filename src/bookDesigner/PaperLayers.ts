import * as THREE from 'three';
import { leafTopology } from '../../public/sahifa/paper-topology.mjs';
import { NV, LC, type Vec3 } from './engine';

/** Real, disconnected paper solids in two batches; one full-resolution turning
 * leaf, all other leaves have a lighter (but still closed) grid. No page cap
 * imposed by rendering quality, no shader-only edge seams. */
export class PaperLayers {
  readonly geometry = new THREE.BufferGeometry();
  readonly mesh: THREE.Mesh;
  private readonly topology;
  private readonly position: THREE.BufferAttribute;
  private readonly rowSamples: number[];
  private readonly colSamples: number[];
  constructor(readonly count: number, readonly rows: number, readonly cols: number,
    readonly width: number, readonly height: number, readonly thickness: number,
    materials: THREE.Material[]) {
    this.topology = leafTopology(rows, cols, count);
    const t = this.topology;
    this.rowSamples = Array.from({ length: rows }, (_, j) => Math.round(j * (NV - 1) / (rows - 1)));
    this.colSamples = Array.from({ length: cols }, (_, k) => Math.round(k * (LC - 1) / (cols - 1)));
    this.position = new THREE.BufferAttribute(new Float32Array(t.stride * count * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.geometry.setAttribute('position', this.position);
    const uv = new Float32Array(t.stride * count * 2), physical = new Float32Array(uv.length);
    for (let s = 0; s < count; s++) {
      const o = s * t.stride;
      for (let side = 0; side < 2; side++) for (let j = 0; j < rows; j++) for (let k = 0; k < cols; k++) {
        const i = 2 * (o + side * t.n + j * cols + k), u = this.colSamples[k] / (LC - 1), v = 1 - this.rowSamples[j] / (NV - 1);
        uv[i] = u; uv[i + 1] = v; physical[i] = u * width; physical[i + 1] = v * height;
      }
      let r = o + 2 * t.n;
      for (let c = 0; c < t.chains.length; c++) {
        const chain = t.chains[c], horizontal = c < 2;
        for (let side = 0; side < 2; side++) for (let k = 0; k < chain.length; k++) {
          const u = horizontal ? this.colSamples[k] / (LC - 1) : this.rowSamples[k] / (NV - 1);
          uv[2*r] = u; uv[2*r+1] = side;
          physical[2*r] = u * (horizontal ? width : height); physical[2*r+1] = side * thickness; r++;
        }
      }
    }
    this.geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    this.geometry.setAttribute('uv1', new THREE.BufferAttribute(physical, 2));
    this.geometry.setIndex(new THREE.BufferAttribute(t.index, 1));
    this.geometry.addGroup(0, t.faceCount, 0);
    this.geometry.addGroup(t.faceCount, t.edgeCount, 1);
    this.geometry.userData.raqimSlots = ['paperFace', 'paperEdge'];
    this.geometry.userData.raqimPaper = { representation: 'individual-closed-leaves', count, thicknessCm: thickness };
    this.mesh = new THREE.Mesh(this.geometry, materials);
    this.mesh.name = 'RAQIM_PhysicalPaperLeaves';
    this.mesh.userData.raqim_part = 'paper_layers';
    this.mesh.castShadow = this.mesh.receiveShadow = true;
  }
  update(leaves: Vec3[][], indices: number[]) {
    if (indices.length !== this.count) throw new Error('paper layer count mismatch');
    const t = this.topology, pos = this.position;
    const a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3(), e = new THREE.Vector3(), n = new THREE.Vector3(), center = new THREE.Vector3();
    const at = (pts: Vec3[], j: number, k: number, out: THREE.Vector3) => {
      const q = pts[j * LC + k]; return out.set(q[0], q[1], -q[2]);
    };
    for (let s = 0; s < this.count; s++) {
      const pts = leaves[indices[s]], o = s * t.stride;
      for (let j = 0; j < this.rows; j++) for (let k = 0; k < this.cols; k++) {
        const J = this.rowSamples[j], K = this.colSamples[k], i = j * this.cols + k;
        at(pts, J, Math.min(LC - 1, K + 1), a).sub(at(pts, J, Math.max(0, K - 1), b));
        at(pts, Math.min(NV - 1, J + 1), K, d).sub(at(pts, Math.max(0, J - 1), K, e));
        n.crossVectors(a, d).normalize().multiplyScalar(this.thickness / 2);
        at(pts, J, K, center);
        pos.setXYZ(o+i, center.x+n.x, center.y+n.y, center.z+n.z);
        pos.setXYZ(o+i+t.n, center.x-n.x, center.y-n.y, center.z-n.z);
      }
      for (let r = 0; r < t.rimSource.length; r++) {
        const i = o + t.rimSource[r]; pos.setXYZ(o + 2*t.n + r, pos.getX(i), pos.getY(i), pos.getZ(i));
      }
    }
    pos.needsUpdate = true;
    this.geometry.computeVertexNormals();
    this.geometry.computeBoundingBox();
    this.geometry.computeBoundingSphere();
    this.mesh.userData.raqimLeafIndices = indices.slice();
  }
}

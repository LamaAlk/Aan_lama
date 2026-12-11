import * as THREE from 'three';
import { leafTopology } from './paper-topology.mjs';

// This is a conservative migration for prebuilt SB*_Pages only. A mesh
// with non-box silhouette, holes, deformation or authored stiffness stays untouched.
export function layerRectangularPageBlock(mesh, unitsPerMeter = 5) {
  const g = mesh.geometry, p = g?.attributes.position, b = new THREE.Box3();
  if (!p || p.count < 8 || mesh.isSkinnedMesh || mesh.morphTargetInfluences?.length ||
      g.userData.raqimPaper || g.attributes.color || Object.keys(g.morphAttributes).length) return null;
  b.setFromBufferAttribute(p);
  const size = b.getSize(new THREE.Vector3()), scale = mesh.getWorldScale(new THREE.Vector3());
  const width = size.x * Math.abs(scale.x), height = size.z * Math.abs(scale.z), thick = size.y * Math.abs(scale.y);
  if (!(width > 0 && height > 0 && thick > 0) || thick > Math.min(width, height) * .45) return null;
  // The authored slab must have all six actual outer planar faces and no interior surfaces.
  // Test each triangle, rather than assuming every mesh with a bounding box is a box.
  const index = g.index, count = index?.count ?? p.count, found = new Set();
  const tol = Math.max(size.x,size.y,size.z)*1e-5;
  const xyz = i => [p.getX(i),p.getY(i),p.getZ(i)];
  const min = b.min.toArray(), max = b.max.toArray();
  for (let t=0;t<count;t+=3) {
    const v = [0,1,2].map(k=>xyz(index?index.getX(t+k):t+k));
    let f = -1;
    for(let a=0;a<3;a++)for(let s=0;s<2;s++) if(v.every(q=>Math.abs(q[a]-(s?max[a]:min[a]))<=tol))f=2*a+s;
    if(f<0)return null;
    found.add(f);
  }
  if(found.size!==6)return null;
  const declared = Number(mesh.userData.raqim_sheet_count ?? mesh.userData.raqim_pages);
  const sheets = Number.isInteger(declared)&&declared>0&&declared<=400 ? declared : Math.max(1,Math.min(400,Math.round(thick/(unitsPerMeter*.0001))));
  const pitch = size.y/sheets, rows=5, cols=12, t=leafTopology(rows,cols,sheets);
  const pos=new Float32Array(t.stride*sheets*3), uv=new Float32Array(t.stride*sheets*2);
  for(let s=0;s<sheets;s++){
    const o=s*t.stride, cy=b.min.y+(s+.5)*pitch, margin=pitch*.06, half=pitch*.43;
    for(let side=0;side<2;side++)for(let j=0;j<rows;j++)for(let k=0;k<cols;k++){
      const u=k/(cols-1),v=j/(rows-1),i=o+side*t.n+j*cols+k;
      // From +X and -Z, face A is up. Each slab has independent side walls.
      // A small deterministic edge setback makes paper lamination readable.
      const inset=margin*(.5+.5*Math.sin(s*2.399963));
      const x=b.min.x+inset+(size.x-2*inset)*u, z=b.max.z-inset-(size.z-2*inset)*v;
      pos.set([x,cy+(side?-half:half),z],i*3);uv.set([u,v],i*2);
    }
    let r=o+2*t.n;
    for(let c=0;c<t.chains.length;c++){
      const chain=t.chains[c];
      for(let side=0;side<2;side++)for(let k=0;k<chain.length;k++){
        const i=o+side*t.n+chain[k];
        pos.set(pos.subarray(i*3,i*3+3),r*3);uv.set([k/(chain.length-1),side],r*2);r++;
      }
    }
  }
  const out=new THREE.BufferGeometry();
  out.setAttribute('position',new THREE.BufferAttribute(pos,3));
  out.setAttribute('uv',new THREE.BufferAttribute(uv,2));
  out.setIndex(new THREE.BufferAttribute(t.index,1));
  out.addGroup(0,t.faceCount,0);out.addGroup(t.faceCount,t.edgeCount,1);
  out.computeVertexNormals();out.computeBoundingBox();out.computeBoundingSphere();
  out.userData.raqimPageGroups={faces:t.faceCount/3,sides:t.edgeCount/3};
  out.userData.raqimPaper={representation:'individual-closed-leaves',count:sheets,estimated:!(Number.isInteger(declared)&&declared>0&&declared<=400)};
  return out;
}

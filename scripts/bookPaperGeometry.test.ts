import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { leafTopology } from '../public/sahifa/paper-topology.mjs';
import { layerRectangularPageBlock } from '../public/sahifa/physical-paper.js';
import { DEFAULT_PARAMS, buildState, poseLeaves, NV, LC } from '../src/bookDesigner/engine';
import { PaperLayers } from '../src/bookDesigner/PaperLayers';

test('each indexed leaf is a separate consistently wound closed solid', () => {
  const t=leafTopology(5,16,4), edges=new Map<string,number>();
  const weld=(v:number)=>{const s=Math.floor(v/t.stride),k=v%t.stride;return s*2*t.n+(k<2*t.n?k:t.rimSource[k-2*t.n]);};
  for(let i=0;i<t.index.length;i+=3)for(let j=0;j<3;j++){
    const a=weld(t.index[i+j]),b=weld(t.index[i+(j+1)%3]),k=a+':'+b;
    edges.set(k,(edges.get(k)??0)+1);
  }
  for(const [k,n] of edges){const [a,b]=k.split(':');assert.equal(n,1);assert.equal(edges.get(b+':'+a),1);}
  assert.equal(t.faceCount+t.edgeCount,t.index.length);
});
test('requested pad sheet count is not silently capped at 100',()=>{
  const p={...DEFAULT_PARAMS,product:'PAPER' as const,paper:'A4',pages:160};
  const st=buildState(p);assert.equal(st.n,160);assert.equal(poseLeaves(p,st,true).length,160);
});
test('real thickness and fixed UV survive a pose',()=>{
  const p={...DEFAULT_PARAMS,product:'PAPER' as const,paper:'A4',pages:3};
  const st=buildState(p), t=st.c*.82, m=new THREE.MeshStandardMaterial();
  const a=new PaperLayers(1,NV,LC,st.W,st.Hh,t,[m,m]);
  a.update(poseLeaves(p,st,true),[2]);const g=a.geometry,pos=g.attributes.position;
  assert.equal(g.userData.raqimPaper.count,1);
  const x=new THREE.Vector3().fromBufferAttribute(pos,0),y=new THREE.Vector3().fromBufferAttribute(pos,NV*LC);
  assert.ok(Math.abs(x.distanceTo(y)-t)<1e-5);
  assert.equal(g.groups.length,2);
  assert.ok(g.index!.count/3>=1000);
  g.dispose();m.dispose();
});
test('legacy migration only replaces actual rectangular slabs',()=>{
  const m=new THREE.Mesh(new THREE.BoxGeometry(.75,.05,1.05));m.updateMatrixWorld(true);
  const g=layerRectangularPageBlock(m);assert.ok(g);assert.equal(g!.userData.raqimPaper.count,100);
  assert.equal(g!.groups.length,2);
  const sphere=new THREE.Mesh(new THREE.SphereGeometry(1));assert.equal(layerRectangularPageBlock(sphere),null);
});

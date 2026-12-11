import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {solid,framedBoard,bookPage,bendPage,triangleCount,MAX_TRIANGLES_PER_MESH} from '../src/scene/GeometryFactory';
import {createRoomGraph} from '../src/scene/SceneGraph';
import type {SceneManager} from '../src/scene/SceneManager';
test('geometry dimensions and page endpoints',()=>{
 const m=new THREE.MeshBasicMaterial();
 assert.throws(()=>solid({width:0,height:1,depth:1},m));
 const b=solid({width:2,height:3,depth:4},m);
 assert.deepEqual(new THREE.Box3().setFromObject(b).getSize(new THREE.Vector3()).toArray(),[2,3,4]);
 const frame=framedBoard(8,3,.2,.2,m,m);assert.equal(frame.children.length,5);
 const p=bookPage(2,3,m);bendPage(p,2,Math.PI,0);
 const pos=p.geometry.attributes.position;assert.ok(Math.abs(pos.getX(24)+2)<1e-6);
 b.geometry.dispose();p.geometry.dispose();frame.traverse(o=>{if(o instanceof THREE.Mesh)o.geometry.dispose()});m.dispose();
});
test('room hierarchy, transform validation and cycle prevention',()=>{
 const scene=new THREE.Scene(),objects=new Map<string,THREE.Object3D>();
 const manager={scene,objects,register(id:string,o:THREE.Object3D,parent?:string){o.userData.sceneId=id;(parent?objects.get(parent)!:scene).add(o);objects.set(id,o);return o}} as unknown as SceneManager;
 const graph=createRoomGraph(manager);
 assert.equal(graph.get('board').parent,graph.get('wall'));
 assert.equal(graph.get('books').parent,graph.get('table'));
 assert.throws(()=>graph.attach('table','books'));
 assert.throws(()=>graph.transform('table',{position:[NaN,0,0]}));
 graph.transform('table',{position:[1,2,3]});
 assert.deepEqual(graph.get('books').getWorldPosition(new THREE.Vector3()).toArray(),[1,2,3]);
});

test('configurable geometry budget',()=>{
 const m=new THREE.MeshBasicMaterial();
 const low=bookPage(2,3,m);assert.equal(triangleCount(low.geometry),48);
 const high=bookPage(2,3,m,1000,1000);assert.equal(triangleCount(high.geometry),MAX_TRIANGLES_PER_MESH);
 const rounded=solid({width:2,height:3,depth:4},m,.1,2);assert.ok(triangleCount(rounded.geometry)>12);
 for(const mesh of [low,high,rounded])mesh.geometry.dispose();m.dispose();
});

// Physical leaves: two numbered faces, one sheet, fixed hinge and arc length.
import {createPhysicalPaper,paperLeafPoints,turnedSheets} from '../src/scene/PhysicalPaper';
test('one sheet advances only after its front face, and all 120 faces fit 60 leaves',()=>{
 assert.equal(turnedSheets(1),0);assert.equal(turnedSheets(2),1);assert.equal(turnedSheets(3),1);assert.equal(turnedSheets(120),60);
 const a=paperLeafPoints(1,0),b=paperLeafPoints(1,1),mid=paperLeafPoints(1,.5);
 assert.ok(Math.abs(a.at(-1)![0]-1)<1e-6);assert.ok(Math.abs(b.at(-1)![0]+1)<1e-6);
 assert.ok(mid.at(-1)![1]>.9);assert.deepEqual(mid[0],[0,0]);
 assert.ok(Math.abs(mid.slice(1).reduce((sum,p,i)=>sum+Math.hypot(p[0]-mid[i][0],p[1]-mid[i][1]),0)-1)<1e-6);
});

test('full spread turn transfers one sheet right to left and reverses without changing total sheets',()=>{
 const mat=new THREE.MeshBasicMaterial();
 const rig=createPhysicalPaper(mat,{hinge:0,width:1,depth:1.4,centerZ:0,baseY:0,thickness:.001});
 rig.setPage(2,120);assert.equal(rig.leftCount,1);assert.equal(rig.rightCount,59);
 rig.setPage(4,120);assert.equal(rig.turning,true);
 rig.update(performance.now()+260);
 const leaf=rig.root.getObjectByName('flexible-two-sided-sheet') as THREE.Mesh;
 assert.ok(leaf.visible);
 const pos=leaf.geometry.attributes.position;
 assert.ok(Array.from({length:pos.count},(_,i)=>pos.getY(i)).some(y=>y>.8));
 rig.update(performance.now()+600);
 assert.equal(rig.turning,false);assert.equal(rig.leftCount,2);assert.equal(rig.rightCount,58);assert.equal(leaf.visible,false);
 rig.setPage(2,120);assert.ok(rig.turning);rig.update(performance.now()+600);
 assert.equal(rig.leftCount,1);assert.equal(rig.rightCount,59);rig.dispose();mat.dispose();
});

test('corner drag previews the flexible paper and cancels without changing page counts',()=>{
 const mat=new THREE.MeshBasicMaterial();
 const rig=createPhysicalPaper(mat,{hinge:0,width:1,depth:1.4,centerZ:0,baseY:0,thickness:.001});
 rig.setPage(2,120);rig.previewLeaf(1,.5);
 const leaf=rig.root.getObjectByName('flexible-two-sided-sheet') as THREE.Mesh;
 assert.ok(leaf.visible);assert.equal(rig.leftCount,1);rig.cancelPreview();assert.ok(!leaf.visible);
 rig.previewLeaf(1,.6);rig.setPage(4,120);assert.ok(rig.turning);rig.update(performance.now()+600);
 assert.equal(rig.leftCount,2);assert.equal(rig.rightCount,58);rig.dispose();mat.dispose();
});

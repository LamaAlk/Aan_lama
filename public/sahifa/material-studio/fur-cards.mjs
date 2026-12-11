import * as THREE from 'three';
import {clamp,stableRandom,qualityBudget} from './material-core.mjs';
const V=()=>new THREE.Vector3(),U=()=>new THREE.Vector2();
function reader(tex){
 if(!tex?.image?.getContext)return null;
 const c=tex.image,{width:w,height:h}=c,d=c.getContext('2d').getImageData(0,0,w,h).data;
 return uv=>{const p=tex.transformUv(uv.clone());const i=(clamp(Math.floor(p.y*h),0,h-1)*w+clamp(Math.floor(p.x*w),0,w-1))*4;return [d[i]/255,d[i+1]/255,d[i+2]/255,d[i+3]/255];};
}
function mapDirectionToUV(tex,x,y){const e=tex.matrix.elements;const a=e[0],b=e[3],c=e[1],d=e[4],det=a*d-b*c;if(Math.abs(det)<1e-9)return Math.atan2(y,x);if(tex.flipY)y=-y;return Math.atan2((-c*x+a*y)/det,(d*x-b*y)/det);}
function defaultAlpha(){const c=Object.assign(document.createElement('canvas'),{width:128,height:128}),g=c.getContext('2d'),rand=stableRandom(221);g.fillStyle='#000';g.fillRect(0,0,128,128);g.lineCap='round';for(let i=0;i<42;i++){const x=15+rand()*98,y=8+rand()*54;g.strokeStyle=`rgb(${170+Math.floor(rand()*85)},${170+Math.floor(rand()*85)},${170+Math.floor(rand()*85)})`;g.lineWidth=1+rand()*1.6;g.beginPath();g.moveTo(40+rand()*48,126);g.quadraticCurveTo(x+rand()*20,62,x,y);g.stroke();}return c;}
function cardGeometry(){
 // Two crossed segmented strips, with a tapered top; UV v=0 at root, v=1 at tip.
 const p=[],uv=[],idx=[];for(let plane=0;plane<2;plane++){
  const o=p.length/3;for(let j=0;j<=3;j++){const t=j/3,w=.5*(1-.55*t);for(const s of [-1,1]){const x=s*w,z=.12*t*t;p.push(plane===0?x:z,t,plane===0?z:x);uv.push(s===-1?0:1,t);}}
  for(let j=0;j<3;j++){const a=o+2*j;idx.push(a,a+1,a+2,a+1,a+3,a+2);}
 }const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();return g;
}
function triangleTable(mesh,materialIndex){const g=mesh.geometry,p=g.attributes.position,uv=g.attributes.uv,ix=g.index;if(!uv||!p)throw Error('Fur needs surface UV and positions');const table=[];let total=0;const a=V(),b=V(),c=V(),ab=V(),ac=V();const groups=materialIndex===null?[{start:0,count:ix?.count??p.count}]:g.groups.filter(x=>x.materialIndex===materialIndex);for(const group of groups){for(let i=group.start;i+2<group.start+group.count;i+=3){const t=[0,1,2].map(j=>ix?ix.getX(i+j):i+j);a.fromBufferAttribute(p,t[0]);b.fromBufferAttribute(p,t[1]);c.fromBufferAttribute(p,t[2]);const area=ab.subVectors(b,a).cross(ac.subVectors(c,a)).length()*.5;if(area<=1e-12)continue;total+=area;table.push({t,total});}}return {table,total};}
function choose(table,x){let a=0,b=table.length-1;while(a<b){const m=(a+b)>>1;if(table[m].total<x)a=m+1;else b=m;}return table[a].t;}
export function makeFurCards({surface,materialIndex=null,bundle,unitsPerMeter,projectedPx,selected,quality='medium',seed=143,maxCards=5500}){
 const r=bundle.recipe;if(r.family!=='fur'||!selected)return null;
 const count=Math.min(maxCards,qualityBudget(projectedPx,selected,quality));if(!count||r.fur.density===0)return null;
 if(surface.isSkinnedMesh||surface.morphTargetInfluences?.length)throw Error('Fur requires CPU-deformed positions or a dedicated skinning adapter');
 const {table,total}=triangleTable(surface,materialIndex);if(!table.length)return null;
 const rng=stableRandom(seed),geo=cardGeometry(),alpha=new THREE.CanvasTexture(bundle.sources.furAlpha||defaultAlpha());alpha.colorSpace=THREE.NoColorSpace;alpha.flipY=true;
 const mat=new THREE.MeshPhysicalMaterial({color:0xffffff,alphaMap:alpha,alphaTest:.32-.18*r.fur.softness,transparent:false,side:THREE.DoubleSide,roughness:r.props.roughness,metalness:0,sheen:r.props.sheen,sheenColor:new THREE.Color('#eeeeee'),sheenRoughness:r.props.sheenRoughness,specularIntensity:r.props.specular,depthWrite:true});
 const cards=new THREE.InstancedMesh(geo,mat,count);cards.name='RAQIM_FurCards';cards.userData.raqimTransient=true;cards.castShadow=false;cards.receiveShadow=true;cards.frustumCulled=false;cards.instanceMatrix.setUsage(THREE.DynamicDrawUsage);surface.add(cards);
 const getColor=reader(bundle.material.map),getFlow=reader(bundle.inputs.flow),getDensity=reader(bundle.inputs.density),getLength=reader(bundle.inputs.length),getNormal=reader(bundle.material.normalMap);
 const g=surface.geometry,uv=g.attributes.uv,uvA=U(),uvB=U(),uvC=U(),anchors=[];
 for(let attempt=0;attempt<count&&anchors.length<count;attempt++){
  const t=choose(table,rng()*total),s=Math.sqrt(rng()),q=rng(),weights=[1-s,s*(1-q),s*q];uvA.fromBufferAttribute(uv,t[0]);uvB.fromBufferAttribute(uv,t[1]);uvC.fromBufferAttribute(uv,t[2]);const rootUV=uvA.clone().multiplyScalar(weights[0]).addScaledVector(uvB,weights[1]).addScaledVector(uvC,weights[2]);
  if(rng()>r.fur.density*(getDensity?getDensity(rootUV)[0]:1))continue;
  let angle=THREE.MathUtils.degToRad(r.fur.directionDeg);if(getFlow){const [x,y]=getFlow(rootUV);if(Math.hypot(x*2-1,y*2-1)>.08)angle+=mapDirectionToUV(bundle.inputs.flow,x*2-1,y*2-1);}else if(r.fur.flowFromNormal&&getNormal){const [x,y]=getNormal(rootUV);if(Math.hypot(x*2-1,y*2-1)>.08)angle+=mapDirectionToUV(bundle.material.normalMap,-(y*2-1),x*2-1);}
  angle+=(rng()-.5)*(1-r.fur.clump)*1.1;
  const length=(.45+.55*(getLength?getLength(rootUV)[0]:1))*(.75+.5*rng())*r.fur.lengthMM*unitsPerMeter/1000;
  const width=r.fur.widthMM*unitsPerMeter/1000*(.75+.5*rng());
  const rgb=getColor?.(rootUV);const color=rgb?new THREE.Color().setRGB(rgb[0],rgb[1],rgb[2],THREE.SRGBColorSpace).multiply(bundle.material.color):bundle.material.color.clone();color.multiplyScalar(.84+rng()*.16);
  cards.setColorAt(anchors.length,color);anchors.push({t,weights,angle,length,width});
 }
 cards.count=anchors.length;if(cards.instanceColor)cards.instanceColor.needsUpdate=true;
 const a=V(),b=V(),c=V(),ab=V(),ac=V(),n=V(),tangent=V(),bitangent=V(),root=V(),dir=V(),x=V(),z=V(),mat4=new THREE.Matrix4(),scale=V();
 function update(){const p=surface.geometry.attributes.position;for(let i=0;i<anchors.length;i++){const {t,weights,angle,length,width}=anchors[i];a.fromBufferAttribute(p,t[0]);b.fromBufferAttribute(p,t[1]);c.fromBufferAttribute(p,t[2]);ab.subVectors(b,a);ac.subVectors(c,a);n.crossVectors(ab,ac).normalize();uvA.fromBufferAttribute(uv,t[0]);uvB.fromBufferAttribute(uv,t[1]);uvC.fromBufferAttribute(uv,t[2]);const u1=uvB.x-uvA.x,v1=uvB.y-uvA.y,u2=uvC.x-uvA.x,v2=uvC.y-uvA.y,det=u1*v2-u2*v1;
  if(Math.abs(det)>1e-8){tangent.copy(ab).multiplyScalar(v2/det).addScaledVector(ac,-v1/det).normalize();bitangent.copy(ab).multiplyScalar(-u2/det).addScaledVector(ac,u1/det).normalize();}else{tangent.copy(ab).normalize();bitangent.crossVectors(n,tangent).normalize();}
  dir.copy(tangent).multiplyScalar(Math.cos(angle)).addScaledVector(bitangent,Math.sin(angle)).normalize().multiplyScalar(r.fur.lean).addScaledVector(n,Math.max(.15,1-r.fur.lean)).normalize();
  x.crossVectors(n,dir);if(x.lengthSq()<1e-8)x.copy(tangent);x.normalize();z.crossVectors(x,dir).normalize();root.copy(a).multiplyScalar(weights[0]).addScaledVector(b,weights[1]).addScaledVector(c,weights[2]).addScaledVector(n,.00003*unitsPerMeter);mat4.makeBasis(x,dir,z);scale.set(width,length,width);mat4.scale(scale);mat4.setPosition(root);cards.setMatrixAt(i,mat4);
 }cards.instanceMatrix.needsUpdate=true;}
 update();return {mesh:cards,update,dispose(){cards.removeFromParent();geo.dispose();mat.dispose();alpha.dispose();cards.dispose();}};
}

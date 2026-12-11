import * as THREE from 'three';
import {bootTask} from '../utils/bootProfiler';
export type SurfaceKind='wood'|'leather'|'paper'|'metal'|'glass';
export type MapKind='map'|'normalMap'|'bumpMap'|'roughnessMap'|'metalnessMap'|'displacementMap'|'aoMap';
export type SurfaceSettings={color:string;roughness:number;metalness:number;clearcoat:number;clearcoatRoughness:number;transmission:number;thickness:number;ior:number;bumpScale:number;normalStrength:number;displacementScale:number;displacementBias:number;aoIntensity:number;repeatX:number;repeatY:number;rotation:number;mirrorX:boolean;mirrorY:boolean;flipX:boolean;flipY:boolean;offsetX:number;offsetY:number;resolution:number;surfaceAspect?:number;sheen:number};
const base:SurfaceSettings={color:'#ffffff',roughness:.7,metalness:0,clearcoat:0,clearcoatRoughness:.4,transmission:0,thickness:.01,ior:1.5,bumpScale:.02,normalStrength:1,displacementScale:0,displacementBias:0,aoIntensity:1,repeatX:1,repeatY:1,rotation:0,mirrorX:false,mirrorY:false,flipX:false,flipY:false,offsetX:0,offsetY:0,resolution:0,sheen:0};
const presets:Record<SurfaceKind,Partial<SurfaceSettings>>={wood:{roughness:.55,clearcoat:.15},leather:{roughness:.68,sheen:.25},paper:{roughness:.9},metal:{metalness:1,roughness:.28},glass:{transmission:1,roughness:.08,thickness:.05,ior:1.5}};
const white=new THREE.Color(1,1,1);
/** specular: strength of the mirror-like reflection; sheen: soft velvet edge light; clearcoat: thin waxed/varnished layer. */
const finishLooks:Record<SurfaceKind,{specular:number;sheen:number;sheenRoughness:number;sheenLift:number;clearcoat:number;clearcoatRoughness:number;env:number}>={
 leather:{specular:.55,sheen:.32,sheenRoughness:.55,sheenLift:.35,clearcoat:.08,clearcoatRoughness:.55,env:1},
 paper:{specular:.3,sheen:.18,sheenRoughness:.9,sheenLift:.6,clearcoat:0,clearcoatRoughness:.4,env:.85},
 wood:{specular:.75,sheen:0,sheenRoughness:.5,sheenLift:0,clearcoat:.2,clearcoatRoughness:.32,env:1},
 metal:{specular:1,sheen:0,sheenRoughness:.5,sheenLift:0,clearcoat:0,clearcoatRoughness:.4,env:1.1},
 glass:{specular:1,sheen:0,sheenRoughness:.5,sheenLift:0,clearcoat:0,clearcoatRoughness:.4,env:1},
};
type Entry={kind:SurfaceKind;material:THREE.MeshPhysicalMaterial;settings:SurfaceSettings;maps:Map<MapKind,THREE.Texture>;versions:Map<MapKind,number>};
export class MaterialManager {
 private entries=new Map<string,Entry>();
 private loader=new THREE.TextureLoader();
 constructor(private maxAnisotropy=8,private maxTextureSize=4096){}
 create(id:string,kind:SurfaceKind,patch:Partial<SurfaceSettings>={}){
 if(this.entries.has(id))throw Error('Duplicate material: '+id);
 const e:Entry={kind,material:new THREE.MeshPhysicalMaterial(),settings:{...base,...presets[kind],...patch},maps:new Map(),versions:new Map()};
 this.entries.set(id,e);this.apply(e);return e.material;
 }
 private entry(id:string){const e=this.entries.get(id);if(!e)throw Error('Unknown material: '+id);return e}
 get(id:string){return this.entry(id).material}
 update(id:string,patch:Partial<SurfaceSettings>){const e=this.entry(id);Object.assign(e.settings,patch);this.apply(e)}
 private transform(t:THREE.Texture,s:SurfaceSettings){
 const wrapS=s.mirrorX?THREE.MirroredRepeatWrapping:THREE.RepeatWrapping,wrapT=s.mirrorY?THREE.MirroredRepeatWrapping:THREE.RepeatWrapping;
 if(t.wrapS!==wrapS||t.wrapT!==wrapT){t.wrapS=wrapS;t.wrapT=wrapT;t.needsUpdate=true;}
 const image=t.image as {width?:number;height?:number}|undefined;
 const aspectFactor=s.surfaceAspect&&image?.width&&image.height?image.width/image.height/s.surfaceAspect:1;
 t.repeat.set(Math.max(.001,Math.abs(s.repeatX))*(s.flipX?-1:1),Math.max(.001,Math.abs(s.repeatY))*aspectFactor*(s.flipY?-1:1));t.center.set(.5,.5);t.rotation=THREE.MathUtils.degToRad(s.rotation);t.offset.set(s.offsetX,s.offsetY+(s.surfaceAspect?1-t.repeat.y:0));t.updateMatrix();
 }
 private apply(e:Entry){const s=e.settings,m=e.material,c=(n:number)=>THREE.MathUtils.clamp(n,0,1);
 m.color.set(s.color);m.roughness=c(s.roughness);m.metalness=c(s.metalness);m.clearcoat=c(s.clearcoat);m.clearcoatRoughness=c(s.clearcoatRoughness);m.transmission=c(s.transmission);m.thickness=Math.max(0,s.thickness);m.ior=THREE.MathUtils.clamp(s.ior,1,2.333);m.bumpScale=s.bumpScale;m.normalScale.set(s.normalStrength,s.normalStrength);m.displacementScale=s.displacementScale;m.displacementBias=s.displacementBias;m.aoMapIntensity=c(s.aoIntensity);m.sheen=c(s.sheen);m.sheenColor.set(s.color);this.finish(e);for(const t of e.maps.values())this.transform(t,s);m.needsUpdate=true;
 }
 /** Physical touches per surface so leather, paper and wood answer light the way the real ones do. */
 private finish(e:Entry){const s=e.settings,m=e.material,look=finishLooks[e.kind];
 m.specularIntensity=look.specular;
 m.sheen=Math.max(m.sheen,look.sheen);
 m.sheenRoughness=look.sheenRoughness;
 m.sheenColor.set(s.color).lerp(white,look.sheenLift);
 if(look.clearcoat>m.clearcoat){m.clearcoat=look.clearcoat;m.clearcoatRoughness=Math.max(m.clearcoatRoughness,look.clearcoatRoughness)}
 m.envMapIntensity=look.env;
 }
 async setMap(id:string,kind:MapKind,url:string|null){
 const e=this.entry(id),version=(e.versions.get(kind)||0)+1;e.versions.set(kind,version);
 if(!url){e.maps.get(kind)?.dispose();e.maps.delete(kind);e.material[kind]=null;e.material.needsUpdate=true;return}
 const t=await bootTask('material: '+id+'/'+kind,()=>this.loader.loadAsync(url));
 if(this.entries.get(id)!==e||e.versions.get(kind)!==version){t.dispose();return}
 const limit=Math.min(this.maxTextureSize,e.settings.resolution>0?e.settings.resolution:this.maxTextureSize);
 if(limit>0&&t.image?.width&&t.image?.height){const k=Math.min(1,limit/Math.max(t.image.width,t.image.height));if(k<1){const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(t.image.width*k));canvas.height=Math.max(1,Math.round(t.image.height*k));const ctx=canvas.getContext('2d');if(ctx){ctx.drawImage(t.image,0,0,canvas.width,canvas.height);(t as THREE.Texture).image=canvas}}}
 t.anisotropy=Math.max(1,Math.min(16,this.maxAnisotropy));t.generateMipmaps=true;t.minFilter=THREE.LinearMipmapLinearFilter;t.magFilter=THREE.LinearFilter;
 t.colorSpace=kind==='map'?THREE.SRGBColorSpace:THREE.NoColorSpace;this.transform(t,e.settings);t.needsUpdate=true;
 e.maps.get(kind)?.dispose();e.maps.set(kind,t);e.material[kind]=t;e.material.needsUpdate=true;
 }
 snapshot(id:string){return {...this.entry(id).settings}}
 remove(id:string){const e=this.entries.get(id);if(!e)return;for(const t of e.maps.values())t.dispose();e.material.dispose();this.entries.delete(id)}
 dispose(){for(const id of this.entries.keys())this.remove(id)}
}

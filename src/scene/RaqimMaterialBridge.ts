import { MaterialManager, type SurfaceKind } from './MaterialManager';
import { PARTS, readParts, partColor, partMaterial, repeatTile, type PartKey, type PartsState } from '../utils/partsStore';
import { finishColor, finishMaps } from './SurfaceMaps';
import { commodeWoodSources } from './CommodeWood';
import { materialTile } from '../utils/materialLibrary';
import { reliefNormal } from '../utils/readyTextures';
import corkColor from '../assets/textures/cork-board/color.webp';
import corkNormal from '../assets/textures/cork-board/normal-gl.webp';
import corkRoughness from '../assets/textures/cork-board/roughness.webp';
import corkHeight from '../assets/textures/cork-board/height.webp';
import corkAO from '../assets/textures/cork-board/ao.webp';

const kinds:Record<PartKey,SurfaceKind>={'notebook-cover':'leather','notebook-paper':'paper','notebook-binding':'leather','calendar-paper':'paper','calendar-leather':'leather',whiteboard:'paper','board-frame':'wood',pins:'metal',notes:'paper',table:'wood',wall:'paper'};
const finishes = {
 'notebook-paper': 'paper', 'calendar-paper': 'paper',
 'notebook-cover': 'leather', 'notebook-binding': 'leather', 'calendar-leather': 'leather',
} as const;
const previewColors: Partial<Record<PartKey,string>> = {
 wall:'#c9bdb0', whiteboard:'#354b42', 'board-frame':'#704e35', 'notebook-paper':'#f2e9d7', 'notebook-cover':'#543422',
 'notebook-binding':'#5b3528', 'calendar-paper':'#e8dfcc', 'calendar-leather':'#424d43',
};
export type PreviewCover = { colorUrl?: string; normalUrl?: string };
export class RaqimMaterialBridge {
 readonly manager:MaterialManager;
 private signatures=new Map<string,string>();
 private notebookCover:PreviewCover={};
 setNotebookCover(cover:PreviewCover){this.notebookCover=cover;return this.sync()}
 private listener=()=>{void this.sync().catch(this.onError)};
 constructor(private onError:(error:unknown)=>void=console.error,anisotropy=8,maxTextureSize=4096){
 this.manager=new MaterialManager(anisotropy,maxTextureSize);
 for(const p of PARTS)this.manager.create(p.key,kinds[p.key]);
 window.addEventListener('raqim-parts-change',this.listener);
 window.addEventListener('raqim-repeat-tile-ready',this.listener);
 window.addEventListener('resize',this.listener);
 }
 async sync(state:PartsState=readParts()){
 const tasks:Promise<void>[]=[];
 for(const p of PARTS){
 const l=state.looks?.[p.key]||{},lib=partMaterial(p.key,state),pattern=l.repeatPattern||{};
 const finish=l.mat==='none'?undefined:finishes[p.key as keyof typeof finishes];
 const color=state.colors[p.key]||previewColors[p.key]||partColor(p.key,state);
 const cover=p.key==='notebook-cover'?this.notebookCover:undefined;
 const partRelief=l.img?reliefNormal(l.relief):undefined;
 const plainWall=p.key==='wall';
 const cork=p.key==='whiteboard'&&!l.img&&!lib&&l.mat!=='none';
 const table=p.key==='table';
 const wood=table?commodeWoodSources(l):null;
 const bump=plainWall||cork||wood?.height===false?null:l.bump||null;
 const rawSource=plainWall||wood?.color===false?null:l.img||cover?.colorUrl||(cork?corkColor:lib?materialTile(lib):finish?finishColor(finish,color):null);
 const tablePattern={overlap:18,...l.repeatPattern};
 const resolution=l.textureResolution??(table?2048:0);
 const tableColor=table&&rawSource?repeatTile(rawSource,tablePattern,resolution,l,true):null;
 const tableBump=table&&bump?repeatTile(bump,tablePattern,resolution,undefined,true):null;
 const source=tableColor?.url||rawSource;
 const maps=finish&&!l.img&&!lib?.image?finishMaps(finish):null;
 const repeat=100/Math.max(1,l.scale??100);
 const tileFactor=tableColor?.factor??tableBump?.factor??1;
 const textureRepeat=repeat/tileFactor;
 // Notebook leather keeps source resolution; only the GPU hardware limit applies.
 const mapLimit=p.key==='notebook-cover'||p.key==='notebook-binding'||/book/i.test(p.key)?0:resolution*tileFactor;
 this.manager.update(p.key,{color:source?'#ffffff':color,repeatX:cork?textureRepeat*2:textureRepeat,repeatY:textureRepeat,surfaceAspect:p.key==='notebook-cover'?1/1.5:undefined,rotation:table?0:pattern.angle??0,mirrorX:!table&&!!pattern.mirror,mirrorY:!table&&!!pattern.mirror,flipX:!table&&!!pattern.flipX,flipY:!table&&!!pattern.flipY,roughness:(l.rough??(cork?100:(cover?.normalUrl||partRelief)?83:table?60:finish==='leather'?100:finish||plainWall||p.key==='whiteboard'?94:70))/100,sheen:(cover?.normalUrl||partRelief) ? .42 : 0,clearcoat:(l.sheen??0)/100,bumpScale:(l.reliefDepth??50)/100*.03,resolution:mapLimit,normalStrength:cork ? .7 : 1,displacementScale:cork ? .01 : 0,displacementBias:cork ? -.005 : 0,aoIntensity:cork ? .75 : 1});
 for(const [kind,url] of [['map',source],['bumpMap',tableBump?.url||bump],['normalMap',bump?null:partRelief??cover?.normalUrl??(cork?corkNormal:maps?.normal??null)],['roughnessMap',cork?corkRoughness:maps?.roughness??null],['displacementMap',cork?corkHeight:null],['aoMap',cork?corkAO:null]] as const){
 const key=p.key+'/'+kind,signature=JSON.stringify([url,mapLimit]);
 if(this.signatures.get(key)===signature)continue;
 this.signatures.set(key,signature);
 tasks.push(this.manager.setMap(p.key,kind,url).catch(error=>{if(this.signatures.get(key)===signature)this.signatures.delete(key);throw error}));
 }
 }
 await Promise.all(tasks);
 }
 get(key:PartKey){return this.manager.get(key)}
 dispose(){window.removeEventListener('raqim-parts-change',this.listener);window.removeEventListener('raqim-repeat-tile-ready',this.listener);window.removeEventListener('resize',this.listener);this.manager.dispose();this.signatures.clear()}
}

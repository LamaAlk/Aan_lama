import { OPEN_DESK_BOOK_EVENT } from '../utils/deskBookPages';
import {beginBootPhase,bootSync,bootTask,reportDeskReady} from '../utils/bootProfiler';
import {MODEL_CHANGE,getModel,modelSelection,loadModel,modelPlacements,placeModel,MODEL_DRAG_TYPE} from '../scene/UserModelLibrary';
import { BookOpen, CalendarDays, Camera, ChevronLeft, ChevronRight, Home, LampDesk, Library, Maximize2, Minimize2, NotebookPen, Presentation, Settings, type LucideIcon } from 'lucide-react';
import { dominantSkyLight, makeSkyLightTexture } from '../scene/SkyLightTexture';
import { DEFAULT_WINDOW_SKY, WindowDaylight, windowLightDefaults, windowSkyOf } from '../scene/WindowDaylight';
import { DeskCameraFields, DeskLensField } from './DeskCameraFields';
import { projectDeskSurfaces, type DeskBookContent } from '../scene/DeskSurfaceProjection';
import topWoodUrl from '../assets/textures/table-warm-oak.webp';
import {PAPER_DRAG_EVENT} from './DeskPageGrip';
import { DeskPreviewBook } from './DeskPreviewBook';
import { DeskBookLoading } from './DeskBookLoading';
import { applyStudioBeam } from '../scene/StudioBeam';
import { loadStudioSky } from '../scene/CustomStudioSky';
import { skyLightDefaults } from '../scene/StudioLighting';
import { bindCommodeDrawers, loadCommodeTable } from '../scene/CommodeTable';
import { BINDER_REGION_SELECT, loadBinderAtlas } from '../scene/BinderAtlas';
import { readParts, writeParts } from '../utils/partsStore';
import React,{useEffect,useRef,useState} from 'react';
import * as THREE from 'three';
import {SceneManager,type CameraAxis,type CameraField,type CameraTransform} from '../scene/SceneManager';
import {deskCameraKeyMotion,readCameraStations,saveCameraStations,type DeskCameraStation} from '../scene/DeskCameraStations';
import {CameraManager,deskCameraAngles,deskLensRange} from '../scene/CameraManager';
import {createRoomGraph} from '../scene/SceneGraph';
import {solid,framedBoard} from '../scene/GeometryFactory';
import {RaqimMaterialBridge,type PreviewCover} from '../scene/RaqimMaterialBridge';
import {InteractionManager} from '../scene/InteractionManager';
import {disposeModel} from '../scene/OpenModels';
import { deskBookModel } from '../scene/DeskBooks3D';
import { WB_EVENT, type WhiteboardRequest } from './Whiteboard';
import {notebookModel} from '../scene/NotebookModel';
import {calendarModel} from '../scene/DeskModels';
import {DeskStick} from './DeskStick';
import {lampModel} from '../scene/LampModels';
import {stickyNote} from '../scene/StickyNotes';
import {BoardLayer,noteColors,readBoardState,type BoardLayout,type BoardState} from '../scene/BoardLayer';
import {deskStationPresets} from '../scene/DeskStationPresets';
import {useLamps} from './LightingStudio';
const bookTitles={square:'الدفتر المربّع',portrait:'الدفتر الطولي',landscape:'الدفتر العرضي'};
const deskLensKey='raqim.webgl.focal-length';
function savedFocalLength() {
 try {
  const raw=localStorage.getItem(deskLensKey);
  const value=Number(raw);
  return raw!==null&&Number.isFinite(value) ? THREE.MathUtils.clamp(value,deskLensRange.min,deskLensRange.max) : null;
 } catch { return null; }
}

const primaryNotebookIds=new Set(['notebook','binder-sample']);
const stationIcons:Record<string,LucideIcon>={desk:LampDesk,board:Presentation,notebook:NotebookPen,calendar:CalendarDays};

export function UnifiedScene({cover,content,onBookOptions}:{key?:string;cover?:PreviewCover;content?:DeskBookContent;onBookOptions?:(id:string)=>void}){
 const [readerId,setReaderId]=useState<string|null>(null);
 const [sidePlans,setSidePlans]=useState(false);
 const readerRef=useRef(readerId);readerRef.current=readerId;
 const sidePlansRef=useRef(sidePlans);sidePlansRef.current=sidePlans;
 const changeSideSection=(plans:boolean)=>setSidePlans(plans);
 const contentRef=useRef(content);contentRef.current=content;
 useEffect(()=>{
  const open=(event:Event)=>{
   const id=(event as CustomEvent<string>).detail;
   if(!contentRef.current?.books.some(book=>book.id===id))return;
   setSidePlans(false);setReaderId(id);setSelected(id);
   runtime.current?.camera.tiltHead(deskCameraAngles.top);
   setPreset(null);setActiveStation(null);setFocusMode(null);
  };
  window.addEventListener(OPEN_DESK_BOOK_EVENT,open);
  return()=>window.removeEventListener(OPEN_DESK_BOOK_EVENT,open);
 },[]);
 const bookOptions=useRef(onBookOptions);
 bookOptions.current=onBookOptions;
 const host=useRef<HTMLDivElement>(null);
 const [loading,setLoading]=useState(true);
 const cameraPanel=useRef<HTMLElement>(null);
 const [cameraPanelOpen,setCameraPanelOpen]=useState(false);
 const [cameraLocks,setCameraLocks]=useState<string[]>(['rotation.z','rotation.y']);
 const toggleCameraLock=(key:string)=>setCameraLocks(old=>old.includes(key)?old.filter(v=>v!==key):[...old,key]);
 useEffect(()=>{runtime.current?.camera.setLocks(cameraLocks)},[cameraLocks]);
 const focusButtons=useRef<Record<string,HTMLButtonElement|null>>({});
 const [stations,setStations]=useState(readCameraStations);
 const [activeStation,setActiveStation]=useState<number|null>(null);
 const [stationsError,setStationsError]=useState(false);
 const [focalLength,setFocalLength]=useState(savedFocalLength);
 const [boardState,setBoardState]=useState<BoardState>(readBoardState);
 const [boardPanel,setBoardPanel]=useState(false);
 const [focusMode,setFocusMode]=useState<'board'|'notebook'|'calendar'|null>(null);
 const focusRef=useRef(focusMode);focusRef.current=focusMode;
 const previousFocus=useRef<{transform:CameraTransform;focal:number|null;boardPanel:boolean}|null>(null);
 const [boardDraft,setBoardDraft]=useState<{mode:'note'|'text';text:string;color:string}|null>(null);
 const [boardNotice,setBoardNotice]=useState('');
 const [preset,setPreset]=useState<string|null>(null);
 const stepPage=(direction:1|-1)=>{
  if(!content)return;
  if(!content.renderedSpread){content.onNotebookPages();return}
  content.onPage(direction);
 };
 const imageInput=useRef<HTMLInputElement>(null);
 const runtime=useRef<{scene:SceneManager;camera:CameraManager;lamps:Record<string,THREE.SpotLight>;syncSupplemental:()=>void;materials:RaqimMaterialBridge;board:BoardLayer}|null>(null);
 const lamps=useLamps();const [error,setError]=useState('');const [selected,setSelected]=useState('');const [renderSize,setRenderSize]=useState({width:0,height:0});
 useEffect(()=>{
 if(!host.current)return;
 const finishScene=beginBootPhase('scene: mount to ready');
 const hostElement=host.current;
 let scene:SceneManager;
 try{scene=bootSync('scene: create renderer',()=>new SceneManager(hostElement))}catch(e){finishScene('error');setError(String(e));return}
 const camera=new CameraManager(scene);camera.setLocks(cameraLocks);
 const onSceneError=(event:Event)=>setError(String((event as CustomEvent).detail));
 scene.host.addEventListener('raqim:scene-error',onSceneError);
 const onRenderSize=(event:Event)=>{
  camera.fitViewport();
  setRenderSize((event as CustomEvent<{width:number;height:number}>).detail);
 };
 const initialSize=scene.renderer.getDrawingBufferSize(new THREE.Vector2());
 setRenderSize({width:initialSize.x,height:initialSize.y});
 scene.host.addEventListener('raqim:render-size',onRenderSize);
 const tableWidth=10,originalTableDepth=3.4,wallWidth=14;
 const tableDepth=originalTableDepth*.8;
 const tableFront=originalTableDepth/2;
 const tableBack=tableFront-tableDepth;
 const tableCenterZ=(tableFront+tableBack)/2;
 const fitRearEdge=(object:THREE.Object3D)=>{
  const bounds=new THREE.Box3().setFromObject(object);
  if(bounds.min.z<tableBack&&bounds.min.z>=-originalTableDepth/2-.02){
   object.position.z+=Math.min(tableBack-bounds.min.z,Math.max(0,tableFront-bounds.max.z));
  }
 };
 const materials=new RaqimMaterialBridge(e=>setError(String(e)),scene.renderer.capabilities.getMaxAnisotropy(),scene.renderer.capabilities.maxTextureSize);
 const graph=createRoomGraph(scene);
 const desk=host.current.closest<HTMLElement>('[data-desk-surface]');
 const stopProjecting=desk ? projectDeskSurfaces(scene,desk) : undefined;
 const windowLight=new THREE.SpotLight(0xffe7c7,115,13,Math.PI/5,.82,2);
 windowLight.position.set(-2.4,4.5,-1.9);windowLight.target.position.set(1.8,.86,.25);
 windowLight.castShadow=true;windowLight.shadow.mapSize.set(1024,1024);
 windowLight.shadow.normalBias=.02;scene.scene.add(windowLight,windowLight.target);
 const add=(id:string,mesh:THREE.Object3D)=>graph.get(id).add(mesh);
 const plainFloor=new THREE.MeshPhysicalMaterial({color:'#382e27',roughness:.93});
 add('floor',solid({width:14,height:.12,depth:10},plainFloor));
 // The existing tabletop coordinates stay fixed. Five scene units represent one metre.
 graph.get('floor').position.set(0,-2.95,0);
 const tableHeight=.8,tabletopY=.11,floorY=-2.89;
 const tabletopBounds=new THREE.Mesh(new THREE.BoxGeometry(tableWidth,.22,tableDepth));
 tabletopBounds.position.z=tableCenterZ;
 tabletopBounds.visible=false;
 add('table',tabletopBounds);
 graph.get('table').position.y=tableHeight;
 const wallFrame=new THREE.Mesh(new THREE.BoxGeometry(wallWidth,7,.15));
 wallFrame.visible=false;add('wall',wallFrame);
 const wall=solid({width:wallWidth,height:9.89,depth:.15},materials.get('wall'));
 wall.castShadow=false;
 wall.position.y=.055;add('wall',wall);
 graph.get('wall').position.set(0,2,tableBack-.4-.075);
 const frameMaterial=materials.get('board-frame');
 const boardWidth=tableWidth*.56,boardHeight=2.6,boardDepth=.1,boardRail=.075;
 const board=framedBoard(boardWidth,boardHeight,boardDepth,boardRail,frameMaterial,materials.get('whiteboard'),[64,32]);
 const [panel]=board.children;
 add('board-surface',panel);
 add('board-frame',board);
 const tray=solid({width:boardWidth*.94,height:.06,depth:.2},frameMaterial,.014,2);
 tray.position.set(0,-1.29,.12);add('board-frame',tray);
 graph.get('board').position.set(0,.42,.19);
 const boardLayer=new BoardLayer(panel as THREE.Mesh,boardWidth-2*boardRail,boardHeight-2*boardRail,boardDepth*.3+.001);
 boardLayer.onChange=state=>setBoardState({...state});
 add('board-content',boardLayer.group);
 const boardLamp=lampModel('board');boardLamp.position.set(0,1.85,.45);add('wall',boardLamp);
 // The bar spans the same share of the (wider) board as before; the wash strip is sized, not scaled.
 const boardLampStretch=boardWidth*.7/3.5;boardLamp.scale.x=boardLampStretch;
 boardLamp.traverse(o=>{if(o instanceof THREE.RectAreaLight)o.width*=boardLampStretch});
 const cornerLamp=lampModel('corner');
 const cornerLampScale=3;
 cornerLamp.position.set(5.36,-3.69,-1.43);
 cornerLamp.scale.setScalar(cornerLampScale);
 add('table',cornerLamp);
 const notebookLamp=lampModel('notebook');notebookLamp.position.set(3.55,.11,.2);notebookLamp.scale.setScalar(3);add('table',notebookLamp);
 boardLamp.userData.sceneId='lamp-board';
 cornerLamp.userData.sceneId='lamp-floor';
 notebookLamp.userData.sceneId='lamp-desk';
 const notebookCover=materials.get('notebook-cover'),notebookPaper=materials.get('notebook-paper');
 const boundNotebook=notebookModel(notebookCover,notebookPaper,materials.get('notebook-binding'),false);
 boundNotebook.scale.set(1.25,1,.93);
 add('notebook',boundNotebook);
 graph.get('notebook').position.set(-1.12,.111,.32);
 graph.get('notebook').rotation.y=.075;
 add('calendar',calendarModel(materials.get('calendar-paper'),materials.get('calendar-leather')));
 graph.get('calendar').position.set(1.24,.13,.035);
 const calendarRoot=graph.get('calendar');
 const originalCalendarChildren=[...calendarRoot.children];
 let customCalendar:THREE.Object3D|undefined,loadedCalendarId='',modelGeneration=0,modelsDisposed=false;
 const customExtras=new Map<string,THREE.Object3D>();
 const fitModel=(model:THREE.Object3D,width:number,depth:number,height:number)=>{
  model.updateMatrixWorld(true);const bounds=new THREE.Box3().setFromObject(model),size=bounds.getSize(new THREE.Vector3()),center=bounds.getCenter(new THREE.Vector3());
  const factor=Math.min(width/Math.max(.001,size.x),depth/Math.max(.001,size.z),height/Math.max(.001,size.y));
  const wrapper=new THREE.Group();wrapper.add(model);wrapper.scale.setScalar(factor);model.position.sub(center);model.position.y+=size.y/2;return wrapper;
 };
 const syncUserModels=async()=>{
  const generation=++modelGeneration;
  const calId=modelSelection('calendar'),placements=modelPlacements();
  const valid=()=>!modelsDisposed&&generation===modelGeneration;
  try{
   if(calId!==loadedCalendarId){
    const record=calId?await getModel(calId):undefined;
    const model=record?await loadModel(record):undefined;
    if(!valid()){if(model)disposeModel(model);return}
    if(customCalendar){customCalendar.removeFromParent();disposeModel(customCalendar);customCalendar=undefined}
    originalCalendarChildren.forEach(o=>{if(o.parent!==calendarRoot)calendarRoot.add(o)});
    if(model){customCalendar=fitModel(model,1.9,2.08,.065);calendarRoot.add(customCalendar);originalCalendarChildren.forEach(o=>o.removeFromParent())}
    loadedCalendarId=calId;
   }
   if(!valid())return;
   const wanted=new Set(placements.map(p=>p.id));
   for(const [id,object] of customExtras){if(!wanted.has(id)){object.removeFromParent();disposeModel(object);customExtras.delete(id)}}
   for(const p of placements){
    let object=customExtras.get(p.id);
    if(!object){const record=await getModel(p.id);if(!record||!valid())continue;const model=await loadModel(record);if(!valid()){disposeModel(model);return}object=fitModel(model,1.25,.8,.6);scene.scene.add(object);customExtras.set(p.id,object)}
    object.position.set(p.x,tabletopY+.003,p.z);
   }
  }catch(error){console.warn('Model library:',error)}
 };
 const dropRay=new THREE.Raycaster(),dropPlane=new THREE.Plane(new THREE.Vector3(0,1,0),-tabletopY),dropPoint=new THREE.Vector3();
 const onModelDragOver=(event:DragEvent)=>{if(event.dataTransfer?.types.includes(MODEL_DRAG_TYPE)){event.preventDefault();event.dataTransfer.dropEffect='move'}};
 const onModelDrop=(event:DragEvent)=>{
  const id=event.dataTransfer?.getData(MODEL_DRAG_TYPE);if(!id)return;
  event.preventDefault();const rect=scene.renderer.domElement.getBoundingClientRect();
  dropRay.setFromCamera(new THREE.Vector2((event.clientX-rect.left)/rect.width*2-1,-(event.clientY-rect.top)/rect.height*2+1),scene.camera);
  if(dropRay.ray.intersectPlane(dropPlane,dropPoint))placeModel(id,THREE.MathUtils.clamp(dropPoint.x,-tableWidth/2+.3,tableWidth/2-.3),THREE.MathUtils.clamp(dropPoint.z,tableBack+.2,tableFront-.2));
 };
 hostElement.addEventListener('dragover',onModelDragOver);hostElement.addEventListener('drop',onModelDrop);
 window.addEventListener(MODEL_CHANGE,syncUserModels);const initialUserModels=bootTask('scene: selected user models',syncUserModels);

 const sideBooks = new Map<string,ReturnType<typeof deskBookModel>>();
 (contentRef.current?.books ?? []).forEach((item,index)=>{
  const model=deskBookModel(item,index,notebookPaper,materials.get('notebook-binding'));
  scene.register(item.id,model.root,'books');
  sideBooks.set(item.id,model);
 });
 add('timeline',solid({width:2.2,height:.04,depth:.65},materials.get('calendar-paper')));
 graph.get('timeline').position.set(3.8,.14,1.18);
 const movable=['timeline'];
 const storageKey='raqim.webgl.positions.v2';
 try{
 const current=localStorage.getItem(storageKey);
 const saved=JSON.parse(current||localStorage.getItem('raqim.webgl.positions.v1')||'{}');
 for(const id of movable){
 const p=saved[id];
 if(Array.isArray(p)&&p.length===3&&p.every(Number.isFinite))graph.get(id).position.set(p[0],p[1],current?p[2]:p[2]*originalTableDepth/5);
 }
 }catch{}
 movable.forEach(id=>fitRearEdge(graph.get(id)));
 let drawers:ReturnType<typeof bindCommodeDrawers>|undefined;
 const liftTracks=new Map<string,{base:number;frame:number}>();
 let raisedBook:string|null=null;
 const animateBook=(id:string,raise:boolean)=>{
  const model=scene.objects.get(id);
  if(!model)return;
  const old=liftTracks.get(id);
  if(old)cancelAnimationFrame(old.frame);
  const track={base:old?.base??model.position.y,frame:0};
  liftTracks.set(id,track);
  const from=model.position.y;
  const to=track.base+(raise ? .38 : 0);
  const start=performance.now();
  const step=(now:number)=>{
   const t=Math.min(1,(now-start)/320);
   model.position.y=THREE.MathUtils.lerp(from,to,1-(1-t)**3);
   if(t<1)track.frame=requestAnimationFrame(step);
   else if(!raise)liftTracks.delete(id);
  };
  track.frame=requestAnimationFrame(step);
 };
 const showBookOptions=(id:string)=>{
  if(primaryNotebookIds.has(id)&&contentRef.current){
   contentRef.current.onBinderOpen();
   return true;
  }
  const key=sideBooks.has(id)?id:null;
  if(!key||!bookOptions.current)return false;
  bookOptions.current(key);
  return true;
 };
 const interaction=new InteractionManager(scene,(id,materialIndex)=>{
 setSelected(id || '');
 window.dispatchEvent(new CustomEvent('raqim:scene-selection',{detail:id}));
 if(id==='binder-sample'&&materialIndex!==undefined){
  requestAnimationFrame(()=>{if(alive)window.dispatchEvent(new CustomEvent(BINDER_REGION_SELECT,{detail:materialIndex}))});
 }
 },id=>!liftTracks.has(id)&&movable.includes(id),()=>{
 try{localStorage.setItem(storageKey,JSON.stringify(Object.fromEntries(movable.map(id=>{const p=graph.get(id).position;return [id,[p.x,liftTracks.get(id)?.base??p.y,p.z]]}))))}catch(e){setError('تعذر حفظ مواضع العناصر: '+String(e))}
 },(id,event)=>{
 if(primaryNotebookIds.has(id)&&contentRef.current){
  contentRef.current.onBinderOpen();
  return;
 }
 if(sideBooks.has(id)){
  setSidePlans(false);
  setReaderId(id);
  return;
 }
 else if(id==='lamp-board'||id==='lamp-floor'||id==='lamp-desk'){
  const lampId=id==='lamp-board'?'board':id==='lamp-floor'?'floor':'desk';
  const source=lampSources[lampId];
  const settings=readParts();
  writeParts({lampOverrides:{...settings.lampOverrides,[lampId]:!(source.visible&&source.intensity>0)}});
 }
 else drawers?.toggle(id);
 },pointerType=>pointerType==='touch'||pointerType==='mouse',{
  context:showBookOptions,
  lift:id=>{
   const target=primaryNotebookIds.has(id)?'notebook':id;
   if(!sideBooks.has(id)&&!primaryNotebookIds.has(id))return;
   const previous=raisedBook;
   if(previous)animateBook(previous,false);
   raisedBook=previous===target?null:target;
   if(raisedBook)animateBook(raisedBook,true);
  },
 },()=>{setActiveStation(null)},()=>{},()=>{/* the camera moves only from the stick (DeskStick), not from dragging anywhere */});
 const lampSources=Object.fromEntries([['window',windowLight],['board',boardLamp.getObjectByProperty('isSpotLight',true)],['floor',cornerLamp.children.find(o=>o instanceof THREE.SpotLight)],['desk',notebookLamp.children.find(o=>o instanceof THREE.SpotLight)]]) as Record<string,THREE.SpotLight>;
 // Scale the fixture above its base while retaining the old light target in world space.
 lampSources.floor.target.position.divideScalar(cornerLampScale);
 lampSources.floor.distance+=lampSources.floor.position.y*(cornerLampScale-1);
 const defaultPowers=new Map(Object.values(lampSources).map(source=>[source,source.intensity]));
 for(const source of Object.values(lampSources))source.userData.configuredPower=source.intensity;
 // Lamp shadows fine enough to draw the pen and the rings on the paper, with a soft, lamp-sized edge.
 for(const source of Object.values(lampSources)){
  if(!source.castShadow)continue;
  source.shadow.mapSize.set(2048,2048);source.shadow.map?.dispose();source.shadow.map=null;
  source.shadow.radius=Math.max(source.shadow.radius,4);source.shadow.normalBias=Math.max(source.shadow.normalBias,.012);
 }
 const diffusers=new Map<THREE.MeshStandardMaterial,{level:number;source:THREE.SpotLight}>();
 for(const source of [lampSources.board,lampSources.floor,lampSources.desk]){
  source.parent?.traverse(object=>{
   if(!(object instanceof THREE.Mesh)||!(object.material instanceof THREE.MeshStandardMaterial))return;
   if(object.material.emissive.getHex()!==0)diffusers.set(object.material,{level:object.material.emissiveIntensity,source});
  });
 }
 const originalBeams=new Map<THREE.SpotLight,{distance:number;angle:number;penumbra:number;target:THREE.Vector3}>();
 const syncSupplemental=()=>{
  const {supplementalLighting,lampOverrides,studioBeams}=readParts();
  lampSources.window.visible=supplementalLighting===true;
  for(const id of ['board','floor','desk'] as const){
   const source=lampSources[id],on=lampOverrides?.[id];
   source.visible=on??supplementalLighting===true;
   const power=Number(source.userData.configuredPower);
   source.intensity=on===true&&power===0?defaultPowers.get(source)??0:power;
   const settings=studioBeams?.[id];
   const original=originalBeams.get(source);
   if(settings){
    const base=original??{distance:source.distance,angle:source.angle,penumbra:source.penumbra,target:source.target.position.clone()};
    if(!original)originalBeams.set(source,base);
    applyStudioBeam(source,settings,base.target);
   }else if(original){
    source.distance=original.distance;
    source.angle=original.angle;
    source.penumbra=original.penumbra;
    source.target.position.copy(original.target);
    originalBeams.delete(source);
   }
  }
  for(const [material,{level,source}] of diffusers)material.emissiveIntensity=source.visible&&source.intensity>0?level:0;
 };
 window.addEventListener('raqim-parts-change',syncSupplemental);syncSupplemental();
 const topWoodMaterial=new THREE.MeshPhysicalMaterial({roughness:.86,metalness:0,specularIntensity:.16});
 const topWoodWidth=tableWidth-.12,topWoodDepth=tableDepth-.1;
 const topWood=new THREE.Mesh(new THREE.PlaneGeometry(topWoodWidth,topWoodDepth),topWoodMaterial);
 topWood.name='overhead-oak';
 topWood.rotation.x=-Math.PI/2;
 topWood.position.set(0,tabletopY+.002,tableCenterZ);
 topWood.receiveShadow=true;
 topWood.visible=false;
 topWood.raycast=()=>{};
 add('table',topWood);
 for(const [color,x,z,turn,seed] of [['#f6d860',.35,.95,.22,5],['#f5a3b5',-2.6,.85,-.15,6]] as const){
  const note=stickyNote(color,.4,.035,seed);note.rotation.set(-Math.PI/2,0,turn);note.position.set(x,tabletopY+.006,z);add('table',note);
 }
 // The frame of the scene: whatever the tilt, nothing past the table's sides, at most a tenth of the picture before its front edge
 // and 10 px above the board. Measured from the built meshes so it follows the desk and board sizes.
 scene.scene.updateMatrixWorld(true);
 {
  const deskBox=new THREE.Box3().setFromObject(tabletopBounds),boardBox=new THREE.Box3().setFromObject(graph.get('board')),wallBox=new THREE.Box3().setFromObject(wall);
  scene.viewLimits={minX:deskBox.min.x,maxX:deskBox.max.x,deskY:deskBox.max.y,frontZ:deskBox.max.z,backZ:deskBox.min.z,top:boardBox.max.y,wallZ:boardBox.max.z,sideZ:wallBox.max.z,frontPx:0,frontShare:.1,topPx:10,maxY:4.3,maxZ:3.6,maxPitch:-5,
   magnets:['board','notebook','calendar'].map(id=>new THREE.Box3().setFromObject(graph.get(id)).getCenter(new THREE.Vector3()).x)};
 }
 runtime.current={scene,camera,lamps:lampSources,syncSupplemental,materials,board:boardLayer};
 camera.setFocalLength(savedFocalLength());
 // The wheel walks the camera along where it looks: the view is open in every direction.
 // the wheel no longer moves the camera: movement comes only from the stick
 const onWheel=(event:WheelEvent)=>{event.preventDefault()};
 scene.renderer.domElement.addEventListener('wheel',onWheel,{passive:false});
 camera.tiltHead(deskCameraAngles.top,true);
 let alive=true;
 let sourceSky:THREE.DataTexture|undefined;
 let skyLobe:ReturnType<typeof dominantSkyLight>|undefined;
 const skyShadow=new THREE.DirectionalLight(0xffffff,0);
 skyShadow.name='sky-directional-shadow';
 skyShadow.castShadow=true;
 skyShadow.target.position.set(0,.65,0);
 const shadowCamera=skyShadow.shadow.camera;
 shadowCamera.left=-6.8;shadowCamera.right=6.8;shadowCamera.top=5.1;shadowCamera.bottom=-5.1;
 shadowCamera.near=.5;shadowCamera.far=21;shadowCamera.updateProjectionMatrix();
 skyShadow.shadow.mapSize.set(1024,1024);
 skyShadow.shadow.normalBias=.022;
 skyShadow.shadow.bias=-.0001;
 skyShadow.shadow.radius=1.65;
 scene.scene.add(skyShadow,skyShadow.target);
 const daylight=new WindowDaylight(scene.renderer,new THREE.Vector3(0,tableHeight+tabletopY,tableCenterZ));
 scene.scene.add(daylight.group);
 const deskKey=new THREE.DirectionalLight(0xfff1e5,0);
 deskKey.position.set(-2.6,5.7,2.3);
 deskKey.target.position.set(0,.95,.1);
 deskKey.castShadow=true;
 // 4096 over the 8-unit tabletop: about 2 mm a texel, enough for the page edges and the pen to cast crisp contact shadows.
 deskKey.shadow.mapSize.set(4096,4096);
 Object.assign(deskKey.shadow.camera,{left:-4,right:4,top:3,bottom:-3,near:.5,far:14});
 deskKey.shadow.camera.updateProjectionMatrix();
 deskKey.shadow.normalBias=.006;
 deskKey.shadow.bias=-.00006;
 deskKey.shadow.radius=3;
 const deskFill=new THREE.HemisphereLight(0xf1f4fa,0xb29176,0);
 scene.scene.add(deskKey,deskKey.target,deskFill);
  let windowMode=false;
 let sourceEnvironmentLevel=1,sourceShadowLevel=0,sourceBloom=0;
 let environment:THREE.Texture|undefined;
 let background:THREE.Texture|undefined;
 let failedSky='';
 /** The window sky in use: the chosen one, or the default unless the user's own sky image is chosen and loads. */
 const skyOf=(settings:ReturnType<typeof readParts>)=>windowSkyOf(settings.studioLighting)??(settings.studioLighting==='custom'&&settings.customStudioSky&&settings.customStudioSky.id!==failedSky?undefined:windowSkyOf(DEFAULT_WINDOW_SKY));
 let requestedStudio:string|undefined;
 let studioRequest=0;
 let lastTint='',lastOpacity=-1;
 const backdrop=new THREE.Color('#211913');
 let defaultTableSurface=true;
 const updateSky=()=>{
  const settings=readParts();
  defaultTableSurface=!settings.looks?.table?.img;
  const exposure=THREE.MathUtils.clamp((settings.studioExposure??skyLightDefaults.brightness)/100,0,2.5);
  const tint=settings.studioLightColor??skyLightDefaults.color;
  // highlights, lamp diffusers and sunlit glints get a soft glow
  const glow=THREE.MathUtils.clamp(settings.windowLight?.glow??windowLightDefaults.glow,0,300)/100;
  sourceBloom=.3*glow;
  const windowSky=skyOf(settings);
  if(windowSky){
   daylight.apply(windowSky,exposure,new THREE.Color(tint),settings.windowLight);
   scene.scene.environment=daylight.environment;
   sourceEnvironmentLevel=windowSky.env*exposure;
   scene.scene.background=daylight.background;
   scene.scene.backgroundIntensity=1;
   scene.scene.backgroundBlurriness=0;
   skyShadow.visible=false;
   windowMode=true;
   return;
  }
  daylight.hide();
  if(windowMode){windowMode=false;lastTint='';lastOpacity=-1;scene.scene.environment=environment??null}
  sourceEnvironmentLevel=.4*exposure*.82;
  if(!sourceSky){scene.scene.background=backdrop;return}
  if(skyLobe){
   skyShadow.color.copy(skyLobe.color).multiply(new THREE.Color(tint));
   sourceShadowLevel=.54*exposure;
   skyShadow.visible=exposure>0;
  }
  const opacity=settings.studioBackground===false?0:THREE.MathUtils.clamp((settings.studioSkyOpacity??skyLightDefaults.opacity)/100,0,1);
  const changedTint=lastTint!==tint;
  if(changedTint||!environment){
   const previous=environment;
   scene.scene.environment=environment=makeSkyLightTexture(sourceSky,new THREE.Color(tint),1,backdrop);
   previous?.dispose();
  }
  if(changedTint||lastOpacity!==opacity){
   const previous=background;
   const brightness=.36;
   background=opacity>0?makeSkyLightTexture(sourceSky,new THREE.Color(tint),opacity,backdrop.clone().multiplyScalar(1/brightness)):undefined;
   scene.scene.background=background??backdrop;
   scene.scene.backgroundIntensity=brightness;
   scene.scene.backgroundBlurriness=.20;
   previous?.dispose();
  }
  lastTint=tint;lastOpacity=opacity;
 };
 const syncEnvironment=()=>{
  updateSky();
  const settings=readParts();
  const windowSky=skyOf(settings);
  if(windowSky){requestedStudio=windowSky.id;studioRequest++;return Promise.resolve()}
  const custom=settings.customStudioSky!;
  const key=custom.id;
  if(requestedStudio===key)return;
  requestedStudio=key;
  const request=++studioRequest;
  const load=loadStudioSky(custom.id);
  return load.then(texture=>{
   if(!alive||request!==studioRequest){texture.dispose();return}
   sourceSky?.dispose();
   sourceSky=texture;lastTint='';lastOpacity=-1;
   skyLobe=dominantSkyLight(texture);
   skyShadow.position.copy(skyShadow.target.position).addScaledVector(skyLobe.direction,10);
   updateSky();
  }).catch(error=>{
   if(alive&&request===studioRequest){requestedStudio=undefined;failedSky=key;updateSky();console.warn('custom sky',error)}
  });
 };
 window.addEventListener('raqim-parts-change',syncEnvironment);
 const initialSky=bootTask('scene: environment',syncEnvironment);
 let binder:Awaited<ReturnType<typeof loadBinderAtlas>>|undefined;
 const syncBinder=()=>binder?.apply(readParts().binderLooks);
 const onPaperDrag=(event:Event)=>{
  const {id,direction,progress,phase}=(event as CustomEvent<{id:string;direction:1|-1;progress:number;phase:string}>).detail;
  const rig=id==='binder'?binder?.paper:sideBooks.get(id)?.paperRig;
  if(phase==='cancel')rig?.cancelPreview();else if(phase==='move')rig?.previewLeaf(direction,progress);
 };
 window.addEventListener(PAPER_DRAG_EVENT,onPaperDrag);
 window.addEventListener('raqim-parts-change',syncBinder);
 const initialBinder=bootTask('scene: binder',()=>loadBinderAtlas(scene.renderer.capabilities.getMaxAnisotropy(),notebookPaper)).then(model=>{
  if(!alive){model.dispose();return}
  binder=model;
  model.root.scale.setScalar(1.28);
  scene.register('binder-sample',model.root,'notebook');
  boundNotebook.visible=false;
  syncBinder();
 }).catch(error=>{if(alive)setError(String(error))});
 const imported:THREE.Object3D[]=[];
 const initialTable=bootTask('scene: commode table',()=>loadCommodeTable(
 new THREE.Vector3(tableWidth,tableHeight+tabletopY-floorY,tableDepth),
 tabletopY,scene.renderer.capabilities.getMaxAnisotropy(),materials.get('table'),
 )).then(model=>{
 if(!alive){disposeModel(model);return}
 model.position.z+=tableCenterZ;add('table',model);drawers=bindCommodeDrawers(model);imported.push(model);
 }).catch(error=>{if(alive)setError(String(error))});
 const initialTopWood=bootTask('scene: oak surface',()=>new THREE.TextureLoader().loadAsync(topWoodUrl)).then(map=>{
  if(!alive){map.dispose();return}
  map.colorSpace=THREE.SRGBColorSpace;
  const aspect=(map.image.width/map.image.height)/(topWoodWidth/topWoodDepth);
  map.repeat.y=Math.min(1,aspect);
  map.offset.y=(1-map.repeat.y)/2;
  map.anisotropy=scene.renderer.capabilities.getMaxAnisotropy();
  topWoodMaterial.map=map;
  topWoodMaterial.needsUpdate=true;
  topWood.visible=false;
 }).catch(error=>{if(alive)console.warn('Overhead oak texture',error)});
 const projectFrame=scene.onFrame;
 let previousBooks:DeskBookContent['books']|undefined;
 let previousReader:string|null|undefined;
 const focusBounds=new THREE.Box3();
 const focusPoint=new THREE.Vector3();
 const focusLocal=new THREE.Vector3();
 let previousBloom=NaN;
 scene.onFrame=()=>{
  topWood.visible=!!topWoodMaterial.map && defaultTableSurface;
  deskKey.visible=true;
  deskKey.intensity=1.55;
  deskFill.intensity=.42;
  scene.scene.environmentIntensity=sourceEnvironmentLevel*.55;
  skyShadow.intensity=sourceShadowLevel*.55;
  const bloom=sourceBloom*.4;
  if(previousBloom!==bloom){scene.effects.setBloom(bloom>.01,bloom,.55,.9);previousBloom=bloom;}
  const current=contentRef.current;
  if(previousBooks!==current?.books||previousReader!==readerRef.current){
   for(const item of current?.books??[]){
    const model=sideBooks.get(item.id);
    model?.applyLook(item);
    model?.setOpen(readerRef.current===item.id);
   }
   previousBooks=current?.books;
   previousReader=readerRef.current;
  }
  if(binder&&current){
   binder.paper.setPage(current.renderedSpread?Math.min(current.notebook.count-2,current.notebook.page+1):1,current.notebook.count,current.renderedSpread);
   binder.paper.update();
   binder.root.userData.paperSurface={right:binder.paper.surfaceY('right'),left:binder.paper.surfaceY('left'),turning:binder.paper.turning};
  }
  for(const item of current?.books??[]){
   const model=sideBooks.get(item.id);
   if(!model||readerRef.current!==item.id)continue;
   const plans=sidePlansRef.current;
   const page=Math.min(Math.max(120,item.pages.length)-2,(plans?60:0)+2*(plans?item.planningSpread??0:item.spread??0)+2);
   model.paperRig.setPage(page,Math.max(120,item.pages.length));model.paperRig.update();
   model.root.userData.paperSurface={right:model.paperRig.surfaceY('right'),left:model.paperRig.surfaceY('left'),turning:model.paperRig.turning};
  }
  projectFrame?.();
  scene.camera.updateMatrixWorld();
  const viewport=scene.renderer.domElement;
  for(const id of ['board','notebook','calendar'] as const){
   const button=focusButtons.current[id];if(!button)continue;
   const object=scene.objects.get(id==='notebook'&&scene.objects.has('binder-sample')?'binder-sample':id);
   if(!object){button.style.visibility='hidden';continue;}
   if(id==='board'){focusBounds.setFromObject(object);focusPoint.set(focusBounds.max.x-.08,focusBounds.max.y-.08,focusBounds.max.z+.02);}
   else{if(id==='calendar')focusPoint.set(.91,.02,-.95);else if(scene.objects.has('binder-sample'))focusPoint.set(.54,.092,-.435);else focusPoint.set(1.15,.11,-.62);object.localToWorld(focusPoint);}
   const p=focusPoint;
   const local=focusLocal.copy(p).applyMatrix4(scene.camera.matrixWorldInverse);
   p.project(scene.camera);
   const visible=local.z<0&&Math.abs(p.x)<1&&Math.abs(p.y)<1&&p.z>=-1&&p.z<=1&&(!focusRef.current||focusRef.current===id);
   const visibility=visible?'visible':'hidden';
   if(button.style.visibility!==visibility)button.style.visibility=visibility;
   if(visible){const left=`${Math.round((p.x+1)*viewport.clientWidth/2)}px`,top=`${Math.round((1-p.y)*viewport.clientHeight/2)}px`;if(button.style.left!==left)button.style.left=left;if(button.style.top!==top)button.style.top=top;}
  }
 };
 const handleBoardRequest=(event:Event)=>{
  const action=(event as CustomEvent<WhiteboardRequest>).detail?.action;
  if(!action)return;
  const station=deskStationPresets.find(item=>item.id==='board');
  if(station)camera.recall(station.transform);
  setPreset('board');
  
  setBoardPanel(true);
  if(action==='image')imageInput.current?.click();
  else if(action==='card')setBoardDraft({mode:'note',text:'',color:noteColors[0]});
  else if(action==='remove')boardLayer.undo();
 };
 window.addEventListener(WB_EVENT,handleBoardRequest);
 const initialMaterials=bootTask('scene: material setup',()=>materials.setNotebookCover(cover??{}));
 let readyFrame=0;
 void Promise.allSettled([initialSky,initialBinder,initialTable,initialMaterials,initialTopWood,initialUserModels]).then(results=>{
  if(!alive)return;
  const materialLoad=results[3];
  if(materialLoad.status==='rejected')setError(String(materialLoad.reason));
  scene.onAfterRender=()=>{scene.onAfterRender=undefined;readyFrame=requestAnimationFrame(()=>{if(alive){finishScene();setLoading(false);reportDeskReady()}})};
 });
 return()=>{finishScene('cancelled');scene.onAfterRender=undefined;modelsDisposed=true;modelGeneration++;window.removeEventListener(MODEL_CHANGE,syncUserModels);if(customCalendar){customCalendar.removeFromParent();disposeModel(customCalendar);originalCalendarChildren.forEach(o=>calendarRoot.add(o))}hostElement.removeEventListener('dragover',onModelDragOver);hostElement.removeEventListener('drop',onModelDrop);for(const object of customExtras.values()){object.removeFromParent();disposeModel(object)}customExtras.clear();alive=false;scene.renderer.domElement.removeEventListener('wheel',onWheel);boardLayer.dispose();cancelAnimationFrame(readyFrame);for(const track of liftTracks.values())cancelAnimationFrame(track.frame);drawers?.dispose();window.removeEventListener('raqim-parts-change',syncSupplemental);window.removeEventListener('raqim-parts-change',syncEnvironment);scene.scene.environment=null;scene.scene.background=null;environment?.dispose();background?.dispose();sourceSky?.dispose();skyShadow.shadow.dispose();skyShadow.dispose();daylight.dispose();deskKey.shadow.dispose();deskKey.dispose();deskFill.dispose();window.removeEventListener('raqim-parts-change',syncBinder);window.removeEventListener(PAPER_DRAG_EVENT,onPaperDrag);binder?.dispose();for(const model of imported){model.removeFromParent();disposeModel(model)}runtime.current=null;scene.host.removeEventListener('raqim:scene-error',onSceneError);scene.host.removeEventListener('raqim:render-size',onRenderSize);interaction.dispose();for(const model of sideBooks.values())model.dispose();window.removeEventListener(WB_EVENT,handleBoardRequest);for(const source of Object.values(lampSources)){source.shadow.dispose();source.dispose()}stopProjecting?.();scene.onFrame=undefined;topWoodMaterial.map?.dispose();materials.dispose();scene.dispose()};
 },[]);
 const coverColorUrl=cover?.colorUrl,coverNormalUrl=cover?.normalUrl;
 useEffect(()=>{void runtime.current?.materials.setNotebookCover({colorUrl:coverColorUrl,normalUrl:coverNormalUrl}).catch(e=>setError(String(e)))},[coverColorUrl,coverNormalUrl]);
 const changeFocalLength=(value:number|null)=>{
  setActiveStation(null);
  const next=value===null ? null : THREE.MathUtils.clamp(value,deskLensRange.min,deskLensRange.max);
  setFocalLength(next);
  runtime.current?.camera.setFocalLength(next);
  try {
   if(next===null)localStorage.removeItem(deskLensKey);
   else localStorage.setItem(deskLensKey,String(next));
  } catch {}
 };
 const returnHome=()=>{
  runtime.current?.camera.tiltHead(deskCameraAngles.top);
  
  setActiveStation(null);
  setPreset(null);
 };
 const changeCameraAxis=(field:CameraField,axis:CameraAxis,value:number)=>{
  runtime.current?.camera.edit(field,axis,value);
  
  setActiveStation(null);
  setPreset(null);
 };
 const updateStations=(next:DeskCameraStation[])=>{
  setStations(next);
  setStationsError(!saveCameraStations(next));
 };
 const addStation=()=>{
  const current=runtime.current;
  if(!current)return;
  const number=Math.max(0,...stations.map(station=>station.number))+1;
  updateStations([...stations,{number,transform:current.scene.readTransform(),focalLength}]);
  setActiveStation(number);
 };
 const recallStation=(station:DeskCameraStation)=>{
  changeFocalLength(station.focalLength);
  runtime.current?.camera.recall(station.transform);
  
  setActiveStation(station.number);
  setPreset(null);
 };
 const recallPreset=(id:string)=>{
  const station=deskStationPresets.find(item=>item.id===id);
  if(!station)return;
  changeFocalLength(station.focalLength);
  runtime.current?.camera.recall(station.transform);
  
  setPreset(id);
  if(id==='board')setBoardPanel(true);
 };
 const board=runtime.current?.board;
 const enterFocus=(id:'board'|'notebook'|'calendar')=>{
  const r=runtime.current;if(!r)return;
  if(!previousFocus.current)previousFocus.current={transform:r.scene.readTransform(),focal:focalLength,boardPanel};
  focusRef.current=id;setFocusMode(id);setBoardPanel(id==='board');setReaderId(null);
  if(id==='notebook')content?.onNotebookPages();
  const object=r.scene.objects.get(id==='notebook'&&r.scene.objects.has('binder-sample')?'binder-sample':id);
  if(!object){recallPreset(id);return}
  object.updateWorldMatrix(true,false);
  const bounds=new THREE.Box3().setFromObject(object);
  const center=bounds.getCenter(new THREE.Vector3()),size=bounds.getSize(new THREE.Vector3());
  // Frame the actual two-page writing surface rather than the entire atlas or desk.
  if(id==='notebook'&&r.scene.objects.has('binder-sample')){
   const corners=[[-.76,-.475],[.58,-.475],[-.76,.475],[.58,.475]].map(([x,z])=>object.localToWorld(new THREE.Vector3(x,.095,z)));
   const pageBounds=new THREE.Box3().setFromPoints(corners);
   pageBounds.getCenter(center);pageBounds.getSize(size);
  }
  const aspect=Math.max(.5,r.scene.camera.aspect),lens=id==='notebook'?35:28;
  const tan=r.scene.camera.getFilmHeight()/(2*lens),fill=id==='notebook'?.94:.85;
  const distance=Math.max(size.x/(2*tan*aspect*fill),(id==='board'?size.y:size.z)/(2*tan*fill),.22);
  r.camera.setFocalLength(lens,true);setFocalLength(lens);
  const target=id==='board'?{x:center.x,y:center.y,z:center.z+distance}:{x:center.x,y:(id==='notebook'?center.y:bounds.max.y)+distance,z:center.z};
  r.camera.recall({position:target,rotation:{x:id==='board'?0:-89.9,y:0,z:0}},true);
  setPreset(id);
 };
 const exitFocus=()=>{const r=runtime.current,saved=previousFocus.current;previousFocus.current=null;focusRef.current=null;setFocusMode(null);if(r&&saved){r.camera.setFocalLength(saved.focal,true);setFocalLength(saved.focal);r.camera.recall(saved.transform,true);setBoardPanel(saved.boardPanel)}else setBoardPanel(false);setPreset(null)};
 useEffect(()=>{if(!focusMode)return;const escape=(e:KeyboardEvent)=>{if(e.key==='Escape'){e.preventDefault();exitFocus()}};window.addEventListener('keydown',escape);return()=>window.removeEventListener('keydown',escape)},[focusMode]);
 const boardSaved=(saved:boolean)=>setBoardNotice(saved?'':'المساحة في المتصفح ممتلئة: ستبقى الإضافة حتى تغلقي الصفحة فقط.');
 const submitDraft=(event:React.FormEvent)=>{
  event.preventDefault();
  if(!board||!boardDraft||!boardDraft.text.trim())return;
  boardSaved(boardDraft.mode==='note'?board.addNote(boardDraft.text.trim(),boardDraft.color):board.addText(boardDraft.text.trim()));
  setBoardDraft(null);
 };
 const layouts:[BoardLayout,string][]=[['dots','نقاط'],['grid','شبكة مربعات'],['mind','خريطة ذهنية'],['wheel','عجلة'],['polar','قطبي']];
 const boardPage=boardState.pages[boardState.page];
 useEffect(()=>{
  if(loading)return;
  const keydown=(event:KeyboardEvent)=>{
   const target=event.target;
   if(target instanceof Element&&target.closest('input, textarea, select, [contenteditable], [role="textbox"], dialog'))return;
   if(document.querySelector('dialog[open], [role="dialog"][aria-modal="true"]'))return;
   const motion=deskCameraKeyMotion(event);
   const current=runtime.current;
   if(!motion||!current||focusRef.current)return;
   const {field,axis,delta}=motion;
   event.preventDefault();
   event.stopPropagation();
   current.camera.edit(field,axis,current.scene.readTransform()[field][axis]+delta);
   
   setActiveStation(null);
  };
  window.addEventListener('keydown',keydown,true);
  return ()=>window.removeEventListener('keydown',keydown,true);
 },[loading]);
 const typography=content?.typography;
 useEffect(()=>{const board=runtime.current?.board;if(!board||loading)return;let alive=true;board.setTypography(typography);const family=typography?.contentFontCss;if(family)void document.fonts.load('100px '+family,'أبجد').then(()=>{if(alive)board.setTypography(typography)}).catch(()=>{});return()=>{alive=false}},[loading,typography?.contentFontCss,typography?.contentFontSizePx,typography?.contentLineHeightPx,typography?.contentTextOffsetPx]);
 const notebook=content?.notebook;
 useEffect(()=>{
 const r=runtime.current;if(!r)return;
 for(const lamp of lamps){
 const source=r.lamps[lamp.id];
 if(!source||lamp.engine!=='physical')continue;
 source.userData.configuredPower=lamp.on?Math.max(0,lamp.power):0;
 source.color.set(lamp.color);
 source.angle=THREE.MathUtils.degToRad(THREE.MathUtils.clamp((lamp.spread??60)/2,1,89));
 }
 r.syncSupplemental();
 },[lamps]);
 const reader=content?.books.find(item=>item.id===readerId);
 return <div className="absolute inset-0 bg-[#211913]">
  <div ref={host} className="absolute inset-0 z-[19] touch-none bg-[#211913]" />
  {loading && !error && <div className="pointer-events-none absolute inset-0 z-30"><DeskBookLoading /></div>}
  {!loading && runtime.current && !focusMode && cameraPanelOpen && <aside ref={cameraPanel} dir="rtl" aria-label="قيم كاميرا المعاينة"
    className="raqim-popup-glass absolute left-3 bottom-3 z-[45] w-fit max-w-[calc(100%-24px)] rounded-xl border border-[#a48768]/60 bg-[#211913]/95 p-1 text-[11px] text-[#fff1da] sm:left-14">
   <div className="flex items-center justify-between px-2"><span>الكاميرا · الموضع والدوران</span><button type="button" aria-label="إغلاق لوحة الكاميرا" onClick={()=>setCameraPanelOpen(false)}>×</button></div>
   <svg viewBox="0 0 240 142" role="img" aria-label="محاور الكاميرا: X يمين ويسار، Y ارتفاع، H عمق" className="mx-auto block h-[60px] w-[110px] max-w-full" dir="ltr">
    <g stroke="#d8c6ad" strokeWidth=".55" opacity=".4">
     {Array.from({length:11},(_,i)=>{const t=i/10;return <g key={i}><line x1={25+95*t} y1={78-35*t} x2={120+95*t} y2={113-35*t}/><line x1={25+95*t} y1={78+35*t} x2={120+95*t} y2={43+35*t}/></g>})}
    </g>
    <g strokeWidth="2" fill="none"><path stroke="#ff9f98" d="M20 41 L220 115"/><path stroke="#8fcaff" d="M20 115 L220 41"/><path stroke="#93dfa0" d="M120 132 V10"/></g>
    <g fill="#ff9f98"><path d="M220 115 l-12 -10 -3 8z"/><path d="M20 41 l12 10 3 -8z"/><text x="223" y="123" fontSize="10">+X</text><text x="3" y="37" fontSize="10">−X</text></g>
    <g fill="#8fcaff"><path d="M220 41 l-12 10 -3 -8z"/><path d="M20 115 l12 -10 3 8z"/><text x="222" y="37" fontSize="10">−H</text><text x="3" y="125" fontSize="10">+H</text></g>
    <g fill="#93dfa0"><path d="M120 6 l-5 12 h10z"/><path d="M120 136 l-5 -12 h10z"/><text x="129" y="13" fontSize="10">+Y</text><text x="129" y="139" fontSize="10">−Y</text></g>
    <circle cx="120" cy="78" r="2.5" fill="#fff1da"/>
   </svg>
   <DeskCameraFields locks={cameraLocks} onToggleLock={toggleCameraLock} embedded unit="وحدة" read={()=>runtime.current!.scene.readTransform()} onChange={changeCameraAxis} />
   <DeskLensField locked={cameraLocks.includes('lens')} onToggleLock={()=>toggleCameraLock('lens')} read={()=>runtime.current?.scene.camera.getFocalLength()??deskLensRange.min} manual={focalLength} onChange={changeFocalLength} />
   {cameraLocks.length>0&&<div className="flex flex-wrap gap-1">{cameraLocks.map(key=><button type="button" key={key} onClick={()=>toggleCameraLock(key)} className="rounded border px-1">{key==='lens'?'البعد البؤري':key.replace('position.','موضع ').replace('rotation.','دوران ').replace(/z$/,'H').toUpperCase()} ×</button>)}</div>}
  </aside>}
  {!loading&&([["board","السبورة"],["notebook","الدفتر"],["calendar","التقويم"]] as const).map(([id,label])=><button key={id} ref={el=>{focusButtons.current[id]=el}} type="button" aria-label={focusMode===id?`خروج من تحرير ${label}`:`تكبير ${label} للتحرير`} title={focusMode===id?'خروج من التحرير':`تكبير ${label}`} style={{visibility:'hidden'}} className="absolute z-[35] flex h-8 w-8 -translate-x-full items-center justify-center rounded-md bg-[#211913]/80 text-white shadow" onClick={()=>focusMode===id?exitFocus():enterFocus(id)}>{focusMode===id?<Minimize2 size={17}/>:<Maximize2 size={17}/>}</button>)}
  {!loading&&!focusMode&&<DeskStick onSteer={(x,y,forward,dt)=>{const r=runtime.current;if(!r)return;r.scene.steering=true;r.camera.stick(x,y,forward,dt);setPreset(null);setActiveStation(null)}} onRelease={()=>{if(runtime.current)runtime.current.scene.steering=false}} />}
  {focusMode&&<button type="button" onClick={exitFocus} className="absolute left-3 top-3 z-[60] flex items-center gap-1 rounded-lg bg-[#211913]/90 px-3 py-2 text-xs font-normal text-[#fff1da] shadow" aria-label="الرجوع إلى المكتب"><Minimize2 size={16}/> الرجوع إلى المكتب</button>}
  <div hidden={!!focusMode} dir="rtl" aria-label="أدوات معاينة المكتب" className={`${focusMode?'!hidden':''} desk-preview-controls frost-dark absolute right-[22px] z-30 flex w-[40px] min-w-[40px] flex-col items-center gap-0.5 rounded-[22px] px-0.5 py-2 text-[13px] text-[#fbefdd]`}>
   {content && <><button type="button" data-tip="الرئيسية — دفتر المكتب والتقويم" aria-label="الرئيسية" onClick={()=>{returnHome();content.onBinderOpen()}}><Home size={18} /></button><span className="desk-bar-sep" aria-hidden="true" /></>}
   {!loading && runtime.current && <><span className="desk-bar-sep" aria-hidden="true" /><div role="group" aria-label="محطات الكاميرا الجاهزة" className="flex p-0.5">
    {deskStationPresets.slice(0,4).map(item=>{const Icon=stationIcons[item.id]??Camera;return <button key={item.id} type="button" data-tip={item.label} aria-label={item.label} aria-pressed={preset===item.id} onClick={()=>item.id==='board'&&boardPanel?setBoardPanel(false):recallPreset(item.id)}><Icon size={18} /></button>})}
   </div></>}
   {content && <><span className="desk-bar-sep" aria-hidden="true" />
    <button type="button" data-tip="صفحات الدفتر" aria-label="صفحات الدفتر" onClick={()=>{content.onNotebookPages()}}><BookOpen size={18} /></button>
    {content.renderedSpread && notebook && <>
     <button type="button" data-tip="الصفحة السابقة" aria-label="الصفحة السابقة" disabled={notebook.page<=1} onClick={()=>stepPage(-1)}><ChevronRight size={18} /></button>
     <button type="button" data-tip="الصفحة التالية" aria-label="الصفحة التالية" disabled={notebook.page+1>=notebook.count} onClick={()=>stepPage(1)}><ChevronLeft size={18} /></button>
    </>}
    <button type="button" data-tip="كتب المكتب" aria-label="كتب المكتب" onClick={()=>{recallPreset('books');setReaderId(null)}}><Library size={18} /></button>
   </>}
   {!loading && runtime.current && <>
    <span className="desk-bar-sep" aria-hidden="true" />
    <button type="button" data-tip="نافذة الكاميرا — المحاور والبعد البؤري" aria-label="نافذة الكاميرا" aria-expanded={cameraPanelOpen} onClick={()=>{setCameraPanelOpen(v=>!v)}}><Camera size={18} /></button>
    <details name="desk-preview-tools" className="relative">
     <summary data-tip="محطات الكاميرا" aria-label="محطات الكاميرا" className="cursor-pointer rounded-lg px-[10px] py-[7px]"><Camera size={18} /></summary>
     <div className="raqim-popup-glass desk-preview-settings absolute bottom-full right-1/2 z-10 mb-2 grid w-64 max-w-[calc(100vw-24px)] translate-x-1/2 gap-2 rounded-xl border border-[#e4c49b]/25 bg-[#211913] p-2 shadow-lg">
      <button type="button" aria-label="إغلاق النافذة" className="sticky top-0 z-10 ms-auto flex h-7 w-7 items-center justify-center rounded-md text-lg" onClick={event=>{const panel=event.currentTarget.closest('details');if(panel)panel.open=false}}>×</button>
      <div role="group" aria-label="محطات جاهزة" className="grid grid-cols-3 gap-1">
       {deskStationPresets.filter(item=>!["desk","board","notebook","calendar","books"].includes(item.id)).map(item=><button key={item.id} type="button" aria-pressed={preset===item.id} onClick={()=>recallPreset(item.id)}>{item.label}</button>)}
      </div>
      <button type="button" onClick={addStation}>إضافة محطة</button>
      <ul className="m-0 grid max-h-52 list-none gap-1 overflow-auto p-0">
       {stations.map(station=><li key={station.number} className="flex justify-between gap-2 rounded-md bg-white/5">
        <button type="button" className="flex-1 rounded-md px-2 py-1 text-right" aria-pressed={activeStation===station.number} onClick={()=>recallStation(station)}>محطة {station.number}</button>
        <button type="button" className="rounded-md px-2 py-1 text-[#ffd2c2]" aria-label={`حذف محطة ${station.number}`}
         onClick={()=>{
          updateStations(stations.filter(item=>item.number!==station.number));
          if(activeStation===station.number)setActiveStation(null);
         }}>حذف</button>
       </li>)}
      </ul>
      {stationsError&&<p role="status" className="m-1 text-xs">تعذّر حفظ المحطات في المتصفح.</p>}
     </div>
    </details>
   </>}
   <details name="desk-preview-tools" className="relative">
    <summary data-tip="إعدادات" aria-label="إعدادات" className="cursor-pointer rounded-lg px-[10px] py-[7px]"><Settings size={18} /></summary>
    <div className="raqim-popup-glass desk-preview-settings absolute bottom-full left-0 z-10 mb-2 grid w-60 max-w-[calc(100vw-24px)] gap-1 rounded-xl border border-[#e4c49b]/25 bg-[#211913] p-2 shadow-lg">
      <button type="button" aria-label="إغلاق النافذة" className="sticky top-0 z-10 ms-auto flex h-7 w-7 items-center justify-center rounded-md text-lg" onClick={event=>{const panel=event.currentTarget.closest('details');if(panel)panel.open=false}}>×</button>
     <p dir="ltr" className="m-0 px-2 text-center text-xs leading-relaxed text-[#e6ceb0]">↑↓ Y · ←→ X · W/S H<br />Ctrl + ↑↓ Y° · Ctrl + ←→ X°<br />Ctrl / Alt + W/S H°</p>
     {content?.books.length ? <button type="button" onClick={()=>setReaderId((content.books.find(item=>item.id===selected)??content.books[0]).id)}>محتوى الكتب</button> : null}
     {onBookOptions && content?.books.some(item=>item.id===selected) && <button type="button" onClick={()=>onBookOptions(selected)}>خيارات الكتاب</button>}
     {notebook&&<span className="text-center">صفحة {notebook.page}</span>}
     {renderSize.width>0&&<span className="px-3 text-xs text-white/70">دقة الرسم <bdi>{renderSize.width} × {renderSize.height}</bdi></span>}
    </div>
   </details>
  </div>
  {boardPanel&&board&&<aside dir="rtl" aria-label="أدوات السبورة" className="raqim-popup-glass board-tools absolute right-[74px] top-[90px] z-30 grid max-h-[calc(100%-180px)] w-60 gap-1 overflow-y-auto rounded-xl border border-[#e4c49b]/30 bg-[#211913]/95 p-2 text-[13px] text-[#fbefdd] shadow-lg">
   <div className="flex items-center justify-between px-1"><strong>السبورة</strong><button type="button" aria-label="إغلاق أدوات السبورة" onClick={()=>setBoardPanel(false)}>✕</button></div>
   <div role="group" aria-label="صفحة السبورة" className="grid gap-1">
    <button type="button" aria-pressed={boardState.page===1} onClick={()=>board.setPage(1)}>الصفحة ١ · خشب مضغوط<small className="block text-[11px] text-[#e6ceb0]">للأمور الشخصية</small></button>
    <button type="button" aria-pressed={boardState.page===2} onClick={()=>board.setPage(2)}>الصفحة ٢ · {boardState.tone==='beige'?'بيج فاتح':'رمادي'}<small className="block text-[11px] text-[#e6ceb0]">للأمور العملية</small></button>
    {boardState.page===2&&<div role="group" aria-label="لون الصفحة ٢" className="flex gap-1 px-1">
     <button type="button" aria-pressed={boardState.tone==='beige'} onClick={()=>board.setTone('beige')}>بيج</button>
     <button type="button" aria-pressed={boardState.tone==='grey'} onClick={()=>board.setTone('grey')}>رمادي</button>
    </div>}
   </div>
   <hr className="my-1 border-[#e4c49b]/20" />
   <button type="button" aria-pressed={boardDraft?.mode==='note'} onClick={()=>setBoardDraft({mode:'note',text:'',color:noteColors[boardPage.items.length%noteColors.length]})}>أضف ملاحظة</button>
   <button type="button" onClick={()=>imageInput.current?.click()}>صورة أو ستكر</button>
   <input ref={imageInput} type="file" accept="image/*" hidden onChange={event=>{
    const file=event.target.files?.[0];event.target.value='';
    if(file)void board.addImage(file).then(boardSaved).catch(()=>setBoardNotice('تعذّر فتح الصورة.'));
   }} />
   <button type="button" aria-pressed={boardDraft?.mode==='text'} onClick={()=>setBoardDraft({mode:'text',text:'',color:''})}>أضف نص</button>
   {boardDraft&&<form onSubmit={submitDraft} className="grid gap-1 rounded-lg bg-black/25 p-1.5">
    <textarea autoFocus rows={2} value={boardDraft.text} placeholder={boardDraft.mode==='note'?'نص الملاحظة':'النص'} onChange={event=>setBoardDraft({...boardDraft,text:event.target.value})}
     className="resize-none rounded-md bg-[#fff8ec] p-1.5 text-[#2b2118]" />
    {boardDraft.mode==='note'&&<div role="group" aria-label="لون الملاحظة" className="flex gap-1">
     {noteColors.map(color=><button key={color} type="button" aria-label={`لون ${color}`} aria-pressed={boardDraft.color===color} onClick={()=>setBoardDraft({...boardDraft,color})}
      className="h-6 w-6 rounded-full border-2 border-transparent aria-pressed:border-white" style={{background:color}} />)}
    </div>}
    <div className="flex gap-1"><button type="submit" disabled={!boardDraft.text.trim()}>ثبّتها على السبورة</button><button type="button" onClick={()=>setBoardDraft(null)}>إلغاء</button></div>
   </form>}
   <details className="rounded-lg">
    <summary className="cursor-pointer rounded-lg px-2 py-1.5">أضف تخطيط{boardPage.layout&&boardPage.layout!=='group'?' ✓':''}</summary>
    <p className="m-1 text-[11px] text-[#e6ceb0]">طبقة مغناطيسية تحت الإضافات.</p>
    <div className="grid grid-cols-2 gap-1 p-1">
     {layouts.map(([id,label])=><button key={id} type="button" aria-pressed={boardPage.layout===id} onClick={()=>board.setLayout(boardPage.layout===id?null:id)}>{label}</button>)}
    </div>
   </details>
   <button type="button" aria-pressed={boardPage.layout==='group'} onClick={()=>board.setLayout(boardPage.layout==='group'?null:'group')}>أضف مساحة مجموعة</button>
   <hr className="my-1 border-[#e4c49b]/20" />
   <button type="button" disabled={!boardPage.items.length} onClick={()=>board.undo()}>تراجع عن آخر إضافة</button>
   {boardNotice&&<p role="status" className="m-1 text-[11px] text-[#ffd2c2]">{boardNotice}</p>}
  </aside>}

  <div className="pointer-events-none invisible absolute inset-0 z-20">
   {content?.books.map(item=><button key={item.id} type="button" className="desk-plans-ribbon absolute"
    data-desk-projected="book-ribbon" data-desk-object={item.id} aria-label={`خطط ${item.title||bookTitles[item.shape]}`}
    onClick={()=>{setReaderId(item.id);setSidePlans(true)}}>الخطط</button>)}
   {reader&&content&&<DeskPreviewBook book={reader} planning={sidePlans} onSection={changeSideSection}
    update={content.onBookChange} typography={content.typography} close={()=>setReaderId(null)} />}
  </div>
  {error&&<div role="alert" className="absolute left-3 top-28 z-30 text-white">{error}</div>}
  {selected&&<div className="pointer-events-none absolute bottom-[4.5rem] z-30 left-1/2 max-w-[calc(100%-280px)] -translate-x-1/2 truncate text-white">{selected==='binder-sample'?'دفتر المكتب':content?.books.find(item=>item.id===selected)?.title|| (selected.startsWith('desk-drawer-')?`درج ${selected.slice(-1)}`:selected)}</div>}
 </div>;
}

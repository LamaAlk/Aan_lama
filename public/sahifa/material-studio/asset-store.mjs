import {sanitizeRecipe, VERSION} from './material-core.mjs';
// Her images are kept exactly as uploaded (full resolution, original bytes). The only limits are sanity ones:
// 128 MB per file and 16384 px per side (no GPU takes more than that).
const DB='raqim-material-studio-v1',MAX=128*1024*1024,MAX_SIDE=16384;
let opening;
function db(){return opening ||= new Promise((resolve,reject)=>{const q=indexedDB.open(DB,1);q.onupgradeneeded=()=>{for(const n of ['assets','recipes'])if(!q.result.objectStoreNames.contains(n))q.result.createObjectStore(n);};q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error);});}
async function request(store,mode,fn){const d=await db();return new Promise((resolve,reject)=>{const tx=d.transaction(store,mode),q=fn(tx.objectStore(store));tx.oncomplete=()=>resolve(q.result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||Error('Storage transaction aborted'));});}
export async function addImage(blob){
 if(!['image/png','image/jpeg','image/webp','image/avif'].includes(blob.type)||blob.size>MAX)throw Error('استخدمي PNG أو JPG أو WebP أو AVIF بحجم أقصاه 128MB');
 const img=await createImageBitmap(blob);try{if(img.width>MAX_SIDE||img.height>MAX_SIDE||img.width<2||img.height<2)throw Error('أبعاد الخامة يجب أن تكون بين 2 و16384 بكسل');}finally{img.close();}
 const hash=await crypto.subtle.digest('SHA-256',await blob.arrayBuffer());const id=Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join('');
 await request('assets','readwrite',s=>s.put(blob,id));return id;
}
export const getImage=id=>request('assets','readonly',s=>s.get(id));
export const saveRecipe=(bookId,slot,recipe)=>request('recipes','readwrite',s=>s.put(sanitizeRecipe(recipe),`${bookId}:${slot}`));
export async function loadRecipe(bookId,slot){const raw=await request('recipes','readonly',s=>s.get(`${bookId}:${slot}`));return raw?sanitizeRecipe(raw):null;}
function dataURI(blob){return new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(r.result);r.onerror=()=>no(r.error);r.readAsDataURL(blob);});}
export async function exportPack(recipe){const r=sanitizeRecipe(recipe),assets={};for(const {assetId} of Object.values(r.maps)){if(assets[assetId])continue;const blob=await getImage(assetId);if(!blob)throw Error(`Missing asset ${assetId}`);assets[assetId]=await dataURI(blob);}return new Blob([JSON.stringify({format:'raqim-material-pack/1',recipe:r,assets},null,2)],{type:'application/json'});}
export async function importPack(file){if(file.size>512*1024*1024)throw Error('Material pack too large');const pack=JSON.parse(await file.text());if(pack.format!=='raqim-material-pack/1')throw Error('Invalid material pack');const r=sanitizeRecipe(pack.recipe);const remap=new Map();for(const m of Object.values(r.maps)){if(!remap.has(m.assetId)){const value=pack.assets?.[m.assetId];if(typeof value!=='string'||!/^data:image\/(png|jpeg|webp|avif);base64,/.test(value)||value.length>MAX*1.4)throw Error('Missing or invalid image asset');const b=await (await fetch(value)).blob();remap.set(m.assetId,await addImage(b));}m.assetId=remap.get(m.assetId);}return r;}
export function downloadBlob(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);}

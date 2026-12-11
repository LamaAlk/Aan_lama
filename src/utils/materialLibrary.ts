import { generateProcedural, type ProceduralKind } from './proceduralMaterials';

/**
 * «مكتبة الخامات»: every material the scene can wear, drawn by code (free, nothing downloaded, no licence),
 * in high resolution. Each one has its REAL size in the scene (`tileVmin`: one tile in vmin), so the same
 * leather or wood shows the same grain on every element and every screen — the material belongs to the
 * world, not to the size of the box it is laid on.
 */

export type MaterialCategory = 'leather' | 'wood' | 'frame' | 'paper' | 'wall';

export const MATERIAL_CATEGORY_LABEL: Record<MaterialCategory, string> = {
  leather: 'جلود',
  wood: 'أخشاب',
  frame: 'إطار السبورة',
  paper: 'أوراق',
  wall: 'جدار',
};

export interface LibraryMaterial {
  id: string;
  label: string;
  category: MaterialCategory;
  image?: string;
  kind: ProceduralKind;
  hex: string;
  /** one tile's size in the scene, in vmin */
  tileVmin: number;
}

const KEY='raqim.custom.materials.v2';
function loadMaterials(): LibraryMaterial[] {try {localStorage.removeItem('raqim.custom.materials.v1');const v=JSON.parse(localStorage.getItem(KEY)||'[]');return Array.isArray(v)?v:[];}catch{return [];}}
export const MATERIAL_LIBRARY: LibraryMaterial[] = loadMaterials();
export function addLibraryMaterial(label:string,category:MaterialCategory,image:string):LibraryMaterial {
 const mat:LibraryMaterial={id:'custom-'+crypto.randomUUID(),label,category,image,kind:'paper_smooth',hex:'#ffffff',tileVmin:30};
 localStorage.setItem(KEY,JSON.stringify([...MATERIAL_LIBRARY,mat]));
 MATERIAL_LIBRARY.push(mat);return mat;
}
export const materialById = (id?: string) => MATERIAL_LIBRARY.find((x) => x.id === id);

/** Tile pixels for the screen: sharp on high-density screens, kept within reason. */
const HI_RES = 1024;

/** The material's tile, high resolution (drawn once, then cached). */
export const materialTile = (mat: LibraryMaterial, size = HI_RES) => mat.image || generateProcedural(mat.kind, mat.hex, size);
export const materialThumb = (mat: LibraryMaterial) => mat.image || generateProcedural(mat.kind, mat.hex, 160);

import * as THREE from 'three';
import type { DeskBook } from '../types';
import { solid } from './GeometryFactory';
import { notebookModel, notebookPaperRig } from './NotebookModel';
import { readyCoverById, readyTextureById, reliefNormal } from '../utils/readyTextures';

const sizes = { square: [.72, .51], portrait: [.57, .77], landscape: [.87, .42] } as const;

export function deskBookModel(book: DeskBook, slot: number, paper: THREE.Material, binding: THREE.Material) {
  const [width, depth] = sizes[book.shape];
  const cover = new THREE.MeshPhysicalMaterial({ color: book.color, roughness: .82, sheen: .35 });
  const root = new THREE.Group();
  root.position.set(-4.12 + slot % 2 * 1.03, .173, -.46 + Math.floor(slot / 2) * 1.12);
  root.rotation.y = slot % 2 ? -.1 : .08;
  root.scale.set(width, 1, depth);
  const closed = new THREE.Group();
  const bottom = solid({ width: 1.02, height: .032, depth: 1.49 }, cover, .022, 3);
  bottom.position.set(.01, -.045, 0);
  const pages = solid({ width: .95, height: .085, depth: 1.4 }, paper, .016, 3);
  pages.position.set(.02, .011, 0);
  const lid = bottom.clone();
  lid.position.set(.01, .067, 0);
  const spine = solid({ width: .075, height: .144, depth: 1.48 }, cover, .023, 3);
  spine.position.set(-.476, .011, 0);
  closed.add(bottom, pages, lid, spine);
  const open = notebookModel(cover, paper, binding, false);
  root.add(closed, open);
  open.visible = false;
  const loader = new THREE.TextureLoader();
  const sources = { map: '', bumpMap: '', normalMap: '' };
  let disposed = false;
  function applyLook(next: DeskBook) {
    const image = next.coverImageUrl || readyCoverById(next.coverPicture)?.url || '';
    const texture = readyTextureById(next.coverTexture)?.shade || '';
    // a ready cover brings its relief layer (normal map) unless a texture is laid over it
    const relief = !next.coverImageUrl && !texture ? reliefNormal(readyCoverById(next.coverPicture)?.relief) || '' : '';
    cover.color.set(cover.map && sources.map === image ? '#ffffff' : next.color);
    for (const key of ['map', 'bumpMap', 'normalMap'] as const) {
      const source = key === 'map' ? image : key === 'bumpMap' ? texture : relief;
      if (sources[key] === source) continue;
      sources[key] = source;
      cover[key]?.dispose();
      cover[key] = null;
      cover.needsUpdate = true;
      if (!source) continue;
      loader.load(source, map => {
        if (disposed || sources[key] !== source) { map.dispose(); return; }
        if (key === 'map') {
          map.colorSpace = THREE.SRGBColorSpace;
          cover.color.set('#ffffff');
        }
        cover[key] = map;
        cover.bumpScale = .014;
        cover.needsUpdate = true;
      }, undefined, () => {});
    }
  }
  applyLook(book);
  return {
    root, applyLook, paperRig:notebookPaperRig(open),
    setOpen(value: boolean) { closed.visible = !value; open.visible = value; },
    dispose() { notebookPaperRig(open).dispose(); disposed = true; cover.map?.dispose(); cover.bumpMap?.dispose(); cover.normalMap?.dispose(); },
  };
}

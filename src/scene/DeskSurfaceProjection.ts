import { DirectionalLight, type Light, MathUtils, Matrix4, type Object3D, PointLight, SpotLight, Vector3, Vector4 } from 'three';
import type { SceneManager } from './SceneManager';

export type DeskBookContent = {
  typography?: Pick<import('../types').CalendarStylePreferences,'contentFontCss'|'contentFontSizePx'|'contentLineHeightPx'|'contentTextOffsetPx'>;
  notebook: { page: number; count: number; closed: boolean };
  books: import('../types').DeskBook[];
  onPage: (direction: -1 | 1) => void;
  onNotebookClosed: (closed: boolean) => void;
  onBinderOpen: () => void;
  onNotebookPages: () => void;
  onNotebookPlans: () => void;
  renderedSpread: boolean;
  onBookChange?: (book: import('../types').DeskBook) => void;
};

type ProjectedSurface = { id:string; objectId?:string; left:number; top:number; width:number; depth:number; height:number };
const surfaces:readonly ProjectedSurface[] = [
  // The open calendar (DeskModels.calendarModel): the day page in front of the spiral, the month page behind it.
  { id: 'calendar', objectId: 'calendar', left: -.95, top: .1, width: 1.9, depth: 1, height: .0645 },
  { id: 'calendar-top', objectId: 'calendar', left: -.95, top: -.98, width: 1.9, depth: 1, height: .0185 },
  { id: 'notebook', objectId: 'notebook', left: -1.19, top: -.66, width: 2.38, depth: 1.32, height: .107 },
  { id: 'side-book', left: -.93, top: -.68, width: 1.86, depth: 1.36, height: .108 },
  { id: 'book-ribbon', left: .04, top: -.77, width: .41, depth: .3, height: .118 },
  { id: 'binder', objectId: 'binder-sample', left: -.09, top: -.475, width: .67, depth: .95, height: .089 },
];

export function projectDeskSurfaces(scene: SceneManager, desk: HTMLElement) {
  const view = new Matrix4();
  const projection = new Matrix4();
  const origin = new Vector4();
  const across = new Vector4();
  const down = new Vector4();
  const localCamera = new Vector3();
  const mounted = new Set<HTMLElement>();
  const lightPosition = new Vector3();
  const lightAim = new Vector3();
  const toSurface = new Vector3();
  const surfaceCenter = new Vector3();
  let lights: Light[] = [];
  let frame = 0;

  /** Where the strongest lamp falls on a projected page and how bright the page is overall, written
   *  as CSS variables so the page's lighting layer (index.css) shades the live DOM like the 3D paper. */
  const light = (element: HTMLElement, object: Object3D, surface: typeof surfaces[number]) => {
    surfaceCenter.set(surface.left + surface.width / 2, surface.height, surface.top + surface.depth / 2);
    object.localToWorld(surfaceCenter);
    let ambient = scene.scene.environmentIntensity * .55;
    let best = 0, bestX = .3, bestY = .2, bestSpread = 1.2;
    for (const source of lights) {
      if (!source.intensity || !source.parent) continue;
      let shown = true;
      for (let node: Object3D | null = source; node; node = node.parent) if (!node.visible) { shown = false; break; }
      if (!shown) continue;
      source.getWorldPosition(lightPosition);
      if (source instanceof DirectionalLight) {
        source.target.getWorldPosition(lightAim);
        ambient += source.intensity * Math.max(0, lightPosition.sub(lightAim).normalize().y) * .35;
        continue;
      }
      toSurface.subVectors(surfaceCenter, lightPosition);
      const distance = Math.max(.25, toSurface.length());
      let strength = source.intensity / (distance * distance) * .06;
      if (source instanceof SpotLight) {
        source.target.getWorldPosition(lightAim);
        const cone = toSurface.normalize().dot(lightAim.sub(lightPosition).normalize());
        const edge = Math.cos(source.angle);
        strength *= MathUtils.smoothstep(cone, edge - .25, edge + (1 - edge) * .4);
      }
      ambient += strength * .5;
      if (strength <= best) continue;
      best = strength;
      const local = object.worldToLocal(lightPosition.clone());
      bestX = (local.x - surface.left) / surface.width;
      bestY = (local.z - surface.top) / surface.depth;
      bestSpread = MathUtils.clamp((local.y - surface.height) / surface.width * 1.6, .7, 2.2);
    }
    const hotspot = best / (best + ambient + .05);
    // The default room sums to about .8 here; only a dimmer room than that darkens the page.
    const darkness = MathUtils.clamp(1 - (ambient + best) / .72, 0, .75) * .8;
    const values: [string, string][] = [
      ['--page-light-x', `${(MathUtils.clamp(bestX, -.6, 1.6) * 100).toFixed(1)}%`],
      ['--page-light-y', `${(MathUtils.clamp(bestY, -.6, 1.6) * 100).toFixed(1)}%`],
      ['--page-light-spread', `${(bestSpread * 100).toFixed(0)}%`],
      ['--page-light-falloff', (.06 + .2 * hotspot).toFixed(3)],
      ['--page-dark', darkness.toFixed(3)],
    ];
    for (const [name, value] of values) if (element.style.getPropertyValue(name) !== value) element.style.setProperty(name, value);
  };

  const project = () => {
    scene.camera.updateMatrixWorld();
    view.multiplyMatrices(scene.camera.projectionMatrix, scene.camera.matrixWorldInverse);
    const halfWidth = scene.renderer.domElement.clientWidth / 2;
    const halfHeight = scene.renderer.domElement.clientHeight / 2;
    const relight = frame % 4 === 0, survey = frame % 60 === 0;
    frame++;
    if (survey) {
      lights = [];
      scene.scene.traverse(node => { if (node instanceof SpotLight || node instanceof PointLight || node instanceof DirectionalLight) lights.push(node); });
    }

    for (const element of desk.querySelectorAll<HTMLElement>('[data-desk-projected]')) {
      if(element.offsetWidth===0||element.offsetHeight===0){element.removeAttribute('data-desk-projection-visible');continue;}
      let surface: typeof surfaces[number] | undefined = surfaces.find(item => item.id === element.dataset.deskProjected);
      if (!surface) continue;
      // Project the complete spread across both covers; no half-width clipping.
      const binderHost = surface.id === 'notebook' && scene.objects.has('binder-sample');
      if (binderHost) {
        const base = surfaces.find(item => item.id === 'binder')!;
        const physical = scene.objects.get('binder-sample')?.userData.paperSurface;
        surface = {...base,left:base.left-base.width,width:base.width*2,height:Math.max(physical?.left??base.height,physical?.right??base.height)};
        element.toggleAttribute('data-physical-paper-moving',!!physical?.turning);
      }
      element.toggleAttribute('data-desk-binder-host', binderHost);
      const object = scene.objects.get(surface.objectId ?? element.dataset.deskObject ?? '');
      if (!object) continue;
      if(surface.id==='side-book'){
        const physical=object.userData.paperSurface;
        element.toggleAttribute('data-physical-paper-moving',!!physical?.turning);
        surface={...surface,height:Math.max(physical?.left??surface.height,physical?.right??surface.height)};
      }
      const {offsetWidth,offsetHeight}=element;
      element.style.removeProperty('--desk-page-shift');
      if (!offsetWidth || !offsetHeight) continue;
      object.updateWorldMatrix(true, false);
      projection.multiplyMatrices(view, object.matrixWorld);
      origin.set(surface.left, surface.height, surface.top, 1).applyMatrix4(projection);
      across.set(surface.width, 0, 0, 0).applyMatrix4(projection);
      down.set(0, 0, surface.depth, 0).applyMatrix4(projection);
      const facing = object.worldToLocal(localCamera.copy(scene.camera.position)).y > surface.height;
      const inFront = Math.min(origin.w, origin.w + across.w, origin.w + down.w, origin.w + across.w + down.w) > scene.camera.near;
      const matrix = facing && inFront
        ? `matrix3d(${[
          halfWidth * (across.x + across.w) / offsetWidth, halfHeight * (across.w - across.y) / offsetWidth, 0, across.w / offsetWidth,
          halfWidth * (down.x + down.w) / offsetHeight, halfHeight * (down.w - down.y) / offsetHeight, 0, down.w / offsetHeight,
          0, 0, 1, 0,
          halfWidth * (origin.x + origin.w), halfHeight * (origin.w - origin.y), 0, origin.w,
        ].join(',')})`
        : '';
      const style = element.style;
      if (matrix && style.getPropertyValue('--desk-projection') !== matrix) style.setProperty('--desk-projection', matrix);
      element.toggleAttribute('data-desk-projection-visible', !!matrix);
      if (matrix && (relight || !element.style.getPropertyValue('--page-dark'))) {
        if (survey || !element.hasAttribute('data-desk-lit-checked')) {
          // Only paper with its own ground gets the light layer: a multiply layer over a clear page would tint the cover.
          const background = getComputedStyle(element).backgroundColor;
          element.toggleAttribute('data-desk-lit', surface.id !== 'book-ribbon' && background !== 'transparent' && !/,\s*0\)$/.test(background));
          element.setAttribute('data-desk-lit-checked', '');
        }
        light(element, object, surface);
      }
      mounted.add(element);
    }
    for (const element of mounted) if (!element.isConnected) mounted.delete(element);
  };

  scene.onFrame = project;
  return () => {
    scene.onFrame = undefined;
    for (const element of mounted) {
      element.removeAttribute('data-desk-projection-visible');
      element.style.removeProperty('--desk-projection');
      element.removeAttribute('data-desk-lit');
      element.removeAttribute('data-desk-lit-checked');
    }
  };
}

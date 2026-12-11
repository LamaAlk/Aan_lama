import type { CameraAxis, CameraField, CameraTransform } from './SceneManager';

const storageKey = 'raqim.webgl.camera-stations.v1';

export type DeskCameraStation = {
  number: number;
  transform: CameraTransform;
  focalLength: number | null;
};

export function readCameraStations(): DeskCameraStation[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(storageKey) ?? '[]');
    return Array.isArray(stored) ? stored.filter((station): station is DeskCameraStation =>
      Number.isSafeInteger(station?.number) && station.number > 0 &&
      (station.focalLength === null || Number.isFinite(station.focalLength)) &&
      ['position', 'rotation'].every(field =>
        ['x', 'y', 'z'].every(axis => Number.isFinite(station.transform?.[field]?.[axis]))),
    ) : [];
  } catch {
    return [];
  }
}

export function saveCameraStations(stations: DeskCameraStation[]) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(stations));
    return true;
  } catch {
    return false;
  }
}

type KeyMotion = [position: CameraAxis, rotation: CameraAxis, direction: -1 | 1];
const motions = {
  ArrowUp: ['y', 'y', 1],
  ArrowDown: ['y', 'y', -1],
  ArrowRight: ['x', 'x', 1],
  ArrowLeft: ['x', 'x', -1],
  KeyW: ['z', 'z', -1],
  KeyS: ['z', 'z', 1],
} satisfies Record<string, KeyMotion>;

export function deskCameraKeyMotion(event: KeyboardEvent): { field: CameraField; axis: CameraAxis; delta: number } | undefined {
  if (event.defaultPrevented || event.isComposing || event.metaKey || event.ctrlKey && event.altKey) return;
  const key = event.code || ({ w: 'KeyW', s: 'KeyS' }[event.key.toLowerCase()] ?? event.key);
  const motion = motions[key as keyof typeof motions];
  if (!motion || event.altKey && key !== 'KeyW' && key !== 'KeyS') return;
  const [position, rotation, direction] = motion;
  return event.ctrlKey || event.altKey
    ? { field: 'rotation', axis: rotation, delta: direction * 2 }
    : { field: 'position', axis: position, delta: direction * .1 };
}

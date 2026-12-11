import type { CameraTransform } from './SceneManager';

/** Ready-made camera stations (world units: five per metre; rotation in degrees). */
export type DeskStationPreset = { id: string; label: string; transform: CameraTransform; focalLength: number };

const station = (id: string, label: string, [x, y, z]: number[], [rx, ry]: number[], focalLength: number): DeskStationPreset =>
  ({ id, label, focalLength, transform: { position: { x, y, z }, rotation: { x: rx, y: ry, z: 0 } } });

export const deskStationPresets: DeskStationPreset[] = [
  station('desk', 'المكتب', [0, 4.3, 3.6], [-45, 0], 24),
  station('board', 'السبورة', [.6, 2.35, 5.1], [0, 0], 28),
  station('notebook', 'الدفتر', [-1.12, 3, 1.55], [-59.5, 0], 30),
  station('calendar', 'التقويم', [1.24, 2.9, 1.2], [-59.4, 0], 30),
  station('top', 'من فوق', [0, 6.2, .34], [-89, 0], 22),
  station('books', 'كتب المكتب', [-3.95, 3.75, .26], [-86, 0], 19),
  station('room', 'الغرفة', [3.2, 3.4, 6.2], [-14, 24], 24),
];

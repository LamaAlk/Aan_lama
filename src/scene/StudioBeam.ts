import { MathUtils, Vector3, type SpotLight } from 'three';

export type StudioLampId = 'desk' | 'floor' | 'board';
export type StudioBeam = { length: number; endWidth: number; tilt: number; softness: number };

export const studioBeamDefaults: StudioBeam = { length: 1.6, endWidth: 1.8, tilt: 0, softness: 65 };
const unitsPerMetre = 5;
const tiltAxis = new Vector3(0, 0, 1);

export function applyStudioBeam(light: SpotLight, beam: StudioBeam, neutralTarget: Vector3) {
  const length = MathUtils.clamp(beam.length, .35, 5);
  const width = MathUtils.clamp(beam.endWidth, .08, 5);
  light.distance = length * unitsPerMetre;
  light.angle = Math.atan(width / (2 * length));
  light.penumbra = MathUtils.clamp(beam.softness / 100, 0, 1);
  light.target.position.copy(neutralTarget).sub(light.position)
    .applyAxisAngle(tiltAxis, MathUtils.degToRad(MathUtils.clamp(beam.tilt, -60, 60)))
    .add(light.position);
  light.target.updateMatrixWorld();
}

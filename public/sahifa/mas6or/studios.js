/* «مسطور» — the three light studios, taken from Lama's Blender studios (RAQIM_Desk_Detective.blend).
 * Each studio is a full identity: its own lights and their placement, haze, glow, grade and lens. Studios never
 * borrow from each other (Lama: «لا تخلط هويات الاستديوهات ببعض»): the fisheye stays in the station, the dark
 * picture-lit room stays in the attic.
 *
 * Angles: az = degrees around the desk from the front (0 = from the viewer, −90 = from the left, +90 = from the
 * right, 180 = from behind the wall's side); el = degrees above the desk. Intensities are three.js physical units
 * for this scene (5 units = 1 m). Every number is what the admin's sliders edit. */
export const STUDIOS = {
  attic: {
    name: 'علّية الطفولة', en: 'Childhood Attic', from: 'Studio 3',
    background: '#0a0705', bake: .5, exposure: .92, env: .12, grade: .62, tint: [1.05, .99, .90], vignette: .9, ca: 0,
    hemi: { sky: '#ffe2c0', ground: '#0b0806', i: .012 },
    key: { color: '#ffc98a', i: 15, az: -40, el: 68, angle: .46, soft: .62, dist: 5.6 },
    window: { color: '#9fb4ff', i: .05, az: -60, el: 40 },
    fill: { color: '#fff1df', i: .04, az: 35, el: 20 },
    rim: { color: '#ffd7ad', i: .2, az: 165, el: 40 },
    desk: { color: '#ffb36b', i: 6 }, board: { color: '#fff0dc', i: 0 },
    strip: { color: '#ffd69e', i: 7 },         // the picture light above the board (her «board_picture_light»)
    panel: { color: '#dfe8ff', i: 0 },
    fog: { color: '#1a120c', density: .022 }, beam: .38,
    glow: { strength: .16, radius: .5, threshold: 1.4 },
    camera: { fov: 40, lens: 21, sensor: 36, close: 1, focus: 1, aperture: 0, fisheye: 0 },   // her Blender camera: 21 mm on a 36 mm sensor
    blender: 'studio3',   // the studio's own Blender lights (bake/studio3_lights.json) replace the hand-made ones
  },
  station: {
    name: 'المحطة', en: 'Space Station', from: 'Studio 2',
    background: '#070a12', bake: 1, exposure: 1.0, env: .22, grade: .5, tint: [1.0, 1.0, 1.04], vignette: 1, ca: .0015,
    hemi: { sky: '#6f8cff', ground: '#1a0e08', i: .06 },
    key: { color: '#ff8a3d', i: 9, az: -72, el: 24, angle: .62, soft: .8, dist: 5.2 },   // the orange light low on the left
    window: { color: '#7fa6ff', i: .7, az: 8, el: 76 },                               // the cool light from above
    fill: { color: '#cfdcff', i: .12, az: 25, el: 15 },
    rim: { color: '#7fb0ff', i: .35, az: 180, el: 30 },
    desk: { color: '#ffd49a', i: 6 }, board: { color: '#fff0dc', i: 0 },
    strip: { color: '#ffd69e', i: 0 },
    panel: { color: '#e4ecff', i: 2.4 },        // her two glowing panels in front of the desk, as one soft panel
    fog: { color: '#0d1424', density: .03 }, beam: .2,
    glow: { strength: .5, radius: .55, threshold: 1.1 },
    camera: { fov: 58, lens: 0, sensor: 36, close: 1, focus: 1, aperture: 0, fisheye: .03 },   // Lama: fisheye 3 %
  },
  greenhouse: {
    name: 'البيت الزجاجي', en: 'Green House', from: 'Studio 1',
    background: '#cfd8c8', bake: 1, exposure: 1.12, env: .55, grade: .3, tint: [1.04, 1.0, .95], vignette: .6, ca: .001,
    hemi: { sky: '#dfeaff', ground: '#5a4630', i: .35 },
    key: { color: '#fff2df', i: 2.5, az: -50, el: 60, angle: .6, soft: .9, dist: 6 },
    window: { color: '#fff0dc', i: 3.2, az: -55, el: 38 },                            // daylight through the glass
    fill: { color: '#e8f2ff', i: .25, az: 40, el: 25 },
    rim: { color: '#fff3e0', i: .3, az: 170, el: 45 },
    desk: { color: '#ffd49a', i: 0 }, board: { color: '#fff0dc', i: 0 },
    strip: { color: '#ffd69e', i: 0 },
    panel: { color: '#eef4ff', i: 0 },
    fog: { color: '#e9efe6', density: .012 }, beam: 0,
    glow: { strength: .1, radius: .4, threshold: 1.8 },
    camera: { fov: 44, lens: 0, sensor: 36, close: 1, focus: 1, aperture: 0, fisheye: 0 },
  },
};
export const STUDIO_ORDER = ['attic', 'station', 'greenhouse'];
export const DEFAULT_STUDIO = 'attic';   // Lama: Studio 3 «يفوز»

const clone = o => JSON.parse(JSON.stringify(o));
/** deep merge of edits over a studio's defaults; unknown keys are dropped */
export function studioWith(id, edits) {
  const base = clone(STUDIOS[id] || STUDIOS[DEFAULT_STUDIO]);
  const walk = (b, e) => { if (!e || typeof e !== 'object') return; for (const k of Object.keys(b)) {
    if (!(k in e)) continue;
    if (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k])) walk(b[k], e[k]);
    else if (typeof b[k] === typeof e[k] || (Array.isArray(b[k]) && Array.isArray(e[k]))) b[k] = e[k];
  } };
  walk(base, edits);
  return base;
}
/** az/el (degrees) + distance → an offset vector [x, y, z] (y up, z toward the viewer) */
export function aim(az, el, dist) {
  const a = az * Math.PI / 180, e = el * Math.PI / 180;
  return [Math.sin(a) * Math.cos(e) * dist, Math.sin(e) * dist, Math.cos(a) * Math.cos(e) * dist];
}

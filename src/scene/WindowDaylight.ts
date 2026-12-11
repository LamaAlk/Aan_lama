import * as THREE from 'three';

/**
 * Daylight that enters the room through one window.
 * - The sky's colours light the room (image-based lighting built from a small room with a glowing window).
 * - The sun is a directional light seen through a window opening, so the panes cast their shadow on the desk and wall.
 * - A faint shaft of light runs from the window through the room.
 */
export type WindowSkyId = 'window-morning' | 'window-noon' | 'window-golden' | 'window-night';
export type WindowSky = {
  id: WindowSkyId; label: string;
  zenith: string; horizon: string; ground: string; sun: string;
  /** degrees above the horizon */ elevation: number;
  sunPower: number; fill: number; env: number; glow: number; beam: number;
};

export const WINDOW_SKIES: readonly WindowSky[] = [
  { id: 'window-morning', label: 'نافذة · صباح', zenith: '#7fb0de', horizon: '#f7dcc0', ground: '#8c7c69', sun: '#ffe6c6', elevation: 30, sunPower: 2.7, fill: .6, env: 1.1, glow: 3.2, beam: .8 },
  { id: 'window-noon', label: 'نافذة · ظهيرة', zenith: '#4a8bd6', horizon: '#d4e7f8', ground: '#9a9385', sun: '#fff7ec', elevation: 52, sunPower: 3.1, fill: .7, env: 1.15, glow: 4, beam: .55 },
  { id: 'window-golden', label: 'نافذة · عصر ذهبي', zenith: '#6283b8', horizon: '#ffbb78', ground: '#7d5d43', sun: '#ffc888', elevation: 21, sunPower: 2.9, fill: .55, env: 1.1, glow: 3, beam: 1 },
  { id: 'window-night', label: 'نافذة · ليل', zenith: '#0e1b3c', horizon: '#2d4272', ground: '#1b1815', sun: '#a9bcff', elevation: 38, sunPower: .55, fill: .26, env: .6, glow: .7, beam: .35 },
];
export const DEFAULT_WINDOW_SKY: WindowSkyId = 'window-golden';
/** Studio controls for the window light (percentages, and the window's compass heading in degrees). */
export type WindowLightSettings = { sun: number; beam: number; glow: number; softness: number; heading: number };
export const windowLightDefaults: WindowLightSettings = { sun: 100, beam: 100, glow: 100, softness: 40, heading: 141 };
export const windowSkyOf = (value: unknown) => WINDOW_SKIES.find(sky => sky.id === value);

/** Heading 141° puts the window on the viewer's front-left, so its light falls across the desk and onto the back wall. */
const headingVector = (degrees: number) => {
  const h = THREE.MathUtils.degToRad(degrees);
  return new THREE.Vector3(Math.cos(h), 0, Math.sin(h));
};
const WINDOW_WIDTH = 6.4, WINDOW_HEIGHT = 7.2, MULLION = .17, COLUMNS = 2, ROWS = 3;
// The sun's slanted shadow box must reach past the desk on every side: at 7 its edge cut a hard dark wedge across the desk.
const OCCLUDER_DISTANCE = 8, SUN_DISTANCE = 22, SHADOW_HALF = 14;

function sunDirection(sky: WindowSky, heading: number) {
  const elevation = THREE.MathUtils.degToRad(sky.elevation);
  return headingVector(heading).multiplyScalar(Math.cos(elevation)).setY(Math.sin(elevation)).normalize();
}

function paneRects() {
  const rects: [number, number, number, number][] = [];
  const paneW = (WINDOW_WIDTH - MULLION * (COLUMNS - 1)) / COLUMNS;
  const paneH = (WINDOW_HEIGHT - MULLION * (ROWS - 1)) / ROWS;
  for (let c = 0; c < COLUMNS; c++) for (let r = 0; r < ROWS; r++) {
    const x = -WINDOW_WIDTH / 2 + c * (paneW + MULLION), y = -WINDOW_HEIGHT / 2 + r * (paneH + MULLION);
    rects.push([x, y, paneW, paneH]);
  }
  return rects;
}

/** A large invisible wall with the window's panes cut out: it only takes part in the shadow pass. */
function windowOccluder() {
  const outer = new THREE.Shape();
  const half = 40;
  outer.moveTo(-half, -half); outer.lineTo(half, -half); outer.lineTo(half, half); outer.lineTo(-half, half); outer.closePath();
  for (const [x, y, w, h] of paneRects()) {
    const hole = new THREE.Path();
    hole.moveTo(x, y); hole.lineTo(x, y + h); hole.lineTo(x + w, y + h); hole.lineTo(x + w, y); hole.closePath();
    outer.holes.push(hole);
  }
  const material = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(new THREE.ShapeGeometry(outer), material);
  mesh.castShadow = true;
  mesh.receiveShadow = false;
  mesh.raycast = () => {};
  mesh.name = 'window-occluder';
  return mesh;
}

const beamVertex = /* glsl */`
varying vec2 vUv;
varying vec3 vViewNormal;
varying vec3 vViewPosition;
void main(){
 vUv=uv;
 vec4 view=modelViewMatrix*vec4(position,1.0);
 vViewPosition=view.xyz;
 vViewNormal=normalize(normalMatrix*normal);
 gl_Position=projectionMatrix*view;
}`;
const beamFragment = /* glsl */`
uniform vec3 uColor;
uniform float uStrength;
varying vec2 vUv;
varying vec3 vViewNormal;
varying vec3 vViewPosition;
void main(){
 float across=sin(3.14159265*vUv.x);
 across*=across;
 float t=1.0-vUv.y; // 0 at the window, 1 at the desk
 float along=smoothstep(0.0,0.12,t)*smoothstep(1.0,0.78,t)*mix(1.0,0.45,t);
 float facing=abs(dot(normalize(vViewNormal),normalize(-vViewPosition)));
 float a=uStrength*across*along*smoothstep(0.05,0.6,facing);
 gl_FragColor=vec4(uColor*a,1.0);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`;

/** A fan of soft planes along the sun's path through the window. */
function windowBeam() {
  const material = new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color() }, uStrength: { value: 0 } },
    vertexShader: beamVertex, fragmentShader: beamFragment,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
  const root = new THREE.Group();
  root.name = 'window-beam';
  const length = OCCLUDER_DISTANCE + 1.5;
  const geometry = new THREE.PlaneGeometry((WINDOW_WIDTH + WINDOW_HEIGHT) / 2, length);
  const planes = 6;
  for (let i = 0; i < planes; i++) {
    const spin = new THREE.Group();
    spin.rotation.z = i * Math.PI / planes;
    const plane = new THREE.Mesh(geometry, material);
    plane.rotation.x = -Math.PI / 2;
    plane.position.z = -length / 2;
    plane.raycast = () => {};
    plane.castShadow = plane.receiveShadow = false;
    plane.renderOrder = 10;
    spin.add(plane);
    root.add(spin);
  }
  return { root, material };
}

function skyGradientTexture(sky: WindowSky) {
  const canvas = document.createElement('canvas');
  canvas.width = 8; canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const g = ctx.createLinearGradient(0, 0, 0, canvas.height);
    g.addColorStop(0, sky.zenith); g.addColorStop(.58, sky.horizon); g.addColorStop(.64, sky.ground); g.addColorStop(1, sky.ground);
    ctx.fillStyle = g; ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** Image-based light of a dim room whose only bright source is the window showing the sky. */
function windowEnvironment(pmrem: THREE.PMREMGenerator, sky: WindowSky, tint: THREE.Color, heading: number) {
  const env = new THREE.Scene();
  const disposables: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(item: T) => { disposables.push(item); return item; };
  const ground = new THREE.Color(sky.ground), horizon = new THREE.Color(sky.horizon);
  const roomColor = ground.clone().lerp(horizon, .25).multiplyScalar(.28 * Math.max(.35, sky.env));
  const room = new THREE.Mesh(keep(new THREE.BoxGeometry(24, 12, 24)), keep(new THREE.MeshBasicMaterial({ color: roomColor, side: THREE.BackSide })));
  room.position.y = 3;
  env.add(room);
  const floor = new THREE.Mesh(keep(new THREE.PlaneGeometry(24, 24)), keep(new THREE.MeshBasicMaterial({ color: ground.clone().multiplyScalar(.22) })));
  floor.rotation.x = -Math.PI / 2; floor.position.y = -2.9;
  env.add(floor);
  const gradient = keep(skyGradientTexture(sky));
  const glass = keep(new THREE.MeshBasicMaterial({ map: gradient, color: tint.clone().multiplyScalar(sky.glow) }));
  const windowDirection = headingVector(heading).multiplyScalar(Math.cos(.21)).setY(Math.sin(.21)).normalize();
  const pane = new THREE.Mesh(keep(new THREE.PlaneGeometry(WINDOW_WIDTH, WINDOW_HEIGHT)), glass);
  pane.position.copy(windowDirection).multiplyScalar(10);
  pane.lookAt(0, pane.position.y, 0);
  env.add(pane);
  const bar = keep(new THREE.MeshBasicMaterial({ color: roomColor.clone().multiplyScalar(.6) }));
  const vertical = keep(new THREE.BoxGeometry(MULLION * 1.4, WINDOW_HEIGHT, .05)), horizontal = keep(new THREE.BoxGeometry(WINDOW_WIDTH, MULLION * 1.4, .05));
  const bars = new THREE.Group();
  bars.add(new THREE.Mesh(vertical, bar));
  for (const y of [-WINDOW_HEIGHT / 6, WINDOW_HEIGHT / 6]) { const m = new THREE.Mesh(horizontal, bar); m.position.y = y; bars.add(m); }
  bars.position.copy(pane.position).addScaledVector(windowDirection, -.06);
  bars.quaternion.copy(pane.quaternion);
  env.add(bars);
  // a soft bounce from the ceiling, coloured by the light coming in
  const bounce = new THREE.Mesh(keep(new THREE.PlaneGeometry(10, 10)), keep(new THREE.MeshBasicMaterial({ color: horizon.clone().multiply(tint).multiplyScalar(.22 * sky.env) })));
  bounce.rotation.x = Math.PI / 2; bounce.position.y = 8.9;
  env.add(bounce);
  const target = pmrem.fromScene(env, .035);
  for (const item of disposables) item.dispose();
  return target;
}

export class WindowDaylight {
  readonly group = new THREE.Group();
  readonly sun = new THREE.DirectionalLight(0xffffff, 0);
  readonly background = new THREE.Color();
  private fill = new THREE.HemisphereLight(0xffffff, 0x000000, 0);
  private occluder = windowOccluder();
  private beam = windowBeam();
  private pmrem: THREE.PMREMGenerator;
  private envTarget?: THREE.WebGLRenderTarget;
  private envKey = '';

  constructor(renderer: THREE.WebGLRenderer, private target: THREE.Vector3) {
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.group.name = 'window-daylight';
    this.sun.name = 'window-sun';
    this.sun.castShadow = true;
    const camera = this.sun.shadow.camera;
    camera.left = -SHADOW_HALF; camera.right = SHADOW_HALF; camera.top = SHADOW_HALF; camera.bottom = -SHADOW_HALF;
    camera.near = 1; camera.far = SUN_DISTANCE + 20; camera.updateProjectionMatrix();
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -.00025;
    this.sun.shadow.normalBias = .03;
    this.sun.shadow.radius = 2.4;
    this.sun.target.position.copy(target);
    this.group.add(this.sun, this.sun.target, this.fill, this.occluder, this.beam.root);
  }

  get environment() { return this.envTarget?.texture ?? null; }

  apply(sky: WindowSky, exposure: number, tint: THREE.Color, studio: Partial<WindowLightSettings> = {}) {
    const look = { ...windowLightDefaults, ...studio };
    const pct = (value: number) => THREE.MathUtils.clamp(Number.isFinite(value) ? value : 100, 0, 300) / 100;
    const heading = Math.round(Number.isFinite(look.heading) ? look.heading : windowLightDefaults.heading);
    const direction = sunDirection(sky, heading);
    this.sun.shadow.radius = 1 + THREE.MathUtils.clamp(look.softness, 0, 100) / 100 * 7;
    this.sun.position.copy(this.target).addScaledVector(direction, SUN_DISTANCE);
    this.sun.target.position.copy(this.target);
    this.sun.target.updateMatrixWorld();
    this.sun.color.set(sky.sun).multiply(tint);
    this.sun.intensity = sky.sunPower * exposure * pct(look.sun);
    this.sun.visible = this.sun.intensity > 0;

    this.occluder.position.copy(this.target).addScaledVector(direction, OCCLUDER_DISTANCE);
    this.occluder.lookAt(this.target);
    this.beam.root.position.copy(this.target).addScaledVector(direction, -1.5);
    // +z points from the window to the desk, so the fan's planes (which run toward -z) reach back to the window
    this.beam.root.quaternion.copy(this.occluder.quaternion);
    this.beam.material.uniforms.uColor.value.set(sky.sun).multiply(tint);
    this.beam.material.uniforms.uStrength.value = .04 * sky.beam * exposure * pct(look.beam);
    this.beam.root.visible = this.beam.material.uniforms.uStrength.value > 0;

    this.fill.color.set(sky.zenith).lerp(new THREE.Color(sky.horizon), .35).multiply(tint);
    this.fill.groundColor.set(sky.ground);
    this.fill.intensity = sky.fill * exposure;

    this.background.set(sky.ground).lerp(new THREE.Color(sky.horizon), .15).multiplyScalar(.32);
    const key = sky.id + tint.getHexString() + heading;
    if (key !== this.envKey) {
      const previous = this.envTarget;
      this.envTarget = windowEnvironment(this.pmrem, sky, tint, heading);
      this.envKey = key;
      previous?.dispose();
    }
    this.group.visible = true;
  }

  hide() { this.group.visible = false; }

  dispose() {
    this.group.removeFromParent();
    this.sun.shadow.dispose(); this.sun.dispose(); this.fill.dispose();
    this.occluder.geometry.dispose(); (this.occluder.material as THREE.Material).dispose();
    this.beam.root.traverse(o => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
    this.beam.material.dispose();
    this.envTarget?.dispose(); this.pmrem.dispose();
  }
}

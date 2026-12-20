// أداة إدارة إضاءة Three.js (لمى) — مدمجة مباشرة في مشهد صحيفة رقيم ثلاثي الأبعاد
import * as THREE from 'three';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import { RectAreaLightHelper } from 'three/examples/jsm/helpers/RectAreaLightHelper.js';

const TM_KEYS = [
  ['NoToneMapping', 'بدون'],
  ['LinearToneMapping', 'خطي'],
  ['ReinhardToneMapping', 'Reinhard'],
  ['CineonToneMapping', 'Cineon'],
  ['ACESFilmicToneMapping', 'ACES سينمائي'],
  ['AgXToneMapping', 'AgX'],
  ['NeutralToneMapping', 'محايد'],
] as const;

const SHADOW_TYPES = [
  'BasicShadowMap',
  'PCFShadowMap',
  'PCFSoftShadowMap',
  'VSMShadowMap',
] as const;

export type PointLightSlotKey = 'pt' | 'pt2' | 'pt3' | 'pt4';
const POINT_SLOTS: { key: PointLightSlotKey; label: string; numeral: string }[] = [
  { key: 'pt', label: 'نقطي ١', numeral: '1' },
  { key: 'pt2', label: 'نقطي ٢', numeral: '2' },
  { key: 'pt3', label: 'نقطي ٣', numeral: '3' },
  { key: 'pt4', label: 'نقطي ٤', numeral: '4' },
];

const LIGHT_KEYS = ['amb', 'hemi', 'dir', 'pt', 'pt2', 'pt3', 'pt4', 'spot', 'rect'] as const;

export interface PointLightConfig {
  on: boolean;
  helper: boolean;
  color: string;
  intensity: number;
  x: number;
  y: number;
  z: number;
  distance: number;
  decay: number;
  cast: boolean;
}

export interface LightStudioSettings {
  env: {
    toneMapping: string;
    exposure: number;
    bg: string;
    shadows: boolean;
    shadowType: string;
    fog: boolean;
    fogColor: string;
    fogDensity: number;
    /** قوة العتمة: 0 = الإضاءة المحيطة كاملة، 1 = أعتم ما يكون */
    darkness: number;
    /** قوة الظل: 0 = لا ظل، 1 = ظل كامل */
    shadowStrength: number;
    /** طول الظل: 1 = كما هو، أكبر = ظل أطول (مصدر الضوء أخفض) */
    shadowLength: number;
    /** دقة تفاصيل الظل (حجم خريطة الظل) */
    shadowDetail: string;
  };
  amb: { on: boolean; color: string; intensity: number };
  hemi: { on: boolean; helper: boolean; sky: string; ground: string; intensity: number };
  dir: {
    on: boolean;
    helper: boolean;
    color: string;
    intensity: number;
    az: number;
    el: number;
    dist: number;
    cast: boolean;
    mapSize: string;
    bias: number;
    normalBias: number;
    radius: number;
    extent: number;
  };
  pt: PointLightConfig;
  pt2: PointLightConfig;
  pt3: PointLightConfig;
  pt4: PointLightConfig;
  spot: {
    on: boolean;
    helper: boolean;
    color: string;
    intensity: number;
    x: number;
    y: number;
    z: number;
    tx: number;
    tz: number;
    angle: number;
    penumbra: number;
    distance: number;
    decay: number;
    cast: boolean;
  };
  rect: {
    on: boolean;
    helper: boolean;
    color: string;
    intensity: number;
    width: number;
    height: number;
    x: number;
    y: number;
    z: number;
    aim: boolean;
    rotY: number;
    tilt: number;
  };
}

export const LIGHT_STUDIO_DEFAULTS: LightStudioSettings = {
  env: {
    toneMapping: 'AgXToneMapping',
    exposure: 1.0,
    bg: '#f4f4f2',
    shadows: true,
    shadowType: '2',
    fog: false,
    fogColor: '#f4f4f2',
    fogDensity: 0.02,
    darkness: 0,
    shadowStrength: 1,
    shadowLength: 1,
    shadowDetail: '2048',
  },
  amb: { on: false, color: '#ffffff', intensity: 0.25 },
  hemi: { on: true, helper: false, sky: '#e6ecf4', ground: '#9e8c78', intensity: 0.55 },
  dir: {
    on: true,
    helper: false,
    color: '#fff2dd',
    intensity: 1.8,
    az: 52,
    el: 42,
    dist: 12,
    cast: true,
    mapSize: '2048',
    bias: -0.0003,
    normalBias: 0.028,
    radius: 2.5,
    extent: 8,
  },
  pt: {
    on: false,
    helper: true,
    color: '#ffb35c',
    intensity: 18,
    x: 2.8,
    y: 1.8,
    z: 0.5,
    distance: 0,
    decay: 2,
    cast: false,
  },
  pt2: {
    on: false,
    helper: true,
    color: '#ffd9a0',
    intensity: 16,
    x: -2.6,
    y: 1.8,
    z: 0.8,
    distance: 0,
    decay: 2,
    cast: false,
  },
  pt3: {
    on: false,
    helper: true,
    color: '#b8d4ff',
    intensity: 14,
    x: 0.0,
    y: 2.6,
    z: -0.6,
    distance: 0,
    decay: 2,
    cast: false,
  },
  pt4: {
    on: false,
    helper: true,
    color: '#ff9b6a',
    intensity: 14,
    x: 0.2,
    y: 1.2,
    z: 2.4,
    distance: 0,
    decay: 2,
    cast: false,
  },
  spot: {
    on: false,
    helper: true,
    color: '#fff0d8',
    intensity: 80,
    x: 5.5,
    y: 4.2,
    z: 2.0,
    tx: 0,
    tz: 0,
    angle: 34,
    penumbra: 0.5,
    distance: 0,
    decay: 2,
    cast: false,
  },
  rect: {
    on: false,
    helper: true,
    color: '#ffead0',
    intensity: 4,
    width: 4.5,
    height: 2.6,
    x: 4.8,
    y: 2.8,
    z: 1.4,
    aim: true,
    rotY: 0,
    tilt: 0,
  },
};

/**
 * إعدادات الإضاءة التي حفظتها لمى (٢٠٢٦-١٢-٢٠) كما هي بالضبط من محرر الإضاءة.
 * تُستخدم عند فتح المحرر إن لم يكن في المتصفح إعدادات محفوظة؛ زر «إعادة الضبط» يبقى على الافتراضي.
 */
export const LIGHT_STUDIO_SAVED: LightStudioSettings = {
  env: {
    toneMapping: 'CineonToneMapping',
    exposure: 0.38,
    bg: '#fff0d6',
    shadows: true,
    shadowType: '2',
    fog: false,
    fogColor: '#f4f4f2',
    fogDensity: 0.016,
    darkness: 0.09,
    shadowStrength: 0,
    shadowLength: 0.75,
    shadowDetail: '2048',
  },
  amb: { on: false, color: '#ffffff', intensity: 0.2 },
  hemi: { on: false, helper: false, sky: '#cfe8ff', ground: '#8b7b62', intensity: 0.9 },
  dir: {
    on: false,
    helper: true,
    color: '#fff3e0',
    intensity: 2.95,
    az: 40,
    el: 55,
    dist: 12,
    cast: true,
    mapSize: '2048',
    bias: -0.0003,
    normalBias: 0.028,
    radius: 2.5,
    extent: 8,
  },
  pt: {
    on: true,
    helper: true,
    color: '#ffc17a',
    intensity: 14.5,
    x: -1.2,
    y: 3.2,
    z: -1.1,
    distance: 0,
    decay: 2.8,
    cast: false,
  },
  pt2: {
    on: true,
    helper: true,
    color: '#ffd9a0',
    intensity: 16,
    x: -3.3,
    y: 1.5,
    z: 1.4,
    distance: 0,
    decay: 1.71,
    cast: false,
  },
  pt3: {
    on: false,
    helper: true,
    color: '#b8d4ff',
    intensity: 14,
    x: 0,
    y: 2.6,
    z: -0.6,
    distance: 0,
    decay: 2,
    cast: false,
  },
  pt4: {
    on: false,
    helper: true,
    color: '#ff9b6a',
    intensity: 14,
    x: 0.2,
    y: 1.2,
    z: 2.4,
    distance: 0,
    decay: 2,
    cast: false,
  },
  spot: {
    on: true,
    helper: true,
    color: '#fff0d8',
    intensity: 500,
    x: -7.4,
    y: 4.2,
    z: -0.6,
    tx: 0.2,
    tz: 1.8,
    angle: 18.5,
    penumbra: 0.5,
    distance: 0,
    decay: 2,
    cast: false,
  },
  rect: {
    on: false,
    helper: true,
    color: '#ffead0',
    intensity: 4,
    width: 4.5,
    height: 2.6,
    x: 4.8,
    y: 2.8,
    z: 1.4,
    aim: true,
    rotY: 0,
    tilt: 0,
  },
};

type PartialStudioSettings = {
  [K in keyof LightStudioSettings]?: Partial<LightStudioSettings[K]>;
};

// نمطان احترافيان جاهزان للمكتب، ونمط ٣ ونمط ٤ تحفظينهما بنفسك من الأداة
export const LIGHT_STUDIO_PRESETS: Record<string, PartialStudioSettings> = {
  // شموع المكتبة القديمة: روح سينما القلاع السحرية — تدرّج باهت، ظلال خضراء باردة من نافذة عالية،
  // وجزر دافئة من شموع منخفضة وأخرى معلّقة فوق المكتب، مع ضباب خفيف يعطي عمقًا للجو
  'شموع المكتبة القديمة': {
    env: { toneMapping: 'AgXToneMapping', exposure: 0.95, bg: '#0f120f', fog: true, fogColor: '#1d1f19', fogDensity: 0.035, shadows: true, shadowType: '2' },
    amb: { on: false },
    hemi: { on: true, sky: '#3b4a44', ground: '#1a130c', intensity: 0.18 },
    dir: { on: true, color: '#7fa39a', intensity: 0.6, az: -120, el: 52, cast: false },
    pt: { on: true, color: '#ffa24a', intensity: 7, x: -1.9, y: 0.45, z: -0.4, distance: 0, decay: 2, cast: false },
    pt2: { on: true, color: '#ffb35c', intensity: 6, x: 2.2, y: 0.5, z: -0.3, distance: 0, decay: 2, cast: false },
    pt3: { on: true, color: '#ffc778', intensity: 9, x: 0.2, y: 2.4, z: 0.2, distance: 0, decay: 2, cast: false },
    spot: { on: true, color: '#ffd9a0', intensity: 45, x: 0.6, y: 3.2, z: 1.4, tx: 0, tz: 0.1, angle: 30, penumbra: 0.95, distance: 0, decay: 2, cast: true },
  },
  // ليل دافئ: مصباح المكتب بطل المشهد، والحواف تغرق في الظلام، وقمر بارد خافت يفصل الأشكال
  'ليل المصباح': {
    env: { toneMapping: 'AgXToneMapping', exposure: 1.05, bg: '#14110e', fog: false, shadows: true, shadowType: '2' },
    amb: { on: false },
    hemi: { on: true, sky: '#2a3550', ground: '#1c140d', intensity: 0.22 },
    dir: { on: true, color: '#9fb2d6', intensity: 0.35, az: 140, el: 38, cast: false },
    spot: { on: true, color: '#ffc982', intensity: 70, x: 2.7, y: 1.7, z: 0.4, tx: 0.4, tz: 0.1, angle: 42, penumbra: 0.85, distance: 0, decay: 2, cast: true },
    pt: { on: true, color: '#ffb066', intensity: 6, x: 2.8, y: 1.0, z: 0.1, distance: 0, decay: 2, cast: false },
  },
  // نهار النافذة: ضوء شمس جانبي ناعم من اليسار مع لوح نافذة كبير يليّن الظلال، وسماء باردة تملأ الظل
  'نهار النافذة': {
    env: { toneMapping: 'AgXToneMapping', exposure: 1.0, bg: '#e9e1d3', fog: false, shadows: true, shadowType: '2' },
    amb: { on: true, color: '#fff6ea', intensity: 0.12 },
    hemi: { on: true, sky: '#dbe7f5', ground: '#a08868', intensity: 0.65 },
    dir: { on: true, color: '#fff1dc', intensity: 2.2, az: -48, el: 46, cast: true, radius: 4 },
    rect: { on: true, color: '#f3f7ff', intensity: 5, width: 5, height: 3, x: -4.6, y: 3.2, z: 1.6, aim: true },
  },
};

const USER_PRESET_SLOTS = ['نمط ٣', 'نمط ٤'] as const;

// أيقونات تبويبات الأداة (بدل الكتابة)
const TAB_ICONS: Record<string, string> = {
  env: '<path d="M3 21h18"/><path d="M5 21V8l7-5 7 5v13"/><path d="M9 21v-6h6v6"/>',
  amb: '<circle cx="12" cy="12" r="8" stroke-dasharray="2.5 2.5"/><circle cx="12" cy="12" r="2.5"/>',
  hemi: '<path d="M4 12a8 8 0 0 1 16 0"/><path d="M2 12h20"/><path d="M6 16h12" opacity=".6"/><path d="M9 19h6" opacity=".4"/>',
  dir: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  pt: '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/>',
  spot: '<path d="M8 3h8l-2 6h-4z"/><path d="M10 9l-5 12h14L14 9"/>',
  rect: '<rect x="4" y="5" width="16" height="10" rx="1.5"/><path d="M8 19l-2 2M16 19l2 2M12 19v2"/>',
};
const tabIcon = (id: string) =>
  `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${TAB_ICONS[id] || ''}</svg>`;

type FieldDef =
  | [string, 'rng', string, number, number, number]
  | [string, 'col', string]
  | [string, 'chk', string]
  | [string, 'sel', string, readonly (readonly [string, string])[]];

type StudioTabId = 'env' | 'amb' | 'hemi' | 'dir' | 'pt' | 'spot' | 'rect';

function buildSchema(
  P: number
): { id: StudioTabId; name: string; en?: string; tip?: string; f: FieldDef[] }[] {
  const ON: FieldDef = ['on', 'chk', 'تشغيل'];
  const HELP: FieldDef = ['helper', 'chk', 'إظهار المساعد'];
  return [
    {
      id: 'env',
      name: 'البيئة',
      f: [
        ['toneMapping', 'sel', 'تحويل الألوان', TM_KEYS],
        ['exposure', 'rng', 'التعريض', 0, 3, 0.01],
        ['bg', 'col', 'لون الخلفية'],
        ['shadows', 'chk', 'تفعيل الظلال'],
        ['shadowType', 'sel', 'نوع الظل', [['0', 'حاد'], ['1', 'PCF'], ['2', 'PCF ناعم'], ['3', 'VSM']]],
        ['fog', 'chk', 'ضباب'],
        ['fogColor', 'col', 'لون الضباب'],
        ['fogDensity', 'rng', 'كثافة الضباب', 0, 0.1, 0.001],
        ['darkness', 'rng', 'قوة العتمة', 0, 1, 0.01],
        ['shadowStrength', 'rng', 'قوة الظل', 0, 1, 0.01],
        ['shadowLength', 'rng', 'طول الظل', 0.4, 4, 0.05],
        ['shadowDetail', 'sel', 'دقة تفاصيل الظل', [['1024', 'منخفضة'], ['2048', 'متوسطة'], ['4096', 'عالية'], ['8192', 'فائقة']]],
      ],
    },
    {
      id: 'amb',
      name: 'محيطي',
      en: 'AmbientLight',
      tip: 'يضيء كل شيء بالتساوي من كل الاتجاهات، بلا ظلال ولا تجسيم.',
      f: [ON, ['color', 'col', 'اللون'], ['intensity', 'rng', 'الشدة', 0, 5, 0.01]],
    },
    {
      id: 'hemi',
      name: 'سماء/أرض',
      en: 'HemisphereLight',
      tip: 'لون من السماء ولون من الأرض يمتزجان حسب اتجاه السطح.',
      f: [ON, HELP, ['sky', 'col', 'لون السماء'], ['ground', 'col', 'لون الأرض'], ['intensity', 'rng', 'الشدة', 0, 5, 0.01]],
    },
    {
      id: 'dir',
      name: 'شمس',
      en: 'DirectionalLight',
      tip: 'أشعة متوازية من مصدر بعيد كالشمس. الظل يُحسب داخل صندوق «امتداد الظل».',
      f: [
        ON,
        HELP,
        ['color', 'col', 'اللون'],
        ['intensity', 'rng', 'الشدة', 0, 10, 0.01],
        ['az', 'rng', 'الاتجاه°', -180, 180, 1],
        ['el', 'rng', 'الارتفاع°', 0, 90, 1],
        ['dist', 'rng', 'المسافة', 1, P * 3, 0.1],
        ['cast', 'chk', 'يلقي ظلاً'],
        ['mapSize', 'sel', 'دقة الظل', [['512', '512'], ['1024', '1024'], ['2048', '2048'], ['4096', '4096']]],
        ['extent', 'rng', 'امتداد الظل', 1, P * 3, 0.5],
        ['bias', 'rng', 'انحياز bias', -0.005, 0.005, 0.0001],
        ['normalBias', 'rng', 'normalBias', 0, 0.1, 0.001],
        ['radius', 'rng', 'نعومة الحافة', 0, 10, 0.1],
      ],
    },
    {
      id: 'pt',
      name: 'نقطي',
      en: 'PointLight ×4',
      tip: 'يمكنك تشغيل حتى 4 مصابيح نقطية مستقلة وتحديد موضع ولون وشدة كل مصباح.',
      f: [
        ON,
        HELP,
        ['color', 'col', 'اللون'],
        ['intensity', 'rng', 'الشدة', 0, 200, 0.5],
        ['x', 'rng', 'X', -P, P, 0.1],
        ['y', 'rng', 'Y', 0, P, 0.1],
        ['z', 'rng', 'Z', -P, P, 0.1],
        ['distance', 'rng', 'المسافة', 0, P * 3, 0.1],
        ['decay', 'rng', 'التلاشي', 0, 3, 0.01],
        ['cast', 'chk', 'يلقي ظلاً'],
      ],
    },
    {
      id: 'spot',
      name: 'كشّاف',
      en: 'SpotLight',
      tip: 'مخروط ضوء موجّه نحو هدف. الحافة الناعمة penumbra تليّن طرف الدائرة.',
      f: [
        ON,
        HELP,
        ['color', 'col', 'اللون'],
        ['intensity', 'rng', 'الشدة', 0, 500, 1],
        ['x', 'rng', 'X', -P, P, 0.1],
        ['y', 'rng', 'Y', 0, P, 0.1],
        ['z', 'rng', 'Z', -P, P, 0.1],
        ['tx', 'rng', 'هدف X', -P, P, 0.1],
        ['tz', 'rng', 'هدف Z', -P, P, 0.1],
        ['angle', 'rng', 'زاوية المخروط°', 1, 90, 0.5],
        ['penumbra', 'rng', 'نعومة الحافة', 0, 1, 0.01],
        ['distance', 'rng', 'المسافة', 0, P * 3, 0.1],
        ['decay', 'rng', 'التلاشي', 0, 3, 0.01],
        ['cast', 'chk', 'يلقي ظلاً'],
      ],
    },
    {
      id: 'rect',
      name: 'مساحي',
      en: 'RectAreaLight',
      tip: 'لوح مضيء كالنافذة أو الشاشة. يعمل مع MeshStandard/Physical فقط.',
      f: [
        ON,
        HELP,
        ['color', 'col', 'اللون'],
        ['intensity', 'rng', 'الشدة', 0, 30, 0.1],
        ['width', 'rng', 'العرض', 0.1, P, 0.1],
        ['height', 'rng', 'الارتفاع', 0.1, P, 0.1],
        ['x', 'rng', 'X', -P, P, 0.1],
        ['y', 'rng', 'Y', 0, P, 0.1],
        ['z', 'rng', 'Z', -P, P, 0.1],
        ['aim', 'chk', 'موجّه نحو المركز'],
        ['rotY', 'rng', 'الدوران°', -180, 180, 1],
        ['tilt', 'rng', 'الميل°', -90, 90, 1],
      ],
    },
  ];
}

const LIGHT_STUDIO_CSS = `
.ls{--p:#1f1a16;--i:#f5efe6;--m:#b7a896;--l:#3c332b;--a:#c9a356;
 background:var(--p);color:var(--i);font:12.5px/1.35 'IBM Plex Sans Arabic',system-ui,sans-serif;direction:rtl;display:flex;flex-direction:column;overflow:hidden;position:relative;border:1px solid #493e34}
.ls *{box-sizing:border-box;min-width:0}
.ls.float{position:fixed;top:64px;left:16px;width:336px;max-height:calc(100dvh - 180px);border-radius:16px;box-shadow:0 16px 44px rgba(0,0,0,0.48);z-index:35}
.ls.min .ls-tabs,.ls.min .ls-body,.ls.min .ls-foot,.ls.min .ls-pre{display:none}
.ls-head{display:flex;align-items:center;gap:8px;padding:10px 12px 6px;border-bottom:1px solid rgba(255,255,255,0.08)}
.ls-head b{font-size:13.5px;flex:1;color:#f5e6ce}
.ls-pre{display:flex;flex-wrap:wrap;gap:4px;padding:8px 12px}
.ls button,.ls select{font:inherit;color:inherit;background:#2b241e;border:1px solid var(--l);border-radius:8px;padding:4px 8px;cursor:pointer;min-height:27px}
.ls button:hover{border-color:var(--a)}
.ls button:disabled{opacity:0.45;cursor:not-allowed}
.ls :focus-visible{outline:2px solid var(--a);outline-offset:1px}
.ls-pre button{border-radius:10px;font-size:11.5px}
.ls-user{display:inline-flex;gap:2px}
.ls-user button[data-user-pre].empty{opacity:0.45}
.ls-user button[data-user-save]{font-size:10.5px;padding:4px 6px}
.ls-tabs{display:grid;grid-template-columns:repeat(7,1fr);gap:3px;padding:0 12px 8px;border-bottom:1px solid var(--l)}
.ls-tabs button{padding:5px 2px;display:flex;align-items:center;justify-content:center;gap:4px;font-size:11.5px}
.ls-tabs button[aria-selected=true]{background:var(--a);color:#1a140b;border-color:var(--a);font-weight:700}
.ls-dot{width:6px;height:6px;border-radius:50%;background:var(--l);shrink:0}.ls-dot.on{background:#e7be6c}
.ls-tabs button[aria-selected=true] .ls-dot.on{background:#1a140b}
.ls-pt-bar{display:flex;align-items:center;gap:4px;margin:0 0 8px;padding-bottom:8px;border-bottom:1px solid rgba(255,255,255,0.08)}
.ls-pt-slots{display:grid;grid-template-columns:repeat(4,1fr);gap:4px;flex:1}
.ls-pt-slots button{padding:4px 2px;font-size:11px;display:flex;align-items:center;justify-content:center;gap:4px}
.ls-pt-slots button[aria-pressed=true]{background:var(--a);color:#1a140b;border-color:var(--a);font-weight:700}
.ls-pt-slots button[aria-pressed=true] .ls-dot.on{background:#1a140b}
.ls-pt-add{padding:4px 8px;font-size:11px;white-space:nowrap;border-color:var(--a);color:#f5e6ce}
.ls-pt-cnt{font:10px ui-monospace,monospace;opacity:0.8}
.ls-body{flex:1;overflow:auto;padding:8px 12px}
.ls-sec[hidden]{display:none}
.ls-tip{color:var(--m);font-size:11.5px;margin:0 0 6px}.ls-en{color:var(--m);font:10.5px ui-monospace,monospace;direction:ltr;display:inline-block}
.ls-r{display:grid;grid-template-columns:92px 1fr 60px;align-items:center;gap:7px;min-height:29px}
.ls-r>span{color:var(--m);font-size:11.5px}
.ls-r input[type=range]{width:100%;accent-color:var(--a);direction:ltr}
.ls-r input[type=number]{width:100%;font:11.5px ui-monospace,monospace;color:inherit;background:#16120f;border:1px solid var(--l);border-radius:6px;padding:3px 4px;direction:ltr}
.ls-r input[type=color]{width:100%;height:24px;border:1px solid var(--l);border-radius:6px;background:none;padding:1px;cursor:pointer}
.ls-r code{font:10.5px ui-monospace,monospace;color:var(--m);direction:ltr}
.ls-r select{width:100%;grid-column:2/4;background:#16120f}
.ls-sw{grid-column:2/4;justify-self:start;appearance:none;width:36px;height:20px;border-radius:20px;background:var(--l);position:relative;cursor:pointer;margin:0}
.ls-sw::after{content:'';position:absolute;top:2px;right:2px;width:16px;height:16px;border-radius:50%;background:#fff;transition:.15s}
.ls-sw:checked{background:var(--a)}.ls-sw:checked::after{right:18px}
.ls-foot{display:flex;flex-wrap:wrap;gap:4px;padding:8px 12px;border-top:1px solid var(--l)}
.ls-foot .pri{background:var(--a);border-color:var(--a);color:#1a140b;font-weight:700}
.ls-dlg{position:absolute;inset:0;background:var(--p);display:flex;flex-direction:column;gap:8px;padding:12px;z-index:2}
.ls-dlg[hidden]{display:none}
.ls-dlg textarea{flex:1;width:100%;font:11px/1.5 ui-monospace,monospace;direction:ltr;text-align:left;color:inherit;background:#120f0d;border:1px solid var(--l);border-radius:8px;padding:8px;resize:none}
.ls-dlg div{display:flex;gap:6px;flex-wrap:wrap}.ls-msg{color:var(--a);font-size:11.5px;align-self:center}
`;

function cloneObj<T>(o: T): T {
  return JSON.parse(JSON.stringify(o));
}

function mergeStudio(base: LightStudioSettings, over: PartialStudioSettings): LightStudioSettings {
  (Object.keys(over) as (keyof LightStudioSettings)[]).forEach((t) => {
    if (base[t] && over[t] && typeof over[t] === 'object') {
      Object.assign(base[t], over[t]);
    }
  });
  return base;
}

const rad = THREE.MathUtils.degToRad;
const r4 = (v: number) => +Number(v).toFixed(4);

function sunPosition(d: LightStudioSettings['dir'], c = new THREE.Vector3()): THREE.Vector3 {
  const a = rad(d.az);
  const e = rad(d.el);
  return new THREE.Vector3(
    c.x + d.dist * Math.cos(e) * Math.sin(a),
    c.y + d.dist * Math.sin(e),
    c.z + d.dist * Math.cos(e) * Math.cos(a)
  );
}

export interface LightStudioHandle {
  group: THREE.Group;
  panel: HTMLDivElement;
  apply: () => void;
  toCode: () => string;
  dispose: () => void;
}

export function createLightStudio(opts: {
  scene: THREE.Scene;
  renderer: THREE.WebGLRenderer;
  range?: number;
  center?: THREE.Vector3;
  storageKey?: string | null;
  onChange?: () => void;
  onClose?: () => void;
}): LightStudioHandle {
  const { scene, renderer } = opts;
  const P = opts.range ?? 10;
  const center = opts.center ?? new THREE.Vector3(0, 0.1, 0);
  const KEY = opts.storageKey === undefined ? 'lama-light-studio-sahifa-v1' : opts.storageKey;
  const TABS = buildSchema(P);

  let S = cloneObj(LIGHT_STUDIO_DEFAULTS);
  if (KEY) {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) || 'null') as PartialStudioSettings | null;
      mergeStudio(S, saved ?? LIGHT_STUDIO_SAVED);
    } catch {
      // ignore
    }
  }
  let activePointSlot: PointLightSlotKey = 'pt';
  let hist = [JSON.stringify(S)];
  let hi = 0;

  RectAreaLightUniformsLib.init();
  const L = {
    amb: new THREE.AmbientLight(),
    hemi: new THREE.HemisphereLight(),
    dir: new THREE.DirectionalLight(),
    pt: new THREE.PointLight(),
    pt2: new THREE.PointLight(),
    pt3: new THREE.PointLight(),
    pt4: new THREE.PointLight(),
    spot: new THREE.SpotLight(),
    rect: new THREE.RectAreaLight(),
  };

  const group = new THREE.Group();
  group.name = 'LightStudio';
  (Object.keys(L) as (keyof typeof L)[]).forEach((k) => {
    L[k].name = `LightStudio:${k}`;
    group.add(L[k]);
  });
  group.add(L.dir.target, L.spot.target);
  L.hemi.position.set(center.x, center.y + 6, center.z);
  for (const pk of POINT_SLOTS) {
    L[pk.key].shadow.mapSize.set(1024, 1024);
    L[pk.key].shadow.bias = -0.0005;
  }
  L.spot.shadow.mapSize.set(1024, 1024);
  L.spot.shadow.bias = -0.0005;
  scene.add(group);

  const H = {
    hemi: new THREE.HemisphereLightHelper(L.hemi, 0.8),
    dir: new THREE.DirectionalLightHelper(L.dir, 1.0),
    pt: new THREE.PointLightHelper(L.pt, 0.3),
    pt2: new THREE.PointLightHelper(L.pt2, 0.3),
    pt3: new THREE.PointLightHelper(L.pt3, 0.3),
    pt4: new THREE.PointLightHelper(L.pt4, 0.3),
    spot: new THREE.SpotLightHelper(L.spot),
    rect: new RectAreaLightHelper(L.rect),
  };
  group.add(H.hemi, H.dir, H.pt, H.pt2, H.pt3, H.pt4, H.spot);
  L.rect.add(H.rect);

  let lastTM: THREE.ToneMapping | null = null;
  let fog: THREE.FogExp2 | null = null;

  const markDirty = () => {
    scene.traverse((o) => {
      if (o instanceof THREE.Mesh && o.material) {
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        mats.forEach((m) => {
          m.needsUpdate = true;
        });
      }
    });
  };
  const resetShadow = (l: THREE.Light) => {
    const withShadow = l as THREE.Light & { shadow?: THREE.LightShadow | null };
    if (withShadow.shadow?.map) {
      withShadow.shadow.map.dispose();
      withShadow.shadow.map = null;
    }
  };

  const existingStyle = document.getElementById('ls-css');
  if (existingStyle) {
    existingStyle.textContent = LIGHT_STUDIO_CSS;
  } else {
    const st = document.createElement('style');
    st.id = 'ls-css';
    st.textContent = LIGHT_STUDIO_CSS;
    document.head.appendChild(st);
  }

  const root = document.createElement('div');
  root.className = 'ls float';

  const renderField = (t: string, f: FieldDef): string => {
    const [k, type, lab] = f;
    const id = `ls-${t}-${k}`;
    const data = `data-t="${t}" data-k="${k}"`;
    if (type === 'rng') {
      const [, , , a, b, c] = f;
      return `<label class="ls-r" for="${id}"><span>${lab}</span><input type="range" id="${id}" ${data} min="${a}" max="${b}" step="${c}"><input type="number" ${data} min="${a}" max="${b}" step="${c}" aria-label="${lab}"></label>`;
    }
    if (type === 'col') {
      return `<label class="ls-r" for="${id}"><span>${lab}</span><input type="color" id="${id}" ${data}><code data-hex="${t}.${k}"></code></label>`;
    }
    if (type === 'chk') {
      return `<label class="ls-r" for="${id}"><span>${lab}</span><input type="checkbox" class="ls-sw" id="${id}" ${data}></label>`;
    }
    const [, , , options] = f;
    return `<label class="ls-r" for="${id}"><span>${lab}</span><select id="${id}" ${data}>${options
      .map(([v, n]) => `<option value="${v}">${n}</option>`)
      .join('')}</select></label>`;
  };

  const renderPointSlotsBar = (): string => `
    <div class="ls-pt-bar">
      <div class="ls-pt-slots" role="group" aria-label="المصابيح النقطية الأربعة">
        ${POINT_SLOTS.map(
          (slot) =>
            `<button type="button" data-pt-slot="${slot.key}" aria-pressed="${slot.key === activePointSlot}" title="${slot.label}"><i class="ls-dot" data-pt-dot="${slot.key}"></i>${slot.numeral}</button>`
        ).join('')}
      </div>
      <button type="button" class="ls-pt-add" data-a="add-pt" title="إضافة وتشغيل مصباح نقطي جديد (حتى 4 مصابيح)">+ نقطي</button>
    </div>`;

  root.innerHTML = `
    <div class="ls-head">
      <b>أداة إدارة الإضاءة</b>
      <button type="button" data-a="min" aria-label="تصغير">–</button>
      <button type="button" data-a="exit" aria-label="إغلاق">×</button>
    </div>
    <div class="ls-pre">${Object.keys(LIGHT_STUDIO_PRESETS)
      .map((n) => `<button type="button" data-pre="${n}">${n}</button>`)
      .join('')}${USER_PRESET_SLOTS.map(
      (n, i) =>
        `<span class="ls-user"><button type="button" data-user-pre="${i}" title="تطبيق ${n}">${n}</button><button type="button" data-user-save="${i}" title="حفظ الإعدادات الحالية في ${n}">حفظ</button></span>`
    ).join('')}</div>
    <div class="ls-tabs" role="tablist">${TABS.map(
      (t, i) =>
        `<button type="button" role="tab" data-tab="${t.id}" aria-selected="${i === 0}" title="${t.name}" aria-label="${t.name}">${
          t.id === 'env' ? '' : `<i class="ls-dot" data-dot="${t.id}"></i>`
        }${tabIcon(t.id)}${t.id === 'pt' ? '<span class="ls-pt-cnt" data-pt-count></span>' : ''}</button>`
    ).join('')}</div>
    <div class="ls-body">${TABS.map(
      (t, i) =>
        `<section class="ls-sec" data-sec="${t.id}" ${i ? 'hidden' : ''}>${
          t.id === 'pt' ? renderPointSlotsBar() : ''
        }${
          t.tip ? `<p class="ls-tip">${t.tip} <span class="ls-en">${t.en || ''}</span></p>` : ''
        }${t.f.map((f) => renderField(t.id, f)).join('')}</section>`
    ).join('')}</div>
    <div class="ls-foot">
      <button type="button" data-a="undo">↶ تراجع</button>
      <button type="button" data-a="redo">↷ إعادة</button>
      <button type="button" data-a="reset">افتراضي</button>
      <button type="button" data-a="json">JSON</button>
      <button type="button" data-a="code" class="pri">الكود</button>
    </div>
    <div class="ls-dlg" hidden>
      <b class="ls-dt"></b>
      <textarea spellcheck="false"></textarea>
      <div>
        <button type="button" data-a="copy" class="pri">نسخ</button>
        <button type="button" data-a="load" hidden>تطبيق الإعدادات</button>
        <button type="button" data-a="close">إغلاق</button>
        <span class="ls-msg"></span>
      </div>
    </div>`;

  document.body.appendChild(root);

  const $ = <T extends HTMLElement = HTMLElement>(s: string) => root.querySelector<T>(s)!;
  const $$ = <T extends HTMLElement = HTMLElement>(s: string) => root.querySelectorAll<T>(s);
  const dlg = $<HTMLDivElement>('.ls-dlg');
  const ta = dlg.querySelector<HTMLTextAreaElement>('textarea')!;
  const msg = $<HTMLSpanElement>('.ls-msg');

  // نمط ٣ ونمط ٤: إعدادات تحفظها المستخدمة بزر «حفظ»
  const USER_KEY = KEY ? `${KEY}-user-presets` : '';
  let userPresets: (LightStudioSettings | null)[] = [null, null];
  if (USER_KEY) {
    try {
      const raw = JSON.parse(localStorage.getItem(USER_KEY) || 'null');
      if (Array.isArray(raw)) userPresets = [raw[0] ?? null, raw[1] ?? null];
    } catch {
      // ignore
    }
  }
  const saveUserPresets = () => {
    if (!USER_KEY) return;
    try {
      localStorage.setItem(USER_KEY, JSON.stringify(userPresets));
    } catch {
      // ignore
    }
  };
  const markUserPresets = () => {
    $$('[data-user-pre]').forEach((el) => {
      el.classList.toggle('empty', !userPresets[Number(el.dataset.userPre)]);
    });
  };
  markUserPresets();

  const getActiveTargetKey = (tabKey: string): keyof LightStudioSettings => {
    if (tabKey === 'pt') return activePointSlot;
    return tabKey as keyof LightStudioSettings;
  };

  const updateDots = () => {
    const activePtCount = POINT_SLOTS.filter((slot) => S[slot.key].on).length;
    root.querySelectorAll<HTMLElement>('[data-dot]').forEach((el) => {
      const k = el.dataset.dot as StudioTabId;
      if (k === 'pt') {
        el.classList.toggle('on', activePtCount > 0);
      } else {
        const entry = S[k] as { on?: boolean };
        el.classList.toggle('on', Boolean(entry?.on));
      }
    });
    const ptCountEl = root.querySelector<HTMLElement>('[data-pt-count]');
    if (ptCountEl) {
      ptCountEl.textContent = activePtCount > 0 ? `${activePtCount}/4` : '';
    }
    root.querySelectorAll<HTMLElement>('[data-pt-dot]').forEach((el) => {
      const pk = el.dataset.ptDot as PointLightSlotKey;
      el.classList.toggle('on', Boolean(S[pk]?.on));
    });
    root.querySelectorAll<HTMLButtonElement>('[data-pt-slot]').forEach((btn) => {
      btn.setAttribute('aria-pressed', String(btn.dataset.ptSlot === activePointSlot));
    });
    const addBtn = root.querySelector<HTMLButtonElement>('[data-a="add-pt"]');
    if (addBtn) {
      addBtn.disabled = activePtCount >= POINT_SLOTS.length;
      addBtn.textContent = activePtCount >= POINT_SLOTS.length ? '4/4' : '+ نقطي';
    }
  };

  const apply = () => {
    const s = S;
    const e = s.env;
    const tmVal = (THREE as unknown as Record<string, THREE.ToneMapping>)[e.toneMapping];
    renderer.toneMapping = tmVal ?? THREE.AgXToneMapping;
    renderer.toneMappingExposure = e.exposure;
    if (scene.background instanceof THREE.Color) scene.background.set(e.bg);
    else scene.background = new THREE.Color(e.bg);

    if (e.fog) {
      if (!fog) fog = new THREE.FogExp2(e.fogColor, e.fogDensity);
      fog.color.set(e.fogColor);
      fog.density = e.fogDensity;
      scene.fog = fog;
    } else if (scene.fog === fog) {
      scene.fog = null;
    }

    const stName = SHADOW_TYPES[Number(e.shadowType)] || 'PCFSoftShadowMap';
    const st = (THREE as unknown as Record<string, THREE.ShadowMapType>)[stName];
    let needDirty = false;
    if (renderer.shadowMap.enabled !== e.shadows || renderer.shadowMap.type !== st) {
      renderer.shadowMap.enabled = e.shadows;
      renderer.shadowMap.type = st;
      [L.dir, L.pt, L.pt2, L.pt3, L.pt4, L.spot].forEach(resetShadow);
      needDirty = true;
    }
    if (lastTM !== renderer.toneMapping) {
      lastTM = renderer.toneMapping;
      needDirty = true;
    }
    if (needDirty) markDirty();

    // قوة العتمة: تخفّض الإضاءة المحيطة والسماوية وانعكاسات البيئة فتغرق المناطق غير المضاءة
    const fillK = 1 - 0.92 * THREE.MathUtils.clamp(e.darkness ?? 0, 0, 1);
    scene.environmentIntensity = fillK;

    L.amb.visible = s.amb.on;
    L.amb.color.set(s.amb.color);
    L.amb.intensity = s.amb.intensity * fillK;

    L.hemi.visible = s.hemi.on;
    L.hemi.color.set(s.hemi.sky);
    L.hemi.groundColor.set(s.hemi.ground);
    L.hemi.intensity = s.hemi.intensity * fillK;

    // طول الظل: نُخفض ارتفاع مصدر الضوء بنفس الاتجاه (طول الظل ∝ ظل تمام زاوية الارتفاع)
    const lenK = THREE.MathUtils.clamp(e.shadowLength ?? 1, 0.4, 4);
    const lowered = (elDeg: number) => THREE.MathUtils.radToDeg(Math.atan(Math.tan(rad(Math.max(1, elDeg))) / lenK));

    const d = s.dir;
    L.dir.visible = d.on;
    L.dir.color.set(d.color);
    L.dir.intensity = d.intensity;
    L.dir.position.copy(sunPosition({ ...d, el: lowered(d.el) }, center));
    L.dir.target.position.copy(center);
    L.dir.castShadow = d.cast;
    const cam = L.dir.shadow.camera;
    const ext = d.extent;
    cam.left = -ext;
    cam.right = ext;
    cam.top = ext;
    cam.bottom = -ext;
    cam.near = 0.5;
    cam.far = d.dist + ext * 2;
    cam.updateProjectionMatrix();
    L.dir.shadow.bias = d.bias;
    L.dir.shadow.normalBias = d.normalBias;
    L.dir.shadow.radius = d.radius;
    const ms = Number(e.shadowDetail || d.mapSize);
    if (L.dir.shadow.mapSize.x !== ms) {
      L.dir.shadow.mapSize.set(ms, ms);
      resetShadow(L.dir);
    }

    // Apply all 4 independent Point Lights (pt, pt2, pt3, pt4)
    for (const slot of POINT_SLOTS) {
      const p = s[slot.key];
      const pl = L[slot.key];
      pl.visible = p.on;
      pl.color.set(p.color);
      pl.intensity = p.intensity;
      pl.position.set(p.x, p.y, p.z);
      pl.distance = p.distance;
      pl.decay = p.decay;
      pl.castShadow = p.cast;
    }

    const k = s.spot;
    L.spot.visible = k.on;
    L.spot.color.set(k.color);
    L.spot.intensity = k.intensity;
    {
      // الكشّاف: نفس الاتجاه الأفقي من الهدف، والارتفاع ينخفض حسب طول الظل
      const hx = k.x - k.tx;
      const hz = k.z - k.tz;
      const horiz = Math.max(1e-3, Math.hypot(hx, hz));
      const height = k.y - center.y;
      const el0 = THREE.MathUtils.radToDeg(Math.atan2(height, horiz));
      const dist3 = Math.hypot(horiz, height);
      const el1 = rad(lowered(el0));
      const nh = Math.cos(el1) * dist3;
      L.spot.position.set(k.tx + (hx / horiz) * nh, center.y + Math.sin(el1) * dist3, k.tz + (hz / horiz) * nh);
    }
    L.spot.target.position.set(k.tx, center.y, k.tz);
    L.spot.angle = rad(k.angle);
    L.spot.penumbra = k.penumbra;
    L.spot.distance = k.distance;
    L.spot.decay = k.decay;
    L.spot.castShadow = k.cast;

    const r = s.rect;
    L.rect.visible = r.on;
    L.rect.color.set(r.color);
    L.rect.intensity = r.intensity;
    L.rect.width = r.width;
    L.rect.height = r.height;
    L.rect.position.set(r.x, r.y, r.z);
    if (r.aim) L.rect.lookAt(center);
    else L.rect.rotation.set(rad(r.tilt), rad(r.rotY), 0, 'YXZ');

    // قوة الظل ودقة تفاصيله على كل الأضواء التي تُسقط ظلًا
    const sStrength = THREE.MathUtils.clamp(e.shadowStrength ?? 1, 0, 1);
    const detail = Number(e.shadowDetail || 0);
    const maxTex = renderer.capabilities.maxTextureSize;
    for (const light of [L.dir, L.spot, L.pt, L.pt2, L.pt3, L.pt4] as (THREE.Light & { shadow: THREE.LightShadow })[]) {
      light.shadow.intensity = sStrength;
      if (detail > 0) {
        const size = Math.min(detail, maxTex);
        if (light.shadow.mapSize.x !== size) {
          light.shadow.mapSize.set(size, size);
          resetShadow(light);
        }
      }
    }

    group.updateMatrixWorld(true);
    (Object.keys(H) as (keyof typeof H)[]).forEach((tk) => {
      const cfg = s[tk] as { on: boolean; helper: boolean };
      H[tk].visible = Boolean(cfg.on && cfg.helper);
      const helperObj = H[tk] as { update?: () => void };
      if (H[tk].visible && helperObj.update) helperObj.update();
    });
    updateDots();
    opts.onChange?.();
  };

  const toCode = (): string => {
    const s = S;
    const c = (v: string) => `0x${v.slice(1)}`;
    const o: string[] = [];
    const v3 = (v: THREE.Vector3) => `${r4(v.x)}, ${r4(v.y)}, ${r4(v.z)}`;
    o.push('// ===== إعدادات الإضاءة — أداة إدارة الإضاءة =====');
    o.push(`renderer.toneMapping = THREE.${s.env.toneMapping};`);
    o.push(`renderer.toneMappingExposure = ${r4(s.env.exposure)};`);
    o.push(`renderer.shadowMap.enabled = ${s.env.shadows};`);
    o.push(`renderer.shadowMap.type = THREE.${SHADOW_TYPES[Number(s.env.shadowType)]};`);
    o.push(`scene.background = new THREE.Color(${c(s.env.bg)});`);
    if (s.env.fog) o.push(`scene.fog = new THREE.FogExp2(${c(s.env.fogColor)}, ${r4(s.env.fogDensity)});`);
    if (s.amb.on) o.push('', `const ambient = new THREE.AmbientLight(${c(s.amb.color)}, ${r4(s.amb.intensity)});`, 'scene.add(ambient);');
    if (s.hemi.on) o.push('', `const hemi = new THREE.HemisphereLight(${c(s.hemi.sky)}, ${c(s.hemi.ground)}, ${r4(s.hemi.intensity)});`, `hemi.position.set(${v3(L.hemi.position)});`, 'scene.add(hemi);');
    if (s.dir.on) {
      const d = s.dir;
      o.push('', `const sun = new THREE.DirectionalLight(${c(d.color)}, ${r4(d.intensity)});`, `sun.position.set(${v3(L.dir.position)});`, `sun.target.position.set(${v3(center)});`, 'scene.add(sun, sun.target);');
      if (d.cast) o.push('sun.castShadow = true;', `sun.shadow.mapSize.set(${d.mapSize}, ${d.mapSize});`, `sun.shadow.bias = ${r4(d.bias)};`, `sun.shadow.normalBias = ${r4(d.normalBias)};`, `sun.shadow.radius = ${r4(d.radius)};`);
    }
    POINT_SLOTS.forEach((slot, idx) => {
      const p = s[slot.key];
      if (!p.on) return;
      const varName = idx === 0 ? 'bulb' : `bulb${idx + 1}`;
      o.push(
        '',
        `const ${varName} = new THREE.PointLight(${c(p.color)}, ${r4(p.intensity)}, ${r4(p.distance)}, ${r4(p.decay)});`,
        `${varName}.position.set(${p.x}, ${p.y}, ${p.z});`,
        ...(p.cast ? [`${varName}.castShadow = true;`] : []),
        `scene.add(${varName});`
      );
    });
    if (s.spot.on) {
      const k = s.spot;
      o.push('', `const spot = new THREE.SpotLight(${c(k.color)}, ${r4(k.intensity)}, ${r4(k.distance)}, THREE.MathUtils.degToRad(${k.angle}), ${r4(k.penumbra)}, ${r4(k.decay)});`, `spot.position.set(${k.x}, ${k.y}, ${k.z});`, `spot.target.position.set(${k.tx}, ${r4(center.y)}, ${k.tz});`, 'scene.add(spot, spot.target);');
    }
    if (s.rect.on) {
      const r = s.rect;
      o.push('', `const panel = new THREE.RectAreaLight(${c(r.color)}, ${r4(r.intensity)}, ${r.width}, ${r.height});`, `panel.position.set(${r.x}, ${r.y}, ${r.z});`, 'scene.add(panel);');
    }
    return o.join('\n');
  };

  const sync = () => {
    $$<HTMLInputElement | HTMLSelectElement>('[data-t]').forEach((el) => {
      const targetKey = getActiveTargetKey(el.dataset.t || '');
      const k = el.dataset.k as string;
      const v = (S[targetKey] as unknown as Record<string, unknown>)[k];
      if (el instanceof HTMLInputElement && el.type === 'checkbox') el.checked = Boolean(v);
      else if (el instanceof HTMLInputElement && el.type === 'number') el.value = String(r4(Number(v)));
      else el.value = String(v);
    });
    $$<HTMLElement>('[data-hex]').forEach((el) => {
      const [rawTab, k] = (el.dataset.hex || '').split('.');
      const targetKey = getActiveTargetKey(rawTab);
      const val = (S[targetKey] as unknown as Record<string, string>)?.[k];
      el.textContent = val || '';
    });
    updateDots();
  };

  const save = () => {
    if (KEY) {
      try {
        localStorage.setItem(KEY, JSON.stringify(S));
      } catch {
        // ignore
      }
    }
  };

  const pushHist = () => {
    const j = JSON.stringify(S);
    if (j === hist[hi]) return;
    hist = hist.slice(0, hi + 1);
    hist.push(j);
    if (hist.length > 80) hist.shift();
    hi = hist.length - 1;
  };

  const setAll = (obj: PartialStudioSettings, record = true) => {
    S = mergeStudio(cloneObj(LIGHT_STUDIO_DEFAULTS), obj);
    apply();
    sync();
    save();
    if (record) pushHist();
  };

  root.addEventListener('input', (e) => {
    const el = e.target as HTMLInputElement | HTMLSelectElement;
    const rawTab = el.dataset.t;
    const k = el.dataset.k;
    if (!rawTab || !k) return;
    const targetKey = getActiveTargetKey(rawTab);
    const v: unknown =
      el instanceof HTMLInputElement && el.type === 'checkbox'
        ? el.checked
        : el instanceof HTMLInputElement && (el.type === 'range' || el.type === 'number')
          ? parseFloat(el.value)
          : el.value;
    if (typeof v === 'number' && Number.isNaN(v)) return;
    (S[targetKey] as unknown as Record<string, unknown>)[k] = v;
    apply();
    $$<HTMLInputElement | HTMLSelectElement>(`[data-t="${rawTab}"][data-k="${k}"]`).forEach((o) => {
      if (o === el) return;
      if (o instanceof HTMLInputElement && o.type === 'number') o.value = String(r4(Number(v)));
      else if (!(o instanceof HTMLInputElement && o.type === 'checkbox')) o.value = String(v);
    });
    const hx = root.querySelector<HTMLElement>(`[data-hex="${rawTab}.${k}"]`);
    if (hx) hx.textContent = String(v);
    save();
  });

  root.addEventListener('change', (e) => {
    const el = e.target as HTMLElement;
    if (el.dataset.t) pushHist();
  });

  const openDlg = (title: string, text: string, canLoad: boolean) => {
    $('.ls-dt').textContent = title;
    ta.value = text;
    ta.readOnly = !canLoad;
    $('[data-a="load"]').hidden = !canLoad;
    msg.textContent = '';
    dlg.hidden = false;
    ta.focus();
  };

  root.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest('button');
    if (!b) return;
    if (b.dataset.tab) {
      $$('[data-tab]').forEach((x) => x.setAttribute('aria-selected', String(x === b)));
      $$('[data-sec]').forEach((s) => {
        s.hidden = s.dataset.sec !== b.dataset.tab;
      });
      return;
    }
    if (b.dataset.ptSlot) {
      activePointSlot = b.dataset.ptSlot as PointLightSlotKey;
      sync();
      return;
    }
    if (b.dataset.userSave !== undefined) {
      const i = Number(b.dataset.userSave);
      userPresets[i] = cloneObj(S);
      saveUserPresets();
      markUserPresets();
      b.textContent = 'حُفظ';
      setTimeout(() => {
        b.textContent = 'حفظ';
      }, 1200);
      return;
    }
    if (b.dataset.userPre !== undefined) {
      const saved = userPresets[Number(b.dataset.userPre)];
      if (saved) setAll(cloneObj(saved));
      return;
    }
    if (b.dataset.pre) {
      const base = cloneObj(LIGHT_STUDIO_DEFAULTS);
      LIGHT_KEYS.forEach((lk) => {
        base[lk].on = false;
      });
      setAll(mergeStudio(base, cloneObj(LIGHT_STUDIO_PRESETS[b.dataset.pre] || {})));
      return;
    }
    const a = b.dataset.a;
    if (a === 'add-pt') {
      const nextInactive = POINT_SLOTS.find((slot) => !S[slot.key].on);
      if (nextInactive) {
        S[nextInactive.key].on = true;
        activePointSlot = nextInactive.key;
        apply();
        sync();
        save();
        pushHist();
      }
      return;
    }
    if (a === 'min') {
      root.classList.toggle('min');
      b.textContent = root.classList.contains('min') ? '+' : '–';
    } else if (a === 'exit') {
      opts.onClose?.();
    } else if (a === 'undo' && hi > 0) {
      hi--;
      setAll(JSON.parse(hist[hi]), false);
    } else if (a === 'redo' && hi < hist.length - 1) {
      hi++;
      setAll(JSON.parse(hist[hi]), false);
    } else if (a === 'reset') {
      setAll(cloneObj(LIGHT_STUDIO_DEFAULTS));
    } else if (a === 'code') {
      openDlg('كود الإضاءة — الصقه في مشهدك', toCode(), false);
    } else if (a === 'json') {
      openDlg('إعدادات JSON — انسخها أو الصق إعدادات سابقة ثم «تطبيق»', JSON.stringify(S, null, 1), true);
    } else if (a === 'close') {
      dlg.hidden = true;
    } else if (a === 'copy') {
      ta.select();
      (navigator.clipboard ? navigator.clipboard.writeText(ta.value) : Promise.reject())
        .then(() => {
          msg.textContent = 'تم النسخ';
        })
        .catch(() => {
          msg.textContent = 'النص محدد للنسخ';
        });
    } else if (a === 'load') {
      try {
        setAll(JSON.parse(ta.value));
        dlg.hidden = true;
      } catch {
        msg.textContent = 'النص ليس JSON صالحاً';
      }
    }
  });

  apply();
  sync();

  return {
    group,
    panel: root,
    apply,
    toCode,
    dispose() {
      root.remove();
      scene.remove(group);
      scene.environmentIntensity = 1;
      Object.values(H).forEach((h) => {
        if ('dispose' in h && typeof h.dispose === 'function') h.dispose();
      });
      Object.values(L).forEach((l) => l.dispose());
    },
  };
}

export interface MisbahaItem {
  id: number;
  title: string;
  count: number;
  goal: number;
  dur?: number;
  period?: 'daily' | 'weekly' | string; // يومي أو أسبوعي
  planRef?: string; // مرجع الخطة
}

export interface WirdItem {
  id: string;
  title?: string;
  text: string;
  group: string;
  target?: number;
  repeatCount?: number;
  createdAt?: string;
  inRosary?: boolean; // هل تم اختياره ليظهر في خيط المسبحة (المحور Y)
}

export interface ExcludedTimeSlot {
  id: string;
  label: string;
  from: string;
  to: string;
}

export interface UserQuestionnaire {
  name: string;
  primaryGoal: 'continuity' | 'khatma'; // خلق الاستمرارية – التختيم
  readingMaxMinutes: number; // اعلى مدة / اليوم
  readingAvgMinutes: number; // متوسط مدة / اليوم
  readingMinMinutes: number; // أقل مدة / اليوم
  khatmaMaxDays: number; // أطول مدة لختيم
  khatmaMinDays: number; // أقصر مدة تختيم
  awradMaxCount: number; // الاوراد | أكثر عدد
  awradAvgCount: number; // الاوراد | متوسط تكرار أورادك
  awradMinCount: number; // أقل تكرار أوراد
  excludedTimes: ExcludedTimeSlot[]; // حتى 3 أوقات مستثناة
}

export interface PageLog {
  dur: number;
  date: string;
  timestamp?: number;
}

export interface SessionRecord {
  id: string;
  type: 'quran' | 'misbaha' | 'wird' | 'dhikr';
  title: string;
  details?: string;
  page?: number;
  count?: number;
  startTime: number; // Epoch timestamp ms
  endTime: number;   // Epoch timestamp ms
  durationSeconds: number;
  date: string; // YYYY-MM-DD
  startPoint?: number; // نقطة البداية (رقم الصفحة أو العداد عند البدء)
  endPoint?: number;   // نقطة النهاية (رقم الصفحة أو العداد عند الانتهاء)
  planRefId?: string;  // مرجع الخطة أو المشروع المرتبط
  entrySource?: 'manual' | 'auto' | 'voice'; // مصدر الإدخال (جاهز للصوت مستقبلاً)
}

/** The standard notebook page (ISO A5, 148 × 210 mm): height ÷ width = √2. */
export const A5_PAGE_RATIO = Math.SQRT2;

export type TaskEntityType = 'surah_ayah' | 'khatma' | 'text';

export interface IndependentTask {
  id: string;
  title: string;
  category: 'khatma' | 'morning_evening' | 'fortification' | 'quran_verses' | 'general_dhikr';
  taskType: TaskEntityType;
  surahName?: string;
  ayahRange?: string;
  textContent?: string;
  dailyTarget: number; // التكرار اليومي أو الصفحات اليومية
  completedToday: number;
  preferredWindow?: 'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha' | 'any';
}

export type GoalCategory = 'khatma' | 'fortification' | 'daily_dhikr';

export interface FortificationExcerpt {
  id: string;
  surahNumber: number;
  surahName: string;
  ayahRange: string; // e.g. "102" or "117-122"
  ayahText: string;  // النص القرآني الكامل للمقتطف
  repeatCount?: number;
  completedToday?: number;
}

export interface ProjectTask {
  id: string;
  projectId: string;
  title: string;
  taskType: TaskEntityType;
  surahNumber?: number;
  surahName?: string;
  ayahRange?: string;
  textContent?: string;
  dailyTarget: number; // التكرار اليومي أو الصفحات اليومية
  dueDate?: string;
  totalProjectTarget: number; // يُستنتج تلقائياً: dailyTarget × مدة المشروع (أو 604 للختمة)
  completedCount: number;
  isDone: boolean;
}

export type PlanColorKey = 'lavender' | 'blue' | 'mint' | 'cream' | 'blush';

export type NotebookCoverType =
  | 'fawn'
  | 'cowhide'
  | 'dark_leather'
  | 'damask'
  | 'blush_hide'
  | 'linen'
  | 'zebra';
export type NotebookPaperStyle = 'ruled' | 'blank' | 'grid' | 'dotted' | 'parchment';
export type NotebookDeskBg = 'cream' | 'taupe' | 'stone';
export type NotebookPlateStyle = 'classic_lined' | 'dark_wide' | 'cream_tilted';

export interface NotebookPagePhoto {
  id: string;
  dataUrl: string;
  caption?: string;
  xPct?: number;
  yPct?: number;
  widthPx?: number;
}

export interface NotebookPageSticker {
  id: string;
  imageDataUrl: string;
  title?: string;
  xPct: number;
  yPct: number;
  widthPx: number;
  rotationDeg?: number;
}

export interface NotebookStickyNote {
  id: string;
  side: 'left' | 'right';
  text: string;
  /** 'plain' is a bare text box: no paper, just the writing. */
  color: 'yellow' | 'pink' | 'mint' | 'blue' | 'plain';
  x: number;
  y: number;
}

export interface NotebookSpread {
  id: string;
  dateStr?: string;
  title?: string;
  leftHtml: string;
  rightHtml: string;
  leftDrawing?: string;
  rightDrawing?: string;
  leftPhotos?: NotebookPagePhoto[];
  rightPhotos?: NotebookPagePhoto[];
  leftStickers?: NotebookPageSticker[];
  rightStickers?: NotebookPageSticker[];
  hashtags?: string[];
  stickies?: NotebookStickyNote[];
  bookmarked?: boolean;
}

export interface DailyTimelineEntry {
  id: string;
  deskBookId?: string;
  projectTaskId?: string;
  hourLabel: string;
  hourNum: number;
  startMinute?: number;
  title: string;
  note?: string;
  imageDataUrl?: string;
  durationHours?: number;
  colorHex?: string;
  /** Flags (admin-issued hashtags) attached to this post, e.g. "today:2026-11-29", "project_journey". */
  flags?: string[];
  /** Who can see this post. Defaults to the plan's posts permission (private by default). */
  visibility?: PrivacyLevel;
  /** Id of the published copy in the shared database, when the post is shared. */
  remotePostId?: string;
}

export type PlansRibbonShape = 'gutter' | 'leather' | 'classic' | 'pointed' | 'notched' | 'rounded' | 'custom';

/** A ribbon that marks a page, or starts a section, and hangs out of the book. */
export interface NotebookBookmark {
  id: string;
  /** The spread it marks (by id, so it stays put when pages are added). */
  spreadId: string;
  kind: 'page' | 'section';
  /** Section name (sections only). */
  label?: string;
  color: string;
  /** Last page of the section (page numbers from 1); unset = until the next section. */
  toPage?: number;
  /** Her own picture for this strap (a cut-out PNG/WebP); unset = the leather band. */
  imageUrl?: string;
  /** Size of the strap, % of the usual (60..160). */
  scalePct?: number;
  /** Where its head sits along the top of the book, % from the left; unset = placed in turn. */
  xPct?: number;
  /** Raise (−) or lower (+) the strap, px. */
  yNudgePx?: number;
  /** Her own colour for the strap, its shine and the depth of its shadow (0..100). */
  colorHex?: string;
  glossPct?: number;
  depthPct?: number;
  /** Where its body shows: on the cover only; the cover and the section's first page; or the cover
   *  and every page of the section (default). */
  show?: 'cover' | 'cover-first' | 'cover-all';
  /** Where its body shows — any mix: on the cover, at the section's first page, on all its pages.
   *  When unset, `show` above decides. */
  showSet?: { cover: boolean; first: boolean; all: boolean };
  /** The ribbon editor: the picture's own width / height (% of normal), its move (px), its turn and
   *  its tilt (degrees). */
  imgScaleX?: number;
  imgScaleY?: number;
  imgDx?: number;
  imgDy?: number;
  imgRot?: number;
  imgTilt?: number;
  /** The text written on the strap (falls back to the label), its size (px), font and look. */
  text?: string;
  textSize?: number;
  textFont?: 'default' | 'naskh' | 'script' | 'custom';
  /** A font she loaded (data URL) and its name. */
  fontUrl?: string;
  fontName?: string;
  /** Plain, raised out of the leather (emboss) or pressed into it (deboss). */
  textStyle?: 'flat' | 'emboss' | 'deboss';
  /** A picture laid over the strap. */
  overUrl?: string;
}

/** Something laid on the notebook's closed cover: a photo or a line of writing. */
export interface NotebookCoverItem {
  id: string;
  kind: 'photo' | 'text';
  url?: string;
  text?: string;
  /** Its centre, as a share (0..100) of the cover's width and height. */
  x: number;
  y: number;
  /** Its width, as a share of the cover's width. */
  w: number;
  rot: number;
}

export interface ProjectNotebookData {
  /** Photos and writing laid on the closed cover («الغلاف»). */
  coverItems?: NotebookCoverItem[];
  /** Ribbons that mark pages or start sections («إضافة شريط»). */
  bookmarks?: NotebookBookmark[];
  cover: NotebookCoverType;
  paperStyle: NotebookPaperStyle;
  deskBg?: NotebookDeskBg;
  coverTitle?: string;
  coverSubtitle?: string;
  spreads: NotebookSpread[];
  activeSpreadIndex?: number;
  timelineEntriesByDate?: Record<string, DailyTimelineEntry[]>;
  defaultStartHour?: number;
  // Live Atelier Customizer Properties (تصميم الكتاب)
  patternEnabled?: boolean;
  patternScalePct?: number; // 40..200
  frameWidthPx?: number; // 2..14
  coverTintHex?: string; // optional overlay tint hex
  sideGlowPct?: number; // 0..100
  shadowSoftnessPx?: number; // 6..44
  shadowSpreadPx?: number; // 0..20
  plateStyle?: NotebookPlateStyle;
  plateOffsetPct?: number; // 15..85
  plateCentered?: boolean;
  paperTintHex?: string; // optional custom pastel paper tint
  inkColorHex?: string;
  fontCss?: string;
  fontSizePx?: number;
  // Custom background images with scale & fit
  coverCustomImageUrl?: string;
  /** relief layer (normal map) of the ready cover now worn, and the length of that cover's data URL
   *  (the relief applies only while that same picture is the cover) */
  coverReliefId?: string;
  coverReliefKey?: number;
  coverImageScalePct?: number; // 25..220
  coverImageFit?: 'cover' | 'contain' | 'repeat';
  paperCustomImageUrl?: string;
  paperImageScalePct?: number; // 25..220
  paperImageFit?: 'cover' | 'contain' | 'repeat';
  paperImageOpacity?: number; // 0.1..1
  // Side Notebook Binding / Spine (التجليدة الجانبية للدفتر)
  spineHidden?: boolean;
  spineBgHex?: string;
  spineWidthPx?: number; // 10..44
  spineStitchStyle?: 'dashed' | 'solid' | 'none';
  spineStitchHex?: string;
  spineImageUrl?: string;
  spineImageScalePct?: number; // 25..220
  spineImageFit?: 'cover' | 'contain' | 'repeat';
  // Cover Bookplate Card (بطاقة الغلاف)
  plateHidden?: boolean;
  plateShape?: NotebookPlateShape;
  plateBgHex?: string;
  plateBorderHex?: string;
  plateTextHex?: string;
  /** the name on the cover card: its font (css) and size (% of the automatic size) */
  plateFontCss?: string;
  plateFontScalePct?: number;
  plateCustomImageUrl?: string;
  plateImageScalePct?: number; // 25..220
  plateImageFit?: 'cover' | 'contain' | 'repeat';
}

export type NotebookPlateShape =
  | 'classic'
  | 'rounded'
  | 'arch'
  | 'oval'
  | 'chamfer'
  | 'tilted'
  // ready cards cut from Lama's pictures
  | 'tpl-long-cream'
  | 'tpl-long-brown'
  | 'tpl-oval-pins'
  | 'tpl-hex'
  | 'tpl-star';

export interface ProjectPlan {
  id: string;
  name: string;
  description?: string;
  projectCategory?: GoalCategory; // الأهداف: ختمة | تحصين | ذكر يومي
  recurrence: 'daily' | 'weekly'; // مدة تكراره
  durationDays: number; // مدته بالأيام
  dailyHours?: number; // الساعات اليومية المخصصة للمشروع
  startPage?: number; // صفحة البداية (1-604) لمشاريع الختمة
  currentPage?: number; // الصفحة الحالية التي وصل إليها في الختمة
  targetPages?: number; // إجمالي صفحات الختمة (افتراضي 604)
  startDate?: string; // YYYY-MM-DD (يُحدد تلقائياً عند السحب والإفلات على التقويم)
  endDate?: string; // YYYY-MM-DD (يُحسب من تاريخ البداية + المدة)
  isComplete: boolean; // لا ينتهي إلا بانتهاء جميع المهام المرتبطة
  isActivated?: boolean; // false = في قائمة الخطط السفلية بانتظار السحب للتقويم
  colorTheme?: PlanColorKey; // عائلة اللون (خلفية فاتحة + خطة غامقة جداً من نفس اللون)
  visibility?: GoalVisibility; // من يطلع على هذا الهدف: أنا فقط | الأصدقاء | عام
  sharing?: PlanSharing; // صلاحيات المتابعة والاطلاع على التفاصيل والمنشورات (خاصة افتراضياً)
  tasks: ProjectTask[];
  quranExcerpts?: FortificationExcerpt[]; // مقتطفات من القرآن في أسفل قائمة المشروع (التحصين)
  notebook?: ProjectNotebookData; // دفتر / مذكرات / مسطور المشروع
}

export type PrivacyLevel = 'only_me' | 'friends' | 'public';

/** Per-plan sharing permissions. Every field defaults to 'only_me'. */
export interface PlanSharing {
  follow: PrivacyLevel; // من يقدر يتابع الخطة ويصله تنبيه بمنشوراتها
  details: PrivacyLevel; // من يطلع على تفاصيل الخطة ومهامها
  posts: PrivacyLevel; // من يرى المنشورات على الخطة
}
export type GoalVisibility = 'only_me' | 'friends' | 'public';

export type StickerCategory =
  | 'motivation'
  | 'love'
  | 'negative_energy'
  | 'reminders'
  | 'faith'
  | 'tranquility'
  | 'self_love';

export interface ProfileSettings {
  raqimId: string;
  plansPrivacy: PrivacyLevel;
  stickersViewPrivacy: PrivacyLevel;
  stickersPlacePrivacy: PrivacyLevel;
  nowStatus?: string;
  hasPassword?: boolean;
}

export interface CommunitySticker {
  id: string;
  title: string;
  category: StickerCategory;
  imageDataUrl: string;
  authorUid?: string;
  createdAt: number;
}

export interface TimeWindowSlot {
  id: string;
  label: string;
  from: string; // HH:MM
  to: string;   // HH:MM
}

export interface PrayerTimeWindow {
  name: string;
  label: string;
  startTime: string; // HH:MM
  endTime: string;   // HH:MM (startTime + 30 mins)
  startHour: number;
  endHour: number;
}

export interface TimeScheduleConfig {
  city: string;
  prayerWindows: PrayerTimeWindow[]; // 5 فترات صلاة × نصف ساعة
  busySlots: TimeWindowSlot[]; // 3 فترات مشغول
  availableSlots: TimeWindowSlot[]; // 3 فترات متاح
}

export interface KhatmaPlan {
  targetDays: number; // e.g. 1, 7, 14, 30 or custom
  startDate: string;
  pagesPerDay: number;
  estimatedMinutesPerDay: number;
  sessionsPerDay?: number; // e.g. 1, 2, 3, 4, 5
  excludeStartHour?: number; // e.g. 21 (9 PM)
  excludeEndHour?: number; // e.g. 8 (8 AM)
}

export interface DhikrPlan {
  title: string;
  dailyCountTarget: number; // e.g. 1000
  sessionMaxMinutes: number; // e.g. 10
  speedPerMinute: number; // e.g. 70
  sessionsCount: number;
  countPerSession: number;
}

export interface FamilyMember {
  id: string;
  uid?: string;
  name: string;
  code?: string;
  role?: string;
  avatarColor?: string;
  lastActive?: string;
}

export interface FamilyActionLog {
  id: string;
  memberId: string;
  memberName: string;
  action: string;
  details?: string;
  type: 'quran' | 'wird' | 'dhikr' | 'bookmark' | 'khatma';
  page?: number;
  timestamp: number;
  dateStr: string;
  timeStr: string;
  encouragements?: number;
}

export interface FamilyGroupWird {
  id: string;
  title: string;
  text: string;
  target: number;
  currentCount: number;
  completed?: boolean;
}

export interface FamilyGroup {
  id: string;
  name: string;
  type: 'public' | 'private'; // عام أو خاص
  description?: string;
  createdBy: string;
  createdAt: string;
  membersCount: number;
  awrad: FamilyGroupWird[];
}

export interface FavoriteVerseItem {
  id: string;
  surahName: string;
  ayahText: string;
  pageNumber: number;
  ayahNumber?: number;
  addedBy: string;
  addedAt: string;
  note?: string;
}

export interface CustomDuaItem {
  id: string;
  title: string;
  text: string;
  imageUrl?: string;
  addedBy: string;
  addedAt: string;
  category?: string;
  reciteCount?: number;
  isFavorite?: boolean;
}

export type DuaBackgroundMode = 'alternate' | 'embroidery' | 'watercolor' | 'color' | 'multi';

export interface AlphaTextureOverlayConfig {
  imageUrl: string;
  name?: string;
  scalePct?: number; // 25..220 (seamless tile size or cover/contain scale)
  intensity?: number; // 10..150 (PBR normal/relief & light-shadow interaction strength)
  fit?: 'cover' | 'contain' | 'repeat';
}

export type AlphaOverlayTargetId =
  | 'workspace'
  | 'calendar_paper'
  | 'cover'
  | 'paper'
  | 'timeline_paper'
  | 'timeline_frame'
  | 'calendar_frame'
  | 'spine'
  | 'cover_plate';

export type PbrCoverEngineMode = 'hybrid' | 'threejs' | 'babylonjs';

export interface DuaStylePreferences {
  backgroundMode?: DuaBackgroundMode;
  backgroundColor: string;
  selectedBackgrounds?: string[]; // e.g. ['frame:embroidery', 'frame:watercolor', 'color:#EFEBF7', 'image:...']
  canvasBackgroundColor?: string; // لون خلفية الإكسبلور بالكامل ('auto' or #hex)
  cardAlphaOverlay?: AlphaTextureOverlayConfig;
  canvasAlphaOverlay?: AlphaTextureOverlayConfig;
  fontColor?: string; // لون الخط ('auto' or #hex)
  fontFamily: string;
  fontSize: number;
  textDarkness?: number; // 0.15..0.95 (مقدار عتامة الخط إلى الخلفية)
}

export interface SavedAtelierPreset {
  id: string;
  name: string;
  createdAt: number;
  accentHex: string;
  /** What it keeps (the look only, never the writing):
   *  'full' a whole notebook's look (default) · 'notebook' its outside (cover, spine, name card)
   *  · 'page' the page look (paper, ink, layers) · 'stickers' the stickers of a spread. */
  kind?: 'full' | 'notebook' | 'page' | 'stickers';
  stickers?: { left: NotebookPageSticker[]; right: NotebookPageSticker[] };
  calPrefs: Omit<CalendarStylePreferences, 'savedAtelierPresets'>;
  notebookStyle: Partial<
    Omit<
      ProjectNotebookData,
      'spreads' | 'activeSpreadIndex' | 'timelineEntriesByDate' | 'coverTitle' | 'coverSubtitle'
    >
  >;
}

export interface CalendarStylePreferences {
  contentFontCss?: string;
  customContentFontFamily?: string;
  contentFontSizePx?: number;
  contentLineHeightPx?: number;
  contentTextOffsetPx?: number;
  contentFontTopPct?: number;
  contentFontBottomPct?: number;
  fontFamily: string;
  fontSize: number; // 9..20 (12 = 100%)
  textDarkness: number; // 0.15..0.95 (مقدار عتامة الخط إلى الخلفية)
  calendarBgHex?: string; // لون خلفية التقويم
  calendarAccentHex?: string; // لون التحديد (اليوم المحدد / الحالي)
  calendarTextHex?: string; // لون الدرج والخطوط
  // Custom uploaded images + sizing/fit
  calendarBgImageUrl?: string;
  calendarBgImageScalePct?: number; // 25..220
  calendarBgImageFit?: 'cover' | 'contain' | 'repeat';
  calendarBgImageOpacity?: number; // 0.1..1
  timelineFrameBgHex?: string;
  /** The calendar's board around its paper (shown only once she gives it a picture or a texture). */
  calendarFrameBgHex?: string;
  calendarFrameImageUrl?: string;
  calendarFrameImageScalePct?: number; // 25..220
  calendarFrameImageFit?: 'cover' | 'contain' | 'repeat';
  timelineFrameImageUrl?: string;
  timelineFrameImageScalePct?: number; // 25..220
  timelineFrameImageFit?: 'cover' | 'contain' | 'repeat';
  timelinePaperBgHex?: string;
  timelinePaperImageUrl?: string;
  timelinePaperImageScalePct?: number; // 25..220
  timelinePaperImageFit?: 'cover' | 'contain' | 'repeat';
  timelinePaperImageOpacity?: number; // 0.1..1
  workspaceBgHex?: string;
  workspaceBgImageUrl?: string;
  workspaceBgImageScalePct?: number;
  workspaceBgImageFit?: 'cover' | 'contain' | 'repeat';
  workspaceBgImageOpacity?: number;
  // Seamless Alpha Image PBR Texture Overlays per background surface
  alphaOverlays?: Partial<Record<AlphaOverlayTargetId, AlphaTextureOverlayConfig>>;
  // Custom uploaded font from device
  customFontName?: string;
  customFontDataUrl?: string;
  // Saved background gallery for Sahifa page editor
  savedCustomBgImages?: string[];
  // Layout & sizing (إعدادات مسطور)
  timelineWidthVw?: number; // 8..26
  timelineHeightVh?: number; // 40..92
  timelineOffsetX?: number; // -220..220 px
  timelineOffsetY?: number; // -160..160 px
  /** هوامش نسبية من الشاشة الكاملة (٪): الحجم = الشاشة − الهوامش */
  /** المسافة بين الطاولة والجدار (٪ من ارتفاع الشاشة) ليمرّ الظل */
  wallGapVh?: number;
  calendarFrame?: { t: number; r: number; b: number; l: number };
  timelineMargins?: { t: number; r: number; b: number; l: number };
  calendarWidthVw?: number; // 20..70 (خلفية التقويم مستقلة)
  /** مقاس صفحة الدفتر: الارتفاع ثابت، والعرض = الارتفاع ÷ هذه النسبة (√2 ≈ 1.414 = A5 القياسي، 1 = مربع، 1.5، 2) */
  notebookPageRatio?: number;
  calendarHeightVh?: number; // 30..85 (خلفية التقويم مستقلة)
  dayCellWidthPx?: number; // 28..130 px (عرض المربع الواحد)
  dayCellHeightPx?: number; // 28..130 px (طول المربع الواحد)
  dayCellGapPx?: number; // legacy unified gap
  dayCellGapXPx?: number; // 0..24 px البعد الأفقي بين كل يوم
  dayCellGapYPx?: number; // 0..24 px البعد العمودي بين كل يوم
  dayGroupMarginTopPx?: number; // -20..120 px هامش أعلى مجموعة الأيام
  dayGroupMarginBottomPx?: number; // 0..120 px هامش أسفل مجموعة الأيام
  dayGroupMarginRightPx?: number; // 0..160 px هامش يمين مجموعة الأيام
  dayGroupMarginLeftPx?: number; // 0..160 px هامش يسار مجموعة الأيام
  calendarNumberStyle?: 'radial' | 'daily' | 'standard';
  calendarNumberPadded?: boolean;
  // Hyper-Realistic Tactile PBR Material, Light & Shadow Engine Controls
  pbrGrainIntensity?: number; // 0..200 (default 100)
  pbrLightAngleDeg?: number; // 0..360 (default 45° top-left)
  pbrShadowDepth?: number; // 20..200 (default 100)
  pbrFuzzIntensity?: number; // 0..200 (default 100 — Three.js + Babylon.js Leather/Fuzz/Fur depth)
  pbrCoverEngine?: PbrCoverEngineMode; // 'hybrid' | 'threejs' | 'babylonjs'
  pbrTextureResolution?: 1500 | 2048;
  // Saved full notebook + calendar style presets (أنماط الدفتر والتقويم المحفوظة)
  savedAtelierPresets?: SavedAtelierPreset[];
  // Plans Ribbon / Bookmark Tab customization (تخصيص شكل شريط الخطط)
  plansRibbonShape?: PlansRibbonShape;
  plansRibbonColorHex?: string;
  plansRibbonCustomImageUrl?: string;
  plansRibbonScalePct?: number; // 60..160
  /** The plans strap: her own picture for the band, and a sideways nudge (px). */
  plansStrapBandImageUrl?: string;
  plansStrapOffsetPx?: number;
  plansStrapYPx?: number;
  plansStrapColorHex?: string;
  plansStrapGlossPct?: number;
  plansStrapDepthPct?: number;
  /** Clear vector layers (lines / dots / squares) laid over a surface's picture, by surface. */
  patternOverlays?: Partial<Record<string, 'lines' | 'dots' | 'grid'>>;
  /** Pictures she added to the backgrounds library («+»), next to the ready ones. */
  userCoverLibrary?: Array<{ id: string; url: string }>;
  plansRibbonShowLabel?: boolean;
  /** Decoration hung on the end of the strap. */
  plansRibbonCharm?: 'none' | 'tag' | 'tassel' | 'star' | 'heart' | 'crescent' | 'custom';
  plansRibbonCharmImageUrl?: string;
}

export type ReciterGroupPresetId = 'disciplined' | 'reverent' | 'favorites';

export interface AyahFlowItem {
  id: string;
  surahNumber: number;
  ayahNumber: number;
  surahName: string;
  text: string;
  repetitions: number; // 1..99
  /** A run of verses: ayahNumber … ayahEnd recited together as one repetition. */
  ayahEnd?: number;
  /** 'dua': a written supplication — no surah, no audio. Missing = a verse. */
  kind?: 'ayah' | 'dua' | 'note';
  /** Original extracted wording when imported from a picture. */
  importedText?: string;
  /** A dua's sources (each opens a search for it). */
  refs?: DuaReference[];
  /** A verse's text checked against the mushaf: true = matches, false = differs, missing = not checked yet. */
  verified?: boolean;
  /** The virtue (فضل) of a dhikr, shown small under its text. */
  virtue?: string;
  /** The day (YYYY-MM-DD) this card was last read to the end — مرقوم counts a file's completion from it. */
  doneOn?: string;
}

export interface DuaReference {
  /** e.g. «صحيح مسلم (٢١٨٦)» */
  label: string;
  /** what is searched for to show the source */
  query: string;
}

export interface AyahFlowNode {
  id: string;
  kind: 'root' | 'group';
  parentId: string | null;
  title: string;
  x: number;
  y: number;
  items: AyahFlowItem[];
}

/** What a task of «خطة اليوم» points at. notebook and pdf are ready for when محفوظ holds them. */
export type DayTaskSource =
  | { type: 'flow'; nodeId: string }
  | { type: 'surah'; surah: number }
  | { type: 'quran' }
  | { type: 'notebook'; ref: string }
  | { type: 'pdf'; ref: string };

/** A task on today's timeline (مرقوم). */
export interface DayTask {
  id: string;
  title: string;
  /** minutes from midnight */
  from: number;
  to: number;
  source?: DayTaskSource;
  /** quick tasks: «أنجزتها» */
  done?: boolean;
  /** what the app can't measure: her own rating 0 … 100, with notes */
  rating?: number;
  note?: string;
}

export interface AyahFlowPlaybackSettings {
  activeGroup: ReciterGroupPresetId;
  selectedReciterId: string;
  rotateReciterPerRep: boolean;
  rotateReciterPerAyah?: boolean;
  favoriteReciterIds: string[];
  /** The recitation volume, 0 … 1 (default 1). */
  volume?: number;
}

export interface AyahFlowState {
  nodes: AyahFlowNode[];
  playback: AyahFlowPlaybackSettings;
}

/** A private dated place and photo in the user's travel journal. */
export interface MapMemory {
  id: string;
  place: string;
  date: string;
  note: string;
  mapsUrl?: string;
  embedUrl?: string;
  photo?: string;
}

/** Aan_lama: a reading plan written beside the Mushaf («أدرج خطة») */
export interface MushafPlanTask {
  id: string;
  /** e.g. «أقرأ سورة البقرة» */
  title: string;
  fromPage: number;
  toPage: number;
  /** ticked by hand (it also counts as done once every page of it has been read) */
  done?: boolean;
}
export interface MushafPlan {
  id: string;
  name: string;
  tasks: MushafPlanTask[];
  createdAt: number;
}

export interface AppState {
  mapMemories?: MapMemory[];
  /** مسطور's type of view (its design comes next) */
  sahifaViewType?: '2d' | '3d';
  /** «خطة اليوم» in مرقوم, by day (YYYY-MM-DD) */
  dayPlans?: Record<string, DayTask[]>;
  mushafPlans?: MushafPlan[];
  activeMushafPlanId?: string;
  page: number;
  logs: Record<number, PageLog>;
  misbahas: MisbahaItem[];
  activeMisId: number;
  ribbon: WirdItem[];
  sessions: SessionRecord[];
  khatmaPlan?: KhatmaPlan;
  dhikrPlan?: DhikrPlan;
  independentTasks?: IndependentTask[];
  projects?: ProjectPlan[];
  timeConfig?: TimeScheduleConfig;
  userName?: string | null;
  userCode?: string | null;
  userPin?: string | null;
  profileSettings?: ProfileSettings;
  questionnaire?: UserQuestionnaire;
  savedBookmark?: number;
  soundEnabled?: boolean;
  favoriteSurahs?: number[];
  onboardingComplete?: boolean;
  familyMembers?: FamilyMember[];
  familyLogs?: FamilyActionLog[];
  familyGroups?: FamilyGroup[];
  favoriteVerses?: FavoriteVerseItem[];
  customDuas?: CustomDuaItem[];
  customLibraryDhikr?: Array<{
    id: string;
    shortTitle: string;
    text: string;
    defaultRepeat: number;
    imageUrl?: string;
  }>;
  customLibraryVerses?: Array<{
    id: string;
    groupNumber: number;
    groupLabel: string;
    text: string;
    surahRef: string;
    surahNumber?: number;
    ayahNumber?: number;
    surahName?: string;
    pageNumber?: number;
    imageUrl?: string;
  }>;
  ayahFlow?: AyahFlowState;
  libraryDhikrTargets?: Record<string, number>;
  libraryDhikrCounts?: Record<string, number>;
  libraryDhikrDate?: string;
  libraryFavoriteIds?: string[];
  dailyLoggedVersesDate?: string;
  dailyLoggedVerseIds?: string[];
  recentMisbahaIds?: number[];
  duaPreferences?: DuaStylePreferences;
  calendarPreferences?: CalendarStylePreferences;
  appFontScale?: number;
  appFontFamily?: string;
  theme?: 'light' | 'dark';
  /** Ids of public lists / notebook styles (published by the admin) already added to this account. */
  publicLibrarySeen?: string[];
  /** The three books on the far side of the sahifa desk (top of the pile first). */
  deskBooks?: DeskBook[];
  deskBookProjectIds?: Record<string, string>;
  /** The books put away small on the shelf (the pin-board free). */
  deskBooksShelved?: boolean;
  /** The felt pin-board under the desk books: pins, threads between them, and cards. */
  whiteboard?: WhiteboardData;
  /** The wall behind the calendar part of the desk: paper and pictures pinned straight onto it. */
  wallBoard?: WhiteboardData;
}

export type ActiveTab = 'inputs' | 'outputs';
export type InputsSubTab = 'quran' | 'kaleem' | 'misbaha' | 'duas';
export type OutputsSubTab = 'goals' | 'stats' | 'calendar' | 'community';
export type GanttMode = 'monthly' | 'weekly' | 'daily' | 'plan' | 'yearly' | 'plans_tool';

/** A free book on the far side of the sahifa desk. */
export type DeskBookShape = 'square' | 'portrait' | 'landscape';
export interface DeskBook {
  id: string;
  shape: DeskBookShape;
  title: string;
  color: string;
  /** Text of each page, in order. */
  pages: string[];
  /** The spread last opened (0 = pages 1–2). */
  spread?: number;
  /** The last spread in the plans section (0 = pages 26–27). */
  planningSpread?: number;
  /** Face of the current physical sheet: 0 = front/right, 1 = back/left. */
  pageHalf?: 0|1;
  planningPageHalf?: 0|1;
  /** Cover material: a ready cover picture, a ready texture over the colour, or her own picture. */
  coverPicture?: string;
  coverTexture?: string;
  coverImageUrl?: string;
  /** A clear vector layer over the cover. */
  coverPattern?: 'lines' | 'dots' | 'grid';
  /** Independent paper ground and vector ruling, unrelated to the leather cover. */
  paperPattern?: 'plain' | 'lines' | 'dots' | 'grid';
  paperColor?: string;
  paperInk?: string;
  paperSpacing?: number;
  /** Which way it opens; unset = by the rule (tall → up, wide/square → left). */
  openDir?: 'up' | 'left' | 'right';
  /** Set once the old materials were taken off and the book was bound in cloth. */
  clothV?: number;
}

/** The felt pin-board on the far side of the sahifa desk. Positions are shares (0..1) of the board;
 *  a pin on a card keeps its place as a share of the card. */
export interface WhiteboardData {
  pins: Array<{ id: string; x: number; y: number; color: string; cardId?: string }>;
  threads: Array<{ id: string; a: string; b: string; color: string }>;
  /** Cards; a card with a picture (`url`) lies under the paper cards and the pins. */
  cards: Array<{ id: string; x: number; y: number; w: number; h: number; text: string; color: string; url?: string }>;
  /** The board's felt: 0 cream white, 1 grey white, 2 dark grey (a tap on the empty board turns it). */
  tone?: number;
  /** Set once the old pale threads took the deep red. */
  threadV?: number;
}

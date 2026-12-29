export interface CustomDhikrGroup { name: string; items: { text: string; target: number }[] }

export interface MisbahaItem {
  id: number;
  title: string;
  count: number;
  goal: number;
  /** ما سُبّح به كله، تنمو به شجرة الذكر؛ لا يصفّره زر التصفير */
  tree?: number;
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
  /** قراءة أضيفت بيومها فقط، دون وقت أو مدة */
  timeUnknown?: boolean;
  entrySource?: 'manual' | 'auto' | 'voice'; // مصدر الإدخال (جاهز للصوت مستقبلاً)
}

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

export type CoverMaterialType =
  | 'fawn'
  | 'cowhide'
  | 'dark_leather'
  | 'damask'
  | 'blush_hide'
  | 'linen'
  | 'zebra';

export interface DailyTimelineEntry {
  id: string;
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

export interface CalendarStylePreferences {
  fontFamily: string;
  fontSize: number; // 9..20 (12 = 100%)
  textDarkness: number;
  // Custom uploaded font from device
  customFontName?: string;
  customFontDataUrl?: string; // 0..200 (default 100)
  pbrLightAngleDeg?: number;
  // Plans Ribbon / Bookmark Tab customization (تخصيص شكل شريط الخطط)
  plansRibbonShape?: PlansRibbonShape;
  plansRibbonCustomImageUrl?: string;
  plansRibbonShowLabel?: boolean;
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
  /** عنوان البطاقة المكتوبة إن وُجد */
  title?: string;
  /** عد التكرار بالنقر في يومه */
  tapped?: { day: string; n: number };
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
  /** لون غلاف الدفتر */
  color?: string;
  /** رفه في الخزانة */
  shelfId?: string;
  /** كود مشاركته، لصاحبه فقط */
  shareCode?: string;
  /** من حرّره، لدفتر نزل بكود */
  by?: string;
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
  /** جدول ختمة: تُعد منجزة إذا وصلت القراءة إلى هذه الصفحة */
  toPage?: number;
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
  /** قارئ مختلف لكل بطاقة، بكل تكرارها */
  rotateReciterPerCard?: boolean;
  favoriteReciterIds: string[];
  /** The recitation volume, 0 … 1 (default 1). */
  volume?: number;
  /** ترتيب البطاقات في التلاوة عشوائي */
  shuffle?: boolean;
}

export interface AyahFlowState {
  /** رقم دفعة البطاقات الجاهزة التي وصلت (data/tahsinCard) */
  cardsVersion?: number;
  /** رفوف الخزانة */
  shelves?: Array<{ id: string; name: string }>;
  nodes: AyahFlowNode[];
  playback: AyahFlowPlaybackSettings;
}

/** A private dated place and photo in the user's travel journal. */
export interface MapMemory {
  id: string;
  place: string;
  date: string;
  note: string;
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
  /** «خطة اليوم» in مرقوم, by day (YYYY-MM-DD) */
  dayPlans?: Record<string, DayTask[]>;
  /** موعد تمرين كليم */
  kaleemSchedule?: import('./utils/practiceSchedule').PracticeSchedule;
  /** هدف «عدد الصفحات كل يوم» في مرقوم */
  dailyPagesGoal?: number;
  mushafPlans?: MushafPlan[];
  activeMushafPlanId?: string;
  page: number;
  logs: Record<number, PageLog>;
  /** يوم آخر تصفير لعدادات المسبحة (YYYY-MM-DD) */
  misbahaDay?: string;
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
  /** ما أُضيف إلى قائمة أذكار المسبحة: مجموعات جديدة، وأذكار داخل المجموعات */
  customDhikrGroups?: CustomDhikrGroup[];
  /** أذكار حُفظت لإكمالها لاحقًا، الأحدث أولًا */
  savedMisbahaIds?: number[];
  duaPreferences?: DuaStylePreferences;
  calendarPreferences?: CalendarStylePreferences;
  appFontScale?: number;
  appFontFamily?: string;
  theme?: 'light' | 'dark';
  /** Ids of public lists (published by the admin) already added to this account. */
  publicLibrarySeen?: string[];
}

export type ActiveTab = 'inputs' | 'outputs';
export type InputsSubTab = 'quran' | 'kaleem' | 'misbaha' | 'duas';
export type OutputsSubTab = 'goals' | 'stats' | 'calendar' | 'community';
export type GanttMode = 'monthly' | 'weekly' | 'daily' | 'plan' | 'yearly' | 'plans_tool';

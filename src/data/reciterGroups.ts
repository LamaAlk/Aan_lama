import { AyahFlowNode, AyahFlowState, ReciterGroupPresetId } from '../types';

export interface FlowReciterSpec {
  id: string;
  nameAr: string;
  nameEn: string;
  group: 'disciplined' | 'reverent';
  styleLabelAr: string;
  /** Primary EveryAyah.com directory name */
  folder: string;
  /** Ordered fallback directories in case a verse/reciter file fails to load */
  fallbackFolders: string[];
  /** Subtle playback rate calibration for Hadr vs. Tadweer/Tahqiq pacing */
  playbackRate: number;
}

/**
 * 1. Disciplined (Fast / Hadr) — المنضبط (سريع / حدر)
 */
export const DISCIPLINED_RECITERS: FlowReciterSpec[] = [
  {
    id: 'shuraym',
    nameAr: 'سعود الشريم',
    nameEn: 'Saud Al-Shuraim',
    group: 'disciplined',
    styleLabelAr: 'حدر منضبط',
    folder: 'Saood_ash-Shuraym_128kbps',
    fallbackFolders: ['Alafasy_128kbps'],
    playbackRate: 1.05,
  },
  {
    id: 'dosari_hadr',
    nameAr: 'ياسر الدوسري (حدر / تراويح)',
    nameEn: 'Yasser Al-Dosari (Hadr/Taraweeh)',
    group: 'disciplined',
    styleLabelAr: 'حدر / تراويح',
    folder: 'Yasser_Ad-Dussary_128kbps',
    fallbackFolders: ['Saood_ash-Shuraym_128kbps', 'Alafasy_128kbps'],
    playbackRate: 1.06,
  },
  {
    id: 'ghamdi',
    nameAr: 'سعد الغامدي',
    nameEn: 'Saad Al-Ghamdi',
    group: 'disciplined',
    styleLabelAr: 'حدر منضبط',
    folder: 'Ghamadi_40kbps',
    fallbackFolders: ['Alafasy_128kbps'],
    playbackRate: 1.05,
  },
  {
    id: 'muaiqly',
    nameAr: 'ماهر المعيقلي',
    nameEn: 'Maher Al-Muaiqly',
    group: 'disciplined',
    styleLabelAr: 'حدر منضبط',
    folder: 'MaherAlMuaiqly128kbps',
    fallbackFolders: ['Alafasy_128kbps'],
    playbackRate: 1.06,
  },
  {
    id: 'ajmi',
    nameAr: 'أحمد العجمي',
    nameEn: 'Ahmed Al-Ajmi',
    group: 'disciplined',
    styleLabelAr: 'حدر منضبط',
    folder: 'Ahmed_ibn_Ali_al-Ajamy_128kbps_ketaballah.net',
    fallbackFolders: ['ahmed_ibn_ali_al_ajamy_128kbps', 'Alafasy_128kbps'],
    playbackRate: 1.05,
  },
  {
    id: 'abbad',
    nameAr: 'فارس عباد',
    nameEn: 'Fares Abbad',
    group: 'disciplined',
    styleLabelAr: 'حدر منضبط',
    folder: 'Fares_Abbad_64kbps',
    fallbackFolders: ['Alafasy_128kbps'],
    playbackRate: 1.06,
  },
  {
    id: 'sudais',
    nameAr: 'عبدالرحمن السديس',
    nameEn: 'Abdulrahman Al-Sudais',
    group: 'disciplined',
    styleLabelAr: 'حدر منضبط',
    folder: 'Abdurrahmaan_As-Sudais_192kbps',
    fallbackFolders: ['Abdurrahmaan_As-Sudais_64kbps', 'Alafasy_128kbps'],
    playbackRate: 1.05,
  },
  {
    id: 'qarni_hadr',
    nameAr: 'عبدالله القرني (حدر)',
    nameEn: 'Abdullah Al-Qarni (Hadr)',
    group: 'disciplined',
    styleLabelAr: 'حدر',
    folder: 'Abdullaah_3awwaad_Al-Juhaynee_128kbps',
    fallbackFolders: ['Abdullah_Basfar_192kbps', 'Alafasy_128kbps'],
    playbackRate: 1.09,
  },
  {
    id: 'alafasy_hadr',
    nameAr: 'مشاري العفاسي (حدر)',
    nameEn: 'Mishary Alafasy (Hadr)',
    group: 'disciplined',
    styleLabelAr: 'حدر',
    folder: 'Alafasy_128kbps',
    fallbackFolders: ['Saood_ash-Shuraym_128kbps'],
    playbackRate: 1.12,
  },
];

/**
 * 2. Reverent (Slow / Tadweer & Tahqiq) — الخاشع (بطيء / تدوير وتحقيق)
 */
export const REVERENT_RECITERS: FlowReciterSpec[] = [
  {
    id: 'hussary',
    nameAr: 'محمود خليل الحصري',
    nameEn: 'Mahmoud Khalil Al-Hussary',
    group: 'reverent',
    styleLabelAr: 'تحقيق وتدوير',
    folder: 'Husary_128kbps',
    fallbackFolders: ['Husary_64kbps', 'Alafasy_128kbps'],
    playbackRate: 0.96,
  },
  {
    id: 'minshawi',
    nameAr: 'محمد صديق المنشاوي',
    nameEn: 'Mohamed Siddiq Al-Minshawi',
    group: 'reverent',
    styleLabelAr: 'خاشع مرتل',
    folder: 'Minshawy_Murattal_128kbps',
    fallbackFolders: ['Alafasy_128kbps'],
    playbackRate: 0.96,
  },
  {
    id: 'abdulbasit',
    nameAr: 'عبدالباسط عبدالصمد (مرتل)',
    nameEn: 'Abdulbasit Abdulsamad (Murattal)',
    group: 'reverent',
    styleLabelAr: 'مرتل خاشع',
    folder: 'Abdul_Basit_Murattal_192kbps',
    fallbackFolders: ['Abdul_Basit_Murattal_64kbps', 'Alafasy_128kbps'],
    playbackRate: 0.96,
  },
  {
    id: 'hudhaify',
    nameAr: 'علي الحذيفي',
    nameEn: 'Ali Al-Hudhaify',
    group: 'reverent',
    styleLabelAr: 'تحقيق وتدوير',
    folder: 'Hudhaify_128kbps',
    fallbackFolders: ['Hudhaify_64kbps', 'Alafasy_128kbps'],
    playbackRate: 0.96,
  },
  {
    id: 'alafasy_reverent',
    nameAr: 'مشاري العفاسي (مرتل خاشع)',
    nameEn: 'Mishary Alafasy (Reverent Murattal)',
    group: 'reverent',
    styleLabelAr: 'مرتل خاشع',
    folder: 'Alafasy_128kbps',
    fallbackFolders: ['Husary_128kbps'],
    playbackRate: 0.94,
  },
  {
    id: 'qarni_reverent',
    nameAr: 'عبدالله القرني (خاشع)',
    nameEn: 'Abdullah Al-Qarni (Reverent)',
    group: 'reverent',
    styleLabelAr: 'خاشع',
    folder: 'Abdullah_Basfar_192kbps',
    fallbackFolders: ['Muhammad_Jibreel_128kbps', 'Alafasy_128kbps'],
    playbackRate: 0.93,
  },
  {
    id: 'qatami',
    nameAr: 'ناصر القطامي',
    nameEn: 'Nasser Al-Qatami',
    group: 'reverent',
    styleLabelAr: 'خاشع',
    folder: 'Nasser_Alqatami_128kbps',
    fallbackFolders: ['Alafasy_128kbps'],
    playbackRate: 0.96,
  },
  {
    id: 'jaleel',
    nameAr: 'خالد الجليل',
    nameEn: 'Khalid Al-Jaleel',
    group: 'reverent',
    styleLabelAr: 'خاشع',
    folder: 'Muhammad_Jibreel_128kbps',
    fallbackFolders: ['Nasser_Alqatami_128kbps', 'Alafasy_128kbps'],
    playbackRate: 0.94,
  },
  {
    id: 'suwayd',
    nameAr: 'أيمن سويد',
    nameEn: 'Ayman Suwayd',
    group: 'reverent',
    styleLabelAr: 'تحقيق وتجويد',
    folder: 'Ayman_Sowaid_64kbps',
    fallbackFolders: ['Husary_128kbps', 'Alafasy_128kbps'],
    playbackRate: 0.96,
  },
];

export const ALL_FLOW_RECITERS: FlowReciterSpec[] = [
  ...DISCIPLINED_RECITERS,
  ...REVERENT_RECITERS,
];

export function getRecitersForGroup(
  group: ReciterGroupPresetId,
  favoriteReciterIds: string[]
): FlowReciterSpec[] {
  if (group === 'disciplined') return DISCIPLINED_RECITERS;
  if (group === 'reverent') return REVERENT_RECITERS;
  // in the order the favourites were arranged in «استماع»
  const favs = favoriteReciterIds
    .map((id) => ALL_FLOW_RECITERS.find((r) => r.id === id))
    .filter((r): r is FlowReciterSpec => !!r);
  return favs.length > 0 ? favs : [REVERENT_RECITERS[0], DISCIPLINED_RECITERS[0]];
}

export function getFlowReciterById(id: string): FlowReciterSpec {
  return ALL_FLOW_RECITERS.find((r) => r.id === id) || REVERENT_RECITERS[0];
}

export function getAyahAudioUrls(
  surahNumber: number,
  ayahNumber: number,
  reciter: FlowReciterSpec
): string[] {
  const s = String(Math.max(1, Math.min(114, surahNumber))).padStart(3, '0');
  const a = String(Math.max(1, ayahNumber)).padStart(3, '0');
  const folders = [reciter.folder, ...reciter.fallbackFolders];
  return Array.from(new Set(folders)).map(
    (folder) => `https://everyayah.com/data/${folder}/${s}${a}.mp3`
  );
}

/**
 * Basmalah audio URLs (Al-Fatihah 1:1 — بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ)
 * Recited ONCE at the very beginning of any Ayah Flow sequence.
 */
export function getBasmalahAudioUrls(reciter: FlowReciterSpec): string[] {
  return getAyahAudioUrls(1, 1, reciter);
}

/**
 * Computes a clean horizontal + branching tree layout for vertical Ayah Flow group columns.
 * Supports both multiple independent side-by-side group columns (parentId: null)
 * and hierarchical parent -> child branched columns.
 */
export function computeAutoTreeLayout(nodes: AyahFlowNode[]): AyahFlowNode[] {
  if (nodes.length === 0) return nodes;

  const nodeIds = new Set(nodes.map((n) => n.id));
  const roots = nodes.filter((n) => !n.parentId || !nodeIds.has(n.parentId));
  const topLevelNodes = roots.length > 0 ? roots : [nodes[0]];
  const topLevelSet = new Set(topLevelNodes.map((n) => n.id));

  const childrenMap = new Map<string, AyahFlowNode[]>();
  nodes.forEach((n) => {
    if (topLevelSet.has(n.id)) return;
    const pid = n.parentId && nodeIds.has(n.parentId) ? n.parentId : topLevelNodes[0].id;
    const list = childrenMap.get(pid) || [];
    list.push(n);
    childrenMap.set(pid, list);
  });

  // Column visual footprint: 360px card + 72px right "7 X" badge + breathing space
  const COL_W = 432;
  const H_GAP = 72;
  const V_GAP = 84;

  const estimateColumnHeight = (n: AyahFlowNode) => {
    const itemCount = Math.max(1, n.items.length);
    return 104 + 44 + itemCount * 168 + Math.max(0, itemCount - 1) * 28 + 34 + 52;
  };

  const subtreeWidth = new Map<string, number>();
  const calcWidth = (id: string, visited = new Set<string>()): number => {
    if (visited.has(id)) return COL_W;
    visited.add(id);
    const kids = childrenMap.get(id) || [];
    if (kids.length === 0) {
      subtreeWidth.set(id, COL_W);
      return COL_W;
    }
    const kidsTotal =
      kids.reduce((acc, k) => acc + calcWidth(k.id, visited), 0) + H_GAP * (kids.length - 1);
    const w = Math.max(COL_W, kidsTotal);
    subtreeWidth.set(id, w);
    return w;
  };
  topLevelNodes.forEach((r) => calcWidth(r.id));

  const posMap = new Map<string, { x: number; y: number }>();
  const placeNode = (
    node: AyahFlowNode,
    leftX: number,
    topY: number,
    visited = new Set<string>()
  ) => {
    if (visited.has(node.id)) return;
    visited.add(node.id);
    const w = subtreeWidth.get(node.id) || COL_W;
    const nodeX = Math.round(leftX + (w - COL_W) / 2);
    posMap.set(node.id, { x: nodeX, y: Math.round(topY) });

    const kids = childrenMap.get(node.id) || [];
    if (kids.length === 0) return;

    const kidsTotal =
      kids.reduce((acc, k) => acc + (subtreeWidth.get(k.id) || COL_W), 0) +
      H_GAP * (kids.length - 1);
    let cursorX = leftX + (w - kidsTotal) / 2;
    const childY = topY + estimateColumnHeight(node) + V_GAP;

    kids.forEach((kid) => {
      const kw = subtreeWidth.get(kid.id) || COL_W;
      placeNode(kid, cursorX, childY, visited);
      cursorX += kw + H_GAP;
    });
  };

  let rootCursorX = 80;
  topLevelNodes.forEach((rootNode) => {
    const rw = subtreeWidth.get(rootNode.id) || COL_W;
    placeNode(rootNode, rootCursorX, 44);
    rootCursorX += rw + H_GAP;
  });

  return nodes.map((n) => {
    const p = posMap.get(n.id);
    return p ? { ...n, x: p.x, y: p.y } : n;
  });
}

export function createDefaultAyahFlowState(): AyahFlowState {
  const initialNodes: AyahFlowNode[] = [
    {
      id: 'flow_grp_1',
      kind: 'group',
      parentId: null,
      title: '١',
      x: 80,
      y: 44,
      items: [
        {
          id: 'fi_sharh_5',
          surahNumber: 94,
          ayahNumber: 5,
          surahName: 'الشرح',
          text: 'فَإِنَّ مَعَ الْعُسْرِ يُسْرًا ۝ إِنَّ مَعَ الْعُسْرِ يُسْرًا',
          repetitions: 7,
        },
        {
          id: 'fi_duha_5',
          surahNumber: 93,
          ayahNumber: 5,
          surahName: 'الضحى',
          text: 'وَلَسَوْفَ يُعْطِيكَ رَبُّكَ فَتَرْضَىٰ',
          repetitions: 7,
        },
        {
          id: 'fi_talaq_7',
          surahNumber: 65,
          ayahNumber: 7,
          surahName: 'الطلاق',
          text: 'سَيَجْعَلُ اللَّهُ بَعْدَ عُسْرٍ يُسْرًا',
          repetitions: 7,
        },
      ],
    },
    {
      id: 'flow_grp_2',
      kind: 'group',
      parentId: null,
      title: '٢',
      x: 584,
      y: 44,
      items: [
        {
          id: 'fi_rad_28',
          surahNumber: 13,
          ayahNumber: 28,
          surahName: 'الرعد',
          text: 'أَلَا بِذِكْرِ اللَّهِ تَطْمَئِنُّ الْقُلُوبُ',
          repetitions: 7,
        },
        {
          id: 'fi_imran_173',
          surahNumber: 3,
          ayahNumber: 173,
          surahName: 'آل عمران',
          text: 'حَسْبُنَا اللَّهُ وَنِعْمَ الْوَكِيلُ',
          repetitions: 7,
        },
        {
          id: 'fi_ghafir_60',
          surahNumber: 40,
          ayahNumber: 60,
          surahName: 'غافر',
          text: 'وَقَالَ رَبُّكُمُ ادْعُونِي أَسْتَجِبْ لَكُمْ',
          repetitions: 7,
        },
      ],
    },
  ];

  return {
    nodes: computeAutoTreeLayout(initialNodes),
    playback: {
      activeGroup: 'reverent',
      selectedReciterId: 'hussary',
      rotateReciterPerRep: true,
      favoriteReciterIds: ['hussary', 'minshawi', 'shuraym', 'alafasy_reverent'],
    },
  };
}

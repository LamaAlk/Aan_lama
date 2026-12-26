import React, { useEffect, useRef, useState } from 'react';
import { BookMarked, CalendarClock, ClipboardCheck, FileText, UserCheck, Columns2, RectangleVertical, Target } from 'lucide-react';
import { EarIcon, EyeIcon, MouthIcon } from './SenseIcons';
import { PageRail } from './PageRail';
import { keepPlace, keptPlace } from '../utils/place';

/**
 * Lama (Dec 2026): القرآن and كليم are the mushaf she built in her studio («مصحف التتبع»).
 * It runs as its own page (mushaf.html) so «آن»'s 9px root and type downscale don't reach it;
 * one frame stays loaded and is told which section to show, so moving between القرآن and كليم
 * keeps the open page, the timer and the recording.
 */
declare const __BUILD_ID__: string;
export type MushafSection = 'quran' | 'kaleem';

/** أقسام كليم، أزرارها في الشريط الأيسر */
type KaleemMode = 'memory' | 'visual' | 'recitation' | 'test';

const KALEEM_MODES: Array<{ id: KaleemMode; label: string; icon: React.ReactNode }> = [
  { id: 'memory', label: 'الذاكرة الصوتية', icon: <EarIcon /> },
  { id: 'visual', label: 'الذاكرة البصرية', icon: <EyeIcon /> },
  { id: 'recitation', label: 'ذاكرة النطق', icon: <MouthIcon /> },
  { id: 'test', label: 'الاختبارات', icon: <ClipboardCheck className="w-4 h-4" /> },
];

/** أيقونة الاختبارات تتوسع إلى أربعة */
type TestKind = 'full' | 'partial' | 'partial-visual' | 'full-visual';
const TESTS: Array<[TestKind, string, string]> = [['full', 'إخفاء', 'كامل'], ['partial', 'إخفاء', 'جزئي'], ['partial-visual', 'جزئي', 'بصري'], ['full-visual', 'كامل', 'بصري']];

/** أدوات التلاوة، تظهر داخل خلفية القسم المفتوح (ذاكرة النطق أو الاختبارات) */
const TOOLS = [
  { id: 'report', label: 'استعراض التقرير', short: 'التقرير', icon: <FileText className="w-4 h-4" /> },
  { id: 'supervisor', label: 'تعيين مشرف', short: 'المشرف', icon: <UserCheck className="w-4 h-4" /> },
  { id: 'schedule', label: 'جدولة التمرين', short: 'الجدول', icon: <CalendarClock className="w-4 h-4" /> },
] as const;
const NAMED_KEY = 'kaleem_tools_named_v1';

interface MushafFrameProps {
  section: MushafSection;
  /** The frame is the page on screen (it stays loaded when hidden). */
  active?: boolean;
  /** «آن» jumped to a page (from ذكر فلو or the search) — the mushaf opens it. */
  page: number;
  /** Set when a jump came before the mushaf was first opened. */
  openAtPage?: number;
  /** The mushaf moved itself (كليم → «افتح الصفحة») — «آن»'s top bar follows. */
  onSectionChanged: (section: MushafSection) => void;
  /** «حفظ كذكر» in كليم — goes to her duas list in ذكر فلو. */
  onSaveDhikr: (entry: { title: string; text: string; source: string }) => void;
}

export const MushafFrame: React.FC<MushafFrameProps> = ({ section, active = true, page, openAtPage, onSectionChanged, onSaveDhikr }) => {
  const frameRef = useRef<HTMLIFrameElement>(null);
  const initialSrc = useRef(
    `./mushaf.html?section=${section}${openAtPage ? `&page=${openAtPage}` : ''}&v=${__BUILD_ID__}`
  );
  const handlers = useRef({ onSectionChanged, onSaveDhikr });
  handlers.current = { onSectionChanged, onSaveDhikr };

  useEffect(() => {
    frameRef.current?.contentWindow?.postMessage({ type: 'aan:mushaf-section', section }, window.location.origin);
  }, [section]);

  // on a phone the Quran's buttons sit in the app's top bar
  const [phone, setPhone] = useState(() => window.matchMedia('(max-width: 767px)').matches);
  const [double, setDouble] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)');
    const onChange = () => setPhone(mq.matches);
    mq.addEventListener('change', onChange);
    const onState = (e: MessageEvent) => {
      if (e.origin === window.location.origin && e.data?.type === 'aan:mushaf-state') setDouble(Boolean(e.data.double));
    };
    window.addEventListener('message', onState);
    frameRef.current?.contentWindow?.postMessage({ type: 'aan:mushaf-cmd', cmd: 'state' }, window.location.origin);
    return () => {
      mq.removeEventListener('change', onChange);
      window.removeEventListener('message', onState);
    };
  }, []);
  const tool = (cmd: string, label: string, icon: React.ReactNode) => (
    <button key={cmd} type="button" aria-label={label} title={label}
      onClick={() => frameRef.current?.contentWindow?.postMessage({ type: 'aan:mushaf-cmd', cmd }, window.location.origin)}
      className="w-7 h-7 shrink-0 flex items-center justify-center rounded-full cursor-pointer text-[13px] font-bold">
      {icon}
    </button>
  );
  const [kaleemMode, setKaleemMode] = useState<KaleemMode>(() => keptPlace<KaleemMode>('kaleem', 'recitation'));
  const [test, setTest] = useState<TestKind>(() => keptPlace<TestKind>('test', 'full'));
  useEffect(() => { keepPlace('kaleem', kaleemMode); keepPlace('test', test); }, [kaleemMode, test]);
  const [canReport, setCanReport] = useState(false);
  // أول زيارة: أسماء الأدوات بخط صغير فوقها ثم تختفي، وتبقى في علامة التعجب
  const [named, setNamed] = useState(false);
  const toolsShown = active && section === 'kaleem' && (kaleemMode === 'recitation' || kaleemMode === 'test');
  useEffect(() => {
    if (!toolsShown) return;
    try {
      if (localStorage.getItem(NAMED_KEY)) return;
      localStorage.setItem(NAMED_KEY, '1');
    } catch { return; }
    setNamed(true);
    const t = window.setTimeout(() => setNamed(false), 9000);
    return () => window.clearTimeout(t);
  }, [toolsShown]);
  const tools = TOOLS.map(({ id, label, short, icon }) => (
    <button key={id} type="button" aria-label={label} title={label} disabled={id === 'report' && !canReport}
      onClick={() => frameRef.current?.contentWindow?.postMessage({ type: 'aan:kaleem-tool', tool: id }, window.location.origin)}
      className={`min-w-7 shrink-0 rounded-md flex flex-col items-center justify-center cursor-pointer md:!text-white disabled:opacity-40 disabled:cursor-default ${named ? 'h-10' : 'h-7'}`}>
      {named && <span className="font-bold leading-none mb-1 whitespace-nowrap" style={{ fontSize: 8 }}>{short}</span>}
      {icon}
    </button>
  ));
  const sendMode = (mode: KaleemMode, kind = test) => frameRef.current?.contentWindow?.postMessage({ type: 'aan:kaleem-mode', mode, test: kind }, window.location.origin);
  // مقدمة كليم تفتح قسمًا بالنقر على نمطه
  const openFromIntro = useRef<(mode: KaleemMode, kind?: TestKind) => void>(() => {});
  openFromIntro.current = (mode, kind) => {
    setKaleemMode(mode);
    if (kind) setTest(kind);
    sendMode(mode, kind);
  };
  useEffect(() => {
    const onOpen = (e: MessageEvent) => {
      if (e.origin === window.location.origin && e.source === frameRef.current?.contentWindow && e.data?.type === 'aan:kaleem-state') { setCanReport(Boolean(e.data.report)); return; }
      if (e.origin !== window.location.origin || e.source !== frameRef.current?.contentWindow || e.data?.type !== 'aan:kaleem-open') return;
      if (KALEEM_MODES.some((m) => m.id === e.data.mode)) openFromIntro.current(e.data.mode, TESTS.find(([k]) => k === e.data.test)?.[0]);
    };
    window.addEventListener('message', onOpen);
    return () => window.removeEventListener('message', onOpen);
  }, []);
  const kaleemTools = active && section === 'kaleem' && (
    <PageRail label="أقسام كليم">
      <div className="flex flex-col items-center gap-1.5 max-md:gap-0 py-1.5">
        {KALEEM_MODES.map(({ id, label, icon }) => (
          <span key={id} className={kaleemMode === id && (id === 'recitation' || id === 'test') ? 'kaleem-group flex flex-col max-md:flex-row items-center gap-1 max-md:gap-0 rounded-md md:bg-[#1A1917]' : 'contents'}>
          {id === 'test' && <span className="h-px w-4 my-1 bg-white/60" />}
          <button type="button" aria-label={label} aria-pressed={kaleemMode === id} title={label}
            onClick={() => { setKaleemMode(id); sendMode(id); }}
            className={`w-7 h-7 shrink-0 rounded-md flex items-center justify-center cursor-pointer transition-colors ${kaleemMode === id ? 'md:!bg-[#1A1917] md:!text-white' : 'text-[#1A1917]'}`}>
            {icon}
          </button>
          {id === 'test' && kaleemMode === 'test' && TESTS.map(([kind, a, b]) => (
            <button key={kind} type="button" aria-label={`${a} ${b}`} aria-pressed={test === kind}
              onClick={() => { setTest(kind); sendMode('test', kind); }}
              className={`kaleem-level w-8 max-md:w-[27px] min-h-[26px] py-0.5 shrink-0 rounded-md text-[9px] leading-[11px] font-semibold cursor-pointer ${test === kind ? 'md:!bg-[#2F6F6A] md:!text-white' : 'md:!text-white'}`}>
              {a}<br />{b}
            </button>
          ))}
          {kaleemMode === id && (id === 'recitation' || id === 'test') && tools}
          </span>
        ))}
      </div>
    </PageRail>
  );
  const phoneTools = phone && active && section === 'quran' && (
    <PageRail label="أدوات المصحف">
      <div className="flex items-center gap-0.5">
        {double ? tool('single', 'صفحة واحدة', <RectangleVertical className="w-4 h-4" />) : tool('double', 'صفحتين', <Columns2 className="w-4 h-4" />)}
        {tool('goals', 'الأهداف', <Target className="w-4 h-4" />)}
        {tool('bookmark', 'علامة الوقف', <BookMarked className="w-4 h-4" />)}
        {tool('bigger', 'تكبير الخط', 'أ+')}
        {tool('smaller', 'تصغير الخط', 'أ−')}
      </div>
    </PageRail>
  );

  const firstPage = useRef(true);
  useEffect(() => {
    if (firstPage.current) {
      firstPage.current = false;
      return;
    }
    frameRef.current?.contentWindow?.postMessage({ type: 'aan:mushaf-page', page }, window.location.origin);
  }, [page]);

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.source !== frameRef.current?.contentWindow) return;
      const d = e.data as { type?: string; section?: string; title?: string; text?: string; source?: string } | null;
      if (d?.type === 'aan:mushaf-section-changed' && (d.section === 'quran' || d.section === 'kaleem')) {
        handlers.current.onSectionChanged(d.section);
      } else if (d?.type === 'aan:kaleem-dhikr' && d.text) {
        handlers.current.onSaveDhikr({ title: d.title || 'ذكر من كليم', text: d.text, source: d.source || 'كليم' });
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  return (
    <>
    {phoneTools}
    {kaleemTools}
    <iframe
      ref={frameRef}
      title="المصحف وكليم"
      src={initialSrc.current}
      onLoad={() => sendMode(kaleemMode)}
      allow="microphone; autoplay; clipboard-write"
      data-mushaf-section={section}
      className="w-full h-full border-0 block"
    />
    </>
  );
};

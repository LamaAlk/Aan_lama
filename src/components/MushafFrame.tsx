import React, { useEffect, useRef, useState } from 'react';
import { BookMarked, CalendarClock, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Check, FileText, UserCheck, Columns2, RectangleVertical, Target } from 'lucide-react';
import { createPortal } from 'react-dom';
import { EarIcon, EyeIcon, MouthIcon } from './SenseIcons';
import { saveReadOpts, useReadOpts, type ReadOpts } from '../utils/readOpts';
import { PageRail } from './PageRail';
import { TESTS, type TestKind } from './TestIcons';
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

/** مربعات لمى بدل أيقونتي العين والنطق: تُدمج كما تُختار */
const CHECKS: Array<{ key: keyof ReadOpts; label: string; does: string; icon: React.ReactNode }> = [
  { key: 'listen', label: 'استماع', does: 'تلاوة القارئ', icon: <EarIcon className="w-[18px] h-[18px]" /> },
  { key: 'see', label: 'رؤية النص', does: 'ظهور كلمات الآيات، وبدونها تُخفى', icon: <EyeIcon className="w-[18px] h-[18px]" /> },
  { key: 'mic', label: 'صوتي', does: 'القراءة بالصوت', icon: <MouthIcon className="w-[18px] h-[18px]" /> },
  { key: 'ink', label: 'ض ملوّنة', does: 'تلوين الخط', icon: <span className="text-[16px] leading-[18px] font-bold" style={{ color: '#0000FF' }}>ض</span> },
  { key: 'mark', label: 'ض بخلفية ملوّنة', does: 'تلوين خلفية الآية', icon: <span className="px-0.5 rounded-sm text-[14px] leading-[18px] font-bold text-black" style={{ background: '#FFFF00' }}>ض</span> },
];

/** «!»: نتيجة الاختيارات الحالية، وشرح كل خيار */
const ChoicesHelp: React.FC<{ opts: ReadOpts; onClose: () => void }> = ({ opts, onClose }) => {
  const voice = opts.mic
    ? (opts.listen ? 'يتلو القارئ الآية، ثم تُردَّد بالصوت.' : 'تُقرأ الآية بالصوت، ويكون الانتقال بعد اكتمال التكرار.')
    : (opts.listen ? 'يتلو القارئ الآية حسب عدد التكرار، ثم ينتقل.' : 'يكون الانتقال بالنقر أو بتمرير الإصبع.');
  const paint = opts.ink && opts.mark ? 'خلفية فاتحة وخط غامق من اللون نفسه' : opts.ink ? 'يتلون الخط' : opts.mark ? 'تتلون خلفية الآية' : 'يبقى النص أسود';
  return createPortal(
    <div dir="rtl" role="dialog" aria-modal="true" aria-label="نتيجة الاختيارات" onClick={onClose} className="fixed inset-0 z-[60] bg-black/45 grid place-items-center p-4">
      <div onClick={(e) => e.stopPropagation()} className="w-full max-w-[340px] rounded-xl bg-white dark:bg-[#1B1916] text-[#1A1917] dark:text-[#F3EFE7] p-4 space-y-3 text-[13px] leading-6">
        <p className="font-bold text-[15px]">نتيجة الاختيارات</p>
        <p>{voice} {opts.see ? `${paint}${opts.mic && (opts.ink || opts.mark) ? '، كلمةً كلمة مع الصوت' : ''}.` : opts.mic ? 'النص مخفي، وتظهر الكلمات المقروءة.' : 'النص مخفي.'}</p>
        <ul className="space-y-1.5">
          {CHECKS.map(({ key, label, does, icon }) => (
            <li key={key} className={`flex items-center gap-2 ${opts[key] ? '' : 'opacity-45'}`}>
              <span className="w-5 grid place-items-center">{icon}</span>
              <span className="flex-1"><b>{label}</b>: {does}</span>
              {opts[key] && <Check className="w-4 h-4 text-[#15803D]" />}
            </li>
          ))}
        </ul>
        <button type="button" onClick={onClose} className="w-full h-10 rounded-lg bg-[#1A1917] text-white text-sm font-semibold cursor-pointer">تم</button>
      </div>
    </div>,
    document.body
  );
};

/** المتابعة: أدوات الإشراف العامة على كل أقسام كليم */
const TOOLS = [
  { id: 'report', label: 'استعراض التقرير', short: 'التقرير', icon: <FileText className="w-4 h-4" /> },
  { id: 'supervisor', label: 'تعيين مشرف', short: 'المشرف', icon: <UserCheck className="w-4 h-4" /> },
  { id: 'schedule', label: 'جدولة التمرين', short: 'الجدول', icon: <CalendarClock className="w-4 h-4" /> },
] as const;
const NAMED_KEYS: Partial<Record<KaleemMode, string>> = { test: 'kaleem_tests_named_v1' };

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

/** أمر ضُغط من شريط المكتبة، ينفَّذ حين يظهر المصحف */
let queued: string | null = null;

/** أدوات المصحف نفسها في شريط المكتبة على الجوال، ليبقى الشريط واحدًا: الضغط يفتح المصحف وينفّذ الأمر */
export function QuranBarTools({ onOpen }: { onOpen: () => void }) {
  const [phone] = useState(() => window.matchMedia('(max-width: 767px)').matches);
  if (!phone) return null;
  const tools: Array<[string, string, React.ReactNode]> = [
    ['double', 'صفحتين', <Columns2 className="w-4 h-4" />],
    ['goals', 'الأهداف', <Target className="w-4 h-4" />],
    ['bookmark', 'علامة الوقف', <BookMarked className="w-4 h-4" />],
    ['bigger', 'تكبير الخط', 'أ+'],
    ['smaller', 'تصغير الخط', 'أ−'],
  ];
  return (
    <div className="flex items-center gap-0.5 shrink-0">
      {tools.map(([cmd, label, icon]) => (
        <button key={cmd} type="button" aria-label={label} title={label} onClick={() => { queued = cmd; onOpen(); }}
          className="w-7 h-7 shrink-0 flex items-center justify-center rounded-full cursor-pointer text-[13px] font-bold">
          {icon}
        </button>
      ))}
    </div>
  );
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
  const loaded = useRef(false);
  const runQueued = () => {
    if (!queued) return;
    const cmd = queued;
    queued = null;
    frameRef.current?.contentWindow?.postMessage({ type: 'aan:mushaf-cmd', cmd }, window.location.origin);
  };
  useEffect(() => { if (active && loaded.current) runQueued(); }, [active]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)');
    const onChange = () => setPhone(mq.matches);
    mq.addEventListener('change', onChange);
    const onState = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.data?.type !== 'aan:mushaf-state') return;
      setDouble(Boolean(e.data.double));
      loaded.current = true;
      runQueued();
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
  const [kaleemMode, setKaleemMode] = useState<KaleemMode>(() => {
    const kept = keptPlace<KaleemMode>('kaleem', 'visual');
    return kept === 'recitation' || kept === 'memory' ? 'visual' : kept;
  });
  const readOpts = useReadOpts();
  const [help, setHelp] = useState(false);
  const [test, setTest] = useState<TestKind>(() => keptPlace<TestKind>('test', 'full'));
  useEffect(() => { keepPlace('kaleem', kaleemMode); keepPlace('test', test); }, [kaleemMode, test]);
  const [follow, setFollow] = useState(false);
  // أول زيارة: أسماء الاختبارات بخط صغير فوقها ثم تختفي، وتبقى في علامة التعجب
  const [named, setNamed] = useState(false);
  const toolsShown = active && section === 'kaleem' && kaleemMode === 'test';
  useEffect(() => {
    const key = NAMED_KEYS[kaleemMode];
    setNamed(false);
    if (!toolsShown || !key) return;
    try {
      if (localStorage.getItem(key)) return;
      localStorage.setItem(key, '1');
    } catch { return; }
    setNamed(true);
    const t = window.setTimeout(() => setNamed(false), 9000);
    return () => window.clearTimeout(t);
  }, [toolsShown, kaleemMode]);
  // الرجوع من الاختبارات يعيد آخر نمط حفظ كان مفتوحًا
  const lastSense = useRef<KaleemMode>('visual');
  if (kaleemMode !== 'test') lastSense.current = kaleemMode;
  const tools = TOOLS.map(({ id, label, short, icon }) => (
    <button key={id} type="button" aria-label={label} title={label}
      onClick={() => frameRef.current?.contentWindow?.postMessage({ type: 'aan:kaleem-tool', tool: id }, window.location.origin)}
      className="kaleem-tool w-[34px] max-md:w-auto max-md:min-w-9 h-10 shrink-0 rounded-md flex flex-col items-center justify-center gap-1 cursor-pointer">
      {icon}
      <span className="font-bold leading-none whitespace-nowrap" style={{ fontSize: 8.5 }}>{short}</span>
    </button>
  ));
  const sendMode = (mode: KaleemMode, kind = test) => frameRef.current?.contentWindow?.postMessage({ type: 'aan:kaleem-mode', mode, test: kind }, window.location.origin);
  // مقدمة كليم تفتح قسمًا بالنقر على نمطه
  const openFromIntro = useRef<(mode: KaleemMode, kind?: TestKind) => void>(() => {});
  openFromIntro.current = (mode, kind) => {
    setFollow(false);
    setKaleemMode(mode);
    if (kind) setTest(kind);
    sendMode(mode, kind);
  };
  useEffect(() => {
    const onOpen = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.source !== frameRef.current?.contentWindow || e.data?.type !== 'aan:kaleem-open') return;
      if (['test', 'recitation', 'visual', 'memory'].includes(e.data.mode)) openFromIntro.current(e.data.mode, TESTS.find((t) => t.kind === e.data.test)?.kind);
    };
    window.addEventListener('message', onOpen);
    return () => window.removeEventListener('message', onOpen);
  }, []);
  const kaleemTools = active && section === 'kaleem' && (
    <PageRail label="أقسام كليم">
      <div key={follow ? 'follow' : kaleemMode === 'test' ? 'tests' : 'senses'} className="kaleem-swap w-full flex flex-col max-md:flex-row items-center gap-1.5 max-md:gap-0 py-1.5">
        <span aria-hidden="true" className="md:hidden shrink-0 w-px h-7 ms-0.5 me-1 bg-[#1A1917]" />
        {follow ? (
          <>
            <button type="button" aria-label="الرجوع من المتابعة إلى أنماط الحفظ" title="الرجوع إلى أنماط الحفظ" onClick={() => setFollow(false)}
              className="kaleem-word shrink-0 h-10 max-md:me-2 rounded-md flex flex-col max-md:flex-row items-center justify-center text-[14.5px] md:text-[10px] cursor-pointer">
              <ChevronLeft className="md:hidden w-4 h-4 -me-0.5" />
              <ChevronUp className="max-md:hidden w-4 h-4" />
              <span>المتابعة</span>
            </button>
            {tools}
          </>
        ) : kaleemMode === 'test' ? (
          <>
            <button type="button" aria-label="الرجوع من الاختبارات إلى أنماط الحفظ" title="الرجوع إلى أنماط الحفظ"
              onClick={() => { setKaleemMode(lastSense.current); sendMode(lastSense.current); }}
              className="kaleem-word shrink-0 h-10 max-md:me-1 rounded-md flex flex-col max-md:flex-row items-center justify-center text-[14.5px] md:text-[10px] cursor-pointer">
              <ChevronLeft className="md:hidden w-4 h-4 -me-0.5" />
              <ChevronUp className="max-md:hidden w-4 h-4" />
              <span>إختبار</span>
            </button>
            <span className="shrink-0 flex flex-col max-md:flex-row items-center gap-1.5 max-md:gap-[1.5px]">
              {TESTS.map(({ kind, label: name, short, icon: src }) => (
                <button key={kind} type="button" aria-label={name} aria-pressed={test === kind} title={name}
                  onClick={() => { setTest(kind); sendMode('test', kind); }}
                  className="kaleem-level relative shrink-0 rounded-md flex flex-col items-center justify-center cursor-pointer px-[2px] pt-[2px] pb-[5px]">
                  {named && <span className="kaleem-name font-bold leading-none mb-0.5 text-center whitespace-nowrap md:whitespace-normal md:max-w-[30px]" style={{ fontSize: 7.5 }}>{short}</span>}
                  <img src={src} alt="" draggable={false} className="block w-[30px] max-md:w-[min(7.3vw,30px)] h-auto" />
                  {test === kind && <span aria-hidden="true" className="absolute bottom-[1px] inset-x-1 h-[2px] rounded-full bg-[#15803D]" />}
                </button>
              ))}
            </span>
          </>
        ) : (
          <>
            <span className="kaleem-word shrink-0 flex flex-col items-center justify-center text-[9px] font-bold leading-[11px]">
              <span>تحديد</span><br className="md:hidden" /><span>متعدد</span>
            </span>
            {CHECKS.map(({ key, label, icon }) => {
              const on = readOpts[key];
              return (
                <button key={key} type="button" role="checkbox" aria-checked={on} aria-label={label} title={label}
                  onClick={() => { saveReadOpts({ ...readOpts, [key]: !on }); setKaleemMode('visual'); sendMode('visual'); }}
                  className="w-7 max-md:w-[min(6.4vw,28px)] h-10 shrink-0 flex flex-col items-center justify-center gap-0.5 cursor-pointer text-[#1A1917]">
                  <span aria-hidden="true" className="h-4 flex items-center">{icon}</span>
                  <span aria-hidden="true" className="w-3 h-3 rounded-[3px] grid place-items-center" style={{ background: on ? '#15803D' : '#D4D4D4' }}>
                    {on && <Check className="w-2.5 h-2.5" color="#fff" strokeWidth={4} />}
                  </span>
                </button>
              );
            })}
            <button type="button" aria-label="نتيجة الاختيارات" title="نتيجة الاختيارات" aria-haspopup="dialog" onClick={() => setHelp(true)}
              className="w-5 h-5 shrink-0 rounded-full grid place-items-center text-[13px] font-bold cursor-pointer !bg-[#EFEFEF] text-[#1A1917]">!</button>
            {help && <ChoicesHelp opts={readOpts} onClose={() => setHelp(false)} />}
            <button type="button" aria-label="المتابعة" title="المتابعة: التقرير والمشرف وجدولة التمرين" onClick={() => setFollow(true)}
              className="kaleem-word shrink-0 max-md:ms-auto h-10 rounded-md flex flex-col max-md:flex-row items-center justify-center text-[14.5px] md:text-[10px] cursor-pointer">
              <ChevronRight className="md:hidden w-4 h-4 -me-0.5" />
              <span>المتابعة</span>
              <ChevronDown className="max-md:hidden w-4 h-4" />
            </button>
            <button type="button" aria-label="الاختبارات" title="الاختبارات" onClick={() => { setKaleemMode('test'); sendMode('test'); }}
              className="kaleem-word shrink-0 max-md:ms-1.5 h-10 rounded-md flex flex-col max-md:flex-row items-center justify-center text-[14.5px] md:text-[10px] cursor-pointer">
              <ChevronRight className="md:hidden w-4 h-4 -me-0.5" />
              <span>إختبار</span>
              <ChevronDown className="max-md:hidden w-4 h-4" />
            </button>
          </>
        )}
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

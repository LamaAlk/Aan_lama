import React, { useEffect, useRef, useState } from 'react';
import { BookMarked, Columns2, Fingerprint, RectangleVertical, Target } from 'lucide-react';
import { EarIcon, EyeIcon, MouthIcon } from './SenseIcons';
import { PageRail } from './PageRail';

/**
 * Lama (Dec 2026): القرآن and كليم are the mushaf she built in her studio («مصحف التتبع»).
 * It runs as its own page (mushaf.html) so «آن»'s 9px root and type downscale don't reach it;
 * one frame stays loaded and is told which section to show, so moving between القرآن and كليم
 * keeps the open page, the timer and the recording.
 */
declare const __BUILD_ID__: string;
export type MushafSection = 'quran' | 'kaleem';

/** أقسام كليم، أزرارها في الشريط الأيسر */
type KaleemMode = 'memory' | 'visual' | 'recitation' | 'voice_sabhah';

const KALEEM_MODES: Array<{ id: KaleemMode; label: string; icon: React.ReactNode }> = [
  { id: 'memory', label: 'الذاكرة الصوتية', icon: <EarIcon /> },
  { id: 'visual', label: 'الذاكرة البصرية', icon: <EyeIcon /> },
  { id: 'recitation', label: 'التلاوة', icon: <MouthIcon /> },
  { id: 'voice_sabhah', label: 'المسبحة الصوتية', icon: <Fingerprint className="w-4 h-4" /> },
];

/** العين تتوسع إلى: حفظ، واختبار نصفي، واختبار كامل */
type VisualLevel = 'all' | 'half' | 'colors';
const VISUAL_LEVELS: Array<[VisualLevel, string, string?]> = [['all', 'حفظ'], ['half', 'اختبار', 'نصفي'], ['colors', 'اختبار', 'كامل']];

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
  const [kaleemMode, setKaleemMode] = useState<KaleemMode>('recitation');
  const [visualLevel, setVisualLevel] = useState<VisualLevel>('all');
  const sendMode = (mode: KaleemMode, level = visualLevel) => frameRef.current?.contentWindow?.postMessage({ type: 'aan:kaleem-mode', mode, level }, window.location.origin);
  // مقدمة كليم تفتح قسمًا بالنقر على نمطه
  const openFromIntro = useRef<(mode: KaleemMode, level?: VisualLevel) => void>(() => {});
  openFromIntro.current = (mode, level) => {
    setKaleemMode(mode);
    if (level) setVisualLevel(level);
    sendMode(mode, level);
  };
  useEffect(() => {
    const onOpen = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.source !== frameRef.current?.contentWindow || e.data?.type !== 'aan:kaleem-open') return;
      if (KALEEM_MODES.some((m) => m.id === e.data.mode)) openFromIntro.current(e.data.mode, e.data.level === 'all' ? 'all' : undefined);
    };
    window.addEventListener('message', onOpen);
    return () => window.removeEventListener('message', onOpen);
  }, []);
  const kaleemTools = active && section === 'kaleem' && (
    <PageRail label="أقسام كليم">
      <div className="flex flex-col items-center gap-1.5 max-md:gap-0 py-1.5">
        {KALEEM_MODES.map(({ id, label, icon }) => (
          <React.Fragment key={id}>
          <button type="button" aria-label={label} aria-pressed={kaleemMode === id} title={label}
            onClick={() => { setKaleemMode(id); sendMode(id); }}
            className={`w-7 h-7 shrink-0 rounded-md flex items-center justify-center cursor-pointer transition-colors ${kaleemMode === id ? 'md:!bg-[#1A1917] md:!text-white' : 'text-[#1A1917]'}`}>
            {icon}
          </button>
          {id === 'visual' && kaleemMode === 'visual' && VISUAL_LEVELS.map(([level, a, b]) => (
            <button key={level} type="button" aria-label={b ? `${a} ${b}` : a} aria-pressed={visualLevel === level}
              onClick={() => { setVisualLevel(level); sendMode('visual', level); }}
              className={`kaleem-level w-8 max-md:w-[27px] min-h-[26px] py-0.5 shrink-0 rounded-md text-[9px] leading-[11px] font-semibold cursor-pointer ${visualLevel === level ? 'md:!bg-[#2F6F6A] md:!text-white' : ''}`}>
              {a}{b && <><br />{b}</>}
            </button>
          ))}
          </React.Fragment>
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

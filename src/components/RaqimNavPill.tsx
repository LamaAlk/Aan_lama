/**
 * Top bar — Lama's design (Dec 2026), all words in her own lettering. It starts at the far right:
 * the «آن» circle, 20 px, then the pages (the open page's name and the three page marks, a green line under
 * the open one), then a second, smaller frosted layer holding the open page's sections
 * (محفوظ: ذكر فلو · القرآن · السبحة · كليم · المكتبة), 15 px apart, all of them icons.
 */
import { MARQUM_TABS, setMarqumTab, useMarqumTab } from '../utils/marqumTab';
import quranBook from '../assets/brand/nav/quran-book.png';
import React from 'react';
import { Bookmark, Flashlight, Moon, Smartphone, Sun } from 'lucide-react';
import { sendQuranTool, useQuranTheme, type QuranTool } from '../utils/quranTools';
import { keepPlace, markPlaceSwitch } from '../utils/place';
import { openGuide } from './social/AanGuide';
import { canPreviewPhone, enterPhonePreview } from '../ui/phonePreview';
import { ShareLinkButton } from './ShareLinkButton';
import { ActiveTab, InputsSubTab, OutputsSubTab } from '../types';
// Lama (Dec 2026): her own lettering for every word of the bar
import nameMahfouz from '../assets/brand/nav/name-mahfouz.png';
import nameMarqum from '../assets/brand/nav/name-marqum.png';
import aanCircle from '../assets/brand/aan-circle.png';

/** Her lettering, drawn in the current text colour (so the open item and dark mode still tint it). */
const Art: React.FC<{ src: string; ratio: number; h: number }> = ({ src, ratio, h }) => (
  <span
    aria-hidden="true"
    className="block shrink-0 bg-current"
    style={{
      width: Math.round(ratio * h),
      height: h,
      WebkitMaskImage: `url(${src})`,
      maskImage: `url(${src})`,
      WebkitMaskRepeat: 'no-repeat',
      maskRepeat: 'no-repeat',
      WebkitMaskPosition: 'center',
      maskPosition: 'center',
      WebkitMaskSize: 'contain',
      maskSize: 'contain',
    }}
  />
);

type Page = 'library' | 'marqum' | 'soon';

/** Every word at one height; the ratio is each trimmed image's width ÷ height. */
const WORD_H = 18;
/** مساحة اسم الصفحة واحدة لكل الصفحات (بعرض أطول اسم)، فلا تتحرك الأيقونات بجانبه */
const NAME_W = Math.round((348 / 96) * WORD_H);
const MARK_H = 16;

/** A page with no lettering is named in the app's own font. */
const NAMES: Record<Page, { src?: string; ratio?: number; label: string }> = {
  library: { src: nameMahfouz, ratio: 348 / 96, label: 'محفوظ' },
  marqum: { src: nameMarqum, ratio: 269 / 96, label: 'مرقوم' },
  soon: { label: 'قريباً' },
};

/** Her own drawing (Dec 2026) of the three page marks, all on one 840×300 sheet; x and w are each mark's part of it. */
const MARKS: Array<{ id: Page; x: number; w: number; label: string; bars: React.ReactNode }> = [
  { id: 'library', x: 580, w: 224, label: 'محفوظ', bars: <><rect x="580" y="50" width="40" height="200" rx="8" /><rect x="645" y="50" width="40" height="200" rx="8" /><rect x="710" y="50" width="40" height="200" rx="8" transform="rotate(-16 710 50)" /></> },
  { id: 'marqum', x: 335, w: 170, label: 'مرقوم', bars: <><rect x="335" y="50" width="40" height="200" rx="8" /><rect x="400" y="95" width="40" height="155" rx="8" /><rect x="465" y="140" width="40" height="110" rx="8" /></> },
  { id: 'soon', x: 60, w: 200, label: 'قريباً', bars: <><rect x="60" y="55" width="200" height="40" rx="8" /><rect x="60" y="130" width="200" height="40" rx="8" /><rect x="60" y="205" width="200" height="40" rx="8" /></> },
];

/** Lama (Dec 2026): أيقونة السبحة كما أرسلتها: حبّاتها وشرّابتها والصوت على جانبيها */
const Misbaha = () => (
  <svg viewBox="1242 2962 1093 903" width="31" height="26" fill="currentColor" aria-hidden="true">
    <path d="M1737 3019C1737 2987.52 1762.3 2962 1793.5 2962 1824.7 2962 1850 2987.52 1850 3019 1850 3050.48 1824.7 3076 1793.5 3076 1762.3 3076 1737 3050.48 1737 3019Z" />
    <path d="M1844 3056C1844 3024.52 1869.3 2999 1900.5 2999 1931.7 2999 1957 3024.52 1957 3056 1957 3087.48 1931.7 3113 1900.5 3113 1869.3 3113 1844 3087.48 1844 3056Z" />
    <path d="M1904 3152.5C1904 3121.3 1929.3 3096 1960.5 3096 1991.7 3096 2017 3121.3 2017 3152.5 2017 3183.7 1991.7 3209 1960.5 3209 1929.3 3209 1904 3183.7 1904 3152.5Z" />
    <path d="M1908 3265.5C1908 3234.3 1933.52 3209 1965 3209 1996.48 3209 2022 3234.3 2022 3265.5 2022 3296.7 1996.48 3322 1965 3322 1933.52 3322 1908 3296.7 1908 3265.5Z" />
    <path d="M1908 3378C1908 3346.52 1933.52 3321 1965 3321 1996.48 3321 2022 3346.52 2022 3378 2022 3409.48 1996.48 3435 1965 3435 1933.52 3435 1908 3409.48 1908 3378Z" />
    <path d="M1893 3490.5C1893 3459.3 1918.52 3434 1950 3434 1981.48 3434 2007 3459.3 2007 3490.5 2007 3521.7 1981.48 3547 1950 3547 1918.52 3547 1893 3521.7 1893 3490.5Z" />
    <path d="M1815 3573C1815 3541.52 1840.52 3516 1872 3516 1903.48 3516 1929 3541.52 1929 3573 1929 3604.48 1903.48 3630 1872 3630 1840.52 3630 1815 3604.48 1815 3573Z" />
    <path d="M1658 3573C1658 3541.52 1683.3 3516 1714.5 3516 1745.7 3516 1771 3541.52 1771 3573 1771 3604.48 1745.7 3630 1714.5 3630 1683.3 3630 1658 3604.48 1658 3573Z" />
    <path d="M1580 3490.5C1580 3459.3 1605.3 3434 1636.5 3434 1667.7 3434 1693 3459.3 1693 3490.5 1693 3521.7 1667.7 3547 1636.5 3547 1605.3 3547 1580 3521.7 1580 3490.5Z" />
    <path d="M1565 3378C1565 3346.52 1590.3 3321 1621.5 3321 1652.7 3321 1678 3346.52 1678 3378 1678 3409.48 1652.7 3435 1621.5 3435 1590.3 3435 1565 3409.48 1565 3378Z" />
    <path d="M1565 3265.5C1565 3234.3 1590.3 3209 1621.5 3209 1652.7 3209 1678 3234.3 1678 3265.5 1678 3296.7 1652.7 3322 1621.5 3322 1590.3 3322 1565 3296.7 1565 3265.5Z" />
    <path d="M1569 3152.5C1569 3121.3 1594.3 3096 1625.5 3096 1656.7 3096 1682 3121.3 1682 3152.5 1682 3183.7 1656.7 3209 1625.5 3209 1594.3 3209 1569 3183.7 1569 3152.5Z" />
    <path d="M1629 3056C1629 3024.52 1654.52 2999 1686 2999 1717.48 2999 1743 3024.52 1743 3056 1743 3087.48 1717.48 3113 1686 3113 1654.52 3113 1629 3087.48 1629 3056Z" />
    <path d="M1765 3603.5C1765 3586.66 1778.43 3573 1795 3573 1811.57 3573 1825 3586.66 1825 3603.5 1825 3620.34 1811.57 3634 1795 3634 1778.43 3634 1765 3620.34 1765 3603.5Z" />
    <path d="M2110.5 3151.5C2174.5 3253.37 2174.5 3382.63 2110.5 3484.5" fill="none" stroke="currentColor" strokeWidth="44.6875" strokeLinecap="round" />
    <path d="M2186.5 3028.5C2311.83 3200.81 2311.83 3434.19 2186.5 3606.5" fill="none" stroke="currentColor" strokeWidth="44.6875" strokeLinecap="round" />
    <path d="M1722 3865 1757.18 3715 1832.82 3715 1868 3865Z" />
    <path d="M1787 3604.67C1787 3603.19 1788.19 3602 1789.67 3602L1800.33 3602C1801.81 3602 1803 3603.19 1803 3604.67L1803 3806.33C1803 3807.81 1801.81 3809 1800.33 3809L1789.67 3809C1788.19 3809 1787 3807.81 1787 3806.33Z" />
    <path d="M0 0C62.667 101.871 62.667 231.131 0 333.001" fill="none" stroke="currentColor" strokeWidth="44.6875" strokeLinecap="round" transform="matrix(-1 0 0 1 1465.5 3151.5)" />
    <path d="M0 0C125.334 172.308 125.334 405.692 0 578" fill="none" stroke="currentColor" strokeWidth="44.6875" strokeLinecap="round" transform="matrix(-1 0 0 1 1390.5 3028.5)" />
  </svg>
);

/** Lama (Dec 2026): القرآن is the closed mushaf she sent; the others are line icons —
 *  ذكر فلو is her stacked files with their name tabs, كليم the mushaf with the voice arcs on both sides. */
export function SectionIcon({ id }: { id: 'ayah_flow' | 'quran' | 'misbaha' | 'voice_quran' }) {
  if (id === 'quran') {
    const mask = `url(${quranBook}) center / contain no-repeat`;
    return <span aria-hidden="true" className="block" style={{ width: 21, height: 28, backgroundColor: 'currentColor', WebkitMask: mask, mask }} />;
  }
  if (id === 'misbaha') return <Misbaha />;
  if (id === 'voice_quran') {
    // المصحف وعن يمينه ويساره أقواس الصوت
    const mask = `url(${quranBook}) center / contain no-repeat`;
    return (
      <span aria-hidden="true" className="relative block" style={{ width: 40, height: 28 }}>
        <svg viewBox="0 0 44 28" width="40" height="28" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="absolute inset-0">
          <path d="M34.5 8C37 11.5 37 16.5 34.5 20M38.5 4C43.5 10.5 43.5 17.5 38.5 24M9.5 8C7 11.5 7 16.5 9.5 20M5.5 4C.5 10.5.5 17.5 5.5 24" />
        </svg>
        <span className="absolute top-0" style={{ left: 10.5, width: 19, height: 28, backgroundColor: 'currentColor', WebkitMask: mask, mask }} />
      </span>
    );
  }
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {id === 'ayah_flow' ? (
        <path d="M3.5 20.5V13h8.2l2.3-2.6h6.5v10.1zM5 9.6h5.6L12.9 7H19M6.6 6.2h3.2L12 3.7h5.4" />
      ) : null}
    </svg>
  );
}

type LibraryPick = 'ayah_flow' | 'quran' | 'voice_quran' | 'misbaha' | 'voice_misbaha' | 'dhikr';
const LIBRARY_SECTIONS: Array<{ id: 'ayah_flow' | 'quran' | 'misbaha' | 'voice_quran'; label: string }> = [
  { id: 'quran', label: 'القرآن' },
  { id: 'misbaha', label: 'السبحة' },
  { id: 'voice_quran', label: 'كليم — التسميع' },
];

interface RaqimNavPillProps {
  activeTab: ActiveTab;
  outputsSubTab: OutputsSubTab;
  inputsSubTab?: InputsSubTab;
  onSelectMarqum: () => void;
  onSelectSoon: () => void;
  onSelectLibrary: () => void;
  /** Open one of the library's sections. */
  onSelectLibrarySection?: (section: LibraryPick) => void;
  isImmersive: boolean;
}

export const RaqimNavPill: React.FC<RaqimNavPillProps> = ({
  activeTab,
  outputsSubTab,
  inputsSubTab,
  onSelectMarqum,
  onSelectSoon,
  onSelectLibrary,
  onSelectLibrarySection,
  isImmersive,
}) => {
  const marqumTab = useMarqumTab();
  const quranTheme = useQuranTheme();
  if (isImmersive) return null;

  const page: Page =
    activeTab === 'inputs' ? 'library' : outputsSubTab === 'calendar' ? 'soon' : 'marqum';
  const go: Record<Page, () => void> = { library: onSelectLibrary, marqum: onSelectMarqum, soon: onSelectSoon };
  const name = NAMES[page];
  const btn =
    'relative flex items-center justify-center cursor-pointer transition-opacity hover:opacity-70 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#13501B]/40 rounded-md';

  return (
    <nav
      dir="rtl"
      aria-label="التنقل الرئيسي"
      className="raqim-topbar frost-dark fixed top-1 right-2 z-50 h-[46px] rounded-full flex items-center ps-1 pe-2 max-w-[calc(100vw-16px)] overflow-x-auto [&>*]:shrink-0 [scrollbar-width:none]"
    >
      {/* 1. The «آن» circle */}
      <img src={aanCircle} alt="آن" className="w-[38px] h-[38px] rounded-full object-cover shrink-0" draggable={false} />

      {/* 2. 20 px, then the pages: the open page's name and the three marks */}
      {/* on a phone the three marks sit above the page's name */}
      <span className="raqim-pages flex items-center">
      <span role="heading" aria-level={1} aria-label={name.label} className="ms-5 shrink-0 flex items-center justify-center text-[#4D553F] dark:text-[#A9B88F]" style={{ width: NAME_W, height: WORD_H }}>
        {/* اسم الصفحة يفتح شرحها */}
        {name.src ? <button type="button" onClick={() => openGuide(page === 'marqum' ? 'marqum' : undefined)} aria-label={`شرح ${name.label}`} title={`شرح ${name.label}`} className={`${btn} before:absolute before:-inset-3 before:content-['']`}><Art src={name.src} ratio={name.ratio!} h={WORD_H} /></button> : <span className="text-[15px] font-bold leading-none whitespace-nowrap">{name.label}</span>}
      </span>
      <span className="ms-4 flex items-center gap-8">
        {MARKS.map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={go[m.id]}
            aria-label={m.label}
            aria-current={page === m.id ? 'page' : undefined}
            title={m.label}
            className={`${btn} h-[34px] px-1 text-[#3A3A3A] dark:text-[#EAE4DA]`}
          >
            <svg viewBox={`${m.x} 38 ${m.w} 213`} height={MARK_H} width={(MARK_H * m.w) / 213} fill="currentColor" aria-hidden="true">{m.bars}</svg>
            {page === m.id && (
              <span aria-hidden="true" className="absolute bottom-0 inset-x-0 h-[2px] rounded-[1px] bg-[#13501B] dark:bg-[#8FC79D]" />
            )}
          </button>
        ))}
      </span>
      </span>

      {/* 3. A second, smaller frosted layer with the open page's sections */}
      {page === 'library' && (
        <span className="frost-dark ms-4 h-[34px] rounded-full flex items-center gap-[15px] px-3.5">
          {LIBRARY_SECTIONS.map((s) => {
            const on =
              (s.id === 'quran' && inputsSubTab === 'quran') ||
              (s.id === 'voice_quran' && inputsSubTab === 'kaleem') ||
              (s.id === 'misbaha' && inputsSubTab === 'misbaha');
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => onSelectLibrarySection?.(s.id)}
                aria-label={s.label}
                aria-pressed={on}
                title={s.label}
                className={`${btn} h-[30px] ${on ? 'text-[#1A1917] dark:text-[#F3EFE6]' : 'text-[#5C5C5C] dark:text-[#CFC8BC]'}`}
              >
                <SectionIcon id={s.id} />
              </button>
            );
          })}
        </span>
      )}

      {/* على صفحة القرآن: أزرار الخط والعلامة والإضاءة (على الجوال لها شريطها) */}
      {page === 'library' && inputsSubTab === 'quran' && (
        <span className="frost-dark ms-2 h-[34px] rounded-full flex max-md:hidden items-center gap-0.5 px-2">
          {([
            ['bigger', 'تكبير الخط', 'أ+'],
            ['smaller', 'تصغير الخط', 'أ−'],
            ['bookmark', 'علامة الوقف', <Bookmark size={15} />],
            ['paper', 'الوضع النهاري', <Sun size={15} />],
            ['mono', 'الكشّاف', <Flashlight size={15} />],
            ['dark', 'الوضع الليلي', <Moon size={15} />],
          ] as Array<[QuranTool, string, React.ReactNode]>).map(([cmd, label, icon]) => {
            const mode = cmd === 'paper' || cmd === 'mono' || cmd === 'dark';
            return (
              <button key={cmd} type="button" aria-label={label} title={label} aria-pressed={mode ? quranTheme === cmd : undefined}
                onClick={() => sendQuranTool(cmd)}
                className={`${btn} w-7 h-7 !rounded-full text-[12px] font-bold text-[#1A1917] dark:text-[#F3EFE6] ${mode && quranTheme === cmd ? 'bg-white/25' : ''}`}>
                {icon}
              </button>
            );
          })}
        </span>
      )}

      {/* على الجوال: أيقونتا القرآن والمسبحة لصفحتي مرقوم تحت مع الشريط */}
      {page === 'marqum' && (
        <span className="marqum-tabs frost-dark hidden max-md:flex items-center">
          {MARQUM_TABS.map(([id, label, icon]) => (
            <button key={id} type="button" aria-label={label} title={label} aria-pressed={marqumTab === id} onClick={() => setMarqumTab(id)}
              className={`${btn} h-[34px] w-[40px] ${marqumTab === id ? '!bg-[#dff5e7]' : ''}`}>
              <SectionIcon id={icon} />
            </button>
          ))}
        </span>
      )}

      {/* الجوال: تحديث الصفحة في الركن اليسار، ويُفتح القسم نفسه بعدها. لونه في الرسم نفسه لأن الشريط يسوّد أيقوناته */}
      <button type="button" aria-label="تحديث الصفحة" title="تحديث الصفحة" onClick={() => { keepPlace('refresh', true); markPlaceSwitch(); window.location.reload(); }}
        className="md:hidden absolute left-1 top-1.5 w-[26px] h-11 grid place-items-center cursor-pointer">
        {/* ورقة داخلها سهم التحديث */}
        <svg viewBox="0 0 24 28" width="23" height="27" fill="none" stroke="#C9A227" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M4 2h11l6 6v16a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z" />
          <path d="M15 2v6h6" />
          <path d="M15.8 17.5a4.6 4.6 0 1 1-1.5-3.4" />
          <path d="M15.2 10.9v3.6h-3.6" />
        </svg>
      </button>

      {/* المشاركة: على الشاشة الأكبر هنا، وعلى الجوال في شريط المصحف */}
      <ShareLinkButton className={`${btn} max-md:!hidden ms-3 h-[34px] w-[30px] text-[#3A3A3A] dark:text-[#EAE4DA]`} />

      {canPreviewPhone() && (
        <button
          type="button"
          onClick={enterPhonePreview}
          aria-label="وضعية الجوال"
          title="وضعية الجوال"
          className={`${btn} ms-3 h-[34px] w-[30px] text-[#3A3A3A] dark:text-[#EAE4DA]`}
        >
          <Smartphone size={18} aria-hidden="true" />
        </button>
      )}
      {/* بريد لمى في أسفل الشريط السفلي بالجوال: النقر ينسخه ويفتح صفحتها */}
      <a
        href="https://lama-alkalbi-portfolio.web.app/#about"
        target="_blank"
        rel="noopener noreferrer"
        dir="ltr"
        onClick={() => { navigator.clipboard?.writeText('lama.alkalbi@outlook.sa').catch(() => {}); }}
        className="md:hidden absolute bottom-1.5 left-1/2 -translate-x-1/2 px-3 py-0.5 text-[7px] leading-none whitespace-nowrap"
      >
        lama.alkalbi@outlook.sa
      </a>
    </nav>
  );
};

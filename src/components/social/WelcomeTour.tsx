/**
 * The pages after the welcome card, at the same size and in the same look as Lama's welcome frame
 * (1986 × 1404): three pages about Raqim's three parts, then two pages of the user guide. The six
 * pills at the bottom sit exactly where the frame draws them; page 1 is the welcome card itself.
 */
import React, { useEffect, useRef } from 'react';
import {
  Bell, Camera, ChevronDown, Columns2, Eraser, FileUp, Hand, Heart, House, ImagePlus, LayoutGrid, Lightbulb, Link2, ListChecks,
  Maximize2, Mic, NotebookPen, Pen, Plus, Presentation, SlidersHorizontal, SquareDashed, Sun, Type, Undo2, Users, ZoomIn,
} from 'lucide-react';
import markSahifa from '../../assets/brand/nav/mark-sahifa.svg';
import markMarqum from '../../assets/brand/nav/mark-marqum.svg';
import markLibrary from '../../assets/brand/nav/mark-library.svg';
import nameSahifa from '../../assets/brand/nav/name-sahifa.svg';
import nameMarqum from '../../assets/brand/nav/name-marqum.svg';
import slide3 from '../../assets/brand/tour-3-library.webp';

/** Pages Lama designed as whole images: shown exactly as they are, with only the pills and the dash live. */
const SLIDES: Record<number, string> = { 3: slide3 };

export const FRAME_W = 1986;
export const FRAME_H = 1404;
export const GREEN = '#1E5A2A';
const PILL = '#00FF8F';
export const TOUR_PAGES = 5;

/** A box in the frame's pixels, as percentages. */
export const box = (x0: number, y0: number, x1: number, y1: number): React.CSSProperties => ({
  left: `${(x0 / FRAME_W) * 100}%`, top: `${(y0 / FRAME_H) * 100}%`,
  width: `${((x1 - x0) / FRAME_W) * 100}%`, height: `${((y1 - y0) / FRAME_H) * 100}%`,
});
/** A single-colour SVG drawn in any colour. */
export const Mark = ({ src, color = GREEN, style }: { src: string; color?: string; style?: React.CSSProperties }) => {
  // quoted: the build inlines the SVGs as data URLs, whose characters would break an unquoted url()
  const url = `url("${src.replace(/"/g, '%22')}") center/contain no-repeat`;
  return <span aria-hidden="true" style={{ display: 'block', background: color, WebkitMask: url, mask: url, ...style }} />;
};

/** The six pills, right to left (page 1 is the rightmost), where the frame draws them. */
const PILLS: Array<[number, number]> = [[1173, 1227], [1087, 1141], [1005, 1059], [923, 977], [841, 894]];
export function Pills({ page, onPage }: { page: number; onPage: (p: number) => void }) {
  return <>{/* the frame draws six pills; the sixth is covered: the guide is one scrolling page */}
    <span aria-hidden="true" className="absolute bg-white" style={box(752, 1344, 820, 1372)} />
    {PILLS.map(([x0, x1], i) =>
    <button key={i} type="button" aria-label={`الصفحة ${i + 1} من ${TOUR_PAGES}`} aria-current={page === i + 1 ? 'step' : undefined}
      onClick={() => onPage(i + 1)} className="absolute cursor-pointer rounded-full"
      style={{ ...box(x0, 1349, x1, 1367), border: `0.13cqw solid ${page === i + 1 ? PILL : '#9b9b9b'}`, background: '#fff' }} />)}</>;
}

/** The marks across the top right, as on the welcome frame; the dash closes. */
export const TOP_MARKS: Array<{ id: 'sahifa' | 'stats' | 'library'; label: string; src: string; box: [number, number, number, number] }> = [
  { id: 'sahifa', label: 'مسطور', src: markSahifa, box: [1636, 32, 1680, 84] },
  { id: 'stats', label: 'مرقوم', src: markMarqum, box: [1718, 32, 1760, 84] },
  { id: 'library', label: 'محفوظ', src: markLibrary, box: [1796, 32, 1845, 84] },
];

type Intro = { mark: string; name: string; title: string; lead: string; sections: [string, string][] };
const INTROS: Intro[] = [
  { mark: markMarqum, name: nameMarqum, title: 'مرقوم', lead: 'يسجّل وردك تلقائيًا ويحلّله، فتعرفين أين وصلتِ ومتى تختمين.',
    sections: [['تصنيف الخطط', 'ختم القرآن • التحصين • الاستغفار'],
      ['تحليل السلوك والتنبؤ', 'نمط النشاط الزمني • نقاط الذروة والانقطاع • مؤشرات الالتزام • مناطق النمو والتراجع'],
      ['التسجيل التلقائي', 'المنجز والمتبقي نسبة وعددًا • متوسط مدة الصفحة • متوسط القراءة اليومية • سجل النشاط الكامل']] },
  { mark: markLibrary, name: '', title: 'محفوظ', lead: 'المصحف والأذكار والأدعية، مع استيراد ذكي وتسميع بالصوت.',
    sections: [['الاستيراد الذكي', 'لقطات الشاشة تتحول إلى نصوص مصنّفة: دعاء، آية، سورة، ذكر، ملاحظات'],
      ['التحقق', 'المراجع والمطابقة مع القرآن، والربط بأصوات القرّاء'],
      ['ذكر فلو وكليم (التسميع)', 'تكرار بصوت قارئ تختارينه • القراءة بالإصبع كلمة كلمة • التسميع بالصوت مع تقرير']] },
  { mark: markSahifa, name: nameSahifa, title: 'مسطور', lead: 'مكتبك: التقويم والدفتر والسبورة، ومساحة مذاكرة تشاركينها.',
    sections: [['المفكرة الرقمية', 'المخطط الزمني للمهام • مخطط جانت • التقويم الرقمي'],
      ['الملخصات', 'ملف PDF ودفتر جنب بعض أو تحت بعض • تحديد ورسم وقص صور'],
      ['المشاركة', 'دفتر مشترك وسبورة مع صديقاتك • صلاحية تعديل أو اطلاع • تعديلات مباشرة']] },
];

type Row = [React.ReactNode, string, string];
const ic = (I: React.ComponentType<{ size?: number | string; strokeWidth?: number }>) => <I size="100%" strokeWidth={2} />;
const mk = (src: string) => <Mark src={src} color="#fff" style={{ width: '100%', height: '100%' }} />;
const GUIDE: { title: string; rows: Row[] }[] = [
  { title: 'التنقل', rows: [
    [mk(markSahifa), 'مسطور', 'المكتب ثلاثي الأبعاد: التقويم والدفتر والسبورة وكتب المكتب'],
    [mk(markMarqum), 'مرقوم', 'لوحة الأرقام: تقدّم الختمة والسرعة والتوقع والروتين'],
    [mk(markLibrary), 'محفوظ', 'المصحف وذكر فلو والمسبحة وكليم'],
    [ic(ChevronDown), 'التنظيم', 'أجندة أو مخطط جديد، وحدث، وعلامة — اسحبيها إلى المكتب'],
    [ic(ChevronDown), 'التدوين', 'نص جديد، ومذكرة لاصقة، ورسم'],
    [ic(ChevronDown), 'إضافات', 'متصفح أجسام المكتب: الدفاتر والتقويم والصور والأقلام والمجسمات'],
  ] },
  { title: 'الشريط الأيسر', rows: [
    [ic(Bell), 'التنبيهات', 'رسائل الأصدقاء وطلبات المشاركة'],
    [ic(Users), 'الملخصات والمشاركة', 'ملخص من PDF أو دفتر مشترك مع صديقاتك'],
    [ic(SlidersHorizontal), 'إعدادات التطبيق', 'الحساب والمظهر، ومنها «دليل الاستخدام»'],
    [ic(Type), 'خط المحتوى', 'خط الكتابة في مسطور، أو خط ترفعينه'],
    [ic(Lightbulb), 'إضاءة الغرفة', 'حالات الضوء الجاهزة'],
    [ic(Maximize2), 'ملء الشاشة', 'التطبيق على كامل الشاشة، والقفل يبقيه كذلك'],
    [ic(Undo2), 'تراجع', 'يلغي آخر تعديل'],
    [ic(Plus), 'تسجيل قراءة يدوية', 'ورد قرأتِه خارج التطبيق بالصفحات أو السور'],
    [ic(LayoutGrid), 'دائرة العناصر', 'أدوات مسطور في دائرة واحدة'],
  ] },
  { title: 'المكتب (الشريط الأيمن)', rows: [
    [ic(House), 'الرئيسية', 'منظر دفتر المكتب والتقويم'],
    [ic(Presentation), 'السبورة', 'ملاحظات وصور وتخطيطات على السبورة'],
    [ic(NotebookPen), 'الدفتر', 'الكاميرا إلى دفتر المكتب'],
    [ic(Camera), 'محطات الكاميرا', 'احفظي زاوية وارجعي لها بضغطة'],
    [ic(Sun), 'الضوء', 'ضوء النافذة ولون السماء'],
  ] },
  { title: 'الملخص والدفتر المشترك', rows: [
    [ic(FileUp), 'استيراد PDF', 'افتحي ملف الدرس بجانب دفترك'],
    [ic(Columns2), 'جنب بعض / تحت بعض', 'ترتيب الملف والدفتر'],
    [ic(Link2), 'تحريك معًا', 'الكتاب والدفتر يتحركان معًا'],
    [ic(SquareDashed), 'التحديد', 'جزء من الملف يُنقل إلى الدفتر صورةً'],
    [ic(Pen), 'القلم', 'رسم وكتابة بخط اليد بخمسة ألوان'],
    [ic(Eraser), 'الممحاة', 'تمسح خطًا أو عنصرًا'],
    [ic(Type), 'النص', 'انقري على الصفحة واكتبي'],
    [ic(ImagePlus), 'صورة وقص', 'أضيفي صورة وقصّي ما تحتاجين'],
    [ic(Users), 'المشاركة', 'أضيفي صديقاتك بصلاحية تعديل أو اطلاع، والتعديلات تظهر مباشرة'],
  ] },
  { title: 'قارئ المصحف', rows: [
    [ic(ListChecks), 'تحديد آيات', 'تسجيل آيات بعينها قراءةً'],
    [ic(Hand), 'بالإصبع', 'أول لمسة تحدد البداية، ثم تظهر كلمة كلمة للأمام'],
    [ic(Mic), 'تسميع بالصوت', 'تظهر الكلمة حين تقولينها، ويكمل القارئ بعد خمس ثوانٍ، ثم تقرير'],
    [ic(Heart), 'المفضلة', 'حفظ السورة في المفضلة'],
    [ic(ZoomIn), 'تكبير وتصغير', 'مع بقاء أسطر مصحف المدينة'],
  ] },
];

export function WelcomeTour({ page, onPage, onClose, banner }: {
  page: number; onPage: (p: number) => void; onClose: () => void; banner?: React.ReactNode;
}) {
  const touch = useRef(0);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') onPage(Math.min(TOUR_PAGES, page + 1));
      else if (e.key === 'ArrowRight') onPage(Math.max(1, page - 1));
      else if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [page, onPage, onClose]);
  const slide = SLIDES[page];
  const intro = !slide && page >= 2 && page <= 4 ? INTROS[page - 2] : null;
  const guide = page === 5;
  return <div className="relative h-full w-full" onTouchStart={(e) => { touch.current = e.touches[0].clientX; }}
    onTouchEnd={(e) => { const d = e.changedTouches[0].clientX - touch.current; if (Math.abs(d) > 40) onPage(Math.max(1, Math.min(TOUR_PAGES, page + (d > 0 ? 1 : -1)))); }}>
    {slide && <img src={slide} alt="" draggable={false} className="pointer-events-none absolute inset-0 h-full w-full" style={{ filter: 'drop-shadow(0 18px 40px rgba(0,0,0,0.25))' }} />}
    {!slide && <>
    {/* card: grey with the white panel on the left, as on the frame */}
    <div className="absolute inset-0 overflow-hidden bg-[#F2F2F2]" style={{ borderRadius: '4cqw', boxShadow: '0 18px 40px rgba(0,0,0,.25)' }}>
      <div className="absolute bg-white" style={{ ...box(0, 0, 1027, 1404), borderTopRightRadius: '5cqw', borderBottomRightRadius: '5cqw' }} />
    </div>

    {TOP_MARKS.map((m) => <span key={m.id} className="absolute" style={box(...m.box)}><Mark src={m.src} style={{ width: '100%', height: '100%' }} /></span>)}
    </>}
    <button type="button" aria-label="إغلاق ودخول آن" onClick={onClose} className="absolute cursor-pointer rounded hover:bg-black/5" style={box(1862, 36, 1916, 88)}>
      {!slide && <span className="absolute left-[10%] right-[10%] top-1/2 -translate-y-1/2 rounded-sm" style={{ height: '0.32cqw', background: GREEN }} />}
    </button>

    {intro && <>
      <div className="absolute flex flex-col items-center justify-center" style={{ ...box(110, 160, 920, 1260), gap: '4cqw' }}>
        <Mark src={intro.mark} color="#2b2b2b" style={{ width: '14cqw', height: '16cqw' }} />
        {intro.name
          ? <Mark src={intro.name} color="#2b2b2b" style={{ width: '24cqw', height: '9cqw' }} />
          : <span dir="rtl" className="text-[#2b2b2b] leading-none" style={{ fontFamily: "'Raqim Ghafoori', 'KFGQPC Uthmanic Script HAFS', serif", fontSize: '7cqw' }}>{intro.title}</span>}
        <p className="text-center text-[#5e584f]" style={{ fontSize: '1.45cqw', lineHeight: 1.7, maxWidth: '32cqw' }}>{intro.lead}</p>
      </div>
      <div className="absolute flex flex-col justify-center text-right" dir="rtl" style={{ ...box(1150, 170, 1850, 1290), gap: '3cqw' }}>
        {banner}
        <h2 className="font-alexandria font-bold" style={{ fontSize: '2.6cqw', color: GREEN }}>{intro.title}</h2>
        {intro.sections.map(([h, t]) => <section key={h}>
          <h3 className="font-bold text-[#1a1917]" style={{ fontSize: '1.6cqw', marginBottom: '.6cqw' }}>{h}</h3>
          <p className="text-[#5e584f]" style={{ fontSize: '1.3cqw', lineHeight: 1.75 }}>{t}</p>
        </section>)}
      </div>
    </>}

    {guide && <>
      <div className="absolute flex flex-col justify-center text-right" dir="rtl" style={{ ...box(110, 200, 920, 1240), gap: '2cqw' }}>
        <h2 className="font-alexandria font-bold" style={{ fontSize: '2.9cqw', color: GREEN, lineHeight: 1.3 }}>دليل الاستخدام</h2>
        <p className="text-[#5e584f]" style={{ fontSize: '1.35cqw', lineHeight: 1.7 }}>كل أيقونة في آن واسمها وما تفعله. مرّري للأسفل.</p>
        <p className="text-[#8a8378]" style={{ fontSize: '1.05cqw', lineHeight: 1.8 }}>تفتحين هذا الدليل من جديد من «إعدادات التطبيق» ← «دليل الاستخدام».</p>
      </div>
      <div className="absolute overflow-y-auto overscroll-contain text-right" dir="rtl" tabIndex={0} aria-label="دليل الاستخدام"
        style={{ ...box(1110, 120, 1890, 1300), paddingInlineStart: '0.6cqw', scrollbarWidth: 'thin' }}>
        {GUIDE.map((g) => <section key={g.title} style={{ marginBottom: '1.6cqw' }}>
          <h3 className="sticky top-0 bg-[#F2F2F2] font-bold" style={{ fontSize: '1.15cqw', color: GREEN, padding: '.5cqw 0' }}>{g.title}</h3>
          <ul>{g.rows.map(([icon, name, what]) => <li key={g.title + name} className="flex items-center border-b border-black/[.06]" style={{ gap: '1cqw', padding: '.55cqw 0' }}>
            <span className="grid shrink-0 place-items-center text-white" style={{ width: '2.5cqw', height: '2.5cqw', borderRadius: '.7cqw', background: '#211d19', padding: '.6cqw' }}>{icon}</span>
            <b className="shrink-0 text-[#1a1917]" style={{ fontSize: '1cqw', width: '11cqw' }}>{name}</b>
            <span className="min-w-0 text-[#5e584f]" style={{ fontSize: '.95cqw', lineHeight: 1.6 }}>{what}</span>
          </li>)}</ul>
        </section>)}
      </div>
    </>}

    {!slide && <button type="button" disabled={page >= TOUR_PAGES} aria-label="التالي" onClick={() => onPage(page + 1)}
      className="absolute cursor-pointer rounded-full font-alexandria font-semibold text-white disabled:opacity-30" style={{ ...box(1560, 1320, 1830, 1384), background: GREEN, fontSize: '1.25cqw' }}>
      {page >= TOUR_PAGES ? 'انتهى الدليل' : 'التالي'}
    </button>}
    {page >= TOUR_PAGES && <button type="button" onClick={onClose} className="absolute cursor-pointer rounded-full border font-alexandria font-semibold"
      style={{ ...box(1260, 1320, 1530, 1384), borderColor: GREEN, color: GREEN, fontSize: '1.25cqw' }}>ادخلي آن</button>}
    <Pills page={page} onPage={onPage} />
  </div>;
}

import React, { useEffect, useState } from 'react';
import { KaleemNote } from '../types/quran';
import { MushafBookmark } from './BookmarkPopover';
import { toArabicDigits } from '../data/surahs';
import { KaleemRecitationPanel } from './KaleemRecitationPanel';
import { VoiceSabhahPanel } from './VoiceSabhahPanel';
import { BookOpen, Feather, Fingerprint, Mic, Plus, Trash2, X } from 'lucide-react';

export interface KaleemDraftAnchor {
  title?: string;
  linkedLabel: string;
  linkedText: string;
  linkedPageNumber?: number;
}

export type KaleemMode = 'recitation' | 'voice_sabhah' | 'notes';

interface KaleemViewProps {
  currentQuranPage: number;
  initialMode?: KaleemMode;
  activeSabhahText?: string;
  activeSabhahTarget?: number;
  totalDailyTasbih: number;
  onRecordTasbih: (linkedDhikrId?: string, target?: number) => void;
  notes: KaleemNote[];
  bookmarks: MushafBookmark[];
  incomingAnchor: KaleemDraftAnchor | null;
  onClearIncomingAnchor: () => void;
  onAddNote: (note: Omit<KaleemNote, 'id' | 'createdAt'>) => void;
  onDeleteNote: (id: string) => void;
  onOpenQuranPage: (pageNumber: number) => void;
  onSaveAsDhikr: (payload: { title: string; text: string; source: string }) => void;
}

export const KaleemView: React.FC<KaleemViewProps> = ({
  currentQuranPage,
  initialMode = 'recitation',
  activeSabhahText,
  activeSabhahTarget,
  totalDailyTasbih,
  onRecordTasbih,
  notes,
  bookmarks,
  incomingAnchor,
  onClearIncomingAnchor,
  onAddNote,
  onDeleteNote,
  onOpenQuranPage,
  onSaveAsDhikr,
}) => {
  const [mode, setMode] = useState<KaleemMode>(initialMode);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [anchor, setAnchor] = useState<KaleemDraftAnchor | null>(incomingAnchor);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    if (incomingAnchor) {
      setAnchor(incomingAnchor);
      if (incomingAnchor.title) {
        setTitle(incomingAnchor.title);
      }
      setMode('notes');
    }
  }, [incomingAnchor]);

  const handleSubmitNote = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanBody = body.trim();
    if (!cleanBody) return;
    onAddNote({
      title: title.trim() || 'مناجاة وتدبر',
      body: cleanBody,
      linkedLabel: anchor?.linkedLabel,
      linkedText: anchor?.linkedText,
      linkedPageNumber: anchor?.linkedPageNumber,
    });
    setTitle('');
    setBody('');
    setAnchor(null);
    onClearIncomingAnchor();
  };

  const formatDate = (ts: number) => {
    try {
      return new Intl.DateTimeFormat('ar-SA', {
        month: 'short',
        day: 'numeric',
      }).format(new Date(ts));
    } catch {
      return '';
    }
  };

  return (
    <div className="flex-1 min-h-0 w-full overflow-hidden flex flex-col bg-[#EFE9DC] mono:bg-[#F3F3F3] dark:bg-[#11100D]">
      {/* Compact Kaleem Sub-Navigation Bar: التلاوة | المسبحة الصوتية | التدبر */}
      <div className="shrink-0 h-11 px-4 border-b border-[#DFD6C5] mono:border-neutral-200 dark:border-[#2B2620] bg-[#FAF7F0] mono:bg-white dark:bg-[#171512] flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <h1 className="font-surah text-lg font-bold text-[#1C1917] mono:text-black dark:text-[#F5EFE2] whitespace-nowrap">
            كليم
          </h1>
          <span aria-hidden="true" className="text-[#C8BCA6] dark:text-[#3A342B] hidden sm:inline">
            ·
          </span>
          <span className="text-[11px] text-[#7A6F5D] dark:text-[#9E9484] truncate hidden sm:inline">
            {mode === 'recitation'
              ? 'التلاوة الصوتية المباشرة · الإظهار التدريجي · القارئ المساعد والتقارير'
              : mode === 'voice_sabhah'
              ? 'المسبحة الصوتية · البصمة الصوتية للذكر (ID) واحتساب التكرار'
              : 'مساحة التدبر والمناجاة المرتبطة بالآيات'}
          </span>
        </div>

        <div
          role="tablist"
          aria-label="أقسام كليم"
          className="inline-flex items-center p-0.5 rounded-lg bg-[#EAE2D2] mono:bg-neutral-100 dark:bg-[#23201B] border border-[#D8CEBC] mono:border-neutral-200 dark:border-[#322D25] shrink-0"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'recitation'}
            onClick={() => setMode('recitation')}
            className={`h-7 px-3 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              mode === 'recitation'
                ? 'bg-[#FCF9F2] mono:bg-white dark:bg-[#14532D] text-[#14532D] mono:text-black dark:text-[#FCF9F2] shadow-xs'
                : 'text-[#5D5344] mono:text-neutral-600 dark:text-[#A39A8B]'
            }`}
          >
            <Mic className="w-3.5 h-3.5" />
            <span>التلاوة</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={mode === 'voice_sabhah'}
            onClick={() => setMode('voice_sabhah')}
            className={`h-7 px-3 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              mode === 'voice_sabhah'
                ? 'bg-[#FCF9F2] mono:bg-white dark:bg-[#14532D] text-[#14532D] mono:text-black dark:text-[#FCF9F2] shadow-xs'
                : 'text-[#5D5344] mono:text-neutral-600 dark:text-[#A39A8B]'
            }`}
          >
            <Fingerprint className="w-3.5 h-3.5" />
            <span>المسبحة الصوتية</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={mode === 'notes'}
            onClick={() => setMode('notes')}
            className={`h-7 px-3 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              mode === 'notes'
                ? 'bg-[#FCF9F2] mono:bg-white dark:bg-[#14532D] text-[#14532D] mono:text-black dark:text-[#FCF9F2] shadow-xs'
                : 'text-[#5D5344] mono:text-neutral-600 dark:text-[#A39A8B]'
            }`}
          >
            <Feather className="w-3.5 h-3.5" />
            <span>التدبّر</span>
          </button>
        </div>
      </div>

      {/* Active Kaleem Mode Content */}
      {mode === 'recitation' ? (
        <KaleemRecitationPanel
          currentQuranPage={currentQuranPage}
          bookmarks={bookmarks}
          onOpenQuranPage={onOpenQuranPage}
          onSaveAsDhikr={onSaveAsDhikr}
        />
      ) : mode === 'voice_sabhah' ? (
        <VoiceSabhahPanel
          initialPhraseText={activeSabhahText}
          initialPhraseTarget={activeSabhahTarget}
          totalDailyTasbih={totalDailyTasbih}
          onRecordTasbih={onRecordTasbih}
        />
      ) : (
        <div className="flex-1 min-h-0 w-full overflow-hidden flex flex-col md:flex-row">
          {/* Right Column: Quiet Contemplation & Dua Composer */}
          <section className="w-full md:w-[44%] lg:w-[40%] shrink-0 border-b md:border-b-0 md:border-l border-[#DFD6C5] mono:border-neutral-200 dark:border-[#2B2620] bg-[#FAF7F0] mono:bg-white dark:bg-[#171512] p-5 flex flex-col gap-4 overflow-y-auto">
            <form onSubmit={handleSubmitNote} className="space-y-3.5 flex-1 flex flex-col">
              {anchor ? (
                <div className="p-3 rounded-lg bg-[#F4EEE0] mono:bg-neutral-50 dark:bg-[#221F1A] border border-[#DFD6C5] mono:border-neutral-200 dark:border-[#322D25] space-y-1">
                  <div className="flex items-center justify-between gap-2 text-[11px] text-[#7A6F5D] mono:text-neutral-500 dark:text-[#9E9484]">
                    <span className="truncate font-medium">{anchor.linkedLabel}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setAnchor(null);
                        onClearIncomingAnchor();
                      }}
                      aria-label="إزالة الارتباط"
                      className="text-[#8A7F6E] hover:text-[#1C1917] dark:hover:text-[#F2ECE0] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <p className="font-quran text-sm leading-relaxed text-[#3D372E] mono:text-neutral-800 dark:text-[#DFD7C8] line-clamp-2">
                    {anchor.linkedText}
                  </p>
                </div>
              ) : bookmarks.length > 0 ? (
                <div className="space-y-1">
                  <label className="block text-[11px] text-[#7A6F5D] mono:text-neutral-500 dark:text-[#9E9484]">
                    ربط بعلامة من المصحف (اختياري)
                  </label>
                  <select
                    value=""
                    onChange={(e) => {
                      const found = bookmarks.find((b) => b.id === e.target.value);
                      if (found) {
                        setAnchor({
                          linkedLabel: `${found.surahName} · ص ${toArabicDigits(found.pageNumber)}`,
                          linkedText:
                            found.ayahText ||
                            `${found.surahName} — صفحة ${toArabicDigits(found.pageNumber)}`,
                          linkedPageNumber: found.pageNumber,
                        });
                      }
                    }}
                    className="w-full h-9 px-2.5 text-xs rounded-lg border border-[#D8CEBC] mono:border-neutral-300 dark:border-[#363028] bg-[#FFFDF8] mono:bg-white dark:bg-[#141210] text-[#1C1917] mono:text-black dark:text-[#F2ECE0]"
                  >
                    <option value="">اختر علامة محفوظة للربط...</option>
                    {bookmarks.map((bm) => (
                      <option key={bm.id} value={bm.id}>
                        {bm.surahName} — ص {toArabicDigits(bm.pageNumber)}
                        {bm.ayahNumber ? ` (آية ${toArabicDigits(bm.ayahNumber)})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}

              <div className="space-y-1">
                <label className="block text-[11px] text-[#7A6F5D] mono:text-neutral-500 dark:text-[#9E9484]">
                  عنوان الخاطرة أو الدعاء
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="مثال: وقفة مع آية، أو دعاء في القلب..."
                  className="w-full h-9 px-3 text-xs rounded-lg border border-[#D8CEBC] mono:border-neutral-300 dark:border-[#363028] bg-[#FFFDF8] mono:bg-white dark:bg-[#141210] text-[#1C1917] mono:text-black dark:text-[#F2ECE0] focus:outline-none focus:ring-2 focus:ring-[#14532D]/30"
                />
              </div>

              <div className="space-y-1 flex-1 flex flex-col">
                <label className="block text-[11px] text-[#7A6F5D] mono:text-neutral-500 dark:text-[#9E9484]">
                  النص
                </label>
                <textarea
                  required
                  rows={6}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  placeholder="اكتب ما وقر في قلبك من تدبر أو مناجاة..."
                  className="w-full flex-1 min-h-[130px] p-3 text-sm leading-relaxed rounded-lg border border-[#D8CEBC] mono:border-neutral-300 dark:border-[#363028] bg-[#FFFDF8] mono:bg-white dark:bg-[#141210] text-[#1C1917] mono:text-black dark:text-[#F2ECE0] focus:outline-none focus:ring-2 focus:ring-[#14532D]/30 resize-none"
                />
              </div>

              <button
                type="submit"
                className="w-full h-10 rounded-lg bg-[#14532D] hover:bg-[#104424] mono:bg-black mono:hover:bg-neutral-800 dark:bg-[#2E7D4F] text-[#FCF9F2] text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Feather className="w-3.5 h-3.5" />
                <span>حفظ في سجل كليم</span>
              </button>
            </form>
          </section>

          {/* Left Column: Saved Reflections & Duas Archive */}
          <main className="flex-1 min-w-0 min-h-0 mushaf-paper p-5 sm:p-7 overflow-y-auto">
            <div className="max-w-2xl mx-auto space-y-5">
              <div className="pb-3 border-b border-[#E6DEC9] mono:border-neutral-200 dark:border-[#2B2620] flex items-center justify-between text-xs text-[#7A6F5D] mono:text-neutral-500 dark:text-[#9E9484]">
                <span>المدونات المحفوظة</span>
                <span className="tabular-nums">{toArabicDigits(notes.length)} تدوينة</span>
              </div>

              {notes.length === 0 ? (
                <div className="py-16 text-center space-y-2">
                  <p className="font-surah text-xl text-[#4A4338] mono:text-neutral-700 dark:text-[#CFC7B8]">
                    مساحتك الهادئة للمناجاة وتدبر الآيات
                  </p>
                  <p className="text-xs text-[#8A7F6E] mono:text-neutral-500 dark:text-[#9E9484] max-w-sm mx-auto leading-relaxed">
                    اكتب خواطرك المرتبطة بالقرآن أو الأذكار، ويمكنك تحويل أي دعاء تكتبه هنا إلى بطاقة في «ذكر فلو».
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-[#E6DEC9] mono:divide-neutral-200 dark:divide-[#2B2620]">
                  {notes.map((note) => (
                    <article key={note.id} className="py-4 space-y-2.5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h2 className="font-surah text-lg font-bold text-[#1C1917] mono:text-black dark:text-[#F5EFE2]">
                            {note.title}
                          </h2>
                          <div className="text-[11px] text-[#7A6F5D] mono:text-neutral-500 dark:text-[#9E9484] flex items-center gap-2 mt-0.5">
                            <span>{formatDate(note.createdAt)}</span>
                            {note.linkedLabel && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>{note.linkedLabel}</span>
                              </>
                            )}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => onDeleteNote(note.id)}
                          aria-label="حذف التدوينة"
                          className="w-7 h-7 rounded flex items-center justify-center text-[#9A3412]/80 hover:bg-[#EFE8DA] dark:text-[#F87171] dark:hover:bg-[#26221C] cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {note.linkedText && (
                        <p className="font-quran text-sm leading-relaxed text-[#6E6352] mono:text-neutral-600 dark:text-[#A39A8B] py-1.5 px-3 rounded-md bg-[#F5EFE2]/70 mono:bg-neutral-50 dark:bg-[#221F1A]">
                          {note.linkedText}
                        </p>
                      )}

                      <p className="text-sm leading-loose text-[#2C2720] mono:text-neutral-800 dark:text-[#E7E0D2] whitespace-pre-wrap">
                        {note.body}
                      </p>

                      <div className="pt-1 flex items-center gap-3 text-[11px]">
                        <button
                          type="button"
                          onClick={() =>
                            onSaveAsDhikr({
                              title: note.title,
                              text: note.body,
                              source: note.linkedLabel ? `كليم · ${note.linkedLabel}` : 'مدوّن من كليم',
                            })
                          }
                          className="inline-flex items-center gap-1 font-medium text-[#14532D] mono:text-black dark:text-[#4ADE80] hover:underline cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                          <span>إضافة إلى ذكر فلو</span>
                        </button>

                        {note.linkedPageNumber && (
                          <button
                            type="button"
                            onClick={() => onOpenQuranPage(note.linkedPageNumber!)}
                            className="inline-flex items-center gap-1 text-[#7A6F5D] mono:text-neutral-600 dark:text-[#9E9484] hover:text-[#1C1917] dark:hover:text-[#F2ECE0] cursor-pointer"
                          >
                            <BookOpen className="w-3 h-3" />
                            <span>فتح ص {toArabicDigits(note.linkedPageNumber)} في المصحف</span>
                          </button>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>
          </main>
        </div>
      )}
    </div>
  );
};

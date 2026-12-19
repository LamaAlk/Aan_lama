import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Link2, Pin, Plus, Trash2, X } from 'lucide-react';
import type { WallBoardCard, WallBoardThread, WallCardColor } from '../types/sahifa';
import { WALL_CARD_PALETTE } from '../data/sahifaData';

interface WallBoardModalProps {
  isOpen: boolean;
  cards: WallBoardCard[];
  threads: WallBoardThread[];
  onClose: () => void;
  onAddCard: (card: Omit<WallBoardCard, 'id'>) => void;
  onUpdateCard: (cardId: string, patch: Partial<WallBoardCard>) => void;
  onDeleteCard: (cardId: string) => void;
  onToggleThread: (fromId: string, toId: string, color?: string) => void;
}

const PIN_OPTIONS: { id: WallBoardCard['pinColor']; label: string; dot: string }[] = [
  { id: 'brass', label: 'نحاسي', dot: 'bg-[#C9A356]' },
  { id: 'emerald', label: 'زمردي', dot: 'bg-[#1F5E39]' },
  { id: 'crimson', label: 'قرمزي', dot: 'bg-[#A63C33]' },
  { id: 'obsidian', label: 'فحمي', dot: 'bg-[#262522]' },
];

export const WallBoardModal: React.FC<WallBoardModalProps> = ({
  isOpen,
  cards,
  threads,
  onClose,
  onAddCard,
  onUpdateCard,
  onDeleteCard,
  onToggleThread,
}) => {
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [color, setColor] = useState<WallCardColor>('cream');
  const [pinColor, setPinColor] = useState<WallBoardCard['pinColor']>('emerald');
  const [linkingFromId, setLinkingFromId] = useState<string | null>(null);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() && !body.trim()) return;
    // Place nicely without colliding right on center
    const angle = cards.length * 1.45;
    const x = Math.max(-0.78, Math.min(0.78, Math.cos(angle) * 0.58));
    const y = Math.max(-0.55, Math.min(0.55, Math.sin(angle) * 0.42));
    onAddCard({
      title: title.trim() || 'بطاقة ملاحظة',
      body: body.trim() || 'فكرة أو تذكير مثبّت على اللوح الجداري.',
      color,
      pinColor,
      x: Number(x.toFixed(2)),
      y: Number(y.toFixed(2)),
      rotation: Number((((cards.length % 2 === 0 ? 1 : -1) * 0.04)).toFixed(2)),
    });
    setTitle('');
    setBody('');
  };

  const hasThreadBetween = (a: string, b: string) =>
    threads.some(
      (t) =>
        (t.fromCardId === a && t.toCardId === b) || (t.fromCardId === b && t.toCardId === a)
    );

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={onClose}
          className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-3 sm:p-5"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 12 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            dir="rtl"
            className="w-full max-w-4xl max-h-[88vh] flex flex-col rounded-3xl bg-[#FAF8F3] dark:bg-[#191815] border border-[#E2DAC8] dark:border-[#2E2B25] shadow-2xl overflow-hidden"
          >
            {/* Header */}
            <div className="shrink-0 px-5 sm:px-6 py-4 border-b border-[#E5DEC9] dark:border-[#2A2721] flex items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-lg font-bold text-[#1D1B18] dark:text-[#F2EFE8]">
                  اللوح الجداري والخيوط
                </h2>
                <p className="text-xs text-[#6E675C] dark:text-[#9D9589]">
                  أي بطاقة أو خيط تضيفه هنا يظهر مباشرة على اللوح ثلاثي الأبعاد فوق المكتب
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="إغلاق"
                className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-xl border border-[#E2DAC8] dark:border-[#302D27] text-[#5D564C] dark:text-[#B8B0A3] hover:text-[#1D1B18] dark:hover:text-white transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Add New Card Form */}
              <form
                onSubmit={handleAdd}
                className="lg:col-span-5 rounded-2xl bg-white dark:bg-[#1F1E1A] border border-[#E5DEC9] dark:border-[#2C2924] p-4 flex flex-col gap-3.5 self-start"
              >
                <div className="flex items-center gap-2 text-sm font-display font-bold text-[#1E5631] dark:text-[#8AD1A8]">
                  <Pin className="w-4 h-4" />
                  <span>تثبيت بطاقة جديدة</span>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#6B645A] dark:text-[#A39B8F] mb-1">
                    عنوان البطاقة
                  </label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="مثال: هدف الشهر أو خاطرة سريعة"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF8F3] dark:bg-[#171613] border border-[#E5DEC9] dark:border-[#2F2C26] text-sm focus:outline-none focus:border-[#1E5631]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#6B645A] dark:text-[#A39B8F] mb-1">
                    المحتوى
                  </label>
                  <textarea
                    rows={3}
                    value={body}
                    onChange={(e) => setBody(e.target.value)}
                    placeholder="اكتب ملاحظتك لتُثبّت على اللوح..."
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF8F3] dark:bg-[#171613] border border-[#E5DEC9] dark:border-[#2F2C26] text-sm leading-relaxed focus:outline-none focus:border-[#1E5631] resize-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#6B645A] dark:text-[#A39B8F] mb-1.5">
                    لون الورق
                  </label>
                  <div className="grid grid-cols-4 gap-2">
                    {(Object.keys(WALL_CARD_PALETTE) as WallCardColor[]).map((cKey) => {
                      const pal = WALL_CARD_PALETTE[cKey];
                      const active = color === cKey;
                      return (
                        <button
                          key={cKey}
                          type="button"
                          onClick={() => setColor(cKey)}
                          className={`py-2 px-2 rounded-xl border text-[11px] font-medium transition-all cursor-pointer ${
                            active
                              ? 'border-[#1E5631] ring-2 ring-[#1E5631]/25'
                              : 'border-[#E2DAC8] dark:border-[#322E27]'
                          }`}
                          style={{ backgroundColor: pal.bg, color: pal.ink }}
                        >
                          {pal.label.split(' ')[0]}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#6B645A] dark:text-[#A39B8F] mb-1.5">
                    لون الدبوس
                  </label>
                  <div className="flex items-center gap-2">
                    {PIN_OPTIONS.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setPinColor(p.id)}
                        className={`flex-1 py-2 rounded-xl border text-[11px] flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                          pinColor === p.id
                            ? 'border-[#1E5631] bg-[#1E5631]/10 text-[#1E5631] dark:text-[#8AD1A8] font-semibold'
                            : 'border-[#E5DEC9] dark:border-[#2F2C26] text-[#6B645A] dark:text-[#A39B8F]'
                        }`}
                      >
                        <span className={`w-2.5 h-2.5 rounded-full ${p.dot}`} />
                        <span>{p.label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="submit"
                  className="mt-1 min-h-[42px] rounded-xl bg-[#1E5631] dark:bg-[#52A677] text-white dark:text-[#111512] text-sm font-display font-semibold flex items-center justify-center gap-2 hover:opacity-92 transition-opacity cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>تثبيت على اللوح</span>
                </button>
              </form>

              {/* Existing Cards & Thread Links */}
              <div className="lg:col-span-7 flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-sm font-bold text-[#1D1B18] dark:text-[#F2EFE8]">
                    البطاقات المثبتة ({cards.length})
                  </h3>
                  {linkingFromId && (
                    <button
                      type="button"
                      onClick={() => setLinkingFromId(null)}
                      className="text-xs text-[#964B32] dark:text-[#DF967D] font-medium cursor-pointer"
                    >
                      إلغاء ربط الخيط
                    </button>
                  )}
                </div>

                {linkingFromId && (
                  <div className="px-3.5 py-2.5 rounded-xl bg-[#1E5631]/10 border border-[#1E5631]/25 text-xs text-[#1E5631] dark:text-[#8AD1A8]">
                    اختر بطاقة أخرى لربطها بخيط أو فصل الخيط عنها.
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {cards.map((card) => {
                    const pal = WALL_CARD_PALETTE[card.color] || WALL_CARD_PALETTE.cream;
                    const isLinkingSource = linkingFromId === card.id;
                    const isLinkedToSource =
                      linkingFromId && linkingFromId !== card.id && hasThreadBetween(linkingFromId, card.id);
                    const linkCount = threads.filter(
                      (t) => t.fromCardId === card.id || t.toCardId === card.id
                    ).length;

                    return (
                      <div
                        key={card.id}
                        className={`rounded-2xl p-3.5 border transition-all flex flex-col gap-2.5 ${
                          isLinkingSource
                            ? 'ring-2 ring-[#1E5631] border-[#1E5631]'
                            : 'border-[#E2DAC8] dark:border-[#302D27]'
                        }`}
                        style={{ backgroundColor: pal.bg, color: pal.ink }}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <input
                            type="text"
                            value={card.title}
                            onChange={(e) => onUpdateCard(card.id, { title: e.target.value })}
                            className="font-display text-sm font-bold bg-transparent border-b border-transparent focus:border-[#1E5631] focus:outline-none w-full"
                            style={{ color: pal.accent }}
                          />
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                if (!linkingFromId) {
                                  setLinkingFromId(card.id);
                                } else if (linkingFromId === card.id) {
                                  setLinkingFromId(null);
                                } else {
                                  onToggleThread(linkingFromId, card.id);
                                  setLinkingFromId(null);
                                }
                              }}
                              title="ربط أو فك خيط"
                              className={`p-1.5 rounded-lg text-xs transition-colors cursor-pointer ${
                                isLinkingSource || isLinkedToSource
                                  ? 'bg-[#1E5631] text-white'
                                  : 'bg-black/6 hover:bg-black/12 text-[#3B342B]'
                              }`}
                            >
                              <Link2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteCard(card.id)}
                              title="حذف البطاقة"
                              className="p-1.5 rounded-lg bg-black/6 hover:bg-[#964B32]/20 text-[#7A3825] transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        <textarea
                          rows={2}
                          value={card.body}
                          onChange={(e) => onUpdateCard(card.id, { body: e.target.value })}
                          className="text-xs leading-relaxed bg-transparent focus:outline-none resize-none w-full"
                          style={{ color: pal.ink }}
                        />

                        {/* Position sliders for smooth spatial arrangement on the 3D board */}
                        <div className="pt-2 border-t border-black/10 flex items-center justify-between gap-3 text-[11px] text-[#5C5347]">
                          <label className="flex items-center gap-1.5 flex-1">
                            <span>أفقي</span>
                            <input
                              type="range"
                              min={-0.82}
                              max={0.82}
                              step={0.04}
                              value={card.x}
                              onChange={(e) =>
                                onUpdateCard(card.id, { x: parseFloat(e.target.value) })
                              }
                              className="w-full accent-[#1E5631]"
                            />
                          </label>
                          <label className="flex items-center gap-1.5 flex-1">
                            <span>عمودي</span>
                            <input
                              type="range"
                              min={-0.58}
                              max={0.58}
                              step={0.04}
                              value={card.y}
                              onChange={(e) =>
                                onUpdateCard(card.id, { y: parseFloat(e.target.value) })
                              }
                              className="w-full accent-[#1E5631]"
                            />
                          </label>
                          <span className="shrink-0 font-medium">{linkCount} خيوط</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

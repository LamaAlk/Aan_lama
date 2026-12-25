import React, { useState, useRef, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { RotateCcw, Volume2, VolumeX, BookOpen, Plus, Check, X, Trash2, SlidersHorizontal, CircleDot, LayoutGrid } from 'lucide-react';
import { MisbahaItem, AppState, SessionRecord, WirdItem } from '../types';
import { NineDotsMisbaha } from './NineDotsMisbaha';
import { soundPlayer } from '../utils/storage';
import { PageRail } from './PageRail';
import { DhikrGroups, RisingDhikr } from './DhikrGroups';
import { sameDhikr, type GroupedDhikr } from '../data/dhikrGroups';

interface MisbahaViewProps {
  state: AppState;
  onUpdateState: (updater: (prev: AppState) => AppState) => void;
}

export const MisbahaView: React.FC<MisbahaViewProps> = ({ state, onUpdateState }) => {
  const [misbahaMode, setMisbahaMode] = useState<'classic' | 'focus'>('classic');
  const [showWirdDropdown, setShowWirdDropdown] = useState<boolean>(false);
  const [showPlanModal, setShowPlanModal] = useState<boolean>(false);
  const [showAddModal, setShowAddModal] = useState<boolean>(false);
  const [pulseKey, setPulseKey] = useState<number>(0);

  const [newTitle, setNewTitle] = useState<string>('');
  const [newGoal, setNewGoal] = useState<string>('100');
  const [newPeriod, setNewPeriod] = useState<'يومي' | 'أسبوعي'>('يومي');

  const sessionStartTimeRef = useRef<number | null>(null);
  const sessionStartCountRef = useRef<number>(0);
  const idleTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const misbahas = state.misbahas || [];
  const activeMis: MisbahaItem =
    misbahas.find((m) => m.id === state.activeMisId) ||
    misbahas[0] || {
      id: 1,
      title: 'أستغفر الله',
      count: 0,
      goal: 100,
      period: 'يومي',
      planRef: 'يومي',
    };

  const soundEnabled = state.soundEnabled ?? true;

  const commitDhikrSession = useCallback(() => {
    if (sessionStartTimeRef.current !== null) {
      const startTime = sessionStartTimeRef.current;
      const endTime = Date.now();
      const elapsedSeconds = Math.max(1, Math.round((endTime - startTime) / 1000));
      const addedCount = activeMis.count - sessionStartCountRef.current;

      if (addedCount > 0) {
        const todayStr = new Date().toISOString().split('T')[0];
        const newSession: SessionRecord = {
          id: 'dhikr_' + Date.now(),
          type: 'dhikr',
          title: activeMis.title,
          details: activeMis.title,
          date: todayStr,
          startTime,
          endTime,
          durationSeconds: elapsedSeconds,
          count: addedCount,
          startPoint: sessionStartCountRef.current,
          endPoint: activeMis.count,
        };

        onUpdateState((prev) => ({
          ...prev,
          sessions: [newSession, ...(prev.sessions || [])],
        }));
      }

      sessionStartTimeRef.current = null;
      sessionStartCountRef.current = activeMis.count;
    }
  }, [activeMis.count, activeMis.title, onUpdateState]);

  const commitDhikrSessionRef = useRef(commitDhikrSession);
  useEffect(() => {
    commitDhikrSessionRef.current = commitDhikrSession;
  }, [commitDhikrSession]);

  useEffect(() => {
    return () => {
      commitDhikrSessionRef.current();
      if (idleTimeoutRef.current) clearTimeout(idleTimeoutRef.current);
    };
  }, []);

  const trackIncrementSession = () => {
    const now = Date.now();
    if (sessionStartTimeRef.current === null) {
      sessionStartTimeRef.current = now;
      sessionStartCountRef.current = activeMis.count;
    }

    if (idleTimeoutRef.current) clearTimeout(idleTimeoutRef.current);
    idleTimeoutRef.current = setTimeout(() => {
      commitDhikrSession();
    }, 15000);
  };

  const pushRecentId = useCallback((existingRecent: number[] | undefined, id: number): number[] => {
    const clean = (existingRecent || []).filter((x) => x !== id);
    return [id, ...clean].slice(0, 8);
  }, []);

  const handleIncrement = () => {
    trackIncrementSession();
    const nextCount = activeMis.count + 1;

    if (soundEnabled) {
      if (activeMis.goal > 0 && nextCount % activeMis.goal === 0) {
        soundPlayer.playGoalChime();
      } else {
        soundPlayer.playBeadClick();
      }
    }
    setPulseKey((k) => k + 1);

    onUpdateState((prev) => {
      const existing = prev.misbahas || [];
      const nextRecent = pushRecentId(prev.recentMisbahaIds, activeMis.id);
      if (existing.length === 0) {
        return {
          ...prev,
          misbahas: [{ ...activeMis, count: 1, dur: 1 }],
          activeMisId: activeMis.id,
          recentMisbahaIds: nextRecent,
        };
      }
      return {
        ...prev,
        misbahas: existing.map((m) =>
          m.id === activeMis.id ? { ...m, count: m.count + 1, dur: (m.dur || 0) + 1 } : m
        ),
        recentMisbahaIds: nextRecent,
      };
    });
  };

  const handleResetCounter = (e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    commitDhikrSession();
    onUpdateState((prev) => ({
      ...prev,
      misbahas: (prev.misbahas || []).map((m) =>
        m.id === activeMis.id ? { ...m, count: 0 } : m
      ),
    }));
  };

  const handleTogglePeriod = (e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    const nextPeriod = activeMis.period === 'أسبوعي' ? 'يومي' : 'أسبوعي';
    onUpdateState((prev) => ({
      ...prev,
      misbahas: (prev.misbahas || []).map((m) =>
        m.id === activeMis.id ? { ...m, period: nextPeriod } : m
      ),
    }));
  };

  const handleSetGoal = (goalVal: number, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    onUpdateState((prev) => ({
      ...prev,
      misbahas: (prev.misbahas || []).map((m) =>
        m.id === activeMis.id ? { ...m, goal: goalVal } : m
      ),
    }));
  };

  const handleAddNewMis = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    commitDhikrSession();

    const parsedGoal = parseInt(newGoal, 10) || 100;
    const newItem: MisbahaItem = {
      id: Date.now(),
      title: newTitle.trim(),
      count: 0,
      goal: parsedGoal,
      period: newPeriod,
      planRef: 'مخصص',
      dur: 0,
    };

    onUpdateState((prev) => ({
      ...prev,
      misbahas: [...(prev.misbahas || []), newItem],
      activeMisId: newItem.id,
      recentMisbahaIds: pushRecentId(prev.recentMisbahaIds, newItem.id),
    }));

    setNewTitle('');
    setShowAddModal(false);
    setShowWirdDropdown(false);
  };

  const handleSelectMis = (id: number) => {
    commitDhikrSession();
    onUpdateState((prev) => ({
      ...prev,
      activeMisId: id,
      recentMisbahaIds: pushRecentId(prev.recentMisbahaIds, id),
    }));
    setShowWirdDropdown(false);
  };

  /** من قائمة الأذكار تحت الدائرة: يكمل عدّاد الذكر إن وُجد، وإلا يبدأ له عدّاد */
  const handleSelectGrouped = (d: GroupedDhikr) => {
    const existing = misbahas.find((m) => sameDhikr(m.title, d.text));
    if (existing) {
      if (existing.id !== activeMis.id) handleSelectMis(existing.id);
      return;
    }
    commitDhikrSession();
    const created: MisbahaItem = { id: Date.now(), title: d.text, count: 0, goal: d.target, period: 'يومي', planRef: 'مخصص', dur: 0 };
    onUpdateState((prev) => ({
      ...prev,
      misbahas: [...(prev.misbahas || []), created],
      activeMisId: created.id,
      recentMisbahaIds: pushRecentId(prev.recentMisbahaIds, created.id),
    }));
  };

  const handleSelectWirdFromPlan = (wird: WirdItem) => {
    commitDhikrSession();
    const wirdTitle = wird.title || wird.text.slice(0, 32);
    const existing = misbahas.find((m) => m.title === wirdTitle);

    if (existing) {
      onUpdateState((prev) => ({
        ...prev,
        activeMisId: existing.id,
        recentMisbahaIds: pushRecentId(prev.recentMisbahaIds, existing.id),
      }));
    } else {
      const parsedGoal = wird.repeatCount || wird.target || 100;
      const newItem: MisbahaItem = {
        id: Date.now(),
        title: wirdTitle,
        count: 0,
        goal: parsedGoal,
        period: 'يومي',
        planRef: 'خطة',
        dur: 0,
      };
      onUpdateState((prev) => ({
        ...prev,
        misbahas: [...(prev.misbahas || []), newItem],
        activeMisId: newItem.id,
        recentMisbahaIds: pushRecentId(prev.recentMisbahaIds, newItem.id),
      }));
    }

    setShowPlanModal(false);
    setShowWirdDropdown(false);
  };

  const handleDeleteMis = (id: number, e: React.MouseEvent) => {
    e.stopPropagation();
    if (misbahas.length <= 1) return;
    onUpdateState((prev) => {
      const filtered = prev.misbahas.filter((m) => m.id !== id);
      const nextActive = prev.activeMisId === id ? filtered[0].id : prev.activeMisId;
      return {
        ...prev,
        misbahas: filtered,
        activeMisId: nextActive,
        recentMisbahaIds: (prev.recentMisbahaIds || []).filter((x) => x !== id),
      };
    });
  };

  const toggleSound = (e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    onUpdateState((prev) => ({ ...prev, soundEnabled: !prev.soundEnabled }));
  };

  const recentMisbahaItems: MisbahaItem[] = React.useMemo(() => {
    const recentIds = state.recentMisbahaIds || [];
    const byId = new Map<number, MisbahaItem>(misbahas.map((m): [number, MisbahaItem] => [m.id, m]));
    const ordered: MisbahaItem[] = [];
    for (const id of recentIds) {
      const found = byId.get(id);
      if (found) ordered.push(found);
    }
    for (const m of misbahas) {
      if (!ordered.some((o) => o.id === m.id) && ordered.length < 6) {
        ordered.push(m);
      }
    }
    return ordered.slice(0, 6);
  }, [misbahas, state.recentMisbahaIds]);

  const planItems = state.ribbon || [];
  const goal = Math.max(1, activeMis.goal || 100);
  const progressRatio = Math.min(1, (activeMis.count % goal || (activeMis.count > 0 && activeMis.count % goal === 0 ? goal : 0)) / goal);
  const completedRounds = Math.floor(activeMis.count / goal);

  // 33 2D beads arranged cleanly on a classic circular ring
  const totalBeads = 33;
  const ringBeadCycle = goal <= 33 ? Math.min(33, goal) : 33;
  const activeBeadsFilled =
    activeMis.count === 0
      ? 0
      : activeMis.count % ringBeadCycle === 0
      ? ringBeadCycle
      : activeMis.count % ringBeadCycle;

  const isDarkMode = state.theme === 'dark';

  return (
    <div className="relative flex flex-row w-full h-full overflow-hidden select-none bg-[#F6F4EF] dark:bg-[#141311] text-[#1A1917] dark:text-[#F3EFE7] transition-colors">
      {/* Center Serene Tasbih Canvas (Zero Top Bar, Zero Outside Action Buttons) */}
      <div className="flex-1 min-w-0 flex flex-col h-full overflow-hidden px-2.5 md:px-4 pt-3 md:pt-10 pb-3 items-center justify-center max-w-lg mx-auto">
        {misbahaMode === 'classic' ? (
          <div className="flex-1 w-full flex flex-col items-center min-h-0 gap-2">
            {/* Active Dhikr Header */}
            <RisingDhikr text={activeMis.title}>
            <div className="text-center space-y-1 max-w-md px-2">
              <p className={`${activeMis.title.length > 90 ? 'text-sm leading-6' : 'text-lg sm:text-xl leading-snug'} font-bold font-alexandria text-[#1A1917] dark:text-[#F3EFE7]`}>
                {activeMis.title}
              </p>
              <div className="flex items-center justify-center gap-2 text-[11px] font-mono tabular-nums text-[#6E675C] dark:text-[#A59D90]">
                <span>الهدف: {goal}</span>
                {completedRounds > 0 && (
                  <span className="px-2 py-0.5 rounded-md bg-[#1F4E37]/10 dark:bg-[#3D7A5A]/20 text-[#1F4E37] dark:text-[#63B087] font-bold">
                    {completedRounds} دورة
                  </span>
                )}
              </div>
            </div>

            </RisingDhikr>

            {/* Lightweight 2D Interactive SVG Bead Ring + Central Tap Counter */}
            <motion.button
              type="button"
              onClick={handleIncrement}
              whileTap={{ scale: 0.97 }}
              transition={{ type: 'spring', stiffness: 460, damping: 28 }}
              className="relative shrink-0 w-52 h-52 sm:w-60 sm:h-60 rounded-full flex items-center justify-center cursor-pointer focus:outline-none"
              aria-label="تسبيح"
            >
              <svg viewBox="0 0 260 260" className="w-full h-full overflow-visible">
                <circle
                  cx="130"
                  cy="130"
                  r="108"
                  fill="none"
                  stroke="currentColor"
                  strokeOpacity="0.14"
                  strokeWidth="1.5"
                />

                {Array.from({ length: totalBeads }).map((_, idx) => {
                  const angle = (idx / totalBeads) * Math.PI * 2 - Math.PI / 2;
                  const bx = 130 + Math.cos(angle) * 108;
                  const by = 130 + Math.sin(angle) * 108;
                  const isFilled = idx < activeBeadsFilled;
                  const isHead = idx === 0;
                  return (
                    <circle
                      key={idx}
                      cx={bx}
                      cy={by}
                      r={isHead ? 7.2 : isFilled ? 6 : 4.8}
                      fill={
                        isFilled
                          ? isDarkMode
                            ? '#C5A572'
                            : '#1A1917'
                          : isHead
                          ? '#8B6F47'
                          : 'currentColor'
                      }
                      fillOpacity={isFilled || isHead ? 1 : 0.16}
                    />
                  );
                })}

                <circle
                  cx="130"
                  cy="130"
                  r="82"
                  fill="none"
                  stroke="currentColor"
                  strokeOpacity="0.08"
                  strokeWidth="5"
                />
                <circle
                  cx="130"
                  cy="130"
                  r="82"
                  fill="none"
                  stroke={isDarkMode ? '#C5A572' : '#8B6F47'}
                  strokeWidth="5"
                  strokeLinecap="round"
                  strokeDasharray={2 * Math.PI * 82}
                  strokeDashoffset={2 * Math.PI * 82 * (1 - progressRatio)}
                  transform="rotate(-90 130 130)"
                  style={{ transition: 'stroke-dashoffset 140ms ease-out' }}
                />
              </svg>

              <div className="absolute inset-[38px] sm:inset-[44px] rounded-full bg-[#FFFFFF] dark:bg-[#191816] shadow-xs border border-[#E5E1D8] dark:border-[#2C2A26] flex flex-col items-center justify-center gap-1">
                <motion.span
                  key={pulseKey}
                  initial={{ scale: 1.06 }}
                  animate={{ scale: 1 }}
                  transition={{ duration: 0.12 }}
                  className="text-4xl sm:text-5xl font-bold font-mono tabular-nums text-[#1A1917] dark:text-[#F3EFE7]"
                >
                  {activeMis.count}
                </motion.span>
                <span className="text-[11px] font-mono tabular-nums text-[#6E675C] dark:text-[#A59D90]">
                  / {goal}
                </span>
              </div>
            </motion.button>

            <div className="flex-1 min-h-0 w-full overflow-y-auto overscroll-contain">
              <DhikrGroups activeText={activeMis.title} onSelect={handleSelectGrouped} />
            </div>
          </div>
        ) : (
          <div className="flex-1 w-full flex flex-col items-center justify-center min-h-0 py-2">
            <NineDotsMisbaha
              activeMis={activeMis}
              onIncrement={handleIncrement}
              onReset={handleResetCounter}
              soundEnabled={soundEnabled}
            />
          </div>
        )}
      </div>

      {/* Left Vertical Misbaha Control Rail (30px width) */}
      <PageRail label="أدوات المسبحة" className="py-1.5 px-0.5">
        <div className="flex flex-col items-center gap-1">
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowWirdDropdown(!showWirdDropdown)}
              data-tip={`الأذكار والإعدادات: ${activeMis.title}`}
              data-tip-pos="right"
              aria-label={`الأذكار والإعدادات: ${activeMis.title}`}
              className={`w-6 h-6 rounded-md flex items-center justify-center cursor-pointer transition-colors border ${
                showWirdDropdown
                  ? 'bg-[#964112] dark:bg-[#C5A572] text-[#FAF9F6] dark:text-[#141311] border-transparent'
                  : 'bg-[#FFFFFF] dark:bg-[#24211D] border-[#E5E1D8] dark:border-[#2C2A26] hover:border-[#C5A572] text-[#1A1917] dark:text-[#F3EFE7]'
              }`}
            >
              <SlidersHorizontal className="w-3 h-3" />
            </button>

            <AnimatePresence>
              {showWirdDropdown && (
                <motion.div
                  initial={{ opacity: 0, x: -6, scale: 0.98 }}
                  animate={{ opacity: 1, x: 0, scale: 1 }}
                  exit={{ opacity: 0, x: -6, scale: 0.98 }}
                  transition={{ duration: 0.14 }}
                  className="fixed left-[46px] top-10 w-[calc(100vw-84px)] max-w-sm max-h-[78vh] overflow-y-auto rounded-xl bg-[#FAF9F6] dark:bg-[#191816] border border-[#E5E1D8] dark:border-[#2C2A26] shadow-2xl p-3.5 z-50 text-right space-y-3 text-[#1A1917] dark:text-[#F3EFE7]"
                >
                  <div className="space-y-2">
                    {recentMisbahaItems.length > 0 && (
                      <div className="pb-2 border-b border-[#E5E1D8] dark:border-[#2C2A26] space-y-1.5">
                        <span className="text-[10.5px] font-alexandria font-bold text-[#8B6F47] dark:text-[#C5A572] block">
                          آخر الذكر
                        </span>
                        <div className="flex flex-wrap gap-1">
                          {recentMisbahaItems.map((rm) => {
                            const isSel = rm.id === activeMis.id;
                            return (
                              <button
                                key={`dd_recent_${rm.id}`}
                                type="button"
                                onClick={() => handleSelectMis(rm.id)}
                                className={`px-2 py-1 rounded-md text-[10.5px] font-alexandria flex items-center gap-1.5 cursor-pointer transition-colors border ${
                                  isSel
                                    ? 'bg-[#1A1917] dark:bg-[#C5A572] text-[#FAF9F6] dark:text-[#141311] border-transparent font-bold'
                                    : 'bg-[#FFFFFF] dark:bg-[#24211D] border-[#E5E1D8] dark:border-[#2C2A26] text-[#1A1917] dark:text-[#F3EFE7] hover:border-[#C5A572]'
                                }`}
                              >
                                <span className="truncate max-w-[120px]">{rm.title}</span>
                                <span className="font-mono text-[9.5px] opacity-80 tabular-nums">
                                  {rm.count}/{rm.goal}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    <div className="flex items-center justify-between text-[11px] font-alexandria">
                      <span className="font-semibold">جميع الأذكار</span>
                      <span className="text-[#6E675C] dark:text-[#A59D90]">{activeMis.period || 'يومي'}</span>
                    </div>

                    <div className="max-h-40 overflow-y-auto space-y-1">
                      {misbahas.map((m) => {
                        const isSelected = m.id === activeMis.id;
                        return (
                          <div
                            key={m.id}
                            onClick={() => handleSelectMis(m.id)}
                            className={`px-2.5 py-1.5 rounded-lg text-xs flex items-center justify-between cursor-pointer transition-colors border ${
                              isSelected
                                ? 'bg-[#EFECE5] dark:bg-[#24211D] border-[#C5A572]/60 font-semibold'
                                : 'border-transparent hover:bg-[#EFECE5]/65 dark:hover:bg-[#24211D]/65'
                            }`}
                          >
                            <div className="flex items-center gap-2 truncate">
                              {isSelected ? (
                                <Check className="w-3.5 h-3.5 shrink-0 text-[#8B6F47] dark:text-[#C5A572]" />
                              ) : (
                                <span className="w-1.5 h-1.5 rounded-full bg-[#C7BFAE] dark:bg-[#4A4338] shrink-0" />
                              )}
                              <span className="truncate">{m.title}</span>
                            </div>

                            <div className="flex items-center gap-2 text-[11px] text-[#6E675C] dark:text-[#A59D90] shrink-0 font-mono tabular-nums">
                              <span>{m.goal}</span>
                              {misbahas.length > 1 && (
                                <button
                                  type="button"
                                  onClick={(e) => handleDeleteMis(m.id, e)}
                                  className="hover:text-[#9A3A28] p-0.5 cursor-pointer"
                                  aria-label="حذف"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <div className="pt-1 flex items-center justify-between text-xs">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={handleTogglePeriod}
                          className="px-2 py-1 rounded-md border border-[#E5E1D8] dark:border-[#2C2A26] text-[11px] text-[#5E584F] dark:text-[#A59D90] cursor-pointer"
                        >
                          {activeMis.period === 'أسبوعي' ? 'أسبوعي' : 'يومي'}
                        </button>
                      </div>

                      <div className="flex items-center gap-1 font-mono text-[11px] tabular-nums">
                        {[33, 100, 1000].map((g) => (
                          <button
                            key={g}
                            type="button"
                            onClick={(e) => handleSetGoal(g, e)}
                            className={`px-1.5 py-0.5 rounded-md border cursor-pointer ${
                              activeMis.goal === g
                                ? 'bg-[#1A1917] dark:bg-[#C5A572] text-[#FAF9F6] dark:text-[#141311] border-transparent'
                                : 'border-[#E5E1D8] dark:border-[#2C2A26] text-[#5E584F] dark:text-[#A59D90]'
                            }`}
                          >
                            {g}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setShowWirdDropdown(false);
                          setShowPlanModal(true);
                        }}
                        className="px-3 py-2 rounded-lg bg-[#FFFFFF] dark:bg-[#24211D] border border-[#E5E1D8] dark:border-[#2C2A26] text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer hover:border-[#C5A572]"
                      >
                        <BookOpen className="w-3.5 h-3.5 text-[#8B6F47] dark:text-[#C5A572]" />
                        <span>من الخطة</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setShowWirdDropdown(false);
                          setShowAddModal(true);
                        }}
                        className="px-3 py-2 rounded-lg bg-[#1A1917] dark:bg-[#C5A572] text-[#FAF9F6] dark:text-[#141311] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>ذكر جديد</span>
                      </button>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <span className="w-4 h-px bg-[#E5E1D8] dark:bg-[#2C2A26]" />

          {/* Mode Switcher inside Rail */}
          <div className="flex flex-col items-center gap-0.5 p-0.5 rounded-md bg-[#EFECE5] dark:bg-[#24211D] border border-[#E5E1D8] dark:border-[#2C2A26]">
            <button
              type="button"
              onClick={() => setMisbahaMode('classic')}
              data-tip="السبحة"
              data-tip-pos="right"
              aria-label="السبحة"
              className={`w-5 h-5 rounded-sm flex items-center justify-center transition-colors cursor-pointer ${
                misbahaMode === 'classic'
                  ? 'bg-[#964112] dark:bg-[#C5A572] text-[#FAF9F6] dark:text-[#141311]'
                  : 'text-[#5E584F] dark:text-[#A59D90]'
              }`}
            >
              <CircleDot className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => setMisbahaMode('focus')}
              data-tip="معالجة التشتت"
              data-tip-pos="right"
              aria-label="معالجة التشتت"
              className={`w-5 h-5 rounded-sm flex items-center justify-center transition-colors cursor-pointer ${
                misbahaMode === 'focus'
                  ? 'bg-[#964112] dark:bg-[#C5A572] text-[#FAF9F6] dark:text-[#141311]'
                  : 'text-[#5E584F] dark:text-[#A59D90]'
              }`}
            >
              <LayoutGrid className="w-3 h-3" />
            </button>
          </div>
        </div>

        <div className="flex flex-col items-center gap-1">
          <button
            type="button"
            onClick={toggleSound}
            data-tip={soundEnabled ? 'الصوت مفعل' : 'صامت'}
            data-tip-pos="right"
            aria-label={soundEnabled ? 'الصوت مفعل' : 'صامت'}
            className="w-6 h-6 rounded-md bg-[#FFFFFF] dark:bg-[#24211D] border border-[#E5E1D8] dark:border-[#2C2A26] text-[#1A1917] dark:text-[#F3EFE7] hover:border-[#C5A572] flex items-center justify-center cursor-pointer transition-colors"
          >
            {soundEnabled ? <Volume2 className="w-3 h-3" /> : <VolumeX className="w-3 h-3" />}
          </button>

          <button
            type="button"
            onClick={handleResetCounter}
            data-tip="تصفير العداد"
            data-tip-pos="right"
            aria-label="تصفير العداد"
            className="w-6 h-6 rounded-md bg-[#FFFFFF] dark:bg-[#24211D] border border-[#E5E1D8] dark:border-[#2C2A26] text-[#1A1917] dark:text-[#F3EFE7] hover:border-[#C5A572] flex items-center justify-center cursor-pointer transition-colors"
          >
            <RotateCcw className="w-3 h-3" />
          </button>

          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            data-tip="إضافة ذكر"
            data-tip-pos="right"
            aria-label="إضافة ذكر"
            className="w-6 h-6 rounded-md bg-[#1A1917] dark:bg-[#C5A572] text-[#FAF9F6] dark:text-[#141311] flex items-center justify-center cursor-pointer hover:opacity-90 transition-opacity"
          >
            <Plus className="w-3 h-3" />
          </button>
        </div>
      </PageRail>

      {/* Plan Awrad Modal */}
      <AnimatePresence>
        {showPlanModal && (
          <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              className="bg-[#FAF9F6] dark:bg-[#191816] max-w-sm w-full rounded-xl p-4 border border-[#E5E1D8] dark:border-[#2C2A26] shadow-2xl text-right flex flex-col max-h-[75vh]"
            >
              <div className="flex items-center justify-between pb-2.5 border-b border-[#E5E1D8] dark:border-[#2C2A26]">
                <span className="text-xs font-semibold">أوراد الخطة</span>
                <button
                  type="button"
                  onClick={() => setShowPlanModal(false)}
                  className="p-1 rounded-md text-[#6E675C] dark:text-[#A59D90] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto py-2 space-y-1.5">
                {planItems.length === 0 ? (
                  <p className="py-6 text-center text-xs text-[#6E675C] dark:text-[#A59D90]">لا توجد أوراد مضافة حالياً</p>
                ) : (
                  planItems.map((item) => {
                    const itemTitle = item.title || item.text.slice(0, 32);
                    const itemGoal = item.repeatCount || item.target || 100;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleSelectWirdFromPlan(item)}
                        className="w-full p-2.5 rounded-lg border border-[#E5E1D8] dark:border-[#2C2A26] bg-[#FFFFFF] dark:bg-[#24211D] hover:border-[#C5A572] flex items-center justify-between text-right cursor-pointer"
                      >
                        <span className="text-xs font-medium truncate">{itemTitle}</span>
                        <span className="text-[11px] font-mono text-[#6E675C] dark:text-[#A59D90] tabular-nums">{itemGoal}</span>
                      </button>
                    );
                  })
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Add Dhikr Modal */}
      <AnimatePresence>
        {showAddModal && (
          <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              className="bg-[#FAF9F6] dark:bg-[#191816] max-w-sm w-full rounded-xl p-5 border border-[#E5E1D8] dark:border-[#2C2A26] shadow-2xl text-right"
            >
              <div className="flex items-center justify-between pb-3 border-b border-[#E5E1D8] dark:border-[#2C2A26]">
                <span className="text-sm font-semibold">ذكر جديد</span>
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="p-1 rounded-md text-[#6E675C] dark:text-[#A59D90] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <form onSubmit={handleAddNewMis} className="space-y-3 pt-3">
                <input
                  type="text"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="الذكر"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-[#E5E1D8] dark:border-[#2C2A26] bg-[#FFFFFF] dark:bg-[#24211D] focus:outline-none focus:border-[#C5A572]"
                  autoFocus
                  required
                />
                <div className="flex gap-2">
                  <input
                    type="number"
                    value={newGoal}
                    onChange={(e) => setNewGoal(e.target.value)}
                    className="flex-1 px-3 py-2 text-xs rounded-lg border border-[#E5E1D8] dark:border-[#2C2A26] bg-[#FFFFFF] dark:bg-[#24211D] font-mono focus:outline-none focus:border-[#C5A572]"
                    min="1"
                  />
                  <select
                    value={newPeriod}
                    onChange={(e) => setNewPeriod(e.target.value as 'يومي' | 'أسبوعي')}
                    className="flex-1 px-3 py-2 text-xs rounded-lg border border-[#E5E1D8] dark:border-[#2C2A26] bg-[#FFFFFF] dark:bg-[#24211D] focus:outline-none focus:border-[#C5A572]"
                  >
                    <option value="يومي">يومي</option>
                    <option value="أسبوعي">أسبوعي</option>
                  </select>
                </div>
                <button
                  type="submit"
                  className="w-full py-2.5 rounded-lg bg-[#1A1917] dark:bg-[#C5A572] text-[#FAF9F6] dark:text-[#141311] text-xs font-semibold cursor-pointer"
                >
                  إضافة
                </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

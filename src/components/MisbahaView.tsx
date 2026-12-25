import React, { useState, useRef, useEffect, useCallback } from 'react';
import { RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { MisbahaItem, AppState, SessionRecord } from '../types';
import { soundPlayer } from '../utils/storage';
import { useCloudSession } from '../cloud/CloudSession';
import { PageRail } from './PageRail';
import { SectionIcon } from './RaqimNavPill';
import { DhikrGroups, DhikrHeading } from './DhikrGroups';
import { keepPlace, keptPlace } from '../utils/place';
import { MisbahaRing, MisbahaStage, TreeBackdrop, useTreePreview } from './MisbahaRing';
import { VoiceSabhahPanel } from './VoiceSabhahPanel';
import { addVoiceDhikr, voiceToday } from '../utils/voiceDhikr';
import { sameDhikr, type GroupedDhikr } from '../data/dhikrGroups';

interface MisbahaViewProps {
  state: AppState;
  onUpdateState: (updater: (prev: AppState) => AppState) => void;
}

/** عدد شجرة الذكر؛ وما سُبّح قبل وجود الشجرة يُحسب لها */
const treeOf = (m: MisbahaItem) => m.tree ?? m.count;

/** رمز المسبحة نفسه وفوقه مايك */
const VoiceMisbahaIcon = () => (
  <svg viewBox="0 -14 24 38" width="21" height="33" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 -13a2 2 0 0 1 2 2v2.6a2 2 0 0 1-4 0V-11a2 2 0 0 1 2-2zM7.6 -8.6a4.4 4.4 0 0 0 8.8 0M12 -4.2v2" />
    {[[12, 2.8], [16.2, 4.4], [18.4, 8.2], [17.6, 12.4], [14.4, 15], [9.6, 15], [6.4, 12.4], [5.6, 8.2], [7.8, 4.4]].map(([x, y]) => (
      <circle key={`${x}-${y}`} cx={x} cy={y} r="1.7" fill="currentColor" stroke="none" />
    ))}
    <path d="M12 16v3m0 0-2 3m2-3 2 3m-2-3v3" />
  </svg>
);

export const MisbahaView: React.FC<MisbahaViewProps> = ({ state, onUpdateState }) => {
  /** المسبحة العادية، أو نفسها بالصوت (الأيقونة التي فوقها مايك) */
  const [voiceMode, setVoiceMode] = useState(() => keptPlace('voiceMisbaha', false));
  useEffect(() => keepPlace('voiceMisbaha', voiceMode), [voiceMode]);
  // زر تسريع مراحل الشجرة لحساب المشرفة، ولحسابها المميز بالكود Lama
  const session = useCloudSession();
  const canPreview = session.isAdmin || session.profile?.code?.toUpperCase() === 'LAMA' || window.location.search.includes('tree-preview');
  const [voiceTotal, setVoiceTotal] = useState(voiceToday);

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

    onUpdateState((prev) => {
      const existing = prev.misbahas || [];
      const nextRecent = pushRecentId(prev.recentMisbahaIds, activeMis.id);
      if (existing.length === 0) {
        return {
          ...prev,
          misbahas: [{ ...activeMis, count: 1, tree: 1, dur: 1 }],
          activeMisId: activeMis.id,
          recentMisbahaIds: nextRecent,
        };
      }
      return {
        ...prev,
        misbahas: existing.map((m) =>
          m.id === activeMis.id ? { ...m, count: m.count + 1, tree: treeOf(m) + 1, dur: (m.dur || 0) + 1 } : m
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
        m.id === activeMis.id ? { ...m, count: 0, tree: treeOf(m) } : m
      ),
    }));
  };

  const handleSetGoal = (goalVal: number) => {
    onUpdateState((prev) => ({
      ...prev,
      misbahas: (prev.misbahas?.length ? prev.misbahas : [activeMis]).map((m) =>
        m.id === activeMis.id ? { ...m, goal: goalVal } : m
      ),
    }));
  };

  const handleSelectMis = (id: number) => {
    commitDhikrSession();
    onUpdateState((prev) => ({
      ...prev,
      activeMisId: id,
      recentMisbahaIds: pushRecentId(prev.recentMisbahaIds, id),
    }));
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

  /** العد بالصوت يزيد عدّاد الذكر نفسه، ويُجمع في «المسبحة الصوتية» في محفوظ */
  const handleVoiceCount = (delta: number) => {
    setVoiceTotal(addVoiceDhikr(delta));
    onUpdateState((prev) => ({
      ...prev,
      misbahas: (prev.misbahas?.length ? prev.misbahas : [activeMis]).map((m) =>
        m.id === activeMis.id ? { ...m, count: Math.max(0, m.count + delta), tree: Math.max(0, treeOf(m) + delta) } : m
      ),
    }));
  };

  const toggleSound = (e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    onUpdateState((prev) => ({ ...prev, soundEnabled: !prev.soundEnabled }));
  };

  const dhikrList = (
    <DhikrGroups activeText={activeMis.title} onSelect={handleSelectGrouped} custom={state.customDhikrGroups}
      onCustom={(customDhikrGroups) => onUpdateState((prev) => ({ ...prev, customDhikrGroups }))} />
  );
  const goal = Math.max(1, activeMis.goal || 100);
  const preview = useTreePreview(treeOf(activeMis));
  const completedRounds = Math.floor(activeMis.count / goal);

  return (
    <div className="relative flex flex-row w-full h-full overflow-hidden select-none text-[#1A1917] dark:text-[#F3EFE7] transition-colors">
      <TreeBackdrop tree={preview.tree} />
      {voiceMode ? (
        <VoiceSabhahPanel phrase={activeMis.title} target={goal} count={activeMis.count} preview={preview} canPreview={canPreview} dhikrList={dhikrList} totalDailyTasbih={voiceTotal}
          onSelect={handleSelectGrouped} onTarget={handleSetGoal} onCount={handleVoiceCount} />
      ) : (
      <div className="relative flex-1 min-w-0 h-full flex flex-col md:flex-row gap-3 md:gap-5 px-2.5 md:px-5 pt-2.5 md:pt-[56px] pb-3 overflow-y-auto md:overflow-hidden">
        <MisbahaStage preview={preview} canPreview={canPreview} heading={<DhikrHeading text={activeMis.title} target={goal} onTarget={handleSetGoal} />}>
          <MisbahaRing label="تسبيح" count={activeMis.count} goal={goal} onTap={handleIncrement}
            note={completedRounds > 0 ? `/ ${goal} · ${completedRounds} دورة` : undefined}
            className="w-[min(42vw,23dvh)] min-w-[140px] aspect-square md:w-[min(190px,26dvh)]" />
        </MisbahaStage>
        <div className="w-full shrink-0 md:order-first md:self-start md:w-[270px] md:max-h-full md:overflow-y-auto rounded-md bg-white/55 dark:bg-black/40 p-1">
          {dhikrList}
        </div>
      </div>
      )}

      {/* Left Vertical Misbaha Control Rail (30px width) */}
      <PageRail label="أدوات المسبحة" className="py-1.5 px-0.5">
        <div className="flex flex-col items-center gap-1.5 max-md:gap-0">
          {([[false, 'المسبحة'], [true, 'المسبحة الصوتية']] as const).map(([voice, label]) => (
            <button key={label} type="button" aria-label={label} aria-pressed={voiceMode === voice} title={label}
              onClick={() => { if (voiceMode !== voice) { commitDhikrSession(); setVoiceMode(voice); } }}
              className={`w-8 h-10 shrink-0 rounded-md flex items-center justify-center cursor-pointer transition-colors ${voiceMode === voice ? 'md:!bg-[#1A1917] md:!text-white' : 'text-[#1A1917]'}`}>
              {voice ? <VoiceMisbahaIcon /> : <SectionIcon id="misbaha" />}
            </button>
          ))}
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
        </div>
      </PageRail>
    </div>
  );
};

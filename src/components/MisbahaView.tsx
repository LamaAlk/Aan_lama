import React, { useState, useRef, useEffect, useCallback } from 'react';
import { AudioLines, Bookmark, BookmarkCheck, FastForward, RotateCcw, Square, Volume2, VolumeX } from 'lucide-react';
import { MisbahaItem, AppState, SessionRecord } from '../types';
import { soundPlayer } from '../utils/storage';
import { PageRail } from './PageRail';
import { DhikrGroups, DhikrHeading } from './DhikrGroups';
import { keepPlace, keptPlace } from '../utils/place';
import { MisbahaModes } from './MisbahaModes';
import { MisbahaRing, MisbahaStage, RingWithMic, TreeBackdrop, TreeSettings, useTreePreview } from './MisbahaRing';
import { VoiceSabhahPanel } from './VoiceSabhahPanel';
import { addVoiceDhikr, voiceToday } from '../utils/voiceDhikr';
import { recordDaily } from '../utils/dailyRecord';
import { todayKey } from '../utils/flowProgress';
import { pressesOf, sameDhikr, treeOf, type GroupedDhikr } from '../data/dhikrGroups';

interface MisbahaViewProps {
  state: AppState;
  onUpdateState: (updater: (prev: AppState) => AppState) => void;
}

export const MisbahaView: React.FC<MisbahaViewProps> = ({ state, onUpdateState }) => {
  /** المسبحة العادية، أو نفسها بالصوت (الأيقونة التي فوقها مايك) */
  const [voiceMode, setVoiceMode] = useState(() => keptPlace('voiceMisbaha', false));
  useEffect(() => keepPlace('voiceMisbaha', voiceMode), [voiceMode]);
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

  /** يوم جديد: العدادات من الصفر (ما عُدّ أمس محفوظ في الإحصاءات)، والشجرة تبقى */
  useEffect(() => {
    const day = todayKey();
    if (state.misbahaDay === day) return;
    onUpdateState((prev) => prev.misbahaDay === day ? prev : {
      ...prev,
      misbahaDay: day,
      misbahas: prev.misbahaDay ? (prev.misbahas || []).map((m) => ({ ...m, count: 0, tree: pressesOf(m) })) : prev.misbahas,
    });
  }, [state.misbahaDay, onUpdateState]);

  const commitDhikrSession = useCallback(() => {
    if (sessionStartTimeRef.current !== null) {
      const startTime = sessionStartTimeRef.current;
      const endTime = Date.now();
      const elapsedSeconds = Math.max(1, Math.round((endTime - startTime) / 1000));
      const addedCount = activeMis.count - sessionStartCountRef.current;

      if (addedCount > 0) {
        const todayStr = todayKey();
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
          m.id === activeMis.id ? { ...m, count: m.count + 1, tree: pressesOf(m) + 1, dur: (m.dur || 0) + 1 } : m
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
        m.id === activeMis.id ? { ...m, count: 0, tree: pressesOf(m) } : m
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
      sessions: recordDaily(prev.sessions || [], `voice_${activeMis.id}`, activeMis.title, delta, 'تسبيح بالصوت'),
      misbahas: (prev.misbahas?.length ? prev.misbahas : [activeMis]).map((m) =>
        m.id === activeMis.id ? { ...m, count: Math.max(0, m.count + delta), tree: Math.max(0, pressesOf(m) + delta) } : m
      ),
    }));
  };

  const toggleSound = (e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    onUpdateState((prev) => ({ ...prev, soundEnabled: !prev.soundEnabled }));
  };

  const savedIds = state.savedMisbahaIds || [];
  const saved = savedIds.map((id) => misbahas.find((m) => m.id === id)).filter((m): m is MisbahaItem => Boolean(m));
  const isSaved = savedIds.includes(activeMis.id);
  /** يضيف الذكر الحالي إلى المحفوظات لإكماله لاحقًا */
  const handleSaveMis = () => onUpdateState((prev) => ({
    ...prev,
    misbahas: prev.misbahas?.length ? prev.misbahas : [activeMis],
    savedMisbahaIds: [activeMis.id, ...(prev.savedMisbahaIds || []).filter((id) => id !== activeMis.id)],
  }));
  const handleUnsave = (id: number) => onUpdateState((prev) => ({ ...prev, savedMisbahaIds: (prev.savedMisbahaIds || []).filter((x) => x !== id) }));
  // فتح المايك بالنقر يبدأ التجربة مباشرة
  const startVoice = useRef(false);
  const [setupAsk, setSetupAsk] = useState(0);
  const toggleVoice = () => { commitDhikrSession(); startVoice.current = !voiceMode; setVoiceMode(!voiceMode); };

  const dhikrList = (
    <DhikrGroups activeText={activeMis.title} onSelect={handleSelectGrouped} custom={state.customDhikrGroups}
      onCustom={(customDhikrGroups) => onUpdateState((prev) => ({ ...prev, customDhikrGroups }))} saved={saved} onResume={handleSelectMis} onUnsave={handleUnsave} />
  );
  const goal = Math.max(1, activeMis.goal || 100);
  const preview = useTreePreview(treeOf(activeMis), pressesOf(activeMis));

  return (
    <div className="relative flex flex-row w-full h-full overflow-hidden select-none text-[#1A1917] dark:text-[#F3EFE7] transition-colors">
      <TreeBackdrop preview={preview} id={activeMis.id} />
      <div className="relative flex-1 min-w-0 h-full flex flex-col md:pt-[56px]">
      <div className="relative flex-1 min-h-0 flex [&_main]:md:!pt-2">
      {voiceMode ? (
        <VoiceSabhahPanel phrase={activeMis.title} target={goal} count={activeMis.count} preview={preview} dhikrList={dhikrList} startNow={startVoice} setupAsk={setupAsk} onClose={toggleVoice} totalDailyTasbih={voiceTotal}
          onSelect={handleSelectGrouped} onTarget={handleSetGoal} onCount={handleVoiceCount} />
      ) : (
      <div className="relative flex-1 min-w-0 h-full flex flex-col px-2.5 md:px-5 pt-2 pb-2.5 md:pb-4">
        <MisbahaStage preview={preview} onTap={handleIncrement} heading={<DhikrHeading text={activeMis.title} target={goal} onTarget={handleSetGoal} />}>
          <RingWithMic voice={false} onVoice={toggleVoice}>
            <MisbahaRing label="تسبيح" count={activeMis.count} goal={goal} onTap={handleIncrement}
              className="w-[min(42vw,23dvh)] min-w-[140px] aspect-square md:w-[min(180px,24dvh)]" />
          </RingWithMic>
          {dhikrList}
        </MisbahaStage>
      </div>
      )}
      </div>
      </div>

      {/* Left Vertical Misbaha Control Rail (30px width) */}
      <PageRail label="أدوات المسبحة" className="py-1.5 px-0.5">
        <div className="flex flex-col max-md:flex-row items-center gap-1">
        <button type="button" onClick={handleSaveMis} aria-label={isSaved ? 'محفوظ في المحفوظات' : 'حفظ للإكمال لاحقًا'} aria-pressed={isSaved} title={isSaved ? 'محفوظ في المحفوظات' : 'حفظ للإكمال لاحقًا'}
          className={`w-8 h-9 max-md:w-7 max-md:h-8 shrink-0 rounded-md flex items-center justify-center cursor-pointer transition-colors ${isSaved ? 'md:!bg-[#1A1917] md:!text-white' : 'text-[#1A1917]'}`}>
          {isSaved ? <BookmarkCheck className="w-5 h-5" /> : <Bookmark className="w-5 h-5" />}
        </button>
        <button type="button" onClick={preview.toggle} aria-pressed={preview.playing}
          aria-label={preview.playing ? 'إيقاف التسريع' : 'تسريع رؤية كامل الشجرة'} title={preview.playing ? 'إيقاف التسريع' : 'تسريع رؤية كامل الشجرة'}
          className={`w-8 h-9 max-md:w-7 max-md:h-8 shrink-0 rounded-md flex items-center justify-center cursor-pointer transition-colors ${preview.playing ? 'md:!bg-[#1A1917] md:!text-white' : 'text-[#1A1917]'}`}>
          {preview.playing ? <Square className="w-4 h-4 fill-current" /> : <FastForward className="w-5 h-5" />}
        </button>
        <span aria-hidden="true" className="rail-fixed-line" />
        <MisbahaModes voice={voiceMode} onVoice={(on) => { if (on !== voiceMode) toggleVoice(); }} tree={!preview.hidden} onTree={(on) => preview.hide(!on)} />
        <span aria-hidden="true" className="rail-fixed-line" />
        {!preview.hidden && <TreeSettings preview={preview} text={activeMis.title} />}
        {voiceMode && (
          <button type="button" onClick={() => setSetupAsk((n) => n + 1)} aria-label="التهيئة" title="تهيئة الصوت"
            className="w-7 h-8 max-md:w-6 shrink-0 rounded-md flex items-center justify-center cursor-pointer text-[#1A1917]"><AudioLines className="w-[18px] h-[18px]" /></button>
        )}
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

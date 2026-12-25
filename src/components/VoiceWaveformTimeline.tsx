import React from 'react';
import { toArabicDigits } from '../mushaf/data/surahs';

/** Lama: the line is her real loudness — 0 at the bottom, her loudest at the top (رسمة الجبال), no decorative zigzag. */
const toMountain = (levels: number[]) => levels.map((v) => Math.max(-1, Math.min(1, v * 2 - 1)));
function mountainArea(levels: number[], width: number, midY: number, amp: number): string {
  const m = toMountain(levels);
  return `${buildWavePath(m, width, midY, amp)} L ${width} ${midY + amp} L 0 ${midY + amp} Z`;
}

import { BAND_COLORS, cumulativeSteps, DhikrPrediction, MatchTier, predictDhikr, predictionSimilarity, VoiceSegmentRecord } from '../mushaf/utils/kaleemAudio';


/** Converts bipolar samples [-1..1] into a smooth SVG polyline/curve inside [0..w] around midY */
function buildWavePath(samples: number[], width: number, midY: number, amp: number): string {
  if (samples.length === 0) return `M 0 ${midY} L ${width} ${midY}`;
  const stepX = width / Math.max(1, samples.length - 1);
  let d = '';
  for (let i = 0; i < samples.length; i++) {
    const x = i * stepX;
    const y = midY - samples[i] * amp;
    if (i === 0) {
      d += `M ${x.toFixed(1)} ${y.toFixed(1)}`;
    } else {
      const prevX = (i - 1) * stepX;
      const prevY = midY - samples[i - 1] * amp;
      const cx = ((prevX + x) / 2).toFixed(1);
      d += ` Q ${prevX.toFixed(1)} ${prevY.toFixed(1)}, ${cx} ${((prevY + y) / 2).toFixed(1)}`;
    }
  }
  const lastX = width;
  const lastY = midY - samples[samples.length - 1] * amp;
  d += ` L ${lastX.toFixed(1)} ${lastY.toFixed(1)}`;
  return d;
}

/**
 * Splits the waveform line into contiguous runs colored by rise/fall contour match tier
 * so ONLY the matching rise-and-fall shapes of the wave are highlighted in green.
 */
function buildColoredWaveRuns(
  samples: number[],
  contourTiers: MatchTier[] | undefined,
  width: number,
  midY: number,
  amp: number
): { d: string; tier: MatchTier }[] {
  if (samples.length < 2) {
    return [{ d: buildWavePath(samples, width, midY, amp), tier: 'none' }];
  }
  const n = samples.length;
  const stepX = width / Math.max(1, n - 1);
  const tiersLen = contourTiers?.length ?? 0;

  const getPointTier = (i: number): MatchTier => {
    if (!contourTiers || tiersLen === 0) return 'none';
    const bin = Math.min(tiersLen - 1, Math.floor((i / n) * tiersLen));
    return contourTiers[bin] ?? 'none';
  };

  const runs: { d: string; tier: MatchTier }[] = [];
  let runStart = 0;
  let currentTier = getPointTier(0);

  const flushRun = (startIdx: number, endIdx: number, tier: MatchTier) => {
    // Include 1-point overlap at the start so adjacent colored arcs join seamlessly without gaps
    const from = Math.max(0, startIdx - 1);
    const to = Math.min(n - 1, endIdx);
    if (to <= from) return;
    let d = '';
    for (let i = from; i <= to; i++) {
      const x = i * stepX;
      const y = midY - samples[i] * amp;
      if (i === from) {
        d += `M ${x.toFixed(1)} ${y.toFixed(1)}`;
      } else {
        const prevX = (i - 1) * stepX;
        const prevY = midY - samples[i - 1] * amp;
        const cx = ((prevX + x) / 2).toFixed(1);
        d += ` Q ${prevX.toFixed(1)} ${prevY.toFixed(1)}, ${cx} ${((prevY + y) / 2).toFixed(1)}`;
      }
    }
    const lastX = to * stepX;
    const lastY = midY - samples[to] * amp;
    d += ` L ${lastX.toFixed(1)} ${lastY.toFixed(1)}`;
    runs.push({ d, tier });
  };

  for (let i = 1; i < n; i++) {
    const t = getPointTier(i);
    if (t !== currentTier) {
      flushRun(runStart, i - 1, currentTier);
      runStart = i;
      currentTier = t;
    }
  }
  flushRun(runStart, n - 1, currentTier);
  return runs;
}

/** Lama: how many repetitions each yardstick found on its own (null = not available here). */
export interface CriteriaCounts {
  segments: number;
  peaks: number;
  duration: number;
  contour: number;
  /** الحروف المميزة — the hiss (س غ ف) and valleys the training samples agree on */
  signature: number;
  text: number | null;
}


interface VoiceWaveformTimelineProps {
  /** the parts heard (live) — counted with the training samples in «التراكمي» */
  segments: VoiceSegmentRecord[];
  /** the last second of levels for the wave on top */
  liveBars?: number[];
  liveLevel?: number;
  isActiveCapture: boolean;
  compact?: boolean;
  /** Lama: the five tapped training samples — every model is compared with the ones before it, never with itself */
  trainingSamples?: VoiceSegmentRecord[];
  /** the dhikr's text — its letters give the predicted voiceprint */
  phrase?: string;
}


/** Lama's curve: medium smoothness — neither sharp nor fully round (control points at 30% and 70%). */
function voiceprintPath(points: { x: number; y: number }[]): string {
  if (points.length === 0) return '';
  let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i];
    const p1 = points[i + 1];
    const c1 = p0.x + (p1.x - p0.x) * 0.3;
    const c2 = p0.x + (p1.x - p0.x) * 0.7;
    d += ` C ${c1.toFixed(1)} ${p0.y.toFixed(1)}, ${c2.toFixed(1)} ${p1.y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
  }
  return d;
}

/** The letter strips (right to left), each as wide as its time and tinted in its level's colour. */
const LetterStrips: React.FC<{ prediction: DhikrPrediction; labels: boolean }> = ({ prediction, labels }) => {
  const total = Math.max(1, prediction.totalMs);
  return (
    <div className="absolute inset-0 flex flex-row" dir="rtl">
      {prediction.letters.map((l, k) => (
        <div key={k} className="relative h-full flex flex-col justify-end items-center pb-1" style={{ width: `${(l.durMs / total) * 100}%` }}>
          <div className="absolute inset-0" style={{ backgroundColor: BAND_COLORS[l.band], opacity: 0.3 }} />
          {labels && (
            <>
              <span className="relative z-[3] font-[Tajawal] text-[1.0625rem] font-extrabold text-[#111827] leading-none">{l.ch}</span>
              <span className="relative z-[3] text-[0.625rem] font-bold text-[#374151] tabular-nums mt-0.5">{l.durMs}ms</span>
            </>
          )}
        </div>
      ))}
    </div>
  );
};

/**
 * Lama's voiceprint board: the predicted voiceprint on top (from the dhikr's letters), the five samples side by side
 * beneath it with red dividers and each one's time, and «المتوسط الإجمالي» beside them.
 */
const VoiceprintBoard: React.FC<{
  prediction: DhikrPrediction;
  samples: VoiceSegmentRecord[];
  summary: { peaks: number; duration: number; valleys: number; contour: number } | null;
  compact: boolean;
}> = ({ prediction, samples, summary, compact }) => {
  const W = 1000;
  const total = Math.max(1, prediction.totalMs);
  const mainH = compact ? 170 : 210;
  const miniH = compact ? 80 : 95;
  const mainCurve = (H: number, base: number, top: number) => {
    const amp = base - top;
    const pts = [{ x: W, y: base }];
    let x = W;
    prediction.letters.forEach((l) => {
      const w = (l.durMs / total) * W;
      pts.push({ x: x - w / 2, y: base - (l.height / 100) * amp });
      x -= w;
    });
    pts.push({ x: 0, y: base });
    return { d: voiceprintPath(pts), pts, area: `${voiceprintPath(pts)} L 0 ${H} L ${W} ${H} Z` };
  };
  const main = mainCurve(mainH, mainH - 46, 6);
  const slots = Array.from({ length: 5 }, (_, k) => samples[k] ?? null);
  const pct = (v: number) => `${toArabicDigits(Math.round(v * 100))}٪`;
  return (
    <div dir="rtl" className="flex flex-row gap-6 items-start">
      <div className="flex-1 min-w-0 flex flex-col">
        {/* the predicted voiceprint — a long dhikr scrolls sideways so every letter keeps room (≈0.55 px per ms) */}
        <div className="w-full overflow-x-auto mb-[3px]" dir="rtl">
        <div className="relative" style={{ height: mainH, width: `max(100%, ${Math.round(total * 0.55)}px)` }}>
          <LetterStrips prediction={prediction} labels />
          <svg viewBox={`0 0 ${W} ${mainH}`} preserveAspectRatio="none" className="absolute inset-0 w-full h-full z-[4] pointer-events-none">
            <path d={main.area} fill="#000000" fillOpacity={0.06} />
            <path d={main.d} fill="none" stroke="#000000" strokeWidth={1.4} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          </svg>
          {/* round dots at each letter, drawn outside the stretched svg so they stay round */}
          {main.pts.slice(1, -1).map((p, k) => (
            <span
              key={k}
              className="absolute z-[5] w-[5px] h-[5px] rounded-full bg-black -translate-x-1/2 -translate-y-1/2 pointer-events-none"
              style={{ left: `${(p.x / W) * 100}%`, top: p.y }}
            />
          ))}
        </div>
        </div>
        {/* the five samples, side by side — they scroll too when the dhikr is long */}
        <div className="w-full overflow-x-auto" dir="rtl">
        <div style={{ width: `max(100%, ${Math.round(total * 0.6)}px)` }}>
        <div className="w-full flex flex-row" style={{ height: miniH }} dir="rtl">
          {slots.map((seg, k) => {
            const base = miniH - 6;
            const amp = base - 4;
            const bins = seg ? Math.max(1, seg.envelope.length) : 1;
            const pts = seg
              ? [{ x: W, y: base }, ...seg.envelope.map((v, b) => ({ x: W - ((b + 0.5) / bins) * W, y: base - v * amp })), { x: 0, y: base }]
              : [];
            const d = voiceprintPath(pts);
            return (
              <React.Fragment key={k}>
                {k > 0 && <div className="w-[2px] h-full bg-[#EF4444] shrink-0" />}
                <div className="relative flex-1 h-full">
                  <LetterStrips prediction={prediction} labels={false} />
                  {seg ? (
                    <svg viewBox={`0 0 ${W} ${miniH}`} preserveAspectRatio="none" className="absolute inset-0 w-full h-full z-[4] pointer-events-none">
                      <path d={`${d} L 0 ${miniH} L ${W} ${miniH} Z`} fill="#000000" fillOpacity={0.06} />
                      <path d={d} fill="none" stroke="#000000" strokeWidth={1.6} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
                    </svg>
                  ) : (
                    <div className="absolute inset-0 z-[4] flex items-center justify-center text-[0.625rem] font-bold text-[#111827]/60">
                      عينة {toArabicDigits(k + 1)}
                    </div>
                  )}
                </div>
              </React.Fragment>
            );
          })}
        </div>
        <div className="w-full flex flex-row mt-1.5" dir="rtl">
          {slots.map((seg, k) => (
            <div key={k} className="flex-1 text-center text-[0.75rem] font-extrabold text-[#EF4444] tabular-nums">
              {seg ? `${toArabicDigits(Number((seg.durationMs / 1000).toFixed(1)))} ثانية` : '—'}
            </div>
          ))}
        </div>
        </div>
        </div>
      </div>

      <div className="w-[240px] shrink-0 flex flex-col gap-[22px] pt-1">
        <h3 className="text-[1.0625rem] font-extrabold m-0 text-[#111827] dark:text-[#F5EFE2]">المتوسط الإجمالي :</h3>
        {(
          [
            ['إجمالي القمم المتطابقة', summary?.peaks],
            ['إجمالي المدة الزمنية المتطابقة', summary?.duration],
            ['إجمالي القيعان المتطابقة', summary?.valleys],
            ['إجمالي رسمة المنحنيات المتطابقة', summary?.contour],
          ] as [string, number | undefined][]
        ).map(([name, v]) => (
          <div key={name} className="text-[0.875rem] font-bold text-[#374151] dark:text-[#D6CEC0]">
            {name} : {v === undefined ? '' : pct(v)}
          </div>
        ))}
      </div>
    </div>
  );
};

const DEFAULT_IDLE_BARS = Array.from({ length: 50 }, () => 0.04);

export const VoiceWaveformTimeline: React.FC<VoiceWaveformTimelineProps> = ({
  segments,
  liveBars = DEFAULT_IDLE_BARS,
  liveLevel = 0,
  isActiveCapture,
  compact = false,
  trainingSamples = [],
  phrase = '',
}) => {
  const prediction = React.useMemo(() => predictDhikr(phrase), [phrase]);
  const allParts = [...trainingSamples, ...segments.filter((sg) => !trainingSamples.some((t) => t.id === sg.id))];
  const orderedParts = [...allParts].sort((a, b) => (a.modelNo ?? 0) - (b.modelNo ?? 0));
  const cumulative = cumulativeSteps(orderedParts);
  const lastStep = cumulative[cumulative.length - 1];
  const cumulativeSummary = lastStep
    ? { peaks: lastStep.peaks, duration: lastStep.duration, valleys: lastStep.valleys, contour: lastStep.contour }
    : null;

  const displayBars = liveBars.length > 0 ? liveBars : DEFAULT_IDLE_BARS;
  const levelPct = Math.min(100, Math.max(0, Math.round(liveLevel * 100)));
  const dbValue = liveLevel > 0.008 ? Math.max(-54, Math.round(20 * Math.log10(liveLevel))) : -60;

  return (
    <div
      dir="rtl"
      className={`rounded-xl border border-[#DFD6C5] mono:border-neutral-300 dark:border-[#2E2922] bg-[#FAF7F0] mono:bg-white dark:bg-[#1A1815] ${
        compact ? 'p-2.5 space-y-2' : 'p-3.5 sm:p-4 space-y-3'
      }`}
    >
      {/* Compact Header + Live 28-Bar Sound Levels Strip */}
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-1.5 text-[0.6562rem]">
          <div className="flex items-center gap-1.5">
            <span
              className={`w-2 h-2 rounded-full ${
                isActiveCapture
                  ? levelPct >= 18
                    ? 'bg-[#22E584] animate-pulse shadow-[0_0_6px_rgba(34,229,132,0.7)]'
                    : 'bg-[#DC2626] animate-pulse'
                  : 'bg-[#BFB5A3] dark:bg-[#5A5247]'
              }`}
            />
            <span className="font-bold text-[#1C1917] mono:text-black dark:text-[#F5EFE2]">
              مسجّل مستويات الصوت
            </span>
            <span
              className={`px-1.5 py-0.5 rounded text-[0.5938rem] font-bold tabular-nums ${
                isActiveCapture && levelPct >= 55
                  ? 'bg-[#22E584]/25 text-[#0E6B3B] dark:text-[#34D399]'
                  : isActiveCapture && levelPct >= 18
                  ? 'bg-[#15803D]/15 text-[#15803D] dark:text-[#4ADE80]'
                  : 'bg-[#EFE7D5] dark:bg-[#24201B] text-[#7A6F5D] dark:text-[#9E9484]'
              }`}
            >
              {isActiveCapture ? `${toArabicDigits(levelPct)}٪` : 'جاهز'}
            </span>
            {isActiveCapture && (
              <span
                dir="ltr"
                className="text-[0.5938rem] font-mono tabular-nums text-[#7A6F5D] dark:text-[#9E9484]"
              >
                {dbValue} dB
              </span>
            )}
          </div>

        </div>

        {/* Lama: the last second as one wave across the full width */}
        <div
          dir="ltr"
          aria-label="موجة آخر ثانية"
          className={`relative w-full px-1.5 py-1 rounded-lg border border-[#E6DEC9] mono:border-neutral-200 dark:border-[#2B2620] bg-[#FFFEFB] mono:bg-white dark:bg-[#141210] ${
            compact ? 'h-14' : 'h-20'
          }`}
        >
          {(() => {
            const W = 1000;
            const H = 100;
            const mid = H / 2;
            const amp = H * 0.44;
            const levels = displayBars.map((v) => (isActiveCapture ? Math.max(0.03, Math.min(1, v)) : 0.04));
            const wave = toMountain(levels);
            return (
              <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="block w-full h-full">
                <line x1={0} y1={mid} x2={W} y2={mid} stroke="#E5DCCB" strokeDasharray="6 6" vectorEffect="non-scaling-stroke" />
                <path d={mountainArea(levels, W, mid, amp)} fill="#8A7F6E" fillOpacity={0.12} />
                {buildColoredWaveRuns(
                  wave,
                  levels.map((v) => (isActiveCapture && v >= 0.55 ? 'exact' : 'none')),
                  W,
                  mid,
                  amp
                ).map((run, r) => (
                  <path
                    key={r}
                    d={run.d}
                    fill="none"
                    stroke={run.tier === 'exact' ? '#16C76E' : isActiveCapture ? '#3E3529' : '#BFB5A3'}
                    strokeWidth={run.tier === 'exact' ? 2.2 : 1.6}
                    vectorEffect="non-scaling-stroke"
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />
                ))}
              </svg>
            );
          })()}
        </div>
        {/* مقياس الثانية الواحدة: the beads above are the last second, oldest on the left */}
        <div dir="ltr" className="relative h-4 mx-1.5 text-[#7A6F5D] mono:text-neutral-500 dark:text-[#9E9484]" aria-label="مقياس ثانية واحدة">
          {Array.from({ length: 11 }, (_, i) => (
            <span
              key={i}
              aria-hidden="true"
              className={`absolute top-0 w-px bg-current ${i % 5 === 0 ? 'h-2' : 'h-1'}`}
              style={{ left: `${i * 10}%` }}
            />
          ))}
          <span className="absolute top-1.5 left-0 text-[0.5625rem]">قبل ثانية</span>
          <span className="absolute top-1.5 left-1/2 -translate-x-1/2 text-[0.5625rem] tabular-nums">½</span>
          <span className="absolute top-1.5 right-0 text-[0.5625rem] font-bold">الآن</span>
        </div>
      </div>

      {/* Lama: the five training samples side by side on one 5-second scale — what repeats across them */}
      {prediction.letters.length > 0 && (
        <VoiceprintBoard
          prediction={prediction}
          samples={trainingSamples.slice(0, 5)}
          summary={cumulativeSummary}
          compact={compact}
        />
      )}

      {/* Lama: «التراكمي» — the table at the end. Step by step as the recording grows: 1–2, 1–3, 1–4 … */}
      {(() => {
        const ordered = orderedParts;
        const steps = cumulative;
        // how close models 1..N have been, on average, to the gradations predicted from the letters
        const predRun: number[] = [];
        if (prediction.levels.length > 0) {
          let sum = 0;
          ordered.forEach((sg, k) => {
            sum += predictionSimilarity(sg, prediction);
            if (k >= 1) predRun.push(sum / (k + 1));
          });
        }
        if (steps.length === 0) return null;
        const rows: [string, (st: (typeof steps)[number]) => number][] = [
          ['القمم', (st) => st.peaks],
          ['المدة', (st) => st.duration],
          ['رسمة الجبال', (st) => st.contour],
          ['القيعان', (st) => st.valleys],
          ['الحروف المميزة', (st) => st.letters],
          ...(predRun.length > 0 ? ([['التنبؤ (من الحروف)', (st) => predRun[st.upto - 2] ?? 0]] as [string, (st: (typeof steps)[number]) => number][]) : []),
          ['العام', (st) => (st.peaks + st.duration + st.contour + st.letters) / 4],
        ];
        return (
          <div dir="rtl" className="rounded-lg border border-[#E6DEC9] mono:border-neutral-200 dark:border-[#2B2620] overflow-hidden">
            <div className="px-2 py-1 bg-[#14532D] mono:bg-black text-white text-[0.6875rem] font-bold flex items-center justify-between">
              <span>التراكمي</span>
              <span className="font-normal text-[0.5938rem] opacity-90">كل خطوة تضيف نموذجاً وتقارنه بكل ما قبله — لا يقارَن نموذج بنفسه</span>
            </div>
            <div className="overflow-x-auto">
              <table className="text-[0.625rem] tabular-nums whitespace-nowrap">
                <thead>
                  <tr className="bg-[#E4DCCB] mono:bg-neutral-200 dark:bg-[#2A2620]">
                    <th className="px-2 py-0.5 text-right sticky right-0 bg-inherit">النماذج</th>
                    {steps.map((st) => (
                      <th key={st.upto} className="px-2 py-0.5 font-bold">
                        ١–{toArabicDigits(st.upto)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map(([name, get], r) => (
                    <tr
                      key={name}
                      className={
                        r === rows.length - 1
                          ? 'bg-[#DCEFE2] mono:bg-neutral-100 dark:bg-[#183323] font-bold'
                          : 'odd:bg-[#F5F1E8] even:bg-[#EDE7DA] mono:odd:bg-white mono:even:bg-neutral-50 dark:odd:bg-[#1A1815] dark:even:bg-[#221F1A]'
                      }
                    >
                      <td className="px-2 py-0.5 font-semibold text-right sticky right-0 bg-inherit">{name}</td>
                      {steps.map((st) => (
                        <td key={st.upto} className="px-2 py-0.5 text-center">
                          {toArabicDigits(Math.round(get(st) * 100))}٪
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        );
      })()}

    </div>
  );
};


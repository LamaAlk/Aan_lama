import React, { useEffect, useRef, useState } from 'react';
import { toArabicDigits } from '../data/surahs';

/** Lama: the line is her real loudness — 0 at the bottom, her loudest at the top (رسمة الجبال), no decorative zigzag. */
const toMountain = (levels: number[]) => levels.map((v) => Math.max(-1, Math.min(1, v * 2 - 1)));
function mountainArea(levels: number[], width: number, midY: number, amp: number): string {
  const m = toMountain(levels);
  return `${buildWavePath(m, width, midY, amp)} L ${width} ${midY + amp} L 0 ${midY + amp} Z`;
}

/** Lama: matched peaks have their own colour; matched bends stay green. */
const PEAK_MATCH_COLOR = '#D97706'; // amber — blue now belongs to س
/** Lama: the hiss of س، غ، ف and the signature marks */
const HISS_COLOR = '#9333EA';
import { agreedBins, ANCHOR_COLORS, BAND_COLORS, cumulativeSteps, DhikrPrediction, predictDhikr, predictionSimilarity, expectedAnchors, findAnchors, MatchTier, valleyBinsOf, VoiceSegmentRecord } from '../utils/kaleemAudio';

function formatSegmentClock(durationMs: number): string {
  const totalTenths = Math.max(0, Math.round(durationMs / 100));
  const totalSec = Math.floor(totalTenths / 10);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  const tenths = totalTenths % 10;
  if (mins > 0) {
    return `${toArabicDigits(String(mins).padStart(2, '0'))}:${toArabicDigits(
      String(secs).padStart(2, '0')
    )}`;
  }
  return `٠٠:${toArabicDigits(String(secs).padStart(2, '0'))}.${toArabicDigits(tenths)}`;
}

function getTierColors(tier: MatchTier): {
  boxFill: string;
  boxStroke: string;
  lineFill: string;
  label: string;
} {
  if (tier === 'exact') {
    // أخضر فاقع شفاف = تطابق
    return {
      boxFill: 'rgba(34, 229, 132, 0.24)',
      boxStroke: 'rgba(22, 199, 110, 0.5)',
      lineFill: '#22E584',
      label: 'تطابق (أخضر فاقع)',
    };
  }
  if (tier === 'close') {
    // أخضر غامق شفاف = قيمة متقاربة فريدة
    return {
      boxFill: 'rgba(21, 128, 61, 0.26)',
      boxStroke: 'rgba(20, 83, 45, 0.5)',
      lineFill: '#15803D',
      label: 'قيمة متقاربة فريدة (أخضر غامق)',
    };
  }
  return {
    boxFill: 'transparent',
    boxStroke: 'transparent',
    lineFill: 'transparent',
    label: 'خارج النطاق',
  };
}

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

/** Lama: in the moment the nearest-to-yes answer counts; every five seconds the true average replaces it. */
export interface ReviewState {
  /** parts counted in the moment (any yardstick said yes) */
  instant: number;
  /** the reviewed total — the average of the yardsticks, window by window */
  average: number;
  /** how many five-second reviews have run */
  windows: number;
  /** the yardsticks' counts in the last window (peaks, duration, contour, letters, [text]) */
  lastValues: number[];
}

interface VoiceWaveformTimelineProps {
  segments: VoiceSegmentRecord[];
  /** Live bipolar waveform samples of the segment currently being spoken */
  liveSamples: number[];
  /** Live multi-band acoustic sound levels [0..1] for real-time meter display */
  liveBars?: number[];
  /** Current scalar sound intensity [0..1] */
  liveLevel?: number;
  /** Live elapsed milliseconds of the active segment */
  liveDurationMs: number;
  /** Whether the microphone or online audio sample is actively recording/listening */
  isActiveCapture: boolean;
  /** True during the 5-repetition calibration flow */
  isCalibrationMode: boolean;
  /** Target calibration count (default 5) */
  calibrationTarget?: number;
  /** Whether the speaker is currently above the noise floor */
  isSpeakingNow: boolean;
  /** Show the interactive visual legend explaining exact vs close green indicators */
  showMechanismLegend?: boolean;
  /** Compact strip styling for sitting directly beneath the Sabhah ring */
  compact?: boolean;
  /** Per-yardstick tallies shown beside the labels while listening */
  criteriaCounts?: CriteriaCounts;
  /** Lama: the five tapped training samples — every part is compared with them, never with itself */
  trainingSamples?: VoiceSegmentRecord[];
  /** the instant count and the five-second true average */
  review?: ReviewState;
  /** the dhikr's text — its letters tell which coloured points to look for */
  phrase?: string;
  /** the dhikr's short name for «أستغفر الله k» under each model */
  phraseShort?: string;
}

/** Lama: the five-second scale under the parts; time runs on from part to part. */
const TimeRuler: React.FC<{ startMs: number; durationMs: number; width: number }> = ({
  startMs,
  durationMs,
  width,
}) => {
  const dur = Math.max(1, durationMs);
  const xAt = (ms: number) => Math.min(width - 0.5, Math.max(0.5, ((ms - startMs) / dur) * width));
  const seconds: number[] = [];
  for (let t = Math.ceil(startMs / 1000) * 1000; t <= startMs + dur; t += 1000) seconds.push(t);
  return (
    <svg width={width} height={18} viewBox={`0 0 ${width} 18`} className="block shrink-0" aria-label="مقياس خمس ثوانٍ">
      <line x1={0} y1={0.5} x2={width} y2={0.5} stroke="currentColor" strokeOpacity={0.3} />
      {seconds.map((t) => {
        const five = (t / 1000) % 5 === 0;
        const x = xAt(t);
        return (
          <g key={t}>
            <line x1={x} y1={0} x2={x} y2={five ? 7 : 3} stroke="currentColor" strokeWidth={five ? 1.4 : 0.8} strokeOpacity={five ? 1 : 0.5} />
            {five && (
              <text x={x} y={16.5} textAnchor="middle" fontSize={9} fontWeight={700} fill="currentColor">
                {`${toArabicDigits(t / 1000)}ث`}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
};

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
          <div className="absolute inset-0" style={{ backgroundColor: BAND_COLORS[l.band], opacity: 0.5 }} />
          {labels && (
            <>
              <span className="relative z-[3] font-quran text-[17px] font-extrabold text-[#111827] leading-none">{l.shown}</span>
              <span className="relative z-[3] text-[10px] font-bold text-[#374151] tabular-nums mt-0.5">{l.durMs}ms</span>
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
        {/* the predicted voiceprint */}
        <div className="relative w-full mb-[3px]" style={{ height: mainH }}>
          <LetterStrips prediction={prediction} labels />
          <svg viewBox={`0 0 ${W} ${mainH}`} preserveAspectRatio="none" className="absolute inset-0 w-full h-full z-[4] pointer-events-none">
            <path d={main.area} fill="#000000" fillOpacity={0.06} />
            <path d={main.d} fill="none" stroke="#000000" strokeWidth={1.4} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
            {main.pts.slice(1, -1).map((p, k) => (
              <ellipse key={k} cx={p.x} cy={p.y} rx={2.2} ry={2.2 * (mainH / W) * 4} fill="#000000" />
            ))}
          </svg>
        </div>
        {/* the five samples, side by side */}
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
                    <div className="absolute inset-0 z-[4] flex items-center justify-center text-[10px] font-bold text-[#111827]/60">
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
            <div key={k} className="flex-1 text-center text-[12px] font-extrabold text-[#EF4444] tabular-nums">
              {seg ? `${toArabicDigits(Number((seg.durationMs / 1000).toFixed(1)))} ثانية` : '—'}
            </div>
          ))}
        </div>
      </div>

      <div className="w-[240px] shrink-0 flex flex-col gap-[22px] pt-1">
        <h3 className="text-[17px] font-extrabold m-0 text-[#111827] dark:text-[#F5EFE2]">المتوسط الإجمالي :</h3>
        {(
          [
            ['إجمالي القمم المتطابقة', summary?.peaks],
            ['إجمالي المدة الزمنية المتطابقة', summary?.duration],
            ['إجمالي القيعان المتطابقة', summary?.valleys],
            ['إجمالي رسمة المنحنيات المتطابقة', summary?.contour],
          ] as [string, number | undefined][]
        ).map(([name, v]) => (
          <div key={name} className="text-[14px] font-bold text-[#374151] dark:text-[#D6CEC0]">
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
  liveSamples,
  liveBars = DEFAULT_IDLE_BARS,
  liveLevel = 0,
  liveDurationMs,
  isActiveCapture,
  isCalibrationMode,
  calibrationTarget = 5,
  isSpeakingNow,
  showMechanismLegend = true,
  compact = false,
  criteriaCounts,
  trainingSamples = [],
  review,
  phrase = '',
  phraseShort = 'الذكر',
}) => {
  const expected = React.useMemo(() => expectedAnchors(phrase), [phrase]);
  const prediction = React.useMemo(() => predictDhikr(phrase), [phrase]);
  const tally = (n: number | null | undefined) =>
    criteriaCounts ? (
      <strong className="ms-auto tabular-nums text-[11px] text-[#14532D] mono:text-black dark:text-[#4ADE80]">
        {n === null || n === undefined ? '—' : toArabicDigits(n)}
      </strong>
    ) : null;
  const scrollRef = useRef<HTMLDivElement | null>(null);

  // Auto-scroll to show the newest segment / live waveform
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollLeft = el.scrollWidth;
  }, [segments.length, isActiveCapture]);

  // Lama: each part is as wide as its time, so the scale underneath reads true across the strip —
  // and the parts stretch together to the end of the space when they'd otherwise leave it empty
  const [stripW, setStripW] = useState(0);
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => setStripW(el.clientWidth));
    ro.observe(el);
    setStripW(el.clientWidth);
    return () => ro.disconnect();
  }, []);
  const BASE_PX_PER_SEC = compact ? 100 : 120;
  const naturalW = (ms: number) => Math.max(48, Math.round((Math.max(0, ms) / 1000) * BASE_PX_PER_SEC));
  const naturalTotal =
    segments.reduce((acc, sg) => acc + naturalW(sg.durationMs), 0) +
    (isActiveCapture ? naturalW(liveDurationMs) : 0);
  const fixedW = (isCalibrationMode ? Math.max(0, calibrationTarget - segments.length - (isActiveCapture ? 1 : 0)) * (compact ? 90 : 122) : 0) + (segments.length + 2) * 2;
  const stretch = naturalTotal > 0 && stripW > 0 ? Math.max(1, (stripW - fixedW) / naturalTotal) : 1;
  const widthFor = (ms: number) => Math.floor(naturalW(ms) * stretch);
  const startsMs: number[] = [];
  segments.reduce((acc, seg) => {
    startsMs.push(acc);
    return acc + seg.durationMs;
  }, 0);
  const liveStartMs = segments.reduce((acc, seg) => acc + seg.durationMs, 0);
  const LIVE_W = widthFor(liveDurationMs);
  const SEG_H = compact ? 104 : 132;
  const MID_Y = compact ? 52 : 66;
  const AMP = compact ? 40 : 52;
  const PEAK_BOX_H = compact ? 36 : 46;
  const PEAK_BOX_Y = compact ? 7 : 9;
  const SLOT_W = compact ? 90 : 122;
  const GRID_LINES = compact ? 10 : 14;

  const remainingSlots = isCalibrationMode
    ? Math.max(0, calibrationTarget - segments.length - (isActiveCapture ? 1 : 0))
    : 0;

  // Lama: the peaks and valleys that repeat across the training samples get names (قمة أ، ب … قاع أ، ب …),
  // and each name counts how many parts — samples and live — carry it (±2 bins)
  const NAMES = ['أ', 'ب', 'ج', 'د', 'هـ', 'و', 'ز', 'ح'];
  const need = Math.max(2, Math.ceil(trainingSamples.length * 0.8));
  const namedPeaks = trainingSamples.length >= 2 ? agreedBins(trainingSamples.map((t) => t.peakIndices), need) : [];
  const namedValleys = trainingSamples.length >= 2 ? agreedBins(trainingSamples.map((t) => valleyBinsOf(t.envelope)), need) : [];
  const allParts = [...trainingSamples, ...segments.filter((sg) => !trainingSamples.some((t) => t.id === sg.id))];
  const similarCount = (bin: number, kind: 'peak' | 'valley') =>
    allParts.filter((sg) =>
      (kind === 'peak' ? sg.peakIndices : valleyBinsOf(sg.envelope)).some((b) => Math.abs(b - bin) <= 2)
    ).length;
  const orderedParts = [...allParts].sort((a, b) => (a.modelNo ?? 0) - (b.modelNo ?? 0));
  const cumulative = cumulativeSteps(orderedParts);
  const lastStep = cumulative[cumulative.length - 1];
  const cumulativeSummary = lastStep
    ? { peaks: lastStep.peaks, duration: lastStep.duration, valleys: lastStep.valleys, contour: lastStep.contour }
    : null;
  const nameOfPeakBin = (b: number) => {
    const k = namedPeaks.findIndex((n) => Math.abs(n - b) <= 2);
    return k >= 0 ? NAMES[k % NAMES.length] : null;
  };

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
        <div className="flex flex-wrap items-center justify-between gap-1.5 text-[10.5px]">
          <div className="flex items-center gap-1.5">
            <span
              className={`w-2 h-2 rounded-full ${
                isActiveCapture
                  ? isSpeakingNow
                    ? 'bg-[#22E584] animate-pulse shadow-[0_0_6px_rgba(34,229,132,0.7)]'
                    : 'bg-[#DC2626] animate-pulse'
                  : 'bg-[#BFB5A3] dark:bg-[#5A5247]'
              }`}
            />
            <span className="font-bold text-[#1C1917] mono:text-black dark:text-[#F5EFE2]">
              {isCalibrationMode
                ? `مستويات الصوت (${toArabicDigits(segments.length)} / ${toArabicDigits(
                    calibrationTarget
                  )})`
                : 'مسجّل مستويات الصوت'}
            </span>
            <span
              className={`px-1.5 py-0.5 rounded text-[9.5px] font-bold tabular-nums ${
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
                className="text-[9.5px] font-mono tabular-nums text-[#7A6F5D] dark:text-[#9E9484]"
              >
                {dbValue} dB
              </span>
            )}
          </div>

          <span className="text-[9.5px] text-[#7A6F5D] dark:text-[#9E9484]">
            أخضر فاقع: تطابق · غامق: متقارب · أحمر: فاصل الجزء
          </span>
        </div>

        {/* Lama: the last second as one wave across the full width (same look as the parts below) */}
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
          <span className="absolute top-1.5 left-0 text-[9px]">قبل ثانية</span>
          <span className="absolute top-1.5 left-1/2 -translate-x-1/2 text-[9px] tabular-nums">½</span>
          <span className="absolute top-1.5 right-0 text-[9px] font-bold">الآن</span>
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

      {/* Right-Side Key Labels (من اليمين) + Horizontal Oscilloscope Segmented Timeline */}
      <div dir="rtl" className="flex flex-col sm:flex-row items-stretch gap-2.5">
        {/* Right-Hand Side Stacked Labels aligned directly with the strip */}
        <div className={`${criteriaCounts ? 'sm:w-[200px]' : 'sm:w-[138px]'} shrink-0 flex flex-row sm:flex-col justify-between sm:justify-center gap-2 py-1 px-2 rounded-lg bg-[#F5EFE2]/75 mono:bg-neutral-50 dark:bg-[#161411] border border-[#E6DEC9]/80 dark:border-[#2B2620] text-[10px] text-[#3D372E] dark:text-[#DFD7C8]`}>
          {review && (
            <div className="pb-1 border-b border-[#E6DEC9] mono:border-neutral-200 dark:border-[#2B2620] space-y-0.5">
              <div className="flex items-center gap-1.5">
                <span className="font-semibold" title="في اللحظة: يُحسب الجزء إذا قال أي معيار نعم">اللحظي (الأقرب للإيجاب)</span>
                <strong className="ms-auto tabular-nums text-[12px]">{toArabicDigits(review.instant)}</strong>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="font-semibold" title="كل خمس ثوانٍ: متوسط المعايير يصحّح عدّ تلك الثواني">المتوسط الحقيقي (كل ٥ث)</span>
                <strong className="ms-auto tabular-nums text-[12px] text-[#14532D] mono:text-black dark:text-[#4ADE80]">{toArabicDigits(review.average)}</strong>
              </div>
              {review.lastValues.length > 0 && (
                <div className="text-[9px] text-[#7A6F5D] dark:text-[#9E9484] tabular-nums" dir="rtl">
                  آخر ٥ث: {review.lastValues.map((v) => toArabicDigits(v)).join(' · ')} ← {toArabicDigits(
                    Number((review.lastValues.reduce((a, b) => a + b, 0) / review.lastValues.length).toFixed(1))
                  )}
                </div>
              )}
            </div>
          )}
          {criteriaCounts && (
            <div className="flex items-center gap-1.5 pb-1 border-b border-[#E6DEC9] mono:border-neutral-200 dark:border-[#2B2620]">
              <span className="font-semibold leading-tight" title="من أول موجة عالية إلى أول صمت = مرة واحدة">الكلام والصمت</span>
              <strong className="ms-auto tabular-nums text-[11px]">{toArabicDigits(criteriaCounts.segments)}</strong>
            </div>
          )}
          {(namedPeaks.length > 0 || namedValleys.length > 0) && (
            <div className="pb-1 border-b border-[#E6DEC9] mono:border-neutral-200 dark:border-[#2B2620] space-y-0.5">
              <div className="font-bold">عدد القمم المتشابهة</div>
              {namedPeaks.map((b, k) => (
                <div key={`np${k}`} className="flex items-center gap-1.5">
                  <span className="font-semibold" style={{ color: PEAK_MATCH_COLOR }}>قمة {NAMES[k % NAMES.length]}</span>
                  <span className="ms-auto tabular-nums">تشابه {toArabicDigits(similarCount(b, 'peak'))} مرات</span>
                </div>
              ))}
              {namedValleys.map((b, k) => (
                <div key={`nv${k}`} className="flex items-center gap-1.5">
                  <span className="font-semibold text-[#DC2626]">قاع {NAMES[k % NAMES.length]}</span>
                  <span className="ms-auto tabular-nums">تشابه {toArabicDigits(similarCount(b, 'valley'))} مرات</span>
                </div>
              ))}
            </div>
          )}
          {/* Top: Green Box = تطابق القمم الصوتية */}
          <div className="flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="shrink-0 inline-flex"
            >
              <svg width="16" height="10" viewBox="0 0 16 10">
                <path d="M1 8 L4 2 L7 8 L10 2 L13 8" fill="none" stroke={PEAK_MATCH_COLOR} strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" />
              </svg>
            </span>
            <span className="font-semibold leading-tight">تطابق القمم الصوتية</span>
            {tally(criteriaCounts?.peaks)}
          </div>

          {/* Below it: -- Green Dashed Line = تطابق المدة */}
          <div className="flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="w-4 border-t-2 border-dashed border-[#22E584]/80 shrink-0"
            />
            <span className="font-semibold leading-tight" title="من أول قمة إلى أول صمت">تطابق المدة</span>
            {tally(criteriaCounts?.duration)}
          </div>

          {/* Below it: Green Wave Contour = تطابق الارتفاع والانخفاض */}
          <div className="flex items-center gap-1.5">
            <svg
              width="16"
              height="10"
              viewBox="0 0 16 10"
              className="shrink-0"
              aria-hidden="true"
            >
              <path
                d="M1 7 Q4 1, 8 5 T15 3"
                fill="none"
                stroke="#16C76E"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
            </svg>
            <span className="font-semibold leading-tight">رسمة الجبال (القمم والقيعان)</span>
            {tally(criteriaCounts?.contour)}
          </div>

          {/* الحروف المميزة: س غ ف and the repeated valleys */}
          {criteriaCounts && (
            <div className="flex items-center gap-1.5">
              <span aria-hidden="true" className="w-4 text-center text-[10px] font-bold shrink-0" style={{ color: HISS_COLOR }}>س</span>
              <span className="font-semibold leading-tight" title="الصفير (س غ ف) والقيعان التي اتفقت عليها ٤ من العينات الخمس">
                الحروف المميزة
              </span>
              {tally(criteriaCounts.signature)}
            </div>
          )}

          {/* التعرّف بالكتابة: speech-to-text counts the dhikr's words */}
          {criteriaCounts && (
            <div className="flex items-center gap-1.5">
              <span aria-hidden="true" className="w-4 text-center text-[10px] font-bold shrink-0">أ</span>
              <span className="font-semibold leading-tight" title="يحوّل الصوت إلى نص ويعدّ كلمات الذكر — الميكروفون فقط">
                التعرّف بالكتابة
              </span>
              {tally(criteriaCounts.text)}
            </div>
          )}
        </div>

        {/* Scrollable Waveform Strip */}
        <div ref={scrollRef} dir="ltr" className="flex-1 min-w-0 overflow-x-auto pb-0.5">
          <div className="inline-flex items-stretch min-w-full">
            {(segments.length > 0 || isActiveCapture) && (
              <div
                aria-hidden="true"
                className={`w-[1.5px] rounded-full bg-[#EF4444]/85 shrink-0 self-stretch ${
                  compact ? 'mb-5' : 'mb-7'
                }`}
              />
            )}

            {/* Completed Segments */}
            {segments.map((seg, idx) => {
              const SEG_W = widthFor(seg.durationMs);
              const peaksColors = getTierColors(seg.peaksTier);
              const durColors = getTierColors(seg.durationTier);
              const [spanStart, spanEnd] = seg.peakSpan;
              const boxX = Math.round(spanStart * SEG_W);
              const boxW = Math.max(20, Math.round((spanEnd - spanStart) * SEG_W));
              const coloredWaveRuns = buildColoredWaveRuns(
                toMountain(seg.envelope),
                seg.contourMatchTiers,
                SEG_W,
                MID_Y,
                AMP
              );
              const matchedPeakSet = new Set(seg.matchedPeakIndices ?? []);

            return (
              <div key={seg.id} className="inline-flex items-stretch shrink-0">
                <div className="flex flex-col items-center">
                  <div
                    className="relative bg-[#FFFEFB] mono:bg-white dark:bg-[#141210] border-y border-[#E6DEC9] mono:border-neutral-200 dark:border-[#2E2922]"
                    style={{ width: SEG_W, height: SEG_H }}
                    title={`الجزء ${toArabicDigits(idx + 1)} · المدة: ${formatSegmentClock(
                      seg.durationMs
                    )} · القمم: ${toArabicDigits(seg.peaksScore)}٪ · المدة: ${toArabicDigits(
                      seg.durationScore
                    )}٪`}
                  >
                    <svg
                      width={SEG_W}
                      height={SEG_H}
                      viewBox={`0 0 ${SEG_W} ${SEG_H}`}
                      className="block"
                      aria-label={`موجة الجزء ${toArabicDigits(idx + 1)}`}
                    >
                      {Array.from({ length: GRID_LINES }, (_, g) => {
                        const gx = ((g + 1) / (GRID_LINES + 1)) * SEG_W;
                        return (
                          <line
                            key={g}
                            x1={gx}
                            y1={3}
                            x2={gx}
                            y2={SEG_H - 3}
                            stroke="currentColor"
                            strokeWidth="0.9"
                            className="text-[#EAE4D8] mono:text-neutral-200 dark:text-[#27231E]"
                          />
                        );
                      })}

                      <line
                        x1={0}
                        y1={MID_Y}
                        x2={SEG_W}
                        y2={MID_Y}
                        stroke="currentColor"
                        strokeWidth="0.9"
                        className="text-[#D8CEBC] dark:text-[#332E27]"
                      />

                      {/* light area under her loudness line */}
                      <path d={mountainArea(seg.envelope, SEG_W, MID_Y, AMP)} fill="#8A7F6E" fillOpacity={0.12} />

                      {/* hiss line: share of sound above 3 kHz — rises on س، غ، ف */}
                      {seg.hfEnvelope && seg.hfEnvelope.some((v) => v > 0) && (
                        <path
                          d={buildWavePath(
                            seg.hfEnvelope.map((v) => Math.min(1, v * 1.6) * 2 - 1),
                            SEG_W,
                            MID_Y,
                            AMP
                          )}
                          fill="none"
                          stroke={HISS_COLOR}
                          strokeWidth={1.1}
                          strokeOpacity={0.75}
                          strokeDasharray="3 2"
                        />
                      )}

                      {/* GREEN PEAK BOX */}
                      {seg.peaksTier !== 'none' && (
                        <rect
                          x={boxX}
                          y={PEAK_BOX_Y}
                          width={boxW}
                          height={PEAK_BOX_H}
                          rx={2.5}
                          fill={peaksColors.boxFill}
                          stroke={peaksColors.boxStroke}
                          strokeWidth="0.9"
                        />
                      )}

                      {/* Oscillating Waveform — matched rise/fall contour portions colored green */}
                      {coloredWaveRuns.map((run, rIdx) => (
                        <path
                          key={`wrun-${rIdx}`}
                          d={run.d}
                          fill="none"
                          stroke={
                            run.tier === 'exact'
                              ? '#16C76E'
                              : run.tier === 'close'
                              ? '#15803D'
                              : 'currentColor'
                          }
                          strokeWidth={
                            run.tier !== 'none'
                              ? compact
                                ? '2.1'
                                : '2.4'
                              : compact
                              ? '1.5'
                              : '1.8'
                          }
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          className={
                            run.tier === 'none'
                              ? 'text-[#3E3529]/80 mono:text-neutral-900 dark:text-[#E7DFD1]/80'
                              : ''
                          }
                        />
                      ))}

                      {/* Matched peaks: the zigzag line itself turns blue over each peak that found its twin */}
                      {buildColoredWaveRuns(
                        toMountain(seg.envelope),
                        seg.envelope.map((_, b) =>
                          [b - 1, b, b + 1].some((k) => matchedPeakSet.has(k)) ? 'exact' : 'none'
                        ),
                        SEG_W,
                        MID_Y,
                        AMP
                      )
                        .filter((run) => run.tier === 'exact')
                        .map((run, rIdx) => (
                          <path
                            key={`pkrun-${rIdx}`}
                            d={run.d}
                            fill="none"
                            stroke={PEAK_MATCH_COLOR}
                            strokeWidth={compact ? '2.3' : '2.6'}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        ))}

                      {/* Lama's letters, see-through: hidden ones blue, ringing ones in reds and oranges */}
                      {(() => {
                        const bw = SEG_W / Math.max(1, seg.envelope.length);
                        const found = findAnchors(seg, expected);
                        const near = (b: number) => found.some((f) => Math.abs(f.bin - b) <= 1);
                        const hf = seg.hfEnvelope ?? [];
                        const maxHf = Math.max(0.0001, ...hf);
                        return (
                          <g>
                            {seg.envelope.map((v, b) =>
                              v >= 0.12 && v < 0.5 && (hf[b] ?? 0) / maxHf < 0.3 && !near(b) ? (
                                <rect key={`hd-${b}`} x={b * bw} y={0} width={bw} height={SEG_H} fill={ANCHOR_COLORS.hidden} fillOpacity={0.12} />
                              ) : null
                            )}
                            {found.map((a, k) => (
                              <g key={`an-${k}`}>
                                <rect x={(a.bin - 0.5) * bw} y={0} width={bw * 2} height={SEG_H} fill={ANCHOR_COLORS[a.kind]} fillOpacity={0.3} />
                                {a.label && (
                                  <text x={(a.bin + 0.5) * bw} y={SEG_H - 4} textAnchor="middle" fontSize={9} fontWeight={700} fill={ANCHOR_COLORS[a.kind]}>
                                    {a.label}
                                  </text>
                                )}
                              </g>
                            ))}
                          </g>
                        );
                      })()}

                      {/* the named peaks (أ، ب …) over this part's own peaks */}
                      {seg.peakIndices.map((pIdx) => {
                        const name = nameOfPeakBin(pIdx);
                        if (!name) return null;
                        const px = ((pIdx + 0.5) / Math.max(1, seg.envelope.length)) * SEG_W;
                        const py = MID_Y - ((seg.envelope[pIdx] ?? 0.5) * 2 - 1) * AMP;
                        return (
                          <text key={`nm-${pIdx}`} x={px} y={Math.max(9, py - 3)} textAnchor="middle" fontSize={9} fontWeight={700} fill={PEAK_MATCH_COLOR}>
                            {name}
                          </text>
                        );
                      })}

                      {/* GREEN HORIZONTAL DURATION LINE (translucent so wave shines through) */}
                      {seg.durationTier !== 'none' && (
                        <rect
                          x={2}
                          y={MID_Y - (compact ? 1.5 : 2)}
                          width={SEG_W - 4}
                          height={compact ? 3 : 4}
                          rx={1.5}
                          fill={durColors.lineFill}
                          fillOpacity={0.42}
                        />
                      )}
                    </svg>

                    <div
                      dir="rtl"
                      className="absolute top-1 right-1 px-1 py-0.2 rounded bg-[#FCF9F2]/90 dark:bg-[#1E1B17]/90 border border-[#DFD6C5] dark:border-[#342F27] text-[8.5px] font-bold text-[#3D372E] dark:text-[#E5DDD0] tabular-nums"
                    >
                      {formatSegmentClock(seg.durationMs)}
                    </div>
                  </div>

                  <TimeRuler startMs={startsMs[idx]} durationMs={seg.durationMs} width={SEG_W} />

                  {/* Lama: under each model only its number and which repetition it was counted as */}
                  <div
                    dir="rtl"
                    className="mt-1 w-full rounded-md bg-[#14532D]/90 mono:bg-black text-white text-center px-1 py-0.5 leading-tight"
                    style={{ maxWidth: SEG_W }}
                  >
                    <div className="text-[10px] font-bold tabular-nums">نموذج {toArabicDigits(seg.modelNo ?? idx + 1)}</div>
                    <div className="text-[9.5px] tabular-nums opacity-90">
                      {seg.dhikrNo ? `${phraseShort} ${toArabicDigits(seg.dhikrNo)}` : 'لم يُحسب'}
                    </div>
                  </div>
                </div>

                {/* THIN RED VERTICAL BOUNDARY LINE */}
                <div
                  aria-hidden="true"
                  title="نقطة النهاية وبداية الجزء التالي"
                  className={`w-[1.5px] rounded-full bg-[#EF4444]/90 shrink-0 self-stretch ${
                    compact ? 'mb-5' : 'mb-7'
                  }`}
                />
              </div>
            );
          })}

          {/* LIVE ACTIVE RECORDING SEGMENT */}
          {isActiveCapture && (
            <div className="inline-flex items-stretch shrink-0">
              <div className="flex flex-col items-center">
                <div
                  className="relative bg-[#FFFDF8] mono:bg-white dark:bg-[#171512] border-y border-r border-dashed border-[#14532D]/55 dark:border-[#4ADE80]/55"
                  style={{ width: LIVE_W, height: SEG_H }}
                >
                  <svg
                    width={LIVE_W}
                    height={SEG_H}
                    viewBox={`0 0 ${LIVE_W} ${SEG_H}`}
                    className="block"
                    aria-label="الموجة الصوتية المباشرة الآن"
                  >
                    {Array.from({ length: GRID_LINES }, (_, g) => {
                      const gx = ((g + 1) / (GRID_LINES + 1)) * LIVE_W;
                      return (
                        <line
                          key={g}
                          x1={gx}
                          y1={3}
                          x2={gx}
                          y2={SEG_H - 3}
                          stroke="currentColor"
                          strokeWidth="0.9"
                          className="text-[#EAE4D8] mono:text-neutral-200 dark:text-[#27231E]"
                        />
                      );
                    })}
                    <line
                      x1={0}
                      y1={MID_Y}
                      x2={LIVE_W}
                      y2={MID_Y}
                      stroke="currentColor"
                      strokeWidth="0.9"
                      className="text-[#D8CEBC] dark:text-[#332E27]"
                    />
                    <path
                      d={mountainArea(liveSamples.map((v) => Math.abs(v)), LIVE_W, MID_Y, AMP)}
                      fill="#15803D"
                      fillOpacity={0.14}
                    />
                    <path
                      d={buildWavePath(toMountain(liveSamples.map((v) => Math.abs(v))), LIVE_W, MID_Y, AMP)}
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className={
                        isSpeakingNow
                          ? 'text-[#14532D] mono:text-black dark:text-[#4ADE80]'
                          : 'text-[#8A7F6E] dark:text-[#787063]'
                      }
                    />
                  </svg>

                  <div
                    dir="rtl"
                    className="absolute top-1 right-1 px-1 py-0.2 rounded bg-[#14532D] mono:bg-black dark:bg-[#2E7D4F] text-[#FCF9F2] text-[8.5px] font-semibold"
                  >
                    {isCalibrationMode
                      ? `تكرار ${toArabicDigits(segments.length + 1)}`
                      : 'مباشر'}
                  </div>
                </div>

                <TimeRuler startMs={liveStartMs} durationMs={liveDurationMs} width={LIVE_W} />
                <div
                  dir="rtl"
                  className="mt-1 text-[10px] font-bold tabular-nums text-[#14532D] mono:text-black dark:text-[#4ADE80]"
                >
                  {formatSegmentClock(liveDurationMs)}
                </div>
              </div>
            </div>
          )}

          {/* Placeholder remaining slots during 5-rep calibration */}
          {remainingSlots > 0 &&
            Array.from({ length: remainingSlots }, (_, idx) => {
              const slotNum = segments.length + (isActiveCapture ? 2 : 1) + idx;
              return (
                <div key={`slot-${slotNum}`} className="inline-flex items-stretch shrink-0">
                  <div className="flex flex-col items-center opacity-55">
                    <div
                      className="relative bg-[#F5EFE2]/60 mono:bg-neutral-50 dark:bg-[#1E1B17]/60 border border-dashed border-[#D8CEBC] mono:border-neutral-300 dark:border-[#322D25] flex flex-col items-center justify-center text-center px-1.5"
                      style={{ width: SLOT_W, height: SEG_H }}
                    >
                      <span className="text-[10px] font-bold text-[#7A6F5D] dark:text-[#9E9484]">
                        الجزء {toArabicDigits(slotNum)}
                      </span>
                    </div>
                    <div className="mt-1 text-[9.5px] tabular-nums text-[#9A8E7A]">٠٠:٠٠</div>
                  </div>
                </div>
              );
            })}

          {segments.length === 0 && !isActiveCapture && !isCalibrationMode && (
            <div
              dir="rtl"
              className="w-full py-3 text-center text-[11px] text-[#7A6F5D] dark:text-[#9E9484]"
            >
              تظهر هنا موجات صوتك مقسّمة بالخط الأحمر مع تلوين الأجزاء المتطابقة بالأخضر فور البدء.
            </div>
          )}
          </div>
        </div>
      </div>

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
            <div className="px-2 py-1 bg-[#14532D] mono:bg-black text-white text-[11px] font-bold flex items-center justify-between">
              <span>التراكمي</span>
              <span className="font-normal text-[9.5px] opacity-90">كل خطوة تضيف نموذجاً وتقارنه بكل ما قبله — لا يقارَن نموذج بنفسه</span>
            </div>
            <div className="overflow-x-auto">
              <table className="text-[10px] tabular-nums whitespace-nowrap">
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

      {/* Compact Visual Legend */}
      {showMechanismLegend && (
        <div
          dir="rtl"
          className="pt-1.5 border-t border-[#E6DEC9] mono:border-neutral-200 dark:border-[#2B2620] flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[9.5px] text-[#5D5344] dark:text-[#B8AE9E]"
        >
          <span className="inline-flex items-center gap-1">
            <span aria-hidden="true" className="w-2.5 h-2.5 rounded-full bg-[#22E584]/70" />
            <span>أخضر فاقع: تطابق</span>
          </span>

          <span className="inline-flex items-center gap-1">
            <span aria-hidden="true" className="w-2.5 h-2.5 rounded-full bg-[#15803D]/70" />
            <span>أخضر غامق: متقارب فريد</span>
          </span>

          <span className="inline-flex items-center gap-1">
            <span aria-hidden="true" className="w-[1.5px] h-3 rounded-full bg-[#EF4444]/90" />
            <span>خط أحمر: نهاية/بداية الجزء</span>
          </span>
        </div>
      )}
    </div>
  );
};


/**
 * Shared Arabic Recitation Normalization & Acoustic Voiceprint DSP Engine
 * used by Kaleem (التلاوة + المسبحة الصوتية).
 */

const ARABIC_DIACRITICS_REGEX =
  /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640\u06DF-\u06E8\u06EA-\u06ED]/g;

/** Normalizes Uthmani Quranic or spoken Arabic words for reliable real-time speech matching */
export function normalizeArabicWord(raw: string): string {
  return raw
    .replace(ARABIC_DIACRITICS_REGEX, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/[^\u0621-\u064A]/g, '')
    .trim();
}

export function levenshteinDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;

  const prev = new Array<number>(b.length + 1);
  const curr = new Array<number>(b.length + 1);
  for (let j = 0; j <= b.length; j++) prev[j] = j;

  for (let i = 1; i <= a.length; i++) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= b.length; j++) prev[j] = curr[j];
  }
  return prev[b.length];
}

/** Similarity score [0..1] between a spoken Arabic word and a target Quranic word */
export function arabicWordSimilarity(spokenRaw: string, targetRaw: string): number {
  const spoken = normalizeArabicWord(spokenRaw);
  const target = normalizeArabicWord(targetRaw);
  if (!spoken || !target) return 0;
  if (spoken === target) return 1;

  // Handle Uthmani orthography omissions (e.g., الرحمن vs الرحمان, الصلوة vs الصلاه)
  const spokenSlim = spoken.replace(/ا/g, '');
  const targetSlim = target.replace(/ا/g, '');
  if (spokenSlim.length >= 2 && spokenSlim === targetSlim) return 0.94;

  if (spoken.includes(target) || target.includes(spoken)) {
    const ratio = Math.min(spoken.length, target.length) / Math.max(spoken.length, target.length);
    if (ratio >= 0.65) return 0.86;
  }

  const maxLen = Math.max(spoken.length, target.length);
  const dist = levenshteinDistance(spoken, target);
  return Math.max(0, 1 - dist / maxLen);
}

// ============================================================================
// Acoustic Voiceprint ID Engine (المسبحة الصوتية)
// ============================================================================

export const ENVELOPE_BINS = 32;

export type MatchTier = 'exact' | 'close' | 'none';

export interface VoiceSegmentRecord {
  id: string;
  index: number;
  durationMs: number;
  /** Normalized 32-bin RMS amplitude envelope [0..1] */
  envelope: number[];
  /** Signed bipolar waveform samples [-1..1] for realistic oscilloscope rendering */
  waveform: number[];
  /** Indices [0..31] of unique acoustic peaks */
  peakIndices: number[];
  /** [startRatio, endRatio] in [0..1] spanning the dominant unique acoustic peaks cluster */
  peakSpan: [number, number];
  /** Match evaluation (populated from segment 2 onward in calibration, and on every live utterance) */
  durationScore: number;
  boundaryScore: number;
  peaksScore: number;
  overallScore: number;
  durationTier: MatchTier;
  peaksTier: MatchTier;
  /** Per-bin rise/fall contour match tiers [length = ENVELOPE_BINS] to color matching parts of the waveform line green */
  contourMatchTiers?: MatchTier[];
  matched: boolean;
  /** True when this segment was stamped manually via Sabhah tap */
  manualBoundary?: boolean;
  /** Lama: the peaks that found a twin in the voiceprint (coloured, and counted under the part) */
  matchedPeakIndices?: number[];
  /** Lama: share of high-frequency hiss (above 3 kHz) in each of the 32 bins — where س، غ، ف live */
  hfEnvelope?: number[];
  /** Lama: the training sample's own hiss bins and valleys, or — on a live part — the ones that met the training signature */
  signatureHits?: number[];
  /** how many signature marks (hiss + valleys) the training samples agreed on */
  signatureTotal?: number;
  /** Lama: «نموذج N» — the part's number since training began */
  modelNo?: number;
  /** Lama: «أستغفر الله k» — which repetition of the dhikr it was counted as (unset = not counted) */
  dhikrNo?: number;
}

/** Lama: how many bends (every rise turning to a fall, and every fall turning to a rise) sit on matched contour. */
export function countMatchedBends(envelope: number[], tiers: MatchTier[] | undefined): number {
  if (!tiers) return 0;
  let bends = 0;
  for (let i = 1; i < envelope.length - 1; i++) {
    if (!tiers[i] || tiers[i] === 'none') continue;
    const up = envelope[i] - envelope[i - 1];
    const down = envelope[i + 1] - envelope[i];
    if ((up > 0.01 && down < -0.01) || (up < -0.01 && down > 0.01)) bends += 1;
  }
  return bends;
}

export interface VoiceprintID {
  id: string;
  code: string;
  label: string;
  target: number;
  durationMs: number;
  /** Normalized 32-bin RMS amplitude envelope [0..1] */
  envelope: number[];
  /** Indices [0..31] of prominent local acoustic peaks (قمم المستويات الصوتية الفريدة) */
  peakIndices: number[];
  /** Relative onset energy in first 15% of utterance (نقطة البداية) */
  onsetEnergy: number;
  /** Relative offset energy in last 15% of utterance (نقطة النهاية) */
  offsetEnergy: number;
  /** Peak RMS level during reference recording */
  refPeakRms: number;
  /** Number of calibration samples averaged into this voiceprint (default 5) */
  sampleCount?: number;
  /** Calibration segments recorded during the 5-rep test */
  calibrationSegments?: VoiceSegmentRecord[];
  /** Lama: optional extra models per dhikr — recited loud, normal or soft (more accuracy for whoever wants it) */
  level?: 'loud' | 'normal' | 'soft';
  /** Lama: how many confident parts the model has learned from in use */
  learnedCount?: number;
  /** Lama: learned in training — the room's silence and her speaking level (raw RMS) */
  silenceRms?: number;
  speechRms?: number;
  /** Lama: the signature the training samples agree on (≥ 4 of 5): hiss bins (س غ ف) and valleys (قيعان) */
  hissBins?: number[];
  valleyBins?: number[];
  createdAt: number;
}

export interface VoiceprintMatchResult {
  matched: boolean;
  overallScore: number; // 0..100
  durationScore: number; // 0..100 (المدة)
  boundaryScore: number; // 0..100 (نقطة البداية والنهاية)
  peaksScore: number; // 0..100 (قمم المستويات الصوتية الفريدة)
  durationTier: MatchTier;
  peaksTier: MatchTier;
  candidateDurationMs: number;
  candidateEnvelope: number[];
  candidatePeaks: number[];
  candidatePeakSpan: [number, number];
}

/** Classifies a 0..100 factor score into exact match (أخضر فاقع), close unique value (أخضر غامق), or none */
export function classifyMatchTier(
  score: number,
  exactThreshold = 82,
  closeThreshold = 58
): MatchTier {
  if (score >= exactThreshold) return 'exact';
  if (score >= closeThreshold) return 'close';
  return 'none';
}

/** Computes [startRatio, endRatio] window covering the dominant unique peak cluster for visual highlight box */
export function computePeakSpan(
  envelope: number[],
  peakIndices: number[]
): [number, number] {
  const bins = Math.max(1, envelope.length);
  if (peakIndices.length === 0) {
    return [0.28, 0.72];
  }
  // Focus on the strongest peaks (>= 55% of max peak height) so the green box frames the unique core peaks cleanly
  const peakHeights = peakIndices.map((idx) => envelope[idx] ?? 0);
  const maxPeak = Math.max(0.01, ...peakHeights);
  const prominent = peakIndices.filter((idx) => (envelope[idx] ?? 0) >= maxPeak * 0.55);
  const active = prominent.length > 0 ? prominent : peakIndices;

  const minIdx = Math.min(...active);
  const maxIdx = Math.max(...active);
  const pad = Math.max(2, Math.round(bins * 0.08));
  const startRatio = Math.max(0.06, (minIdx - pad) / (bins - 1));
  const endRatio = Math.min(0.94, (maxIdx + pad) / (bins - 1));
  if (endRatio - startRatio < 0.22) {
    const mid = (startRatio + endRatio) / 2;
    return [Math.max(0.06, mid - 0.14), Math.min(0.94, mid + 0.14)];
  }
  return [Number(startRatio.toFixed(3)), Number(endRatio.toFixed(3))];
}

/** Downsamples raw RMS envelope into a bipolar oscillating waveform [-1..1] for authentic oscilloscope rendering */
export function buildOscilloscopeWaveform(
  rmsFrames: number[],
  points = 56
): number[] {
  const env = buildNormalizedEnvelope(rmsFrames, points);
  const out = new Array<number>(points);
  for (let i = 0; i < points; i++) {
    // Modulate envelope with crisp harmonic carrier so each syllable burst renders like an authentic acoustic wave
    const phase = i * 1.18;
    const carrier = Math.sin(phase) * 0.82 + Math.sin(phase * 2.15 + 0.6) * 0.18;
    out[i] = Number((env[i] * carrier).toFixed(3));
  }
  return out;
}

/** Resamples raw RMS frames into a fixed 32-bin normalized envelope [0..1] */
export function buildNormalizedEnvelope(frames: number[], bins = ENVELOPE_BINS): number[] {
  if (frames.length === 0) return new Array(bins).fill(0);
  const resampled = new Array<number>(bins).fill(0);
  const step = frames.length / bins;

  for (let i = 0; i < bins; i++) {
    const start = Math.floor(i * step);
    const end = Math.max(start + 1, Math.floor((i + 1) * step));
    let sum = 0;
    let count = 0;
    for (let j = start; j < end && j < frames.length; j++) {
      sum += frames[j];
      count++;
    }
    resampled[i] = count > 0 ? sum / count : 0;
  }

  // Light 3-point smoothing to remove micro-jitter while preserving syllable peaks
  const smoothed = resampled.map((v, idx) => {
    const prev = resampled[Math.max(0, idx - 1)];
    const next = resampled[Math.min(bins - 1, idx + 1)];
    return prev * 0.2 + v * 0.6 + next * 0.2;
  });

  const maxVal = Math.max(0.0001, ...smoothed);
  return smoothed.map((v) => Number((v / maxVal).toFixed(4)));
}

/** Extracts indices of unique prominent acoustic peaks (syllable/stress peaks) */
export function extractUniquePeaks(envelope: number[]): number[] {
  const peaks: number[] = [];
  const minPeakHeight = 0.28;
  const minProminence = 0.06;

  for (let i = 1; i < envelope.length - 1; i++) {
    const curr = envelope[i];
    if (curr >= minPeakHeight && curr >= envelope[i - 1] && curr >= envelope[i + 1]) {
      const leftMin = Math.min(...envelope.slice(Math.max(0, i - 3), i));
      const rightMin = Math.min(...envelope.slice(i + 1, Math.min(envelope.length, i + 4)));
      if (curr - Math.max(leftMin, rightMin) >= minProminence || curr >= 0.72) {
        // Avoid adjacent duplicate peaks within 2 bins
        if (peaks.length === 0 || i - peaks[peaks.length - 1] >= 2) {
          peaks.push(i);
        } else if (curr > envelope[peaks[peaks.length - 1]]) {
          peaks[peaks.length - 1] = i;
        }
      }
    }
  }

  if (peaks.length === 0 && envelope.length > 0) {
    let maxIdx = 0;
    for (let i = 1; i < envelope.length; i++) {
      if (envelope[i] > envelope[maxIdx]) maxIdx = i;
    }
    peaks.push(maxIdx);
  }

  return peaks;
}

/** Builds a complete VoiceprintID object from captured RMS frames and utterance duration */
export function createVoiceprintFromFrames(params: {
  label: string;
  target: number;
  rawFrames: number[];
  durationMs: number;
}): VoiceprintID {
  const { label, target, rawFrames, durationMs } = params;
  const envelope = buildNormalizedEnvelope(rawFrames, ENVELOPE_BINS);
  const peakIndices = extractUniquePeaks(envelope);
  const onsetSlice = envelope.slice(0, 5);
  const offsetSlice = envelope.slice(-5);
  const onsetEnergy = onsetSlice.reduce((a, b) => a + b, 0) / Math.max(1, onsetSlice.length);
  const offsetEnergy = offsetSlice.reduce((a, b) => a + b, 0) / Math.max(1, offsetSlice.length);
  const refPeakRms = Math.max(0.01, ...rawFrames);

  const hashNum = Math.abs(
    Math.round(durationMs * 7 + peakIndices.reduce((acc, p, idx) => acc + p * (idx + 13), 17))
  )
    .toString(16)
    .toUpperCase()
    .slice(0, 4)
    .padStart(4, '0');

  return {
    id: `vp-${Date.now()}`,
    code: `VP-${hashNum}`,
    label: label.trim() || 'ذكر صوتي',
    target: Math.max(1, target),
    durationMs: Math.max(250, Math.round(durationMs)),
    envelope,
    peakIndices,
    onsetEnergy: Number(onsetEnergy.toFixed(3)),
    offsetEnergy: Number(offsetEnergy.toFixed(3)),
    refPeakRms,
    sampleCount: 1,
    createdAt: Date.now(),
  };
}

/** Averages 5 (or N) recorded calibration segments into a highly reliable multi-sample VoiceprintID */
export function createVoiceprintFromSegments(params: {
  label: string;
  target: number;
  segments: VoiceSegmentRecord[];
  silenceRms?: number;
  speechRms?: number;
}): VoiceprintID {
  const { label, target, segments, silenceRms, speechRms } = params;
  const signature = trainingSignature(segments);
  const valid = segments.length > 0 ? segments : [];
  const avgDurationMs =
    valid.length > 0
      ? Math.round(valid.reduce((acc, s) => acc + s.durationMs, 0) / valid.length)
      : 1500;

  const avgEnv = new Array<number>(ENVELOPE_BINS).fill(0);
  if (valid.length > 0) {
    for (let i = 0; i < ENVELOPE_BINS; i++) {
      let sum = 0;
      for (const seg of valid) {
        sum += seg.envelope[i] ?? 0;
      }
      avgEnv[i] = sum / valid.length;
    }
  }
  const maxEnv = Math.max(0.0001, ...avgEnv);
  const normalizedEnv = avgEnv.map((v) => Number((v / maxEnv).toFixed(4)));
  const peakIndices = extractUniquePeaks(normalizedEnv);

  const onsetSlice = normalizedEnv.slice(0, 5);
  const offsetSlice = normalizedEnv.slice(-5);
  const onsetEnergy = onsetSlice.reduce((a, b) => a + b, 0) / Math.max(1, onsetSlice.length);
  const offsetEnergy = offsetSlice.reduce((a, b) => a + b, 0) / Math.max(1, offsetSlice.length);

  const hashNum = Math.abs(
    Math.round(avgDurationMs * 11 + peakIndices.reduce((acc, p, idx) => acc + p * (idx + 17), 31))
  )
    .toString(16)
    .toUpperCase()
    .slice(0, 4)
    .padStart(4, '0');

  return {
    id: `vp-${Date.now()}`,
    code: `VP-${hashNum}`,
    label: label.trim() || 'ذكر صوتي',
    target: Math.max(1, target),
    durationMs: Math.max(250, avgDurationMs),
    envelope: normalizedEnv,
    peakIndices,
    onsetEnergy: Number(onsetEnergy.toFixed(3)),
    offsetEnergy: Number(offsetEnergy.toFixed(3)),
    refPeakRms: 0.15,
    sampleCount: valid.length,
    calibrationSegments: valid,
    silenceRms,
    speechRms,
    hissBins: signature.hissBins,
    valleyBins: signature.valleyBins,
    createdAt: Date.now(),
  };
}

/** Computes shifted cosine similarity between two equal-length envelopes */
function shiftedEnvelopeCorrelation(a: number[], b: number[]): number {
  let best = 0;
  for (let shift = -2; shift <= 2; shift++) {
    let dot = 0;
    let magA = 0;
    let magB = 0;
    for (let i = 0; i < a.length; i++) {
      const j = i + shift;
      if (j < 0 || j >= b.length) continue;
      dot += a[i] * b[j];
      magA += a[i] * a[i];
      magB += b[j] * b[j];
    }
    const denom = Math.sqrt(magA * magB);
    if (denom > 0) {
      best = Math.max(best, dot / denom);
    }
  }
  return best;
}

/**
 * Evaluates a live spoken utterance against a recorded VoiceprintID across all 3 criteria:
 * 1. المدة (Duration) -> green horizontal line (bright = exact, dark = close unique)
 * 2. نقطة البداية والنهاية (Start & End boundary attack/decay profile) -> red vertical boundary markers
 * 3. قمم المستويات الصوتية الفريدة (Unique acoustic peaks) -> green box over peaks (bright = exact, dark = close unique)
 */
export function matchUtteranceToVoiceprint(
  ref: VoiceprintID,
  candidateFrames: number[],
  candidateDurationMs: number,
  thresholdPct = 64
): VoiceprintMatchResult {
  const candidateEnvelope = buildNormalizedEnvelope(candidateFrames, ENVELOPE_BINS);
  const candidatePeaks = extractUniquePeaks(candidateEnvelope);
  const candidatePeakSpan = computePeakSpan(candidateEnvelope, candidatePeaks);

  // Factor 1: Duration match (المدة)
  const durationRatio =
    Math.min(ref.durationMs, candidateDurationMs) /
    Math.max(1, Math.max(ref.durationMs, candidateDurationMs));
  // Forgive natural +-14% speaking tempo variance
  const durationScore = Math.round(Math.min(1, durationRatio / 0.88) * 100);

  // Factor 2: Start & End Boundary profile match (نقطة البداية والنهاية)
  const candOnset =
    candidateEnvelope.slice(0, 5).reduce((a, b) => a + b, 0) / 5;
  const candOffset =
    candidateEnvelope.slice(-5).reduce((a, b) => a + b, 0) / 5;
  const onsetDiff = Math.abs(ref.onsetEnergy - candOnset);
  const offsetDiff = Math.abs(ref.offsetEnergy - candOffset);
  const boundarySim = Math.max(0, 1 - (onsetDiff + offsetDiff) * 0.85);
  const boundaryScore = Math.round(boundarySim * 100);

  // Factor 3: Unique Acoustic Peaks & Envelope Correlation (قمم المستويات الصوتية الفريدة)
  const contourCorr = shiftedEnvelopeCorrelation(ref.envelope, candidateEnvelope);

  // Peak count & peak position alignment
  const maxPeaks = Math.max(1, Math.max(ref.peakIndices.length, candidatePeaks.length));
  const peakCountSim =
    1 - Math.abs(ref.peakIndices.length - candidatePeaks.length) / Math.max(2, maxPeaks);

  let alignedPeaks = 0;
  for (const rp of ref.peakIndices) {
    const closest = candidatePeaks.reduce(
      (best, cp) => Math.min(best, Math.abs(cp - rp)),
      99
    );
    if (closest <= 4) alignedPeaks += 1;
    else if (closest <= 6) alignedPeaks += 0.5;
  }
  const peakPosSim = alignedPeaks / Math.max(1, ref.peakIndices.length);
  const peaksScore = Math.round(
    Math.min(1, contourCorr * 0.52 + peakPosSim * 0.3 + Math.max(0, peakCountSim) * 0.18) * 100
  );

  // Weighted overall confidence score
  const overallScore = Math.round(
    durationScore * 0.3 + boundaryScore * 0.22 + peaksScore * 0.48
  );

  const durationTier = classifyMatchTier(durationScore, 84, 60);
  const peaksTier = classifyMatchTier(peaksScore, 80, 56);

  const matched =
    overallScore >= thresholdPct &&
    durationScore >= 45 &&
    peaksScore >= 52;

  return {
    matched,
    overallScore,
    durationScore,
    boundaryScore,
    peaksScore,
    durationTier,
    peaksTier,
    candidateDurationMs: Math.round(candidateDurationMs),
    candidateEnvelope,
    candidatePeaks,
    candidatePeakSpan,
  };
}

/**
 * Compares the rise-and-fall acoustic contour (أشكال الارتفاع والانخفاض) bin-by-bin
 * against the reference envelope so matching parts of the waveform line can be colored green.
 */
export function computeContourMatchTiers(
  refEnvelope: number[],
  candEnvelope: number[]
): MatchTier[] {
  const n = Math.min(refEnvelope.length, candEnvelope.length);
  if (n === 0) return [];

  const raw: MatchTier[] = new Array<MatchTier>(n).fill('none');
  for (let i = 0; i < n; i++) {
    const cVal = candEnvelope[i];
    const cPrev = candEnvelope[Math.max(0, i - 1)];
    const cNext = candEnvelope[Math.min(n - 1, i + 1)];
    const cSlopeUp = cVal - cPrev;
    const cSlopeDown = cNext - cVal;

    // Ignore near-silent flat floor so only real rise/fall vocal shapes light up green
    if (cVal < 0.14 && Math.abs(cSlopeUp) < 0.05 && Math.abs(cSlopeDown) < 0.05) {
      raw[i] = 'none';
      continue;
    }

    let bestSim = 0;
    for (let shift = -1; shift <= 1; shift++) {
      const j = i + shift;
      if (j < 0 || j >= n) continue;
      const rVal = refEnvelope[j];
      const rPrev = refEnvelope[Math.max(0, j - 1)];
      const rNext = refEnvelope[Math.min(n - 1, j + 1)];
      if (rVal < 0.12) continue;

      const rSlopeUp = rVal - rPrev;
      const rSlopeDown = rNext - rVal;

      const levelSim = Math.max(0, 1 - Math.abs(cVal - rVal) * 1.45);
      const slopeDiff =
        (Math.abs(cSlopeUp - rSlopeUp) + Math.abs(cSlopeDown - rSlopeDown)) * 1.35;
      const slopeSim = Math.max(0, 1 - slopeDiff);
      // Same rise/fall direction bonus
      const sameDir =
        (cSlopeUp >= 0 && rSlopeUp >= 0) || (cSlopeUp <= 0 && rSlopeUp <= 0) ? 0.08 : 0;

      const sim = Math.min(1, levelSim * 0.52 + slopeSim * 0.44 + sameDir);
      if (sim > bestSim) bestSim = sim;
    }

    if (bestSim >= 0.78) raw[i] = 'exact';
    else if (bestSim >= 0.56) raw[i] = 'close';
    else raw[i] = 'none';
  }

  // Light 1-bin continuity smoothing so matched rise/fall arcs render cleanly
  return raw.map((tier, i) => {
    if (tier !== 'none') return tier;
    const left = raw[i - 1];
    const right = raw[i + 1];
    if (left && right && left !== 'none' && right !== 'none') {
      return left === 'exact' && right === 'exact' ? 'exact' : 'close';
    }
    return 'none';
  });
}

/** Builds a visual VoiceSegmentRecord from captured frames, scoring it against prior reference segments if present */
export function buildVoiceSegmentRecord(params: {
  index: number;
  rawFrames: number[];
  durationMs: number;
  referenceVp: VoiceprintID | null;
  thresholdPct?: number;
  manualBoundary?: boolean;
  /** per-frame high-frequency share, same length as rawFrames */
  hfFrames?: number[];
}): VoiceSegmentRecord {
  const {
    index,
    rawFrames,
    durationMs,
    referenceVp,
    thresholdPct = 64,
    manualBoundary = false,
    hfFrames = [],
  } = params;
  const hfEnvelope = binAverage(hfFrames, ENVELOPE_BINS);

  const safeFrames = rawFrames.length >= 4 ? rawFrames : [0.05, 0.2, 0.45, 0.25, 0.1];
  const envelope = buildNormalizedEnvelope(safeFrames, ENVELOPE_BINS);
  const peakIndices = extractUniquePeaks(envelope);
  const peakSpan = computePeakSpan(envelope, peakIndices);
  const waveform = buildOscilloscopeWaveform(safeFrames, 56);

  if (!referenceVp) {
    // First calibration segment serves as the initial baseline (exact reference)
    return {
      id: `seg-${Date.now()}-${index}`,
      index,
      durationMs: Math.max(250, Math.round(durationMs)),
      envelope,
      waveform,
      peakIndices,
      peakSpan,
      durationScore: 100,
      boundaryScore: 100,
      peaksScore: 100,
      overallScore: 100,
      durationTier: 'exact',
      peaksTier: 'exact',
      contourMatchTiers: envelope.map((v) => (v >= 0.3 ? 'exact' : 'none')),
      matched: true,
      manualBoundary,
      matchedPeakIndices: peakIndices,
      hfEnvelope,
      signatureHits: [...hissBinsOf(hfEnvelope), ...valleyBinsOf(envelope)],
    };
  }

  const res = matchUtteranceToVoiceprint(referenceVp, safeFrames, durationMs, thresholdPct);
  const contourMatchTiers = computeContourMatchTiers(referenceVp.envelope, res.candidateEnvelope);
  const record: VoiceSegmentRecord = {
    id: `seg-${Date.now()}-${index}`,
    index,
    durationMs: res.candidateDurationMs,
    envelope: res.candidateEnvelope,
    waveform,
    peakIndices: res.candidatePeaks,
    peakSpan: res.candidatePeakSpan,
    durationScore: res.durationScore,
    boundaryScore: res.boundaryScore,
    peaksScore: res.peaksScore,
    overallScore: res.overallScore,
    durationTier: res.durationTier,
    peaksTier: res.peaksTier,
    contourMatchTiers,
    matched: res.matched,
    manualBoundary,
    matchedPeakIndices: res.candidatePeaks.filter((cp) =>
      referenceVp.peakIndices.some((rp) => Math.abs(rp - cp) <= 4)
    ),
    hfEnvelope,
  };
  // Lama: matched against the training samples' agreed signature, never against itself
  record.signatureHits = signatureHitsFor(referenceVp, record);
  record.signatureTotal = (referenceVp.hissBins?.length ?? 0) + (referenceVp.valleyBins?.length ?? 0);
  return record;
}

export const HELPER_RECITERS = [
  { id: 'ar.alafasy', name: 'مشاري العفاسي' },
  { id: 'ar.husary', name: 'محمود خليل الحصري' },
  { id: 'ar.abdulbasitmurattal', name: 'عبد الباسط عبد الصمد' },
] as const;

export type HelperReciterId = (typeof HELPER_RECITERS)[number]['id'];

export function getAyahAudioUrl(reciterId: HelperReciterId, globalAyahNumber: number): string {
  // عبد الباسط has no 128 kbps files on this server
  const rate = reciterId === 'ar.abdulbasitmurattal' ? 64 : 128;
  return `https://cdn.islamic.network/quran/audio/${rate}/${reciterId}/${globalAyahNumber}.mp3`;
}

const CORS_RECITER_FOLDERS: Record<HelperReciterId, string> = {
  'ar.alafasy': 'Alafasy_128kbps',
  'ar.husary': 'Husary_128kbps',
  'ar.abdulbasitmurattal': 'Abdul_Basit_Murattal_192kbps',
};

/**
 * Returns a CORS-enabled (`Access-Control-Allow-Origin: *`) MP3 URL from everyayah.com
 * so Web Audio AnalyserNode can read real live sound levels & waveforms without CORS tainting.
 */
export function getCorsAyahAudioUrl(
  reciterId: HelperReciterId,
  surahNumber: number,
  ayahInSurah: number
): string {
  const folder = CORS_RECITER_FOLDERS[reciterId] ?? CORS_RECITER_FOLDERS['ar.alafasy'];
  const sss = String(Math.max(1, Math.min(114, surahNumber))).padStart(3, '0');
  const aaa = String(Math.max(1, ayahInSurah)).padStart(3, '0');
  return `https://everyayah.com/data/${folder}/${sss}${aaa}.mp3`;
}

/**
 * Extracts normalized [0..1] sound level bars from a Web Audio AnalyserNode
 * focusing on human voice frequency bands (~100 Hz – 4.5 kHz) for vivid visual feedback.
 */
export function extractAnalyserLevelBars(
  analyser: AnalyserNode,
  freqBuf: Uint8Array<ArrayBuffer>,
  barCount = 28
): { bars: number[]; peak: number } {
  analyser.getByteFrequencyData(freqBuf);
  // Focus on lower ~55% of FFT bins where Arabic speech harmonics live
  const usableBins = Math.max(barCount, Math.floor(freqBuf.length * 0.52));
  const step = usableBins / barCount;
  const bars = new Array<number>(barCount);
  let peak = 0;

  for (let i = 0; i < barCount; i++) {
    const start = Math.floor(i * step);
    const end = Math.max(start + 1, Math.floor((i + 1) * step));
    let maxInBin = 0;
    let sumInBin = 0;
    for (let j = start; j < end && j < freqBuf.length; j++) {
      const v = freqBuf[j];
      sumInBin += v;
      if (v > maxInBin) maxInBin = v;
    }
    const avg = sumInBin / Math.max(1, end - start);
    const blended = (maxInBin * 0.65 + avg * 0.35) / 255;
    // Slight gamma boost so natural recitation dynamics are crisp & clearly legible
    const shaped = Math.min(1, Math.pow(blended, 0.78) * 1.18);
    bars[i] = Number(shaped.toFixed(3));
    if (shaped > peak) peak = shaped;
  }

  return { bars, peak };
}

/** Generates a realistic voice-spectrum bar array from a scalar RMS amplitude when fallback runs */
export function buildSyntheticLevelBars(
  level: number,
  phaseSeed: number,
  barCount = 28
): number[] {
  const clamped = Math.max(0, Math.min(1, level));
  const bars = new Array<number>(barCount);
  for (let i = 0; i < barCount; i++) {
    const normPos = i / Math.max(1, barCount - 1);
    // Voice formant bell curve peaking in low-mid frequencies
    const formant =
      0.55 +
      0.45 * Math.exp(-Math.pow((normPos - 0.34) / 0.28, 2)) +
      0.28 * Math.exp(-Math.pow((normPos - 0.68) / 0.2, 2));
    const ripple =
      0.72 +
      0.28 * Math.sin(phaseSeed * 0.45 + i * 0.9) * Math.cos(phaseSeed * 0.23 - i * 0.4);
    bars[i] = Number(Math.min(1, Math.max(0.03, clamped * formant * ripple)).toFixed(3));
  }
  return bars;
}


/* ───────── Lama (Dec 2026): four separate yardsticks, each counted on its own, so a test
   recording shows which one finds the dhikr most truly ───────── */

/** Share of the utterance from its first real peak to the silence that ends it (المدة: من أول قمة إلى أول صمت). */
function firstPeakToSilenceShare(envelope: number[]): number {
  const n = envelope.length;
  if (n < 3) return 1;
  const max = Math.max(0.01, ...envelope);
  for (let i = 0; i < n; i++) {
    const v = envelope[i];
    const prev = envelope[Math.max(0, i - 1)];
    const next = envelope[Math.min(n - 1, i + 1)];
    if (v >= max * 0.5 && v >= prev && v >= next) return (n - i) / n;
  }
  return 1;
}

/** How many yardsticks said yes — used to pick, among a dhikr's models, the one nearest to yes. */
export function yesCount(v: CriteriaVerdict): number {
  return (v.peaks ? 1 : 0) + (v.duration ? 1 : 0) + (v.contour ? 1 : 0) + (v.signature ? 1 : 0);
}

export interface CriteriaVerdict {
  /** تطابق القمم الصوتية */
  peaks: boolean;
  /** تطابق المدة — من أول قمة إلى أول صمت */
  duration: boolean;
  /** رسمة الجبال — القمم والقيعان المتطابقة */
  contour: boolean;
  /** الحروف المميزة: agrees (hiss س غ ف + valleys) with at least 3 of the 5 training samples */
  signature: boolean;
}

export function judgeSegmentCriteria(ref: VoiceprintID, seg: VoiceSegmentRecord): CriteriaVerdict {
  const refSpan = ref.durationMs * firstPeakToSilenceShare(ref.envelope);
  const segSpan = seg.durationMs * firstPeakToSilenceShare(seg.envelope);
  const spanRatio = Math.min(refSpan, segSpan) / Math.max(1, Math.max(refSpan, segSpan));

  const tiers = seg.contourMatchTiers ?? [];
  let voiced = 0;
  let matched = 0;
  seg.envelope.forEach((v, i) => {
    if (v < 0.14) return;
    voiced += 1;
    if (tiers[i] && tiers[i] !== 'none') matched += 1;
  });

  return {
    peaks: seg.peaksTier !== 'none',
    duration: spanRatio >= 0.8,
    contour: voiced > 0 && matched / voiced >= 0.6,
    // agrees with at least 3 of the 5 training samples
    signature: (() => {
      const { votes, total } = sampleVotes(seg, ref.calibrationSegments ?? []);
      return total > 0 && votes >= Math.ceil(total * 0.6);
    })(),
  };
}

/** How many times the dhikr's words appear, in order, in what the speech-to-text heard (التعرّف بالكتابة). */
export function countPhraseInTranscript(transcript: string, phrase: string): number {
  const said = transcript.split(/\s+/).map(normalizeArabicWord).filter(Boolean);
  const want = phrase.split(/\s+/).map(normalizeArabicWord).filter(Boolean);
  if (want.length === 0 || said.length === 0) return 0;
  // A long dhikr counts once its first words (up to four) are heard
  const key = want.slice(0, Math.min(4, want.length));
  let count = 0;
  let i = 0;
  while (i <= said.length - key.length) {
    let sum = 0;
    for (let k = 0; k < key.length; k++) sum += arabicWordSimilarity(said[i + k], key[k]);
    if (sum / key.length >= 0.72) {
      count += 1;
      i += key.length;
    } else {
      i += 1;
    }
  }
  return count;
}

/* ───────── Lama (Dec 2026): training by five taps → the sound value and valley that repeat ───────── */

/** Averages per-frame values into `bins` bins without normalising (keeps the true hiss share). */
export function binAverage(frames: number[], bins = ENVELOPE_BINS): number[] {
  const out = new Array<number>(bins).fill(0);
  if (frames.length === 0) return out;
  const step = frames.length / bins;
  for (let i = 0; i < bins; i++) {
    const a = Math.floor(i * step);
    const b = Math.max(a + 1, Math.floor((i + 1) * step));
    let sum = 0;
    let n = 0;
    for (let j = a; j < b && j < frames.length; j++) {
      sum += frames[j];
      n++;
    }
    out[i] = n > 0 ? Number((sum / n).toFixed(4)) : 0;
  }
  return out;
}

/** Bins where the hiss stands out within this one utterance (relative to its own level). */
export function hissBinsOf(hf: number[]): number[] {
  if (hf.length === 0) return [];
  const sorted = [...hf].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)];
  const max = sorted[sorted.length - 1];
  if (max - median < 0.04) return [];
  const cut = median + (max - median) * 0.5;
  const out: number[] = [];
  for (let i = 0; i < hf.length; i++) {
    const v = hf[i];
    if (v >= cut && v >= (hf[i - 1] ?? 0) && v >= (hf[i + 1] ?? 0)) out.push(i);
  }
  return out;
}

/** Valleys (قيعان) in the loudness: a dip that both sides rise above. */
export function valleyBinsOf(env: number[]): number[] {
  const out: number[] = [];
  for (let i = 1; i < env.length - 1; i++) {
    const v = env[i];
    if (v > env[i - 1] || v > env[i + 1]) continue;
    const left = Math.max(...env.slice(Math.max(0, i - 3), i));
    const right = Math.max(...env.slice(i + 1, Math.min(env.length, i + 4)));
    if (left - v >= 0.12 && right - v >= 0.12) {
      if (out.length === 0 || i - out[out.length - 1] >= 2) out.push(i);
    }
  }
  return out;
}

/** Marks that at least `need` of the samples share within ±1 bin — the repeated, distinctive values. */
export function agreedBins(perSample: number[][], need: number): number[] {
  const out: number[] = [];
  for (let b = 0; b < ENVELOPE_BINS; b++) {
    const votes = perSample.filter((marks) => marks.some((m) => Math.abs(m - b) <= 1)).length;
    if (votes >= need && (out.length === 0 || b - out[out.length - 1] >= 2)) out.push(b);
  }
  return out;
}

export interface TrainingSignature {
  hissBins: number[];
  valleyBins: number[];
}

export function trainingSignature(samples: VoiceSegmentRecord[]): TrainingSignature {
  const need = Math.max(2, Math.ceil(samples.length * 0.8));
  return {
    hissBins: agreedBins(samples.map((s) => hissBinsOf(s.hfEnvelope ?? [])), need),
    valleyBins: agreedBins(samples.map((s) => valleyBinsOf(s.envelope)), need),
  };
}

/** Which of the training signature's marks this live part also has (within ±2 bins). */
export function signatureHitsFor(vp: VoiceprintID, seg: VoiceSegmentRecord): number[] {
  const hiss = hissBinsOf(seg.hfEnvelope ?? []);
  const valleys = valleyBinsOf(seg.envelope);
  const hits: number[] = [];
  (vp.hissBins ?? []).forEach((b) => {
    const h = hiss.find((x) => Math.abs(x - b) <= 2);
    if (h !== undefined) hits.push(h);
  });
  (vp.valleyBins ?? []).forEach((b) => {
    const v = valleys.find((x) => Math.abs(x - b) <= 2);
    if (v !== undefined) hits.push(v);
  });
  return hits;
}

/** Percentile of raw RMS values (room silence ≈ 15th, her speaking level ≈ 90th). */
export function rmsPercentile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.floor(sorted.length * p)))];
}

/* Lama: the comparison is between the five samples — never a sample with itself. */

/** Does this part carry most of one training sample's marks (hiss + valleys, ±2 bins)? */
export function agreesWithSample(seg: VoiceSegmentRecord, sample: VoiceSegmentRecord): boolean {
  const mine = { hiss: hissBinsOf(seg.hfEnvelope ?? []), valleys: valleyBinsOf(seg.envelope) };
  const theirs = { hiss: hissBinsOf(sample.hfEnvelope ?? []), valleys: valleyBinsOf(sample.envelope) };
  const total = theirs.hiss.length + theirs.valleys.length;
  if (total === 0) return false;
  let hit = 0;
  theirs.hiss.forEach((x) => {
    if (mine.hiss.some((y) => Math.abs(y - x) <= 2)) hit += 1;
  });
  theirs.valleys.forEach((x) => {
    if (mine.valleys.some((y) => Math.abs(y - x) <= 2)) hit += 1;
  });
  return hit / total >= 0.7;
}

/** How many of the training samples (other than this one) the part agrees with. */
export function sampleVotes(
  seg: VoiceSegmentRecord,
  samples: VoiceSegmentRecord[]
): { votes: number; total: number } {
  const others = samples.filter((s) => s.id !== seg.id);
  return { votes: others.filter((s) => agreesWithSample(seg, s)).length, total: others.length };
}

/* ───────── Lama: the letters that ring out — each dhikr's distinctive letters, read from its text ───────── */

export type LetterKind = 'sibilant' | 'fricative' | 'stop' | 'hidden';

/**
 * صفيرية — strong hiss above 4 kHz; احتكاكية — softer noise; وقفة — the closure is all but silence, then a burst
 * (ب ت د ط ك ق ض and the hamza); خفية — soft letters that blend into the vowels and nearly vanish (Lama: ل، ا، ب …).
 */
export const RINGING_LETTERS: Record<string, LetterKind> = {
  // Lama's five levels: رنانة (red) → 'sibilant', واضحة/رخوة (purple) → 'fricative', توقف (blue) → 'stop', خفية (grey) → 'hidden'
  ق: 'sibilant', س: 'sibilant', ز: 'sibilant',
  ح: 'fricative', خ: 'fricative', غ: 'fricative', ع: 'fricative', ض: 'fricative', ص: 'fricative', ط: 'fricative', ظ: 'fricative', ش: 'fricative', ج: 'fricative', ث: 'fricative', ذ: 'fricative', ف: 'fricative',
  م: 'stop', ن: 'stop', د: 'stop', ب: 'stop', ك: 'stop', ت: 'stop',
  ا: 'hidden', أ: 'hidden', إ: 'hidden', آ: 'hidden', ء: 'hidden', ؤ: 'hidden', ئ: 'hidden', ى: 'hidden', ي: 'hidden', و: 'hidden', ل: 'hidden', ه: 'hidden', ر: 'hidden',
};

/** Lama: the model grows with use — a part counted with confidence joins it (the five taps stay, up to 20 learned). */
export function growVoiceprint(vp: VoiceprintID, seg: VoiceSegmentRecord): VoiceprintID {
  const all = vp.calibrationSegments ?? [];
  const taps = all.slice(0, 5);
  const learned = [...all.slice(5), seg].slice(-20);
  const grown = createVoiceprintFromSegments({
    label: vp.label,
    target: vp.target,
    segments: [...taps, ...learned],
    silenceRms: vp.silenceRms,
    speechRms: vp.speechRms,
  });
  return {
    ...grown,
    id: vp.id,
    code: vp.code,
    level: vp.level,
    createdAt: vp.createdAt,
    learnedCount: (vp.learnedCount ?? 0) + 1,
  };
}

/* ───────── Lama: a colour for each kind of letter, and finding them in the voice ─────────
   «ا"س" تـ "غف"ـر ا"لله"»: first point blue (س), second red (غف), third green (لله — the full, heavy lam). */

export type AnchorKind = 'sibilant' | 'fricative' | 'heavy' | 'stop';

export const ANCHOR_COLORS: Record<AnchorKind | 'hidden', string> = {
  // Lama's colours: رنانة red, واضحة/رخوة and the lam of «الله» purple, توقف blue, خفية grey
  sibilant: '#EF4444',
  fricative: '#7C3AED',
  heavy: '#7C3AED',
  stop: '#2563EB',
  hidden: '#64748B',
};

export const ANCHOR_NAMES: Record<AnchorKind, string> = {
  sibilant: 'رنانة',
  fricative: 'واضحة/رخوة',
  heavy: 'لام الجلالة',
  stop: 'توقف',
};

/** The points the dhikr should show, in the order they're said: letters of a kind side by side make one point. */
export function expectedAnchors(text: string): { kind: AnchorKind; label: string }[] {
  const plain = text.replace(/[ً-ٰٟۖ-ۭ]/g, '');
  const out: { kind: AnchorKind; label: string; at: number }[] = [];
  // the heavy lam of «الله / لله»
  for (let i = plain.indexOf('لله'); i >= 0; i = plain.indexOf('لله', i + 3)) out.push({ kind: 'heavy', label: 'لله', at: i });
  const chars = [...plain];
  for (let i = 0; i < chars.length; i++) {
    const kind = RINGING_LETTERS[chars[i]];
    if (kind !== 'sibilant' && kind !== 'fricative' && kind !== 'stop') continue;
    if (kind === 'stop' && (i === 0 || chars[i - 1] === ' ')) continue; // a word's opening hamza has no silence before it to find
    const prev = out[out.length - 1];
    if (prev && prev.kind === kind && kind !== 'stop' && prev.at === i - prev.label.length) {
      prev.label += chars[i];
    } else {
      out.push({ kind, label: chars[i], at: i });
    }
  }
  return out.sort((a, b) => a.at - b.at).map(({ kind, label }) => ({ kind, label }));
}

export interface FoundAnchor {
  kind: AnchorKind;
  bin: number;
  label: string;
}

/** Finds the expected points in one part: hiss peaks (strong = س, softer = غف), the loud low-hiss swell of «لله», the deepest dips. */
export function findAnchors(seg: VoiceSegmentRecord, expected: { kind: AnchorKind; label: string }[]): FoundAnchor[] {
  const env = seg.envelope;
  const hf = seg.hfEnvelope ?? [];
  const n = env.length;
  if (n === 0 || expected.length === 0) return [];
  const sorted = [...hf].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)] ?? 0;
  const maxHf = sorted[sorted.length - 1] ?? 0;
  const range = Math.max(0.0001, maxHf - median);
  const rel = (i: number) => ((hf[i] ?? 0) - median) / range;
  const isLocalMax = (arr: number[], i: number) => arr[i] >= (arr[i - 1] ?? -1) && arr[i] >= (arr[i + 1] ?? -1);

  const taken = new Set<number>();
  const free = (b: number) => ![...taken].some((t) => Math.abs(t - b) <= 1);
  const pick = (cands: number[], count: number) => {
    const chosen: number[] = [];
    for (const b of cands) {
      if (chosen.length >= count) break;
      if (free(b)) {
        chosen.push(b);
        taken.add(b);
      }
    }
    return chosen.sort((a, b) => a - b);
  };
  const want = (k: AnchorKind) => expected.filter((e) => e.kind === k);
  const label = (k: AnchorKind, bins: number[]) => bins.map((bin, i) => ({ kind: k, bin, label: want(k)[i]?.label ?? '' }));

  const hfPeaks = hf.map((_, i) => i).filter((i) => isLocalMax(hf, i) && rel(i) >= 0.25 && maxHf - median >= 0.03);
  const sib = pick([...hfPeaks].filter((i) => rel(i) >= 0.5).sort((a, b) => rel(b) - rel(a)), want('sibilant').length);
  const fri = pick([...hfPeaks].sort((a, b) => rel(b) - rel(a)), want('fricative').length);
  const hfn = hf.map((v) => (maxHf > 0 ? v / maxHf : 0));
  const heavyScore = env.map((v, i) => v * (1 - (hfn[i] ?? 0)));
  const heavy = pick(
    heavyScore.map((_, i) => i).filter((i) => isLocalMax(heavyScore, i) && env[i] >= 0.45).sort((a, b) => heavyScore[b] - heavyScore[a]),
    want('heavy').length
  );
  const stops = pick([...valleyBinsOf(env)].sort((a, b) => env[a] - env[b]), want('stop').length);
  return [...label('sibilant', sib), ...label('fricative', fri), ...label('heavy', heavy), ...label('stop', stops)].sort((a, b) => a.bin - b.bin);
}


/* ───────── Lama: a model is compared with the ones before it — never with itself — as a running (cumulative) average ───────── */

export interface PairSimilarity {
  peaks: number;
  duration: number;
  contour: number;
  letters: number;
  /** القيعان المتطابقة */
  valleys: number;
}

/** How alike two different models are on each yardstick, 0..1. */
export function pairSimilarity(a: VoiceSegmentRecord, b: VoiceSegmentRecord): PairSimilarity {
  const near = (xs: number[], ys: number[]) => (xs.length === 0 ? 0 : xs.filter((x) => ys.some((y) => Math.abs(x - y) <= 2)).length / xs.length);
  const peaks = (near(a.peakIndices, b.peakIndices) + near(b.peakIndices, a.peakIndices)) / 2;
  const sa = a.durationMs * firstPeakToSilenceShare(a.envelope);
  const sb = b.durationMs * firstPeakToSilenceShare(b.envelope);
  const duration = Math.min(sa, sb) / Math.max(1, Math.max(sa, sb));
  const contour = shiftedEnvelopeCorrelation(a.envelope, b.envelope);
  const marks = (sg: VoiceSegmentRecord) => [...hissBinsOf(sg.hfEnvelope ?? []), ...valleyBinsOf(sg.envelope).map((v) => v + 100)];
  const ma = marks(a);
  const mb = marks(b);
  const letters = ma.length + mb.length === 0 ? 0 : (near(ma, mb) + near(mb, ma)) / 2;
  const va = valleyBinsOf(a.envelope);
  const vb = valleyBinsOf(b.envelope);
  const valleys = va.length + vb.length === 0 ? 1 : (near(va, vb) + near(vb, va)) / 2;
  return { peaks, duration, contour, letters, valleys };
}

/** Lama's «التراكمي»: step by step — models 1–2, then 1–3, then 1–4 … each step the average of every pair so far. */
export function cumulativeSteps(parts: VoiceSegmentRecord[]): (PairSimilarity & { upto: number; pairs: number })[] {
  const steps: (PairSimilarity & { upto: number; pairs: number })[] = [];
  const sum: PairSimilarity = { peaks: 0, duration: 0, contour: 0, letters: 0, valleys: 0 };
  let pairs = 0;
  for (let j = 1; j < parts.length; j++) {
    for (let i = 0; i < j; i++) {
      const p = pairSimilarity(parts[i], parts[j]);
      sum.peaks += p.peaks;
      sum.duration += p.duration;
      sum.contour += p.contour;
      sum.letters += p.letters;
      sum.valleys += p.valleys;
      pairs += 1;
    }
    steps.push({
      valleys: sum.valleys / pairs,
      upto: j + 1,
      pairs,
      peaks: sum.peaks / pairs,
      duration: sum.duration / pairs,
      contour: sum.contour / pairs,
      letters: sum.letters / pairs,
    });
  }
  return steps;
}

/* ───────── Lama (Dec 2026): the five sound levels of Arabic letters, and predicting a dhikr's gradations ─────────
   From the bottom up: الصمت التام (black) · خفية (grey) · توقف (blue) · واضحة/رخوة (purple, with the lam of «الله») ·
   رنانة (red). Each letter in measured recitation (الحدر المتزن) lasts about 70–90 ms — 80 ms here. */

export type LetterBand = 'silence' | 'hidden' | 'stop' | 'clear' | 'ring';

/** Where each band sits on the level scale (0 = silence, 1 = the top). */
export const BAND_RANGES: Record<LetterBand, [number, number]> = {
  silence: [0, 0.12],
  hidden: [0.12, 0.34],
  stop: [0.34, 0.54],
  clear: [0.54, 0.9],
  ring: [0.9, 1],
};

export const BAND_COLORS: Record<LetterBand, string> = {
  silence: '#000000',
  hidden: '#64748B',
  stop: '#2563EB',
  clear: '#7C3AED',
  ring: '#EF4444',
};

export const BAND_NAMES: Record<LetterBand, string> = {
  silence: 'الصمت التام',
  hidden: 'خفية',
  stop: 'توقف',
  clear: 'واضحة/رخوة',
  ring: 'رنانة',
};

/** The letters of each level, as Lama listed them (shown above the dhikr). */
export const BAND_LETTERS: Record<Exclude<LetterBand, 'silence'>, string> = {
  ring: 'ق س ز',
  clear: 'ح خ غ ع ض ص ط ظ ش ج ث ذ ف (الله)',
  stop: 'م ن د ب ك ت',
  hidden: 'ا ي و ل ه ر',
};

const HIDDEN_SET = new Set(['ا', 'أ', 'إ', 'آ', 'ء', 'ؤ', 'ئ', 'ى', 'ي', 'و', 'ل', 'ه', 'ة', 'ر']);
const STOP_SET = new Set(['م', 'ن', 'د', 'ب', 'ك', 'ت']);
const CLEAR_SET = new Set(['ح', 'خ', 'غ', 'ع', 'ض', 'ص', 'ط', 'ظ', 'ش', 'ج', 'ث', 'ذ', 'ف']);
const RING_SET = new Set(['ق', 'س', 'ز']);
const SUN_LETTERS = new Set(['ت', 'ث', 'د', 'ذ', 'ر', 'ز', 'س', 'ش', 'ص', 'ض', 'ط', 'ظ', 'ل', 'ن']);
const MARKS = /[ً-ٰٟ]/;
const ALLAH_WORD = /^(الله|بالله|لله|والله|تالله|فالله)$/;

export function letterBand(ch: string, allahLam = false): LetterBand | null {
  if (ch === 'ل' && allahLam) return 'clear';
  if (RING_SET.has(ch)) return 'ring';
  if (CLEAR_SET.has(ch)) return 'clear';
  if (STOP_SET.has(ch)) return 'stop';
  if (HIDDEN_SET.has(ch)) return 'hidden';
  return null;
}

export interface PredictedLetter {
  ch: string;
  /** the letter as written, with its marks (for the strip label) */
  shown: string;
  band: LetterBand;
  startMs: number;
  durMs: number;
  /** expected height, 0..100 */
  height: number;
}

export interface DhikrPrediction {
  letters: PredictedLetter[];
  totalMs: number;
  /** predicted level every 10 ms, 0..1 */
  levels: number[];
}

/** The expected height of each level (the middle of its band). */
export const BAND_MID_LEVELS: Record<LetterBand, number> = { silence: 0.06, hidden: 0.23, stop: 0.44, clear: 0.72, ring: 0.95 };

/**
 * Reads the dhikr letter by letter as it is said, with Lama's measures (her «أستغفر الله»: أ 85 · س 95 · ت 80 · غ 110 ·
 * ف 95 · ر 85 · ا 40 · لّ 290 · ه 120 ms; heights 28 · 100 · 50 · 86 · 82 · 35 · 10 · 78 · 22):
 * a voweled letter ≈ 80–85 ms; a ringing/clear letter with sukun lingers (95 / 110); hamzat al-wasl is a 40 ms trace;
 * the doubled lam of «الله» with its long ā ≈ 290 ms; the last letter of the dhikr ≈ 120 ms; a shadda doubles.
 */
export function predictDhikr(text: string, msPerLetter = 80): DhikrPrediction {
  const letters: PredictedLetter[] = [];
  let t = 0;
  const SUKUN = '\u0652';
  const SHADDA = '\u0651';
  const words = text.replace(/[.؟!]/g, ' ').split(/\s+/).filter(Boolean);
  const push = (ch: string, shown: string, band: LetterBand, durMs: number, height: number) => {
    letters.push({ ch, shown, band, startMs: t, durMs, height });
    t += durMs;
  };
  words.forEach((rawWord, w) => {
    const pause = /[،,]$/.test(rawWord);
    const word = rawWord.replace(/[،,]/g, '');
    const clean = word.replace(new RegExp(MARKS.source, 'g'), '');
    const isAllah = ALLAH_WORD.test(clean);
    const units: { ch: string; marks: string }[] = [];
    for (const c of Array.from(word) as string[]) {
      if (MARKS.test(c)) {
        if (units.length) units[units.length - 1].marks += c;
        continue;
      }
      units.push({ ch: c, marks: '' });
    }
    const alIndex = clean.startsWith('ال') ? 0 : /^(و|ف|ب|ك)ال/.test(clean) ? 1 : -1;
    const lastWord = w === words.length - 1;
    units.forEach((u, i) => {
      const lastLetter = lastWord && i === units.length - 1;
      // hamzat al-wasl mid-phrase: only a faint trace
      if (alIndex >= 0 && i === alIndex && u.ch === 'ا' && (w > 0 || alIndex > 0)) {
        push('ا', 'ا', 'hidden', 40, 10);
        return;
      }
      // the sun lam is not said; the next letter doubles
      if (alIndex >= 0 && i === alIndex + 1 && u.ch === 'ل' && !isAllah && SUN_LETTERS.has(units[i + 1]?.ch ?? '')) return;
      let ch = u.ch;
      if (ch === 'ة') ch = lastLetter ? 'ه' : 'ت';
      const allahLam = isAllah && ch === 'ل';
      const band = letterBand(ch, allahLam);
      if (!band) return;
      // the lam of «الله»: the first (unvoweled) one folds into the doubled one
      if (allahLam && !u.marks.includes(SHADDA) && units[i + 1]?.ch === 'ل') return;
      const shown = u.ch + u.marks;
      let dur = msPerLetter;
      let height = { ring: 100, clear: 82, stop: 50, hidden: 28, silence: 0 }[band];
      if (allahLam) {
        dur = 290;
        height = 78;
      } else {
        if (u.marks.includes(SUKUN) && band === 'ring') dur = 95;
        else if (u.marks.includes(SUKUN) && band === 'clear') dur = 110;
        else if (band === 'clear') dur = 95;
        else if (band === 'hidden') dur = 85;
        if (u.marks.includes(SHADDA)) dur *= 2;
        if (ch === 'ر') height = 35;
        if (band === 'clear' && u.marks.includes(SUKUN)) height = 86;
      }
      if (lastLetter) {
        dur = Math.max(dur, 120);
        if (band === 'hidden') height = 22;
      }
      push(ch, shown, band, dur, height);
    });
    if (pause && w < words.length - 1) push('،', '،', 'silence', 250, 0);
  });
  const steps = Math.max(1, Math.ceil(t / 10));
  const raw = new Array<number>(steps).fill(0.02);
  letters.forEach((l) => {
    for (let k = Math.floor(l.startMs / 10); k < Math.min(steps, Math.ceil((l.startMs + l.durMs) / 10)); k++) raw[k] = l.height / 100;
  });
  const levels = raw.map((_, k) => (raw[Math.max(0, k - 1)] + raw[k] + raw[Math.min(steps - 1, k + 1)]) / 3);
  return { letters, totalMs: t, levels };
}

/** How close a recorded model is to the predicted gradations (shape, 0..1). */
export function predictionSimilarity(seg: VoiceSegmentRecord, prediction: DhikrPrediction): number {
  if (prediction.levels.length === 0) return 0;
  const predicted = binAverage(prediction.levels, seg.envelope.length || ENVELOPE_BINS);
  return Math.max(0, shiftedEnvelopeCorrelation(seg.envelope, predicted));
}

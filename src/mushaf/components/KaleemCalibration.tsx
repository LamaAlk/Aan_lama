/** التهيئة: a minute of silence to learn the background noise, then a short surah to learn her voice. */
import React, { useEffect, useRef, useState } from 'react';

export const CALIBRATION_KEY = 'kaleem_calibration_v1';
const NOISE_SECONDS = 60;

export function loadVoiceThreshold(): number {
  try {
    const t = Number(JSON.parse(localStorage.getItem(CALIBRATION_KEY) || 'null')?.threshold);
    return t > 0 ? t : Infinity;
  } catch {
    return Infinity;
  }
}

type Step = 'intro' | 'noise' | 'voice';

export function KaleemCalibration({ onClose }: { onClose: () => void }) {
  const [step, setStep] = useState<Step>('intro');
  const [left, setLeft] = useState(NOISE_SECONDS);
  const [error, setError] = useState('');
  const mic = useRef<{ stream: MediaStream; ctx: AudioContext; timer: number } | null>(null);
  const phase = useRef<Step>('intro');
  const noise = useRef<number[]>([]);
  const voice = useRef<number[]>([]);

  const stopMic = () => {
    const m = mic.current;
    if (!m) return;
    window.clearInterval(m.timer);
    m.stream.getTracks().forEach((t) => t.stop());
    m.ctx.close().catch(() => {});
    mic.current = null;
  };
  useEffect(() => stopMic, []);

  const go = (s: Step) => { phase.current = s; setStep(s); };

  const start = async () => {
    setError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const ctx = new AudioContext();
      await ctx.resume().catch(() => {});
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      ctx.createMediaStreamSource(stream).connect(analyser);
      const data = new Float32Array(analyser.fftSize);
      noise.current = [];
      voice.current = [];
      const began = Date.now();
      const timer = window.setInterval(() => {
        analyser.getFloatTimeDomainData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) sum += data[i] * data[i];
        const rms = Math.sqrt(sum / data.length);
        if (phase.current === 'noise') {
          noise.current.push(rms);
          const remaining = NOISE_SECONDS - Math.floor((Date.now() - began) / 1000);
          setLeft(Math.max(0, remaining));
          if (remaining <= 0) go('voice');
        } else if (phase.current === 'voice') voice.current.push(rms);
      }, 100);
      mic.current = { stream, ctx, timer };
      go('noise');
    } catch {
      setError('اسمحي للمتصفح باستخدام الميكروفون ثم أعيدي المحاولة.');
    }
  };

  const finish = () => {
    const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length);
    const n = mean(noise.current);
    const loud = voice.current.filter((v) => v > Math.max(0.004, n * 1.8));
    if (loud.length < 10) {
      setError('ما سمعت صوتك بوضوح، اقرئي بصوت أعلى ثم اضغطي «انتهيت».');
      return;
    }
    const v = mean(loud);
    try {
      localStorage.setItem(CALIBRATION_KEY, JSON.stringify({ noise: n, voice: v, threshold: n + (v - n) * 0.25 }));
    } catch {
      // private window: the calibration lasts for this visit only
    }
    stopMic();
    onClose();
  };

  return (
    <div dir="rtl" role="dialog" aria-modal="true" aria-label="التهيئة" className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-5">
      <div className="w-full max-w-[340px] rounded-md bg-white dark:bg-[#1B1916] text-[#1C1917] dark:text-[#F5EFE2] p-5 flex flex-col items-center gap-3 text-center shadow-2xl">
        <h2 className="text-base font-bold">التهيئة</h2>
        {step === 'intro' && <p className="text-sm leading-7">قدّمي تسجيلاً لمدة دقيقة وأنتِ صامتة لتمييز صوت الخلفية، ثم اقرئي سورة الناس أو الفلق.</p>}
        {step === 'noise' && (<><p className="text-sm">ابقَي صامتة…</p><div className="text-4xl font-bold tabular-nums text-[#2F6F6A]">{left.toLocaleString('ar-EG')}</div></>)}
        {step === 'voice' && <p className="text-sm leading-7">الآن اقرئي سورة الناس أو الفلق بصوتك المعتاد.</p>}
        {error && <p className="text-xs text-[#B91C1C]">{error}</p>}
        {step === 'intro' && <button type="button" onClick={start} className="w-full h-10 rounded-md bg-[#2F6F6A] text-white text-sm font-semibold cursor-pointer">بدء التهيئة</button>}
        {step === 'voice' && <button type="button" onClick={finish} className="w-full h-10 rounded-md bg-[#2F6F6A] text-white text-sm font-semibold cursor-pointer">انتهيت</button>}
        <button type="button" onClick={() => { stopMic(); onClose(); }} className="text-xs text-[#767B78] cursor-pointer">تخطي</button>
      </div>
    </div>
  );
}

import React, { useEffect, useRef, useState } from 'react';

/** The one place the desk camera takes movement from, like the left stick of a Sony controller:
 *  push the knob sideways to slide, up/down to raise or lower the head; the two small buttons walk
 *  closer or farther. Letting go springs the knob back and the camera settles (magnets, frame). */
export function DeskStick({ onSteer, onRelease }: {
  onSteer: (x: number, y: number, forward: number, dt: number) => void;
  onRelease: () => void;
}) {
  const base = useRef<HTMLDivElement>(null);
  const input = useRef({ x: 0, y: 0, forward: 0, active: false });
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const pointer = useRef<number | null>(null);
  const steer = useRef(onSteer), release = useRef(onRelease);
  steer.current = onSteer; release.current = onRelease;

  useEffect(() => {
    let frame = 0, last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(.05, (now - last) / 1000); last = now;
      const s = input.current;
      if (s.active && (Math.abs(s.x) > .02 || Math.abs(s.y) > .02 || s.forward)) steer.current(s.x, s.y, s.forward, dt);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, []);

  const place = (e: React.PointerEvent) => {
    const r = base.current!.getBoundingClientRect(), R = r.width / 2;
    let x = (e.clientX - r.left - R) / R, y = (e.clientY - r.top - R) / R;
    const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; }
    // a soft centre so a resting thumb does not drift, then a curve for fine control
    const curve = (v: number) => Math.sign(v) * Math.max(0, Math.abs(v) - .08) / .92;
    input.current.x = curve(x) * Math.abs(curve(x));
    input.current.y = curve(y) * Math.abs(curve(y));
    setKnob({ x, y });
  };
  const end = () => {
    pointer.current = null; input.current = { x: 0, y: 0, forward: 0, active: false }; setKnob({ x: 0, y: 0 }); release.current();
  };
  const walk = (forward: number) => ({
    onPointerDown: (e: React.PointerEvent) => { e.currentTarget.setPointerCapture(e.pointerId); input.current = { ...input.current, forward, active: true }; },
    onPointerUp: end, onPointerCancel: end,
  });

  return (
    <div dir="ltr" aria-label="عصا تحريك الكاميرا" className="desk-stick absolute bottom-6 left-6 z-30 flex select-none flex-col items-center gap-1.5" style={{ touchAction: 'none' }}>
      <button type="button" aria-label="اقتراب" title="اقتراب" className="desk-stick-btn" {...walk(1)}>＋</button>
      <div ref={base} role="slider" aria-label="حرّكي المقبض: يمين ويسار للانزلاق، فوق وتحت لرفع الرأس وخفضه" aria-valuetext={`${knob.x.toFixed(1)}, ${knob.y.toFixed(1)}`}
        className="desk-stick-base"
        onPointerDown={e => { pointer.current = e.pointerId; e.currentTarget.setPointerCapture(e.pointerId); input.current.active = true; place(e); }}
        onPointerMove={e => { if (pointer.current === e.pointerId) place(e); }}
        onPointerUp={end} onPointerCancel={end}>
        <span className="desk-stick-knob" style={{ transform: `translate(calc(-50% + ${knob.x * 30}px), calc(-50% + ${knob.y * 30}px))` }} />
      </div>
      <button type="button" aria-label="ابتعاد" title="ابتعاد" className="desk-stick-btn" {...walk(-1)}>－</button>
      <style>{`
        .desk-stick-base{position:relative;width:92px;height:92px;border-radius:50%;cursor:grab;
          background:radial-gradient(circle at 50% 42%,#3a2e25,#1b1511 70%);box-shadow:inset 0 3px 8px #000a,0 2px 10px #0006,0 0 0 1px #e4c49b33}
        .desk-stick-base:active{cursor:grabbing}
        .desk-stick-knob{position:absolute;left:50%;top:50%;width:46px;height:46px;border-radius:50%;pointer-events:none;
          background:radial-gradient(circle at 40% 35%,#6d5a4a,#2a211b 75%);box-shadow:0 4px 10px #000a,inset 0 1px 2px #fff3,inset 0 -3px 6px #0008;
          transition:transform .12s ease-out}
        .desk-stick-base:active .desk-stick-knob{transition:none}
        .desk-stick-btn{width:30px;height:24px;border-radius:12px;background:#211913cc;color:#fbefdd;font-size:15px;line-height:1;box-shadow:0 0 0 1px #e4c49b33}
      `}</style>
    </div>
  );
}

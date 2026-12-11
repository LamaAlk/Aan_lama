type Phase = { name: string; startMs: number; endMs: number; durationMs: number; status: 'ok' | 'error' | 'cancelled' };
type FrameSample = { updateMs: number; renderSubmitMs: number };
const phases: Phase[] = [];
const frames: FrameSample[] = [];
const profiling = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('profile') === '1';
let lastScene: { geometries: number; textures: number; drawCalls: number; triangles: number } | undefined;
let phaseId = 0;
const rounded = (n: number) => Math.round(n * 100) / 100;

export function beginBootPhase(name: string, start = performance.now()) {
  const id = ++phaseId;
  let ended = false;
  return (status: Phase['status'] = 'ok') => {
    if (ended) return;
    ended = true;
    const end = performance.now();
    if (phases.length < 150) phases.push({ name, startMs: rounded(start), endMs: rounded(end), durationMs: rounded(end - start), status });
    if (profiling) {
      try { performance.measure('raqim:' + name + ':' + id, { start, end }); } catch { /* timings remain available in report */ }
    }
  };
}
export function bootSync<T>(name: string, run: () => T): T {
  const finish = beginBootPhase(name);
  try { const value = run(); finish(); return value; } catch (error) { finish('error'); throw error; }
}
export async function bootTask<T>(name: string, run: () => T | Promise<T>): Promise<T> {
  const finish = beginBootPhase(name);
  try { const value = await run(); finish(); return value; } catch (error) { finish('error'); throw error; }
}
export function wantsFrameSamples() { return profiling && frames.length < 120; }
export function recordFrame(updateMs: number, renderSubmitMs: number, info: { memory: { geometries: number; textures: number }; render: { calls: number; triangles: number } }) {
  if (!wantsFrameSamples()) return;
  frames.push({ updateMs, renderSubmitMs });
  lastScene = { ...info.memory, drawCalls: info.render.calls, triangles: info.render.triangles };
}
function summarize(key: keyof FrameSample) {
  if (!frames.length) return null;
  const values = frames.map(f => f[key]).sort((a,b) => a-b);
  return { meanMs: rounded(values.reduce((a,b) => a+b, 0)/values.length), p95Ms: rounded(values[Math.ceil(values.length*.95)-1]), maxMs: rounded(values[values.length-1]) };
}
export function raqimPerformanceReport() {
  const resources = performance.getEntriesByType('resource').map(entry => {
    const r = entry as PerformanceResourceTiming;
    const name = /^(data|blob):/i.test(r.name) ? r.name.split(':')[0] + ':[local resource]' : r.name.split('?')[0].split('#')[0];
    return { name, durationMs: rounded(r.duration), transferBytes: r.transferSize, decodedBytes: r.decodedBodySize };
  }).sort((a,b) => b.durationMs-a.durationMs).slice(0,30);
  return { phases: [...phases].sort((a,b) => b.durationMs-a.durationMs), resources, frameSamples: frames.length, update: summarize('updateMs'), renderSubmit: summarize('renderSubmitMs'), sceneCounts: lastScene ?? null };
}
export function reportDeskReady(status: Phase['status'] = 'ok') {
  beginBootPhase('desk: ready after render (since navigation)', 0)(status);
  if (profiling) {
    const report = raqimPerformanceReport();
    console.info('[RAQIM] Desk boot report (ms; parallel phases overlap; render submit is CPU time)');
    console.table(report.phases);
    console.table(report.resources);
    console.info('[RAQIM] Frame samples', { update: report.update, renderSubmit: report.renderSubmit, sceneCounts: report.sceneCounts });
  }
}
if (typeof window !== 'undefined') Object.assign(window, { raqimPerformanceReport });

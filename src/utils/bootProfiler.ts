type Phase = { name: string; startMs: number; endMs: number; durationMs: number; status: 'ok' | 'error' | 'cancelled' };
const phases: Phase[] = [];
const profiling = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('profile') === '1';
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
export function raqimPerformanceReport() {
  const resources = performance.getEntriesByType('resource').map(entry => {
    const r = entry as PerformanceResourceTiming;
    const name = /^(data|blob):/i.test(r.name) ? r.name.split(':')[0] + ':[local resource]' : r.name.split('?')[0].split('#')[0];
    return { name, durationMs: rounded(r.duration), transferBytes: r.transferSize, decodedBytes: r.decodedBodySize };
  }).sort((a,b) => b.durationMs-a.durationMs).slice(0,30);
  return { phases: [...phases].sort((a,b) => b.durationMs-a.durationMs), resources };
}
if (typeof window !== 'undefined') Object.assign(window, { raqimPerformanceReport });

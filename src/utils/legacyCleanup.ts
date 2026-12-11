/**
 * Clears old design leftovers from the browser's storage once per version, so they never pile up and slow the project:
 *  - retired ribbon looks (tab shapes, custom tab picture) and the retired fur-envelope name cards in the saved state;
 *  - style stores (board / surfaces) that carry a picture too big to be a texture (it was parsed on every draw).
 * Runs before the app starts; never throws.
 */
const DONE = 'RAQIM_CLEANUP_V3';
const BIG = 400_000; // characters

const dropBigUrls = (key: string, urlFields: (o: any) => any[]) => {
  try {
    const raw = localStorage.getItem(key);
    if (!raw || raw.length < BIG) return;
    const o = JSON.parse(raw);
    let changed = false;
    for (const holder of urlFields(o)) {
      if (holder && typeof holder.url === 'string' && holder.url.length > BIG) {
        delete holder.url;
        changed = true;
      }
    }
    if (changed) localStorage.setItem(key, JSON.stringify(o));
  } catch {
    /* leave it */
  }
};

export const cleanupLegacyStorage = () => {
  try {
    if (localStorage.getItem(DONE)) return;
    dropBigUrls('RAQIM_BOARD_STYLE_V1', (o) => [o]);
    dropBigUrls('RAQIM_SURFACE_FX_V1', (o) => Object.values(o || {}));
    const raw = localStorage.getItem('RAQIM_APP_STATE_V2');
    if (raw) {
      const st = JSON.parse(raw);
      const cp = st?.calPrefs;
      let changed = false;
      if (cp && typeof cp === 'object') {
        if (cp.plansRibbonShape && cp.plansRibbonShape !== 'gutter') {
          delete cp.plansRibbonShape;
          changed = true;
        }
        if ('plansRibbonCustomImageUrl' in cp) {
          delete cp.plansRibbonCustomImageUrl;
          changed = true;
        }
        if ('plansRibbonShowLabel' in cp) {
          delete cp.plansRibbonShowLabel;
          changed = true;
        }
      }
      const walk = (n: any) => {
        if (!n || typeof n !== 'object') return;
        if (typeof n.plateShape === 'string' && n.plateShape.startsWith('tpl-env')) {
          n.plateShape = 'classic';
          changed = true;
        }
        for (const v of Object.values(n)) walk(v);
      };
      walk(st);
      if (changed) localStorage.setItem('RAQIM_APP_STATE_V2', JSON.stringify(st));
    }
    localStorage.setItem(DONE, '1');
  } catch {
    /* storage blocked or unreadable */
  }
};

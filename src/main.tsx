import {beginBootPhase} from './utils/bootProfiler';
import {bootPublicLook, LOOK_PENDING_EVENT} from './cloud/publicLookBoot';

beginBootPhase('entry: document + module evaluation', 0)();

// A newer desk look that arrives in the first moments, before anything was touched, is worn at once.
const bootedAt = performance.now();
let touched = false;
window.addEventListener('pointerdown', () => { touched = true; }, {once: true, capture: true});
window.addEventListener(LOOK_PENDING_EVENT, () => {
  if (!touched && performance.now() - bootedAt < 6000) location.reload();
});

// The admin's desk look is written into storage first: the app reads it as its modules load.
const finishLook = beginBootPhase('entry: public desk look');
bootPublicLook()
  .catch(() => {})
  .then(() => {
    finishLook();
    return import('./bootApp');
  });

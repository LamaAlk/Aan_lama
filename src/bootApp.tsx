/** The app itself, imported by main.tsx. */
import {beginBootPhase, bootSync} from './utils/bootProfiler';
import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import {preloadCovers} from './utils/storage';
import {cleanupLegacyStorage} from './utils/legacyCleanup';
import {zeroGuestOnce} from './utils/deviceStats';
import App from './App.tsx';
import {ErrorBoundary} from './components/ErrorBoundary.tsx';
import './fonts-offline.css';
import './index.css';
import {installUiRules} from './ui/uiRules';
import {installAppFeel} from './utils/appFeel';
import {installFullscreenLock} from './utils/fullscreenLock';
import {installAppInstall} from './utils/installApp';
import {countVisit} from './utils/countVisit';

countVisit();

// soft button clicks + full screen on the first tap
bootSync('entry: installUiRules', installUiRules);
// the page holds still: no selection handles, drag ghosts, pinch-zoom or page pull
bootSync('entry: installAppFeel', installAppFeel);
// «تقييد ملء الشاشة»
bootSync('entry: installFullscreenLock', installFullscreenLock);
// home-screen install: the browser's prompt, and <html data-app-mode="installed|browser">
bootSync('entry: installAppInstall', installAppInstall);

bootSync('entry: cleanupLegacyStorage', cleanupLegacyStorage);
bootSync('entry: zeroGuestOnce', zeroGuestOnce);
const finishRender = beginBootPhase('entry: React render scheduled');
void preloadCovers().finally(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
    </StrictMode>,
  );
  finishRender();
});

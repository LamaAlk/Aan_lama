/** The app itself, imported by main.tsx. */
import {beginBootPhase, bootSync} from './utils/bootProfiler';
import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import {cleanupLegacyStorage} from './utils/legacyCleanup';
import App from './App.tsx';
import {ErrorBoundary} from './components/ErrorBoundary.tsx';
import './fonts-offline.css';
import './index.css';
import {installUiFeedback} from './utils/uiFeedback';
import {installUiRules} from './ui/uiRules';
import {installAppFeel} from './utils/appFeel';
import {installFullscreenLock} from './utils/fullscreenLock';
import {installAppInstall} from './utils/installApp';

// soft button clicks + full screen on the first tap
bootSync('entry: installUiFeedback', installUiFeedback);
bootSync('entry: installUiRules', installUiRules);
// the page holds still: no selection handles, drag ghosts, pinch-zoom or page pull
bootSync('entry: installAppFeel', installAppFeel);
// «تقييد ملء الشاشة»
bootSync('entry: installFullscreenLock', installFullscreenLock);
// home-screen install: the browser's prompt, and <html data-app-mode="installed|browser">
bootSync('entry: installAppInstall', installAppInstall);

bootSync('entry: cleanupLegacyStorage', cleanupLegacyStorage);
const finishRender = beginBootPhase('entry: React render scheduled');
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
);
finishRender();

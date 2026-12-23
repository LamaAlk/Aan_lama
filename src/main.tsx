import {beginBootPhase} from './utils/bootProfiler';
import {showPhonePreview, wantsPhonePreview} from './ui/phonePreview';

beginBootPhase('entry: document + module evaluation', 0)();
if (wantsPhonePreview()) showPhonePreview();
else void import('./bootApp');

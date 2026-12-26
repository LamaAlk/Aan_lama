import {beginBootPhase} from './utils/bootProfiler';
import {showPhonePreview, wantsPhonePreview} from './ui/phonePreview';
import {fitScreen} from './ui/fitScreen';

beginBootPhase('entry: document + module evaluation', 0)();
if (wantsPhonePreview()) showPhonePreview();
else {
  fitScreen();
  void import('./bootApp');
}

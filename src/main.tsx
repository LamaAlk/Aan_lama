import {beginBootPhase} from './utils/bootProfiler';
import {showPhonePreview, wantsPhonePreview} from './ui/phonePreview';
import {fitScreen} from './ui/fitScreen';
import {followNewBuild} from './utils/freshBuild';

beginBootPhase('entry: document + module evaluation', 0)();
followNewBuild();
if (wantsPhonePreview()) showPhonePreview();
else {
  fitScreen();
  void import('./bootApp');
}

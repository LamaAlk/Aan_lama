import {isDemo} from './utils/demo';
import {beginBootPhase} from './utils/bootProfiler';
import {canPreviewPhone, showPhonePreview, wantsPhonePreview} from './ui/phonePreview';
import {fitScreen} from './ui/fitScreen';
import {followNewBuild} from './utils/freshBuild';

beginBootPhase('entry: document + module evaluation', 0)();
followNewBuild();
if (wantsPhonePreview() || (isDemo && canPreviewPhone())) showPhonePreview();
else {
  fitScreen();
  void import('./bootApp');
}

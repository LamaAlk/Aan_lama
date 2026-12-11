import {beginBootPhase} from './utils/bootProfiler';

beginBootPhase('entry: document + module evaluation', 0)();
void import('./bootApp');

/** أيقونات الاختبارات الأربعة من تصميم لمى */
import full from '../assets/brand/tests/full.svg';
import fullVisual from '../assets/brand/tests/full-visual.svg';
import partial from '../assets/brand/tests/partial.svg';
import partialVisual from '../assets/brand/tests/partial-visual.png';

export type TestKind = 'full' | 'partial' | 'partial-visual' | 'full-visual';
export const TESTS: Array<{ kind: TestKind; label: string; short: string; icon: string }> = [
  { kind: 'full', label: 'إخفاء كامل', short: 'كامل', icon: full },
  { kind: 'partial', label: 'إخفاء جزئي', short: 'جزئي', icon: partial },
  { kind: 'partial-visual', label: 'إخفاء جزئي بصري', short: 'جزئي بصري', icon: partialVisual },
  { kind: 'full-visual', label: 'إخفاء كامل بصري', short: 'كامل بصري', icon: fullVisual },
];

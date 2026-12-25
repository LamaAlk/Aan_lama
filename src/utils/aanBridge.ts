/**
 * كليم صفحة مستقلة داخل إطار (mushaf.html). «آن» يضع هذا الكائن على نافذته، وكليم يقرؤه منها:
 * المضافون من الحساب، وإرسال التقرير داخل التطبيق، وموعد التمرين.
 */
import type { PracticeSchedule } from './practiceSchedule';

export interface AanPerson { uid: string; name: string; code: string }
export interface AanBridge {
  signedIn: boolean;
  friends: AanPerson[];
  schedule: PracticeSchedule | null;
  setSchedule: (s: PracticeSchedule | null) => void;
  sendReport: (toUid: string, text: string) => Promise<void>;
}
export const AAN_BRIDGE_EVENT = 'aan:bridge';

export function readAanBridge(): AanBridge | null {
  try {
    return (window.parent as unknown as { aanBridge?: AanBridge }).aanBridge ?? null;
  } catch {
    return null;
  }
}

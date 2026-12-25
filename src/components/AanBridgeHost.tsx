/** يعرض لكليم (في إطاره) المضافين وإرسال التقرير وموعد التمرين. */
import React, { useEffect } from 'react';
import type { AppState } from '../types';
import { sendKaleemReport } from '../cloud/cloud';
import { useCloudSession } from '../cloud/CloudSession';
import { AAN_BRIDGE_EVENT, type AanBridge } from '../utils/aanBridge';

export const AanBridgeHost: React.FC<{ state: AppState; onUpdateState: (u: (prev: AppState) => AppState) => void }> = ({ state, onUpdateState }) => {
  const { profile, friends } = useCloudSession();
  const schedule = state.kaleemSchedule || null;
  useEffect(() => {
    const bridge: AanBridge = {
      signedIn: !!profile,
      friends: friends.map(({ uid, name, code }) => ({ uid, name, code })),
      schedule,
      setSchedule: (s) => onUpdateState((prev) => ({ ...prev, kaleemSchedule: s ? { ...s } : undefined })),
      sendReport: async (toUid, text) => {
        if (!profile) throw new Error('يلزم تسجيل الدخول لإرسال التقرير.');
        await sendKaleemReport(profile, toUid, text);
      },
    };
    (window as unknown as { aanBridge?: AanBridge }).aanBridge = bridge;
    window.dispatchEvent(new Event(AAN_BRIDGE_EVENT));
  }, [profile, friends, schedule, onUpdateState]);
  return null;
};

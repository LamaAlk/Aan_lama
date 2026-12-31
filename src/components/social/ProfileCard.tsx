/**
 * بطاقة البروفايل (تصميم لمى): فوق الصورة والاسم والكود، وتحتها أربعة تبويبات:
 * التحديثات، الأصدقاء، الصلاحيات، إعدادات الحساب (وكل ما بقي). بلا إطارات.
 */
import React, { useEffect, useRef, useState } from 'react';
import { openGuide } from './AanGuide';
import { createPortal } from 'react-dom';
import { Camera, X } from 'lucide-react';
import type { AppState } from '../../types';
import { useCloudSession } from '../../cloud/CloudSession';
import { compressPicture } from '../../utils/compressPicture';
import { downloadUserBarcodeCardPng, generateUserQrDataUrl } from '../../utils/userCodeAuth';
import { FriendsPanel, PrivacyPanel } from './AccountModal';
import { RailCornerButtons } from '../RailCornerButtons';
import { AudiencePanel } from './AudiencePanel';

export const PHOTO_KEY = 'aan-profile-photo';
export const loadPhoto = () => {
  try { return localStorage.getItem(PHOTO_KEY) || ''; } catch { return ''; }
};

export type CardAction = { icon: React.ReactNode; label: string; onClick: () => void };
type Tab = 'updates' | 'friends' | 'privacy' | 'settings' | 'audience';
const TABS: Array<[Tab, string]> = [['updates', 'التحديثات'], ['friends', 'الأصدقاء'], ['privacy', 'الصلاحيات'], ['settings', 'إعدادات الحساب']];

const Tile: React.FC<CardAction> = ({ icon, label, onClick }) => (
  <button type="button" onClick={onClick}
    className="flex items-center gap-2 min-h-11 px-3 py-2 rounded-lg bg-[#F3F3F3] dark:bg-[#24211D] text-xs text-right cursor-pointer">
    <span className="shrink-0">{icon}</span>
    <span>{label}</span>
  </button>
);

/** باركود الكود بجنب الاسم: بالضغط يكبر في وسط الشاشة، ومعه «حفظ كصورة» و«رجوع» */
const CodeQr: React.FC<{ code: string; name: string }> = ({ code, name }) => {
  const [url, setUrl] = useState('');
  const [big, setBig] = useState(false);
  useEffect(() => {
    let live = true;
    generateUserQrDataUrl(code, name, '#1D1D1F', '#FFFFFF').then((u) => { if (live) setUrl(u); }).catch(() => {});
    return () => { live = false; };
  }, [code, name]);
  if (!url) return null;
  return (
    <>
      <button type="button" aria-label="تكبير الباركود" onClick={() => setBig(true)} className="shrink-0 w-14 h-14 rounded-md overflow-hidden bg-white cursor-pointer">
        <img src={url} alt="" className="w-full h-full block" />
      </button>
      {big && createPortal(
        <div dir="rtl" role="dialog" aria-modal="true" aria-label="الباركود" onClick={() => setBig(false)} className="fixed inset-0 z-[60] bg-black/60 grid place-items-center p-4">
          <div onClick={(e) => e.stopPropagation()} className="w-full max-w-[320px] rounded-2xl bg-white text-[#1A1917] p-4 flex flex-col items-center gap-2">
            <img src={url} alt={`باركود ${code}`} className="w-full max-w-[280px] aspect-square" />
            <p className="text-sm font-bold">{name}</p>
            <p dir="ltr" className="text-sm font-mono tracking-[0.25em]">{code}</p>
            <button type="button" onClick={() => void downloadUserBarcodeCardPng(code, name, document.documentElement.classList.contains('dark'))}
              className="w-full h-10 rounded-lg bg-[#2F6F6A] text-white text-sm font-semibold cursor-pointer">حفظ كصورة</button>
            <button type="button" onClick={() => setBig(false)} className="w-full h-10 rounded-lg bg-[#F3F3F3] text-sm cursor-pointer">رجوع</button>
          </div>
        </div>,
        document.body
      )}
    </>
  );
};

interface Props {
  state: AppState;
  onUpdateState: (updater: (prev: AppState) => AppState) => void;
  name: string;
  code: string;
  photo: string;
  onPhoto: (url: string) => void;
  updates: CardAction[];
  settings: CardAction[];
  footer: React.ReactNode;
  onClose: () => void;
}

export const ProfileCard: React.FC<Props> = ({ state, onUpdateState, name, code, photo, onPhoto, updates, settings, footer, onClose }) => {
  const session = useCloudSession();
  const signedIn = Boolean(session.profile);
  const [tab, setTab] = useState<Tab>('updates');
  const file = useRef<HTMLInputElement | null>(null);
  const pick = async (f?: File) => {
    if (!f) return;
    try {
      const url = await compressPicture(f, 320);
      localStorage.setItem(PHOTO_KEY, url);
      onPhoto(url);
    } catch { /* صورة غير مقروءة أو لا مساحة */ }
  };
  const needsAccount = <p className="text-center text-xs text-[#777] py-6">تظهر هنا بعد الدخول بكود.</p>;

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label="البروفايل" className="fixed inset-0 z-[55]" onClick={onClose}>
      {/* على الجوال تحت الدائرة (يمين)، وعلى الشاشة العريضة بجانب الشريط (يسار) */}
      <div dir="rtl" onClick={(e) => e.stopPropagation()}
        className="absolute right-2 left-2 top-[66px] md:right-auto md:left-[58px] md:top-2 md:w-[380px] max-h-[min(78dvh,640px)] flex flex-col rounded-2xl bg-white dark:bg-[#191816] text-[#1A1917] dark:text-[#F3EFE7] shadow-2xl overflow-hidden">
        <div className="relative shrink-0 flex items-center gap-3 p-4 pl-11">
          <button type="button" aria-label="تغيير الصورة" onClick={() => file.current?.click()}
            className="relative w-16 h-16 shrink-0 rounded-full bg-[#1A1917] text-white grid place-items-center text-xl font-bold cursor-pointer">
            {photo ? <img src={photo} alt="" className="w-full h-full rounded-full object-cover" /> : <span>{name ? Array.from(name)[0] : '؟'}</span>}
            <span className="absolute -bottom-0.5 -left-0.5 w-6 h-6 rounded-full bg-[#F3F3F3] text-[#1A1917] grid place-items-center"><Camera className="w-3.5 h-3.5" /></span>
          </button>
          <input ref={file} type="file" accept="image/*" hidden onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ''; }} />
          <div className="min-w-0 flex-1 text-right">
            <p className="text-base font-bold truncate">{name || 'بدون حساب'}</p>
            {code && <p dir="ltr" className="text-sm font-mono tracking-[0.25em] text-right">{code}</p>}
          </div>
          {code && <CodeQr code={code} name={name || code} />}
          <button type="button" aria-label="إغلاق" onClick={onClose} className="absolute top-2 left-2 w-7 h-7 rounded-full bg-[#F3F3F3] dark:bg-[#24211D] grid place-items-center cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
        <div className="shrink-0 flex items-center gap-1 px-2 pb-2">
          {/* أدوات الشاشة (ملء الشاشة وقفلها والتراجع) في أول الشريط */}
          <RailCornerButtons variant="card" />
        <div role="tablist" className={`flex-1 min-w-0 grid gap-1 ${session.isAdmin ? 'grid-cols-[1fr_1fr_1fr_1.15fr_1fr_1fr]' : 'grid-cols-[1fr_1fr_1fr_1.15fr_1fr]'}`}>
          {(session.isAdmin ? [...TABS, ['audience', 'الجمهور'] as [Tab, string]] : TABS).map(([id, label]) => (
            <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}
              className={`h-9 rounded-lg text-[10.5px] leading-tight font-semibold cursor-pointer ${tab === id ? 'bg-[#dff5e7] text-[#146c3a]' : 'bg-[#F3F3F3] dark:bg-[#24211D]'}`}>
              {label}
            </button>
          ))}
          <button type="button" role="tab" aria-selected={false} onClick={() => { onClose(); openGuide(); }}
            className="h-9 rounded-lg text-[10.5px] leading-tight font-semibold cursor-pointer bg-[#F3F3F3] dark:bg-[#24211D]">شرح التطبيق</button>
        </div>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto p-2 space-y-2">
          {tab === 'audience' && session.isAdmin && <AudiencePanel />}
          {tab === 'updates' && (updates.length
            ? <div className="grid gap-1.5">{updates.map((a) => <Tile key={a.label} {...a} />)}</div>
            : <p className="text-center text-xs text-[#777] py-6">لا توجد تحديثات.</p>)}
          {tab === 'friends' && (signedIn ? <FriendsPanel onVisit={(uid) => { session.visitProfile(uid); onClose(); }} /> : needsAccount)}
          {tab === 'privacy' && (signedIn ? <PrivacyPanel state={state} onUpdateState={onUpdateState} /> : needsAccount)}
          {tab === 'settings' && (
            <>
              <div className="grid grid-cols-2 gap-1.5">{settings.map((a) => <Tile key={a.label} {...a} />)}</div>
              {footer}
            </>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};

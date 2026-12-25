import React, { useState, useRef } from 'react';
import {
  ShieldCheck,
  Download,
  Upload,
  Check,
  X,
  RefreshCw,
  Sun,
  Moon,
  Type,
  Palette,
  Database,
} from 'lucide-react';
import { AppState } from '../types';
import {
  exportStateAsJson,
  exportStylesJson,
  exportUserDataJson,
  importStateFromJson,
  importStylesFromJson,
  importUserDataFromJson,
  resetToTemplateState,
} from '../utils/storage';
import { backupDeviceData } from '../utils/deviceBackup';
import { withKhatmaPlan, withoutReadings } from '../utils/khatmaSchedule';
import { DeviceFontMenu } from './DeviceFontMenu';
import { DEDICATION } from './social/WelcomeGate';

interface SyncModalProps {
  isOpen: boolean;
  onClose: () => void;
  state: AppState;
  onUpdateState: (updater: (prev: AppState) => AppState) => void;
}

export const SyncModal: React.FC<SyncModalProps> = ({
  isOpen,
  onClose,
  state,
  onUpdateState,
}) => {
  const [templateResetDone, setTemplateResetDone] = useState<boolean>(false);
  const [deadline, setDeadline] = useState('');
  const [askReset, setAskReset] = useState(false);
  const [khatmaNote, setKhatmaNote] = useState('');
  const [importStatus, setImportStatus] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const stylesInputRef = useRef<HTMLInputElement | null>(null);
  const userDataInputRef = useRef<HTMLInputElement | null>(null);

  if (!isOpen) return null;

  const isDarkMode = state.theme === 'dark';
  const fontScale = state.appFontScale ?? 1;
  const appFontFamily = state.appFontFamily || "'Tajawal', sans-serif";

  const handleSelectTheme = (theme: 'light' | 'dark') => {
    onUpdateState((prev) => ({
      ...prev,
      theme,
    }));
  };

  const handleResetTemplate = () => {
    const fresh = resetToTemplateState();
    onUpdateState(() => fresh);
    setTemplateResetDone(true);
    setTimeout(() => setTemplateResetDone(false), 2000);
  };

  const handleExport = () => {
    exportStateAsJson(state);
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const newState = await importStateFromJson(file);
      onUpdateState(() => newState);
      setImportStatus('تم استيراد النسخة الكاملة بنجاح');
      setTimeout(() => {
        setImportStatus(null);
        onClose();
      }, 1200);
    } catch (err: unknown) {
      setImportStatus((err as Error).message || 'تعذر استيراد الملف');
    }
  };

  const handleImportStyles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const next = await importStylesFromJson(file, state);
      onUpdateState(() => next);
      setImportStatus('تم استيراد ملف التنسيقات بنجاح');
      setTimeout(() => setImportStatus(null), 1800);
    } catch (err: unknown) {
      setImportStatus((err as Error).message || 'تعذر استيراد ملف التنسيقات');
    }
  };

  const handleImportUserData = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const next = await importUserDataFromJson(file, state);
      onUpdateState(() => next);
      setImportStatus('تم استيراد ملف البيانات مع الحفاظ على تنسيقاتك');
      setTimeout(() => setImportStatus(null), 1800);
    } catch (err: unknown) {
      setImportStatus((err as Error).message || 'تعذر استيراد ملف البيانات');
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 text-[#1D1D1F] dark:text-[#F5F5F7]">
      <div className="apple-surface max-w-md w-full p-5 text-right overflow-y-auto max-h-[90vh] shadow-2xl space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-[#E5E5EA] dark:border-[#2C2C2E]">
          <h3 className="text-sm font-semibold font-alexandria">الإعدادات والخطوط</h3>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-[#6E6E73] dark:text-[#8E8E93] hover:text-[#1D1D1F] dark:hover:text-[#F5F5F7] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Theme Mode Selector */}
        <div className="space-y-2">
          <label className="block text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93]">
            المظهر
          </label>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => handleSelectTheme('light')}
              className={`p-3 rounded-xl border flex items-center gap-2.5 text-right transition-all cursor-pointer ${
                !isDarkMode
                  ? 'bg-white border-[#1D1D1F] font-semibold text-[#1D1D1F]'
                  : 'apple-well border-[#E5E5EA] dark:border-[#2C2C2E] text-[#6E6E73] dark:text-[#8E8E93]'
              }`}
            >
              <div className="w-7 h-7 rounded-lg bg-[#F5F5F7] border border-[#E5E5EA] flex items-center justify-center text-[#1D1D1F] shrink-0">
                <Sun className="w-3.5 h-3.5" />
              </div>
              <div>
                <div className="text-xs font-semibold">فاتح</div>
                <div className="text-[10px] text-[#6E6E73]">أبيض باهت</div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => handleSelectTheme('dark')}
              className={`p-3 rounded-xl border flex items-center gap-2.5 text-right transition-all cursor-pointer ${
                isDarkMode
                  ? 'bg-[#2C2C2E] border-[#F5F5F7] font-semibold text-[#F5F5F7]'
                  : 'apple-well border-[#E5E5EA] dark:border-[#2C2C2E] text-[#6E6E73]'
              }`}
            >
              <div className="w-7 h-7 rounded-lg bg-[#121214] border border-[#38383A] flex items-center justify-center text-[#F5F5F7] shrink-0">
                <Moon className="w-3.5 h-3.5" />
              </div>
              <div>
                <div className="text-xs font-semibold">داكن</div>
                <div className="text-[10px] text-[#8E8E93]">رمادي غامق</div>
              </div>
            </button>
          </div>
        </div>

        {/* Global Typography Controls: حجم الخط + تحميل خط */}
        <div className="p-3.5 apple-well rounded-2xl space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold font-alexandria flex items-center gap-1.5">
              <Type className="w-3.5 h-3.5" />
              <span>الخط العام للتطبيق</span>
            </span>
            <DeviceFontMenu
              selectedFontCss={appFontFamily}
              onSelectFont={(cssValue) =>
                onUpdateState((prev) => ({ ...prev, appFontFamily: cssValue }))
              }
              isDark={isDarkMode}
              compactLabel="تحميل خط"
            />
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#6E6E73] dark:text-[#8E8E93]">حجم الخط</span>
              <span className="font-mono font-bold tabular-nums">
                {Math.round(fontScale * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={85}
              max={130}
              step={5}
              value={Math.round(fontScale * 100)}
              onChange={(e) =>
                onUpdateState((prev) => ({
                  ...prev,
                  appFontScale: Number(e.target.value) / 100,
                }))
              }
              className="w-full accent-[#7C5832] dark:accent-[#D4AF5A] cursor-pointer"
            />
          </div>
        </div>

        {/* Split Exports & Imports: ملف التنسيقات + ملف البيانات */}
        <div className="space-y-2 pt-1 border-t border-[#E5E5EA] dark:border-[#2C2C2E]">
          <label className="block text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93]">
            التنسيقات والبيانات المستقلة (JSON)
          </label>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => exportStylesJson(state)}
              className="flex items-center justify-center gap-1.5 p-2.5 rounded-xl apple-well border border-[#E5E5EA] dark:border-[#2C2C2E] text-xs font-medium hover:opacity-80 cursor-pointer"
            >
              <Palette className="w-3.5 h-3.5" />
              <span>تصدير التنسيقات</span>
            </button>

            <button
              type="button"
              onClick={() => stylesInputRef.current?.click()}
              className="flex items-center justify-center gap-1.5 p-2.5 rounded-xl apple-well border border-[#E5E5EA] dark:border-[#2C2C2E] text-xs font-medium hover:opacity-80 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>استيراد التنسيقات</span>
            </button>

            <button
              type="button"
              onClick={() => exportUserDataJson(state)}
              className="flex items-center justify-center gap-1.5 p-2.5 rounded-xl apple-well border border-[#E5E5EA] dark:border-[#2C2C2E] text-xs font-medium hover:opacity-80 cursor-pointer"
            >
              <Database className="w-3.5 h-3.5" />
              <span>تصدير البيانات</span>
            </button>

            <button
              type="button"
              onClick={() => userDataInputRef.current?.click()}
              className="flex items-center justify-center gap-1.5 p-2.5 rounded-xl apple-well border border-[#E5E5EA] dark:border-[#2C2C2E] text-xs font-medium hover:opacity-80 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>استيراد البيانات</span>
            </button>
          </div>
          <input
            type="file"
            ref={stylesInputRef}
            onChange={handleImportStyles}
            accept=".json"
            className="hidden"
          />
          <input
            type="file"
            ref={userDataInputRef}
            onChange={handleImportUserData}
            accept=".json"
            className="hidden"
          />
        </div>

        {/* Full Backup & Restore */}
        <div className="space-y-2 pt-1 border-t border-[#E5E5EA] dark:border-[#2C2C2E]">
          <label className="block text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93]">
            نسخة احتياطية كاملة
          </label>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleExport}
              className="flex items-center justify-center gap-1.5 p-2.5 rounded-xl apple-well border border-[#E5E5EA] dark:border-[#2C2C2E] text-xs font-medium hover:opacity-80 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>تصدير الكل</span>
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center justify-center gap-1.5 p-2.5 rounded-xl apple-well border border-[#E5E5EA] dark:border-[#2C2C2E] text-xs font-medium hover:opacity-80 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>استيراد الكل</span>
            </button>
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleImport}
              accept=".json"
              className="hidden"
            />
          </div>
          {importStatus && <p className="text-[11px] font-medium pt-1">{importStatus}</p>}
        </div>

        {/* الختمة: تصفير القراءات، وجدول ليلي حتى موعد */}
        <div className="p-3.5 apple-well rounded-2xl space-y-2 text-xs font-medium">
          <span>الختمة</span>
          <div className="flex items-center gap-2">
            <span className="shrink-0">أختم قبل يوم</span>
            <input type="date" aria-label="موعد الختمة" value={deadline} onChange={(e) => setDeadline(e.target.value)}
              className="flex-1 min-w-0 px-2.5 py-1.5 rounded-xl bg-white dark:bg-[#282631] font-mono" />
            <button type="button" disabled={!deadline} onClick={() => { onUpdateState((prev) => withKhatmaPlan(prev, deadline)); setKhatmaNote('الجدول في تقويم مرقوم'); }}
              className="py-1.5 px-3 bg-[#1D1D1F] text-white rounded-xl cursor-pointer disabled:opacity-40">أنشئ الجدول</button>
          </div>
          <button type="button" className="w-full py-2 px-3 bg-[#1D1D1F] text-white rounded-xl cursor-pointer"
            onClick={() => {
              if (!askReset) { setAskReset(true); return; }
              setAskReset(false);
              void backupDeviceData(state, 'reset-readings').then(() => { onUpdateState(withoutReadings); setKhatmaNote('صُفّرت القراءات، ونسخة منها على هذا الجهاز'); });
            }}>{askReset ? 'تأكيد: تصفير كل القراءات والأذكار المسجلة' : 'تصفير القراءات'}</button>
          {khatmaNote && <p>{khatmaNote} ✓</p>}
        </div>

        {/* Reset Template */}
        <div className="p-3.5 apple-well rounded-2xl space-y-2">
          <div className="flex items-center justify-between text-xs font-medium">
            <span>إعادة ضبط القالب</span>
            {templateResetDone && (
              <span className="text-[11px] flex items-center gap-1 text-[#1D1D1F] dark:text-[#F5F5F7]">
                <Check className="w-3 h-3" /> تم
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={handleResetTemplate}
            className="w-full py-2 px-3 bg-[#1D1D1F] dark:bg-[#F5F5F7] text-white dark:text-[#1D1D1F] rounded-xl text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer hover:opacity-90"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>العودة للوضع الافتراضي الفارغ</span>
          </button>
        </div>

        {/* Local-Only Notice */}
        <div className="p-3 apple-well rounded-2xl flex items-start gap-2 text-[11px] text-[#6E6E73] dark:text-[#8E8E93]">
          <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-[#1D1D1F] dark:text-[#F5F5F7]" />
          <span>بياناتك محفوظة في حسابك بالكود والرقم السري، ونسخة منها على هذا الجهاز.</span>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="w-full py-2.5 apple-well hover:opacity-80 rounded-xl font-medium text-xs cursor-pointer"
        >
          إغلاق
        </button>

        <div className="text-center text-[11px] leading-relaxed text-[#7A7266] dark:text-[#9A9285]">
          <p style={{ textAlign: 'justify' }}>{DEDICATION}</p>
                    <p>أختكم لمى الكلبي · <span dir="ltr">lama.alkalbi@outlook.sa</span></p>
        </div>
      </div>
    </div>
  );
};

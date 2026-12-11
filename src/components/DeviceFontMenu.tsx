import { createPortal } from 'react-dom';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, FolderPlus, Laptop, Search, Upload } from 'lucide-react';
import { DUA_FONT_OPTIONS } from '../utils/pdfDuas';
import {
  DeviceFontEntry,
  getCachedLocalApiFonts,
  loadSavedUploadedFonts,
  queryBrowserLocalFonts,
  SYSTEM_DEVICE_FONTS,
  uploadDeviceFontFiles,
} from '../utils/deviceFonts';
import { darkenHex } from '../utils/palette';

interface DeviceFontMenuProps {
  selectedFontCss: string;
  onSelectFont: (cssValue: string) => void;
  isDark?: boolean;
  compactLabel?: string;
}

export const DeviceFontMenu: React.FC<DeviceFontMenuProps> = ({
  selectedFontCss,
  onSelectFont,
  isDark = false,
  compactLabel = 'خطوط الجهاز',
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [uploadedFonts, setUploadedFonts] = useState<DeviceFontEntry[]>([]);
  const [localApiFonts, setLocalApiFonts] = useState<DeviceFontEntry[]>(() =>
    getCachedLocalApiFonts()
  );
  const [statusMsg, setStatusMsg] = useState('');
  const [isLoadingLocal, setIsLoadingLocal] = useState(false);

  const wrapperRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const popupRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    loadSavedUploadedFonts().then((rows) => {
      if (rows.length > 0) setUploadedFonts(rows);
    });
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (!wrapperRef.current?.contains(e.target as Node) && !popupRef.current?.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [isOpen]);

  const builtinEntries: DeviceFontEntry[] = useMemo(
    () =>
      DUA_FONT_OPTIONS.map((f) => ({
        id: `builtin_${f.id}`,
        family: f.label,
        label: f.label,
        cssValue: f.cssValue,
        source: 'system' as const,
      })),
    []
  );

  const allFonts = useMemo(() => {
    const map = new Map<string, DeviceFontEntry>();
    [...uploadedFonts, ...localApiFonts, ...builtinEntries, ...SYSTEM_DEVICE_FONTS].forEach(
      (entry) => {
        if (!map.has(entry.cssValue)) {
          map.set(entry.cssValue, entry);
        }
      }
    );
    const list = Array.from(map.values());
    const q = query.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (item) =>
        item.label.toLowerCase().includes(q) || item.family.toLowerCase().includes(q)
    );
  }, [uploadedFonts, localApiFonts, builtinEntries, query]);

  const activeFontLabel = useMemo(() => {
    const found = [...uploadedFonts, ...localApiFonts, ...builtinEntries, ...SYSTEM_DEVICE_FONTS].find(
      (f) => f.cssValue === selectedFontCss
    );
    if (found) return found.label;
    return selectedFontCss.split(',')[0].replace(/['"]/g, '').trim() || compactLabel;
  }, [uploadedFonts, localApiFonts, builtinEntries, selectedFontCss, compactLabel]);

  const handleFetchLocalFonts = async () => {
    setIsLoadingLocal(true);
    setStatusMsg('');
    const res = await queryBrowserLocalFonts();
    setIsLoadingLocal(false);
    if (res.fonts.length > 0) {
      setLocalApiFonts(res.fonts);
    }
    if (res.message) setStatusMsg(res.message);
  };

  const handleUploadFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    try {
      const added = await uploadDeviceFontFiles(files);
      if (added.length > 0) {
        setUploadedFonts((prev) => {
          const existingIds = new Set(prev.map((p) => p.id));
          return [...added.filter((a) => !existingIds.has(a.id)), ...prev];
        });
        onSelectFont(added[0].cssValue);
        setStatusMsg(`تمت إضافة ${added[0].label} من الجهاز`);
      }
    } catch {
      setStatusMsg('تعذر تحميل ملف الخط، تأكد من صيغة TTF أو OTF أو WOFF');
    }
  };

  return (
    <div ref={wrapperRef} className="relative inline-block">
      <button
        type="button"
        onClick={() => setIsOpen((v) => !v)}
        style={{
          backgroundColor: isOpen ? '#EADEC9' : isDark ? '#241E19' : '#FAF7F0',
          color: isOpen ? darkenHex('#EADEC9', 0.7) : isDark ? '#F4EFE6' : '#2C241D',
        }}
        data-tip={activeFontLabel}
        data-tip-pos="top"
        aria-label={compactLabel}
        aria-expanded={isOpen}
        className="w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer hover:opacity-90 transition-opacity border border-[#C7B9A8]/50 dark:border-[#3E332A]"
      >
        <Laptop className="w-3.5 h-3.5 shrink-0" />
      </button>

      {isOpen && createPortal(
        <div ref={popupRef}
          style={{position:'fixed', left:'50%', top:'50%', right:'auto', transform:'translate(-50%,-50%)', zIndex:2147483000, maxHeight:'90vh', overflowY:'auto', color:'#fff', background:'rgba(22,20,18,.85)', backdropFilter:'blur(24px)'}}
          className="absolute left-0 sm:right-0 sm:left-auto top-full mt-1.5 z-50 w-72 rounded-2xl bg-[#FAF7F0] dark:bg-[#241E19] border border-[#C7B9A8]/60 dark:border-[#3E332A] shadow-2xl p-2.5 space-y-2 dark:text-[#F4EFE6]"
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".ttf,.otf,.woff,.woff2"
            multiple
            className="hidden"
            onChange={(e) => {
              handleUploadFiles(e.target.files);
              e.target.value = '';
            }}
          />

          {/* Action Buttons: Query Device Fonts + Upload Font File */}
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={handleFetchLocalFonts}
              disabled={isLoadingLocal}
              style={{ backgroundColor: '#EADEC9', color: darkenHex('#EADEC9', 0.7) }}
              data-tip={isLoadingLocal ? 'جاري الجلب...' : 'جلب خطوط الجهاز'}
              data-tip-pos="top"
              aria-label="جلب خطوط الجهاز"
              className="h-7 rounded-xl flex items-center justify-center cursor-pointer hover:opacity-90 disabled:opacity-50"
            >
              <FolderPlus className="w-3.5 h-3.5 shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              style={{ backgroundColor: '#DFE7D6', color: darkenHex('#DFE7D6', 0.7) }}
              data-tip="رفع ملف خط"
              data-tip-pos="top"
              aria-label="رفع ملف خط"
              className="h-7 rounded-xl flex items-center justify-center cursor-pointer hover:opacity-90"
            >
              <Upload className="w-3.5 h-3.5 shrink-0" />
            </button>
          </div>

          {/* Search Box */}
          <div className="relative">
            <Search className="w-3 h-3 absolute right-2.5 top-1/2 -translate-y-1/2 opacity-55" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="ابحث باسم الخط..."
              className="w-full h-7 pr-7 pl-2 rounded-xl bg-[#EFE8D8] dark:bg-[#302821] text-[10.5px] focus:outline-none"
            />
          </div>

          {statusMsg && (
            <div className="text-[10px] font-alexandria opacity-80 px-1 leading-snug">
              {statusMsg}
            </div>
          )}

          {/* Scrollable Font List */}
          <div className="max-h-56 overflow-y-auto space-y-1 pr-0.5">
            {allFonts.length === 0 ? (
              <div className="py-4 text-center text-[10.5px] opacity-65">
                لا توجد خطوط مطابقة
              </div>
            ) : (
              allFonts.map((font) => {
                const active = selectedFontCss === font.cssValue;
                return (
                  <button
                    key={font.id}
                    type="button"
                    onClick={() => {
                      onSelectFont(font.cssValue);
                      setIsOpen(false);
                    }}
                    style={
                      active
                        ? { backgroundColor: '#EADEC9', color: darkenHex('#EADEC9', 0.7) }
                        : undefined
                    }
                    className={`w-full px-2.5 py-1.5 rounded-xl flex items-center justify-between gap-2 text-right cursor-pointer transition-colors ${
                      active
                        ? 'font-bold'
                        : 'hover:bg-[#EFE8D8] dark:hover:bg-[#302821]'
                    }`}
                  >
                    <div className="min-w-0 flex items-center gap-1.5">
                      {active && <Check className="w-3 h-3 shrink-0" />}
                      <span className="text-[10.5px] truncate">{font.label}</span>
                    </div>
                    <span
                      style={{ fontFamily: font.cssValue }}
                      className="text-[11px] opacity-85 shrink-0"
                    >
                      اللهم بارك
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>, document.body
      )}
    </div>
  );
};

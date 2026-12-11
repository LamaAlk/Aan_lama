import React, { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import {
  Users,
  Bookmark,
  Plus,
  Heart,
  BookOpen,
  Scroll,
  Award,
  Lock,
  Globe,
  Share2,
  CheckCircle2,
  Clock,
  ChevronLeft,
  X,
  UserPlus,
  QrCode,
  ImagePlus,
  Camera,
  Keyboard,
  Check,
  AlertCircle,
  FileText,
  Layers,
  LayoutGrid,
} from 'lucide-react';
import {
  AppState,
  FamilyMember,
  FamilyActionLog,
  FamilyGroup,
  FavoriteVerseItem,
  CustomDuaItem,
} from '../types';
import { UserBarcodeCard } from './UserBarcodeCard';
import { AyahSectionTabIcon } from './DuasView';
import {
  decodeFriendPayload,
  decodeQrFromImageFile,
  normalizeCode,
} from '../utils/userCodeAuth';
import { PageRail } from './PageRail';

interface FamilySharingViewProps {
  state: AppState;
  onUpdateState: (updater: (prev: AppState) => AppState) => void;
  onJumpToPage: (page: number) => void;
}

export const FamilySharingView: React.FC<FamilySharingViewProps> = ({
  state,
  onUpdateState,
  onJumpToPage,
}) => {
  const [mainSection, setMainSection] = useState<'feed' | 'sheets'>('feed');
  const [bookmarkTab, setBookmarkTab] = useState<'groups' | 'verses' | 'duas'>('groups');
  const [logFilter, setLogFilter] = useState<'all' | 'quran' | 'wird' | 'dhikr' | 'bookmark'>('all');

  const [showAddLogModal, setShowAddLogModal] = useState<boolean>(false);
  const [showAddMemberModal, setShowAddMemberModal] = useState<boolean>(false);
  const [showMyBarcodeModal, setShowMyBarcodeModal] = useState<boolean>(false);
  const [showCreateGroupModal, setShowCreateGroupModal] = useState<boolean>(false);
  const [showAddGroupWirdModal, setShowAddGroupWirdModal] = useState<string | null>(null);
  const [showAddVerseModal, setShowAddVerseModal] = useState<boolean>(false);
  const [showAddDuaModal, setShowAddDuaModal] = useState<boolean>(false);
  const [shareCopied, setShareCopied] = useState<boolean>(false);

  const [addMemberMethod, setAddMemberMethod] = useState<'screenshot' | 'camera' | 'manual'>('screenshot');
  const [scannedFriend, setScannedFriend] = useState<{ code: string; name: string } | null>(null);
  const [scanStatusMsg, setScanStatusMsg] = useState<string | null>(null);
  const [scanErrorMsg, setScanErrorMsg] = useState<string | null>(null);
  const [isScanningFile, setIsScanningFile] = useState<boolean>(false);
  const [cameraActive, setCameraActive] = useState<boolean>(false);
  const [newMemberCode, setNewMemberCode] = useState<string>('');
  const [newMemberName, setNewMemberName] = useState<string>('');
  const [newMemberRole, setNewMemberRole] = useState<string>('');
  const screenshotInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [newLogMember, setNewLogMember] = useState<string>('أنت');
  const [newLogAction, setNewLogAction] = useState<string>('');
  const [newLogDetails, setNewLogDetails] = useState<string>('');
  const [newLogType, setNewLogType] = useState<'quran' | 'wird' | 'dhikr' | 'bookmark'>('quran');
  const [newLogPage, setNewLogPage] = useState<string>('');

  const [newGroupName, setNewGroupName] = useState<string>('');
  const [newGroupType, setNewGroupType] = useState<'public' | 'private'>('private');
  const [newGroupDesc, setNewGroupDesc] = useState<string>('');

  const [newGroupWirdTitle, setNewGroupWirdTitle] = useState<string>('');
  const [newGroupWirdText, setNewGroupWirdText] = useState<string>('');
  const [newGroupWirdTarget, setNewGroupWirdTarget] = useState<number>(100);

  const [newVerseSurah, setNewVerseSurah] = useState<string>('');
  const [newVerseText, setNewVerseText] = useState<string>('');
  const [newVersePage, setNewVersePage] = useState<number>(state.page || 1);
  const [newVerseNote, setNewVerseNote] = useState<string>('');

  const [newDuaTitle, setNewDuaTitle] = useState<string>('');
  const [newDuaText, setNewDuaText] = useState<string>('');

  const members: FamilyMember[] = state.familyMembers?.length
    ? state.familyMembers
    : [{ id: 'mem_1', name: 'أنت', role: 'صاحب الحساب', avatarColor: '#3A3A3C', lastActive: 'الآن' }];

  const logs: FamilyActionLog[] = state.familyLogs || [];
  const groups: FamilyGroup[] = state.familyGroups || [];
  const verses: FavoriteVerseItem[] = state.favoriteVerses || [];
  const duas: CustomDuaItem[] = state.customDuas || [];

  const addActionLog = (
    memberName: string,
    action: string,
    details: string,
    type: 'quran' | 'wird' | 'dhikr' | 'bookmark' | 'khatma',
    page?: number
  ) => {
    const now = new Date();
    const timeStr = now.toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit' });
    const dateStr = now.toISOString().split('T')[0];

    const newLog: FamilyActionLog = {
      id: 'log_' + Date.now(),
      memberId: 'mem_' + Date.now(),
      memberName,
      action,
      details,
      type,
      page,
      timestamp: Date.now(),
      dateStr,
      timeStr,
      encouragements: 1,
    };

    onUpdateState((prev) => ({
      ...prev,
      familyLogs: [newLog, ...(prev.familyLogs || logs)],
    }));
  };

  const handleEncourage = (logId: string) => {
    onUpdateState((prev) => {
      const currentLogs = prev.familyLogs || logs;
      return {
        ...prev,
        familyLogs: currentLogs.map((l) =>
          l.id === logId ? { ...l, encouragements: (l.encouragements || 0) + 1 } : l
        ),
      };
    });
  };

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    if (!showAddMemberModal || addMemberMethod !== 'camera') {
      stopCamera();
      return;
    }

    let cancelled = false;
    let timerId: number | undefined;

    const startCamera = async () => {
      setScanErrorMsg(null);
      if (!navigator.mediaDevices?.getUserMedia) {
        setScanErrorMsg('الكاميرا غير متوفرة');
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        setCameraActive(true);

        const scanCanvas = document.createElement('canvas');
        const scanLoop = () => {
          if (cancelled) return;
          const video = videoRef.current;
          if (video && video.readyState === video.HAVE_ENOUGH_DATA && video.videoWidth > 0) {
            scanCanvas.width = video.videoWidth;
            scanCanvas.height = video.videoHeight;
            const ctx = scanCanvas.getContext('2d');
            if (ctx) {
              ctx.drawImage(video, 0, 0, scanCanvas.width, scanCanvas.height);
              const imgData = ctx.getImageData(0, 0, scanCanvas.width, scanCanvas.height);
              const codeRes = jsQR(imgData.data, scanCanvas.width, scanCanvas.height, {
                inversionAttempts: 'attemptBoth',
              });
              if (codeRes?.data) {
                const parsed = decodeFriendPayload(codeRes.data);
                if (parsed) {
                  setScannedFriend(parsed);
                  setScanStatusMsg(`تمت قراءة باركود ${parsed.name}`);
                  stopCamera();
                  return;
                }
              }
            }
          }
          timerId = window.setTimeout(scanLoop, 300);
        };
        timerId = window.setTimeout(scanLoop, 350);
      } catch {
        if (!cancelled) {
          setScanErrorMsg('تعذر تشغيل الكاميرا');
        }
      }
    };

    startCamera();

    return () => {
      cancelled = true;
      if (timerId) window.clearTimeout(timerId);
      stopCamera();
    };
  }, [showAddMemberModal, addMemberMethod]);

  const resetAddMemberModal = () => {
    stopCamera();
    setScannedFriend(null);
    setScanStatusMsg(null);
    setScanErrorMsg(null);
    setNewMemberCode('');
    setNewMemberName('');
    setNewMemberRole('');
    setAddMemberMethod('screenshot');
    setShowAddMemberModal(false);
  };

  const commitNewMember = (memberName: string, memberCode: string | undefined, roleStr: string) => {
    const cleanName = memberName.trim();
    const cleanCode = memberCode ? normalizeCode(memberCode) : undefined;
    if (cleanName.length < 2) {
      setScanErrorMsg('الاسم مطلوب');
      return;
    }

    const existingList = state.familyMembers || members;
    if (cleanCode && existingList.some((m) => m.code && normalizeCode(m.code) === cleanCode)) {
      setScanErrorMsg(`الكود ${cleanCode} مضاف مسبقاً`);
      return;
    }

    const palette = ['#1D1D1F', '#3A3A3C', '#48484A', '#636366', '#8E8E93'];
    const newMem: FamilyMember = {
      id: 'mem_' + Date.now(),
      name: cleanName,
      code: cleanCode,
      role: roleStr.trim() || 'عضو',
      avatarColor: palette[existingList.length % palette.length],
      lastActive: 'الآن',
    };

    onUpdateState((prev) => ({
      ...prev,
      familyMembers: [...(prev.familyMembers || members), newMem],
    }));

    addActionLog(
      newMem.name,
      'انضم إلى المجموعة',
      cleanCode ? `كود (${cleanCode})` : '',
      'bookmark'
    );

    resetAddMemberModal();
  };

  const handleScreenshotUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setIsScanningFile(true);
    setScanErrorMsg(null);
    setScanStatusMsg(null);
    try {
      const decoded = await decodeQrFromImageFile(file);
      if (!decoded) {
        setScanErrorMsg('لم يُعثر على باركود واضح في الصورة');
        return;
      }
      setScannedFriend({ code: decoded.code, name: decoded.name });
      setScanStatusMsg(`${decoded.name} (${decoded.code})`);
    } catch {
      setScanErrorMsg('تعذر قراءة الصورة');
    } finally {
      setIsScanningFile(false);
    }
  };

  const handleCreateMember = (e: React.FormEvent) => {
    e.preventDefault();
    setScanErrorMsg(null);
    commitNewMember(newMemberName, newMemberCode || undefined, newMemberRole);
  };

  const handleCreateLog = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLogAction.trim()) return;
    const pageNum = parseInt(newLogPage);
    addActionLog(
      newLogMember,
      newLogAction.trim(),
      newLogDetails.trim(),
      newLogType,
      isNaN(pageNum) ? undefined : pageNum
    );
    setNewLogAction('');
    setNewLogDetails('');
    setNewLogPage('');
    setShowAddLogModal(false);
  };

  const handleCreateGroup = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newGroupName.trim()) return;
    const newGroup: FamilyGroup = {
      id: 'grp_' + Date.now(),
      name: newGroupName.trim(),
      type: newGroupType,
      description: newGroupDesc.trim() || undefined,
      createdBy: 'أنت',
      createdAt: new Date().toISOString().split('T')[0],
      membersCount: 1,
      awrad: [],
    };
    onUpdateState((prev) => ({
      ...prev,
      familyGroups: [newGroup, ...(prev.familyGroups || groups)],
    }));
    addActionLog(
      'أنت',
      `أنشأ مجموعة (${newGroup.name})`,
      newGroup.type === 'public' ? 'عام' : 'خاص',
      'wird'
    );
    setNewGroupName('');
    setNewGroupDesc('');
    setShowCreateGroupModal(false);
  };

  const handleAddWirdToGroup = (groupId: string, e: React.FormEvent) => {
    e.preventDefault();
    if (!newGroupWirdTitle.trim()) return;
    const newWirdItem = {
      id: 'gw_' + Date.now(),
      title: newGroupWirdTitle.trim(),
      text: newGroupWirdText.trim() || newGroupWirdTitle.trim(),
      target: newGroupWirdTarget || 100,
      currentCount: 0,
      completed: false,
    };
    onUpdateState((prev) => ({
      ...prev,
      familyGroups: (prev.familyGroups || groups).map((g) =>
        g.id === groupId ? { ...g, awrad: [...g.awrad, newWirdItem] } : g
      ),
    }));
    addActionLog('أنت', `أضاف ورداً: ${newWirdItem.title}`, `المستهدف ${newWirdItem.target}`, 'wird');
    setNewGroupWirdTitle('');
    setNewGroupWirdText('');
    setNewGroupWirdTarget(100);
    setShowAddGroupWirdModal(null);
  };

  const handleIncrementGroupWird = (groupId: string, wirdId: string, groupName: string, wirdTitle: string) => {
    onUpdateState((prev) => ({
      ...prev,
      familyGroups: (prev.familyGroups || groups).map((g) => {
        if (g.id !== groupId) return g;
        return {
          ...g,
          awrad: g.awrad.map((w) => {
            if (w.id !== wirdId) return w;
            const nextCount = w.currentCount + 1;
            return { ...w, currentCount: nextCount, completed: nextCount >= w.target };
          }),
        };
      }),
    }));
    addActionLog('أنت', `أنجز ورد: ${wirdTitle}`, groupName, 'wird');
  };

  const handleCreateVerse = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newVerseText.trim()) return;
    const newV: FavoriteVerseItem = {
      id: 'fv_' + Date.now(),
      surahName: newVerseSurah.trim() || 'آية كريمة',
      ayahText: newVerseText.trim(),
      pageNumber: Number(newVersePage) || 1,
      addedBy: 'أنت',
      addedAt: new Date().toISOString().split('T')[0],
      note: newVerseNote.trim() || undefined,
    };
    onUpdateState((prev) => ({
      ...prev,
      favoriteVerses: [newV, ...(prev.favoriteVerses || verses)],
    }));
    addActionLog('أنت', `حفظ آية (${newV.surahName})`, `ص ${newV.pageNumber}`, 'bookmark', newV.pageNumber);
    setNewVerseSurah('');
    setNewVerseText('');
    setNewVerseNote('');
    setShowAddVerseModal(false);
  };

  const handleCreateDua = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDuaText.trim()) return;
    const newD: CustomDuaItem = {
      id: 'cd_' + Date.now(),
      title: newDuaTitle.trim() || 'دعاء',
      text: newDuaText.trim(),
      addedBy: 'أنت',
      addedAt: new Date().toISOString().split('T')[0],
      reciteCount: 0,
    };
    onUpdateState((prev) => ({
      ...prev,
      customDuas: [newD, ...(prev.customDuas || duas)],
    }));
    addActionLog('أنت', `أضاف دعاء: ${newD.title}`, '', 'bookmark');
    setNewDuaTitle('');
    setNewDuaText('');
    setShowAddDuaModal(false);
  };

  const handleReciteDua = (duaId: string, duaTitle: string) => {
    onUpdateState((prev) => ({
      ...prev,
      customDuas: (prev.customDuas || duas).map((d) =>
        d.id === duaId ? { ...d, reciteCount: (d.reciteCount || 0) + 1 } : d
      ),
    }));
    addActionLog('أنت', `دعاء: ${duaTitle}`, '', 'bookmark');
  };

  const displayLogs = (state.familyLogs || logs).filter((l) => {
    if (logFilter === 'all') return true;
    return l.type === logFilter;
  });

  return (
    <div className="flex flex-row h-full w-full overflow-hidden text-[#1D1D1F] dark:text-[#F5F5F7]">
      <div className="flex-1 min-w-0 h-full overflow-y-auto px-4 pt-11 pb-8 max-w-2xl mx-auto w-full">
        {mainSection === 'feed' && (
          <div className="space-y-3.5">
          {/* Members Row */}
          <div className="apple-surface p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
              <span className="text-xs font-semibold font-alexandria">المشاركون</span>
              <button
                type="button"
                onClick={() => setShowAddMemberModal(true)}
                data-tip="إضافة بالباركود"
                aria-label="إضافة بالباركود"
                className="w-8 h-8 text-white dark:text-[#1D1D1F] bg-[#1D1D1F] dark:bg-[#F5F5F7] rounded-lg flex items-center justify-center cursor-pointer hover:opacity-90"
              >
                <UserPlus className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
              {(state.familyMembers || members).map((m) => (
                <div
                  key={m.id}
                  className="flex flex-col items-center p-2.5 rounded-xl apple-well border border-[#E5E5EA] dark:border-[#2C2C2E] min-w-[84px] shrink-0"
                >
                  <div className="w-8 h-8 rounded-full bg-[#3A3A3C] dark:bg-[#48484A] flex items-center justify-center text-white text-xs font-semibold mb-1">
                    {m.name.charAt(0)}
                  </div>
                  <span className="text-[11px] font-semibold truncate max-w-[78px]">{m.name}</span>
                  {m.code && (
                    <span dir="ltr" className="text-[9px] font-mono text-[#6E6E73] dark:text-[#8E8E93]">
                      {m.code}
                    </span>
                  )}
                  <span className="text-[9px] text-[#6E6E73] dark:text-[#8E8E93] truncate max-w-[78px]">
                    {m.lastActive || 'متصل'}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Feed Stream */}
          <div className="apple-surface p-3.5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-semibold font-alexandria">
                <Clock className="w-3.5 h-3.5 text-[#6E6E73] dark:text-[#8E8E93]" />
                <span>آخر الأنشطة</span>
              </div>

              <button
                onClick={() => setShowAddLogModal(true)}
                data-tip="إضافة نشاط"
                aria-label="إضافة نشاط"
                className="w-8 h-8 bg-[#1D1D1F] dark:bg-[#F5F5F7] text-white dark:text-[#1D1D1F] rounded-lg hover:opacity-90 transition-opacity flex items-center justify-center cursor-pointer"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>

            <div className="flex gap-1.5 pb-0.5">
              {[
                { id: 'all', label: 'الكل', icon: <LayoutGrid className="w-3.5 h-3.5" /> },
                { id: 'quran', label: 'القرآن', icon: <BookOpen className="w-3.5 h-3.5" /> },
                { id: 'wird', label: 'الأوراد', icon: <Scroll className="w-3.5 h-3.5" /> },
                { id: 'dhikr', label: 'الأذكار', icon: <Award className="w-3.5 h-3.5" /> },
                { id: 'bookmark', label: 'المفضلة', icon: <Bookmark className="w-3.5 h-3.5" /> },
              ].map((f) => (
                <button
                  key={f.id}
                  onClick={() => setLogFilter(f.id as typeof logFilter)}
                  data-tip={f.label}
                  aria-label={f.label}
                  className={`w-8 h-7 rounded-lg flex items-center justify-center cursor-pointer transition-all ${
                    logFilter === f.id
                      ? 'bg-[#1D1D1F] dark:bg-[#F5F5F7] text-white dark:text-[#1D1D1F]'
                      : 'apple-well text-[#6E6E73] dark:text-[#8E8E93] hover:text-[#1D1D1F] dark:hover:text-[#F5F5F7]'
                  }`}
                >
                  {f.icon}
                </button>
              ))}
            </div>

            <div className="space-y-2">
              {displayLogs.length === 0 ? (
                <div className="text-center py-6 text-xs text-[#6E6E73] dark:text-[#8E8E93]">
                  لا توجد أنشطة بعد
                </div>
              ) : (
                displayLogs.map((log) => (
                  <div
                    key={log.id}
                    className="p-3 apple-well rounded-xl flex items-start justify-between gap-2.5"
                  >
                    <div className="flex items-start gap-2.5">
                      <div className="w-7 h-7 rounded-lg bg-white dark:bg-[#1C1C1E] border border-[#E5E5EA] dark:border-[#2C2C2E] flex items-center justify-center text-[#1D1D1F] dark:text-[#F5F5F7] shrink-0 mt-0.5">
                        {log.type === 'quran' || log.type === 'khatma' ? (
                          <BookOpen className="w-3.5 h-3.5" />
                        ) : log.type === 'wird' ? (
                          <Scroll className="w-3.5 h-3.5" />
                        ) : log.type === 'dhikr' ? (
                          <Award className="w-3.5 h-3.5" />
                        ) : (
                          <Bookmark className="w-3.5 h-3.5" />
                        )}
                      </div>

                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold">{log.memberName}</span>
                          <span className="text-[10px] text-[#6E6E73] dark:text-[#8E8E93] tabular-nums">
                            {log.timeStr} · {log.dateStr}
                          </span>
                        </div>
                        <p className="text-xs mt-0.5">{log.action}</p>
                        {log.details && (
                          <p className="text-[11px] text-[#6E6E73] dark:text-[#8E8E93] mt-0.5">
                            {log.details}
                          </p>
                        )}
                        {log.page && (
                          <button
                            onClick={() => onJumpToPage(log.page!)}
                            className="mt-1 text-[11px] font-medium text-[#1D1D1F] dark:text-[#F5F5F7] hover:underline flex items-center gap-0.5 cursor-pointer tabular-nums"
                          >
                            <span>ص {log.page}</span>
                            <ChevronLeft className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>

                    <button
                      onClick={() => handleEncourage(log.id)}
                      className="flex items-center gap-1 bg-white dark:bg-[#1C1C1E] border border-[#E5E5EA] dark:border-[#2C2C2E] text-[11px] font-medium text-[#6E6E73] dark:text-[#8E8E93] hover:text-[#1D1D1F] dark:hover:text-[#F5F5F7] px-2 py-1 rounded-lg transition-colors cursor-pointer shrink-0 tabular-nums"
                    >
                      <Heart className="w-3 h-3" />
                      <span className="font-mono">{log.encouragements || 0}</span>
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {mainSection === 'sheets' && (
        <div className="space-y-3.5">
          <div className="inline-grid grid-cols-3 gap-1 p-1 bg-[#E8E8ED] dark:bg-[#1C1C1E] rounded-xl">
            <button
              onClick={() => setBookmarkTab('groups')}
              data-tip="الصحف"
              aria-label="الصحف"
              className={`w-9 h-8 rounded-lg flex items-center justify-center transition-all cursor-pointer ${
                bookmarkTab === 'groups'
                  ? 'bg-white dark:bg-[#2C2C2E] text-[#1D1D1F] dark:text-[#F5F5F7] shadow-2xs'
                  : 'text-[#6E6E73] dark:text-[#8E8E93]'
              }`}
            >
              <Layers className="w-4 h-4" />
            </button>
            <button
              onClick={() => setBookmarkTab('verses')}
              data-tip="الآيات"
              aria-label="الآيات"
              className={`w-9 h-8 rounded-lg flex items-center justify-center transition-all cursor-pointer ${
                bookmarkTab === 'verses'
                  ? 'bg-white dark:bg-[#2C2C2E] text-[#1D1D1F] dark:text-[#F5F5F7] shadow-2xs'
                  : 'text-[#6E6E73] dark:text-[#8E8E93]'
              }`}
            >
              <AyahSectionTabIcon className="w-4 h-4" />
            </button>
            <button
              onClick={() => setBookmarkTab('duas')}
              data-tip="الأدعية"
              aria-label="الأدعية"
              className={`w-9 h-8 rounded-lg flex items-center justify-center transition-all cursor-pointer ${
                bookmarkTab === 'duas'
                  ? 'bg-white dark:bg-[#2C2C2E] text-[#1D1D1F] dark:text-[#F5F5F7] shadow-2xs'
                  : 'text-[#6E6E73] dark:text-[#8E8E93]'
              }`}
            >
              <FileText className="w-4 h-4" />
            </button>
          </div>

          {bookmarkTab === 'groups' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold font-alexandria">الصحف المشتركة</span>
                <button
                  onClick={() => setShowCreateGroupModal(true)}
                  className="bg-[#1D1D1F] dark:bg-[#F5F5F7] text-white dark:text-[#1D1D1F] text-xs font-medium px-3 py-1.5 rounded-xl hover:opacity-90 transition-opacity flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>مجموعة جديدة</span>
                </button>
              </div>

              {groups.length === 0 ? (
                <div className="apple-surface p-8 text-center space-y-2">
                  <Users className="w-7 h-7 text-[#8E8E93] mx-auto" />
                  <p className="text-xs font-semibold">لا توجد صحف بعد</p>
                  <button
                    onClick={() => setShowCreateGroupModal(true)}
                    className="mt-1 inline-flex items-center gap-1.5 bg-[#1D1D1F] dark:bg-[#F5F5F7] text-white dark:text-[#1D1D1F] text-xs font-medium px-4 py-2 rounded-xl cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>إنشاء مجموعة</span>
                  </button>
                </div>
              ) : (
                groups.map((grp) => (
                  <div key={grp.id} className="apple-surface p-3.5 space-y-3">
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-2">
                        <h4 className="text-xs font-semibold">{grp.name}</h4>
                        <span className="text-[10px] px-2 py-0.5 rounded-md apple-well text-[#6E6E73] dark:text-[#8E8E93] flex items-center gap-1">
                          {grp.type === 'public' ? <Globe className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                          <span>{grp.type === 'public' ? 'عام' : 'خاص'}</span>
                        </span>
                      </div>
                      <span className="text-[11px] text-[#6E6E73] dark:text-[#8E8E93] tabular-nums">
                        {grp.membersCount} أفراد
                      </span>
                    </div>

                    {grp.description && (
                      <p className="text-[11px] text-[#6E6E73] dark:text-[#8E8E93]">{grp.description}</p>
                    )}

                    <div className="space-y-2 pt-2 border-t border-[#E5E5EA] dark:border-[#2C2C2E]">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-medium text-[#6E6E73] dark:text-[#8E8E93]">الأوراد</span>
                        <button
                          onClick={() => setShowAddGroupWirdModal(grp.id)}
                          className="text-[11px] font-medium text-[#1D1D1F] dark:text-[#F5F5F7] flex items-center gap-1 hover:underline cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                          <span>إضافة ورد</span>
                        </button>
                      </div>

                      {grp.awrad.length === 0 ? (
                        <p className="text-[11px] text-[#6E6E73] dark:text-[#8E8E93]">لا توجد أوراد</p>
                      ) : (
                        grp.awrad.map((w) => {
                          const pct = Math.min(100, Math.round((w.currentCount / (w.target || 1)) * 100));
                          return (
                            <div key={w.id} className="p-2.5 apple-well rounded-xl space-y-1.5">
                              <div className="flex items-center justify-between text-xs">
                                <span className="font-semibold">{w.title}</span>
                                <span className="text-[11px] font-mono tabular-nums text-[#6E6E73] dark:text-[#8E8E93]">
                                  {w.currentCount} / {w.target} ({pct}%)
                                </span>
                              </div>
                              <div className="w-full bg-white dark:bg-[#1C1C1E] h-1.5 rounded-full overflow-hidden">
                                <div
                                  className="bg-[#1D1D1F] dark:bg-[#F5F5F7] h-full transition-all"
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                              <div className="flex items-center justify-between pt-0.5">
                                <p className="text-[10px] text-[#6E6E73] dark:text-[#8E8E93] truncate max-w-[200px]">
                                  {w.text}
                                </p>
                                <button
                                  onClick={() => handleIncrementGroupWird(grp.id, w.id, grp.name, w.title)}
                                  className="bg-white dark:bg-[#1C1C1E] border border-[#E5E5EA] dark:border-[#2C2C2E] hover:opacity-80 text-[#1D1D1F] dark:text-[#F5F5F7] text-[10px] font-medium px-2.5 py-1 rounded-lg flex items-center gap-1 cursor-pointer"
                                >
                                  <CheckCircle2 className="w-3 h-3" />
                                  <span>+1</span>
                                </button>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {bookmarkTab === 'verses' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold font-alexandria">الآيات المحفوظة</span>
                <button
                  onClick={() => setShowAddVerseModal(true)}
                  className="bg-[#1D1D1F] dark:bg-[#F5F5F7] text-white dark:text-[#1D1D1F] text-xs font-medium px-3 py-1.5 rounded-xl flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>حفظ آية</span>
                </button>
              </div>

              {verses.length === 0 ? (
                <div className="apple-surface p-8 text-center space-y-2">
                  <Bookmark className="w-7 h-7 text-[#8E8E93] mx-auto" />
                  <p className="text-xs font-semibold">لا توجد آيات محفوظة</p>
                </div>
              ) : (
                verses.map((v) => (
                  <div key={v.id} className="apple-surface p-3.5 space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <Bookmark className="w-3.5 h-3.5 text-[#6E6E73] dark:text-[#8E8E93]" />
                        <span className="text-xs font-semibold">{v.surahName}</span>
                        {v.ayahNumber && (
                          <span className="text-[10px] text-[#6E6E73] dark:text-[#8E8E93]">({v.ayahNumber})</span>
                        )}
                      </div>
                      <button
                        onClick={() => onJumpToPage(v.pageNumber)}
                        className="text-[11px] font-medium apple-well px-2.5 py-1 rounded-lg hover:opacity-80 flex items-center gap-1 cursor-pointer tabular-nums"
                      >
                        <BookOpen className="w-3 h-3" />
                        <span>ص {v.pageNumber}</span>
                      </button>
                    </div>
                    <p dir="rtl" className="font-quran text-base sm:text-lg leading-[2.2] text-center apple-well p-3 rounded-xl">
                      {v.ayahText}
                    </p>
                    {v.note && <p className="text-[11px] text-[#6E6E73] dark:text-[#8E8E93]">{v.note}</p>}
                  </div>
                ))
              )}
            </div>
          )}

          {bookmarkTab === 'duas' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold font-alexandria">الأدعية</span>
                <button
                  onClick={() => setShowAddDuaModal(true)}
                  className="bg-[#1D1D1F] dark:bg-[#F5F5F7] text-white dark:text-[#1D1D1F] text-xs font-medium px-3 py-1.5 rounded-xl flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>إضافة دعاء</span>
                </button>
              </div>

              {duas.length === 0 ? (
                <div className="apple-surface p-8 text-center space-y-2">
                  <Award className="w-7 h-7 text-[#8E8E93] mx-auto" />
                  <p className="text-xs font-semibold">لا توجد أدعية محفوظة</p>
                </div>
              ) : (
                duas.map((d) => (
                  <div key={d.id} className="apple-surface p-3.5 space-y-2">
                    <span className="text-xs font-semibold block">{d.title}</span>
                    <p className="text-xs leading-relaxed apple-well p-2.5 rounded-xl">{d.text}</p>
                    <div className="flex items-center justify-between pt-0.5">
                      <span className="text-[11px] text-[#6E6E73] dark:text-[#8E8E93] font-mono tabular-nums">
                        {d.reciteCount || 0} مرة
                      </span>
                      <button
                        onClick={() => handleReciteDua(d.id, d.title)}
                        className="bg-[#1D1D1F] dark:bg-[#F5F5F7] text-white dark:text-[#1D1D1F] text-[11px] font-medium px-3 py-1 rounded-lg flex items-center gap-1 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3 h-3" />
                        <span>+1</span>
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      )}
      </div>

      {/* Left Vertical Community Rail (30px exact width) */}
      <PageRail label="أدوات الصحبة" className="py-1.5 px-0.5">
        <div className="flex flex-col items-center gap-1 w-full">
          <button
            type="button"
            onClick={() => setMainSection('feed')}
            data-tip="أنشطة الصحبة"
            data-tip-pos="right"
            aria-label="أنشطة الصحبة"
            className={`w-6 h-6 rounded-md flex items-center justify-center transition-colors cursor-pointer ${
              mainSection === 'feed'
                ? 'bg-[#1A1917] dark:bg-[#C5A572] text-[#FAF9F6] dark:text-[#141311]'
                : 'text-[#686259] dark:text-[#A69E91] hover:bg-[#EFECE5] dark:hover:bg-[#24211D]'
            }`}
          >
            <Users className="w-3 h-3" />
          </button>

          <button
            type="button"
            onClick={() => setMainSection('sheets')}
            data-tip="الصحائف والمحفوظات"
            data-tip-pos="right"
            aria-label="الصحائف والمحفوظات"
            className={`w-6 h-6 rounded-md flex items-center justify-center transition-colors cursor-pointer ${
              mainSection === 'sheets'
                ? 'bg-[#1A1917] dark:bg-[#C5A572] text-[#FAF9F6] dark:text-[#141311]'
                : 'text-[#686259] dark:text-[#A69E91] hover:bg-[#EFECE5] dark:hover:bg-[#24211D]'
            }`}
          >
            <Bookmark className="w-3 h-3" />
          </button>
        </div>

        <div className="flex flex-col items-center gap-1 w-full">
          <button
            type="button"
            onClick={() => setShowMyBarcodeModal(true)}
            data-tip="بطاقة الباركود الخاصة بي"
            data-tip-pos="right"
            aria-label="بطاقة الباركود الخاصة بي"
            className="w-6 h-6 rounded-md flex items-center justify-center text-[#686259] dark:text-[#A69E91] hover:bg-[#EFECE5] dark:hover:bg-[#24211D] hover:text-[#161513] dark:hover:text-[#F3EFE7] cursor-pointer"
          >
            <QrCode className="w-3 h-3" />
          </button>

          <button
            type="button"
            onClick={() => {
              const shareText = `انضم إليّ في آن — كود الدعوة: ${state.userCode || 'RQ-USER'}`;
              navigator.clipboard?.writeText(shareText).catch(() => {});
              setShareCopied(true);
              window.setTimeout(() => setShareCopied(false), 2000);
            }}
            data-tip={shareCopied ? 'تم نسخ الدعوة' : 'مشاركة الدعوة'}
            data-tip-pos="right"
            aria-label="مشاركة الدعوة"
            className={`w-6 h-6 rounded-md flex items-center justify-center transition-colors cursor-pointer ${
              shareCopied
                ? 'bg-[#1F4E37]/15 text-[#1F4E37] dark:text-[#63B087]'
                : 'text-[#686259] dark:text-[#A69E91] hover:bg-[#EFECE5] dark:hover:bg-[#24211D]'
            }`}
          >
            {shareCopied ? <Check className="w-3 h-3" /> : <Share2 className="w-3 h-3" />}
          </button>
        </div>
      </PageRail>

      {/* Modal 1: Add Action Log */}
      {showAddLogModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="apple-surface w-full max-w-sm p-4 space-y-3 text-right shadow-xl">
            <div className="flex items-center justify-between border-b border-[#E5E5EA] dark:border-[#2C2C2E] pb-2">
              <h3 className="text-xs font-semibold">إضافة نشاط</h3>
              <button onClick={() => setShowAddLogModal(false)} className="text-[#6E6E73] cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateLog} className="space-y-2.5">
              <select
                value={newLogMember}
                onChange={(e) => setNewLogMember(e.target.value)}
                className="w-full text-xs p-2 apple-well rounded-xl outline-none"
              >
                {(state.familyMembers || members).map((m) => (
                  <option key={m.id} value={m.name}>
                    {m.name}
                  </option>
                ))}
              </select>
              <div className="grid grid-cols-4 gap-1">
                {[
                  { id: 'quran', label: 'تلاوة' },
                  { id: 'wird', label: 'ورد' },
                  { id: 'dhikr', label: 'ذكر' },
                  { id: 'bookmark', label: 'مفضلة' },
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setNewLogType(t.id as typeof newLogType)}
                    className={`text-[11px] font-medium py-1.5 rounded-lg cursor-pointer ${
                      newLogType === t.id
                        ? 'bg-[#1D1D1F] dark:bg-[#F5F5F7] text-white dark:text-[#1D1D1F]'
                        : 'apple-well text-[#6E6E73] dark:text-[#8E8E93]'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
              <input
                type="text"
                value={newLogAction}
                onChange={(e) => setNewLogAction(e.target.value)}
                placeholder="العنوان"
                className="w-full text-xs p-2 apple-well rounded-xl outline-none"
                required
              />
              <input
                type="text"
                value={newLogDetails}
                onChange={(e) => setNewLogDetails(e.target.value)}
                placeholder="التفاصيل (اختياري)"
                className="w-full text-xs p-2 apple-well rounded-xl outline-none"
              />
              <input
                type="number"
                min="1"
                max="604"
                value={newLogPage}
                onChange={(e) => setNewLogPage(e.target.value)}
                placeholder="الصفحة (1-604)"
                className="w-full text-xs p-2 apple-well rounded-xl outline-none"
              />
              <div className="flex gap-2 pt-1">
                <button
                  type="submit"
                  className="flex-1 bg-[#1D1D1F] dark:bg-[#F5F5F7] text-white dark:text-[#1D1D1F] text-xs font-medium py-2 rounded-xl cursor-pointer"
                >
                  حفظ
                </button>
                <button
                  type="button"
                  onClick={() => setShowAddLogModal(false)}
                  className="flex-1 apple-well text-[#6E6E73] dark:text-[#8E8E93] text-xs font-medium py-2 rounded-xl cursor-pointer"
                >
                  إلغاء
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal 2: Add Member via Barcode */}
      {showAddMemberModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="apple-surface w-full max-w-md p-5 space-y-3.5 text-right shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#E5E5EA] dark:border-[#2C2C2E] pb-2.5">
              <div className="flex items-center gap-2">
                <QrCode className="w-4 h-4 text-[#6E6E73] dark:text-[#8E8E93]" />
                <h3 className="text-xs font-semibold">إضافة عضو</h3>
              </div>
              <button type="button" onClick={resetAddMemberModal} className="text-[#6E6E73] p-1 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-1 p-1 apple-well rounded-xl">
              <button
                type="button"
                onClick={() => {
                  setAddMemberMethod('screenshot');
                  setScanErrorMsg(null);
                }}
                className={`py-1.5 rounded-lg text-[11px] font-medium flex items-center justify-center gap-1 cursor-pointer ${
                  addMemberMethod === 'screenshot'
                    ? 'bg-white dark:bg-[#2C2C2E] text-[#1D1D1F] dark:text-[#F5F5F7] shadow-2xs'
                    : 'text-[#6E6E73] dark:text-[#8E8E93]'
                }`}
              >
                <ImagePlus className="w-3.5 h-3.5" />
                <span>صورة</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setAddMemberMethod('camera');
                  setScanErrorMsg(null);
                }}
                className={`py-1.5 rounded-lg text-[11px] font-medium flex items-center justify-center gap-1 cursor-pointer ${
                  addMemberMethod === 'camera'
                    ? 'bg-white dark:bg-[#2C2C2E] text-[#1D1D1F] dark:text-[#F5F5F7] shadow-2xs'
                    : 'text-[#6E6E73] dark:text-[#8E8E93]'
                }`}
              >
                <Camera className="w-3.5 h-3.5" />
                <span>كاميرا</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setAddMemberMethod('manual');
                  setScanErrorMsg(null);
                }}
                className={`py-1.5 rounded-lg text-[11px] font-medium flex items-center justify-center gap-1 cursor-pointer ${
                  addMemberMethod === 'manual'
                    ? 'bg-white dark:bg-[#2C2C2E] text-[#1D1D1F] dark:text-[#F5F5F7] shadow-2xs'
                    : 'text-[#6E6E73] dark:text-[#8E8E93]'
                }`}
              >
                <Keyboard className="w-3.5 h-3.5" />
                <span>يدوي</span>
              </button>
            </div>

            {scanErrorMsg && (
              <div className="p-2.5 rounded-xl apple-well border border-[#E5E5EA] dark:border-[#38383A] text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{scanErrorMsg}</span>
              </div>
            )}

            {scanStatusMsg && (
              <div className="p-2.5 rounded-xl apple-well text-xs font-medium flex items-center gap-2">
                <Check className="w-4 h-4 shrink-0" />
                <span>{scanStatusMsg}</span>
              </div>
            )}

            {addMemberMethod === 'screenshot' && (
              <div>
                <input
                  ref={screenshotInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleScreenshotUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => screenshotInputRef.current?.click()}
                  disabled={isScanningFile}
                  className="w-full py-6 px-4 rounded-2xl border border-dashed border-[#8E8E93] apple-well hover:opacity-80 transition-opacity cursor-pointer flex flex-col items-center justify-center gap-2"
                >
                  <ImagePlus className="w-6 h-6 text-[#6E6E73] dark:text-[#8E8E93]" />
                  <span className="text-xs font-medium">
                    {isScanningFile ? 'جاري القراءة...' : 'اختيار صورة الباركود'}
                  </span>
                </button>
              </div>
            )}

            {addMemberMethod === 'camera' && (
              <div className="relative w-full aspect-square max-h-60 rounded-2xl overflow-hidden bg-black flex items-center justify-center">
                <video ref={videoRef} playsInline muted className="w-full h-full object-cover" />
                {!cameraActive && !scanErrorMsg && (
                  <span className="absolute text-xs text-white/80">جاري تشغيل الكاميرا...</span>
                )}
              </div>
            )}

            {addMemberMethod !== 'manual' && scannedFriend && (
              <div className="p-3 rounded-xl apple-well space-y-2">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs font-semibold">{scannedFriend.name}</div>
                    <div dir="ltr" className="text-[11px] font-mono text-[#6E6E73] dark:text-[#8E8E93]">
                      {scannedFriend.code}
                    </div>
                  </div>
                </div>
                <input
                  type="text"
                  value={newMemberRole}
                  onChange={(e) => setNewMemberRole(e.target.value)}
                  placeholder="الصلة (اختياري)"
                  className="w-full text-xs p-2 bg-white dark:bg-[#1C1C1E] rounded-xl outline-none"
                />
                <button
                  type="button"
                  onClick={() => commitNewMember(scannedFriend.name, scannedFriend.code, newMemberRole)}
                  className="w-full bg-[#1D1D1F] dark:bg-[#F5F5F7] text-white dark:text-[#1D1D1F] text-xs font-medium py-2 rounded-xl cursor-pointer"
                >
                  تأكيد الإضافة
                </button>
              </div>
            )}

            {addMemberMethod === 'manual' && (
              <form onSubmit={handleCreateMember} className="space-y-2.5">
                <input
                  type="text"
                  dir="ltr"
                  required
                  value={newMemberCode}
                  onChange={(e) => setNewMemberCode(e.target.value.toUpperCase())}
                  placeholder="RAQIM#7K4@M9!2"
                  className="w-full text-xs font-mono p-2.5 apple-well rounded-xl outline-none text-center"
                />
                <input
                  type="text"
                  value={newMemberName}
                  onChange={(e) => setNewMemberName(e.target.value)}
                  placeholder="الاسم"
                  className="w-full text-xs p-2.5 apple-well rounded-xl outline-none"
                  required
                />
                <input
                  type="text"
                  value={newMemberRole}
                  onChange={(e) => setNewMemberRole(e.target.value)}
                  placeholder="الصلة (اختياري)"
                  className="w-full text-xs p-2.5 apple-well rounded-xl outline-none"
                />
                <div className="flex gap-2 pt-1">
                  <button
                    type="submit"
                    className="flex-1 bg-[#1D1D1F] dark:bg-[#F5F5F7] text-white dark:text-[#1D1D1F] text-xs font-medium py-2 rounded-xl cursor-pointer"
                  >
                    إضافة
                  </button>
                  <button
                    type="button"
                    onClick={resetAddMemberModal}
                    className="flex-1 apple-well text-[#6E6E73] dark:text-[#8E8E93] text-xs font-medium py-2 rounded-xl cursor-pointer"
                  >
                    إلغاء
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* My Barcode Modal */}
      {showMyBarcodeModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="apple-surface w-full max-w-sm p-4 space-y-3 text-right shadow-2xl">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold">بطاقتي</span>
              <button
                type="button"
                onClick={() => setShowMyBarcodeModal(false)}
                className="p-1 text-[#6E6E73] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <UserBarcodeCard
              code={state.userCode || ''}
              name={state.userName || 'قارئ القرآن'}
              isDark={state.theme === 'dark'}
            />
          </div>
        </div>
      )}

      {/* Create Group Modal */}
      {showCreateGroupModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="apple-surface w-full max-w-sm p-4 space-y-3 text-right">
            <div className="flex items-center justify-between border-b border-[#E5E5EA] dark:border-[#2C2C2E] pb-2">
              <h3 className="text-xs font-semibold">مجموعة جديدة</h3>
              <button onClick={() => setShowCreateGroupModal(false)} className="text-[#6E6E73] cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateGroup} className="space-y-2.5">
              <input
                type="text"
                value={newGroupName}
                onChange={(e) => setNewGroupName(e.target.value)}
                placeholder="اسم المجموعة"
                className="w-full text-xs p-2 apple-well rounded-xl outline-none"
                required
              />
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setNewGroupType('private')}
                  className={`p-2 rounded-xl border text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer ${
                    newGroupType === 'private'
                      ? 'border-[#1D1D1F] dark:border-[#F5F5F7] apple-well'
                      : 'border-[#E5E5EA] dark:border-[#2C2C2E] text-[#6E6E73]'
                  }`}
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>خاص</span>
                </button>
                <button
                  type="button"
                  onClick={() => setNewGroupType('public')}
                  className={`p-2 rounded-xl border text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer ${
                    newGroupType === 'public'
                      ? 'border-[#1D1D1F] dark:border-[#F5F5F7] apple-well'
                      : 'border-[#E5E5EA] dark:border-[#2C2C2E] text-[#6E6E73]'
                  }`}
                >
                  <Globe className="w-3.5 h-3.5" />
                  <span>عام</span>
                </button>
              </div>
              <textarea
                rows={2}
                value={newGroupDesc}
                onChange={(e) => setNewGroupDesc(e.target.value)}
                placeholder="وصف مختصر (اختياري)"
                className="w-full text-xs p-2 apple-well rounded-xl outline-none resize-none"
              />
              <div className="flex gap-2 pt-1">
                <button
                  type="submit"
                  className="flex-1 bg-[#1D1D1F] dark:bg-[#F5F5F7] text-white dark:text-[#1D1D1F] text-xs font-medium py-2 rounded-xl cursor-pointer"
                >
                  إنشاء
                </button>
                <button
                  type="button"
                  onClick={() => setShowCreateGroupModal(false)}
                  className="flex-1 apple-well text-[#6E6E73] text-xs font-medium py-2 rounded-xl cursor-pointer"
                >
                  إلغاء
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Wird to Group Modal */}
      {showAddGroupWirdModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="apple-surface w-full max-w-sm p-4 space-y-3 text-right">
            <div className="flex items-center justify-between border-b border-[#E5E5EA] dark:border-[#2C2C2E] pb-2">
              <h3 className="text-xs font-semibold">إضافة ورد</h3>
              <button onClick={() => setShowAddGroupWirdModal(null)} className="text-[#6E6E73] cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={(e) => handleAddWirdToGroup(showAddGroupWirdModal, e)} className="space-y-2.5">
              <input
                type="text"
                value={newGroupWirdTitle}
                onChange={(e) => setNewGroupWirdTitle(e.target.value)}
                placeholder="اسم الورد"
                className="w-full text-xs p-2 apple-well rounded-xl outline-none"
                required
              />
              <input
                type="text"
                value={newGroupWirdText}
                onChange={(e) => setNewGroupWirdText(e.target.value)}
                placeholder="النص"
                className="w-full text-xs p-2 apple-well rounded-xl outline-none"
              />
              <input
                type="number"
                min="1"
                value={newGroupWirdTarget}
                onChange={(e) => setNewGroupWirdTarget(Math.max(1, parseInt(e.target.value) || 1))}
                className="w-full text-xs p-2 apple-well rounded-xl outline-none font-mono"
              />
              <div className="flex gap-2 pt-1">
                <button
                  type="submit"
                  className="flex-1 bg-[#1D1D1F] dark:bg-[#F5F5F7] text-white dark:text-[#1D1D1F] text-xs font-medium py-2 rounded-xl cursor-pointer"
                >
                  إضافة
                </button>
                <button
                  type="button"
                  onClick={() => setShowAddGroupWirdModal(null)}
                  className="flex-1 apple-well text-[#6E6E73] text-xs font-medium py-2 rounded-xl cursor-pointer"
                >
                  إلغاء
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Favorite Verse Modal */}
      {showAddVerseModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="apple-surface w-full max-w-sm p-4 space-y-3 text-right">
            <div className="flex items-center justify-between border-b border-[#E5E5EA] dark:border-[#2C2C2E] pb-2">
              <h3 className="text-xs font-semibold">حفظ آية</h3>
              <button onClick={() => setShowAddVerseModal(false)} className="text-[#6E6E73] cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateVerse} className="space-y-2.5">
              <input
                type="text"
                value={newVerseSurah}
                onChange={(e) => setNewVerseSurah(e.target.value)}
                placeholder="السورة"
                className="w-full text-xs p-2 apple-well rounded-xl outline-none"
                required
              />
              <textarea
                rows={2}
                value={newVerseText}
                onChange={(e) => setNewVerseText(e.target.value)}
                placeholder="نص الآية"
                className="w-full text-xs p-2 apple-well rounded-xl outline-none resize-none"
                required
              />
              <input
                type="number"
                min="1"
                max="604"
                value={newVersePage}
                onChange={(e) => setNewVersePage(Math.min(604, Math.max(1, parseInt(e.target.value) || 1)))}
                className="w-full text-xs p-2 apple-well rounded-xl outline-none font-mono"
              />
              <input
                type="text"
                value={newVerseNote}
                onChange={(e) => setNewVerseNote(e.target.value)}
                placeholder="ملاحظة (اختياري)"
                className="w-full text-xs p-2 apple-well rounded-xl outline-none"
              />
              <div className="flex gap-2 pt-1">
                <button
                  type="submit"
                  className="flex-1 bg-[#1D1D1F] dark:bg-[#F5F5F7] text-white dark:text-[#1D1D1F] text-xs font-medium py-2 rounded-xl cursor-pointer"
                >
                  حفظ
                </button>
                <button
                  type="button"
                  onClick={() => setShowAddVerseModal(false)}
                  className="flex-1 apple-well text-[#6E6E73] text-xs font-medium py-2 rounded-xl cursor-pointer"
                >
                  إلغاء
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Custom Dua Modal */}
      {showAddDuaModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="apple-surface w-full max-w-sm p-4 space-y-3 text-right">
            <div className="flex items-center justify-between border-b border-[#E5E5EA] dark:border-[#2C2C2E] pb-2">
              <h3 className="text-xs font-semibold">إضافة دعاء</h3>
              <button onClick={() => setShowAddDuaModal(false)} className="text-[#6E6E73] cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateDua} className="space-y-2.5">
              <input
                type="text"
                value={newDuaTitle}
                onChange={(e) => setNewDuaTitle(e.target.value)}
                placeholder="العنوان"
                className="w-full text-xs p-2 apple-well rounded-xl outline-none"
                required
              />
              <textarea
                rows={3}
                value={newDuaText}
                onChange={(e) => setNewDuaText(e.target.value)}
                placeholder="النص"
                className="w-full text-xs p-2 apple-well rounded-xl outline-none resize-none"
                required
              />
              <div className="flex gap-2 pt-1">
                <button
                  type="submit"
                  className="flex-1 bg-[#1D1D1F] dark:bg-[#F5F5F7] text-white dark:text-[#1D1D1F] text-xs font-medium py-2 rounded-xl cursor-pointer"
                >
                  حفظ
                </button>
                <button
                  type="button"
                  onClick={() => setShowAddDuaModal(false)}
                  className="flex-1 apple-well text-[#6E6E73] text-xs font-medium py-2 rounded-xl cursor-pointer"
                >
                  إلغاء
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

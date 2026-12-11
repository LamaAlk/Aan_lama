import React, { useState, useMemo } from 'react';
import {
  X,
  Archive,
  Search,
  Plus,
  Trash2,
  Edit2,
  BookOpen,
  Award,
  Scroll,
  AlertCircle,
} from 'lucide-react';
import { AppState, SessionRecord } from '../types';

interface ArchiveTableModalProps {
  isOpen: boolean;
  onClose: () => void;
  state: AppState;
  onUpdateState: (updater: (prev: AppState) => AppState) => void;
  onJumpToPage?: (page: number) => void;
}

export const ArchiveTableModal: React.FC<ArchiveTableModalProps> = ({
  isOpen,
  onClose,
  state,
  onUpdateState,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'quran' | 'misbaha' | 'wird'>('all');
  const [editingSession, setEditingSession] = useState<SessionRecord | null>(null);
  const [isAddingNew, setIsAddingNew] = useState<boolean>(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [newTitle, setNewTitle] = useState('تلاوة قرآن');
  const [newType, setNewType] = useState<'quran' | 'misbaha' | 'wird'>('quran');
  const [newPage, setNewPage] = useState<number>(1);
  const [newCount, setNewCount] = useState<number>(100);
  const [newDurMinutes, setNewDurMinutes] = useState<number>(15);
  const [newDate] = useState<string>(() => new Date().toISOString().split('T')[0]);

  const sessions = state.sessions || [];

  const filteredSessions = useMemo(() => {
    return sessions
      .filter((s) => {
        if (typeFilter !== 'all' && s.type !== typeFilter) return false;
        if (searchTerm.trim()) {
          const q = searchTerm.toLowerCase();
          return (
            s.title.toLowerCase().includes(q) ||
            (s.details?.toLowerCase().includes(q) ?? false) ||
            s.date.includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => b.startTime - a.startTime);
  }, [sessions, typeFilter, searchTerm]);

  if (!isOpen) return null;

  const handleDeleteSession = (id: string) => {
    if (confirmDeleteId !== id) {
      setConfirmDeleteId(id);
      return;
    }
    onUpdateState((prev) => ({
      ...prev,
      sessions: prev.sessions.filter((s) => s.id !== id),
    }));
    setConfirmDeleteId(null);
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSession) return;
    onUpdateState((prev) => ({
      ...prev,
      sessions: prev.sessions.map((s) => (s.id === editingSession.id ? editingSession : s)),
    }));
    setEditingSession(null);
  };

  const handleAddSessionSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const durationSeconds = newDurMinutes * 60;
    const now = Date.now();
    const newRecord: SessionRecord = {
      id: 'manual_' + now,
      type: newType,
      title: newTitle.trim() || (newType === 'quran' ? `قراءة ص ${newPage}` : 'تسبيح'),
      details: newType === 'quran' ? `ص ${newPage}` : `${newCount} مرة`,
      page: newType === 'quran' ? newPage : undefined,
      count: newType === 'misbaha' ? newCount : undefined,
      durationSeconds,
      startTime: now - durationSeconds * 1000,
      endTime: now,
      date: newDate,
    };

    onUpdateState((prev) => ({
      ...prev,
      sessions: [newRecord, ...(prev.sessions || [])],
    }));

    setIsAddingNew(false);
  };

  const formatTime = (ts: number) =>
    new Date(ts).toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit' });

  const formatDuration = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    if (m === 0) return `${s} ث`;
    if (s === 0) return `${m} د`;
    return `${m} د ${s} ث`;
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 text-[#1D1D1F] dark:text-[#F5F5F7]">
      <div className="apple-surface max-w-3xl w-full shadow-2xl flex flex-col max-h-[92vh] overflow-hidden text-right">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#E5E5EA] dark:border-[#2C2C2E]">
          <div className="flex items-center gap-2">
            <Archive className="w-4 h-4 text-[#6E6E73] dark:text-[#8E8E93]" />
            <h3 className="text-sm font-semibold font-alexandria">سجل الجلسات</h3>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-[#6E6E73] dark:text-[#8E8E93] hover:text-[#1D1D1F] dark:hover:text-[#F5F5F7] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center justify-between border-b border-[#E5E5EA] dark:border-[#2C2C2E]">
          <div className="flex items-center gap-2 flex-1">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-[#6E6E73] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="بحث..."
                className="w-full pr-8 pl-3 py-1.5 text-xs apple-well rounded-xl focus:outline-none"
              />
            </div>

            <div className="flex gap-1">
              {[
                { id: 'all', label: 'الكل' },
                { id: 'quran', label: 'قرآن' },
                { id: 'misbaha', label: 'مسبحة' },
                { id: 'wird', label: 'ورد' },
              ].map((f) => (
                <button
                  key={f.id}
                  onClick={() => setTypeFilter(f.id as typeof typeFilter)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                    typeFilter === f.id
                      ? 'bg-[#1D1D1F] dark:bg-[#F5F5F7] text-white dark:text-[#1D1D1F]'
                      : 'apple-well text-[#6E6E73] dark:text-[#8E8E93]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <button
            onClick={() => setIsAddingNew((v) => !v)}
            className="px-3 py-1.5 bg-[#1D1D1F] dark:bg-[#F5F5F7] text-white dark:text-[#1D1D1F] rounded-xl text-xs font-medium flex items-center justify-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>إضافة</span>
          </button>
        </div>

        {isAddingNew && (
          <form onSubmit={handleAddSessionSubmit} className="m-4 p-3.5 apple-well rounded-2xl space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 text-xs">
              <select
                value={newType}
                onChange={(e) => {
                  const t = e.target.value as typeof newType;
                  setNewType(t);
                  if (t === 'quran') setNewTitle('تلاوة قرآن');
                  else if (t === 'misbaha') setNewTitle('تسبيح');
                  else setNewTitle('ورد');
                }}
                className="px-2.5 py-1.5 bg-white dark:bg-[#1C1C1E] rounded-xl outline-none"
              >
                <option value="quran">القرآن</option>
                <option value="misbaha">المسبحة</option>
                <option value="wird">ورد</option>
              </select>

              <input
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                className="px-2.5 py-1.5 bg-white dark:bg-[#1C1C1E] rounded-xl outline-none"
                required
              />

              {newType === 'quran' ? (
                <input
                  type="number"
                  min="1"
                  max="604"
                  value={newPage}
                  onChange={(e) => setNewPage(Number(e.target.value))}
                  placeholder="الصفحة"
                  className="px-2.5 py-1.5 bg-white dark:bg-[#1C1C1E] rounded-xl outline-none font-mono"
                />
              ) : (
                <input
                  type="number"
                  min="1"
                  value={newCount}
                  onChange={(e) => setNewCount(Number(e.target.value))}
                  placeholder="العدد"
                  className="px-2.5 py-1.5 bg-white dark:bg-[#1C1C1E] rounded-xl outline-none font-mono"
                />
              )}

              <input
                type="number"
                min="1"
                value={newDurMinutes}
                onChange={(e) => setNewDurMinutes(Number(e.target.value))}
                placeholder="الدقائق"
                className="px-2.5 py-1.5 bg-white dark:bg-[#1C1C1E] rounded-xl outline-none font-mono"
                required
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsAddingNew(false)}
                className="px-3 py-1 text-xs text-[#6E6E73] cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                className="px-3.5 py-1.5 bg-[#1D1D1F] dark:bg-[#F5F5F7] text-white dark:text-[#1D1D1F] rounded-lg text-xs font-medium cursor-pointer"
              >
                حفظ
              </button>
            </div>
          </form>
        )}

        {editingSession && (
          <form onSubmit={handleSaveEdit} className="m-4 p-3.5 apple-well rounded-2xl space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
              <input
                type="text"
                value={editingSession.title}
                onChange={(e) => setEditingSession({ ...editingSession, title: e.target.value })}
                className="px-2.5 py-1.5 bg-white dark:bg-[#1C1C1E] rounded-xl outline-none"
              />
              <input
                type="number"
                min="1"
                value={editingSession.durationSeconds}
                onChange={(e) =>
                  setEditingSession({ ...editingSession, durationSeconds: Number(e.target.value) })
                }
                className="px-2.5 py-1.5 bg-white dark:bg-[#1C1C1E] rounded-xl outline-none font-mono"
              />
              <input
                type="date"
                value={editingSession.date}
                onChange={(e) => setEditingSession({ ...editingSession, date: e.target.value })}
                className="px-2.5 py-1.5 bg-white dark:bg-[#1C1C1E] rounded-xl outline-none font-mono"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingSession(null)}
                className="px-3 py-1 text-xs text-[#6E6E73] cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                className="px-3.5 py-1.5 bg-[#1D1D1F] dark:bg-[#F5F5F7] text-white dark:text-[#1D1D1F] rounded-lg text-xs font-medium cursor-pointer"
              >
                تحديث
              </button>
            </div>
          </form>
        )}

        <div className="flex-1 overflow-y-auto p-4">
          {filteredSessions.length === 0 ? (
            <div className="py-12 text-center text-[#6E6E73] dark:text-[#8E8E93]">
              <AlertCircle className="w-6 h-6 mx-auto mb-1.5" />
              <p className="text-xs">لا توجد سجلات</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead>
                  <tr className="text-[#6E6E73] dark:text-[#8E8E93] border-b border-[#E5E5EA] dark:border-[#2C2C2E]">
                    <th className="py-2 px-2.5 font-medium">النشاط</th>
                    <th className="py-2 px-2.5 font-medium">التفاصيل</th>
                    <th className="py-2 px-2.5 font-medium">التاريخ</th>
                    <th className="py-2 px-2.5 font-medium">الوقت</th>
                    <th className="py-2 px-2.5 font-medium">المدة</th>
                    <th className="py-2 px-2.5 text-center font-medium">إجراء</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E5EA] dark:divide-[#2C2C2E]">
                  {filteredSessions.map((sess) => (
                    <tr key={sess.id} className="hover:bg-[#F2F2F7] dark:hover:bg-[#2C2C2E]/40">
                      <td className="py-2.5 px-2.5">
                        <div className="flex items-center gap-2">
                          <div className="w-6 h-6 rounded-md apple-well flex items-center justify-center shrink-0">
                            {sess.type === 'quran' ? (
                              <BookOpen className="w-3 h-3" />
                            ) : sess.type === 'misbaha' ? (
                              <Award className="w-3 h-3" />
                            ) : (
                              <Scroll className="w-3 h-3" />
                            )}
                          </div>
                          <span className="font-medium">{sess.title}</span>
                        </div>
                      </td>
                      <td className="py-2.5 px-2.5 text-[#6E6E73] dark:text-[#8E8E93] tabular-nums">
                        {sess.page ? `ص ${sess.page}` : sess.count ? `${sess.count} مرة` : sess.details || '—'}
                      </td>
                      <td className="py-2.5 px-2.5 font-mono text-[#6E6E73] dark:text-[#8E8E93] tabular-nums">
                        {sess.date}
                      </td>
                      <td className="py-2.5 px-2.5 font-mono text-[11px] text-[#6E6E73] dark:text-[#8E8E93] tabular-nums">
                        {formatTime(sess.startTime)}–{formatTime(sess.endTime)}
                      </td>
                      <td className="py-2.5 px-2.5 font-mono font-medium tabular-nums">
                        {formatDuration(sess.durationSeconds)}
                      </td>
                      <td className="py-2.5 px-2.5">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            onClick={() => setEditingSession(sess)}
                            className="p-1.5 rounded-lg text-[#6E6E73] hover:text-[#1D1D1F] dark:hover:text-[#F5F5F7] cursor-pointer"
                            title="تعديل"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleDeleteSession(sess.id)}
                            className={`px-1.5 py-1 rounded-lg text-[10px] cursor-pointer ${
                              confirmDeleteId === sess.id
                                ? 'bg-[#1D1D1F] dark:bg-[#F5F5F7] text-white dark:text-[#1D1D1F] font-semibold'
                                : 'text-[#6E6E73] hover:text-[#1D1D1F] dark:hover:text-[#F5F5F7]'
                            }`}
                            title="حذف"
                          >
                            {confirmDeleteId === sess.id ? 'تأكيد' : <Trash2 className="w-3.5 h-3.5" />}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="px-5 py-3 border-t border-[#E5E5EA] dark:border-[#2C2C2E] flex items-center justify-between text-xs text-[#6E6E73] dark:text-[#8E8E93] tabular-nums">
          <span>الإجمالي: {sessions.length}</span>
          <button
            onClick={onClose}
            className="px-3.5 py-1.5 apple-well text-[#1D1D1F] dark:text-[#F5F5F7] font-medium rounded-xl cursor-pointer"
          >
            إغلاق
          </button>
        </div>
      </div>
    </div>
  );
};

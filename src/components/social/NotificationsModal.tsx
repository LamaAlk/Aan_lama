/** Notifications: sticker gifts (with who sent them), new friends, follows, new posts. */
import React, { useEffect, useState } from 'react';
import { Bell, Check, Eye, Gift, KeyRound, Trash2, UserPlus, X } from 'lucide-react';
import { answerPasswordReset, deleteInboxItem, InboxItem, markInboxRead, setGiftAccepted } from '../../cloud/cloud';
import { STICKERS_REPLACED_EVENT, useCloudSession } from '../../cloud/CloudSession';
import { CalendarSticker, loadCalendarStickers, saveCalendarStickers } from '../../utils/stickerStorage';
import { Btn, Card, FlagGlyph, Modal, NameWithCode, Notice, formatAgo } from './ui';

interface Props {
  isOpen: boolean;
  onClose: () => void;
}

async function placeGiftOnCalendar(item: InboxItem): Promise<void> {
  if (!item.imageDataUrl) return;
  const list = await loadCalendarStickers();
  const sticker: CalendarSticker = {
    id: `gift_${item.id}`,
    imageDataUrl: item.imageDataUrl,
    cutoutDataUrl: item.imageDataUrl,
    originalDataUrl: item.imageDataUrl,
    hasFrame: false,
    frameShape: 'contour',
    frameWidth: 0,
    frameColor: '#FFFFFF',
    xPct: 30 + Math.round(Math.random() * 40),
    yPx: 120 + Math.round(Math.random() * 120),
    widthPx: 96,
    rotationDeg: Math.round(Math.random() * 16) - 8,
    scope: 'all',
    locked: false,
    createdAt: Date.now(),
    dateStr: 'all',
    authorName: item.fromName,
    giftFromCode: item.fromCode,
  };
  if (list.some((s) => s.id === sticker.id)) return;
  await saveCalendarStickers([...list, sticker]);
  window.dispatchEvent(new Event(STICKERS_REPLACED_EVENT));
}

export const NotificationsModal: React.FC<Props> = ({ isOpen, onClose }) => {
  const session = useCloudSession();
  const [msg, setMsg] = useState<string | null>(null);
  const uid = session.user?.uid;

  // Opening the list marks everything except pending gifts as read.
  useEffect(() => {
    if (!isOpen || !uid) return;
    const ids = session.inbox
      .filter((i) => !i.read && i.type !== 'sticker_gift' && i.type !== 'reset_request')
      .map((i) => i.id);
    if (ids.length) void markInboxRead(uid, ids).then(session.refreshInbox).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, uid]);

  if (!isOpen) return null;

  const act = async (fn: () => Promise<void>, done?: string) => {
    setMsg(null);
    try {
      await fn();
      await session.refreshInbox();
      if (done) setMsg(done);
    } catch {
      setMsg('تعذر تنفيذ الإجراء، حاول مرة أخرى.');
    }
  };

  const visit = (fromUid: string) => {
    session.visitProfile(fromUid);
    onClose();
  };

  return (
    <Modal title="التنبيهات" subtitle="الهدايا والإضافات والمتابعات" onClose={onClose} icon={<Bell className="w-4 h-4" />}>
      {!uid ? (
        <Notice>سجّل الدخول لترى تنبيهاتك.</Notice>
      ) : session.inbox.length === 0 ? (
        <div className="text-xs text-center py-8 text-[#8A8378]">لا توجد تنبيهات بعد</div>
      ) : (
        <div className="space-y-2">
          {session.inbox.map((item) => (
            <Card key={item.id} className={item.read ? '' : 'border-[#C5A572]'}>
              <div className="flex items-start gap-2.5">
                {item.type === 'sticker_gift' && item.imageDataUrl ? (
                  <img
                    src={item.imageDataUrl}
                    alt="ملصق مُهدى"
                    className="w-14 h-14 object-contain rounded-lg bg-[#F6F4EF] dark:bg-[#191816] shrink-0"
                  />
                ) : (
                  <span className="w-9 h-9 rounded-xl bg-[#EFECE5] dark:bg-[#24211D] flex items-center justify-center shrink-0 text-[#964112] dark:text-[#C5A572]">
                    {item.type === 'friend_added' ? (
                      <UserPlus className="w-4 h-4" />
                    ) : item.type === 'reset_request' ? (
                      <KeyRound className="w-4 h-4" />
                    ) : item.type === 'plan_post' ? (
                      <FlagGlyph className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </span>
                )}
                <div className="flex-1 min-w-0 space-y-0.5">
                  <NameWithCode name={item.fromName} code={item.fromCode} onClick={() => visit(item.fromUid)} />
                  <div className="text-xs leading-relaxed">
                    {item.type === 'sticker_gift' && 'أهداك ملصقًا'}
                    {item.type === 'friend_added' && 'أضافك إلى أصدقائه'}
                    {item.type === 'plan_follow' && <>بدأ يتابع خطتك «{item.planName}»</>}
                    {item.type === 'plan_post' && (
                      <>
                        نشر في «{item.planName}»: {item.postTitle}
                      </>
                    )}
                    {item.type === 'reset_request' && 'يطلب إعادة تعيين رقمه السري، وأنت مرجع الاسترجاع له.'}
                  </div>
                  {item.note && <div className="text-[11px] text-[#5E584F] dark:text-[#A59D90]">«{item.note}»</div>}
                  <div className="text-[10px] text-[#8A8378]">{formatAgo(item.createdAt)}</div>
                </div>
                <button
                  type="button"
                  aria-label="حذف التنبيه"
                  onClick={() => void act(() => deleteInboxItem(uid, item.id))}
                  className="p-1 rounded-md text-[#8A8378] hover:text-[#8E2F3C] cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>

              {item.type === 'reset_request' && item.resetId && (
                item.accepted == null ? (
                  <>
                    <div className="text-[11px] text-[#7A3A12] dark:text-[#E2B985] bg-[#FBF1E6] dark:bg-[#33261A] rounded-lg p-2">
                      وافق فقط إذا تأكدت منه شخصيًا (اتصل به أو اسأله) أنه هو من طلب.
                    </div>
                    <div className="flex gap-2">
                      <Btn
                        className="flex-1"
                        onClick={() =>
                          void act(() => answerPasswordReset(item.resetId!, true), 'وافقت — يقدر الآن يختار رقمًا سريًا جديدًا')
                        }
                      >
                        <Check className="w-3.5 h-3.5" /> أوافق
                      </Btn>
                      <Btn tone="soft" onClick={() => void act(() => answerPasswordReset(item.resetId!, false), 'رفضت الطلب')}>
                        <X className="w-3.5 h-3.5" /> أرفض
                      </Btn>
                    </div>
                  </>
                ) : (
                  <div className="text-[11px] text-[#5E584F] dark:text-[#A59D90]">{item.accepted ? 'وافقت' : 'رفضت'}</div>
                )
              )}

              {item.type === 'sticker_gift' && (
                item.accepted == null ? (
                  <div className="flex gap-2">
                    <Btn
                      className="flex-1"
                      onClick={() =>
                        void act(async () => {
                          await placeGiftOnCalendar(item);
                          await setGiftAccepted(uid, item.id, true);
                        }, 'وُضع الملصق على مسطورك')
                      }
                    >
                      <Gift className="w-3.5 h-3.5" /> ضعه على مسطوري
                    </Btn>
                    <Btn tone="soft" onClick={() => void act(() => setGiftAccepted(uid, item.id, false))}>
                      <X className="w-3.5 h-3.5" /> لا شكرًا
                    </Btn>
                  </div>
                ) : (
                  <div className="text-[11px] text-[#5E584F] dark:text-[#A59D90] flex items-center gap-1">
                    {item.accepted ? (
                      <>
                        <Check className="w-3 h-3" /> على مسطورك
                      </>
                    ) : (
                      'لم يُقبل'
                    )}
                  </div>
                )
              )}
            </Card>
          ))}
        </div>
      )}
      {msg && <Notice ok>{msg}</Notice>}
    </Modal>
  );
};

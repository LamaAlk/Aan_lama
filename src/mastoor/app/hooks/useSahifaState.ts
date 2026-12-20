import { useCallback, useEffect, useState } from 'react';
import type {
  BookPageEntry,
  DailyTimeBlock,
  DayQuickNote,
  PaperFolioSection,
  PaperFolioSheet,
  PlacedSticker,
  SahifaBook,
  SahifaPreferences,
  SahifaState,
  StudioEphemeraItem,
  WallBoardCard,
  WallBoardStroke,
  WallBoardThread,
  WaraqFlowGroup,
  WaraqFlowProject,
  WaraqFlowTask,
  WaraqLinkedItemRef,
} from '../types/sahifa';
import {
  MAX_DESK_BOOKS,
  addDaysIso,
  buildDefaultDailyBlocks,
  createDefaultPaperFolioState,
  createDefaultWaraqFlowState,
  createInitialSahifaState,
  getTodayIso,
} from '../data/sahifaData';

const STORAGE_KEY = 'raqim_sahifa_state_v2';

function loadState(): SahifaState {
  const fallback = createInitialSahifaState();
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<SahifaState>;
    const loadedBooks =
      Array.isArray(parsed.books) && parsed.books.length > 0 ? parsed.books : fallback.books;
    const existingIds = new Set(loadedBooks.map((b) => b.id));
    const missingStarterBooks = fallback.books.filter(
      (b) =>
        (b.id === 'book_cowhide' ||
          b.id === 'book_zebra' ||
          b.id === 'book_dalmatian' ||
          b.id === 'book_espresso_charms' ||
          b.id === 'book_burgundy_pearls' ||
          b.id === 'book_traveler_pen' ||
          b.id === 'book_laced_flap_pen' ||
          b.id === 'book_deckle_grimoire' ||
          b.id === 'book_buffalo_crisscross') &&
        !existingIds.has(b.id)
    );
    const mergedBooks =
      missingStarterBooks.length > 0 ? [...loadedBooks, ...missingStarterBooks] : loadedBooks;
    const validIds = new Set(mergedBooks.map((b) => b.id));

    let deskBookIds: string[];
    if (Array.isArray(parsed.deskBookIds)) {
      deskBookIds = Array.from(
        new Set(parsed.deskBookIds.filter((id) => typeof id === 'string' && validIds.has(id)))
      ).slice(0, MAX_DESK_BOOKS);
    } else {
      deskBookIds = fallback.deskBookIds
        .filter((id) => validIds.has(id))
        .slice(0, MAX_DESK_BOOKS);
      if (deskBookIds.length === 0) {
        deskBookIds = mergedBooks.slice(0, MAX_DESK_BOOKS).map((b) => b.id);
      }
    }

    const CHARMS_BOOKS_MIGRATION_KEY = 'raqim_charms_books_v1';
    if (!localStorage.getItem(CHARMS_BOOKS_MIGRATION_KEY)) {
      localStorage.setItem(CHARMS_BOOKS_MIGRATION_KEY, '1');
    }

    const RUSTIC_BOOKS_MIGRATION_KEY = 'raqim_rustic_books_v1';
    if (!localStorage.getItem(RUSTIC_BOOKS_MIGRATION_KEY)) {
      localStorage.setItem(RUSTIC_BOOKS_MIGRATION_KEY, '1');
      deskBookIds = [
        'book_traveler_pen',
        'book_laced_flap_pen',
        'book_deckle_grimoire',
      ]
        .filter((id) => validIds.has(id))
        .slice(0, MAX_DESK_BOOKS);
    }

    const mergedPrefs: SahifaPreferences = {
      ...fallback.preferences,
      ...(parsed.preferences || {}),
    };
    const rawQuality = String(mergedPrefs.renderQuality || '');
    if (rawQuality === 'fast' || rawQuality === 'edit') {
      mergedPrefs.renderQuality = 'edit';
    } else {
      mergedPrefs.renderQuality = 'high';
    }

    const NOIR_MIGRATION_KEY = 'raqim_noir_style_v1';
    if (!localStorage.getItem(NOIR_MIGRATION_KEY)) {
      localStorage.setItem(NOIR_MIGRATION_KEY, '1');
      mergedPrefs.lightingPreset = 'noir';
      mergedPrefs.theme = 'dark';
      mergedPrefs.lampOn = true;
    }

    // تنظيف اللوحة مرة واحدة: حذف أوراق النصوص التجريبية وخيوطها، وتفريغ السبورات الثلاث (٢، ٣، ٤)
    const BOARD_CLEAN_MIGRATION_KEY = 'mastoor_board_clean_v1';
    if (!localStorage.getItem(BOARD_CLEAN_MIGRATION_KEY)) {
      localStorage.setItem(BOARD_CLEAN_MIGRATION_KEY, '1');
      const starterIds = new Set(['card_niyyah', 'card_focus', 'card_quote', 'card_reminder']);
      const cleanedPages = new Set([2, 3, 4]);
      if (Array.isArray(parsed.wallCards)) {
        parsed.wallCards = parsed.wallCards.filter(
          (c: WallBoardCard) => !starterIds.has(c.id) && !cleanedPages.has(c.boardPage ?? 1)
        );
        const kept = new Set(parsed.wallCards.map((c: WallBoardCard) => c.id));
        if (Array.isArray(parsed.wallThreads)) {
          parsed.wallThreads = parsed.wallThreads.filter(
            (t: WallBoardThread) => kept.has(t.fromCardId) && kept.has(t.toCardId)
          );
        }
      }
      if (Array.isArray(parsed.wallStrokes)) {
        parsed.wallStrokes = parsed.wallStrokes.filter(
          (st: WallBoardStroke) => !cleanedPages.has(st.boardPage ?? 1)
        );
      }
    }

    return {
      ...fallback,
      ...parsed,
      books: mergedBooks,
      deskBookIds,
      stickers: Array.isArray(parsed.stickers) ? parsed.stickers : fallback.stickers,
      customStickerLibrary: Array.isArray(parsed.customStickerLibrary) ? parsed.customStickerLibrary : [],
      ephemeraItems:
        Array.isArray(parsed.ephemeraItems) &&
        (parsed.ephemeraItems.length > 0 ||
          (Array.isArray(parsed.ephemeraBin) && parsed.ephemeraBin.length > 0))
          ? parsed.ephemeraItems
          : fallback.ephemeraItems,
      ephemeraBin: Array.isArray(parsed.ephemeraBin) ? parsed.ephemeraBin : [],
      dayNotes: parsed.dayNotes && typeof parsed.dayNotes === 'object' ? parsed.dayNotes : fallback.dayNotes,
      dailyBlocks: parsed.dailyBlocks && typeof parsed.dailyBlocks === 'object' ? parsed.dailyBlocks : {},
      wallCards: Array.isArray(parsed.wallCards) ? parsed.wallCards : fallback.wallCards,
      wallThreads: Array.isArray(parsed.wallThreads) ? parsed.wallThreads : fallback.wallThreads,
      wallStrokes: Array.isArray(parsed.wallStrokes) ? parsed.wallStrokes : [],
      paperFolio:
        parsed.paperFolio &&
        Array.isArray(parsed.paperFolio.sections) &&
        parsed.paperFolio.sections.length > 0 &&
        Array.isArray(parsed.paperFolio.sheets)
          ? parsed.paperFolio
          : fallback.paperFolio || createDefaultPaperFolioState(),
      waraqFlow:
        parsed.waraqFlow &&
        Array.isArray(parsed.waraqFlow.projects) &&
        parsed.waraqFlow.projects.length > 0
          ? parsed.waraqFlow
          : fallback.waraqFlow || createDefaultWaraqFlowState(),
      preferences: mergedPrefs,
    };
  } catch {
    return fallback;
  }
}

export function useSahifaState() {
  const [state, setState] = useState<SahifaState>(loadState);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((prev) => (prev === message ? null : prev));
    }, 2600);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors
    }
  }, [state]);

  useEffect(() => {
    const isDark = state.preferences.theme === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', isDark ? '#131210' : '#F3EFE8');
    }
  }, [state.preferences.theme]);

  const updatePreferences = useCallback((patch: Partial<SahifaPreferences>) => {
    setState((prev) => ({
      ...prev,
      preferences: { ...prev.preferences, ...patch },
    }));
  }, []);

  // Book CRUD & desk slot management (strictly max 3 leather books on desk for smooth FPS)
  const createBook = useCallback(
    (bookInput: Omit<SahifaBook, 'id' | 'pages'>): SahifaBook => {
      const created: SahifaBook = {
        ...bookInput,
        id: `book_${Date.now()}`,
        pages: {},
      };
      let placedOnDesk = false;
      setState((prev) => {
        const canPlace = prev.deskBookIds.length < MAX_DESK_BOOKS;
        placedOnDesk = canPlace;
        return {
          ...prev,
          books: [created, ...prev.books],
          deskBookIds: canPlace ? [...prev.deskBookIds, created.id] : prev.deskBookIds,
        };
      });
      showToast(
        placedOnDesk
          ? `أُنشئ «${created.name}» ووُضع على الطاولة`
          : `أُنشئ «${created.name}» وحُفظ في نافذة «إضافة» (الطاولة ممتلئة ٣/٣)`
      );
      return created;
    },
    [showToast]
  );

  const placeBookOnDesk = useCallback(
    (bookId: string): boolean => {
      if (state.deskBookIds.includes(bookId)) return true;
      if (state.deskBookIds.length >= MAX_DESK_BOOKS) {
        showToast('الحد الأقصى ٣ كتب على الطاولة — اسحب كتاباً إلى «إضافة» لإرجاعه أولاً');
        return false;
      }
      const book = state.books.find((b) => b.id === bookId);
      setState((prev) => {
        if (prev.deskBookIds.includes(bookId) || prev.deskBookIds.length >= MAX_DESK_BOOKS) {
          return prev;
        }
        return {
          ...prev,
          deskBookIds: [...prev.deskBookIds, bookId],
        };
      });
      if (book) {
        showToast(`وُضع «${book.name}» على الطاولة`);
      }
      return true;
    },
    [showToast, state.books, state.deskBookIds]
  );

  const returnBookToLibrary = useCallback(
    (bookId: string) => {
      const book = state.books.find((b) => b.id === bookId);
      setState((prev) => {
        if (!prev.deskBookIds.includes(bookId)) return prev;
        return {
          ...prev,
          deskBookIds: prev.deskBookIds.filter((id) => id !== bookId),
        };
      });
      if (book) {
        showToast(`أُعيد «${book.name}» إلى نافذة إضافة`);
      }
    },
    [showToast, state.books]
  );

  const updateBook = useCallback((bookId: string, patch: Partial<SahifaBook>) => {
    setState((prev) => ({
      ...prev,
      books: prev.books.map((b) => (b.id === bookId ? { ...b, ...patch } : b)),
    }));
  }, []);

  const moveBookStartDate = useCallback(
    (bookId: string, newStartDate: string) => {
      setState((prev) => ({
        ...prev,
        books: prev.books.map((b) => (b.id === bookId ? { ...b, startDate: newStartDate } : b)),
      }));
      showToast(`نُقلت بداية الخطة إلى ${newStartDate}`);
    },
    [showToast]
  );

  const deleteBook = useCallback(
    (bookId: string) => {
      setState((prev) => ({
        ...prev,
        books: prev.books.filter((b) => b.id !== bookId),
        deskBookIds: prev.deskBookIds.filter((id) => id !== bookId),
      }));
      showToast('تم حذف الدفتر من الصحيفة');
    },
    [showToast]
  );

  const updateBookPage = useCallback(
    (bookId: string, dayIndex: number, updater: (entry: BookPageEntry) => BookPageEntry) => {
      setState((prev) => ({
        ...prev,
        books: prev.books.map((book) => {
          if (book.id !== bookId) return book;
          const existing: BookPageEntry = book.pages[dayIndex] || {
            dayIndex,
            dateIso: addDaysIso(book.startDate, dayIndex - 1),
            note: '',
            completedTaskIds: [],
          };
          const nextEntry = updater(existing);
          return {
            ...book,
            pages: { ...book.pages, [dayIndex]: nextEntry },
          };
        }),
      }));
    },
    []
  );

  // Stickers CRUD
  const placeSticker = useCallback(
    (stickerKey: string, label: string, monthKey: string, customImageUrl?: string) => {
      const placed: PlacedSticker = {
        id: `stk_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        stickerKey,
        label,
        customImageUrl,
        monthKey,
        xPct: 12 + Math.round(Math.random() * 55),
        yPct: 14 + Math.round(Math.random() * 45),
        sizePx: 68,
        rotationDeg: Math.round((Math.random() - 0.5) * 14),
        locked: false,
      };
      setState((prev) => ({
        ...prev,
        stickers: [...prev.stickers, placed],
      }));
      showToast(`وُضع ستيكر «${label}» على الصحيفة`);
      return placed.id;
    },
    [showToast]
  );

  const updateSticker = useCallback((stickerId: string, patch: Partial<PlacedSticker>) => {
    setState((prev) => ({
      ...prev,
      stickers: prev.stickers.map((s) => (s.id === stickerId ? { ...s, ...patch } : s)),
    }));
  }, []);

  const deleteSticker = useCallback((stickerId: string) => {
    setState((prev) => ({
      ...prev,
      stickers: prev.stickers.filter((s) => s.id !== stickerId),
    }));
  }, []);

  const addCustomStickerToLibrary = useCallback(
    (label: string, imageUrl: string) => {
      const item = { id: `cstk_${Date.now()}`, label: label.trim() || 'ستيكر خاص', imageUrl };
      setState((prev) => ({
        ...prev,
        customStickerLibrary: [item, ...prev.customStickerLibrary],
      }));
      showToast('أُضيف الستيكر إلى مكتبتك');
      return item;
    },
    [showToast]
  );

  // Day quick notes & daily blocks
  const updateDayNote = useCallback((dateIso: string, patch: Partial<DayQuickNote>) => {
    setState((prev) => {
      const current: DayQuickNote = prev.dayNotes[dateIso] || {
        dateIso,
        text: '',
        completedBlocks: [],
        tahsinMorning: false,
        tahsinEvening: false,
      };
      return {
        ...prev,
        dayNotes: {
          ...prev.dayNotes,
          [dateIso]: { ...current, ...patch },
        },
      };
    });
  }, []);

  const toggleDailyBlockComplete = useCallback((dateIso: string, blockId: string) => {
    setState((prev) => {
      const current: DayQuickNote = prev.dayNotes[dateIso] || {
        dateIso,
        text: '',
        completedBlocks: [],
      };
      const done = current.completedBlocks.includes(blockId);
      return {
        ...prev,
        dayNotes: {
          ...prev.dayNotes,
          [dateIso]: {
            ...current,
            completedBlocks: done
              ? current.completedBlocks.filter((id) => id !== blockId)
              : [...current.completedBlocks, blockId],
          },
        },
      };
    });
  }, []);

  const addDailyTimeBlock = useCallback(
    (dateIso: string, block: Omit<DailyTimeBlock, 'id'>) => {
      setState((prev) => {
        const existing =
          prev.dailyBlocks[dateIso] || buildDefaultDailyBlocks(prev.preferences.city);
        const created: DailyTimeBlock = { ...block, id: `blk_${Date.now()}` };
        return {
          ...prev,
          dailyBlocks: {
            ...prev.dailyBlocks,
            [dateIso]: [...existing, created].sort((a, b) => a.startHour - b.startHour),
          },
        };
      });
      showToast('أُضيفت الفترة إلى جدول اليوم');
    },
    [showToast]
  );

  const deleteDailyTimeBlock = useCallback((dateIso: string, blockId: string) => {
    setState((prev) => {
      const existing =
        prev.dailyBlocks[dateIso] || buildDefaultDailyBlocks(prev.preferences.city);
      return {
        ...prev,
        dailyBlocks: {
          ...prev.dailyBlocks,
          [dateIso]: existing.filter((b) => b.id !== blockId),
        },
      };
    });
  }, []);

  // Backup export/import
  const exportSahifaBackup = useCallback(() => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sahifa-raqim-${getTodayIso()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('تم تصدير نسخة الصحيفة بنجاح');
  }, [state, showToast]);

  const importSahifaBackup = useCallback(
    async (file: File) => {
      try {
        const text = await file.text();
        const parsed = JSON.parse(text) as Partial<SahifaState>;
        if (!parsed || typeof parsed !== 'object') throw new Error();
        const base = createInitialSahifaState();
        setState({
          ...base,
          ...parsed,
          preferences: { ...base.preferences, ...(parsed.preferences || {}) },
        });
        showToast('تم استيراد بيانات الصحيفة بنجاح');
      } catch {
        showToast('تعذر قراءة الملف المحدد');
      }
    },
    [showToast]
  );

  // Wall Board Cards & Threads CRUD
  const addWallCard = useCallback(
    (card: Omit<WallBoardCard, 'id'>) => {
      const created: WallBoardCard = { ...card, id: `card_${Date.now()}` };
      setState((prev) => ({
        ...prev,
        wallCards: [...prev.wallCards, created],
      }));
      showToast('ثُبّتت البطاقة على اللوح الجداري');
      return created;
    },
    [showToast]
  );

  const updateWallCard = useCallback((cardId: string, patch: Partial<WallBoardCard>) => {
    setState((prev) => ({
      ...prev,
      wallCards: prev.wallCards.map((c) => (c.id === cardId ? { ...c, ...patch } : c)),
    }));
  }, []);

  const deleteWallCard = useCallback(
    (cardId: string) => {
      setState((prev) => ({
        ...prev,
        wallCards: prev.wallCards.filter((c) => c.id !== cardId),
        wallThreads: prev.wallThreads.filter(
          (t) => t.fromCardId !== cardId && t.toCardId !== cardId
        ),
      }));
      showToast('أُزيلت البطاقة من اللوح');
    },
    [showToast]
  );

  const toggleWallThread = useCallback((fromCardId: string, toCardId: string, color = '#9F3A32') => {
    if (fromCardId === toCardId) return;
    setState((prev) => {
      const existing = prev.wallThreads.find(
        (t) =>
          (t.fromCardId === fromCardId && t.toCardId === toCardId) ||
          (t.fromCardId === toCardId && t.toCardId === fromCardId)
      );
      if (existing) {
        return {
          ...prev,
          wallThreads: prev.wallThreads.filter((t) => t.id !== existing.id),
        };
      }
      return {
        ...prev,
        wallThreads: [
          ...prev.wallThreads,
          { id: `thr_${Date.now()}`, fromCardId, toCardId, color },
        ],
      };
    });
  }, []);

  const addWallStroke = useCallback((stroke: Omit<WallBoardStroke, 'id'>) => {
    const created: WallBoardStroke = {
      ...stroke,
      id: `stk_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    };
    setState((prev) => ({
      ...prev,
      wallStrokes: [...(prev.wallStrokes || []), created],
    }));
    return created;
  }, []);

  const deleteWallStroke = useCallback((strokeId: string) => {
    setState((prev) => ({
      ...prev,
      wallStrokes: (prev.wallStrokes || []).filter((s) => s.id !== strokeId),
    }));
  }, []);

  const undoWallStroke = useCallback((boardPage: number) => {
    setState((prev) => {
      const list = prev.wallStrokes || [];
      let lastIdx = -1;
      for (let i = list.length - 1; i >= 0; i--) {
        if ((list[i].boardPage ?? 1) === boardPage) {
          lastIdx = i;
          break;
        }
      }
      if (lastIdx === -1) return prev;
      return {
        ...prev,
        wallStrokes: [...list.slice(0, lastIdx), ...list.slice(lastIdx + 1)],
      };
    });
  }, []);

  const clearWallStrokesForPage = useCallback((boardPage: number) => {
    setState((prev) => ({
      ...prev,
      wallStrokes: (prev.wallStrokes || []).filter((s) => (s.boardPage ?? 1) !== boardPage),
    }));
  }, []);

  // 3D Spatial Ephemera (Photos, Polaroids, Notes, Papers, Stickers) CRUD
  const addEphemeraItem = useCallback(
    (input: Omit<StudioEphemeraItem, 'id'>): StudioEphemeraItem => {
      const created: StudioEphemeraItem = {
        ...input,
        id: `eph_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      };
      setState((prev) => ({
        ...prev,
        ephemeraItems: [...prev.ephemeraItems, created],
      }));
      const hostLabel =
        created.hostType === 'board'
          ? 'السبورة'
          : created.hostType === 'binder_page' || created.hostType === 'book_page'
            ? 'الورق'
            : created.hostType === 'binder_cover' || created.hostType === 'book_cover'
              ? 'غلاف الدفتر'
              : 'الطاولة';
      showToast(`ثُبّت «${created.label}» على ${hostLabel}`);
      return created;
    },
    [showToast]
  );

  const updateEphemeraItem = useCallback(
    (itemId: string, patch: Partial<StudioEphemeraItem>) => {
      setState((prev) => ({
        ...prev,
        ephemeraItems: prev.ephemeraItems.map((it) =>
          it.id === itemId ? { ...it, ...patch } : it
        ),
      }));
    },
    []
  );

  // نقر مزدوج على عنصر تحت آخر: يُنقل لآخر الترتيب فيظهر أمام ما فوقه
  const bringEphemeraToFront = useCallback((itemId: string) => {
    setState((prev) => {
      const idx = prev.ephemeraItems.findIndex((it) => it.id === itemId);
      if (idx < 0 || idx === prev.ephemeraItems.length - 1) return prev;
      const next = prev.ephemeraItems.slice();
      const [moved] = next.splice(idx, 1);
      next.push(moved);
      return { ...prev, ephemeraItems: next };
    });
  }, []);

  const setEphemeraSlotPhoto = useCallback(
    (itemId: string, screenIdx: number, photoDataUrl: string | null) => {
      setState((prev) => ({
        ...prev,
        ephemeraItems: prev.ephemeraItems.map((it) => {
          if (it.id !== itemId) return it;
          const nextSlots = { ...(it.slotPhotos || {}) };
          if (photoDataUrl) {
            nextSlots[screenIdx] = photoDataUrl;
          } else {
            delete nextSlots[screenIdx];
          }
          return { ...it, slotPhotos: nextSlots };
        }),
      }));
      showToast(
        photoDataUrl
          ? `أُدرجت الصورة داخل الشاشة ${screenIdx + 1}`
          : `أُفرغت الشاشة ${screenIdx + 1} (خلفية سوداء)`
      );
    },
    [showToast]
  );

  const deleteEphemeraItem = useCallback(
    (itemId: string) => {
      setState((prev) => ({
        ...prev,
        ephemeraItems: prev.ephemeraItems.filter((it) => it.id !== itemId),
      }));
      showToast('أُزيل العنصر من المشهد');
    },
    [showToast]
  );

  // سلة المشهد: إخراج عنصر من المشهد مع حفظ مكانه، وإرجاعه لاحقًا
  const binEphemeraItem = useCallback(
    (itemId: string) => {
      setState((prev) => {
        const item = prev.ephemeraItems.find((it) => it.id === itemId);
        if (!item) return prev;
        return {
          ...prev,
          ephemeraItems: prev.ephemeraItems.filter((it) => it.id !== itemId),
          ephemeraBin: [item, ...(prev.ephemeraBin || []).filter((it) => it.id !== itemId)],
        };
      });
      showToast('رُمي العنصر في سلة المشهد · يرجع منها بمكانه');
    },
    [showToast]
  );

  const restoreEphemeraItem = useCallback(
    (itemId: string) => {
      setState((prev) => {
        const item = (prev.ephemeraBin || []).find((it) => it.id === itemId);
        if (!item) return prev;
        return {
          ...prev,
          ephemeraBin: (prev.ephemeraBin || []).filter((it) => it.id !== itemId),
          ephemeraItems: [...prev.ephemeraItems.filter((it) => it.id !== itemId), item],
        };
      });
      showToast('رجع العنصر إلى مكانه في المشهد');
    },
    [showToast]
  );

  // Paper Folio 2D Flat-Lay Spread CRUD
  const setPaperFolioSection = useCallback((sectionId: string) => {
    setState((prev) => {
      const current = prev.paperFolio || createDefaultPaperFolioState();
      return {
        ...prev,
        paperFolio: { ...current, activeSectionId: sectionId },
      };
    });
  }, []);

  const updatePaperFolioSection = useCallback(
    (sectionId: string, patch: Partial<PaperFolioSection>) => {
      setState((prev) => {
        const current = prev.paperFolio || createDefaultPaperFolioState();
        return {
          ...prev,
          paperFolio: {
            ...current,
            sections: current.sections.map((s) => (s.id === sectionId ? { ...s, ...patch } : s)),
          },
        };
      });
    },
    []
  );

  const addPaperFolioSheet = useCallback(
    (sheet: Omit<PaperFolioSheet, 'id'>): PaperFolioSheet => {
      const created: PaperFolioSheet = {
        ...sheet,
        id: `folio_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      };
      setState((prev) => {
        const current = prev.paperFolio || createDefaultPaperFolioState();
        return {
          ...prev,
          paperFolio: {
            ...current,
            sheets: [...current.sheets, created],
          },
        };
      });
      showToast('أُضيفت ورقة جديدة إلى ملف الورق');
      return created;
    },
    [showToast]
  );

  const updatePaperFolioSheet = useCallback(
    (sheetId: string, patch: Partial<PaperFolioSheet>) => {
      setState((prev) => {
        const current = prev.paperFolio || createDefaultPaperFolioState();
        return {
          ...prev,
          paperFolio: {
            ...current,
            sheets: current.sheets.map((sh) => (sh.id === sheetId ? { ...sh, ...patch } : sh)),
          },
        };
      });
    },
    []
  );

  const deletePaperFolioSheet = useCallback(
    (sheetId: string) => {
      setState((prev) => {
        const current = prev.paperFolio || createDefaultPaperFolioState();
        return {
          ...prev,
          paperFolio: {
            ...current,
            sheets: current.sheets.filter((sh) => sh.id !== sheetId),
          },
        };
      });
      showToast('أُزيلت الورقة من الملف');
    },
    [showToast]
  );

  const resetPaperFolio = useCallback(() => {
    setState((prev) => ({
      ...prev,
      paperFolio: createDefaultPaperFolioState(),
    }));
    showToast('أُعيد ترتيب ملف الورق إلى التنسيق الأصلي');
  }, [showToast]);

  // Waraq Flow («ورق فلو») — 3-tier project/group/task hierarchy + paper/item linking
  const setActiveWaraqProject = useCallback((projectId: string) => {
    setState((prev) => {
      const current = prev.waraqFlow || createDefaultWaraqFlowState();
      return {
        ...prev,
        waraqFlow: { ...current, activeProjectId: projectId },
      };
    });
  }, []);

  const createWaraqProject = useCallback(
    (input: Omit<WaraqFlowProject, 'id' | 'createdAt'>): WaraqFlowProject => {
      const created: WaraqFlowProject = {
        ...input,
        id: `wf_proj_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        createdAt: getTodayIso(),
      };
      setState((prev) => {
        const current = prev.waraqFlow || createDefaultWaraqFlowState();
        return {
          ...prev,
          waraqFlow: {
            activeProjectId: created.id,
            projects: [created, ...current.projects],
          },
        };
      });
      showToast(`أُنشئ مشروع «${created.title}» في ورق فلو`);
      return created;
    },
    [showToast]
  );

  const updateWaraqProject = useCallback(
    (projectId: string, patch: Partial<WaraqFlowProject>) => {
      setState((prev) => {
        const current = prev.waraqFlow || createDefaultWaraqFlowState();
        return {
          ...prev,
          waraqFlow: {
            ...current,
            projects: current.projects.map((p) =>
              p.id === projectId ? { ...p, ...patch } : p
            ),
          },
        };
      });
    },
    []
  );

  const deleteWaraqProject = useCallback(
    (projectId: string) => {
      setState((prev) => {
        const current = prev.waraqFlow || createDefaultWaraqFlowState();
        const remaining = current.projects.filter((p) => p.id !== projectId);
        return {
          ...prev,
          waraqFlow: {
            activeProjectId:
              current.activeProjectId === projectId
                ? remaining[0]?.id || ''
                : current.activeProjectId,
            projects: remaining,
          },
        };
      });
      showToast('حُذف المشروع من ورق فلو');
    },
    [showToast]
  );

  const addWaraqGroup = useCallback(
    (
      projectId: string,
      groupInput: Omit<WaraqFlowGroup, 'id' | 'tasks' | 'linkedItems'>,
      createNewFolioSection?: boolean
    ) => {
      const newGroupId = `wf_grp_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
      setState((prev) => {
        const current = prev.waraqFlow || createDefaultWaraqFlowState();
        let nextFolio = prev.paperFolio || createDefaultPaperFolioState();
        let resolvedSectionId = groupInput.folioSectionId;

        if (createNewFolioSection && !resolvedSectionId) {
          const secNum = nextFolio.sections.length + 11;
          const newSecId = `sec_${Date.now()}_${Math.random().toString(36).slice(2, 4)}`;
          const palettes = [
            { left: '#E6EBC8', right: '#52B467' },
            { left: '#EAE6D3', right: '#4A9C7D' },
            { left: '#E7E9D7', right: '#679F5B' },
            { left: '#EDE4D3', right: '#8C6B43' },
          ];
          const pal = palettes[nextFolio.sections.length % palettes.length];
          const newSec: PaperFolioSection = {
            id: newSecId,
            tabLabel: groupInput.title.slice(0, 18) || `القسم ${secNum}`,
            sectionCode: `SECTION ${secNum}`,
            verticalTitle: groupInput.title,
            footerText: 'ملف الورق · ورق فلو',
            leftBackingColor: pal.left,
            rightBackingColor: pal.right,
          };
          nextFolio = {
            ...nextFolio,
            sections: [...nextFolio.sections, newSec],
          };
          resolvedSectionId = newSecId;
        }

        const newGroup: WaraqFlowGroup = {
          ...groupInput,
          id: newGroupId,
          folioSectionId: resolvedSectionId,
          tasks: [],
          linkedItems: [],
        };

        return {
          ...prev,
          paperFolio: nextFolio,
          waraqFlow: {
            ...current,
            projects: current.projects.map((p) =>
              p.id === projectId ? { ...p, groups: [...p.groups, newGroup] } : p
            ),
          },
        };
      });
      showToast(`أُضيفت مجموعة «${groupInput.title}»`);
      return newGroupId;
    },
    [showToast]
  );

  const updateWaraqGroup = useCallback(
    (projectId: string, groupId: string, patch: Partial<WaraqFlowGroup>) => {
      setState((prev) => {
        const current = prev.waraqFlow || createDefaultWaraqFlowState();
        return {
          ...prev,
          waraqFlow: {
            ...current,
            projects: current.projects.map((p) =>
              p.id !== projectId
                ? p
                : {
                    ...p,
                    groups: p.groups.map((g) => (g.id === groupId ? { ...g, ...patch } : g)),
                  }
            ),
          },
        };
      });
    },
    []
  );

  const deleteWaraqGroup = useCallback(
    (projectId: string, groupId: string) => {
      setState((prev) => {
        const current = prev.waraqFlow || createDefaultWaraqFlowState();
        return {
          ...prev,
          waraqFlow: {
            ...current,
            projects: current.projects.map((p) =>
              p.id !== projectId
                ? p
                : {
                    ...p,
                    groups: p.groups.filter((g) => g.id !== groupId),
                  }
            ),
          },
        };
      });
      showToast('أُزيلت مجموعة المهام');
    },
    [showToast]
  );

  const addWaraqTask = useCallback(
    (
      projectId: string,
      groupId: string,
      taskInput: Omit<WaraqFlowTask, 'id' | 'completed' | 'linkedItems'>
    ) => {
      const newTask: WaraqFlowTask = {
        ...taskInput,
        id: `wf_tsk_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        completed: false,
        linkedItems: [],
      };
      setState((prev) => {
        const current = prev.waraqFlow || createDefaultWaraqFlowState();
        return {
          ...prev,
          waraqFlow: {
            ...current,
            projects: current.projects.map((p) =>
              p.id !== projectId
                ? p
                : {
                    ...p,
                    groups: p.groups.map((g) =>
                      g.id !== groupId ? g : { ...g, tasks: [...g.tasks, newTask] }
                    ),
                  }
            ),
          },
        };
      });
      showToast(`أُضيفت «${taskInput.title}»`);
      return newTask.id;
    },
    [showToast]
  );

  const updateWaraqTask = useCallback(
    (
      projectId: string,
      groupId: string,
      taskId: string,
      patch: Partial<WaraqFlowTask>
    ) => {
      setState((prev) => {
        const current = prev.waraqFlow || createDefaultWaraqFlowState();
        return {
          ...prev,
          waraqFlow: {
            ...current,
            projects: current.projects.map((p) =>
              p.id !== projectId
                ? p
                : {
                    ...p,
                    groups: p.groups.map((g) =>
                      g.id !== groupId
                        ? g
                        : {
                            ...g,
                            tasks: g.tasks.map((t) =>
                              t.id === taskId ? { ...t, ...patch } : t
                            ),
                          }
                    ),
                  }
            ),
          },
        };
      });
    },
    []
  );

  const toggleWaraqTask = useCallback(
    (projectId: string, groupId: string, taskId: string) => {
      setState((prev) => {
        const current = prev.waraqFlow || createDefaultWaraqFlowState();
        return {
          ...prev,
          waraqFlow: {
            ...current,
            projects: current.projects.map((p) =>
              p.id !== projectId
                ? p
                : {
                    ...p,
                    groups: p.groups.map((g) =>
                      g.id !== groupId
                        ? g
                        : {
                            ...g,
                            tasks: g.tasks.map((t) =>
                              t.id === taskId ? { ...t, completed: !t.completed } : t
                            ),
                          }
                    ),
                  }
            ),
          },
        };
      });
    },
    []
  );

  const deleteWaraqTask = useCallback(
    (projectId: string, groupId: string, taskId: string) => {
      setState((prev) => {
        const current = prev.waraqFlow || createDefaultWaraqFlowState();
        return {
          ...prev,
          waraqFlow: {
            ...current,
            projects: current.projects.map((p) =>
              p.id !== projectId
                ? p
                : {
                    ...p,
                    groups: p.groups.map((g) =>
                      g.id !== groupId
                        ? g
                        : { ...g, tasks: g.tasks.filter((t) => t.id !== taskId) }
                    ),
                  }
            ),
          },
        };
      });
    },
    []
  );

  const linkItemToWaraqNode = useCallback(
    (
      target:
        | { level: 'project'; projectId: string }
        | { level: 'group'; projectId: string; groupId: string }
        | { level: 'task'; projectId: string; groupId: string; taskId: string },
      itemInput: Omit<WaraqLinkedItemRef, 'id'>
    ) => {
      const ref: WaraqLinkedItemRef = {
        ...itemInput,
        id: `wl_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      };
      const isDuplicate = (list: WaraqLinkedItemRef[]) =>
        list.some(
          (x) =>
            x.kind === ref.kind &&
            x.refId === ref.refId &&
            (x.sheetNumber ?? null) === (ref.sheetNumber ?? null) &&
            (x.pageSide ?? null) === (ref.pageSide ?? null)
        );

      setState((prev) => {
        const current = prev.waraqFlow || createDefaultWaraqFlowState();
        return {
          ...prev,
          waraqFlow: {
            ...current,
            projects: current.projects.map((p) => {
              if (p.id !== target.projectId) return p;
              if (target.level === 'project') {
                if (isDuplicate(p.linkedItems)) return p;
                return { ...p, linkedItems: [...p.linkedItems, ref] };
              }
              return {
                ...p,
                groups: p.groups.map((g) => {
                  if (g.id !== target.groupId) return g;
                  if (target.level === 'group') {
                    if (isDuplicate(g.linkedItems)) return g;
                    return { ...g, linkedItems: [...g.linkedItems, ref] };
                  }
                  return {
                    ...g,
                    tasks: g.tasks.map((t) => {
                      if (t.id !== target.taskId) return t;
                      if (isDuplicate(t.linkedItems)) return t;
                      return { ...t, linkedItems: [...t.linkedItems, ref] };
                    }),
                  };
                }),
              };
            }),
          },
        };
      });
      showToast('تم ربط الورقة / العنصر بالمشروع في ورق فلو');
    },
    [showToast]
  );

  const unlinkItemFromWaraqNode = useCallback(
    (
      target:
        | { level: 'project'; projectId: string }
        | { level: 'group'; projectId: string; groupId: string }
        | { level: 'task'; projectId: string; groupId: string; taskId: string },
      linkId: string
    ) => {
      setState((prev) => {
        const current = prev.waraqFlow || createDefaultWaraqFlowState();
        return {
          ...prev,
          waraqFlow: {
            ...current,
            projects: current.projects.map((p) => {
              if (p.id !== target.projectId) return p;
              if (target.level === 'project') {
                return { ...p, linkedItems: p.linkedItems.filter((x) => x.id !== linkId) };
              }
              return {
                ...p,
                groups: p.groups.map((g) => {
                  if (g.id !== target.groupId) return g;
                  if (target.level === 'group') {
                    return { ...g, linkedItems: g.linkedItems.filter((x) => x.id !== linkId) };
                  }
                  return {
                    ...g,
                    tasks: g.tasks.map((t) =>
                      t.id !== target.taskId
                        ? t
                        : { ...t, linkedItems: t.linkedItems.filter((x) => x.id !== linkId) }
                    ),
                  };
                }),
              };
            }),
          },
        };
      });
    },
    []
  );

  return {
    state,
    toast,
    showToast,
    updatePreferences,
    createBook,
    placeBookOnDesk,
    returnBookToLibrary,
    updateBook,
    moveBookStartDate,
    deleteBook,
    updateBookPage,
    placeSticker,
    updateSticker,
    deleteSticker,
    addCustomStickerToLibrary,
    addEphemeraItem,
    updateEphemeraItem,
    bringEphemeraToFront,
    setEphemeraSlotPhoto,
    deleteEphemeraItem,
    binEphemeraItem,
    restoreEphemeraItem,
    updateDayNote,
    toggleDailyBlockComplete,
    addDailyTimeBlock,
    deleteDailyTimeBlock,
    addWallCard,
    updateWallCard,
    deleteWallCard,
    toggleWallThread,
    addWallStroke,
    deleteWallStroke,
    undoWallStroke,
    clearWallStrokesForPage,
    setPaperFolioSection,
    updatePaperFolioSection,
    addPaperFolioSheet,
    updatePaperFolioSheet,
    deletePaperFolioSheet,
    resetPaperFolio,
    setActiveWaraqProject,
    createWaraqProject,
    updateWaraqProject,
    deleteWaraqProject,
    addWaraqGroup,
    updateWaraqGroup,
    deleteWaraqGroup,
    addWaraqTask,
    updateWaraqTask,
    toggleWaraqTask,
    deleteWaraqTask,
    linkItemToWaraqNode,
    unlinkItemFromWaraqNode,
    exportSahifaBackup,
    importSahifaBackup,
  };
}

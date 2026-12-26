export interface LibraryVerseItem {
  id: string;
  groupNumber: number;
  groupLabel: string;
  text: string;
  surahRef: string;
  surahNumber?: number;
  ayahNumber?: number;
  surahName?: string;
  pageNumber?: number;
  imageUrl?: string;
}

export interface LibraryDhikrItem {
  id: string;
  shortTitle: string;
  text: string;
  defaultRepeat: number;
  detail?: string;
  imageUrl?: string;
}

/** لمى (ديسمبر ٢٠٢٦): أُزيلت البطاقات الجاهزة؛ البطاقات الجديدة في utils/defaultCards.ts */
export const LIBRARY_VERSES: LibraryVerseItem[] = [];

export const LIBRARY_DHIKR: LibraryDhikrItem[] = [];

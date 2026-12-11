import type { NotebookSpread, ProjectNotebookData } from '../types';

export const OPEN_DESK_BOOK_EVENT = 'raqim:open-desk-book';
export const BOOK_SHEET_COUNT = 60;
export const BOOK_PAGE_COUNT = BOOK_SHEET_COUNT * 2;
export const BOOK_SECTION_PAGES = BOOK_PAGE_COUNT / 2;
export const BOOK_WRITING_SPREADS = Math.ceil(BOOK_SECTION_PAGES / 2);

export function bookWritingSpreads(notebook: ProjectNotebookData, projectId: string): NotebookSpread[] {
  const spreads = notebook.spreads.slice();
  for (let index = spreads.length; index < BOOK_WRITING_SPREADS; index++) {
    spreads.push({ id: `${projectId}-writing-${index + 1}`, leftHtml: '', rightHtml: '' });
  }
  return spreads;
}

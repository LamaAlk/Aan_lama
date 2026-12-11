import { useRef, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { createPortal } from 'react-dom';
import type { ProjectPlan } from '../types';

export type BookScheduleItem = { kind: 'event' | 'task'; title: string; date: string; time: string };

type Props = {
  title: string;
  date: string;
  projects: ProjectPlan[];
  project?: ProjectPlan;
  close: () => void;
  link: (id: string, name: string, deadline: string) => void;
  add: (item: BookScheduleItem) => void;
  showProject: () => void;
};

const field = 'w-full rounded-md border border-stone-300 bg-white p-2 text-stone-900 dark:border-stone-600 dark:bg-stone-900 dark:text-stone-100';
const action = 'rounded-md bg-stone-800 px-3 py-2 text-white dark:bg-stone-200 dark:text-stone-900';

export function DeskBookProject({ title, date, projects, project, close, link, add, showProject }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [projectId, setProjectId] = useState(project?.id ?? '');
  const [name, setName] = useState('');
  const [deadline, setDeadline] = useState(project?.endDate ?? '');
  const [kind, setKind] = useState<BookScheduleItem['kind']>('event');
  const [itemTitle, setItemTitle] = useState('');
  const [itemDate, setItemDate] = useState(date);
  const [time, setTime] = useState('09:00');
  const [added, setAdded] = useState('');

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  const selected = projects.find(p => p.id === projectId);
  const saveProject = (event: FormEvent) => {
    event.preventDefault();
    if (!selected && !name.trim()) return;
    link(selected?.id ?? '', name.trim(), deadline);
  };
  const saveItem = (event: FormEvent) => {
    event.preventDefault();
    if (!project || !itemTitle.trim()) return;
    add({ kind, title: itemTitle.trim(), date: itemDate, time });
    setItemTitle('');
    setAdded(kind === 'task' ? 'أضيفت المهمة للمشروع والتقويم' : 'أضيف الحدث للتقويم');
  };

  return createPortal(
    <dialog
      ref={dialog}
      dir="rtl"
      aria-labelledby="desk-book-project-title"
      onCancel={close}
      onClick={e => {
        if (e.target !== e.currentTarget) return;
        const bounds = e.currentTarget.getBoundingClientRect();
        if (e.clientX < bounds.left || e.clientX > bounds.right || e.clientY < bounds.top || e.clientY > bounds.bottom) close();
      }}
      className="m-auto w-[min(93vw,420px)] max-h-[88dvh] overflow-y-auto rounded-xl bg-stone-50 p-4 text-sm text-stone-900 shadow-2xl backdrop:bg-black/55 dark:bg-stone-800 dark:text-stone-50"
    >
      <header className="mb-3 flex items-center justify-between gap-2">
        <h2 id="desk-book-project-title" className="font-bold">{title}</h2>
        <button type="button" onClick={close} aria-label="إغلاق قائمة الكتاب" className="px-2 py-1 text-lg">×</button>
      </header>
      <p className="mb-2">{project ? project.name : 'الكتاب غير مرتبط بمشروع'}</p>
      <form onSubmit={saveProject} className="grid gap-2">
        <label>المشروع
          <select className={field} value={projectId} onChange={e => {
            setProjectId(e.target.value);
            setDeadline(projects.find(p => p.id === e.target.value)?.endDate ?? '');
          }}>
            <option value="">مشروع جديد</option>
            {projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
        {!selected && <label>اسم المشروع<input className={field} value={name} maxLength={80} required onChange={e => setName(e.target.value)} /></label>}
        <label>الموعد النهائي
          <input className={field} type="date" value={deadline} min={selected?.startDate ?? date}
            required={!selected} onChange={e => setDeadline(e.target.value)} />
        </label>
        <button type="submit" className={action}>حفظ ربط المشروع</button>
      </form>
      {project && (
        <form onSubmit={saveItem} className="mt-4 grid gap-2 border-t border-stone-300 pt-3 dark:border-stone-600">
          <label>نوع الإضافة
            <select className={field} value={kind} onChange={e => setKind(e.target.value === 'task' ? 'task' : 'event')}>
              <option value="event">حدث</option>
              <option value="task">مهمة</option>
            </select>
          </label>
          <label>العنوان<input className={field} value={itemTitle} maxLength={120} required onChange={e => setItemTitle(e.target.value)} /></label>
          <div className="grid grid-cols-2 gap-2">
            <label>التاريخ<input className={field} type="date" value={itemDate} required onChange={e => setItemDate(e.target.value)} /></label>
            <label>الوقت<input className={field} type="time" value={time} required onChange={e => setTime(e.target.value)} /></label>
          </div>
          <button type="submit" className={action}>إضافة {kind === 'task' ? 'مهمة' : 'حدث'}</button>
          {added && <p role="status">{added}</p>}
          <button type="button" onClick={showProject} className="justify-self-start underline">عرض المشروع ومهامه</button>
        </form>
      )}
      {project && project.tasks.length > 0 && <section className="mt-3">
        <h3 className="font-semibold">مهام المشروع</h3>
        <ul className="mt-1 space-y-1">
          {project.tasks.map(task => <li key={task.id} className="flex justify-between gap-2">
            <span>{task.isDone ? '✓ ' : ''}{task.title}</span>
            {task.dueDate && <time dateTime={task.dueDate} dir="ltr">{task.dueDate}</time>}
          </li>)}
        </ul>
      </section>}
    </dialog>,
    document.body,
  );
}

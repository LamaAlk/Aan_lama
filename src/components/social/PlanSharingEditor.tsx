/** Follow / details / posts permissions of one plan (private by default). */
import React from 'react';
import { PlanSharing, PrivacyLevel, ProjectPlan } from '../../types';
import { planSharingOf } from '../../cloud/sahifaViews';
import { PrivacyPicker } from './ui';

const ROWS: Array<[keyof PlanSharing, string]> = [
  ['follow', 'المتابعة'],
  ['details', 'الاطلاع على التفاصيل'],
  ['posts', 'المنشورات'],
];

export const PlanSharingEditor: React.FC<{
  project: ProjectPlan;
  onChange: (sharing: PlanSharing) => void;
}> = ({ project, onChange }) => {
  const sh = planSharingOf(project);
  return (
    <div className="rounded-xl bg-[#FFFFFF]/70 dark:bg-[#191816] p-2.5 space-y-2">
      <div className="text-[11px] font-alexandria font-bold">صلاحيات المشاركة</div>
      {ROWS.map(([key, label]) => (
        <div key={key} className="grid grid-cols-[96px_1fr] items-center gap-2">
          <span className="text-[11px] opacity-80">{label}</span>
          <PrivacyPicker compact value={sh[key]} onChange={(v: PrivacyLevel) => onChange({ ...sh, [key]: v })} />
        </div>
      ))}
      <div className="text-[10px] opacity-70">
        تظهر للآخرين فقط إذا كان مسطورك متاحاً لهم (من الحساب ← الخصوصية).
      </div>
    </div>
  );
};

import React from 'react';
import { Briefcase, ClipboardCheck, Home, UserCheck } from 'lucide-react';
import {
  ONE_PLAN_ASPECT_META,
  SurveyRecord,
  normalizeCareerPlan,
} from '../types/survey';

export type PersonSectionKey = 'survey' | 'oneplan' | 'careerplan' | 'household';

interface PersonSectionSwitcherProps {
  record: SurveyRecord;
  currentSection: PersonSectionKey;
  onOpenSurvey: () => void;
  onOpenOnePlan: () => void;
  onOpenCareerPlan: () => void;
  onOpenHousehold: () => void;
}

export const PersonSectionSwitcher: React.FC<PersonSectionSwitcherProps> = ({
  record,
  currentSection,
  onOpenSurvey,
  onOpenOnePlan,
  onOpenCareerPlan,
  onOpenHousehold,
}) => {
  const onePlanFilledCount = ONE_PLAN_ASPECT_META.filter(
    (m) =>
      record.onePlan[m.key].currentSituation.trim() !== '' ||
      record.onePlan[m.key].developmentNeed.trim() !== ''
  ).length;

  const cp = normalizeCareerPlan(record.careerPlan);
  const cpCount =
    cp.desiredOccupations.length +
    cp.existingCapitals.length +
    cp.developmentNeeds.length;
  const hasCareerPlan = cpCount > 0 || cp.businessGoalSummary.trim() !== '';

  const prefix =
    record.titlePrefix === 'อื่นๆ' ? record.customTitlePrefix : record.titlePrefix;

  return (
    <div className="rounded-xl border border-blue-200/90 bg-gradient-to-r from-[#EFF5FF] via-[#F2F8FF] to-[#ECFDF9] p-3 shadow-2xs no-print">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 px-1">
        <span className="text-xs font-bold text-slate-800">
          เมนูลัดสลับหน้าข้อมูลของ{' '}
          <span className="text-[#1D4ED8]">
            {prefix} {record.fullName || '(ยังไม่ระบุชื่อ)'}
          </span>
        </span>
        <span className="text-[11px] font-medium text-slate-500">
          คลิกเพื่อย้อนดูหรือกรอกข้อมูลต่อในส่วนอื่นๆ
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <button
          type="button"
          onClick={onOpenSurvey}
          className={`flex items-center gap-2.5 rounded-xl border bg-white px-3 py-2.5 text-left transition-all cursor-pointer ${
            currentSection === 'survey'
              ? 'border-[#2563EB] ring-2 ring-blue-200 shadow-xs'
              : 'border-slate-200 hover:border-blue-300 hover:bg-blue-50/40'
          }`}
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#EFF5FF] text-[#2563EB]">
            <UserCheck className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-xs font-bold text-slate-900">
              ข้อมูลผู้ร่วมเรียนรู้
            </p>
            <p className="truncate text-[11px] font-semibold text-blue-700">
              ย้อนดู / แก้ไขแบบสำรวจ
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={onOpenOnePlan}
          className={`flex items-center gap-2.5 rounded-xl border bg-white px-3 py-2.5 text-left transition-all cursor-pointer ${
            currentSection === 'oneplan'
              ? 'border-[#0284C7] ring-2 ring-sky-200 shadow-xs'
              : 'border-slate-200 hover:border-sky-300 hover:bg-sky-50/40'
          }`}
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#E0F2FE] text-[#0284C7]">
            <ClipboardCheck className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-xs font-bold text-slate-900">One plan</p>
            <p
              className={`truncate text-[11px] font-semibold tabular-nums ${
                currentSection === 'oneplan'
                  ? 'text-sky-700'
                  : onePlanFilledCount === 7
                    ? 'text-emerald-700'
                    : 'text-amber-700'
              }`}
            >
              {currentSection === 'oneplan'
                ? `กำลังดูอยู่ · กรอก/แก้ (${onePlanFilledCount}/7)`
                : `${onePlanFilledCount}/7 ด้าน`}
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={onOpenCareerPlan}
          className={`flex items-center gap-2.5 rounded-xl border bg-white px-3 py-2.5 text-left transition-all cursor-pointer ${
            currentSection === 'careerplan'
              ? 'border-[#6D28D9] ring-2 ring-violet-200 shadow-xs'
              : 'border-slate-200 hover:border-violet-300 hover:bg-violet-50/40'
          }`}
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#F3EAFF] text-[#6D28D9]">
            <Briefcase className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-xs font-bold text-slate-900">
              แผนพัฒนาอาชีพ
            </p>
            <p
              className={`truncate text-[11px] font-semibold tabular-nums ${
                currentSection === 'careerplan'
                  ? 'text-violet-700'
                  : hasCareerPlan
                    ? 'text-emerald-700'
                    : 'text-amber-700'
              }`}
            >
              {currentSection === 'careerplan'
                ? 'กำลังกรอก/ดูหน้านี้'
                : cpCount > 0
                  ? `${cpCount} รายการ`
                  : hasCareerPlan
                    ? 'มีข้อมูลแล้ว'
                    : 'ไปกรอกแผนอาชีพ'}
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={onOpenHousehold}
          className={`flex items-center gap-2.5 rounded-xl border bg-white px-3 py-2.5 text-left transition-all cursor-pointer ${
            currentSection === 'household'
              ? 'border-[#0D9488] ring-2 ring-teal-200 shadow-xs'
              : 'border-slate-200 hover:border-teal-300 hover:bg-teal-50/40'
          }`}
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#E6F7F5] text-[#0D9488]">
            <Home className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-xs font-bold text-slate-900">
              รายงานครัวเรือน
            </p>
            <p className="truncate text-[11px] font-semibold text-teal-800 tabular-nums">
              {currentSection === 'household'
                ? `กำลังดูอยู่ (${record.householdMemberCount} คน)`
                : `สมาชิก ${record.householdMemberCount} คน`}
            </p>
          </div>
        </button>
      </div>
    </div>
  );
};

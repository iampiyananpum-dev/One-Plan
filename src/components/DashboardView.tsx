import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  Briefcase,
  Building2,
  CheckSquare,
  Download,
  FilePlus2,
  Home,
  MapPin,
  Printer,
  Sparkles,
  Table2,
  UserCheck,
  Users,
} from 'lucide-react';
import {
  CAREER_NEED_OPTIONS,
  CareerPlanPreset,
  HouseholdReportPreset,
  OCCUPATION_CATEGORIES,
  OPERATIONAL_UNITS,
  OperationalUnit,
  READINESS_LEVELS,
  SurveyListPreset,
  SurveyRecord,
  TARGET_GROUP_LABELS,
  TARGET_GROUP_SHORT_LABELS,
  VULNERABILITY_OPTIONS,
} from '../types/survey';
import { SurveyAnomaly, getRecordCompletenessAndTags } from '../utils/anomalies';
import { buildCareerDemandSummary } from '../utils/careerDemandSummary';
import { buildHouseholdUnits } from '../utils/householdGrouping';

type DashboardDisplayMode = 'chart' | 'table';

interface DashboardViewProps {
  records: SurveyRecord[];
  anomalies: SurveyAnomaly[];
  selectedUnit: OperationalUnit | 'ทั้งหมด';
  onSelectUnit: (unit: OperationalUnit | 'ทั้งหมด') => void;
  onCreateNew: () => void;
  onExportExcel: () => void;
  onPrintPDF: () => void;
  onOpenOnePlan: () => void;
  onOpenAnomalies: () => void;
  onDrillToList: (preset: Omit<SurveyListPreset, 'nonce'>) => void;
  onDrillToHouseholds: (preset: Omit<HouseholdReportPreset, 'nonce'>) => void;
  onDrillToCareerPlan: (preset: Omit<CareerPlanPreset, 'nonce'>) => void;
}

const CHART_COLORS = [
  '#2A9D8F', // Pastel Seafoam Teal
  '#5B9BD5', // Pastel Sky Blue
  '#52B788', // Pastel Sage Mint
  '#E9A84C', // Pastel Apricot
  '#9580CE', // Pastel Lavender
  '#E67B93', // Pastel Rose Coral
  '#7082D6', // Pastel Periwinkle
  '#45B5C6', // Pastel Aqua
  '#ED8D63', // Pastel Peach
];

const VULN_BAR_COLORS = [
  'bg-rose-400',
  'bg-amber-400',
  'bg-sky-400',
  'bg-violet-400',
  'bg-emerald-400',
  'bg-indigo-400',
  'bg-orange-400',
  'bg-teal-400',
];

export const DashboardView: React.FC<DashboardViewProps> = ({
  records,
  anomalies,
  selectedUnit,
  onSelectUnit,
  onCreateNew,
  onExportExcel,
  onPrintPDF,
  onOpenOnePlan,
  onOpenAnomalies,
  onDrillToList,
  onDrillToHouseholds,
  onDrillToCareerPlan,
}) => {
  const [displayMode, setDisplayMode] = useState<DashboardDisplayMode>('chart');
  const [showAllVulns, setShowAllVulns] = useState(false);

  const allActive = useMemo(
    () => records.filter((r) => !r.deleted),
    [records]
  );

  const activeRecords = useMemo(() => {
    if (selectedUnit === 'ทั้งหมด') return allActive;
    return allActive.filter((r) => r.operationalUnit === selectedUnit);
  }, [allActive, selectedUnit]);

  const householdStats = useMemo(() => {
    const units = buildHouseholdUnits(activeRecords);
    const linkedPairs = units.filter((u) => u.isLinkedPair).length;
    const totalFamilyMembers = units.reduce(
      (sum, u) => sum + u.householdMemberCount,
      0
    );
    return {
      totalHouseholds: units.length,
      linkedPairs,
      totalFamilyMembers,
    };
  }, [activeRecords]);

  const stats = useMemo(() => {
    const total = activeRecords.length;
    const generalCount = activeRecords.filter(
      (r) => r.targetGroup === 'general_underprivileged'
    ).length;
    const eefCount = activeRecords.filter(
      (r) => r.targetGroup === 'eef_scholarship_household'
    ).length;

    const maleCount = activeRecords.filter((r) => r.gender === 'ชาย').length;
    const femaleCount = activeRecords.filter((r) => r.gender === 'หญิง').length;
    const otherGenderCount = total - maleCount - femaleCount;
    const malePct = total > 0 ? Math.round((maleCount / total) * 100) : 0;
    const femalePct = total > 0 ? Math.round((femaleCount / total) * 100) : 0;

    const youthCount = activeRecords.filter((r) => {
      const a = Number(r.age);
      return r.age !== '' && !Number.isNaN(a) && a >= 15 && a <= 24;
    }).length;
    const adultCount = activeRecords.filter((r) => {
      const a = Number(r.age);
      return r.age !== '' && !Number.isNaN(a) && a >= 25 && a <= 59;
    }).length;
    const seniorCount = activeRecords.filter((r) => {
      const a = Number(r.age);
      return r.age !== '' && !Number.isNaN(a) && a >= 60;
    }).length;
    const maxAgeGroup = Math.max(youthCount, adultCount, seniorCount, 1);

    const unitCounts = OPERATIONAL_UNITS.map((unit, idx) => {
      const count = allActive.filter((r) => r.operationalUnit === unit).length;
      const pct =
        allActive.length > 0 ? Math.round((count / allActive.length) * 100) : 0;
      return {
        unit,
        count,
        pct,
        color: CHART_COLORS[idx % CHART_COLORS.length],
      };
    });
    const maxUnitCount = Math.max(...unitCounts.map((u) => u.count), 1);

    const vulnCounts = VULNERABILITY_OPTIONS.map((label) => ({
      label,
      count: activeRecords.filter((r) => r.vulnerabilities.includes(label)).length,
    }));
    const sortedVulns = [...vulnCounts].sort((a, b) => b.count - a.count);
    const maxVuln = Math.max(...vulnCounts.map((v) => v.count), 1);

    const occupationCounts = OCCUPATION_CATEGORIES.map((cat, idx) => ({
      cat,
      count: activeRecords.filter((r) => r.interestedOccupationCategory === cat)
        .length,
      color: CHART_COLORS[idx % CHART_COLORS.length],
    }));
    const maxOcc = Math.max(...occupationCounts.map((o) => o.count), 1);

    const careerNeedCounts = CAREER_NEED_OPTIONS.map((need, idx) => ({
      need,
      count: activeRecords.filter((r) => r.careerDevelopmentNeeds.includes(need))
        .length,
      color: CHART_COLORS[(idx + 2) % CHART_COLORS.length],
    }));
    const maxCareerNeed = Math.max(...careerNeedCounts.map((n) => n.count), 1);

    const readinessCounts = READINESS_LEVELS.map((level) => {
      const count = activeRecords.filter((r) => r.readinessLevel === level).length;
      const pct = total > 0 ? Math.round((count / total) * 100) : 0;
      return { level, count, pct };
    });

    const mentorMap = new Map<string, number>();
    const partnerMap = new Map<string, number>();
    activeRecords.forEach((r) => {
      const m = r.mentorName.trim();
      if (m) mentorMap.set(m, (mentorMap.get(m) || 0) + 1);
      const householdPartners = new Set<string>();
      r.partnerAgency
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean)
        .forEach((p) => householdPartners.add(p));
      Object.values(r.onePlan).forEach((aspectItem) => {
        const partners: string[] = Array.isArray(aspectItem?.partners)
          ? aspectItem.partners
          : [];
        partners
          .map((p: string) => p.trim())
          .filter(Boolean)
          .forEach((p: string) => householdPartners.add(p));
      });
      householdPartners.forEach((p) => {
        partnerMap.set(p, (partnerMap.get(p) || 0) + 1);
      });
    });

    const mentors = Array.from(mentorMap.entries()).sort((a, b) => b[1] - a[1]);
    const partners = Array.from(partnerMap.entries()).sort((a, b) => b[1] - a[1]);

    return {
      total,
      generalCount,
      eefCount,
      maleCount,
      femaleCount,
      otherGenderCount,
      malePct,
      femalePct,
      youthCount,
      adultCount,
      seniorCount,
      maxAgeGroup,
      unitCounts,
      maxUnitCount,
      vulnCounts,
      sortedVulns,
      maxVuln,
      occupationCounts,
      maxOcc,
      careerNeedCounts,
      maxCareerNeed,
      readinessCounts,
      mentors,
      partners,
      maxMentor: Math.max(...mentors.map((x) => x[1]), 1),
      maxPartner: Math.max(...partners.map((x) => x[1]), 1),
    };
  }, [activeRecords, allActive]);

  const careerDemand = useMemo(
    () => buildCareerDemandSummary(activeRecords, allActive),
    [activeRecords, allActive]
  );

  const highlightStats = useMemo(() => {
    let incompleteCount = 0;
    let incompleteOnePlanCount = 0;
    let noCareerPlanCount = 0;
    let disabilityOrDependentCount = 0;
    let outOfSchoolYouthCount = 0;
    let childOutOrRiskCount = 0;
    let financialDeficitCount = 0;

    activeRecords.forEach((rec) => {
      const info = getRecordCompletenessAndTags(rec, allActive);
      if (info.isIncomplete) incompleteCount += 1;
      if (info.onePlanFilledCount < 7) incompleteOnePlanCount += 1;
      if (!info.hasCareerPlan) noCareerPlanCount += 1;
      if (info.isDisabilityOrDependent) disabilityOrDependentCount += 1;
      if (info.isOutOfSchoolYouth) outOfSchoolYouthCount += 1;
      if (info.hasChildOutOrRisk) childOutOrRiskCount += 1;
      if (info.isFinancialDeficit) financialDeficitCount += 1;
    });

    return {
      incompleteCount,
      incompleteOnePlanCount,
      noCareerPlanCount,
      disabilityOrDependentCount,
      outOfSchoolYouthCount,
      childOutOrRiskCount,
      financialDeficitCount,
    };
  }, [activeRecords, allActive]);

  // SVG Donut math for Gender
  const donutRadius = 38;
  const donutCirc = 2 * Math.PI * donutRadius;
  const maleArc =
    stats.total > 0 ? (stats.maleCount / stats.total) * donutCirc : 0;
  const femaleArc =
    stats.total > 0 ? (stats.femaleCount / stats.total) * donutCirc : 0;
  const otherGenderArc =
    stats.total > 0 ? (stats.otherGenderCount / stats.total) * donutCirc : 0;

  // SVG Donut math for Readiness
  const readyCount =
    stats.readinessCounts.find((r) => r.level === 'พร้อม')?.count || 0;
  const upgradeCount =
    stats.readinessCounts.find((r) => r.level === 'ยกระดับ')?.count || 0;
  const notReadyCount =
    stats.readinessCounts.find((r) => r.level === 'ไม่พร้อม')?.count || 0;
  const notReadyArc =
    stats.total > 0 ? (notReadyCount / stats.total) * donutCirc : 0;
  const readyArc =
    stats.total > 0 ? (readyCount / stats.total) * donutCirc : 0;
  const upgradeArc =
    stats.total > 0 ? (upgradeCount / stats.total) * donutCirc : 0;

  const readyPlusUpgrade = readyCount + upgradeCount;
  const readyPlusUpgradePct =
    stats.total > 0 ? Math.round((readyPlusUpgrade / stats.total) * 100) : 0;

  // Career summary bar scaling
  const maxOccGroupCount = Math.max(
    ...careerDemand.occupationGroups.map((g) =>
      Math.max(g.personCount, g.householdCount)
    ),
    1
  );
  const maxNeedGroupCount = Math.max(
    ...careerDemand.developmentNeedGroups.map((g) =>
      Math.max(g.personCount, g.householdCount)
    ),
    1
  );

  const activeVulnList = showAllVulns
    ? stats.sortedVulns
    : stats.sortedVulns.filter((v) => v.count > 0).length > 0
      ? stats.sortedVulns.filter((v) => v.count > 0)
      : stats.sortedVulns.slice(0, 8);

  if (allActive.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-xl bg-teal-50 text-[#0D5C63]">
          <Users className="h-7 w-7" />
        </div>
        <h2 className="mt-4 text-xl font-semibold text-slate-900">
          ยังไม่มีข้อมูลแบบสำรวจในระบบ
        </h2>
        <p className="mx-auto mt-2 max-w-lg text-sm text-slate-600">
          เริ่มต้นบันทึกข้อมูลผู้ร่วมเรียนรู้และสถานการณ์ครัวเรือน 7 ด้าน (One Plan)
          สำหรับพื้นที่อำเภอสะเดา จังหวัดสงขลา หรือเชื่อมต่อ Google Sheets
          เพื่อดึงข้อมูลที่มีอยู่แล้ว
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onCreateNew}
            className="inline-flex items-center gap-2 rounded-lg bg-[#0D5C63] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#094349] cursor-pointer"
          >
            <FilePlus2 className="h-4 w-4" />
            บันทึกแบบสำรวจรายแรก
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 print-container">
      {/* Header Banner & Interactive Display Controls */}
      <div className="rounded-xl border border-teal-300 bg-gradient-to-r from-[#CBECE2] via-[#E1D8FB] to-[#CCE3FC] p-5 space-y-4 shadow-xs">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-800">
              <span>กองทุนเพื่อความเสมอภาคทางการศึกษา (กสศ.)</span>
              <span aria-hidden="true">·</span>
              <span>อำเภอสะเดา จังหวัดสงขลา</span>
              <span aria-hidden="true">·</span>
              <span>คลิกข้อมูลหรือชาร์จเพื่อเปิดดูแหล่งข้อมูลหลักได้ทันที</span>
            </div>
            <h1 className="mt-1 text-xl font-bold text-slate-950 sm:text-2xl">
              Dashboard ภาพรวมผู้ร่วมเรียนรู้และแผนพัฒนาอาชีพ
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2 no-print">
            {/* Display Mode Toggle: Chart vs Table */}
            <div className="inline-flex rounded-lg border border-teal-300 bg-white p-0.5">
              <button
                type="button"
                onClick={() => setDisplayMode('chart')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  displayMode === 'chart'
                    ? 'bg-teal-600 text-white'
                    : 'text-slate-700 hover:bg-teal-50 hover:text-teal-900'
                }`}
              >
                <BarChart3 className="h-3.5 w-3.5" />
                มุมมองชาร์จ
              </button>
              <button
                type="button"
                onClick={() => setDisplayMode('table')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  displayMode === 'table'
                    ? 'bg-violet-600 text-white'
                    : 'text-slate-700 hover:bg-violet-50 hover:text-violet-900'
                }`}
              >
                <Table2 className="h-3.5 w-3.5" />
                มุมมองตาราง
              </button>
            </div>

            <button
              type="button"
              onClick={onOpenOnePlan}
              className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-300 bg-[#DFD7FE] px-3.5 py-2 text-xs sm:text-sm font-semibold text-indigo-950 hover:bg-[#CFC4FD] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <CheckSquare className="h-4 w-4 text-indigo-800" />
              รายงาน One Plan
            </button>

            <button
              type="button"
              onClick={onExportExcel}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-[#C6EED8] px-3.5 py-2 text-xs sm:text-sm font-semibold text-emerald-950 hover:bg-[#B2E6CA] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="h-4 w-4 text-emerald-800" />
              ส่งออก Excel
            </button>

            <button
              type="button"
              onClick={onPrintPDF}
              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-teal-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Printer className="h-4 w-4" />
              พิมพ์ PDF
            </button>
          </div>
        </div>

        {/* Interactive Area Filter Strip */}
        <div className="flex flex-wrap items-center gap-1.5 border-t border-teal-300/70 pt-3 no-print">
          <span className="mr-1 text-xs font-bold text-slate-900">
            กรองภาพรวมพื้นที่:
          </span>
          <button
            type="button"
            onClick={() => onSelectUnit('ทั้งหมด')}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              selectedUnit === 'ทั้งหมด'
                ? 'bg-teal-700 text-white'
                : 'border border-teal-300 bg-white text-slate-800 hover:bg-teal-50'
            }`}
          >
            ทุกพื้นที่ ({allActive.length})
          </button>
          {OPERATIONAL_UNITS.map((unit) => {
            const count = allActive.filter((r) => r.operationalUnit === unit).length;
            const active = selectedUnit === unit;
            return (
              <button
                key={unit}
                type="button"
                onClick={() => onSelectUnit(active ? 'ทั้งหมด' : unit)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums ${
                  active
                    ? 'bg-sky-700 text-white'
                    : 'border border-sky-300 bg-white text-slate-800 hover:bg-sky-50'
                }`}
              >
                {unit} ({count})
              </button>
            );
          })}
        </div>
      </div>

      {/* Top 4 Pastel Clickable KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <button
          type="button"
          onClick={() => onDrillToList({ unitFilter: selectedUnit })}
          className="group relative overflow-hidden rounded-xl border border-teal-300 bg-[#C8EFE4] p-4 text-left shadow-xs transition-colors hover:border-teal-500 hover:bg-[#B8E7DA] cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-teal-950">
              ผู้ร่วมเรียนรู้ทั้งหมด
            </span>
            <ArrowUpRight className="h-4 w-4 text-teal-800 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-3xl font-bold text-teal-950 tabular-nums">
              {stats.total}
            </span>
            <span className="text-sm font-semibold text-teal-900">คน</span>
          </div>
          <p className="mt-1.5 text-xs font-medium text-teal-950/85 tabular-nums">
            ด้อยโอกาส {stats.generalCount} · ทุนเสมอภาค กสศ. {stats.eefCount}
          </p>
        </button>

        <button
          type="button"
          onClick={() =>
            onDrillToHouseholds({ unitFilter: selectedUnit, typeFilter: 'ALL' })
          }
          className="group relative overflow-hidden rounded-xl border border-sky-300 bg-[#CCE5FD] p-4 text-left shadow-xs transition-colors hover:border-sky-500 hover:bg-[#BCDDFB] cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-sky-950">
              จำนวนครัวเรือนในระบบ
            </span>
            <ArrowUpRight className="h-4 w-4 text-sky-800 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-3xl font-bold text-sky-950 tabular-nums">
              {householdStats.totalHouseholds}
            </span>
            <span className="text-sm font-semibold text-sky-900">ครัวเรือน</span>
          </div>
          <p className="mt-1.5 text-xs font-medium text-sky-950/85 tabular-nums">
            เชื่อมโยงคู่ {householdStats.linkedPairs} คู่ · สมาชิกรวม{' '}
            {householdStats.totalFamilyMembers} คน
          </p>
        </button>

        <button
          type="button"
          onClick={() =>
            onDrillToList({
              unitFilter: selectedUnit,
              readinessFilter: readyCount >= upgradeCount ? 'พร้อม' : 'ยกระดับ',
            })
          }
          className="group relative overflow-hidden rounded-xl border border-emerald-300 bg-[#CCEFD5] p-4 text-left shadow-xs transition-colors hover:border-emerald-500 hover:bg-[#BCE7C7] cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-emerald-950">
              พร้อมพัฒนาและยกระดับอาชีพ
            </span>
            <ArrowUpRight className="h-4 w-4 text-emerald-800 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-3xl font-bold text-emerald-950 tabular-nums">
              {readyPlusUpgrade}
            </span>
            <span className="text-sm font-semibold text-emerald-900">
              คน ({readyPlusUpgradePct}%)
            </span>
          </div>
          <p className="mt-1.5 text-xs font-medium text-emerald-950/85 tabular-nums">
            กลุ่มพร้อม {readyCount} · ยกระดับ {upgradeCount} · ไม่พร้อม {notReadyCount}
          </p>
        </button>

        <button
          type="button"
          onClick={() =>
            onDrillToCareerPlan({ mode: 'analytics', unitFilter: selectedUnit })
          }
          className="group relative overflow-hidden rounded-xl border border-violet-300 bg-[#DFD7FC] p-4 text-left shadow-xs transition-colors hover:border-violet-500 hover:bg-[#D2C7FB] cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-violet-950">
              จัดทำแผนพัฒนาอาชีพแล้ว
            </span>
            <ArrowUpRight className="h-4 w-4 text-violet-800 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-3xl font-bold text-violet-950 tabular-nums">
              {careerDemand.careerPlanPersonCount}
            </span>
            <span className="text-sm font-semibold text-violet-900">
              คน / {careerDemand.careerPlanHouseholdCount} ครัวเรือน
            </span>
          </div>
          <p className="mt-1.5 text-xs font-medium text-violet-950/85 tabular-nums">
            เลือกอาชีพเป้าหมาย {careerDemand.totalOccupationSelections} รายการ
          </p>
        </button>
      </div>

      {/* Main Analytics Row 1: Learners (Pastel Rose), Areas (Pastel Sky), Readiness (Pastel Buttercream) */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12 items-stretch">
        {/* ผู้ร่วมเรียนรู้และกลุ่มเป้าหมาย */}
        <section className="flex flex-col justify-between rounded-xl border border-rose-300 bg-[#FADCE5] p-5 shadow-xs xl:col-span-5">
          <div>
            <div className="flex items-center justify-between border-b border-rose-300/70 pb-3">
              <h2 className="flex items-center gap-2 text-base font-bold text-rose-950">
                <Users className="h-4 w-4 text-rose-700" />
                ผู้ร่วมเรียนรู้และกลุ่มเป้าหมาย
              </h2>
              <button
                type="button"
                onClick={() => onDrillToList({ unitFilter: selectedUnit })}
                className="inline-flex items-center gap-1 text-xs font-bold text-rose-900 hover:underline whitespace-nowrap cursor-pointer"
              >
                ดูรายชื่อทั้งหมด
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Target Group Interactive Split */}
            <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                onClick={() =>
                  onDrillToList({
                    unitFilter: selectedUnit,
                    groupFilter: 'general_underprivileged',
                  })
                }
                className="group flex items-center justify-between rounded-lg border border-teal-300 bg-[#D0F3E8] px-3.5 py-2.5 text-left transition-colors hover:border-teal-500 hover:bg-[#BFECE0] cursor-pointer"
              >
                <div className="min-w-0">
                  <span className="block truncate text-xs font-bold text-teal-950">
                    {TARGET_GROUP_SHORT_LABELS.general_underprivileged}
                  </span>
                  <span className="text-[11px] font-medium text-teal-800">คลิกเพื่อกรองรายชื่อ</span>
                </div>
                <span className="ml-2 font-mono text-lg font-bold text-teal-950 tabular-nums shrink-0">
                  {stats.generalCount}
                </span>
              </button>

              <button
                type="button"
                onClick={() =>
                  onDrillToList({
                    unitFilter: selectedUnit,
                    groupFilter: 'eef_scholarship_household',
                  })
                }
                className="group flex items-center justify-between rounded-lg border border-indigo-300 bg-[#DBDDFD] px-3.5 py-2.5 text-left transition-colors hover:border-indigo-500 hover:bg-[#CCD0FC] cursor-pointer"
              >
                <div className="min-w-0">
                  <span className="block truncate text-xs font-bold text-indigo-950">
                    {TARGET_GROUP_SHORT_LABELS.eef_scholarship_household}
                  </span>
                  <span className="text-[11px] font-medium text-indigo-800">คลิกเพื่อกรองรายชื่อ</span>
                </div>
                <span className="ml-2 font-mono text-lg font-bold text-indigo-950 tabular-nums shrink-0">
                  {stats.eefCount}
                </span>
              </button>
            </div>

            {displayMode === 'chart' ? (
              <div className="mt-4 grid grid-cols-1 gap-4 border-t border-rose-300/70 pt-4 sm:grid-cols-2">
                {/* Gender Donut + Clickable Legend */}
                <div className="rounded-lg border border-rose-200 bg-white/95 p-3">
                  <p className="text-xs font-bold text-rose-950">
                    สัดส่วนเพศ (คลิกเพื่อค้นหา)
                  </p>
                  <div className="mt-2.5 flex items-center gap-3">
                    <svg
                      viewBox="0 0 100 100"
                      className="h-24 w-24 shrink-0 -rotate-90"
                    >
                      <circle
                        cx="50"
                        cy="50"
                        r={donutRadius}
                        fill="transparent"
                        stroke="#FDECEF"
                        strokeWidth="15"
                      />
                      <circle
                        cx="50"
                        cy="50"
                        r={donutRadius}
                        fill="transparent"
                        stroke="#60A5FA"
                        strokeWidth="15"
                        strokeDasharray={`${maleArc} ${donutCirc}`}
                      />
                      <circle
                        cx="50"
                        cy="50"
                        r={donutRadius}
                        fill="transparent"
                        stroke="#F472B6"
                        strokeWidth="15"
                        strokeDasharray={`${femaleArc} ${donutCirc}`}
                        strokeDashoffset={-maleArc}
                      />
                      {otherGenderArc > 0 && (
                        <circle
                          cx="50"
                          cy="50"
                          r={donutRadius}
                          fill="transparent"
                          stroke="#A78BFA"
                          strokeWidth="15"
                          strokeDasharray={`${otherGenderArc} ${donutCirc}`}
                          strokeDashoffset={-(maleArc + femaleArc)}
                        />
                      )}
                    </svg>
                    <div className="flex-1 space-y-1.5 text-xs">
                      <button
                        type="button"
                        onClick={() =>
                          onDrillToList({
                            unitFilter: selectedUnit,
                            genderFilter: 'ชาย',
                          })
                        }
                        className="flex w-full items-center justify-between rounded-md px-2 py-1 hover:bg-[#EAF4FF] cursor-pointer"
                      >
                        <span className="flex items-center gap-1.5 font-medium text-slate-800">
                          <span className="h-2.5 w-2.5 rounded-xs bg-[#60A5FA]" />
                          ชาย
                        </span>
                        <span className="font-mono font-bold text-slate-950 tabular-nums">
                          {stats.maleCount} ({stats.malePct}%)
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onDrillToList({
                            unitFilter: selectedUnit,
                            genderFilter: 'หญิง',
                          })
                        }
                        className="flex w-full items-center justify-between rounded-md px-2 py-1 hover:bg-[#FFEBF2] cursor-pointer"
                      >
                        <span className="flex items-center gap-1.5 font-medium text-slate-800">
                          <span className="h-2.5 w-2.5 rounded-xs bg-[#F472B6]" />
                          หญิง
                        </span>
                        <span className="font-mono font-bold text-slate-950 tabular-nums">
                          {stats.femaleCount} ({stats.femalePct}%)
                        </span>
                      </button>
                      {stats.otherGenderCount > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            onDrillToList({
                              unitFilter: selectedUnit,
                              genderFilter: 'ไม่ระบุ',
                            })
                          }
                          className="flex w-full items-center justify-between rounded-md px-2 py-1 hover:bg-[#F3EEFF] cursor-pointer"
                        >
                          <span className="flex items-center gap-1.5 font-medium text-slate-700">
                            <span className="h-2.5 w-2.5 rounded-xs bg-[#A78BFA]" />
                            ไม่ระบุ
                          </span>
                          <span className="font-mono font-bold text-slate-950 tabular-nums">
                            {stats.otherGenderCount} คน
                          </span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Age Group Colorful Bar Chart */}
                <div className="rounded-lg border border-rose-200 bg-white/95 p-3">
                  <p className="text-xs font-bold text-rose-950">
                    ช่วงอายุ (คลิกเพื่อดูรายชื่อ)
                  </p>
                  <div className="mt-2.5 flex h-28 items-end justify-between gap-2.5 rounded-lg bg-[#FCEFF4] px-3 pt-4 pb-2">
                    {[
                      {
                        key: '15-24' as const,
                        sub: '15-24 ปี',
                        val: stats.youthCount,
                        color: 'bg-[#60A5FA] group-hover:bg-[#3B82F6]',
                      },
                      {
                        key: '25-59' as const,
                        sub: '25-59 ปี',
                        val: stats.adultCount,
                        color: 'bg-[#34D399] group-hover:bg-[#10B981]',
                      },
                      {
                        key: '60+' as const,
                        sub: '60+ ปี',
                        val: stats.seniorCount,
                        color: 'bg-[#A78BFA] group-hover:bg-[#8B5CF6]',
                      },
                    ].map((item) => {
                      const pct = Math.max(
                        12,
                        Math.round((item.val / stats.maxAgeGroup) * 100)
                      );
                      return (
                        <button
                          key={item.key}
                          type="button"
                          onClick={() =>
                            onDrillToList({
                              unitFilter: selectedUnit,
                              ageGroupFilter: item.key,
                            })
                          }
                          className="group flex flex-1 flex-col items-center cursor-pointer"
                        >
                          <span className="font-mono text-xs font-bold text-slate-950 tabular-nums">
                            {item.val}
                          </span>
                          <div className="mt-1 flex h-14 w-full items-end">
                            <div
                              className={`w-full rounded-t-md transition-colors ${item.color}`}
                              style={{ height: `${item.val === 0 ? 6 : pct}%` }}
                            />
                          </div>
                          <span className="mt-1.5 text-[11px] font-semibold text-slate-700 group-hover:text-slate-950">
                            {item.sub}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            ) : (
              /* Table Mode for Gender & Age */
              <div className="mt-4 overflow-hidden rounded-lg border border-rose-300 bg-white">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F7C6D5] text-rose-950">
                    <tr>
                      <th className="px-3 py-2 font-bold">ข้อมูลจำแนก</th>
                      <th className="px-3 py-2 text-right font-bold">จำนวน</th>
                      <th className="px-3 py-2 text-right font-bold">สัดส่วน</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-rose-100">
                    {[
                      {
                        label: 'เพศชาย',
                        count: stats.maleCount,
                        pct: `${stats.malePct}%`,
                        onClick: () =>
                          onDrillToList({ unitFilter: selectedUnit, genderFilter: 'ชาย' }),
                      },
                      {
                        label: 'เพศหญิง',
                        count: stats.femaleCount,
                        pct: `${stats.femalePct}%`,
                        onClick: () =>
                          onDrillToList({ unitFilter: selectedUnit, genderFilter: 'หญิง' }),
                      },
                      {
                        label: 'ช่วงอายุ 15-24 ปี (วัยรุ่น)',
                        count: stats.youthCount,
                        pct:
                          stats.total > 0
                            ? `${Math.round((stats.youthCount / stats.total) * 100)}%`
                            : '0%',
                        onClick: () =>
                          onDrillToList({
                            unitFilter: selectedUnit,
                            ageGroupFilter: '15-24',
                          }),
                      },
                      {
                        label: 'ช่วงอายุ 25-59 ปี (ผู้ใหญ่)',
                        count: stats.adultCount,
                        pct:
                          stats.total > 0
                            ? `${Math.round((stats.adultCount / stats.total) * 100)}%`
                            : '0%',
                        onClick: () =>
                          onDrillToList({
                            unitFilter: selectedUnit,
                            ageGroupFilter: '25-59',
                          }),
                      },
                      {
                        label: 'ช่วงอายุ 60 ปีขึ้นไป (ผู้สูงอายุ)',
                        count: stats.seniorCount,
                        pct:
                          stats.total > 0
                            ? `${Math.round((stats.seniorCount / stats.total) * 100)}%`
                            : '0%',
                        onClick: () =>
                          onDrillToList({
                            unitFilter: selectedUnit,
                            ageGroupFilter: '60+',
                          }),
                      },
                    ].map((row) => (
                      <tr
                        key={row.label}
                        onClick={row.onClick}
                        className="cursor-pointer hover:bg-[#FCEFF4]"
                      >
                        <td className="px-3 py-2 font-medium text-slate-800">
                          {row.label}
                        </td>
                        <td className="px-3 py-2 text-right font-mono font-bold text-rose-900 tabular-nums">
                          {row.count} คน
                        </td>
                        <td className="px-3 py-2 text-right font-mono text-slate-700 tabular-nums">
                          {row.pct}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-rose-300/70 pt-3 text-xs font-medium text-rose-950/90 tabular-nums">
            <span>
              รวม{' '}
              <button
                type="button"
                onClick={() => onDrillToHouseholds({ unitFilter: selectedUnit })}
                className="font-bold text-rose-950 underline hover:text-rose-800 cursor-pointer"
              >
                {householdStats.totalHouseholds} ครัวเรือน
              </button>
              <span className="mx-1.5" aria-hidden="true">
                ·
              </span>
              สมาชิกในบ้านรวม{' '}
              <strong className="text-slate-950">
                {householdStats.totalFamilyMembers} คน
              </strong>
            </span>
          </div>
        </section>

        {/* พื้นที่ดำเนินงาน (Pastel Sky Blue) */}
        <section className="flex flex-col justify-between rounded-xl border border-sky-300 bg-[#D0E7FD] p-5 shadow-xs xl:col-span-3">
          <div>
            <div className="flex items-center justify-between border-b border-sky-300/80 pb-3">
              <h2 className="flex items-center gap-2 text-base font-bold text-sky-950">
                <MapPin className="h-4 w-4 text-sky-700" />
                พื้นที่ดำเนินงาน
              </h2>
              <span className="text-xs font-semibold text-sky-900">อ.สะเดา จ.สงขลา</span>
            </div>

            {displayMode === 'chart' ? (
              <div className="mt-4 space-y-3">
                {stats.unitCounts.map((item) => {
                  const widthPct =
                    item.count === 0
                      ? 4
                      : Math.max(12, Math.round((item.count / stats.maxUnitCount) * 100));
                  const isHighlighted = selectedUnit === item.unit;
                  return (
                    <button
                      key={item.unit}
                      type="button"
                      onClick={() => onDrillToList({ unitFilter: item.unit })}
                      className={`group w-full rounded-lg border p-2.5 text-left transition-colors cursor-pointer ${
                        isHighlighted
                          ? 'border-sky-600 bg-[#BFE0FE]'
                          : 'border-sky-200 bg-white/95 hover:border-sky-400 hover:bg-white'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-slate-900 group-hover:text-sky-950">
                          {item.unit}
                        </span>
                        <span className="font-mono font-bold text-sky-950 tabular-nums">
                          {item.count} คน ({item.pct}%)
                        </span>
                      </div>
                      <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-sky-100">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{
                            width: `${widthPct}%`,
                            backgroundColor: item.color,
                          }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="mt-4 overflow-hidden rounded-lg border border-sky-300 bg-white">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#BEDCFD] text-sky-950">
                    <tr>
                      <th className="px-3 py-2 font-bold">พื้นที่</th>
                      <th className="px-3 py-2 text-right font-bold">จำนวน</th>
                      <th className="px-3 py-2 text-right font-bold">ร้อยละ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-sky-100">
                    {stats.unitCounts.map(({ unit, count, pct }) => (
                      <tr
                        key={unit}
                        onClick={() => onDrillToList({ unitFilter: unit })}
                        className="cursor-pointer hover:bg-[#EAF4FE] text-slate-800"
                      >
                        <td className="px-3 py-2.5 font-semibold text-slate-950">
                          {unit}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono font-bold text-sky-900 tabular-nums">
                          {count} คน
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono text-slate-700 tabular-nums">
                          {pct}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <p className="mt-4 border-t border-sky-300/80 pt-3 text-xs font-medium text-sky-950/85">
            คลิกชื่อพื้นที่เพื่อเปิดรายชื่อผู้ร่วมเรียนรู้ในพื้นที่นั้น
          </p>
        </section>

        {/* ความพร้อมของผู้ร่วมเรียนรู้ (Pastel Buttercream Amber) */}
        <section className="flex flex-col justify-between rounded-xl border border-amber-300 bg-[#FCE6BC] p-5 shadow-xs xl:col-span-4">
          <div>
            <div className="flex items-center justify-between border-b border-amber-300/80 pb-3">
              <h2 className="flex items-center gap-2 text-base font-bold text-amber-950">
                <UserCheck className="h-4 w-4 text-amber-700" />
                ระดับความพร้อมของผู้ร่วมเรียนรู้
              </h2>
              <span className="text-xs font-semibold text-amber-950 tabular-nums">
                รวม {stats.total} คน
              </span>
            </div>

            {displayMode === 'chart' ? (
              <div className="mt-4 space-y-4">
                {/* Donut + Proportional Breakdown */}
                <div className="flex items-center gap-4 rounded-xl border border-amber-200 bg-white/95 p-3.5">
                  <svg
                    viewBox="0 0 100 100"
                    className="h-24 w-24 shrink-0 -rotate-90"
                  >
                    <circle
                      cx="50"
                      cy="50"
                      r={donutRadius}
                      fill="transparent"
                      stroke="#FEF3C7"
                      strokeWidth="15"
                    />
                    <circle
                      cx="50"
                      cy="50"
                      r={donutRadius}
                      fill="transparent"
                      stroke="#FB7185"
                      strokeWidth="15"
                      strokeDasharray={`${notReadyArc} ${donutCirc}`}
                    />
                    <circle
                      cx="50"
                      cy="50"
                      r={donutRadius}
                      fill="transparent"
                      stroke="#FBBF24"
                      strokeWidth="15"
                      strokeDasharray={`${readyArc} ${donutCirc}`}
                      strokeDashoffset={-notReadyArc}
                    />
                    <circle
                      cx="50"
                      cy="50"
                      r={donutRadius}
                      fill="transparent"
                      stroke="#34D399"
                      strokeWidth="15"
                      strokeDasharray={`${upgradeArc} ${donutCirc}`}
                      strokeDashoffset={-(notReadyArc + readyArc)}
                    />
                  </svg>

                  <div className="flex-1 space-y-2 text-xs">
                    {stats.readinessCounts.map(({ level, count, pct }) => {
                      const dotColor =
                        level === 'ไม่พร้อม'
                          ? 'bg-[#FB7185]'
                          : level === 'พร้อม'
                            ? 'bg-[#FBBF24]'
                            : 'bg-[#34D399]';
                      return (
                        <button
                          key={level}
                          type="button"
                          onClick={() =>
                            onDrillToList({
                              unitFilter: selectedUnit,
                              readinessFilter: level,
                            })
                          }
                          className="flex w-full items-center justify-between rounded-md px-2 py-1 hover:bg-[#FFF5DF] cursor-pointer"
                        >
                          <span className="flex items-center gap-2 font-medium text-slate-700">
                            <span className={`h-2.5 w-2.5 rounded-xs ${dotColor}`} />
                            กลุ่ม{level}
                          </span>
                          <span className="font-mono font-bold text-slate-900 tabular-nums">
                            {count} ({pct}%)
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 3 Clickable Pastel Tiles */}
                <div className="grid grid-cols-3 gap-2.5">
                  {stats.readinessCounts.map(({ level, count, pct }) => {
                    const styleMap: Record<
                      string,
                      { border: string; bg: string; text: string; num: string }
                    > = {
                      ไม่พร้อม: {
                        border: 'border-rose-300 hover:border-rose-500',
                        bg: 'bg-[#FAD4DE]',
                        text: 'text-rose-950',
                        num: 'text-rose-950',
                      },
                      พร้อม: {
                        border: 'border-amber-300 hover:border-amber-500',
                        bg: 'bg-[#FDE09E]',
                        text: 'text-amber-950',
                        num: 'text-amber-950',
                      },
                      ยกระดับ: {
                        border: 'border-emerald-300 hover:border-emerald-500',
                        bg: 'bg-[#C7EEDB]',
                        text: 'text-emerald-950',
                        num: 'text-emerald-950',
                      },
                    };
                    const st = styleMap[level];
                    return (
                      <button
                        key={level}
                        type="button"
                        onClick={() =>
                          onDrillToList({
                            unitFilter: selectedUnit,
                            readinessFilter: level,
                          })
                        }
                        className={`flex flex-col items-center justify-center rounded-xl border ${st.border} ${st.bg} px-2 py-3.5 text-center transition-colors cursor-pointer`}
                      >
                        <span className={`text-xs font-bold ${st.text}`}>
                          กลุ่ม{level}
                        </span>
                        <span
                          className={`mt-1 font-mono text-2xl font-bold ${st.num} tabular-nums`}
                        >
                          {count}
                        </span>
                        <span className="text-[11px] font-medium text-slate-800 tabular-nums">
                          {pct}%
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="mt-4 overflow-hidden rounded-lg border border-amber-300 bg-white">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#FAD89A] text-amber-950">
                    <tr>
                      <th className="px-3 py-2 font-bold">ระดับความพร้อม</th>
                      <th className="px-3 py-2 text-right font-bold">จำนวน</th>
                      <th className="px-3 py-2 text-right font-bold">สัดส่วน</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-amber-100">
                    {stats.readinessCounts.map(({ level, count, pct }) => (
                      <tr
                        key={level}
                        onClick={() =>
                          onDrillToList({
                            unitFilter: selectedUnit,
                            readinessFilter: level,
                          })
                        }
                        className="cursor-pointer hover:bg-[#FCEEC9]"
                      >
                        <td className="px-3 py-2.5 font-semibold text-slate-900">
                          กลุ่ม{level}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono font-bold text-amber-950 tabular-nums">
                          {count} คน
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono text-slate-700 tabular-nums">
                          {pct}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <p className="mt-4 border-t border-amber-300/80 pt-3 text-xs font-medium text-amber-950/85">
            คลิกที่ระดับความพร้อมเพื่อเปิดรายชื่อกลุ่มนั้นโดยตรง
          </p>
        </section>
      </div>

      {/* Main Analytics Row 2: Vulnerabilities (Peach), Basic Career Needs (Mint), Mentors (Periwinkle) & Partners (Sage) */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12 items-stretch">
        {/* ลักษณะความเปราะบางและการด้อยโอกาส (Pastel Peach Coral) */}
        <section className="flex flex-col justify-between rounded-xl border border-orange-300 bg-[#FADCD0] p-5 shadow-xs xl:col-span-5">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-orange-300/80 pb-3">
              <h2 className="text-base font-bold text-orange-950">
                ลักษณะความเปราะบางและการด้อยโอกาส
              </h2>
              {displayMode === 'chart' && (
                <button
                  type="button"
                  onClick={() => setShowAllVulns((p) => !p)}
                  className="text-xs font-bold text-orange-900 hover:underline no-print cursor-pointer"
                >
                  {showAllVulns ? 'ย่อเฉพาะที่พบ' : 'แสดงครบ 16 ด้าน'}
                </button>
              )}
            </div>

            {displayMode === 'chart' ? (
              <div className="mt-3.5 space-y-2 max-h-80 overflow-y-auto pr-1 print:max-h-none print:overflow-visible">
                {activeVulnList.map((v, idx) => {
                  const pct =
                    v.count === 0
                      ? 0
                      : Math.max(8, Math.round((v.count / stats.maxVuln) * 100));
                  const barColor = VULN_BAR_COLORS[idx % VULN_BAR_COLORS.length];
                  return (
                    <button
                      key={v.label}
                      type="button"
                      onClick={() =>
                        onDrillToList({
                          unitFilter: selectedUnit,
                          vulnFilter: v.label,
                        })
                      }
                      className="group w-full rounded-lg border border-orange-200 bg-white/95 px-2.5 py-2 text-left transition-colors hover:border-orange-400 hover:bg-white cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="truncate font-semibold text-slate-900 group-hover:text-orange-950">
                          {v.label}
                        </span>
                        <span
                          className={`shrink-0 font-mono font-bold tabular-nums ${
                            v.count > 0 ? 'text-orange-950' : 'text-slate-400'
                          }`}
                        >
                          {v.count} คน
                        </span>
                      </div>
                      <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-orange-100">
                        <div
                          className={`h-full rounded-full ${barColor}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
                {[stats.vulnCounts.slice(0, 8), stats.vulnCounts.slice(8, 16)].map(
                  (col, colIdx) => (
                    <div
                      key={colIdx}
                      className="overflow-hidden rounded-lg border border-orange-300 bg-white"
                    >
                      <table className="w-full text-left text-xs">
                        <thead className="bg-[#F8C8B4] text-orange-950">
                          <tr>
                            <th className="px-2.5 py-1.5 font-bold">ประเภท</th>
                            <th className="px-2.5 py-1.5 text-right font-bold">
                              จำนวน
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-orange-100">
                          {col.map((v) => (
                            <tr
                              key={v.label}
                              onClick={() =>
                                onDrillToList({
                                  unitFilter: selectedUnit,
                                  vulnFilter: v.label,
                                })
                              }
                              className="cursor-pointer hover:bg-[#FCECE4]"
                            >
                              <td className="px-2.5 py-1.5 text-slate-800">
                                {v.label}
                              </td>
                              <td className="px-2.5 py-1.5 text-right font-mono font-bold text-orange-950 tabular-nums">
                                {v.count}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )
                )}
              </div>
            )}
          </div>

          <p className="mt-3 border-t border-orange-300/80 pt-2.5 text-xs font-medium text-orange-950/85">
            คลิกที่แต่ละด้านเพื่อเปิดรายชื่อผู้ที่มีความเปราะบางด้านนั้น
          </p>
        </section>

        {/* ความต้องการพัฒนาด้านอาชีพ (Pastel Mint Aqua) */}
        <section className="flex flex-col justify-between rounded-xl border border-teal-300 bg-[#C9EFE4] p-5 shadow-xs xl:col-span-4">
          <div>
            <div className="flex items-center justify-between border-b border-teal-300/80 pb-3">
              <h2 className="flex items-center gap-2 text-base font-bold text-teal-950">
                <Briefcase className="h-4 w-4 text-teal-800" />
                ความต้องการพัฒนาด้านอาชีพ
              </h2>
            </div>

            {displayMode === 'chart' ? (
              <div className="mt-4 space-y-4">
                <div className="rounded-lg border border-teal-200 bg-white/95 p-3">
                  <p className="text-xs font-bold text-teal-950">
                    ประเภทอาชีพที่สนใจ (คลิกเพื่อค้นหา)
                  </p>
                  <div className="mt-2.5 flex h-36 items-end justify-between gap-2 rounded-lg bg-[#E5F7F2] px-3 pt-4 pb-2">
                    {stats.occupationCounts.map((item) => {
                      const barHeight =
                        item.count === 0
                          ? 6
                          : Math.max(16, Math.round((item.count / stats.maxOcc) * 100));
                      return (
                        <button
                          key={item.cat}
                          type="button"
                          onClick={() =>
                            onDrillToList({
                              unitFilter: selectedUnit,
                              occFilter: item.cat,
                            })
                          }
                          className="group flex flex-1 flex-col items-center cursor-pointer"
                        >
                          <span className="font-mono text-xs font-bold text-slate-950 tabular-nums">
                            {item.count}
                          </span>
                          <div className="mt-1 flex h-20 w-full items-end">
                            <div
                              className="w-full rounded-t-md transition-opacity group-hover:opacity-85"
                              style={{
                                height: `${barHeight}%`,
                                backgroundColor: item.color,
                              }}
                            />
                          </div>
                          <span className="mt-1.5 text-[11px] font-semibold text-slate-800 group-hover:text-teal-950">
                            {item.cat}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <p className="text-xs font-bold text-teal-950">
                    ความต้องการสนับสนุนหลัก
                  </p>
                  <div className="mt-2 space-y-2">
                    {stats.careerNeedCounts.map((item) => {
                      const pct =
                        item.count === 0
                          ? 0
                          : Math.max(
                              10,
                              Math.round((item.count / stats.maxCareerNeed) * 100)
                            );
                      return (
                        <button
                          key={item.need}
                          type="button"
                          onClick={() =>
                            onDrillToList({
                              unitFilter: selectedUnit,
                              searchText: item.need,
                            })
                          }
                          className="group w-full rounded-lg border border-teal-200 bg-white/95 px-3 py-2 text-left transition-colors hover:border-teal-400 hover:bg-white cursor-pointer"
                        >
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="truncate font-semibold text-slate-800 group-hover:text-slate-950">
                              {item.need}
                            </span>
                            <span className="font-mono font-bold text-teal-950 tabular-nums shrink-0">
                              {item.count} คน
                            </span>
                          </div>
                          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-teal-100">
                            <div
                              className="h-full rounded-full"
                              style={{
                                width: `${pct}%`,
                                backgroundColor: item.color,
                              }}
                            />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            ) : (
              <div className="mt-4 space-y-4">
                <div className="overflow-hidden rounded-lg border border-teal-300 bg-white">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#B7E6D8] text-teal-950">
                      <tr>
                        <th className="px-3 py-2 font-bold">ประเภทอาชีพสนใจ</th>
                        <th className="px-3 py-2 text-right font-bold">จำนวน</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-teal-100">
                      {stats.occupationCounts.map((item) => (
                        <tr
                          key={item.cat}
                          onClick={() =>
                            onDrillToList({
                              unitFilter: selectedUnit,
                              occFilter: item.cat,
                            })
                          }
                          className="cursor-pointer hover:bg-[#E7F7F2]"
                        >
                          <td className="px-3 py-1.5 text-slate-800">{item.cat}</td>
                          <td className="px-3 py-1.5 text-right font-mono font-bold text-teal-950 tabular-nums">
                            {item.count} คน
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="overflow-hidden rounded-lg border border-teal-300 bg-white">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#B7E6D8] text-teal-950">
                      <tr>
                        <th className="px-3 py-2 font-bold">ความต้องการสนับสนุน</th>
                        <th className="px-3 py-2 text-right font-bold">จำนวน</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-teal-100">
                      {stats.careerNeedCounts.map((item) => (
                        <tr
                          key={item.need}
                          onClick={() =>
                            onDrillToList({
                              unitFilter: selectedUnit,
                              searchText: item.need,
                            })
                          }
                          className="cursor-pointer hover:bg-[#E7F7F2]"
                        >
                          <td className="px-3 py-1.5 text-slate-800">{item.need}</td>
                          <td className="px-3 py-1.5 text-right font-mono font-bold text-teal-950 tabular-nums">
                            {item.count} คน
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>

          <p className="mt-3 border-t border-teal-300/80 pt-2.5 text-xs font-medium text-teal-950/85">
            คลิกแท่งกราฟหรือหัวข้อเพื่อค้นหาผู้ร่วมเรียนรู้ที่เกี่ยวข้อง
          </p>
        </section>

        {/* พี่เลี้ยง (Pastel Periwinkle Indigo) & ภาคีหน่วยงาน (Pastel Sage Pistachio) */}
        <section className="grid grid-cols-1 gap-4 xl:col-span-3">
          <div className="rounded-xl border border-indigo-300 bg-[#DBD7FD] p-4 shadow-xs">
            <div className="flex items-center justify-between border-b border-indigo-300/80 pb-2.5">
              <h2 className="text-sm font-bold text-indigo-950">
                พี่เลี้ยงผู้ร่วมเรียนรู้
              </h2>
              <span className="font-mono text-lg font-bold text-indigo-950 tabular-nums">
                {stats.mentors.length} คน
              </span>
            </div>
            <div className="mt-2.5 max-h-36 space-y-1.5 overflow-y-auto pr-1 text-xs">
              {stats.mentors.length === 0 ? (
                <p className="py-2 font-medium text-indigo-900">ยังไม่ได้ระบุชื่อพี่เลี้ยง</p>
              ) : (
                stats.mentors.map(([name, c]) => {
                  const pct = Math.max(12, Math.round((c / stats.maxMentor) * 100));
                  return (
                    <button
                      key={name}
                      type="button"
                      onClick={() =>
                        onDrillToList({
                          unitFilter: selectedUnit,
                          searchText: name,
                        })
                      }
                      className="w-full rounded-md border border-indigo-200 bg-white/95 px-2.5 py-1.5 text-left transition-colors hover:border-indigo-400 hover:bg-white cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate font-semibold text-slate-900">
                          {name}
                        </span>
                        <span className="font-mono font-bold text-indigo-900 tabular-nums shrink-0">
                          {c} เคส
                        </span>
                      </div>
                      {displayMode === 'chart' && (
                        <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-indigo-100">
                          <div
                            className="h-full rounded-full bg-[#818CF8]"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </div>

          <div className="rounded-xl border border-emerald-300 bg-[#D3F1D3] p-4 shadow-xs">
            <div className="flex items-center justify-between border-b border-emerald-300/80 pb-2.5">
              <h2 className="flex items-center gap-1.5 text-sm font-bold text-emerald-950">
                <Building2 className="h-4 w-4 text-emerald-800" />
                ภาคีหน่วยงานเครือข่าย
              </h2>
              <span className="font-mono text-lg font-bold text-emerald-950 tabular-nums">
                {stats.partners.length} แห่ง
              </span>
            </div>
            <div className="mt-2.5 max-h-40 space-y-1.5 overflow-y-auto pr-1 text-xs">
              {stats.partners.length === 0 ? (
                <p className="py-2 font-medium text-emerald-900">ยังไม่ได้ระบุชื่อภาคีหน่วยงาน</p>
              ) : (
                stats.partners.map(([name, c]) => {
                  const pct = Math.max(12, Math.round((c / stats.maxPartner) * 100));
                  return (
                    <button
                      key={name}
                      type="button"
                      onClick={() =>
                        onDrillToList({
                          unitFilter: selectedUnit,
                          searchText: name,
                        })
                      }
                      className="w-full rounded-md border border-emerald-200 bg-white/95 px-2.5 py-1.5 text-left transition-colors hover:border-emerald-400 hover:bg-white cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate font-semibold text-slate-900">
                          {name}
                        </span>
                        <span className="font-mono font-bold text-emerald-900 tabular-nums shrink-0">
                          {c} เคส
                        </span>
                      </div>
                      {displayMode === 'chart' && (
                        <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-emerald-100">
                          <div
                            className="h-full rounded-full bg-[#34D399]"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </section>
      </div>

      {/* สรุปความต้องการด้านอาชีพ (Pastel Lilac Container + Sky & Blossom Sub-panels) */}
      <section className="rounded-xl border border-violet-300 bg-[#E5DBFC] p-5 shadow-xs">
        <div className="flex flex-col justify-between gap-3 border-b border-violet-300/80 pb-4 lg:flex-row lg:items-center">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-violet-950">
              <Sparkles className="h-4 w-4 text-violet-700" />
              สรุปความต้องการด้านอาชีพ
            </h2>
            <p className="mt-0.5 text-xs font-medium text-violet-950/85 tabular-nums">
              สรุปภาพรวมจำนวนบุคคลและจำนวนครัวเรือน (ไม่นับซ้ำคู่เชื่อมโยง)
              <span className="mx-1.5" aria-hidden="true">
                ·
              </span>
              มีแผนอาชีพแล้ว{' '}
              <strong className="text-violet-950">
                {careerDemand.careerPlanPersonCount} บุคคล
              </strong>{' '}
              /{' '}
              <strong className="text-violet-950">
                {careerDemand.careerPlanHouseholdCount} ครัวเรือน
              </strong>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 no-print">
            <button
              type="button"
              onClick={() =>
                onDrillToCareerPlan({
                  mode: 'analytics',
                  unitFilter: selectedUnit,
                })
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-violet-400 bg-white px-3 py-1.5 text-xs font-bold text-violet-950 hover:bg-violet-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Home className="h-3.5 w-3.5 text-violet-700" />
              เปิดรายละเอียดแผนพัฒนาอาชีพทั้งหมด
            </button>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-6 xl:grid-cols-2 items-stretch">
          {/* ส่วนที่ 1: หมวดหมู่อาชีพเป้าหมาย (Pastel Ice Blue) */}
          <div className="flex flex-col justify-between rounded-xl border border-sky-300 bg-[#CFE8FD] p-4">
            <div>
              <div className="flex flex-wrap items-baseline justify-between gap-2 pb-3">
                <h3 className="text-sm font-bold text-sky-950">
                  หมวดหมู่อาชีพเป้าหมาย
                </h3>
                <div className="flex items-center gap-3 text-xs text-slate-700 tabular-nums">
                  {displayMode === 'chart' && (
                    <>
                      <span className="inline-flex items-center gap-1">
                        <span className="h-2.5 w-2.5 rounded-xs bg-[#2EC4B6]" />
                        บุคคล ({careerDemand.desiredPersonCount})
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="h-2.5 w-2.5 rounded-xs bg-[#60A5FA]" />
                        ครัวเรือน ({careerDemand.desiredHouseholdCount})
                      </span>
                    </>
                  )}
                </div>
              </div>

              {displayMode === 'chart' ? (
                <div className="space-y-2.5">
                  {careerDemand.occupationGroups.map((group, idx) => {
                    const personPct =
                      group.personCount === 0
                        ? 0
                        : Math.max(
                            8,
                            Math.round((group.personCount / maxOccGroupCount) * 100)
                          );
                    const hhPct =
                      group.householdCount === 0
                        ? 0
                        : Math.max(
                            8,
                            Math.round(
                              (group.householdCount / maxOccGroupCount) * 100
                            )
                          );
                    const barHue = CHART_COLORS[idx % CHART_COLORS.length];
                    return (
                      <button
                        key={group.id}
                        type="button"
                        onClick={() =>
                          onDrillToCareerPlan({
                            mode: 'analytics',
                            unitFilter: selectedUnit,
                            categoryFilter: group.title,
                          })
                        }
                        className="group w-full rounded-lg border border-sky-200 bg-white/95 px-3 py-2 text-left transition-colors hover:border-sky-400 cursor-pointer"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="truncate font-semibold text-slate-900 group-hover:text-sky-950">
                            {group.shortTitle}
                          </span>
                          <span className="shrink-0 font-mono text-[11px] tabular-nums">
                            <strong
                              className={
                                group.personCount > 0
                                  ? 'text-teal-800'
                                  : 'text-slate-400'
                              }
                            >
                              {group.personCount} คน
                            </strong>
                            <span className="mx-1 text-slate-300">/</span>
                            <strong
                              className={
                                group.householdCount > 0
                                  ? 'text-sky-800'
                                  : 'text-slate-400'
                              }
                            >
                              {group.householdCount} ครัวเรือน
                            </strong>
                          </span>
                        </div>
                        <div className="mt-1.5 space-y-1">
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-sky-100">
                            <div
                              className="h-full rounded-full"
                              style={{
                                width: `${personPct}%`,
                                backgroundColor: barHue,
                              }}
                            />
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-sky-100">
                            <div
                              className="h-full rounded-full bg-[#60A5FA]"
                              style={{ width: `${hhPct}%` }}
                            />
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="overflow-hidden rounded-lg border border-sky-300 bg-white">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#BCDFFD] text-sky-950">
                      <tr>
                        <th className="px-3 py-2 font-bold">หมวดหมู่อาชีพเป้าหมาย</th>
                        <th className="w-24 px-3 py-2 text-right font-bold">
                          บุคคล
                        </th>
                        <th className="w-28 px-3 py-2 text-right font-bold">
                          ครัวเรือน
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-sky-100">
                      {careerDemand.occupationGroups.map((group) => (
                        <tr
                          key={group.id}
                          onClick={() =>
                            onDrillToCareerPlan({
                              mode: 'analytics',
                              unitFilter: selectedUnit,
                              categoryFilter: group.title,
                            })
                          }
                          className="cursor-pointer hover:bg-[#EAF5FF]"
                        >
                          <td className="px-3 py-2 font-medium text-slate-900">
                            {group.shortTitle}
                          </td>
                          <td
                            className={`px-3 py-2 text-right font-mono font-bold tabular-nums ${
                              group.personCount > 0 ? 'text-teal-800' : 'text-slate-400'
                            }`}
                          >
                            {group.personCount} คน
                          </td>
                          <td
                            className={`px-3 py-2 text-right font-mono font-bold tabular-nums ${
                              group.householdCount > 0
                                ? 'text-sky-800'
                                : 'text-slate-400'
                            }`}
                          >
                            {group.householdCount} ครัวเรือน
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Compact Popular Occupations Spotlight */}
            <div className="mt-4 border-t border-sky-300/80 pt-3">
              <p className="text-xs font-bold text-sky-950">
                อาชีพเป้าหมายที่ได้รับความสนใจสูงสุด
              </p>
              {careerDemand.topOccupations.length === 0 ? (
                <p className="mt-1.5 text-xs text-slate-600">
                  ยังไม่มีการเลือกอาชีพเป้าหมายในแผนพัฒนาอาชีพ
                </p>
              ) : (
                <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {careerDemand.topOccupations.map((item) => (
                    <button
                      key={`${item.category}-${item.label}`}
                      type="button"
                      onClick={() =>
                        onDrillToCareerPlan({
                          mode: 'analytics',
                          unitFilter: selectedUnit,
                          searchText: item.label,
                        })
                      }
                      className="flex items-center justify-between gap-2 rounded-lg border border-sky-300 bg-white/95 px-2.5 py-1.5 text-left text-xs transition-colors hover:border-sky-500 hover:bg-white cursor-pointer"
                    >
                      <span className="truncate font-semibold text-slate-900">
                        {item.label}
                      </span>
                      <span className="shrink-0 font-mono text-[11px] font-bold text-sky-900 tabular-nums">
                        {item.personCount} คน · {item.householdCount} ครัวเรือน
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* ส่วนที่ 2: ความต้องการพัฒนาอาชีพ ทักษะ และการสร้างรายได้ (Pastel Blossom Pink) */}
          <div className="flex flex-col justify-between rounded-xl border border-pink-300 bg-[#FADCEB] p-4">
            <div>
              <div className="flex flex-wrap items-baseline justify-between gap-2 pb-3">
                <h3 className="text-sm font-bold text-pink-950">
                  ความต้องการพัฒนาอาชีพ ทักษะ และการสร้างรายได้
                </h3>
                <div className="flex items-center gap-3 text-xs font-medium text-slate-800 tabular-nums">
                  {displayMode === 'chart' && (
                    <>
                      <span className="inline-flex items-center gap-1">
                        <span className="h-2.5 w-2.5 rounded-xs bg-[#A78BFA]" />
                        บุคคล ({careerDemand.needPersonCount})
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="h-2.5 w-2.5 rounded-xs bg-[#FBBF24]" />
                        ครัวเรือน ({careerDemand.needHouseholdCount})
                      </span>
                    </>
                  )}
                </div>
              </div>

              {displayMode === 'chart' ? (
                <div className="space-y-3">
                  {careerDemand.developmentNeedGroups.map((group, idx) => {
                    const personPct =
                      group.personCount === 0
                        ? 0
                        : Math.max(
                            8,
                            Math.round((group.personCount / maxNeedGroupCount) * 100)
                          );
                    const hhPct =
                      group.householdCount === 0
                        ? 0
                        : Math.max(
                            8,
                            Math.round(
                              (group.householdCount / maxNeedGroupCount) * 100
                            )
                          );
                    const barHue = CHART_COLORS[(idx + 4) % CHART_COLORS.length];
                    return (
                      <button
                        key={group.id}
                        type="button"
                        onClick={() =>
                          onDrillToCareerPlan({
                            mode: 'analytics',
                            unitFilter: selectedUnit,
                            categoryFilter: group.title,
                          })
                        }
                        className="group w-full rounded-lg border border-pink-200 bg-white/95 px-3 py-2.5 text-left transition-colors hover:border-pink-400 cursor-pointer"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="truncate font-semibold text-slate-900 group-hover:text-pink-950">
                            {group.shortTitle}
                          </span>
                          <span className="shrink-0 font-mono text-[11px] tabular-nums">
                            <strong
                              className={
                                group.personCount > 0
                                  ? 'text-violet-800'
                                  : 'text-slate-400'
                              }
                            >
                              {group.personCount} คน
                            </strong>
                            <span className="mx-1 text-slate-300">/</span>
                            <strong
                              className={
                                group.householdCount > 0
                                  ? 'text-amber-800'
                                  : 'text-slate-400'
                              }
                            >
                              {group.householdCount} ครัวเรือน
                            </strong>
                          </span>
                        </div>
                        <div className="mt-2 space-y-1">
                          <div className="h-2 w-full overflow-hidden rounded-full bg-pink-100">
                            <div
                              className="h-full rounded-full"
                              style={{
                                width: `${personPct}%`,
                                backgroundColor: barHue,
                              }}
                            />
                          </div>
                          <div className="h-2 w-full overflow-hidden rounded-full bg-pink-100">
                            <div
                              className="h-full rounded-full bg-[#FBBF24]"
                              style={{ width: `${hhPct}%` }}
                            />
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="overflow-hidden rounded-lg border border-pink-300 bg-white">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#F8C6DF] text-pink-950">
                      <tr>
                        <th className="px-3 py-2 font-bold">
                          ด้านความต้องการพัฒนาอาชีพและทักษะ
                        </th>
                        <th className="w-24 px-3 py-2 text-right font-bold">
                          บุคคล
                        </th>
                        <th className="w-28 px-3 py-2 text-right font-bold">
                          ครัวเรือน
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-pink-100">
                      {careerDemand.developmentNeedGroups.map((group) => (
                        <tr
                          key={group.id}
                          onClick={() =>
                            onDrillToCareerPlan({
                              mode: 'analytics',
                              unitFilter: selectedUnit,
                              categoryFilter: group.title,
                            })
                          }
                          className="cursor-pointer hover:bg-[#FDECF5]"
                        >
                          <td className="px-3 py-2.5 font-medium text-slate-900">
                            {group.shortTitle}
                          </td>
                          <td
                            className={`px-3 py-2.5 text-right font-mono font-bold tabular-nums ${
                              group.personCount > 0
                                ? 'text-violet-800'
                                : 'text-slate-400'
                            }`}
                          >
                            {group.personCount} คน
                          </td>
                          <td
                            className={`px-3 py-2.5 text-right font-mono font-bold tabular-nums ${
                              group.householdCount > 0
                                ? 'text-amber-800'
                                : 'text-slate-400'
                            }`}
                          >
                            {group.householdCount} ครัวเรือน
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Compact Top Development Needs Spotlight */}
            <div className="mt-4 border-t border-pink-300/80 pt-3">
              <p className="text-xs font-bold text-pink-950">
                ประเด็นสนับสนุนที่ต้องการมากที่สุด
              </p>
              {careerDemand.topNeeds.length === 0 ? (
                <p className="mt-1.5 text-xs text-slate-600">
                  ยังไม่มีการเลือกความต้องการพัฒนาอาชีพในแผนพัฒนาอาชีพ
                </p>
              ) : (
                <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {careerDemand.topNeeds.map((item) => (
                    <button
                      key={`${item.category}-${item.label}`}
                      type="button"
                      onClick={() =>
                        onDrillToCareerPlan({
                          mode: 'analytics',
                          unitFilter: selectedUnit,
                          searchText: item.label,
                        })
                      }
                      className="flex items-center justify-between gap-2 rounded-lg border border-pink-300 bg-white/95 px-2.5 py-1.5 text-left text-xs transition-colors hover:border-pink-500 hover:bg-white cursor-pointer"
                    >
                      <span className="truncate font-semibold text-slate-900">
                        {item.label}
                      </span>
                      <span className="shrink-0 font-mono text-[11px] font-bold text-pink-950 tabular-nums">
                        {item.personCount} คน · {item.householdCount} ครัวเรือน
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Admin Operational Section: Incomplete Data & Special Cohorts (Bottom of Dashboard) */}
      <section className="rounded-xl border border-amber-300 bg-gradient-to-r from-[#FCE7C4] via-[#FBDCE3] to-[#DEDFFD] p-5 shadow-xs no-print">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-300/80 pb-3">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-800" />
            <div>
              <h2 className="text-sm font-bold text-slate-950 sm:text-base">
                จุดสังเกตข้อมูลที่ยังไม่สมบูรณ์ &amp; กลุ่มข้อมูลเฉพาะที่ต้องติดตาม (สำหรับเจ้าหน้าที่ / Admin)
              </h2>
              <p className="text-xs font-medium text-slate-800">
                ส่วนปฏิบัติการสำหรับผู้ดูแลระบบในการตรวจสอบความครบถ้วนและติดตามรายกรณี — กดเลือกแต่ละรายการเพื่อเปิดดูรายชื่อได้ทันที
              </p>
            </div>
          </div>
          {anomalies.length > 0 && (
            <button
              type="button"
              onClick={onOpenAnomalies}
              className="shrink-0 rounded-lg border border-amber-400 bg-white px-3.5 py-1.5 text-xs font-bold text-amber-950 hover:bg-amber-100 whitespace-nowrap cursor-pointer"
            >
              ตรวจรายละเอียดแจ้งเตือน ({anomalies.length})
            </button>
          )}
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
          {/* Incomplete Data Column */}
          <div className="rounded-xl border border-amber-300 bg-white/95 p-3.5 space-y-2.5">
            <p className="text-xs font-bold text-amber-950">
              ข้อมูลที่ยังไม่สมบูรณ์ / รอเติมเต็ม
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <button
                type="button"
                onClick={() =>
                  onDrillToList({
                    unitFilter: selectedUnit,
                    specialFilter: 'INCOMPLETE_ANY',
                  })
                }
                className="flex flex-col justify-between rounded-lg border border-amber-300 bg-[#FCE0AF] p-3 text-left transition-colors hover:border-amber-500 hover:bg-[#FBD491] cursor-pointer"
              >
                <span className="text-[11px] font-bold text-amber-950">
                  ข้อมูลยังไม่ครบ/ผิดปกติ
                </span>
                <span className="mt-1 font-mono text-xl font-bold text-amber-950 tabular-nums">
                  {highlightStats.incompleteCount} คน
                </span>
              </button>

              <button
                type="button"
                onClick={() =>
                  onDrillToList({
                    unitFilter: selectedUnit,
                    specialFilter: 'INCOMPLETE_ONEPLAN',
                  })
                }
                className="flex flex-col justify-between rounded-lg border border-rose-300 bg-[#FAD5DD] p-3 text-left transition-colors hover:border-rose-500 hover:bg-[#F8C2CE] cursor-pointer"
              >
                <span className="text-[11px] font-bold text-rose-950">
                  One Plan ไม่ครบ 7 ด้าน
                </span>
                <span className="mt-1 font-mono text-xl font-bold text-rose-950 tabular-nums">
                  {highlightStats.incompleteOnePlanCount} คน
                </span>
              </button>

              <button
                type="button"
                onClick={() =>
                  onDrillToList({
                    unitFilter: selectedUnit,
                    specialFilter: 'NO_CAREER_PLAN',
                  })
                }
                className="flex flex-col justify-between rounded-lg border border-orange-300 bg-[#FCDAC2] p-3 text-left transition-colors hover:border-orange-500 hover:bg-[#FACAA8] cursor-pointer"
              >
                <span className="text-[11px] font-bold text-orange-950">
                  ยังไม่มีแผนพัฒนาอาชีพ
                </span>
                <span className="mt-1 font-mono text-xl font-bold text-orange-950 tabular-nums">
                  {highlightStats.noCareerPlanCount} คน
                </span>
              </button>
            </div>
          </div>

          {/* Special Data Column */}
          <div className="rounded-xl border border-indigo-300 bg-white/95 p-3.5 space-y-2.5">
            <p className="text-xs font-bold text-indigo-950">
              ข้อมูลเฉพาะ / กลุ่มเปราะบางสำคัญ
            </p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <button
                type="button"
                onClick={() =>
                  onDrillToList({
                    unitFilter: selectedUnit,
                    specialFilter: 'DISABILITY_OR_DEPENDENT',
                  })
                }
                className="flex flex-col justify-between rounded-lg border border-violet-300 bg-[#E0D5FD] p-2.5 text-left transition-colors hover:border-violet-500 hover:bg-[#D2C2FB] cursor-pointer"
              >
                <span className="text-[11px] font-bold text-violet-950">
                  ผู้พิการ / พึ่งพิง
                </span>
                <span className="mt-1 font-mono text-lg font-bold text-violet-950 tabular-nums">
                  {highlightStats.disabilityOrDependentCount} คน
                </span>
              </button>

              <button
                type="button"
                onClick={() =>
                  onDrillToList({
                    unitFilter: selectedUnit,
                    specialFilter: 'OUT_OF_SCHOOL_YOUTH',
                  })
                }
                className="flex flex-col justify-between rounded-lg border border-sky-300 bg-[#CFE6FD] p-2.5 text-left transition-colors hover:border-sky-500 hover:bg-[#BCDAFB] cursor-pointer"
              >
                <span className="text-[11px] font-bold text-sky-950">
                  เยาวชนนอกระบบ
                </span>
                <span className="mt-1 font-mono text-lg font-bold text-sky-950 tabular-nums">
                  {highlightStats.outOfSchoolYouthCount} คน
                </span>
              </button>

              <button
                type="button"
                onClick={() =>
                  onDrillToList({
                    unitFilter: selectedUnit,
                    specialFilter: 'CHILDREN_OUT_OR_RISK',
                  })
                }
                className="flex flex-col justify-between rounded-lg border border-pink-300 bg-[#FAD4E5] p-2.5 text-left transition-colors hover:border-pink-500 hover:bg-[#F7C0D8] cursor-pointer"
              >
                <span className="text-[11px] font-bold text-pink-950">
                  บุตรหลุด/ไม่ได้เรียน
                </span>
                <span className="mt-1 font-mono text-lg font-bold text-pink-950 tabular-nums">
                  {highlightStats.childOutOrRiskCount} คน
                </span>
              </button>

              <button
                type="button"
                onClick={() =>
                  onDrillToList({
                    unitFilter: selectedUnit,
                    specialFilter: 'FINANCIAL_DEFICIT',
                  })
                }
                className="flex flex-col justify-between rounded-lg border border-teal-300 bg-[#CBEFE6] p-2.5 text-left transition-colors hover:border-teal-500 hover:bg-[#B8E7DB] cursor-pointer"
              >
                <span className="text-[11px] font-bold text-teal-950">
                  มีหนี้/ขาดดุลการเงิน
                </span>
                <span className="mt-1 font-mono text-lg font-bold text-teal-950 tabular-nums">
                  {highlightStats.financialDeficitCount} คน
                </span>
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};

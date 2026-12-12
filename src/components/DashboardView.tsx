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
import { SurveyAnomaly } from '../utils/anomalies';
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
  '#0D5C63', // Deep Teal
  '#0284C7', // Sky Blue
  '#059669', // Emerald
  '#D97706', // Amber
  '#7C3AED', // Violet
  '#E11D48', // Rose
  '#4F46E5', // Indigo
  '#0891B2', // Cyan
  '#EA580C', // Orange
];

const VULN_BAR_COLORS = [
  'bg-rose-500',
  'bg-amber-500',
  'bg-sky-600',
  'bg-violet-600',
  'bg-emerald-600',
  'bg-indigo-600',
  'bg-orange-500',
  'bg-teal-600',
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
      <div className="rounded-xl border border-slate-200 bg-gradient-to-r from-white via-[#F4FAFA] to-[#EEF6FB] p-5 space-y-4">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
              <span>กองทุนเพื่อความเสมอภาคทางการศึกษา (กสศ.)</span>
              <span aria-hidden="true">·</span>
              <span>อำเภอสะเดา จังหวัดสงขลา</span>
              <span aria-hidden="true">·</span>
              <span>คลิกข้อมูลหรือชาร์จเพื่อเปิดดูแหล่งข้อมูลหลักได้ทันที</span>
            </div>
            <h1 className="mt-1 text-xl font-bold text-slate-900 sm:text-2xl">
              Dashboard ภาพรวมผู้ร่วมเรียนรู้และแผนพัฒนาอาชีพ
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2 no-print">
            {/* Display Mode Toggle: Chart vs Table */}
            <div className="inline-flex rounded-lg border border-slate-300 bg-white p-0.5">
              <button
                type="button"
                onClick={() => setDisplayMode('chart')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  displayMode === 'chart'
                    ? 'bg-[#0D5C63] text-white'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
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
                    ? 'bg-[#0D5C63] text-white'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <Table2 className="h-3.5 w-3.5" />
                มุมมองตาราง
              </button>
            </div>

            <button
              type="button"
              onClick={onOpenOnePlan}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <CheckSquare className="h-4 w-4 text-[#0D5C63]" />
              รายงาน One Plan
            </button>

            <button
              type="button"
              onClick={onExportExcel}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs sm:text-sm font-medium text-white hover:bg-emerald-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="h-4 w-4" />
              ส่งออก Excel
            </button>

            <button
              type="button"
              onClick={onPrintPDF}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0D5C63] px-3.5 py-2 text-xs sm:text-sm font-medium text-white hover:bg-[#094349] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Printer className="h-4 w-4" />
              พิมพ์ PDF
            </button>
          </div>
        </div>

        {/* Interactive Area Filter Strip */}
        <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-200/80 pt-3 no-print">
          <span className="mr-1 text-xs font-semibold text-slate-600">
            กรองภาพรวมพื้นที่:
          </span>
          <button
            type="button"
            onClick={() => onSelectUnit('ทั้งหมด')}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              selectedUnit === 'ทั้งหมด'
                ? 'bg-[#0D5C63] text-white'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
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
                    ? 'bg-[#0D5C63] text-white'
                    : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                }`}
              >
                {unit} ({count})
              </button>
            );
          })}
        </div>
      </div>

      {/* Anomaly Alert Strip */}
      {anomalies.length > 0 && (
        <div className="flex flex-col justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 sm:flex-row sm:items-center no-print">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
            <div>
              <p className="text-sm font-semibold text-amber-950">
                พบความผิดปกติของข้อมูล {anomalies.length} รายการ
              </p>
              <p className="text-xs text-amber-800">
                เช่น เลขบัตรประชาชนไม่ครบ รายได้-รายจ่ายขัดแย้ง หรือข้อมูล One Plan ไม่ครบ 7 ด้าน
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenAnomalies}
            className="shrink-0 rounded-lg border border-amber-700 bg-white px-3.5 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 whitespace-nowrap cursor-pointer"
          >
            ตรวจสอบและแก้ไข
          </button>
        </div>
      )}

      {/* Top 4 Colorful Clickable KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <button
          type="button"
          onClick={() => onDrillToList({ unitFilter: selectedUnit })}
          className="group relative overflow-hidden rounded-xl border border-teal-200 bg-gradient-to-br from-teal-50/90 via-white to-white p-4 text-left transition-colors hover:border-[#0D5C63] cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#0D5C63]">
              ผู้ร่วมเรียนรู้ทั้งหมด
            </span>
            <ArrowUpRight className="h-4 w-4 text-teal-600 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-3xl font-bold text-slate-900 tabular-nums">
              {stats.total}
            </span>
            <span className="text-sm font-medium text-slate-600">คน</span>
          </div>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            ด้อยโอกาส {stats.generalCount} · ทุนเสมอภาค กสศ. {stats.eefCount}
          </p>
        </button>

        <button
          type="button"
          onClick={() =>
            onDrillToHouseholds({ unitFilter: selectedUnit, typeFilter: 'ALL' })
          }
          className="group relative overflow-hidden rounded-xl border border-sky-200 bg-gradient-to-br from-sky-50/90 via-white to-white p-4 text-left transition-colors hover:border-sky-600 cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-sky-700">
              จำนวนครัวเรือนในระบบ
            </span>
            <ArrowUpRight className="h-4 w-4 text-sky-600 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-3xl font-bold text-slate-900 tabular-nums">
              {householdStats.totalHouseholds}
            </span>
            <span className="text-sm font-medium text-slate-600">ครัวเรือน</span>
          </div>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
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
          className="group relative overflow-hidden rounded-xl border border-emerald-200 bg-gradient-to-br from-emerald-50/90 via-white to-white p-4 text-left transition-colors hover:border-emerald-600 cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-emerald-700">
              พร้อมพัฒนาและยกระดับอาชีพ
            </span>
            <ArrowUpRight className="h-4 w-4 text-emerald-600 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-3xl font-bold text-slate-900 tabular-nums">
              {readyPlusUpgrade}
            </span>
            <span className="text-sm font-medium text-slate-600">
              คน ({readyPlusUpgradePct}%)
            </span>
          </div>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            กลุ่มพร้อม {readyCount} · ยกระดับ {upgradeCount} · ไม่พร้อม {notReadyCount}
          </p>
        </button>

        <button
          type="button"
          onClick={() =>
            onDrillToCareerPlan({ mode: 'analytics', unitFilter: selectedUnit })
          }
          className="group relative overflow-hidden rounded-xl border border-violet-200 bg-gradient-to-br from-violet-50/90 via-white to-white p-4 text-left transition-colors hover:border-violet-600 cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-violet-700">
              จัดทำแผนพัฒนาอาชีพแล้ว
            </span>
            <ArrowUpRight className="h-4 w-4 text-violet-600 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-3xl font-bold text-slate-900 tabular-nums">
              {careerDemand.careerPlanPersonCount}
            </span>
            <span className="text-sm font-medium text-slate-600">
              คน / {careerDemand.careerPlanHouseholdCount} ครัวเรือน
            </span>
          </div>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            เลือกอาชีพเป้าหมาย {careerDemand.totalOccupationSelections} รายการ
          </p>
        </button>
      </div>

      {/* Main Analytics Row 1: Learners, Areas, Readiness */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12 items-stretch">
        {/* ผู้ร่วมเรียนรู้และกลุ่มเป้าหมาย */}
        <section className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 xl:col-span-5">
          <div>
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                <Users className="h-4 w-4 text-[#0D5C63]" />
                ผู้ร่วมเรียนรู้และกลุ่มเป้าหมาย
              </h2>
              <button
                type="button"
                onClick={() => onDrillToList({ unitFilter: selectedUnit })}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#0D5C63] hover:underline whitespace-nowrap cursor-pointer"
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
                className="group flex items-center justify-between rounded-lg border border-teal-200 bg-teal-50/60 px-3.5 py-2.5 text-left transition-colors hover:border-[#0D5C63] hover:bg-teal-50 cursor-pointer"
              >
                <div className="min-w-0">
                  <span className="block truncate text-xs font-semibold text-teal-900">
                    {TARGET_GROUP_SHORT_LABELS.general_underprivileged}
                  </span>
                  <span className="text-[11px] text-teal-700">คลิกเพื่อกรองรายชื่อ</span>
                </div>
                <span className="ml-2 font-mono text-lg font-bold text-[#0D5C63] tabular-nums shrink-0">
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
                className="group flex items-center justify-between rounded-lg border border-indigo-200 bg-indigo-50/60 px-3.5 py-2.5 text-left transition-colors hover:border-indigo-600 hover:bg-indigo-50 cursor-pointer"
              >
                <div className="min-w-0">
                  <span className="block truncate text-xs font-semibold text-indigo-950">
                    {TARGET_GROUP_SHORT_LABELS.eef_scholarship_household}
                  </span>
                  <span className="text-[11px] text-indigo-700">คลิกเพื่อกรองรายชื่อ</span>
                </div>
                <span className="ml-2 font-mono text-lg font-bold text-indigo-700 tabular-nums shrink-0">
                  {stats.eefCount}
                </span>
              </button>
            </div>

            {displayMode === 'chart' ? (
              <div className="mt-4 grid grid-cols-1 gap-4 border-t border-slate-100 pt-4 sm:grid-cols-2">
                {/* Gender Donut + Clickable Legend */}
                <div>
                  <p className="text-xs font-semibold text-slate-700">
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
                        stroke="#E2E8F0"
                        strokeWidth="15"
                      />
                      <circle
                        cx="50"
                        cy="50"
                        r={donutRadius}
                        fill="transparent"
                        stroke="#0284C7"
                        strokeWidth="15"
                        strokeDasharray={`${maleArc} ${donutCirc}`}
                      />
                      <circle
                        cx="50"
                        cy="50"
                        r={donutRadius}
                        fill="transparent"
                        stroke="#EC4899"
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
                          stroke="#8B5CF6"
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
                        className="flex w-full items-center justify-between rounded-md px-2 py-1 hover:bg-sky-50 cursor-pointer"
                      >
                        <span className="flex items-center gap-1.5 text-slate-700">
                          <span className="h-2.5 w-2.5 rounded-xs bg-[#0284C7]" />
                          ชาย
                        </span>
                        <span className="font-mono font-semibold text-slate-900 tabular-nums">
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
                        className="flex w-full items-center justify-between rounded-md px-2 py-1 hover:bg-pink-50 cursor-pointer"
                      >
                        <span className="flex items-center gap-1.5 text-slate-700">
                          <span className="h-2.5 w-2.5 rounded-xs bg-[#EC4899]" />
                          หญิง
                        </span>
                        <span className="font-mono font-semibold text-slate-900 tabular-nums">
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
                          className="flex w-full items-center justify-between rounded-md px-2 py-1 hover:bg-violet-50 cursor-pointer"
                        >
                          <span className="flex items-center gap-1.5 text-slate-600">
                            <span className="h-2.5 w-2.5 rounded-xs bg-violet-500" />
                            ไม่ระบุ
                          </span>
                          <span className="font-mono font-semibold text-slate-900 tabular-nums">
                            {stats.otherGenderCount} คน
                          </span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Age Group Colorful Bar Chart */}
                <div>
                  <p className="text-xs font-semibold text-slate-700">
                    ช่วงอายุ (คลิกเพื่อดูรายชื่อ)
                  </p>
                  <div className="mt-2.5 flex h-28 items-end justify-between gap-2.5 rounded-lg bg-slate-50/80 px-3 pt-4 pb-2">
                    {[
                      {
                        key: '15-24' as const,
                        sub: '15-24 ปี',
                        val: stats.youthCount,
                        color: 'bg-sky-500 group-hover:bg-sky-600',
                      },
                      {
                        key: '25-59' as const,
                        sub: '25-59 ปี',
                        val: stats.adultCount,
                        color: 'bg-emerald-500 group-hover:bg-emerald-600',
                      },
                      {
                        key: '60+' as const,
                        sub: '60+ ปี',
                        val: stats.seniorCount,
                        color: 'bg-violet-500 group-hover:bg-violet-600',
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
                          <span className="font-mono text-xs font-bold text-slate-900 tabular-nums">
                            {item.val}
                          </span>
                          <div className="mt-1 flex h-14 w-full items-end">
                            <div
                              className={`w-full rounded-t-md transition-opacity ${item.color}`}
                              style={{ height: `${item.val === 0 ? 6 : pct}%` }}
                            />
                          </div>
                          <span className="mt-1.5 text-[11px] font-medium text-slate-600 group-hover:text-slate-900">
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
              <div className="mt-4 overflow-hidden rounded-lg border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100 text-slate-700">
                    <tr>
                      <th className="px-3 py-2 font-semibold">ข้อมูลจำแนก</th>
                      <th className="px-3 py-2 text-right font-semibold">จำนวน</th>
                      <th className="px-3 py-2 text-right font-semibold">สัดส่วน</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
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
                        className="cursor-pointer hover:bg-teal-50/60"
                      >
                        <td className="px-3 py-2 font-medium text-slate-700">
                          {row.label}
                        </td>
                        <td className="px-3 py-2 text-right font-mono font-bold text-[#0D5C63] tabular-nums">
                          {row.count} คน
                        </td>
                        <td className="px-3 py-2 text-right font-mono text-slate-600 tabular-nums">
                          {row.pct}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs text-slate-600 tabular-nums">
            <span>
              รวม{' '}
              <button
                type="button"
                onClick={() => onDrillToHouseholds({ unitFilter: selectedUnit })}
                className="font-bold text-[#0D5C63] underline hover:text-[#094349] cursor-pointer"
              >
                {householdStats.totalHouseholds} ครัวเรือน
              </button>
              <span className="mx-1.5" aria-hidden="true">
                ·
              </span>
              สมาชิกในบ้านรวม{' '}
              <strong className="text-slate-900">
                {householdStats.totalFamilyMembers} คน
              </strong>
            </span>
          </div>
        </section>

        {/* พื้นที่ดำเนินงาน */}
        <section className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 xl:col-span-3">
          <div>
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                <MapPin className="h-4 w-4 text-sky-600" />
                พื้นที่ดำเนินงาน
              </h2>
              <span className="text-xs text-slate-500">อ.สะเดา จ.สงขลา</span>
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
                          ? 'border-[#0D5C63] bg-teal-50/70'
                          : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-800 group-hover:text-[#0D5C63]">
                          {item.unit}
                        </span>
                        <span className="font-mono font-bold text-slate-900 tabular-nums">
                          {item.count} คน ({item.pct}%)
                        </span>
                      </div>
                      <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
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
              <div className="mt-4 overflow-hidden rounded-lg border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#0D5C63] text-white">
                    <tr>
                      <th className="px-3 py-2 font-medium">พื้นที่</th>
                      <th className="px-3 py-2 text-right font-medium">จำนวน</th>
                      <th className="px-3 py-2 text-right font-medium">ร้อยละ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {stats.unitCounts.map(({ unit, count, pct }) => (
                      <tr
                        key={unit}
                        onClick={() => onDrillToList({ unitFilter: unit })}
                        className="cursor-pointer hover:bg-teal-50/70 text-slate-700"
                      >
                        <td className="px-3 py-2.5 font-medium text-slate-900">
                          {unit}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono font-semibold text-[#0D5C63] tabular-nums">
                          {count} คน
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono text-slate-600 tabular-nums">
                          {pct}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <p className="mt-4 border-t border-slate-100 pt-3 text-xs text-slate-500">
            คลิกชื่อพื้นที่เพื่อเปิดรายชื่อผู้ร่วมเรียนรู้ในพื้นที่นั้น
          </p>
        </section>

        {/* ความพร้อมของผู้ร่วมเรียนรู้ */}
        <section className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 xl:col-span-4">
          <div>
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                <UserCheck className="h-4 w-4 text-emerald-600" />
                ระดับความพร้อมของผู้ร่วมเรียนรู้
              </h2>
              <span className="text-xs text-slate-500 tabular-nums">
                รวม {stats.total} คน
              </span>
            </div>

            {displayMode === 'chart' ? (
              <div className="mt-4 space-y-4">
                {/* Donut + Proportional Breakdown */}
                <div className="flex items-center gap-4 rounded-xl bg-slate-50/80 p-3.5">
                  <svg
                    viewBox="0 0 100 100"
                    className="h-24 w-24 shrink-0 -rotate-90"
                  >
                    <circle
                      cx="50"
                      cy="50"
                      r={donutRadius}
                      fill="transparent"
                      stroke="#E2E8F0"
                      strokeWidth="15"
                    />
                    <circle
                      cx="50"
                      cy="50"
                      r={donutRadius}
                      fill="transparent"
                      stroke="#E11D48"
                      strokeWidth="15"
                      strokeDasharray={`${notReadyArc} ${donutCirc}`}
                    />
                    <circle
                      cx="50"
                      cy="50"
                      r={donutRadius}
                      fill="transparent"
                      stroke="#F59E0B"
                      strokeWidth="15"
                      strokeDasharray={`${readyArc} ${donutCirc}`}
                      strokeDashoffset={-notReadyArc}
                    />
                    <circle
                      cx="50"
                      cy="50"
                      r={donutRadius}
                      fill="transparent"
                      stroke="#10B981"
                      strokeWidth="15"
                      strokeDasharray={`${upgradeArc} ${donutCirc}`}
                      strokeDashoffset={-(notReadyArc + readyArc)}
                    />
                  </svg>

                  <div className="flex-1 space-y-2 text-xs">
                    {stats.readinessCounts.map(({ level, count, pct }) => {
                      const dotColor =
                        level === 'ไม่พร้อม'
                          ? 'bg-rose-500'
                          : level === 'พร้อม'
                            ? 'bg-amber-500'
                            : 'bg-emerald-500';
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
                          className="flex w-full items-center justify-between rounded-md px-2 py-1 hover:bg-white cursor-pointer"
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

                {/* 3 Clickable Colorful Tiles */}
                <div className="grid grid-cols-3 gap-2.5">
                  {stats.readinessCounts.map(({ level, count, pct }) => {
                    const styleMap: Record<
                      string,
                      { border: string; bg: string; text: string; num: string }
                    > = {
                      ไม่พร้อม: {
                        border: 'border-rose-200 hover:border-rose-500',
                        bg: 'bg-rose-50/80',
                        text: 'text-rose-800',
                        num: 'text-rose-700',
                      },
                      พร้อม: {
                        border: 'border-amber-200 hover:border-amber-500',
                        bg: 'bg-amber-50/80',
                        text: 'text-amber-800',
                        num: 'text-amber-700',
                      },
                      ยกระดับ: {
                        border: 'border-emerald-200 hover:border-emerald-500',
                        bg: 'bg-emerald-50/80',
                        text: 'text-emerald-800',
                        num: 'text-emerald-700',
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
                        <span className="text-[11px] text-slate-600 tabular-nums">
                          {pct}%
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="mt-4 overflow-hidden rounded-lg border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100 text-slate-700">
                    <tr>
                      <th className="px-3 py-2 font-semibold">ระดับความพร้อม</th>
                      <th className="px-3 py-2 text-right font-semibold">จำนวน</th>
                      <th className="px-3 py-2 text-right font-semibold">สัดส่วน</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {stats.readinessCounts.map(({ level, count, pct }) => (
                      <tr
                        key={level}
                        onClick={() =>
                          onDrillToList({
                            unitFilter: selectedUnit,
                            readinessFilter: level,
                          })
                        }
                        className="cursor-pointer hover:bg-teal-50/60"
                      >
                        <td className="px-3 py-2.5 font-semibold text-slate-800">
                          กลุ่ม{level}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono font-bold text-[#0D5C63] tabular-nums">
                          {count} คน
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono text-slate-600 tabular-nums">
                          {pct}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <p className="mt-4 border-t border-slate-100 pt-3 text-xs text-slate-500">
            คลิกที่ระดับความพร้อมเพื่อเปิดรายชื่อกลุ่มนั้นโดยตรง
          </p>
        </section>
      </div>

      {/* Main Analytics Row 2: Vulnerabilities, Basic Career Needs, Mentors & Partners */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12 items-stretch">
        {/* ลักษณะความเปราะบางและการด้อยโอกาส */}
        <section className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 xl:col-span-5">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <h2 className="text-base font-bold text-slate-900">
                ลักษณะความเปราะบางและการด้อยโอกาส
              </h2>
              {displayMode === 'chart' && (
                <button
                  type="button"
                  onClick={() => setShowAllVulns((p) => !p)}
                  className="text-xs font-medium text-[#0D5C63] hover:underline no-print cursor-pointer"
                >
                  {showAllVulns ? 'ย่อเฉพาะที่พบ' : 'แสดงครบ 16 ด้าน'}
                </button>
              )}
            </div>

            {displayMode === 'chart' ? (
              <div className="mt-3.5 space-y-2.5 max-h-80 overflow-y-auto pr-1 print:max-h-none print:overflow-visible">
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
                      className="group w-full rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-slate-50 cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="truncate font-medium text-slate-700 group-hover:text-[#0D5C63]">
                          {v.label}
                        </span>
                        <span
                          className={`shrink-0 font-mono font-bold tabular-nums ${
                            v.count > 0 ? 'text-slate-900' : 'text-slate-400'
                          }`}
                        >
                          {v.count} คน
                        </span>
                      </div>
                      <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-100">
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
                      className="overflow-hidden rounded-lg border border-slate-200"
                    >
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-100 text-slate-700">
                          <tr>
                            <th className="px-2.5 py-1.5 font-semibold">ประเภท</th>
                            <th className="px-2.5 py-1.5 text-right font-semibold">
                              จำนวน
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {col.map((v) => (
                            <tr
                              key={v.label}
                              onClick={() =>
                                onDrillToList({
                                  unitFilter: selectedUnit,
                                  vulnFilter: v.label,
                                })
                              }
                              className="cursor-pointer hover:bg-teal-50/70"
                            >
                              <td className="px-2.5 py-1.5 text-slate-700">
                                {v.label}
                              </td>
                              <td className="px-2.5 py-1.5 text-right font-mono font-semibold text-slate-900 tabular-nums">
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

          <p className="mt-3 border-t border-slate-100 pt-2.5 text-xs text-slate-500">
            คลิกที่แต่ละด้านเพื่อเปิดรายชื่อผู้ที่มีความเปราะบางด้านนั้น
          </p>
        </section>

        {/* ความต้องการพัฒนาด้านอาชีพ (จากแบบสำรวจพื้นฐาน) */}
        <section className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 xl:col-span-4">
          <div>
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                <Briefcase className="h-4 w-4 text-amber-600" />
                ความต้องการพัฒนาด้านอาชีพ
              </h2>
            </div>

            {displayMode === 'chart' ? (
              <div className="mt-4 space-y-5">
                <div>
                  <p className="text-xs font-semibold text-slate-700">
                    ประเภทอาชีพที่สนใจ (คลิกเพื่อค้นหา)
                  </p>
                  <div className="mt-2.5 flex h-36 items-end justify-between gap-2 rounded-lg bg-slate-50/80 px-3 pt-4 pb-2">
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
                          <span className="font-mono text-xs font-bold text-slate-900 tabular-nums">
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
                          <span className="mt-1.5 text-[11px] font-medium text-slate-700 group-hover:text-[#0D5C63]">
                            {item.cat}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <p className="text-xs font-semibold text-slate-700">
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
                          className="group w-full rounded-lg border border-slate-200 px-3 py-2 text-left transition-colors hover:border-[#0D5C63] hover:bg-teal-50/40 cursor-pointer"
                        >
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="truncate font-medium text-slate-700 group-hover:text-slate-900">
                              {item.need}
                            </span>
                            <span className="font-mono font-bold text-[#0D5C63] tabular-nums shrink-0">
                              {item.count} คน
                            </span>
                          </div>
                          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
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
                <div className="overflow-hidden rounded-lg border border-slate-200">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-100 text-slate-700">
                      <tr>
                        <th className="px-3 py-2 font-semibold">ประเภทอาชีพสนใจ</th>
                        <th className="px-3 py-2 text-right font-semibold">จำนวน</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {stats.occupationCounts.map((item) => (
                        <tr
                          key={item.cat}
                          onClick={() =>
                            onDrillToList({
                              unitFilter: selectedUnit,
                              occFilter: item.cat,
                            })
                          }
                          className="cursor-pointer hover:bg-teal-50/60"
                        >
                          <td className="px-3 py-1.5 text-slate-700">{item.cat}</td>
                          <td className="px-3 py-1.5 text-right font-mono font-bold text-[#0D5C63] tabular-nums">
                            {item.count} คน
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="overflow-hidden rounded-lg border border-slate-200">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-100 text-slate-700">
                      <tr>
                        <th className="px-3 py-2 font-semibold">ความต้องการสนับสนุน</th>
                        <th className="px-3 py-2 text-right font-semibold">จำนวน</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {stats.careerNeedCounts.map((item) => (
                        <tr
                          key={item.need}
                          onClick={() =>
                            onDrillToList({
                              unitFilter: selectedUnit,
                              searchText: item.need,
                            })
                          }
                          className="cursor-pointer hover:bg-teal-50/60"
                        >
                          <td className="px-3 py-1.5 text-slate-700">{item.need}</td>
                          <td className="px-3 py-1.5 text-right font-mono font-bold text-[#0D5C63] tabular-nums">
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

          <p className="mt-3 border-t border-slate-100 pt-2.5 text-xs text-slate-500">
            คลิกแท่งกราฟหรือหัวข้อเพื่อค้นหาผู้ร่วมเรียนรู้ที่เกี่ยวข้อง
          </p>
        </section>

        {/* พี่เลี้ยง & ภาคีหน่วยงาน */}
        <section className="grid grid-cols-1 gap-4 xl:col-span-3">
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <h2 className="text-sm font-bold text-slate-900">
                พี่เลี้ยงผู้ร่วมเรียนรู้
              </h2>
              <span className="font-mono text-lg font-bold text-indigo-700 tabular-nums">
                {stats.mentors.length} คน
              </span>
            </div>
            <div className="mt-2.5 max-h-32 space-y-1.5 overflow-y-auto pr-1 text-xs">
              {stats.mentors.length === 0 ? (
                <p className="py-2 text-slate-400">ยังไม่ได้ระบุชื่อพี่เลี้ยง</p>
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
                      className="w-full rounded-md px-2 py-1 text-left transition-colors hover:bg-indigo-50 cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate font-medium text-slate-700">
                          {name}
                        </span>
                        <span className="font-mono font-semibold text-indigo-700 tabular-nums shrink-0">
                          {c} เคส
                        </span>
                      </div>
                      {displayMode === 'chart' && (
                        <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                          <div
                            className="h-full rounded-full bg-indigo-500"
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

          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <h2 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
                <Building2 className="h-4 w-4 text-emerald-700" />
                ภาคีหน่วยงานเครือข่าย
              </h2>
              <span className="font-mono text-lg font-bold text-emerald-700 tabular-nums">
                {stats.partners.length} แห่ง
              </span>
            </div>
            <div className="mt-2.5 max-h-36 space-y-1.5 overflow-y-auto pr-1 text-xs">
              {stats.partners.length === 0 ? (
                <p className="py-2 text-slate-400">ยังไม่ได้ระบุชื่อภาคีหน่วยงาน</p>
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
                      className="w-full rounded-md px-2 py-1 text-left transition-colors hover:bg-emerald-50 cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate font-medium text-slate-700">
                          {name}
                        </span>
                        <span className="font-mono font-semibold text-emerald-700 tabular-nums shrink-0">
                          {c} เคส
                        </span>
                      </div>
                      {displayMode === 'chart' && (
                        <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                          <div
                            className="h-full rounded-full bg-emerald-600"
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

      {/* สรุปความต้องการด้านอาชีพ (เชิงสรุปและชาร์จ — กดเชื่อมไปยังแผนพัฒนาอาชีพได้ทุกจุด) */}
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-col justify-between gap-3 border-b border-slate-100 pb-4 lg:flex-row lg:items-center">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <Sparkles className="h-4 w-4 text-violet-600" />
              สรุปความต้องการด้านอาชีพ
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
              สรุปภาพรวมจำนวนบุคคลและจำนวนครัวเรือน (ไม่นับซ้ำคู่เชื่อมโยง)
              <span className="mx-1.5" aria-hidden="true">
                ·
              </span>
              มีแผนอาชีพแล้ว{' '}
              <strong className="text-slate-800">
                {careerDemand.careerPlanPersonCount} บุคคล
              </strong>{' '}
              /{' '}
              <strong className="text-slate-800">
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
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Home className="h-3.5 w-3.5 text-[#0D5C63]" />
              เปิดรายละเอียดแผนพัฒนาอาชีพทั้งหมด
            </button>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-6 xl:grid-cols-2 items-stretch">
          {/* ส่วนที่ 1: หมวดหมู่อาชีพเป้าหมาย */}
          <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/40 p-4">
            <div>
              <div className="flex flex-wrap items-baseline justify-between gap-2 pb-3">
                <h3 className="text-sm font-bold text-slate-900">
                  หมวดหมู่อาชีพเป้าหมาย
                </h3>
                <div className="flex items-center gap-3 text-xs text-slate-600 tabular-nums">
                  {displayMode === 'chart' && (
                    <>
                      <span className="inline-flex items-center gap-1">
                        <span className="h-2.5 w-2.5 rounded-xs bg-[#0D5C63]" />
                        บุคคล ({careerDemand.desiredPersonCount})
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="h-2.5 w-2.5 rounded-xs bg-sky-500" />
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
                        className="group w-full rounded-lg border border-transparent bg-white px-3 py-2 text-left transition-colors hover:border-[#0D5C63] cursor-pointer"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="truncate font-semibold text-slate-800 group-hover:text-[#0D5C63]">
                            {group.shortTitle}
                          </span>
                          <span className="shrink-0 font-mono text-[11px] tabular-nums">
                            <strong
                              className={
                                group.personCount > 0
                                  ? 'text-[#0D5C63]'
                                  : 'text-slate-400'
                              }
                            >
                              {group.personCount} คน
                            </strong>
                            <span className="mx-1 text-slate-300">/</span>
                            <strong
                              className={
                                group.householdCount > 0
                                  ? 'text-sky-700'
                                  : 'text-slate-400'
                              }
                            >
                              {group.householdCount} ครัวเรือน
                            </strong>
                          </span>
                        </div>
                        <div className="mt-1.5 space-y-1">
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                            <div
                              className="h-full rounded-full"
                              style={{
                                width: `${personPct}%`,
                                backgroundColor: barHue,
                              }}
                            />
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                            <div
                              className="h-full rounded-full bg-sky-500"
                              style={{ width: `${hhPct}%` }}
                            />
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#0D5C63] text-white">
                      <tr>
                        <th className="px-3 py-2 font-semibold">หมวดหมู่อาชีพเป้าหมาย</th>
                        <th className="w-24 px-3 py-2 text-right font-semibold">
                          บุคคล
                        </th>
                        <th className="w-28 px-3 py-2 text-right font-semibold">
                          ครัวเรือน
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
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
                          className="cursor-pointer hover:bg-teal-50/70"
                        >
                          <td className="px-3 py-2 font-medium text-slate-800">
                            {group.shortTitle}
                          </td>
                          <td
                            className={`px-3 py-2 text-right font-mono font-bold tabular-nums ${
                              group.personCount > 0 ? 'text-[#0D5C63]' : 'text-slate-400'
                            }`}
                          >
                            {group.personCount} คน
                          </td>
                          <td
                            className={`px-3 py-2 text-right font-mono font-bold tabular-nums ${
                              group.householdCount > 0
                                ? 'text-sky-700'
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
            <div className="mt-4 border-t border-slate-200/80 pt-3">
              <p className="text-xs font-bold text-slate-700">
                อาชีพเป้าหมายที่ได้รับความสนใจสูงสุด
              </p>
              {careerDemand.topOccupations.length === 0 ? (
                <p className="mt-1.5 text-xs text-slate-400">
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
                      className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-left text-xs transition-colors hover:border-[#0D5C63] hover:bg-teal-50/40 cursor-pointer"
                    >
                      <span className="truncate font-medium text-slate-800">
                        {item.label}
                      </span>
                      <span className="shrink-0 font-mono text-[11px] font-semibold text-[#0D5C63] tabular-nums">
                        {item.personCount} คน · {item.householdCount} ครัวเรือน
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* ส่วนที่ 2: ความต้องการพัฒนาอาชีพ ทักษะ และการสร้างรายได้ */}
          <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/40 p-4">
            <div>
              <div className="flex flex-wrap items-baseline justify-between gap-2 pb-3">
                <h3 className="text-sm font-bold text-slate-900">
                  ความต้องการพัฒนาอาชีพ ทักษะ และการสร้างรายได้
                </h3>
                <div className="flex items-center gap-3 text-xs text-slate-600 tabular-nums">
                  {displayMode === 'chart' && (
                    <>
                      <span className="inline-flex items-center gap-1">
                        <span className="h-2.5 w-2.5 rounded-xs bg-violet-600" />
                        บุคคล ({careerDemand.needPersonCount})
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="h-2.5 w-2.5 rounded-xs bg-amber-500" />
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
                        className="group w-full rounded-lg border border-transparent bg-white px-3 py-2.5 text-left transition-colors hover:border-violet-600 cursor-pointer"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="truncate font-semibold text-slate-800 group-hover:text-violet-700">
                            {group.shortTitle}
                          </span>
                          <span className="shrink-0 font-mono text-[11px] tabular-nums">
                            <strong
                              className={
                                group.personCount > 0
                                  ? 'text-violet-700'
                                  : 'text-slate-400'
                              }
                            >
                              {group.personCount} คน
                            </strong>
                            <span className="mx-1 text-slate-300">/</span>
                            <strong
                              className={
                                group.householdCount > 0
                                  ? 'text-amber-700'
                                  : 'text-slate-400'
                              }
                            >
                              {group.householdCount} ครัวเรือน
                            </strong>
                          </span>
                        </div>
                        <div className="mt-2 space-y-1">
                          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                            <div
                              className="h-full rounded-full"
                              style={{
                                width: `${personPct}%`,
                                backgroundColor: barHue,
                              }}
                            />
                          </div>
                          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                            <div
                              className="h-full rounded-full bg-amber-500"
                              style={{ width: `${hhPct}%` }}
                            />
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-violet-700 text-white">
                      <tr>
                        <th className="px-3 py-2 font-semibold">
                          ด้านความต้องการพัฒนาอาชีพและทักษะ
                        </th>
                        <th className="w-24 px-3 py-2 text-right font-semibold">
                          บุคคล
                        </th>
                        <th className="w-28 px-3 py-2 text-right font-semibold">
                          ครัวเรือน
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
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
                          className="cursor-pointer hover:bg-violet-50/70"
                        >
                          <td className="px-3 py-2.5 font-medium text-slate-800">
                            {group.shortTitle}
                          </td>
                          <td
                            className={`px-3 py-2.5 text-right font-mono font-bold tabular-nums ${
                              group.personCount > 0
                                ? 'text-violet-700'
                                : 'text-slate-400'
                            }`}
                          >
                            {group.personCount} คน
                          </td>
                          <td
                            className={`px-3 py-2.5 text-right font-mono font-bold tabular-nums ${
                              group.householdCount > 0
                                ? 'text-amber-700'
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
            <div className="mt-4 border-t border-slate-200/80 pt-3">
              <p className="text-xs font-bold text-slate-700">
                ประเด็นสนับสนุนที่ต้องการมากที่สุด
              </p>
              {careerDemand.topNeeds.length === 0 ? (
                <p className="mt-1.5 text-xs text-slate-400">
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
                      className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-left text-xs transition-colors hover:border-violet-600 hover:bg-violet-50/40 cursor-pointer"
                    >
                      <span className="truncate font-medium text-slate-800">
                        {item.label}
                      </span>
                      <span className="shrink-0 font-mono text-[11px] font-semibold text-violet-700 tabular-nums">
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
    </div>
  );
};

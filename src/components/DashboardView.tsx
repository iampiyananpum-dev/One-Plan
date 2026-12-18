import React, { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  BarChart3,
  Briefcase,
  Building2,
  CheckCircle2,
  CheckSquare,
  Download,
  FilePlus2,
  HeartHandshake,
  Home,
  Leaf,
  MapPin,
  Printer,
  ShieldCheck,
  Sparkles,
  Table2,
  Target,
  TrendingUp,
  UserCheck,
  Users,
  Wallet,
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
  TARGET_GROUP_SHORT_LABELS,
  VULNERABILITY_OPTIONS,
} from '../types/survey';
import { SurveyAnomaly, getRecordCompletenessAndTags } from '../utils/anomalies';
import { buildCareerDemandSummary } from '../utils/careerDemandSummary';
import { buildHouseholdUnits } from '../utils/householdGrouping';
import {
  COMMUNITY_DIORAMA_SRC,
  OccupationBasis,
  computeOccupationIncomeSummary,
} from '../utils/occupationDashboardData';
import { SadaoMapDiorama, UnitMapStat } from './SadaoMapDiorama';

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
  onOpenOccupationDashboard?: () => void;
  onOpenAnomalies: () => void;
  onDrillToList: (preset: Omit<SurveyListPreset, 'nonce'>) => void;
  onDrillToHouseholds: (preset: Omit<HouseholdReportPreset, 'nonce'>) => void;
  onDrillToCareerPlan: (preset: Omit<CareerPlanPreset, 'nonce'>) => void;
}

const CHART_COLORS = [
  '#2D7F5E',
  '#4EA885',
  '#639CD9',
  '#E0A44B',
  '#9A86D0',
  '#DF7A90',
  '#56B3BA',
  '#E68F65',
  '#7FB573',
];

const PARTNER_BADGE_STYLES = [
  'bg-[#DCEEFB] text-[#225E8A]',
  'bg-[#F9F0CF] text-[#806318]',
  'bg-[#F8DFE3] text-[#8D3244]',
  'bg-[#D9EFE2] text-[#1D6344]',
  'bg-[#E4E0FA] text-[#4C3E8D]',
  'bg-[#DDF3F0] text-[#1D6660]',
];

function shortenVulnLabel(label: string): string {
  const map: Record<string, string> = {
    'รายได้น้อย/ยากจน': 'รายได้น้อย',
    'ไม่มีที่ดินทำกิน': 'ไม่มีที่ดิน',
    'มีหนี้สินล้นพ้น': 'หนี้สิน',
    'ผู้พิการ/เจ็บป่วยเรื้อรัง': 'พิการ/ป่วย',
    'ไม่มีอาชีพหลัก': 'ไร้หลักอาชีพ',
    'ขาดโอกาสการศึกษา': 'ขาดการศึกษา',
    'ผู้สูงอายุอยู่ลำพัง': 'สูงอายุลำพัง',
    'แรงงานนอกระบบไม่มีหลักประกัน': 'ไร้ประกันสังคม',
    'ไม่มีที่อยู่อาศัยมั่นคง': 'ที่อยู่ไม่มั่นคง',
    'เยาวชนนอกระบบการศึกษา': 'เยาวชนนอกระบบ',
  };
  if (map[label]) return map[label];
  return label.length > 13 ? `${label.slice(0, 12)}…` : label;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  records,
  selectedUnit,
  onSelectUnit,
  onCreateNew,
  onExportExcel,
  onPrintPDF,
  onOpenOnePlan,
  onOpenOccupationDashboard,
  onDrillToList,
  onDrillToHouseholds,
  onDrillToCareerPlan,
}) => {
  const [displayMode, setDisplayMode] = useState<DashboardDisplayMode>('chart');
  const [bannerImgError, setBannerImgError] = useState(false);
  const [occPreviewBasis, setOccPreviewBasis] =
    useState<OccupationBasis>('current');
  const [occDioramaError, setOccDioramaError] = useState(false);
  const [occCardImgErrors, setOccCardImgErrors] = useState<
    Record<string, boolean>
  >({});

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

    const unitMapStats: UnitMapStat[] = OPERATIONAL_UNITS.map((unit) => {
      const unitRecs = allActive.filter((r) => r.operationalUnit === unit);
      const count = unitRecs.length;
      const pct =
        allActive.length > 0 ? Math.round((count / allActive.length) * 100) : 0;
      return {
        unit,
        count,
        pct,
        generalCount: unitRecs.filter(
          (r) => r.targetGroup === 'general_underprivileged'
        ).length,
        eefCount: unitRecs.filter(
          (r) => r.targetGroup === 'eef_scholarship_household'
        ).length,
        readyCount: unitRecs.filter((r) => r.readinessLevel === 'พร้อม').length,
        upgradeCount: unitRecs.filter((r) => r.readinessLevel === 'ยกระดับ').length,
        notReadyCount: unitRecs.filter((r) => r.readinessLevel === 'ไม่พร้อม').length,
      };
    });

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
    const surveyorSet = new Set<string>();
    const teamMemberSet = new Set<string>();
    const partnerMap = new Map<string, number>();
    let mentoredCaseCount = 0;

    activeRecords.forEach((r) => {
      const m = r.mentorName.trim();
      if (m) {
        mentorMap.set(m, (mentorMap.get(m) || 0) + 1);
        teamMemberSet.add(m);
        mentoredCaseCount += 1;
      }
      const s = r.surveyedBy.trim();
      if (s) {
        surveyorSet.add(s);
        teamMemberSet.add(s);
      }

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

    // 5-segment Target / Learner Characteristic Donut
    let informalWorkerCount = 0;
    let outSchoolYouthCount = 0;
    let eefLearnerCount = 0;
    let seniorDisabilityCount = 0;
    let otherCharCount = 0;

    activeRecords.forEach((r) => {
      const ch = r.learnerCharacteristic || '';
      if (r.targetGroup === 'eef_scholarship_household') {
        eefLearnerCount += 1;
      } else if (
        ch.includes('เยาวชนนอกระบบ') ||
        (r.age !== '' && Number(r.age) >= 15 && Number(r.age) <= 24)
      ) {
        outSchoolYouthCount += 1;
      } else if (ch.includes('ผู้สูงอายุ') || ch.includes('ผู้พิการ')) {
        seniorDisabilityCount += 1;
      } else if (ch.includes('แรงงานนอกระบบ')) {
        informalWorkerCount += 1;
      } else {
        otherCharCount += 1;
      }
    });

    const targetDonutSlices = [
      {
        key: 'informal',
        label: 'แรงงานนอกระบบ',
        count: informalWorkerCount,
        color: '#3B8666',
        preset: { unitFilter: selectedUnit, searchText: 'แรงงานนอกระบบ' },
      },
      {
        key: 'youth',
        label: 'เยาวชน 15-24 ปี',
        count: outSchoolYouthCount,
        color: '#E3B65B',
        preset: { unitFilter: selectedUnit, ageGroupFilter: '15-24' as const },
      },
      {
        key: 'eef',
        label: 'ทุนเสมอภาค กสศ.',
        count: eefLearnerCount,
        color: '#E99F6D',
        preset: {
          unitFilter: selectedUnit,
          groupFilter: 'eef_scholarship_household' as const,
        },
      },
      {
        key: 'senior_disability',
        label: 'ผู้สูงอายุ/พิการ',
        count: seniorDisabilityCount,
        color: '#78B2DF',
        preset: {
          unitFilter: selectedUnit,
          specialFilter: 'DISABILITY_OR_DEPENDENT' as const,
        },
      },
      {
        key: 'other',
        label: 'กลุ่มอื่นๆ/ทั่วไป',
        count: otherCharCount,
        color: '#B5A4DF',
        preset: {
          unitFilter: selectedUnit,
          groupFilter: 'general_underprivileged' as const,
        },
      },
    ];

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
      unitMapStats,
      vulnCounts,
      sortedVulns,
      maxVuln,
      occupationCounts,
      maxOcc,
      careerNeedCounts,
      maxCareerNeed,
      readinessCounts,
      mentors,
      surveyorCount: surveyorSet.size,
      teamTotalCount: teamMemberSet.size,
      mentoredCaseCount,
      partners,
      maxMentor: Math.max(...mentors.map((x) => x[1]), 1),
      maxPartner: Math.max(...partners.map((x) => x[1]), 1),
      targetDonutSlices,
    };
  }, [activeRecords, allActive, selectedUnit]);

  const careerDemand = useMemo(
    () => buildCareerDemandSummary(activeRecords, allActive),
    [activeRecords, allActive]
  );

  const occPreview = useMemo(
    () =>
      computeOccupationIncomeSummary(
        activeRecords,
        occPreviewBasis,
        'learner',
        32
      ),
    [activeRecords, occPreviewBasis]
  );

  const incompleteOnePlanCount = useMemo(() => {
    let count = 0;
    activeRecords.forEach((rec) => {
      const info = getRecordCompletenessAndTags(rec, allActive);
      if (info.onePlanFilledCount < 7) count += 1;
    });
    return count;
  }, [activeRecords, allActive]);

  // SVG Donut math
  const donutRadius = 38;
  const donutCirc = 2 * Math.PI * donutRadius;
  const maleArc =
    stats.total > 0 ? (stats.maleCount / stats.total) * donutCirc : 0;
  const femaleArc =
    stats.total > 0 ? (stats.femaleCount / stats.total) * donutCirc : 0;
  const otherGenderArc =
    stats.total > 0 ? (stats.otherGenderCount / stats.total) * donutCirc : 0;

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

  const onePlanCompleteCount = Math.max(0, stats.total - incompleteOnePlanCount);
  const onePlanCompletePct =
    stats.total > 0 ? Math.round((onePlanCompleteCount / stats.total) * 100) : 0;

  const targetDonutSegments = useMemo(() => {
    let offset = 0;
    return stats.targetDonutSlices.map((slice) => {
      const arc = stats.total > 0 ? (slice.count / stats.total) * donutCirc : 0;
      const pct = stats.total > 0 ? Math.round((slice.count / stats.total) * 100) : 0;
      const seg = { ...slice, arc, offset, pct };
      offset += arc;
      return seg;
    });
  }, [stats.targetDonutSlices, stats.total, donutCirc]);

  // Smooth Wave Chart geometry for top 6 vulnerabilities
  const waveVulns = useMemo(() => stats.sortedVulns.slice(0, 6), [stats.sortedVulns]);
  const waveGeometry = useMemo(() => {
    const w = 440;
    const h = 92;
    const padX = 32;
    const baseLine = 74;
    const topPad = 18;
    const stepX =
      waveVulns.length > 1 ? (w - padX * 2) / (waveVulns.length - 1) : 0;

    const points = waveVulns.map((v, i) => {
      const x = padX + i * stepX;
      const ratio = stats.maxVuln > 0 ? v.count / stats.maxVuln : 0;
      const y = baseLine - ratio * (baseLine - topPad);
      return { x, y, ...v };
    });

    if (points.length === 0) {
      return { w, h, baseLine, points: [], linePath: '', areaPath: '' };
    }

    let linePath = `M ${points[0].x} ${points[0].y}`;
    for (let i = 0; i < points.length - 1; i++) {
      const p0 = points[i];
      const p1 = points[i + 1];
      const cpX = (p0.x + p1.x) / 2;
      linePath += ` C ${cpX} ${p0.y}, ${cpX} ${p1.y}, ${p1.x} ${p1.y}`;
    }

    const last = points[points.length - 1];
    const first = points[0];
    const areaPath = `${linePath} L ${last.x} ${baseLine} L ${first.x} ${baseLine} Z`;

    return { w, h, baseLine, points, linePath, areaPath };
  }, [waveVulns, stats.maxVuln]);

  if (allActive.length === 0) {
    return (
      <div className="rounded-2xl border border-[#D4E2D6] bg-white p-10 text-center shadow-xs">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-xl bg-[#E4F2E8] text-[#1B6B4F]">
          <Users className="h-7 w-7" />
        </div>
        <h2 className="mt-4 text-xl font-bold text-slate-900">
          ยังไม่มีข้อมูลแบบสำรวจในระบบ
        </h2>
        <p className="mx-auto mt-2 max-w-lg text-sm text-slate-600">
          เริ่มต้นบันทึกข้อมูลผู้ร่วมเรียนรู้และสถานการณ์ครัวเรือน 7 ด้าน (One Plan)
          สำหรับหน่วยจัดการเรียนรู้ มูลนิธิชุมชนสงขลา (อำเภอสะเดา จังหวัดสงขลา)
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onCreateNew}
            className="inline-flex items-center gap-2 rounded-lg bg-[#1B6B4F] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#14533C] cursor-pointer"
          >
            <FilePlus2 className="h-4 w-4" />
            บันทึกแบบสำรวจรายแรก
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-2.5 print-container">
      {/* 1. Hero Header Banner Using Provided Community Workshop Artwork + Integrated Controls */}
      <section className="overflow-hidden rounded-xl border border-[#22684D] bg-gradient-to-r from-[#165E44] via-[#1C674B] to-[#286A45] text-white shadow-xs">
        {!bannerImgError ? (
          <div className="relative w-full" style={{ aspectRatio: '861 / 129' }}>
            <img
              src="/assets/aistudio/_CA0BE366-4D3E-4F5C-8AFB-EC83E6D7DA4B__248758d0.png"
              alt="แดชบอร์ดสรุปผลการดำเนินงานโครงการ การพัฒนาศักยภาพและสร้างโอกาสการเรียนรู้ในชุมชน กสศ. หน่วยจัดการเรียนรู้ มูลนิธิชุมชนสงขลา"
              referrerPolicy="no-referrer"
              onError={() => setBannerImgError(true)}
              className="block h-full w-full object-fill select-none"
            />
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
            <div>
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-emerald-100">
                <Leaf className="h-3.5 w-3.5 text-emerald-200 shrink-0" />
                <span>กองทุนเพื่อความเสมอภาคทางการศึกษา (กสศ.) · หน่วยจัดการเรียนรู้ มูลนิธิชุมชนสงขลา</span>
              </div>
              <h1 className="mt-0.5 text-lg font-bold text-white">
                แดชบอร์ดสรุปผลการดำเนินงานโครงการ — การพัฒนาศักยภาพและสร้างโอกาสการเรียนรู้ในชุมชน
              </h1>
            </div>
          </div>
        )}

        {/* Single-Row Area Filter & Action Controls Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/15 bg-[#14533C] px-3.5 py-1.5 no-print">
          <div className="flex flex-wrap items-center gap-1">
            <span className="mr-1 inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-100">
              <MapPin className="h-3 w-3 text-emerald-200" />
              พื้นที่:
            </span>
            <button
              type="button"
              onClick={() => onSelectUnit('ทั้งหมด')}
              className={`rounded-md px-2 py-0.5 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums ${
                selectedUnit === 'ทั้งหมด'
                  ? 'bg-white text-[#15573E]'
                  : 'bg-white/12 text-white hover:bg-white/22'
              }`}
            >
              ทั้งหมด ({allActive.length})
            </button>
            {OPERATIONAL_UNITS.map((unit) => {
              const count = allActive.filter((r) => r.operationalUnit === unit).length;
              const active = selectedUnit === unit;
              return (
                <button
                  key={unit}
                  type="button"
                  onClick={() => onSelectUnit(active ? 'ทั้งหมด' : unit)}
                  className={`rounded-md px-2 py-0.5 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums ${
                    active
                      ? 'bg-white text-[#15573E]'
                      : 'bg-white/12 text-white hover:bg-white/22'
                  }`}
                >
                  {unit} ({count})
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <div className="inline-flex rounded-lg bg-black/25 p-0.5">
              <button
                type="button"
                onClick={() => setDisplayMode('chart')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-0.5 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  displayMode === 'chart'
                    ? 'bg-white text-[#15573E]'
                    : 'text-emerald-50 hover:bg-white/10'
                }`}
              >
                <BarChart3 className="h-3 w-3" />
                มุมมองชาร์จ (หน้าเดียว)
              </button>
              <button
                type="button"
                onClick={() => setDisplayMode('table')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-0.5 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  displayMode === 'table'
                    ? 'bg-white text-[#15573E]'
                    : 'text-emerald-50 hover:bg-white/10'
                }`}
              >
                <Table2 className="h-3 w-3" />
                มุมมองตารางละเอียด
              </button>
            </div>

            {onOpenOccupationDashboard && (
              <button
                type="button"
                onClick={onOpenOccupationDashboard}
                className="inline-flex items-center gap-1 rounded-md border border-white/25 bg-white/15 px-2.5 py-0.5 text-[11px] font-semibold text-white hover:bg-white/25 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Briefcase className="h-3 w-3" />
                อาชีพและรายได้
              </button>
            )}

            <button
              type="button"
              onClick={onOpenOnePlan}
              className="inline-flex items-center gap-1 rounded-md border border-white/25 bg-white/15 px-2.5 py-0.5 text-[11px] font-semibold text-white hover:bg-white/25 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <CheckSquare className="h-3 w-3" />
              One Plan
            </button>

            <button
              type="button"
              onClick={onExportExcel}
              className="inline-flex items-center gap-1 rounded-md border border-white/25 bg-white/15 px-2.5 py-0.5 text-[11px] font-semibold text-white hover:bg-white/25 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="h-3 w-3" />
              Excel
            </button>

            <button
              type="button"
              onClick={onPrintPDF}
              className="inline-flex items-center gap-1 rounded-md bg-[#EAF6EE] px-2.5 py-0.5 text-[11px] font-bold text-[#14533B] hover:bg-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Printer className="h-3 w-3" />
              PDF
            </button>
          </div>
        </div>
      </section>

      {/* 2. Top KPI Data Row (Always at the TOP) */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        <button
          type="button"
          onClick={() => onDrillToList({ unitFilter: selectedUnit })}
          className="group flex items-center justify-between rounded-xl border border-[#CFE4D3] bg-[#ECF6EE] px-3 py-2 text-left transition-colors hover:border-[#8BC499] cursor-pointer"
        >
          <div className="min-w-0">
            <p className="text-[11px] font-bold text-[#19533B]">ผู้ร่วมเรียนรู้ทั้งหมด</p>
            <p className="font-mono text-xl font-extrabold text-[#102A20] tabular-nums leading-tight">
              {stats.total}{' '}
              <span className="text-xs font-semibold text-slate-700">คน</span>
            </p>
            <p className="truncate text-[10px] font-medium text-slate-600 tabular-nums">
              ทั่วไป {stats.generalCount} · กสศ. {stats.eefCount}
            </p>
          </div>
          <Users className="h-5 w-5 shrink-0 text-[#1B6B4F]" />
        </button>

        <button
          type="button"
          onClick={() =>
            onDrillToHouseholds({ unitFilter: selectedUnit, typeFilter: 'ALL' })
          }
          className="group flex items-center justify-between rounded-xl border border-[#DCE7DD] bg-white px-3 py-2 text-left transition-colors hover:border-[#8BC499] cursor-pointer"
        >
          <div className="min-w-0">
            <p className="text-[11px] font-bold text-slate-700">ครัวเรือน / สมาชิก</p>
            <p className="font-mono text-xl font-extrabold text-slate-900 tabular-nums leading-tight">
              {householdStats.totalHouseholds}{' '}
              <span className="text-xs font-semibold text-slate-600">หลัง</span>
            </p>
            <p className="truncate text-[10px] font-medium text-slate-600 tabular-nums">
              สมาชิก {householdStats.totalFamilyMembers} · คู่ {householdStats.linkedPairs}
            </p>
          </div>
          <Home className="h-5 w-5 shrink-0 text-[#2E7D5B]" />
        </button>

        <button
          type="button"
          onClick={() => onDrillToList({ unitFilter: selectedUnit })}
          className="group flex items-center justify-between rounded-xl border border-[#D7DEF0] bg-[#EFF2FB] px-3 py-2 text-left transition-colors hover:border-[#9FB1E0] cursor-pointer"
        >
          <div className="min-w-0">
            <p className="text-[11px] font-bold text-[#37358A]">คณะทำงานในพื้นที่</p>
            <p className="font-mono text-xl font-extrabold text-[#1A1E42] tabular-nums leading-tight">
              {stats.teamTotalCount}{' '}
              <span className="text-xs font-semibold text-slate-700">คน</span>
            </p>
            <p className="truncate text-[10px] font-medium text-slate-600 tabular-nums">
              พี่เลี้ยง {stats.mentors.length} · สำรวจ {stats.surveyorCount}
            </p>
          </div>
          <UserCheck className="h-5 w-5 shrink-0 text-[#4745A3]" />
        </button>

        <button
          type="button"
          onClick={() =>
            onDrillToList({
              unitFilter: selectedUnit,
              readinessFilter: readyCount >= upgradeCount ? 'พร้อม' : 'ยกระดับ',
            })
          }
          className="group flex items-center justify-between rounded-xl border border-[#DCE7DD] bg-white px-3 py-2 text-left transition-colors hover:border-[#8BC499] cursor-pointer"
        >
          <div className="min-w-0">
            <p className="text-[11px] font-bold text-slate-700">พร้อม / ยกระดับ</p>
            <p className="font-mono text-xl font-extrabold text-[#185A40] tabular-nums leading-tight">
              {readyPlusUpgrade}{' '}
              <span className="text-xs font-semibold text-[#185A40]">
                ({readyPlusUpgradePct}%)
              </span>
            </p>
            <p className="truncate text-[10px] font-medium text-slate-600 tabular-nums">
              พร้อม {readyCount} · ยกระดับ {upgradeCount}
            </p>
          </div>
          <TrendingUp className="h-5 w-5 shrink-0 text-[#2E7D5B]" />
        </button>

        <button
          type="button"
          onClick={onOpenOnePlan}
          className="group flex items-center justify-between rounded-xl border border-[#DCE7DD] bg-white px-3 py-2 text-left transition-colors hover:border-[#8BC499] cursor-pointer"
        >
          <div className="min-w-0">
            <p className="text-[11px] font-bold text-slate-700">One Plan 7 ด้าน</p>
            <p className="font-mono text-xl font-extrabold text-slate-900 tabular-nums leading-tight">
              {onePlanCompleteCount}{' '}
              <span className="text-xs font-semibold text-[#185A40]">
                ({onePlanCompletePct}%)
              </span>
            </p>
            <p className="truncate text-[10px] font-medium text-slate-600 tabular-nums">
              ยังไม่ครบ 7 ด้าน {incompleteOnePlanCount} คน
            </p>
          </div>
          <CheckSquare className="h-5 w-5 shrink-0 text-[#2E7D5B]" />
        </button>

        <button
          type="button"
          onClick={() =>
            onDrillToCareerPlan({ mode: 'analytics', unitFilter: selectedUnit })
          }
          className="group flex items-center justify-between rounded-xl border border-[#E5DEC3] bg-[#FAF6E8] px-3 py-2 text-left transition-colors hover:border-[#C9B985] cursor-pointer"
        >
          <div className="min-w-0">
            <p className="text-[11px] font-bold text-[#6E5314]">แผนอาชีพ / ภาคี</p>
            <p className="font-mono text-xl font-extrabold text-[#1B4A38] tabular-nums leading-tight">
              {careerDemand.careerPlanPersonCount}{' '}
              <span className="text-xs font-semibold text-slate-700">แผน</span>
            </p>
            <p className="truncate text-[10px] font-medium text-slate-600 tabular-nums">
              {careerDemand.careerPlanHouseholdCount} ครัวเรือน · {stats.partners.length} ภาคี
            </p>
          </div>
          <Briefcase className="h-5 w-5 shrink-0 text-[#8B6A21]" />
        </button>
      </div>

      {displayMode === 'chart' ? (
        /* =====================================================================
           MODE A: SINGLE-SCREEN LAPTOP CHART VIEW (Bento Visual Capture Mode)
           ===================================================================== */
        <div className="space-y-2.5">
          {/* Row 1: 3D Map Diorama (5) + Target/Sex/Age Charts (3) + Staircase & Readiness (4) */}
          <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-12 items-stretch">
            {/* 1A: แผนที่จำลอง 4 พื้นที่ดำเนินงาน + ป๊อบอัพตัวเลขกลุ่มผู้ร่วมเรียนรู้ */}
            <section className="flex flex-col justify-between rounded-xl border border-[#DCE7DD] bg-white p-3 shadow-xs lg:col-span-5">
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <h2 className="flex items-center gap-1.5 text-sm font-bold text-[#133C2C]">
                  <MapPin className="h-4 w-4 text-[#2D7F5E]" />
                  แผนที่พื้นที่ดำเนินงาน อ.สะเดา (4 หน่วยพื้นที่)
                </h2>
                <span className="font-mono text-xs font-bold text-[#185A40] tabular-nums">
                  รวม {allActive.length} คน
                </span>
              </div>

              <SadaoMapDiorama
                unitStats={stats.unitMapStats}
                selectedUnit={selectedUnit}
                onDrillToUnit={(unit) => onDrillToList({ unitFilter: unit })}
                compact
              />
            </section>

            {/* 1B: ภาพรวมกลุ่มเป้าหมาย (วงกลม) + เพศ & ช่วงอายุ (แท่ง) */}
            <section className="flex flex-col justify-between rounded-xl border border-[#DCE7DD] bg-white p-3 shadow-xs lg:col-span-3">
              <div>
                <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-[#ECF2EC]">
                  <h2 className="flex items-center gap-1.5 text-sm font-bold text-[#133C2C]">
                    <Target className="h-4 w-4 text-[#2D7F5E]" />
                    กลุ่มเป้าหมาย เพศ &amp; อายุ
                  </h2>
                  <button
                    type="button"
                    onClick={() => onDrillToList({ unitFilter: selectedUnit })}
                    className="text-[11px] font-bold text-[#1B6B4F] hover:underline cursor-pointer"
                  >
                    ดูรายชื่อ
                  </button>
                </div>

                {/* Target Group 5-Slice Donut */}
                <div className="mt-2 flex items-center gap-2.5">
                  <div className="relative shrink-0">
                    <svg viewBox="0 0 100 100" className="h-24 w-24 -rotate-90">
                      <circle
                        cx="50"
                        cy="50"
                        r={donutRadius}
                        fill="transparent"
                        stroke="#ECF3EC"
                        strokeWidth="16"
                      />
                      {targetDonutSegments.map(
                        (seg) =>
                          seg.arc > 0 && (
                            <circle
                              key={seg.key}
                              cx="50"
                              cy="50"
                              r={donutRadius}
                              fill="transparent"
                              stroke={seg.color}
                              strokeWidth="16"
                              strokeDasharray={`${seg.arc} ${donutCirc}`}
                              strokeDashoffset={-seg.offset}
                            />
                          )
                      )}
                    </svg>
                    <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                      <span className="font-mono text-base font-bold text-[#123829] tabular-nums">
                        {stats.total}
                      </span>
                      <span className="text-[9px] font-medium text-slate-500">คน</span>
                    </div>
                  </div>

                  <div className="min-w-0 flex-1 space-y-1 text-[10.5px]">
                    {targetDonutSegments.map((seg) => (
                      <button
                        key={seg.key}
                        type="button"
                        onClick={() => onDrillToList(seg.preset)}
                        className="flex w-full items-center justify-between gap-1 rounded px-1 py-0.5 text-left hover:bg-[#F3F8F3] cursor-pointer"
                      >
                        <span className="flex min-w-0 items-center gap-1.5 font-medium text-slate-700">
                          <span
                            className="h-2 w-2 shrink-0 rounded-full"
                            style={{ backgroundColor: seg.color }}
                          />
                          <span className="truncate">{seg.label}</span>
                        </span>
                        <span className="shrink-0 font-mono font-bold text-slate-900 tabular-nums">
                          {seg.count}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Compact Bottom Split: Gender Donut Bar + Age Column Bars */}
              <div className="mt-2 border-t border-[#ECF2EC] pt-2">
                <div className="grid grid-cols-2 gap-2">
                  {/* Gender Split Bar */}
                  <div className="rounded-lg border border-[#E6EFE7] bg-[#FAFDF9] p-2">
                    <div className="flex items-center justify-between text-[10px] font-bold text-slate-700">
                      <span>สัดส่วนเพศ</span>
                      <span className="font-mono tabular-nums text-slate-600">
                        ช {stats.malePct}% / ญ {stats.femalePct}%
                      </span>
                    </div>
                    <div className="mt-1.5 flex h-3 w-full overflow-hidden rounded-full bg-[#E6EFE7]">
                      <button
                        type="button"
                        title={`ชาย ${stats.maleCount} คน`}
                        onClick={() =>
                          onDrillToList({ unitFilter: selectedUnit, genderFilter: 'ชาย' })
                        }
                        className="h-full bg-[#639CD9] hover:opacity-90 cursor-pointer"
                        style={{ width: `${stats.malePct}%` }}
                      />
                      <button
                        type="button"
                        title={`หญิง ${stats.femaleCount} คน`}
                        onClick={() =>
                          onDrillToList({ unitFilter: selectedUnit, genderFilter: 'หญิง' })
                        }
                        className="h-full bg-[#E07A98] hover:opacity-90 cursor-pointer"
                        style={{ width: `${stats.femalePct}%` }}
                      />
                    </div>
                    <div className="mt-1.5 flex items-center justify-between text-[10px] font-semibold tabular-nums">
                      <span className="text-[#2D689E]">ชาย {stats.maleCount}</span>
                      <span className="text-[#B34366]">หญิง {stats.femaleCount}</span>
                    </div>
                  </div>

                  {/* Age 3-Column Mini Bar Chart */}
                  <div className="rounded-lg border border-[#E6EFE7] bg-[#FAFDF9] p-2">
                    <p className="text-[10px] font-bold text-slate-700">ช่วงอายุ (ปี)</p>
                    <div className="mt-1 flex h-12 items-end justify-between gap-1.5">
                      {[
                        {
                          key: '15-24' as const,
                          sub: '15-24',
                          val: stats.youthCount,
                          color: 'bg-[#639CD9]',
                        },
                        {
                          key: '25-59' as const,
                          sub: '25-59',
                          val: stats.adultCount,
                          color: 'bg-[#3B8666]',
                        },
                        {
                          key: '60+' as const,
                          sub: '60+',
                          val: stats.seniorCount,
                          color: 'bg-[#9A86D0]',
                        },
                      ].map((age) => {
                        const hPct =
                          age.val === 0
                            ? 10
                            : Math.max(18, Math.round((age.val / stats.maxAgeGroup) * 100));
                        return (
                          <button
                            key={age.key}
                            type="button"
                            onClick={() =>
                              onDrillToList({
                                unitFilter: selectedUnit,
                                ageGroupFilter: age.key,
                              })
                            }
                            className="group flex flex-1 flex-col items-center cursor-pointer"
                          >
                            <span className="font-mono text-[9.5px] font-bold text-slate-900 tabular-nums leading-none">
                              {age.val}
                            </span>
                            <div className="mt-0.5 flex h-6 w-full items-end">
                              <div
                                className={`w-full rounded-t-xs ${age.color} group-hover:opacity-85`}
                                style={{ height: `${hPct}%` }}
                              />
                            </div>
                            <span className="text-[9px] font-semibold text-slate-600 leading-tight">
                              {age.sub}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* 1C: กล่องพี่เลี้ยง & ภาคีเครือข่าย (แทนบันไดความก้าวหน้า) + ระดับความพร้อม */}
            <section className="flex flex-col justify-between rounded-xl border border-[#DCE7DD] bg-white p-3 shadow-xs lg:col-span-4">
              {/* Top: พี่เลี้ยง & ภาคีเครือข่าย */}
              <div>
                <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-[#ECF2EC]">
                  <h2 className="flex items-center gap-1.5 text-sm font-bold text-[#133C2C]">
                    <HeartHandshake className="h-4 w-4 text-[#2D7F5E]" />
                    พี่เลี้ยง &amp; ภาคีเครือข่าย
                  </h2>
                  <span className="font-mono text-[11px] font-semibold text-[#1B6B4F] tabular-nums">
                    พี่เลี้ยง {stats.mentors.length} · ภาคี {stats.partners.length}
                  </span>
                </div>

                <div className="mt-2 grid grid-cols-2 gap-2">
                  {/* พี่เลี้ยงในพื้นที่ */}
                  <div className="rounded-lg border border-[#E6EFE7] bg-[#FAFDF9] p-2">
                    <div className="flex items-center justify-between text-[10.5px] font-bold text-[#144F36]">
                      <span>พี่เลี้ยงผู้ร่วมเรียนรู้</span>
                      <span className="font-mono tabular-nums">
                        {stats.mentors.length} คน
                      </span>
                    </div>
                    <div className="mt-1.5 space-y-1.5 max-h-[108px] overflow-y-auto pr-0.5">
                      {stats.mentors.length === 0 ? (
                        <p className="py-2 text-center text-[10px] text-slate-500">
                          ยังไม่ระบุชื่อพี่เลี้ยง
                        </p>
                      ) : (
                        stats.mentors.slice(0, 4).map(([name, c]) => (
                          <button
                            key={name}
                            type="button"
                            onClick={() =>
                              onDrillToList({
                                unitFilter: selectedUnit,
                                searchText: name,
                              })
                            }
                            className="block w-full text-left hover:opacity-80 cursor-pointer"
                          >
                            <div className="flex items-center justify-between gap-1 text-[10px]">
                              <span className="truncate font-semibold text-slate-800">
                                {name}
                              </span>
                              <span className="shrink-0 font-mono font-bold text-[#185A40] tabular-nums">
                                {c} เคส
                              </span>
                            </div>
                            <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-full bg-[#E5EFE6]">
                              <div
                                className="h-full rounded-full bg-[#3B8666]"
                                style={{
                                  width: `${Math.max(
                                    14,
                                    Math.round((c / stats.maxMentor) * 100)
                                  )}%`,
                                }}
                              />
                            </div>
                          </button>
                        ))
                      )}
                    </div>
                  </div>

                  {/* ภาคีเครือข่ายที่เกี่ยวข้อง */}
                  <div className="rounded-lg border border-[#E6EFE7] bg-[#FAFDF9] p-2">
                    <div className="flex items-center justify-between text-[10.5px] font-bold text-[#1E4E79]">
                      <span>ภาคีเครือข่าย</span>
                      <span className="font-mono tabular-nums">
                        {stats.partners.length} แห่ง
                      </span>
                    </div>
                    <div className="mt-1.5 space-y-1.5 max-h-[108px] overflow-y-auto pr-0.5">
                      {stats.partners.length === 0 ? (
                        <p className="py-2 text-center text-[10px] text-slate-500">
                          ยังไม่ระบุชื่อภาคี
                        </p>
                      ) : (
                        stats.partners.slice(0, 4).map(([name, c]) => (
                          <button
                            key={name}
                            type="button"
                            onClick={() =>
                              onDrillToList({
                                unitFilter: selectedUnit,
                                searchText: name,
                              })
                            }
                            className="block w-full text-left hover:opacity-80 cursor-pointer"
                          >
                            <div className="flex items-center justify-between gap-1 text-[10px]">
                              <span className="truncate font-semibold text-slate-800">
                                {name}
                              </span>
                              <span className="shrink-0 font-mono font-bold text-[#225E8A] tabular-nums">
                                {c}
                              </span>
                            </div>
                            <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-full bg-[#E4EDF6]">
                              <div
                                className="h-full rounded-full bg-[#639CD9]"
                                style={{
                                  width: `${Math.max(
                                    14,
                                    Math.round((c / stats.maxPartner) * 100)
                                  )}%`,
                                }}
                              />
                            </div>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Bottom: Readiness Donut + 3 Status Boxes */}
              <div className="mt-2 border-t border-[#ECF2EC] pt-2">
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span className="text-xs font-bold text-[#133C2C]">
                    ระดับความพร้อมของผู้ร่วมเรียนรู้
                  </span>
                  <span className="font-mono text-[11px] font-semibold text-slate-600 tabular-nums">
                    รวม {stats.total} คน
                  </span>
                </div>
                <div className="flex items-center gap-2.5">
                  <svg viewBox="0 0 100 100" className="h-16 w-16 shrink-0 -rotate-90">
                    <circle
                      cx="50"
                      cy="50"
                      r={donutRadius}
                      fill="transparent"
                      stroke="#ECF3EC"
                      strokeWidth="16"
                    />
                    <circle
                      cx="50"
                      cy="50"
                      r={donutRadius}
                      fill="transparent"
                      stroke="#E07A8E"
                      strokeWidth="16"
                      strokeDasharray={`${notReadyArc} ${donutCirc}`}
                    />
                    <circle
                      cx="50"
                      cy="50"
                      r={donutRadius}
                      fill="transparent"
                      stroke="#E3B65B"
                      strokeWidth="16"
                      strokeDasharray={`${readyArc} ${donutCirc}`}
                      strokeDashoffset={-notReadyArc}
                    />
                    <circle
                      cx="50"
                      cy="50"
                      r={donutRadius}
                      fill="transparent"
                      stroke="#3B8666"
                      strokeWidth="16"
                      strokeDasharray={`${upgradeArc} ${donutCirc}`}
                      strokeDashoffset={-(notReadyArc + readyArc)}
                    />
                  </svg>

                  <div className="grid flex-1 grid-cols-3 gap-1.5">
                    {stats.readinessCounts.map(({ level, count, pct }) => {
                      const cls =
                        level === 'ไม่พร้อม'
                          ? 'border-[#F0C8D2] bg-[#FDF0F3] text-[#872E44]'
                          : level === 'พร้อม'
                            ? 'border-[#EBDCB3] bg-[#FAF4E3] text-[#745615]'
                            : 'border-[#C7E2CD] bg-[#EDF6EE] text-[#154F36]';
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
                          className={`rounded-lg border px-1.5 py-1.5 text-center transition-opacity hover:opacity-90 cursor-pointer ${cls}`}
                        >
                          <p className="text-[10px] font-bold">กลุ่ม{level}</p>
                          <p className="font-mono text-base font-extrabold tabular-nums leading-tight">
                            {count}
                          </p>
                          <p className="font-mono text-[9.5px] font-semibold tabular-nums">
                            {pct}%
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </section>
          </div>

          {/* Row 2: Vulnerabilities Wave + Full 16-Item Table (7) & Occupation/Career Demand (5) */}
          <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-12 items-stretch">
            {/* 2A: ชาร์จคลื่นความเปราะบาง + ตารางความเปราะบางครบ 16 ด้านอยู่ด้านล่าง */}
            <section className="flex flex-col justify-between rounded-xl border border-[#DCE7DD] bg-white p-3 shadow-xs lg:col-span-7">
              <div>
                <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-[#ECF2EC]">
                  <h2 className="flex items-center gap-1.5 text-sm font-bold text-[#133C2C]">
                    <ShieldCheck className="h-4 w-4 text-[#D26982]" />
                    ลักษณะความเปราะบางและการด้อยโอกาส (คลื่นความถี่ &amp; ตารางครบ 16 ด้าน)
                  </h2>
                  <span className="text-[10.5px] font-medium text-slate-500">
                    คลิกเพื่อดูรายชื่อ
                  </span>
                </div>

                {/* Smooth SVG Wave / Area Chart */}
                <div className="mt-2 rounded-lg border border-[#E6EFE7] bg-[#FAFDF9] px-2 py-1.5">
                  <svg
                    viewBox={`0 0 ${waveGeometry.w} ${waveGeometry.h}`}
                    className="h-24 w-full"
                    aria-label="กราฟคลื่นลักษณะความเปราะบาง"
                  >
                    <defs>
                      <linearGradient id="vulnWaveGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#E07A8E" stopOpacity="0.45" />
                        <stop offset="100%" stopColor="#3B8666" stopOpacity="0.06" />
                      </linearGradient>
                    </defs>
                    <line
                      x1="12"
                      y1={waveGeometry.baseLine}
                      x2={waveGeometry.w - 12}
                      y2={waveGeometry.baseLine}
                      stroke="#DCE7DD"
                      strokeWidth="1"
                    />
                    {waveGeometry.areaPath && (
                      <path d={waveGeometry.areaPath} fill="url(#vulnWaveGrad)" />
                    )}
                    {waveGeometry.linePath && (
                      <path
                        d={waveGeometry.linePath}
                        fill="none"
                        stroke="#C8536D"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                      />
                    )}
                    {waveGeometry.points.map((pt) => (
                      <g key={pt.label}>
                        <line
                          x1={pt.x}
                          y1={pt.y}
                          x2={pt.x}
                          y2={waveGeometry.baseLine}
                          stroke="#E5B7C1"
                          strokeDasharray="2 2"
                          strokeWidth="1"
                        />
                        <circle
                          cx={pt.x}
                          cy={pt.y}
                          r="3.5"
                          fill="#FFFFFF"
                          stroke="#C8536D"
                          strokeWidth="2"
                        />
                        <text
                          x={pt.x}
                          y={pt.y - 6}
                          textAnchor="middle"
                          fill="#133C2C"
                          fontSize="10"
                          fontWeight="700"
                        >
                          {pt.count}
                        </text>
                      </g>
                    ))}
                  </svg>

                  {/* Clickable X-axis Wave Labels */}
                  <div className="mt-0.5 grid grid-cols-6 gap-1 text-center">
                    {waveVulns.map((v) => (
                      <button
                        key={v.label}
                        type="button"
                        onClick={() =>
                          onDrillToList({
                            unitFilter: selectedUnit,
                            vulnFilter: v.label,
                          })
                        }
                        title={`${v.label}: ${v.count} คน`}
                        className="truncate rounded px-0.5 py-0.5 text-[9.5px] font-semibold text-slate-700 hover:bg-[#FCECF1] hover:text-[#982E49] cursor-pointer"
                      >
                        {shortenVulnLabel(v.label)}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Full 16-Item Vulnerability 2-Column Table Right Beneath Wave Chart */}
                <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {[stats.vulnCounts.slice(0, 8), stats.vulnCounts.slice(8, 16)].map(
                    (col, colIdx) => (
                      <div
                        key={colIdx}
                        className="overflow-hidden rounded-lg border border-[#D4E2D6] bg-white"
                      >
                        <table className="w-full text-left text-[10.5px]">
                          <thead className="bg-[#E3F0E5] text-[#144330]">
                            <tr>
                              <th className="px-2 py-1 font-bold">ประเภท</th>
                              <th className="px-2 py-1 text-right font-bold">จำนวน</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#ECF2EC]">
                            {col.map((v) => (
                              <tr
                                key={v.label}
                                onClick={() =>
                                  onDrillToList({
                                    unitFilter: selectedUnit,
                                    vulnFilter: v.label,
                                  })
                                }
                                className="cursor-pointer hover:bg-[#F3F8F3]"
                              >
                                <td className="px-2 py-0.5 text-slate-800">{v.label}</td>
                                <td
                                  className={`px-2 py-0.5 text-right font-mono font-bold tabular-nums ${
                                    v.count > 0 ? 'text-[#185A40]' : 'text-slate-400'
                                  }`}
                                >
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
              </div>
            </section>

            {/* 2B: ภาพรวมข้อมูลอาชีพและรายได้ (Isometric 3D Showcase) */}
            <section className="flex flex-col justify-between rounded-xl border border-[#DCE7DD] bg-white p-3 shadow-xs lg:col-span-5">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-[#ECF2EC]">
                  <h2 className="flex items-center gap-1.5 text-sm font-bold text-[#133C2C]">
                    <Briefcase className="h-4 w-4 text-[#2D7F5E]" />
                    ข้อมูลอาชีพและรายได้ (3 มิติ)
                  </h2>
                  <div className="flex items-center gap-1.5">
                    <div className="inline-flex rounded-md border border-[#CFE0D2] bg-[#FAFDF9] p-0.5 text-[10px]">
                      <button
                        type="button"
                        onClick={() => setOccPreviewBasis('current')}
                        className={`rounded px-1.5 py-0.5 font-semibold cursor-pointer ${
                          occPreviewBasis === 'current'
                            ? 'bg-[#1B6B4F] text-white'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        อาชีพปัจจุบัน
                      </button>
                      <button
                        type="button"
                        onClick={() => setOccPreviewBasis('interested')}
                        className={`rounded px-1.5 py-0.5 font-semibold cursor-pointer ${
                          occPreviewBasis === 'interested'
                            ? 'bg-[#1B6B4F] text-white'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        สนใจพัฒนา
                      </button>
                    </div>
                    {onOpenOccupationDashboard && (
                      <button
                        type="button"
                        onClick={onOpenOccupationDashboard}
                        className="inline-flex items-center gap-0.5 text-[11px] font-bold text-[#1B6B4F] hover:underline cursor-pointer whitespace-nowrap"
                      >
                        ดูหน้าเต็ม
                        <ArrowUpRight className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Top Split: Isometric 3D Community Scene + Occupation Donut & Income */}
                <div className="mt-2 grid grid-cols-1 gap-2.5 sm:grid-cols-12 items-stretch">
                  {/* Compact Isometric 3D Community Diorama */}
                  <div className="relative overflow-hidden rounded-lg border border-[#DCE7DD] bg-[#FAFDF8] sm:col-span-6">
                    <div className="relative h-full min-h-[145px] w-full" style={{ aspectRatio: '4 / 3' }}>
                      {!occDioramaError ? (
                        <img
                          src={COMMUNITY_DIORAMA_SRC}
                          alt="ภาพจำลอง 3 มิติวิถีชีวิตและอาชีพในชุมชน"
                          referrerPolicy="no-referrer"
                          onError={() => setOccDioramaError(true)}
                          className="block h-full w-full object-cover select-none"
                        />
                      ) : (
                        <div className="flex h-full w-full flex-col items-center justify-center bg-[#EDF5EE] p-3 text-center text-xs text-[#1B6B4F]">
                          <Briefcase className="mb-1 h-5 w-5" />
                          <span className="font-bold">ภาพรวมอาชีพชุมชน {occPreview.total} คน</span>
                        </div>
                      )}

                      {occPreview.categoryStats.map((stat) => (
                        <button
                          key={stat.category}
                          type="button"
                          onClick={() =>
                            onDrillToList({
                              unitFilter: selectedUnit,
                              mainOccFilter:
                                occPreviewBasis === 'current'
                                  ? stat.category
                                  : undefined,
                              occFilter:
                                occPreviewBasis === 'interested'
                                  ? stat.category
                                  : undefined,
                            })
                          }
                          title={`${stat.category}: ${stat.count} คน (${stat.pct}%)`}
                          style={{
                            left: stat.meta.dioramaLeft,
                            top: stat.meta.dioramaTop,
                          }}
                          className="absolute -translate-x-1/2 -translate-y-1/2 z-10 flex items-center gap-1 rounded border border-slate-300/80 bg-white/95 px-1.5 py-0.5 text-[9.5px] font-bold text-slate-900 shadow-xs transition-transform hover:z-20 hover:scale-105 cursor-pointer whitespace-nowrap tabular-nums"
                        >
                          <span
                            className="h-1.5 w-1.5 shrink-0 rounded-full"
                            style={{ backgroundColor: stat.meta.colorHex }}
                          />
                          <span>{stat.category}</span>
                          <span
                            className="font-mono font-extrabold"
                            style={{ color: stat.meta.colorHex }}
                          >
                            {stat.count}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Donut + Legend + Income Averages */}
                  <div className="flex flex-col justify-between rounded-lg border border-[#E6EFE7] bg-[#FAFDF9] p-2 sm:col-span-6">
                    <div className="flex items-center gap-2">
                      <div className="relative shrink-0">
                        <svg viewBox="0 0 88 88" className="h-20 w-20 -rotate-90">
                          <circle
                            cx="44"
                            cy="44"
                            r={occPreview.donutRadius}
                            fill="transparent"
                            stroke="#E8F1E9"
                            strokeWidth="13"
                          />
                          {occPreview.categoryStats.map(
                            (seg) =>
                              seg.arc > 0 && (
                                <circle
                                  key={seg.category}
                                  cx="44"
                                  cy="44"
                                  r={occPreview.donutRadius}
                                  fill="transparent"
                                  stroke={seg.meta.colorHex}
                                  strokeWidth="13"
                                  strokeDasharray={`${seg.arc} ${occPreview.donutCirc}`}
                                  strokeDashoffset={-seg.offset}
                                />
                              )
                          )}
                        </svg>
                        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                          <span className="font-mono text-sm font-extrabold text-[#123829] tabular-nums leading-none">
                            {occPreview.total}
                          </span>
                          <span className="text-[8.5px] font-medium text-slate-500">
                            คน
                          </span>
                        </div>
                      </div>

                      <div className="min-w-0 flex-1 space-y-0.5 text-[10px]">
                        {occPreview.categoryStats.map((seg) => (
                          <button
                            key={seg.category}
                            type="button"
                            onClick={() =>
                              onDrillToList({
                                unitFilter: selectedUnit,
                                mainOccFilter:
                                  occPreviewBasis === 'current'
                                    ? seg.category
                                    : undefined,
                                occFilter:
                                  occPreviewBasis === 'interested'
                                    ? seg.category
                                    : undefined,
                              })
                            }
                            className="flex w-full items-center justify-between gap-1 rounded px-1 py-0.5 text-left hover:bg-[#EDF6EE] cursor-pointer"
                          >
                            <span className="flex min-w-0 items-center gap-1 text-slate-800">
                              <span
                                className="h-2 w-2 shrink-0 rounded-xs"
                                style={{ backgroundColor: seg.meta.colorHex }}
                              />
                              <span className="truncate font-medium">
                                {seg.category}
                              </span>
                            </span>
                            <span className="shrink-0 font-mono font-bold text-slate-900 tabular-nums">
                              {seg.count} ({seg.pct}%)
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Real Income Summary */}
                    <div className="mt-2 flex items-center justify-between gap-1.5 border-t border-[#E4EEE5] pt-1.5 text-[10px] tabular-nums">
                      <span className="flex items-center gap-1 font-semibold text-[#185A40]">
                        <Wallet className="h-3 w-3 shrink-0" />
                        รายได้เฉลี่ย/ด.
                      </span>
                      <span className="font-mono font-bold text-slate-900">
                        ผู้เรียน {occPreview.learnerAvgIncome.toLocaleString()} ·
                        ครัวเรือน {occPreview.householdAvgIncome.toLocaleString()} บ.
                      </span>
                    </div>
                  </div>
                </div>

                {/* Top Skill Needs Horizontal Bars */}
                <div className="mt-2 rounded-lg border border-[#E6EFE7] bg-[#FAFDF9] px-2.5 py-2">
                  <div className="mb-1 flex items-center justify-between text-[10.5px] font-bold text-[#133C2C]">
                    <span>ความต้องการพัฒนาทักษะ (ข้อมูลจริง)</span>
                    <button
                      type="button"
                      onClick={() =>
                        onDrillToCareerPlan({
                          mode: 'analytics',
                          unitFilter: selectedUnit,
                        })
                      }
                      className="text-[10px] font-semibold text-[#1B6B4F] hover:underline cursor-pointer"
                    >
                      แผนอาชีพ ({careerDemand.careerPlanPersonCount} คน) →
                    </button>
                  </div>
                  <div className="grid grid-cols-1 gap-x-3 gap-y-1 sm:grid-cols-2">
                    {occPreview.skillNeedStats.slice(0, 4).map((need) => {
                      const NeedIcon = need.icon;
                      const wPct =
                        need.count === 0
                          ? 0
                          : Math.max(
                              10,
                              Math.round(
                                (need.count / occPreview.maxSkillNeed) * 100
                              )
                            );
                      return (
                        <button
                          key={need.id}
                          type="button"
                          onClick={() =>
                            onDrillToCareerPlan({
                              mode: 'analytics',
                              unitFilter: selectedUnit,
                            })
                          }
                          className="block w-full text-left hover:opacity-85 cursor-pointer"
                        >
                          <div className="flex items-center justify-between gap-1 text-[10px]">
                            <span className="flex min-w-0 items-center gap-1 font-semibold text-slate-700">
                              <NeedIcon className={`h-3 w-3 shrink-0 ${need.iconText}`} />
                              <span className="truncate">{need.label}</span>
                            </span>
                            <span className="shrink-0 font-mono font-bold text-slate-900 tabular-nums">
                              {need.count} ({need.pct}%)
                            </span>
                          </div>
                          <div className={`mt-0.5 h-1.5 w-full overflow-hidden rounded-full ${need.trackBg}`}>
                            <div
                              className="h-full rounded-full"
                              style={{
                                width: `${wPct}%`,
                                backgroundColor: need.color,
                              }}
                            />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* 5 Mini Isometric Occupation Thumbnails */}
              <div className="mt-2 grid grid-cols-5 gap-1.5">
                {occPreview.categoryStats.map((item) => {
                  const Icon = item.meta.icon;
                  const broken = Boolean(occCardImgErrors[item.category]);
                  return (
                    <button
                      key={item.category}
                      type="button"
                      onClick={() =>
                        onDrillToList({
                          unitFilter: selectedUnit,
                          mainOccFilter:
                            occPreviewBasis === 'current'
                              ? item.category
                              : undefined,
                          occFilter:
                            occPreviewBasis === 'interested'
                              ? item.category
                              : undefined,
                        })
                      }
                      className={`group overflow-hidden rounded-lg border text-left transition-transform hover:-translate-y-0.5 cursor-pointer ${item.meta.cardBg} ${item.meta.cardBorder}`}
                    >
                      <div className="relative w-full bg-white" style={{ aspectRatio: '16 / 9' }}>
                        {!broken ? (
                          <img
                            src={item.meta.imageSrc}
                            alt={item.meta.imageAlt}
                            referrerPolicy="no-referrer"
                            onError={() =>
                              setOccCardImgErrors((prev) => ({
                                ...prev,
                                [item.category]: true,
                              }))
                            }
                            className="block h-full w-full object-cover select-none"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center bg-slate-100">
                            <Icon className={`h-4 w-4 ${item.meta.accentText}`} />
                          </div>
                        )}
                      </div>
                      <div className="px-1.5 py-1">
                        <p className={`truncate text-[9.5px] font-bold ${item.meta.accentText}`}>
                          {item.category}
                        </p>
                        <p className="truncate font-mono text-[9.5px] font-bold text-slate-900 tabular-nums">
                          {item.count} คน ({item.pct}%)
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>

          {/* Subtle Single-Line Botanical Footer Ribbon */}
          <footer className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#DCE7DD] bg-[#FBFDF9] px-4 py-1.5 text-[11px] font-semibold text-[#1E6B4B]">
            <span className="flex items-center gap-1.5">
              <Leaf className="h-3.5 w-3.5 text-[#3B8666]" />
              เรียนรู้ เติบโต ไปด้วยกัน · หน่วยจัดการเรียนรู้ มูลนิธิชุมชนสงขลา
            </span>
            <span className="text-[#185A40]">
              กสศ. ร่วมสร้างโอกาส เพื่ออนาคตที่ดีกว่า
            </span>
          </footer>
        </div>
      ) : (
        /* =====================================================================
           MODE B: DETAILED TABLE VIEW (All Full Tables & Directories on Top)
           ===================================================================== */
        <div className="space-y-4">
          {/* Table Row 1: Simulated Map + Detailed Tables for Areas, Target/Sex/Age & Readiness */}
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-12 items-stretch">
            {/* แผนที่จำลอง + ตารางพื้นที่ดำเนินงาน */}
            <section className="flex flex-col justify-between rounded-2xl border border-[#DCE7DD] bg-white p-4 shadow-xs xl:col-span-5">
              <div>
                <div className="mb-2 flex items-center justify-between border-b border-[#ECF2EC] pb-2">
                  <h2 className="flex items-center gap-2 text-base font-bold text-[#133C2C]">
                    <MapPin className="h-4 w-4 text-[#2D7F5E]" />
                    พื้นที่ดำเนินงาน อ.สะเดา (แผนที่จำลอง &amp; ตาราง)
                  </h2>
                  <span className="font-mono text-xs font-bold text-[#185A40] tabular-nums">
                    รวม {allActive.length} คน
                  </span>
                </div>

                <SadaoMapDiorama
                  unitStats={stats.unitMapStats}
                  selectedUnit={selectedUnit}
                  onDrillToUnit={(unit) => onDrillToList({ unitFilter: unit })}
                />

                <div className="mt-3 overflow-hidden rounded-xl border border-[#D4E2D6] bg-white">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#E3F0E5] text-[#144330]">
                      <tr>
                        <th className="px-3 py-2 font-bold">พื้นที่ดำเนินงาน</th>
                        <th className="px-2.5 py-2 text-right font-bold">ด้อยโอกาส</th>
                        <th className="px-2.5 py-2 text-right font-bold">ทุน กสศ.</th>
                        <th className="px-3 py-2 text-right font-bold">รวม (ร้อยละ)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#ECF2EC]">
                      {stats.unitMapStats.map((u) => (
                        <tr
                          key={u.unit}
                          onClick={() => onDrillToList({ unitFilter: u.unit })}
                          className="cursor-pointer hover:bg-[#F3F8F3]"
                        >
                          <td className="px-3 py-2 font-semibold text-slate-900">
                            {u.unit}
                          </td>
                          <td className="px-2.5 py-2 text-right font-mono text-slate-700 tabular-nums">
                            {u.generalCount}
                          </td>
                          <td className="px-2.5 py-2 text-right font-mono text-[#9A5B13] tabular-nums">
                            {u.eefCount}
                          </td>
                          <td className="px-3 py-2 text-right font-mono font-bold text-[#185A40] tabular-nums">
                            {u.count} คน ({u.pct}%)
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>

            {/* ตารางจำแนกกลุ่มเป้าหมาย เพศ และช่วงอายุ */}
            <section className="flex flex-col justify-between rounded-2xl border border-[#DCE7DD] bg-white p-4 shadow-xs xl:col-span-4">
              <div>
                <div className="flex items-center justify-between border-b border-[#ECF2EC] pb-2">
                  <h2 className="flex items-center gap-2 text-base font-bold text-[#133C2C]">
                    <Users className="h-4 w-4 text-[#2D7F5E]" />
                    จำแนกกลุ่มเป้าหมาย เพศ และช่วงอายุ
                  </h2>
                  <button
                    type="button"
                    onClick={() => onDrillToList({ unitFilter: selectedUnit })}
                    className="inline-flex items-center gap-1 text-xs font-bold text-[#1B6B4F] hover:underline cursor-pointer"
                  >
                    ดูทั้งหมด
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      onDrillToList({
                        unitFilter: selectedUnit,
                        groupFilter: 'general_underprivileged',
                      })
                    }
                    className="flex items-center justify-between rounded-xl border border-[#CFE6D4] bg-[#ECF7EE] px-3 py-2 text-left hover:border-[#8BC499] cursor-pointer"
                  >
                    <span className="truncate text-xs font-bold text-[#154A34]">
                      {TARGET_GROUP_SHORT_LABELS.general_underprivileged}
                    </span>
                    <span className="ml-2 font-mono text-base font-bold text-[#154A34] tabular-nums">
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
                    className="flex items-center justify-between rounded-xl border border-[#F0D5BA] bg-[#FDF4EB] px-3 py-2 text-left hover:border-[#DEAB7A] cursor-pointer"
                  >
                    <span className="truncate text-xs font-bold text-[#7D4719]">
                      {TARGET_GROUP_SHORT_LABELS.eef_scholarship_household}
                    </span>
                    <span className="ml-2 font-mono text-base font-bold text-[#7D4719] tabular-nums">
                      {stats.eefCount}
                    </span>
                  </button>
                </div>

                <div className="mt-3 overflow-hidden rounded-xl border border-[#D4E2D6] bg-white">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#E3F0E5] text-[#144330]">
                      <tr>
                        <th className="px-3 py-2 font-bold">ข้อมูลจำแนก</th>
                        <th className="px-3 py-2 text-right font-bold">จำนวน</th>
                        <th className="px-3 py-2 text-right font-bold">สัดส่วน</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#ECF2EC]">
                      {[
                        {
                          label: 'เพศชาย',
                          count: stats.maleCount,
                          pct: `${stats.malePct}%`,
                          onClick: () =>
                            onDrillToList({
                              unitFilter: selectedUnit,
                              genderFilter: 'ชาย',
                            }),
                        },
                        {
                          label: 'เพศหญิง',
                          count: stats.femaleCount,
                          pct: `${stats.femalePct}%`,
                          onClick: () =>
                            onDrillToList({
                              unitFilter: selectedUnit,
                              genderFilter: 'หญิง',
                            }),
                        },
                        {
                          label: 'ช่วงอายุ 15-24 ปี (เยาวชน)',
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
                          label: 'ช่วงอายุ 25-59 ปี (วัยแรงงาน)',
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
                          className="cursor-pointer hover:bg-[#F3F8F3]"
                        >
                          <td className="px-3 py-2 font-medium text-slate-800">
                            {row.label}
                          </td>
                          <td className="px-3 py-2 text-right font-mono font-bold text-[#185A40] tabular-nums">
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
              </div>

              <div className="mt-3 border-t border-[#ECF2EC] pt-2 text-xs text-slate-600 tabular-nums">
                รวม{' '}
                <button
                  type="button"
                  onClick={() => onDrillToHouseholds({ unitFilter: selectedUnit })}
                  className="font-bold text-[#1B6B4F] underline cursor-pointer"
                >
                  {householdStats.totalHouseholds} ครัวเรือน
                </button>{' '}
                · สมาชิกในบ้านรวม{' '}
                <strong className="text-slate-900">
                  {householdStats.totalFamilyMembers} คน
                </strong>
              </div>
            </section>

            {/* ตารางระดับความพร้อมของผู้ร่วมเรียนรู้ */}
            <section className="flex flex-col justify-between rounded-2xl border border-[#DCE7DD] bg-white p-4 shadow-xs xl:col-span-3">
              <div>
                <div className="flex items-center justify-between border-b border-[#ECF2EC] pb-2">
                  <h2 className="flex items-center gap-2 text-base font-bold text-[#133C2C]">
                    <UserCheck className="h-4 w-4 text-[#2D7F5E]" />
                    ระดับความพร้อมของผู้ร่วมเรียนรู้
                  </h2>
                </div>

                <div className="mt-3 overflow-hidden rounded-xl border border-[#D4E2D6] bg-white">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#E3F0E5] text-[#144330]">
                      <tr>
                        <th className="px-3 py-2 font-bold">ระดับความพร้อม</th>
                        <th className="px-3 py-2 text-right font-bold">จำนวน</th>
                        <th className="px-3 py-2 text-right font-bold">สัดส่วน</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#ECF2EC]">
                      {stats.readinessCounts.map(({ level, count, pct }) => (
                        <tr
                          key={level}
                          onClick={() =>
                            onDrillToList({
                              unitFilter: selectedUnit,
                              readinessFilter: level,
                            })
                          }
                          className="cursor-pointer hover:bg-[#F3F8F3]"
                        >
                          <td className="px-3 py-2 font-semibold text-slate-900">
                            กลุ่ม{level}
                          </td>
                          <td className="px-3 py-2 text-right font-mono font-bold text-[#185A40] tabular-nums">
                            {count} คน
                          </td>
                          <td className="px-3 py-2 text-right font-mono text-slate-700 tabular-nums">
                            {pct}%
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>
          </div>

          {/* Table Row 2: Full 16 Vulnerabilities + Survey Career Tables + Mentors & Partners */}
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-12 items-stretch">
            {/* ตารางลักษณะความเปราะบางครบ 16 ด้าน */}
            <section className="rounded-2xl border border-[#DCE7DD] bg-white p-4 shadow-xs xl:col-span-5">
              <div className="flex items-center justify-between border-b border-[#ECF2EC] pb-2">
                <h2 className="text-base font-bold text-[#133C2C]">
                  ลักษณะความเปราะบางและการด้อยโอกาส (ครบ 16 ด้าน)
                </h2>
              </div>
              <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
                {[stats.vulnCounts.slice(0, 8), stats.vulnCounts.slice(8, 16)].map(
                  (col, colIdx) => (
                    <div
                      key={colIdx}
                      className="overflow-hidden rounded-xl border border-[#D4E2D6] bg-white"
                    >
                      <table className="w-full text-left text-xs">
                        <thead className="bg-[#E3F0E5] text-[#144330]">
                          <tr>
                            <th className="px-2.5 py-1.5 font-bold">ประเภท</th>
                            <th className="px-2.5 py-1.5 text-right font-bold">จำนวน</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#ECF2EC]">
                          {col.map((v) => (
                            <tr
                              key={v.label}
                              onClick={() =>
                                onDrillToList({
                                  unitFilter: selectedUnit,
                                  vulnFilter: v.label,
                                })
                              }
                              className="cursor-pointer hover:bg-[#F3F8F3]"
                            >
                              <td className="px-2.5 py-1.5 text-slate-800">{v.label}</td>
                              <td className="px-2.5 py-1.5 text-right font-mono font-bold text-[#185A40] tabular-nums">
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
            </section>

            {/* ตารางความต้องการด้านอาชีพ (สำรวจ) */}
            <section className="rounded-2xl border border-[#DCE7DD] bg-white p-4 shadow-xs xl:col-span-4">
              <div className="flex items-center justify-between border-b border-[#ECF2EC] pb-2">
                <h2 className="flex items-center gap-2 text-base font-bold text-[#133C2C]">
                  <Briefcase className="h-4 w-4 text-[#2D7F5E]" />
                  ความต้องการพัฒนาอาชีพ (สำรวจ)
                </h2>
              </div>
              <div className="mt-3 space-y-3">
                <div className="overflow-hidden rounded-xl border border-[#D4E2D6] bg-white">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#E3F0E5] text-[#144330]">
                      <tr>
                        <th className="px-3 py-1.5 font-bold">ประเภทอาชีพสนใจ</th>
                        <th className="px-3 py-1.5 text-right font-bold">จำนวน</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#ECF2EC]">
                      {stats.occupationCounts.map((item) => (
                        <tr
                          key={item.cat}
                          onClick={() =>
                            onDrillToList({
                              unitFilter: selectedUnit,
                              occFilter: item.cat,
                            })
                          }
                          className="cursor-pointer hover:bg-[#F3F8F3]"
                        >
                          <td className="px-3 py-1.5 text-slate-800">{item.cat}</td>
                          <td className="px-3 py-1.5 text-right font-mono font-bold text-[#185A40] tabular-nums">
                            {item.count} คน
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="overflow-hidden rounded-xl border border-[#D4E2D6] bg-white">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#E3F0E5] text-[#144330]">
                      <tr>
                        <th className="px-3 py-1.5 font-bold">ความต้องการสนับสนุน</th>
                        <th className="px-3 py-1.5 text-right font-bold">จำนวน</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#ECF2EC]">
                      {stats.careerNeedCounts.map((item) => (
                        <tr
                          key={item.need}
                          onClick={() =>
                            onDrillToList({
                              unitFilter: selectedUnit,
                              searchText: item.need,
                            })
                          }
                          className="cursor-pointer hover:bg-[#F3F8F3]"
                        >
                          <td className="px-3 py-1.5 text-slate-800">{item.need}</td>
                          <td className="px-3 py-1.5 text-right font-mono font-bold text-[#185A40] tabular-nums">
                            {item.count} คน
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>

            {/* พี่เลี้ยงและภาคีเครือข่ายทั้งหมด */}
            <section className="flex flex-col justify-between rounded-2xl border border-[#DCE7DD] bg-white p-4 shadow-xs xl:col-span-3">
              <div className="space-y-4">
                <div>
                  <div className="flex items-center justify-between border-b border-[#ECF2EC] pb-2">
                    <h2 className="flex items-center gap-1.5 text-sm font-bold text-[#133C2C]">
                      <UserCheck className="h-4 w-4 text-[#2D7F5E]" />
                      พี่เลี้ยงผู้ร่วมเรียนรู้
                    </h2>
                    <span className="font-mono text-xs font-bold text-[#1B6B4F] tabular-nums">
                      {stats.mentors.length} คน
                    </span>
                  </div>
                  <div className="mt-2 max-h-40 space-y-1.5 overflow-y-auto pr-1 text-xs">
                    {stats.mentors.length === 0 ? (
                      <p className="py-3 text-center text-slate-500">
                        ยังไม่ได้ระบุชื่อพี่เลี้ยง
                      </p>
                    ) : (
                      stats.mentors.map(([name, c]) => (
                        <button
                          key={name}
                          type="button"
                          onClick={() =>
                            onDrillToList({
                              unitFilter: selectedUnit,
                              searchText: name,
                            })
                          }
                          className="flex w-full items-center justify-between rounded-lg border border-[#E6EFE7] bg-[#FAFDF9] px-2.5 py-1.5 text-left hover:bg-[#EFF7F0] cursor-pointer"
                        >
                          <span className="truncate font-semibold text-slate-900">
                            {name}
                          </span>
                          <span className="font-mono font-bold text-[#185A40] tabular-nums">
                            {c} เคส
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between border-b border-[#ECF2EC] pb-2">
                    <h2 className="flex items-center gap-1.5 text-sm font-bold text-[#133C2C]">
                      <Building2 className="h-4 w-4 text-[#2D7F5E]" />
                      ภาคีเครือข่ายที่เกี่ยวข้อง
                    </h2>
                    <span className="font-mono text-xs font-bold text-[#1B6B4F] tabular-nums">
                      {stats.partners.length} แห่ง
                    </span>
                  </div>
                  <div className="mt-2 max-h-48 space-y-1.5 overflow-y-auto pr-1 text-xs">
                    {stats.partners.length === 0 ? (
                      <p className="py-3 text-center text-slate-500">
                        ยังไม่ได้ระบุชื่อภาคีหน่วยงาน
                      </p>
                    ) : (
                      stats.partners.map(([name, c], idx) => (
                        <button
                          key={name}
                          type="button"
                          onClick={() =>
                            onDrillToList({
                              unitFilter: selectedUnit,
                              searchText: name,
                            })
                          }
                          className="flex w-full items-center justify-between gap-2 rounded-lg border border-[#E6EFE7] bg-[#FAFDF9] px-2.5 py-1.5 text-left hover:bg-[#EFF7F0] cursor-pointer"
                        >
                          <span className="flex min-w-0 items-center gap-2">
                            <span
                              className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${
                                PARTNER_BADGE_STYLES[idx % PARTNER_BADGE_STYLES.length]
                              }`}
                            >
                              <Building2 className="h-3 w-3" />
                            </span>
                            <span className="truncate font-semibold text-slate-800">
                              {name}
                            </span>
                          </span>
                          <span className="shrink-0 font-mono font-bold text-[#185A40] tabular-nums">
                            {c} เคส
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </section>
          </div>

          {/* Table Row 3: Full Career Demand & Business Plan Tables */}
          <section className="rounded-2xl border border-[#DCE7DD] bg-white p-4 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#ECF2EC] pb-3">
              <div>
                <h2 className="flex items-center gap-2 text-base font-bold text-[#133C2C]">
                  <Sparkles className="h-4 w-4 text-[#2D7F5E]" />
                  สรุปความต้องการด้านอาชีพและแผนพัฒนาธุรกิจ (ตารางบุคคลและครัวเรือน)
                </h2>
                <p className="mt-0.5 text-xs font-medium text-slate-600 tabular-nums">
                  มีแผนอาชีพแล้ว{' '}
                  <strong className="text-[#185A40]">
                    {careerDemand.careerPlanPersonCount} บุคคล
                  </strong>{' '}
                  /{' '}
                  <strong className="text-[#185A40]">
                    {careerDemand.careerPlanHouseholdCount} ครัวเรือน
                  </strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  onDrillToCareerPlan({
                    mode: 'analytics',
                    unitFilter: selectedUnit,
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#C7E0CC] bg-[#F2F8F3] px-3 py-1.5 text-xs font-bold text-[#14533B] hover:bg-[#E4F2E6] cursor-pointer no-print"
              >
                <Home className="h-3.5 w-3.5 text-[#1B6B4F]" />
                เปิดรายละเอียดแผนพัฒนาอาชีพทั้งหมด
              </button>
            </div>

            <div className="mt-3 grid grid-cols-1 gap-4 xl:grid-cols-2">
              {/* Target Occupation Groups Table */}
              <div className="space-y-3 rounded-xl border border-[#DCE7DD] bg-[#F8FBF8] p-3">
                <h3 className="text-sm font-bold text-[#133C2C]">
                  หมวดหมู่อาชีพเป้าหมาย
                </h3>
                <div className="overflow-hidden rounded-lg border border-[#D4E2D6] bg-white">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#E3F0E5] text-[#144330]">
                      <tr>
                        <th className="px-3 py-2 font-bold">หมวดหมู่อาชีพเป้าหมาย</th>
                        <th className="w-24 px-3 py-2 text-right font-bold">บุคคล</th>
                        <th className="w-24 px-3 py-2 text-right font-bold">ครัวเรือน</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#ECF2EC]">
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
                          className="cursor-pointer hover:bg-[#F3F8F3]"
                        >
                          <td className="px-3 py-2 font-medium text-slate-900">
                            {group.shortTitle}
                          </td>
                          <td
                            className={`px-3 py-2 text-right font-mono font-bold tabular-nums ${
                              group.personCount > 0 ? 'text-[#185A40]' : 'text-slate-400'
                            }`}
                          >
                            {group.personCount} คน
                          </td>
                          <td
                            className={`px-3 py-2 text-right font-mono font-bold tabular-nums ${
                              group.householdCount > 0
                                ? 'text-[#2D689E]'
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

                {careerDemand.topOccupations.length > 0 && (
                  <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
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
                        className="flex items-center justify-between gap-2 rounded-lg border border-[#DCE7DD] bg-white px-2.5 py-1.5 text-left text-xs hover:border-[#8BC499] cursor-pointer"
                      >
                        <span className="truncate font-semibold text-slate-900">
                          {item.label}
                        </span>
                        <span className="shrink-0 font-mono text-[11px] font-bold text-[#185A40] tabular-nums">
                          {item.personCount} / {item.householdCount}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Development Need Groups Table */}
              <div className="space-y-3 rounded-xl border border-[#DCE7DD] bg-[#F8FBF8] p-3">
                <h3 className="text-sm font-bold text-[#133C2C]">
                  ความต้องการพัฒนาอาชีพ ทักษะ และการสร้างรายได้
                </h3>
                <div className="overflow-hidden rounded-lg border border-[#D4E2D6] bg-white">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#E3F0E5] text-[#144330]">
                      <tr>
                        <th className="px-3 py-2 font-bold">
                          ด้านความต้องการพัฒนาอาชีพและทักษะ
                        </th>
                        <th className="w-24 px-3 py-2 text-right font-bold">บุคคล</th>
                        <th className="w-24 px-3 py-2 text-right font-bold">ครัวเรือน</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#ECF2EC]">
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
                          className="cursor-pointer hover:bg-[#F3F8F3]"
                        >
                          <td className="px-3 py-2 font-medium text-slate-900">
                            {group.shortTitle}
                          </td>
                          <td
                            className={`px-3 py-2 text-right font-mono font-bold tabular-nums ${
                              group.personCount > 0 ? 'text-[#5A4798]' : 'text-slate-400'
                            }`}
                          >
                            {group.personCount} คน
                          </td>
                          <td
                            className={`px-3 py-2 text-right font-mono font-bold tabular-nums ${
                              group.householdCount > 0
                                ? 'text-[#8E6116]'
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

                {careerDemand.topNeeds.length > 0 && (
                  <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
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
                        className="flex items-center justify-between gap-2 rounded-lg border border-[#DCE7DD] bg-white px-2.5 py-1.5 text-left text-xs hover:border-[#8BC499] cursor-pointer"
                      >
                        <span className="truncate font-semibold text-slate-900">
                          {item.label}
                        </span>
                        <span className="shrink-0 font-mono text-[11px] font-bold text-[#185A40] tabular-nums">
                          {item.personCount} / {item.householdCount}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* Botanical Rolling Hills Footer */}
          <footer className="relative overflow-hidden rounded-2xl border border-[#DCE7DD] bg-[#FBFDF9] no-print">
            <div className="relative z-10 flex flex-col items-center justify-between gap-2 px-6 py-4 sm:flex-row">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#1E6B4B]">
                <CheckCircle2 className="h-4 w-4 text-[#3B8666]" />
                <span>เรียนรู้ เติบโต ไปด้วยกัน · หน่วยจัดการเรียนรู้ มูลนิธิชุมชนสงขลา</span>
              </div>
              <p className="text-xs font-semibold text-[#185A40]">
                กสศ. ร่วมสร้างโอกาส เพื่ออนาคตที่ดีกว่า
              </p>
            </div>
            <svg
              viewBox="0 0 1200 72"
              preserveAspectRatio="none"
              className="block h-10 w-full"
              aria-hidden="true"
            >
              <path
                d="M0 44 Q180 14 400 38 T820 32 T1200 40 L1200 72 L0 72 Z"
                fill="#DCEAD4"
              />
              <path
                d="M0 54 Q260 28 540 48 T1040 40 L1200 48 L1200 72 L0 72 Z"
                fill="#C7DFBF"
              />
              <path
                d="M0 64 Q360 46 720 60 T1200 54 L1200 72 L0 72 Z"
                fill="#B1D3A7"
              />
            </svg>
          </footer>
        </div>
      )}
    </div>
  );
};

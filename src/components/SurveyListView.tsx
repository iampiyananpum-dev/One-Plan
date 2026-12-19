import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Briefcase,
  CheckCircle2,
  ClipboardCheck,
  CloudOff,
  Download,
  Edit3,
  FileText,
  Home,
  Link2,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Users,
} from 'lucide-react';
import {
  OCCUPATION_CATEGORIES,
  OPERATIONAL_UNITS,
  OccupationCategory,
  OperationalUnit,
  READINESS_LEVELS,
  ReadinessLevel,
  SpecialDataFilter,
  SurveyListPreset,
  SurveyRecord,
  TARGET_GROUP_SHORT_LABELS,
  TargetGroup,
  VULNERABILITY_OPTIONS,
  normalizeCareerPlan,
} from '../types/survey';
import {
  RecordHighlightInfo,
  getRecordCompletenessAndTags,
  matchesSpecialDataFilter,
} from '../utils/anomalies';
import {
  buildHouseholdUnits,
  formatLearnerFullName,
  getPairedPartner,
} from '../utils/householdGrouping';

interface SurveyListViewProps {
  records: SurveyRecord[];
  initialFilterAnomaliesOnly?: boolean;
  drillPreset?: SurveyListPreset | null;
  onEdit: (record: SurveyRecord) => void;
  onDelete: (record: SurveyRecord) => void;
  onCreateNew: () => void;
  onViewOnePlan: (record: SurveyRecord) => void;
  onViewCareerPlan?: (record: SurveyRecord) => void;
  onOpenLinkModal?: (learnerId?: string) => void;
  onOpenHouseholds?: () => void;
  onExportExcel: (filteredRecords: SurveyRecord[]) => void;
}

const SURVEY_ASSETS = {
  heroDiorama: '/src/assets/images/survey_hero_diorama_1797646203685.jpg',
  learners3d: '/src/assets/images/survey_learners_3d_1797646205101.jpg',
  household3d: '/src/assets/images/survey_household_3d_1797646204865.jpg',
  checklist3d: '/src/assets/images/survey_checklist_3d_1797646204688.jpg',
  studyTree3d: '/src/assets/images/survey_study_tree_3d_1797646205735.jpg',
  footerVillage: '/src/assets/images/survey_footer_village_1797646206817.jpg',
} as const;

interface SafeDioramaImageProps {
  src: string;
  alt: string;
  className?: string;
  fallbackClassName?: string;
  fallbackIcon: React.ComponentType<{ className?: string }>;
}

const SafeDioramaImage: React.FC<SafeDioramaImageProps> = ({
  src,
  alt,
  className = '',
  fallbackClassName = '',
  fallbackIcon: FallbackIcon,
}) => {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`flex items-center justify-center rounded-2xl bg-gradient-to-br from-[#E4F4EC] to-[#E6F2FC] text-[#1B6B4F] ${fallbackClassName}`}
        aria-label={alt}
      >
        <FallbackIcon className="h-7 w-7 opacity-80" />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      decoding="async"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};

export const SurveyListView: React.FC<SurveyListViewProps> = ({
  records,
  initialFilterAnomaliesOnly = false,
  drillPreset = null,
  onEdit,
  onDelete,
  onCreateNew,
  onViewOnePlan,
  onViewCareerPlan,
  onOpenLinkModal,
  onOpenHouseholds,
  onExportExcel,
}) => {
  const tableSectionRef = useRef<HTMLElement | null>(null);
  const [searchText, setSearchText] = useState('');
  const [unitFilter, setUnitFilter] = useState<OperationalUnit | 'ทั้งหมด'>('ทั้งหมด');
  const [groupFilter, setGroupFilter] = useState<TargetGroup | 'ทั้งหมด'>('ทั้งหมด');
  const [readinessFilter, setReadinessFilter] = useState<ReadinessLevel | 'ทั้งหมด'>('ทั้งหมด');
  const [vulnFilter, setVulnFilter] = useState<string>('ทั้งหมด');
  const [occFilter, setOccFilter] = useState<string>('ทั้งหมด');
  const [mainOccFilter, setMainOccFilter] = useState<OccupationCategory | 'ทั้งหมด'>('ทั้งหมด');
  const [genderFilter, setGenderFilter] = useState<'ทั้งหมด' | 'ชาย' | 'หญิง' | 'ไม่ระบุ'>('ทั้งหมด');
  const [ageGroupFilter, setAgeGroupFilter] = useState<'ทั้งหมด' | '15-24' | '25-59' | '60+'>('ทั้งหมด');
  const [specialFilter, setSpecialFilter] = useState<SpecialDataFilter>(
    drillPreset?.specialFilter ?? 'ALL'
  );
  const [onlyComplete, setOnlyComplete] = useState<boolean>(false);
  const [onlyAnomalies, setOnlyAnomalies] = useState<boolean>(
    initialFilterAnomaliesOnly
  );
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [footerImgFailed, setFooterImgFailed] = useState(false);

  useEffect(() => {
    if (!drillPreset) return;
    setSearchText(drillPreset.searchText ?? '');
    setUnitFilter(drillPreset.unitFilter ?? 'ทั้งหมด');
    setGroupFilter(drillPreset.groupFilter ?? 'ทั้งหมด');
    setReadinessFilter(drillPreset.readinessFilter ?? 'ทั้งหมด');
    setVulnFilter(drillPreset.vulnFilter ?? 'ทั้งหมด');
    setOccFilter(drillPreset.occFilter ?? 'ทั้งหมด');
    setMainOccFilter(drillPreset.mainOccFilter ?? 'ทั้งหมด');
    setGenderFilter(drillPreset.genderFilter ?? 'ทั้งหมด');
    setAgeGroupFilter(drillPreset.ageGroupFilter ?? 'ทั้งหมด');
    setSpecialFilter(drillPreset.specialFilter ?? 'ALL');
    setOnlyComplete(false);
    setOnlyAnomalies(Boolean(drillPreset.onlyAnomalies));
  }, [drillPreset?.nonce]);

  const activeRecords = useMemo(
    () => records.filter((r) => !r.deleted),
    [records]
  );

  const highlightByRecordId = useMemo(() => {
    const map = new Map<string, RecordHighlightInfo>();
    activeRecords.forEach((rec) => {
      map.set(rec.id, getRecordCompletenessAndTags(rec, activeRecords));
    });
    return map;
  }, [activeRecords]);

  // Derived strictly from the active survey records on this page
  const summaryStats = useMemo(() => {
    const householdCount = buildHouseholdUnits(activeRecords).length;
    let completeCount = 0;
    let incompleteCount = 0;
    activeRecords.forEach((rec) => {
      if (highlightByRecordId.get(rec.id)?.isIncomplete) {
        incompleteCount += 1;
      } else {
        completeCount += 1;
      }
    });
    return {
      learnerCount: activeRecords.length,
      householdCount,
      completeCount,
      incompleteCount,
    };
  }, [activeRecords, highlightByRecordId]);

  const filtered = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return activeRecords
      .filter((r) => {
        if (unitFilter !== 'ทั้งหมด' && r.operationalUnit !== unitFilter)
          return false;
        if (groupFilter !== 'ทั้งหมด' && r.targetGroup !== groupFilter)
          return false;
        if (readinessFilter !== 'ทั้งหมด' && r.readinessLevel !== readinessFilter)
          return false;
        if (vulnFilter !== 'ทั้งหมด' && !r.vulnerabilities.includes(vulnFilter))
          return false;
        if (
          occFilter !== 'ทั้งหมด' &&
          r.interestedOccupationCategory !== occFilter
        )
          return false;
        if (mainOccFilter !== 'ทั้งหมด') {
          const effMain = r.hasMainOccupation
            ? r.mainOccupationCategory || 'อื่นๆ'
            : 'อื่นๆ';
          if (effMain !== mainOccFilter) return false;
        }
        if (genderFilter !== 'ทั้งหมด' && r.gender !== genderFilter)
          return false;
        if (ageGroupFilter !== 'ทั้งหมด') {
          const ageNum = Number(r.age);
          if (Number.isNaN(ageNum) || r.age === '') return false;
          if (ageGroupFilter === '15-24' && (ageNum < 15 || ageNum > 24))
            return false;
          if (ageGroupFilter === '25-59' && (ageNum < 25 || ageNum > 59))
            return false;
          if (ageGroupFilter === '60+' && ageNum < 60) return false;
        }

        const recInfo = highlightByRecordId.get(r.id);
        const recAnomalies = recInfo?.anomalies || [];
        if (onlyComplete && recInfo?.isIncomplete) return false;
        if (onlyAnomalies && recAnomalies.length === 0) return false;
        if (
          specialFilter !== 'ALL' &&
          recInfo &&
          !matchesSpecialDataFilter(recInfo, specialFilter)
        ) {
          return false;
        }

        if (!q) return true;
        const cp = normalizeCareerPlan(r.careerPlan);
        const aspectPartners = Object.values(r.onePlan).flatMap((aspect) =>
          Array.isArray(aspect?.partners) ? aspect.partners : []
        );
        const searchable = [
          r.fullName,
          r.nationalId,
          r.phone,
          r.operationalUnit,
          r.mainOccupation,
          r.secondaryOccupation,
          r.interestedOccupationDetail,
          r.mentorName,
          r.partnerAgency,
          ...aspectPartners,
          ...(r.careerDevelopmentNeeds || []),
          r.address.moo,
          r.address.subDistrict,
          r.learnerCharacteristic,
          r.housingType,
          ...(r.dependentTypes || []),
          ...r.vulnerabilities,
          ...r.children.map((c) => `${c.educationStatus} ${c.situation}`),
          ...cp.desiredOccupations.map((x) => `${x.item} ${x.detail}`),
          ...cp.existingCapitals.map((x) => `${x.item} ${x.detail}`),
          ...cp.developmentNeeds.map((x) => `${x.item} ${x.detail}`),
        ]
          .join(' ')
          .toLowerCase();
        return searchable.includes(q);
      })
      .sort(
        (a, b) =>
          new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
      );
  }, [
    activeRecords,
    searchText,
    unitFilter,
    groupFilter,
    readinessFilter,
    vulnFilter,
    occFilter,
    mainOccFilter,
    genderFilter,
    ageGroupFilter,
    specialFilter,
    onlyComplete,
    onlyAnomalies,
    highlightByRecordId,
  ]);

  const resetFilters = () => {
    setSearchText('');
    setUnitFilter('ทั้งหมด');
    setGroupFilter('ทั้งหมด');
    setReadinessFilter('ทั้งหมด');
    setVulnFilter('ทั้งหมด');
    setOccFilter('ทั้งหมด');
    setMainOccFilter('ทั้งหมด');
    setGenderFilter('ทั้งหมด');
    setAgeGroupFilter('ทั้งหมด');
    setSpecialFilter('ALL');
    setOnlyComplete(false);
    setOnlyAnomalies(false);
  };

  const scrollToTable = () => {
    tableSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleCardShowAll = () => {
    resetFilters();
    scrollToTable();
  };

  const handleCardShowComplete = () => {
    resetFilters();
    setOnlyComplete(true);
    scrollToTable();
  };

  const handleCardShowIncomplete = () => {
    resetFilters();
    setSpecialFilter('INCOMPLETE_ANY');
    scrollToTable();
  };

  const isShowingAll =
    !searchText &&
    unitFilter === 'ทั้งหมด' &&
    groupFilter === 'ทั้งหมด' &&
    readinessFilter === 'ทั้งหมด' &&
    vulnFilter === 'ทั้งหมด' &&
    occFilter === 'ทั้งหมด' &&
    mainOccFilter === 'ทั้งหมด' &&
    genderFilter === 'ทั้งหมด' &&
    ageGroupFilter === 'ทั้งหมด' &&
    specialFilter === 'ALL' &&
    !onlyComplete &&
    !onlyAnomalies;

  return (
    <div className="space-y-4">
      {/* 1. Modern 3D Isometric Miniature Diorama Hero Banner */}
      <section className="relative overflow-hidden rounded-3xl border border-[#CBE4D5] bg-gradient-to-r from-[#EAF6FD] via-[#F4FAF6] to-[#E6F4EC] shadow-sm">
        {!heroImgFailed && (
          <img
            src={SURVEY_ASSETS.heroDiorama}
            alt="ภาพจำลอง 3 มิติ ศูนย์เรียนรู้ชุมชนและบ้านเรือนผู้ร่วมเรียนรู้"
            referrerPolicy="no-referrer"
            decoding="async"
            onError={() => setHeroImgFailed(true)}
            className="pointer-events-none absolute inset-0 h-full w-full object-cover object-[right_center] sm:object-right no-print"
          />
        )}
        {/* Measured contrast scrim so Thai text on the left stays sharp on every screen width */}
        <div
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#EDF7FD]/95 via-[#F4FAF6]/88 to-transparent sm:from-[#EDF7FD]/90 sm:via-[#F4FAF6]/65 sm:to-transparent md:w-[68%] no-print"
          aria-hidden="true"
        />

        <div className="relative z-10 flex min-h-[132px] flex-col justify-center gap-1.5 px-5 py-4 sm:min-h-[156px] sm:px-7 md:max-w-[66%] lg:min-h-[168px] lg:max-w-[62%]">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#2C5B4A]">
            <span className="font-bold tracking-tight text-[#1B6B4F]">กสศ.</span>
            <span className="text-[#9FC6B2]" aria-hidden="true">
              ·
            </span>
            <span>ข้อมูลแบบสำรวจ</span>
          </div>

          <h1 className="text-balance text-xl font-bold leading-tight tracking-tight text-[#0F3328] sm:text-2xl lg:text-[28px]">
            ฐานข้อมูลผู้ร่วมเรียนรู้และแบบสำรวจครัวเรือน
          </h1>

          <p className="text-xs font-medium leading-relaxed text-[#29463E] sm:text-sm tabular-nums">
            พบทั้งหมด{' '}
            <strong className="font-bold text-[#145C42]">
              {filtered.length}
            </strong>{' '}
            รายการ (จากทั้งหมด{' '}
            <strong className="font-bold text-[#145C42]">
              {activeRecords.length}
            </strong>{' '}
            รายการ)
          </p>
        </div>
      </section>

      {/* 2. Interactive Summary Snapshot Row (strictly derived from Survey List data) */}
      <section
        aria-label="สรุปจำนวนผู้ร่วมเรียนรู้ ครัวเรือน และสถานะข้อมูล"
        className="grid grid-cols-1 gap-4 lg:grid-cols-12 items-stretch"
      >
        {/* Left Card: Learners & Households */}
        <div className="relative flex flex-col overflow-hidden rounded-3xl border border-[#C6E4D4] bg-gradient-to-br from-[#EFF9F4] via-white to-[#EDF7F3] p-4 shadow-sm sm:p-5 lg:col-span-7">
          <div className="mb-3 flex items-center gap-2.5">
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#27825B] text-white">
              <Users className="h-4 w-4" />
            </span>
            <h2 className="text-sm font-bold text-[#14533C] sm:text-base">
              ข้อมูลผู้มีส่วนร่วมในฐานข้อมูลสำรวจ
            </h2>
          </div>

          <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-2">
            {/* Total Learners — Click to show all in table */}
            <button
              type="button"
              onClick={handleCardShowAll}
              className={`group flex items-center gap-3.5 rounded-2xl border p-2.5 text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1B6B4F] ${
                isShowingAll
                  ? 'border-[#5EB387] bg-[#EFF9F4]'
                  : 'border-transparent bg-white/70 hover:border-[#A9DBC0] hover:bg-[#EFF9F4]'
              }`}
            >
              <div className="h-20 w-20 shrink-0 overflow-hidden rounded-2xl bg-[#EFF9F4] sm:h-24 sm:w-24">
                <SafeDioramaImage
                  src={SURVEY_ASSETS.learners3d}
                  alt="ภาพจำลอง 3 มิติ ผู้ร่วมเรียนรู้ในชุมชน"
                  fallbackIcon={Users}
                  className="h-full w-full object-contain"
                  fallbackClassName="h-full w-full"
                />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline gap-1.5">
                  <span className="font-mono text-3xl font-bold leading-none text-[#16734D] tabular-nums sm:text-4xl">
                    {summaryStats.learnerCount}
                  </span>
                  <span className="text-sm font-bold text-[#1F4A3A]">
                    รายการ
                  </span>
                </div>
                <p className="mt-1 text-sm font-bold text-slate-800">
                  ผู้ร่วมเรียนรู้ (ทั้งหมด)
                </p>
                <span className="mt-0.5 inline-flex items-center gap-1 text-xs font-semibold text-[#1B6B4F] group-hover:underline">
                  ดูรายชื่อทั้งหมด
                  <ArrowRight className="h-3 w-3" />
                </span>
              </div>
            </button>

            {/* Total Households — Click to open Household Report */}
            <button
              type="button"
              onClick={() => {
                if (onOpenHouseholds) {
                  onOpenHouseholds();
                } else if (onOpenLinkModal) {
                  onOpenLinkModal();
                }
              }}
              className="group flex items-center gap-3.5 rounded-2xl border border-transparent bg-white/70 p-2.5 text-left transition-colors hover:border-[#A9DBC0] hover:bg-[#EFF9F4] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1B6B4F]"
            >
              <div className="h-20 w-20 shrink-0 overflow-hidden rounded-2xl bg-[#EFF9F4] sm:h-24 sm:w-24">
                <SafeDioramaImage
                  src={SURVEY_ASSETS.household3d}
                  alt="ภาพจำลอง 3 มิติ บ้านและครัวเรือนในพื้นที่"
                  fallbackIcon={Home}
                  className="h-full w-full object-contain"
                  fallbackClassName="h-full w-full"
                />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline gap-1.5">
                  <span className="font-mono text-3xl font-bold leading-none text-[#16734D] tabular-nums sm:text-4xl">
                    {summaryStats.householdCount}
                  </span>
                  <span className="text-sm font-bold text-[#1F4A3A]">
                    หลังคาเรือน
                  </span>
                </div>
                <p className="mt-1 text-sm font-bold text-slate-800">
                  ครัวเรือนในพื้นที่
                </p>
                <span className="mt-0.5 inline-flex items-center gap-1 text-xs font-semibold text-[#1B6B4F] group-hover:underline">
                  {onOpenHouseholds ? 'เปิดรายงานครัวเรือน' : 'จัดการเชื่อมโยงครัวเรือน'}
                  <ArrowRight className="h-3 w-3" />
                </span>
              </div>
            </button>
          </div>
        </div>

        {/* Right Card: Survey Completeness Status */}
        <div className="relative flex flex-col overflow-hidden rounded-3xl border border-[#F0DCB5] bg-gradient-to-br from-[#FFF8EB] via-[#FFFDF7] to-[#FEF4E1] p-4 shadow-sm sm:p-5 lg:col-span-5">
          <div className="mb-3 flex items-center gap-3">
            <div className="h-11 w-11 shrink-0 overflow-hidden rounded-xl bg-[#FFF8EB]">
              <SafeDioramaImage
                src={SURVEY_ASSETS.checklist3d}
                alt="ภาพจำลอง 3 มิติ แบบตรวจสอบสถานะข้อมูล"
                fallbackIcon={ClipboardCheck}
                className="h-full w-full object-contain"
                fallbackClassName="h-full w-full"
              />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#6E4912] sm:text-base">
                สถานะข้อมูลแบบสำรวจ
              </h2>
              <p className="text-xs font-medium text-[#8C6A34]">
                กดที่ตัวเลขเพื่อกรองดูรายการทันที
              </p>
            </div>
          </div>

          <div className="grid flex-1 grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={handleCardShowComplete}
              className={`group flex flex-col items-center justify-center rounded-2xl border px-3 py-3 text-center transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1B6B4F] ${
                onlyComplete
                  ? 'border-[#5EB387] bg-[#E8F7EF]'
                  : 'border-[#E6DFC8] bg-white/90 hover:border-[#78C29B] hover:bg-[#F1FAF5]'
              }`}
            >
              <span className="text-xs font-semibold text-slate-700 sm:text-sm">
                ข้อมูลสมบูรณ์ (7/7)
              </span>
              <div className="mt-1.5 flex items-baseline gap-1.5">
                <span className="font-mono text-3xl font-bold leading-none text-[#16734D] tabular-nums sm:text-4xl">
                  {summaryStats.completeCount}
                </span>
                <span className="text-xs font-bold text-[#255C45] sm:text-sm">
                  รายการ
                </span>
              </div>
              <span className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-[#1B6B4F] group-hover:underline">
                กรองดูรายการ
                <ArrowRight className="h-3 w-3" />
              </span>
            </button>

            <button
              type="button"
              onClick={handleCardShowIncomplete}
              className={`group flex flex-col items-center justify-center rounded-2xl border px-3 py-3 text-center transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
                specialFilter === 'INCOMPLETE_ANY'
                  ? 'border-[#E09B2D] bg-[#FFF1CE]'
                  : 'border-[#EFDDBB] bg-white/90 hover:border-[#E7B55B] hover:bg-[#FFF6DF]'
              }`}
            >
              <span className="text-xs font-semibold text-slate-700 sm:text-sm">
                ยังไม่สมบูรณ์ / พบจุดตรวจ
              </span>
              <div className="mt-1.5 flex items-baseline gap-1.5">
                <span className="font-mono text-3xl font-bold leading-none text-[#D97706] tabular-nums sm:text-4xl">
                  {summaryStats.incompleteCount}
                </span>
                <span className="text-xs font-bold text-[#9A580B] sm:text-sm">
                  รายการ
                </span>
              </div>
              <span className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-[#9A580B] group-hover:underline">
                กรองดูรายการ
                <ArrowRight className="h-3 w-3" />
              </span>
            </button>
          </div>
        </div>
      </section>

      {/* 3. Search, Filter & Primary Action Toolbar Card */}
      <section className="relative overflow-hidden rounded-3xl border border-[#C9E1F5] bg-gradient-to-br from-[#F0F7FD] via-white to-[#EEF8F4] p-4 shadow-sm sm:p-5">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-center">
          {/* Compact 3D Miniature Study Tree Accent on wide screens without crowding controls */}
          <div className="hidden xl:flex h-28 w-28 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-[#F0F7FD]">
            <SafeDioramaImage
              src={SURVEY_ASSETS.studyTree3d}
              alt="ภาพจำลอง 3 มิติ ต้นไม้แห่งการเรียนรู้ หนังสือ และคอมพิวเตอร์"
              fallbackIcon={BookOpen}
              className="h-full w-full object-contain"
              fallbackClassName="h-full w-full"
            />
          </div>

          <div className="min-w-0 flex-1 space-y-3.5">
            {/* Toolbar Header + 3 Exact Action Buttons */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#E0EFFC] text-[#1D5E96]">
                  <Search className="h-4 w-4" />
                </span>
                <h2 className="text-base font-bold text-[#11334A]">
                  ค้นหาและกรองฐานข้อมูลแบบสำรวจ
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {onOpenLinkModal && (
                  <button
                    type="button"
                    onClick={() => onOpenLinkModal()}
                    disabled={activeRecords.length < 2}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#C8BDF8] bg-[#ECE7FE] px-3.5 py-2 text-xs font-semibold text-[#3C2B87] transition-colors hover:bg-[#DFD7FD] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer sm:text-sm"
                  >
                    <Link2 className="h-4 w-4 text-[#503BC2]" />
                    การเชื่อมโยงครัวเรือน
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onExportExcel(filtered)}
                  disabled={filtered.length === 0}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#A8DEC2] bg-[#DCF4E7] px-3.5 py-2 text-xs font-semibold text-[#115035] transition-colors hover:bg-[#C6ECDA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer sm:text-sm"
                >
                  <Download className="h-4 w-4 text-[#1A714B]" />
                  ส่งออก Excel ({filtered.length})
                </button>
                <button
                  type="button"
                  onClick={onCreateNew}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#1B6B4F] px-4 py-2 text-xs font-bold text-white shadow-xs transition-colors hover:bg-[#14533C] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 whitespace-nowrap shrink-0 cursor-pointer sm:text-sm"
                >
                  <Plus className="h-4 w-4" />
                  เพิ่มแบบสำรวจใหม่
                </button>
              </div>
            </div>

            {/* Search Input + Primary Category Dropdowns */}
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-6">
              <div className="relative sm:col-span-2">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5B7B93]" />
                <input
                  type="text"
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  placeholder="ค้นหาชื่อ เลขบัตร เบอร์โทร อาชีพ พี่เลี้ยง..."
                  className="w-full rounded-xl border border-[#C6DDF0] bg-white py-2 pl-9 pr-3 text-sm text-slate-900 shadow-[inset_0_1px_2px_rgba(15,23,42,0.03)] transition-colors focus:border-[#1B6B4F] focus:outline-none focus:ring-2 focus:ring-[#1B6B4F]/15"
                />
              </div>

              <select
                value={unitFilter}
                onChange={(e) =>
                  setUnitFilter(e.target.value as OperationalUnit | 'ทั้งหมด')
                }
                className="rounded-xl border border-[#C6DDF0] bg-white px-3 py-2 text-sm text-slate-700 transition-colors focus:border-[#1B6B4F] focus:outline-none focus:ring-2 focus:ring-[#1B6B4F]/15"
              >
                <option value="ทั้งหมด">พื้นที่: ทั้งหมด (4 แห่ง)</option>
                {OPERATIONAL_UNITS.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>

              <select
                value={groupFilter}
                onChange={(e) =>
                  setGroupFilter(e.target.value as TargetGroup | 'ทั้งหมด')
                }
                className="rounded-xl border border-[#C6DDF0] bg-white px-3 py-2 text-sm text-slate-700 transition-colors focus:border-[#1B6B4F] focus:outline-none focus:ring-2 focus:ring-[#1B6B4F]/15"
              >
                <option value="ทั้งหมด">กลุ่มเป้าหมาย: ทั้งหมด</option>
                {(Object.keys(TARGET_GROUP_SHORT_LABELS) as TargetGroup[]).map(
                  (g) => (
                    <option key={g} value={g}>
                      {TARGET_GROUP_SHORT_LABELS[g]}
                    </option>
                  )
                )}
              </select>

              <select
                value={readinessFilter}
                onChange={(e) =>
                  setReadinessFilter(e.target.value as ReadinessLevel | 'ทั้งหมด')
                }
                className="rounded-xl border border-[#C6DDF0] bg-white px-3 py-2 text-sm text-slate-700 transition-colors focus:border-[#1B6B4F] focus:outline-none focus:ring-2 focus:ring-[#1B6B4F]/15"
              >
                <option value="ทั้งหมด">ความพร้อม: ทั้งหมด</option>
                {READINESS_LEVELS.map((r) => (
                  <option key={r} value={r}>
                    กลุ่ม{r}
                  </option>
                ))}
              </select>

              <select
                value={occFilter}
                onChange={(e) => setOccFilter(e.target.value)}
                className="rounded-xl border border-[#C6DDF0] bg-white px-3 py-2 text-sm text-slate-700 transition-colors focus:border-[#1B6B4F] focus:outline-none focus:ring-2 focus:ring-[#1B6B4F]/15"
              >
                <option value="ทั้งหมด">อาชีพสนใจ: ทั้งหมด</option>
                {OCCUPATION_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            {/* Secondary Filters, Anomaly Toggle & Reset Button */}
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={vulnFilter}
                  onChange={(e) => setVulnFilter(e.target.value)}
                  className="rounded-xl border border-[#C6DDF0] bg-white px-3 py-1.5 text-xs text-slate-700 transition-colors focus:border-[#1B6B4F] focus:outline-none focus:ring-2 focus:ring-[#1B6B4F]/15"
                >
                  <option value="ทั้งหมด">ความเปราะบาง: ทั้งหมด 16 ด้าน</option>
                  {VULNERABILITY_OPTIONS.map((v) => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
                </select>

                <select
                  value={genderFilter}
                  onChange={(e) =>
                    setGenderFilter(
                      e.target.value as 'ทั้งหมด' | 'ชาย' | 'หญิง' | 'ไม่ระบุ'
                    )
                  }
                  className="rounded-xl border border-[#C6DDF0] bg-white px-3 py-1.5 text-xs text-slate-700 transition-colors focus:border-[#1B6B4F] focus:outline-none focus:ring-2 focus:ring-[#1B6B4F]/15"
                >
                  <option value="ทั้งหมด">เพศ: ทั้งหมด</option>
                  <option value="ชาย">เพศ: ชาย</option>
                  <option value="หญิง">เพศ: หญิง</option>
                  <option value="ไม่ระบุ">เพศ: ไม่ระบุ</option>
                </select>

                <select
                  value={ageGroupFilter}
                  onChange={(e) =>
                    setAgeGroupFilter(
                      e.target.value as 'ทั้งหมด' | '15-24' | '25-59' | '60+'
                    )
                  }
                  className="rounded-xl border border-[#C6DDF0] bg-white px-3 py-1.5 text-xs text-slate-700 transition-colors focus:border-[#1B6B4F] focus:outline-none focus:ring-2 focus:ring-[#1B6B4F]/15"
                >
                  <option value="ทั้งหมด">ช่วงอายุ: ทั้งหมด</option>
                  <option value="15-24">ช่วงอายุ: 15-24 ปี (วัยรุ่น)</option>
                  <option value="25-59">ช่วงอายุ: 25-59 ปี (ผู้ใหญ่)</option>
                  <option value="60+">ช่วงอายุ: 60 ปีขึ้นไป (ผู้สูงอายุ)</option>
                </select>

                <select
                  value={mainOccFilter}
                  onChange={(e) =>
                    setMainOccFilter(
                      e.target.value as OccupationCategory | 'ทั้งหมด'
                    )
                  }
                  className="rounded-xl border border-[#C6DDF0] bg-white px-3 py-1.5 text-xs text-slate-700 transition-colors focus:border-[#1B6B4F] focus:outline-none focus:ring-2 focus:ring-[#1B6B4F]/15"
                >
                  <option value="ทั้งหมด">อาชีพหลัก: ทั้งหมด</option>
                  {OCCUPATION_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      อาชีพหลัก: {c}
                    </option>
                  ))}
                </select>

                <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-[#E7C278] bg-[#FFF1CE] px-3 py-1.5 text-xs font-bold text-[#7A4B0A] transition-colors hover:bg-[#FCE6AE]">
                  <input
                    type="checkbox"
                    checked={onlyAnomalies}
                    onChange={(e) => setOnlyAnomalies(e.target.checked)}
                    className="h-3.5 w-3.5 rounded accent-amber-700"
                  />
                  แสดงเฉพาะเคสที่พบจุดผิดปกติ
                </label>
              </div>

              <button
                type="button"
                onClick={resetFilters}
                className="rounded-xl border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-300 cursor-pointer whitespace-nowrap shrink-0"
              >
                ล้างตัวกรองทั้งหมด
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 4. Clean Alternating-Row Survey Data Table Card */}
      <section
        ref={tableSectionRef}
        className="scroll-mt-20 overflow-hidden rounded-3xl border border-[#CBE1D7] bg-white shadow-sm"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DCECE4] bg-gradient-to-r from-[#F4FAF6] via-white to-[#F2F8FD] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#27825B] text-white">
              <FileText className="h-4 w-4" />
            </span>
            <h2 className="text-base font-bold text-[#144C38]">
              รายชื่อผู้ร่วมเรียนรู้ในโครงการ
            </h2>
            {(onlyComplete || specialFilter === 'INCOMPLETE_ANY') && (
              <button
                type="button"
                onClick={resetFilters}
                className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold cursor-pointer ${
                  onlyComplete
                    ? 'border-[#A5DEC0] bg-[#DCF5E7] text-[#146141]'
                    : 'border-[#F0CE8C] bg-[#FFF1CE] text-[#8A5006]'
                }`}
              >
                {onlyComplete ? 'กรอง: ข้อมูลสมบูรณ์ (7/7)' : 'กรอง: ยังไม่สมบูรณ์ / พบจุดตรวจ'} ×
              </button>
            )}
          </div>
          <p className="text-xs font-medium text-slate-600 tabular-nums">
            แสดง {filtered.length} จาก {activeRecords.length} รายการ
          </p>
        </div>

        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 px-6 py-12 text-center">
            <div className="h-20 w-20 rounded-2xl bg-[#EFF9F4] p-2">
              <SafeDioramaImage
                src={SURVEY_ASSETS.household3d}
                alt="ไม่พบข้อมูลที่ค้นหา"
                fallbackIcon={Search}
                className="h-full w-full object-contain opacity-80"
                fallbackClassName="h-full w-full"
              />
            </div>
            <p className="text-sm font-semibold text-slate-700">
              ไม่พบข้อมูลผู้ร่วมเรียนรู้ที่ตรงกับเงื่อนไข
            </p>
            <button
              type="button"
              onClick={resetFilters}
              className="rounded-xl border border-[#CBE4D5] bg-[#EFF9F4] px-4 py-1.5 text-xs font-semibold text-[#14533C] transition-colors hover:bg-[#DCF1E5] cursor-pointer"
            >
              ล้างตัวกรองทั้งหมด
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="border-b border-[#C7E0EC] bg-gradient-to-r from-[#E6F4EC] via-[#EDF7F3] to-[#E5F2FB] text-xs font-bold text-[#123D31] whitespace-nowrap">
                <tr>
                  <th className="w-10 px-3 py-3 text-center">#</th>
                  <th className="px-3 py-3">ผู้ร่วมเรียนรู้</th>
                  <th className="px-3 py-3">อายุ / เบอร์โทร</th>
                  <th className="px-3 py-3">พื้นที่</th>
                  <th className="px-3 py-3">ความพร้อม</th>
                  <th className="px-3 py-3">ความเปราะบาง / จุดสังเกต</th>
                  <th className="px-3 py-3">อาชีพที่ต้องการพัฒนา (ส่วนที่ 1)</th>
                  <th className="px-3 py-3">สถานะข้อมูล & ซิงค์</th>
                  <th className="px-3 py-3 text-right">จัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4EFF4]">
                {filtered.map((rec, rowIdx) => {
                  const info = highlightByRecordId.get(rec.id);
                  const recAnomalies = info?.anomalies || [];
                  const isIncomplete = Boolean(info?.isIncomplete);
                  const specialBadges = info?.specialBadges || [];
                  const missingItems = info?.missingItems || [];
                  const prefix =
                    rec.titlePrefix === 'อื่นๆ'
                      ? rec.customTitlePrefix
                      : rec.titlePrefix;
                  const partner = getPairedPartner(rec, activeRecords);
                  const learnerTooltip = [
                    `${prefix} ${rec.fullName || '(ยังไม่ระบุชื่อ)'}`,
                    TARGET_GROUP_SHORT_LABELS[rec.targetGroup],
                    rec.learnerCharacteristic || '',
                    `สมาชิก ${rec.householdMemberCount} คน`,
                    rec.hasChildren ? `บุตร ${rec.children.length} คน` : '',
                    partner
                      ? `เชื่อมโยงครัวเรือนกับ ${formatLearnerFullName(partner)}${
                          rec.householdLinkRelation
                            ? ` (${rec.householdLinkRelation})`
                            : ''
                        }`
                      : '',
                  ]
                    .filter(Boolean)
                    .join(' · ');
                  const vulnLineText = [
                    ...specialBadges.map((b) => `[${b.label}]`),
                    ...rec.vulnerabilities,
                  ].join(' · ');
                  const syncLabel =
                    rec.syncStatus === 'synced'
                      ? 'ซิงค์ Google Sheet แล้ว'
                      : rec.syncStatus === 'pending'
                        ? 'รอซิงค์ข้อมูล'
                        : 'บันทึกในเครื่อง';
                  const cp = normalizeCareerPlan(rec.careerPlan);
                  const desiredCareerText = cp.desiredOccupations
                    .map((x) => {
                      const detail = x.detail.trim();
                      const isOther = x.item.replace(/\s+/g, '') === 'อื่นๆ';
                      if (isOther && detail) return detail;
                      return detail ? `${x.item} (${detail})` : x.item;
                    })
                    .join(', ');
                  const statusTooltip = isIncomplete
                    ? `ยังไม่สมบูรณ์${recAnomalies.length > 0 ? ` (${recAnomalies.length} จุดตรวจ)` : ''} | ขาด: ${missingItems.join(' · ') || '-'} | One Plan ${info?.onePlanFilledCount ?? 0}/7 | ${info?.hasCareerPlan ? 'มีแผนอาชีพแล้ว' : 'ยังไม่มีแผนอาชีพ'} | ${syncLabel}`
                    : `ข้อมูลสมบูรณ์ (7/7 ด้าน) | ${info?.hasCareerPlan ? 'มีแผนอาชีพแล้ว' : 'ยังไม่มีแผนอาชีพ'} | ${syncLabel}`;

                  return (
                    <tr
                      key={rec.id}
                      className={`transition-colors duration-150 ${
                        isIncomplete
                          ? 'bg-[#FFF7E6] hover:bg-[#FDEBC7]'
                          : 'bg-white even:bg-[#F3F9FD] hover:bg-[#E1F1FB]'
                      }`}
                    >
                      <td className="px-3 py-2.5 text-center font-mono text-xs font-semibold text-slate-500 tabular-nums whitespace-nowrap">
                        {rowIdx + 1}
                      </td>

                      <td
                        className="px-3 py-2.5 whitespace-nowrap"
                        title={learnerTooltip}
                      >
                        <div className="flex items-center gap-2 whitespace-nowrap">
                          {rec.photoDataUrl && (
                            <img
                              src={rec.photoDataUrl}
                              alt={rec.fullName || 'ภาพผู้ร่วมเรียนรู้'}
                              className="h-7 w-7 shrink-0 rounded-lg border border-[#D4E4EE] object-cover shadow-xs"
                            />
                          )}
                          <span
                            className={`inline-block rounded-lg border px-2.5 py-1 text-xs font-bold whitespace-nowrap ${
                              rec.targetGroup === 'eef_scholarship_household'
                                ? 'border-[#C8BDF8] bg-[#EEF0FF] text-[#2F256E]'
                                : 'border-[#B9DFEC] bg-[#E5F4FC] text-[#114A68]'
                            }`}
                          >
                            {prefix} {rec.fullName || '(ยังไม่ระบุชื่อ)'}
                          </span>
                          {partner && (
                            <span
                              title={`เชื่อมโยงครัวเรือนกับ ${formatLearnerFullName(partner)}`}
                              className="inline-flex shrink-0 items-center rounded-lg border border-[#C8BDF8] bg-[#EDE8FE] p-1 text-[#3E2D8C]"
                            >
                              <Link2 className="h-3 w-3" />
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="px-3 py-2.5 text-xs font-medium text-slate-700 whitespace-nowrap tabular-nums">
                        {rec.age !== '' ? `${rec.age} ปี` : '-'} · {rec.phone || '-'}
                      </td>

                      <td
                        className="px-3 py-2.5 text-xs font-semibold text-slate-800 whitespace-nowrap"
                        title={`${rec.operationalUnit}${rec.address.moo ? ` ม.${rec.address.moo}` : ''}${rec.address.subDistrict ? ` ต.${rec.address.subDistrict}` : ''}`}
                      >
                        {rec.operationalUnit}
                        {rec.address.moo ? ` ม.${rec.address.moo}` : ''}
                      </td>

                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold whitespace-nowrap ${
                            rec.readinessLevel === 'ไม่พร้อม'
                              ? 'border-[#F2B8C6] bg-[#FCE2E8] text-[#8E1C3C]'
                              : rec.readinessLevel === 'พร้อม'
                                ? 'border-[#F0CA82] bg-[#FFF0CB] text-[#855106]'
                                : 'border-[#A3DFBF] bg-[#D9F4E5] text-[#125C3D]'
                          }`}
                        >
                          กลุ่ม{rec.readinessLevel}
                        </span>
                      </td>

                      <td
                        className="max-w-[230px] px-3 py-2.5 text-xs whitespace-nowrap"
                        title={vulnLineText || 'ยังไม่ระบุความเปราะบาง'}
                      >
                        {vulnLineText ? (
                          <div className="truncate font-medium text-slate-700">
                            {vulnLineText}
                          </div>
                        ) : (
                          <span className="font-semibold text-[#9A580B]">
                            ยังไม่ระบุความเปราะบาง
                          </span>
                        )}
                      </td>

                      <td
                        className="max-w-[235px] px-3 py-2.5 text-xs whitespace-nowrap"
                        title={
                          desiredCareerText ||
                          (rec.interestedOccupationDetail
                            ? `ยังไม่ระบุในส่วนที่ 1 (ความสนใจเดิม: ${rec.interestedOccupationDetail})`
                            : 'ยังไม่ระบุอาชีพในส่วนที่ 1')
                        }
                      >
                        {desiredCareerText ? (
                          <div className="truncate font-semibold text-[#134E3C]">
                            {desiredCareerText}
                          </div>
                        ) : (
                          <span className="font-medium text-[#9A580B]">
                            ยังไม่ระบุอาชีพ (ส่วนที่ 1)
                          </span>
                        )}
                      </td>

                      <td
                        className="px-3 py-2.5 text-xs whitespace-nowrap"
                        title={statusTooltip}
                      >
                        <div className="flex items-center gap-1.5 whitespace-nowrap">
                          {rec.syncStatus === 'synced' ? (
                            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#1D8556]" />
                          ) : rec.syncStatus === 'pending' ? (
                            <RefreshCw className="h-4 w-4 shrink-0 text-[#D97706]" />
                          ) : (
                            <CloudOff className="h-4 w-4 shrink-0 text-slate-400" />
                          )}

                          {isIncomplete ? (
                            <span className="inline-flex items-center gap-1 rounded-full border border-[#F0CE8C] bg-[#FFF1CE] px-2 py-0.5 text-[11px] font-bold text-[#8A5006] whitespace-nowrap">
                              <AlertTriangle className="h-3 w-3 shrink-0 text-[#D97706]" />
                              <span className="max-w-[140px] truncate">
                                {missingItems.length > 0
                                  ? `ขาด: ${missingItems.join(', ')}`
                                  : `ไม่สมบูรณ์ (${recAnomalies.length})`}
                              </span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full border border-[#A5DEC0] bg-[#DCF5E7] px-2.5 py-0.5 text-[11px] font-bold text-[#146141] whitespace-nowrap">
                              สมบูรณ์ (7/7)
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="px-3 py-2.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => onViewOnePlan(rec)}
                            title="ดูรายงาน One Plan 7 ด้าน"
                            aria-label={`ดูรายงาน One Plan 7 ด้าน ${rec.fullName}`}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[#BCE5CE] bg-[#E5F7ED] text-[#145C3E] transition-colors hover:bg-[#CDEFD9] cursor-pointer"
                          >
                            <FileText className="h-3.5 w-3.5" />
                          </button>
                          {onViewCareerPlan && (
                            <button
                              type="button"
                              onClick={() => onViewCareerPlan(rec)}
                              title="จัดทำแผนพัฒนาอาชีพ / ธุรกิจ"
                              aria-label={`จัดทำแผนพัฒนาอาชีพ ${rec.fullName}`}
                              className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[#D4C5FA] bg-[#F1ECFF] text-[#4C31A8] transition-colors hover:bg-[#E1D6FE] cursor-pointer"
                            >
                              <Briefcase className="h-3.5 w-3.5" />
                            </button>
                          )}
                          {onOpenLinkModal && (
                            <button
                              type="button"
                              onClick={() => onOpenLinkModal(rec.id)}
                              title="เชื่อมโยงครัวเรือน"
                              aria-label={`เชื่อมโยงครัวเรือน ${rec.fullName}`}
                              className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[#BBDDF6] bg-[#E6F3FD] text-[#16588D] transition-colors hover:bg-[#CEE6FA] cursor-pointer"
                            >
                              <Link2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onEdit(rec)}
                            title="แก้ไขข้อมูล"
                            aria-label={`แก้ไขข้อมูล ${rec.fullName}`}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[#AEE3D6] bg-[#E0F6F0] text-[#115F52] transition-colors hover:bg-[#C6ECE2] cursor-pointer"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDelete(rec)}
                            title="ลบข้อมูล"
                            aria-label={`ลบข้อมูล ${rec.fullName}`}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[#F2C3CE] bg-[#FDE8ED] text-[#A42243] transition-colors hover:bg-[#FAD2DC] cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* 5. Gentle Scenic 3D Diorama Horizon Footer Strip (decorative, compact, non-obstructive) */}
      {!footerImgFailed && (
        <div className="relative h-24 overflow-hidden rounded-3xl border border-[#CEE4D5] bg-[#EAF6EE] sm:h-28 no-print">
          <img
            src={SURVEY_ASSETS.footerVillage}
            alt="ภาพจำลอง 3 มิติ ชุมชนและครัวเรือนในพื้นที่อำเภอสะเดา"
            referrerPolicy="no-referrer"
            loading="lazy"
            decoding="async"
            onError={() => setFooterImgFailed(true)}
            className="h-full w-full object-cover object-[center_62%]"
          />
          <div
            className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#144734]/68 via-[#144734]/20 to-transparent"
            aria-hidden="true"
          />
          <div className="absolute inset-y-0 left-0 flex flex-col justify-center px-5 sm:px-7">
            <p className="text-sm font-bold text-white drop-shadow-xs sm:text-base">
              เรียนรู้ สร้างโอกาส พัฒนาคุณภาพชีวิตที่ดีกว่า
            </p>
            <p className="text-xs font-medium text-white/90 drop-shadow-xs">
              ฐานข้อมูลผู้ร่วมเรียนรู้และแบบสำรวจครัวเรือน · กสศ.
            </p>
          </div>
        </div>
      )}
    </div>
  );
};

import React, { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Briefcase,
  FilePlus2,
  Home,
  MapPin,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import {
  CareerPlanPreset,
  OPERATIONAL_UNITS,
  OccupationCategory,
  OperationalUnit,
  SurveyListPreset,
  SurveyRecord,
} from '../types/survey';
import {
  COMMUNITY_DIORAMA_SRC,
  IncomeBasis,
  OccupationBasis,
  computeOccupationIncomeSummary,
} from '../utils/occupationDashboardData';

interface OccupationIncomeDashboardProps {
  records: SurveyRecord[];
  selectedUnit: OperationalUnit | 'ทั้งหมด';
  onSelectUnit: (unit: OperationalUnit | 'ทั้งหมด') => void;
  onBackHome: () => void;
  onCreateNew: () => void;
  onDrillToList: (preset: Omit<SurveyListPreset, 'nonce'>) => void;
  onDrillToCareerPlan: (preset: Omit<CareerPlanPreset, 'nonce'>) => void;
}

export const OccupationIncomeDashboard: React.FC<
  OccupationIncomeDashboardProps
> = ({
  records,
  selectedUnit,
  onSelectUnit,
  onBackHome,
  onCreateNew,
  onDrillToList,
  onDrillToCareerPlan,
}) => {
  const [occupationBasis, setOccupationBasis] =
    useState<OccupationBasis>('current');
  const [incomeBasis, setIncomeBasis] = useState<IncomeBasis>('learner');
  const [inspectedCategory, setInspectedCategory] =
    useState<OccupationCategory | null>(null);
  const [dioramaError, setDioramaError] = useState(false);
  const [cardImgErrors, setCardImgErrors] = useState<Record<string, boolean>>({});

  const allActive = useMemo(
    () => records.filter((r) => !r.deleted),
    [records]
  );

  const activeRecords = useMemo(() => {
    if (selectedUnit === 'ทั้งหมด') return allActive;
    return allActive.filter((r) => r.operationalUnit === selectedUnit);
  }, [allActive, selectedUnit]);

  const analytics = useMemo(
    () =>
      computeOccupationIncomeSummary(
        activeRecords,
        occupationBasis,
        incomeBasis,
        42
      ),
    [activeRecords, occupationBasis, incomeBasis]
  );

  const activeInspectStat = useMemo(() => {
    if (!inspectedCategory) return null;
    return (
      analytics.categoryStats.find((c) => c.category === inspectedCategory) ||
      null
    );
  }, [analytics.categoryStats, inspectedCategory]);

  if (allActive.length === 0) {
    return (
      <div className="rounded-2xl border border-[#D4E2D6] bg-white p-10 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-xl bg-[#E4F2E8] text-[#1B6B4F]">
          <Briefcase className="h-7 w-7" />
        </div>
        <h2 className="mt-4 text-xl font-bold text-slate-900">
          ยังไม่มีข้อมูลอาชีพและรายได้ในระบบ
        </h2>
        <p className="mx-auto mt-2 max-w-lg text-sm text-slate-600">
          เมื่อเริ่มบันทึกข้อมูลแบบสำรวจผู้ร่วมเรียนรู้ ระบบจะคำนวณสัดส่วนอาชีพ
          ความต้องการพัฒนาทักษะ และระดับรายได้จริงบนแผนภาพชุมชน 3 มิติโดยอัตโนมัติ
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
    <div className="space-y-3 print-container">
      {/* Top Title & Area Filter Strip */}
      <header className="rounded-xl border border-[#D4E2D6] bg-gradient-to-r from-[#EFF7F1] via-[#FBFDF8] to-[#F3F8FE] px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#1B6B4F] text-white">
              <TrendingUp className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                <h1 className="text-lg sm:text-xl font-bold text-[#113D2B] tracking-tight">
                  ข้อมูลอาชีพและรายได้
                </h1>
                <span className="text-xs sm:text-sm font-medium text-slate-600">
                  อาชีพที่มั่นคง · สร้างรายได้ · สู่คุณภาพชีวิตที่ดีขึ้น
                </span>
              </div>
              <p className="text-[11px] font-medium text-[#1F5D42] tabular-nums">
                กองทุนเพื่อความเสมอภาคทางการศึกษา (กสศ.) · หน่วยจัดการเรียนรู้
                มูลนิธิชุมชนสงขลา · ข้อมูลจริง {analytics.total} คน
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 no-print">
            {/* Basis Toggle: Current Main Occupation vs Interested Occupation */}
            <div className="inline-flex rounded-lg border border-[#CFE0D2] bg-white p-0.5">
              <button
                type="button"
                onClick={() => setOccupationBasis('current')}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  occupationBasis === 'current'
                    ? 'bg-[#1B6B4F] text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                อาชีพปัจจุบัน
              </button>
              <button
                type="button"
                onClick={() => setOccupationBasis('interested')}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  occupationBasis === 'interested'
                    ? 'bg-[#1B6B4F] text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                อาชีพที่สนใจพัฒนา
              </button>
            </div>

            <button
              type="button"
              onClick={onBackHome}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#C6DEC9] bg-white px-3 py-1.5 text-xs font-semibold text-[#18533B] hover:bg-[#E7F3EA] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Home className="h-3.5 w-3.5" />
              กลับหน้าหลัก
            </button>
          </div>
        </div>

        {/* Area Filter Buttons */}
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-[#DFECE1] pt-2 no-print">
          <div className="flex flex-wrap items-center gap-1">
            <span className="mr-1 inline-flex items-center gap-1 text-[11px] font-semibold text-[#1B5E3A]">
              <MapPin className="h-3 w-3" />
              พื้นที่:
            </span>
            <button
              type="button"
              onClick={() => onSelectUnit('ทั้งหมด')}
              className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums ${
                selectedUnit === 'ทั้งหมด'
                  ? 'bg-[#1B6B4F] text-white'
                  : 'bg-white border border-[#D4E2D6] text-slate-700 hover:bg-[#EAF4EC]'
              }`}
            >
              ทั้งหมด ({allActive.length})
            </button>
            {OPERATIONAL_UNITS.map((unit) => {
              const count = allActive.filter(
                (r) => r.operationalUnit === unit
              ).length;
              const active = selectedUnit === unit;
              return (
                <button
                  key={unit}
                  type="button"
                  onClick={() => onSelectUnit(active ? 'ทั้งหมด' : unit)}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums ${
                    active
                      ? 'bg-[#1B6B4F] text-white'
                      : 'bg-white border border-[#D4E2D6] text-slate-700 hover:bg-[#EAF4EC]'
                  }`}
                >
                  {unit} ({count})
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() =>
              onDrillToCareerPlan({ mode: 'analytics', unitFilter: selectedUnit })
            }
            className="inline-flex items-center gap-1 text-xs font-bold text-[#1B6B4F] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            วิเคราะห์แผนพัฒนาอาชีพรายกลุ่ม
            <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </header>

      {/* Main Bento Row: Left Isometric 3D Community Scene + Right Occupation Overview & Skill Needs */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-12 items-stretch">
        {/* 1. Left Column: Isometric 3D Community Illustration with Interactive Real Data Callouts */}
        <section className="flex flex-col justify-between rounded-2xl border border-[#DCE7DD] bg-white p-3.5 lg:col-span-6">
          <div>
            <div className="mb-2 flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-[#133C2C]">
                  ภาพจำลองวิถีชีวิตและอาชีพชุมชน 3 มิติ
                </h2>
                <p className="text-[11px] text-slate-600">
                  อาชีพหลากหลายคือรากฐานของชุมชน · ชี้หรือคลิกแต่ละอาชีพบนแผนภาพเพื่อดูรายละเอียด
                </p>
              </div>
              <span className="font-mono text-xs font-bold text-[#185A40] tabular-nums whitespace-nowrap">
                รวม {analytics.total} คน
              </span>
            </div>

            <div className="relative overflow-hidden rounded-xl border border-[#E1ECE3] bg-[#FAFDF8]">
              <div className="relative w-full" style={{ aspectRatio: '4 / 3' }}>
                {!dioramaError ? (
                  <img
                    src={COMMUNITY_DIORAMA_SRC}
                    alt="ภาพจำลอง 3 มิติวิถีชีวิตและอาชีพในชุมชน เกษตรกรรม ประมง ค้าขาย บริการ และหัตถกรรม"
                    referrerPolicy="no-referrer"
                    onError={() => setDioramaError(true)}
                    className="block h-full w-full object-cover select-none"
                  />
                ) : (
                  <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#EBF5EE] via-[#FAF8EE] to-[#ECF5FC] p-6 text-center">
                    <Users className="h-10 w-10 text-[#2F855A]" />
                    <p className="mt-2 text-sm font-bold text-[#133C2C]">
                      ภาพรวมอาชีพชุมชน {analytics.total} คน
                    </p>
                  </div>
                )}

                {/* 5 Interactive Floating Callout Buttons Connected to Live Data */}
                {analytics.categoryStats.map((stat) => {
                  const Icon = stat.meta.icon;
                  const isActive = inspectedCategory === stat.category;
                  return (
                    <button
                      key={stat.category}
                      type="button"
                      onMouseEnter={() => setInspectedCategory(stat.category)}
                      onFocus={() => setInspectedCategory(stat.category)}
                      onClick={() =>
                        setInspectedCategory((prev) =>
                          prev === stat.category ? null : stat.category
                        )
                      }
                      style={{
                        left: stat.meta.dioramaLeft,
                        top: stat.meta.dioramaTop,
                      }}
                      className={`absolute -translate-x-1/2 -translate-y-1/2 z-10 flex items-center gap-1.5 rounded-lg border bg-white/95 px-2 py-1 text-left shadow-sm backdrop-blur-xs transition-transform duration-150 hover:z-20 hover:scale-105 cursor-pointer whitespace-nowrap ${
                        isActive
                          ? 'z-20 scale-105 border-slate-900 ring-2 ring-[#1B6B4F]/40'
                          : 'border-slate-300/80'
                      }`}
                    >
                      <span
                        className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-white"
                        style={{ backgroundColor: stat.meta.colorHex }}
                      >
                        <Icon className="h-3 w-3" />
                      </span>
                      <span className="text-[11px] font-bold text-slate-900">
                        {stat.category}
                      </span>
                      <span
                        className="font-mono text-[11px] font-extrabold tabular-nums"
                        style={{ color: stat.meta.colorHex }}
                      >
                        {stat.count} คน
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Interactive Inspection Footer Strip */}
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E2EDE4] bg-[#F7FBF8] px-3 py-2 text-xs">
            {activeInspectStat ? (
              <>
                <div className="flex flex-wrap items-center gap-2 text-slate-800 tabular-nums">
                  <span
                    className="font-bold"
                    style={{ color: activeInspectStat.meta.colorHex }}
                  >
                    {activeInspectStat.category}
                  </span>
                  <span className="text-slate-300">·</span>
                  <span className="font-mono font-bold">
                    {activeInspectStat.count} คน ({activeInspectStat.pct}%)
                  </span>
                  <span className="text-slate-300">·</span>
                  <span>
                    รายได้เฉลี่ย{' '}
                    <strong className="font-mono">
                      {activeInspectStat.avgIncome.toLocaleString()}
                    </strong>{' '}
                    บ./ด.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onDrillToList({
                      unitFilter: selectedUnit,
                      mainOccFilter:
                        occupationBasis === 'current'
                          ? activeInspectStat.category
                          : undefined,
                      occFilter:
                        occupationBasis === 'interested'
                          ? activeInspectStat.category
                          : undefined,
                    })
                  }
                  className="inline-flex items-center gap-1 font-bold text-[#1B6B4F] hover:underline cursor-pointer whitespace-nowrap"
                >
                  เปิดรายชื่อกลุ่มนี้
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </button>
              </>
            ) : (
              <div className="flex w-full items-center justify-between gap-2 text-[11.5px] text-slate-600">
                <span>
                  คลิกป้ายอาชีพบนแผนภาพ หรือการ์ดด้านล่างเพื่อกรองดูข้อมูลเฉพาะกลุ่ม
                </span>
                <span className="font-mono font-semibold text-[#185A40] tabular-nums whitespace-nowrap">
                  อ.สะเดา จ.สงขลา
                </span>
              </div>
            )}
          </div>
        </section>

        {/* 2. Right Column: Donut Overview + Skill Needs Bars + Income Summary */}
        <section className="flex flex-col justify-between rounded-2xl border border-[#DCE7DD] bg-white p-3.5 lg:col-span-6">
          <div>
            {/* Section Title */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#ECF2EC] pb-2">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-[#1B6B4F]" />
                <h2 className="text-sm font-bold text-[#133C2C]">
                  ภาพรวมอาชีพของ{occupationBasis === 'current' ? 'ผู้ร่วมเรียนรู้ (อาชีพปัจจุบัน)' : 'ผู้ร่วมเรียนรู้ (อาชีพที่สนใจพัฒนา)'}
                </h2>
              </div>
              <span className="font-mono text-xs font-bold text-slate-700 tabular-nums">
                จำนวนทั้งหมด {analytics.total} คน
              </span>
            </div>

            {/* Top Split: Donut Chart (left) + Skill Development Needs (right) */}
            <div className="mt-3 grid grid-cols-1 gap-4 md:grid-cols-12">
              {/* Donut Chart */}
              <div className="flex flex-col justify-between md:col-span-5">
                <div className="flex items-center gap-3">
                  <div className="relative shrink-0">
                    <svg
                      viewBox="0 0 110 110"
                      className="h-28 w-28 -rotate-90"
                      aria-label="กราฟวงกลมสัดส่วนประเภทอาชีพ"
                    >
                      <circle
                        cx="55"
                        cy="55"
                        r={analytics.donutRadius}
                        fill="transparent"
                        stroke="#ECF3EC"
                        strokeWidth="17"
                      />
                      {analytics.categoryStats.map(
                        (seg) =>
                          seg.arc > 0 && (
                            <circle
                              key={seg.category}
                              cx="55"
                              cy="55"
                              r={analytics.donutRadius}
                              fill="transparent"
                              stroke={seg.meta.colorHex}
                              strokeWidth="17"
                              strokeDasharray={`${seg.arc} ${analytics.donutCirc}`}
                              strokeDashoffset={-seg.offset}
                              className="cursor-pointer transition-opacity hover:opacity-85"
                              onClick={() =>
                                setInspectedCategory((prev) =>
                                  prev === seg.category ? null : seg.category
                                )
                              }
                            />
                          )
                      )}
                    </svg>
                    <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                      <span className="font-mono text-xl font-extrabold text-[#123829] tabular-nums leading-none">
                        {analytics.total}
                      </span>
                      <span className="mt-0.5 text-[10px] font-semibold text-slate-500">
                        คน
                      </span>
                    </div>
                  </div>

                  {/* Donut Legend */}
                  <div className="min-w-0 flex-1 space-y-1.5">
                    {analytics.categoryStats.map((seg) => {
                      const active = inspectedCategory === seg.category;
                      return (
                        <button
                          key={seg.category}
                          type="button"
                          onClick={() =>
                            setInspectedCategory((prev) =>
                              prev === seg.category ? null : seg.category
                            )
                          }
                          className={`flex w-full items-center justify-between gap-1.5 rounded-md px-1.5 py-0.5 text-left text-xs transition-colors cursor-pointer ${
                            active ? 'bg-[#E9F5EC] font-bold' : 'hover:bg-[#F4F9F5]'
                          }`}
                        >
                          <span className="flex min-w-0 items-center gap-1.5 text-slate-800">
                            <span
                              className="h-2.5 w-2.5 shrink-0 rounded-xs"
                              style={{ backgroundColor: seg.meta.colorHex }}
                            />
                            <span className="truncate font-medium">
                              {seg.category}
                            </span>
                          </span>
                          <span className="shrink-0 font-mono text-[11.5px] font-bold text-slate-900 tabular-nums">
                            {seg.count}{' '}
                            <span className="text-[10px] font-semibold text-slate-500">
                              ({seg.pct}%)
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {occupationBasis === 'current' && (
                  <p className="mt-2.5 text-[11px] font-medium text-slate-600 tabular-nums">
                    มีอาชีพหลัก {analytics.withMainOccCount} คน · ยังไม่มีอาชีพหลัก{' '}
                    {analytics.withoutMainOccCount} คน (จัดรวมในกลุ่มอื่นๆ)
                  </p>
                )}
              </div>

              {/* Skill Development Needs Horizontal Bars with Icons */}
              <div className="border-t border-[#ECF2EC] pt-3 md:col-span-7 md:border-t-0 md:border-l md:pl-4 md:pt-0">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <h3 className="text-xs font-bold text-[#133C2C]">
                    ความต้องการพัฒนาทักษะ (โดยรวม)
                  </h3>
                  <span className="text-[10.5px] font-medium text-slate-500">
                    เปรียบเทียบรายด้าน
                  </span>
                </div>

                <div className="space-y-2">
                  {analytics.skillNeedStats.map((item) => {
                    const Icon = item.icon;
                    const widthPct =
                      item.count === 0
                        ? 0
                        : Math.max(
                            8,
                            Math.round((item.count / analytics.maxSkillNeed) * 100)
                          );
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() =>
                          onDrillToCareerPlan({
                            mode: 'analytics',
                            unitFilter: selectedUnit,
                          })
                        }
                        className="group block w-full rounded-md px-1 py-0.5 text-left hover:bg-[#F6FAF7] cursor-pointer"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="flex min-w-0 items-center gap-2">
                            <span
                              className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md ${item.iconBg} ${item.iconText}`}
                            >
                              <Icon className="h-3.5 w-3.5" />
                            </span>
                            <span className="truncate font-semibold text-slate-800 group-hover:text-[#185A40]">
                              {item.label}
                            </span>
                          </span>
                          <span className="shrink-0 font-mono text-xs font-bold text-slate-900 tabular-nums">
                            {item.count} คน{' '}
                            <span className="text-[10.5px] font-medium text-slate-500">
                              ({item.pct}%)
                            </span>
                          </span>
                        </div>
                        <div
                          className={`mt-1 h-2 w-full overflow-hidden rounded-full ${item.trackBg}`}
                        >
                          <div
                            className="h-full rounded-full transition-all duration-200"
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
              </div>
            </div>
          </div>

          {/* Bottom Income Summary Strip (Real Average & Brackets) */}
          <div className="mt-3 border-t border-[#ECF2EC] pt-3">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#133C2C]">
                <Wallet className="h-4 w-4 text-[#2F855A]" />
                <span>สรุปข้อมูลรายได้ต่อเดือน (จากข้อมูลจริง)</span>
              </div>
              <div className="inline-flex rounded-md border border-[#CFE0D2] bg-[#FAFDF9] p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setIncomeBasis('learner')}
                  className={`rounded px-2 py-0.5 font-semibold cursor-pointer ${
                    incomeBasis === 'learner'
                      ? 'bg-[#1B6B4F] text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  รายได้ผู้ร่วมเรียนรู้
                </button>
                <button
                  type="button"
                  onClick={() => setIncomeBasis('household')}
                  className={`rounded px-2 py-0.5 font-semibold cursor-pointer ${
                    incomeBasis === 'household'
                      ? 'bg-[#1B6B4F] text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  รายได้รวมครัวเรือน
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
              {/* Average Monthly Income Card */}
              <div className="flex flex-col justify-center rounded-xl border border-[#CBE4D1] bg-[#EEF8F1] px-3.5 py-2.5 sm:col-span-4">
                <p className="text-[11px] font-bold text-[#19573B]">
                  รายได้เฉลี่ยต่อเดือน
                </p>
                <p className="mt-0.5 font-mono text-2xl font-extrabold text-[#113D2B] tabular-nums leading-tight">
                  {analytics.avgMonthlyIncome.toLocaleString()}
                </p>
                <p className="text-[11px] font-medium text-[#1F5D42]">
                  บาท / {incomeBasis === 'household' ? 'ครัวเรือน' : 'ผู้ร่วมเรียนรู้'}
                </p>
              </div>

              {/* 3 Real Income Brackets */}
              <div className="grid grid-cols-1 gap-2 sm:col-span-8 sm:grid-cols-3">
                {analytics.incomeBrackets.map((br) => (
                  <div
                    key={br.id}
                    className="flex flex-col justify-between rounded-xl border border-[#E2EDE4] bg-[#FAFDF9] px-3 py-2"
                  >
                    <p className="text-[11px] font-semibold text-slate-700 leading-snug">
                      {br.label}
                    </p>
                    <div className="mt-1 flex items-baseline justify-between gap-1">
                      <span className="font-mono text-base font-extrabold text-slate-900 tabular-nums">
                        {br.count}{' '}
                        <span className="font-sans text-[11px] font-semibold text-slate-600">
                          คน
                        </span>
                      </span>
                      <span className="font-mono text-[11px] font-bold text-[#185A40] tabular-nums">
                        {br.pct}%
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#E5EFE6]">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${br.count === 0 ? 0 : Math.max(8, br.pct)}%`,
                          backgroundColor: br.barColor,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* 4. Bottom Row: 5 Occupation Detail Cards */}
      <section className="rounded-2xl border border-[#DCE7DD] bg-white p-3.5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-[#133C2C]">
              รายละเอียดจำแนกตามประเภทอาชีพ (5 ประเภท)
            </h2>
            <p className="text-[11px] text-slate-600">
              แสดงจำนวนผู้ประกอบอาชีพ สัดส่วนร้อยละ รายได้เฉลี่ย และความต้องการพัฒนาทักษะของแต่ละกลุ่มอาชีพ
            </p>
          </div>
          <span className="text-[11px] font-medium text-slate-600 tabular-nums">
            คลิกการ์ดหรือปุ่มดูรายชื่อเพื่อเปิดข้อมูลรายบุคคล
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {analytics.categoryStats.map((item) => {
            const Icon = item.meta.icon;
            const imgBroken = Boolean(cardImgErrors[item.category]);
            const isSelected = inspectedCategory === item.category;

            return (
              <article
                key={item.category}
                className={`flex flex-col justify-between overflow-hidden rounded-xl border transition-all ${item.meta.cardBg} ${item.meta.cardBorder} ${
                  isSelected ? 'ring-2 ring-[#1B6B4F]' : ''
                }`}
              >
                <div>
                  {/* Card Header */}
                  <div className="flex items-center justify-between gap-2 px-3 pt-2.5 pb-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-white"
                        style={{ backgroundColor: item.meta.colorHex }}
                      >
                        <Icon className="h-3.5 w-3.5" />
                      </span>
                      <h3
                        className={`truncate text-sm font-bold ${item.meta.accentText}`}
                      >
                        {item.category}
                      </h3>
                    </div>
                    <span className="shrink-0 font-mono text-xs font-extrabold text-slate-900 tabular-nums">
                      {item.count} คน ({item.pct}%)
                    </span>
                  </div>

                  {/* Isometric Occupation Thumbnail */}
                  <div className="relative mx-2.5 overflow-hidden rounded-lg border border-black/5 bg-white">
                    <div className="relative w-full" style={{ aspectRatio: '16 / 9' }}>
                      {!imgBroken ? (
                        <img
                          src={item.meta.imageSrc}
                          alt={item.meta.imageAlt}
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setCardImgErrors((prev) => ({
                              ...prev,
                              [item.category]: true,
                            }))
                          }
                          className="block h-full w-full object-cover select-none"
                        />
                      ) : (
                        <div
                          className={`flex h-full w-full flex-col items-center justify-center bg-gradient-to-br ${item.meta.fallbackBg} p-3 text-center`}
                        >
                          <Icon className={`h-7 w-7 ${item.meta.accentText}`} />
                          <span
                            className={`mt-1 text-xs font-bold ${item.meta.accentText}`}
                          >
                            {item.category}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Real Metrics & Skill Needs List */}
                  <div className="px-3 pt-2.5 pb-2">
                    <div className="flex items-baseline justify-between gap-1 border-b border-black/8 pb-1.5 text-[11px]">
                      <span className="font-medium text-slate-600">
                        รายได้เฉลี่ย
                      </span>
                      <span className="font-mono font-bold text-slate-900 tabular-nums">
                        {item.avgIncome.toLocaleString()} บ./ด.
                      </span>
                    </div>

                    <p className="mt-2 text-[11px] font-bold text-slate-800">
                      ความต้องการพัฒนาทักษะ
                    </p>
                    {item.groupNeeds.length === 0 ? (
                      <p className="mt-1 text-[11px] text-slate-500">
                        ยังไม่มีรายการความต้องการที่บันทึกในกลุ่มนี้
                      </p>
                    ) : (
                      <ul className="mt-1 space-y-1 text-[11px] text-slate-700">
                        {item.groupNeeds.slice(0, 3).map((need) => (
                          <li
                            key={need.id}
                            className="flex items-center justify-between gap-1.5"
                          >
                            <span className="truncate font-medium">
                              · {need.label}
                            </span>
                            <span className="shrink-0 font-mono font-bold text-slate-900 tabular-nums">
                              {need.count}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>

                {/* Card Action Button */}
                <div className="px-3 pb-3 pt-1 no-print">
                  <button
                    type="button"
                    onClick={() =>
                      onDrillToList({
                        unitFilter: selectedUnit,
                        mainOccFilter:
                          occupationBasis === 'current'
                            ? item.category
                            : undefined,
                        occFilter:
                          occupationBasis === 'interested'
                            ? item.category
                            : undefined,
                      })
                    }
                    className={`flex w-full items-center justify-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold text-white transition-colors cursor-pointer ${item.meta.buttonBg} ${item.meta.buttonHover}`}
                  >
                    ดูรายชื่อ ({item.count} คน)
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
};

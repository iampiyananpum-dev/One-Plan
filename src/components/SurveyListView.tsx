import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Briefcase,
  CheckCircle2,
  CloudOff,
  Download,
  Edit3,
  FileText,
  Link2,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import {
  OCCUPATION_CATEGORIES,
  OPERATIONAL_UNITS,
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
import { formatLearnerFullName, getPairedPartner } from '../utils/householdGrouping';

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
  onExportExcel: (filteredRecords: SurveyRecord[]) => void;
}

const SPECIAL_TAG_TONE_CLASSES: Record<
  RecordHighlightInfo['specialBadges'][number]['tone'],
  string
> = {
  lavender: 'border-violet-300 bg-[#E4DAFE] text-violet-950',
  sky: 'border-sky-300 bg-[#CFE7FE] text-sky-950',
  peach: 'border-orange-300 bg-[#FADAC8] text-orange-950',
  mint: 'border-emerald-300 bg-[#C7EEDB] text-emerald-950',
  rose: 'border-rose-300 bg-[#FAD4DF] text-rose-950',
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
  onExportExcel,
}) => {
  const [searchText, setSearchText] = useState('');
  const [unitFilter, setUnitFilter] = useState<OperationalUnit | 'ทั้งหมด'>('ทั้งหมด');
  const [groupFilter, setGroupFilter] = useState<TargetGroup | 'ทั้งหมด'>('ทั้งหมด');
  const [readinessFilter, setReadinessFilter] = useState<ReadinessLevel | 'ทั้งหมด'>('ทั้งหมด');
  const [vulnFilter, setVulnFilter] = useState<string>('ทั้งหมด');
  const [occFilter, setOccFilter] = useState<string>('ทั้งหมด');
  const [genderFilter, setGenderFilter] = useState<'ทั้งหมด' | 'ชาย' | 'หญิง' | 'ไม่ระบุ'>('ทั้งหมด');
  const [ageGroupFilter, setAgeGroupFilter] = useState<'ทั้งหมด' | '15-24' | '25-59' | '60+'>('ทั้งหมด');
  const [specialFilter, setSpecialFilter] = useState<SpecialDataFilter>(
    drillPreset?.specialFilter ?? 'ALL'
  );
  const [onlyAnomalies, setOnlyAnomalies] = useState<boolean>(
    initialFilterAnomaliesOnly
  );

  useEffect(() => {
    if (!drillPreset) return;
    setSearchText(drillPreset.searchText ?? '');
    setUnitFilter(drillPreset.unitFilter ?? 'ทั้งหมด');
    setGroupFilter(drillPreset.groupFilter ?? 'ทั้งหมด');
    setReadinessFilter(drillPreset.readinessFilter ?? 'ทั้งหมด');
    setVulnFilter(drillPreset.vulnFilter ?? 'ทั้งหมด');
    setOccFilter(drillPreset.occFilter ?? 'ทั้งหมด');
    setGenderFilter(drillPreset.genderFilter ?? 'ทั้งหมด');
    setAgeGroupFilter(drillPreset.ageGroupFilter ?? 'ทั้งหมด');
    setSpecialFilter(drillPreset.specialFilter ?? 'ALL');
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
    genderFilter,
    ageGroupFilter,
    specialFilter,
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
    setGenderFilter('ทั้งหมด');
    setAgeGroupFilter('ทั้งหมด');
    setSpecialFilter('ALL');
    setOnlyAnomalies(false);
  };

  return (
    <div className="space-y-5">
      {/* Pastel Header & Search/Categorization Controls */}
      <div className="rounded-xl border border-sky-300 bg-gradient-to-r from-[#CEE6FE] via-[#DFD8FE] to-[#CBEFE4] p-5 space-y-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-950">
              ฐานข้อมูลผู้ร่วมเรียนรู้และแบบสำรวจครัวเรือน
            </h1>
            <p className="text-xs font-medium text-slate-800 tabular-nums">
              พบทั้งหมด {filtered.length} รายการ (จากทั้งหมด {activeRecords.length} รายการ)
              <span className="mx-1.5" aria-hidden="true">
                ·
              </span>
              <span className="font-bold text-amber-950">
                แถวสีครีมทอง = ข้อมูลยังไม่สมบูรณ์หรือพบจุดตรวจสอบ
              </span>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {onOpenLinkModal && (
              <button
                type="button"
                onClick={() => onOpenLinkModal()}
                disabled={activeRecords.length < 2}
                className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-300 bg-[#DCD6FE] px-3.5 py-2 text-sm font-semibold text-indigo-950 hover:bg-[#CEC5FC] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Link2 className="h-4 w-4 text-indigo-800" />
                การเชื่อมโยงครัวเรือน
              </button>
            )}
            <button
              type="button"
              onClick={() => onExportExcel(filtered)}
              disabled={filtered.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-[#C7EED9] px-3.5 py-2 text-sm font-semibold text-emerald-950 hover:bg-[#B4E5CB] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="h-4 w-4 text-emerald-800" />
              ส่งออก Excel ({filtered.length})
            </button>
            <button
              type="button"
              onClick={onCreateNew}
              className="inline-flex items-center gap-1.5 rounded-lg border border-teal-400 bg-[#B2E8DA] px-4 py-2 text-sm font-bold text-teal-950 hover:bg-[#9DDFCE] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="h-4 w-4 text-teal-900" />
              เพิ่มแบบสำรวจใหม่
            </button>
          </div>
        </div>

        {/* Search Input + Category Dropdowns */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="ค้นหาชื่อ เลขบัตร เบอร์โทร อาชีพ พี่เลี้ยง..."
              className="w-full rounded-lg border border-sky-200 bg-white py-2 pl-9 pr-3 text-sm focus:border-teal-600 focus:outline-none"
            />
          </div>

          <select
            value={unitFilter}
            onChange={(e) =>
              setUnitFilter(e.target.value as OperationalUnit | 'ทั้งหมด')
            }
            className="rounded-lg border border-sky-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-teal-600 focus:outline-none"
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
            className="rounded-lg border border-sky-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-teal-600 focus:outline-none"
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
            className="rounded-lg border border-sky-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-teal-600 focus:outline-none"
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
            className="rounded-lg border border-sky-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-teal-600 focus:outline-none"
          >
            <option value="ทั้งหมด">อาชีพสนใจ: ทั้งหมด</option>
            {OCCUPATION_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-3">
            <select
              value={vulnFilter}
              onChange={(e) => setVulnFilter(e.target.value)}
              className="rounded-lg border border-sky-200 bg-white px-3 py-1.5 text-xs text-slate-700 focus:border-teal-600 focus:outline-none"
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
              className="rounded-lg border border-sky-200 bg-white px-3 py-1.5 text-xs text-slate-700 focus:border-teal-600 focus:outline-none"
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
              className="rounded-lg border border-sky-200 bg-white px-3 py-1.5 text-xs text-slate-700 focus:border-teal-600 focus:outline-none"
            >
              <option value="ทั้งหมด">ช่วงอายุ: ทั้งหมด</option>
              <option value="15-24">ช่วงอายุ: 15-24 ปี (วัยรุ่น)</option>
              <option value="25-59">ช่วงอายุ: 25-59 ปี (ผู้ใหญ่)</option>
              <option value="60+">ช่วงอายุ: 60 ปีขึ้นไป (ผู้สูงอายุ)</option>
            </select>

            <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-amber-400 bg-[#FCE5B5] px-3 py-1.5 text-xs font-bold text-amber-950">
              <input
                type="checkbox"
                checked={onlyAnomalies}
                onChange={(e) => setOnlyAnomalies(e.target.checked)}
                className="accent-amber-700"
              />
              แสดงเฉพาะเคสที่พบจุดผิดปกติ
            </label>
          </div>

          <button
            type="button"
            onClick={resetFilters}
            className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer"
          >
            ล้างตัวกรองทั้งหมด
          </button>
        </div>
      </div>

      {/* Records Table */}
      <div className="overflow-hidden rounded-xl border border-sky-300 bg-white shadow-xs">
        {filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-600">
            ไม่พบข้อมูลผู้ร่วมเรียนรู้ที่ตรงกับเงื่อนไข
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead className="border-b border-sky-300 bg-[#CEE4FE] text-xs font-bold text-sky-950">
                <tr>
                  <th className="px-4 py-3">ผู้ร่วมเรียนรู้ / กลุ่มข้อมูลเฉพาะ</th>
                  <th className="px-3 py-3">พื้นที่</th>
                  <th className="px-3 py-3">ความพร้อม / เปราะบาง</th>
                  <th className="px-3 py-3 text-right">รายได้/หนี้สินครัวเรือน</th>
                  <th className="px-3 py-3">ความสมบูรณ์ข้อมูล & ซิงค์</th>
                  <th className="px-4 py-3 text-right">จัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filtered.map((rec) => {
                  const info = highlightByRecordId.get(rec.id);
                  const recAnomalies = info?.anomalies || [];
                  const isIncomplete = Boolean(info?.isIncomplete);
                  const specialBadges = info?.specialBadges || [];
                  const missingItems = info?.missingItems || [];
                  const prefix =
                    rec.titlePrefix === 'อื่นๆ'
                      ? rec.customTitlePrefix
                      : rec.titlePrefix;
                  return (
                    <tr
                      key={rec.id}
                      className={`align-top transition-colors ${
                        isIncomplete
                          ? 'bg-[#FDEFD4] hover:bg-[#FCE2B4]'
                          : 'bg-white hover:bg-[#E7F4FE]'
                      }`}
                    >
                      <td className="px-4 py-3">
                        <div
                          className={`inline-block rounded-md border border-l-4 px-2.5 py-1 text-sm font-bold ${
                            rec.targetGroup === 'eef_scholarship_household'
                              ? 'border-indigo-300 border-l-indigo-600 bg-gradient-to-r from-[#DFD8FE] to-[#CFE6FE] text-indigo-950'
                              : 'border-teal-300 border-l-teal-600 bg-gradient-to-r from-[#C6EFE4] to-[#CFE6FE] text-teal-950'
                          }`}
                        >
                          {prefix} {rec.fullName || '(ยังไม่ระบุชื่อ)'}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500 tabular-nums">
                          <span>{rec.age !== '' ? `${rec.age} ปี` : '-'}</span>
                          <span aria-hidden="true">·</span>
                          <span>{rec.phone || 'ไม่มีเบอร์'}</span>
                          <span aria-hidden="true">·</span>
                          <span>สมาชิก {rec.householdMemberCount} คน</span>
                          {rec.hasChildren && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>บุตร {rec.children.length} คน</span>
                            </>
                          )}
                        </div>
                        <div className="mt-1 text-[11px] text-slate-600">
                          {TARGET_GROUP_SHORT_LABELS[rec.targetGroup]}
                          {rec.learnerCharacteristic ? ` · ${rec.learnerCharacteristic}` : ''}
                        </div>
                        {(() => {
                          const partner = getPairedPartner(rec, activeRecords);
                          if (!partner) return null;
                          return (
                            <div className="mt-1 text-[11px] font-semibold text-teal-800">
                              เชื่อมโยงครัวเรือนกับ {formatLearnerFullName(partner)}
                              {rec.householdLinkRelation ? ` (${rec.householdLinkRelation})` : ''}
                            </div>
                          );
                        })()}

                        {specialBadges.length > 0 && (
                          <div className="mt-1.5 flex flex-wrap gap-1">
                            {specialBadges.map((b) => (
                              <span
                                key={b.key}
                                className={`inline-block rounded border px-1.5 py-0.5 text-[11px] font-semibold ${SPECIAL_TAG_TONE_CLASSES[b.tone]}`}
                              >
                                {b.label}
                              </span>
                            ))}
                          </div>
                        )}
                      </td>

                      <td className="px-3 py-3 text-xs text-slate-700">
                        <div className="font-medium text-slate-900">
                          {rec.operationalUnit}
                        </div>
                        <div className="text-slate-500">
                          {rec.address.moo ? `ม.${rec.address.moo}` : ''}{' '}
                          {rec.address.subDistrict ? `ต.${rec.address.subDistrict}` : ''}
                        </div>
                      </td>

                      <td className="px-3 py-3 text-xs">
                        <div className="font-semibold text-slate-900">
                          <span
                            className={`inline-block rounded border px-2 py-0.5 text-[11px] font-bold ${
                              rec.readinessLevel === 'ไม่พร้อม'
                                ? 'border-rose-200 bg-[#FFEFF2] text-rose-900'
                                : rec.readinessLevel === 'พร้อม'
                                  ? 'border-amber-200 bg-[#FFF3D6] text-amber-900'
                                  : 'border-emerald-200 bg-[#E3F9EE] text-emerald-900'
                            }`}
                          >
                            กลุ่ม{rec.readinessLevel}
                          </span>
                        </div>
                        <div className="mt-1 max-w-56 text-[11px] text-slate-600">
                          {rec.vulnerabilities.length > 0 ? (
                            rec.vulnerabilities.join(' / ')
                          ) : (
                            <span className="font-semibold text-amber-800">
                              ยังไม่ระบุความเปราะบาง
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="px-3 py-3 text-right font-mono text-xs tabular-nums">
                        <div className="text-slate-900">
                          รับ {rec.householdMonthlyIncome.toLocaleString()} บ./ด.
                        </div>
                        <div
                          className={
                            rec.householdMonthlyExpense > rec.householdMonthlyIncome
                              ? 'font-semibold text-rose-700'
                              : 'text-slate-500'
                          }
                        >
                          จ่าย {rec.householdMonthlyExpense.toLocaleString()} บ./ด.
                        </div>
                        <div className={rec.householdDebt > 0 ? 'font-semibold text-rose-700' : 'text-slate-500'}>
                          หนี้ {rec.householdDebt.toLocaleString()} บ.
                        </div>
                      </td>

                      <td className="px-3 py-3 text-xs">
                        {isIncomplete ? (
                          <div className="space-y-1">
                            <div className="flex items-start gap-1.5 text-amber-900">
                              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                              <div>
                                <span className="font-bold">
                                  ยังไม่สมบูรณ์
                                  {recAnomalies.length > 0
                                    ? ` (${recAnomalies.length} จุดตรวจ)`
                                    : ''}
                                </span>
                                {missingItems.length > 0 && (
                                  <p className="text-[11px] font-medium text-amber-900">
                                    ขาด: {missingItems.slice(0, 3).join(' · ')}
                                    {missingItems.length > 3
                                      ? ` (+${missingItems.length - 3})`
                                      : ''}
                                  </p>
                                )}
                              </div>
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1.5 font-semibold text-emerald-800">
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                            ข้อมูลสมบูรณ์ครบถ้วน (7/7 ด้าน)
                          </div>
                        )}

                        <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-600 tabular-nums">
                          <span>One Plan {info?.onePlanFilledCount ?? 0}/7</span>
                          <span aria-hidden="true">·</span>
                          <span
                            className={
                              info?.hasCareerPlan
                                ? 'font-medium text-teal-800'
                                : 'font-semibold text-violet-800'
                            }
                          >
                            {info?.hasCareerPlan ? 'มีแผนอาชีพแล้ว' : 'ยังไม่มีแผนอาชีพ'}
                          </span>
                        </div>

                        <div className="mt-1 flex items-center gap-1 text-[11px] text-slate-500">
                          {rec.syncStatus === 'synced' ? (
                            <>
                              <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                              ซิงค์ Google Sheet แล้ว
                            </>
                          ) : rec.syncStatus === 'pending' ? (
                            <>
                              <RefreshCw className="h-3 w-3 text-amber-600" />
                              รอซิงค์ข้อมูล
                            </>
                          ) : (
                            <>
                              <CloudOff className="h-3 w-3 text-slate-400" />
                              บันทึกในเครื่อง
                            </>
                          )}
                        </div>
                      </td>

                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onViewOnePlan(rec)}
                            title="ดูรายงาน One Plan 7 ด้าน"
                            className="rounded-lg border border-emerald-200 bg-[#EBF9F2] p-1.5 text-emerald-900 hover:bg-[#D7F3E5] cursor-pointer"
                          >
                            <FileText className="h-4 w-4" />
                          </button>
                          {onViewCareerPlan && (
                            <button
                              type="button"
                              onClick={() => onViewCareerPlan(rec)}
                              title="จัดทำแผนพัฒนาอาชีพ / ธุรกิจ"
                              className="rounded-lg border border-violet-200 bg-[#F3EDFF] p-1.5 text-violet-900 hover:bg-[#E7DBFF] cursor-pointer"
                            >
                              <Briefcase className="h-4 w-4" />
                            </button>
                          )}
                          {onOpenLinkModal && (
                            <button
                              type="button"
                              onClick={() => onOpenLinkModal(rec.id)}
                              title="เชื่อมโยงครัวเรือน"
                              className="rounded-lg border border-sky-200 bg-[#EAF4FF] p-1.5 text-sky-900 hover:bg-[#D6E9FF] cursor-pointer"
                            >
                              <Link2 className="h-4 w-4" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onEdit(rec)}
                            title="แก้ไขข้อมูล"
                            className="rounded-lg border border-teal-200 bg-[#E6FAF5] p-1.5 text-teal-900 hover:bg-[#CEF3EA] cursor-pointer"
                          >
                            <Edit3 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDelete(rec)}
                            title="ลบข้อมูล"
                            className="rounded-lg border border-rose-200 bg-[#FFEFF2] p-1.5 text-rose-800 hover:bg-[#FFDDE4] cursor-pointer"
                          >
                            <Trash2 className="h-4 w-4" />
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
      </div>
    </div>
  );
};

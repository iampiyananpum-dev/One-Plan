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
  const [mainOccFilter, setMainOccFilter] = useState<OccupationCategory | 'ทั้งหมด'>('ทั้งหมด');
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
    setMainOccFilter(drillPreset.mainOccFilter ?? 'ทั้งหมด');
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
                1 คน = 1 บรรทัด (เส้นบรรทัดสีครีม = ข้อมูลยังไม่สมบูรณ์หรือพบจุดตรวจสอบ)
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

            <select
              value={mainOccFilter}
              onChange={(e) =>
                setMainOccFilter(
                  e.target.value as OccupationCategory | 'ทั้งหมด'
                )
              }
              className="rounded-lg border border-sky-200 bg-white px-3 py-1.5 text-xs text-slate-700 focus:border-teal-600 focus:outline-none"
            >
              <option value="ทั้งหมด">อาชีพหลัก: ทั้งหมด</option>
              {OCCUPATION_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  อาชีพหลัก: {c}
                </option>
              ))}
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

      {/* Single-Line Notebook-Ruled Records Table (1 person = 1 line, horizontal rules only) */}
      <div className="overflow-hidden rounded-xl border border-sky-300 bg-white shadow-xs">
        {filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-600">
            ไม่พบข้อมูลผู้ร่วมเรียนรู้ที่ตรงกับเงื่อนไข
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="border-b-2 border-sky-400 bg-[#CBE3FE] text-xs font-bold text-sky-950 whitespace-nowrap">
                <tr>
                  <th className="w-10 px-2.5 py-2.5 text-center">#</th>
                  <th className="px-3 py-2.5">ผู้ร่วมเรียนรู้</th>
                  <th className="px-2.5 py-2.5">อายุ / เบอร์โทร</th>
                  <th className="px-2.5 py-2.5">พื้นที่</th>
                  <th className="px-2.5 py-2.5">ความพร้อม</th>
                  <th className="px-2.5 py-2.5">ความเปราะบาง / จุดสังเกต</th>
                  <th className="px-2.5 py-2.5">อาชีพที่ต้องการพัฒนา (ส่วนที่ 1)</th>
                  <th className="px-2.5 py-2.5">สถานะข้อมูล & ซิงค์</th>
                  <th className="px-3 py-2.5 text-right">จัดการ</th>
                </tr>
              </thead>
              <tbody>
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
                          rec.householdLinkRelation ? ` (${rec.householdLinkRelation})` : ''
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
                      className={`border-b border-sky-300/80 last:border-b-0 transition-colors ${
                        isIncomplete
                          ? 'bg-[#FFF6E3] hover:bg-[#FCE6BA]'
                          : 'bg-white even:bg-[#F5FAFF] hover:bg-[#DCF0FE]'
                      }`}
                    >
                      <td className="px-2.5 py-1.5 text-center font-mono text-xs font-semibold text-slate-600 tabular-nums whitespace-nowrap">
                        {rowIdx + 1}
                      </td>

                      <td className="px-3 py-1.5 whitespace-nowrap" title={learnerTooltip}>
                        <div className="flex items-center gap-1.5 whitespace-nowrap">
                          {rec.photoDataUrl && (
                            <img
                              src={rec.photoDataUrl}
                              alt={rec.fullName || 'ภาพผู้ร่วมเรียนรู้'}
                              className="h-6 w-6 shrink-0 rounded-md border border-slate-200 object-cover"
                            />
                          )}
                          <span
                            className={`inline-block rounded border border-l-4 px-2 py-0.5 text-xs font-bold whitespace-nowrap ${
                              rec.targetGroup === 'eef_scholarship_household'
                                ? 'border-indigo-300 border-l-indigo-600 bg-gradient-to-r from-[#DFD8FE] to-[#CFE6FE] text-indigo-950'
                                : 'border-teal-300 border-l-teal-600 bg-gradient-to-r from-[#C6EFE4] to-[#CFE6FE] text-teal-950'
                            }`}
                          >
                            {prefix} {rec.fullName || '(ยังไม่ระบุชื่อ)'}
                          </span>
                          {partner && (
                            <span
                              title={`เชื่อมโยงครัวเรือนกับ ${formatLearnerFullName(partner)}`}
                              className="inline-flex shrink-0 items-center rounded border border-indigo-300 bg-[#E4DAFE] p-0.5 text-indigo-950"
                            >
                              <Link2 className="h-3 w-3" />
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="px-2.5 py-1.5 text-xs text-slate-800 whitespace-nowrap tabular-nums">
                        {rec.age !== '' ? `${rec.age} ปี` : '-'} · {rec.phone || '-'}
                      </td>

                      <td
                        className="px-2.5 py-1.5 text-xs font-semibold text-slate-900 whitespace-nowrap"
                        title={`${rec.operationalUnit}${rec.address.moo ? ` ม.${rec.address.moo}` : ''}${rec.address.subDistrict ? ` ต.${rec.address.subDistrict}` : ''}`}
                      >
                        {rec.operationalUnit}
                        {rec.address.moo ? ` ม.${rec.address.moo}` : ''}
                      </td>

                      <td className="px-2.5 py-1.5 whitespace-nowrap">
                        <span
                          className={`inline-block rounded border px-2 py-0.5 text-[11px] font-bold whitespace-nowrap ${
                            rec.readinessLevel === 'ไม่พร้อม'
                              ? 'border-rose-300 bg-[#FAD4DF] text-rose-950'
                              : rec.readinessLevel === 'พร้อม'
                                ? 'border-amber-300 bg-[#FCE1A6] text-amber-950'
                                : 'border-emerald-300 bg-[#C7EEDB] text-emerald-950'
                          }`}
                        >
                          กลุ่ม{rec.readinessLevel}
                        </span>
                      </td>

                      <td
                        className="max-w-[230px] px-2.5 py-1.5 text-xs whitespace-nowrap"
                        title={vulnLineText || 'ยังไม่ระบุความเปราะบาง'}
                      >
                        {vulnLineText ? (
                          <div className="truncate font-medium text-slate-800">
                            {vulnLineText}
                          </div>
                        ) : (
                          <span className="font-semibold text-amber-900">
                            ยังไม่ระบุความเปราะบาง
                          </span>
                        )}
                      </td>

                      <td
                        className="max-w-[235px] px-2.5 py-1.5 text-xs whitespace-nowrap"
                        title={
                          desiredCareerText ||
                          (rec.interestedOccupationDetail
                            ? `ยังไม่ระบุในส่วนที่ 1 (ความสนใจเดิม: ${rec.interestedOccupationDetail})`
                            : 'ยังไม่ระบุอาชีพในส่วนที่ 1')
                        }
                      >
                        {desiredCareerText ? (
                          <div className="truncate font-semibold text-teal-950">
                            {desiredCareerText}
                          </div>
                        ) : (
                          <span className="font-medium text-amber-900">
                            ยังไม่ระบุอาชีพ (ส่วนที่ 1)
                          </span>
                        )}
                      </td>

                      <td className="px-2.5 py-1.5 text-xs whitespace-nowrap" title={statusTooltip}>
                        <div className="flex items-center gap-1.5 whitespace-nowrap">
                          {rec.syncStatus === 'synced' ? (
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                          ) : rec.syncStatus === 'pending' ? (
                            <RefreshCw className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                          ) : (
                            <CloudOff className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                          )}

                          {isIncomplete ? (
                            <span className="inline-flex items-center gap-1 font-bold text-amber-950 whitespace-nowrap">
                              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                              <span className="max-w-[145px] truncate">
                                {missingItems.length > 0
                                  ? `ขาด: ${missingItems.join(', ')}`
                                  : `ไม่สมบูรณ์ (${recAnomalies.length})`}
                              </span>
                            </span>
                          ) : (
                            <span className="font-bold text-emerald-800 whitespace-nowrap">
                              สมบูรณ์ (7/7)
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="px-3 py-1.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => onViewOnePlan(rec)}
                            title="ดูรายงาน One Plan 7 ด้าน"
                            className="rounded border border-emerald-300 bg-[#DDF6E9] p-1 text-emerald-950 hover:bg-[#C6EDD9] cursor-pointer"
                          >
                            <FileText className="h-3.5 w-3.5" />
                          </button>
                          {onViewCareerPlan && (
                            <button
                              type="button"
                              onClick={() => onViewCareerPlan(rec)}
                              title="จัดทำแผนพัฒนาอาชีพ / ธุรกิจ"
                              className="rounded border border-violet-300 bg-[#EAE1FE] p-1 text-violet-950 hover:bg-[#D9CAFD] cursor-pointer"
                            >
                              <Briefcase className="h-3.5 w-3.5" />
                            </button>
                          )}
                          {onOpenLinkModal && (
                            <button
                              type="button"
                              onClick={() => onOpenLinkModal(rec.id)}
                              title="เชื่อมโยงครัวเรือน"
                              className="rounded border border-sky-300 bg-[#D9ECFE] p-1 text-sky-950 hover:bg-[#C2DFFD] cursor-pointer"
                            >
                              <Link2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onEdit(rec)}
                            title="แก้ไขข้อมูล"
                            className="rounded border border-teal-300 bg-[#D3F5EC] p-1 text-teal-950 hover:bg-[#BCECE0] cursor-pointer"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDelete(rec)}
                            title="ลบข้อมูล"
                            className="rounded border border-rose-300 bg-[#FADDE4] p-1 text-rose-900 hover:bg-[#F7C6D2] cursor-pointer"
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
      </div>
    </div>
  );
};

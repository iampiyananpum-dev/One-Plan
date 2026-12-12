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
  SurveyListPreset,
  SurveyRecord,
  TARGET_GROUP_SHORT_LABELS,
  TargetGroup,
  VULNERABILITY_OPTIONS,
  normalizeCareerPlan,
} from '../types/survey';
import { detectRecordAnomalies } from '../utils/anomalies';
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
  const [genderFilter, setGenderFilter] = useState<'ทั้งหมด' | 'ชาย' | 'หญิง' | 'ไม่ระบุ'>('ทั้งหมด');
  const [ageGroupFilter, setAgeGroupFilter] = useState<'ทั้งหมด' | '15-24' | '25-59' | '60+'>('ทั้งหมด');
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
    setOnlyAnomalies(Boolean(drillPreset.onlyAnomalies));
  }, [drillPreset?.nonce]);

  const activeRecords = useMemo(
    () => records.filter((r) => !r.deleted),
    [records]
  );

  const anomalyByRecordId = useMemo(() => {
    const map = new Map<string, ReturnType<typeof detectRecordAnomalies>>();
    activeRecords.forEach((rec) => {
      map.set(rec.id, detectRecordAnomalies(rec, activeRecords));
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

        const recAnomalies = anomalyByRecordId.get(r.id) || [];
        if (onlyAnomalies && recAnomalies.length === 0) return false;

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
    onlyAnomalies,
    anomalyByRecordId,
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
    setOnlyAnomalies(false);
  };

  return (
    <div className="space-y-5">
      {/* Header & Search/Categorization Controls */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-900">
              ฐานข้อมูลผู้ร่วมเรียนรู้และแบบสำรวจครัวเรือน
            </h1>
            <p className="text-xs text-slate-500 tabular-nums">
              พบทั้งหมด {filtered.length} รายการ (จากทั้งหมด {activeRecords.length} รายการ)
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {onOpenLinkModal && (
              <button
                type="button"
                onClick={() => onOpenLinkModal()}
                disabled={activeRecords.length < 2}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#0D5C63] bg-teal-50 px-3.5 py-2 text-sm font-semibold text-[#0D5C63] hover:bg-teal-100 disabled:opacity-50 cursor-pointer"
              >
                <Link2 className="h-4 w-4" />
                การเชื่อมโยงครัวเรือน
              </button>
            )}
            <button
              type="button"
              onClick={() => onExportExcel(filtered)}
              disabled={filtered.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-700 bg-emerald-700 px-3.5 py-2 text-sm font-medium text-white hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
            >
              <Download className="h-4 w-4" />
              ส่งออก Excel ({filtered.length})
            </button>
            <button
              type="button"
              onClick={onCreateNew}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0D5C63] px-4 py-2 text-sm font-medium text-white hover:bg-[#094349] cursor-pointer"
            >
              <Plus className="h-4 w-4" />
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
              className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-[#0D5C63] focus:outline-none"
            />
          </div>

          <select
            value={unitFilter}
            onChange={(e) =>
              setUnitFilter(e.target.value as OperationalUnit | 'ทั้งหมด')
            }
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-700 focus:border-[#0D5C63] focus:outline-none"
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
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-700 focus:border-[#0D5C63] focus:outline-none"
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
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-700 focus:border-[#0D5C63] focus:outline-none"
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
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-700 focus:border-[#0D5C63] focus:outline-none"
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
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-700 focus:border-[#0D5C63] focus:outline-none"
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
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-700 focus:border-[#0D5C63] focus:outline-none"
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
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-700 focus:border-[#0D5C63] focus:outline-none"
            >
              <option value="ทั้งหมด">ช่วงอายุ: ทั้งหมด</option>
              <option value="15-24">ช่วงอายุ: 15-24 ปี (วัยรุ่น)</option>
              <option value="25-59">ช่วงอายุ: 25-59 ปี (ผู้ใหญ่)</option>
              <option value="60+">ช่วงอายุ: 60 ปีขึ้นไป (ผู้สูงอายุ)</option>
            </select>

            <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900">
              <input
                type="checkbox"
                checked={onlyAnomalies}
                onChange={(e) => setOnlyAnomalies(e.target.checked)}
                className="accent-amber-700"
              />
              แสดงเฉพาะเคสที่พบความผิดปกติ
            </label>
          </div>

          <button
            type="button"
            onClick={resetFilters}
            className="text-xs font-medium text-slate-600 underline hover:text-slate-900 cursor-pointer"
          >
            ล้างตัวกรองทั้งหมด
          </button>
        </div>
      </div>

      {/* Records Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        {filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            ไม่พบข้อมูลผู้ร่วมเรียนรู้ที่ตรงกับเงื่อนไข
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700">
                <tr>
                  <th className="px-4 py-3">ผู้ร่วมเรียนรู้ / กลุ่มเป้าหมาย</th>
                  <th className="px-3 py-3">พื้นที่</th>
                  <th className="px-3 py-3">ความพร้อม / เปราะบาง</th>
                  <th className="px-3 py-3 text-right">รายได้/หนี้สินครัวเรือน</th>
                  <th className="px-3 py-3">สถานะข้อมูล & ซิงค์</th>
                  <th className="px-4 py-3 text-right">จัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filtered.map((rec) => {
                  const recAnomalies = anomalyByRecordId.get(rec.id) || [];
                  const prefix =
                    rec.titlePrefix === 'อื่นๆ'
                      ? rec.customTitlePrefix
                      : rec.titlePrefix;
                  return (
                    <tr key={rec.id} className="hover:bg-slate-50/70 align-top">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900">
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
                            <div className="mt-1 text-[11px] font-semibold text-[#0D5C63]">
                              เชื่อมโยงครัวเรือนกับ {formatLearnerFullName(partner)}
                              {rec.householdLinkRelation ? ` (${rec.householdLinkRelation})` : ''}
                            </div>
                          );
                        })()}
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
                          กลุ่ม{rec.readinessLevel}
                        </div>
                        <div className="mt-0.5 max-w-56 text-[11px] text-slate-600">
                          {rec.vulnerabilities.length > 0
                            ? rec.vulnerabilities.join(' / ')
                            : 'ยังไม่ระบุความเปราะบาง'}
                        </div>
                      </td>

                      <td className="px-3 py-3 text-right font-mono text-xs tabular-nums">
                        <div className="text-slate-900">
                          รับ {rec.householdMonthlyIncome.toLocaleString()} บ./ด.
                        </div>
                        <div className="text-slate-500">
                          จ่าย {rec.householdMonthlyExpense.toLocaleString()} บ./ด.
                        </div>
                        <div className="text-rose-700">
                          หนี้ {rec.householdDebt.toLocaleString()} บ.
                        </div>
                      </td>

                      <td className="px-3 py-3 text-xs">
                        {recAnomalies.length > 0 ? (
                          <div className="flex items-start gap-1.5 text-amber-800">
                            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                            <div>
                              <span className="font-semibold">
                                พบ {recAnomalies.length} จุดผิดปกติ
                              </span>
                              <p className="text-[11px] text-amber-700 line-clamp-2">
                                {recAnomalies[0].message}
                              </p>
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1.5 text-emerald-700 font-medium">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            ข้อมูลสมบูรณ์
                          </div>
                        )}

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
                            className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                          >
                            <FileText className="h-4 w-4" />
                          </button>
                          {onViewCareerPlan && (
                            <button
                              type="button"
                              onClick={() => onViewCareerPlan(rec)}
                              title="จัดทำแผนพัฒนาอาชีพ / ธุรกิจ"
                              className="rounded-lg border border-slate-200 p-1.5 text-sky-700 hover:bg-sky-50 cursor-pointer"
                            >
                              <Briefcase className="h-4 w-4" />
                            </button>
                          )}
                          {onOpenLinkModal && (
                            <button
                              type="button"
                              onClick={() => onOpenLinkModal(rec.id)}
                              title="เชื่อมโยงครัวเรือน"
                              className="rounded-lg border border-slate-200 p-1.5 text-[#0D5C63] hover:bg-teal-50 cursor-pointer"
                            >
                              <Link2 className="h-4 w-4" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onEdit(rec)}
                            title="แก้ไขข้อมูล"
                            className="rounded-lg border border-slate-200 p-1.5 text-[#0D5C63] hover:bg-teal-50 cursor-pointer"
                          >
                            <Edit3 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDelete(rec)}
                            title="ลบข้อมูล"
                            className="rounded-lg border border-slate-200 p-1.5 text-red-600 hover:bg-red-50 cursor-pointer"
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
